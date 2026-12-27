import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { Header } from './components/Header';
import { FilterBar } from './components/FilterBar';
import { EditToolbar } from './components/EditToolbar';
import { FlowCanvas } from './components/FlowCanvas';
import { DetailPanel } from './components/DetailPanel';
import { WalkthroughMode } from './components/WalkthroughMode';
import { OriginalDiagramModal } from './components/OriginalDiagramModal';
import { NodeEditModal } from './components/NodeEditModal';
import { EdgeEditModal } from './components/EdgeEditModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { MasterOverview } from './components/MasterOverview';
import { MyTeamViewModal } from './components/MyTeamViewModal';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { SectionNavigatorBar } from './components/SectionNavigatorBar';
import { LoginScreen } from './components/LoginScreen';
import { UserPermissionsModal } from './components/UserPermissionsModal';
import { SubmitApprovalModal } from './components/SubmitApprovalModal';
import { ApprovalCenterModal } from './components/ApprovalCenterModal';
import { FlowChatbot } from './components/FlowChatbot';
import { VersionHistoryModal } from './components/VersionHistoryModal';
import { useAuth, isRequestOwnedByUser } from './context/AuthContext';
import { getSectionInitialData, findSectionMetaById } from './data/processData';
import {
  SwimlaneId,
  NodeType,
  ProcessNode,
  ProcessEdge,
  Swimlane,
  HandlePosition,
  SectionId,
  FlowMode,
  getFlowModeFromSectionId,
  getFlowModeShortLabel,
  toModeSectionId,
  FlowApprovalRequest,
  FlowChangeItem,
  FlowVersionSnapshot,
} from './types';
import {
  computeFlowChangesDiff,
  computeApprovalCanvasHighlights,
  mergeApprovalRequestWithMaster,
  getChangeItemKey,
  saveUserSectionDraft,
  loadUserSectionDraft,
  clearUserSectionDraft,
} from './utils/approvalDiff';
import { Send, Eye, CheckCircle2, XCircle, RotateCcw, Sparkles, GitBranch, Check, X, UserCheck } from 'lucide-react';
import { 
  loadSavedNodes, 
  loadSavedEdges, 
  loadSavedSwimlanes, 
  saveProcessData, 
  clearSavedProcessData, 
  getLastSavedTime,
  getSwimlaneIdByY,
  syncNodeConnections,
  exportProcessDataAsJSON,
  parseImportedProcessData,
  SECTION_DIAGRAM_VERSIONS,
  loadSavedFlowMode,
  saveFlowMode,
  saveFlowVersionSnapshot,
  loadFlowVersionHistory,
} from './utils/storage';

export default function App() {
  const {
    user,
    authReady,
    role,
    canEdit,
    isAdmin,
    isGuestMode,
    signOutUser,
    saveSectionFlowToCloud,
    loadSectionFlowFromCloud,
    resetSectionFlowInCloud,
    subscribeToSectionUpdates,
    approvalRequests,
    pendingApprovalsCount,
    submitApprovalRequest,
    reviewApprovalRequest,
    reviewApprovalChangeItems,
    reviewAllUserApprovals,
  } = useAuth();

  // 0. Primary Navigation View (Overview Landing Page vs Section Canvas) & Active Flow Mode (C&I vs Residential)
  const [flowMode, setFlowMode] = useState<FlowMode>(() => loadSavedFlowMode());
  const [currentView, setCurrentView] = useState<'overview' | 'section'>('overview');
  const [currentSectionId, setCurrentSectionId] = useState<SectionId>(() =>
    toModeSectionId('section-1', loadSavedFlowMode())
  );
  const [isPermissionsModalOpen, setIsPermissionsModalOpen] = useState<boolean>(false);
  const [isApprovalCenterOpen, setIsApprovalCenterOpen] = useState<boolean>(false);
  const [isSubmitApprovalOpen, setIsSubmitApprovalOpen] = useState<boolean>(false);
  const [isChatbotOpen, setIsChatbotOpen] = useState<boolean>(false);
  const [previewingApproval, setPreviewingApproval] = useState<FlowApprovalRequest | null>(null);
  const [spotlightApprovalChanges, setSpotlightApprovalChanges] = useState<boolean>(true);

  // 1. Primary Mutable State for Active Section
  const [nodes, setNodes] = useState<ProcessNode[]>(() =>
    loadSavedNodes(toModeSectionId('section-1', loadSavedFlowMode()))
  );
  const [edges, setEdges] = useState<ProcessEdge[]>(() =>
    loadSavedEdges(toModeSectionId('section-1', loadSavedFlowMode()))
  );
  const [swimlanes, setSwimlanes] = useState<Swimlane[]>(() =>
    loadSavedSwimlanes(toModeSectionId('section-1', loadSavedFlowMode()))
  );

  // 2. Editor & View Modes
  const [isEditMode, setIsEditMode] = useState<boolean>(false);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(() =>
    getLastSavedTime(toModeSectionId('section-1', loadSavedFlowMode()))
  );

  // 3. Selection & Filter State
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>(['node-1-1']);
  const selectedNodeId = selectedNodeIds[0] || null;

  const setSelectedNodeId = useCallback((id: string | null) => {
    setSelectedNodeIds((prev) => {
      if (!id) return prev.length === 0 ? prev : [];
      if (prev.length === 1 && prev[0] === id) return prev;
      return [id];
    });
  }, []);

  const handleCanvasSelectNode = useCallback(
    (id: string | null) => {
      setSelectedNodeId(id);
      if (!id) {
        setWalkthroughNodeId(null);
        setForceRightPanelConfigure(false);
      } else {
        setSelectedEdgeId(null);
      }
    },
    [setSelectedNodeId]
  );

  const handleCanvasSelectNodes = useCallback((ids: string[]) => {
    setSelectedNodeIds((prev) => {
      if (prev.length === ids.length && prev.every((v, idx) => v === ids[idx])) {
        return prev;
      }
      return ids;
    });
    if (ids.length === 0) {
      setWalkthroughNodeId(null);
      setForceRightPanelConfigure(false);
    } else {
      setSelectedEdgeId(null);
    }
  }, []);

  const handleWalkthroughStepChange = useCallback(
    (nodeId: string) => {
      setWalkthroughNodeId(nodeId);
      setSelectedNodeId(nodeId);
    },
    [setSelectedNodeId]
  );

  const handleClearForceRightPanelConfigure = useCallback(() => {
    setForceRightPanelConfigure(false);
  }, []);

  const [viewportState, setViewportState] = useState<{
    x: number;
    y: number;
    scale: number;
    centerX: number;
    centerY: number;
  } | null>(null);

  const handleViewportChange = useCallback(
    (vp: { x: number; y: number; scale: number; centerX: number; centerY: number }) => {
      setViewportState((prev) => {
        if (
          prev &&
          Math.abs(prev.x - vp.x) < 0.5 &&
          Math.abs(prev.y - vp.y) < 0.5 &&
          Math.abs(prev.scale - vp.scale) < 0.001 &&
          Math.abs(prev.centerX - vp.centerX) < 0.5 &&
          Math.abs(prev.centerY - vp.centerY) < 0.5
        ) {
          return prev;
        }
        return vp;
      });
    },
    []
  );

  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [editingNode, setEditingNode] = useState<ProcessNode | null>(null);
  const [editingEdge, setEditingEdge] = useState<ProcessEdge | null>(null);
  const [forceRightPanelConfigure, setForceRightPanelConfigure] = useState<boolean>(false);

  const [selectedSwimlane, setSelectedSwimlane] = useState<SwimlaneId | 'all'>('all');
  const [selectedType, setSelectedType] = useState<NodeType | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [highlightLineageMode, setHighlightLineageMode] = useState<'direct' | 'full'>('direct');

  // 4. Modals & Simulation State
  const [isWalkthroughActive, setIsWalkthroughActive] = useState<boolean>(false);
  const [walkthroughNodeId, setWalkthroughNodeId] = useState<string | null>(null);
  const [isOriginalModalOpen, setIsOriginalModalOpen] = useState<boolean>(false);
  const [isSearchModalOpen, setIsSearchModalOpen] = useState<boolean>(false);
  const [isTeamViewModalOpen, setIsTeamViewModalOpen] = useState<boolean>(false);
  const [isVersionHistoryOpen, setIsVersionHistoryOpen] = useState<boolean>(false);
  const [selectedTeamViewId, setSelectedTeamViewId] = useState<string | undefined>(undefined);

  // 5. Confirmation Dialog State
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    isDangerous?: boolean;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  // 6. Undo / Redo History Stack & Clipboard State
  const [history, setHistory] = useState<{
    past: { nodes: ProcessNode[]; edges: ProcessEdge[]; swimlanes: Swimlane[] }[];
    future: { nodes: ProcessNode[]; edges: ProcessEdge[]; swimlanes: Swimlane[] }[];
  }>({
    past: [],
    future: [],
  });
  const gestureSnapshotRef = useRef<{ nodes: ProcessNode[]; edges: ProcessEdge[]; swimlanes: Swimlane[] } | null>(null);
  const lastLocalSaveTimeRef = useRef<number>(0);
  const [clipboardNode, setClipboardNode] = useState<ProcessNode | null>(null);
  const pasteCountRef = useRef<number>(0);
  const [shortcutToast, setShortcutToast] = useState<string | null>(null);
  const toastTimerRef = useRef<NodeJS.Timeout | null>(null);

  const showActionToast = useCallback((msg: string) => {
    setShortcutToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setShortcutToast(null), 2200);
  }, []);

  // Active section configuration and initial data
  const currentSectionMeta = useMemo(() => {
    return findSectionMetaById(currentSectionId);
  }, [currentSectionId]);

  const activeInitialData = useMemo(() => {
    return getSectionInitialData(currentSectionId);
  }, [currentSectionId]);

  const effectiveFlowMode: FlowMode =
    currentView === 'section' ? getFlowModeFromSectionId(currentSectionId) : flowMode;

  // Guarantee flowMode state is always synchronized with currentSectionId when inside a section
  useEffect(() => {
    if (currentView === 'section') {
      const sectionMode = getFlowModeFromSectionId(currentSectionId);
      if (sectionMode !== flowMode) {
        setFlowMode(sectionMode);
        saveFlowMode(sectionMode);
      }
    }
  }, [currentView, currentSectionId, flowMode]);

  // Keep active Approval Preview in sync when items or requests are approved/rejected from ApprovalCenterModal
  useEffect(() => {
    if (!previewingApproval) return;
    const latestReq = approvalRequests.find((r) => r.id === previewingApproval.id);
    if (!latestReq || latestReq.status !== 'pending') {
      const secId = previewingApproval.sectionId;
      setPreviewingApproval(null);
      if (currentSectionId === secId) {
        setNodes(loadSavedNodes(secId));
        setEdges(loadSavedEdges(secId));
        setSwimlanes(loadSavedSwimlanes(secId));
        setIsDirty(false);
      }
      return;
    }

    // Check if individual item statuses changed inside this pending request
    const prevStatuses = (previewingApproval.changesSummary || [])
      .map((c, i) => `${getChangeItemKey(c, i)}:${c.itemStatus || 'pending'}`)
      .join('|');
    const nextStatuses = (latestReq.changesSummary || [])
      .map((c, i) => `${getChangeItemKey(c, i)}:${c.itemStatus || 'pending'}`)
      .join('|');

    if (prevStatuses !== nextStatuses) {
      const refreshedPreview = mergeApprovalRequestWithMaster(
        loadSavedNodes(latestReq.sectionId),
        loadSavedEdges(latestReq.sectionId),
        loadSavedSwimlanes(latestReq.sectionId),
        latestReq
      );
      setPreviewingApproval({
        ...latestReq,
        nodes: refreshedPreview.nodes,
        edges: refreshedPreview.edges,
        swimlanes: refreshedPreview.swimlanes,
      });
      if (currentSectionId === latestReq.sectionId) {
        setNodes(refreshedPreview.nodes);
        setEdges(refreshedPreview.edges);
        setSwimlanes(refreshedPreview.swimlanes);
      }
    }
  }, [approvalRequests, previewingApproval, currentSectionId]);

  // Enforce RBAC: If user does not have Edit permission, immediately exit Edit Mode
  useEffect(() => {
    if (!canEdit && isEditMode) {
      setIsEditMode(false);
      setEditingNode(null);
      setEditingEdge(null);
      setSelectedEdgeId(null);
    }
  }, [canEdit, isEditMode]);

  // Ensure switching users clears Admin preview if not owned by current user, and isolates each user's draft
  const prevUserIdRef = useRef<string | undefined>(user?.id);
  useEffect(() => {
    if (!isAdmin && previewingApproval && !isRequestOwnedByUser(previewingApproval, user)) {
      setPreviewingApproval(null);
    }
    if (prevUserIdRef.current !== user?.id) {
      prevUserIdRef.current = user?.id;
      setPreviewingApproval(null);
      setHistory({ past: [], future: [] });
      setEditingNode(null);
      setEditingEdge(null);

      if (!isAdmin && user?.id) {
        const userDraft = loadUserSectionDraft(user.id, currentSectionId);
        if (userDraft) {
          const mNodes = loadSavedNodes(currentSectionId);
          const mEdges = loadSavedEdges(currentSectionId);
          const mSwimlanes = loadSavedSwimlanes(currentSectionId);
          const diff = computeFlowChangesDiff(
            mNodes,
            mEdges,
            mSwimlanes,
            userDraft.nodes,
            userDraft.edges,
            userDraft.swimlanes
          );
          if (diff.length > 0) {
            setNodes(userDraft.nodes);
            setEdges(userDraft.edges);
            setSwimlanes(userDraft.swimlanes);
            setIsDirty(true);
            return;
          } else {
            clearUserSectionDraft(user.id, currentSectionId);
          }
        }
      }
      setNodes(loadSavedNodes(currentSectionId));
      setEdges(loadSavedEdges(currentSectionId));
      setSwimlanes(loadSavedSwimlanes(currentSectionId));
      setIsDirty(false);
    }
  }, [user?.id, isAdmin, currentSectionId, previewingApproval]);

  // Subscribe to real-time section updates across the organization
  useEffect(() => {
    const unsub = subscribeToSectionUpdates((secId, payload) => {
      if (secId !== currentSectionId) return;
      // Don't interrupt an active pointer drag
      if (gestureSnapshotRef.current) return;
      // Ignore self-echo within 3 seconds of our own local save
      if (Date.now() - lastLocalSaveTimeRef.current < 3000) return;
      // Never overwrite state while user is actively typing in an input or textarea
      const activeTag = document.activeElement?.tagName;
      if (
        activeTag &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(activeTag) ||
          (document.activeElement as HTMLElement | null)?.isContentEditable)
      ) {
        return;
      }
      // Don't overwrite canvas while Admin is previewing a pending approval request
      if (previewingApproval && previewingApproval.sectionId === secId) return;

      // Don't overwrite a Non-Admin User's active unsaved draft on screen!
      // (Master Flow in localStorage is already updated by AuthContext so their live diff stays accurate)
      if (!isAdmin && user?.id) {
        const activeDraft = loadUserSectionDraft(user.id, secId);
        if (isDirty || activeDraft) {
          if (payload?.updatedAt) {
            setLastSavedTime(payload.updatedAt);
          }
          return;
        }
      }

      if (!payload) {
        const initial = getSectionInitialData(currentSectionId);
        setNodes(initial.nodes);
        setEdges(initial.edges);
        setSwimlanes(initial.swimlanes);
        setLastSavedTime(null);
        setIsDirty(false);
        return;
      }

      setNodes(payload.nodes);
      setEdges(payload.edges);
      setSwimlanes(payload.swimlanes);
      if (payload.updatedAt) {
        setLastSavedTime(payload.updatedAt);
      }
      setIsDirty(false);
    });
    return () => unsub();
  }, [
    currentSectionId,
    isAdmin,
    user?.id,
    isDirty,
    previewingApproval,
    subscribeToSectionUpdates,
  ]);

  // Load persisted section data from Organization Server / Cloud Firestore when user authenticates or switches section.
  // Never overwrite Cloud/Server data blindly with local fallback templates!
  useEffect(() => {
    if (!authReady) return;
    // Never overwrite the canvas while previewing a pending approval request for this section!
    if (previewingApproval && previewingApproval.sectionId === currentSectionId) {
      return;
    }
    let cancelled = false;

    const targetVersion = SECTION_DIAGRAM_VERSIONS[currentSectionId];
    const cloudSyncedKey = `solen_cloud_diagram_sync_${currentSectionId}`;

    loadSectionFlowFromCloud(currentSectionId)
      .then((cloudData) => {
        if (cancelled) return;
        // If Admin is currently previewing a pending approval request for this section, don't overwrite the preview
        if (previewingApproval && previewingApproval.sectionId === currentSectionId) {
          return;
        }
        // If Non-Admin User has an active unsaved draft for this section, load their draft on their screen
        if (!isAdmin && user?.id) {
          const existingDraft = loadUserSectionDraft(user.id, currentSectionId);
          if (existingDraft) {
            const mNodes = cloudData ? cloudData.nodes : loadSavedNodes(currentSectionId);
            const mEdges = cloudData ? cloudData.edges : loadSavedEdges(currentSectionId);
            const mSwimlanes = cloudData ? cloudData.swimlanes : loadSavedSwimlanes(currentSectionId);
            const diff = computeFlowChangesDiff(
              mNodes,
              mEdges,
              mSwimlanes,
              existingDraft.nodes,
              existingDraft.edges,
              existingDraft.swimlanes
            );
            if (diff.length > 0) {
              setNodes(existingDraft.nodes);
              setEdges(existingDraft.edges);
              setSwimlanes(existingDraft.swimlanes);
              setIsDirty(true);
              return;
            } else {
              clearUserSectionDraft(user.id, currentSectionId);
            }
          }
        }
        if (!cloudData) {
          const masterNodes = loadSavedNodes(currentSectionId);
          const masterEdges = loadSavedEdges(currentSectionId);
          const masterSwimlanes = loadSavedSwimlanes(currentSectionId);
          setNodes(masterNodes);
          setEdges(masterEdges);
          setSwimlanes(masterSwimlanes);
          setIsDirty(false);
          if (isAdmin) {
            saveSectionFlowToCloud(currentSectionId, masterNodes, masterEdges, masterSwimlanes)
              .then((ok) => {
                if (ok) {
                  localStorage.setItem(cloudSyncedKey, targetVersion);
                }
              })
              .catch(() => {});
          }
          return;
        }
        setNodes(cloudData.nodes);
        setEdges(cloudData.edges);
        setSwimlanes(cloudData.swimlanes);
        saveProcessData(currentSectionId, cloudData.nodes, cloudData.edges, cloudData.swimlanes);
        localStorage.setItem(cloudSyncedKey, targetVersion);
        if (cloudData.updatedAt) {
          setLastSavedTime(cloudData.updatedAt);
        }
        if (isAdmin) {
          const latestSnapshot = loadFlowVersionHistory(currentSectionId)[0];
          if (latestSnapshot) {
            const unversionedDiff = computeFlowChangesDiff(
              latestSnapshot.nodes,
              latestSnapshot.edges,
              latestSnapshot.swimlanes,
              cloudData.nodes,
              cloudData.edges,
              cloudData.swimlanes
            );
            setIsDirty(unversionedDiff.length > 0);
          } else {
            setIsDirty(false);
          }
        } else {
          setIsDirty(false);
        }
      })
      .catch(() => {
        // Fallback to local storage if cloud document is not yet created
      });

    return () => {
      cancelled = true;
    };
  }, [
    authReady,
    user?.id,
    isAdmin,
    canEdit,
    currentSectionId,
    previewingApproval,
    loadSectionFlowFromCloud,
    saveSectionFlowToCloud,
  ]);

  // Helper: Commit all accumulated Admin edits in the current section as ONE single Version Snapshot
  const commitAdminEditVersionIfNeeded = useCallback(
    (
      targetSecId: SectionId,
      curNodes: ProcessNode[],
      curEdges: ProcessEdge[],
      curSwimlanes: Swimlane[],
      tag: string = 'Edit Session'
    ): FlowVersionSnapshot | null => {
      if (!isAdmin) return null;
      const historyList = loadFlowVersionHistory(targetSecId);
      const latestSnapshot = historyList[0];
      const baseNodes = latestSnapshot ? latestSnapshot.nodes : loadSavedNodes(targetSecId);
      const baseEdges = latestSnapshot ? latestSnapshot.edges : loadSavedEdges(targetSecId);
      const baseSwimlanes = latestSnapshot
        ? latestSnapshot.swimlanes
        : loadSavedSwimlanes(targetSecId);
      const diff = computeFlowChangesDiff(
        baseNodes,
        baseEdges,
        baseSwimlanes,
        curNodes,
        curEdges,
        curSwimlanes
      );

      if (diff.length === 0) {
        return null;
      }

      lastLocalSaveTimeRef.current = Date.now();
      const topItems = diff.slice(0, 3).map((d) => (d.code ? `[${d.code}]` : d.title)).join(', ');
      const summary = `ปรับปรุง ${diff.length} จุด: ${topItems}`;

      saveProcessData(targetSecId, curNodes, curEdges, curSwimlanes);
      const newSnapshot = saveFlowVersionSnapshot(targetSecId, {
        authorName: user?.displayName || user?.username || 'Admin Central',
        authorRole: 'admin',
        summary,
        nodes: curNodes,
        edges: curEdges,
        swimlanes: curSwimlanes,
        changeTags: [tag],
        changes: diff,
      });
      setLastSavedTime(getLastSavedTime(targetSecId));
      saveSectionFlowToCloud(targetSecId, curNodes, curEdges, curSwimlanes).catch(() => {});
      return newSnapshot;
    },
    [isAdmin, user, saveSectionFlowToCloud]
  );

  // Section switcher & Cross-Section Navigator
  const handleSelectSection = useCallback((target: SectionId | 'overview', targetNodeId?: string) => {
    if (target === 'overview') {
      if (isEditMode) {
        if (isAdmin && !previewingApproval) {
          const created = commitAdminEditVersionIfNeeded(
            currentSectionId,
            nodes,
            edges,
            swimlanes,
            'Auto Save on Exit'
          );
          if (created) {
            showActionToast(`✅ ออกจากโหมดแก้ไขและสร้างเวอร์ชัน ${created.versionLabel} (${created.changes?.length || 1} จุดที่แก้ไข) เรียบร้อยแล้ว`);
          }
        }
        setIsEditMode(false);
        setSelectedEdgeId(null);
        setIsDirty(false);
      }
      setCurrentView('overview');
      return;
    }

    const targetSectionId = target;
    const targetMode = getFlowModeFromSectionId(targetSectionId);
    if (targetMode !== flowMode) {
      setFlowMode(targetMode);
      saveFlowMode(targetMode);
    }
    setCurrentView('section');

    if (targetSectionId === currentSectionId) {
      if (targetNodeId) {
        setSelectedNodeId(targetNodeId);
      } else if (!selectedNodeId && nodes.length > 0) {
        setSelectedNodeId(nodes[0].id);
      }
      return;
    }

    // Save changes before leaving section (Admin creates 1 Version Snapshot for all edits in this section; User saves to Draft)
    if (isEditMode || isDirty) {
      if (isAdmin && !previewingApproval) {
        const created = commitAdminEditVersionIfNeeded(
          currentSectionId,
          nodes,
          edges,
          swimlanes,
          'Auto Save on Switch'
        );
        if (created) {
          showActionToast(`✅ บันทึกเป็นเวอร์ชัน ${created.versionLabel} สำหรับส่วนงานเดิมเรียบร้อยแล้ว`);
        }
      } else if (!isAdmin && isDirty && user?.id) {
        saveUserSectionDraft(user.id, currentSectionId, nodes, edges, swimlanes);
      }
    }
    if (isEditMode) {
      setIsEditMode(false);
    }
    setPreviewingApproval(null);

    // Load new section dataset (or user's draft if non-Admin has one with substantive changes)
    const rawDraft =
      !isAdmin && user?.id ? loadUserSectionDraft(user.id, targetSectionId) : null;
    const baseNodes = loadSavedNodes(targetSectionId);
    const baseEdges = loadSavedEdges(targetSectionId);
    const baseSwimlanes = loadSavedSwimlanes(targetSectionId);
    let userDraft = rawDraft;
    if (rawDraft && user?.id) {
      const diff = computeFlowChangesDiff(
        baseNodes,
        baseEdges,
        baseSwimlanes,
        rawDraft.nodes,
        rawDraft.edges,
        rawDraft.swimlanes
      );
      if (diff.length === 0) {
        clearUserSectionDraft(user.id, targetSectionId);
        userDraft = null;
      }
    }
    const loadedNodes = userDraft ? userDraft.nodes : baseNodes;
    const loadedEdges = userDraft ? userDraft.edges : baseEdges;
    const loadedSwimlanes = userDraft ? userDraft.swimlanes : baseSwimlanes;
    const loadedSavedTime = getLastSavedTime(targetSectionId);

    setCurrentSectionId(targetSectionId);
    setNodes(loadedNodes);
    setEdges(loadedEdges);
    setSwimlanes(loadedSwimlanes);
    setLastSavedTime(loadedSavedTime);
    setIsDirty(Boolean(userDraft));
    setSelectedEdgeId(null);
    setEditingNode(null);
    setEditingEdge(null);
    setHistory({ past: [], future: [] });
    setIsWalkthroughActive(false);
    setWalkthroughNodeId(null);
    setSelectedSwimlane('all');
    setSelectedType('all');
    setSearchQuery('');

    // Set default target focus
    if (targetNodeId && loadedNodes.some((n) => n.id === targetNodeId)) {
      setSelectedNodeId(targetNodeId);
    } else if (targetSectionId.endsWith('section-5')) {
      setSelectedNodeId('node-5-1');
    } else if (targetSectionId.endsWith('section-4')) {
      setSelectedNodeId('node-4-1');
    } else if (targetSectionId.endsWith('section-3')) {
      setSelectedNodeId('node-3-1');
    } else if (targetSectionId.endsWith('section-2')) {
      setSelectedNodeId('node-2-1');
    } else {
      setSelectedNodeId(loadedNodes[0]?.id || 'node-1-1');
    }
  }, [currentSectionId, flowMode, isEditMode, isDirty, isAdmin, previewingApproval, user?.id, nodes, edges, swimlanes, selectedNodeId, commitAdminEditVersionIfNeeded, showActionToast]);

  // Switch between C&I Mode ('cni') and Residential Mode ('residential')
  const handleSwitchFlowMode = useCallback(
    (newMode: FlowMode) => {
      const actualCurrentMode =
        currentView === 'section' ? getFlowModeFromSectionId(currentSectionId) : flowMode;
      if (newMode === actualCurrentMode && newMode === flowMode && !previewingApproval) {
        return;
      }

      // Save any pending changes in current section as 1 Version before switching mode (only if not in preview mode)
      if ((isEditMode || isDirty) && !previewingApproval) {
        if (isAdmin) {
          commitAdminEditVersionIfNeeded(
            currentSectionId,
            nodes,
            edges,
            swimlanes,
            'Auto Save on Switch'
          );
        } else if (isDirty && user?.id) {
          saveUserSectionDraft(user.id, currentSectionId, nodes, edges, swimlanes);
        }
      }
      if (isEditMode) {
        setIsEditMode(false);
      }

      setFlowMode(newMode);
      saveFlowMode(newMode);
      setPreviewingApproval(null);

      const mappedSectionId = toModeSectionId(currentSectionId, newMode);
      const rawDraft =
        !isAdmin && user?.id ? loadUserSectionDraft(user.id, mappedSectionId) : null;
      const baseNodes = loadSavedNodes(mappedSectionId);
      const baseEdges = loadSavedEdges(mappedSectionId);
      const baseSwimlanes = loadSavedSwimlanes(mappedSectionId);
      let userDraft = rawDraft;
      if (rawDraft && user?.id) {
        const diff = computeFlowChangesDiff(
          baseNodes,
          baseEdges,
          baseSwimlanes,
          rawDraft.nodes,
          rawDraft.edges,
          rawDraft.swimlanes
        );
        if (diff.length === 0) {
          clearUserSectionDraft(user.id, mappedSectionId);
          userDraft = null;
        }
      }

      const loadedNodes = userDraft ? userDraft.nodes : baseNodes;
      const loadedEdges = userDraft ? userDraft.edges : baseEdges;
      const loadedSwimlanes = userDraft ? userDraft.swimlanes : baseSwimlanes;
      const loadedSavedTime = getLastSavedTime(mappedSectionId);

      setCurrentSectionId(mappedSectionId);
      setNodes(loadedNodes);
      setEdges(loadedEdges);
      setSwimlanes(loadedSwimlanes);
      setLastSavedTime(loadedSavedTime);
      setIsDirty(Boolean(userDraft));
      setSelectedNodeId(loadedNodes[0]?.id || null);
      setSelectedEdgeId(null);
      setEditingNode(null);
      setEditingEdge(null);
      setHistory({ past: [], future: [] });
      setIsWalkthroughActive(false);
      setWalkthroughNodeId(null);
      setSelectedSwimlane('all');
      setSelectedType('all');
      setSearchQuery('');

      showActionToast(
        newMode === 'residential'
          ? '🏠 สลับไปยังโหมด Residential (บ้านพักอาศัย) แล้ว'
          : '🏢 สลับไปยังโหมด C&I (Commercial & Industrial) แล้ว'
      );
    },
    [
      currentView,
      flowMode,
      previewingApproval,
      isEditMode,
      isDirty,
      isAdmin,
      user?.id,
      currentSectionId,
      nodes,
      edges,
      swimlanes,
      commitAdminEditVersionIfNeeded,
      showActionToast,
    ]
  );

  // Central persistence router:
  // - Admin: immediately saves to official Master Flow (LocalStorage + Cloud Firestore + Express Server)
  // - Non-Admin User (Editor):
  //   * Node position/dimension adjustments (x, y, width, height) on existing Master nodes are saved directly without requiring Admin Approval.
  //   * All other substantive changes (adding/deleting/modifying nodes, edges, or swimlanes) are staged in User Draft for Admin Approval!
  const commitOrStageFlowUpdate = useCallback(
    (nextNodes: ProcessNode[], nextEdges: ProcessEdge[], nextSwimlanes: Swimlane[]) => {
      lastLocalSaveTimeRef.current = Date.now();
      if (isAdmin) {
        saveProcessData(currentSectionId, nextNodes, nextEdges, nextSwimlanes);
        setLastSavedTime(getLastSavedTime(currentSectionId));
        const historyList = loadFlowVersionHistory(currentSectionId);
        const latestSnapshot = historyList[0];
        if (latestSnapshot) {
          const diff = computeFlowChangesDiff(
            latestSnapshot.nodes,
            latestSnapshot.edges,
            latestSnapshot.swimlanes,
            nextNodes,
            nextEdges,
            nextSwimlanes
          );
          setIsDirty(diff.length > 0);
        } else {
          setIsDirty(false);
        }
        saveSectionFlowToCloud(currentSectionId, nextNodes, nextEdges, nextSwimlanes).catch(
          () => {}
        );
      } else {
        const masterNodes = loadSavedNodes(currentSectionId);
        const masterEdges = loadSavedEdges(currentSectionId);
        const masterSwimlanes = loadSavedSwimlanes(currentSectionId);

        // Sync any node position/dimension adjustments on existing Master nodes immediately without requiring Approval
        const nextNodeMap = new Map<string, ProcessNode>();
        nextNodes.forEach((n) => nextNodeMap.set(n.id, n));

        let positionChangedOnMaster = false;
        const updatedMasterNodes = masterNodes.map((mNode) => {
          const dNode = nextNodeMap.get(mNode.id);
          if (!dNode) return mNode;
          // When a node is moved across teams, this is a substantive change requiring Admin approval.
          // Do not mutate mNode's position on Master into another lane's territory until approved!
          if (dNode.swimlaneId && dNode.swimlaneId !== mNode.swimlaneId) {
            return mNode;
          }
          const nextX = Math.round(dNode.x);
          const nextY = Math.round(dNode.y);
          const nextW = Math.round(dNode.width || 190);
          const nextH = Math.round(dNode.height || 88);
          if (
            Math.round(mNode.x) !== nextX ||
            Math.round(mNode.y) !== nextY ||
            Math.round(mNode.width || 190) !== nextW ||
            Math.round(mNode.height || 88) !== nextH
          ) {
            positionChangedOnMaster = true;
            return {
              ...mNode,
              x: nextX,
              y: nextY,
              width: nextW,
              height: nextH,
            };
          }
          return mNode;
        });

        const nextEdgeMap = new Map<string, ProcessEdge>();
        nextEdges.forEach((e) => nextEdgeMap.set(e.id, e));
        const updatedMasterEdges = masterEdges.map((mEdge) => {
          const dEdge = nextEdgeMap.get(mEdge.id);
          if (!dEdge) return mEdge;
          const mRatio = mEdge.labelRatio;
          const dRatio = dEdge.labelRatio;
          const mOffX = mEdge.labelOffset?.x || 0;
          const mOffY = mEdge.labelOffset?.y || 0;
          const dOffX = dEdge.labelOffset?.x || 0;
          const dOffY = dEdge.labelOffset?.y || 0;
          if (mRatio !== dRatio || mOffX !== dOffX || mOffY !== dOffY) {
            positionChangedOnMaster = true;
            return {
              ...mEdge,
              labelRatio: dEdge.labelRatio,
              labelOffset: dEdge.labelOffset,
            };
          }
          return mEdge;
        });

        const nextLaneMap = new Map<string, Swimlane>();
        nextSwimlanes.forEach((s) => nextLaneMap.set(s.id, s));
        const updatedMasterSwimlanes = masterSwimlanes.map((mLane) => {
          const dLane = nextLaneMap.get(mLane.id);
          if (!dLane) return mLane;
          const mHX = mLane.headerX ?? 12;
          const mHY = mLane.headerY ?? 10;
          const dHX = dLane.headerX ?? 12;
          const dHY = dLane.headerY ?? 10;
          const mHW = mLane.headerWidth;
          const dHW = dLane.headerWidth;
          if (mHX !== dHX || mHY !== dHY || mHW !== dHW) {
            positionChangedOnMaster = true;
            return {
              ...mLane,
              headerX: dLane.headerX,
              headerY: dLane.headerY,
              headerWidth: dLane.headerWidth,
            };
          }
          return mLane;
        });

        if (positionChangedOnMaster) {
          saveProcessData(
            currentSectionId,
            updatedMasterNodes,
            updatedMasterEdges,
            updatedMasterSwimlanes
          );
          setLastSavedTime(getLastSavedTime(currentSectionId));
          saveSectionFlowToCloud(
            currentSectionId,
            updatedMasterNodes,
            updatedMasterEdges,
            updatedMasterSwimlanes
          ).catch(() => {});
        }

        // Check if there are any substantive changes requiring Admin Approval
        const remainingChanges = computeFlowChangesDiff(
          updatedMasterNodes,
          updatedMasterEdges,
          updatedMasterSwimlanes,
          nextNodes,
          nextEdges,
          nextSwimlanes
        );

        if (remainingChanges.length > 0) {
          if (user?.id) {
            saveUserSectionDraft(user.id, currentSectionId, nextNodes, nextEdges, nextSwimlanes);
          }
          setIsDirty(true);
        } else {
          if (user?.id) {
            clearUserSectionDraft(user.id, currentSectionId);
          }
          setIsDirty(false);
        }
      }
    },
    [isAdmin, currentSectionId, user?.id, saveSectionFlowToCloud]
  );

  // Compute live diff between Master Flow and current Non-Admin User's edited state
  const currentDraftChanges = useMemo(() => {
    if (isAdmin) return [];
    const masterNodes = loadSavedNodes(currentSectionId);
    const masterEdges = loadSavedEdges(currentSectionId);
    const masterSwimlanes = loadSavedSwimlanes(currentSectionId);
    return computeFlowChangesDiff(
      masterNodes,
      masterEdges,
      masterSwimlanes,
      nodes,
      edges,
      swimlanes
    );
  }, [isAdmin, currentSectionId, nodes, edges, swimlanes]);

  // Compute Canvas Highlights for Added / Updated Edges & Nodes ONLY during Admin Approval Preview
  const approvalHighlights = useMemo(() => {
    if (previewingApproval) {
      const masterNodes = loadSavedNodes(previewingApproval.sectionId);
      const masterEdges = loadSavedEdges(previewingApproval.sectionId);
      return computeApprovalCanvasHighlights(
        masterNodes,
        masterEdges,
        nodes,
        edges,
        previewingApproval.changesSummary || [],
        spotlightApprovalChanges
      );
    }
    return null;
  }, [previewingApproval, spotlightApprovalChanges, nodes, edges]);

  // Push current snapshot into history before mutation
  const pushHistory = useCallback(
    (prevNodes: ProcessNode[], prevEdges: ProcessEdge[], prevSwimlanes: Swimlane[] = swimlanes) => {
      setHistory((prev) => ({
        past: [
          ...prev.past.slice(-30),
          {
            nodes: prevNodes.map((n) => ({ ...n })),
            edges: prevEdges.map((e) => ({ ...e })),
            swimlanes: prevSwimlanes.map((s) => ({ ...s })),
          },
        ],
        future: [],
      }));
    },
    [swimlanes]
  );

  // Undo Handler (Ctrl+Z)
  const handleUndo = useCallback(() => {
    if (history.past.length === 0) return;
    const previous = history.past[history.past.length - 1];
    const newPast = history.past.slice(0, -1);

    setHistory((prev) => ({
      past: newPast,
      future: [{ nodes, edges, swimlanes }, ...prev.future],
    }));

    const nextSwimlanes = previous.swimlanes || swimlanes;
    setNodes(previous.nodes);
    setEdges(previous.edges);
    if (previous.swimlanes) {
      setSwimlanes(previous.swimlanes);
    }
    commitOrStageFlowUpdate(previous.nodes, previous.edges, nextSwimlanes);
    showActionToast('↩ ย้อนกลับ (Undo: Ctrl+Z)');
  }, [history, nodes, edges, swimlanes, commitOrStageFlowUpdate, showActionToast]);

  // Redo Handler (Ctrl+Y / Ctrl+Shift+Z)
  const handleRedo = useCallback(() => {
    if (history.future.length === 0) return;
    const next = history.future[0];
    const newFuture = history.future.slice(1);

    setHistory((prev) => ({
      past: [...prev.past, { nodes, edges, swimlanes }],
      future: newFuture,
    }));

    const nextSwimlanes = next.swimlanes || swimlanes;
    setNodes(next.nodes);
    setEdges(next.edges);
    if (next.swimlanes) {
      setSwimlanes(next.swimlanes);
    }
    commitOrStageFlowUpdate(next.nodes, next.edges, nextSwimlanes);
    showActionToast('↪ ทำซ้ำ (Redo: Ctrl+Y)');
  }, [history, nodes, edges, swimlanes, commitOrStageFlowUpdate, showActionToast]);

  // Node Map for lookups
  const nodeMap = useMemo(() => {
    const map = new Map<string, ProcessNode>();
    nodes.forEach((n) => map.set(n.id, n));
    return map;
  }, [nodes]);

  // Selected Node & Edge Objects
  const selectedNode = useMemo(() => {
    const activeId = walkthroughNodeId || selectedNodeId;
    return nodes.find((n) => n.id === activeId) || null;
  }, [nodes, selectedNodeId, walkthroughNodeId]);

  const selectedEdge = useMemo(() => {
    if (!selectedEdgeId) return null;
    return edges.find((e) => e.id === selectedEdgeId) || null;
  }, [edges, selectedEdgeId]);

  // Filtered node IDs based on search and filters
  const filteredNodeIds = useMemo(() => {
    return nodes.filter((node) => {
      if (selectedSwimlane !== 'all' && node.swimlaneId !== selectedSwimlane) return false;
      if (selectedType !== 'all' && node.type !== selectedType) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = node.title.toLowerCase().includes(q);
        const matchCode = node.code.toLowerCase().includes(q);
        const matchDesc = node.description.toLowerCase().includes(q);
        const matchTools = node.tools?.some((t) => t.toLowerCase().includes(q));
        const matchOutputs = node.outputs?.some((o) => o.toLowerCase().includes(q));
        if (!matchTitle && !matchCode && !matchDesc && !matchTools && !matchOutputs) {
          return false;
        }
      }
      return true;
    }).map((n) => n.id);
  }, [nodes, selectedSwimlane, selectedType, searchQuery]);

  // Trace Process: Lineage calculation (Upstream & Downstream)
  const { upstreamNodeIds, downstreamNodeIds, activeEdgeIds } = useMemo(() => {
    const activeId = walkthroughNodeId || selectedNodeId;
    if (!activeId) {
      return {
        upstreamNodeIds: new Set<string>(),
        downstreamNodeIds: new Set<string>(),
        activeEdgeIds: new Set<string>(),
      };
    }

    const upSet = new Set<string>();
    const downSet = new Set<string>();
    const edgeSet = new Set<string>();

    if (highlightLineageMode === 'direct') {
      // Direct parents & children
      edges.forEach((edge) => {
        if (edge.target === activeId) {
          upSet.add(edge.source);
          edgeSet.add(edge.id);
        }
        if (edge.source === activeId) {
          downSet.add(edge.target);
          edgeSet.add(edge.id);
        }
      });
    } else {
      // Full ancestry traversal
      const queueUp: string[] = [activeId];
      const visitedUp = new Set<string>([activeId]);
      while (queueUp.length > 0) {
        const curr = queueUp.shift()!;
        edges.forEach((edge) => {
          if (edge.target === curr) {
            edgeSet.add(edge.id);
            if (!visitedUp.has(edge.source)) {
              visitedUp.add(edge.source);
              upSet.add(edge.source);
              queueUp.push(edge.source);
            }
          }
        });
      }

      const queueDown: string[] = [activeId];
      const visitedDown = new Set<string>([activeId]);
      while (queueDown.length > 0) {
        const curr = queueDown.shift()!;
        edges.forEach((edge) => {
          if (edge.source === curr) {
            edgeSet.add(edge.id);
            if (!visitedDown.has(edge.target)) {
              visitedDown.add(edge.target);
              downSet.add(edge.target);
              queueDown.push(edge.target);
            }
          }
        });
      }
    }

    return {
      upstreamNodeIds: upSet,
      downstreamNodeIds: downSet,
      activeEdgeIds: edgeSet,
    };
  }, [walkthroughNodeId, selectedNodeId, highlightLineageMode, edges]);

  // Update node position (captures pre-drag state on first move so Ctrl+Z undoes the entire drag cleanly)
  const handleUpdateNodePosition = useCallback(
    (
      nodeId: string,
      x: number,
      y: number,
      commitHistory = true,
      targetSwimlaneId?: SwimlaneId
    ) => {
      if (!canEdit || previewingApproval) return;
      if (!isEditMode) {
        setIsEditMode(true);
      }
      if (!commitHistory) {
        if (!gestureSnapshotRef.current) {
          gestureSnapshotRef.current = {
            nodes: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            swimlanes: swimlanes.map((s) => ({ ...s })),
          };
        }
      } else {
        if (gestureSnapshotRef.current) {
          pushHistory(
            gestureSnapshotRef.current.nodes,
            gestureSnapshotRef.current.edges,
            gestureSnapshotRef.current.swimlanes
          );
          gestureSnapshotRef.current = null;
        } else {
          pushHistory(nodes, edges, swimlanes);
        }
      }
      const nextNodes = nodes.map((n) => {
        if (n.id === nodeId) {
          return {
            ...n,
            x: Math.round(x),
            y: Math.round(y),
            ...(targetSwimlaneId ? { swimlaneId: targetSwimlaneId } : {}),
          };
        }
        return n;
      });
      setNodes(nextNodes);
      if (commitHistory) {
        commitOrStageFlowUpdate(nextNodes, edges, swimlanes);
      }
    },
    [isEditMode, canEdit, previewingApproval, nodes, edges, swimlanes, pushHistory, commitOrStageFlowUpdate]
  );

  // Update position of multiple nodes together (for multi-selection drag & arrow nudging)
  const handleUpdateMultipleNodesPositions = useCallback(
    (
      updates: { nodeId: string; x: number; y: number; targetSwimlaneId?: SwimlaneId }[],
      commitHistory = true
    ) => {
      if (!canEdit || previewingApproval || updates.length === 0) return;
      if (!isEditMode) {
        setIsEditMode(true);
      }
      if (!commitHistory) {
        if (!gestureSnapshotRef.current) {
          gestureSnapshotRef.current = {
            nodes: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            swimlanes: swimlanes.map((s) => ({ ...s })),
          };
        }
      } else {
        if (gestureSnapshotRef.current) {
          pushHistory(
            gestureSnapshotRef.current.nodes,
            gestureSnapshotRef.current.edges,
            gestureSnapshotRef.current.swimlanes
          );
          gestureSnapshotRef.current = null;
        } else {
          pushHistory(nodes, edges, swimlanes);
        }
      }

      const updatesMap = new Map(updates.map((u) => [u.nodeId, u]));
      const nextNodes = nodes.map((n) => {
        const up = updatesMap.get(n.id);
        if (up) {
          return {
            ...n,
            x: Math.round(up.x),
            y: Math.round(up.y),
            ...(up.targetSwimlaneId ? { swimlaneId: up.targetSwimlaneId } : {}),
          };
        }
        return n;
      });

      setNodes(nextNodes);
      if (commitHistory) {
        commitOrStageFlowUpdate(nextNodes, edges, swimlanes);
      }
    },
    [isEditMode, canEdit, previewingApproval, nodes, edges, swimlanes, pushHistory, commitOrStageFlowUpdate]
  );

  // Update swimlanes height & positions (and shift nodes in lower swimlanes)
  const handleUpdateSwimlanes = useCallback(
    (updatedSwimlanes: Swimlane[], updatedNodes?: ProcessNode[], commitHistory = true) => {
      if (!isEditMode || !canEdit) return;
      if (!commitHistory) {
        if (!gestureSnapshotRef.current) {
          gestureSnapshotRef.current = {
            nodes: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            swimlanes: swimlanes.map((s) => ({ ...s })),
          };
        }
      } else {
        if (gestureSnapshotRef.current) {
          pushHistory(
            gestureSnapshotRef.current.nodes,
            gestureSnapshotRef.current.edges,
            gestureSnapshotRef.current.swimlanes
          );
          gestureSnapshotRef.current = null;
        } else {
          pushHistory(nodes, edges, swimlanes);
        }
      }
      setSwimlanes(updatedSwimlanes);
      const nextNodes = updatedNodes || nodes;
      if (updatedNodes) {
        setNodes(updatedNodes);
      }
      if (commitHistory) {
        commitOrStageFlowUpdate(nextNodes, edges, updatedSwimlanes);
      }
    },
    [isEditMode, canEdit, nodes, edges, swimlanes, pushHistory, commitOrStageFlowUpdate]
  );

  // Update node box dimensions (width & height)
  const handleUpdateNodeDimensions = useCallback(
    (nodeId: string, width: number, height: number, commitHistory = true) => {
      if (!isEditMode || !canEdit) return;
      if (!commitHistory) {
        if (!gestureSnapshotRef.current) {
          gestureSnapshotRef.current = {
            nodes: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            swimlanes: swimlanes.map((s) => ({ ...s })),
          };
        }
      } else {
        if (gestureSnapshotRef.current) {
          pushHistory(
            gestureSnapshotRef.current.nodes,
            gestureSnapshotRef.current.edges,
            gestureSnapshotRef.current.swimlanes
          );
          gestureSnapshotRef.current = null;
        } else {
          pushHistory(nodes, edges, swimlanes);
        }
      }
      const nextNodes = nodes.map((n) =>
        n.id === nodeId
          ? { ...n, width: Math.round(width), height: Math.round(height) }
          : n
      );
      setNodes(nextNodes);
      if (commitHistory) {
        commitOrStageFlowUpdate(nextNodes, edges, swimlanes);
      }
    },
    [isEditMode, canEdit, nodes, edges, swimlanes, pushHistory, commitOrStageFlowUpdate]
  );

  // Create or Reconnect edge handler
  const handleCreateEdge = useCallback(
    (sourceId: string, targetId: string, sourceHandle?: HandlePosition, targetHandle?: HandlePosition) => {
      if (!isEditMode || !canEdit) return;
      if (sourceId === targetId) return;

      const existingEdge = edges.find((e) => e.source === sourceId && e.target === targetId);
      if (existingEdge) {
        pushHistory(nodes, edges, swimlanes);
        const updatedEdges = edges.map((e) =>
          e.id === existingEdge.id
            ? {
                ...e,
                sourceHandle: sourceHandle || e.sourceHandle || 'right',
                targetHandle: targetHandle || e.targetHandle || 'left',
                waypoints: undefined,
                routeType: undefined,
              }
            : e
        );
        setEdges(updatedEdges);
        setSelectedEdgeId(existingEdge.id);
        commitOrStageFlowUpdate(nodes, updatedEdges, swimlanes);
        showActionToast(
          isAdmin
            ? '🔄 อัปเดตจุดเชื่อมต่อของเส้นเรียบร้อยแล้ว'
            : '🔄 อัปเดตจุดเชื่อมต่อในร่างแก้ไขแล้ว (กด "ส่งขออนุมัติ" เมื่อแก้ไขเสร็จ)'
        );
        return;
      }

      pushHistory(nodes, edges, swimlanes);

      const newEdgeId = `edge-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const newEdge: ProcessEdge = {
        id: newEdgeId,
        source: sourceId,
        target: targetId,
        sourceHandle: sourceHandle || 'right',
        targetHandle: targetHandle || 'left',
        type: 'default',
        label: undefined,
      };

      const updatedEdges = [...edges, newEdge];
      const updatedNodes = syncNodeConnections(nodes, updatedEdges);

      setEdges(updatedEdges);
      setNodes(updatedNodes);
      setSelectedEdgeId(newEdgeId);
      commitOrStageFlowUpdate(updatedNodes, updatedEdges, swimlanes);
    },
    [isEditMode, canEdit, nodes, edges, swimlanes, isAdmin, pushHistory, commitOrStageFlowUpdate, showActionToast]
  );

  // Live / Interactive Edge Update (when dragging edge segments, reconnecting endpoints, or editing label on canvas)
  const handleUpdateEdge = useCallback(
    (edgeId: string, updates: Partial<ProcessEdge>, commitHistory = true) => {
      if (!isEditMode || !canEdit) return;
      if (!commitHistory) {
        if (!gestureSnapshotRef.current) {
          gestureSnapshotRef.current = {
            nodes: nodes.map((n) => ({ ...n })),
            edges: edges.map((e) => ({ ...e })),
            swimlanes: swimlanes.map((s) => ({ ...s })),
          };
        }
      } else {
        if (gestureSnapshotRef.current) {
          pushHistory(
            gestureSnapshotRef.current.nodes,
            gestureSnapshotRef.current.edges,
            gestureSnapshotRef.current.swimlanes
          );
          gestureSnapshotRef.current = null;
        } else {
          pushHistory(nodes, edges, swimlanes);
        }
      }

      const nextEdges = edges.map((e) => (e.id === edgeId ? { ...e, ...updates } : e));
      setEdges(nextEdges);

      if (commitHistory) {
        const updatedNodes = syncNodeConnections(nodes, nextEdges);
        setNodes(updatedNodes);
        commitOrStageFlowUpdate(updatedNodes, nextEdges, swimlanes);
      }
    },
    [isEditMode, canEdit, nodes, edges, swimlanes, pushHistory, commitOrStageFlowUpdate]
  );

  // Select Edge (activates inline diagrams.net toolbar on canvas + 1-click style panel)
  const handleSelectEdge = useCallback((edgeId: string | null) => {
    setSelectedEdgeId(edgeId);
    if (edgeId) {
      setSelectedNodeId(null);
      setWalkthroughNodeId(null);
      setForceRightPanelConfigure(false);
    } else {
      setEditingEdge(null);
    }
  }, []);

  // Add Node handler (spawns right in the center of current viewport view where user is currently looking)
  const handleAddNode = useCallback(
    (type: NodeType, swimlaneId?: SwimlaneId) => {
      if (!canEdit) return;
      pushHistory(nodes, edges, swimlanes);

      const nodeW = type === 'decision' ? 200 : 190;
      const nodeH = type === 'decision' ? 120 : 88;

      // Smart X and Y placement directly at the user's current viewport screen center
      let targetX = viewportState ? Math.round(viewportState.centerX - nodeW / 2) : 340;
      let targetY = viewportState ? Math.round(viewportState.centerY - nodeH / 2) : 100;

      const resolvedLaneId =
        swimlaneId ||
        (selectedNode ? selectedNode.swimlaneId : undefined) ||
        (selectedSwimlane !== 'all' ? selectedSwimlane : undefined) ||
        swimlanes.find((l) => targetY >= l.y && targetY < l.y + l.height)?.id ||
        swimlanes[0]?.id;

      const targetLane =
        swimlanes.find((l) => l.id === resolvedLaneId) ||
        swimlanes[0] || {
          id: 'customer',
          y: 0,
          height: 180,
        };

      if (swimlaneId) {
        targetY = Math.round(targetLane.y + targetLane.height / 2 - nodeH / 2);
      } else {
        targetY = Math.max(targetLane.y + 15, Math.min(targetLane.y + targetLane.height - nodeH - 15, targetY));
      }

      targetX = Math.max(40, targetX);

      // Prevent exact overlap with pre-existing nodes
      let attempts = 0;
      while (nodes.some((n) => Math.abs(n.x - targetX) < 40 && Math.abs(n.y - targetY) < 40)) {
        targetX += 30;
        targetY += 30;
        attempts++;
        if (attempts > 8) break;
      }

      const highestCodeNum = nodes.reduce((max, n) => {
        const parts = n.code.split('.');
        const last = parseInt(parts[parts.length - 1], 10);
        return isNaN(last) ? max : Math.max(max, last);
      }, 0);

      const sectionNum = currentSectionId.replace(/^(res-)?section-/, '');
      const newCode = `S${sectionNum}.${highestCodeNum + 1}`;
      const newNodeId = `node-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

      const defaultTitleByType: Record<NodeType, string> = {
        process: `ขั้นตอนใหม่ ${newCode}`,
        decision: `เงื่อนไขตัดสินใจ ${newCode}?`,
        start: `จุดเริ่มต้น ${newCode}`,
        end: `สิ้นสุดกระบวนการ ${newCode}`,
        handoff: `ส่งต่อ Section ถัดไป ${newCode}`,
        document: `เอกสาร/ข้อมูล ${newCode}`,
        tool: `ระบบสนับสนุน ${newCode}`,
      };

      const newNode: ProcessNode = {
        id: newNodeId,
        sectionId: currentSectionId,
        code: newCode,
        title: defaultTitleByType[type] || `ขั้นตอนใหม่ ${newCode}`,
        titleEn: `New Step ${newCode}`,
        type,
        swimlaneId: targetLane.id,
        x: targetX,
        y: targetY,
        width: nodeW,
        height: nodeH,
        description: 'กรุณาระบุรายละเอียดกิจกรรมและวัตถุประสงค์ของขั้นตอนนี้ทางแผงตั้งค่าด้านขวา',
        upstreamIds: [],
        downstreamIds: [],
        tools: [],
        inputs: [],
        outputs: [],
        businessRules: [],
      };

      const nextNodes = [...nodes, newNode];
      setNodes(nextNodes);
      setSelectedEdgeId(null);
      setSelectedNodeIds([newNodeId]);
      if (!isEditMode) {
        setIsEditMode(true);
      }
      setForceRightPanelConfigure(true);
      commitOrStageFlowUpdate(nextNodes, edges, swimlanes);
      showActionToast(
        isAdmin
          ? `✨ สร้างกล่องใหม่ [${newCode}] "${newNode.title}" ในจุดรับชมปัจจุบันแล้ว — แก้ไขรายละเอียดทางขวา`
          : `✨ สร้างกล่องใหม่ [${newCode}] ในร่างแก้ไขแล้ว — เมื่อปรับเสร็จให้กด "ส่งขออนุมัติ"`
      );
    },
    [
      canEdit,
      isAdmin,
      nodes,
      edges,
      swimlanes,
      selectedNode,
      selectedSwimlane,
      currentSectionId,
      isEditMode,
      viewportState,
      pushHistory,
      commitOrStageFlowUpdate,
      showActionToast,
    ]
  );

  // Save Node from Right-Side Panel or Modal
  const handleSaveNode = useCallback(
    (updatedNode: ProcessNode) => {
      pushHistory(nodes, edges, swimlanes);
      const nextNodes = nodes.map((n) => (n.id === updatedNode.id ? updatedNode : n));
      setNodes(nextNodes);
      setEditingNode(null);
      commitOrStageFlowUpdate(nextNodes, edges, swimlanes);
    },
    [nodes, edges, swimlanes, pushHistory, commitOrStageFlowUpdate]
  );

  // Duplicate Node from Right-Side Panel, Toolbar, or Ctrl+D
  const handleDuplicateNode = useCallback((sourceNode: ProcessNode) => {
    pushHistory(nodes, edges, swimlanes);
    const highestCodeNum = nodes.reduce((max, n) => {
      const parts = n.code.split('.');
      const last = parseInt(parts[parts.length - 1], 10);
      return isNaN(last) ? max : Math.max(max, last);
    }, 0);
    const sectionNum = currentSectionId.replace('section-', '');
    const newCode = `${sectionNum}.${String(highestCodeNum + 1).padStart(2, '0')}`;
    const newNodeId = `node-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const clonedNode: ProcessNode = {
      ...sourceNode,
      id: newNodeId,
      code: newCode,
      title: `${sourceNode.title} (สำเนา)`,
      x: sourceNode.x + 220,
      y: sourceNode.y,
      upstreamIds: [],
      downstreamIds: [],
    };

    const nextNodes = [...nodes, clonedNode];
    setNodes(nextNodes);
    setSelectedEdgeId(null);
    setSelectedNodeId(newNodeId);
    if (!isEditMode) {
      setIsEditMode(true);
    }
    setForceRightPanelConfigure(true);
    commitOrStageFlowUpdate(nextNodes, edges, swimlanes);
    showActionToast(`📑 ทำสำเนาโหนด [${newCode}] เรียบร้อยแล้ว (Ctrl+D)`);
  }, [nodes, edges, swimlanes, currentSectionId, isEditMode, pushHistory, commitOrStageFlowUpdate, showActionToast]);

  // Copy Node to Clipboard (Ctrl+C)
  const handleCopyNode = useCallback(() => {
    if (!selectedNode) return;
    setClipboardNode({
      ...selectedNode,
      tools: selectedNode.tools ? [...selectedNode.tools] : [],
      inputs: selectedNode.inputs ? [...selectedNode.inputs] : [],
      outputs: selectedNode.outputs ? [...selectedNode.outputs] : [],
      businessRules: selectedNode.businessRules ? [...selectedNode.businessRules] : [],
    });
    pasteCountRef.current = 0;
    showActionToast(`📋 คัดลอกโหนด [${selectedNode.code}] "${selectedNode.title.slice(0, 28)}" แล้ว (กด Ctrl+V เพื่อวาง)`);
  }, [selectedNode, showActionToast]);

  // Paste Node from Clipboard (Ctrl+V)
  const handlePasteNode = useCallback(() => {
    if (!canEdit || !clipboardNode) return;
    pushHistory(nodes, edges, swimlanes);

    pasteCountRef.current += 1;
    const offset = pasteCountRef.current * 45;

    const highestCodeNum = nodes.reduce((max, n) => {
      const parts = n.code.split('.');
      const last = parseInt(parts[parts.length - 1], 10);
      return isNaN(last) ? max : Math.max(max, last);
    }, 0);
    const sectionNum = currentSectionId.replace(/^(res-)?section-/, '');
    const newCode = `${sectionNum}.${String(highestCodeNum + 1).padStart(2, '0')}`;
    const newNodeId = `node-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    // Ensure target swimlane exists in current section; fallback to first swimlane
    const matchingLane = swimlanes.find((l) => l.id === clipboardNode.swimlaneId) || swimlanes[0];
    const targetY =
      matchingLane.id === clipboardNode.swimlaneId
        ? clipboardNode.y + offset
        : matchingLane.y + 45;

    const pastedNode: ProcessNode = {
      ...clipboardNode,
      id: newNodeId,
      code: newCode,
      sectionId: currentSectionId,
      swimlaneId: matchingLane.id,
      title: clipboardNode.title.endsWith('(สำเนา)')
        ? clipboardNode.title
        : `${clipboardNode.title} (สำเนา)`,
      x: clipboardNode.x + offset,
      y: targetY,
      upstreamIds: [],
      downstreamIds: [],
    };

    const nextNodes = [...nodes, pastedNode];
    setNodes(nextNodes);
    setSelectedEdgeId(null);
    setSelectedNodeId(newNodeId);
    if (!isEditMode) {
      setIsEditMode(true);
    }
    setForceRightPanelConfigure(true);
    commitOrStageFlowUpdate(nextNodes, edges, swimlanes);
    showActionToast(`📌 วางโหนดใหม่ [${newCode}] เรียบร้อยแล้ว (Ctrl+V)`);
  }, [canEdit, clipboardNode, nodes, edges, swimlanes, currentSectionId, isEditMode, pushHistory, commitOrStageFlowUpdate, showActionToast]);

  // Delete Node(s)
  const handleDeleteNodes = useCallback(
    (nodeIds: string[]) => {
      if (!nodeIds || nodeIds.length === 0) return;
      const idsSet = new Set(nodeIds);
      pushHistory(nodes, edges, swimlanes);

      const updatedEdges = edges.filter((e) => !idsSet.has(e.source) && !idsSet.has(e.target));
      const filteredNodes = nodes.filter((n) => !idsSet.has(n.id));
      const updatedNodes = syncNodeConnections(filteredNodes, updatedEdges);

      setNodes(updatedNodes);
      setEdges(updatedEdges);
      setSelectedNodeIds([]);
      setEditingNode(null);
      commitOrStageFlowUpdate(updatedNodes, updatedEdges, swimlanes);
      showActionToast(
        nodeIds.length === 1
          ? `🗑️ ลบโหนดเรียบร้อยแล้ว (กด Ctrl+Z เพื่อกู้คืน)`
          : `🗑️ ลบโหนดที่เลือกทั้ง ${nodeIds.length} กล่องเรียบร้อยแล้ว (กด Ctrl+Z เพื่อกู้คืน)`
      );
    },
    [nodes, edges, swimlanes, pushHistory, commitOrStageFlowUpdate, showActionToast]
  );

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      handleDeleteNodes([nodeId]);
    },
    [handleDeleteNodes]
  );

  // Cut Node (Ctrl+X)
  const handleCutNode = useCallback(() => {
    if (!canEdit || !selectedNode) return;
    setClipboardNode({ ...selectedNode });
    pasteCountRef.current = 0;
    handleDeleteNode(selectedNode.id);
    showActionToast(`✂️ ตัดโหนด [${selectedNode.code}] แล้ว (กด Ctrl+V เพื่อวาง หรือ Ctrl+Z เพื่อยกเลิก)`);
  }, [canEdit, selectedNode, handleDeleteNode, showActionToast]);

  // Save Edge from Modal or Right-Side Panel
  const handleSaveEdge = useCallback((updatedEdge: ProcessEdge) => {
    pushHistory(nodes, edges);
    const nextEdges = edges.map((e) => (e.id === updatedEdge.id ? updatedEdge : e));
    setEdges(nextEdges);
    setEditingEdge(null);
    commitOrStageFlowUpdate(nodes, nextEdges, swimlanes);
    showActionToast(
      isAdmin
        ? '💾 บันทึกและซิงก์เส้นเชื่อมเรียบร้อยแล้ว'
        : '📝 บันทึกเส้นเชื่อมลงร่างแก้ไขแล้ว — กด "ส่งขออนุมัติ" เพื่อให้ Admin Approve'
    );
  }, [nodes, edges, swimlanes, isAdmin, pushHistory, commitOrStageFlowUpdate, showActionToast]);

  // Delete Edge
  const handleDeleteEdge = useCallback((edgeId: string) => {
    pushHistory(nodes, edges, swimlanes);
    const updatedEdges = edges.filter((e) => e.id !== edgeId);
    const updatedNodes = syncNodeConnections(nodes, updatedEdges);

    setEdges(updatedEdges);
    setNodes(updatedNodes);
    setSelectedEdgeId(null);
    setEditingEdge(null);
    commitOrStageFlowUpdate(updatedNodes, updatedEdges, swimlanes);
    showActionToast('🗑️ ลบเส้นเชื่อมแล้ว (กด Ctrl+Z เพื่อกู้คืน)');
  }, [nodes, edges, swimlanes, pushHistory, commitOrStageFlowUpdate, showActionToast]);

  // Save working flow changes to Master (for Admin, WITHOUT creating a new Version yet while still in Edit Mode)
  // OR open Submit for Approval Modal (for Non-Admin User / Editor).
  // Version snapshots are bundled into 1 single Version when exiting Edit Mode!
  const handleSave = useCallback(() => {
    if (!canEdit) return;
    if (!isAdmin) {
      setIsSubmitApprovalOpen(true);
      return;
    }
    lastLocalSaveTimeRef.current = Date.now();
    saveProcessData(currentSectionId, nodes, edges, swimlanes);
    setLastSavedTime(getLastSavedTime(currentSectionId));

    const historyList = loadFlowVersionHistory(currentSectionId);
    const latestSnapshot = historyList[0];
    const diff = latestSnapshot
      ? computeFlowChangesDiff(
          latestSnapshot.nodes,
          latestSnapshot.edges,
          latestSnapshot.swimlanes,
          nodes,
          edges,
          swimlanes
        )
      : [];
    setIsDirty(diff.length > 0);

    saveSectionFlowToCloud(currentSectionId, nodes, edges, swimlanes).catch((err) => {
      console.error('Failed to sync section flow to Organization Server:', err);
    });

    if (diff.length > 0) {
      showActionToast(
        `💾 บันทึกข้อมูลผังงานแล้ว (${diff.length} จุดที่แก้ — จะรวมเป็น 1 Version เมื่อกด "เสร็จสิ้น" ออกจากหน้า Edit)`
      );
    } else {
      showActionToast('💾 บันทึกข้อมูลผังงานลงหน้าหลักเรียบร้อยแล้ว');
    }
  }, [canEdit, isAdmin, currentSectionId, nodes, edges, swimlanes, saveSectionFlowToCloud, showActionToast]);

  // Exit Edit Mode: Bundles ALL edits accumulated during the Edit session into 1 single Version Snapshot!
  const handleExitEditMode = useCallback(() => {
    if (isAdmin) {
      const newSnapshot = commitAdminEditVersionIfNeeded(
        currentSectionId,
        nodes,
        edges,
        swimlanes,
        'Auto Save on Exit'
      );
      if (newSnapshot) {
        const changedCount = newSnapshot.changes?.length || 0;
        showActionToast(
          changedCount > 0
            ? `✅ ออกจากหน้า Edit และบันทึกเป็นเวอร์ชัน ${newSnapshot.versionLabel} (${changedCount} จุดที่แก้ไข) เรียบร้อยแล้ว`
            : `✅ บันทึกและสร้างเวอร์ชัน ${newSnapshot.versionLabel} เรียบร้อยแล้ว`
        );
      }
    } else {
      if (currentDraftChanges.length > 0) {
        showActionToast(
          `📝 ร่างแก้ไขถูกบันทึกไว้แล้ว (${currentDraftChanges.length} จุด) — อย่าลืมกด "ส่งขออนุมัติ" เพื่อให้ Admin ตรวจรับ`
        );
      }
    }

    setIsEditMode(false);
    setSelectedEdgeId(null);
    setIsDirty(false);
  }, [
    isAdmin,
    currentSectionId,
    nodes,
    edges,
    swimlanes,
    currentDraftChanges,
    commitAdminEditVersionIfNeeded,
    showActionToast,
  ]);

  // Restore flow to a selected version snapshot
  const handleRestoreVersion = useCallback(
    (snapshot: FlowVersionSnapshot) => {
      pushHistory(nodes, edges, swimlanes);
      
      const restoredNodes = snapshot.nodes.map((n) => ({ ...n }));
      const restoredEdges = snapshot.edges.map((e) => ({ ...e }));
      const restoredSwimlanes = snapshot.swimlanes.map((s) => ({ ...s }));

      setNodes(restoredNodes);
      setEdges(restoredEdges);
      setSwimlanes(restoredSwimlanes);
      setSelectedNodeId(restoredNodes[0]?.id || null);
      setSelectedEdgeId(null);

      // Save directly as Master Flow so restored version updates main flowchart for all team members
      saveProcessData(snapshot.sectionId, restoredNodes, restoredEdges, restoredSwimlanes);
      if (user?.id) {
        clearUserSectionDraft(user.id, snapshot.sectionId);
      }

      saveFlowVersionSnapshot(snapshot.sectionId, {
        authorName: user?.displayName || user?.username || 'User',
        authorRole: user?.role || (isAdmin ? 'admin' : 'editor'),
        summary: `กู้คืน (Restore) ย้อนกลับไปที่ ${snapshot.versionLabel}`,
        nodes: restoredNodes,
        edges: restoredEdges,
        swimlanes: restoredSwimlanes,
        changeTags: ['Restored', snapshot.versionLabel],
      });

      setLastSavedTime(getLastSavedTime(snapshot.sectionId));
      saveSectionFlowToCloud(
        snapshot.sectionId,
        restoredNodes,
        restoredEdges,
        restoredSwimlanes
      ).catch(() => {});
      setIsDirty(false);

      showActionToast(`⏪ กู้คืนผังงานกลับไปที่ ${snapshot.versionLabel} สำเร็จเรียบร้อยแล้ว`);
    },
    [nodes, edges, swimlanes, isAdmin, user, pushHistory, saveSectionFlowToCloud, showActionToast]
  );

  // Discard changes (Admin resets to Master Default; Non-Admin User discards their local draft & reverts to Master Flow)
  const handleDiscard = useCallback(() => {
    if (!isAdmin) {
      if (user?.id) {
        clearUserSectionDraft(user.id, currentSectionId);
      }
      const masterNodes = loadSavedNodes(currentSectionId);
      const masterEdges = loadSavedEdges(currentSectionId);
      const masterSwimlanes = loadSavedSwimlanes(currentSectionId);
      setNodes(masterNodes);
      setEdges(masterEdges);
      setSwimlanes(masterSwimlanes);
      setIsDirty(false);
      setHistory({ past: [], future: [] });
      showActionToast('↩️ ยกเลิกร่างที่แก้ไขและกลับไปใช้ผังงานหน้าหลักแล้ว');
      return;
    }

    setConfirmDialog({
      isOpen: true,
      title: 'คืนค่าเป็นค่าเริ่มต้น (Reset to Master Default)',
      message: `คุณต้องการล้างการแก้ไขทั้งหมดใน ${currentSectionMeta.title} และคืนค่าเริ่มต้นจากกระบวนการแม่แบบหรือไม่? การกระทำนี้จะอัปเดตทั้งองค์กร`,
      confirmText: 'คืนค่าเริ่มต้น',
      isDangerous: true,
      onConfirm: () => {
        clearSavedProcessData(currentSectionId);
        resetSectionFlowInCloud(currentSectionId).catch(() => {});
        const initial = getSectionInitialData(currentSectionId);
        setNodes(initial.nodes);
        setEdges(initial.edges);
        setSwimlanes(initial.swimlanes);
        setLastSavedTime(null);
        setIsDirty(false);
        setHistory({ past: [], future: [] });
        setSelectedNodeId(null);
        setSelectedEdgeId(null);
        setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
      },
    });
  }, [isAdmin, user?.id, currentSectionId, currentSectionMeta, resetSectionFlowInCloud, showActionToast]);

  // Export JSON
  const handleExport = useCallback(() => {
    exportProcessDataAsJSON(currentSectionId, nodes, edges, swimlanes);
  }, [currentSectionId, nodes, edges, swimlanes]);

  // Import JSON (supports File object or raw JSON string)
  const handleImport = useCallback(
    async (fileOrJson: File | string) => {
      if (!canEdit) return;
      const jsonData =
        typeof fileOrJson === 'string' ? fileOrJson : await fileOrJson.text();
      const parsed = parseImportedProcessData(jsonData, swimlanes);
      if (!parsed.success || !parsed.nodes || !parsed.edges) {
        setConfirmDialog({
          isOpen: true,
          title: 'ไฟล์ไม่ถูกต้อง',
          message: parsed.error || 'รูปแบบไฟล์ JSON ไม่ถูกต้องสำหรับ SolEn Process Data',
          confirmText: 'ตกลง',
          onConfirm: () => setConfirmDialog((prev) => ({ ...prev, isOpen: false })),
        });
        return;
      }

      pushHistory(nodes, edges, swimlanes);
      const nextSwimlanes =
        parsed.swimlanes && parsed.swimlanes.length > 0 ? parsed.swimlanes : swimlanes;
      setNodes(parsed.nodes);
      setEdges(parsed.edges);
      setSwimlanes(nextSwimlanes);
      commitOrStageFlowUpdate(parsed.nodes, parsed.edges, nextSwimlanes);
      showActionToast(
        isAdmin
          ? `📥 นำเข้าข้อมูล Flow (${parsed.nodes.length} โหนด) สำเร็จและบันทึกเรียบร้อยแล้ว`
          : `📥 นำเข้าข้อมูล Flow (${parsed.nodes.length} โหนด) ในร่างแก้ไขแล้ว — กด "ส่งขออนุมัติ" เพื่อให้ Admin Approve`
      );
    },
    [canEdit, isAdmin, nodes, edges, swimlanes, pushHistory, commitOrStageFlowUpdate, showActionToast]
  );

  // Submit Non-Admin User's Flow Changes for Admin Approval
  const handleConfirmSubmitApproval = useCallback(
    async (note: string) => {
      const effectiveChanges =
        currentDraftChanges.length > 0
          ? currentDraftChanges
          : [
              {
                type: 'node-modified' as const,
                code: currentSectionMeta.code,
                title: currentSectionMeta.title,
                detail: 'ปรับแต่งผังงาน / เส้นเชื่อมในกระดาน',
              },
            ];

      await submitApprovalRequest({
        sectionId: currentSectionId,
        sectionCode: currentSectionMeta.code,
        sectionTitle: currentSectionMeta.title,
        nodes,
        edges,
        swimlanes,
        requesterNote: note,
        changesSummary: effectiveChanges,
      });

      if (user?.id) {
        clearUserSectionDraft(user.id, currentSectionId);
      }

      // Revert main screen to official Master Flow until Admin approves!
      const masterNodes = loadSavedNodes(currentSectionId);
      const masterEdges = loadSavedEdges(currentSectionId);
      const masterSwimlanes = loadSavedSwimlanes(currentSectionId);
      setNodes(masterNodes);
      setEdges(masterEdges);
      setSwimlanes(masterSwimlanes);
      setIsDirty(false);
      setIsEditMode(false);
      setIsSubmitApprovalOpen(false);
      setHistory({ past: [], future: [] });

      showActionToast(
        '📤 ส่งคำขออนุมัติไปให้ Admin แล้ว! หน้าหลักจะอัปเดตเมื่อ Admin กด Approve'
      );
    },
    [
      currentDraftChanges,
      currentSectionId,
      currentSectionMeta,
      nodes,
      edges,
      swimlanes,
      user?.id,
      submitApprovalRequest,
      showActionToast,
    ]
  );

  // Helper to focus & pan the canvas onto a specific FlowChangeItem (Edge or Node)
  const focusCanvasOnChangeItem = useCallback(
    (
      item: FlowChangeItem,
      targetNodes: ProcessNode[],
      targetEdges: ProcessEdge[]
    ) => {
      const nodeMap = new Map<string, ProcessNode>();
      targetNodes.forEach((n) => nodeMap.set(n.id, n));

      // 1. If Edge change (added / modified / deleted)
      if (
        item.type === 'edge-added' ||
        item.type === 'edge-modified' ||
        item.type === 'edge-deleted'
      ) {
        let matchedEdge = item.edgeId
          ? targetEdges.find((e) => e.id === item.edgeId)
          : undefined;
        if (!matchedEdge && item.code) {
          matchedEdge = targetEdges.find((e) => {
            const s = nodeMap.get(e.source);
            const t = nodeMap.get(e.target);
            return s && t && `${s.code} ➔ ${t.code}` === item.code;
          });
        }
        if (matchedEdge) {
          setSelectedEdgeId(matchedEdge.id);
          setSelectedNodeId(null);
          const sNode = nodeMap.get(matchedEdge.source);
          const tNode = nodeMap.get(matchedEdge.target);
          if (sNode && tNode) {
            const midX =
              (sNode.x + (sNode.width || 190) / 2 + (tNode.x + (tNode.width || 190) / 2)) / 2;
            const midY =
              (sNode.y + (sNode.height || 88) / 2 + (tNode.y + (tNode.height || 88) / 2)) / 2;
            const dispatchPan = () => {
              window.dispatchEvent(
                new CustomEvent('solen-pan-to-point', {
                  detail: { x: midX, y: midY },
                })
              );
            };
            setTimeout(dispatchPan, 50);
            setTimeout(dispatchPan, 180);
          }
          return;
        }
      }

      // 2. If Node change
      let matchedNode = item.nodeId
        ? targetNodes.find((n) => n.id === item.nodeId)
        : undefined;
      if (!matchedNode && item.code) {
        const cleanItemCode = item.code.replace(/^res-/, '');
        matchedNode = targetNodes.find(
          (n) => n.code === item.code || n.code.replace(/^res-/, '') === cleanItemCode
        );
      }
      if (matchedNode) {
        setSelectedNodeId(matchedNode.id);
        setSelectedEdgeId(null);
        const centerX = matchedNode.x + (matchedNode.width || 190) / 2;
        const centerY = matchedNode.y + (matchedNode.height || 88) / 2;
        const dispatchPan = () => {
          window.dispatchEvent(
            new CustomEvent('solen-pan-to-point', {
              detail: { x: centerX, y: centerY },
            })
          );
        };
        setTimeout(dispatchPan, 50);
        setTimeout(dispatchPan, 180);
      }
    },
    []
  );

  // Preview a Pending Approval Request directly on Canvas (with Smart Multi-User Merge + Highlight & Pan)
  const handlePreviewApprovalOnCanvas = useCallback(
    (req: FlowApprovalRequest, focusItem?: FlowChangeItem) => {
      if (!isAdmin && !isRequestOwnedByUser(req, user)) {
        return;
      }

      // Save any pending dirty edits in the current section before switching into preview
      if (isDirty && !previewingApproval && req.sectionId !== currentSectionId) {
        if (isAdmin) {
          saveProcessData(currentSectionId, nodes, edges, swimlanes);
        } else if (user?.id) {
          saveUserSectionDraft(user.id, currentSectionId, nodes, edges, swimlanes);
        }
      }

      const mergedPreview = mergeApprovalRequestWithMaster(
        loadSavedNodes(req.sectionId),
        loadSavedEdges(req.sectionId),
        loadSavedSwimlanes(req.sectionId),
        req
      );

      const reqMode = getFlowModeFromSectionId(req.sectionId);
      setFlowMode(reqMode);
      saveFlowMode(reqMode);
      setIsApprovalCenterOpen(false);
      setCurrentView('section');
      setCurrentSectionId(req.sectionId);
      setPreviewingApproval({
        ...req,
        nodes: mergedPreview.nodes,
        edges: mergedPreview.edges,
        swimlanes: mergedPreview.swimlanes,
      });
      setSpotlightApprovalChanges(true);
      setNodes(mergedPreview.nodes);
      setEdges(mergedPreview.edges);
      setSwimlanes(mergedPreview.swimlanes);
      setIsEditMode(false);
      setIsDirty(false);
      setSelectedSwimlane('all');
      setSelectedType('all');
      setSearchQuery('');
      setIsWalkthroughActive(false);
      setWalkthroughNodeId(null);

      // Prioritize focusing on the requested item, or the first added/modified edge, or first changed node
      const targetFocus =
        focusItem ||
        req.changesSummary?.find(
          (c) => c.type === 'edge-added' || c.type === 'edge-modified'
        ) ||
        req.changesSummary?.[0];

      if (targetFocus) {
        focusCanvasOnChangeItem(targetFocus, mergedPreview.nodes, mergedPreview.edges);
      } else {
        setSelectedNodeId(mergedPreview.nodes[0]?.id || null);
        setSelectedEdgeId(null);
      }

      showActionToast(
        `👁️ แสดงตัวอย่างโหมด ${getFlowModeShortLabel(reqMode)} (${req.sectionCode}) โดย ${req.requesterDisplayName}`
      );
    },
    [
      isAdmin,
      user,
      isDirty,
      previewingApproval,
      currentSectionId,
      nodes,
      edges,
      swimlanes,
      focusCanvasOnChangeItem,
      showActionToast,
    ]
  );

  // Exit Approval Preview Mode and restore official Master Flow
  const handleExitApprovalPreview = useCallback(() => {
    if (!previewingApproval) return;
    const secId = previewingApproval.sectionId;
    setPreviewingApproval(null);
    setNodes(loadSavedNodes(secId));
    setEdges(loadSavedEdges(secId));
    setSwimlanes(loadSavedSwimlanes(secId));
    setIsDirty(false);
  }, [previewingApproval]);

  // Global Keyboard Shortcuts (Ctrl+C, Ctrl+V, Ctrl+X, Ctrl+D, Ctrl+Z, Ctrl+Y, Ctrl+S, Ctrl+K, Escape, Delete, Arrow Nudge)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't intercept when typing in inputs, textareas, or contentEditable
      const activeEl = e.target as HTMLElement | null;
      if (
        activeEl &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(activeEl.tagName) || activeEl.isContentEditable)
      ) {
        return;
      }

      const isMod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const code = e.code;

      // Support both English & Thai keyboard layouts (via physical e.code + Thai character fallback)
      const isKeyK = code === 'KeyK' || key === 'k' || e.key === 'า' || e.key === 'ษ';
      const isKeyC = code === 'KeyC' || key === 'c' || e.key === 'แ' || e.key === 'ฉ';
      const isKeyV = code === 'KeyV' || key === 'v' || e.key === 'อ' || e.key === 'ฮ';
      const isKeyX = code === 'KeyX' || key === 'x' || e.key === 'ป' || e.key === ')';
      const isKeyD = code === 'KeyD' || key === 'd' || e.key === 'ก' || e.key === 'ฏ';
      const isKeyZ = code === 'KeyZ' || key === 'z' || e.key === 'ผ' || e.key === '(';
      const isKeyY = code === 'KeyY' || key === 'y' || e.key === 'ั' || e.key === 'ํ';
      const isKeyS = code === 'KeyS' || key === 's' || e.key === 'ห' || e.key === 'ฆ';

      // 1. Global Search shortcut: Ctrl+K / Cmd+K (EN & TH)
      if (isMod && isKeyK) {
        e.preventDefault();
        setIsSearchModalOpen((prev) => !prev);
        return;
      }

      // 2. Escape
      if (e.key === 'Escape' || code === 'Escape') {
        if (isSearchModalOpen) {
          setIsSearchModalOpen(false);
        } else if (isTeamViewModalOpen) {
          setIsTeamViewModalOpen(false);
        } else if (selectedNodeId) {
          setSelectedNodeId(null);
        } else if (selectedEdgeId) {
          setSelectedEdgeId(null);
        }
        return;
      }

      if (currentView !== 'section') return;

      // 3. Copy Node: Ctrl+C / Cmd+C (Allowed if no text is highlighted on page, works in EN & TH)
      if (isMod && isKeyC) {
        const textSelection = window.getSelection()?.toString();
        if (!textSelection && selectedNode) {
          e.preventDefault();
          handleCopyNode();
          return;
        }
      }

      // Editing shortcuts require BOTH `canEdit` permission AND active `isEditMode`
      if (!canEdit || !isEditMode) return;

      // 4. Undo / Redo: Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y (Works in both EN & TH keyboard layouts)
      if (isMod && isKeyZ) {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }

      if (isMod && isKeyY) {
        e.preventDefault();
        handleRedo();
        return;
      }

      // 5. Save: Ctrl+S / Cmd+S (Works in both EN & TH keyboard layouts)
      if (isMod && isKeyS) {
        e.preventDefault();
        handleSave();
        return;
      }

      // 6. Cut Node: Ctrl+X / Cmd+X (Works in both EN & TH keyboard layouts)
      if (isMod && isKeyX) {
        const textSelection = window.getSelection()?.toString();
        if (!textSelection && selectedNode) {
          e.preventDefault();
          handleCutNode();
          return;
        }
      }

      // 7. Paste Node: Ctrl+V / Cmd+V (Works in both EN & TH keyboard layouts)
      if (isMod && isKeyV) {
        if (clipboardNode) {
          e.preventDefault();
          handlePasteNode();
          return;
        }
      }

      // 8. Duplicate Node: Ctrl+D / Cmd+D (Works in both EN & TH keyboard layouts)
      if (isMod && isKeyD) {
        if (selectedNode) {
          e.preventDefault();
          handleDuplicateNode(selectedNode);
          return;
        }
      }

      // 9. Delete Node or Edge: Delete / Backspace
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedEdgeId && !editingEdge) {
          e.preventDefault();
          handleDeleteEdge(selectedEdgeId);
          return;
        }
        if (isEditMode && selectedNodeIds.length > 0 && !editingNode) {
          e.preventDefault();
          handleDeleteNodes(selectedNodeIds);
          return;
        }
      }

      // 10. Arrow Key Nudging for Selected Node(s) (in Edit Mode)
      if (
        isEditMode &&
        selectedNodeIds.length > 0 &&
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 25 : 10;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;

        const updates = selectedNodeIds.map((id) => {
          const target = nodes.find((n) => n.id === id);
          if (!target) return { nodeId: id, x: 0, y: 0 };
          return {
            nodeId: id,
            x: Math.max(20, target.x + dx),
            y: Math.max(15, target.y + dy),
          };
        });
        handleUpdateMultipleNodesPositions(updates, true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    currentView,
    canEdit,
    isAdmin,
    isEditMode,
    isSearchModalOpen,
    isTeamViewModalOpen,
    nodes,
    selectedNode,
    selectedNodeId,
    selectedNodeIds,
    selectedEdgeId,
    editingNode,
    editingEdge,
    clipboardNode,
    handleUndo,
    handleRedo,
    handleSave,
    handleCopyNode,
    handleCutNode,
    handlePasteNode,
    handleDuplicateNode,
    handleDeleteNode,
    handleDeleteNodes,
    handleDeleteEdge,
    handleUpdateNodePosition,
    handleUpdateMultipleNodesPositions,
    showActionToast,
  ]);

  // Global counts for badge indicators
  const needsVerificationCount = useMemo(() => {
    return nodes.filter((n) => n.needsVerification).length;
  }, [nodes]);

  const decisionNodesCount = useMemo(() => {
    return nodes.filter((n) => n.type === 'decision').length;
  }, [nodes]);

  const slaNodesCount = useMemo(() => {
    return nodes.filter((n) => Boolean(n.sla)).length;
  }, [nodes]);

  // Open My Team View with specific team pre-selected
  const handleOpenTeamView = (teamId?: string) => {
    setSelectedTeamViewId(teamId);
    setIsTeamViewModalOpen(true);
  };

  if (!authReady) {
    return (
      <div className="h-screen w-screen bg-slate-950 text-white flex flex-col items-center justify-center gap-3 select-none">
        <div className="w-10 h-10 rounded-full border-3 border-blue-500 border-t-transparent animate-spin" />
        <p className="text-xs font-bold text-slate-300 tracking-wide">
          กำลังตรวจสอบสิทธิ์ผู้ใช้งาน (Authenticating SolEn RBAC)...
        </p>
      </div>
    );
  }

  if (!user && !isGuestMode) {
    return <LoginScreen />;
  }

  return (
    <div className="flex flex-col h-screen w-screen bg-slate-100 overflow-hidden font-sans text-slate-900">
      {/* 1. Global Persistent Header */}
      <Header
        flowMode={effectiveFlowMode}
        onSwitchFlowMode={handleSwitchFlowMode}
        currentSectionId={currentView === 'overview' ? 'overview' : currentSectionId}
        onSelectSection={handleSelectSection}
        onOpenTeamView={handleOpenTeamView}
        onOpenSearch={() => setIsSearchModalOpen(true)}
        onResetView={() => {
          setSelectedNodeId(null);
          setSelectedEdgeId(null);
          window.dispatchEvent(new CustomEvent('solen-reset-view'));
        }}
        onFitView={() => {
          window.dispatchEvent(new CustomEvent('solen-fit-view'));
        }}
        onToggleWalkthrough={() => setIsWalkthroughActive((p) => !p)}
        isWalkthroughActive={isWalkthroughActive}
        onToggleOriginalModal={() => setIsOriginalModalOpen(true)}
        selectedNodeId={selectedNodeId}
        needsVerificationCount={needsVerificationCount}
        isEditMode={isEditMode && canEdit}
        onToggleEditMode={() => {
          if (!canEdit) {
            return;
          }
          if (currentView === 'overview') {
            setCurrentView('section');
            setIsEditMode(true);
            setSelectedEdgeId(null);
            showActionToast('✨ เข้าสู่โหมดแก้ไข (Edit Mode) — กดปุ่ม "+ สร้างกล่องใหม่" ด้านบนได้เลย');
            return;
          }
          if (isEditMode) {
            handleExitEditMode();
          } else {
            setIsEditMode(true);
            setSelectedEdgeId(null);
          }
        }}
        onQuickAddNode={canEdit ? (t) => handleAddNode(t) : undefined}
        totalNodes={nodes.length}
        decisionNodes={decisionNodesCount}
        slaNodes={slaNodesCount}
        canEdit={canEdit}
        userRole={role}
        userEmail={user?.email}
        userDisplayName={user?.displayName}
        userPhotoURL={user?.photoURL}
        onOpenPermissionsModal={() => {
          if (isAdmin) {
            setIsPermissionsModalOpen(true);
          }
        }}
        pendingApprovalsCount={pendingApprovalsCount}
        onOpenApprovalsModal={() => setIsApprovalCenterOpen(true)}
        onOpenChatbot={() => setIsChatbotOpen(true)}
        onOpenVersionHistory={() => setIsVersionHistoryOpen(true)}
        onLogout={() => {
          if (isEditMode && isAdmin && !previewingApproval) {
            commitAdminEditVersionIfNeeded(
              currentSectionId,
              nodes,
              edges,
              swimlanes,
              'Auto Save on Exit'
            );
          }
          setIsEditMode(false);
          setPreviewingApproval(null);
          signOutUser();
        }}
      />

      {/* 2. Main View Container: Master Overview vs Section Flow Canvas */}
      {currentView === 'overview' ? (
        /* ======================================================= */
        /* A. MASTER OVERVIEW LANDING PAGE */
        /* ======================================================= */
        <MasterOverview
          flowMode={flowMode}
          onSwitchFlowMode={handleSwitchFlowMode}
          onSelectSection={(secId, targetNodeId) => handleSelectSection(secId, targetNodeId)}
          onOpenTeamView={handleOpenTeamView}
          onOpenSearch={() => setIsSearchModalOpen(true)}
        />
      ) : (
        /* ======================================================= */
        /* B. DETAILED SECTION FLOWCHART & WORKSPACE */
        /* ======================================================= */
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Sub-header: Structural Edit Toolbar (for both Editor & Master Admin) or Filter Bar */}
          {isEditMode && canEdit ? (
            <EditToolbar
              onAddNode={handleAddNode}
              swimlanes={swimlanes}
              selectedSwimlane={selectedSwimlane}
              onSelectSwimlane={setSelectedSwimlane}
              canUndo={history.past.length > 0}
              canRedo={history.future.length > 0}
              onUndo={handleUndo}
              onRedo={handleRedo}
              hasSelection={Boolean(selectedNodeId || selectedEdgeId)}
              hasClipboard={Boolean(clipboardNode)}
              onCopy={handleCopyNode}
              onPaste={handlePasteNode}
              onDuplicate={() => {
                if (selectedNode) handleDuplicateNode(selectedNode);
              }}
              onDeleteSelected={() => {
                if (selectedNodeId) handleDeleteNode(selectedNodeId);
                else if (selectedEdgeId) handleDeleteEdge(selectedEdgeId);
              }}
              onSave={handleSave}
              onDiscard={handleDiscard}
              isDirty={isDirty}
              lastSavedTime={lastSavedTime}
              isAdmin={isAdmin}
              pendingDraftChangesCount={currentDraftChanges.length}
              onOpenVersionHistory={() => setIsVersionHistoryOpen(true)}
              onExitEditMode={handleExitEditMode}
            />
          ) : (
            <FilterBar
              swimlanes={swimlanes}
              selectedSwimlane={selectedSwimlane}
              onSelectSwimlane={setSelectedSwimlane}
              selectedType={selectedType}
              onSelectType={setSelectedType}
              highlightLineageMode={highlightLineageMode}
              onToggleLineageMode={() => setHighlightLineageMode((p) => (p === 'direct' ? 'full' : 'direct'))}
              selectedNodeId={selectedNodeId}
              onClearSelection={() => {
                setSelectedNodeId(null);
                setWalkthroughNodeId(null);
              }}
              matchCount={searchQuery.trim() ? filteredNodeIds.length : null}
            />
          )}

          {/* Top Banner 1: Admin Previewing a User's Pending Approval Request */}
          {previewingApproval && (
            <div className="bg-indigo-950 text-white px-4 sm:px-6 py-2.5 border-b border-indigo-700 flex flex-col gap-2 text-xs z-20 shadow-md">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center flex-wrap gap-2.5">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 font-black">
                    <Eye className="w-3.5 h-3.5" />
                    <span>โหมด Approve ส่องจุดที่แก้ไข (Highlight Preview)</span>
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-lg font-black text-[11px] border ${
                      getFlowModeFromSectionId(previewingApproval.sectionId) === 'residential'
                        ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                        : 'bg-blue-500 text-white border-blue-300'
                    }`}
                  >
                    {getFlowModeShortLabel(getFlowModeFromSectionId(previewingApproval.sectionId))} •{' '}
                    {previewingApproval.sectionCode}
                  </span>
                  <span>
                    ผู้ขอแก้ไข: <strong>{previewingApproval.requesterDisplayName}</strong> ({previewingApproval.requesterDepartment})
                  </span>
                  <span className="text-indigo-200">
                    • แก้ไข {previewingApproval.changesSummary?.length || 1} จุด
                  </span>
                  {previewingApproval.requesterNote && (
                    <span className="px-2.5 py-0.5 rounded bg-indigo-900 border border-indigo-700 text-indigo-100">
                      หมายเหตุ: "{previewingApproval.requesterNote}"
                    </span>
                  )}
                </div>

                <div className="flex items-center flex-wrap gap-2">
                  {/* Spotlight Toggle Button */}
                  <button
                    type="button"
                    onClick={() => setSpotlightApprovalChanges((prev) => !prev)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold border transition-all cursor-pointer ${
                      spotlightApprovalChanges
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                        : 'bg-white/10 border-white/20 text-slate-300 hover:bg-white/20'
                    }`}
                    title="ดรอปสีเส้นอื่นที่ไม่ได้แก้ลง เพื่อให้เห็นเส้นที่ลากใหม่หรืออัปเดตชัดเจนขึ้น"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                    <span>
                      {spotlightApprovalChanges
                        ? 'เน้นเฉพาะเส้น/จุดที่แก้: เปิดอยู่'
                        : 'เน้นเฉพาะเส้น/จุดที่แก้: ปิด'}
                    </span>
                  </button>

                  {isAdmin && previewingApproval.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          await reviewApprovalRequest(previewingApproval.id, 'rejected');
                          handleExitApprovalPreview();
                          showActionToast(
                            `❌ ปฏิเสธคำขอของ ${previewingApproval.requesterDisplayName} แล้ว — หน้าหลักไม่ถูกเปลี่ยนแปลง`
                          );
                        }}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black transition-colors cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>ปฏิเสธคำขอนี้</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const secId = previewingApproval.sectionId;
                          await reviewApprovalRequest(previewingApproval.id, 'approved');
                          setPreviewingApproval(null);
                          const aNodes = loadSavedNodes(secId);
                          const aEdges = loadSavedEdges(secId);
                          const aSwimlanes = loadSavedSwimlanes(secId);
                          setNodes(aNodes);
                          setEdges(aEdges);
                          setSwimlanes(aSwimlanes);
                          saveFlowVersionSnapshot(secId, {
                            authorName: `Admin (Approve ให้ ${previewingApproval.requesterDisplayName})`,
                            authorRole: 'admin',
                            summary: `อนุมัติคำขอของ ${previewingApproval.requesterDisplayName}: ${previewingApproval.requesterNote || 'ปรับแต่งผังงาน'}`,
                            nodes: aNodes,
                            edges: aEdges,
                            swimlanes: aSwimlanes,
                            changeTags: ['Approval'],
                          });
                          showActionToast(
                            `✅ อนุมัติคำขอนี้ของ ${previewingApproval.requesterDisplayName} ขึ้นหน้าหลักเรียบร้อยแล้ว!`
                          );
                        }}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black shadow-sm transition-colors cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Approve ทั้งคำขอนี้</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const secId = previewingApproval.sectionId;
                          const count = await reviewAllUserApprovals(
                            previewingApproval.requesterUsername || previewingApproval.requesterDisplayName,
                            'approved'
                          );
                          setPreviewingApproval(null);
                          const aNodes = loadSavedNodes(secId);
                          const aEdges = loadSavedEdges(secId);
                          const aSwimlanes = loadSavedSwimlanes(secId);
                          setNodes(aNodes);
                          setEdges(aEdges);
                          setSwimlanes(aSwimlanes);
                          saveFlowVersionSnapshot(secId, {
                            authorName: `Admin (Approve ทั้งหมดของ ${previewingApproval.requesterDisplayName})`,
                            authorRole: 'admin',
                            summary: `อนุมัติทั้งหมดของ ${previewingApproval.requesterDisplayName} (${count} คำขอ)`,
                            nodes: aNodes,
                            edges: aEdges,
                            swimlanes: aSwimlanes,
                            changeTags: ['Approval'],
                          });
                          showActionToast(
                            `✅ อนุมัติทั้งหมดของ ${previewingApproval.requesterDisplayName} (${count} คำขอ) ขึ้นหน้าหลักเรียบร้อยแล้ว!`
                          );
                        }}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black shadow-sm transition-colors cursor-pointer"
                        title={`อนุมัติทุกคำขอที่รออนุมัติของ ${previewingApproval.requesterDisplayName} ทันที`}
                      >
                        <UserCheck className="w-4 h-4" />
                        <span>Approve ทั้งหมดของ {previewingApproval.requesterDisplayName}</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={handleExitApprovalPreview}
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold transition-colors cursor-pointer"
                  >
                    ออกจากโหมดดูตัวอย่าง
                  </button>
                </div>
              </div>

              {/* Row 2: Interactive Highlight Jump Controls + Per-Item Approve / Reject */}
              {previewingApproval.changesSummary && previewingApproval.changesSummary.length > 0 && (
                <div className="pt-1.5 border-t border-indigo-800/80 flex items-center flex-wrap gap-1.5">
                  <span className="text-[11px] font-bold text-indigo-300 mr-1 flex items-center gap-1">
                    <GitBranch className="w-3.5 h-3.5 text-emerald-400" />
                    <span>คลิกส่องจุดที่แก้ไข หรือกด Approve ทีละอย่าง:</span>
                  </span>
                  {previewingApproval.changesSummary.map((ch, idx) => {
                    const itemKey = getChangeItemKey(ch, idx);
                    const itemStatus = ch.itemStatus || 'pending';
                    const isItemPending = itemStatus === 'pending';
                    const isItemApproved = itemStatus === 'approved';
                    const isItemRejected = itemStatus === 'rejected';
                    const isEdgeAdded = ch.type === 'edge-added';
                    const isEdgeMod = ch.type === 'edge-modified';
                    const isEdgeDel = ch.type === 'edge-deleted';
                    const isNodeAdded = ch.type === 'node-added';

                    return (
                      <div
                        key={itemKey}
                        className={`inline-flex items-center rounded-lg text-[11px] font-bold border transition-all overflow-hidden shadow-2xs ${
                          isItemApproved
                            ? 'bg-emerald-950/80 text-emerald-200 border-emerald-500/80'
                            : isItemRejected
                            ? 'bg-rose-950/60 text-rose-300 border-rose-500/50 opacity-70'
                            : isEdgeAdded
                            ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/70'
                            : isEdgeMod
                            ? 'bg-amber-500/25 text-amber-200 border-amber-400/70'
                            : isEdgeDel
                            ? 'bg-rose-500/25 text-rose-200 border-rose-400/70'
                            : isNodeAdded
                            ? 'bg-emerald-600/20 text-emerald-100 border-emerald-500/50'
                            : 'bg-indigo-900/90 text-indigo-100 border-indigo-600'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            focusCanvasOnChangeItem(
                              ch,
                              previewingApproval.nodes,
                              previewingApproval.edges
                            )
                          }
                          className="flex items-center gap-1.5 px-2.5 py-1 hover:bg-white/10 transition-colors cursor-pointer"
                          title={`${ch.title} — ${ch.detail} (คลิกเพื่อเลื่อนจอไปยังจุดนี้)`}
                        >
                          <span>
                            {isEdgeAdded
                              ? '✨ เส้นเพิ่มใหม่:'
                              : isEdgeMod
                              ? '✏️ อัปเดตเส้น:'
                              : isEdgeDel
                              ? '🗑️ ลบเส้น:'
                              : isNodeAdded
                              ? '✨ กล่องใหม่:'
                              : '✏️ แก้ไข:'}
                          </span>
                          <span
                            className={`font-mono font-black ${
                              isItemRejected ? 'line-through text-rose-300' : 'text-white'
                            }`}
                          >
                            {ch.code || ch.title}
                          </span>
                          {isItemApproved && (
                            <span className="text-emerald-300 font-black ml-0.5">✓ อนุมัติแล้ว</span>
                          )}
                          {isItemRejected && (
                            <span className="text-rose-300 font-black ml-0.5">✕ ปฏิเสธแล้ว</span>
                          )}
                        </button>

                        {isAdmin && previewingApproval.status === 'pending' && isItemPending && (
                          <div className="flex items-center border-l border-white/15 bg-black/20">
                            <button
                              type="button"
                              onClick={async () => {
                                const updated = await reviewApprovalChangeItems(
                                  previewingApproval.id,
                                  [itemKey],
                                  'approved'
                                );
                                if (updated) {
                                  if (updated.status !== 'pending') {
                                    setPreviewingApproval(null);
                                  } else {
                                    const refreshedPreview = mergeApprovalRequestWithMaster(
                                      loadSavedNodes(updated.sectionId),
                                      loadSavedEdges(updated.sectionId),
                                      loadSavedSwimlanes(updated.sectionId),
                                      updated
                                    );
                                    setPreviewingApproval({
                                      ...updated,
                                      nodes: refreshedPreview.nodes,
                                      edges: refreshedPreview.edges,
                                      swimlanes: refreshedPreview.swimlanes,
                                    });
                                    setNodes(refreshedPreview.nodes);
                                    setEdges(refreshedPreview.edges);
                                    setSwimlanes(refreshedPreview.swimlanes);
                                  }
                                }
                                showActionToast(
                                  `✅ อนุมัติจุด "${ch.code || ch.title}" ของ ${previewingApproval.requesterDisplayName} ขึ้นหน้าหลักแล้ว!`
                                );
                              }}
                              className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-black flex items-center gap-0.5 transition-colors cursor-pointer"
                              title="อนุมัติเฉพาะรายการนี้ขึ้นหน้าหลักทันที"
                            >
                              <Check className="w-3 h-3" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const updated = await reviewApprovalChangeItems(
                                  previewingApproval.id,
                                  [itemKey],
                                  'rejected'
                                );
                                if (updated) {
                                  if (updated.status !== 'pending') {
                                    handleExitApprovalPreview();
                                  } else {
                                    const refreshedPreview = mergeApprovalRequestWithMaster(
                                      loadSavedNodes(updated.sectionId),
                                      loadSavedEdges(updated.sectionId),
                                      loadSavedSwimlanes(updated.sectionId),
                                      updated
                                    );
                                    setPreviewingApproval({
                                      ...updated,
                                      nodes: refreshedPreview.nodes,
                                      edges: refreshedPreview.edges,
                                      swimlanes: refreshedPreview.swimlanes,
                                    });
                                    setNodes(refreshedPreview.nodes);
                                    setEdges(refreshedPreview.edges);
                                    setSwimlanes(refreshedPreview.swimlanes);
                                  }
                                }
                                showActionToast(
                                  `❌ ปฏิเสธจุด "${ch.code || ch.title}" ของ ${previewingApproval.requesterDisplayName} แล้ว`
                                );
                              }}
                              className="px-1.5 py-1 hover:bg-rose-600 text-rose-200 hover:text-white transition-colors cursor-pointer"
                              title="ปฏิเสธเฉพาะรายการนี้"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Top Banner 2: Non-Admin User has unsubmitted Flow modifications on screen */}
          {!isAdmin && !previewingApproval && (isDirty || currentDraftChanges.length > 0) && (
            <div className="bg-gradient-to-r from-indigo-900 via-indigo-800 to-indigo-900 text-white px-4 sm:px-6 py-2 border-b border-indigo-600 flex flex-wrap items-center justify-between gap-3 text-xs z-20 shadow-sm">
              <div className="flex items-center flex-wrap gap-2">
                <span className="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 font-black text-[11px]">
                  ร่างแก้ไขของ User (ยังไม่บันทึกหน้าหลัก)
                </span>
                <span>
                  คุณได้ปรับแต่งผังงานแล้ว{' '}
                  <strong className="text-amber-300 underline">
                    {currentDraftChanges.length || 1} รายการ
                  </strong>{' '}
                  — กรุณากดส่งขออนุมัติเพื่อให้ Master Admin ตรวจสอบและกด Approve
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDiscard}
                  className="flex items-center gap-1 px-3 py-1 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>ยกเลิกที่แก้ไข (กลับค่าหน้าหลัก)</span>
                </button>
                <button
                  id="btn-banner-submit-approval"
                  type="button"
                  onClick={() => setIsSubmitApprovalOpen(true)}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black shadow-sm transition-all cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>ส่งขออนุมัติ (Submit Approve)</span>
                </button>
              </div>
            </div>
          )}

          {/* Main Workspace: Canvas + Side Detail Panel */}
          <main className="relative flex-1 flex overflow-hidden">
            {/* Interactive Flow Canvas */}
            <FlowCanvas
              nodes={nodes}
              edges={edges}
              swimlanes={swimlanes}
              isEditMode={isEditMode && canEdit}
              canDragNodes={canEdit && !previewingApproval && !isWalkthroughActive}
              selectedNodeId={selectedNodeId}
              selectedNodeIds={selectedNodeIds}
              onSelectNode={handleCanvasSelectNode}
              onSelectNodes={handleCanvasSelectNodes}
              onDoubleSelectNode={(node) => {
                setSelectedNodeId(node.id);
                setSelectedEdgeId(null);
                if (isEditMode && canEdit) {
                  setForceRightPanelConfigure(true);
                }
              }}
              selectedEdgeId={
                (isEditMode && canEdit) || Boolean(previewingApproval)
                  ? selectedEdgeId
                  : null
              }
              onSelectEdge={
                (isEditMode && canEdit) || Boolean(previewingApproval)
                  ? handleSelectEdge
                  : undefined
              }
              onUpdateNodePosition={
                canEdit && !previewingApproval && !isWalkthroughActive
                  ? handleUpdateNodePosition
                  : () => {}
              }
              onUpdateMultipleNodesPositions={
                canEdit && !previewingApproval && !isWalkthroughActive
                  ? handleUpdateMultipleNodesPositions
                  : undefined
              }
              onViewportChange={handleViewportChange}
              onUpdateSwimlanes={isEditMode && canEdit ? handleUpdateSwimlanes : undefined}
              onUpdateNodeDimensions={isEditMode && canEdit ? handleUpdateNodeDimensions : undefined}
              onAddNode={isEditMode && canEdit ? handleAddNode : undefined}
              onCreateEdge={
                isEditMode && canEdit ? handleCreateEdge : () => {}
              }
              onUpdateEdge={isEditMode && canEdit ? handleUpdateEdge : undefined}
              onDeleteEdge={isEditMode && canEdit ? handleDeleteEdge : undefined}
              upstreamNodeIds={upstreamNodeIds}
              downstreamNodeIds={downstreamNodeIds}
              activeEdgeIds={activeEdgeIds}
              searchQuery={searchQuery}
              filteredNodeIds={filteredNodeIds}
              highlightLineageMode={highlightLineageMode}
              walkthroughActiveNodeId={walkthroughNodeId}
              selectedSwimlane={selectedSwimlane}
              onNavigateSection={handleSelectSection}
              currentSectionId={currentSectionId}
              approvalHighlights={approvalHighlights}
              onToggleChatbot={() => setIsChatbotOpen((prev) => !prev)}
              isChatbotOpen={isChatbotOpen}
            />

            {/* Always-Docked Right Standardized Reference & Configuration Menu */}
            <DetailPanel
              node={selectedNode}
              selectedEdge={isEditMode && canEdit ? selectedEdge : null}
              swimlanes={swimlanes}
              allNodes={nodes}
              edges={edges}
              currentSectionId={currentSectionId}
              isEditMode={isEditMode && canEdit}
              canEdit={canEdit}
              isAdmin={isAdmin}
              forceConfigureTab={forceRightPanelConfigure}
              onClearForceConfigureTab={handleClearForceRightPanelConfigure}
              onClose={() => {
                setSelectedNodeId(null);
                setSelectedEdgeId(null);
              }}
              onSelectNode={(id) => {
                setSelectedNodeId(id);
                setSelectedEdgeId(null);
              }}
              onSelectEdge={isEditMode && canEdit ? handleSelectEdge : undefined}
              onTraceAncestry={() => setHighlightLineageMode('full')}
              onNavigateSection={handleSelectSection}
              onSaveNode={isEditMode && canEdit ? handleSaveNode : undefined}
              onDeleteNode={isEditMode && canEdit ? handleDeleteNode : undefined}
              onDuplicateNode={isEditMode && canEdit ? handleDuplicateNode : undefined}
              onAddNode={isEditMode && canEdit ? handleAddNode : undefined}
              onCreateEdge={isEditMode && canEdit ? handleCreateEdge : undefined}
              onSaveEdge={isEditMode && canEdit ? handleSaveEdge : undefined}
              onUpdateEdge={isEditMode && canEdit ? handleUpdateEdge : undefined}
              onDeleteEdge={isEditMode && canEdit ? handleDeleteEdge : undefined}
            />

            {/* Lead Journey Simulation Walkthrough Drawer */}
            {!isEditMode && isWalkthroughActive && (
              <WalkthroughMode
                onClose={() => {
                  setIsWalkthroughActive(false);
                  setWalkthroughNodeId(null);
                }}
                onStepChange={handleWalkthroughStepChange}
                allNodes={nodes}
                scenarios={activeInitialData.scenarios}
              />
            )}
          </main>

          {/* Bottom Section-level Previous / Next Navigator */}
          <SectionNavigatorBar
            currentSectionId={currentSectionId}
            onSelectSection={handleSelectSection}
            onGoToOverview={() => setCurrentView('overview')}
          />
        </div>
      )}

      {/* 3. Global Modals */}

      {/* Global Search Modal */}
      <GlobalSearchModal
        isOpen={isSearchModalOpen}
        flowMode={effectiveFlowMode}
        onClose={() => setIsSearchModalOpen(false)}
        onSelectResult={(secId, nodeId) => {
          handleSelectSection(secId, nodeId);
        }}
      />

      {/* My Team View Modal */}
      <MyTeamViewModal
        isOpen={isTeamViewModalOpen}
        flowMode={effectiveFlowMode}
        initialTeamId={selectedTeamViewId}
        onClose={() => setIsTeamViewModalOpen(false)}
        onNavigateToProcess={(secId, nodeId) => {
          handleSelectSection(secId, nodeId);
        }}
      />

      {/* Node Edit Modal (BA Edit Mode) */}
      <NodeEditModal
        isOpen={Boolean(editingNode)}
        node={editingNode}
        swimlanes={swimlanes}
        edges={edges}
        onSaveNode={handleSaveNode}
        onDeleteNode={handleDeleteNode}
        onDuplicateNode={handleDuplicateNode}
        onClose={() => setEditingNode(null)}
      />

      {/* Edge Edit Modal (BA Edit Mode) */}
      <EdgeEditModal
        isOpen={Boolean(editingEdge)}
        edge={editingEdge}
        nodes={nodes}
        onSaveEdge={handleSaveEdge}
        onDeleteEdge={handleDeleteEdge}
        onClose={() => {
          setEditingEdge(null);
          setSelectedEdgeId(null);
        }}
      />

      {/* Confirmation Dialog */}
      <ConfirmDialog
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmText={confirmDialog.confirmText}
        isDangerous={confirmDialog.isDangerous}
        onConfirm={confirmDialog.onConfirm}
        onCancel={() => setConfirmDialog((prev) => ({ ...prev, isOpen: false }))}
      />

      {/* Original Master Diagram Modal */}
      <OriginalDiagramModal
        isOpen={isOriginalModalOpen}
        sectionId={currentSectionId}
        onClose={() => setIsOriginalModalOpen(false)}
      />

      {/* User Login & Permissions Modal (RBAC) */}
      <UserPermissionsModal
        isOpen={isPermissionsModalOpen}
        onClose={() => setIsPermissionsModalOpen(false)}
      />

      {/* Submit Flow Change for Admin Approval Modal (Non-Admin Users) */}
      <SubmitApprovalModal
        isOpen={isSubmitApprovalOpen}
        sectionId={currentSectionId}
        sectionCode={currentSectionMeta.code}
        sectionTitle={currentSectionMeta.title}
        requesterDisplayName={user?.displayName || user?.username || 'User'}
        requesterDepartment={user?.department || 'General Team'}
        changesSummary={currentDraftChanges}
        onClose={() => setIsSubmitApprovalOpen(false)}
        onSubmit={handleConfirmSubmitApproval}
      />

      {/* Admin Flow Approval Center Modal */}
      <ApprovalCenterModal
        isOpen={isApprovalCenterOpen}
        onClose={() => setIsApprovalCenterOpen(false)}
        onPreviewRequest={handlePreviewApprovalOnCanvas}
        onApprovedToast={showActionToast}
      />

      {/* Version History & Replay Timeline Modal */}
      <VersionHistoryModal
        isOpen={isVersionHistoryOpen}
        onClose={() => setIsVersionHistoryOpen(false)}
        sectionId={currentSectionId}
        currentNodes={nodes}
        currentEdges={edges}
        currentSwimlanes={swimlanes}
        onRestoreVersion={handleRestoreVersion}
        canRestore={true}
      />

      {/* SolEn Flow Assistant Gemini AI Chatbot (Google AI Studio Experience) */}
      <FlowChatbot
        isOpen={isChatbotOpen}
        onToggle={() => setIsChatbotOpen((prev) => !prev)}
        onClose={() => setIsChatbotOpen(false)}
        flowMode={effectiveFlowMode}
        onSwitchFlowMode={handleSwitchFlowMode}
        currentSectionId={currentView === 'overview' ? 'overview' : currentSectionId}
        activeNodes={nodes}
        activeEdges={edges}
        onNavigateToNode={(secId, nodeId) => {
          handleSelectSection(secId, nodeId);
        }}
      />

      {/* Floating Keyboard Shortcut / Action Toast */}
      {shortcutToast && (
        <div
          id="shortcut-action-toast"
          className="fixed bottom-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-xl bg-slate-900/95 text-white text-xs font-bold shadow-2xl border border-slate-700/80 backdrop-blur-md flex items-center gap-2 pointer-events-none animate-in fade-in slide-in-from-bottom-2 duration-150"
        >
          <span>{shortcutToast}</span>
        </div>
      )}
    </div>
  );
}
