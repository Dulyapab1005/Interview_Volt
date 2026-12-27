import React, { useState } from 'react';
import {
  Send,
  X,
  Copy,
  Check,
  FileCheck2,
  PlusCircle,
  Pencil,
  Move,
  GitBranch,
  Trash2,
  Layers,
  MessageSquareText,
  Sparkles,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import {
  FlowChangeItem,
  FlowChangeType,
  SectionId,
  getFlowModeFromSectionId,
  getFlowModeShortLabel,
} from '../types';
import { formatTeamsApprovalMessage } from '../utils/approvalDiff';

interface SubmitApprovalModalProps {
  isOpen: boolean;
  sectionId?: SectionId;
  sectionCode: string;
  sectionTitle: string;
  requesterUsername?: string;
  requesterDisplayName: string;
  requesterDepartment: string;
  changesSummary: FlowChangeItem[];
  onClose: () => void;
  onSubmit: (note: string) => Promise<void>;
}

export function getChangeBadgeStyle(type: FlowChangeType) {
  switch (type) {
    case 'node-added':
    case 'edge-added':
      return {
        label: type === 'node-added' ? 'เพิ่มกล่องใหม่' : 'เพิ่มเส้นเชื่อม',
        bg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        icon: <PlusCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />,
      };
    case 'node-modified':
      return {
        label: 'แก้ไขรายละเอียด',
        bg: 'bg-blue-50 text-blue-700 border-blue-200',
        icon: <Pencil className="w-3.5 h-3.5 text-blue-600 shrink-0" />,
      };
    case 'node-moved':
      return {
        label: 'ขยับตำแหน่ง/ขนาด',
        bg: 'bg-amber-50 text-amber-800 border-amber-200',
        icon: <Move className="w-3.5 h-3.5 text-amber-600 shrink-0" />,
      };
    case 'edge-modified':
      return {
        label: 'ปรับเส้นเชื่อม/จุดต่อ',
        bg: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        icon: <GitBranch className="w-3.5 h-3.5 text-indigo-600 shrink-0" />,
      };
    case 'node-deleted':
    case 'edge-deleted':
      return {
        label: type === 'node-deleted' ? 'ลบกล่อง' : 'ลบเส้นเชื่อม',
        bg: 'bg-rose-50 text-rose-700 border-rose-200',
        icon: <Trash2 className="w-3.5 h-3.5 text-rose-600 shrink-0" />,
      };
    case 'version-rollback':
      return {
        label: 'ขอย้อนเวอร์ชันผังงาน',
        bg: 'bg-purple-50 text-purple-700 border-purple-200',
        icon: <RotateCcw className="w-3.5 h-3.5 text-purple-600 shrink-0" />,
      };
    default:
      return {
        label: 'ปรับแถบทีม',
        bg: 'bg-slate-100 text-slate-700 border-slate-200',
        icon: <Layers className="w-3.5 h-3.5 text-slate-600 shrink-0" />,
      };
  }
}

export const SubmitApprovalModal: React.FC<SubmitApprovalModalProps> = ({
  isOpen,
  sectionId = 'section-1',
  sectionCode,
  sectionTitle,
  requesterUsername,
  requesterDisplayName,
  requesterDepartment,
  changesSummary,
  onClose,
  onSubmit,
}) => {
  const [note, setNote] = useState<string>('');
  const [copiedTeams, setCopiedTeams] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  if (!isOpen) return null;

  const currentMode = getFlowModeFromSectionId(sectionId);
  const isResidential = currentMode === 'residential';

  const effectiveChanges: FlowChangeItem[] =
    changesSummary.length > 0
      ? changesSummary
      : [
          {
            type: 'node-modified',
            code: sectionCode,
            title: sectionTitle,
            detail: 'ปรับแต่งตำแหน่งผังงาน / เส้นเชื่อมในกระดาน',
          },
        ];

  const teamsMessage = formatTeamsApprovalMessage({
    sectionId,
    sectionCode,
    sectionTitle,
    requesterUsername,
    requesterDisplayName,
    requesterDepartment,
    requesterNote: note,
    changesSummary: effectiveChanges,
  });

  const handleCopyTeamsMessage = async () => {
    try {
      await navigator.clipboard.writeText(teamsMessage);
      setCopiedTeams(true);
      setTimeout(() => setCopiedTeams(false), 2500);
    } catch {
      // Fallback
    }
  };

  const handleConfirmSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await onSubmit(note);
      setNote('');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-indigo-950 via-slate-900 to-indigo-950 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500 text-slate-950 shadow-sm">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-black tracking-tight">
                  ส่งคำขออนุมัติการแก้ไข Flow (Submit for Admin Approval)
                </h2>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30">
                  User ➔ Admin
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                ระบบจะยังไม่บันทึกทับหน้าหลักจนกว่า Master Admin จะตรวจสอบและกด Approve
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

        {/* Body */}
        <form onSubmit={handleConfirmSubmit} className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Section & Requester Summary Banner */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Section ที่ขออนุมัติแก้ไข
              </span>
              <div className="flex items-center flex-wrap gap-1.5 mt-0.5">
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-black border ${
                    isResidential
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                      : 'bg-blue-50 text-blue-800 border-blue-300'
                  }`}
                >
                  {getFlowModeShortLabel(currentMode)}
                </span>
                <span className="font-black text-slate-900 text-sm">
                  {sectionCode}: {sectionTitle}
                </span>
              </div>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Account ผู้ส่งคำขอแก้ไข (Requester Account)
              </span>
              <div className="flex items-center flex-wrap gap-1.5 mt-0.5">
                {requesterUsername && (
                  <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 border border-indigo-200 font-mono font-black text-xs">
                    @{requesterUsername}
                  </span>
                )}
                <span className="font-bold text-indigo-700 text-sm">
                  {requesterDisplayName}{' '}
                  <span className="text-xs font-medium text-slate-500">
                    ({requesterDepartment})
                  </span>
                </span>
              </div>
            </div>
          </div>

          {/* Auto-detected Changes List */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>
                  รายการจุดที่ปรับแต่งที่ระบบตรวจพบอัตโนมัติ ({effectiveChanges.length} รายการ)
                </span>
              </label>
              <span className="text-[11px] text-slate-500 font-medium">
                เปรียบเทียบกับ Flow หน้าหลักปัจจุบัน
              </span>
            </div>

            <div className="border border-slate-200 rounded-xl bg-slate-50/70 max-h-48 overflow-y-auto divide-y divide-slate-200/70">
              {effectiveChanges.map((item, idx) => {
                const badge = getChangeBadgeStyle(item.type);
                return (
                  <div
                    key={idx}
                    className="px-3.5 py-2.5 flex items-start gap-2.5 text-xs hover:bg-white transition-colors"
                  >
                    <div className="mt-0.5">{badge.icon}</div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center flex-wrap gap-1.5">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${badge.bg}`}
                        >
                          {badge.label}
                        </span>
                        {item.code && (
                          <span className="font-mono font-bold text-[11px] px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-800">
                            {item.code}
                          </span>
                        )}
                        <span className="font-bold text-slate-900 truncate">
                          {item.title}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5">{item.detail}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* User Note for Team & Admin */}
          <div>
            <label
              htmlFor="approval-requester-note"
              className="block text-xs font-black text-slate-800 mb-1.5"
            >
              หมายเหตุแจ้งทีม / ระบุเหตุผลที่ปรับแต่ง (เพื่อให้ Admin ตรวจสอบ)
            </label>
            <textarea
              id="approval-requester-note"
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="เช่น ปรับแนวเส้นเชื่อม 6.04 -> 6.07 ไม่ให้ทับกล่อง และแก้ไข SLA ของขั้นตอนประเมินหน้างาน..."
              className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-slate-300 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none text-slate-800 placeholder:text-slate-400"
            />
          </div>

          {/* Ready-to-copy Microsoft Teams Notification Card */}
          <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-950">
                <MessageSquareText className="w-4 h-4 text-indigo-600" />
                <span>ข้อความแจ้งเตือนสำหรับส่งใน Microsoft Teams / แชททีม</span>
              </div>
              <button
                type="button"
                onClick={handleCopyTeamsMessage}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  copiedTeams
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-white hover:bg-indigo-600 text-indigo-700 hover:text-white border border-indigo-300 shadow-2xs'
                }`}
              >
                {copiedTeams ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>คัดลอกแล้ว! นำไปวางใน Teams ได้เลย</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>คัดลอกข้อความแจ้งใน Teams</span>
                  </>
                )}
              </button>
            </div>
            <pre className="text-[11px] font-sans text-slate-700 bg-white/90 border border-indigo-100 rounded-lg p-2.5 whitespace-pre-wrap leading-relaxed max-h-28 overflow-y-auto">
              {teamsMessage}
            </pre>
          </div>

          {/* Info Notice */}
          <div className="flex items-start gap-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              เมื่อกด <strong>ส่งคำขออนุมัติ</strong> แล้ว หน้าจอหลักจะคงสถานะผังงานมาตรฐานเดิมไว้ก่อน
              จนกว่า <strong>Master Admin</strong> จะเข้ามาตรวจสอบและกด <strong>Approve</strong>{' '}
              ระบบจึงจะบันทึกการเปลี่ยนแปลงนี้ขึ้นหน้าหลักให้ทุกคนเห็นตรงกัน
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
            >
              กลับไปแก้ไขต่อ
            </button>
            <button
              id="btn-confirm-submit-approval"
              type="submit"
              disabled={isSubmitting}
              className="flex items-center gap-2 px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-black shadow-md transition-all cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'กำลังส่งคำขอ...' : 'ยืนยันส่งให้ Admin อนุมัติ'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
