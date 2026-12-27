import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Clock,
  Layers,
  GitBranch,
  ArrowRight,
  ArrowLeft,
  Wrench,
  CheckSquare,
  FileText,
  HelpCircle,
  Sparkles,
  Share2,
  FileCheck,
  Edit3,
  Trash2,
  Copy,
  Plus,
  Check,
  ChevronRight,
  ChevronLeft,
  ListTree,
  Sliders,
  Eye,
  Link2,
} from 'lucide-react';
import {
  ProcessNode,
  ProcessEdge,
  Swimlane,
  SectionId,
  NodeType,
  SwimlaneId,
  HandlePosition,
  getFlowModeFromSectionId,
  toModeSectionId,
} from '../types';
import { getSectionsConfigByMode, findSectionMetaById } from '../data/processData';
import { ALL_SECTIONS_MAP } from '../data/allSectionsData';

interface DetailPanelProps {
  node: ProcessNode | null;
  selectedEdge?: ProcessEdge | null;
  swimlanes: Swimlane[];
  allNodes: ProcessNode[];
  edges: ProcessEdge[];
  currentSectionId: SectionId;
  isEditMode: boolean;
  canEdit: boolean;
  isAdmin?: boolean;
  forceConfigureTab?: boolean;
  onClearForceConfigureTab?: () => void;
  onClose: () => void;
  onSelectNode: (nodeId: string) => void;
  onSelectEdge?: (edgeId: string | null) => void;
  onTraceAncestry: () => void;
  onNavigateSection?: (targetSection: SectionId, targetNodeId?: string) => void;
  onSaveNode?: (updatedNode: ProcessNode) => void;
  onUpdateNode?: (updatedNode: ProcessNode) => void;
  onDeleteNode?: (nodeId: string) => void;
  onDuplicateNode?: (node: ProcessNode) => void;
  onAddNode?: (type: NodeType, swimlaneId: SwimlaneId) => void;
  onCreateEdge?: (
    sourceId: string,
    targetId: string,
    sourceHandle?: HandlePosition,
    targetHandle?: HandlePosition
  ) => void;
  onSaveEdge?: (updatedEdge: ProcessEdge) => void;
  onUpdateEdge?: (edgeId: string, updates: Partial<ProcessEdge>, commitHistory?: boolean) => void;
  onDeleteEdge?: (edgeId: string) => void;
}

const SLA_PRESETS = ['15 นาที', '20 นาที', '30 นาที', '1 ชั่วโมง', '4 ชั่วโมง', '1 วันทำการ', '3 วันทำการ'];

const TOOL_PRESETS = [
  'Pancake CRM',
  'LINE OA',
  'โทรศัพท์ (Phone)',
  'Google Calendar',
  'Google Maps',
  'Solar Design / PVsyst',
  'ระบบใบเสนอราคา / ERP',
  'Google Drive',
];

const EDGE_LABEL_PRESETS = [
  'ใช่',
  'ไม่ใช่',
  'สนใจ',
  'ไม่สนใจ',
  'ตรง Criteria',
  'ไม่ตรง Criteria',
  'ติดต่อได้',
  'ติดต่อไม่ได้',
  'ผ่านเกณฑ์',
];

export const DetailPanel: React.FC<DetailPanelProps> = ({
  node,
  selectedEdge,
  swimlanes,
  allNodes,
  edges,
  currentSectionId,
  isEditMode,
  canEdit,
  isAdmin = false,
  forceConfigureTab,
  onClearForceConfigureTab,
  onClose,
  onSelectNode,
  onSelectEdge,
  onTraceAncestry,
  onNavigateSection,
  onSaveNode,
  onUpdateNode,
  onDeleteNode,
  onDuplicateNode,
  onAddNode,
  onCreateEdge,
  onSaveEdge,
  onUpdateEdge,
  onDeleteEdge,
}) => {
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [panelTab, setPanelTab] = useState<'reference' | 'configure' | 'directory'>('reference');
  const [savedNotice, setSavedNotice] = useState(false);

  const onClearForceConfigureTabRef = useRef(onClearForceConfigureTab);
  useEffect(() => {
    onClearForceConfigureTabRef.current = onClearForceConfigureTab;
  }, [onClearForceConfigureTab]);

  const onSaveNodeRef = useRef(onSaveNode);
  useEffect(() => {
    onSaveNodeRef.current = onSaveNode;
  }, [onSaveNode]);

  const onUpdateNodeRef = useRef(onUpdateNode);
  useEffect(() => {
    onUpdateNodeRef.current = onUpdateNode;
  }, [onUpdateNode]);

  const panelTabRef = useRef(panelTab);
  panelTabRef.current = panelTab;

  // Switch to configure tab automatically when entering Edit Mode or clicking a node in Edit Mode
  useEffect(() => {
    if (isEditMode && canEdit && node) {
      setPanelTab('configure');
      setIsCollapsed(false);
    } else if (!isEditMode && panelTabRef.current === 'configure' && !forceConfigureTab) {
      setPanelTab('reference');
    }
  }, [isEditMode, canEdit, node?.id, forceConfigureTab]);

  useEffect(() => {
    if (forceConfigureTab && canEdit && node) {
      setPanelTab('configure');
      setIsCollapsed(false);
      if (onClearForceConfigureTabRef.current) onClearForceConfigureTabRef.current();
    }
  }, [forceConfigureTab, canEdit, node?.id]);

  useEffect(() => {
    if (node || selectedEdge) {
      setIsCollapsed(false);
    }
  }, [node?.id, selectedEdge?.id]);

  // Node Configuration Form State
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [type, setType] = useState<NodeType>('process');
  const [swimlaneId, setSwimlaneId] = useState<SwimlaneId>('customer');
  const [sla, setSla] = useState('');
  const [description, setDescription] = useState('');
  const [toolsList, setToolsList] = useState<string[]>([]);
  const [customToolInput, setCustomToolInput] = useState('');
  const [inputsStr, setInputsStr] = useState('');
  const [outputsStr, setOutputsStr] = useState('');
  const [businessRulesStr, setBusinessRulesStr] = useState('');
  const [needsVerification, setNeedsVerification] = useState(false);
  const [verificationNotes, setVerificationNotes] = useState('');

  // Cross-Section Reference State
  const [hasCrossSectionLink, setHasCrossSectionLink] = useState(false);
  const [targetSection, setTargetSection] = useState<SectionId>('section-2');
  const [targetNodeId, setTargetNodeId] = useState<string>('');
  const [linkDirection, setLinkDirection] = useState<'forward' | 'backward'>('forward');
  const [linkLabel, setLinkLabel] = useState('');

  // Quick Add Connection State inside Right Panel
  const [newUpstreamId, setNewUpstreamId] = useState<string>('');
  const [newDownstreamId, setNewDownstreamId] = useState<string>('');
  const [newDownstreamLabel, setNewDownstreamLabel] = useState<string>('');

  // Edge Configuration Form State (when an edge is selected)
  const [edgeLabel, setEdgeLabel] = useState('');
  const edgeLabelInputRef = useRef<HTMLInputElement | null>(null);
  const edgeLabelTimerRef = useRef<NodeJS.Timeout | null>(null);
  const [edgeType, setEdgeType] = useState<ProcessEdge['type']>('default');
  const [edgeStyle, setEdgeStyle] = useState<ProcessEdge['style']>('solid');
  const [edgeSource, setEdgeSource] = useState('');
  const [edgeTarget, setEdgeTarget] = useState('');
  const [edgeSourceHandle, setEdgeSourceHandle] = useState<HandlePosition | ''>('');
  const [edgeTargetHandle, setEdgeTargetHandle] = useState<HandlePosition | ''>('');

  // Track which node form signature is currently hydrated in local state so live-sync never pushes stale state onto a newly selected node or ping-pongs
  const hydratedNodeSigRef = useRef<string>('');
  const skipNextLiveSyncRef = useRef<boolean>(false);

  const getNodeFormSignature = (n: ProcessNode, secId: SectionId): string => {
    return JSON.stringify({
      secId,
      id: n.id,
      code: n.code || '',
      title: n.title || '',
      titleEn: n.titleEn || '',
      type: n.type,
      swimlaneId: n.swimlaneId,
      sla: n.sla || '',
      description: n.description || '',
      tools: n.tools || [],
      inputs: n.inputs || [],
      outputs: n.outputs || [],
      businessRules: n.businessRules || [],
      needsVerification: Boolean(n.needsVerification),
      verificationNotes: n.verificationNotes || '',
      crossSectionLink: n.crossSectionLink || null,
    });
  };

  // Sync form state when selected node changes (ignores x/y/width/height drag changes and self-triggered updates)
  useEffect(() => {
    if (!node) {
      hydratedNodeSigRef.current = '';
      return;
    }

    const incomingSig = getNodeFormSignature(node, currentSectionId);
    if (hydratedNodeSigRef.current === incomingSig) {
      return;
    }

    hydratedNodeSigRef.current = incomingSig;
    skipNextLiveSyncRef.current = true;

    setCode(node.code);
    setTitle(node.title);
    setTitleEn(node.titleEn || '');
    setType(node.type);
    setSwimlaneId(node.swimlaneId);
    setSla(node.sla || '');
    setDescription(node.description || '');
    setToolsList(node.tools || []);
    setCustomToolInput('');
    setInputsStr((node.inputs || []).join('\n'));
    setOutputsStr((node.outputs || []).join('\n'));
    setBusinessRulesStr((node.businessRules || []).join('\n'));
    setNeedsVerification(Boolean(node.needsVerification));
    setVerificationNotes(node.verificationNotes || '');
    setHasCrossSectionLink(Boolean(node.crossSectionLink));
    const activeMode = getFlowModeFromSectionId(currentSectionId);
    const nextRaw =
      currentSectionId.endsWith('section-1')
        ? 'section-2'
        : currentSectionId.endsWith('section-2')
        ? 'section-3'
        : currentSectionId.endsWith('section-3')
        ? 'section-4'
        : currentSectionId.endsWith('section-4')
        ? 'section-5'
        : currentSectionId.endsWith('section-5')
        ? 'section-6'
        : 'section-1';
    const defaultTargetSec = toModeSectionId(
      node.crossSectionLink?.targetSection || nextRaw,
      activeMode
    );
    setTargetSection(defaultTargetSec);
    const secNodes = ALL_SECTIONS_MAP[defaultTargetSec]?.nodes || [];
    setTargetNodeId(node.crossSectionLink?.targetNodeId || secNodes[0]?.id || '');
    setLinkDirection(node.crossSectionLink?.direction || 'forward');
    setLinkLabel(node.crossSectionLink?.label || 'ส่งต่อไปยัง Section ถัดไป');
    setNewUpstreamId('');
    setNewDownstreamId('');
    setNewDownstreamLabel('');
  }, [node, currentSectionId]);

  // Real-Time Live Sync node updates to canvas as user types/selects form fields
  useEffect(() => {
    if (!isEditMode || !canEdit || !node || panelTab !== 'configure') return;

    // Never push local form state if it hasn't synced to the current node yet (prevents ping-pong when switching nodes)
    const currentNodeSig = getNodeFormSignature(node, currentSectionId);
    if (hydratedNodeSigRef.current !== currentNodeSig) {
      return;
    }

    // Skip the immediate render pass caused by hydrating local state from node
    if (skipNextLiveSyncRef.current) {
      skipNextLiveSyncRef.current = false;
      return;
    }

    const inputs = inputsStr
      .split('\n')
      .map((i) => i.trim())
      .filter(Boolean);
    const outputs = outputsStr
      .split('\n')
      .map((o) => o.trim())
      .filter(Boolean);
    const businessRules = businessRulesStr
      .split('\n')
      .map((b) => b.trim())
      .filter(Boolean);

    let updatedY = node.y;
    if (swimlaneId !== node.swimlaneId) {
      const targetLane = swimlanes.find((l) => l.id === swimlaneId);
      if (targetLane) {
        updatedY = targetLane.y + 45;
      }
    }

    const targetSecMeta = findSectionMetaById(targetSection);
    const normalizedCrossLink =
      hasCrossSectionLink || type === 'handoff'
        ? {
            targetSection,
            targetNodeId:
              targetNodeId ||
              ALL_SECTIONS_MAP[targetSection]?.nodes[0]?.id ||
              'node-1-1',
            direction: linkDirection,
            label:
              linkLabel.trim() ||
              `ไปยัง ${targetSecMeta?.shortTitle || targetSection}`,
          }
        : undefined;

    const updatedNode: ProcessNode = {
      ...node,
      code: code.trim() || node.code,
      title: title.trim() || node.title,
      titleEn: titleEn.trim() ? titleEn.trim() : node.titleEn || '',
      type,
      swimlaneId,
      y: updatedY,
      sla: sla.trim() || undefined,
      description: description.trim() ? description.trim() : node.description || '',
      tools: toolsList.length > 0 ? toolsList : undefined,
      inputs: inputs.length > 0 ? inputs : undefined,
      outputs: outputs.length > 0 ? outputs : undefined,
      businessRules: businessRules.length > 0 ? businessRules : undefined,
      needsVerification,
      verificationNotes: needsVerification ? verificationNotes.trim() : undefined,
      crossSectionLink: normalizedCrossLink,
    };

    const nextSig = getNodeFormSignature(updatedNode, currentSectionId);
    if (nextSig !== currentNodeSig) {
      hydratedNodeSigRef.current = nextSig;
      if (onUpdateNodeRef.current) {
        onUpdateNodeRef.current(updatedNode);
      } else if (onSaveNodeRef.current) {
        onSaveNodeRef.current(updatedNode);
      }
    }
  }, [
    code,
    title,
    titleEn,
    type,
    swimlaneId,
    sla,
    description,
    toolsList,
    inputsStr,
    outputsStr,
    businessRulesStr,
    needsVerification,
    verificationNotes,
    hasCrossSectionLink,
    targetSection,
    targetNodeId,
    linkDirection,
    linkLabel,
    isEditMode,
    canEdit,
    panelTab,
    node,
    swimlanes,
    currentSectionId,
  ]);

  // Sync edge form state when selectedEdge changes
  useEffect(() => {
    if (edgeLabelTimerRef.current) {
      clearTimeout(edgeLabelTimerRef.current);
      edgeLabelTimerRef.current = null;
    }
    if (selectedEdge) {
      setEdgeLabel(selectedEdge.label || '');
      setEdgeType(selectedEdge.type || 'default');
      setEdgeStyle(selectedEdge.style || 'solid');
      setEdgeSource(selectedEdge.source);
      setEdgeTarget(selectedEdge.target);
      setEdgeSourceHandle(selectedEdge.sourceHandle || '');
      setEdgeTargetHandle(selectedEdge.targetHandle || '');
    }
  }, [selectedEdge?.id]);

  useEffect(() => {
    if (
      selectedEdge &&
      document.activeElement !== edgeLabelInputRef.current &&
      !edgeLabelTimerRef.current
    ) {
      setEdgeLabel(selectedEdge.label || '');
    }
  }, [selectedEdge?.label]);

  const activeFlowMode = getFlowModeFromSectionId(currentSectionId);
  const modeSectionsConfig = getSectionsConfigByMode(activeFlowMode);
  const currentSection = findSectionMetaById(currentSectionId);

  // If collapsed on the right edge, show a vertical expand tab on the right side
  if (isCollapsed) {
    return (
      <aside
        id="process-detail-panel-collapsed"
        className="w-11 bg-white border-l border-slate-200 text-slate-800 flex flex-col items-center py-4 gap-4 z-30 shadow-xl select-none shrink-0"
      >
        <button
          onClick={() => setIsCollapsed(false)}
          className="p-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors cursor-pointer"
          title="เปิดเมนูรายละเอียดและการตั้งค่าโหนดด้านขวา"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <div
          className="text-[11px] font-bold text-slate-600 tracking-wider uppercase whitespace-nowrap"
          style={{ writingMode: 'vertical-rl' }}
        >
          {node ? `STEP ${node.code} • Menu` : `${currentSection.code} • Menu`}
        </div>
      </aside>
    );
  }

  // ============================================================================
  // 1. STREAMLINED app.diagrams.net STYLE PANEL (1-CLICK COLOR & ARROW SETUP)
  // ============================================================================
  if (isEditMode && selectedEdge && canEdit && (onUpdateEdge || onSaveEdge) && onDeleteEdge) {
    const srcNode = allNodes.find((n) => n.id === selectedEdge.source);
    const tgtNode = allNodes.find((n) => n.id === selectedEdge.target);

    const applyEdgeChange = (updates: Partial<ProcessEdge>) => {
      if (onUpdateEdge) {
        onUpdateEdge(selectedEdge.id, updates, true);
      } else if (onSaveEdge) {
        onSaveEdge({ ...selectedEdge, ...updates });
      }
    };

    const currentEdgeColor =
      selectedEdge.color ||
      (selectedEdge.type === 'loopback'
        ? '#d97706'
        : selectedEdge.type === 'branch-yes'
        ? '#059669'
        : selectedEdge.type === 'branch-no'
        ? '#e11d48'
        : selectedEdge.type === 'handoff'
        ? '#2563eb'
        : '#475569');
    const currentArrowType = selectedEdge.arrowType || 'end';
    const currentLineStyle =
      selectedEdge.style || (selectedEdge.type === 'loopback' ? 'dashed' : 'solid');

    const COLOR_SWATCHES: {
      id: string;
      color: string;
      label: string;
      type: ProcessEdge['type'];
    }[] = [
      { id: 'slate', color: '#475569', label: 'เทาเข้ม (ปกติ)', type: 'default' },
      { id: 'blue', color: '#2563eb', label: 'น้ำเงิน (หลัก/ส่งต่อ)', type: 'handoff' },
      { id: 'emerald', color: '#059669', label: 'เขียว (ผ่าน/ใช่)', type: 'branch-yes' },
      { id: 'rose', color: '#e11d48', label: 'แดง (ไม่ผ่าน/ไม่ใช่)', type: 'branch-no' },
      { id: 'amber', color: '#d97706', label: 'ส้ม (ย้อนกลับ/แก้ไข)', type: 'loopback' },
      { id: 'purple', color: '#7c3aed', label: 'ม่วง (พิเศษ)', type: 'default' },
    ];

    return (
      <aside
        id="process-detail-panel"
        className="w-96 xl:w-[420px] bg-white border-l border-slate-200 text-slate-900 flex flex-col h-full z-30 shadow-2xl overflow-hidden select-none shrink-0"
      >
        <div className="p-4 border-b border-slate-200 bg-sky-50/70 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#00a8ff] text-white flex items-center justify-center font-bold shadow-xs">
              <GitBranch className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 leading-tight">
                ตั้งค่าเส้นเชื่อม (สี & ลูกศร)
              </h2>
              <p className="text-[11px] text-slate-500 font-medium">
                คลิกเลือกสีเส้นและหัวลูกศรเพื่อเปลี่ยนได้ทันที
              </p>
            </div>
          </div>
          <button
            onClick={() => onSelectEdge && onSelectEdge(null)}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-white rounded-lg transition-colors cursor-pointer"
            title="ปิดการตั้งค่าเส้น"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs custom-scrollbar bg-slate-50/50">
          {/* Connected Nodes Compact Summary */}
          <div className="p-3 bg-white border border-slate-200 rounded-xl flex items-center justify-between gap-2 shadow-2xs">
            <div className="flex-1 min-w-0">
              <span className="text-[10px] text-slate-400 font-bold uppercase block">
                จาก (Start)
              </span>
              <div className="font-bold text-slate-800 truncate">
                [{srcNode?.code || '?'}] {srcNode?.title || 'Unknown'}
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#00a8ff] shrink-0" />
            <div className="flex-1 min-w-0 text-right">
              <span className="text-[10px] text-slate-400 font-bold uppercase block">
                ไปยัง (End)
              </span>
              <div className="font-bold text-slate-800 truncate">
                [{tgtNode?.code || '?'}] {tgtNode?.title || 'Unknown'}
              </div>
            </div>
          </div>

          {/* 1. LINE COLOR (สีเส้นเชื่อม) */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between">
              <label className="text-slate-800 font-bold text-xs">
                1. สีเส้นเชื่อม (Line Color)
              </label>
              <span className="text-[10px] font-semibold text-emerald-600">
                ✓ คลิกเปลี่ยนทันที
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {COLOR_SWATCHES.map((preset) => {
                const isSelectedColor =
                  currentEdgeColor.toLowerCase() === preset.color.toLowerCase();
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      applyEdgeChange({
                        color: preset.color,
                        type: preset.type,
                      })
                    }
                    className={`flex items-center gap-2.5 p-2 rounded-xl border text-left transition-all cursor-pointer ${
                      isSelectedColor
                        ? 'border-[#00a8ff] bg-sky-50/70 ring-2 ring-[#00a8ff]/25 font-bold text-slate-900'
                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-700 font-medium'
                    }`}
                  >
                    <span
                      className="w-5 h-5 rounded-full shrink-0 flex items-center justify-center shadow-2xs"
                      style={{ backgroundColor: preset.color }}
                    >
                      {isSelectedColor && <Check className="w-3 h-3 text-white" />}
                    </span>
                    <span className="text-[11px] truncate">{preset.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. ARROW DIRECTION & HEADS (หัวลูกศรและทิศทาง) */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3 shadow-2xs">
            <label className="block text-slate-800 font-bold text-xs">
              2. หัวลูกศรและทิศทาง (Arrow Style)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => applyEdgeChange({ arrowType: 'end' })}
                className={`flex items-center gap-2.5 p-2.5 rounded-xl border transition-all cursor-pointer ${
                  currentArrowType === 'end'
                    ? 'border-[#00a8ff] bg-sky-50/70 ring-2 ring-[#00a8ff]/25 font-bold text-[#00a8ff]'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold'
                }`}
              >
                <svg width="24" height="14" viewBox="0 0 24 14" fill="none" className="shrink-0">
                  <line x1="2" y1="7" x2="18" y2="7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                  <path d="M 14 2.5 L 21 7 L 14 11.5 Z" fill="currentColor" />
                </svg>
                <span className="text-[11px] text-slate-800">ลูกศรหัวเดียว (ปกติ)</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  applyEdgeChange({
                    source: selectedEdge.target,
                    target: selectedEdge.source,
                    sourceHandle: selectedEdge.targetHandle,
                    targetHandle: selectedEdge.sourceHandle,
                    arrowType: 'end',
                    waypoints: selectedEdge.waypoints
                      ? [...selectedEdge.waypoints].reverse()
                      : undefined,
                  })
                }
                className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 hover:border-[#00a8ff] hover:bg-sky-50/40 text-slate-700 font-semibold transition-all cursor-pointer"
              >
                <svg width="24" height="14" viewBox="0 0 24 14" fill="none" className="shrink-0">
                  <line x1="6" y1="7" x2="22" y2="7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                  <path d="M 10 2.5 L 3 7 L 10 11.5 Z" fill="currentColor" />
                </svg>
                <span className="text-[11px] text-slate-800">สลับทิศลูกศรย้อนกลับ</span>
              </button>

              <button
                type="button"
                onClick={() => applyEdgeChange({ arrowType: 'both' })}
                className={`flex items-center gap-2.5 p-2.5 rounded-xl border transition-all cursor-pointer ${
                  currentArrowType === 'both'
                    ? 'border-[#00a8ff] bg-sky-50/70 ring-2 ring-[#00a8ff]/25 font-bold text-[#00a8ff]'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold'
                }`}
              >
                <svg width="24" height="14" viewBox="0 0 24 14" fill="none" className="shrink-0">
                  <line x1="6" y1="7" x2="18" y2="7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
                  <path d="M 9 2.5 L 2.5 7 L 9 11.5 Z" fill="currentColor" />
                  <path d="M 15 2.5 L 21.5 7 L 15 11.5 Z" fill="currentColor" />
                </svg>
                <span className="text-[11px] text-slate-800">ลูกศรสองหัว (ไป-กลับ)</span>
              </button>

              <button
                type="button"
                onClick={() => applyEdgeChange({ arrowType: 'none' })}
                className={`flex items-center gap-2.5 p-2.5 rounded-xl border transition-all cursor-pointer ${
                  currentArrowType === 'none'
                    ? 'border-[#00a8ff] bg-sky-50/70 ring-2 ring-[#00a8ff]/25 font-bold text-[#00a8ff]'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold'
                }`}
              >
                <svg width="24" height="14" viewBox="0 0 24 14" fill="none" className="shrink-0">
                  <line x1="2" y1="7" x2="22" y2="7" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                </svg>
                <span className="text-[11px] text-slate-800">ไม่มีหัวลูกศร</span>
              </button>
            </div>
          </div>

          {/* 3. LINE STYLE (รูปแบบเส้น: ทึบ / ประ / จุด) */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-2.5 shadow-2xs">
            <label className="block text-slate-800 font-bold text-xs">
              3. รูปแบบเส้น (Line Pattern)
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => applyEdgeChange({ style: 'solid' })}
                className={`flex flex-col items-center gap-1.5 p-2.5 rounded-xl border transition-all cursor-pointer ${
                  currentLineStyle === 'solid'
                    ? 'border-[#00a8ff] bg-sky-50/70 ring-2 ring-[#00a8ff]/25 font-bold text-[#00a8ff]'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold'
                }`}
              >
                <svg width="36" height="10" viewBox="0 0 36 10">
                  <line x1="2" y1="5" x2="34" y2="5" stroke="currentColor" strokeWidth="2.4" />
                </svg>
                <span className="text-[10.5px] text-slate-800">เส้นทึบ</span>
              </button>

              <button
                type="button"
                onClick={() => applyEdgeChange({ style: 'dashed' })}
                className={`flex flex-col items-center gap-1.5 p-2.5 rounded-xl border transition-all cursor-pointer ${
                  currentLineStyle === 'dashed'
                    ? 'border-[#00a8ff] bg-sky-50/70 ring-2 ring-[#00a8ff]/25 font-bold text-[#00a8ff]'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold'
                }`}
              >
                <svg width="36" height="10" viewBox="0 0 36 10">
                  <line x1="2" y1="5" x2="34" y2="5" stroke="currentColor" strokeWidth="2.4" strokeDasharray="6 4" />
                </svg>
                <span className="text-[10.5px] text-slate-800">เส้นประ</span>
              </button>

              <button
                type="button"
                onClick={() => applyEdgeChange({ style: 'dotted' })}
                className={`flex flex-col items-center gap-1.5 p-2.5 rounded-xl border transition-all cursor-pointer ${
                  currentLineStyle === 'dotted'
                    ? 'border-[#00a8ff] bg-sky-50/70 ring-2 ring-[#00a8ff]/25 font-bold text-[#00a8ff]'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold'
                }`}
              >
                <svg width="36" height="10" viewBox="0 0 36 10">
                  <line
                    x1="3"
                    y1="5"
                    x2="33"
                    y2="5"
                    stroke="currentColor"
                    strokeWidth="2.6"
                    strokeDasharray="2 4.5"
                    strokeLinecap="round"
                  />
                </svg>
                <span className="text-[10.5px] text-slate-800">เส้นจุด</span>
              </button>
            </div>
          </div>

          {/* 4. QUICK LABEL ON LINE */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-2 shadow-2xs">
            <label className="block text-slate-800 font-bold text-xs">
              4. ข้อความกำกับบนเส้น (ถ้ามี)
            </label>
            <input
              ref={edgeLabelInputRef}
              type="text"
              value={edgeLabel}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
              }}
              onChange={(e) => {
                const nextVal = e.target.value;
                setEdgeLabel(nextVal);
                if (onUpdateEdge) {
                  onUpdateEdge(selectedEdge.id, { label: nextVal || undefined }, false);
                }
                if (edgeLabelTimerRef.current) {
                  clearTimeout(edgeLabelTimerRef.current);
                }
                edgeLabelTimerRef.current = setTimeout(() => {
                  edgeLabelTimerRef.current = null;
                  applyEdgeChange({ label: nextVal.trim() || undefined });
                }, 450);
              }}
              onBlur={(e) => {
                if (edgeLabelTimerRef.current) {
                  clearTimeout(edgeLabelTimerRef.current);
                  edgeLabelTimerRef.current = null;
                }
                const finalVal = e.target.value.trim();
                setEdgeLabel(finalVal);
                applyEdgeChange({ label: finalVal || undefined });
              }}
              placeholder="พิมพ์ข้อความบนเส้น เช่น ใช่ / ไม่ใช่..."
              className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-semibold focus:outline-none focus:bg-white focus:border-[#00a8ff] select-text"
            />
            <div className="flex flex-wrap gap-1 pt-1">
              {EDGE_LABEL_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setEdgeLabel(preset);
                    applyEdgeChange({ label: preset });
                  }}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors cursor-pointer ${
                    edgeLabel === preset
                      ? 'bg-[#00a8ff] text-white border-[#00a8ff]'
                      : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                  }`}
                >
                  {preset}
                </button>
              ))}
              {edgeLabel && (
                <button
                  type="button"
                  onClick={() => {
                    setEdgeLabel('');
                    applyEdgeChange({ label: undefined });
                  }}
                  className="px-2 py-0.5 rounded-md text-[10px] font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  ล้างข้อความ
                </button>
              )}
            </div>
          </div>

          {/* Interactive Drag Hint */}
          <div className="p-3 bg-sky-50/80 border border-sky-200 rounded-xl flex items-center justify-between gap-2 text-[11px] text-sky-950">
            <div className="leading-snug font-medium">
              💡 <strong>ปรับแนวเส้นบนกระดาน:</strong> ลากจุดสีฟ้ากลางเส้นเพื่อดัดมุม หรือลากจุดสีฟ้าที่ปลายลูกศรเพื่อย้ายจุดเชื่อมต่อ
            </div>
            {selectedEdge.waypoints && selectedEdge.waypoints.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  applyEdgeChange({
                    waypoints: undefined,
                    routeType: undefined,
                  })
                }
                className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-sky-100 text-sky-900 border border-sky-300 font-bold shrink-0 cursor-pointer shadow-2xs"
              >
                ↺ รีเซ็ตแนวเส้น
              </button>
            )}
          </div>
        </div>

        <div className="p-3 border-t border-slate-200 bg-white flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onDeleteEdge(selectedEdge.id)}
            className="w-full py-2.5 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <Trash2 className="w-4 h-4" />
            <span>ลบเส้นเชื่อมโยงนี้ (Delete Line)</span>
          </button>
        </div>
      </aside>
    );
  }

  // ============================================================================
  // 2. DIRECTORY FALLBACK (IF NO NODE IS CURRENTLY SELECTED OR DIRECTORY TAB)
  // ============================================================================
  if (!node || panelTab === 'directory') {
    return (
      <aside
        id="process-detail-panel"
        className="w-96 xl:w-[440px] bg-white border-l border-slate-200 text-slate-900 flex flex-col h-full z-30 shadow-2xl overflow-hidden select-none shrink-0"
      >
        <div className="p-4 border-b border-slate-200 bg-white">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
              {currentSection.code} • ขวา (Right Flow Menu)
            </span>
            <div className="flex items-center gap-1">
              {node && (
                <button
                  onClick={() => setPanelTab(isEditMode && canEdit ? 'configure' : 'reference')}
                  className="px-2.5 py-1 text-[11px] font-bold text-blue-600 hover:bg-blue-50 rounded-lg cursor-pointer"
                >
                  ← กลับไปที่ STEP {node.code}
                </button>
              )}
              <button
                onClick={() => setIsCollapsed(true)}
                className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                title="พับเก็บแถบเมนูด้านขวา"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          <h2 className="text-sm font-bold text-slate-900 leading-snug">
            {currentSection.title}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            คลิกเลือกโหนดจากรายการด้านล่างเพื่อดูข้อมูลอ้างอิงหรือตั้งค่าโหนดทางด้านขวา ({allNodes.length} ขั้นตอน)
          </p>

          {isEditMode && canEdit && onAddNode && (
            <button
              type="button"
              onClick={() => onAddNode('process', swimlanes[0]?.id || 'customer')}
              className="mt-3 w-full py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>สร้างกล่องใหม่ใน Flow นี้</span>
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-1.5 text-xs custom-scrollbar bg-slate-50/50">
          {allNodes.map((item) => {
            const itemLane = swimlanes.find((l) => l.id === item.swimlaneId);
            const isCurrent = node?.id === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onSelectNode(item.id);
                  setPanelTab(isEditMode && canEdit ? 'configure' : 'reference');
                }}
                className={`w-full text-left p-2.5 rounded-xl border transition-all flex items-center justify-between gap-2 cursor-pointer ${
                  isCurrent
                    ? 'bg-blue-50 border-blue-400 shadow-xs'
                    : 'bg-white hover:bg-slate-50 border-slate-200'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 border border-slate-200">
                      STEP {item.code}
                    </span>
                    {itemLane && (
                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded-full truncate"
                        style={{
                          backgroundColor: `${itemLane.color}15`,
                          color: itemLane.color,
                        }}
                      >
                        {itemLane.name}
                      </span>
                    )}
                    {item.sla && (
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                        {item.sla}
                      </span>
                    )}
                  </div>
                  <div className="font-bold text-slate-800 truncate">{item.title}</div>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>
            );
          })}
        </div>
      </aside>
    );
  }

  // ============================================================================
  // 3. ACTIVE NODE: STANDARDIZED RIGHT-SIDE MENU (REFERENCE VIEW + CONFIGURE)
  // ============================================================================
  const lane = swimlanes.find((l) => l.id === node.swimlaneId);
  const isDecision = node.type === 'decision';

  // Upstream & Downstream items
  const upstreamItems = node.upstreamIds
    .map((upId) => {
      const upNode = allNodes.find((n) => n.id === upId);
      const connectingEdge = edges.find((e) => e.source === upId && e.target === node.id);
      return { node: upNode, edge: connectingEdge };
    })
    .filter((item): item is { node: ProcessNode; edge: ProcessEdge | undefined } =>
      Boolean(item.node)
    );

  const downstreamItems = node.downstreamIds
    .map((downId) => {
      const downNode = allNodes.find((n) => n.id === downId);
      const connectingEdge = edges.find((e) => e.source === node.id && e.target === downId);
      return { node: downNode, edge: connectingEdge };
    })
    .filter((item): item is { node: ProcessNode; edge: ProcessEdge | undefined } =>
      Boolean(item.node)
    );

  // Save Node Handler (updates node right from the Right-Side Panel)
  const handleSaveNodeConfiguration = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!onSaveNode || !title.trim()) return;

    const inputs = inputsStr
      .split('\n')
      .map((i) => i.trim())
      .filter(Boolean);
    const outputs = outputsStr
      .split('\n')
      .map((o) => o.trim())
      .filter(Boolean);
    const businessRules = businessRulesStr
      .split('\n')
      .map((b) => b.trim())
      .filter(Boolean);

    let updatedY = node.y;
    if (swimlaneId !== node.swimlaneId) {
      const targetLane = swimlanes.find((l) => l.id === swimlaneId);
      if (targetLane) {
        updatedY = targetLane.y + 45;
      }
    }

    const targetSecMeta = findSectionMetaById(targetSection);
    const updatedNode: ProcessNode = {
      ...node,
      code: code.trim() || node.code,
      title: title.trim(),
      titleEn: titleEn.trim() || title.trim(),
      type,
      swimlaneId,
      y: updatedY,
      sla: sla.trim() || undefined,
      description: description.trim() || title.trim(),
      tools: toolsList.length > 0 ? toolsList : undefined,
      inputs: inputs.length > 0 ? inputs : undefined,
      outputs: outputs.length > 0 ? outputs : undefined,
      businessRules: businessRules.length > 0 ? businessRules : undefined,
      needsVerification,
      verificationNotes: needsVerification ? verificationNotes.trim() : undefined,
      crossSectionLink:
        hasCrossSectionLink || type === 'handoff'
          ? {
              targetSection,
              targetNodeId:
                targetNodeId ||
                ALL_SECTIONS_MAP[targetSection]?.nodes[0]?.id ||
                'node-1-1',
              direction: linkDirection,
              label:
                linkLabel.trim() ||
                `ไปยัง ${targetSecMeta?.shortTitle || targetSection}`,
            }
          : undefined,
    };

    onSaveNode(updatedNode);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const toggleToolPreset = (toolName: string) => {
    setToolsList((prev) =>
      prev.includes(toolName) ? prev.filter((t) => t !== toolName) : [...prev, toolName]
    );
  };

  const handleAddCustomTool = () => {
    const trimmed = customToolInput.trim();
    if (!trimmed) return;
    if (!toolsList.includes(trimmed)) {
      setToolsList((prev) => [...prev, trimmed]);
    }
    setCustomToolInput('');
  };

  const targetSectionNodes = ALL_SECTIONS_MAP[targetSection]?.nodes || [];

  return (
    <aside
      id="process-detail-panel"
      className="w-96 xl:w-[440px] bg-white border-l border-slate-200 text-slate-900 flex flex-col h-full z-30 shadow-2xl overflow-hidden select-none transition-all duration-200 shrink-0"
    >
      {/* ================================================================== */}
      {/* TOP STICKY HEADER & MODE SWITCHER (REFERENCE VIEW vs CONFIGURE) */}
      {/* ================================================================== */}
      <div className="p-4 border-b border-slate-200 bg-white space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
              STEP {node.code}
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
              {currentSection.code}
            </span>
            {lane && (
              <span
                className="text-[11px] font-bold px-2 py-0.5 rounded-full truncate max-w-[150px]"
                style={{
                  backgroundColor: `${lane.color}15`,
                  color: lane.color,
                  border: `1px solid ${lane.color}40`,
                }}
              >
                {lane.name}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setPanelTab('directory')}
              className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              title="ดูรายการโหนดทั้งหมดใน Flow นี้"
            >
              <ListTree className="w-4 h-4" />
            </button>
            <button
              id="btn-close-detail-panel"
              onClick={() => setIsCollapsed(true)}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              title="พับแถบเมนูด้านขวา"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Process Step Title */}
        <div>
          <h2 className="text-base font-bold text-slate-900 leading-snug">
            {node.title}
          </h2>
          {node.titleEn && (
            <p className="text-xs text-slate-500 mt-0.5 font-medium">
              {node.titleEn}
            </p>
          )}
        </div>

        {/* Segmented Mode Switcher inside Right-Side Panel */}
        <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
          <button
            type="button"
            onClick={() => setPanelTab('reference')}
            className={`flex-1 py-1.5 px-2.5 rounded-lg font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              panelTab === 'reference'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>ข้อมูลอ้างอิง (Ref Menu)</span>
          </button>

          {isEditMode && canEdit && (
            <button
              type="button"
              onClick={() => setPanelTab('configure')}
              className={`flex-1 py-1.5 px-2.5 rounded-lg font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                panelTab === 'configure'
                  ? 'bg-amber-500 text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {isAdmin ? (
                <>
                  <Sliders className="w-3.5 h-3.5" />
                  <span>ตั้งค่าโหนด (Configure)</span>
                </>
              ) : (
                <>
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>แก้ไขรายละเอียด</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* ================================================================== */}
      {/* TAB A: STANDARDIZED REFERENCE MENU VIEW (Menu หน้าที่เรา Ref ให้) */}
      {/* ================================================================== */}
      {panelTab === 'reference' ? (
        <>
          <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs custom-scrollbar bg-slate-50/50">
            {/* SLA & Node Type Summary Bar */}
            <div className="flex flex-wrap items-center gap-2">
              {node.sla ? (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-300 text-xs font-bold shadow-2xs">
                  <Clock className="w-3.5 h-3.5" />
                  <span>SLA: {node.sla}</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white text-slate-500 border border-slate-200 text-xs font-medium">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <span>SLA: ไม่ระบุ</span>
                </div>
              )}

              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white text-slate-700 border border-slate-200 text-xs font-semibold capitalize shadow-2xs">
                <Layers className="w-3.5 h-3.5 text-blue-600" />
                <span>ประเภท: {node.type}</span>
              </div>

              {isDecision && (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 border border-amber-300 text-xs font-bold shadow-2xs">
                  <GitBranch className="w-3.5 h-3.5 text-amber-600" />
                  <span>Decision Gateway</span>
                </div>
              )}
            </div>

            {node.needsVerification && (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-start gap-2 shadow-2xs">
                <HelpCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">[Needs verification]: </span>
                  <span>
                    {node.verificationNotes || 'ต้องการการยืนยันข้อความหรือตัวเลข SLA จากทีมงาน'}
                  </span>
                </div>
              </div>
            )}

            {/* Cross-Section Handoff / Reference Flow Card */}
            {node.crossSectionLink && (
              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-200 shadow-xs">
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-1.5 text-blue-800 font-bold uppercase tracking-wider text-[11px]">
                    <Share2 className="w-4 h-4 text-blue-600" />
                    <span>Reference Flow / Cross-Section Link</span>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-600 text-white">
                    {node.crossSectionLink.direction === 'forward'
                      ? 'ส่งต่อขั้นตอนถัดไป'
                      : 'รับช่วงต่อ'}
                  </span>
                </div>

                <p className="text-xs text-slate-700 mb-3 leading-snug font-medium">
                  {node.crossSectionLink.description ||
                    `เชื่อมโยงข้าม Section ไปยัง ${node.crossSectionLink.label}`}
                </p>

                {onNavigateSection && (
                  <button
                    onClick={() =>
                      onNavigateSection(
                        toModeSectionId(node.crossSectionLink!.targetSection, activeFlowMode),
                        node.crossSectionLink!.targetNodeId
                      )
                    }
                    className="w-full py-2.5 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer"
                  >
                    <span>เปิดดู Flow ที่อ้างอิง: {node.crossSectionLink.label}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}

            {/* 1. Activity / Description */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <h3 className="text-slate-600 font-bold uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-blue-600" />
                  <span>1. Activity / Description (กิจกรรมและคำอธิบาย)</span>
                </h3>
                {isEditMode && canEdit && (
                  <button
                    onClick={() => setPanelTab('configure')}
                    className="text-[10px] font-bold text-blue-600 hover:underline cursor-pointer"
                  >
                    ✎ แก้ไข
                  </button>
                )}
              </div>
              <div className="text-slate-700 leading-relaxed bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
                {node.description || '-'}
              </div>
            </div>

            {/* 2. Previous Step(s) */}
            <div>
              <h3 className="text-blue-700 font-bold uppercase tracking-wider text-[10px] mb-1.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>2. Previous Step (ขั้นตอนก่อนหน้า)</span>
                </span>
                <span className="text-[10px] text-slate-400 font-normal">
                  {upstreamItems.length} ขั้นตอน
                </span>
              </h3>

              {upstreamItems.length === 0 ? (
                <div className="text-slate-500 italic bg-white p-3 rounded-xl border border-slate-200 text-center shadow-2xs">
                  {node.crossSectionLink?.direction === 'backward'
                    ? `รับช่วงต่อจาก ${node.crossSectionLink.label}`
                    : 'จุดเริ่มต้นของโฟลว์ (Initial Entry Point)'}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {upstreamItems.map(({ node: upNode, edge }) => (
                    <button
                      key={upNode.id}
                      onClick={() => onSelectNode(upNode.id)}
                      className="w-full text-left p-2.5 rounded-xl bg-white hover:bg-blue-50/50 border border-slate-200 hover:border-blue-400 transition-all flex items-center justify-between group shadow-2xs cursor-pointer"
                    >
                      <div>
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span className="font-mono text-[10px] font-bold text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                            STEP {upNode.code}
                          </span>
                          {edge?.label && (
                            <span className="text-[10px] text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200">
                              {edge.label}
                            </span>
                          )}
                        </div>
                        <div className="text-slate-800 font-semibold text-xs group-hover:text-blue-700">
                          {upNode.title}
                        </div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 transition-transform group-hover:translate-x-0.5" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* 3. Next Step(s) */}
            <div>
              <h3 className="text-emerald-700 font-bold uppercase tracking-wider text-[10px] mb-1.5 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>3. Next Step (ขั้นตอนถัดไป)</span>
                </span>
                <span className="text-[10px] text-slate-400 font-normal">
                  {downstreamItems.length} เส้นทาง
                </span>
              </h3>

              {downstreamItems.length === 0 ? (
                <div className="text-slate-500 italic bg-white p-3 rounded-xl border border-slate-200 text-center shadow-2xs">
                  {node.crossSectionLink?.direction === 'forward'
                    ? `ส่งต่อ ${node.crossSectionLink.label}`
                    : 'จุดสิ้นสุดกระบวนการ (Termination Point)'}
                </div>
              ) : (
                <div className="space-y-1.5">
                  {downstreamItems.map(({ node: downNode, edge }) => {
                    const isBranchYes = edge?.type === 'branch-yes';
                    const isBranchNo = edge?.type === 'branch-no';
                    const isLoop = edge?.type === 'loopback';

                    return (
                      <button
                        key={downNode.id}
                        onClick={() => onSelectNode(downNode.id)}
                        className="w-full text-left p-2.5 rounded-xl bg-white hover:bg-emerald-50/50 border border-slate-200 hover:border-emerald-400 transition-all flex items-center justify-between group shadow-2xs cursor-pointer"
                      >
                        <div>
                          <div className="flex items-center gap-1.5 mb-0.5">
                            <span className="font-mono text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                              STEP {downNode.code}
                            </span>
                            {edge?.label && (
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                                  isLoop
                                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                    : isBranchYes
                                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                    : isBranchNo
                                    ? 'bg-rose-50 text-rose-800 border border-rose-200'
                                    : 'bg-slate-100 text-slate-700 border border-slate-200'
                                }`}
                              >
                                {edge.label}
                              </span>
                            )}
                          </div>
                          <div className="text-slate-800 font-semibold text-xs group-hover:text-emerald-700">
                            {downNode.title}
                          </div>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-600 transition-transform group-hover:translate-x-0.5" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 4. Decision / Condition & Business Rules (Always Visible per Reference Menu) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <h3 className="text-slate-600 font-bold uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                  <CheckSquare className="w-3.5 h-3.5 text-emerald-600" />
                  <span>4. Decision / Condition (เงื่อนไขและกฎธุรกิจ)</span>
                </h3>
                {isEditMode && canEdit && (
                  <button
                    onClick={() => setPanelTab('configure')}
                    className="text-[10px] font-bold text-blue-600 hover:underline cursor-pointer"
                  >
                    + ตั้งค่าเงื่อนไข
                  </button>
                )}
              </div>
              <ul className="space-y-1.5 bg-white p-3 rounded-xl border border-slate-200 shadow-2xs">
                {node.businessRules && node.businessRules.length > 0 ? (
                  node.businessRules.map((rule, idx) => (
                    <li key={idx} className="text-slate-700 flex items-start gap-2">
                      <div className="w-1.5 h-1.5 rounded-full bg-blue-600 mt-1.5 shrink-0" />
                      <span className="leading-snug">{rule}</span>
                    </li>
                  ))
                ) : (
                  <li className="text-slate-400 italic">
                    ยังไม่ได้ระบุเงื่อนไขพิเศษ (ดำเนินการตามมาตรฐานขั้นตอนปกติ)
                  </li>
                )}
              </ul>
            </div>

            {/* 5. Related Document / Deliverables (Always Visible per Reference Menu) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <h3 className="text-slate-600 font-bold uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                  <FileCheck className="w-3.5 h-3.5 text-blue-500" />
                  <span>5. Related Document (เอกสารนำเข้า & ผลลัพธ์ที่ได้)</span>
                </h3>
                {isEditMode && canEdit && (
                  <button
                    onClick={() => setPanelTab('configure')}
                    className="text-[10px] font-bold text-blue-600 hover:underline cursor-pointer"
                  >
                    + ตั้งค่าเอกสาร
                  </button>
                )}
              </div>
              <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs space-y-2.5">
                <div>
                  <div className="text-[10px] font-bold text-blue-700 uppercase mb-1">
                    Inputs / ข้อมูลนำเข้า:
                  </div>
                  {node.inputs && node.inputs.length > 0 ? (
                    <ul className="space-y-1">
                      {node.inputs.map((inp, idx) => (
                        <li key={idx} className="text-slate-700 flex items-start gap-2">
                          <span className="text-blue-600 font-bold">•</span>
                          <span>{inp}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="text-slate-400 italic">ไม่มีเอกสารนำเข้าเพิ่มเติม</div>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100">
                  <div className="text-[10px] font-bold text-emerald-700 uppercase mb-1">
                    Outputs / เอกสารและผลลัพธ์ที่ได้:
                  </div>
                  {node.outputs && node.outputs.length > 0 ? (
                    <ul className="space-y-1">
                      {node.outputs.map((out, idx) => (
                        <li key={idx} className="text-slate-700 flex items-start gap-2">
                          <span className="text-emerald-600 font-bold">✓</span>
                          <span>{out}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="text-slate-400 italic">ไม่มีเอกสารส่งออกเพิ่มเติม</div>
                  )}
                </div>
              </div>
            </div>

            {/* 6. System / Tool (Always Visible per Reference Menu) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <h3 className="text-slate-600 font-bold uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 text-amber-600" />
                  <span>6. System / Tool (ระบบและเครื่องมือที่ใช้)</span>
                </h3>
                {isEditMode && canEdit && (
                  <button
                    onClick={() => setPanelTab('configure')}
                    className="text-[10px] font-bold text-blue-600 hover:underline cursor-pointer"
                  >
                    + เลือกเครื่องมือ
                  </button>
                )}
              </div>
              {node.tools && node.tools.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {node.tools.map((t, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded-lg bg-white text-slate-800 border border-slate-200 font-semibold shadow-2xs"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="bg-white p-3 rounded-xl border border-slate-200 text-slate-400 italic shadow-2xs">
                  ยังไม่ได้ระบุระบบหรือเครื่องมือ
                </div>
              )}
            </div>
          </div>

          {/* Reference View Footer Actions */}
          <div className="p-3 border-t border-slate-200 bg-white flex items-center gap-2">
            <button
              onClick={onTraceAncestry}
              className="flex-1 py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors shadow-xs cursor-pointer"
              title="ไฮไลต์เส้นทางทั้งหมดที่เชื่อมโยงกับขั้นตอนนี้"
            >
              <Sparkles className="w-3.5 h-3.5 text-blue-200" />
              <span>Trace Process</span>
            </button>

            {isEditMode && canEdit && (
              <button
                onClick={() => setPanelTab('configure')}
                className="py-2 px-3.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                title="แก้ไขข้อมูลโหนดนี้ในแถบเมนูด้านขวาทันที"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>{isAdmin ? 'ตั้งค่าโหนดนี้' : 'แก้ไขรายละเอียด'}</span>
              </button>
            )}
          </div>
        </>
      ) : (
        /* ================================================================== */
        /* TAB B: IN-PLACE RIGHT-SIDE NODE CONFIGURATION (ตั้งค่าโหนดด้านขวา) */
        /* ================================================================== */
        <>
          <form
            onSubmit={handleSaveNodeConfiguration}
            className="flex-1 overflow-y-auto p-4 space-y-4 text-xs custom-scrollbar bg-slate-50/60"
          >
            {/* 0. Core Identity: Full Structural Config for Admin & Editor */}
            <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-3 shadow-2xs">
              <div className="text-[11px] font-bold text-slate-800 flex items-center justify-between border-b border-slate-100 pb-1.5">
                <span>ข้อมูลหลักของกล่อง (Node Identity & Owner)</span>
                <span className="text-[10px] text-blue-600 font-semibold">
                  ย้ายแถบทีม (Swimlane) อัตโนมัติ
                </span>
              </div>

              {canEdit && (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-slate-600 font-bold mb-1">
                        รหัสขั้นตอน (Step Code)
                      </label>
                      <input
                        type="text"
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-slate-600 font-bold mb-1">
                        ประเภทโหนด (Type)
                      </label>
                      <select
                        value={type}
                        onChange={(e) => {
                          const nextType = e.target.value as NodeType;
                          setType(nextType);
                          if (nextType === 'handoff') setHasCrossSectionLink(true);
                        }}
                        className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="process">Process (ปฏิบัติงาน)</option>
                        <option value="decision">Decision (ตัดสินใจ)</option>
                        <option value="start">Start (เริ่มต้น)</option>
                        <option value="end">End (สิ้นสุด/Loss)</option>
                        <option value="handoff">Handoff (ส่งต่อ Section)</option>
                        <option value="tool">System / Tool</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-600 font-bold mb-1">
                      ทีมผู้รับผิดชอบ (Swimlane)
                    </label>
                    <select
                      value={swimlaneId}
                      onChange={(e) => setSwimlaneId(e.target.value as SwimlaneId)}
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      {swimlanes.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name} ({l.role})
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div>
                <label className="block text-slate-600 font-bold mb-1">
                  ชื่อขั้นตอน (Title) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              {canEdit && (
                <div>
                  <label className="block text-slate-600 font-bold mb-1">
                    ชื่อภาษาอังกฤษ (Title EN)
                  </label>
                  <input
                    type="text"
                    value={titleEn}
                    onChange={(e) => setTitleEn(e.target.value)}
                    className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              )}

              {/* SLA Quick Presets */}
              <div className="pt-1 border-t border-slate-100 space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-slate-600 font-bold flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-emerald-600" />
                    <span>กำหนดเวลามาตรฐาน (SLA)</span>
                  </label>
                  {sla && (
                    <button
                      type="button"
                      onClick={() => setSla('')}
                      className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
                    >
                      ล้างค่า SLA
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-1">
                  {SLA_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setSla(preset)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-all cursor-pointer ${
                        sla === preset
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-slate-50 hover:bg-emerald-50 text-slate-600 border-slate-200'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={sla}
                  onChange={(e) => setSla(e.target.value)}
                  placeholder="พิมพ์ระบุ SLA หรือคลิกปุ่มด่วนด้านบน"
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* 1. Activity / Description */}
            <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-2 shadow-2xs">
              <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-blue-600" />
                <span>1. Activity / Description (กิจกรรมและคำอธิบาย)</span>
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="อธิบายรายละเอียดการปฏิบัติงานของขั้นตอนนี้..."
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* 2 & 3. Previous Step & Next Step Connections Manager */}
            {canEdit && (
            <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-3 shadow-2xs">
              <div className="text-[10px] font-bold uppercase tracking-wider text-blue-700 flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5" />
                <span>2 & 3. Previous / Next Steps (จัดการเส้นเชื่อมโยงโหนด)</span>
              </div>

              {/* Upstream (Previous Steps) */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-slate-700">
                  ขั้นตอนก่อนหน้า (Previous Steps: {upstreamItems.length})
                </div>
                {upstreamItems.map(({ node: upNode, edge }) => (
                  <div
                    key={upNode.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slate-50 border border-slate-200"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectNode(upNode.id)}
                      className="text-left truncate flex-1 font-semibold text-slate-800 hover:text-blue-600 cursor-pointer"
                    >
                      [{upNode.code}] {upNode.title}
                    </button>
                    <div className="flex items-center gap-1">
                      {edge && onSelectEdge && (
                        <button
                          type="button"
                          onClick={() => onSelectEdge(edge.id)}
                          className="px-1.5 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-800 rounded hover:bg-amber-200 cursor-pointer"
                          title="ตั้งค่าจุดเชื่อม 12 มุม / เงื่อนไขบนเส้นเชื่อมนี้"
                        >
                          {edge.label || 'ตั้งค่าเส้น'}
                        </button>
                      )}
                      {edge && onDeleteEdge && (
                        <button
                          type="button"
                          onClick={() => onDeleteEdge(edge.id)}
                          className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                          title="ลบเส้นเชื่อมจากขั้นตอนนี้"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}

                {onCreateEdge && (
                  <div className="flex items-center gap-1.5 pt-1">
                    <select
                      value={newUpstreamId}
                      onChange={(e) => setNewUpstreamId(e.target.value)}
                      className="flex-1 px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px]"
                    >
                      <option value="">+ เลือกโหนดก่อนหน้าเพื่อเชื่อมเข้า...</option>
                      {allNodes
                        .filter((n) => n.id !== node.id && !node.upstreamIds.includes(n.id))
                        .map((n) => (
                          <option key={n.id} value={n.id}>
                            [{n.code}] {n.title}
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      disabled={!newUpstreamId}
                      onClick={() => {
                        if (newUpstreamId) {
                          onCreateEdge(newUpstreamId, node.id, 'right', 'left');
                          setNewUpstreamId('');
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white font-bold text-[11px] cursor-pointer"
                    >
                      เชื่อม
                    </button>
                  </div>
                )}
              </div>

              {/* Downstream (Next Steps) */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <div className="text-[11px] font-bold text-emerald-700">
                  ขั้นตอนถัดไป (Next Steps: {downstreamItems.length})
                </div>
                {downstreamItems.map(({ node: downNode, edge }) => (
                  <div
                    key={downNode.id}
                    className="p-2 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectNode(downNode.id)}
                        className="text-left truncate flex-1 font-semibold text-slate-800 hover:text-emerald-700 cursor-pointer"
                      >
                        ➔ [{downNode.code}] {downNode.title}
                      </button>
                      <div className="flex items-center gap-1">
                        {edge && onSelectEdge && (
                          <button
                            type="button"
                            onClick={() => onSelectEdge(edge.id)}
                            className="px-1.5 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-800 rounded hover:bg-amber-200 cursor-pointer"
                            title="ตั้งค่าเงื่อนไขบนเส้นเชื่อมนี้"
                          >
                            {edge.label || 'ตั้งค่าเส้น'}
                          </button>
                        )}
                        {edge && onDeleteEdge && (
                          <button
                            type="button"
                            onClick={() => onDeleteEdge(edge.id)}
                            className="p-1 text-rose-500 hover:bg-rose-50 rounded cursor-pointer"
                            title="ลบเส้นเชื่อมไปขั้นตอนนี้"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}

                {onCreateEdge && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center gap-1.5">
                      <select
                        value={newDownstreamId}
                        onChange={(e) => setNewDownstreamId(e.target.value)}
                        className="flex-1 px-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px]"
                      >
                        <option value="">+ เลือกโหนดถัดไปเพื่อเชื่อมออก...</option>
                        {allNodes
                          .filter((n) => n.id !== node.id && !node.downstreamIds.includes(n.id))
                          .map((n) => (
                            <option key={n.id} value={n.id}>
                              [{n.code}] {n.title}
                            </option>
                          ))}
                      </select>
                      <button
                        type="button"
                        disabled={!newDownstreamId}
                        onClick={() => {
                          if (newDownstreamId) {
                            onCreateEdge(node.id, newDownstreamId, 'right', 'left');
                            setNewDownstreamId('');
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-bold text-[11px] cursor-pointer"
                      >
                        เชื่อม
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
            )}

            {/* 4. Decision / Condition & Business Rules */}
            <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-2 shadow-2xs">
              <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                <CheckSquare className="w-3.5 h-3.5 text-emerald-600" />
                <span>4. Decision / Condition (เงื่อนไขและกฎธุรกิจ บรรทัดละ 1 ข้อ)</span>
              </label>
              <textarea
                rows={3}
                value={businessRulesStr}
                onChange={(e) => setBusinessRulesStr(e.target.value)}
                placeholder="เช่น ติดต่อกลับภายใน 20 นาที&#10;หากไม่รับสายให้ทัก LINE OA"
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* 5. Related Document (Inputs & Outputs) */}
            <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-3 shadow-2xs">
              <div className="text-slate-700 font-bold uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                <FileCheck className="w-3.5 h-3.5 text-blue-600" />
                <span>5. Related Document (เอกสารนำเข้า & ผลลัพธ์ที่ได้)</span>
              </div>
              <div>
                <label className="block text-slate-600 font-bold mb-1 text-[11px]">
                  เอกสารและข้อมูลนำเข้า (Inputs — บรรทัดละ 1 ข้อ)
                </label>
                <textarea
                  rows={2}
                  value={inputsStr}
                  onChange={(e) => setInputsStr(e.target.value)}
                  placeholder="เช่น บิลค่าไฟย้อนหลัง&#10;พิกัดสถานที่ติดตั้ง"
                  className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
              <div>
                <label className="block text-slate-600 font-bold mb-1 text-[11px]">
                  ผลลัพธ์ / เอกสารส่งออก (Outputs — บรรทัดละ 1 ข้อ)
                </label>
                <textarea
                  rows={2}
                  value={outputsStr}
                  onChange={(e) => setOutputsStr(e.target.value)}
                  placeholder="เช่น ใบเสนอราคา (PDF)&#10;อัปเดตสถานะใน CRM"
                  className="w-full px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
              </div>
            </div>

            {/* 6. System / Tool */}
            <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-2.5 shadow-2xs">
              <label className="block text-slate-700 font-bold uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-amber-600" />
                <span>6. System / Tool (คลิกเลือกเครื่องมือที่ใช้)</span>
              </label>
              <div className="flex flex-wrap gap-1">
                {TOOL_PRESETS.map((preset) => {
                  const active = toolsList.includes(preset);
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => toggleToolPreset(preset)}
                      className={`px-2 py-1 rounded-lg text-[10.5px] font-bold border transition-all cursor-pointer ${
                        active
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-50 hover:bg-blue-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {active ? `✓ ${preset}` : `+ ${preset}`}
                    </button>
                  );
                })}
              </div>

              {toolsList.filter((t) => !TOOL_PRESETS.includes(t)).length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {toolsList
                    .filter((t) => !TOOL_PRESETS.includes(t))
                    .map((customTool) => (
                      <span
                        key={customTool}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-blue-50 text-blue-800 border border-blue-200 text-[10.5px] font-bold"
                      >
                        <span>{customTool}</span>
                        <button
                          type="button"
                          onClick={() => toggleToolPreset(customTool)}
                          className="text-blue-600 hover:text-blue-900 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                </div>
              )}

              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={customToolInput}
                  onChange={(e) => setCustomToolInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomTool();
                    }
                  }}
                  placeholder="เพิ่มชื่อระบบ/เครื่องมืออื่นๆ..."
                  className="flex-1 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
                />
                <button
                  type="button"
                  onClick={handleAddCustomTool}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold cursor-pointer"
                >
                  + เพิ่ม
                </button>
              </div>
            </div>

            {/* 7. Reference Flow / Cross-Section Link Setup & Verification Flag */}
            {canEdit && (
              <>
                <div className="bg-blue-50/60 p-3.5 rounded-xl border border-blue-200 space-y-2.5">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hasCrossSectionLink}
                      onChange={(e) => setHasCrossSectionLink(e.target.checked)}
                      className="w-4 h-4 rounded text-blue-600"
                    />
                    <span className="font-bold text-blue-900 flex items-center gap-1.5">
                      <Share2 className="w-3.5 h-3.5 text-blue-600" />
                      <span>อ้างอิง / เชื่อมต่อไปยังหน้า Flow อื่น (Cross-Section Ref)</span>
                    </span>
                  </label>

                  {hasCrossSectionLink && (
                    <div className="space-y-2 pt-1">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          หน้า Flow ปลายทาง (Target Section)
                        </label>
                        <select
                          value={targetSection}
                          onChange={(e) => {
                            const sec = e.target.value as SectionId;
                            setTargetSection(sec);
                            const firstNode = ALL_SECTIONS_MAP[sec]?.nodes[0]?.id || '';
                            setTargetNodeId(firstNode);
                          }}
                          className="w-full px-2.5 py-1.5 bg-white border border-blue-300 rounded-lg font-semibold text-slate-900"
                        >
                          {modeSectionsConfig.map((sec) => (
                            <option key={sec.id} value={sec.id}>
                              {sec.code}: {sec.shortTitle}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 mb-1">
                          โหนดปลายทางที่อ้างอิง (Target Node in Flow)
                        </label>
                        <select
                          value={targetNodeId}
                          onChange={(e) => setTargetNodeId(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-white border border-blue-300 rounded-lg font-medium text-slate-900"
                        >
                          {targetSectionNodes.map((n) => (
                            <option key={n.id} value={n.id}>
                              [{n.code}] {n.title}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            ทิศทาง
                          </label>
                          <select
                            value={linkDirection}
                            onChange={(e) =>
                              setLinkDirection(e.target.value as 'forward' | 'backward')
                            }
                            className="w-full px-2 py-1.5 bg-white border border-blue-300 rounded-lg font-semibold text-slate-900"
                          >
                            <option value="forward">ส่งต่อไปยัง Flow ถัดไป</option>
                            <option value="backward">รับช่วงต่อจาก Flow ก่อนหน้า</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            ข้อความปุ่มลิงก์
                          </label>
                          <input
                            type="text"
                            value={linkLabel}
                            onChange={(e) => setLinkLabel(e.target.value)}
                            placeholder="เช่น ไปยัง Section 2"
                            className="w-full px-2.5 py-1.5 bg-white border border-blue-300 rounded-lg text-slate-900"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Needs Verification Flag */}
                <div className="bg-amber-50/70 p-3 rounded-xl border border-amber-200 space-y-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={needsVerification}
                      onChange={(e) => setNeedsVerification(e.target.checked)}
                      className="w-4 h-4 rounded text-amber-600"
                    />
                    <span className="font-bold text-amber-900">
                      ติดป้ายต้องการการยืนยันข้อมูล ([Needs Verification])
                    </span>
                  </label>
                  {needsVerification && (
                    <input
                      type="text"
                      value={verificationNotes}
                      onChange={(e) => setVerificationNotes(e.target.value)}
                      placeholder="ระบุหมายเหตุที่ต้องตรวจสอบ..."
                      className="w-full px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg text-slate-900"
                    />
                  )}
                </div>
              </>
            )}
          </form>

          {/* Configure Tab Sticky Footer */}
          <div className="p-3 border-t border-slate-200 bg-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {canEdit && onDeleteNode && (
                <button
                  type="button"
                  onClick={() => onDeleteNode(node.id)}
                  className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition-colors cursor-pointer"
                  title="ลบกล่องขั้นตอนนี้"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              {canEdit && onDuplicateNode && (
                <button
                  type="button"
                  onClick={() => onDuplicateNode(node)}
                  className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1 transition-colors cursor-pointer"
                  title="คัดลอกเป็นกล่องใหม่"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>ทำสำเนากล่อง</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {savedNotice && (
                <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> บันทึกแล้ว
                </span>
              )}
              <button
                type="button"
                onClick={() => handleSaveNodeConfiguration()}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
              >
                บันทึกการตั้งค่ากล่อง
              </button>
            </div>
          </div>
        </>
      )}
    </aside>
  );
};
