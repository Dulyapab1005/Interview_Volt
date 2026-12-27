import {
  ProcessNode,
  ProcessEdge,
  Swimlane,
  FlowChangeItem,
  SectionId,
  ApprovalCanvasHighlights,
  FlowApprovalRequest,
  getFlowModeFromSectionId,
  getFlowModeLabel,
} from '../types';

function arraysEqual(a?: string[], b?: string[]): boolean {
  const arrA = a || [];
  const arrB = b || [];
  if (arrA.length !== arrB.length) return false;
  for (let i = 0; i < arrA.length; i++) {
    if (arrA[i] !== arrB[i]) return false;
  }
  return true;
}

function waypointsEqual(
  a?: { x: number; y: number }[],
  b?: { x: number; y: number }[]
): boolean {
  const wpA = a || [];
  const wpB = b || [];
  if (wpA.length !== wpB.length) return false;
  for (let i = 0; i < wpA.length; i++) {
    if (Math.abs(wpA[i].x - wpB[i].x) > 2 || Math.abs(wpA[i].y - wpB[i].y) > 2) {
      return false;
    }
  }
  return true;
}

/**
 * Generates a deterministic unique key for a FlowChangeItem within a request.
 */
export function getChangeItemKey(ch: FlowChangeItem, idx?: number): string {
  if (ch.id) return ch.id;
  const target = ch.nodeId || ch.edgeId || ch.swimlaneId || ch.code || String(idx ?? 0);
  return `${ch.type}__${target}`;
}

/**
 * Compares the official Master Flow (nodes, edges, swimlanes) against the User's edited Flow
 * and returns a human-readable list of all modifications for Admin review & MS Teams notification.
 */
export function computeFlowChangesDiff(
  masterNodes: ProcessNode[],
  masterEdges: ProcessEdge[],
  masterSwimlanes: Swimlane[],
  draftNodes: ProcessNode[],
  draftEdges: ProcessEdge[],
  draftSwimlanes: Swimlane[]
): FlowChangeItem[] {
  const changes: FlowChangeItem[] = [];

  const masterNodeMap = new Map<string, ProcessNode>();
  masterNodes.forEach((n) => masterNodeMap.set(n.id, n));

  const draftNodeMap = new Map<string, ProcessNode>();
  draftNodes.forEach((n) => draftNodeMap.set(n.id, n));

  const swimlaneNameMap = new Map<string, string>();
  draftSwimlanes.forEach((s) => swimlaneNameMap.set(s.id, s.name));
  masterSwimlanes.forEach((s) => {
    if (!swimlaneNameMap.has(s.id)) swimlaneNameMap.set(s.id, s.name);
  });

  // 1. Check Added, Modified, and Moved Nodes
  for (const dNode of draftNodes) {
    const mNode = masterNodeMap.get(dNode.id);
    if (!mNode) {
      const laneName = swimlaneNameMap.get(dNode.swimlaneId) || dNode.swimlaneId;
      changes.push({
        id: `node-added__${dNode.id}`,
        type: 'node-added',
        code: dNode.code,
        title: dNode.title,
        detail: `สร้างกล่องใหม่ในทีม "${laneName}" (${dNode.type.toUpperCase()})`,
        nodeId: dNode.id,
        itemStatus: 'pending',
      });
      continue;
    }

    // Check content/detail modifications
    const modifiedFields: string[] = [];
    if (dNode.title !== mNode.title) {
      modifiedFields.push(`ชื่อกล่อง ("${mNode.title}" ➔ "${dNode.title}")`);
    }
    if (dNode.code !== mNode.code) {
      modifiedFields.push(`รหัส (${mNode.code} ➔ ${dNode.code})`);
    }
    if (dNode.type !== mNode.type) {
      modifiedFields.push(`ประเภทกล่อง (${mNode.type} ➔ ${dNode.type})`);
    }
    if (dNode.swimlaneId !== mNode.swimlaneId) {
      const oldLane = swimlaneNameMap.get(mNode.swimlaneId) || mNode.swimlaneId;
      const newLane = swimlaneNameMap.get(dNode.swimlaneId) || dNode.swimlaneId;
      modifiedFields.push(`ย้ายทีมรับผิดชอบ (${oldLane} ➔ ${newLane})`);
    }
    if ((dNode.sla || '') !== (mNode.sla || '')) {
      modifiedFields.push(`SLA ("${mNode.sla || '-'}" ➔ "${dNode.sla || '-'}")`);
    }
    if (dNode.description !== mNode.description) {
      modifiedFields.push('คำอธิบายรายละเอียด');
    }
    if (!arraysEqual(dNode.inputs, mNode.inputs)) {
      modifiedFields.push('ข้อมูลนำเข้า (Inputs)');
    }
    if (!arraysEqual(dNode.outputs, mNode.outputs)) {
      modifiedFields.push('ผลลัพธ์ (Outputs)');
    }
    if (!arraysEqual(dNode.tools, mNode.tools)) {
      modifiedFields.push('เครื่องมือ/ระบบ (Tools)');
    }
    if (!arraysEqual(dNode.businessRules, mNode.businessRules)) {
      modifiedFields.push('เงื่อนไขธุรกิจ (Business Rules)');
    }

    if (modifiedFields.length > 0) {
      changes.push({
        id: `node-modified__${dNode.id}`,
        type: 'node-modified',
        code: dNode.code,
        title: dNode.title,
        detail: `แก้ไขรายละเอียด: ${modifiedFields.join(', ')}`,
        nodeId: dNode.id,
        itemStatus: 'pending',
      });
    }
    // Note: Dragging node position (x, y) or resizing box dimensions (width, height)
    // is saved directly and intentionally excluded from requiring Admin Approval.
  }

  // 2. Check Deleted Nodes
  for (const mNode of masterNodes) {
    if (!draftNodeMap.has(mNode.id)) {
      changes.push({
        id: `node-deleted__${mNode.id}`,
        type: 'node-deleted',
        code: mNode.code,
        title: mNode.title,
        detail: `ลบกล่องขั้นตอนออกจากผังงาน`,
        nodeId: mNode.id,
        itemStatus: 'pending',
      });
    }
  }

  // 3. Check Edges (Added, Deleted, Modified / Rerouted)
  const masterEdgeMap = new Map<string, ProcessEdge>();
  masterEdges.forEach((e) => masterEdgeMap.set(e.id, e));

  const draftEdgeMap = new Map<string, ProcessEdge>();
  draftEdges.forEach((e) => draftEdgeMap.set(e.id, e));

  const getEdgeDisplayLabel = (edge: ProcessEdge): { code: string; title: string } => {
    const src = draftNodeMap.get(edge.source) || masterNodeMap.get(edge.source);
    const tgt = draftNodeMap.get(edge.target) || masterNodeMap.get(edge.target);
    const srcCode = src?.code || edge.source;
    const tgtCode = tgt?.code || edge.target;
    const code = `${srcCode} ➔ ${tgtCode}`;
    const title = edge.label
      ? `เส้นเชื่อม "${edge.label}" (${src?.title || srcCode} ➔ ${tgt?.title || tgtCode})`
      : `เส้นเชื่อม ${src?.title || srcCode} ➔ ${tgt?.title || tgtCode}`;
    return { code, title };
  };

  for (const dEdge of draftEdges) {
    const mEdge = masterEdgeMap.get(dEdge.id);
    const { code, title } = getEdgeDisplayLabel(dEdge);

    if (!mEdge) {
      changes.push({
        id: `edge-added__${dEdge.id}`,
        type: 'edge-added',
        code,
        title,
        detail: `ลากเส้นเชื่อมใหม่ (${dEdge.sourceHandle || 'auto'} ➔ ${dEdge.targetHandle || 'auto'})`,
        edgeId: dEdge.id,
        itemStatus: 'pending',
      });
      continue;
    }

    const edgeMods: string[] = [];
    if (dEdge.source !== mEdge.source || dEdge.target !== mEdge.target) {
      edgeMods.push('เปลี่ยนกล่องต้นทาง/ปลายทาง');
    }
    if (
      (dEdge.sourceHandle || '') !== (mEdge.sourceHandle || '') ||
      (dEdge.targetHandle || '') !== (mEdge.targetHandle || '')
    ) {
      edgeMods.push(
        `ย้ายจุดต่อ (${mEdge.sourceHandle || 'auto'} ➔ ${mEdge.targetHandle || 'auto'} เป็น ${dEdge.sourceHandle || 'auto'} ➔ ${dEdge.targetHandle || 'auto'})`
      );
    }
    if ((dEdge.label || '') !== (mEdge.label || '')) {
      edgeMods.push(`เปลี่ยนป้ายชื่อเส้น ("${mEdge.label || '-'}" ➔ "${dEdge.label || '-'}")`);
    }
    if ((dEdge.type || 'default') !== (mEdge.type || 'default') || (dEdge.color || '') !== (mEdge.color || '')) {
      edgeMods.push(`เปลี่ยนสีเส้น`);
    }
    if ((dEdge.arrowType || 'end') !== (mEdge.arrowType || 'end')) {
      edgeMods.push(`เปลี่ยนรูปแบบหัวลูกศร`);
    }
    if ((dEdge.style || 'solid') !== (mEdge.style || 'solid')) {
      edgeMods.push(`เปลี่ยนรูปแบบเส้น (${mEdge.style || 'solid'} ➔ ${dEdge.style || 'solid'})`);
    }
    if (!waypointsEqual(dEdge.waypoints, mEdge.waypoints)) {
      edgeMods.push('ดัด/ขยับแนวเส้นเชื่อมบนกระดาน');
    }

    if (edgeMods.length > 0) {
      changes.push({
        id: `edge-modified__${dEdge.id}`,
        type: 'edge-modified',
        code,
        title,
        detail: edgeMods.join(', '),
        edgeId: dEdge.id,
        itemStatus: 'pending',
      });
    }
  }

  for (const mEdge of masterEdges) {
    if (!draftEdgeMap.has(mEdge.id)) {
      const { code, title } = getEdgeDisplayLabel(mEdge);
      changes.push({
        id: `edge-deleted__${mEdge.id}`,
        type: 'edge-deleted',
        code,
        title,
        detail: 'ลบเส้นเชื่อมออกจากผังงาน',
        edgeId: mEdge.id,
        itemStatus: 'pending',
      });
    }
  }

  // 4. Check Swimlane modifications
  const masterLaneMap = new Map<string, Swimlane>();
  masterSwimlanes.forEach((s) => masterLaneMap.set(s.id, s));

  for (const dLane of draftSwimlanes) {
    const mLane = masterLaneMap.get(dLane.id);
    if (mLane && Math.abs((dLane.height || 0) - (mLane.height || 0)) > 8) {
      changes.push({
        id: `swimlane-modified__${dLane.id}`,
        type: 'swimlane-modified',
        code: dLane.id.toUpperCase(),
        title: dLane.name,
        detail: `ปรับความสูงแถบทีม (${Math.round(mLane.height)} ➔ ${Math.round(dLane.height)} px)`,
        swimlaneId: dLane.id,
        itemStatus: 'pending',
      });
    }
  }

  return changes;
}

/**
 * Computes exact sets of Added / Modified / Deleted Edges and Nodes for visual highlighting
 * on FlowCanvas during Admin Approve Preview mode.
 */
export function computeApprovalCanvasHighlights(
  masterNodes: ProcessNode[],
  masterEdges: ProcessEdge[],
  draftNodes: ProcessNode[],
  draftEdges: ProcessEdge[],
  changesSummary: FlowChangeItem[] = [],
  spotlightMode: boolean = true
): ApprovalCanvasHighlights {
  const addedEdgeIds = new Set<string>();
  const modifiedEdgeIds = new Set<string>();
  const deletedEdges: ProcessEdge[] = [];
  const addedNodeIds = new Set<string>();
  const modifiedNodeIds = new Set<string>();

  const masterNodeMap = new Map<string, ProcessNode>();
  masterNodes.forEach((n) => masterNodeMap.set(n.id, n));

  const draftNodeMap = new Map<string, ProcessNode>();
  draftNodes.forEach((n) => draftNodeMap.set(n.id, n));

  const masterEdgeMap = new Map<string, ProcessEdge>();
  masterEdges.forEach((e) => masterEdgeMap.set(e.id, e));

  const draftEdgeMap = new Map<string, ProcessEdge>();
  draftEdges.forEach((e) => draftEdgeMap.set(e.id, e));

  // Filter out rejected items so rejected changes aren't highlighted as active changes
  const activeSummary = changesSummary.filter((c) => c.itemStatus !== 'rejected');

  // 1. Direct structural comparison between Master Flow and Preview Flow
  for (const dEdge of draftEdges) {
    const mEdge = masterEdgeMap.get(dEdge.id);
    if (!mEdge) {
      addedEdgeIds.add(dEdge.id);
    } else {
      const isMod =
        dEdge.source !== mEdge.source ||
        dEdge.target !== mEdge.target ||
        (dEdge.sourceHandle || '') !== (mEdge.sourceHandle || '') ||
        (dEdge.targetHandle || '') !== (mEdge.targetHandle || '') ||
        (dEdge.label || '') !== (mEdge.label || '') ||
        (dEdge.type || 'default') !== (mEdge.type || 'default') ||
        (dEdge.color || '') !== (mEdge.color || '') ||
        (dEdge.arrowType || 'end') !== (mEdge.arrowType || 'end') ||
        (dEdge.style || 'solid') !== (mEdge.style || 'solid') ||
        !waypointsEqual(dEdge.waypoints, mEdge.waypoints);
      if (isMod) {
        modifiedEdgeIds.add(dEdge.id);
      }
    }
  }

  for (const mEdge of masterEdges) {
    if (!draftEdgeMap.has(mEdge.id)) {
      const hasExplicitDeletes = activeSummary.some(
        (c) => c.type === 'edge-deleted' || c.type === 'node-deleted'
      );
      if (changesSummary.length === 0 || hasExplicitDeletes) {
        const isDeletedInSummary =
          changesSummary.length === 0 ||
          activeSummary.some(
            (c) =>
              (c.type === 'edge-deleted' && c.edgeId === mEdge.id) ||
              (c.type === 'node-deleted' &&
                (c.nodeId === mEdge.source || c.nodeId === mEdge.target))
          );
        if (isDeletedInSummary) {
          deletedEdges.push(mEdge);
        }
      }
    }
  }

  for (const dNode of draftNodes) {
    const mNode = masterNodeMap.get(dNode.id);
    if (!mNode) {
      addedNodeIds.add(dNode.id);
    } else {
      const contentMod =
        dNode.title !== mNode.title ||
        dNode.code !== mNode.code ||
        dNode.type !== mNode.type ||
        dNode.swimlaneId !== mNode.swimlaneId ||
        (dNode.sla || '') !== (mNode.sla || '') ||
        dNode.description !== mNode.description ||
        !arraysEqual(dNode.inputs, mNode.inputs) ||
        !arraysEqual(dNode.outputs, mNode.outputs) ||
        !arraysEqual(dNode.tools, mNode.tools) ||
        !arraysEqual(dNode.businessRules, mNode.businessRules);
      if (contentMod) {
        modifiedNodeIds.add(dNode.id);
      }
    }
  }

  // 2. Also incorporate explicit IDs or code matches from activeSummary
  const edgeByCodePair = new Map<string, string>();
  draftEdges.forEach((e) => {
    const sNode = draftNodeMap.get(e.source) || masterNodeMap.get(e.source);
    const tNode = draftNodeMap.get(e.target) || masterNodeMap.get(e.target);
    if (sNode && tNode) {
      edgeByCodePair.set(`${sNode.code} ➔ ${tNode.code}`, e.id);
    }
  });

  const nodeByCode = new Map<string, string>();
  draftNodes.forEach((n) => nodeByCode.set(n.code, n.id));

  for (const ch of activeSummary) {
    if (ch.type === 'edge-added') {
      const resolvedId = ch.edgeId || (ch.code ? edgeByCodePair.get(ch.code) : undefined);
      if (resolvedId && draftEdgeMap.has(resolvedId)) {
        addedEdgeIds.add(resolvedId);
        modifiedEdgeIds.delete(resolvedId);
      }
    } else if (ch.type === 'edge-modified') {
      const resolvedId = ch.edgeId || (ch.code ? edgeByCodePair.get(ch.code) : undefined);
      if (resolvedId && draftEdgeMap.has(resolvedId) && !addedEdgeIds.has(resolvedId)) {
        modifiedEdgeIds.add(resolvedId);
      }
    } else if (ch.type === 'node-added') {
      const resolvedId = ch.nodeId || (ch.code ? nodeByCode.get(ch.code) : undefined);
      if (resolvedId && draftNodeMap.has(resolvedId)) {
        addedNodeIds.add(resolvedId);
        modifiedNodeIds.delete(resolvedId);
      }
    } else if (ch.type === 'node-modified') {
      const resolvedId = ch.nodeId || (ch.code ? nodeByCode.get(ch.code) : undefined);
      if (resolvedId && draftNodeMap.has(resolvedId) && !addedNodeIds.has(resolvedId)) {
        modifiedNodeIds.add(resolvedId);
      }
    }
  }

  return {
    isActive: true,
    spotlightMode,
    addedEdgeIds,
    modifiedEdgeIds,
    deletedEdges,
    addedNodeIds,
    modifiedNodeIds,
  };
}

/**
 * Smart Multi-User & Granular Per-Item Delta Merge:
 * Merges a FlowApprovalRequest (or a selected subset of its FlowChangeItems via `allowedItemKeys`)
 * onto the current official Master Flow so that:
 * 1) Concurrent edits by User A and User B on the same Section never overwrite each other.
 * 2) Admin can approve individual change items one-by-one or approve all items for a user.
 */
export function mergeApprovalRequestWithMaster(
  masterNodes: ProcessNode[],
  masterEdges: ProcessEdge[],
  masterSwimlanes: Swimlane[],
  req: FlowApprovalRequest,
  allowedItemKeys?: Set<string>
): { nodes: ProcessNode[]; edges: ProcessEdge[]; swimlanes: Swimlane[] } {
  const summary = req.changesSummary || [];
  const hasExplicitIds = summary.some(
    (c) => Boolean(c.nodeId || c.edgeId || c.swimlaneId || c.type === 'swimlane-modified')
  );

  // If this request has no granular change tracking and no selective filter, return snapshot as-is
  if (!hasExplicitIds || masterNodes.length === 0) {
    return {
      nodes: req.nodes,
      edges: req.edges,
      swimlanes: req.swimlanes,
    };
  }

  const reqNodeMap = new Map<string, ProcessNode>();
  req.nodes.forEach((n) => reqNodeMap.set(n.id, n));

  const reqEdgeMap = new Map<string, ProcessEdge>();
  req.edges.forEach((e) => reqEdgeMap.set(e.id, e));

  const addedNodeIds = new Set<string>();
  const modifiedContentNodeIds = new Set<string>();
  const movedPositionNodeIds = new Set<string>();
  const deletedNodeIds = new Set<string>();
  const addedEdgeIds = new Set<string>();
  const modifiedEdgeIds = new Set<string>();
  const deletedEdgeIds = new Set<string>();
  const modifiedSwimlaneIds = new Set<string>();
  let allSwimlanesModified = false;

  summary.forEach((ch, idx) => {
    const key = getChangeItemKey(ch, idx);
    if (allowedItemKeys) {
      if (!allowedItemKeys.has(key)) return;
    } else {
      // When previewing or approving all remaining items, skip explicitly rejected items
      if (ch.itemStatus === 'rejected') return;
    }

    if (ch.type === 'node-added' && ch.nodeId) addedNodeIds.add(ch.nodeId);
    if (ch.type === 'node-modified' && ch.nodeId) modifiedContentNodeIds.add(ch.nodeId);
    if (ch.type === 'node-moved' && ch.nodeId) movedPositionNodeIds.add(ch.nodeId);
    if (ch.type === 'node-deleted' && ch.nodeId) deletedNodeIds.add(ch.nodeId);
    if (ch.type === 'edge-added' && ch.edgeId) addedEdgeIds.add(ch.edgeId);
    if (ch.type === 'edge-modified' && ch.edgeId) modifiedEdgeIds.add(ch.edgeId);
    if (ch.type === 'edge-deleted' && ch.edgeId) deletedEdgeIds.add(ch.edgeId);
    if (ch.type === 'swimlane-modified') {
      if (ch.swimlaneId) modifiedSwimlaneIds.add(ch.swimlaneId);
      else allSwimlanesModified = true;
    }
  });

  // If an added edge references a newly added node from the same request, ensure that endpoint node is included so the edge is not orphaned
  for (const edgeId of addedEdgeIds) {
    const rEdge = reqEdgeMap.get(edgeId);
    if (rEdge) {
      if (!masterNodes.some((n) => n.id === rEdge.source) && reqNodeMap.has(rEdge.source)) {
        addedNodeIds.add(rEdge.source);
      }
      if (!masterNodes.some((n) => n.id === rEdge.target) && reqNodeMap.has(rEdge.target)) {
        addedNodeIds.add(rEdge.target);
      }
    }
  }

  // 1. Merge Nodes: Keep Master nodes (unless deleted), apply content and/or position modifications selectively
  const mergedNodes: ProcessNode[] = [];
  const usedNodeIds = new Set<string>();
  const usedCodes = new Set<string>();

  for (const mNode of masterNodes) {
    if (deletedNodeIds.has(mNode.id)) continue;

    const rNode = reqNodeMap.get(mNode.id);
    const hasContentMod = modifiedContentNodeIds.has(mNode.id) && Boolean(rNode);

    let finalNode: ProcessNode;
    if (hasContentMod && rNode) {
      finalNode = { ...rNode };
    } else if (rNode) {
      // Position and dimensions do not require approval, so always preserve latest coordinates
      finalNode = {
        ...mNode,
        x: rNode.x,
        y: rNode.y,
        width: rNode.width,
        height: rNode.height,
      };
    } else {
      finalNode = { ...mNode };
    }

    mergedNodes.push(finalNode);
    usedNodeIds.add(finalNode.id);
    usedCodes.add(finalNode.code);
  }

  // Append newly added nodes from this request (auto-resolving code collisions if another user added same code concurrently)
  const sectionNum = req.sectionId.replace(/^(res-)?section-/, '');
  for (const rNode of req.nodes) {
    if (addedNodeIds.has(rNode.id) && !usedNodeIds.has(rNode.id)) {
      let safeCode = rNode.code;
      if (usedCodes.has(safeCode)) {
        const highestNum = mergedNodes.reduce((max, n) => {
          const parts = n.code.split('.');
          const last = parseInt(parts[parts.length - 1], 10);
          return isNaN(last) ? max : Math.max(max, last);
        }, 0);
        safeCode = `S${sectionNum}.${highestNum + 1}`;
      }
      const addedClone: ProcessNode = {
        ...rNode,
        code: safeCode,
      };
      mergedNodes.push(addedClone);
      usedNodeIds.add(addedClone.id);
      usedCodes.add(addedClone.code);
    }
  }

  // 2. Merge Edges: Keep Master edges (unless deleted), apply modifications, append new edges
  const mergedEdges: ProcessEdge[] = [];
  const usedEdgeIds = new Set<string>();

  for (const mEdge of masterEdges) {
    if (deletedEdgeIds.has(mEdge.id)) continue;
    const finalEdge =
      modifiedEdgeIds.has(mEdge.id) && reqEdgeMap.has(mEdge.id)
        ? { ...reqEdgeMap.get(mEdge.id)! }
        : { ...mEdge };
    if (usedNodeIds.has(finalEdge.source) && usedNodeIds.has(finalEdge.target)) {
      mergedEdges.push(finalEdge);
      usedEdgeIds.add(finalEdge.id);
    }
  }

  for (const rEdge of req.edges) {
    if (addedEdgeIds.has(rEdge.id) && !usedEdgeIds.has(rEdge.id)) {
      if (usedNodeIds.has(rEdge.source) && usedNodeIds.has(rEdge.target)) {
        const duplicateRoute = mergedEdges.some(
          (e) =>
            e.source === rEdge.source &&
            e.target === rEdge.target &&
            (e.sourceHandle || 'right') === (rEdge.sourceHandle || 'right') &&
            (e.targetHandle || 'left') === (rEdge.targetHandle || 'left')
        );
        if (!duplicateRoute) {
          mergedEdges.push({ ...rEdge });
          usedEdgeIds.add(rEdge.id);
        }
      }
    }
  }

  // 3. Synchronize upstreamIds & downstreamIds on all mergedNodes
  const syncedNodes = mergedNodes.map((n) => {
    const up = mergedEdges.filter((e) => e.target === n.id).map((e) => e.source);
    const down = mergedEdges.filter((e) => e.source === n.id).map((e) => e.target);
    return {
      ...n,
      upstreamIds: Array.from(new Set(up)),
      downstreamIds: Array.from(new Set(down)),
    };
  });

  // 4. Merge Swimlanes
  let mergedSwimlanes = masterSwimlanes;
  if (allSwimlanesModified) {
    mergedSwimlanes = req.swimlanes;
  } else if (modifiedSwimlaneIds.size > 0) {
    const reqLaneMap = new Map<string, Swimlane>();
    req.swimlanes.forEach((l) => reqLaneMap.set(l.id, l));
    mergedSwimlanes = masterSwimlanes.map((mLane) =>
      modifiedSwimlaneIds.has(mLane.id) && reqLaneMap.has(mLane.id)
        ? { ...reqLaneMap.get(mLane.id)! }
        : mLane
    );
  }

  return {
    nodes: syncedNodes,
    edges: mergedEdges,
    swimlanes: mergedSwimlanes,
  };
}

/**
 * Formats a clean notification message ready to paste into Microsoft Teams / Line / Slack
 * so the User can notify the Admin & Team about what they modified.
 */
export function formatTeamsApprovalMessage(params: {
  sectionId?: SectionId | string;
  sectionCode: string;
  sectionTitle: string;
  requesterUsername?: string;
  requesterDisplayName: string;
  requesterDepartment: string;
  requesterNote: string;
  changesSummary: FlowChangeItem[];
  createdAt?: string;
}): string {
  const timeStr =
    params.createdAt ||
    new Date().toLocaleString('th-TH', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

  const modeLabel = params.sectionId
    ? getFlowModeLabel(getFlowModeFromSectionId(params.sectionId))
    : undefined;

  const lines: string[] = [
    `📢 [ขออนุมัติแก้ไขผังงาน SolEn Master Process]`,
    ...(modeLabel ? [`• โหมดผังงาน: ${modeLabel}`] : []),
    `• ส่วนงาน: ${params.sectionCode} - ${params.sectionTitle}`,
    `• ผู้ขออนุมัติ: ${params.requesterDisplayName} (${params.requesterDepartment})`,
    `• เวลาที่ส่ง: ${timeStr}`,
  ];

  if (params.requesterNote.trim()) {
    lines.push(`• หมายเหตุการแก้ไข: ${params.requesterNote.trim()}`);
  }

  lines.push(`• รายการจุดที่ปรับแต่ง (${params.changesSummary.length} รายการ):`);
  params.changesSummary.slice(0, 12).forEach((ch, idx) => {
    const prefix = ch.code ? `[${ch.code}] ` : '';
    lines.push(`  ${idx + 1}. ${prefix}${ch.title} — ${ch.detail}`);
  });
  if (params.changesSummary.length > 12) {
    lines.push(`  ...และอีก ${params.changesSummary.length - 12} รายการ`);
  }

  lines.push(`👉 รบกวน Admin เข้าไปตรวจสอบและกด Approve ในระบบ SolEn Master Process ด้วยครับ`);
  return lines.join('\n');
}

// ============================================================================
// Per-User Draft Storage (so non-Admin edits stay in Draft without overwriting Master Flow)
// ============================================================================
const getDraftKey = (userId: string, sectionId: SectionId) =>
  `solen_user_draft_v10_${userId}_${sectionId}`;

export function saveUserSectionDraft(
  userId: string,
  sectionId: SectionId,
  nodes: ProcessNode[],
  edges: ProcessEdge[],
  swimlanes: Swimlane[]
): void {
  try {
    const payload = {
      updatedAt: new Date().toLocaleTimeString('th-TH', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      nodes,
      edges,
      swimlanes,
    };
    localStorage.setItem(getDraftKey(userId, sectionId), JSON.stringify(payload));
  } catch (err) {
    console.warn('Failed to save user draft:', err);
  }
}

export function loadUserSectionDraft(
  userId: string,
  sectionId: SectionId
): { nodes: ProcessNode[]; edges: ProcessEdge[]; swimlanes: Swimlane[]; updatedAt: string } | null {
  try {
    const raw = localStorage.getItem(getDraftKey(userId, sectionId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      Array.isArray(parsed.nodes) &&
      parsed.nodes.length > 0 &&
      Array.isArray(parsed.edges) &&
      Array.isArray(parsed.swimlanes)
    ) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export function clearUserSectionDraft(userId: string, sectionId: SectionId): void {
  try {
    localStorage.removeItem(getDraftKey(userId, sectionId));
  } catch {
    // ignore
  }
}
