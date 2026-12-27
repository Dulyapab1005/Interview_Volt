import { ProcessNode, ProcessEdge, Swimlane, SectionId, SectionMeta, FlowMode } from '../types';
import { SECTIONS_CONFIG, RESIDENTIAL_SECTIONS_CONFIG } from './sectionsConfig';
import { getSectionInitialData } from './processData';
import { SECTION_1_NODES, SECTION_1_EDGES, SECTION_1_SWIMLANES, SECTION_1_SCENARIOS } from './section1Data';
import { SECTION_2_NODES, SECTION_2_EDGES, SECTION_2_SWIMLANES, SECTION_2_SCENARIOS } from './section2Data';
import { SECTION_3_NODES, SECTION_3_EDGES, SECTION_3_SWIMLANES, SECTION_3_SCENARIOS } from './section3Data';
import { SECTION_4_NODES, SECTION_4_EDGES, SECTION_4_SWIMLANES, SECTION_4_SCENARIOS } from './section4Data';
import { SECTION_5_NODES, SECTION_5_EDGES, SECTION_5_SWIMLANES, SECTION_5_SCENARIOS } from './section5Data';
import { SECTION_6_NODES, SECTION_6_EDGES, SECTION_6_SWIMLANES, SECTION_6_SCENARIOS } from './section6Data';

export interface SectionFullBundle {
  meta: SectionMeta;
  nodes: ProcessNode[];
  edges: ProcessEdge[];
  swimlanes: Swimlane[];
  scenarios: any[];
}

const res1 = getSectionInitialData('res-section-1');
const res2 = getSectionInitialData('res-section-2');
const res3 = getSectionInitialData('res-section-3');
const res4 = getSectionInitialData('res-section-4');
const res5 = getSectionInitialData('res-section-5');
const res6 = getSectionInitialData('res-section-6');

export const ALL_SECTIONS_MAP: Record<SectionId, SectionFullBundle> = {
  'section-1': {
    meta: SECTIONS_CONFIG[0],
    nodes: SECTION_1_NODES,
    edges: SECTION_1_EDGES,
    swimlanes: SECTION_1_SWIMLANES,
    scenarios: SECTION_1_SCENARIOS,
  },
  'section-2': {
    meta: SECTIONS_CONFIG[1],
    nodes: SECTION_2_NODES,
    edges: SECTION_2_EDGES,
    swimlanes: SECTION_2_SWIMLANES,
    scenarios: SECTION_2_SCENARIOS,
  },
  'section-3': {
    meta: SECTIONS_CONFIG[2],
    nodes: SECTION_3_NODES,
    edges: SECTION_3_EDGES,
    swimlanes: SECTION_3_SWIMLANES,
    scenarios: SECTION_3_SCENARIOS,
  },
  'section-4': {
    meta: SECTIONS_CONFIG[3],
    nodes: SECTION_4_NODES,
    edges: SECTION_4_EDGES,
    swimlanes: SECTION_4_SWIMLANES,
    scenarios: SECTION_4_SCENARIOS,
  },
  'section-5': {
    meta: SECTIONS_CONFIG[4],
    nodes: SECTION_5_NODES,
    edges: SECTION_5_EDGES,
    swimlanes: SECTION_5_SWIMLANES,
    scenarios: SECTION_5_SCENARIOS,
  },
  'section-6': {
    meta: SECTIONS_CONFIG[5],
    nodes: SECTION_6_NODES,
    edges: SECTION_6_EDGES,
    swimlanes: SECTION_6_SWIMLANES,
    scenarios: SECTION_6_SCENARIOS,
  },
  'res-section-1': {
    meta: RESIDENTIAL_SECTIONS_CONFIG[0],
    nodes: res1.nodes,
    edges: res1.edges,
    swimlanes: res1.swimlanes,
    scenarios: res1.scenarios,
  },
  'res-section-2': {
    meta: RESIDENTIAL_SECTIONS_CONFIG[1],
    nodes: res2.nodes,
    edges: res2.edges,
    swimlanes: res2.swimlanes,
    scenarios: res2.scenarios,
  },
  'res-section-3': {
    meta: RESIDENTIAL_SECTIONS_CONFIG[2],
    nodes: res3.nodes,
    edges: res3.edges,
    swimlanes: res3.swimlanes,
    scenarios: res3.scenarios,
  },
  'res-section-4': {
    meta: RESIDENTIAL_SECTIONS_CONFIG[3],
    nodes: res4.nodes,
    edges: res4.edges,
    swimlanes: res4.swimlanes,
    scenarios: res4.scenarios,
  },
  'res-section-5': {
    meta: RESIDENTIAL_SECTIONS_CONFIG[4],
    nodes: res5.nodes,
    edges: res5.edges,
    swimlanes: res5.swimlanes,
    scenarios: res5.scenarios,
  },
  'res-section-6': {
    meta: RESIDENTIAL_SECTIONS_CONFIG[5],
    nodes: res6.nodes,
    edges: res6.edges,
    swimlanes: res6.swimlanes,
    scenarios: res6.scenarios,
  },
};

export const ALL_SECTIONS_LIST: SectionFullBundle[] = [
  ALL_SECTIONS_MAP['section-1'],
  ALL_SECTIONS_MAP['section-2'],
  ALL_SECTIONS_MAP['section-3'],
  ALL_SECTIONS_MAP['section-4'],
  ALL_SECTIONS_MAP['section-5'],
  ALL_SECTIONS_MAP['section-6'],
];

export const RESIDENTIAL_SECTIONS_LIST: SectionFullBundle[] = [
  ALL_SECTIONS_MAP['res-section-1'],
  ALL_SECTIONS_MAP['res-section-2'],
  ALL_SECTIONS_MAP['res-section-3'],
  ALL_SECTIONS_MAP['res-section-4'],
  ALL_SECTIONS_MAP['res-section-5'],
  ALL_SECTIONS_MAP['res-section-6'],
];

export function getAllSectionsListByMode(mode: FlowMode = 'cni'): SectionFullBundle[] {
  return mode === 'residential' ? RESIDENTIAL_SECTIONS_LIST : ALL_SECTIONS_LIST;
}

// All nodes across 6 sections tagged with their sectionId
export const ALL_NODES: (ProcessNode & { sectionId: SectionId; sectionMeta: SectionMeta; swimlaneMeta?: Swimlane })[] = 
  ALL_SECTIONS_LIST.flatMap((sec) =>
    sec.nodes.map((n) => {
      const lane = sec.swimlanes.find((l) => l.id === n.swimlaneId);
      return {
        ...n,
        sectionId: sec.meta.id,
        sectionMeta: sec.meta,
        swimlaneMeta: lane,
      };
    })
  );

export const RESIDENTIAL_ALL_NODES: (ProcessNode & { sectionId: SectionId; sectionMeta: SectionMeta; swimlaneMeta?: Swimlane })[] =
  RESIDENTIAL_SECTIONS_LIST.flatMap((sec) =>
    sec.nodes.map((n) => {
      const lane = sec.swimlanes.find((l) => l.id === n.swimlaneId);
      return {
        ...n,
        sectionId: sec.meta.id,
        sectionMeta: sec.meta,
        swimlaneMeta: lane,
      };
    })
  );

export function getAllNodesByMode(mode: FlowMode = 'cni') {
  return mode === 'residential' ? RESIDENTIAL_ALL_NODES : ALL_NODES;
}

// Canonical Team Definition derived from actual swimlanes
export interface MasterTeamInfo {
  id: string;
  name: string;
  nameEn: string;
  role: string;
  color: string;
  accentColor: string;
  bgColor: string;
  borderColor: string;
  textColor: string;
  iconName: string;
  sectionsActive: SectionId[];
  nodeCount: number;
}

// Derive unique departments from all swimlanes for a given mode
export function getMasterTeamsByMode(mode: FlowMode = 'cni'): MasterTeamInfo[] {
  const teamMap = new Map<string, MasterTeamInfo>();
  const sectionsList = getAllSectionsListByMode(mode);

  sectionsList.forEach((sec) => {
    sec.swimlanes.forEach((lane) => {
      const key = lane.id;
      const count = sec.nodes.filter((n) => n.swimlaneId === lane.id).length;

      if (!teamMap.has(key)) {
        teamMap.set(key, {
          id: lane.id,
          name: lane.name,
          nameEn: lane.nameEn,
          role: lane.role,
          color: lane.color,
          accentColor: lane.accentColor,
          bgColor: lane.bgColor,
          borderColor: lane.borderColor,
          textColor: lane.textColor,
          iconName: lane.iconName,
          sectionsActive: [sec.meta.id],
          nodeCount: count,
        });
      } else {
        const existing = teamMap.get(key)!;
        if (!existing.sectionsActive.includes(sec.meta.id)) {
          existing.sectionsActive.push(sec.meta.id);
        }
        existing.nodeCount += count;
      }
    });
  });

  return Array.from(teamMap.values());
}

export const MASTER_TEAMS: MasterTeamInfo[] = getMasterTeamsByMode('cni');

export interface TeamHandoffDetail {
  sourceNode: ProcessNode;
  sourceSectionId: SectionId;
  sourceTeamName: string;
  targetNode: ProcessNode;
  targetSectionId: SectionId;
  targetTeamName: string;
  edgeLabel?: string;
  isCrossSection?: boolean;
}

export interface TeamViewData {
  team: MasterTeamInfo;
  processesBySection: {
    section: SectionMeta;
    nodes: ProcessNode[];
  }[];
  totalProcesses: number;
  incomingHandoffs: TeamHandoffDetail[];
  outgoingHandoffs: TeamHandoffDetail[];
  decisions: {
    node: ProcessNode;
    section: SectionMeta;
  }[];
}

export function getTeamViewData(teamId: string, mode: FlowMode = 'cni'): TeamViewData | null {
  const teams = getMasterTeamsByMode(mode);
  const team = teams.find((t) => t.id === teamId);
  if (!team) return null;

  const sectionsList = getAllSectionsListByMode(mode);
  const processesBySection: { section: SectionMeta; nodes: ProcessNode[] }[] = [];
  let totalProcesses = 0;
  const decisions: { node: ProcessNode; section: SectionMeta }[] = [];

  sectionsList.forEach((sec) => {
    const teamNodes = sec.nodes.filter((n) => n.swimlaneId === teamId);
    if (teamNodes.length > 0) {
      processesBySection.push({
        section: sec.meta,
        nodes: teamNodes,
      });
      totalProcesses += teamNodes.length;

      teamNodes.forEach((n) => {
        if (n.type === 'decision') {
          decisions.push({ node: n, section: sec.meta });
        }
      });
    }
  });

  // Analyze Incoming and Outgoing handoffs across all sections in the active mode
  const incomingHandoffs: TeamHandoffDetail[] = [];
  const outgoingHandoffs: TeamHandoffDetail[] = [];

  sectionsList.forEach((sec) => {
    sec.edges.forEach((edge) => {
      const srcNode = sec.nodes.find((n) => n.id === edge.source);
      const tgtNode = sec.nodes.find((n) => n.id === edge.target);

      if (srcNode && tgtNode && srcNode.swimlaneId !== tgtNode.swimlaneId) {
        const srcLane = sec.swimlanes.find((l) => l.id === srcNode.swimlaneId);
        const tgtLane = sec.swimlanes.find((l) => l.id === tgtNode.swimlaneId);

        if (tgtNode.swimlaneId === teamId) {
          incomingHandoffs.push({
            sourceNode: srcNode,
            sourceSectionId: sec.meta.id,
            sourceTeamName: srcLane?.name || srcNode.swimlaneId,
            targetNode: tgtNode,
            targetSectionId: sec.meta.id,
            targetTeamName: team.name,
            edgeLabel: edge.label,
            isCrossSection: false,
          });
        }

        if (srcNode.swimlaneId === teamId) {
          outgoingHandoffs.push({
            sourceNode: srcNode,
            sourceSectionId: sec.meta.id,
            sourceTeamName: team.name,
            targetNode: tgtNode,
            targetSectionId: sec.meta.id,
            targetTeamName: tgtLane?.name || tgtNode.swimlaneId,
            edgeLabel: edge.label,
            isCrossSection: false,
          });
        }
      }
    });

    // Also analyze CrossSectionLinks
    sec.nodes.forEach((n) => {
      if (n.crossSectionLink) {
        const targetSec = ALL_SECTIONS_MAP[n.crossSectionLink.targetSection];
        if (targetSec) {
          const destNode = targetSec.nodes.find((d) => d.id === n.crossSectionLink!.targetNodeId);
          if (destNode) {
            const srcLane = sec.swimlanes.find((l) => l.id === n.swimlaneId);
            const destLane = targetSec.swimlanes.find((l) => l.id === destNode.swimlaneId);

            if (n.crossSectionLink.direction === 'forward') {
              if (n.swimlaneId === teamId) {
                outgoingHandoffs.push({
                  sourceNode: n,
                  sourceSectionId: sec.meta.id,
                  sourceTeamName: team.name,
                  targetNode: destNode,
                  targetSectionId: targetSec.meta.id,
                  targetTeamName: destLane?.name || destNode.swimlaneId,
                  edgeLabel: n.crossSectionLink.label,
                  isCrossSection: true,
                });
              }
              if (destNode.swimlaneId === teamId) {
                incomingHandoffs.push({
                  sourceNode: n,
                  sourceSectionId: sec.meta.id,
                  sourceTeamName: srcLane?.name || n.swimlaneId,
                  targetNode: destNode,
                  targetSectionId: targetSec.meta.id,
                  targetTeamName: team.name,
                  edgeLabel: n.crossSectionLink.label,
                  isCrossSection: true,
                });
              }
            }
          }
        }
      }
    });
  });

  return {
    team,
    processesBySection,
    totalProcesses,
    incomingHandoffs,
    outgoingHandoffs,
    decisions,
  };
}

// Global search result structure
export interface GlobalSearchResult {
  node: ProcessNode;
  sectionMeta: SectionMeta;
  swimlaneMeta?: Swimlane;
  matchField: 'title' | 'code' | 'owner' | 'tool' | 'document' | 'rule' | 'section';
  matchSnippet?: string;
}

export function searchGlobalProcesses(query: string, mode: FlowMode = 'cni'): GlobalSearchResult[] {
  if (!query || !query.trim()) return [];
  const q = query.toLowerCase().trim();

  const results: GlobalSearchResult[] = [];
  const nodesList = getAllNodesByMode(mode);

  nodesList.forEach((item) => {
    const titleMatch = item.title.toLowerCase().includes(q) || (item.titleEn && item.titleEn.toLowerCase().includes(q));
    const codeMatch = item.code.toLowerCase().includes(q);
    const ownerMatch = (item.swimlaneMeta?.name && item.swimlaneMeta.name.toLowerCase().includes(q)) ||
                       (item.swimlaneMeta?.nameEn && item.swimlaneMeta.nameEn.toLowerCase().includes(q));
    const toolMatch = item.tools?.some((t) => t.toLowerCase().includes(q));
    const docMatch = (item.inputs?.some((inp) => inp.toLowerCase().includes(q))) ||
                     (item.outputs?.some((out) => out.toLowerCase().includes(q)));
    const ruleMatch = item.businessRules?.some((r) => r.toLowerCase().includes(q)) ||
                      (item.description && item.description.toLowerCase().includes(q)) ||
                      (item.sla && item.sla.toLowerCase().includes(q));
    const sectionMatch = item.sectionMeta.title.toLowerCase().includes(q) ||
                         item.sectionMeta.titleEn.toLowerCase().includes(q) ||
                         item.sectionMeta.code.toLowerCase().includes(q);

    if (titleMatch) {
      results.push({ node: item, sectionMeta: item.sectionMeta, swimlaneMeta: item.swimlaneMeta, matchField: 'title' });
    } else if (codeMatch) {
      results.push({ node: item, sectionMeta: item.sectionMeta, swimlaneMeta: item.swimlaneMeta, matchField: 'code' });
    } else if (ownerMatch) {
      results.push({ node: item, sectionMeta: item.sectionMeta, swimlaneMeta: item.swimlaneMeta, matchField: 'owner', matchSnippet: item.swimlaneMeta?.name });
    } else if (toolMatch) {
      const matchedTool = item.tools?.find((t) => t.toLowerCase().includes(q));
      results.push({ node: item, sectionMeta: item.sectionMeta, swimlaneMeta: item.swimlaneMeta, matchField: 'tool', matchSnippet: matchedTool });
    } else if (docMatch) {
      const matchedDoc = item.inputs?.find((i) => i.toLowerCase().includes(q)) || item.outputs?.find((o) => o.toLowerCase().includes(q));
      results.push({ node: item, sectionMeta: item.sectionMeta, swimlaneMeta: item.swimlaneMeta, matchField: 'document', matchSnippet: matchedDoc });
    } else if (ruleMatch) {
      results.push({ node: item, sectionMeta: item.sectionMeta, swimlaneMeta: item.swimlaneMeta, matchField: 'rule' });
    } else if (sectionMatch) {
      results.push({ node: item, sectionMeta: item.sectionMeta, swimlaneMeta: item.swimlaneMeta, matchField: 'section', matchSnippet: item.sectionMeta.shortTitle });
    }
  });

  return results;
}
