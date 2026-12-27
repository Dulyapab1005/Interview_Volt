import { ProcessNode, ProcessEdge, Swimlane, ProcessExportData, SwimlaneId, SectionId, FlowMode, FlowVersionSnapshot, FlowChangeItem } from '../types';
import { getSectionInitialData, findSectionMetaById } from '../data/processData';
import { calculateAutoNodeDimensions } from './nodeDimensions';
import {
  deleteSectionVersionFromFirestore,
  saveSectionVersionToFirestore,
  sortVersionSnapshotsList,
  syncVersionListToFirestore,
} from './firestoreVersions';

export const getStorageKeyNodes = (sectionId: SectionId | string) => `solen_process_v10_${sectionId}_nodes`;
export const getStorageKeyEdges = (sectionId: SectionId | string) => `solen_process_v10_${sectionId}_edges`;
export const getStorageKeySwimlanes = (sectionId: SectionId | string) => `solen_process_v10_${sectionId}_swimlanes`;
export const getStorageKeyLastSaved = (sectionId: SectionId | string) => `solen_process_v10_${sectionId}_last_saved`;
export const getStorageKeyViewport = (sectionId: SectionId | string) => `solen_process_v10_${sectionId}_viewport`;
export const getStorageKeyVersion = (sectionId: SectionId | string) => `solen_process_v10_${sectionId}_version`;
export const GLOBAL_STORAGE_KEY_ZOOM = 'solen_process_v10_global_zoom';
export const GLOBAL_STORAGE_KEY_FLOW_MODE = 'solen_process_v10_flow_mode';

export function loadSavedFlowMode(): FlowMode {
  try {
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem(GLOBAL_STORAGE_KEY_FLOW_MODE);
      if (saved === 'residential' || saved === 'cni') {
        return saved;
      }
    }
  } catch {
    // ignore storage errors
  }
  return 'cni';
}

export function saveFlowMode(mode: FlowMode): void {
  try {
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      localStorage.setItem(GLOBAL_STORAGE_KEY_FLOW_MODE, mode);
    }
  } catch {
    // ignore storage errors
  }
}

export const SECTION_DIAGRAM_VERSIONS: Record<SectionId, string> = {
  'section-1': 'diagram-2026-v7',
  'section-2': 'diagram-2026-v3',
  'section-3': 'diagram-2026-v5',
  'section-4': 'diagram-2026-v4',
  'section-5': 'diagram-2026-v6',
  'section-6': 'diagram-2026-v3',
  'res-section-1': 'res-diagram-2026-v3',
  'res-section-2': 'res-diagram-2026-v2',
  'res-section-3': 'res-diagram-2026-v3',
  'res-section-4': 'res-diagram-2026-v3',
  'res-section-5': 'res-diagram-2026-v2',
  'res-section-6': 'res-diagram-2026-v2',
};

export function ensureSectionLocalStorageVersion(sectionId: SectionId): void {
  if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;
  try {
    const targetVer = SECTION_DIAGRAM_VERSIONS[sectionId];
    const currentVer = localStorage.getItem(getStorageKeyVersion(sectionId));
    if (currentVer !== targetVer) {
      localStorage.removeItem(getStorageKeyNodes(sectionId));
      localStorage.removeItem(getStorageKeyEdges(sectionId));
      localStorage.removeItem(getStorageKeySwimlanes(sectionId));
      localStorage.removeItem(getStorageKeyLastSaved(sectionId));
      localStorage.setItem(getStorageKeyVersion(sectionId), targetVer);
    }
  } catch {
    // Ignore storage errors
  }
}

// Self-cleaning routine: remove outdated v5, v6, v7, v8, v9 localStorage keys to ensure clean diagram import
if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (
        key &&
        (key.startsWith('solen_process_v5_') ||
          key.startsWith('solen_process_v6_') ||
          key.startsWith('solen_process_v7_') ||
          key.startsWith('solen_process_v8_') ||
          key.startsWith('solen_process_v9_'))
      ) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch (err) {
    console.warn('LocalStorage cleanup warning:', err);
  }
}

export interface SavedViewport {
  scale: number;
  x: number;
  y: number;
}

/**
 * Load saved viewport (zoom scale & pan position) for a section
 */
export function loadSavedViewport(sectionId: SectionId | string = 'section-1'): SavedViewport | null {
  try {
    const key = getStorageKeyViewport(sectionId);
    const saved = localStorage.getItem(key);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (
        parsed &&
        typeof parsed.scale === 'number' &&
        typeof parsed.x === 'number' &&
        typeof parsed.y === 'number' &&
        parsed.scale >= 0.2 &&
        parsed.scale <= 2.5
      ) {
        return parsed;
      }
    }
  } catch (err) {
    console.error(`Failed to load viewport for ${sectionId}:`, err);
  }
  return null;
}

/**
 * Save viewport (zoom scale & pan position) for a section
 */
export function saveViewport(sectionId: SectionId | string, viewport: SavedViewport): void {
  try {
    const key = getStorageKeyViewport(sectionId);
    localStorage.setItem(key, JSON.stringify(viewport));
    // Also save global preferred zoom level
    localStorage.setItem(GLOBAL_STORAGE_KEY_ZOOM, viewport.scale.toString());
  } catch (err) {
    console.error(`Failed to save viewport for ${sectionId}:`, err);
  }
}

/**
 * Load global preferred zoom scale
 */
export function loadSavedGlobalZoom(): number | null {
  try {
    const saved = localStorage.getItem(GLOBAL_STORAGE_KEY_ZOOM);
    if (saved) {
      const scale = parseFloat(saved);
      if (!isNaN(scale) && scale >= 0.25 && scale <= 2.5) {
        return scale;
      }
    }
  } catch (err) {
    console.error('Failed to load global zoom:', err);
  }
  return null;
}

/**
 * Computes effective node positions AND dynamically expands swimlanes
 * whenever any node (or stacked nodes) inside a swimlane exceeds the swimlane's height.
 * Preserves user-dragged (x, y) coordinates without snapping nodes back.
 */
export function computeEffectiveLayout(
  nodes: ProcessNode[],
  swimlanes?: Swimlane[],
  draggingNodeIds?: string | Set<string> | null
): { nodes: ProcessNode[]; swimlanes: Swimlane[] } {
  const resultNodes = nodes.map((n) => ({ ...n }));
  if (!swimlanes || swimlanes.length === 0) {
    return { nodes: resultNodes, swimlanes: [] };
  }

  const isDraggingNode = (id: string) => {
    if (!draggingNodeIds) return false;
    if (typeof draggingNodeIds === 'string') return draggingNodeIds === id;
    return draggingNodeIds.has(id);
  };

  const BOTTOM_PAD = 24;

  const effectiveSwimlanes: Swimlane[] = [];
  let currentY = 0;

  for (let lIdx = 0; lIdx < swimlanes.length; lIdx++) {
    const lane = swimlanes[lIdx];
    const origLaneY = lane.y;
    const baseLaneHeight = Math.max(lane.height || 150, 130);
    const deltaLaneY = currentY - origLaneY;

    // Collect nodes belonging to this swimlane
    const laneNodes = resultNodes.filter((n) => n.swimlaneId === lane.id);

    // 1. Shift nodes if upper swimlanes expanded, while preserving exact user-dragged positions
    for (const node of laneNodes) {
      if (isDraggingNode(node.id)) {
        continue;
      }
      const shiftedY = node.y + deltaLaneY;
      node.y = Math.max(currentY + 6, Math.round(shiftedY));
    }

    // 2. Calculate required swimlane height so EVERY static node fits inside its Team lane with bottom margin
    let maxNodeBottom = currentY;
    for (const node of laneNodes) {
      // Actively dragged node must NEVER expand or stretch swimlane boundaries during drag gesture!
      // This prevents the lane border from chasing/expanding under the cursor and allows dragging across teams cleanly.
      if (isDraggingNode(node.id)) {
        continue;
      }
      maxNodeBottom = Math.max(maxNodeBottom, node.y + node.height);
    }

    const neededHeight = maxNodeBottom > currentY ? maxNodeBottom - currentY + BOTTOM_PAD : 0;
    const effectiveHeight = Math.ceil(Math.max(baseLaneHeight, neededHeight, 135));

    effectiveSwimlanes.push({
      ...lane,
      y: currentY,
      height: effectiveHeight,
    });

    currentY += effectiveHeight;
  }

  return {
    nodes: resultNodes,
    swimlanes: effectiveSwimlanes,
  };
}

/**
 * Multi-pass anti-collision layout algorithm for initial default templates
 * to guarantee zero node overlap and enforce swimlane containment & swimlane header badge clearance
 */
export function preventNodeCollisions(nodes: ProcessNode[], swimlanes?: Swimlane[]): ProcessNode[] {
  const resultNodes = nodes.map((n) => ({ ...n }));
  if (!swimlanes || swimlanes.length === 0) {
    return resultNodes;
  }

  const MIN_V_GAP = 28;
  const MIN_H_GAP = 48;
  const BOTTOM_PAD = 24;
  let currentY = 0;

  for (let lIdx = 0; lIdx < swimlanes.length; lIdx++) {
    const lane = swimlanes[lIdx];
    const origLaneY = lane.y;
    const baseLaneHeight = Math.max(lane.height || 150, 130);
    const laneNodes = resultNodes.filter((n) => n.swimlaneId === lane.id);

    for (const node of laneNodes) {
      const relY = Math.max(0, node.y - origLaneY);
      const minTop = node.x < 290 ? currentY + 56 : currentY + 18;
      let targetY = currentY + relY;
      if (targetY < minTop) {
        targetY = minTop;
      }
      const hasNodeAboveInCol = laneNodes.some(
        (other) =>
          other.id !== node.id &&
          Math.abs(other.x - node.x) < Math.min(other.width, node.width) * 0.85 &&
          other.y < node.y
      );
      if (!hasNodeAboveInCol && targetY + node.height > currentY + baseLaneHeight - BOTTOM_PAD) {
        targetY = Math.max(minTop, currentY + baseLaneHeight - BOTTOM_PAD - node.height);
      }
      node.y = targetY;
    }

    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < laneNodes.length; i++) {
        for (let j = 0; j < laneNodes.length; j++) {
          if (i === j) continue;
          const a = laneNodes[i];
          const b = laneNodes[j];

          const aLeft = a.x;
          const aRight = a.x + a.width;
          const aTop = a.y;
          const aBottom = a.y + a.height;

          const bLeft = b.x;
          const bRight = b.x + b.width;
          const bTop = b.y;
          const bBottom = b.y + b.height;

          const hOverlap = aLeft < bRight + 16 && aRight + 16 > bLeft;
          const vOverlap = aTop < bBottom + 16 && aBottom + 16 > bTop;

          if (hOverlap && vOverlap) {
            if (Math.abs(a.x - b.x) < Math.min(a.width, b.width) * 0.85) {
              if (a.y <= b.y) {
                b.y = Math.max(b.y, aBottom + MIN_V_GAP);
              } else {
                a.y = Math.max(a.y, bBottom + MIN_V_GAP);
              }
            } else {
              if (a.x <= b.x) {
                b.x = Math.max(b.x, aRight + MIN_H_GAP);
              } else {
                a.x = Math.max(a.x, bRight + MIN_H_GAP);
              }
            }
          }
        }
      }
    }

    let maxNodeBottom = currentY;
    for (const node of laneNodes) {
      const minTop = node.x < 290 ? currentY + 56 : currentY + 18;
      if (node.y < minTop) node.y = minTop;
      maxNodeBottom = Math.max(maxNodeBottom, node.y + node.height);
    }

    const neededHeight = maxNodeBottom > currentY ? maxNodeBottom - currentY + BOTTOM_PAD : 0;
    const effectiveHeight = Math.ceil(Math.max(baseLaneHeight, neededHeight, 135));
    currentY += effectiveHeight;
  }

  return resultNodes;
}

/**
 * Load nodes from localStorage for a specific section or return default
 */
export function loadSavedNodes(sectionId: SectionId = 'section-1'): ProcessNode[] {
  ensureSectionLocalStorageVersion(sectionId);
  const initialData = getSectionInitialData(sectionId);
  const activeSwimlanes = loadSavedSwimlanes(sectionId);
  const sanitizeNodesWithAutoDimensions = (
    rawNodes: ProcessNode[],
    applyInitialAntiCollision: boolean
  ): ProcessNode[] => {
    const sized = rawNodes.map((n) => {
      const autoDims = calculateAutoNodeDimensions(n);
      return {
        ...n,
        width: Math.max(n.width || 0, autoDims.width),
        height: Math.max(n.height || 0, autoDims.height),
      };
    });
    return applyInitialAntiCollision ? preventNodeCollisions(sized, activeSwimlanes) : sized;
  };

  try {
    const key = getStorageKeyNodes(sectionId);
    const saved = localStorage.getItem(key);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (
        Array.isArray(parsed) &&
        parsed.length > 0 &&
        parsed.every((n) => n && typeof n.x === 'number' && typeof n.y === 'number' && n.title && n.id)
      ) {
        return sanitizeNodesWithAutoDimensions(parsed, false);
      }
    }
  } catch (err) {
    console.error(`Failed to load saved nodes for ${sectionId} from localStorage:`, err);
  }
  return sanitizeNodesWithAutoDimensions([...initialData.nodes], true);
}

/**
 * Load edges from localStorage for a specific section or return default
 */
export function loadSavedEdges(sectionId: SectionId = 'section-1'): ProcessEdge[] {
  ensureSectionLocalStorageVersion(sectionId);
  try {
    const key = getStorageKeyEdges(sectionId);
    const saved = localStorage.getItem(key);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (
        Array.isArray(parsed) &&
        parsed.every((e) => e && e.source && e.target && e.id)
      ) {
        return parsed;
      }
    }
  } catch (err) {
    console.error(`Failed to load saved edges for ${sectionId} from localStorage:`, err);
  }
  return [...getSectionInitialData(sectionId).edges];
}

/**
 * Load swimlanes from localStorage for a specific section or return default
 */
export function loadSavedSwimlanes(sectionId: SectionId = 'section-1'): Swimlane[] {
  ensureSectionLocalStorageVersion(sectionId);
  const defaultLanes = [...getSectionInitialData(sectionId).swimlanes];
  try {
    const key = getStorageKeySwimlanes(sectionId);
    const saved = localStorage.getItem(key);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (
        Array.isArray(parsed) &&
        parsed.length >= 1 &&
        parsed.every((s) => s && typeof s.y === 'number' && typeof s.height === 'number' && s.name && s.id)
      ) {
        return parsed;
      }
    }
  } catch (err) {
    console.error(`Failed to load saved swimlanes for ${sectionId} from localStorage:`, err);
  }
  return defaultLanes;
}

/**
 * Get last saved timestamp string for a section
 */
export function getLastSavedTime(sectionId: SectionId = 'section-1'): string | null {
  ensureSectionLocalStorageVersion(sectionId);
  const key = getStorageKeyLastSaved(sectionId);
  return localStorage.getItem(key);
}

/**
 * Save current state to localStorage for a section
 */
export function saveProcessData(
  sectionId: SectionId,
  nodes: ProcessNode[],
  edges: ProcessEdge[],
  swimlanes: Swimlane[]
): string {
  const timestamp = new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  try {
    localStorage.setItem(getStorageKeyVersion(sectionId), SECTION_DIAGRAM_VERSIONS[sectionId]);
    localStorage.setItem(getStorageKeyNodes(sectionId), JSON.stringify(nodes));
    localStorage.setItem(getStorageKeyEdges(sectionId), JSON.stringify(edges));
    localStorage.setItem(getStorageKeySwimlanes(sectionId), JSON.stringify(swimlanes));
    localStorage.setItem(getStorageKeyLastSaved(sectionId), timestamp);
  } catch (err) {
    console.error(`Failed to save process data for ${sectionId} to localStorage:`, err);
  }
  return timestamp;
}

/**
 * Clear saved storage (reset to default) for a section
 */
export function clearSavedProcessData(sectionId: SectionId = 'section-1'): void {
  try {
    localStorage.removeItem(getStorageKeyNodes(sectionId));
    localStorage.removeItem(getStorageKeyEdges(sectionId));
    localStorage.removeItem(getStorageKeySwimlanes(sectionId));
    localStorage.removeItem(getStorageKeyLastSaved(sectionId));
  } catch (err) {
    console.error(`Failed to clear saved process data for ${sectionId}:`, err);
  }
}

/**
 * Determine swimlane ID dynamically based on Y coordinate on canvas and active swimlanes
 */
export function getSwimlaneIdByY(y: number, swimlanes?: Swimlane[]): SwimlaneId {
  if (swimlanes && swimlanes.length > 0) {
    for (const lane of swimlanes) {
      if (y >= lane.y && y < lane.y + lane.height) {
        return lane.id;
      }
    }
    // Fallback to the closest lane
    if (y < swimlanes[0].y) return swimlanes[0].id;
    return swimlanes[swimlanes.length - 1].id;
  }

  // Static fallback
  if (y < 280) return 'customer';
  if (y < 620) return 'cs';
  return 'sales';
}

/**
 * Recompute node connections (upstreamIds and downstreamIds) from current edges
 */
export function syncNodeConnections(nodes: ProcessNode[], edges: ProcessEdge[]): ProcessNode[] {
  const upstreamMap = new Map<string, Set<string>>();
  const downstreamMap = new Map<string, Set<string>>();

  nodes.forEach((n) => {
    upstreamMap.set(n.id, new Set());
    downstreamMap.set(n.id, new Set());
  });

  edges.forEach((edge) => {
    if (upstreamMap.has(edge.target)) {
      upstreamMap.get(edge.target)!.add(edge.source);
    }
    if (downstreamMap.has(edge.source)) {
      downstreamMap.get(edge.source)!.add(edge.target);
    }
  });

  return nodes.map((node) => ({
    ...node,
    upstreamIds: Array.from(upstreamMap.get(node.id) || []),
    downstreamIds: Array.from(downstreamMap.get(node.id) || []),
  }));
}

/**
 * Export process data to a downloadable JSON file
 */
export function exportProcessDataAsJSON(
  sectionId: SectionId,
  nodes: ProcessNode[],
  edges: ProcessEdge[],
  swimlanes: Swimlane[]
): void {
  const sectionMeta = findSectionMetaById(sectionId);
  const exportPayload: ProcessExportData = {
    version: '2.0.0',
    exportedAt: new Date().toISOString(),
    section: {
      id: sectionMeta.id,
      title: sectionMeta.title,
      titleEn: sectionMeta.titleEn,
    },
    swimlanes,
    nodes,
    edges,
  };

  const jsonStr = JSON.stringify(exportPayload, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = `solen-process-${sectionId}-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Validate and parse imported JSON data
 */
export function parseImportedProcessData(
  jsonString: string,
  currentSwimlanes?: Swimlane[]
): {
  success: boolean;
  nodes?: ProcessNode[];
  edges?: ProcessEdge[];
  swimlanes?: Swimlane[];
  sectionId?: SectionId;
  error?: string;
} {
  try {
    const data = JSON.parse(jsonString);
    if (!data.nodes || !Array.isArray(data.nodes)) {
      return { success: false, error: 'รูปแบบไฟล์ไม่ถูกต้อง: ไม่พบข้อมูลรายการขั้นตอน (nodes)' };
    }
    if (!data.edges || !Array.isArray(data.edges)) {
      return { success: false, error: 'รูปแบบไฟล์ไม่ถูกต้อง: ไม่พบข้อมูลเส้นเชื่อมโยง (edges)' };
    }

    const swimlanes = Array.isArray(data.swimlanes) && data.swimlanes.length > 0 ? data.swimlanes : currentSwimlanes;
    const nodes = syncNodeConnections(data.nodes, data.edges);
    const sectionId = (data.section?.id as SectionId) || 'section-1';

    return {
      success: true,
      nodes,
      edges: data.edges,
      swimlanes,
      sectionId,
    };
  } catch (err: any) {
    return { success: false, error: `ไม่สามารถอ่านไฟล์ JSON ได้: ${err.message}` };
  }
}

export const getStorageKeyVersionHistory = (sectionId: SectionId | string) =>
  `solen_flow_version_history_${sectionId}`;

export const PPA_SECTION_1_CHANGES: FlowChangeItem[] = [
  {
    id: 'ch-1',
    type: 'node-modified',
    nodeId: 'node-1-14',
    code: '1.16',
    title: 'โหนด 1.16: แจ้งรายละเอียดผ่าน Sales deck',
    detail: 'ปรับเปลี่ยนชื่อขั้นตอน และเปลี่ยนเส้นเชื่อมโยงทางออกจาก 1.17 เดิม ให้ชี้ไปยัง 1.16-A เพื่อให้ลูกค้าเลือกรูปแบบการลงทุน พร้อมรับเส้นย้อนกลับจาก 1.02-PPA / 1.04-PPA กรณีเสนอทางเลือกอื่น',
    swimlaneId: 'sales',
  },
  {
    id: 'ch-2',
    type: 'node-added',
    nodeId: 'node-1-16a',
    code: '1.16-A',
    title: 'เพิ่มโหนด 1.16-A: ลูกค้าสนใจรูปแบบการลงทุนใด?',
    detail: 'เพิ่มจุดตัดสินใจ (Decision ◇) อธิบายทางเลือก ซื้อระบบเอง / สินเชื่อ Hire Purchase / Solar PPA (8 ปี) และบันทึก CRM หากยังตัดสินใจไม่ได้ให้พักติดตามพร้อมระบุวันติดตามครั้งถัดไป',
    swimlaneId: 'sales',
  },
  {
    id: 'ch-3',
    type: 'node-added',
    nodeId: 'node-1-ppa-1',
    code: '1.01-PPA',
    title: 'เพิ่มโหนด 1.01-PPA: รวบรวมข้อมูลสำหรับพิจารณา PPA เบื้องต้น',
    detail: 'เพิ่มขั้นตอน (Process ▭) เก็บข้อมูล 3 รายการ: 1) เลขทะเบียนนิติบุคคล 2) ประเภทธุรกิจ 3) ขนาดระบบเบื้องต้น kWp (ประมาณการก่อน Survey) บันทึกไว้กับ Lead เดิม',
    swimlaneId: 'sales',
  },
  {
    id: 'ch-4',
    type: 'node-added',
    nodeId: 'node-1-ppa-2',
    code: '1.02-PPA',
    title: 'เพิ่มโหนด 1.02-PPA: ข้อมูลครบและเข้าเกณฑ์ส่งพิจารณา PPA เบื้องต้นหรือไม่?',
    detail: 'เพิ่มจุดตัดสินใจ (Decision ◇) ตรวจข้อมูล 3 รายการ และเกณฑ์เบื้องต้นสำหรับธุรกิจ C&I ขนาดระบบตั้งแต่ 30 kWp ขึ้นไป หากไม่เข้าเกณฑ์ให้วนกลับ 1.16 นำเสนอทางเลือกอื่น',
    swimlaneId: 'sales',
  },
  {
    id: 'ch-5',
    type: 'node-added',
    nodeId: 'node-1-ppa-3',
    code: '1.03-PPA',
    title: 'เพิ่มโหนด 1.03-PPA: ส่งข้อมูลให้ ETHOZ พิจารณาเบื้องต้นและติดตามผล',
    detail: 'เพิ่มขั้นตอน (Process ▭) บันทึกวันส่ง ผู้ประสานงาน และสถานะ “รอผลพิจารณา PPA เบื้องต้น” กำหนดระยะตอบเบื้องต้น SLA 1-2 วันทำการ (ETHOZ เป็นผู้พิจารณาภายนอก)',
    swimlaneId: 'sales',
  },
  {
    id: 'ch-6',
    type: 'node-added',
    nodeId: 'node-1-ppa-4',
    code: '1.04-PPA',
    title: 'เพิ่มโหนด 1.04-PPA: ผลพิจารณาเบื้องต้นจาก ETHOZ เป็นอย่างไร?',
    detail: 'เพิ่มจุดตัดสินใจ (Decision ◇) บันทึกผล เหตุผล เงื่อนไข และวันตอบกลับจาก ETHOZ ไว้กับ Lead เดิมเพื่อใช้อ้างอิงร่วมกับผลสำรวจเมื่อส่งต่อ Section 2 (ผ่านเบื้องต้น -> 1.17, ขอข้อมูลเพิ่ม -> 1.01-PPA, ไม่ผ่าน -> 1.16)',
    swimlaneId: 'sales',
  },
  {
    id: 'ch-7',
    type: 'node-modified',
    nodeId: 'node-1-18',
    code: '1.17',
    title: 'โหนด 1.17: ลูกค้าสนใจสำรวจหน้างาน?',
    detail: 'ปรับรับเส้นทางเข้าจากทั้ง ซื้อเอง/สินเชื่อ (1.16-A) และ Solar PPA ที่ผ่านพิจารณาเบื้องต้นจาก ETHOZ (1.04-PPA)',
    swimlaneId: 'sales',
  },
  {
    id: 'ch-8',
    type: 'node-modified',
    nodeId: 'node-1-17',
    code: '1.18',
    title: 'โหนด 1.18: รายงานผล Loss เข้า CRM พร้อมระบุเหตุผล Loss',
    detail: 'ปรับรับเส้นทาง Loss เพิ่มเติมจากกรณีลูกค้าไม่สนใจทุกทางเลือกจากโหนด 1.16-A',
    swimlaneId: 'sales',
  },
  {
    id: 'ch-9',
    type: 'node-modified',
    nodeId: 'node-1-23',
    code: '1.23',
    title: 'โหนด 1.23: ส่งข้อมูล Site Survey เข้าระบบภายใน 1 วันทำการ (ต่อ Section 2)',
    detail: 'ปรับปรุงรายละเอียดและเงื่อนไข สำหรับโครงการ Solar PPA ให้อ้างอิงข้อมูล 3 รายการและผลพิจารณาเบื้องต้นที่เก็บไว้กับ Lead เดียวกันเพื่อส่งต่อ Section 2',
    swimlaneId: 'sales',
  },
  {
    id: 'ch-10',
    type: 'edge-modified',
    edgeId: 'edge-1-14_1-16a',
    title: 'ปรับเส้นทาง 1.16 → 1.16-A',
    detail: 'ปรับเปลี่ยนปลายทางของเส้นจาก 1.16 ให้มุ่งหน้าไปยัง 1.16-A แทน 1.17 เดิม',
  },
  {
    id: 'ch-11',
    type: 'edge-added',
    edgeId: 'edge-1-16a_1-18',
    title: 'เพิ่มเส้น 1.16-A → 1.17 (ซื้อเอง / สินเชื่อ)',
    detail: 'กรณีลูกค้าเลือกซื้อระบบเอง (Direct Purchase) หรือขอสินเชื่อ (Hire Purchase)',
  },
  {
    id: 'ch-12',
    type: 'edge-added',
    edgeId: 'edge-1-16a_1-ppa-1',
    title: 'เพิ่มเส้น 1.16-A → 1.01-PPA (Solar PPA)',
    detail: 'กรณีลูกค้าสนใจรูปแบบ Solar PPA (8 ปี)',
  },
  {
    id: 'ch-13',
    type: 'edge-added',
    edgeId: 'edge-1-16a_1-17',
    title: 'เพิ่มเส้น 1.16-A → 1.18 (ไม่สนใจทุกทางเลือก)',
    detail: 'กรณีลูกค้าไม่สนใจทั้งซื้อสด สินเชื่อ และ Solar PPA ส่งรายงาน Loss',
  },
  {
    id: 'ch-14',
    type: 'edge-added',
    edgeId: 'edge-1-ppa-1_1-ppa-2',
    title: 'เพิ่มเส้น 1.01-PPA → 1.02-PPA (รวบรวมข้อมูลแล้ว)',
    detail: 'ส่งข้อมูล 3 รายการที่รวบรวมเสร็จสิ้นไปตรวจคุณสมบัติเบื้องต้น',
  },
  {
    id: 'ch-15',
    type: 'edge-added',
    edgeId: 'edge-1-ppa-2_1-ppa-3',
    title: 'เพิ่มเส้น 1.02-PPA → 1.03-PPA (ครบและเข้าเกณฑ์)',
    detail: 'ข้อมูลครบและเข้าเกณฑ์ C&I ขนาดระบบ >= 30 kWp ส่ง ETHOZ พิจารณา',
  },
  {
    id: 'ch-16',
    type: 'edge-added',
    edgeId: 'edge-1-ppa-2_1-ppa-1',
    title: 'เพิ่มเส้นลูป 1.02-PPA → 1.01-PPA (ข้อมูลไม่ครบ)',
    detail: 'วนกลับไปขอเอกสาร/ข้อมูลเพิ่มเติมจากลูกค้า',
  },
  {
    id: 'ch-17',
    type: 'edge-added',
    edgeId: 'edge-1-ppa-2_1-14',
    title: 'เพิ่มเส้น 1.02-PPA → 1.16 (นำเสนอทางเลือกอื่น)',
    detail: 'ไม่เข้าเกณฑ์ PPA วนกลับไปเสนอทางเลือกซื้อสดหรือสินเชื่อผ่าน Sales deck',
  },
  {
    id: 'ch-18',
    type: 'edge-added',
    edgeId: 'edge-1-ppa-3_1-ppa-4',
    title: 'เพิ่มเส้น 1.03-PPA → 1.04-PPA (ได้รับผลจาก ETHOZ)',
    detail: 'ได้รับผลการพิจารณาเบื้องต้นจาก ETHOZ (SLA 1-2 วันทำการ)',
  },
  {
    id: 'ch-19',
    type: 'edge-added',
    edgeId: 'edge-1-ppa-4_1-18',
    title: 'เพิ่มเส้น 1.04-PPA → 1.17 (ผ่านเบื้องต้น)',
    detail: 'ผลพิจารณาเบื้องต้นผ่าน เข้าสู่นัดสำรวจหน้างานเพื่อส่งต่อ Section 2',
  },
  {
    id: 'ch-20',
    type: 'edge-added',
    edgeId: 'edge-1-ppa-4_1-ppa-1',
    title: 'เพิ่มเส้นลูป 1.04-PPA → 1.01-PPA (ขอข้อมูลเพิ่ม)',
    detail: 'ETHOZ ขอข้อมูลเพิ่มเติม วนกลับไปรวบรวมข้อมูลจากลูกค้า',
  },
  {
    id: 'ch-21',
    type: 'edge-added',
    edgeId: 'edge-1-ppa-4_1-14',
    title: 'เพิ่มเส้น 1.04-PPA → 1.16 (นำเสนอทางเลือกอื่น)',
    detail: 'ETHOZ แจ้งไม่ผ่านเกณฑ์ PPA วนกลับไปเสนอทางเลือกซื้อสด/สินเชื่อผ่าน Sales deck',
  },
];

export function getSection1BaselineData(): { nodes: ProcessNode[]; edges: ProcessEdge[] } {
  const full = getSectionInitialData('section-1');
  const ppaNodeIds = new Set([
    'node-1-16a',
    'node-1-ppa-1',
    'node-1-ppa-2',
    'node-1-ppa-3',
    'node-1-ppa-4',
    'node-1-16A',
    'node-1-01-PPA',
    'node-1-02-PPA',
    'node-1-03-PPA',
    'node-1-04-PPA',
    'node-1794537853360-lz5b',
    'node-1794538086068-8as8',
    'node-1794538239922-yys8',
    'node-1794538381978-o8xa',
    'node-1794538443271-3ut7',
  ]);
  const node117Id = full.nodes.some((n) => n.id === 'node-1-18')
    ? 'node-1-18'
    : full.nodes.some((n) => n.id === 'node-1794538851282-ulcu')
      ? 'node-1794538851282-ulcu'
      : 'node-1-18';

  const baselineNodes = full.nodes
    .filter((n) => !ppaNodeIds.has(n.id))
    .map((n) => {
      if (n.id === 'node-1-14') {
        return {
          ...n,
          title: 'แจ้งรายละเอียดผ่าน Sales deck',
          downstreamIds: [node117Id],
          upstreamIds: ['node-1-12'],
        };
      }
      if (n.id === node117Id) {
        return {
          ...n,
          x: 3180,
          upstreamIds: ['node-1-14'],
        };
      }
      if (n.id === 'node-1-17') {
        return {
          ...n,
          x: 3180,
          upstreamIds: [node117Id],
        };
      }
      if (n.id === 'node-1-19') {
        return {
          ...n,
          x: 3480,
        };
      }
      if (n.id === 'node-1-21') {
        return {
          ...n,
          x: 3700,
        };
      }
      if (n.id === 'node-1-20') {
        return {
          ...n,
          x: 3800,
        };
      }
      if (n.id === 'node-1-22') {
        return {
          ...n,
          x: 4100,
        };
      }
      if (n.id === 'node-1-23') {
        return {
          ...n,
          x: 4380,
        };
      }
      return n;
    });

  const baselineNodeIdSet = new Set(baselineNodes.map((n) => n.id));
  const baselineEdges = full.edges
    .filter(
      (e) =>
        !ppaNodeIds.has(e.source) &&
        !ppaNodeIds.has(e.target) &&
        baselineNodeIdSet.has(e.source) &&
        baselineNodeIdSet.has(e.target) &&
        !(e.source === 'node-1-14' && e.target === node117Id)
    )
    .concat([
      {
        id: `edge-1-14_${node117Id.replace(/^node-/, '')}`,
        source: 'node-1-14',
        target: node117Id,
        sourceHandle: 'right',
        targetHandle: 'left',
        type: 'default',
        style: 'solid',
      },
    ]);

  return { nodes: baselineNodes, edges: baselineEdges };
}

/**
 * Reset version history for a section so that the PRISTINE system default template becomes the single baseline version v2.0 (Master Baseline).
 * Clears all previous history snapshots and local drafts.
 */
export function resetSectionVersionHistoryToBaseline(sectionId: SectionId): FlowVersionSnapshot[] {
  const initialData = getSectionInitialData(sectionId);
  clearSavedProcessData(sectionId);

  const baseSnapshot: FlowVersionSnapshot = {
    id: `ver-base-${sectionId}`,
    sectionId,
    versionLabel: 'v2.0 (Master Baseline)',
    timestamp: 1760000000000,
    timeFormatted: 'เวอร์ชันมาตรฐานระบบ (Master Baseline)',
    authorName: 'SolEn Central Admin',
    authorRole: 'admin',
    summary:
      sectionId === 'section-1'
        ? 'ผังกระบวนการมาตรฐานเดิมก่อนเพิ่ม Solar PPA (23 ขั้นตอน)'
        : 'ผังกระบวนการมาตรฐานจากโรงงาน SolEn (Master Baseline)',
    nodeCount: sectionId === 'section-1' ? 23 : initialData.nodes.length,
    edgeCount: sectionId === 'section-1' ? 20 : initialData.edges.length,
    nodes: sectionId === 'section-1' ? getSection1BaselineData().nodes : initialData.nodes,
    edges: sectionId === 'section-1' ? getSection1BaselineData().edges : initialData.edges,
    swimlanes: initialData.swimlanes,
    changeTags: ['Standard', 'Baseline'],
    isMasterBaseline: true,
  };

  let newList: FlowVersionSnapshot[] = [baseSnapshot];

  if (sectionId === 'section-1') {
    const ppaSnapshot: FlowVersionSnapshot = {
      id: 'ver-section-1-ppa-v21',
      sectionId: 'section-1',
      versionLabel: 'v2.1',
      timestamp: 1760086400000,
      timeFormatted: 'บันทึกด้วยตนเอง (Manual Save)',
      authorName: 'Master Admin (ผู้ดูแลระบบสูงสุด)',
      authorRole: 'admin',
      summary:
        'บันทึกจุดอ้างอิง Version 2.1 — ผสาน Solar PPA Sub-flow (ขั้นตอน 1.16-A, 1.01-PPA ถึง 1.04-PPA และเชื่อมโยง Sales deck / ETHOZ) สำหรับย้อนกลับก่อนปรับแต่ง Flow เอง',
      nodeCount: initialData.nodes.length,
      edgeCount: initialData.edges.length,
      nodes: initialData.nodes,
      edges: initialData.edges,
      swimlanes: initialData.swimlanes,
      changeTags: ['Version 2.1', 'Manual Save', 'Solar PPA', 'Active Checkpoint'],
      changes: PPA_SECTION_1_CHANGES,
    };
    newList = [ppaSnapshot, baseSnapshot];
  }

  try {
    localStorage.setItem(getStorageKeyVersionHistory(sectionId), JSON.stringify(newList));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('solen_flow_version_history_updated', {
          detail: { sectionId, history: newList },
        })
      );
    }
    if (typeof fetch !== 'undefined') {
      fetch(`/api/org/version-history/${sectionId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ history: newList }),
      }).catch(() => {});
    }
    syncVersionListToFirestore(sectionId, newList).catch(() => {});
  } catch (e) {
    console.error('Failed to reset section version history to baseline:', e);
  }
  return newList;
}

const getStorageKeyDeletedVersions = (sectionId: SectionId | string) =>
  `solen_flow_deleted_versions_${sectionId}`;

export function getDeletedVersionIds(sectionId: SectionId): Set<string> {
  try {
    if (typeof localStorage === 'undefined') return new Set();
    const raw = localStorage.getItem(getStorageKeyDeletedVersions(sectionId));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x) => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function recordDeletedVersionId(sectionId: SectionId, snapshotId: string): void {
  try {
    if (typeof localStorage === 'undefined' || !snapshotId) return;
    const current = getDeletedVersionIds(sectionId);
    current.add(snapshotId);
    const trimmed = Array.from(current).slice(-100);
    localStorage.setItem(getStorageKeyDeletedVersions(sectionId), JSON.stringify(trimmed));
  } catch {
    // ignore storage errors
  }
}

export function hasStoredVersionHistory(sectionId: SectionId): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    const raw = localStorage.getItem(getStorageKeyVersionHistory(sectionId));
    if (!raw) return false;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0;
  } catch {
    return false;
  }
}

/**
 * Load version history snapshots for a section.
 * Automatically bootstraps with baseline default if empty.
 */
export function loadFlowVersionHistory(sectionId: SectionId): FlowVersionSnapshot[] {
  const initialData = getSectionInitialData(sectionId);
  const baseData = sectionId === 'section-1' ? getSection1BaselineData() : initialData;

  const baseSnapshot: FlowVersionSnapshot = {
    id: `ver-base-${sectionId}`,
    sectionId,
    versionLabel: 'v2.0 (Master Baseline)',
    timestamp: 1760000000000,
    timeFormatted: 'เวอร์ชันมาตรฐานระบบ (Master Baseline)',
    authorName: 'SolEn Central Admin',
    authorRole: 'admin',
    summary:
      sectionId === 'section-1'
        ? 'ผังกระบวนการมาตรฐานเดิมก่อนเพิ่ม Solar PPA (23 ขั้นตอน)'
        : 'ผังกระบวนการมาตรฐานจากโรงงาน SolEn (Master Baseline)',
    nodeCount: baseData.nodes.length,
    edgeCount: baseData.edges.length,
    nodes: baseData.nodes,
    edges: baseData.edges,
    swimlanes: initialData.swimlanes,
    changeTags: ['Standard', 'Baseline'],
    isMasterBaseline: true,
  };

  const defaultList: FlowVersionSnapshot[] = [baseSnapshot];
  if (sectionId === 'section-1') {
    const ppaSnapshot: FlowVersionSnapshot = {
      id: 'ver-section-1-ppa-v21',
      sectionId: 'section-1',
      versionLabel: 'v2.1',
      timestamp: 1760086400000,
      timeFormatted: 'บันทึกด้วยตนเอง (Manual Save)',
      authorName: 'Master Admin (ผู้ดูแลระบบสูงสุด)',
      authorRole: 'admin',
      summary:
        'บันทึกจุดอ้างอิง Version 2.1 — ผสาน Solar PPA Sub-flow (ขั้นตอน 1.16-A, 1.01-PPA ถึง 1.04-PPA และเชื่อมโยง Sales deck / ETHOZ) สำหรับย้อนกลับก่อนปรับแต่ง Flow เอง',
      nodeCount: initialData.nodes.length,
      edgeCount: initialData.edges.length,
      nodes: initialData.nodes,
      edges: initialData.edges,
      swimlanes: initialData.swimlanes,
      changeTags: ['Version 2.1', 'Manual Save', 'Solar PPA', 'Active Checkpoint'],
      changes: PPA_SECTION_1_CHANGES,
    };
    defaultList.unshift(ppaSnapshot);
  }

  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(getStorageKeyVersionHistory(sectionId)) : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Sanitize cached items without overwriting existing saved snapshot nodes/edges
        const sanitized = parsed.map((item: FlowVersionSnapshot) => {
          const hasValidNodes = Array.isArray(item.nodes) && item.nodes.length > 0;
          const hasValidEdges = Array.isArray(item.edges);
          const hasValidSwimlanes = Array.isArray(item.swimlanes) && item.swimlanes.length > 0;

          if (item.id === 'ver-section-1-ppa-v21') {
            return {
              ...item,
              nodes: hasValidNodes ? item.nodes : initialData.nodes,
              edges: hasValidEdges ? item.edges : initialData.edges,
              swimlanes: hasValidSwimlanes ? item.swimlanes : initialData.swimlanes,
              nodeCount: hasValidNodes ? item.nodes.length : initialData.nodes.length,
              edgeCount: hasValidEdges ? item.edges.length : initialData.edges.length,
              changes: Array.isArray(item.changes) && item.changes.length > 0 ? item.changes : PPA_SECTION_1_CHANGES,
            };
          }
          if (item.id.startsWith('ver-base') || item.versionLabel?.includes('ค่าเริ่มต้น')) {
            return {
              ...item,
              versionLabel: item.versionLabel?.includes('ค่าเริ่มต้น')
                ? 'v2.0 (Master Baseline)'
                : item.versionLabel || 'v2.0 (Master Baseline)',
              isMasterBaseline: true,
              nodes: hasValidNodes ? item.nodes : baseData.nodes,
              edges: hasValidEdges ? item.edges : baseData.edges,
              swimlanes: hasValidSwimlanes ? item.swimlanes : initialData.swimlanes,
              nodeCount: hasValidNodes ? item.nodes.length : baseData.nodes.length,
              edgeCount: hasValidEdges ? item.edges.length : baseData.edges.length,
            };
          }
          return item;
        });

        return sortVersionSnapshotsList(sanitized);
      }
    }
  } catch (e) {
    console.error('Failed to load version history:', e);
  }

  return defaultList;
}

/**
 * Save a new version snapshot for a section.
 * Keeps up to 40 latest versions in Cloud Firestore + Express + localStorage.
 */
export function saveFlowVersionSnapshot(
  sectionId: SectionId,
  snapshotData: {
    authorName: string;
    authorRole?: 'admin' | 'editor' | 'viewer';
    summary: string;
    nodes: ProcessNode[];
    edges: ProcessEdge[];
    swimlanes: Swimlane[];
    changeTags?: string[];
    changes?: FlowChangeItem[];
  }
): FlowVersionSnapshot {
  const existing = loadFlowVersionHistory(sectionId);
  const now = new Date();
  const timeFormatted = `${now.toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })} ${now.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น.`;

  // Calculate next subversion label from highest existing version number (avoids duplicates if older snapshots were deleted)
  let maxVer = 2.0;
  for (const item of existing) {
    const match = item.versionLabel?.match(/v(\d+(?:\.\d+)?)/i);
    if (match) {
      const parsed = parseFloat(match[1]);
      if (!Number.isNaN(parsed) && parsed < 100 && parsed > maxVer) {
        maxVer = parsed;
      }
    }
  }
  const versionLabel = `v${(maxVer + 0.1).toFixed(1)}`;

  const newSnapshot: FlowVersionSnapshot = {
    id: `ver-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    sectionId,
    versionLabel,
    timestamp: Date.now(),
    timeFormatted,
    authorName: snapshotData.authorName || 'Admin',
    authorRole: snapshotData.authorRole || 'admin',
    summary: snapshotData.summary || 'บันทึกความเปลี่ยนแปลงในผังงาน',
    nodeCount: snapshotData.nodes.length,
    edgeCount: snapshotData.edges.length,
    nodes: snapshotData.nodes,
    edges: snapshotData.edges,
    swimlanes: snapshotData.swimlanes,
    changeTags: snapshotData.changeTags || ['Saved'],
    changes: snapshotData.changes || undefined,
  };

  // Avoid saving an identical duplicate of the immediately preceding snapshot
  if (existing.length > 0) {
    const prev = existing[0];
    const prevNodesSig = JSON.stringify(
      prev.nodes.map((n) => ({
        id: n.id,
        code: n.code,
        title: n.title,
        titleEn: n.titleEn,
        type: n.type,
        swimlaneId: n.swimlaneId,
        sla: n.sla,
        description: n.description,
        tools: n.tools,
        inputs: n.inputs,
        outputs: n.outputs,
        rules: n.businessRules,
        x: Math.round(n.x),
        y: Math.round(n.y),
      }))
    );
    const newNodesSig = JSON.stringify(
      newSnapshot.nodes.map((n) => ({
        id: n.id,
        code: n.code,
        title: n.title,
        titleEn: n.titleEn,
        type: n.type,
        swimlaneId: n.swimlaneId,
        sla: n.sla,
        description: n.description,
        tools: n.tools,
        inputs: n.inputs,
        outputs: n.outputs,
        rules: n.businessRules,
        x: Math.round(n.x),
        y: Math.round(n.y),
      }))
    );
    const prevEdgesSig = JSON.stringify(
      prev.edges.map((e) => ({
        id: e.id,
        s: e.source,
        t: e.target,
        l: e.label,
        type: e.type,
        style: e.style,
        color: e.color,
        arrowType: e.arrowType,
      }))
    );
    const newEdgesSig = JSON.stringify(
      newSnapshot.edges.map((e) => ({
        id: e.id,
        s: e.source,
        t: e.target,
        l: e.label,
        type: e.type,
        style: e.style,
        color: e.color,
        arrowType: e.arrowType,
      }))
    );

    if (
      prev.nodes.length === newSnapshot.nodes.length &&
      prev.edges.length === newSnapshot.edges.length &&
      prevNodesSig === newNodesSig &&
      prevEdgesSig === newEdgesSig
    ) {
      return prev;
    }
  }

  // Keep up to 40 latest snapshots (always retaining Master Baseline if present)
  // Keep up to 50 latest snapshots (always retaining Master Baseline if present)
  const combined = [newSnapshot, ...existing];
  const updated = sortVersionSnapshotsList(combined).slice(0, 50);
  try {
    localStorage.setItem(getStorageKeyVersionHistory(sectionId), JSON.stringify(updated));
  } catch (e) {
    console.error('Failed to save version snapshot to localStorage:', e);
  }

  // Dispatch local window event for instant UI update across components
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('solen_flow_version_history_updated', {
        detail: { sectionId, history: updated },
      })
    );
  }

  // Persist to Cloud Firestore (permanent multi-session/cross-origin sync)
  saveSectionVersionToFirestore(sectionId, newSnapshot).catch(() => {});
  // Ensure existing baseline/snapshots are also present in Cloud Firestore if missing
  if (existing.length > 0) {
    syncVersionListToFirestore(sectionId, existing).catch(() => {});
  }

  // Asynchronously push to shared Express server for SSE broadcast
  if (typeof fetch !== 'undefined') {
    fetch(`/api/org/version-history/${sectionId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ snapshot: newSnapshot, history: updated }),
    }).catch(() => {});
  }

  return newSnapshot;
}

/**
 * Sync section version history received from remote Firestore, SSE, or fetch.
 * Version history is strictly an append-only cumulative log:
 * Local snapshots and remote snapshots are merged by ID, never dropping historical
 * versions unless their ID was explicitly deleted by user action.
 */
export function syncSectionVersionHistoryWithRemote(
  sectionId: SectionId,
  remoteHistory: FlowVersionSnapshot[],
  _replaceFromBroadcast: boolean = false,
  skipServerPush: boolean = false
): FlowVersionSnapshot[] {
  if (!Array.isArray(remoteHistory)) return [];
  try {
    const deletedIds = getDeletedVersionIds(sectionId);

    let localList: FlowVersionSnapshot[] = [];
    if (typeof localStorage !== 'undefined') {
      const rawLocal = localStorage.getItem(getStorageKeyVersionHistory(sectionId));
      if (rawLocal) {
        const parsedLocal = JSON.parse(rawLocal);
        if (Array.isArray(parsedLocal)) {
          localList = parsedLocal;
        }
      }
    }

    if (remoteHistory.length === 0 && localList.length === 0) {
      return [];
    }

    // Seed merged map with existing local versions (excluding only explicitly deleted IDs)
    const mergedMap = new Map<string, FlowVersionSnapshot>();
    for (const item of localList) {
      if (item && item.id && !deletedIds.has(item.id)) {
        mergedMap.set(item.id, item);
      }
    }

    // Merge incoming remote items
    for (const remoteItem of remoteHistory) {
      if (!remoteItem || !remoteItem.id || deletedIds.has(remoteItem.id)) continue;
      const existingItem = mergedMap.get(remoteItem.id);
      if (!existingItem) {
        mergedMap.set(remoteItem.id, remoteItem);
      } else {
        const remoteHasNodes = Array.isArray(remoteItem.nodes) && remoteItem.nodes.length > 0;
        const localHasNodes = Array.isArray(existingItem.nodes) && existingItem.nodes.length > 0;
        mergedMap.set(remoteItem.id, {
          ...existingItem,
          ...remoteItem,
          nodes: remoteHasNodes ? remoteItem.nodes : (localHasNodes ? existingItem.nodes : remoteItem.nodes),
          edges: Array.isArray(remoteItem.edges) && (remoteItem.edges.length > 0 || !existingItem.edges?.length)
            ? remoteItem.edges
            : existingItem.edges,
          swimlanes: Array.isArray(remoteItem.swimlanes) && remoteItem.swimlanes.length > 0
            ? remoteItem.swimlanes
            : existingItem.swimlanes,
          changes: Array.isArray(remoteItem.changes) && remoteItem.changes.length > 0
            ? remoteItem.changes
            : existingItem.changes,
        });
      }
    }

    const nextList = sortVersionSnapshotsList(Array.from(mergedMap.values())).slice(0, 50);

    // Push any extra locally retained versions back to the shared server so all clients stay in sync
    const remoteIds = new Set(remoteHistory.map((item) => item?.id).filter(Boolean));
    const hasExtraLocal = nextList.some((item) => !remoteIds.has(item.id));
    if (hasExtraLocal && !skipServerPush && typeof fetch !== 'undefined') {
      fetch(`/api/org/version-history/${sectionId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ history: nextList }),
      }).catch(() => {});
    }

    if (nextList.length === 0) {
      return [];
    }

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(getStorageKeyVersionHistory(sectionId), JSON.stringify(nextList));
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('solen_flow_version_history_updated', {
          detail: { sectionId, history: nextList },
        })
      );
    }
    return nextList;
  } catch (e) {
    console.warn('Failed to sync remote version history:', e);
    return [];
  }
}

/**
 * Delete a specific snapshot from history
 */
export function deleteFlowVersionSnapshot(sectionId: SectionId, snapshotId: string): FlowVersionSnapshot[] {
  const existing = loadFlowVersionHistory(sectionId);
  const updated = existing.filter((s) => s.id !== snapshotId);
  recordDeletedVersionId(sectionId, snapshotId);
  try {
    localStorage.setItem(getStorageKeyVersionHistory(sectionId), JSON.stringify(updated));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('solen_flow_version_history_updated', {
          detail: { sectionId, history: updated },
        })
      );
    }
    deleteSectionVersionFromFirestore(sectionId, snapshotId).catch(() => {});
    if (typeof fetch !== 'undefined') {
      fetch(`/api/org/version-history/${sectionId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ history: updated, deletedId: snapshotId }),
      }).catch(() => {});
    }
  } catch (e) {
    console.error('Failed to delete version snapshot:', e);
  }
  return updated;
}

/**
 * Update version label or summary for a specific snapshot
 */
export function updateFlowVersionSnapshotLabel(
  sectionId: SectionId,
  snapshotId: string,
  newLabel: string,
  newSummary?: string
): FlowVersionSnapshot[] {
  const existing = loadFlowVersionHistory(sectionId);
  let targetUpdated: FlowVersionSnapshot | null = null;
  const updated = existing.map((s) => {
    if (s.id === snapshotId) {
      targetUpdated = {
        ...s,
        versionLabel: newLabel.trim() || s.versionLabel,
        summary: newSummary !== undefined ? newSummary.trim() || s.summary : s.summary,
      };
      return targetUpdated;
    }
    return s;
  });
  try {
    localStorage.setItem(getStorageKeyVersionHistory(sectionId), JSON.stringify(updated));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('solen_flow_version_history_updated', {
          detail: { sectionId, history: updated },
        })
      );
    }
    if (targetUpdated) {
      saveSectionVersionToFirestore(sectionId, targetUpdated).catch(() => {});
    }
    if (typeof fetch !== 'undefined') {
      fetch(`/api/org/version-history/${sectionId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ history: updated }),
      }).catch(() => {});
    }
  } catch (e) {
    console.error('Failed to update version label:', e);
  }
  return updated;
}

/**
 * Mark a specific snapshot as Master Baseline (Admin feature)
 */
export function setFlowVersionMasterBaseline(
  sectionId: SectionId,
  snapshotId: string
): FlowVersionSnapshot[] {
  const existing = loadFlowVersionHistory(sectionId);
  let targetUpdated: FlowVersionSnapshot | null = null;
  const updated = existing.map((s) => {
    if (s.id === snapshotId) {
      const tags = s.changeTags || [];
      const hasBaselineTag = tags.includes('Baseline') || tags.includes('Master Baseline');
      targetUpdated = {
        ...s,
        isMasterBaseline: true,
        changeTags: hasBaselineTag ? tags : ['Master Baseline', ...tags],
        versionLabel: s.versionLabel.includes('Master Baseline')
          ? s.versionLabel
          : `${s.versionLabel} (Master Baseline)`,
      };
      return targetUpdated;
    }
    return s;
  });

  const sorted = sortVersionSnapshotsList(updated);
  try {
    localStorage.setItem(getStorageKeyVersionHistory(sectionId), JSON.stringify(sorted));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('solen_flow_version_history_updated', {
          detail: { sectionId, history: sorted },
        })
      );
    }
    if (targetUpdated) {
      saveSectionVersionToFirestore(sectionId, targetUpdated).catch(() => {});
    }
    if (typeof fetch !== 'undefined') {
      fetch(`/api/org/version-history/${sectionId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ history: sorted }),
      }).catch(() => {});
    }
  } catch (e) {
    console.error('Failed to set master baseline:', e);
  }
  return sorted;
}

