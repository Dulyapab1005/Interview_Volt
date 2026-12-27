import { FlowMode, SectionId, ProcessNode, Swimlane } from '../types';
import { ALL_NODES, RESIDENTIAL_ALL_NODES, ALL_SECTIONS_LIST, RESIDENTIAL_SECTIONS_LIST } from './allSectionsData';

export interface ResolvedNodeRef {
  raw: string;
  code: string;
  title: string;
  sectionId: SectionId;
  sectionCode: string;
  nodeId: string;
  swimlaneName?: string;
  flowMode: FlowMode;
}

export type DynamicSectionsMap = Record<
  string,
  {
    nodes?: ProcessNode[];
    swimlanes?: Swimlane[];
    edges?: any[];
  }
>;

/**
 * Helper to get all current nodes for a given flow mode, merging dynamic overrides with defaults
 */
export function getMergedSectionNodes(
  mode: FlowMode = 'cni',
  dynamicSectionsMap?: DynamicSectionsMap
): Array<{
  node: ProcessNode;
  sectionId: SectionId;
  sectionCode: string;
  swimlaneName: string;
  citationId: string;
}> {
  const sections = mode === 'residential' ? RESIDENTIAL_SECTIONS_LIST : ALL_SECTIONS_LIST;
  const result: Array<{
    node: ProcessNode;
    sectionId: SectionId;
    sectionCode: string;
    swimlaneName: string;
    citationId: string;
  }> = [];

  for (const sec of sections) {
    const secNum = (sec.meta?.id || sec.meta?.code || '').match(/\d+/)?.[0] || '1';
    const secKey = mode === 'residential' ? `res-section-${secNum}` : `section-${secNum}`;
    const override = dynamicSectionsMap?.[secKey] || dynamicSectionsMap?.[sec.meta.id];

    const nodes = (override?.nodes && Array.isArray(override.nodes) && override.nodes.length > 0)
      ? override.nodes
      : sec.nodes;
    const swimlanes = (override?.swimlanes && Array.isArray(override.swimlanes) && override.swimlanes.length > 0)
      ? override.swimlanes
      : sec.swimlanes;

    for (const node of nodes) {
      const lane = swimlanes.find((l) => l.id === node.swimlaneId);
      const laneName = lane?.name || node.swimlaneId || 'ทีมงาน';
      const nodeNum = node.code.includes('.')
        ? node.code.split('.')[1].padStart(2, '0')
        : node.code.padStart(2, '0');
      const citationId = `${mode === 'residential' ? 'RES-' : ''}S0${secNum}-${nodeNum}`;

      result.push({
        node,
        sectionId: secKey as SectionId,
        sectionCode: sec.meta.code,
        swimlaneName: laneName,
        citationId,
      });
    }
  }

  return result;
}

/**
 * Resolves a node mention like "[S01-01]", "[1.01]", "[node-1-1]", or "[RES-S02-03]"
 * to its corresponding SectionId and NodeId in SolEn Master Process.
 * Supports dynamic section overrides so newly edited nodes resolve correctly.
 */
export function resolveNodeReference(
  refText: string,
  defaultMode: FlowMode = 'cni',
  dynamicSectionsMap?: DynamicSectionsMap
): ResolvedNodeRef | null {
  const clean = refText.replace(/[\[\]]/g, '').trim();
  const isExplicitRes = clean.toLowerCase().startsWith('res') || clean.toLowerCase().includes('residential');
  const targetMode: FlowMode = isExplicitRes ? 'residential' : defaultMode;

  const merged = getMergedSectionNodes(targetMode, dynamicSectionsMap);

  // 1. Try matching by exact ID (e.g. node-1-2 or node-res-1-2)
  const byId = merged.find((item) => item.node.id.toLowerCase() === clean.toLowerCase());
  if (byId) {
    return {
      raw: refText,
      code: byId.node.code,
      title: byId.node.title,
      sectionId: byId.sectionId,
      sectionCode: byId.sectionCode,
      nodeId: byId.node.id,
      swimlaneName: byId.swimlaneName,
      flowMode: targetMode,
    };
  }

  // 2. Try matching by section-formatted code e.g. "S01-01", "S1-01", "S02-04", "1.01", "201"
  const secCodeMatch = clean.match(/(?:section|sec|s)?0?([1-6])[-._\s]*(?:node[-_]?)?([0-9]{1,3})/i);
  if (secCodeMatch) {
    const secNum = secCodeMatch[1];
    let nodeSeqRaw = parseInt(secCodeMatch[2], 10);
    if (nodeSeqRaw > 100 && String(nodeSeqRaw).startsWith(secNum)) {
      nodeSeqRaw = parseInt(String(nodeSeqRaw).slice(1), 10);
    }
    const nodeSeq = nodeSeqRaw;
    const targetSectionId = (targetMode === 'residential' ? `res-section-${secNum}` : `section-${secNum}`) as SectionId;

    const secMerged = merged.filter((item) => item.sectionId === targetSectionId);
    const formattedCode = `${secNum}.${String(nodeSeq).padStart(2, '0')}`;
    const formattedCodeAlt = `${secNum}.${nodeSeq}`;

    const byCode = secMerged.find(
      (item) => item.node.code === formattedCode || item.node.code === formattedCodeAlt || item.node.code === String(nodeSeq)
    );
    if (byCode) {
      return {
        raw: refText,
        code: byCode.node.code,
        title: byCode.node.title,
        sectionId: byCode.sectionId,
        sectionCode: byCode.sectionCode,
        nodeId: byCode.node.id,
        swimlaneName: byCode.swimlaneName,
        flowMode: targetMode,
      };
    }

    const byIdPattern = secMerged.find(
      (item) => item.node.id === `node-${secNum}-${nodeSeq}` || item.node.id === `node-res-${secNum}-${nodeSeq}`
    );
    if (byIdPattern) {
      return {
        raw: refText,
        code: byIdPattern.node.code,
        title: byIdPattern.node.title,
        sectionId: byIdPattern.sectionId,
        sectionCode: byIdPattern.sectionCode,
        nodeId: byIdPattern.node.id,
        swimlaneName: byIdPattern.swimlaneName,
        flowMode: targetMode,
      };
    }
  }

  // 3. Fallback matching by code directly (e.g. "1.06" without section prefix)
  const codeDirectMatch = clean.match(/^([1-6])\.([0-9]{1,2})$/);
  if (codeDirectMatch) {
    const directFound = merged.find((item) => item.node.code === clean);
    if (directFound) {
      return {
        raw: refText,
        code: directFound.node.code,
        title: directFound.node.title,
        sectionId: directFound.sectionId,
        sectionCode: directFound.sectionCode,
        nodeId: directFound.node.id,
        swimlaneName: directFound.swimlaneName,
        flowMode: targetMode,
      };
    }
  }

  // 4. Try matching title substring
  if (clean.length >= 4) {
    const byTitle = merged.find((item) => item.node.title.toLowerCase().includes(clean.toLowerCase()));
    if (byTitle) {
      return {
        raw: refText,
        code: byTitle.node.code,
        title: byTitle.node.title,
        sectionId: byTitle.sectionId,
        sectionCode: byTitle.sectionCode,
        nodeId: byTitle.node.id,
        swimlaneName: byTitle.swimlaneName,
        flowMode: targetMode,
      };
    }
  }

  return null;
}

/**
 * Parses assistant text and extracts node citations [S0X-YY] or [Node-X-Y]
 */
export function extractNodeCitations(
  text: string,
  flowMode: FlowMode = 'cni',
  dynamicSectionsMap?: DynamicSectionsMap
): ResolvedNodeRef[] {
  const matches = text.match(/\[([A-Za-z0-9_.-]+)\]/g);
  if (!matches) return [];

  const seenIds = new Set<string>();
  const results: ResolvedNodeRef[] = [];

  for (const m of matches) {
    const resolved = resolveNodeReference(m, flowMode, dynamicSectionsMap);
    if (resolved && !seenIds.has(`${resolved.sectionId}:${resolved.nodeId}`)) {
      seenIds.add(`${resolved.sectionId}:${resolved.nodeId}`);
      results.push(resolved);
    }
  }

  return results;
}

/**
 * Builds the comprehensive Knowledge Base text for Gemini system instructions.
 * Dynamically overlays updated flow chart sections (from server database or client edits).
 */
export function buildSolEnProcessKnowledge(
  mode: FlowMode = 'cni',
  currentSectionId?: string,
  dynamicSectionsMap?: DynamicSectionsMap
): string {
  const sections = mode === 'residential' ? RESIDENTIAL_SECTIONS_LIST : ALL_SECTIONS_LIST;
  const modeTitle = mode === 'residential' ? 'Residential (บ้านพักอาศัย)' : 'C&I (Commercial & Industrial)';

  const lines: string[] = [
    `# SOLEN MASTER PROCESS KNOWLEDGE BASE (LIVE & UP-TO-DATE)`,
    `Current Active Mode: ${modeTitle}`,
    `This is the official, real-time Standard Operating Procedure (SOP) knowledge base for SolEn Co., Ltd.`,
    `CRITICAL INSTRUCTION: All information below reflects the latest saved flowchart state from the database. Any updated numbers, SLAs, timelines (e.g., Follow-up days), or steps ALWAYS take absolute precedence over previous assumptions.`,
    ``,
    `## SECTIONS OVERVIEW:`,
  ];

  const activeSecNum = currentSectionId ? (currentSectionId.match(/\d+/)?.[0] || '') : '';

  for (const sec of sections) {
    const secNum = (sec.meta?.id || sec.meta?.code || '').match(/\d+/)?.[0] || '1';
    const isFocusSection = !activeSecNum || activeSecNum === secNum;
    const secKey = mode === 'residential' ? `res-section-${secNum}` : `section-${secNum}`;

    const override = dynamicSectionsMap?.[secKey] || dynamicSectionsMap?.[sec.meta.id];
    const nodes = (override?.nodes && Array.isArray(override.nodes) && override.nodes.length > 0)
      ? override.nodes
      : sec.nodes;
    const swimlanes = (override?.swimlanes && Array.isArray(override.swimlanes) && override.swimlanes.length > 0)
      ? override.swimlanes
      : sec.swimlanes;
    const edges: any[] = (override?.edges && Array.isArray(override.edges))
      ? override.edges
      : (sec.edges || []);

    lines.push(`### SECTION ${secNum}: ${sec.meta.title}`);
    lines.push(`- Summary: ${sec.meta.description}`);
    lines.push(`- Nodes (Total ${nodes.length} ขั้นตอน, ${edges.length} เส้นเชื่อมต่อความสัมพันธ์):`);

    // Node lookup map for fast citation resolution
    const nodeLookup = new Map<string, ProcessNode>();
    nodes.forEach((n) => nodeLookup.set(n.id, n));

    for (const node of nodes) {
      const lane = swimlanes.find((l) => l.id === node.swimlaneId);
      const laneName = lane?.name || node.swimlaneId || 'ทีมงาน';
      const sla = node.sla ? ` | SLA: ${node.sla}` : '';
      const titleTimeMatch = node.title.match(/(?:หลัง|ภายใน|ราวๆ|ประมาณ)?\s*(\d+)\s*(วัน|นาที|ชม\.|ชั่วโมง)/i);
      const titleTimeNote = (titleTimeMatch && (!node.sla || !node.sla.includes(titleTimeMatch[1])))
        ? ` [กำหนดเวลาตามชื่อขั้นตอนล่าสุด: "${titleTimeMatch[0]}"]`
        : '';

      const nodeNum = node.code.includes('.')
        ? node.code.split('.')[1].padStart(2, '0')
        : node.code.padStart(2, '0');
      const citationId = `${mode === 'residential' ? 'RES-' : ''}S0${secNum}-${nodeNum}`;

      lines.push(`  * [${citationId}] ${node.code}: "${node.title}" (${laneName})${sla}${titleTimeNote}`);
      if (node.tools && node.tools.length > 0) {
        lines.push(`    - เครื่องมือ: ${node.tools.join(', ')}`);
      }

      // Outgoing edges (Next Steps / เส้นเชื่อมต่อไปยัง)
      const outgoing = edges.filter((e) => e.source === node.id);
      if (outgoing.length > 0) {
        const nextSteps = outgoing.map((e) => {
          const targetNode = nodeLookup.get(e.target);
          if (targetNode) {
            const targetNum = targetNode.code.includes('.')
              ? targetNode.code.split('.')[1].padStart(2, '0')
              : targetNode.code.padStart(2, '0');
            const targetCitation = `[${mode === 'residential' ? 'RES-' : ''}S0${secNum}-${targetNum}]`;
            const cond = e.label ? ` (เงื่อนไข: "${e.label}")` : '';
            return `${targetCitation} ${targetNode.code}: ${targetNode.title}${cond}`;
          }
          return `${e.target}${e.label ? ` (เงื่อนไข: "${e.label}")` : ''}`;
        });
        lines.push(`    - ลำดับถัดไป (Next Steps): ${nextSteps.join(' | ')}`);
      }

      // Incoming edges (Previous Steps / รับช่วงต่อจาก)
      const incoming = edges.filter((e) => e.target === node.id);
      if (incoming.length > 0) {
        const prevSteps = incoming.map((e) => {
          const srcNode = nodeLookup.get(e.source);
          if (srcNode) {
            const srcNum = srcNode.code.includes('.')
              ? srcNode.code.split('.')[1].padStart(2, '0')
              : srcNode.code.padStart(2, '0');
            const srcCitation = `[${mode === 'residential' ? 'RES-' : ''}S0${secNum}-${srcNum}]`;
            const cond = e.label ? ` (เงื่อนไข: "${e.label}")` : '';
            return `${srcCitation} ${srcNode.code}: ${srcNode.title}${cond}`;
          }
          return `${e.source}${e.label ? ` (เงื่อนไข: "${e.label}")` : ''}`;
        });
        lines.push(`    - รับช่วงต่อจาก (Previous Steps): ${prevSteps.join(' | ')}`);
      }

      if (activeSecNum ? isFocusSection : true) {
        if (node.description && node.description !== node.title) {
          lines.push(`    - รายละเอียด: ${node.description.slice(0, 160)}`);
        }
        if (node.businessRules && node.businessRules.length > 0) {
          lines.push(`    - กฎ: ${node.businessRules.slice(0, 2).join('; ').slice(0, 160)}`);
        }
      }
    }
  }

  return lines.join('\n');
}

/**
 * Intelligent Semantic Fallback answer generator if Gemini API key is missing or offline.
 * Dynamically queries live merged flow nodes so answers are always up-to-date with current edits!
 */
export function generateLocalFallbackAnswer(
  query: string,
  flowMode: FlowMode = 'cni',
  dynamicSectionsMap?: DynamicSectionsMap,
  history?: Array<{ role: string; content: string }>
): { answer: string; citations: ResolvedNodeRef[] } {
  const q = query.toLowerCase();
  const isRes = flowMode === 'residential';
  const prefix = isRes ? 'RES-S0' : 'S0';

  const merged = getMergedSectionNodes(flowMode, dynamicSectionsMap);

  // 1. Dynamic Check: Does query ask about a specific node code e.g. "1.06", "1.01", "2.04"?
  const codeMatch = q.match(/(?:ขั้นตอน|ข้อ|node|โหนด)?\s*([1-6]\.[0-9]{1,2})/i);
  if (codeMatch) {
    const targetCode = codeMatch[1];
    const item = merged.find((m) => m.node.code === targetCode);
    if (item) {
      const n = item.node;
      const secNum = item.sectionCode.match(/\d+/)?.[0] || '1';
      const secKey = isRes ? `res-section-${secNum}` : `section-${secNum}`;
      const override = dynamicSectionsMap?.[secKey] || dynamicSectionsMap?.[item.sectionId];
      const defaultSec = (isRes ? RESIDENTIAL_SECTIONS_LIST : ALL_SECTIONS_LIST).find(
        (s) => s.meta.id === item.sectionId || s.meta.code === item.sectionCode
      );
      const secEdges: any[] = (override?.edges && Array.isArray(override.edges)) ? override.edges : (defaultSec?.edges || []);
      const secNodes: ProcessNode[] = (override?.nodes && Array.isArray(override.nodes)) ? override.nodes : (defaultSec?.nodes || []);

      const outgoing = secEdges.filter((e) => e.source === n.id);
      const incoming = secEdges.filter((e) => e.target === n.id);

      const nextStepsList = outgoing.map((e) => {
        const targetNode = secNodes.find((tn) => tn.id === e.target);
        const cond = e.label ? ` (เงื่อนไข: "${e.label}")` : '';
        if (targetNode) {
          const tNum = targetNode.code.includes('.') ? targetNode.code.split('.')[1].padStart(2, '0') : targetNode.code.padStart(2, '0');
          return `[${prefix}${secNum}-${tNum}] ${targetNode.code}: ${targetNode.title}${cond}`;
        }
        return `${e.target}${cond}`;
      });

      const prevStepsList = incoming.map((e) => {
        const srcNode = secNodes.find((sn) => sn.id === e.source);
        const cond = e.label ? ` (เงื่อนไข: "${e.label}")` : '';
        if (srcNode) {
          const sNum = srcNode.code.includes('.') ? srcNode.code.split('.')[1].padStart(2, '0') : srcNode.code.padStart(2, '0');
          return `[${prefix}${secNum}-${sNum}] ${srcNode.code}: ${srcNode.title}${cond}`;
        }
        return `${e.source}${cond}`;
      });

      const text = `ในกระบวนการทำงานของระบบ SolEn (${isRes ? 'Residential' : 'C&I'}) ข้อมูลของขั้นตอน **[${item.citationId}] ${n.code}: ${n.title}** ล่าสุดมีดังนี้ครับ:

- **ชื่อขั้นตอน:** ${n.title}
- **ผู้รับผิดชอบ:** ทีม ${item.swimlaneName}
${n.sla ? `- **กำหนดเวลา (SLA):** **${n.sla}**` : ''}
${n.description ? `- **รายละเอียดงาน:** ${n.description}` : ''}
${nextStepsList.length > 0 ? `- **เชื่อมต่อไปยัง (Next Steps):**\n  * ${nextStepsList.join('\n  * ')}` : ''}
${prevStepsList.length > 0 ? `- **รับช่วงต่อจาก (Previous Steps):**\n  * ${prevStepsList.join('\n  * ')}` : ''}
${n.tools?.length ? `- **เครื่องมือ/ระบบ:** ${n.tools.join(', ')}` : ''}
${n.inputs?.length ? `- **ข้อมูลนำเข้า (Inputs):** ${n.inputs.join('; ')}` : ''}
${n.outputs?.length ? `- **ผลลัพธ์ (Outputs):** ${n.outputs.join('; ')}` : ''}
${n.businessRules?.length ? `- **กฎธุรกิจ/เงื่อนไข:** ${n.businessRules.join('; ')}` : ''}

💡 *คุณสามารถคลิกที่ป้าย [${item.citationId}] ด้านบนเพื่อเปิดดูตำแหน่งจริงในแผนผังผังงานได้ทันทีครับ*`;
      return {
        answer: text,
        citations: extractNodeCitations(text, flowMode, dynamicSectionsMap),
      };
    }
  }

  // 2. Dynamic Check: Does query ask about Follow-up / ติดตามผล?
  if (q.includes('follow up') || q.includes('follow-up') || q.includes('ติดตามผล') || (q.includes('กี่วัน') && q.includes('ตาม'))) {
    const followUpItems = merged.filter(
      (m) =>
        m.node.title.toLowerCase().includes('follow up') ||
        m.node.title.toLowerCase().includes('ติดตามผล') ||
        (m.node.description && m.node.description.toLowerCase().includes('follow up'))
    );

    if (followUpItems.length > 0) {
      const primaryItem = followUpItems[0];
      const n = primaryItem.node;
      const text = `ตามผังกระบวนการทำงาน SolEn (${isRes ? 'Residential' : 'C&I'}) ฉบับล่าสุด:

- **ขั้นตอน [${primaryItem.citationId}]:** **${n.title}**
- **กำหนดเวลา (SLA):** **${n.sla || 'ตามที่ระบุในผัง'}**
- **ผู้รับผิดชอบ:** ทีม ${primaryItem.swimlaneName}
- **รายละเอียดการทำงาน:** ${n.description || n.title}
${n.businessRules?.length ? `- **กฎระเบียบปฏิบัติ:** ${n.businessRules.join('; ')}` : ''}

💡 *ข้อมูลนี้ถูกดึงมาจากแผนผังเวอร์ชันล่าสุดที่บันทึกไว้ในระบบครับ*`;
      return {
        answer: text,
        citations: extractNodeCitations(text, flowMode, dynamicSectionsMap),
      };
    }
  }

  // 3. Context & Multi-turn Aware: Sales / Sales Engineer role
  if (
    q.includes('sale') ||
    q.includes('sales') ||
    q.includes('เซล') ||
    q.includes('ฝ่ายขาย') ||
    q.includes('se ') ||
    q.includes('sales engineer')
  ) {
    const historyText = Array.isArray(history) ? history.map((h) => h.content).join(' ') : '';
    const isPostPaymentOrLater =
      q.includes('หลังจาก') ||
      q.includes('ต่อ') ||
      historyText.includes('จ่ายเงิน') ||
      historyText.includes('มัดจำ') ||
      historyText.includes('Section 3') ||
      historyText.includes('Section 4') ||
      historyText.includes('Section 5');

    if (isPostPaymentOrLater) {
      const text = `หลังจากที่ลูกค้าชำระเงินมัดจำ (Section 3) และส่งต่องานไปยังฝ่ายจัดซื้อแล้ว บทบาทและหน้าที่ของ **Sales Engineer (ทีมขาย)** จะมีลำดับขั้นตอนหลักดังนี้ครับ:

1. **ส่งและตรวจสอบเอกสาร 7 รายการ [${prefix}3-06, ${prefix}3-07]:**
   - รวบรวมเอกสาร 7 รายการจากลูกค้า (หลักฐานชำระเงิน, ใบเสนอราคาเซ็นแล้ว, สำเนาบัตร ปปช., บิลค่าไฟ ฯลฯ) และส่งให้ทีม ACC & Fin_SolEn ภายใน 1 วัน
2. **รายงานผล Win เข้า CRM [${prefix}3-08]:**
   - บันทึกสถานะการปิดการขายเป็น **Win** ในระบบ Pancake CRM
3. **การประสานงานช่วงติดตั้ง (Section 5):**
   - ตรวจสอบรับทราบแผนการติดตั้งที่ Site Engineer ส่งยืนยันล่วงหน้า 1 วัน [${prefix}5-06]
4. **การติดตามและเรียกเก็บเงินงวดสุดท้าย [${prefix}5-16]:**
   - หลังทีมช่างและ Site Engineer ส่งมอบงานเสร็จสิ้น [${prefix}5-14] Sales Engineer มีหน้าที่ **ติดตามและเรียกเก็บเงินงวดสุดท้ายจากลูกค้าภายใน 3 วันทำการ**
5. **แจ้งปิดยอดกับฝ่ายการเงิน [${prefix}5-17]:**
   - แจ้งหลักฐานการชำระเงินงวดสุดท้ายให้ทีม ACC & Fin_SolEn ภายใน 1 วัน เพื่อจบกระบวนการขายสมบูรณ์

💡 *คุณสามารถคลิกที่ป้าย [${prefix}3-06] หรือ [${prefix}5-16] เพื่อดูตำแหน่งบนผังงานได้ทันทีครับ*`;
      return {
        answer: text,
        citations: extractNodeCitations(text, flowMode, dynamicSectionsMap),
      };
    }
  }

  // 4. Section 2: Site Survey & Quotation
  if (q.includes('site survey') || q.includes('สำรวจ') || q.includes('section 2') || q.includes('ใบเสนอราคา')) {
    const text = `ในกระบวนการ **Section 2: Site Survey & Quotation (สำรวจหน้างานและจัดทำใบเสนอราคา)** มีขั้นตอนหลักดังนี้ครับ:

1. **ส่งต่องานสำรวจ:** หลังจาก Qualified Lead ผ่านเกณฑ์ ทีม CS/Sales จะส่งต่องานมายังทีมวิศวกร [${prefix}2-01]
2. **นัดหมายและลงพื้นที่สำรวจ:** วิศวกรลงพื้นที่จริง [${prefix}2-03] เพื่อตรวจสอบทิศแดด สภาพโครงหลังคา หม้อแปลง และแผง MDB
3. **ออกแบบ 3D Solar Simulation:** วิศวกรนำข้อมูลมาจำลองโมเดล 3 มิติ คำนวณความคุ้มค่าและผลผลิตไฟฟ้า [${prefix}2-04]
4. **จัดทำใบเสนอราคา (Quotation):** จัดเตรียมเอกสารเสนอราคาพร้อมเงื่อนไขการรับประกัน [${prefix}2-06]
5. **เจรจาและสรุปผล:** นำเสนอต่อลูกค้าและติดตามผลการปิดการขาย หากลูกค้าตกลงจะส่งต่อไปยัง Section 3 [${prefix}2-08]

💡 *คุณสามารถคลิกที่ป้ายสัญลักษณ์กล่องข้อความด้านบนเพื่อเปิดดูตำแหน่งจริงในแผนผังได้ทันทีครับ*`;
    return {
      answer: text,
      citations: extractNodeCitations(text, flowMode, dynamicSectionsMap),
    };
  }

  // 5. Section 3: Payment & Hold Slot
  if (q.includes('payment') || q.includes('hold slot') || q.includes('section 3') || q.includes('มัดจำ') || q.includes('จ่ายเงิน') || q.includes('สัญญา')) {
    const text = `สำหรับ **Section 3: Payment & Hold Slot (ทำสัญญาและจองคิวติดตั้ง)** มีกระบวนการสำคัญดังนี้ครับ:

1. **จัดทำสัญญาติดตั้ง (Contract Preparation):** นำรายละเอียดจากใบเสนอราคามาออกสัญญาติดตั้งอย่างเป็นทางการ [${prefix}3-01]
2. **ลูกค้าลงนามและชำระมัดจำงวดแรก:** ลูกค้าเซ็นสัญญาและโอนเงินมัดจำเพื่อล็อคคิวติดตั้ง (Hold Slot) [${prefix}3-02]
3. **การเงินตรวจสอบหลักฐาน (Finance Verification):** ฝ่ายการเงินและบัญชีตรวจสอบสลิปและยอดเงินเข้าบัญชี [${prefix}3-04]
4. **ออกใบเสร็จรับเงิน & ล็อคคิวช่าง:** ระบบยืนยันการจองคิวทีมช่างติดตั้ง พร้อมส่งต่องานไปยังฝ่ายจัดซื้อ (Section 4) [${prefix}3-06]

💡 *คลิกที่ชื่อโหนดเพื่อไปยังขั้นตอนบน Canvas และดูรายการ Checklist ได้เลยครับ*`;
    return {
      answer: text,
      citations: extractNodeCitations(text, flowMode, dynamicSectionsMap),
    };
  }

  // 6. CS Team inquiries
  if (q.includes('cs') || q.includes('customer service') || q.includes('บริการลูกค้า') || q.includes('แอดมิน')) {
    const text = `**บทบาทและหน้าที่ของทีม Customer Service (CS Team) ในระบบ SolEn:**

- **Section 1 (Lead Gen & Qualification):**
  * รับเรื่องจากลูกค้าผ่าน Pancake CRM และ LINE OA [${prefix}1-03]
  * โทรสอบถามและคัดกรองข้อมูลเบื้องต้น เช่น บิลค่าไฟ สถานที่ สิทธิ์เจ้าของอาคาร [${prefix}1-04]
  * ติดตามผลลูกค้าที่มีแนวโน้มสนใจ [${prefix}1-06]
  * ประเมินความเป็นไปได้เบื้องต้น และนัดหมายวันเข้าสำรวจหน้างาน [${prefix}1-07]
- **Section 2 & 3:** ประสานงานติดตามผลกับลูกค้า และแจ้งเตือนสถานะคิวงานติดตั้ง
- **Section 6 (O&M & Support):** เป็นศูนย์กลางรับเรื่องร้องเรียน การเคลมประกัน และนัดหมายล้างแผงโซลาร์เซลล์ประจำปี [${prefix}6-02]`;
    return {
      answer: text,
      citations: extractNodeCitations(text, flowMode, dynamicSectionsMap),
    };
  }

  // 7. Section 5: Installation & Handover
  if (q.includes('install') || q.includes('ติดตั้ง') || q.includes('handover') || q.includes('section 5') || q.includes('ส่งมอบ')) {
    const text = `ใน **Section 5: Installation & Handover (การติดตั้งและส่งมอบงาน)** มีขั้นตอนลำดับงานดังนี้ครับ:

1. **เตรียมความพร้อมหน้างาน (Site Kick-off):** ตรวจสอบความปลอดภัย ติดตั้งนั่งร้านและระบบ Safety [${prefix}5-01]
2. **ติดตั้งโครงสร้างและแผงโซลาร์ (Mounting & PV Panels):** วางราง ขันยึด และจัดวางแผงตามแบบวิศวกรรม [${prefix}5-03]
3. **เดินท่อร้อยสายและต่อ Inverter:** ช่างไฟฟ้าเดินสาย DC/AC ติดตั้งตู้ Combiner Box และ Inverter [${prefix}5-05]
4. **ทดสอบระบบ Commissioning & QC:** ตรวจเช็คแรงดัน ความปลอดภัย และเชื่อมต่อ Cloud Monitoring [${prefix}5-07]
5. **ส่งมอบงานลูกค้า (Handover):** ลูกค้าและ PM ร่วมตรวจรับงาน พร้อมลงนามเอกสารส่งมอบและชำระเงินงวดสุดท้าย [${prefix}5-09]`;
    return {
      answer: text,
      citations: extractNodeCitations(text, flowMode, dynamicSectionsMap),
    };
  }

  // 8. General default answer
  const text = `ระบบ **SolEn Master Process** เป็นผังกระบวนการทำงานมาตรฐาน 6 ขั้นตอน (ตั้งแต่การหา Lead จนถึงงานติดตั้งและดูแลหลังการขาย):

- **01 Lead Gen & Qual:** รับข้อมูลและคัดกรองความต้องการ [${prefix}1-01]
- **02 Site Survey & Quotation:** สำรวจหน้างานและออกใบเสนอราคา [${prefix}2-01]
- **03 Payment & Hold Slot:** ทำสัญญา ชำระมัดจำ และล็อคคิวทีมช่าง [${prefix}3-01]
- **04 Procurement & Inventory:** จัดซื้อและเตรียมอุปกรณ์สต็อก [${prefix}4-01]
- **05 Installation & Handover:** ดำเนินการติดตั้งและตรวจรับมอบงาน [${prefix}5-01]
- **06 O&M & Support:** ขออนุญาตการไฟฟ้าและดูแลรักษาตลอดอายุการใช้งาน [${prefix}6-01]

💡 *ท่านสามารถพิมพ์ถามเรื่องเฉพาะเจาะจง เช่น "ขั้นตอนขอขนานไฟ", "งานของฝ่ายจัดซื้อ", "ระยะเวลา Follow up", "SLA การออกใบเสนอราคา" หรือคลิกที่ปุ่มขั้นตอนเพื่อดูตำแหน่งในแผนผังได้ครับ*`;

  return {
    answer: text,
    citations: extractNodeCitations(text, flowMode, dynamicSectionsMap),
  };
}
