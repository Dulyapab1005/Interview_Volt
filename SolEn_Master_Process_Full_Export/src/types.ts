export type NodeType = 'start' | 'process' | 'decision' | 'end' | 'handoff' | 'document' | 'tool';

export type SwimlaneId = 'customer' | 'cs' | 'sales' | 'engineering' | 'procurement' | 'pm' | string;

export type FlowMode = 'cni' | 'residential';

export type SectionId =
  | 'section-1'
  | 'section-2'
  | 'section-3'
  | 'section-4'
  | 'section-5'
  | 'section-6'
  | 'res-section-1'
  | 'res-section-2'
  | 'res-section-3'
  | 'res-section-4'
  | 'res-section-5'
  | 'res-section-6';

export function getFlowModeFromSectionId(sectionId: SectionId | string): FlowMode {
  return String(sectionId).startsWith('res-') ? 'residential' : 'cni';
}

export function getBaseSectionNumber(sectionId: SectionId | string): string {
  return String(sectionId).replace(/^res-/, '').replace('section-', '');
}

export function toModeSectionId(sectionId: SectionId | string, mode: FlowMode): SectionId {
  const num = getBaseSectionNumber(sectionId) || '1';
  const cleanNum = ['1', '2', '3', '4', '5', '6'].includes(num) ? num : '1';
  return (mode === 'residential' ? `res-section-${cleanNum}` : `section-${cleanNum}`) as SectionId;
}

export function getFlowModeLabel(mode: FlowMode): string {
  return mode === 'residential'
    ? 'Residential (บ้านพักอาศัย)'
    : 'C&I (Commercial & Industrial)';
}

export function getFlowModeShortLabel(mode: FlowMode): string {
  return mode === 'residential' ? 'Residential' : 'C&I';
}

export interface SectionMeta {
  id: SectionId;
  flowMode?: FlowMode;
  code: string;
  title: string;
  titleEn: string;
  shortTitle: string;
  description: string;
  status: 'active' | 'upcoming';
  nodeCount: number;
  decisionCount: number;
  slaCount: number;
}

export type HandlePosition =
  | 'top-left'
  | 'top'
  | 'top-right'
  | 'right-top'
  | 'right'
  | 'right-bottom'
  | 'bottom-left'
  | 'bottom'
  | 'bottom-right'
  | 'left-top'
  | 'left'
  | 'left-bottom';

export interface CrossSectionLink {
  targetSection: SectionId;
  targetNodeId: string;
  label: string;
  direction: 'forward' | 'backward';
  description?: string;
}

export interface ProcessNode {
  id: string;
  code: string;
  title: string;
  titleEn: string;
  swimlaneId: SwimlaneId;
  type: NodeType;
  gridX?: number; // Logical column index (1..N)
  gridY?: number; // Logical row inside swimlane or canvas
  x: number; // Canvas X position in px
  y: number; // Canvas Y position in px
  width: number;
  height: number;
  sla?: string;
  tools?: string[];
  description: string;
  inputs?: string[];
  outputs?: string[];
  businessRules?: string[];
  needsVerification?: boolean;
  verificationNotes?: string;
  upstreamIds: string[];
  downstreamIds: string[];
  sectionId?: SectionId;
  crossSectionLink?: CrossSectionLink;
}

export interface ProcessEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: HandlePosition;
  targetHandle?: HandlePosition;
  label?: string;
  labelPosition?: 'top' | 'bottom' | 'middle' | 'left' | 'right';
  labelRatio?: number;
  labelOffset?: { x: number; y: number };
  type?: 'default' | 'branch-yes' | 'branch-no' | 'loopback' | 'handoff';
  color?: string;
  arrowType?: 'end' | 'both' | 'none';
  style?: 'solid' | 'dashed' | 'dotted';
  customPath?: string;
  routeType?: 'horizontal' | 'vertical' | 'corner-down' | 'corner-up' | 'loop-around' | 'custom';
  waypoints?: { x: number; y: number }[];
}

export interface Swimlane {
  id: SwimlaneId;
  name: string;
  nameEn: string;
  description: string;
  role: string;
  color: string;
  accentColor: string;
  bgColor: string;
  borderColor: string;
  textColor: string;
  y: number;
  height: number;
  headerX?: number;
  headerY?: number;
  headerWidth?: number;
  iconName: string;
}

export interface ScenarioStep {
  nodeId: string;
  note: string;
  decisionChoice?: string;
}

export interface Scenario {
  id: string;
  title: string;
  titleEn: string;
  description: string;
  outcome: 'success' | 'loss' | 'out-of-scope' | 'no-contact' | 'loop' | 'drop';
  steps: ScenarioStep[];
}

export interface ProcessExportData {
  version: string;
  exportedAt: string;
  section: {
    id: string;
    title: string;
    titleEn: string;
  };
  swimlanes: Swimlane[];
  nodes: ProcessNode[];
  edges: ProcessEdge[];
}

export type FlowChangeType =
  | 'node-added'
  | 'node-deleted'
  | 'node-modified'
  | 'node-moved'
  | 'edge-added'
  | 'edge-deleted'
  | 'edge-modified'
  | 'swimlane-modified'
  | 'version-rollback';

export interface FlowChangeItem {
  id?: string;
  type: FlowChangeType;
  code?: string;
  title: string;
  detail: string;
  nodeId?: string;
  edgeId?: string;
  swimlaneId?: string;
  itemStatus?: 'pending' | 'approved' | 'rejected';
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface ApprovalCanvasHighlights {
  isActive: boolean;
  spotlightMode: boolean;
  addedEdgeIds: Set<string>;
  modifiedEdgeIds: Set<string>;
  deletedEdges: ProcessEdge[];
  addedNodeIds: Set<string>;
  modifiedNodeIds: Set<string>;
}

export interface FlowApprovalRequest {
  id: string;
  flowMode?: FlowMode;
  sectionId: SectionId;
  sectionCode: string;
  sectionTitle: string;
  requesterId: string;
  requesterUsername: string;
  requesterDisplayName: string;
  requesterDepartment: string;
  requesterNote: string;
  changesSummary: FlowChangeItem[];
  nodes: ProcessNode[];
  edges: ProcessEdge[];
  swimlanes: Swimlane[];
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  createdAtIso: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewComment?: string;
  targetVersionLabel?: string;
  targetVersionId?: string;
  isVersionRollback?: boolean;
  distanceFromLatest?: number;
}

export interface FlowVersionSnapshot {
  id: string;
  sectionId: SectionId;
  flowMode?: FlowMode;
  versionLabel: string;
  timestamp: number;
  timeFormatted: string;
  authorName: string;
  authorRole?: 'admin' | 'editor' | 'viewer';
  summary: string;
  nodeCount: number;
  edgeCount: number;
  nodes: ProcessNode[];
  edges: ProcessEdge[];
  swimlanes: Swimlane[];
  changeTags?: string[];
  changes?: FlowChangeItem[];
  isCurrent?: boolean;
  isMasterBaseline?: boolean;
}


