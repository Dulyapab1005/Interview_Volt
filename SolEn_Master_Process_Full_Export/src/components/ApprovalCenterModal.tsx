import React, { useState, useMemo } from 'react';
import {
  ShieldCheck,
  Clock,
  CheckCircle2,
  XCircle,
  Eye,
  Check,
  X,
  Copy,
  Trash2,
  UserCheck,
  Users,
  MessageSquareText,
  Sparkles,
  FileCheck2,
  ChevronDown,
  ChevronUp,
  CheckSquare,
  Square,
  Layers,
  RotateCcw,
} from 'lucide-react';
import { FlowApprovalRequest, FlowChangeItem, getFlowModeFromSectionId, getFlowModeShortLabel } from '../types';
import { formatTeamsApprovalMessage, getChangeItemKey } from '../utils/approvalDiff';
import { getChangeBadgeStyle } from './SubmitApprovalModal';
import { useAuth, isRequestOwnedByUser } from '../context/AuthContext';

interface ApprovalCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPreviewRequest: (req: FlowApprovalRequest, focusItem?: FlowChangeItem) => void;
  onApprovedToast: (msg: string) => void;
}

interface UserRequestGroup {
  userKey: string;
  requesterId: string;
  requesterUsername: string;
  requesterDisplayName: string;
  requesterDepartment: string;
  requests: FlowApprovalRequest[];
  pendingRequestsCount: number;
  totalItemsCount: number;
  pendingItemsCount: number;
  approvedItemsCount: number;
  rejectedItemsCount: number;
}

export const ApprovalCenterModal: React.FC<ApprovalCenterModalProps> = ({
  isOpen,
  onClose,
  onPreviewRequest,
  onApprovedToast,
}) => {
  const {
    user,
    isAdmin,
    approvalRequests,
    reviewApprovalRequest,
    reviewApprovalChangeItems,
    reviewAllUserApprovals,
    deleteApprovalRequest,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<'pending' | 'history'>('pending');
  const [selectedUserFilter, setSelectedUserFilter] = useState<string>('ALL');
  const [selectedModeFilter, setSelectedModeFilter] = useState<'ALL' | 'cni' | 'residential'>('ALL');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [reviewComments, setReviewComments] = useState<Record<string, string>>({});
  const [selectedItemKeysByReq, setSelectedItemKeysByReq] = useState<
    Record<string, Record<string, boolean>>
  >({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [processingKey, setProcessingKey] = useState<string | null>(null);

  // Strict privacy isolation: Non-Admin Users ONLY see their own approval requests
  const accessibleRequests = useMemo(() => {
    if (!user) return [];
    if (isAdmin) return approvalRequests;
    return approvalRequests.filter((r) => isRequestOwnedByUser(r, user));
  }, [approvalRequests, isAdmin, user]);

  const pendingList = useMemo(
    () => accessibleRequests.filter((r) => r.status === 'pending'),
    [accessibleRequests]
  );
  const historyList = useMemo(
    () => accessibleRequests.filter((r) => r.status !== 'pending'),
    [accessibleRequests]
  );
  const baseDisplayedList = activeTab === 'pending' ? pendingList : historyList;
  const displayedList = useMemo(() => {
    if (selectedModeFilter === 'ALL') return baseDisplayedList;
    return baseDisplayedList.filter(
      (r) => getFlowModeFromSectionId(r.sectionId) === selectedModeFilter
    );
  }, [baseDisplayedList, selectedModeFilter]);

  // Group requests by User clearly
  const userGroups = useMemo<UserRequestGroup[]>(() => {
    const map = new Map<string, UserRequestGroup>();

    for (const req of displayedList) {
      const key = (req.requesterUsername || req.requesterId || req.requesterDisplayName || 'user')
        .trim()
        .toLowerCase();

      if (!map.has(key)) {
        map.set(key, {
          userKey: key,
          requesterId: req.requesterId,
          requesterUsername: req.requesterUsername || req.requesterDisplayName,
          requesterDisplayName: req.requesterDisplayName || req.requesterUsername,
          requesterDepartment: req.requesterDepartment || 'General Team',
          requests: [],
          pendingRequestsCount: 0,
          totalItemsCount: 0,
          pendingItemsCount: 0,
          approvedItemsCount: 0,
          rejectedItemsCount: 0,
        });
      }

      const grp = map.get(key)!;
      grp.requests.push(req);
      if (req.status === 'pending') {
        grp.pendingRequestsCount += 1;
      }

      const items = req.changesSummary || [];
      grp.totalItemsCount += items.length;
      for (const item of items) {
        const st = item.itemStatus || (req.status === 'pending' ? 'pending' : req.status);
        if (st === 'pending') grp.pendingItemsCount += 1;
        else if (st === 'approved') grp.approvedItemsCount += 1;
        else if (st === 'rejected') grp.rejectedItemsCount += 1;
      }
    }

    return Array.from(map.values());
  }, [displayedList]);

  const filteredUserGroups = useMemo(() => {
    if (selectedUserFilter === 'ALL') return userGroups;
    return userGroups.filter((g) => g.userKey === selectedUserFilter);
  }, [userGroups, selectedUserFilter]);

  const totalPendingItems = useMemo(() => {
    return pendingList.reduce((acc, req) => {
      const pCount = (req.changesSummary || []).filter(
        (c) => (c.itemStatus || 'pending') === 'pending'
      ).length;
      return acc + (pCount || 1);
    }, 0);
  }, [pendingList]);

  if (!isOpen) return null;

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !(prev[id] ?? true) }));
  };

  const toggleSelectItem = (reqId: string, itemKey: string) => {
    setSelectedItemKeysByReq((prev) => {
      const currentReqMap = prev[reqId] || {};
      return {
        ...prev,
        [reqId]: {
          ...currentReqMap,
          [itemKey]: !currentReqMap[itemKey],
        },
      };
    });
  };

  const toggleSelectAllPendingInReq = (req: FlowApprovalRequest) => {
    const pendingKeys: string[] = [];
    (req.changesSummary || []).forEach((ch, idx) => {
      if ((ch.itemStatus || 'pending') === 'pending') {
        pendingKeys.push(getChangeItemKey(ch, idx));
      }
    });
    if (pendingKeys.length === 0) return;

    const currentReqMap = selectedItemKeysByReq[req.id] || {};
    const allSelected = pendingKeys.every((k) => Boolean(currentReqMap[k]));

    const nextMap: Record<string, boolean> = {};
    if (!allSelected) {
      for (const k of pendingKeys) {
        nextMap[k] = true;
      }
    }
    setSelectedItemKeysByReq((prev) => ({
      ...prev,
      [req.id]: nextMap,
    }));
  };

  const getSelectedKeysForReq = (req: FlowApprovalRequest): string[] => {
    const currentReqMap = selectedItemKeysByReq[req.id] || {};
    const validPendingKeys: string[] = [];
    (req.changesSummary || []).forEach((ch, idx) => {
      const k = getChangeItemKey(ch, idx);
      if ((ch.itemStatus || 'pending') === 'pending' && currentReqMap[k]) {
        validPendingKeys.push(k);
      }
    });
    return validPendingKeys;
  };

  const handleCopyTeams = async (req: FlowApprovalRequest) => {
    const text = formatTeamsApprovalMessage({
      sectionId: req.sectionId,
      sectionCode: req.sectionCode,
      sectionTitle: req.sectionTitle,
      requesterDisplayName: req.requesterDisplayName,
      requesterDepartment: req.requesterDepartment,
      requesterNote: req.requesterNote,
      changesSummary: req.changesSummary,
      createdAt: req.createdAt,
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(req.id);
      setTimeout(() => setCopiedId(null), 2200);
    } catch {
      // ignore
    }
  };

  // 1. Approve or Reject an entire Request
  const handleDecisionRequest = async (
    req: FlowApprovalRequest,
    decision: 'approved' | 'rejected'
  ) => {
    setProcessingKey(`req_${req.id}`);
    try {
      const comment = reviewComments[req.id] || '';
      await reviewApprovalRequest(req.id, decision, comment);
      setSelectedItemKeysByReq((prev) => ({ ...prev, [req.id]: {} }));
      if (decision === 'approved') {
        onApprovedToast(
          `✅ อนุมัติคำขอทั้งหมดของ ${req.requesterDisplayName} (${req.sectionCode}) และบันทึกขึ้นหน้าหลักเรียบร้อยแล้ว!`
        );
      } else {
        onApprovedToast(
          `❌ ปฏิเสธคำขอของ ${req.requesterDisplayName} แล้ว — ผังงานหน้าหลักไม่ถูกเปลี่ยนแปลง`
        );
      }
    } finally {
      setProcessingKey(null);
    }
  };

  // 2. Approve or Reject a SINGLE Change Item (or Selected Items) inside a Request
  const handleDecisionItems = async (
    req: FlowApprovalRequest,
    itemKeys: string[],
    decision: 'approved' | 'rejected',
    itemLabel?: string
  ) => {
    if (itemKeys.length === 0) return;
    setProcessingKey(`items_${req.id}_${itemKeys.join(',')}`);
    try {
      const comment = reviewComments[req.id] || '';
      await reviewApprovalChangeItems(req.id, itemKeys, decision, comment);
      // Clear selected checkboxes for processed items
      setSelectedItemKeysByReq((prev) => {
        const nextReqMap = { ...(prev[req.id] || {}) };
        for (const k of itemKeys) {
          delete nextReqMap[k];
        }
        return { ...prev, [req.id]: nextReqMap };
      });

      if (decision === 'approved') {
        onApprovedToast(
          itemLabel
            ? `✅ อนุมัติรายการ "${itemLabel}" ของ ${req.requesterDisplayName} ขึ้นหน้าหลักเรียบร้อยแล้ว!`
            : `✅ อนุมัติ ${itemKeys.length} รายการที่เลือกของ ${req.requesterDisplayName} ขึ้นหน้าหลักเรียบร้อยแล้ว!`
        );
      } else {
        onApprovedToast(
          itemLabel
            ? `❌ ปฏิเสธรายการ "${itemLabel}" ของ ${req.requesterDisplayName} แล้ว`
            : `❌ ปฏิเสธ ${itemKeys.length} รายการที่เลือกของ ${req.requesterDisplayName} แล้ว`
        );
      }
    } finally {
      setProcessingKey(null);
    }
  };

  // 3. Approve or Reject ALL pending requests of a specific User
  const handleDecisionAllForUser = async (
    grp: UserRequestGroup,
    decision: 'approved' | 'rejected'
  ) => {
    setProcessingKey(`user_${grp.userKey}`);
    try {
      const count = await reviewAllUserApprovals(grp.requesterUsername, decision);
      if (decision === 'approved') {
        onApprovedToast(
          `✅ อนุมัติทั้งหมดของ ${grp.requesterDisplayName} (${count} คำขอ • ${grp.pendingItemsCount} จุดแก้ไข) ขึ้นหน้าหลักเรียบร้อยแล้ว!`
        );
      } else {
        onApprovedToast(
          `❌ ปฏิเสธคำขอทั้งหมดของ ${grp.requesterDisplayName} (${count} คำขอ) เรียบร้อยแล้ว`
        );
      }
    } finally {
      setProcessingKey(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-3 sm:p-4 animate-in fade-in duration-150">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-5xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Top Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-slate-950 via-indigo-950 to-slate-900 text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-300">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center flex-wrap gap-2">
                <h2 className="text-base sm:text-lg font-black tracking-tight">
                  {isAdmin
                    ? 'ศูนย์อนุมัติการแก้ไขผังงานแยกตามผู้ใช้งาน (Flow Approval Center)'
                    : `สถานะคำขออนุมัติของฉัน (${user?.displayName || user?.username || 'User'})`}
                </h2>
                {pendingList.length > 0 && (
                  <span className="px-2.5 py-0.5 text-[11px] font-black rounded-full bg-amber-400 text-slate-950">
                    {isAdmin
                      ? `รออนุมัติ ${pendingList.length} คำขอ (${totalPendingItems} จุดแก้ไข)`
                      : `คำขอของฉันที่รออนุมัติ ${pendingList.length} คำขอ (${totalPendingItems} จุดแก้ไข)`}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                {isAdmin
                  ? 'แยกคำขอตาม User อย่างชัดเจน • เลือกกด Approve ทีละจุด หรือกด Approve ทั้งหมดของ User นั้นๆ ได้ทันที'
                  : 'แสดงเฉพาะรายการคำขออนุมัติและประวัติการแก้ไขของคุณเท่านั้น (ไม่แสดงข้อมูลของผู้อื่น)'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Active User Status Bar (Admin sees quick account switcher; User sees strict privacy notice) */}
        <div className="px-6 py-2.5 bg-indigo-50/80 border-b border-indigo-100 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-600" />
            <span className="font-bold text-slate-700">สถานะผู้ใช้งานปัจจุบัน:</span>
            <span
              className={`px-2.5 py-0.5 rounded-full font-black text-[11px] border ${
                isAdmin
                  ? 'bg-indigo-600 text-white border-indigo-700'
                  : 'bg-emerald-100 text-emerald-800 border-emerald-300'
              }`}
            >
              {user?.displayName || 'User'} (
              {isAdmin
                ? 'Master Admin - อนุมัติรายจุด/รายคนได้'
                : 'User / Editor - ดูเฉพาะสถานะคำขอของตนเอง'})
            </span>
          </div>

          {isAdmin ? (
            <div className="text-[11px] font-bold text-slate-700 bg-white border border-slate-200 px-2.5 py-1 rounded-lg flex items-center gap-1.5">
              <span>🛡️ สิทธิ์ Master Admin: ดูและพิจารณาคำขออนุมัติจากทุกผู้ใช้งานในระบบ</span>
            </div>
          ) : (
            <div className="text-[11px] font-bold text-indigo-800 bg-white border border-indigo-200 px-2.5 py-1 rounded-lg">
              🔒 ความเป็นส่วนตัว: คุณจะเห็นเฉพาะรายการขออนุมัติของบัญชี {user?.displayName || user?.username} เท่านั้น
            </div>
          )}
        </div>

        {/* Tabs + User Filter Pills */}
        <div className="px-6 pt-3 pb-2.5 bg-slate-50 border-b border-slate-200 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('pending');
                  setSelectedUserFilter('ALL');
                }}
                className={`px-4 py-2 text-xs font-black rounded-xl border transition-all flex items-center gap-2 cursor-pointer ${
                  activeTab === 'pending'
                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                }`}
              >
                <Clock className="w-4 h-4 text-amber-300" />
                <span>รายการรออนุมัติ (Pending)</span>
                <span
                  className={`px-2 py-0.2 rounded-full text-[10px] ${
                    pendingList.length > 0
                      ? 'bg-amber-400 text-slate-950 font-black'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {pendingList.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('history');
                  setSelectedUserFilter('ALL');
                }}
                className={`px-4 py-2 text-xs font-black rounded-xl border transition-all flex items-center gap-2 cursor-pointer ${
                  activeTab === 'history'
                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileCheck2 className="w-4 h-4 text-emerald-400" />
                <span>ประวัติการอนุมัติ / ปฏิเสธ (History)</span>
                <span
                  className={`px-2 py-0.2 rounded-full text-[10px] ${
                    activeTab === 'history'
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {historyList.length}
                </span>
              </button>

              {/* Mode Quick Filter (All / C&I / Residential) */}
              <div className="flex items-center p-1 bg-white border border-slate-200 rounded-xl gap-1 ml-1">
                <button
                  type="button"
                  onClick={() => setSelectedModeFilter('ALL')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    selectedModeFilter === 'ALL'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  ทุกโหมด
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedModeFilter('cni')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    selectedModeFilter === 'cni'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  C&I
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedModeFilter('residential')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    selectedModeFilter === 'residential'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Residential
                </button>
              </div>
            </div>

            {/* Per-User Quick Filter Bar (Visible ONLY to Admin) */}
            {isAdmin && userGroups.length > 0 && (
              <div className="flex items-center flex-wrap gap-1.5">
                <span className="text-[11px] font-bold text-slate-500 mr-1 flex items-center gap-1">
                  <Layers className="w-3.5 h-3.5 text-indigo-600" />
                  <span>แยกตาม User:</span>
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedUserFilter('ALL')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                    selectedUserFilter === 'ALL'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  ทุก User ({userGroups.length} คน)
                </button>
                {userGroups.map((grp) => {
                  const active = selectedUserFilter === grp.userKey;
                  return (
                    <button
                      key={grp.userKey}
                      type="button"
                      onClick={() => setSelectedUserFilter(grp.userKey)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all flex items-center gap-1.5 cursor-pointer ${
                        active
                          ? 'bg-indigo-600 text-white border-indigo-700 shadow-2xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/40'
                      }`}
                    >
                      <span>👤 {grp.requesterDisplayName}</span>
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                          active
                            ? 'bg-amber-300 text-slate-950'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {activeTab === 'pending'
                          ? `${grp.pendingItemsCount} จุด`
                          : `${grp.requests.length} คำขอ`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Content List Grouped by User */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-6 bg-slate-100/70">
          {filteredUserGroups.length === 0 ? (
            <div className="py-14 text-center bg-white border border-dashed border-slate-300 rounded-2xl p-8 space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div className="text-sm font-black text-slate-800">
                {activeTab === 'pending'
                  ? isAdmin
                    ? 'ไม่มีคำขอแก้ไข Flow ที่รอการอนุมัติในขณะนี้'
                    : 'คุณยังไม่มีคำขอแก้ไข Flow ที่รอการอนุมัติในขณะนี้'
                  : isAdmin
                  ? 'ยังไม่มีประวัติการอนุมัติหรือปฏิเสธ'
                  : 'คุณยังไม่มีประวัติการอนุมัติหรือปฏิเสธคำขอ'}
              </div>
            </div>
          ) : (
            filteredUserGroups.map((grp) => {
              const isUserProcessing = processingKey === `user_${grp.userKey}`;
              const initials = (grp.requesterDisplayName || 'U')
                .slice(0, 2)
                .toUpperCase();

              return (
                <div
                  key={grp.userKey}
                  className="bg-white border-2 border-indigo-200/90 rounded-2xl shadow-sm overflow-hidden"
                >
                  {/* ========================================================= */}
                  {/* USER GROUP HEADER (Clearly separates each User's requests) */}
                  {/* ========================================================= */}
                  <div className="px-5 py-3.5 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-amber-400 text-slate-950 font-black text-sm flex items-center justify-center shadow-xs shrink-0">
                        {initials}
                      </div>
                      <div>
                        <div className="flex items-center flex-wrap gap-2">
                          <span className="text-sm sm:text-base font-black text-white">
                            ผู้ขออนุมัติ: {grp.requesterDisplayName}
                          </span>
                          <span className="text-xs text-indigo-200 font-semibold">
                            ({grp.requesterDepartment})
                          </span>
                          <span className="text-[11px] text-amber-300 font-bold">
                            • {grp.requests.length} คำขอ ({grp.totalItemsCount} รายการแก้ไข)
                          </span>
                        </div>
                        <div className="flex items-center flex-wrap gap-3 text-[11px] text-slate-300 mt-0.5">
                          {grp.pendingItemsCount > 0 && (
                            <span className="text-amber-300 font-bold">
                              ⏳ รออนุมัติ {grp.pendingItemsCount} จุด
                            </span>
                          )}
                          {grp.approvedItemsCount > 0 && (
                            <span className="text-emerald-300 font-bold">
                              ✓ อนุมัติแล้ว {grp.approvedItemsCount} จุด
                            </span>
                          )}
                          {grp.rejectedItemsCount > 0 && (
                            <span className="text-rose-300 font-bold">
                              ✕ ปฏิเสธแล้ว {grp.rejectedItemsCount} จุด
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Batch Action: Approve All / Reject All for THIS User */}
                    {isAdmin && activeTab === 'pending' && grp.pendingItemsCount > 0 && (
                      <div className="flex items-center flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={Boolean(processingKey)}
                          onClick={() => handleDecisionAllForUser(grp, 'rejected')}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-600 text-rose-200 hover:text-white border border-rose-400/40 text-xs font-bold transition-all cursor-pointer disabled:opacity-50"
                          title={`ปฏิเสธคำขอทั้งหมดของ ${grp.requesterDisplayName}`}
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>ปฏิเสธทั้งหมดของ {grp.requesterDisplayName}</span>
                        </button>

                        <button
                          type="button"
                          disabled={Boolean(processingKey)}
                          onClick={() => handleDecisionAllForUser(grp, 'approved')}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black shadow-md transition-all cursor-pointer disabled:opacity-50"
                          title={`อนุมัติทุกรายการที่รออนุมัติของ ${grp.requesterDisplayName} ขึ้นหน้าหลักทันที`}
                        >
                          <UserCheck className="w-4 h-4" />
                          <span>
                            {isUserProcessing
                              ? 'กำลังอนุมัติ...'
                              : `Approve ทั้งหมดของ ${grp.requesterDisplayName} (${grp.pendingItemsCount} จุด)`}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* ========================================================= */}
                  {/* THIS USER'S REQUEST CARDS */}
                  {/* ========================================================= */}
                  <div className="p-4 sm:p-5 space-y-4 bg-slate-50/60 divide-y divide-slate-200/60">
                    {grp.requests.map((req) => {
                      const isExpanded = expandedIds[req.id] ?? true;
                      const isPending = req.status === 'pending';
                      const isApproved = req.status === 'approved';
                      const items = req.changesSummary || [];

                      const pendingInReqCount = items.filter(
                        (c) => (c.itemStatus || 'pending') === 'pending'
                      ).length;
                      const approvedInReqCount = items.filter(
                        (c) => c.itemStatus === 'approved'
                      ).length;
                      const rejectedInReqCount = items.filter(
                        (c) => c.itemStatus === 'rejected'
                      ).length;

                      const selectedKeys = getSelectedKeysForReq(req);
                      const allPendingSelected =
                        pendingInReqCount > 0 && selectedKeys.length === pendingInReqCount;

                      return (
                        <div
                          key={req.id}
                          className={`bg-white border rounded-xl shadow-2xs overflow-hidden transition-all first:mt-0 pt-0 ${
                            isPending
                              ? 'border-indigo-200'
                              : isApproved
                              ? 'border-emerald-200'
                              : 'border-rose-200'
                          }`}
                        >
                          {/* Request Sub-Header */}
                          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center flex-wrap gap-2">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-black border ${
                                  getFlowModeFromSectionId(req.sectionId) === 'residential'
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                                    : 'bg-blue-50 text-blue-800 border-blue-300'
                                }`}
                              >
                                {getFlowModeShortLabel(getFlowModeFromSectionId(req.sectionId))}
                              </span>
                              <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-xs font-black">
                                {req.sectionCode}: {req.sectionTitle}
                              </span>

                              {isPending ? (
                                <span className="text-xs font-bold text-amber-800">
                                  • รออนุมัติ {pendingInReqCount} จุด
                                  {approvedInReqCount > 0
                                    ? ` (อนุมัติแล้ว ${approvedInReqCount} จุด)`
                                    : ''}
                                </span>
                              ) : isApproved ? (
                                <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>
                                    อนุมัติแล้ว ({approvedInReqCount || items.length} จุด)
                                  </span>
                                </span>
                              ) : (
                                <span className="text-xs font-bold text-rose-700 flex items-center gap-1">
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>ปฏิเสธคำขอแล้ว</span>
                                </span>
                              )}

                              <span className="text-xs text-slate-400">•</span>
                              <span className="text-xs text-slate-500">
                                ส่งเมื่อ {req.createdAt}
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onPreviewRequest(req)}
                                className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white border border-indigo-200 text-[11px] font-black transition-colors cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>ดูตัวอย่างบนกระดาน (Preview)</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleCopyTeams(req)}
                                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-[11px] transition-colors cursor-pointer"
                                title="คัดลอกข้อความแจ้งเตือนสำหรับ MS Teams"
                              >
                                {copiedId === req.id ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                    <span className="text-emerald-700">คัดลอกแล้ว</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>คัดลอกแจ้ง Teams</span>
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => deleteApprovalRequest(req.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                title="ลบรายการคำขอนี้"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Request Body */}
                          <div className="p-4 space-y-3.5">
                            {/* Version Rollback Highlight Banner */}
                            {req.isVersionRollback && (
                              <div className="p-3.5 rounded-xl bg-purple-50/90 border border-purple-200 flex items-start gap-2.5 text-xs shadow-2xs">
                                <RotateCcw className="w-4 h-4 text-purple-700 shrink-0 mt-0.5" />
                                <div className="flex-1">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="font-black text-purple-950 text-sm">
                                      คำขอย้อนประวัติเวอร์ชัน: {req.targetVersionLabel || 'เวอร์ชันเก่า'}
                                    </span>
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-purple-200/80 text-purple-900 border border-purple-300">
                                      ย้อนข้ามประวัติ • ต้องได้รับความเห็นชอบจาก Admin
                                    </span>
                                  </div>
                                  <p className="text-purple-800 text-[11px] mt-1">
                                    เมื่อ Admin กด Approve ผังงานจะถูก Rollback กลับไปใช้สถานะของเวอร์ชันนี้ และบันทึกประวัติซิงค์ให้ทีมงานทุกคนทันที
                                  </p>
                                </div>
                              </div>
                            )}

                            {/* User Note */}
                            {req.requesterNote && (
                              <div className="p-3 rounded-xl bg-indigo-50/50 border border-indigo-100 flex items-start gap-2.5 text-xs">
                                <MessageSquareText className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                                <div>
                                  <span className="font-black text-indigo-950">
                                    หมายเหตุจาก {req.requesterDisplayName}:{' '}
                                  </span>
                                  <span className="text-slate-700">{req.requesterNote}</span>
                                </div>
                              </div>
                            )}

                            {/* Per-Item Changes Table / Accordion */}
                            <div className="border border-slate-200 rounded-xl overflow-hidden">
                              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div className="flex items-center gap-3">
                                  {isAdmin && isPending && pendingInReqCount > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => toggleSelectAllPendingInReq(req)}
                                      className="flex items-center gap-1.5 text-xs font-bold text-indigo-700 hover:text-indigo-900 cursor-pointer"
                                      title="ติ๊กเลือกหรือยกเลิกการเลือกทุกรายการที่รออนุมัติในคำขอนี้"
                                    >
                                      {allPendingSelected ? (
                                        <CheckSquare className="w-4 h-4 text-indigo-600" />
                                      ) : (
                                        <Square className="w-4 h-4 text-slate-400" />
                                      )}
                                      <span>เลือกทั้งหมด ({pendingInReqCount})</span>
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => toggleExpand(req.id)}
                                    className="flex items-center gap-1.5 font-black text-slate-800 cursor-pointer"
                                  >
                                    <Sparkles className="w-4 h-4 text-amber-500" />
                                    <span>
                                      รายการจุดที่แก้ไข ({items.length} รายการ — เลือกกด Approve ทีละอย่างได้)
                                    </span>
                                  </button>
                                </div>

                                <div className="flex items-center gap-2">
                                  {approvedInReqCount > 0 && (
                                    <span className="text-[11px] font-bold text-emerald-700">
                                      อนุมัติแล้ว {approvedInReqCount}
                                    </span>
                                  )}
                                  {rejectedInReqCount > 0 && (
                                    <span className="text-[11px] font-bold text-rose-600">
                                      ปฏิเสธแล้ว {rejectedInReqCount}
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => toggleExpand(req.id)}
                                    className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                                  >
                                    {isExpanded ? (
                                      <ChevronUp className="w-4 h-4" />
                                    ) : (
                                      <ChevronDown className="w-4 h-4" />
                                    )}
                                  </button>
                                </div>
                              </div>

                              {isExpanded && (
                                <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto bg-white">
                                  {items.map((ch, idx) => {
                                    const itemKey = getChangeItemKey(ch, idx);
                                    const itemStatus =
                                      ch.itemStatus ||
                                      (req.status === 'pending' ? 'pending' : req.status);
                                    const isItemPending = itemStatus === 'pending';
                                    const isItemApproved = itemStatus === 'approved';
                                    const isItemRejected = itemStatus === 'rejected';
                                    const isChecked = Boolean(
                                      selectedItemKeysByReq[req.id]?.[itemKey]
                                    );
                                    const badge = getChangeBadgeStyle(ch.type);
                                    const isEdgeChange =
                                      ch.type === 'edge-added' ||
                                      ch.type === 'edge-modified' ||
                                      ch.type === 'edge-deleted';

                                    return (
                                      <div
                                        key={itemKey}
                                        className={`px-4 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 text-xs transition-colors ${
                                          isItemApproved
                                            ? 'bg-emerald-50/40'
                                            : isItemRejected
                                            ? 'bg-rose-50/30 opacity-75'
                                            : isChecked
                                            ? 'bg-indigo-50/70'
                                            : 'hover:bg-slate-50'
                                        }`}
                                      >
                                        <div className="flex items-start gap-2.5 flex-1 min-w-0">
                                          {/* Checkbox for Multi-Select Per-Item Approval */}
                                          {isAdmin && isPending && (
                                            <button
                                              type="button"
                                              disabled={!isItemPending}
                                              onClick={() => toggleSelectItem(req.id, itemKey)}
                                              className={`mt-0.5 shrink-0 ${
                                                isItemPending
                                                  ? 'cursor-pointer text-indigo-600 hover:text-indigo-800'
                                                  : 'cursor-default text-slate-300'
                                              }`}
                                              title={
                                                isItemPending
                                                  ? 'คลิกเพื่อเลือกรายการนี้สำหรับอนุมัติพร้อมกัน'
                                                  : 'รายการนี้ถูกพิจารณาแล้ว'
                                              }
                                            >
                                              {isItemApproved ? (
                                                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                              ) : isItemRejected ? (
                                                <XCircle className="w-4 h-4 text-rose-500" />
                                              ) : isChecked ? (
                                                <CheckSquare className="w-4 h-4 text-indigo-600" />
                                              ) : (
                                                <Square className="w-4 h-4 text-slate-400" />
                                              )}
                                            </button>
                                          )}

                                          <div className="mt-0.5 shrink-0">{badge.icon}</div>

                                          <div
                                            onClick={() => onPreviewRequest(req, ch)}
                                            className="flex-1 min-w-0 cursor-pointer"
                                            title="คลิกเพื่อเปิดกระดานและส่องดูจุดที่แก้ไขนี้"
                                          >
                                            <div className="flex items-center flex-wrap gap-1.5">
                                              <span
                                                className={`text-[10px] font-bold px-2 py-0.5 rounded border ${badge.bg}`}
                                              >
                                                {badge.label}
                                              </span>
                                              {ch.code && (
                                                <span className="font-mono font-bold text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-800">
                                                  {ch.code}
                                                </span>
                                              )}
                                              <span
                                                className={`font-bold ${
                                                  isItemRejected
                                                    ? 'line-through text-slate-500'
                                                    : 'text-slate-900'
                                                }`}
                                              >
                                                {ch.title}
                                              </span>

                                              {/* Item Status Label */}
                                              {isItemApproved && (
                                                <span className="text-[11px] font-black text-emerald-700">
                                                  • ✓ อนุมัติแล้ว
                                                </span>
                                              )}
                                              {isItemRejected && (
                                                <span className="text-[11px] font-black text-rose-600">
                                                  • ✕ ปฏิเสธแล้ว
                                                </span>
                                              )}
                                            </div>
                                            <p className="text-[11px] text-slate-600 mt-0.5">
                                              {ch.detail}
                                            </p>
                                          </div>
                                        </div>

                                        {/* Right Side: Per-Item Spotlight + Per-Item Approve / Reject Buttons */}
                                        <div className="flex items-center gap-1.5 shrink-0">
                                          <button
                                            type="button"
                                            onClick={() => onPreviewRequest(req, ch)}
                                            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-black border transition-all cursor-pointer ${
                                              isEdgeChange
                                                ? 'bg-emerald-50 hover:bg-emerald-600 text-emerald-800 hover:text-white border-emerald-300'
                                                : 'bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white border-indigo-200'
                                            }`}
                                            title="เปิดดูและ Highlight จุดนี้บนกระดาน"
                                          >
                                            <Eye className="w-3 h-3" />
                                            <span>
                                              {isEdgeChange ? 'ส่องเส้น' : 'ดูจุดนี้'}
                                            </span>
                                          </button>

                                          {isAdmin && isPending && isItemPending && (
                                            <>
                                              <button
                                                type="button"
                                                disabled={Boolean(processingKey)}
                                                onClick={() =>
                                                  handleDecisionItems(
                                                    req,
                                                    [itemKey],
                                                    'approved',
                                                    ch.code || ch.title
                                                  )
                                                }
                                                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-black shadow-2xs transition-all cursor-pointer disabled:opacity-50"
                                                title="อนุมัติเฉพาะรายการนี้ขึ้นหน้าหลักทันที"
                                              >
                                                <Check className="w-3 h-3" />
                                                <span>Approve จุดนี้</span>
                                              </button>

                                              <button
                                                type="button"
                                                disabled={Boolean(processingKey)}
                                                onClick={() =>
                                                  handleDecisionItems(
                                                    req,
                                                    [itemKey],
                                                    'rejected',
                                                    ch.code || ch.title
                                                  )
                                                }
                                                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 text-[10.5px] font-bold transition-all cursor-pointer disabled:opacity-50"
                                                title="ปฏิเสธเฉพาะรายการนี้"
                                              >
                                                <X className="w-3 h-3" />
                                                <span>ปฏิเสธ</span>
                                              </button>
                                            </>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>

                            {/* Review Status if already resolved */}
                            {!isPending && (
                              <div
                                className={`p-3 rounded-xl border text-xs flex items-center justify-between ${
                                  isApproved
                                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                                    : 'bg-rose-50/70 border-rose-200 text-rose-900'
                                }`}
                              >
                                <div>
                                  <span className="font-bold">
                                    {isApproved ? 'อนุมัติโดย:' : 'ปฏิเสธโดย:'}{' '}
                                  </span>
                                  <span className="font-black">
                                    {req.reviewedBy || 'Master Admin'}
                                  </span>
                                  {req.reviewedAt && (
                                    <span className="text-slate-500 ml-2">
                                      ({req.reviewedAt})
                                    </span>
                                  )}
                                  {req.reviewComment && (
                                    <p className="mt-1 text-slate-700">
                                      <strong>ความเห็น Admin:</strong> {req.reviewComment}
                                    </p>
                                  )}
                                </div>
                              </div>
                            )}

                            {/* Request-Level Action Footer */}
                            {isPending && (
                              <div className="pt-2 border-t border-slate-100 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5">
                                {isAdmin ? (
                                  <>
                                    <input
                                      type="text"
                                      value={reviewComments[req.id] || ''}
                                      onChange={(e) =>
                                        setReviewComments((prev) => ({
                                          ...prev,
                                          [req.id]: e.target.value,
                                        }))
                                      }
                                      placeholder="หมายเหตุ / ความเห็น Admin (ถ้ามี)..."
                                      className="px-3 py-1.5 text-xs rounded-xl border border-slate-300 focus:border-indigo-500 outline-none flex-1 min-w-[180px]"
                                    />

                                    <div className="flex flex-wrap items-center gap-2 justify-end">
                                      {/* Selected Checkboxes Action Buttons */}
                                      {selectedKeys.length > 0 && (
                                        <>
                                          <button
                                            type="button"
                                            disabled={Boolean(processingKey)}
                                            onClick={() =>
                                              handleDecisionItems(
                                                req,
                                                selectedKeys,
                                                'rejected'
                                              )
                                            }
                                            className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-100 hover:bg-rose-600 text-rose-800 hover:text-white border border-rose-300 text-xs font-black transition-all cursor-pointer"
                                          >
                                            <X className="w-3.5 h-3.5" />
                                            <span>
                                              ปฏิเสธที่เลือก ({selectedKeys.length})
                                            </span>
                                          </button>

                                          <button
                                            type="button"
                                            disabled={Boolean(processingKey)}
                                            onClick={() =>
                                              handleDecisionItems(
                                                req,
                                                selectedKeys,
                                                'approved'
                                              )
                                            }
                                            className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-xs transition-all cursor-pointer"
                                          >
                                            <CheckSquare className="w-3.5 h-3.5" />
                                            <span>
                                              Approve ที่เลือก ({selectedKeys.length} จุด)
                                            </span>
                                          </button>
                                        </>
                                      )}

                                      <button
                                        type="button"
                                        disabled={Boolean(processingKey)}
                                        onClick={() =>
                                          handleDecisionRequest(req, 'rejected')
                                        }
                                        className="flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-300 text-xs font-black transition-all cursor-pointer"
                                      >
                                        <XCircle className="w-3.5 h-3.5" />
                                        <span>ปฏิเสธทั้งคำขอ</span>
                                      </button>

                                      <button
                                        type="button"
                                        disabled={Boolean(processingKey)}
                                        onClick={() =>
                                          handleDecisionRequest(req, 'approved')
                                        }
                                        className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-xs transition-all cursor-pointer"
                                      >
                                        <UserCheck className="w-4 h-4" />
                                        <span>
                                          {req.isVersionRollback
                                            ? `Approve & ย้อนคืนเวอร์ชัน (${req.targetVersionLabel || 'Rollback'})`
                                            : `Approve ทั้งคำขอนี้ (${pendingInReqCount} จุด)`}
                                        </span>
                                      </button>
                                    </div>
                                  </>
                                ) : (
                                  <div className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-xl">
                                    ⏳ รอ Master Admin ตรวจสอบและเลือกกด Approve รายจุดหรือทั้งหมด
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
