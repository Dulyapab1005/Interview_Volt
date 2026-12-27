import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import { 
  Plus, 
  Minus, 
  Maximize2, 
  RotateCcw, 
  Clock, 
  Layers, 
  ArrowRight,
  HelpCircle,
  ExternalLink,
  GitBranch,
  Move,
  Trash2,
  Edit2,
  BookmarkCheck,
  Check,
  ChevronUp,
  ChevronDown,
  ChevronsUpDown,
  X,
  Users,
  Sparkles
} from 'lucide-react';
import {
  ProcessNode,
  ProcessEdge,
  Swimlane,
  SwimlaneId,
  NodeType,
  HandlePosition,
  SectionId,
  ApprovalCanvasHighlights,
  getFlowModeFromSectionId,
  toModeSectionId,
} from '../types';
import {
  calculateOrthogonalPath,
  calculateOrthogonalWaypoints,
  calculateEdgeLabelPos,
  calculateEdgeDirectionArrows,
  computeDraggedEdgeWaypoints,
  getHandlePoint,
  resolveDisjointHandles,
  projectPointOntoWaypoints,
  estimateEdgeLabelBoxWidth,
} from '../utils/routing';
import { calculateAutoNodeDimensions } from '../utils/nodeDimensions';
import { 
  getSwimlaneIdByY, 
  loadSavedViewport, 
  saveViewport, 
  loadSavedGlobalZoom,
  computeEffectiveLayout
} from '../utils/storage';

interface ConnectingState {
  sourceId: string;
  sourceHandle: HandlePosition;
  cursorX: number;
  cursorY: number;
}

interface ResizingLaneState {
  laneId: SwimlaneId;
  startCanvasX: number;
  startCanvasY: number;
  initialWidth: number;
  initialHeight: number;
  allowWidthResize: boolean;
  initialSwimlanes: Swimlane[];
  initialNodes: ProcessNode[];
}

interface ResizingNodeState {
  nodeId: string;
  startCanvasX: number;
  startCanvasY: number;
  initialWidth: number;
  initialHeight: number;
}

const ALL_HANDLE_POSITIONS: HandlePosition[] = [
  'top-left',
  'top',
  'top-right',
  'right-top',
  'right',
  'right-bottom',
  'bottom-left',
  'bottom',
  'bottom-right',
  'left-top',
  'left',
  'left-bottom',
];

const EDGE_COLOR_PRESETS: {
  id: string;
  color: string;
  type: ProcessEdge['type'];
  label: string;
}[] = [
  { id: 'slate', color: '#475569', type: 'default', label: 'มาตรฐาน (เทาเข้ม)' },
  { id: 'blue', color: '#2563eb', type: 'handoff', label: 'น้ำเงิน (ส่งต่อ)' },
  { id: 'green', color: '#059669', type: 'branch-yes', label: 'เขียว (ผ่าน/ใช่)' },
  { id: 'red', color: '#e11d48', type: 'branch-no', label: 'แดง (ไม่ผ่าน/ไม่ใช่)' },
  { id: 'amber', color: '#d97706', type: 'loopback', label: 'ส้ม (ย้อนกลับ/แจ้งเตือน)' },
  { id: 'purple', color: '#7c3aed', type: 'default', label: 'ม่วง (เงื่อนไขพิเศษ)' },
];

const SWIMLANE_COLOR_THEMES = [
  {
    label: 'Blue',
    color: '#2563eb',
    accentColor: '#3b82f6',
    bgColor: 'rgba(37, 99, 235, 0.04)',
    borderColor: 'rgba(37, 99, 235, 0.25)',
    textColor: '#1d4ed8',
  },
  {
    label: 'Emerald',
    color: '#059669',
    accentColor: '#10b981',
    bgColor: 'rgba(5, 150, 105, 0.04)',
    borderColor: 'rgba(5, 150, 105, 0.25)',
    textColor: '#047857',
  },
  {
    label: 'Violet',
    color: '#7c3aed',
    accentColor: '#8b5cf6',
    bgColor: 'rgba(124, 58, 237, 0.04)',
    borderColor: 'rgba(124, 58, 237, 0.25)',
    textColor: '#6d28d9',
  },
  {
    label: 'Amber',
    color: '#d97706',
    accentColor: '#f59e0b',
    bgColor: 'rgba(217, 119, 6, 0.04)',
    borderColor: 'rgba(217, 119, 6, 0.25)',
    textColor: '#b45309',
  },
  {
    label: 'Rose',
    color: '#e11d48',
    accentColor: '#f43f5e',
    bgColor: 'rgba(225, 29, 72, 0.04)',
    borderColor: 'rgba(225, 29, 72, 0.25)',
    textColor: '#be123c',
  },
  {
    label: 'Cyan',
    color: '#0891b2',
    accentColor: '#06b6d4',
    bgColor: 'rgba(8, 145, 178, 0.04)',
    borderColor: 'rgba(8, 145, 178, 0.25)',
    textColor: '#0e7490',
  },
  {
    label: 'Indigo',
    color: '#4f46e5',
    accentColor: '#6366f1',
    bgColor: 'rgba(79, 70, 229, 0.04)',
    borderColor: 'rgba(79, 70, 229, 0.25)',
    textColor: '#4338ca',
  },
  {
    label: 'Slate',
    color: '#475569',
    accentColor: '#64748b',
    bgColor: 'rgba(71, 85, 105, 0.04)',
    borderColor: 'rgba(71, 85, 105, 0.25)',
    textColor: '#334155',
  },
];

interface FlowCanvasProps {
  nodes: ProcessNode[];
  edges: ProcessEdge[];
  swimlanes: Swimlane[];
  isEditMode: boolean;
  canDragNodes?: boolean;
  selectedNodeId: string | null;
  selectedNodeIds?: string[];
  onSelectNode: (id: string | null) => void;
  onSelectNodes?: (ids: string[]) => void;
  onDoubleSelectNode?: (node: ProcessNode) => void;
  selectedEdgeId?: string | null;
  onSelectEdge?: (edgeId: string | null) => void;
  onUpdateNodePosition: (
    nodeId: string,
    x: number,
    y: number,
    commitHistory?: boolean,
    targetSwimlaneId?: SwimlaneId
  ) => void;
  onUpdateMultipleNodesPositions?: (
    updates: { nodeId: string; x: number; y: number; targetSwimlaneId?: SwimlaneId }[],
    commitHistory?: boolean
  ) => void;
  onViewportChange?: (viewport: { x: number; y: number; scale: number; centerX: number; centerY: number }) => void;
  onUpdateSwimlanes?: (swimlanes: Swimlane[], updatedNodes?: ProcessNode[], commitHistory?: boolean) => void;
  onUpdateNodeDimensions?: (nodeId: string, width: number, height: number, commitHistory?: boolean) => void;
  onAddNode?: (type: NodeType, swimlaneId?: SwimlaneId) => void;
  onCreateEdge: (sourceId: string, targetId: string, sourceHandle?: HandlePosition, targetHandle?: HandlePosition) => void;
  onUpdateEdge?: (edgeId: string, updates: Partial<ProcessEdge>, commitHistory?: boolean) => void;
  onDeleteEdge?: (edgeId: string) => void;
  onEditEdge?: (edge: ProcessEdge) => void;
  upstreamNodeIds: Set<string> | string[];
  downstreamNodeIds: Set<string> | string[];
  activeEdgeIds: Set<string> | string[];
  searchQuery: string;
  filteredNodeIds: Set<string> | string[];
  highlightLineageMode: 'direct' | 'full';
  walkthroughActiveNodeId: string | null;
  selectedSwimlane: SwimlaneId | 'all';
  onNavigateSection?: (targetSection: SectionId, targetNodeId?: string) => void;
  currentSectionId?: SectionId;
  approvalHighlights?: ApprovalCanvasHighlights | null;
  onToggleChatbot?: () => void;
  isChatbotOpen?: boolean;
}

export const FlowCanvas: React.FC<FlowCanvasProps> = ({
  nodes,
  edges,
  swimlanes,
  isEditMode,
  canDragNodes = false,
  selectedNodeId,
  selectedNodeIds,
  onSelectNode,
  onSelectNodes,
  onDoubleSelectNode,
  selectedEdgeId,
  onSelectEdge,
  onUpdateNodePosition,
  onUpdateMultipleNodesPositions,
  onViewportChange,
  onUpdateSwimlanes,
  onUpdateNodeDimensions,
  onAddNode,
  onCreateEdge,
  onUpdateEdge,
  onDeleteEdge,
  onEditEdge,
  upstreamNodeIds,
  downstreamNodeIds,
  activeEdgeIds,
  searchQuery,
  filteredNodeIds,
  highlightLineageMode,
  walkthroughActiveNodeId,
  selectedSwimlane,
  onNavigateSection,
  currentSectionId = 'section-1',
  approvalHighlights = null,
  onToggleChatbot,
  isChatbotOpen = false,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  
  // Transform State (Pan & Zoom) initialized from localStorage
  const [scale, setScale] = useState<number>(() => {
    const saved = loadSavedViewport(currentSectionId);
    if (saved) return saved.scale;
    const globalZoom = loadSavedGlobalZoom();
    if (globalZoom) return globalZoom;
    return 0.75;
  });

  const [position, setPosition] = useState<{ x: number; y: number }>(() => {
    const saved = loadSavedViewport(currentSectionId);
    if (saved) return { x: saved.x, y: saved.y };
    return { x: 40, y: 30 };
  });

  const [isPanning, setIsPanning] = useState<boolean>(false);
  const [panStart, setPanStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [hoveredLaneResizeId, setHoveredLaneResizeId] = useState<SwimlaneId | null>(null);

  const [canvasTool, setCanvasTool] = useState<'select' | 'pan'>('select');
  const [isCtrlPressed, setIsCtrlPressed] = useState<boolean>(false);
  const [selectionBox, setSelectionBox] = useState<{
    startCanvasX: number;
    startCanvasY: number;
    currentCanvasX: number;
    currentCanvasY: number;
    initialSelectedIds: string[];
  } | null>(null);

  const [dragStartCanvasPos, setDragStartCanvasPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragGroupInitialPos, setDragGroupInitialPos] = useState<Map<string, { x: number; y: number }>>(new Map());
  const wasShiftClickRef = useRef<boolean>(false);
  const wasAlreadySingleSelectedRef = useRef<boolean>(false);
  const suppressNextNodeClickRef = useRef<boolean>(false);
  const allowNodeDrag = isEditMode || canDragNodes;

  // Set of currently selected node IDs (combining selectedNodeIds array and selectedNodeId fallback)
  const selectedNodeIdsSet = useMemo(() => {
    if (selectedNodeIds && selectedNodeIds.length > 0) {
      return new Set(selectedNodeIds);
    }
    return new Set(selectedNodeId ? [selectedNodeId] : []);
  }, [selectedNodeIds, selectedNodeId]);

  const onViewportChangeRef = useRef(onViewportChange);
  useEffect(() => {
    onViewportChangeRef.current = onViewportChange;
  }, [onViewportChange]);

  // Report viewport changes (position, scale, center in canvas coords) to parent for smart node spawning
  useEffect(() => {
    if (!containerRef.current || !onViewportChangeRef.current) return;
    const containerW = containerRef.current.clientWidth || window.innerWidth;
    const containerH = containerRef.current.clientHeight || window.innerHeight;
    const centerX = (containerW / 2 - position.x) / scale;
    const centerY = (containerH / 2 - position.y) / scale;
    onViewportChangeRef.current({ x: position.x, y: position.y, scale, centerX, centerY });
  }, [position.x, position.y, scale]);

  // Zoom preset dropdown menu state & Save Toast notice
  const [showPresetMenu, setShowPresetMenu] = useState<boolean>(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);

  // Node Dragging State (Edit Mode only)
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragHasMoved, setDragHasMoved] = useState<boolean>(false);

  // Swimlane & Node Resize State (Edit Mode only)
  const [resizingLaneState, setResizingLaneState] = useState<ResizingLaneState | null>(null);
  const [resizingNodeState, setResizingNodeState] = useState<ResizingNodeState | null>(null);

  // Swimlane Team Header Box Dragging State (Edit Mode only)
  const [draggingLaneHeader, setDraggingLaneHeader] = useState<{
    laneId: SwimlaneId;
    startCanvasX: number;
    startCanvasY: number;
    initialX: number;
    initialY: number;
    latestX: number;
    latestY: number;
    hasMoved: boolean;
  } | null>(null);

  // Edge Label Box Dragging State (Slides strictly along the edge polyline in Edit Mode)
  const [draggingEdgeLabel, setDraggingEdgeLabel] = useState<{
    edgeId: string;
    startCanvasX: number;
    startCanvasY: number;
    waypoints: { x: number; y: number }[];
    latestRatio: number;
    hasMoved: boolean;
  } | null>(null);

  // Floating Line Toolbar Box Dragging State (Edit Mode only)
  const [draggingToolbar, setDraggingToolbar] = useState<{
    edgeId: string;
    startCanvasX: number;
    startCanvasY: number;
    initialAnchorX: number;
    initialAnchorY: number;
  } | null>(null);

  // Top-Left Legend Overlay Dragging State
  const [legendOffset, setLegendOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [draggingLegend, setDraggingLegend] = useState<{
    startClientX: number;
    startClientY: number;
    initialX: number;
    initialY: number;
  } | null>(null);

  // Local buffer for inline edge label typing so fast typing / Thai IME never lags or loses characters
  const [inlineEdgeLabel, setInlineEdgeLabel] = useState<string>('');
  const inlineLabelInputRef = useRef<HTMLInputElement | null>(null);
  const inlineLabelTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Team Swimlane Add / Edit Modal State
  const [teamEditorState, setTeamEditorState] = useState<{
    mode: 'edit' | 'add';
    targetLaneId?: SwimlaneId;
    insertAfterLaneId?: SwimlaneId;
    name: string;
    role: string;
    description: string;
    color: string;
    height: number;
  } | null>(null);

  // Live Connection Drawing State (Edit Mode only)
  const [connectingState, setConnectingState] = useState<ConnectingState | null>(null);
  const [targetHoverHandle, setTargetHoverHandle] = useState<{ nodeId: string; handle: HandlePosition } | null>(null);

  // Interactive Edge Segment Dragging & Endpoint Reconnecting State
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [selectedEdgeAnchor, setSelectedEdgeAnchor] = useState<{
    edgeId: string;
    x: number;
    y: number;
  } | null>(null);
  const [draggingEdgeSegment, setDraggingEdgeSegment] = useState<{
    edgeId: string;
    segIdx: number;
    isHorizontal: boolean;
    startCanvasX: number;
    startCanvasY: number;
    initialWaypoints: { x: number; y: number }[];
    latestWaypoints: { x: number; y: number }[];
    hasMoved: boolean;
  } | null>(null);
  const [reconnectingEdgeState, setReconnectingEdgeState] = useState<{
    edgeId: string;
    end: 'source' | 'target';
    fixedNodeId: string;
    fixedHandle: HandlePosition;
    cursorX: number;
    cursorY: number;
  } | null>(null);

  // Dynamic Auto-Sizing: Live DOM measurements keyed by `${node.id}:${node.width}`
  const [measuredHeights, setMeasuredHeights] = useState<Record<string, number>>({});
  const nodeCardRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const rawNodeMap = useMemo(() => {
    const map = new Map<string, ProcessNode>();
    nodes.forEach((n) => map.set(n.id, n));
    return map;
  }, [nodes]);

  // Calculate content-based baseline dimensions for each node to prevent text overflow
  const autoSizes = useMemo(() => {
    const map = new Map<string, { width: number; height: number }>();
    nodes.forEach((n) => {
      map.set(n.id, calculateAutoNodeDimensions(n));
    });
    return map;
  }, [nodes]);

  // Returns effective dimensions (merging baseline, content auto-calc, and live DOM measurement)
  const getEffectiveDimensions = useCallback(
    (node: ProcessNode) => {
      const calculated = autoSizes.get(node.id) || { width: node.width, height: node.height };
      const effWidth = Math.max(node.width || 0, calculated.width);
      const measuredH = measuredHeights[`${node.id}:${effWidth}`];
      return {
        width: effWidth,
        height: Math.max(node.height || 0, calculated.height, measuredH || 0),
      };
    },
    [autoSizes, measuredHeights]
  );

  // Compute effective non-overlapping nodes AND auto-expanded swimlanes together
  const activeDraggingNodeIds = useMemo(() => {
    if (!draggingNodeId) return null;
    if (dragGroupInitialPos.size > 1) {
      return new Set(dragGroupInitialPos.keys());
    }
    return draggingNodeId;
  }, [draggingNodeId, dragGroupInitialPos]);

  const { nodes: displayNodes, swimlanes: displaySwimlanes } = useMemo(() => {
    const effectiveNodes = nodes.map((n) => {
      const dims = getEffectiveDimensions(n);
      return {
        ...n,
        width: dims.width,
        height: dims.height,
      };
    });
    return computeEffectiveLayout(effectiveNodes, swimlanes, activeDraggingNodeIds);
  }, [nodes, getEffectiveDimensions, swimlanes, activeDraggingNodeIds]);

  // Virtual Canvas Dimensions derived dynamically from content
  const contentBounds = useMemo(() => {
    let minX = 40;
    let maxX = 2200;
    let minY = 0;
    let maxY = 1000;

    if (displayNodes.length > 0) {
      let calcMinX = Infinity;
      let calcMaxX = -Infinity;
      displayNodes.forEach((n) => {
        calcMinX = Math.min(calcMinX, n.x);
        calcMaxX = Math.max(calcMaxX, n.x + n.width);
      });
      if (isFinite(calcMinX)) minX = calcMinX;
      if (isFinite(calcMaxX)) maxX = calcMaxX;
    }

    if (displaySwimlanes.length > 0) {
      minY = 0;
      maxY = displaySwimlanes.reduce((acc, s) => Math.max(acc, s.y + s.height), 0);
    }

    const safeMaxX = Math.max(2200, maxX + 160);
    const safeMaxY = Math.max(1000, maxY + 80);

    return {
      minX: Math.max(0, minX - 40),
      maxX: safeMaxX,
      minY,
      maxY: safeMaxY,
      width: safeMaxX,
      height: safeMaxY,
    };
  }, [displayNodes, displaySwimlanes]);

  const canvasWidth = contentBounds.width;
  const canvasHeight = contentBounds.height;

  // Fit-to-screen logic with smart auto-centering
  const handleFitScreen = useCallback(() => {
    if (!containerRef.current) return;
    const { clientWidth, clientHeight } = containerRef.current;
    if (clientWidth <= 0 || clientHeight <= 0) return;

    const paddingX = 36;
    const paddingY = 36;
    const availableWidth = clientWidth - paddingX * 2;
    const availableHeight = clientHeight - paddingY * 2;

    const scaleX = availableWidth / canvasWidth;
    const scaleY = availableHeight / canvasHeight;
    const calculatedScale = Math.min(scaleX, scaleY);
    // Standard readable scale range between 0.45 and 1.05
    const newScale = Math.min(Math.max(calculatedScale, 0.45), 1.05);

    const newX = Math.max(16, (clientWidth - canvasWidth * newScale) / 2);
    const newY = Math.max(16, (clientHeight - canvasHeight * newScale) / 2);

    setScale(newScale);
    setPosition({ x: newX, y: newY });
  }, [canvasWidth, canvasHeight]);

  // Handle Section switching: load that section's saved zoom & pan or global zoom
  const prevSectionRef = useRef<SectionId>(currentSectionId);
  useEffect(() => {
    if (prevSectionRef.current !== currentSectionId) {
      prevSectionRef.current = currentSectionId;
      const saved = loadSavedViewport(currentSectionId);
      if (saved) {
        setScale(saved.scale);
        setPosition({ x: saved.x, y: saved.y });
      } else {
        const preferredZoom = loadSavedGlobalZoom();
        if (preferredZoom) {
          setScale(preferredZoom);
        }
        setPosition({ x: 40, y: 30 });
      }
    }
  }, [currentSectionId]);

  // Initial fit ONLY on very first mount IF no saved viewport exists in localStorage and NOT in approval preview
  const isFirstMountRef = useRef<boolean>(true);
  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      if (approvalHighlights?.isActive) {
        return;
      }
      const saved = loadSavedViewport(currentSectionId);
      const globalZoom = loadSavedGlobalZoom();
      if (!saved && !globalZoom) {
        const timer = setTimeout(() => {
          handleFitScreen();
        }, 50);
        return () => clearTimeout(timer);
      }
    }
  }, [currentSectionId, handleFitScreen, approvalHighlights?.isActive]);

  // Auto-save viewport (scale & position) when user zooms or pans (debounced)
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  useEffect(() => {
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }
    saveTimeoutRef.current = setTimeout(() => {
      saveViewport(currentSectionId, { scale, x: position.x, y: position.y });
    }, 350);

    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, [scale, position.x, position.y, currentSectionId]);

  // Fluid window-level mouse listeners for canvas panning
  useEffect(() => {
    if (!isPanning) return;

    const handleWindowMouseMove = (e: MouseEvent) => {
      setPosition({
        x: e.clientX - panStart.x,
        y: e.clientY - panStart.y,
      });
    };

    const handleWindowMouseUp = () => {
      setIsPanning(false);
    };

    window.addEventListener('mousemove', handleWindowMouseMove, { passive: true });
    window.addEventListener('mouseup', handleWindowMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
    };
  }, [isPanning, panStart.x, panStart.y]);

  const latestViewRef = useRef({
    selectedNodeId,
    nodes,
    scale,
    position,
    getEffectiveDimensions,
    connectingState,
    selectionBox,
    draggingNodeId,
  });
  latestViewRef.current = {
    selectedNodeId,
    nodes,
    scale,
    position,
    getEffectiveDimensions,
    connectingState,
    selectionBox,
    draggingNodeId,
  };

  // Container Resize Observer - PRESERVES user zoom!
  // Opening/closing DetailPanel resizes the container.
  // We strictly keep the scale constant so the diagram never shrinks or resets!
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let lastWidth = el.clientWidth;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const newWidth = entry.contentRect.width;
        if (newWidth <= 0) continue;

        const { selectedNodeId: curSelectedId, nodes: curNodes, position: curPos, scale: curScale } =
          latestViewRef.current;

        // If container narrowed (e.g. detail panel opened) and a node is selected
        if (curSelectedId && newWidth < lastWidth - 40) {
          const targetNode = curNodes.find((n) => n.id === curSelectedId);
          if (targetNode) {
            const nodeScreenRight = curPos.x + (targetNode.x + targetNode.width) * curScale;
            if (nodeScreenRight > newWidth - 30) {
              const shift = nodeScreenRight - (newWidth - 70);
              setPosition((prev) => ({ ...prev, x: prev.x - shift }));
            }
          }
        }
        lastWidth = newWidth;
      }
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Smoothly keep selected node in view when clicking steps WITHOUT ALTERING ZOOM SCALE!
  const prevSelectedNodeIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!selectedNodeId || !containerRef.current) {
      prevSelectedNodeIdRef.current = selectedNodeId;
      return;
    }

    if (prevSelectedNodeIdRef.current === selectedNodeId) return;
    prevSelectedNodeIdRef.current = selectedNodeId;

    const { nodes: curNodes, position: curPos, scale: curScale } = latestViewRef.current;
    const targetNode = curNodes.find((n) => n.id === selectedNodeId);
    if (!targetNode) return;

    const { clientWidth, clientHeight } = containerRef.current;
    if (clientWidth <= 0 || clientHeight <= 0) return;

    const nodeScreenLeft = curPos.x + targetNode.x * curScale;
    const nodeScreenRight = curPos.x + (targetNode.x + targetNode.width) * curScale;
    const nodeScreenTop = curPos.y + targetNode.y * curScale;
    const nodeScreenBottom = curPos.y + (targetNode.y + targetNode.height) * curScale;

    const padX = 50;
    const padY = 50;

    const isOffscreen = (
      nodeScreenLeft < padX ||
      nodeScreenRight > clientWidth - padX ||
      nodeScreenTop < padY ||
      nodeScreenBottom > clientHeight - padY
    );

    // If node is offscreen or obscured by right detail panel, pan smoothly to bring it in view WITHOUT CHANGING SCALE!
    if (isOffscreen) {
      const targetCenterX = targetNode.x + targetNode.width / 2;
      const targetCenterY = targetNode.y + targetNode.height / 2;

      const newX = (clientWidth / 2) - targetCenterX * curScale;
      const newY = (clientHeight / 2) - targetCenterY * curScale;

      setPosition({ x: newX, y: newY });
    }
  }, [selectedNodeId]);

  const showSaveToast = useCallback((msg: string) => {
    setSaveToast(msg);
    setTimeout(() => setSaveToast(null), 2400);
  }, []);

  // Manual save view configuration
  const handleManualSaveView = useCallback(() => {
    saveViewport(currentSectionId, { scale, x: position.x, y: position.y });
    showSaveToast(`บันทึกการตั้งค่าซูม (${Math.round(scale * 100)}%) เรียบร้อยแล้ว`);
    setShowPresetMenu(false);
  }, [currentSectionId, scale, position.x, position.y, showSaveToast]);

  const handleApplyPreset = useCallback((presetScale: number) => {
    setScale(presetScale);
    setShowPresetMenu(false);
    showSaveToast(`ปรับและบันทึกซูมเป็น ${Math.round(presetScale * 100)}%`);
  }, [showSaveToast]);

  // Center on walkthrough node when walkthrough mode is actively progressing
  useEffect(() => {
    if (!walkthroughActiveNodeId || !containerRef.current) return;
    const {
      nodes: curNodes,
      scale: curScale,
      getEffectiveDimensions: curGetDims,
    } = latestViewRef.current;
    const targetNode = curNodes.find((n) => n.id === walkthroughActiveNodeId);
    if (!targetNode) return;

    const { clientWidth, clientHeight } = containerRef.current;
    if (clientWidth <= 0 || clientHeight <= 0) return;

    const targetScale = Math.max(curScale, 0.75);
    const dims = curGetDims(targetNode);
    const targetX = targetNode.x + dims.width / 2;
    const targetY = targetNode.y + dims.height / 2;

    const newX = (clientWidth / 2) - targetX * targetScale;
    const newY = (clientHeight / 2) - targetY * targetScale;

    setScale(targetScale);
    setPosition({ x: newX, y: newY });
  }, [walkthroughActiveNodeId]);

  const nodeMap = useMemo(() => {
    const map = new Map<string, ProcessNode>();
    displayNodes.forEach((n) => {
      map.set(n.id, n);
    });
    return map;
  }, [displayNodes]);

  // Only re-attach ResizeObserver when node IDs or explicit widths change (never on x/y drag moves!)
  const nodeCardsGeometryKey = useMemo(
    () => nodes.map((n) => `${n.id}:${n.width}`).join('|'),
    [nodes]
  );

  // Dynamic Auto-Sizing: Observe DOM cards to dynamically expand boxes whenever content wraps or overflows
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver((entries) => {
      if (latestViewRef.current.draggingNodeId) return;
      let hasUpdates = false;
      const updates: Record<string, number> = {};

      for (const entry of entries) {
        const target = entry.target as HTMLElement;
        const nodeId = target.getAttribute('data-node-id');
        const nodeW = target.getAttribute('data-node-width');
        if (!nodeId || !nodeW) continue;

        const key = `${nodeId}:${nodeW}`;
        const renderedH = Math.ceil(target.offsetHeight || entry.contentRect.height || 0);
        if (renderedH > 0) {
          updates[key] = renderedH;
          hasUpdates = true;
        }
      }

      if (hasUpdates) {
        setMeasuredHeights((prev) => {
          let changed = false;
          const next = { ...prev };
          for (const [key, h] of Object.entries(updates)) {
            if (!prev[key] || Math.abs(prev[key] - h) > 2) {
              next[key] = h;
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      }
    });

    nodeCardRefs.current.forEach((el) => {
      observer.observe(el);
    });

    return () => observer.disconnect();
  }, [nodeCardsGeometryKey]);

  // Fast Set lookups for edge & node lineage highlight
  const activeEdgeSet = useMemo(() => {
    return activeEdgeIds instanceof Set ? activeEdgeIds : new Set(activeEdgeIds || []);
  }, [activeEdgeIds]);

  const upstreamNodeSet = useMemo(() => {
    return upstreamNodeIds instanceof Set ? upstreamNodeIds : new Set(upstreamNodeIds || []);
  }, [upstreamNodeIds]);

  const downstreamNodeSet = useMemo(() => {
    return downstreamNodeIds instanceof Set ? downstreamNodeIds : new Set(downstreamNodeIds || []);
  }, [downstreamNodeIds]);

  const filteredNodeSet = useMemo(() => {
    return filteredNodeIds instanceof Set ? filteredNodeIds : new Set(filteredNodeIds || []);
  }, [filteredNodeIds]);

  // Zoom helpers
  const handleZoomIn = () => setScale((prev) => Math.min(prev + 0.15, 2.0));
  const handleZoomOut = () => setScale((prev) => Math.max(prev - 0.15, 0.25));
  const handleResetZoom = useCallback(() => {
    setScale(1.0);
    setPosition({ x: 40, y: 30 });
  }, []);

  // Listen to Fit View / Reset View / Pan-to-Point events triggered from top Header or Approve Banner
  useEffect(() => {
    const onFit = () => handleFitScreen();
    const onReset = () => handleResetZoom();
    const onPanToPoint = (ev: Event) => {
      const customEv = ev as CustomEvent<{ x: number; y: number; scale?: number }>;
      if (!containerRef.current || !customEv.detail) return;
      const { clientWidth, clientHeight } = containerRef.current;
      if (clientWidth <= 0 || clientHeight <= 0) return;
      const targetScale = customEv.detail.scale ?? Math.max(latestViewRef.current.scale, 0.8);
      const newX = clientWidth / 2 - customEv.detail.x * targetScale;
      const newY = clientHeight / 2 - customEv.detail.y * targetScale;
      setScale(targetScale);
      setPosition({ x: newX, y: newY });
    };
    window.addEventListener('solen-fit-view', onFit);
    window.addEventListener('solen-reset-view', onReset);
    window.addEventListener('solen-pan-to-point', onPanToPoint);
    return () => {
      window.removeEventListener('solen-fit-view', onFit);
      window.removeEventListener('solen-reset-view', onReset);
      window.removeEventListener('solen-pan-to-point', onPanToPoint);
    };
  }, [handleFitScreen, handleResetZoom]);

  // Find nearest node connection handle (magnetic snap like app.diagrams.net)
  const findNearestNodeHandle = useCallback(
    (
      canvasPos: { x: number; y: number },
      excludeNodeId?: string
    ): { nodeId: string; handle: HandlePosition } | null => {
      let best: { nodeId: string; handle: HandlePosition; dist: number } | null = null;

      for (const n of displayNodes) {
        if (excludeNodeId && n.id === excludeNodeId) continue;

        const insideBox =
          canvasPos.x >= n.x - 28 &&
          canvasPos.x <= n.x + n.width + 28 &&
          canvasPos.y >= n.y - 28 &&
          canvasPos.y <= n.y + n.height + 28;

        for (const h of ALL_HANDLE_POSITIONS) {
          const pt = getHandlePoint(n, h);
          const d = Math.hypot(canvasPos.x - pt.x, canvasPos.y - pt.y);
          const maxSnapDist = insideBox ? 160 : 40;
          if (d <= maxSnapDist && (!best || d < best.dist)) {
            best = { nodeId: n.id, handle: h, dist: d };
          }
        }
      }

      return best ? { nodeId: best.nodeId, handle: best.handle } : null;
    },
    [displayNodes]
  );

  // Convert mouse screen coordinates to canvas virtual coordinates
  const screenToCanvas = useCallback((clientX: number, clientY: number) => {
    if (!containerRef.current) return { x: 0, y: 0 };
    const rect = containerRef.current.getBoundingClientRect();
    return {
      x: (clientX - rect.left - position.x) / scale,
      y: (clientY - rect.top - position.y) / scale,
    };
  }, [position, scale]);

  // Helper to apply swimlane height (and optional header box width) change and shift subsequent lanes & nodes
  const applySwimlaneHeightChange = useCallback(
    (
      targetLaneId: SwimlaneId,
      newHeight: number,
      baseSwimlanes: Swimlane[],
      baseNodes: ProcessNode[],
      commitHistory: boolean,
      newHeaderWidth?: number
    ) => {
      if (!onUpdateSwimlanes) return;
      const laneIdx = baseSwimlanes.findIndex((s) => s.id === targetLaneId);
      if (laneIdx === -1) return;

      const clampedHeight = Math.max(120, Math.round(newHeight));
      const clampedWidth =
        newHeaderWidth !== undefined
          ? Math.max(170, Math.min(520, Math.round(newHeaderWidth)))
          : baseSwimlanes[laneIdx].headerWidth;
      const oldHeight = baseSwimlanes[laneIdx].height;
      const deltaY = clampedHeight - oldHeight;

      const updatedSwimlanes = baseSwimlanes.map((lane, idx) => {
        if (idx < laneIdx) return lane;
        if (idx === laneIdx) {
          return {
            ...lane,
            height: clampedHeight,
            ...(clampedWidth !== undefined ? { headerWidth: clampedWidth } : {}),
          };
        }
        return { ...lane, y: lane.y + deltaY };
      });

      const lowerLaneIds = new Set(baseSwimlanes.slice(laneIdx + 1).map((s) => s.id));
      const updatedNodes = baseNodes.map((n) => {
        const raw = rawNodeMap.get(n.id) || n;
        if (lowerLaneIds.has(n.swimlaneId)) {
          return { ...raw, x: n.x, y: Math.round(n.y + deltaY) };
        }
        return { ...raw, x: n.x, y: Math.round(n.y) };
      });

      onUpdateSwimlanes(updatedSwimlanes, updatedNodes, commitHistory);
    },
    [onUpdateSwimlanes, rawNodeMap]
  );

  // Swimlane / Team Box Drag Resize Start (Edit Mode only)
  const handleLaneResizeMouseDown = (
    e: React.MouseEvent,
    lane: Swimlane,
    allowWidthResize: boolean = false
  ) => {
    if (!isEditMode || e.button !== 0) return;
    e.stopPropagation();
    const headerEl = (e.currentTarget as HTMLElement).closest('[data-lane-header="true"]') as HTMLElement | null;
    const currentBoxWidth = lane.headerWidth || headerEl?.offsetWidth || 240;
    const canvasPos = screenToCanvas(e.clientX, e.clientY);
    setResizingLaneState({
      laneId: lane.id,
      startCanvasX: canvasPos.x,
      startCanvasY: canvasPos.y,
      initialWidth: currentBoxWidth,
      initialHeight: lane.height,
      allowWidthResize,
      initialSwimlanes: displaySwimlanes.map((s) => ({ ...s })),
      initialNodes: displayNodes.map((n) => ({ ...n })),
    });
  };

  // Open Team Editor Modal for existing Swimlane
  const handleOpenEditTeam = (e: React.MouseEvent, lane: Swimlane) => {
    e.stopPropagation();
    setTeamEditorState({
      mode: 'edit',
      targetLaneId: lane.id,
      name: lane.name,
      role: lane.role || lane.description || '',
      description: lane.description || lane.role || '',
      color: lane.color || '#2563eb',
      height: lane.height || 180,
    });
  };

  // Open Add New Team Modal (optionally inserting right below a specific lane)
  const handleOpenAddTeam = (e: React.MouseEvent, afterLaneId?: SwimlaneId) => {
    e.stopPropagation();
    const nextColorObj =
      SWIMLANE_COLOR_THEMES[displaySwimlanes.length % SWIMLANE_COLOR_THEMES.length];
    setTeamEditorState({
      mode: 'add',
      insertAfterLaneId: afterLaneId || displaySwimlanes[displaySwimlanes.length - 1]?.id,
      name: '',
      role: '',
      description: '',
      color: nextColorObj.color,
      height: 190,
    });
  };

  // Save Team Swimlane (Add or Edit)
  const handleSaveTeamModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamEditorState || !onUpdateSwimlanes) return;
    const cleanName = teamEditorState.name.trim();
    if (!cleanName) return;

    const cleanRole =
      teamEditorState.role.trim() ||
      teamEditorState.description.trim() ||
      'ผู้รับผิดชอบกระบวนการในแถบทีมนี้';
    const cleanDesc = teamEditorState.description.trim() || cleanRole;
    const matchedTheme =
      SWIMLANE_COLOR_THEMES.find((t) => t.color.toLowerCase() === teamEditorState.color.toLowerCase()) ||
      SWIMLANE_COLOR_THEMES[0];
    const safeHeight = Math.max(135, Math.min(900, Number(teamEditorState.height) || 190));

    if (teamEditorState.mode === 'edit' && teamEditorState.targetLaneId) {
      let runningY = 0;
      const oldLaneYMap = new Map<SwimlaneId, number>();
      displaySwimlanes.forEach((s) => oldLaneYMap.set(s.id, s.y));

      const updatedSwimlanes = displaySwimlanes.map((s) => {
        const nextH = s.id === teamEditorState.targetLaneId ? safeHeight : s.height;
        const updatedLane: Swimlane =
          s.id === teamEditorState.targetLaneId
            ? {
                ...s,
                name: cleanName,
                nameEn: cleanName,
                role: cleanRole,
                description: cleanDesc,
                color: matchedTheme.color,
                accentColor: matchedTheme.accentColor,
                bgColor: matchedTheme.bgColor,
                borderColor: matchedTheme.borderColor,
                textColor: matchedTheme.textColor,
                y: runningY,
                height: nextH,
              }
            : {
                ...s,
                y: runningY,
              };
        runningY += nextH;
        return updatedLane;
      });

      const newLaneYMap = new Map<SwimlaneId, number>();
      updatedSwimlanes.forEach((s) => newLaneYMap.set(s.id, s.y));

      const updatedNodes = displayNodes.map((n) => {
        const oldY = oldLaneYMap.get(n.swimlaneId) ?? 0;
        const newY = newLaneYMap.get(n.swimlaneId) ?? 0;
        const deltaY = newY - oldY;
        return deltaY !== 0 ? { ...n, y: Math.round(n.y + deltaY) } : n;
      });

      onUpdateSwimlanes(updatedSwimlanes, updatedNodes, true);
      showSaveToast(`💾 อัปเดตแถบทีม "${cleanName}" เรียบร้อยแล้ว`);
    } else {
      // Add new Team Swimlane
      const newLaneId: SwimlaneId = `team_${Date.now()}`;
      const newLane: Swimlane = {
        id: newLaneId,
        name: cleanName,
        nameEn: cleanName,
        role: cleanRole,
        description: cleanDesc,
        color: matchedTheme.color,
        accentColor: matchedTheme.accentColor,
        bgColor: matchedTheme.bgColor,
        borderColor: matchedTheme.borderColor,
        textColor: matchedTheme.textColor,
        y: 0,
        height: safeHeight,
        iconName: 'Users',
      };

      const oldLaneYMap = new Map<SwimlaneId, number>();
      displaySwimlanes.forEach((s) => oldLaneYMap.set(s.id, s.y));

      const insertIdx = teamEditorState.insertAfterLaneId
        ? displaySwimlanes.findIndex((s) => s.id === teamEditorState.insertAfterLaneId)
        : -1;

      const rawList = [...displaySwimlanes];
      if (insertIdx >= 0) {
        rawList.splice(insertIdx + 1, 0, newLane);
      } else {
        rawList.push(newLane);
      }

      let runningY = 0;
      const updatedSwimlanes = rawList.map((s) => {
        const item = { ...s, y: runningY };
        runningY += s.height;
        return item;
      });

      const newLaneYMap = new Map<SwimlaneId, number>();
      updatedSwimlanes.forEach((s) => newLaneYMap.set(s.id, s.y));

      const updatedNodes = displayNodes.map((n) => {
        const oldY = oldLaneYMap.get(n.swimlaneId) ?? 0;
        const newY = newLaneYMap.get(n.swimlaneId) ?? 0;
        const deltaY = newY - oldY;
        return deltaY !== 0 ? { ...n, y: Math.round(n.y + deltaY) } : n;
      });

      onUpdateSwimlanes(updatedSwimlanes, updatedNodes, true);
      showSaveToast(`✨ เพิ่มแถบทีมใหม่ "${cleanName}" เรียบร้อยแล้ว`);
    }

    setTeamEditorState(null);
  };

  // Move Team Swimlane Up / Down
  const handleMoveTeamOrder = (laneId: SwimlaneId, direction: 'up' | 'down') => {
    if (!onUpdateSwimlanes) return;
    const idx = displaySwimlanes.findIndex((s) => s.id === laneId);
    if (idx === -1) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= displaySwimlanes.length) return;

    const oldLaneYMap = new Map<SwimlaneId, number>();
    displaySwimlanes.forEach((s) => oldLaneYMap.set(s.id, s.y));

    const reordered = [...displaySwimlanes];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);

    let runningY = 0;
    const updatedSwimlanes = reordered.map((s) => {
      const item = { ...s, y: runningY };
      runningY += s.height;
      return item;
    });

    const newLaneYMap = new Map<SwimlaneId, number>();
    updatedSwimlanes.forEach((s) => newLaneYMap.set(s.id, s.y));

    const updatedNodes = displayNodes.map((n) => {
      const oldY = oldLaneYMap.get(n.swimlaneId) ?? 0;
      const newY = newLaneYMap.get(n.swimlaneId) ?? 0;
      const deltaY = newY - oldY;
      return deltaY !== 0 ? { ...n, y: Math.round(n.y + deltaY) } : n;
    });

    onUpdateSwimlanes(updatedSwimlanes, updatedNodes, true);
    showSaveToast(`↕ เลื่อนลำดับแถบทีม "${moved.name}" เรียบร้อยแล้ว`);
  };

  // Delete Team Swimlane (reassigns any nodes inside to nearest remaining team)
  const handleDeleteTeamLane = (laneId: SwimlaneId) => {
    if (!onUpdateSwimlanes || displaySwimlanes.length <= 1) return;
    const idx = displaySwimlanes.findIndex((s) => s.id === laneId);
    if (idx === -1) return;

    const deletedLane = displaySwimlanes[idx];
    const fallbackLane = displaySwimlanes[idx > 0 ? idx - 1 : idx + 1];

    const oldLaneYMap = new Map<SwimlaneId, number>();
    displaySwimlanes.forEach((s) => oldLaneYMap.set(s.id, s.y));

    const remaining = displaySwimlanes.filter((s) => s.id !== laneId);
    let runningY = 0;
    const updatedSwimlanes = remaining.map((s) => {
      const item = { ...s, y: runningY };
      runningY += s.height;
      return item;
    });

    const newLaneYMap = new Map<SwimlaneId, number>();
    updatedSwimlanes.forEach((s) => newLaneYMap.set(s.id, s.y));

    const updatedNodes = displayNodes.map((n) => {
      if (n.swimlaneId === laneId && fallbackLane) {
        const fallbackNewY = newLaneYMap.get(fallbackLane.id) ?? 0;
        const relY = Math.max(48, Math.min(fallbackLane.height - n.height - 24, n.y - deletedLane.y));
        return {
          ...n,
          swimlaneId: fallbackLane.id,
          y: Math.round(fallbackNewY + relY),
        };
      }
      const oldY = oldLaneYMap.get(n.swimlaneId) ?? 0;
      const newY = newLaneYMap.get(n.swimlaneId) ?? 0;
      const deltaY = newY - oldY;
      return deltaY !== 0 ? { ...n, y: Math.round(n.y + deltaY) } : n;
    });

    onUpdateSwimlanes(updatedSwimlanes, updatedNodes, true);
    setTeamEditorState(null);
    showSaveToast(`🗑️ ลบแถบทีม "${deletedLane.name}" เรียบร้อยแล้ว`);
  };

  // Node Box Corner Resize Drag Start (Edit Mode only)
  const handleNodeResizeMouseDown = (e: React.MouseEvent, node: ProcessNode) => {
    if (!isEditMode || e.button !== 0) return;
    e.stopPropagation();
    onSelectNode(node.id);
    const canvasPos = screenToCanvas(e.clientX, e.clientY);
    setResizingNodeState({
      nodeId: node.id,
      startCanvasX: canvasPos.x,
      startCanvasY: canvasPos.y,
      initialWidth: node.width,
      initialHeight: node.height,
    });
  };

  // Mouse wheel pan/zoom
  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
      setScale((prev) => Math.min(Math.max(prev * zoomFactor, 0.25), 2.0));
    } else {
      setPosition((prev) => ({
        x: prev.x - e.deltaX * 0.8,
        y: prev.y - e.deltaY * 0.8,
      }));
    }
  };

  // Canvas Pan or Marquee Selection Mouse Down
  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;
    const isCtrlPan = (e.ctrlKey || e.metaKey) && e.button === 0;
    const target = e.target as HTMLElement;
    // Don't pan/select if clicking node, lane header, or (when in Edit Mode) handle, edge, or resize bar
    // EXCEPT when Ctrl/Cmd is held (explicit pan gesture works anywhere on canvas) or Pan tool is active
    if (
      !isCtrlPan &&
      canvasTool !== 'pan' &&
      (target.closest('[data-node-card="true"]') ||
        target.closest('[data-lane-header="true"]') ||
        (isEditMode &&
          (target.closest('[data-handle="true"]') ||
            target.closest('[data-edge-hit="true"]') ||
            target.closest('[data-lane-resize="true"]') ||
            target.closest('[data-node-resize="true"]'))))
    ) {
      return;
    }

    if (connectingState) {
      setConnectingState(null);
      return;
    }

    // Right click, Middle click, Pan Tool, OR (Left Click + Ctrl/Cmd key) -> Pan Canvas (works in both View & Edit Mode)
    const isPanTrigger =
      e.button === 1 ||
      e.button === 2 ||
      canvasTool === 'pan' ||
      isCtrlPan;

    if (isPanTrigger) {
      onSelectNode(null);
      if (onSelectNodes) onSelectNodes([]);
      if (onSelectEdge) onSelectEdge(null);

      setIsPanning(true);
      setPanStart({ x: e.clientX - position.x, y: e.clientY - position.y });
      return;
    }

    // Left click with 'select' tool WITHOUT Ctrl -> Start Marquee Selection Box (in both View & Edit Mode)
    if (e.button === 0 && canvasTool === 'select') {
      const canvasPos = screenToCanvas(e.clientX, e.clientY);
      const initialIds = e.shiftKey ? Array.from(selectedNodeIdsSet) : [];
      setSelectionBox({
        startCanvasX: canvasPos.x,
        startCanvasY: canvasPos.y,
        currentCanvasX: canvasPos.x,
        currentCanvasY: canvasPos.y,
        initialSelectedIds: initialIds,
      });

      if (!e.shiftKey) {
        onSelectNode(null);
        if (onSelectNodes) onSelectNodes([]);
        if (onSelectEdge) onSelectEdge(null);
      }
    }
  };

  // Node Drag Start (Edit Mode or direct drag when user has edit rights)
  const handleNodeMouseDown = (e: React.MouseEvent, node: ProcessNode) => {
    if ((e.ctrlKey || e.metaKey) || canvasTool === 'pan') return;
    if (!allowNodeDrag || e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('[data-handle="true"]') || target.closest('[data-node-resize="true"]')) return;

    e.stopPropagation();
    setDraggingNodeId(node.id);
    setDragHasMoved(false);
    wasShiftClickRef.current = e.shiftKey;
    wasAlreadySingleSelectedRef.current =
      !e.shiftKey && selectedNodeIdsSet.size === 1 && selectedNodeIdsSet.has(node.id);
    suppressNextNodeClickRef.current = false;

    let effectiveSelectedIds: string[] = [];
    if (e.shiftKey) {
      // Toggle selection in multi-select mode
      const currentList = Array.from<string>(selectedNodeIdsSet);
      if (selectedNodeIdsSet.has(node.id)) {
        effectiveSelectedIds = currentList.filter((id) => id !== node.id);
      } else {
        effectiveSelectedIds = [...currentList, node.id];
      }
      if (onSelectNodes) onSelectNodes(effectiveSelectedIds);
      else onSelectNode(effectiveSelectedIds[0] || null);
    } else {
      // If clicking a node already in multi-selection, keep group selected; otherwise select only this node
      if (selectedNodeIdsSet.has(node.id) && selectedNodeIdsSet.size > 1) {
        effectiveSelectedIds = Array.from<string>(selectedNodeIdsSet);
      } else {
        effectiveSelectedIds = [node.id];
        if (onSelectNodes) onSelectNodes(effectiveSelectedIds);
        else onSelectNode(node.id);
      }
    }

    if (onSelectEdge) onSelectEdge(null);

    const canvasPos = screenToCanvas(e.clientX, e.clientY);
    setDragStartCanvasPos(canvasPos);

    const initialMap = new Map<string, { x: number; y: number }>();
    effectiveSelectedIds.forEach((id) => {
      const n = nodeMap.get(id);
      if (n) initialMap.set(id, { x: n.x, y: n.y });
    });
    setDragGroupInitialPos(initialMap);

    setDragOffset({
      x: canvasPos.x - node.x,
      y: canvasPos.y - node.y,
    });
  };

  // Helper to select an edge and position the floating toolbar right at the clicked spot on the line (Edit Mode or Approval Preview only)
  const handleSelectEdgeAtPoint = (edgeId: string, e?: React.MouseEvent) => {
    if (!isEditMode && !approvalHighlights?.isActive) return;
    if (onSelectEdge) {
      onSelectEdge(edgeId);
    }
    if (e) {
      const pt = screenToCanvas(e.clientX, e.clientY);
      setSelectedEdgeAnchor({ edgeId, x: pt.x, y: pt.y });
    }
  };

  // Connection Handle Drag Start (Edit Mode only)
  const handleHandleMouseDown = (e: React.MouseEvent, nodeId: string, handle: HandlePosition) => {
    if (!isEditMode || e.button !== 0) return;
    e.stopPropagation();

    const canvasPos = screenToCanvas(e.clientX, e.clientY);
    setConnectingState({
      sourceId: nodeId,
      sourceHandle: handle,
      cursorX: canvasPos.x,
      cursorY: canvasPos.y,
    });
  };

  // Edge Segment Drag Start (Edit Mode only)
  const handleEdgeSegmentMouseDown = (
    e: React.MouseEvent,
    edge: ProcessEdge,
    segIdx: number,
    isHorizontal: boolean,
    waypoints: { x: number; y: number }[]
  ) => {
    if (!isEditMode || e.button !== 0) return;
    e.stopPropagation();
    handleSelectEdgeAtPoint(edge.id, e);

    if (!onUpdateEdge) return;
    const canvasPos = screenToCanvas(e.clientX, e.clientY);
    const copied = waypoints.map((pt) => ({ x: Math.round(pt.x), y: Math.round(pt.y) }));
    setDraggingEdgeSegment({
      edgeId: edge.id,
      segIdx,
      isHorizontal,
      startCanvasX: canvasPos.x,
      startCanvasY: canvasPos.y,
      initialWaypoints: copied,
      latestWaypoints: copied,
      hasMoved: false,
    });
  };

  // Edge Endpoint Reconnect Drag Start (Edit Mode only)
  const handleEdgeEndpointMouseDown = (
    e: React.MouseEvent,
    edge: ProcessEdge,
    end: 'source' | 'target',
    resolvedSrcHandle: HandlePosition,
    resolvedTgtHandle: HandlePosition
  ) => {
    if (!isEditMode || e.button !== 0 || !onUpdateEdge) return;
    e.stopPropagation();
    handleSelectEdgeAtPoint(edge.id, e);

    const canvasPos = screenToCanvas(e.clientX, e.clientY);
    setReconnectingEdgeState({
      edgeId: edge.id,
      end,
      fixedNodeId: end === 'source' ? edge.target : edge.source,
      fixedHandle: end === 'source' ? resolvedTgtHandle : resolvedSrcHandle,
      cursorX: canvasPos.x,
      cursorY: canvasPos.y,
    });
  };

  // Global Mouse Move
  const handleGlobalMouseMove = (e: React.MouseEvent) => {
    const canvasPos = screenToCanvas(e.clientX, e.clientY);

    // -1. If dragging Marquee Selection Box
    if (selectionBox) {
      setSelectionBox((prev) =>
        prev ? { ...prev, currentCanvasX: canvasPos.x, currentCanvasY: canvasPos.y } : null
      );

      const minX = Math.min(selectionBox.startCanvasX, canvasPos.x);
      const maxX = Math.max(selectionBox.startCanvasX, canvasPos.x);
      const minY = Math.min(selectionBox.startCanvasY, canvasPos.y);
      const maxY = Math.max(selectionBox.startCanvasY, canvasPos.y);

      const enclosedIds = displayNodes
        .filter((n) => {
          const nRight = n.x + n.width;
          const nBottom = n.y + n.height;
          return !(n.x > maxX || nRight < minX || n.y > maxY || nBottom < minY);
        })
        .map((n) => n.id);

      if (e.shiftKey) {
        const combined = Array.from(new Set([...selectionBox.initialSelectedIds, ...enclosedIds]));
        if (onSelectNodes) {
          onSelectNodes(combined);
        } else if (combined.length > 0) {
          onSelectNode(combined[0]);
        }
      } else {
        if (onSelectNodes) {
          onSelectNodes(enclosedIds);
        } else {
          onSelectNode(enclosedIds[0] || null);
        }
      }
      return;
    }

    // 0. If dragging the Top-Left Legend Overlay Box
    if (draggingLegend) {
      const dx = e.clientX - draggingLegend.startClientX;
      const dy = e.clientY - draggingLegend.startClientY;
      setLegendOffset({
        x: Math.round(draggingLegend.initialX + dx),
        y: Math.round(draggingLegend.initialY + dy),
      });
      return;
    }

    // 0.1. If dragging the Floating Line Toolbar Box
    if (draggingToolbar) {
      const dx = canvasPos.x - draggingToolbar.startCanvasX;
      const dy = canvasPos.y - draggingToolbar.startCanvasY;
      setSelectedEdgeAnchor({
        edgeId: draggingToolbar.edgeId,
        x: Math.round(draggingToolbar.initialAnchorX + dx),
        y: Math.round(draggingToolbar.initialAnchorY + dy),
      });
      return;
    }

    // 0.2. If dragging an Edge Label Box (Constrained strictly to slide along the edge line)
    if (draggingEdgeLabel && onUpdateEdge) {
      const dx = canvasPos.x - draggingEdgeLabel.startCanvasX;
      const dy = canvasPos.y - draggingEdgeLabel.startCanvasY;
      if (!draggingEdgeLabel.hasMoved && Math.hypot(dx, dy) < 2) {
        return;
      }
      const projected = projectPointOntoWaypoints(draggingEdgeLabel.waypoints, canvasPos);
      setDraggingEdgeLabel((prev) =>
        prev ? { ...prev, hasMoved: true, latestRatio: projected.ratio } : null
      );
      onUpdateEdge(
        draggingEdgeLabel.edgeId,
        { labelRatio: projected.ratio, labelOffset: undefined },
        false
      );
      return;
    }

    // 0.3. If dragging a Swimlane Team Header Box
    if (draggingLaneHeader && onUpdateSwimlanes) {
      const dx = canvasPos.x - draggingLaneHeader.startCanvasX;
      const dy = canvasPos.y - draggingLaneHeader.startCanvasY;
      if (!draggingLaneHeader.hasMoved && Math.hypot(dx, dy) < 3) {
        return;
      }
      const targetLane = displaySwimlanes.find((s) => s.id === draggingLaneHeader.laneId);
      const maxHeaderY = targetLane ? Math.max(10, targetLane.height - 44) : 300;
      const nextX = Math.max(
        6,
        Math.min(canvasWidth - 180, Math.round(draggingLaneHeader.initialX + dx))
      );
      const nextY = Math.max(
        4,
        Math.min(maxHeaderY, Math.round(draggingLaneHeader.initialY + dy))
      );
      setDraggingLaneHeader((prev) =>
        prev ? { ...prev, hasMoved: true, latestX: nextX, latestY: nextY } : null
      );
      const updatedSwimlanes = displaySwimlanes.map((s) =>
        s.id === draggingLaneHeader.laneId
          ? { ...s, headerX: nextX, headerY: nextY }
          : s
      );
      onUpdateSwimlanes(updatedSwimlanes, undefined, false);
      return;
    }

    // 0A. If resizing a Team Swimlane height / box width
    if (resizingLaneState) {
      const deltaX = canvasPos.x - resizingLaneState.startCanvasX;
      const deltaY = canvasPos.y - resizingLaneState.startCanvasY;
      const newH = Math.max(120, resizingLaneState.initialHeight + deltaY);
      const newW = resizingLaneState.allowWidthResize
        ? Math.max(170, Math.min(520, resizingLaneState.initialWidth + deltaX))
        : undefined;
      applySwimlaneHeightChange(
        resizingLaneState.laneId,
        newH,
        resizingLaneState.initialSwimlanes,
        resizingLaneState.initialNodes,
        false,
        newW
      );
      return;
    }

    // 0B. If resizing a Node Box width/height
    if (resizingNodeState && onUpdateNodeDimensions) {
      const deltaX = canvasPos.x - resizingNodeState.startCanvasX;
      const deltaY = canvasPos.y - resizingNodeState.startCanvasY;
      const newW = Math.max(170, Math.min(540, resizingNodeState.initialWidth + deltaX));
      const newH = Math.max(68, Math.min(420, resizingNodeState.initialHeight + deltaY));
      onUpdateNodeDimensions(resizingNodeState.nodeId, Math.round(newW), Math.round(newH), false);
      return;
    }

    // 0C. If dragging an Edge Segment
    if (draggingEdgeSegment && onUpdateEdge) {
      const dist = Math.hypot(
        canvasPos.x - draggingEdgeSegment.startCanvasX,
        canvasPos.y - draggingEdgeSegment.startCanvasY
      );
      if (!draggingEdgeSegment.hasMoved && dist < 3) {
        return;
      }
      const edge = edges.find((ed) => ed.id === draggingEdgeSegment.edgeId);
      if (edge) {
        const srcNode = nodeMap.get(edge.source);
        const tgtNode = nodeMap.get(edge.target);
        if (srcNode && tgtNode) {
          const { sourceHandle: resSrc, targetHandle: resTgt } = resolveDisjointHandles(
            srcNode,
            tgtNode,
            edge,
            edges,
            nodeMap
          );
          const nextWaypoints = computeDraggedEdgeWaypoints(
            draggingEdgeSegment.initialWaypoints,
            draggingEdgeSegment.segIdx,
            draggingEdgeSegment.isHorizontal,
            canvasPos,
            srcNode,
            tgtNode,
            resSrc,
            resTgt
          );
          setDraggingEdgeSegment((prev) =>
            prev ? { ...prev, hasMoved: true, latestWaypoints: nextWaypoints } : null
          );
          onUpdateEdge(edge.id, { waypoints: nextWaypoints, routeType: 'custom' }, false);
        }
      }
      return;
    }

    // 0D. If reconnecting an existing Edge Endpoint
    if (reconnectingEdgeState) {
      const snapped = findNearestNodeHandle(canvasPos, reconnectingEdgeState.fixedNodeId);
      setTargetHoverHandle(snapped);
      setReconnectingEdgeState((prev) =>
        prev ? { ...prev, cursorX: canvasPos.x, cursorY: canvasPos.y } : null
      );
      return;
    }

    // 1. If drawing connection line
    if (connectingState) {
      const snapped = findNearestNodeHandle(canvasPos, connectingState.sourceId);
      setTargetHoverHandle(snapped);
      setConnectingState((prev) => (prev ? { ...prev, cursorX: canvasPos.x, cursorY: canvasPos.y } : null));
      return;
    }

    // 2. If dragging node(s) - supports dragging single or multiple selected nodes
    if (draggingNodeId) {
      const dx = canvasPos.x - dragStartCanvasPos.x;
      const dy = canvasPos.y - dragStartCanvasPos.y;
      if (!dragHasMoved && Math.hypot(dx, dy) < 2) {
        return;
      }
      setDragHasMoved(true);

      if (dragGroupInitialPos.size > 1 && onUpdateMultipleNodesPositions) {
        const updates: { nodeId: string; x: number; y: number; targetSwimlaneId?: SwimlaneId }[] = [];
        dragGroupInitialPos.forEach((initPos, id) => {
          const n = nodeMap.get(id);
          const newX = Math.max(20, initPos.x + dx);
          const newY = Math.max(12, initPos.y + dy);
          const targetLaneId = getSwimlaneIdByY(newY + (n?.height || 80) / 2, displaySwimlanes);
          updates.push({
            nodeId: id,
            x: Math.round(newX),
            y: Math.round(newY),
            targetSwimlaneId: targetLaneId,
          });
        });
        onUpdateMultipleNodesPositions(updates, false);
      } else {
        const draggedNode = nodeMap.get(draggingNodeId);
        const newX = Math.max(20, canvasPos.x - dragOffset.x);
        const newY = Math.max(12, canvasPos.y - dragOffset.y);
        const targetLaneId = getSwimlaneIdByY(
          newY + (draggedNode?.height || 80) / 2,
          displaySwimlanes
        );
        onUpdateNodePosition(draggingNodeId, Math.round(newX), Math.round(newY), false, targetLaneId);
      }
      return;
    }

    // 3. If panning canvas
    if (isPanning) {
      setPosition({
        x: e.clientX - panStart.x,
        y: e.clientY - panStart.y,
      });
    }
  };

  // Global Mouse Up
  const handleGlobalMouseUp = (e: React.MouseEvent) => {
    const canvasPos = screenToCanvas(e.clientX, e.clientY);

    // Finish Marquee Selection Box
    if (selectionBox) {
      const dist = Math.hypot(
        selectionBox.currentCanvasX - selectionBox.startCanvasX,
        selectionBox.currentCanvasY - selectionBox.startCanvasY
      );
      if (dist < 4 && !e.shiftKey) {
        onSelectNode(null);
        if (onSelectNodes) onSelectNodes([]);
      }
      setSelectionBox(null);
    }

    // 0. Finish dragging Top-Left Legend Overlay Box
    if (draggingLegend) {
      setDraggingLegend(null);
      return;
    }

    // 0.1. Finish dragging Floating Line Toolbar Box
    if (draggingToolbar) {
      setDraggingToolbar(null);
      return;
    }

    // 0.2. Finish dragging Edge Label Box along the edge line
    if (draggingEdgeLabel) {
      if (draggingEdgeLabel.hasMoved && onUpdateEdge) {
        onUpdateEdge(
          draggingEdgeLabel.edgeId,
          { labelRatio: draggingEdgeLabel.latestRatio, labelOffset: undefined },
          true
        );
        setSaveToast('เลื่อนตำแหน่งกล่องข้อความตามแนวเส้นเรียบร้อยแล้ว');
        setTimeout(() => setSaveToast(null), 1800);
      }
      setDraggingEdgeLabel(null);
      return;
    }

    // 0.3. Finish dragging Swimlane Team Header Box
    if (draggingLaneHeader) {
      if (draggingLaneHeader.hasMoved && onUpdateSwimlanes) {
        const updatedSwimlanes = displaySwimlanes.map((s) =>
          s.id === draggingLaneHeader.laneId
            ? { ...s, headerX: draggingLaneHeader.latestX, headerY: draggingLaneHeader.latestY }
            : s
        );
        onUpdateSwimlanes(updatedSwimlanes, undefined, true);
        setSaveToast('ย้ายตำแหน่งกล่องชื่อแถบทีมเรียบร้อยแล้ว');
        setTimeout(() => setSaveToast(null), 1800);
      }
      setDraggingLaneHeader(null);
      return;
    }

    // 0A. Finish resizing a Team Swimlane
    if (resizingLaneState) {
      const deltaX = canvasPos.x - resizingLaneState.startCanvasX;
      const deltaY = canvasPos.y - resizingLaneState.startCanvasY;
      const newH = Math.max(120, resizingLaneState.initialHeight + deltaY);
      const newW = resizingLaneState.allowWidthResize
        ? Math.max(170, Math.min(520, resizingLaneState.initialWidth + deltaX))
        : undefined;
      applySwimlaneHeightChange(
        resizingLaneState.laneId,
        newH,
        resizingLaneState.initialSwimlanes,
        resizingLaneState.initialNodes,
        true,
        newW
      );
      setResizingLaneState(null);
      setSaveToast('ปรับขนาดแถบ Team เรียบร้อยแล้ว');
      setTimeout(() => setSaveToast(null), 1800);
      return;
    }

    // 0B. Finish resizing a Node Box
    if (resizingNodeState && onUpdateNodeDimensions) {
      const deltaX = canvasPos.x - resizingNodeState.startCanvasX;
      const deltaY = canvasPos.y - resizingNodeState.startCanvasY;
      const newW = Math.max(170, Math.min(540, resizingNodeState.initialWidth + deltaX));
      const newH = Math.max(68, Math.min(420, resizingNodeState.initialHeight + deltaY));
      onUpdateNodeDimensions(resizingNodeState.nodeId, Math.round(newW), Math.round(newH), true);
      setResizingNodeState(null);
      setSaveToast('ปรับขนาดกล่องเรียบร้อยแล้ว');
      setTimeout(() => setSaveToast(null), 1800);
      return;
    }

    // 0C. Finish dragging an Edge Segment
    if (draggingEdgeSegment) {
      if (draggingEdgeSegment.hasMoved && onUpdateEdge) {
        onUpdateEdge(
          draggingEdgeSegment.edgeId,
          { waypoints: draggingEdgeSegment.latestWaypoints, routeType: 'custom' },
          true
        );
        setSaveToast('ปรับตำแหน่งเส้นเชื่อมเรียบร้อยแล้ว');
        setTimeout(() => setSaveToast(null), 1800);
      }
      setDraggingEdgeSegment(null);
      return;
    }

    // 0D. Finish reconnecting an Edge Endpoint to a port
    if (reconnectingEdgeState) {
      const finalTarget =
        targetHoverHandle || findNearestNodeHandle(canvasPos, reconnectingEdgeState.fixedNodeId);
      if (finalTarget && onUpdateEdge) {
        if (
          reconnectingEdgeState.end === 'source' &&
          finalTarget.nodeId !== reconnectingEdgeState.fixedNodeId
        ) {
          onUpdateEdge(
            reconnectingEdgeState.edgeId,
            {
              source: finalTarget.nodeId,
              sourceHandle: finalTarget.handle,
              waypoints: undefined,
              routeType: undefined,
            },
            true
          );
          setSaveToast('ย้ายจุดเริ่มต้นของเส้นเชื่อมเรียบร้อยแล้ว');
          setTimeout(() => setSaveToast(null), 1800);
        } else if (
          reconnectingEdgeState.end === 'target' &&
          finalTarget.nodeId !== reconnectingEdgeState.fixedNodeId
        ) {
          onUpdateEdge(
            reconnectingEdgeState.edgeId,
            {
              target: finalTarget.nodeId,
              targetHandle: finalTarget.handle,
              waypoints: undefined,
              routeType: undefined,
            },
            true
          );
          setSaveToast('ย้ายจุดปลายลูกศรของเส้นเชื่อมเรียบร้อยแล้ว');
          setTimeout(() => setSaveToast(null), 1800);
        }
      }
      setReconnectingEdgeState(null);
      setTargetHoverHandle(null);
      return;
    }

    // 1. Complete connection if released over a target node/handle
    if (connectingState) {
      const finalTarget =
        targetHoverHandle || findNearestNodeHandle(canvasPos, connectingState.sourceId);
      if (finalTarget && finalTarget.nodeId !== connectingState.sourceId) {
        onCreateEdge(
          connectingState.sourceId,
          finalTarget.nodeId,
          connectingState.sourceHandle,
          finalTarget.handle
        );
      }
      setConnectingState(null);
      setTargetHoverHandle(null);
    }

    // 2. Commit node position history (for single or multi-selection)
    if (draggingNodeId) {
      suppressNextNodeClickRef.current = true;
      if (dragHasMoved) {
        if (dragGroupInitialPos.size > 1 && onUpdateMultipleNodesPositions) {
          const updates: { nodeId: string; x: number; y: number; targetSwimlaneId?: SwimlaneId }[] = [];
          dragGroupInitialPos.forEach((_, id) => {
            const node = nodeMap.get(id);
            if (node) {
              const targetLaneId = getSwimlaneIdByY(node.y + (node.height || 80) / 2, displaySwimlanes);
              updates.push({
                nodeId: id,
                x: node.x,
                y: node.y,
                targetSwimlaneId: targetLaneId,
              });
            }
          });
          onUpdateMultipleNodesPositions(updates, true);
        } else {
          const node = nodeMap.get(draggingNodeId);
          if (node) {
            const targetLaneId = getSwimlaneIdByY(node.y + (node.height || 80) / 2, displaySwimlanes);
            onUpdateNodePosition(draggingNodeId, node.x, node.y, true, targetLaneId);
          }
        }
      } else if (!wasShiftClickRef.current && dragGroupInitialPos.size > 1) {
        // Clicked on a node inside a multi-selection without dragging -> narrow to that single node
        onSelectNode(draggingNodeId);
      } else if (!isEditMode && wasAlreadySingleSelectedRef.current && !wasShiftClickRef.current) {
        // Clicked an already-selected node without dragging in View Mode -> toggle off details
        onSelectNode(null);
      }
      setDraggingNodeId(null);
      setDragHasMoved(false);
      setDragGroupInitialPos(new Map());
      wasShiftClickRef.current = false;
      wasAlreadySingleSelectedRef.current = false;
    }

    // 3. End panning
    setIsPanning(false);
  };

  // Clear edit-only resize/connect states when exiting Edit Mode (keep active node drag intact if transitioning into Edit Mode)
  useEffect(() => {
    if (!isEditMode) {
      if (!canDragNodes) {
        setDraggingNodeId(null);
        setDragHasMoved(false);
      }
      setResizingLaneState(null);
      setResizingNodeState(null);
      setDraggingLaneHeader(null);
      setDraggingEdgeLabel(null);
      setDraggingToolbar(null);
      setConnectingState(null);
      setTargetHoverHandle(null);
      setDraggingEdgeSegment(null);
      setReconnectingEdgeState(null);
      setHoveredEdgeId(null);
      setSelectedEdgeAnchor(null);
      setTeamEditorState(null);
    }
  }, [isEditMode, canDragNodes]);

  // Keep inlineEdgeLabel synchronized with selected edge (unless user is actively typing in the inline input)
  const selectedEdgeObj = useMemo(
    () => (selectedEdgeId ? edges.find((e) => e.id === selectedEdgeId) || null : null),
    [edges, selectedEdgeId]
  );

  useEffect(() => {
    if (inlineLabelTimerRef.current) {
      clearTimeout(inlineLabelTimerRef.current);
      inlineLabelTimerRef.current = null;
    }
    setInlineEdgeLabel(selectedEdgeObj?.label || '');
  }, [selectedEdgeId]);

  useEffect(() => {
    if (
      selectedEdgeObj &&
      document.activeElement !== inlineLabelInputRef.current &&
      !inlineLabelTimerRef.current
    ) {
      setInlineEdgeLabel(selectedEdgeObj.label || '');
    }
  }, [selectedEdgeObj?.label]);

  // Track Ctrl/Cmd key for instant cursor feedback + Cancel connection on Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Control' || e.key === 'Meta') {
        setIsCtrlPressed(true);
      }
      if (e.key === 'Escape') {
        if (latestViewRef.current.connectingState) setConnectingState(null);
        if (latestViewRef.current.selectionBox) setSelectionBox(null);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Control' || e.key === 'Meta') {
        setIsCtrlPressed(false);
      }
    };
    const handleWindowBlur = () => {
      setIsCtrlPressed(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      id="flow-canvas-container"
      className={`relative flex-1 w-full h-full overflow-hidden bg-slate-100 select-none ${
        isPanning
          ? 'cursor-grabbing'
          : isCtrlPressed || canvasTool === 'pan'
          ? 'cursor-grab'
          : 'cursor-default'
      }`}
      onWheel={handleWheel}
      onMouseDown={handleCanvasMouseDown}
      onMouseMove={handleGlobalMouseMove}
      onMouseUp={handleGlobalMouseUp}
      onMouseLeave={handleGlobalMouseUp}
    >
      {/* Background Dot Grid */}
      <div 
        className="absolute inset-0 pointer-events-none opacity-40"
        style={{
          backgroundImage: 'radial-gradient(#94a3b8 1.5px, transparent 1.5px)',
          backgroundSize: '24px 24px',
          backgroundPosition: `${position.x}px ${position.y}px`,
        }}
      />

      {/* Floating Save Notice Toast */}
      {saveToast && (
        <div 
          id="zoom-save-toast"
          className="absolute bottom-24 right-6 z-30 bg-slate-900/90 text-white text-xs font-semibold px-3 py-1.5 rounded-lg shadow-xl backdrop-blur-md flex items-center gap-1.5 animate-in fade-in slide-in-from-bottom-2 duration-200"
        >
          <Check className="w-3.5 h-3.5 text-emerald-400" />
          <span>{saveToast}</span>
        </div>
      )}

      {/* Floating Canvas Controls (Bottom Right) */}
      <div className="absolute bottom-6 right-6 flex flex-col items-center gap-1.5 z-20 bg-white/95 border border-slate-200 rounded-xl p-1.5 shadow-lg backdrop-blur-md">
        {/* Zoom Preset Popover Menu */}
        {showPresetMenu && (
          <div className="absolute bottom-full mb-2 right-0 bg-white border border-slate-200 rounded-xl p-1.5 shadow-xl w-36 flex flex-col gap-1 text-xs text-slate-700 z-30">
            <div className="px-2 py-1 text-[10px] font-bold text-slate-600 border-b border-slate-100 flex items-center justify-between">
              <span>เลือกระดับซูม</span>
              <span className="text-emerald-700">✓ บันทึกอัตโนมัติ</span>
            </div>
            {[0.5, 0.75, 1.0, 1.25, 1.5].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => handleApplyPreset(preset)}
                className={`w-full text-left px-2 py-1 rounded-md transition-colors flex items-center justify-between ${
                  Math.abs(scale - preset) < 0.05 
                    ? 'bg-blue-50 text-blue-700 font-bold' 
                    : 'hover:bg-slate-100 text-slate-700'
                }`}
              >
                <span>{Math.round(preset * 100)}%</span>
                {Math.abs(scale - preset) < 0.05 && <Check className="w-3 h-3 text-blue-600" />}
              </button>
            ))}
            <div className="w-full h-[1px] bg-slate-100 my-0.5" />
            <button
              type="button"
              onClick={handleManualSaveView}
              className="w-full text-left px-2 py-1 rounded-md text-emerald-700 hover:bg-emerald-50 font-semibold flex items-center gap-1.5"
            >
              <BookmarkCheck className="w-3 h-3" />
              <span>ล็อกมุมมองนี้</span>
            </button>
          </div>
        )}

        {/* Canvas Interaction Tool Switcher (Marquee Select vs Hand Pan) */}
        <div className="flex flex-col gap-1 my-0.5">
          <button
            type="button"
            onClick={() => setCanvasTool('select')}
            className={`p-2 rounded-lg transition-colors cursor-pointer flex items-center justify-center ${
              canvasTool === 'select'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
            title="โหมดลากคลิกซ้ายคลุมเลือกหลายกล่อง (กด Ctrl + ลาก เพื่อเลื่อนมุมมอง)"
          >
            <Move className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setCanvasTool('pan')}
            className={`p-2 rounded-lg transition-colors cursor-pointer flex items-center justify-center ${
              canvasTool === 'pan'
                ? 'bg-slate-800 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
            title="โหมดมือลากย้ายมุมมองผังงาน (หรือกด Ctrl ค้างแล้วลากได้ทันที)"
          >
            <span className="text-xs">✋</span>
          </button>
        </div>
        <div className="w-full h-[1px] bg-slate-200 my-0.5" />

        {/* SolEn Flow Assistant AI Trigger inside Floating Bar */}
        {onToggleChatbot && (
          <>
            <button
              id="btn-toolbar-flow-chatbot"
              type="button"
              onClick={onToggleChatbot}
              className={`p-2 rounded-lg transition-all cursor-pointer relative group ${
                isChatbotOpen
                  ? 'bg-amber-500 text-slate-950 ring-2 ring-amber-300 shadow-xs'
                  : 'text-amber-600 hover:text-amber-700 hover:bg-amber-50'
              }`}
              title={isChatbotOpen ? 'ปิดหน้าต่างผู้ช่วย AI' : 'ถาม SolEn AI (ผู้ช่วยอัจฉริยะประจำผังงาน)'}
            >
              <Sparkles className="w-4 h-4 transition-transform group-hover:scale-110" />
              {!isChatbotOpen && (
                <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              )}
            </button>
            <div className="w-full h-[1px] bg-slate-200 my-0.5" />
          </>
        )}

        <button
          id="btn-zoom-in"
          onClick={handleZoomIn}
          className="p-2 hover:bg-slate-100 text-slate-600 hover:text-slate-900 rounded-lg transition-colors"
          title="ขยาย (Zoom In +)"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          id="btn-zoom-out"
          onClick={handleZoomOut}
          className="p-2 hover:bg-slate-100 text-slate-600 hover:text-slate-900 rounded-lg transition-colors"
          title="ย่อ (Zoom Out -)"
        >
          <Minus className="w-4 h-4" />
        </button>
        <div className="w-full h-[1px] bg-slate-200 my-0.5" />
        <button
          id="btn-fit-screen-ctrl"
          onClick={handleFitScreen}
          className="p-2 hover:bg-slate-100 text-slate-600 hover:text-slate-900 rounded-lg transition-colors"
          title="ปรับให้พอดีจอ (Fit to Screen)"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
        <button
          id="btn-reset-view-ctrl"
          onClick={handleResetZoom}
          className="p-2 hover:bg-slate-100 text-slate-600 hover:text-slate-900 rounded-lg transition-colors"
          title="รีเซ็ต 100%"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
        <div className="w-full h-[1px] bg-slate-200 my-0.5" />
        <button
          id="btn-save-viewport-ctrl"
          onClick={handleManualSaveView}
          className="p-2 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 rounded-lg transition-colors"
          title="บันทึกมุมมองนี้เป็นค่าเริ่มต้นสำหรับหน้านี้"
        >
          <BookmarkCheck className="w-4 h-4" />
        </button>
        <button
          id="btn-zoom-preset-toggle"
          type="button"
          onClick={() => setShowPresetMenu((prev) => !prev)}
          className="text-[10px] text-center font-mono font-bold text-slate-600 hover:text-blue-600 py-1 px-1 border-t border-slate-200 w-full rounded hover:bg-slate-50 transition-colors flex items-center justify-center gap-0.5"
          title="คลิกเพื่อเลือกเปอร์เซ็นต์ซูม"
        >
          <span>{Math.round(scale * 100)}%</span>
          <ChevronUp className="w-2.5 h-2.5 opacity-60" />
        </button>
      </div>

      {/* Mini Legend & Instruction Overlay (Top Left — Draggable) */}
      <div
        data-lane-header="true"
        onMouseDown={(e) => {
          if (e.button !== 0) return;
          e.stopPropagation();
          setDraggingLegend({
            startClientX: e.clientX,
            startClientY: e.clientY,
            initialX: legendOffset.x,
            initialY: legendOffset.y,
          });
        }}
        style={{
          transform: `translate(${legendOffset.x}px, ${legendOffset.y}px)`,
        }}
        title="คลิกค้างแล้วลากเพื่อย้ายกล่องคำอธิบายนี้ได้"
        className={`absolute top-4 left-4 z-10 hidden md:flex items-center gap-3 bg-white/95 border border-slate-200 rounded-lg px-3 py-1.5 text-[11px] text-slate-700 shadow-sm backdrop-blur-sm pointer-events-auto select-none ${
          draggingLegend ? 'cursor-grabbing shadow-lg ring-2 ring-blue-400' : 'cursor-grab hover:border-blue-300'
        }`}
      >
        <Move className="w-3 h-3 text-slate-400 shrink-0" />
        {swimlanes.map((lane) => (
          <div key={lane.id} className="flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-full ring-2"
              style={{ backgroundColor: lane.color, borderColor: lane.borderColor }}
            />
            <span className="font-semibold text-slate-800">{lane.name}</span>
          </div>
        ))}
        <div className="w-[1px] h-3 bg-slate-300 mx-1" />
        <div className="text-slate-500 font-medium">
          {allowNodeDrag 
            ? '💡 คลิกซ้ายลากพื้นที่ว่างเพื่อคลุมเลือกหลายกล่อง • คลิกซ้ายค้างที่กล่องเพื่อขยับย้ายพร้อมกัน • กด Ctrl + ลากเพื่อเลื่อนดูผัง'
            : '💡 โหมดดูงาน: คลิกซ้ายลากเพื่อคลุมเลือก • กด Ctrl + คลิกซ้ายลากเพื่อเลื่อนดูผัง'
          }
        </div>
      </div>

      {/* Main Transform Viewport */}
      <div
        id="flow-viewport"
        className="absolute transform-gpu origin-top-left transition-transform duration-75 ease-out"
        style={{
          transform: `translate(${position.x}px, ${position.y}px) scale(${scale})`,
          width: `${canvasWidth}px`,
          height: `${canvasHeight}px`,
        }}
      >
        {/* ============================================================ */}
        {/* 1. SWIMLANES BACKGROUND & HEADERS */}
        {/* ============================================================ */}
        <div className="absolute inset-0 pointer-events-none">
          {displaySwimlanes.map((lane, index) => {
            const isLaneActive = selectedSwimlane === 'all' || selectedSwimlane === lane.id;
            const isDimmed = !isLaneActive;
            const isLaneResizing = resizingLaneState?.laneId === lane.id;
            const isLaneHoverResize = hoveredLaneResizeId === lane.id;

            return (
              <div
                key={lane.id}
                id={`swimlane-band-${lane.id}`}
                className={`absolute left-0 right-0 border-b border-slate-200 transition-opacity duration-300 ${
                  isDimmed ? 'opacity-30' : 'opacity-100'
                }`}
                style={{
                  top: `${lane.y}px`,
                  height: `${lane.height}px`,
                  backgroundColor: index % 2 === 0 ? '#ffffff' : '#f8fafc',
                }}
              >
                {/* Top-Left Lane Header Box (Drag to move position in Edit Mode, Click to edit details, Drag corner handle to resize) */}
                <div
                  data-lane-header="true"
                  onMouseDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) || canvasTool === 'pan' || e.button === 1 || e.button === 2) return;
                    e.stopPropagation();
                    if (!isEditMode || !onUpdateSwimlanes || e.button !== 0) return;
                    const target = e.target as HTMLElement;
                    if (target.closest('[data-lane-resize="true"]')) return;
                    const canvasPos = screenToCanvas(e.clientX, e.clientY);
                    const initX = lane.headerX ?? 12;
                    const initY = lane.headerY ?? 10;
                    setDraggingLaneHeader({
                      laneId: lane.id,
                      startCanvasX: canvasPos.x,
                      startCanvasY: canvasPos.y,
                      initialX: initX,
                      initialY: initY,
                      latestX: initX,
                      latestY: initY,
                      hasMoved: false,
                    });
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if ((e.ctrlKey || e.metaKey) || canvasTool === 'pan') return;
                    if (draggingLaneHeader?.hasMoved) return;
                    if (isEditMode && onUpdateSwimlanes) {
                      handleOpenEditTeam(e, lane);
                    } else {
                      onSelectNode(null);
                      if (onSelectEdge) onSelectEdge(null);
                    }
                  }}
                  className={`absolute z-30 flex items-center gap-2 px-3 py-2 rounded-xl bg-white/95 border-2 shadow-xs backdrop-blur-xs select-none pointer-events-auto transition-shadow duration-150 group/lane ${
                    draggingLaneHeader?.laneId === lane.id && draggingLaneHeader.hasMoved
                      ? 'cursor-grabbing ring-2 ring-amber-500 border-amber-500 shadow-xl z-40'
                      : isEditMode && onUpdateSwimlanes
                      ? 'cursor-grab border-slate-200 hover:border-blue-400 hover:shadow-md pr-5'
                      : 'border-slate-200/90'
                  } ${
                    isLaneResizing ? 'ring-2 ring-blue-500/30 border-blue-500 shadow-md' : ''
                  }`}
                  style={{
                    left: `${lane.headerX ?? 12}px`,
                    top: `${lane.headerY ?? 10}px`,
                    borderLeftWidth: '4px',
                    borderLeftColor: lane.color,
                    width: lane.headerWidth ? `${lane.headerWidth}px` : undefined,
                    maxWidth: lane.headerWidth ? `${lane.headerWidth}px` : '360px',
                  }}
                  title={
                    isEditMode && onUpdateSwimlanes
                      ? `ลากเพื่อย้ายกล่องชื่อทีม • คลิกเพื่อแก้ไขรายละเอียดแถบทีม "${lane.name}"`
                      : lane.description
                  }
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: lane.color }}
                  />
                  <div className="min-w-0 flex-1">
                    <h3
                      className={`font-bold text-xs text-slate-900 leading-tight break-words ${
                        isEditMode && onUpdateSwimlanes
                          ? 'group-hover/lane:text-blue-700 transition-colors'
                          : ''
                      }`}
                    >
                      {lane.name}
                    </h3>
                    <span className="text-[10px] text-slate-500 font-medium leading-tight block break-words mt-0.5">
                      {lane.role || lane.description}
                    </span>
                  </div>

                  {/* Corner Drag Resize Handle (Same as Node Boxes — Edit Mode Only) */}
                  {isEditMode && onUpdateSwimlanes && (
                    <div
                      data-lane-resize="true"
                      onMouseDown={(e) => handleLaneResizeMouseDown(e, lane, true)}
                      onClick={(e) => e.stopPropagation()}
                      className={`absolute bottom-0.5 right-0.5 w-4 h-4 rounded-br-lg flex items-end justify-end p-0.5 cursor-nwse-resize z-30 transition-opacity ${
                        isLaneResizing ? 'opacity-100' : 'opacity-80 hover:opacity-100'
                      }`}
                      title="ลากมุมกล่องเหมือนโหนดเพื่อปรับขนาดกล่องและความสูงแถบทีม"
                    >
                      <svg width="10" height="10" viewBox="0 0 10 10" className="text-slate-400 hover:text-blue-600">
                        <path
                          d="M 9 2 L 2 9 M 9 6 L 6 9"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                        />
                      </svg>
                    </div>
                  )}
                </div>

                {/* Interactive Bottom Resize Bar for Swimlane — ONLY IN EDIT MODE */}
                {isEditMode && onUpdateSwimlanes && (
                  <div
                    data-lane-resize="true"
                    onMouseDown={(e) => handleLaneResizeMouseDown(e, lane, false)}
                    onMouseEnter={() => setHoveredLaneResizeId(lane.id)}
                    onMouseLeave={() => setHoveredLaneResizeId(null)}
                    className="absolute left-0 right-0 -bottom-1 h-2.5 z-10 pointer-events-auto cursor-ns-resize flex items-center"
                    title={`ลากขึ้น-ลงเพื่อขยายหรือย่อความสูงแถบ ${lane.name}`}
                  >
                    <div
                      className={`w-full transition-all duration-150 ${
                        isLaneResizing || isLaneHoverResize
                          ? 'h-1 bg-blue-500 shadow-xs'
                          : 'h-[1px] bg-slate-200 hover:h-0.5 hover:bg-blue-400'
                      }`}
                    />
                  </div>
                )}
              </div>
            );
          })}

          {/* Bottom "+ เพิ่มแถบทีมใหม่" Button below the last Swimlane — ONLY IN EDIT MODE */}
          {isEditMode && onUpdateSwimlanes && displaySwimlanes.length > 0 && (
            <div
              data-lane-header="true"
              className="absolute left-3 z-30 pointer-events-auto"
              style={{
                top: `${
                  displaySwimlanes[displaySwimlanes.length - 1].y +
                  displaySwimlanes[displaySwimlanes.length - 1].height +
                  10
                }px`,
              }}
            >
              <button
                type="button"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => handleOpenAddTeam(e)}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/95 hover:bg-blue-50 text-blue-700 border-2 border-dashed border-blue-300 hover:border-blue-500 shadow-sm text-xs font-bold transition-all cursor-pointer"
                title="เพิ่มแถบทีมใหม่ต่อท้ายด้านล่าง"
              >
                <Plus className="w-4 h-4 text-blue-600" />
                <span>+ เพิ่มแถบทีมใหม่ (Add Team Swimlane)</span>
              </button>
            </div>
          )}
        </div>

        {/* ============================================================ */}
        {/* 2. SVG EDGES & CONNECTIONS */}
        {/* ============================================================ */}
        <svg
          id="flow-svg-edges"
          className="absolute inset-0 w-full h-full pointer-events-none z-[25] overflow-visible"
          style={{ width: `${canvasWidth}px`, height: `${canvasHeight}px` }}
        >
          <defs>
            {/* Standard Arrow Marker */}
            <marker
              id="arrow-default"
              viewBox="0 0 14 14"
              refX="11.2"
              refY="7"
              markerWidth="8.5"
              markerHeight="8.5"
              orient="auto-start-reverse"
            >
              <path
                d="M 1 2 L 12 7 L 1 12 L 3.4 7 z"
                fill="#475569"
                stroke="#ffffff"
                strokeWidth="1"
                strokeLinejoin="round"
              />
            </marker>

            {/* Active / Highlighted Arrow Marker */}
            <marker
              id="arrow-active"
              viewBox="0 0 14 14"
              refX="11.2"
              refY="7"
              markerWidth="9.5"
              markerHeight="9.5"
              orient="auto-start-reverse"
            >
              <path
                d="M 1 2 L 12 7 L 1 12 L 3.4 7 z"
                fill="#2563eb"
                stroke="#ffffff"
                strokeWidth="1"
                strokeLinejoin="round"
              />
            </marker>

            {/* Loopback Arrow Marker */}
            <marker
              id="arrow-loopback"
              viewBox="0 0 14 14"
              refX="11.2"
              refY="7"
              markerWidth="9"
              markerHeight="9"
              orient="auto-start-reverse"
            >
              <path
                d="M 1 2 L 12 7 L 1 12 L 3.4 7 z"
                fill="#d97706"
                stroke="#ffffff"
                strokeWidth="1"
                strokeLinejoin="round"
              />
            </marker>

            {/* Yes Arrow Marker */}
            <marker
              id="arrow-branch-yes"
              viewBox="0 0 14 14"
              refX="11.2"
              refY="7"
              markerWidth="9"
              markerHeight="9"
              orient="auto-start-reverse"
            >
              <path
                d="M 1 2 L 12 7 L 1 12 L 3.4 7 z"
                fill="#059669"
                stroke="#ffffff"
                strokeWidth="1"
                strokeLinejoin="round"
              />
            </marker>

            {/* No Arrow Marker */}
            <marker
              id="arrow-branch-no"
              viewBox="0 0 14 14"
              refX="11.2"
              refY="7"
              markerWidth="9"
              markerHeight="9"
              orient="auto-start-reverse"
            >
              <path
                d="M 1 2 L 12 7 L 1 12 L 3.4 7 z"
                fill="#e11d48"
                stroke="#ffffff"
                strokeWidth="1"
                strokeLinejoin="round"
              />
            </marker>

            {/* Purple Arrow Marker */}
            <marker
              id="arrow-purple"
              viewBox="0 0 14 14"
              refX="11.2"
              refY="7"
              markerWidth="9"
              markerHeight="9"
              orient="auto-start-reverse"
            >
              <path
                d="M 1 2 L 12 7 L 1 12 L 3.4 7 z"
                fill="#7c3aed"
                stroke="#ffffff"
                strokeWidth="1"
                strokeLinejoin="round"
              />
            </marker>

            {/* Glow Filter for Active Edges */}
            <filter id="edge-glow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>

            {/* Approval Highlight Glow Filter (Stronger Neon Glow for Added/Updated Edges) */}
            <filter id="edge-approval-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="4.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>

            {/* Approval Newly Added Edge Arrow Marker (Vibrant Emerald) */}
            <marker
              id="arrow-approval-added"
              viewBox="0 0 14 14"
              refX="11.2"
              refY="7"
              markerWidth="10"
              markerHeight="10"
              orient="auto-start-reverse"
            >
              <path
                d="M 1 1.5 L 12.5 7 L 1 12.5 L 3.5 7 z"
                fill="#059669"
                stroke="#ecfdf5"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
            </marker>

            {/* Approval Updated Edge Arrow Marker (Vibrant Amber) */}
            <marker
              id="arrow-approval-modified"
              viewBox="0 0 14 14"
              refX="11.2"
              refY="7"
              markerWidth="10"
              markerHeight="10"
              orient="auto-start-reverse"
            >
              <path
                d="M 1 1.5 L 12.5 7 L 1 12.5 L 3.5 7 z"
                fill="#d97706"
                stroke="#fffbeb"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
            </marker>
          </defs>

          {/* Render Deleted Edges in Approval Preview Mode (Ghost Red Dashed Lines) */}
          {approvalHighlights?.isActive &&
            approvalHighlights.deletedEdges.map((delEdge) => {
              const sourceNode = nodeMap.get(delEdge.source);
              const targetNode = nodeMap.get(delEdge.target);
              if (!sourceNode || !targetNode) return null;
              const pathD = calculateOrthogonalPath(sourceNode, targetNode, delEdge, edges, nodeMap);
              if (!pathD) return null;
              const labelPos = calculateEdgeLabelPos(sourceNode, targetNode, delEdge, edges, nodeMap);
              return (
                <g
                  key={`deleted-edge-${delEdge.id}`}
                  className="pointer-events-none opacity-85"
                >
                  <path
                    d={pathD}
                    fill="none"
                    stroke="#f43f5e"
                    strokeWidth="9"
                    strokeOpacity="0.25"
                    filter="url(#edge-approval-glow)"
                  />
                  <path
                    d={pathD}
                    fill="none"
                    stroke="#e11d48"
                    strokeWidth="3"
                    strokeDasharray="6 5"
                    markerEnd="url(#arrow-branch-no)"
                  />
                  <g transform={`translate(${labelPos.x}, ${labelPos.y})`}>
                    <rect
                      x="-64"
                      y="-12"
                      width="128"
                      height="24"
                      rx="7"
                      fill="#e11d48"
                      stroke="#ffffff"
                      strokeWidth="1.8"
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#ffffff"
                      fontSize="9.5"
                      fontWeight="800"
                    >
                      🗑️ เส้นที่ถูกลบ (DELETED)
                    </text>
                  </g>
                </g>
              );
            })}

          {/* Render All Edges */}
          {edges.map((edge) => {
            const sourceNode = nodeMap.get(edge.source);
            const targetNode = nodeMap.get(edge.target);
            if (!sourceNode || !targetNode) return null;

            const pathD = calculateOrthogonalPath(sourceNode, targetNode, edge, edges, nodeMap);
            if (!pathD) return null;

            const waypoints = calculateOrthogonalWaypoints(sourceNode, targetNode, edge, edges, nodeMap);
            const { sourceHandle: resolvedSrcHandle, targetHandle: resolvedTgtHandle } = resolveDisjointHandles(
              sourceNode,
              targetNode,
              edge,
              edges,
              nodeMap
            );
            const sourcePortPt = waypoints[0] || getHandlePoint(sourceNode, resolvedSrcHandle);
            const targetPortPt =
              waypoints[waypoints.length - 1] || getHandlePoint(targetNode, resolvedTgtHandle);

            const isEdgeActive = activeEdgeSet.has(edge.id);
            const isEdgeInteractive = isEditMode || Boolean(approvalHighlights?.isActive);
            const isEdgeSelected = isEdgeInteractive && selectedEdgeId === edge.id;
            const isEdgeHovered = isEditMode && hoveredEdgeId === edge.id;
            const isEdgeDragging = isEditMode && draggingEdgeSegment?.edgeId === edge.id;
            const isLoopback = edge.type === 'loopback';
            const isBranchNo = edge.type === 'branch-no';
            const isBranchYes = edge.type === 'branch-yes';
            const isHandoff = edge.type === 'handoff';

            // Approval Preview Highlight states
            const isApprovalAddedEdge = Boolean(
              approvalHighlights?.isActive && approvalHighlights.addedEdgeIds.has(edge.id)
            );
            const isApprovalModifiedEdge = Boolean(
              approvalHighlights?.isActive && approvalHighlights.modifiedEdgeIds.has(edge.id)
            );
            const isApprovalHighlightedEdge = isApprovalAddedEdge || isApprovalModifiedEdge;
            const isDimmedByApprovalSpotlight = Boolean(
              approvalHighlights?.isActive &&
                approvalHighlights.spotlightMode &&
                !isApprovalHighlightedEdge &&
                !isEdgeSelected &&
                !isEdgeHovered
            );

            // Base color & Arrow Marker (Preserves actual color even when selected, just like app.diagrams.net!)
            const resolvedColor =
              edge.color ||
              (isLoopback
                ? '#d97706'
                : isBranchYes
                ? '#059669'
                : isBranchNo
                ? '#e11d48'
                : isHandoff
                ? '#2563eb'
                : '#475569');

            const getMarkerForColor = (col: string) => {
              const lower = col.toLowerCase();
              if (lower === '#059669' || lower === '#10b981') return 'url(#arrow-branch-yes)';
              if (lower === '#e11d48' || lower === '#f43f5e') return 'url(#arrow-branch-no)';
              if (lower === '#d97706' || lower === '#f59e0b') return 'url(#arrow-loopback)';
              if (lower === '#2563eb' || lower === '#3b82f6') return 'url(#arrow-active)';
              if (lower === '#7c3aed' || lower === '#8b5cf6') return 'url(#arrow-purple)';
              return 'url(#arrow-default)';
            };

            let strokeColor = resolvedColor;
            let markerId = getMarkerForColor(resolvedColor);
            let strokeWidth = 2.3;

            if (isApprovalAddedEdge) {
              strokeColor = '#059669';
              markerId = 'url(#arrow-approval-added)';
              strokeWidth = isEdgeSelected ? 4.2 : 3.6;
            } else if (isApprovalModifiedEdge) {
              strokeColor = '#d97706';
              markerId = 'url(#arrow-approval-modified)';
              strokeWidth = isEdgeSelected ? 4.0 : 3.4;
            } else if (isEdgeSelected || isEdgeDragging) {
              strokeWidth = 2.8;
            } else if (isEdgeHovered) {
              strokeWidth = 2.8;
            } else if (isEdgeActive) {
              strokeColor = '#2563eb';
              markerId = 'url(#arrow-active)';
              strokeWidth = 3.0;
            }

            const arrowMode = edge.arrowType || 'end';
            const markerStartUrl = arrowMode === 'both' ? markerId : undefined;
            const markerEndUrl = arrowMode === 'none' ? undefined : markerId;
            const dashPattern =
              edge.style === 'dotted'
                ? '2.5 3.5'
                : edge.style === 'dashed' || (!edge.style && isLoopback)
                ? '6 4'
                : undefined;

            const labelPos = calculateEdgeLabelPos(sourceNode, targetNode, edge, edges, nodeMap);
            const midArrows =
              arrowMode === 'none'
                ? []
                : calculateEdgeDirectionArrows(sourceNode, targetNode, edge, edges, nodeMap);

            return (
              <g 
                key={edge.id} 
                id={`edge-group-${edge.id}`}
                data-edge-hit={isEdgeInteractive ? 'true' : undefined}
                className={`${
                  !isEdgeInteractive || connectingState || reconnectingEdgeState
                    ? 'pointer-events-none'
                    : 'pointer-events-auto cursor-pointer'
                } group transition-opacity duration-200 ${
                  isDimmedByApprovalSpotlight ? 'opacity-30 hover:opacity-95' : 'opacity-100'
                }`}
                onMouseEnter={() => {
                  if (isEditMode) setHoveredEdgeId(edge.id);
                }}
                onMouseLeave={() => setHoveredEdgeId((prev) => (prev === edge.id ? null : prev))}
                onMouseDown={(e) => {
                  if (!isEdgeInteractive || e.button !== 0) return;
                  e.stopPropagation();
                  handleSelectEdgeAtPoint(edge.id, e);
                }}
                onClick={(e) => {
                  if (!isEdgeInteractive) return;
                  e.stopPropagation();
                  handleSelectEdgeAtPoint(edge.id, e);
                }}
              >
                {/* Approval Highlight Underlay (Clean static highlight, no flashing animation) */}
                {isApprovalHighlightedEdge && (
                  <path
                    d={pathD}
                    fill="none"
                    stroke={isApprovalAddedEdge ? '#34d399' : '#fbbf24'}
                    strokeWidth="7"
                    strokeOpacity="0.45"
                    className="pointer-events-none"
                  />
                )}

                {/* White Halo Underlay so crossing lines and arrows remain distinct */}
                <path
                  d={pathD}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth={strokeWidth + 2.6}
                  strokeOpacity="0.9"
                  className="pointer-events-none"
                />

                {/* Primary Edge Line (Shows true color live) */}
                <path
                  id={`edge-path-${edge.id}`}
                  d={pathD}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={strokeWidth}
                  strokeDasharray={dashPattern}
                  strokeLinecap={edge.style === 'dotted' ? 'round' : 'butt'}
                  markerStart={markerStartUrl}
                  markerEnd={markerEndUrl}
                  className="transition-colors duration-100 pointer-events-none"
                />

                {/* app.diagrams.net Style Dashed Sky-Blue Selection Overlay when Edge is Selected */}
                {(isEdgeSelected || isEdgeDragging) && (
                  <path
                    d={pathD}
                    fill="none"
                    stroke="#00a8ff"
                    strokeWidth="2"
                    strokeDasharray="5 4"
                    className="pointer-events-none"
                  />
                )}

                {/* Wide hit area on top of visual paths for effortless clicking anywhere on the line (Edit Mode / Approval Preview only) */}
                {isEdgeInteractive && (
                  <path
                    data-edge-hit="true"
                    d={pathD}
                    fill="none"
                    stroke="rgba(0, 168, 255, 0.008)"
                    strokeWidth="26"
                    pointerEvents="stroke"
                    style={{ pointerEvents: 'stroke' }}
                    className="cursor-pointer hover:stroke-sky-400/20"
                    onMouseDown={(e) => {
                      if (e.button !== 0) return;
                      e.stopPropagation();
                      handleSelectEdgeAtPoint(edge.id, e);
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelectEdgeAtPoint(edge.id, e);
                    }}
                  />
                )}

                {/* Per-segment interactive drag hit lines (Edit Mode only) */}
                {isEditMode &&
                  onUpdateEdge &&
                  waypoints.slice(0, -1).map((a, segIdx) => {
                    const b = waypoints[segIdx + 1];
                    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
                    if (segLen < 12) return null;
                    const isHoriz = Math.abs(a.y - b.y) < 2;
                    return (
                      <line
                        key={`hit-seg-${segIdx}`}
                        data-edge-hit="true"
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        stroke="rgba(0, 168, 255, 0.008)"
                        strokeWidth="26"
                        pointerEvents="stroke"
                        style={{ pointerEvents: 'stroke' }}
                        className={isHoriz ? 'cursor-ns-resize' : 'cursor-ew-resize'}
                        onMouseDown={(e) =>
                          handleEdgeSegmentMouseDown(e, edge, segIdx, isHoriz, waypoints)
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectEdgeAtPoint(edge.id, e);
                        }}
                      />
                    );
                  })}

                {/* app.diagrams.net Translucent Sky-Blue Waypoint Circles on Segments (Edit Mode only) */}
                {isEditMode &&
                  (isEdgeSelected || isEdgeHovered || isEdgeDragging) &&
                  onUpdateEdge &&
                  waypoints.slice(0, -1).map((a, segIdx) => {
                    const b = waypoints[segIdx + 1];
                    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
                    if (segLen < 24) return null;
                    const isHoriz = Math.abs(a.y - b.y) < 2;
                    const midX = (a.x + b.x) / 2;
                    const midY = (a.y + b.y) / 2;
                    return (
                      <g
                        key={`grip-seg-${segIdx}`}
                        data-edge-hit="true"
                        transform={`translate(${midX}, ${midY})`}
                        className={isHoriz ? 'cursor-ns-resize' : 'cursor-ew-resize'}
                        onMouseDown={(e) =>
                          handleEdgeSegmentMouseDown(e, edge, segIdx, isHoriz, waypoints)
                        }
                      >
                        <title>
                          {isHoriz
                            ? 'คลิกค้างแล้วลากขึ้น-ลง เพื่อดัดแนวเส้น'
                            : 'คลิกค้างแล้วลากซ้าย-ขวา เพื่อดัดแนวเส้น'}
                        </title>
                        <circle
                          r="6.5"
                          fill="#00a8ff"
                          fillOpacity="0.32"
                          stroke="#00a8ff"
                          strokeWidth="1"
                          strokeOpacity="0.65"
                        />
                        <circle r="2.2" fill="#00a8ff" />
                      </g>
                    );
                  })}

                {/* app.diagrams.net Sky-Blue Endpoint Handles at Start & End of Selected/Hovered Line (Edit Mode only) */}
                {isEditMode && onUpdateEdge && (isEdgeSelected || isEdgeHovered) && (
                  <>
                    {/* Start (Source) Endpoint Handle */}
                    <g
                      data-edge-hit="true"
                      transform={`translate(${sourcePortPt.x}, ${sourcePortPt.y})`}
                      className="cursor-crosshair"
                      onMouseDown={(e) =>
                        handleEdgeEndpointMouseDown(
                          e,
                          edge,
                          'source',
                          resolvedSrcHandle,
                          resolvedTgtHandle
                        )
                      }
                    >
                      <title>ลากจุดเริ่มต้นของเส้นเพื่อย้ายจุดเชื่อมต่อ</title>
                      <circle r="7" fill="#00a8ff" fillOpacity="0.25" />
                      <circle
                        r="4.8"
                        fill="#00a8ff"
                        stroke="#ffffff"
                        strokeWidth="1.6"
                      />
                      <circle r="1.6" fill="#ffffff" />
                    </g>

                    {/* End (Target) Endpoint Handle */}
                    <g
                      data-edge-hit="true"
                      transform={`translate(${targetPortPt.x}, ${targetPortPt.y})`}
                      className="cursor-crosshair"
                      onMouseDown={(e) =>
                        handleEdgeEndpointMouseDown(
                          e,
                          edge,
                          'target',
                          resolvedSrcHandle,
                          resolvedTgtHandle
                        )
                      }
                    >
                      <title>ลากปลายลูกศรเพื่อย้ายจุดเชื่อมต่อ</title>
                      <circle r="7" fill="#00a8ff" fillOpacity="0.25" />
                      <circle
                        r="4.8"
                        fill="#00a8ff"
                        stroke="#ffffff"
                        strokeWidth="1.6"
                      />
                      <circle r="1.6" fill="#ffffff" />
                    </g>
                  </>
                )}

                {/* Mid-Path Directional Chevrons along segments for Effortless Direction Reading */}
                {midArrows.map((arrow, idx) => (
                  <g
                    key={idx}
                    transform={`translate(${arrow.x}, ${arrow.y}) rotate(${arrow.angle})`}
                    className="pointer-events-none"
                  >
                    <path
                      d="M -5.5 -4.8 L 5.5 0 L -5.5 4.8 L -2.5 0 z"
                      fill={strokeColor}
                      stroke="#ffffff"
                      strokeWidth="1.2"
                      strokeLinejoin="round"
                    />
                  </g>
                ))}

                {/* Branch Label Badge (Slides strictly along the line in Edit Mode) */}
                {edge.label && (() => {
                  const badgeWidth = estimateEdgeLabelBoxWidth(edge.label, 9.5, 24);
                  const isDraggingThisLabel =
                    isEditMode && draggingEdgeLabel?.edgeId === edge.id && draggingEdgeLabel.hasMoved;
                  return (
                    <g 
                      data-edge-hit="true"
                      data-edge-label="true"
                      transform={`translate(${labelPos.x}, ${labelPos.y})`}
                      className={`pointer-events-auto ${
                        isDraggingThisLabel
                          ? 'cursor-grabbing'
                          : isEditMode && onUpdateEdge
                          ? 'cursor-grab'
                          : 'cursor-pointer'
                      }`}
                      onMouseDown={(e) => {
                        if (!isEdgeInteractive || e.button !== 0) return;
                        e.stopPropagation();
                        handleSelectEdgeAtPoint(edge.id, e);
                        if (isEditMode && onUpdateEdge) {
                          const canvasPos = screenToCanvas(e.clientX, e.clientY);
                          const initProjected = projectPointOntoWaypoints(waypoints, labelPos);
                          setDraggingEdgeLabel({
                            edgeId: edge.id,
                            startCanvasX: canvasPos.x,
                            startCanvasY: canvasPos.y,
                            waypoints: waypoints.map((pt) => ({ x: pt.x, y: pt.y })),
                            latestRatio:
                              typeof edge.labelRatio === 'number'
                                ? edge.labelRatio
                                : initProjected.ratio,
                            hasMoved: false,
                          });
                        }
                      }}
                      onClick={(e) => {
                        if (!isEdgeInteractive) return;
                        e.stopPropagation();
                        if (!draggingEdgeLabel?.hasMoved) {
                          handleSelectEdgeAtPoint(edge.id, e);
                        }
                      }}
                    >
                      <title>
                        {isEditMode
                          ? 'คลิกค้างแล้วลากเพื่อเลื่อนกล่องข้อความไปตามแนวเส้นเชื่อม • คลิกเพื่อแก้ไข'
                          : edge.label}
                      </title>
                      <rect
                        x={-badgeWidth / 2}
                        y="-11"
                        width={badgeWidth}
                        height="22"
                        rx="6"
                        fill="#ffffff"
                        stroke={isEdgeSelected || isDraggingThisLabel ? '#00a8ff' : strokeColor}
                        strokeWidth={isEdgeSelected || isDraggingThisLabel ? '2' : '1.3'}
                        className="shadow-xs"
                      />
                      <text
                        ref={(textEl) => {
                          if (textEl) {
                            try {
                              const exactW = Math.ceil(textEl.getComputedTextLength() + 24);
                              const finalW = Math.max(54, badgeWidth, exactW);
                              const rectEl = textEl.previousElementSibling as SVGRectElement | null;
                              if (rectEl) {
                                rectEl.setAttribute('width', String(finalW));
                                rectEl.setAttribute('x', String(-finalW / 2));
                              }
                            } catch {
                              // Ignore if not yet mounted
                            }
                          }
                        }}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill={strokeColor}
                        fontSize="9.5"
                        fontWeight="700"
                        className="select-none"
                      >
                        {edge.label}
                      </text>
                    </g>
                  );
                })()}

                {/* Approval Mode Static Callout Badge on Newly Drawn / Updated Edges */}
                {isApprovalHighlightedEdge && (() => {
                  const badgeText = isApprovalAddedEdge
                    ? `✨ เส้นเพิ่มใหม่ (${sourceNode.code} ➔ ${targetNode.code})`
                    : `✏️ อัปเดตเส้นเชื่อม (${sourceNode.code} ➔ ${targetNode.code})`;
                  const badgeW = Math.max(145, estimateEdgeLabelBoxWidth(badgeText, 10, 26));
                  const offsetY = edge.label ? -24 : 0;
                  return (
                    <g
                      data-edge-hit="true"
                      transform={`translate(${labelPos.x}, ${labelPos.y + offsetY})`}
                      className="pointer-events-auto cursor-pointer"
                    >
                      <rect
                        x={-badgeW / 2}
                        y="-11"
                        width={badgeW}
                        height="22"
                        rx="7"
                        fill={isApprovalAddedEdge ? '#059669' : '#d97706'}
                        stroke="#ffffff"
                        strokeWidth="1.8"
                      />
                      <text
                        ref={(textEl) => {
                          if (textEl) {
                            try {
                              const exactW = Math.ceil(textEl.getComputedTextLength() + 26);
                              const finalW = Math.max(145, badgeW, exactW);
                              const rectEl = textEl.previousElementSibling as SVGRectElement | null;
                              if (rectEl) {
                                rectEl.setAttribute('width', String(finalW));
                                rectEl.setAttribute('x', String(-finalW / 2));
                              }
                            } catch {
                              // Ignore
                            }
                          }
                        }}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="#ffffff"
                        fontSize="10"
                        fontWeight="800"
                        className="select-none"
                      >
                        {badgeText}
                      </text>
                    </g>
                  );
                })()}
              </g>
            );
          })}

          {/* 3. Live Interactive Connecting / Reconnecting Line */}
          {(connectingState || reconnectingEdgeState) && (
            (() => {
              const fixedNodeId = connectingState
                ? connectingState.sourceId
                : reconnectingEdgeState!.fixedNodeId;
              const fixedHandle = connectingState
                ? connectingState.sourceHandle
                : reconnectingEdgeState!.fixedHandle;
              const cursorX = connectingState
                ? connectingState.cursorX
                : reconnectingEdgeState!.cursorX;
              const cursorY = connectingState
                ? connectingState.cursorY
                : reconnectingEdgeState!.cursorY;

              const fixedNode = nodeMap.get(fixedNodeId);
              if (!fixedNode) return null;
              const p1 = getHandlePoint(fixedNode, fixedHandle);
              const snappedNode = targetHoverHandle ? nodeMap.get(targetHoverHandle.nodeId) : null;
              const p2 =
                snappedNode && targetHoverHandle
                  ? getHandlePoint(snappedNode, targetHoverHandle.handle)
                  : { x: cursorX, y: cursorY };
              const midX = p1.x + (p2.x - p1.x) / 2;
              const dynamicPath = `M ${p1.x} ${p1.y} H ${midX} V ${p2.y} H ${p2.x}`;

              return (
                <g id="live-connecting-preview" className="pointer-events-none">
                  <path
                    d={dynamicPath}
                    fill="none"
                    stroke="#00a8ff"
                    strokeWidth="2.4"
                    strokeDasharray="5 4"
                  />
                  <circle
                    cx={p2.x}
                    cy={p2.y}
                    r="5"
                    fill="#00a8ff"
                    stroke="#ffffff"
                    strokeWidth="1.8"
                  />
                </g>
              );
            })()
          )}

          {/* Selection Marquee Box Rectangle */}
          {selectionBox && (
            <g id="selection-marquee-box" className="pointer-events-none">
              <rect
                x={Math.min(selectionBox.startCanvasX, selectionBox.currentCanvasX)}
                y={Math.min(selectionBox.startCanvasY, selectionBox.currentCanvasY)}
                width={Math.abs(selectionBox.currentCanvasX - selectionBox.startCanvasX)}
                height={Math.abs(selectionBox.currentCanvasY - selectionBox.startCanvasY)}
                fill="rgba(37, 99, 235, 0.14)"
                stroke="#2563eb"
                strokeWidth="1.8"
                strokeDasharray="5 3"
                rx="6"
              />
            </g>
          )}
        </svg>

        {/* ============================================================ */}
        {/* 3. PROCESS NODES (CARDS & DIAMONDS) */}
        {/* ============================================================ */}
        <div className="absolute inset-0 z-20 pointer-events-none">
          {displayNodes.map((node) => {
            const isSelected = selectedNodeIdsSet.has(node.id);
            const isUpstream = upstreamNodeSet.has(node.id);
            const isDownstream = downstreamNodeSet.has(node.id);
            const isWalkthrough = walkthroughActiveNodeId === node.id;
            const isHovered = hoveredNodeId === node.id;
            const isDragging =
              draggingNodeId === node.id || (dragHasMoved && dragGroupInitialPos.has(node.id));

            // Search filter match
            const isSearchMatch = Boolean(searchQuery && filteredNodeSet.has(node.id));
            const isFilteredOut =
              (selectedSwimlane !== 'all' && node.swimlaneId !== selectedSwimlane) ||
              Boolean(searchQuery && !filteredNodeSet.has(node.id));

            // Approval Preview Highlight states for Nodes
            const isApprovalAddedNode = Boolean(
              approvalHighlights?.isActive && approvalHighlights.addedNodeIds.has(node.id)
            );
            const isApprovalModifiedNode = Boolean(
              approvalHighlights?.isActive && approvalHighlights.modifiedNodeIds.has(node.id)
            );
            const isConnectedToHighlightedEdge = Boolean(
              approvalHighlights?.isActive &&
                edges.some(
                  (ed) =>
                    (ed.source === node.id || ed.target === node.id) &&
                    (approvalHighlights.addedEdgeIds.has(ed.id) ||
                      approvalHighlights.modifiedEdgeIds.has(ed.id))
                )
            );
            const isApprovalRelevantNode =
              isApprovalAddedNode || isApprovalModifiedNode || isConnectedToHighlightedEdge;

            // Dim state when focusing on a specific lineage or Approval Spotlight
            const hasSelection = Boolean(selectedNodeId);
            const isPartOfActiveLineage =
              isSelected || isUpstream || isDownstream || isWalkthrough;
            const isDimmedByApproval =
              Boolean(
                approvalHighlights?.isActive &&
                  approvalHighlights.spotlightMode &&
                  !isApprovalRelevantNode &&
                  !isSelected &&
                  !isHovered
              );
            const isDimmed =
              isDimmedByApproval ||
              (!isEditMode &&
                !approvalHighlights?.isActive &&
                (isFilteredOut || (hasSelection && !isPartOfActiveLineage && !isHovered)));

            const lane = displaySwimlanes.find((l) => l.id === node.swimlaneId);
            const rawMinHeight = rawNodeMap.get(node.id)?.height || 72;

            return (
              <div
                key={node.id}
                id={`node-${node.id}`}
                data-node-id={node.id}
                data-node-width={node.width}
                data-node-card="true"
                ref={(el) => {
                  if (el) {
                    nodeCardRefs.current.set(node.id, el);
                  } else {
                    nodeCardRefs.current.delete(node.id);
                  }
                }}
                onMouseDown={(e) => handleNodeMouseDown(e, node)}
                onClick={(e) => {
                  e.stopPropagation();
                  if ((e.ctrlKey || e.metaKey) || canvasTool === 'pan') return;
                  if (suppressNextNodeClickRef.current) {
                    suppressNextNodeClickRef.current = false;
                    return;
                  }
                  if (allowNodeDrag) {
                    // Selection & multi-node drag are managed directly in mouseDown/mouseUp
                    return;
                  }
                  if (selectedNodeId === node.id) {
                    onSelectNode(null);
                  } else {
                    onSelectNode(node.id);
                  }
                  if (onSelectEdge) onSelectEdge(null);
                }}
                onDoubleClick={(e) => {
                  if (isEditMode && onDoubleSelectNode) {
                    e.stopPropagation();
                    onDoubleSelectNode(node);
                  }
                }}
                onMouseEnter={() => setHoveredNodeId(node.id)}
                onMouseLeave={() => setHoveredNodeId(null)}
                className={`absolute pointer-events-auto select-none transition-all duration-150 box-border rounded-xl border-2 shadow-xs p-2.5 flex flex-col justify-between group/node ${
                  isDragging
                    ? 'cursor-grabbing opacity-90 z-40 shadow-xl ring-2 ring-amber-500'
                    : allowNodeDrag
                    ? 'cursor-grab hover:shadow-lg'
                    : 'cursor-pointer'
                } ${
                  isDimmed ? 'opacity-30 grayscale-[30%]' : 'opacity-100'
                } ${
                  isApprovalAddedNode
                    ? 'ring-4 ring-emerald-400/70 border-emerald-600 bg-emerald-50/90 z-30 shadow-xl'
                    : isApprovalModifiedNode
                    ? 'ring-4 ring-amber-400/70 border-amber-500 bg-amber-50/90 z-30 shadow-xl'
                    : isConnectedToHighlightedEdge
                    ? 'ring-2 ring-emerald-400/50 border-emerald-500 bg-white z-25 shadow-md'
                    : isSelected
                    ? 'ring-4 ring-blue-500/30 border-blue-600 bg-blue-50/90 z-30 shadow-lg'
                    : isWalkthrough
                    ? 'ring-4 ring-blue-500 shadow-2xl z-30 bg-white border-blue-600'
                    : isSearchMatch
                    ? 'bg-amber-50/90 border-amber-500 ring-2 ring-amber-300 z-20'
                    : isUpstream
                    ? 'bg-sky-50/90 border-sky-500 ring-2 ring-sky-200 z-20'
                    : isDownstream
                    ? 'bg-emerald-50/90 border-emerald-500 ring-2 ring-emerald-200 z-20'
                    : node.type === 'decision'
                    ? 'bg-amber-50/40 border-amber-400 hover:border-amber-500 hover:shadow-md z-20'
                    : node.type === 'start'
                    ? 'bg-blue-50/40 border-blue-500 hover:border-blue-600 hover:shadow-md z-20'
                    : node.type === 'end'
                    ? 'bg-rose-50/40 border-rose-300 hover:border-rose-400 hover:shadow-md z-20'
                    : node.type === 'handoff'
                    ? 'bg-blue-600 text-white border-blue-700 hover:bg-blue-700 hover:shadow-md z-20'
                    : 'bg-white border-slate-200 hover:border-blue-400 hover:shadow-md z-20'
                }`}
                style={{
                  left: `${node.x}px`,
                  top: `${node.y}px`,
                  width: `${node.width}px`,
                  minHeight: `${rawMinHeight}px`,
                  height: 'auto',
                  borderLeftWidth: node.type === 'process' ? '4px' : undefined,
                  borderLeftColor: node.type === 'process' ? (lane?.color || '#3b82f6') : undefined,
                }}
              >
                {/* Node Integrated Header (Code Pill + SLA + Status) */}
                <div className="flex items-center justify-between gap-1 w-full shrink-0">
                  <div className="flex items-center gap-1 min-w-0">
                    <span
                      className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border shadow-2xs shrink-0 ${
                        node.type === 'handoff'
                          ? 'bg-blue-500 text-white border-blue-400'
                          : node.type === 'decision'
                          ? 'bg-amber-100 text-amber-900 border-amber-300'
                          : node.type === 'end'
                          ? 'bg-rose-100 text-rose-800 border-rose-200'
                          : 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {node.code}
                    </span>
                    {node.sla && (
                      <span className="flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300 shrink-0">
                        <Clock className="w-2.5 h-2.5 shrink-0" />
                        {node.sla}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {isApprovalAddedNode && (
                      <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-emerald-600 text-white shadow-2xs">
                        ✨ กล่องใหม่
                      </span>
                    )}
                    {isApprovalModifiedNode && !isApprovalAddedNode && (
                      <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 shadow-2xs">
                        ✏️ แก้ไข
                      </span>
                    )}
                    {isSelected && (
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-blue-600 text-white shadow-2xs">
                        Selected
                      </span>
                    )}
                    {isUpstream && !isSelected && (
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 border border-sky-300">
                        Up
                      </span>
                    )}
                    {isDownstream && !isSelected && (
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300">
                        Down
                      </span>
                    )}
                    {node.needsVerification && (
                      <span
                        className="text-[9px] font-bold px-1 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300"
                        title="ต้องการการยืนยัน"
                      >
                        [Verify]
                      </span>
                    )}
                  </div>
                </div>

                {/* ======================================================= */}
                {/* NODE BODY RENDERING ACCORDING TO TYPE */}
                {/* ======================================================= */}

                {/* 1. DECISION NODE */}
                {node.type === 'decision' ? (
                  <div className="flex flex-col justify-between flex-1 gap-1.5 my-auto">
                    <div className="flex items-start gap-1.5">
                      <div className="mt-0.5 w-4 h-4 rounded bg-amber-100 border border-amber-400 rotate-45 flex items-center justify-center shrink-0">
                        <div className="-rotate-45 text-[9px] font-bold text-amber-800">?</div>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[11.5px] font-bold text-slate-800 leading-snug break-words">
                          {node.title}
                        </div>
                      </div>
                    </div>

                    <div className="pt-1.5 mt-auto border-t border-amber-200/70 flex items-center justify-between text-[9px] font-semibold text-slate-600 shrink-0">
                      <span className="text-emerald-700 font-bold">✓ ใช่ / ตกลง</span>
                      <span className="text-rose-700 font-bold">✕ ไม่ใช่ / Loss</span>
                    </div>
                  </div>
                ) : node.type === 'start' ? (
                  /* 2. START NODE */
                  <div className="flex items-center gap-2 my-auto py-1">
                    <div className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0 text-[10px] shadow-2xs font-bold">
                      ▶
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[11.5px] font-bold text-slate-800 leading-snug break-words">
                        {node.title}
                      </div>
                      <div className="text-[9.5px] text-blue-700 font-semibold mt-0.5">
                        จุดเริ่มต้น (Start)
                      </div>
                    </div>
                  </div>
                ) : node.type === 'end' ? (
                  /* 3. END / TERMINAL NODE */
                  <div className="flex items-center gap-2 my-auto py-1">
                    <div className="w-4 h-4 rounded-full bg-rose-100 border border-rose-400 flex items-center justify-center shrink-0 text-rose-700 text-[9px] font-bold">
                      ⏹
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[11px] font-bold text-slate-800 leading-snug break-words">
                        {node.title}
                      </div>
                      <div className="text-[9px] text-rose-700 font-semibold mt-0.5">
                        สิ้นสุดกระบวนการ / Loss
                      </div>
                    </div>
                  </div>
                ) : node.type === 'handoff' ? (
                  /* 4. SECTION HANDOFF NODE */
                  <div className="flex flex-col justify-between flex-1 gap-2 my-1">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-lg bg-white text-blue-600 flex items-center justify-center shrink-0 font-bold shadow-2xs">
                        <ArrowRight className="w-3.5 h-3.5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[12px] font-bold text-white leading-snug break-words">
                          {node.title}
                        </div>
                      </div>
                    </div>
                    {node.crossSectionLink && onNavigateSection && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isEditMode) {
                            onSelectNode(node.id);
                            return;
                          }
                          const modeTargetSec = toModeSectionId(
                            node.crossSectionLink!.targetSection,
                            getFlowModeFromSectionId(currentSectionId)
                          );
                          onNavigateSection(modeTargetSec, node.crossSectionLink!.targetNodeId);
                        }}
                        className={`mt-1 w-full py-1.5 px-2 rounded-lg bg-white/20 text-white text-[10px] font-bold flex items-center justify-center gap-1.5 transition-colors shadow-2xs border border-white/30 ${
                          isEditMode
                            ? 'cursor-grab pointer-events-none'
                            : 'hover:bg-white hover:text-blue-700 cursor-pointer'
                        }`}
                        title={
                          isEditMode
                            ? 'ลากเพื่อย้ายกล่องเชื่อมต่อนี้'
                            : 'คลิกเพื่อสลับไปยัง Section'
                        }
                      >
                        <span className="truncate">{node.crossSectionLink.label}</span>
                        <ArrowRight className="w-3 h-3 shrink-0" />
                      </button>
                    )}
                  </div>
                ) : (
                  /* 5. STANDARD PROCESS NODE */
                  <div className="my-auto flex flex-col gap-1.5 py-0.5">
                    <div className="text-[11.5px] font-bold text-slate-800 leading-snug break-words">
                      {node.title}
                    </div>

                    {node.crossSectionLink && onNavigateSection && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isEditMode) {
                            onSelectNode(node.id);
                            return;
                          }
                          const modeTargetSec = toModeSectionId(
                            node.crossSectionLink!.targetSection,
                            getFlowModeFromSectionId(currentSectionId)
                          );
                          onNavigateSection(modeTargetSec, node.crossSectionLink!.targetNodeId);
                        }}
                        className={`mt-1 py-1 px-2 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[9.5px] font-bold flex items-center gap-1 transition-colors ${
                          isEditMode
                            ? 'cursor-grab pointer-events-none'
                            : 'hover:bg-blue-100 cursor-pointer'
                        }`}
                        title={
                          isEditMode
                            ? 'ลากเพื่อย้ายกล่องนี้'
                            : 'คลิกเพื่อกระโดดไปยัง Section ที่เชื่อมโยง'
                        }
                      >
                        <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate">{node.crossSectionLink.label}</span>
                      </button>
                    )}

                    {node.tools && node.tools.length > 0 && !node.crossSectionLink && (
                      <div className="mt-1 flex items-center flex-wrap gap-1">
                        {node.tools.map((t, idx) => (
                          <span
                            key={idx}
                            className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200 break-words"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* ======================================================= */}
                {/* 4. CONNECTION HANDLES (3 PORTS PER SIDE — EDIT MODE ONLY) */}
                {/* ======================================================= */}
                {isEditMode && (
                  <>
                    {(
                      [
                        // Top Side (22%, 50%, 78%)
                        { handle: 'top-left' as HandlePosition, posClass: '-top-1.5 left-[22%] -translate-x-1/2', isCenter: false, label: 'บน-ซ้าย (Top-Left)' },
                        { handle: 'top' as HandlePosition, posClass: '-top-1.5 left-1/2 -translate-x-1/2', isCenter: true, label: 'บน-กลาง (Top)' },
                        { handle: 'top-right' as HandlePosition, posClass: '-top-1.5 left-[78%] -translate-x-1/2', isCenter: false, label: 'บน-ขวา (Top-Right)' },

                        // Right Side (22%, 50%, 78%)
                        { handle: 'right-top' as HandlePosition, posClass: 'top-[22%] -right-1.5 -translate-y-1/2', isCenter: false, label: 'ขวา-บน (Right-Top)' },
                        { handle: 'right' as HandlePosition, posClass: 'top-1/2 -right-1.5 -translate-y-1/2', isCenter: true, label: 'ขวา-กลาง (Right)' },
                        { handle: 'right-bottom' as HandlePosition, posClass: 'top-[78%] -right-1.5 -translate-y-1/2', isCenter: false, label: 'ขวา-ล่าง (Right-Bottom)' },

                        // Bottom Side (22%, 50%, 78%)
                        { handle: 'bottom-left' as HandlePosition, posClass: '-bottom-1.5 left-[22%] -translate-x-1/2', isCenter: false, label: 'ล่าง-ซ้าย (Bottom-Left)' },
                        { handle: 'bottom' as HandlePosition, posClass: '-bottom-1.5 left-1/2 -translate-x-1/2', isCenter: true, label: 'ล่าง-กลาง (Bottom)' },
                        { handle: 'bottom-right' as HandlePosition, posClass: '-bottom-1.5 left-[78%] -translate-x-1/2', isCenter: false, label: 'ล่าง-ขวา (Bottom-Right)' },

                        // Left Side (22%, 50%, 78%)
                        { handle: 'left-top' as HandlePosition, posClass: 'top-[22%] -left-1.5 -translate-y-1/2', isCenter: false, label: 'ซ้าย-บน (Left-Top)' },
                        { handle: 'left' as HandlePosition, posClass: 'top-1/2 -left-1.5 -translate-y-1/2', isCenter: true, label: 'ซ้าย-กลาง (Left)' },
                        { handle: 'left-bottom' as HandlePosition, posClass: 'top-[78%] -left-1.5 -translate-y-1/2', isCenter: false, label: 'ซ้าย-ล่าง (Left-Bottom)' },
                      ] as const
                    ).map(({ handle, posClass, label }) => {
                      const isTargetHover =
                        targetHoverHandle?.nodeId === node.id && targetHoverHandle?.handle === handle;
                      return (
                        <div
                          key={handle}
                          data-handle="true"
                          onMouseDown={(e) => handleHandleMouseDown(e, node.id, handle)}
                          onMouseEnter={() => setTargetHoverHandle({ nodeId: node.id, handle })}
                          onMouseLeave={() => setTargetHoverHandle(null)}
                          className={`absolute ${posClass} w-4 h-4 rounded-full flex items-center justify-center cursor-crosshair z-30 transition-transform ${
                            isTargetHover
                              ? 'scale-125 bg-sky-500/25 ring-2 ring-[#00a8ff]'
                              : 'hover:scale-125 hover:bg-sky-500/15'
                          }`}
                          title={`จุดเชื่อมต่อ ${label} (ลากเส้นออก หรือวางปลายลูกศรที่นี่)`}
                        >
                          {isTargetHover ? (
                            <span className="w-2.5 h-2.5 rounded-full bg-[#00a8ff] border border-white shadow-xs" />
                          ) : (
                            <svg width="8" height="8" viewBox="0 0 8 8" className="text-[#00a8ff] opacity-85 hover:opacity-100">
                              <path
                                d="M 1.5 1.5 L 6.5 6.5 M 6.5 1.5 L 1.5 6.5"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                strokeLinecap="round"
                              />
                            </svg>
                          )}
                        </div>
                      );
                    })}
                  </>
                )}

                {/* 5. NODE BOX CORNER RESIZE HANDLE (EDIT MODE ONLY) */}
                {isEditMode && onUpdateNodeDimensions && (
                  <div
                    data-node-resize="true"
                    onMouseDown={(e) => handleNodeResizeMouseDown(e, node)}
                    className={`absolute bottom-0.5 right-0.5 w-4 h-4 rounded-br-lg flex items-end justify-end p-0.5 cursor-nwse-resize z-30 transition-opacity ${
                      isSelected || isHovered || isEditMode || resizingNodeState?.nodeId === node.id
                        ? 'opacity-90 hover:opacity-100'
                        : 'opacity-0 group-hover/node:opacity-80'
                    }`}
                    title="ลากเพื่อขยายหรือปรับขนาดกล่อง (กว้าง x สูง)"
                  >
                    <svg width="10" height="10" viewBox="0 0 10 10" className="text-slate-400 hover:text-blue-600">
                      <path
                        d="M 9 2 L 2 9 M 9 6 L 6 9"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                      />
                    </svg>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* ============================================================ */}
        {/* 4. FLOATING app.diagrams.net STYLE LINE TOOLBAR (EDIT MODE ONLY) */}
        {/* ============================================================ */}
        {isEditMode &&
          selectedEdgeId &&
          !approvalHighlights?.isActive &&
          onUpdateEdge &&
          (() => {
            const activeEdge = edges.find((e) => e.id === selectedEdgeId);
            if (!activeEdge) return null;
            const sNode = nodeMap.get(activeEdge.source);
            const tNode = nodeMap.get(activeEdge.target);
            if (!sNode || !tNode) return null;
            const lPos = calculateEdgeLabelPos(sNode, tNode, activeEdge, edges, nodeMap);
            const useClickedAnchor =
              selectedEdgeAnchor &&
              selectedEdgeAnchor.edgeId === activeEdge.id &&
              !draggingEdgeSegment;
            const anchorX = useClickedAnchor ? selectedEdgeAnchor.x : lPos.x;
            const anchorY = useClickedAnchor ? selectedEdgeAnchor.y : lPos.y;
            const clampedLeft = Math.max(210, Math.min(canvasWidth - 210, anchorX));
            const clampedTop = Math.max(42, anchorY - 46);

            const currentEdgeColor =
              activeEdge.color ||
              (activeEdge.type === 'loopback'
                ? '#d97706'
                : activeEdge.type === 'branch-yes'
                ? '#059669'
                : activeEdge.type === 'branch-no'
                ? '#e11d48'
                : activeEdge.type === 'handoff'
                ? '#2563eb'
                : '#475569');
            const currentArrowType = activeEdge.arrowType || 'end';
            const currentLineStyle =
              activeEdge.style || (activeEdge.type === 'loopback' ? 'dashed' : 'solid');

            return (
              <div
                data-edge-hit="true"
                onMouseDown={(e) => {
                  e.stopPropagation();
                  if (e.button !== 0) return;
                  const target = e.target as HTMLElement;
                  if (target.closest('button') || target.closest('input')) return;
                  const canvasPos = screenToCanvas(e.clientX, e.clientY);
                  setDraggingToolbar({
                    edgeId: activeEdge.id,
                    startCanvasX: canvasPos.x,
                    startCanvasY: canvasPos.y,
                    initialAnchorX: clampedLeft,
                    initialAnchorY: clampedTop + 46,
                  });
                }}
                onClick={(e) => e.stopPropagation()}
                className={`absolute z-50 -translate-x-1/2 -translate-y-1/2 flex items-center gap-2 px-3 py-2 rounded-2xl bg-white text-slate-800 border-2 border-[#00a8ff]/40 shadow-2xl pointer-events-auto select-none ${
                  draggingToolbar ? 'cursor-grabbing ring-2 ring-[#00a8ff]' : 'cursor-grab'
                }`}
                style={{
                  left: `${clampedLeft}px`,
                  top: `${clampedTop}px`,
                }}
                title="ลากแถบเครื่องมือนี้เพื่อย้ายตำแหน่งได้"
              >
                {/* Drag Grip Indicator */}
                <div
                  className="flex items-center justify-center text-slate-400 hover:text-[#00a8ff] pr-1 cursor-grab active:cursor-grabbing"
                  title="คลิกค้างแล้วลากเพื่อย้ายกล่องเครื่องมือนี้"
                >
                  <Move className="w-3.5 h-3.5" />
                </div>

                {/* 1. COLOR SWATCHES (1-Click Line Color) */}
                <div className="flex items-center gap-1.5 pr-2.5 border-r border-slate-200" title="เลือกสีเส้นเชื่อม">
                  <span className="text-[10px] font-extrabold text-slate-500 mr-0.5">สี</span>
                  {EDGE_COLOR_PRESETS.map((preset) => {
                    const isSelectedColor =
                      currentEdgeColor.toLowerCase() === preset.color.toLowerCase();
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          onUpdateEdge(
                            activeEdge.id,
                            {
                              color: preset.color,
                              type: preset.type,
                            },
                            true
                          );
                        }}
                        className={`w-5 h-5 rounded-full flex items-center justify-center transition-transform cursor-pointer ${
                          isSelectedColor
                            ? 'scale-115 ring-2 ring-offset-1 ring-[#00a8ff]'
                            : 'hover:scale-110 opacity-85 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: preset.color }}
                        title={`สีเส้น: ${preset.label}`}
                      >
                        {isSelectedColor && (
                          <span className="w-1.5 h-1.5 rounded-full bg-white" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* 2. ARROW STYLE & DIRECTION (diagrams.net Arrow Selector) */}
                <div className="flex items-center gap-0.5 pr-2 border-r border-slate-200">
                  <span className="text-[10px] font-extrabold text-slate-500 mr-1">ลูกศร</span>
                  {/* Single Forward Arrow (A -> B) */}
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateEdge(activeEdge.id, { arrowType: 'end' }, true)
                    }
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      currentArrowType === 'end'
                        ? 'bg-sky-50 text-[#00a8ff] ring-1 ring-[#00a8ff]/40'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                    title="ลูกศรชี้ไปข้างหน้า (หัวเดียว)"
                  >
                    <svg width="18" height="12" viewBox="0 0 18 12" fill="none">
                      <line x1="2" y1="6" x2="14" y2="6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                      <path d="M 11 2.5 L 16 6 L 11 9.5 Z" fill="currentColor" />
                    </svg>
                  </button>

                  {/* Flip / Reverse Arrow Direction (Swap Source & Target) */}
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateEdge(
                        activeEdge.id,
                        {
                          source: activeEdge.target,
                          target: activeEdge.source,
                          sourceHandle: activeEdge.targetHandle,
                          targetHandle: activeEdge.sourceHandle,
                          arrowType: 'end',
                          waypoints: activeEdge.waypoints
                            ? [...activeEdge.waypoints].reverse()
                            : undefined,
                        },
                        true
                      );
                    }}
                    className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                    title="สลับทิศหัวลูกศรย้อนกลับ (Swap Direction)"
                  >
                    <svg width="18" height="12" viewBox="0 0 18 12" fill="none">
                      <line x1="4" y1="6" x2="16" y2="6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                      <path d="M 7 2.5 L 2 6 L 7 9.5 Z" fill="currentColor" />
                    </svg>
                  </button>

                  {/* Bidirectional Arrow (<->) */}
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateEdge(activeEdge.id, { arrowType: 'both' }, true)
                    }
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      currentArrowType === 'both'
                        ? 'bg-sky-50 text-[#00a8ff] ring-1 ring-[#00a8ff]/40'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                    title="ลูกศรสองหัว (ไป-กลับ)"
                  >
                    <svg width="18" height="12" viewBox="0 0 18 12" fill="none">
                      <line x1="4" y1="6" x2="14" y2="6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                      <path d="M 6 2.5 L 1.5 6 L 6 9.5 Z" fill="currentColor" />
                      <path d="M 12 2.5 L 16.5 6 L 12 9.5 Z" fill="currentColor" />
                    </svg>
                  </button>

                  {/* No Arrowhead (Plain Line) */}
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateEdge(activeEdge.id, { arrowType: 'none' }, true)
                    }
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      currentArrowType === 'none'
                        ? 'bg-sky-50 text-[#00a8ff] ring-1 ring-[#00a8ff]/40'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                    title="เส้นเชื่อมไม่มีหัวลูกศร"
                  >
                    <svg width="18" height="12" viewBox="0 0 18 12" fill="none">
                      <line x1="2" y1="6" x2="16" y2="6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                    </svg>
                  </button>
                </div>

                {/* 3. LINE PATTERN (Solid / Dashed / Dotted) */}
                <div className="flex items-center gap-0.5 pr-2 border-r border-slate-200">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateEdge(activeEdge.id, { style: 'solid' }, true)
                    }
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      currentLineStyle === 'solid'
                        ? 'bg-sky-50 text-[#00a8ff] ring-1 ring-[#00a8ff]/40'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                    title="เส้นทึบ (Solid)"
                  >
                    <svg width="16" height="12" viewBox="0 0 16 12">
                      <line x1="1" y1="6" x2="15" y2="6" stroke="currentColor" strokeWidth="2" />
                    </svg>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateEdge(activeEdge.id, { style: 'dashed' }, true)
                    }
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      currentLineStyle === 'dashed'
                        ? 'bg-sky-50 text-[#00a8ff] ring-1 ring-[#00a8ff]/40'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                    title="เส้นประ (Dashed)"
                  >
                    <svg width="16" height="12" viewBox="0 0 16 12">
                      <line
                        x1="1"
                        y1="6"
                        x2="15"
                        y2="6"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeDasharray="4 2.5"
                      />
                    </svg>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateEdge(activeEdge.id, { style: 'dotted' }, true)
                    }
                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                      currentLineStyle === 'dotted'
                        ? 'bg-sky-50 text-[#00a8ff] ring-1 ring-[#00a8ff]/40'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                    title="เส้นจุด (Dotted)"
                  >
                    <svg width="16" height="12" viewBox="0 0 16 12">
                      <line
                        x1="2"
                        y1="6"
                        x2="14"
                        y2="6"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeDasharray="1.5 3.5"
                        strokeLinecap="round"
                      />
                    </svg>
                  </button>
                </div>

                {/* 4. QUICK INLINE LABEL INPUT */}
                <input
                  ref={inlineLabelInputRef}
                  type="text"
                  value={inlineEdgeLabel}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={(e) => e.stopPropagation()}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.currentTarget.blur();
                    }
                  }}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setInlineEdgeLabel(nextVal);
                    onUpdateEdge(
                      activeEdge.id,
                      { label: nextVal || undefined },
                      false
                    );
                    if (inlineLabelTimerRef.current) {
                      clearTimeout(inlineLabelTimerRef.current);
                    }
                    inlineLabelTimerRef.current = setTimeout(() => {
                      inlineLabelTimerRef.current = null;
                      onUpdateEdge(
                        activeEdge.id,
                        { label: nextVal.trim() || undefined },
                        true
                      );
                    }, 450);
                  }}
                  onBlur={(e) => {
                    if (inlineLabelTimerRef.current) {
                      clearTimeout(inlineLabelTimerRef.current);
                      inlineLabelTimerRef.current = null;
                    }
                    const finalVal = e.target.value.trim();
                    setInlineEdgeLabel(finalVal);
                    onUpdateEdge(
                      activeEdge.id,
                      { label: finalVal || undefined },
                      true
                    );
                  }}
                  placeholder="ข้อความบนเส้น..."
                  className="w-28 px-2 py-1 text-[11px] font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#00a8ff] select-text"
                  title="พิมพ์ข้อความกำกับบนเส้นได้ทันที"
                />

                {/* 5. RESET BEND / LABEL POSITION & DELETE BUTTONS */}
                {((activeEdge.waypoints && activeEdge.waypoints.length > 0) ||
                  activeEdge.labelRatio !== undefined ||
                  activeEdge.labelOffset) && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateEdge(
                        activeEdge.id,
                        {
                          waypoints: undefined,
                          routeType: undefined,
                          labelRatio: undefined,
                          labelOffset: undefined,
                        },
                        true
                      )
                    }
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors cursor-pointer"
                    title="รีเซ็ตมุมหักเลี้ยวและตำแหน่งกล่องข้อความบนเส้น"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}

                {onDeleteEdge && (
                  <button
                    type="button"
                    onClick={() => onDeleteEdge(activeEdge.id)}
                    className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer"
                    title="ลบเส้นเชื่อมนี้ (ปุ่ม Delete)"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })()}
      </div>

      {/* ============================================================ */}
      {/* TEAM SWIMLANE ADD / EDIT DETAILS MODAL */}
      {/* ============================================================ */}
      {teamEditorState && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-4 select-none animate-in fade-in duration-150"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={() => setTeamEditorState(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden text-slate-900 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-8 h-8 rounded-xl flex items-center justify-center text-white shadow-xs"
                  style={{ backgroundColor: teamEditorState.color || '#2563eb' }}
                >
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold leading-tight">
                    {teamEditorState.mode === 'edit'
                      ? 'แก้ไขรายละเอียดแถบทีม (Edit Team Swimlane)'
                      : 'เพิ่มแถบทีมใหม่ (Add Team Swimlane)'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    กำหนดชื่อทีม รายละเอียดหน้าที่ และสีประจำแถบทีม
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTeamEditorState(null)}
                className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTeamModal} className="p-5 space-y-4 text-xs">
              {/* 1. Team Name */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  ชื่อแถบทีม / แผนก (Team Name) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={teamEditorState.name}
                  onChange={(e) =>
                    setTeamEditorState((prev) => (prev ? { ...prev, name: e.target.value } : null))
                  }
                  placeholder="เช่น Customer / Lead Source, CS Team, ทีมวิศวกร"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-bold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* 2. Role / Subtitle shown under Team Name */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  รายละเอียด / บทบาทหน้าที่ (แสดงใต้ชื่อทีมบนแถบ)
                </label>
                <input
                  type="text"
                  value={teamEditorState.role}
                  onChange={(e) =>
                    setTeamEditorState((prev) =>
                      prev
                        ? { ...prev, role: e.target.value, description: e.target.value }
                        : null
                    )
                  }
                  placeholder="เช่น ผู้สนใจติดตั้งระบบโซลาร์เซลล์ / ผู้ให้ข้อมูล"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-medium text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* 3. Insert Position (When adding a new team) */}
              {teamEditorState.mode === 'add' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    ตำแหน่งที่ต้องการแทรกแถบทีม
                  </label>
                  <select
                    value={teamEditorState.insertAfterLaneId || ''}
                    onChange={(e) =>
                      setTeamEditorState((prev) =>
                        prev ? { ...prev, insertAfterLaneId: e.target.value } : null
                      )
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {displaySwimlanes.map((l, idx) => (
                      <option key={l.id} value={l.id}>
                        แทรกต่อจากแถบที่ {idx + 1}: {l.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* 4. Team Color Swatches */}
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">
                  สีประจำแถบทีม (Team Color)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {SWIMLANE_COLOR_THEMES.map((theme) => {
                    const isSelectedColor =
                      teamEditorState.color.toLowerCase() === theme.color.toLowerCase();
                    return (
                      <button
                        key={theme.label}
                        type="button"
                        onClick={() =>
                          setTeamEditorState((prev) =>
                            prev ? { ...prev, color: theme.color } : null
                          )
                        }
                        className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform cursor-pointer ${
                          isSelectedColor
                            ? 'scale-110 ring-2 ring-offset-2 ring-slate-900 shadow-xs'
                            : 'hover:scale-105 opacity-85 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: theme.color }}
                        title={theme.label}
                      >
                        {isSelectedColor && <Check className="w-3.5 h-3.5 text-white" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 5. Reorder & Quick Actions when Editing */}
              {teamEditorState.mode === 'edit' && teamEditorState.targetLaneId && (
                <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={
                        displaySwimlanes.findIndex((s) => s.id === teamEditorState.targetLaneId) <= 0
                      }
                      onClick={() => handleMoveTeamOrder(teamEditorState.targetLaneId!, 'up')}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                      <span>เลื่อนแถบขึ้น</span>
                    </button>
                    <button
                      type="button"
                      disabled={
                        displaySwimlanes.findIndex((s) => s.id === teamEditorState.targetLaneId) >=
                        displaySwimlanes.length - 1
                      }
                      onClick={() => handleMoveTeamOrder(teamEditorState.targetLaneId!, 'down')}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                      <span>เลื่อนแถบลง</span>
                    </button>
                  </div>

                  {displaySwimlanes.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteTeamLane(teamEditorState.targetLaneId!)}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>ลบแถบทีม</span>
                    </button>
                  )}
                </div>
              )}

              {/* Submit / Cancel Footer */}
              <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
                {teamEditorState.mode === 'edit' ? (
                  <button
                    type="button"
                    onClick={(e) => handleOpenAddTeam(e, teamEditorState.targetLaneId)}
                    className="px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>เพิ่มแถบทีมใหม่ต่อท้าย</span>
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTeamEditorState(null)}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-xs cursor-pointer"
                  >
                    {teamEditorState.mode === 'edit' ? 'บันทึกการแก้ไข' : '+ เพิ่มแถบทีม'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
