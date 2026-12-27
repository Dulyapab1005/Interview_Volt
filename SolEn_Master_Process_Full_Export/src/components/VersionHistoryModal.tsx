import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  History,
  X,
  RotateCcw,
  CheckCircle2,
  Clock,
  User,
  ArrowRight,
  Layers,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
  GitCommit,
  Sparkles,
  Calendar,
  AlertCircle,
  Search,
  Filter,
  Check,
  Plus,
  Trash2,
  Edit3,
  Edit2,
  Save,
  Sliders,
  ArrowUpRight,
  Eye,
  Compass,
  HelpCircle,
  Maximize2,
  Minimize2,
  ChevronDown,
  ChevronUp,
  Info,
  ExternalLink,
  Tag,
  Zap,
  Move,
  Hand,
} from 'lucide-react';
import {
  FlowVersionSnapshot,
  SectionId,
  SectionMeta,
  ProcessNode,
  ProcessEdge,
  Swimlane,
  FlowChangeItem,
  HandlePosition,
  ApprovalCanvasHighlights,
} from '../types';
import {
  loadFlowVersionHistory,
  updateFlowVersionSnapshotLabel,
  deleteFlowVersionSnapshot,
  resetSectionVersionHistoryToBaseline,
  setFlowVersionMasterBaseline,
  syncSectionVersionHistoryWithRemote,
  hasStoredVersionHistory,
} from '../utils/storage';
import {
  fetchSectionVersionsFromFirestore,
  syncVersionListToFirestore,
} from '../utils/firestoreVersions';
import { findSectionMetaById } from '../data/processData';
import { computeFlowChangesDiff } from '../utils/approvalDiff';
import { useAuth } from '../context/AuthContext';
import { FlowCanvas } from './FlowCanvas';

interface VersionHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  sectionId: SectionId;
  currentNodes: ProcessNode[];
  currentEdges: ProcessEdge[];
  currentSwimlanes: Swimlane[];
  onRestoreVersion: (snapshot: FlowVersionSnapshot) => void;
  canRestore: boolean;
}

interface NodeFieldDiff {
  field: string;
  before: string;
  after: string;
}

function getNodeFieldDiffs(prev?: ProcessNode, curr?: ProcessNode): NodeFieldDiff[] {
  if (!prev || !curr) return [];
  const diffs: NodeFieldDiff[] = [];

  if (prev.title !== curr.title) {
    diffs.push({ field: 'ชื่อขั้นตอน (Title)', before: prev.title, after: curr.title });
  }
  if ((prev.sla || '') !== (curr.sla || '')) {
    diffs.push({ field: 'ระยะเวลา (SLA)', before: prev.sla || 'ไม่ระบุ', after: curr.sla || 'ไม่ระบุ' });
  }
  if (prev.type !== curr.type) {
    diffs.push({ field: 'ประเภทโหนด (Type)', before: prev.type.toUpperCase(), after: curr.type.toUpperCase() });
  }
  if (prev.swimlaneId !== curr.swimlaneId) {
    diffs.push({ field: 'แถบทีม (Swimlane)', before: prev.swimlaneId, after: curr.swimlaneId });
  }
  if ((prev.description || '') !== (curr.description || '')) {
    diffs.push({ field: 'คำอธิบาย (Description)', before: prev.description || '-', after: curr.description || '-' });
  }
  if (JSON.stringify(prev.inputs || []) !== JSON.stringify(curr.inputs || [])) {
    diffs.push({
      field: 'ข้อมูลนำเข้า (Inputs)',
      before: prev.inputs?.join(', ') || '-',
      after: curr.inputs?.join(', ') || '-',
    });
  }
  if (JSON.stringify(prev.outputs || []) !== JSON.stringify(curr.outputs || [])) {
    diffs.push({
      field: 'ผลลัพธ์ (Outputs)',
      before: prev.outputs?.join(', ') || '-',
      after: curr.outputs?.join(', ') || '-',
    });
  }
  if (JSON.stringify(prev.tools || []) !== JSON.stringify(curr.tools || [])) {
    diffs.push({
      field: 'เครื่องมือ (Tools)',
      before: prev.tools?.join(', ') || '-',
      after: curr.tools?.join(', ') || '-',
    });
  }
  if (JSON.stringify(prev.businessRules || []) !== JSON.stringify(curr.businessRules || [])) {
    diffs.push({
      field: 'เงื่อนไขธุรกิจ (Rules)',
      before: prev.businessRules?.join('; ') || '-',
      after: curr.businessRules?.join('; ') || '-',
    });
  }

  return diffs;
}

export const VersionHistoryModal: React.FC<VersionHistoryModalProps> = ({
  isOpen,
  onClose,
  sectionId,
  currentNodes,
  currentEdges,
  currentSwimlanes,
  onRestoreVersion,
  canRestore,
}) => {
  const { user, isAdmin, submitApprovalRequest, approvalRequests } = useAuth();

  const [historyList, setHistoryList] = useState<FlowVersionSnapshot[]>([]);
  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string | null>(null);
  const [isSyncingHistory, setIsSyncingHistory] = useState<boolean>(false);
  const [showConfirmRestore, setShowConfirmRestore] = useState<boolean>(false);

  // Custom Sleek Confirmation Modal state
  const [confirmModal, setConfirmModal] = useState<{
    type: 'delete-version' | 'set-master-baseline' | 'reset-all-baseline' | 'restore-version';
    title: string;
    description: string;
    badgeLabel?: string;
    snapshot?: FlowVersionSnapshot;
    onConfirm: () => void;
  } | null>(null);

  // Rollback Request Approval state (Non-Admin users requesting older versions)
  const [targetRollbackSnapshot, setTargetRollbackSnapshot] = useState<FlowVersionSnapshot | null>(null);
  const [rollbackReason, setRollbackReason] = useState<string>('');
  const [isSubmittingRollback, setIsSubmittingRollback] = useState<boolean>(false);
  const [rollbackToast, setRollbackToast] = useState<string | null>(null);

  // View mode: 'canvas' (Visual Replay) or 'diff' (Detailed Changes Inspection)
  const [viewMode, setViewMode] = useState<'canvas' | 'diff'>('canvas');

  // Canvas expansion state
  const [isExpandedCanvas, setIsExpandedCanvas] = useState<boolean>(false);

  // Rename Version Label states
  const [editingSnapshotId, setEditingSnapshotId] = useState<string | null>(null);
  const [editLabelInput, setEditLabelInput] = useState<string>('');
  const [editSummaryInput, setEditSummaryInput] = useState<string>('');

  // Canvas interaction & inspection states
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
  const [inspectorNode, setInspectorNode] = useState<ProcessNode | null>(null);
  const [isQuickChangesDrawerOpen, setIsQuickChangesDrawerOpen] = useState<boolean>(true);
  const [diffSearchQuery, setDiffSearchQuery] = useState<string>('');

  const sectionMeta: SectionMeta = useMemo(() => {
    return findSectionMetaById(sectionId);
  }, [sectionId]);

  // Load version history on open or section change & sync with Cloud Firestore + Express Server
  useEffect(() => {
    if (!isOpen) {
      setHistoryList([]);
      setSelectedSnapshotId(null);
      setIsSyncingHistory(false);
      return;
    }

    let cancelled = false;
    setShowConfirmRestore(false);
    setFocusedNodeId(null);
    setInspectorNode(null);
    setEditingSnapshotId(null);
    setTargetRollbackSnapshot(null);

    const hasCached = hasStoredVersionHistory(sectionId);
    if (hasCached) {
      const list = loadFlowVersionHistory(sectionId);
      setHistoryList(list);
      setSelectedSnapshotId(list.length > 0 ? list[0].id : null);
      setIsSyncingHistory(false);
    } else {
      // Avoid flashing a synthetic [v2.0] baseline before Cloud Firestore / server responds
      setHistoryList([]);
      setSelectedSnapshotId(null);
      setIsSyncingHistory(true);
    }

    Promise.allSettled([
      fetchSectionVersionsFromFirestore(sectionId),
      fetch(`/api/org/version-history/${sectionId}`, { cache: 'no-store' }).then((r) =>
        r.ok ? r.json() : null
      ),
    ])
      .then(([firestoreRes, serverRes]) => {
        if (cancelled) return;

        const firestoreVersions =
          firestoreRes.status === 'fulfilled' && Array.isArray(firestoreRes.value)
            ? firestoreRes.value
            : [];
        const serverVersions =
          serverRes.status === 'fulfilled' &&
          serverRes.value &&
          Array.isArray(serverRes.value.history)
            ? (serverRes.value.history as FlowVersionSnapshot[])
            : [];

        const combinedRemote = [...firestoreVersions, ...serverVersions];
        if (combinedRemote.length > 0) {
          const merged = syncSectionVersionHistoryWithRemote(sectionId, combinedRemote);
          const firestoreIds = new Set(firestoreVersions.map((v) => v.id));
          const missingInFirestore = merged.filter((v) => !firestoreIds.has(v.id));
          if (missingInFirestore.length > 0) {
            syncVersionListToFirestore(sectionId, missingInFirestore).catch(() => {});
          }
        }

        const finalList = loadFlowVersionHistory(sectionId);
        setHistoryList(finalList);
        if (finalList.length > 0) {
          setSelectedSnapshotId((prev) =>
            prev && finalList.some((item) => item.id === prev) ? prev : finalList[0].id
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsSyncingHistory(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, sectionId]);

  // Listen for real-time history changes broadcast from Cloud Firestore or SSE
  useEffect(() => {
    if (!isOpen) return;
    const handleVersionHistoryChanged = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (!detail || detail.sectionId === sectionId) {
        const list = loadFlowVersionHistory(sectionId);
        setHistoryList(list);
        setIsSyncingHistory(false);
        setSelectedSnapshotId((prev) =>
          prev && list.some((item) => item.id === prev) ? prev : list[0]?.id || null
        );
      }
    };
    window.addEventListener('solen_flow_version_history_updated', handleVersionHistoryChanged);
    return () => {
      window.removeEventListener('solen_flow_version_history_updated', handleVersionHistoryChanged);
    };
  }, [isOpen, sectionId]);

  const handleStartEditVersion = (snapshot: FlowVersionSnapshot, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setEditingSnapshotId(snapshot.id);
    setEditLabelInput(snapshot.versionLabel);
    setEditSummaryInput(snapshot.summary);
  };

  const handleSaveEditVersion = () => {
    if (!editingSnapshotId) return;
    const updatedList = updateFlowVersionSnapshotLabel(
      sectionId,
      editingSnapshotId,
      editLabelInput,
      editSummaryInput
    );
    setHistoryList(updatedList);
    setEditingSnapshotId(null);
  };

  const triggerRestoreConfirmation = (snapshot: FlowVersionSnapshot, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setConfirmModal({
      type: 'restore-version',
      title: `ยืนยันการกู้คืนผังงานเวอร์ชัน ${snapshot.versionLabel}`,
      description: `โครงสร้างโหนด เส้นเชื่อมโยง และรายละเอียดกระบวนการจะถูกย้อนกลับไปใช้เวอร์ชัน ${snapshot.versionLabel} และอัปเดตให้ทีมงานเห็นตรงกันทันที`,
      snapshot,
      badgeLabel: '✨ Version Restore',
      onConfirm: () => {
        onRestoreVersion(snapshot);
        setConfirmModal(null);
        onClose();
      },
    });
  };

  const handleSetMasterBaseline = (snapshotId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!isAdmin) {
      alert('เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถตั้งค่า Master Baseline ได้');
      return;
    }
    const target = historyList.find((s) => s.id === snapshotId);
    if (!target) return;
    setConfirmModal({
      type: 'set-master-baseline',
      title: `ยกระดับเวอร์ชัน ${target.versionLabel} เป็น Master Baseline`,
      description: `กำหนดให้เวอร์ชันนี้เป็นผังงานมาตรฐานหลัก (Master Baseline) ของบริษัท เพื่อใช้เป็นจุดอ้างอิงหลักสำหรับทีมงานทั้งหมด`,
      snapshot: target,
      badgeLabel: '🌟 Master Baseline Promotion',
      onConfirm: () => {
        const updatedList = setFlowVersionMasterBaseline(sectionId, snapshotId);
        setHistoryList(updatedList);
        setConfirmModal(null);
      },
    });
  };

  const handleDeleteVersionSnapshot = (snapshot: FlowVersionSnapshot, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!isAdmin) {
      alert('เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถลบเวอร์ชันในประวัติได้');
      return;
    }
    setConfirmModal({
      type: 'delete-version',
      title: `ยืนยันการลบเวอร์ชัน ${snapshot.versionLabel}`,
      description: snapshot.isMasterBaseline || snapshot.id.startsWith('ver-base')
        ? `คำเตือน: นี่คือ Master Baseline หลักของผังงาน! เมื่อลบแล้ว สมาชิกในทีมจะไม่สามารถดูหรือย้อนกลับมาใช้เวอร์ชันนี้ได้อีก`
        : `คุณแน่ใจหรือไม่ว่าต้องการลบเวอร์ชัน ${snapshot.versionLabel} ออกจากประวัติการทำงานของระบบ?`,
      snapshot,
      badgeLabel: snapshot.isMasterBaseline ? '🌟 Master Baseline Action' : 'Delete Snapshot',
      onConfirm: () => {
        const updatedList = deleteFlowVersionSnapshot(sectionId, snapshot.id);
        setHistoryList(updatedList);
        if (selectedSnapshotId === snapshot.id) {
          if (updatedList.length > 0) {
            setSelectedSnapshotId(updatedList[0].id);
          } else {
            setSelectedSnapshotId(null);
          }
        }
        setConfirmModal(null);
      },
    });
  };

  const handleResetAllVersionsToBaseline = () => {
    if (!isAdmin) {
      alert('เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถตั้งค่า Master Baseline ได้');
      return;
    }
    setConfirmModal({
      type: 'reset-all-baseline',
      title: `รีเซ็ตประวัติทั้งหมดเป็น v2.0 Master Baseline`,
      description: `ระบบจะลบประวัติเวอร์ชันเก่าย่อยทั้งหมด และนำผังงานฉบับปัจจุบันมาตั้งค่าเป็น v2.0 Master Baseline หลักเพียงเวอร์ชันเดียว`,
      badgeLabel: '⚠️ System Reset Action',
      onConfirm: () => {
        const newList = resetSectionVersionHistoryToBaseline(sectionId);
        setHistoryList(newList);
        if (newList.length > 0) {
          setSelectedSnapshotId(newList[0].id);
        }
        setConfirmModal(null);
      },
    });
  };



  // Handle ESC key to close
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (inspectorNode) {
          setInspectorNode(null);
        } else if (showConfirmRestore) {
          setShowConfirmRestore(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, showConfirmRestore, inspectorNode, onClose]);

  const selectedIndex = useMemo(() => {
    return historyList.findIndex((s) => s.id === selectedSnapshotId);
  }, [historyList, selectedSnapshotId]);

  const selectedSnapshot = useMemo(() => {
    return historyList.find((s) => s.id === selectedSnapshotId) || historyList[0] || null;
  }, [historyList, selectedSnapshotId]);

  // The snapshot immediately preceding the currently selected snapshot in history (for baseline comparison)
  const previousSnapshot = useMemo(() => {
    if (selectedIndex < 0 || selectedIndex >= historyList.length - 1) return null;
    return historyList[selectedIndex + 1];
  }, [historyList, selectedIndex]);

  // Compute or retrieve exact changes for the selected snapshot
  const snapshotChanges = useMemo<FlowChangeItem[]>(() => {
    if (!selectedSnapshot) return [];
    if (selectedSnapshot.changes && selectedSnapshot.changes.length > 0) {
      return selectedSnapshot.changes;
    }
    if (!previousSnapshot) {
      return [];
    }
    return computeFlowChangesDiff(
      previousSnapshot.nodes,
      previousSnapshot.edges,
      previousSnapshot.swimlanes,
      selectedSnapshot.nodes,
      selectedSnapshot.edges,
      selectedSnapshot.swimlanes
    );
  }, [selectedSnapshot, previousSnapshot]);

  // Group changes by category
  const changeGroups = useMemo(() => {
    const modifiedNodes: FlowChangeItem[] = [];
    const addedNodes: FlowChangeItem[] = [];
    const deletedNodes: FlowChangeItem[] = [];
    const edgeChanges: FlowChangeItem[] = [];
    const swimlaneChanges: FlowChangeItem[] = [];

    snapshotChanges.forEach((item) => {
      if (item.type === 'node-modified') modifiedNodes.push(item);
      else if (item.type === 'node-added') addedNodes.push(item);
      else if (item.type === 'node-deleted') deletedNodes.push(item);
      else if (item.type.startsWith('edge-')) edgeChanges.push(item);
      else if (item.type.startsWith('swimlane-')) swimlaneChanges.push(item);
    });

    const modifiedNodeIds = new Set(modifiedNodes.map((n) => n.nodeId).filter(Boolean) as string[]);
    const addedNodeIds = new Set(addedNodes.map((n) => n.nodeId).filter(Boolean) as string[]);
    const changedEdgeIds = new Set(edgeChanges.map((e) => e.edgeId).filter(Boolean) as string[]);

    return {
      modifiedNodes,
      addedNodes,
      deletedNodes,
      edgeChanges,
      swimlaneChanges,
      modifiedNodeIds,
      addedNodeIds,
      changedEdgeIds,
    };
  }, [snapshotChanges]);

  // Fast node map lookup for replay canvas
  const nodeMap = useMemo(() => {
    const map = new Map<string, ProcessNode>();
    if (selectedSnapshot) {
      selectedSnapshot.nodes.forEach((n) => map.set(n.id, n));
    }
    return map;
  }, [selectedSnapshot]);

  const prevNodeMap = useMemo(() => {
    const map = new Map<string, ProcessNode>();
    if (previousSnapshot) {
      previousSnapshot.nodes.forEach((n) => map.set(n.id, n));
    }
    return map;
  }, [previousSnapshot]);

  const swimlaneMap = useMemo(() => {
    const map = new Map<string, Swimlane>();
    if (selectedSnapshot) {
      selectedSnapshot.swimlanes.forEach((s) => map.set(s.id, s));
    }
    return map;
  }, [selectedSnapshot]);

  const emptyIdSet = useMemo(() => new Set<string>(), []);

  const historyHighlights = useMemo<ApprovalCanvasHighlights>(() => {
    return {
      isActive: Boolean(selectedSnapshot && snapshotChanges.length > 0),
      spotlightMode: false,
      addedEdgeIds: changeGroups.changedEdgeIds,
      modifiedEdgeIds: changeGroups.changedEdgeIds,
      deletedEdges: [],
      addedNodeIds: changeGroups.addedNodeIds,
      modifiedNodeIds: changeGroups.modifiedNodeIds,
    };
  }, [selectedSnapshot, snapshotChanges, changeGroups]);

  // Check if selected snapshot is currently active on canvas
  const isSelectedCurrent = useMemo(() => {
    if (!selectedSnapshot) return false;
    if (
      selectedSnapshot.nodes.length === currentNodes.length &&
      selectedSnapshot.edges.length === currentEdges.length
    ) {
      const n1 = selectedSnapshot.nodes[0];
      const c1 = currentNodes[0];
      if (
        n1 &&
        c1 &&
        n1.id === c1.id &&
        Math.round(n1.x) === Math.round(c1.x) &&
        Math.round(n1.y) === Math.round(c1.y)
      ) {
        return true;
      }
    }
    return false;
  }, [selectedSnapshot, currentNodes, currentEdges]);

  // Immediate previous version (the one just changed, 1 step back)
  const isImmediatePrevious = selectedIndex === 1;

  // Older historical version (more than 1 step back)
  const isOlderVersion = selectedIndex > 1;

  // Check if there is an active pending approval request for rolling back to this section or this snapshot
  const activeRollbackRequest = useMemo(() => {
    if (!selectedSnapshot) return null;
    return approvalRequests.find(
      (r) =>
        r.status === 'pending' &&
        r.sectionId === sectionId &&
        (r.isVersionRollback || r.changesSummary?.some((c) => c.type === 'version-rollback')) &&
        (r.targetVersionId === selectedSnapshot.id || r.targetVersionLabel === selectedSnapshot.versionLabel)
    );
  }, [approvalRequests, sectionId, selectedSnapshot]);

  const handleSubmitRollbackApproval = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!targetRollbackSnapshot) return;
    setIsSubmittingRollback(true);
    try {
      const dist = historyList.findIndex((s) => s.id === targetRollbackSnapshot.id);
      const note =
        rollbackReason.trim() ||
        `ขอย้อนกลับไปใช้ผังงานเวอร์ชัน ${targetRollbackSnapshot.versionLabel} (ย้อนข้าม ${dist} เวอร์ชัน)`;
      await submitApprovalRequest({
        sectionId,
        sectionCode: sectionMeta.code,
        sectionTitle: sectionMeta.title,
        nodes: targetRollbackSnapshot.nodes,
        edges: targetRollbackSnapshot.edges,
        swimlanes: targetRollbackSnapshot.swimlanes,
        requesterNote: note,
        changesSummary: [
          {
            type: 'version-rollback',
            title: `ขอย้อนกลับไปใช้ผังงานเวอร์ชัน ${targetRollbackSnapshot.versionLabel}`,
            detail: `ย้อนกลับประวัติข้าม ${dist} เวอร์ชัน จากสถานะปัจจุบัน (เหตุผล: ${note})`,
          },
        ],
        isVersionRollback: true,
        targetVersionLabel: targetRollbackSnapshot.versionLabel,
        targetVersionId: targetRollbackSnapshot.id,
        distanceFromLatest: dist,
      });

      setRollbackToast(
        `🚀 ส่งคำขออนุมัติย้อนกลับไป ${targetRollbackSnapshot.versionLabel} ไปยัง Admin เรียบร้อยแล้ว`
      );
      setTargetRollbackSnapshot(null);
      setRollbackReason('');
      setTimeout(() => setRollbackToast(null), 3500);
    } catch (err) {
      console.error('Failed to submit rollback approval:', err);
      alert('เกิดข้อผิดพลาดในการส่งคำขออนุมัติ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsSubmittingRollback(false);
    }
  };

  // Jump to a changed item from diff list to canvas view
  const handleLocateChangeOnCanvas = (item: FlowChangeItem) => {
    setViewMode('canvas');
    let target: ProcessNode | undefined;
    if (item.nodeId && nodeMap.has(item.nodeId)) {
      target = nodeMap.get(item.nodeId);
    } else if (item.code) {
      target = selectedSnapshot?.nodes.find((n) => n.code === item.code);
    }
    if (target) {
      setFocusedNodeId(target.id);
      setInspectorNode(target);
    }
  };

  // Navigation handlers
  const handlePrevVersion = () => {
    if (selectedIndex < historyList.length - 1) {
      setSelectedSnapshotId(historyList[selectedIndex + 1].id);
      setShowConfirmRestore(false);
      setInspectorNode(null);
      setFocusedNodeId(null);
    }
  };

  const handleNextVersion = () => {
    if (selectedIndex > 0) {
      setSelectedSnapshotId(historyList[selectedIndex - 1].id);
      setShowConfirmRestore(false);
      setInspectorNode(null);
      setFocusedNodeId(null);
    }
  };

  // Filtered changes for Diff View search
  const filteredChanges = useMemo(() => {
    if (!diffSearchQuery.trim()) return snapshotChanges;
    const q = diffSearchQuery.toLowerCase();
    return snapshotChanges.filter(
      (c) =>
        (c.code && c.code.toLowerCase().includes(q)) ||
        c.title.toLowerCase().includes(q) ||
        c.detail.toLowerCase().includes(q)
    );
  }, [snapshotChanges, diffSearchQuery]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-slate-950/75 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl w-full max-w-7xl h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200">
        
        {/* ============================================================ */}
        {/* TOP MODAL HEADER */}
        {/* ============================================================ */}
        <div className="px-5 py-3.5 bg-slate-50/90 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-md shrink-0">
              <History className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black text-slate-900 tracking-tight">
                  ประวัติเวอร์ชันและ Replay ไทม์ไลน์
                </h2>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                  {sectionMeta.code}
                </span>
                <span className="text-xs font-semibold text-slate-500 hidden sm:inline">
                  — {sectionMeta.title}
                </span>
              </div>
              <p className="text-xs text-slate-500 line-clamp-1">
                ตรวจเช็ครายละเอียดการเปลี่ยนแปลง ใครเป็นคนอัพเดต จุดที่แก้ไข และย้อนกลับ (Restore) ได้ทันที
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-slate-200 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
              title="ปิดหน้าต่าง (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* ============================================================ */}
        {/* BODY: LEFT TIMELINE + RIGHT INSPECTOR & REPLAY */}
        {/* ============================================================ */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden min-h-0 bg-slate-100/60">
          
          {/* ------------------------------------------------------------ */}
          {/* LEFT PANEL: TIMELINE VERSION LIST (Collapsible in full-screen) */}
          {/* ------------------------------------------------------------ */}
          {!isExpandedCanvas && (
            <div className="w-full md:w-80 lg:w-96 border-r border-slate-200 bg-white flex flex-col shrink-0 overflow-hidden">
              <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-600">
                <span className="flex items-center gap-1.5">
                  <GitCommit className="w-4 h-4 text-blue-600" />
                  <span>ประวัติเวอร์ชัน ({historyList.length})</span>
                </span>
                {isAdmin && (
                  <button
                    onClick={handleResetAllVersionsToBaseline}
                    className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[10px] font-bold border border-rose-200 transition-all flex items-center gap-1 cursor-pointer hover:shadow-2xs"
                    title="ลบประวัติเก่าทั้งหมด แล้วนำผังปัจจุบันมาตั้งเป็น v2.0 Master Baseline (เฉพาะ Admin)"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                    <span>ตั้งเป็น v2.0 Baseline</span>
                  </button>
                )}
              </div>

              {/* Rollback Policy Hint Banner */}
              <div className="px-3 py-1.5 bg-indigo-50/80 border-b border-indigo-100 text-[11px] text-indigo-950 flex items-start gap-1.5">
                <Info className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
                <span>
                  <strong>กฎการย้อนเวอร์ชัน:</strong> ก่อนหน้าล่าสุด (1 ก้าว) เปลี่ยนได้ทันที | ข้ามเวอร์ชันเก่ากว่า ต้องขอ Approve จาก Admin
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                {isSyncingHistory && historyList.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 px-4 text-center text-slate-500 gap-2.5">
                    <div className="w-7 h-7 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                    <div className="text-xs font-bold text-slate-700">
                      กำลังดึงประวัติเวอร์ชันล่าสุดจาก Cloud...
                    </div>
                    <div className="text-[11px] text-slate-400">
                      โปรดรอสักครู่ เพื่อแสดงประวัติเวอร์ชันทั้งหมด
                    </div>
                  </div>
                ) : (
                  historyList.map((item, idx) => {
                  const isSelected = item.id === selectedSnapshot?.id;
                  const isLatest = idx === 0;
                  const prevItem = historyList[idx + 1];

                  const cardDiff =
                    item.changes ||
                    (prevItem
                      ? computeFlowChangesDiff(
                          prevItem.nodes,
                          prevItem.edges,
                          prevItem.swimlanes,
                          item.nodes,
                          item.edges,
                          item.swimlanes
                        )
                      : []);

                  const modCount = cardDiff.filter((c) => c.type === 'node-modified').length;
                  const addCount = cardDiff.filter((c) => c.type === 'node-added').length;
                  const edgeCount = cardDiff.filter((c) => c.type.startsWith('edge-')).length;
                  const isBase = idx === historyList.length - 1;

                  const isAuthorAdmin =
                    item.authorRole === 'admin' ||
                    item.authorName.toLowerCase().includes('admin');

                  return (
                    <div
                      key={item.id}
                      onClick={() => {
                        setSelectedSnapshotId(item.id);
                        setShowConfirmRestore(false);
                        setInspectorNode(null);
                        setFocusedNodeId(null);
                      }}
                      className={`w-full text-left p-3.5 rounded-2xl border transition-all cursor-pointer relative text-slate-800 ${
                        isSelected
                          ? 'bg-blue-50/90 border-blue-400 ring-2 ring-blue-500/20 shadow-md'
                          : 'bg-white hover:bg-slate-50 border-slate-200/90 hover:border-slate-300 shadow-2xs'
                      }`}
                    >
                      {isSelected && (
                        <div className="absolute left-0 top-3 bottom-3 w-1.5 bg-blue-600 rounded-r-full" />
                      )}

                      {/* Version Badge, Rename Action & Date */}
                      <div className="flex items-center justify-between gap-1.5 mb-1.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`text-xs font-black px-2.5 py-0.5 rounded-lg shadow-2xs ${
                              isSelected
                                ? 'bg-blue-600 text-white'
                                : 'bg-slate-100 text-slate-800 border border-slate-200'
                            }`}
                          >
                            {item.versionLabel}
                          </span>

                          {/* Flow Mode Badge (C&I vs Residential) */}
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${
                            String(item.sectionId).startsWith('res-')
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-purple-50 text-purple-800 border-purple-200'
                          }`}>
                            {String(item.sectionId).startsWith('res-') ? 'Residential' : 'C&I'}
                          </span>

                          <button
                            onClick={(e) => handleStartEditVersion(item, e)}
                            className="p-1 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-100/60 transition-colors cursor-pointer"
                            title="เปลี่ยนชื่อเวอร์ชันนี้"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>

                          {isAdmin && (
                            <button
                              onClick={(e) => handleDeleteVersionSnapshot(item, e)}
                              className="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-100/60 transition-colors cursor-pointer"
                              title="ลบเวอร์ชันนี้ออกจากประวัติ (เฉพาะ Admin)"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}

                          {item.isMasterBaseline || item.id.startsWith('ver-base') ? (
                            <span className="text-[10px] font-black px-1.5 py-0.2 rounded bg-amber-400 text-slate-950 border border-amber-500 shadow-2xs">
                              🌟 Master Baseline
                            </span>
                          ) : isAdmin ? (
                            <button
                              onClick={(e) => handleSetMasterBaseline(item.id, e)}
                              className="p-1 rounded-md text-amber-600 hover:text-amber-800 hover:bg-amber-100/60 transition-colors cursor-pointer"
                              title="ตั้งเวอร์ชันนี้เป็น Master Baseline"
                            >
                              <Sparkles className="w-3 h-3" />
                            </button>
                          ) : null}

                          {idx === 0 ? (
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
                              ใช้งานปัจจุบัน
                            </span>
                          ) : idx === 1 ? (
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                              เปลี่ยนได้ทันที
                            </span>
                          ) : !isAdmin ? (
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-50 text-amber-800 border border-amber-200">
                              ต้องขอ Approve
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 border border-slate-200">
                              Admin Master
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] font-medium text-slate-400 shrink-0">
                          {item.timeFormatted.replace(' น.', '')}
                        </span>
                      </div>

                      {/* What was updated (Summary) */}
                      <div className="text-xs font-bold text-slate-900 mb-2 line-clamp-2 leading-snug">
                        {item.summary}
                      </div>

                      {/* Change breakdown tags */}
                      <div className="flex items-center gap-1.5 flex-wrap mb-2">
                        {isBase ? (
                          <span className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                            แม่แบบตั้งต้นของระบบ
                          </span>
                        ) : (
                          <>
                            {modCount > 0 && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 flex items-center gap-0.5">
                                <Edit3 className="w-2.5 h-2.5" />
                                {modCount} แก้ไข
                              </span>
                            )}
                            {addCount > 0 && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-0.5">
                                <Plus className="w-2.5 h-2.5" />
                                +{addCount} โหนด
                              </span>
                            )}
                            {edgeCount > 0 && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-0.5">
                                <Zap className="w-2.5 h-2.5" />
                                {edgeCount} เส้น
                              </span>
                            )}
                            {modCount === 0 && addCount === 0 && edgeCount === 0 && (
                              <span className="text-[10px] text-slate-400">
                                {item.nodeCount} โหนด · {item.edgeCount} เส้น
                              </span>
                            )}
                          </>
                        )}
                      </div>

                      {/* Who updated (Author & Role) & Quick Restore action */}
                      <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1.5 border-t border-slate-100">
                        <div className="flex items-center gap-1.5 truncate">
                          <div
                            className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold ${
                              isAuthorAdmin
                                ? 'bg-purple-100 text-purple-700'
                                : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            <User className="w-2.5 h-2.5" />
                          </div>
                          <span className="truncate font-medium text-slate-700">
                            {item.authorName}
                          </span>
                        </div>

                        {/* Quick Restore action on historical cards: 1 step back is instant for all; > 1 step back requires Admin approval for non-admins */}
                        {canRestore && idx > 0 ? (
                          idx === 1 ? (
                            <button
                              onClick={(e) => triggerRestoreConfirmation(item, e)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10.5px] transition-all shadow-2xs cursor-pointer hover:scale-105 shrink-0"
                              title={`ย้อนกลับไปใช้เวอร์ชันก่อนหน้าล่าสุด ${item.versionLabel} ทันทีโดยไม่ต้องรออนุมัติ`}
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>กู้คืนทันที</span>
                            </button>
                          ) : isAdmin ? (
                            <button
                              onClick={(e) => triggerRestoreConfirmation(item, e)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] transition-all shadow-2xs cursor-pointer hover:scale-105 shrink-0"
                              title={`สิทธิ์ Admin: กู้คืนเวอร์ชัน ${item.versionLabel} ทันที`}
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>กู้คืน (Admin)</span>
                            </button>
                          ) : (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedSnapshotId(item.id);
                                setTargetRollbackSnapshot(item);
                                setRollbackReason('');
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-[10.5px] transition-all shadow-2xs cursor-pointer hover:scale-105 shrink-0 border border-amber-600/30"
                              title={`ย้อนข้ามประวัติ (${idx} ก้าว): ส่งคำขออนุมัติให้ Admin`}
                            >
                              <ShieldAlert className="w-3 h-3 text-slate-950" />
                              <span>ขอ Approve</span>
                            </button>
                          )
                        ) : (
                          <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider shrink-0">
                            {item.authorRole || 'user'}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
                )}
              </div>
            </div>
          )}

          {/* ------------------------------------------------------------ */}
          {/* RIGHT PANEL: REPLAY CANVAS & CHANGES INSPECTOR */}
          {/* ------------------------------------------------------------ */}
          <div className="flex-1 flex flex-col min-w-0 bg-slate-50 overflow-hidden">
            {selectedSnapshot ? (
              <>
                {/* -------------------------------------------------------- */}
                {/* SUB-HEADER: REPLAY NAVIGATION, AUTHOR INFO & CONTROLS */}
                {/* -------------------------------------------------------- */}
                <div className="px-5 py-3 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-2xs">
                  
                  {/* Left: Step navigation + Detailed author banner + Title Rename */}
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="flex flex-row items-center shrink-0 whitespace-nowrap bg-slate-100 border border-slate-200 rounded-xl p-0.5 shadow-inner select-none">
                      <button
                        type="button"
                        onClick={handlePrevVersion}
                        disabled={selectedIndex >= historyList.length - 1}
                        className="p-1.5 rounded-lg hover:bg-white text-slate-600 disabled:opacity-30 disabled:hover:bg-transparent transition-colors cursor-pointer shrink-0"
                        title="เวอร์ชันก่อนหน้า (เก่ากว่า)"
                      >
                        <ChevronLeft className="w-4 h-4 shrink-0" />
                      </button>
                      <span className="px-2.5 text-xs font-bold text-slate-700 whitespace-nowrap select-none tabular-nums inline-flex items-center justify-center shrink-0 min-w-[48px] text-center">
                        {selectedIndex + 1} / {historyList.length}
                      </span>
                      <button
                        type="button"
                        onClick={handleNextVersion}
                        disabled={selectedIndex <= 0}
                        className="p-1.5 rounded-lg hover:bg-white text-slate-600 disabled:opacity-30 disabled:hover:bg-transparent transition-colors cursor-pointer shrink-0"
                        title="เวอร์ชันถัดไป (ใหม่กว่า)"
                      >
                        <ChevronRight className="w-4 h-4 shrink-0" />
                      </button>
                    </div>

                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-black text-slate-900 flex items-center gap-1.5 flex-wrap">
                          <span>{selectedSnapshot.versionLabel}</span>
                          <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                            String(selectedSnapshot.sectionId).startsWith('res-')
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-purple-50 text-purple-800 border-purple-200'
                          }`}>
                            {String(selectedSnapshot.sectionId).startsWith('res-') ? 'Residential Mode' : 'C&I Mode'}
                          </span>
                          <button
                            onClick={(e) => handleStartEditVersion(selectedSnapshot, e)}
                            className="p-1 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
                            title="คลิกเพื่อแก้ไขชื่อเวอร์ชันนี้"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {isAdmin && (
                            <button
                              onClick={(e) => handleDeleteVersionSnapshot(selectedSnapshot, e)}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                              title="ลบเวอร์ชันนี้ออกจากประวัติ (เฉพาะ Admin)"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {selectedSnapshot.isMasterBaseline || selectedSnapshot.id.startsWith('ver-base') ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-black px-2.5 py-0.5 rounded-lg bg-amber-400 text-slate-950 border border-amber-500 shadow-2xs">
                              🌟 Master Baseline
                            </span>
                          ) : isAdmin ? (
                            <button
                              onClick={(e) => handleSetMasterBaseline(selectedSnapshot.id, e)}
                              className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 transition-all cursor-pointer hover:shadow-2xs"
                              title="สิทธิ์ Admin: ยกระดับเวอร์ชันนี้เป็น Master Baseline"
                            >
                              <Sparkles className="w-3 h-3 text-amber-600" />
                              <span>ตั้งเป็น Master Baseline</span>
                            </button>
                          ) : null}
                        </span>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-xs font-medium text-slate-600">
                          {selectedSnapshot.timeFormatted}
                        </span>

                        {/* Who updated Pill */}
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700">
                          <User className="w-3 h-3 text-blue-600" />
                          <span>อัปเดตโดย:</span>
                          <strong className="text-slate-900">{selectedSnapshot.authorName}</strong>
                          <span className="text-[10px] px-1 rounded bg-slate-200 text-slate-600 font-bold uppercase">
                            {selectedSnapshot.authorRole || 'editor'}
                          </span>
                        </div>

                        {isSelectedCurrent && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            เวอร์ชันใช้งานปัจจุบัน
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-slate-600 line-clamp-1 mt-0.5 flex items-center gap-1.5">
                        <Info className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>{selectedSnapshot.summary}</span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Zoom Controls, View Switcher & Restore Action */}
                  <div className="flex items-center gap-2.5 flex-wrap">
                    
                    {/* Toggle Fullwidth Canvas Sidebar */}
                    <button
                      type="button"
                      onClick={() => setIsExpandedCanvas((prev) => !prev)}
                      className={`p-1.5 px-2.5 rounded-xl border transition-colors cursor-pointer flex items-center gap-1.5 text-xs font-bold ${
                        isExpandedCanvas
                          ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                      title={isExpandedCanvas ? 'ย่อแถบข้างกลับ' : 'ขยายผังงานเต็มความกว้าง (ซ่อนแถบข้าง)'}
                    >
                      {isExpandedCanvas ? (
                        <>
                          <Minimize2 className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">ย่อแถบข้าง</span>
                        </>
                      ) : (
                        <>
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">ขยายเต็มจอ</span>
                        </>
                      )}
                    </button>

                    {/* View Switcher: Canvas vs Changes Diff */}
                    <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200">
                      <button
                        onClick={() => setViewMode('canvas')}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          viewMode === 'canvas'
                            ? 'bg-white text-blue-700 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Compass className="w-3.5 h-3.5" />
                        <span>ภาพผังงาน (Canvas)</span>
                      </button>
                      <button
                        onClick={() => setViewMode('diff')}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer relative ${
                          viewMode === 'diff'
                            ? 'bg-white text-blue-700 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        <span>รายการจุดที่แก้ไข (Diff)</span>
                        {snapshotChanges.length > 0 && (
                          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-black bg-amber-500 text-white">
                            {snapshotChanges.length}
                          </span>
                        )}
                      </button>
                    </div>

                    {/* Quick drawer toggle in canvas mode */}
                    {viewMode === 'canvas' && snapshotChanges.length > 0 && (
                      <button
                        onClick={() => setIsQuickChangesDrawerOpen((prev) => !prev)}
                        className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                          isQuickChangesDrawerOpen
                            ? 'bg-blue-50 border-blue-300 text-blue-700'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                        title="เปิด/ปิดแถบตรวจเช็คจุดที่แก้ไขด่วน"
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        <span>จุดแก้ไข ({snapshotChanges.length})</span>
                      </button>
                    )}

                    {/* Smart Restore / Rollback Action Buttons */}
                    {canRestore && (
                      <>
                        {isSelectedCurrent ? (
                          previousSnapshot ? (
                            <button
                              onClick={(e) => triggerRestoreConfirmation(previousSnapshot, e)}
                              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition-all hover:scale-[1.02] cursor-pointer"
                              title={`ย้อนกลับไปผังงานก่อนหน้าล่าสุด (${previousSnapshot.versionLabel}) ทันทีโดยไม่ต้องรออนุมัติ`}
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>ย้อนกลับไป {previousSnapshot.versionLabel} (ทันที ไม่ต้องขอ Approve)</span>
                            </button>
                          ) : null
                        ) : isImmediatePrevious ? (
                          <button
                            id="btn-trigger-restore-immediate"
                            onClick={(e) => triggerRestoreConfirmation(selectedSnapshot, e)}
                            className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-md transition-all hover:scale-[1.03] cursor-pointer ring-2 ring-emerald-400/30"
                            title="เวอร์ชันล่าสุดที่เพิ่งเปลี่ยน (1 ก้าว) สามารถกู้คืนได้ทันทีโดยไม่ต้องขออนุมัติ"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>กู้คืนเวอร์ชันล่าสุดนี้ทันที (ไม่ต้องขอ Approve)</span>
                          </button>
                        ) : isAdmin ? (
                          <button
                            id="btn-trigger-restore-admin"
                            onClick={(e) => triggerRestoreConfirmation(selectedSnapshot, e)}
                            className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs shadow-md transition-all hover:scale-[1.03] cursor-pointer ring-2 ring-blue-400/30"
                            title="สิทธิ์ Admin: กู้คืนผังงานเวอร์ชันนี้ขึ้นหน้าหลักทันที"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>กู้คืนผังงานเวอร์ชันนี้ (Admin Master)</span>
                          </button>
                        ) : activeRollbackRequest ? (
                          <div className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 font-bold text-xs shadow-2xs">
                            <Clock className="w-3.5 h-3.5 text-amber-600 animate-spin" />
                            <span>ส่งคำขออนุมัติไปยัง Admin แล้ว (รอตรวจสอบ)</span>
                          </div>
                        ) : (
                          <button
                            id="btn-trigger-request-rollback"
                            onClick={() => {
                              setTargetRollbackSnapshot(selectedSnapshot);
                              setRollbackReason('');
                            }}
                            className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-black text-xs shadow-md transition-all hover:scale-[1.03] cursor-pointer ring-2 ring-amber-300"
                            title={`ย้อนกลับข้าม ${selectedIndex} เวอร์ชัน จำเป็นต้องส่งคำขออนุมัติให้ Admin`}
                          >
                            <ShieldAlert className="w-3.5 h-3.5 text-slate-950" />
                            <span>ขออนุมัติย้อนเวอร์ชันนี้ (ส่งให้ Admin)</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* -------------------------------------------------------- */}
                {/* VIEW MODE 1: VISUAL DIAGRAM REPLAY CANVAS */}
                {/* -------------------------------------------------------- */}
                {viewMode === 'canvas' ? (
                  <div className="flex-1 flex overflow-hidden min-h-0 relative">
                    
                    {/* Embedded FlowCanvas matching main screen 100% */}
                    <div className="flex-1 h-full w-full relative min-h-0 overflow-hidden">
                      <FlowCanvas
                        nodes={selectedSnapshot.nodes}
                        edges={selectedSnapshot.edges}
                        swimlanes={selectedSnapshot.swimlanes}
                        isEditMode={false}
                        selectedNodeId={focusedNodeId}
                        onSelectNode={(nodeId) => {
                          setFocusedNodeId(nodeId);
                          const target = nodeId ? nodeMap.get(nodeId) || null : null;
                          setInspectorNode(target);
                        }}
                        onUpdateNodePosition={() => {}}
                        onCreateEdge={() => {}}
                        upstreamNodeIds={emptyIdSet}
                        downstreamNodeIds={emptyIdSet}
                        activeEdgeIds={emptyIdSet}
                        searchQuery=""
                        filteredNodeIds={emptyIdSet}
                        highlightLineageMode="direct"
                        walkthroughActiveNodeId={null}
                        selectedSwimlane="all"
                        currentSectionId={`${selectedSnapshot.sectionId}-history` as SectionId}
                        approvalHighlights={historyHighlights}
                      />
                    </div>

                    {/* -------------------------------------------------------- */}
                    {/* SLIDE-OVER QUICK CHANGES INSPECTOR DRAWER */}
                    {/* -------------------------------------------------------- */}
                    {isQuickChangesDrawerOpen && snapshotChanges.length > 0 && (
                      <div className="w-80 md:w-88 border-l border-slate-200 bg-white/95 backdrop-blur-xs flex flex-col shrink-0 shadow-lg z-30 animate-in slide-in-from-right duration-200">
                        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                          <div className="flex items-center gap-1.5">
                            <Sliders className="w-4 h-4 text-blue-600" />
                            <span className="text-xs font-black text-slate-800">
                              จุดที่เปลี่ยนแปลงในเวอร์ชันนี้ ({snapshotChanges.length})
                            </span>
                          </div>
                          <button
                            onClick={() => setIsQuickChangesDrawerOpen(false)}
                            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200 cursor-pointer"
                            title="ซ่อนแถบ"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
                          <p className="text-[11px] text-slate-500 px-1">
                            คลิกที่รายการด้านล่างเพื่อเลื่อนตำแหน่งไปยังกล่องนั้นบนผังโดยตรง:
                          </p>

                          {/* Modified nodes */}
                          {changeGroups.modifiedNodes.map((item, idx) => {
                            const isSelected = focusedNodeId === item.nodeId;
                            const prevNode = item.nodeId ? prevNodeMap.get(item.nodeId) : undefined;
                            const currNode = item.nodeId ? nodeMap.get(item.nodeId) : undefined;
                            const diffs = getNodeFieldDiffs(prevNode, currNode);

                            return (
                              <button
                                key={item.id || idx}
                                onClick={() => handleLocateChangeOnCanvas(item)}
                                className={`w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                                  isSelected
                                    ? 'bg-amber-100/80 border-amber-400 ring-2 ring-amber-500/30'
                                    : 'bg-amber-50/50 hover:bg-amber-50 border-amber-200/80'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1 mb-1">
                                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-200 text-amber-900">
                                    ✏️ แก้ไข {item.code ? `[${item.code}]` : ''}
                                  </span>
                                  <span className="text-[10px] text-amber-800 font-medium flex items-center gap-0.5">
                                    คลิกดูบนผัง <ArrowRight className="w-3 h-3" />
                                  </span>
                                </div>
                                <div className="font-bold text-slate-900 leading-snug line-clamp-1 mb-1">
                                  {item.title}
                                </div>
                                <div className="text-[11px] text-slate-600 line-clamp-2">
                                  {item.detail}
                                </div>

                                {diffs.length > 0 && (
                                  <div className="mt-2 pt-1.5 border-t border-amber-200/60 space-y-1">
                                    {diffs.map((d, dIdx) => (
                                      <div key={dIdx} className="text-[10px] leading-tight">
                                        <strong className="text-slate-700">{d.field}:</strong>{' '}
                                        <span className="line-through text-rose-600">{d.before}</span>{' '}
                                        <span className="text-slate-400">➔</span>{' '}
                                        <span className="font-bold text-emerald-700">{d.after}</span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </button>
                            );
                          })}

                          {/* Added nodes */}
                          {changeGroups.addedNodes.map((item, idx) => (
                            <button
                              key={item.id || idx}
                              onClick={() => handleLocateChangeOnCanvas(item)}
                              className="w-full text-left p-2.5 rounded-xl border bg-emerald-50/60 hover:bg-emerald-50 border-emerald-200 transition-all cursor-pointer"
                            >
                              <div className="flex items-center justify-between gap-1 mb-1">
                                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-emerald-200 text-emerald-900">
                                  🟢 เพิ่มใหม่ {item.code ? `[${item.code}]` : ''}
                                </span>
                                <span className="text-[10px] text-emerald-800 font-medium flex items-center gap-0.5">
                                  คลิกดูบนผัง <ArrowRight className="w-3 h-3" />
                                </span>
                              </div>
                              <div className="font-bold text-slate-900 leading-snug line-clamp-1">
                                {item.title}
                              </div>
                              <div className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">
                                {item.detail}
                              </div>
                            </button>
                          ))}

                          {/* Edge Changes */}
                          {changeGroups.edgeChanges.map((item, idx) => (
                            <div
                              key={item.id || idx}
                              className="p-2.5 rounded-xl border bg-blue-50/60 border-blue-200 text-slate-800"
                            >
                              <div className="flex items-center gap-1 text-[10px] font-bold text-blue-900 mb-0.5">
                                <Zap className="w-3 h-3 text-blue-600" />
                                <span>เส้นเชื่อมโยง: {item.code || item.title}</span>
                              </div>
                              <div className="text-[11px] text-slate-600 leading-snug">
                                {item.detail}
                              </div>
                            </div>
                          ))}

                          {/* Deleted nodes */}
                          {changeGroups.deletedNodes.map((item, idx) => (
                            <div
                              key={item.id || idx}
                              className="p-2.5 rounded-xl border bg-rose-50/60 border-rose-200 text-slate-800"
                            >
                              <div className="flex items-center gap-1 text-[10px] font-bold text-rose-900 mb-0.5">
                                <Trash2 className="w-3 h-3 text-rose-600" />
                                <span>ลบกล่อง: {item.code ? `[${item.code}]` : ''}</span>
                              </div>
                              <div className="text-[11px] text-slate-600 leading-snug">
                                {item.title} — {item.detail}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* -------------------------------------------------------- */}
                    {/* POPUP INSPECTOR: CLICKED NODE DETAILS */}
                    {/* -------------------------------------------------------- */}
                    {inspectorNode && (
                      <div className="absolute bottom-4 left-6 max-w-md bg-white border border-slate-300 rounded-2xl shadow-2xl p-4 z-40 animate-in fade-in slide-in-from-bottom-2 duration-150">
                        <div className="flex items-start justify-between gap-3 mb-2">
                          <div>
                            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-800">
                              {inspectorNode.code}
                            </span>
                            <h4 className="text-sm font-black text-slate-900 mt-1">
                              {inspectorNode.title}
                            </h4>
                          </div>
                          <button
                            onClick={() => setInspectorNode(null)}
                            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="space-y-1.5 text-xs text-slate-600">
                          {inspectorNode.sla && (
                            <div className="flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-amber-600" />
                              <span>SLA กำหนด: <strong>{inspectorNode.sla}</strong></span>
                            </div>
                          )}
                          {inspectorNode.role && (
                            <div className="flex items-center gap-1.5">
                              <User className="w-3.5 h-3.5 text-slate-400" />
                              <span>ผู้รับผิดชอบ: <strong>{inspectorNode.role}</strong></span>
                            </div>
                          )}
                          {inspectorNode.description && (
                            <p className="text-[11px] text-slate-500 bg-slate-50 p-2 rounded-lg mt-1 border border-slate-100">
                              {inspectorNode.description}
                            </p>
                          )}
                        </div>

                        {/* If this node was modified, show Before vs After diff */}
                        {changeGroups.modifiedNodeIds.has(inspectorNode.id) && (
                          <div className="mt-3 pt-2 border-t border-amber-200">
                            <span className="text-[11px] font-bold text-amber-800 flex items-center gap-1 mb-1">
                              <Edit3 className="w-3 h-3 text-amber-600" />
                              การเปลี่ยนแปลงในเวอร์ชันนี้:
                            </span>
                            {getNodeFieldDiffs(
                              prevNodeMap.get(inspectorNode.id),
                              inspectorNode
                            ).map((d, dIdx) => (
                              <div key={dIdx} className="text-xs bg-amber-50 p-1.5 rounded-lg border border-amber-200 mb-1">
                                <span className="font-bold text-slate-800">{d.field}:</span>{' '}
                                <span className="line-through text-rose-600">{d.before}</span>{' '}
                                <span className="text-slate-400">➔</span>{' '}
                                <span className="font-bold text-emerald-700">{d.after}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  /* -------------------------------------------------------- */
                  /* VIEW MODE 2: DETAILED CHANGES DIFF INSPECTION */
                  /* -------------------------------------------------------- */
                  <div className="flex-1 overflow-y-auto p-6 bg-slate-50 min-h-0">
                    <div className="max-w-4xl mx-auto space-y-6">
                      
                      {/* Search Bar & Summary Stats */}
                      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
                        <div className="flex items-center gap-2">
                          <Sliders className="w-5 h-5 text-blue-600" />
                          <div>
                            <h3 className="text-sm font-black text-slate-900">
                              รายงานจุดที่แก้ไข (Change Diff Report)
                            </h3>
                            <p className="text-xs text-slate-500">
                              เปรียบเทียบกับเวอร์ชันก่อนหน้า ({previousSnapshot?.versionLabel || 'ค่าเริ่มต้น'})
                            </p>
                          </div>
                        </div>

                        <div className="relative w-full sm:w-64">
                          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                          <input
                            type="text"
                            value={diffSearchQuery}
                            onChange={(e) => setDiffSearchQuery(e.target.value)}
                            placeholder="ค้นหารายการแก้ไข..."
                            className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-slate-50"
                          />
                        </div>
                      </div>

                      {/* No changes or Base Snapshot banner */}
                      {snapshotChanges.length === 0 ? (
                        <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 shadow-xs">
                          <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
                          <h4 className="text-base font-bold text-slate-900 mb-1">
                            {selectedSnapshot.id.startsWith('ver-base')
                              ? 'เวอร์ชันมาตรฐานระบบ (Master Baseline)'
                              : 'ไม่มีการเปลี่ยนแปลงโครงสร้างกับเวอร์ชันก่อนหน้า'}
                          </h4>
                          <p className="text-xs text-slate-500 max-w-md mx-auto">
                            {selectedSnapshot.id.startsWith('ver-base')
                              ? 'เป็นผังงานมาตรฐานเริ่มต้นจากระบบ SolEn ไม่มีประวัติการแก้ไขก่อนหน้า'
                              : 'เวอร์ชันนี้มีข้อมูลขั้นตอนและเส้นเชื่อมเหมือนกับเวอร์ชันก่อนหน้าอย่างครบถ้วน'}
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-4">
                          
                          {/* 1. Modified Nodes Section */}
                          {changeGroups.modifiedNodes.length > 0 && (
                            <div className="space-y-3">
                              <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                                <Edit3 className="w-4 h-4 text-amber-600" />
                                <span>กล่องขั้นตอนที่มีการแก้ไข ({changeGroups.modifiedNodes.length} จุด)</span>
                              </h4>

                              {changeGroups.modifiedNodes.map((item, idx) => {
                                const prevNode = item.nodeId ? prevNodeMap.get(item.nodeId) : undefined;
                                const currNode = item.nodeId ? nodeMap.get(item.nodeId) : undefined;
                                const diffs = getNodeFieldDiffs(prevNode, currNode);

                                return (
                                  <div
                                    key={item.id || idx}
                                    className="p-4 bg-white rounded-2xl border border-amber-200 shadow-xs hover:border-amber-400 transition-all"
                                  >
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                                      <div className="flex items-center gap-2">
                                        <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                                          {item.code}
                                        </span>
                                        <h5 className="text-sm font-black text-slate-900">
                                          {item.title}
                                        </h5>
                                      </div>
                                      <button
                                        onClick={() => handleLocateChangeOnCanvas(item)}
                                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold transition-colors cursor-pointer self-start sm:self-auto"
                                      >
                                        <Compass className="w-3.5 h-3.5" />
                                        <span>ดูตำแหน่งบนผัง</span>
                                      </button>
                                    </div>

                                    <p className="text-xs text-slate-600 mb-3">
                                      {item.detail}
                                    </p>

                                    {/* Diff Comparison Table */}
                                    {diffs.length > 0 && (
                                      <div className="overflow-x-auto border border-slate-200 rounded-xl">
                                        <table className="w-full text-xs text-left">
                                          <thead className="bg-slate-50 text-[11px] font-bold text-slate-600 border-b border-slate-200">
                                            <tr>
                                              <th className="py-2 px-3">ฟิลด์ที่เปลี่ยน</th>
                                              <th className="py-2 px-3 text-rose-700">ก่อนแก้ไข (Previous)</th>
                                              <th className="py-2 px-3 text-emerald-700">หลังแก้ไข (New Value)</th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-slate-100">
                                            {diffs.map((d, dIdx) => (
                                              <tr key={dIdx} className="hover:bg-slate-50/50">
                                                <td className="py-2 px-3 font-semibold text-slate-700">
                                                  {d.field}
                                                </td>
                                                <td className="py-2 px-3 text-rose-600 bg-rose-50/30">
                                                  {d.before}
                                                </td>
                                                <td className="py-2 px-3 text-emerald-700 font-bold bg-emerald-50/30">
                                                  {d.after}
                                                </td>
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* 2. Added Nodes Section */}
                          {changeGroups.addedNodes.length > 0 && (
                            <div className="space-y-3 pt-2">
                              <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                                <Plus className="w-4 h-4 text-emerald-600" />
                                <span>กล่องขั้นตอนที่เพิ่มเข้ามาใหม่ ({changeGroups.addedNodes.length} กล่อง)</span>
                              </h4>

                              {changeGroups.addedNodes.map((item, idx) => (
                                <div
                                  key={item.id || idx}
                                  className="p-4 bg-white rounded-2xl border border-emerald-200 shadow-xs flex items-center justify-between gap-3"
                                >
                                  <div>
                                    <div className="flex items-center gap-2 mb-1">
                                      <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-900">
                                        {item.code}
                                      </span>
                                      <h5 className="text-sm font-black text-slate-900">
                                        {item.title}
                                      </h5>
                                    </div>
                                    <p className="text-xs text-slate-600">{item.detail}</p>
                                  </div>
                                  <button
                                    onClick={() => handleLocateChangeOnCanvas(item)}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold transition-colors cursor-pointer shrink-0"
                                  >
                                    <Compass className="w-3.5 h-3.5" />
                                    <span>ดูบนผัง</span>
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* 3. Edge Changes Section */}
                          {changeGroups.edgeChanges.length > 0 && (
                            <div className="space-y-3 pt-2">
                              <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                                <Zap className="w-4 h-4 text-blue-600" />
                                <span>เส้นเชื่อมโยงกระบวนการ ({changeGroups.edgeChanges.length} เส้น)</span>
                              </h4>

                              {changeGroups.edgeChanges.map((item, idx) => (
                                <div
                                  key={item.id || idx}
                                  className="p-3.5 bg-white rounded-2xl border border-blue-200 shadow-xs"
                                >
                                  <div className="flex items-center justify-between gap-2 mb-1">
                                    <span className="text-xs font-bold text-blue-900">
                                      {item.code || item.title}
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-600">{item.detail}</p>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* 4. Deleted Nodes Section */}
                          {changeGroups.deletedNodes.length > 0 && (
                            <div className="space-y-3 pt-2">
                              <h4 className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                                <Trash2 className="w-4 h-4 text-rose-600" />
                                <span>กล่องขั้นตอนที่ถูกลบออก ({changeGroups.deletedNodes.length} กล่อง)</span>
                              </h4>

                              {changeGroups.deletedNodes.map((item, idx) => (
                                <div
                                  key={item.id || idx}
                                  className="p-3.5 bg-white rounded-2xl border border-rose-200 shadow-xs"
                                >
                                  <div className="flex items-center gap-2 mb-1">
                                    <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-900 line-through">
                                      {item.code}
                                    </span>
                                    <span className="text-xs font-bold text-slate-800 line-through">
                                      {item.title}
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-500">{item.detail}</p>
                                </div>
                              ))}
                            </div>
                          )}

                        </div>
                      )}

                    </div>
                  </div>
                )}

                {/* -------------------------------------------------------- */}
                {/* FOOTER STATS & INSTRUCTIONS */}
                {/* -------------------------------------------------------- */}
                <div className="px-5 py-2.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 shrink-0">
                  <div className="flex items-center gap-4">
                    <span>
                      จำนวนโหนด: <strong className="text-slate-900">{selectedSnapshot.nodes.length}</strong>
                    </span>
                    <span>·</span>
                    <span>
                      จำนวนเส้นเชื่อม: <strong className="text-slate-900">{selectedSnapshot.edges.length}</strong>
                    </span>
                    <span>·</span>
                    <span>
                      แถบทีม: <strong className="text-slate-900">{selectedSnapshot.swimlanes.length}</strong>
                    </span>
                    <span>·</span>
                    <span className="text-blue-700 font-semibold">
                      จุดเปลี่ยนแปลงในเวอร์ชันนี้: <strong>{snapshotChanges.length} รายการ</strong>
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    * เมื่อกดกู้คืน (Restore) ระบบจะนำโครงสร้างและรายละเอียดของเวอร์ชันนี้มาเป็นผังหลักปัจจุบันทันที
                  </div>
                </div>
              </>
            ) : isSyncingHistory ? (
              <div className="flex-1 flex flex-col items-center justify-center text-slate-500 text-sm gap-3">
                <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                <span>กำลังโหลดประวัติเวอร์ชันและ Replay ไทม์ไลน์จาก Cloud...</span>
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center text-slate-400 text-sm">
                ไม่พบข้อมูลเวอร์ชันในประวัติ
              </div>
            )}
          </div>
        </div>

      </div>

      {/* ============================================================ */}
      {/* RENAME VERSION MODAL OVERLAY */}
      {/* ============================================================ */}
      {editingSnapshotId && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl p-6 w-full max-w-md animate-in zoom-in-95 duration-150 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                  <Edit2 className="w-4 h-4" />
                </div>
                <h3 className="text-base font-black text-slate-900">แก้ไขชื่อเวอร์ชัน</h3>
              </div>
              <button
                onClick={() => setEditingSnapshotId(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  ชื่อเวอร์ชัน (Label) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={editLabelInput}
                  onChange={(e) => setEditLabelInput(e.target.value)}
                  placeholder="เช่น v2.1-CS-3Days หรือ v2.1 (ปรับปรุง SLA)"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-900 font-medium"
                  autoFocus
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  รายละเอียดการปรับปรุง (Summary)
                </label>
                <textarea
                  rows={3}
                  value={editSummaryInput}
                  onChange={(e) => setEditSummaryInput(e.target.value)}
                  placeholder="ระบุสิ่งที่แก้ไขในเวอร์ชันนี้เพื่อบันทึกช่วยจำ..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-blue-500 focus:outline-none text-slate-900 font-medium resize-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setEditingSnapshotId(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 cursor-pointer text-xs"
              >
                ยกเลิก
              </button>
              <button
                onClick={handleSaveEditVersion}
                disabled={!editLabelInput.trim()}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold cursor-pointer text-xs flex items-center gap-1.5 shadow-xs"
              >
                <Save className="w-3.5 h-3.5" />
                <span>บันทึกชื่อเวอร์ชัน</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* MODAL: SUBMIT ROLLBACK APPROVAL REQUEST (To Admin)                 */}
      {/* ------------------------------------------------------------------ */}
      {targetRollbackSnapshot && (
        <div className="fixed inset-0 z-60 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full p-6 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5 text-amber-700" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900">
                    ขออนุมัติย้อนเวอร์ชันผังงาน (Admin Approval)
                  </h3>
                  <p className="text-xs text-slate-500">
                    {sectionMeta.code}: {sectionMeta.title}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTargetRollbackSnapshot(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitRollbackApproval} className="space-y-4">
              {/* Target Version Info Card */}
              <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-950">เป้าหมายที่ต้องการย้อนกลับ:</span>
                  <span className="px-2.5 py-0.5 rounded-md bg-amber-200 text-amber-950 font-black">
                    {targetRollbackSnapshot.versionLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600 text-[11px]">
                  <span>สร้างเมื่อ: {targetRollbackSnapshot.timeFormatted}</span>
                  <span>บันทึกโดย: {targetRollbackSnapshot.authorName}</span>
                </div>
                <div className="pt-1.5 border-t border-amber-200/70 text-[11px] text-amber-900">
                  <strong>💡 นโยบายความปลอดภัยระบบ:</strong> การย้อนกลับไปยังเวอร์ชันเก่าที่ไกลกว่าเวอร์ชันล่าสุด จำเป็นต้องส่งคำขออนุมัติไปยัง Master Admin เพื่อป้องกันผลกระทบต่อผังงานที่ทีมงานใช้งานร่วมกัน (หากเป็นเวอร์ชันก่อนหน้าล่าสุด 1 ก้าว สามารถเปลี่ยนได้ทันทีโดยไม่ต้องขออนุมัติ)
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">
                  ระบุเหตุผลความจำเป็นในการย้อนเวอร์ชัน <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={rollbackReason}
                  onChange={(e) => setRollbackReason(e.target.value)}
                  placeholder="เช่น ผังงานใหม่ยังไม่พร้อมใช้งานในสัปดาห์นี้ ต้องการย้อนกลับไปใช้เวอร์ชันนี้ก่อนเพื่อความต่อเนื่องของทีม..."
                  className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 focus:outline-none text-slate-900 resize-none font-medium"
                  autoFocus
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setTargetRollbackSnapshot(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 font-bold text-xs cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingRollback}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs shadow-md transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  <span>
                    {isSubmittingRollback ? 'กำลังส่งคำขอ...' : 'ส่งคำขออนุมัติไปยัง Admin'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* CUSTOM ULTRA-SLEEK CONFIRMATION MODAL POPUP                  */}
      {/* ============================================================ */}
      {confirmModal && (
        <div className="fixed inset-0 z-[100] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-md w-full overflow-hidden animate-in zoom-in-95 duration-200">
            
            {/* Header Theme according to Action Type */}
            <div
              className={`p-5 text-white flex items-center justify-between relative overflow-hidden ${
                confirmModal.type === 'delete-version'
                  ? 'bg-gradient-to-r from-rose-600 via-red-600 to-rose-700'
                  : confirmModal.type === 'set-master-baseline'
                  ? 'bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-600 text-slate-950'
                  : confirmModal.type === 'reset-all-baseline'
                  ? 'bg-gradient-to-r from-rose-700 to-pink-800'
                  : 'bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700'
              }`}
            >
              <div className="flex items-center gap-3 relative z-10">
                <div
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-md shrink-0 ${
                    confirmModal.type === 'set-master-baseline'
                      ? 'bg-slate-950/10 text-slate-950 ring-2 ring-slate-950/20'
                      : 'bg-white/20 text-white backdrop-blur-xs ring-2 ring-white/30'
                  }`}
                >
                  {confirmModal.type === 'delete-version' && <Trash2 className="w-5 h-5" />}
                  {confirmModal.type === 'set-master-baseline' && <Sparkles className="w-5 h-5" />}
                  {confirmModal.type === 'reset-all-baseline' && <ShieldAlert className="w-5 h-5" />}
                  {confirmModal.type === 'restore-version' && <RotateCcw className="w-5 h-5" />}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider ${
                        confirmModal.type === 'set-master-baseline'
                          ? 'bg-slate-950/20 text-slate-950 border border-slate-950/20'
                          : 'bg-white/20 text-white border border-white/20'
                      }`}
                    >
                      {confirmModal.badgeLabel || 'Confirmation'}
                    </span>
                  </div>
                  <h3
                    className={`text-base font-black tracking-tight mt-0.5 ${
                      confirmModal.type === 'set-master-baseline' ? 'text-slate-950' : 'text-white'
                    }`}
                  >
                    {confirmModal.title}
                  </h3>
                </div>
              </div>

              <button
                onClick={() => setConfirmModal(null)}
                className={`p-1.5 rounded-xl transition-colors cursor-pointer relative z-10 ${
                  confirmModal.type === 'set-master-baseline'
                    ? 'hover:bg-slate-950/10 text-slate-900'
                    : 'hover:bg-white/20 text-white/80'
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4">
              
              {/* Operator Info Pill (คนในระบบเรา) */}
              <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200/90 text-xs">
                <div className="w-9 h-9 rounded-2xl bg-blue-600 text-white font-extrabold flex items-center justify-center text-sm shadow-xs shrink-0 ring-2 ring-blue-500/20">
                  {user?.displayName ? user.displayName.charAt(0).toUpperCase() : 'M'}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-black text-slate-900 truncate">
                      {user?.displayName || user?.username || 'Master Admin'}
                    </span>
                    <span
                      className={`text-[9.5px] font-black px-1.5 py-0.2 rounded ${
                        user?.role === 'admin'
                          ? 'bg-purple-100 text-purple-800 border border-purple-200'
                          : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      }`}
                    >
                      {user?.role === 'admin' ? 'ADMIN' : 'EDITOR'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate mt-0.5">
                    ผู้ดำเนินการในระบบ · {user?.department || 'SolEn Management'}
                  </div>
                </div>
              </div>

              {/* Target Snapshot Details Box (If present) */}
              {confirmModal.snapshot && (
                <div className="p-3.5 rounded-2xl bg-blue-50/60 border border-blue-200/80 text-xs space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-blue-950">ข้อมูลเวอร์ชันเป้าหมาย:</span>
                    <span className="px-2.5 py-0.5 rounded-lg bg-blue-600 text-white font-black text-xs shadow-2xs">
                      {confirmModal.snapshot.versionLabel}
                    </span>
                  </div>
                  <div className="text-slate-700 font-bold line-clamp-2 leading-snug">
                    {confirmModal.snapshot.summary}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1.5 border-t border-blue-200/50">
                    <span>อัปเดตโดย: {confirmModal.snapshot.authorName}</span>
                    <span>{confirmModal.snapshot.nodeCount} โหนด · {confirmModal.snapshot.edgeCount} เส้น</span>
                  </div>
                </div>
              )}

              {/* Message Description */}
              <p className="text-xs text-slate-600 font-medium leading-relaxed">
                {confirmModal.description}
              </p>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setConfirmModal(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 font-bold text-xs transition-all cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={confirmModal.onConfirm}
                  className={`px-5 py-2.5 rounded-xl text-xs font-black transition-all shadow-md flex items-center gap-1.5 cursor-pointer hover:scale-[1.02] ${
                    confirmModal.type === 'delete-version'
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : confirmModal.type === 'set-master-baseline'
                      ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 font-black'
                      : confirmModal.type === 'reset-all-baseline'
                      ? 'bg-rose-700 hover:bg-rose-800 text-white'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  }`}
                >
                  {confirmModal.type === 'delete-version' && <Trash2 className="w-4 h-4" />}
                  {confirmModal.type === 'set-master-baseline' && <Sparkles className="w-4 h-4" />}
                  {confirmModal.type === 'reset-all-baseline' && <ShieldAlert className="w-4 h-4" />}
                  {confirmModal.type === 'restore-version' && <RotateCcw className="w-4 h-4" />}
                  <span>ยืนยันการดำเนินการ</span>
                </button>
              </div>

            </div>

          </div>
        </div>
      )}

      {/* Floating Toast inside Modal */}
      {rollbackToast && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-70 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold shadow-2xl border border-slate-700 flex items-center gap-2 pointer-events-none animate-in fade-in slide-in-from-bottom-2 duration-150">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{rollbackToast}</span>
        </div>
      )}
    </div>
  );
};
