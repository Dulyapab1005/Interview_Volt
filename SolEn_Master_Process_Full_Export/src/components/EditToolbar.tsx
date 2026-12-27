import React, { useRef } from 'react';
import {
  Plus,
  Undo2,
  Redo2,
  Save,
  RotateCcw,
  CheckCircle2,
  Sparkles,
  GitBranch,
  Play,
  StopCircle,
  Wrench,
  Layers,
  ArrowRight,
  HelpCircle,
  X,
  Copy,
  ClipboardPaste,
  CopyPlus,
  Trash2,
  ChevronDown,
  Send,
  History,
  Check,
} from 'lucide-react';
import { NodeType, Swimlane, SwimlaneId } from '../types';

interface EditToolbarProps {
  onAddNode: (type: NodeType, swimlaneId?: SwimlaneId) => void;
  swimlanes?: Swimlane[];
  selectedSwimlane?: SwimlaneId | 'all';
  onSelectSwimlane?: (s: SwimlaneId | 'all') => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  hasSelection?: boolean;
  hasClipboard?: boolean;
  onCopy?: () => void;
  onPaste?: () => void;
  onDuplicate?: () => void;
  onDeleteSelected?: () => void;
  onSave: () => void;
  onDiscard: () => void;
  onExport?: () => void;
  onImport?: (file: File) => void;
  isDirty: boolean;
  lastSavedTime: string | null;
  onExitEditMode: () => void;
  isAdmin?: boolean;
  pendingDraftChangesCount?: number;
  onOpenVersionHistory?: () => void;
}

export const EditToolbar: React.FC<EditToolbarProps> = ({
  onAddNode,
  swimlanes = [],
  selectedSwimlane = 'all',
  onSelectSwimlane,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  hasSelection = false,
  hasClipboard = false,
  onCopy,
  onPaste,
  onDuplicate,
  onDeleteSelected,
  onSave,
  onDiscard,
  isDirty,
  lastSavedTime,
  onExitEditMode,
  isAdmin = true,
  pendingDraftChangesCount = 0,
  onOpenVersionHistory,
}) => {
  const [showAddMenu, setShowAddMenu] = React.useState(false);
  const [targetLaneId, setTargetLaneId] = React.useState<SwimlaneId | ''>('');

  const effectiveLaneId: SwimlaneId | undefined =
    (targetLaneId && swimlanes.some((l) => l.id === targetLaneId) ? targetLaneId : undefined) ||
    (selectedSwimlane !== 'all' ? selectedSwimlane : undefined);

  return (
    <div
      id="edit-mode-toolbar"
      className="bg-amber-50/95 border-b-2 border-amber-300 px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2.5 text-xs select-none z-20 backdrop-blur-md shadow-xs animate-in slide-in-from-top-1 duration-150"
    >
      {/* Left: Edit Mode Badge & Direct 1-Click Create Box Buttons on Tab Bar */}
      <div className="flex items-center flex-wrap gap-2">
        <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-black text-[11px] uppercase tracking-wider shadow-xs">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Edit Mode</span>
        </div>

        {/* Optional Target Team Swimlane Selector for New Boxes */}
        {swimlanes.length > 0 && (
          <div className="flex items-center bg-white border border-amber-300 rounded-xl px-2 py-1 shadow-2xs">
            <span className="text-[10px] font-bold text-slate-500 mr-1.5 hidden md:inline">
              สร้างลงทีม:
            </span>
            <select
              id="select-target-swimlane-add"
              value={
                targetLaneId && swimlanes.some((l) => l.id === targetLaneId)
                  ? targetLaneId
                  : selectedSwimlane !== 'all'
                  ? selectedSwimlane
                  : ''
              }
              onChange={(e) => {
                const val = e.target.value as SwimlaneId | '';
                setTargetLaneId(val);
                if (onSelectSwimlane) {
                  onSelectSwimlane(val ? val : 'all');
                }
              }}
              className="text-xs font-bold text-slate-800 bg-transparent focus:outline-none cursor-pointer max-w-[160px] truncate"
              title="เลือกแถบทีมที่จะวางกล่องใหม่"
            >
              <option value="">อัตโนมัติ (ตามโหนดที่เลือก / ทีมแรก)</option>
              {swimlanes.map((lane) => (
                <option key={lane.id} value={lane.id}>
                  {lane.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Single Unified "สร้างกล่องใหม่" Button with Type Picker */}
        <div className="relative">
          <button
            id="btn-add-step-dropdown"
            type="button"
            onClick={() => setShowAddMenu(!showAddMenu)}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white font-bold text-xs shadow-sm transition-all cursor-pointer"
            title="คลิกเพื่อสร้างกล่องใหม่ลงในผังกระบวนการ"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>สร้างกล่องใหม่</span>
            <ChevronDown className={`w-3.5 h-3.5 text-blue-200 transition-transform duration-150 ${showAddMenu ? 'rotate-180' : ''}`} />
          </button>

          {showAddMenu && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setShowAddMenu(false)}
              />
              <div className="absolute left-0 top-full mt-1.5 w-68 bg-white border border-slate-200 rounded-2xl shadow-2xl p-1.5 z-40 space-y-1 text-slate-900 animate-in zoom-in-95 duration-150">
                <div className="px-2.5 py-1 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  เลือกประเภทกล่องที่ต้องการสร้าง
                </div>

                <button
                  id="btn-create-process-node"
                  type="button"
                  onClick={() => {
                    onAddNode('process', effectiveLaneId);
                    setShowAddMenu(false);
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-blue-50 flex items-center gap-2.5 transition-colors group cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 border border-blue-200 flex items-center justify-center text-xs font-bold shrink-0">
                    <Layers className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <div className="font-bold text-xs text-slate-800 group-hover:text-blue-700">
                      Process (กล่องขั้นตอนปฏิบัติงาน)
                    </div>
                    <div className="text-[10px] text-slate-500 font-medium">
                      การทำงานทั่วไป / บันทึกข้อมูล
                    </div>
                  </div>
                </button>

                <button
                  id="btn-create-decision-node"
                  type="button"
                  onClick={() => {
                    onAddNode('decision', effectiveLaneId);
                    setShowAddMenu(false);
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-amber-50 flex items-center gap-2.5 transition-colors group cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 border border-amber-200 flex items-center justify-center text-xs font-bold shrink-0">
                    <GitBranch className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <div className="font-bold text-xs text-slate-800 group-hover:text-amber-700">
                      Decision (กล่องจุดตัดสินใจ / เงื่อนไข)
                    </div>
                    <div className="text-[10px] text-slate-500 font-medium">
                      แยกสาขา ใช่ / ไม่ใช่ (Branching)
                    </div>
                  </div>
                </button>

                <button
                  id="btn-create-start-node"
                  type="button"
                  onClick={() => {
                    onAddNode('start', effectiveLaneId);
                    setShowAddMenu(false);
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-blue-50 flex items-center gap-2.5 transition-colors group cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-bold shrink-0">
                    <Play className="w-3 h-3 fill-white" />
                  </div>
                  <div>
                    <div className="font-bold text-xs text-slate-800 group-hover:text-blue-700">
                      Start (กล่องจุดเริ่มต้น)
                    </div>
                    <div className="text-[10px] text-slate-500 font-medium">
                      รับลีดเข้ามาเริ่มต้นโฟลว์
                    </div>
                  </div>
                </button>

                <button
                  id="btn-create-end-node"
                  type="button"
                  onClick={() => {
                    onAddNode('end', effectiveLaneId);
                    setShowAddMenu(false);
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-rose-50 flex items-center gap-2.5 transition-colors group cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 border border-rose-200 flex items-center justify-center text-xs font-bold shrink-0">
                    <StopCircle className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <div className="font-bold text-xs text-slate-800 group-hover:text-rose-700">
                      End (กล่องจุดสิ้นสุด / ปิดเคส)
                    </div>
                    <div className="text-[10px] text-slate-500 font-medium">
                      จบเคส / ปิดเคส Loss
                    </div>
                  </div>
                </button>

                <button
                  id="btn-create-handoff-node"
                  type="button"
                  onClick={() => {
                    onAddNode('handoff', effectiveLaneId);
                    setShowAddMenu(false);
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-emerald-50 flex items-center gap-2.5 transition-colors group cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center text-xs font-bold shrink-0">
                    <ArrowRight className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <div className="font-bold text-xs text-slate-800 group-hover:text-emerald-700">
                      Handoff (กล่องส่งต่อ Section ถัดไป)
                    </div>
                    <div className="text-[10px] text-slate-500 font-medium">
                      ส่งต่องานข้ามไปยัง Section อื่น
                    </div>
                  </div>
                </button>

                <button
                  id="btn-create-tool-node"
                  type="button"
                  onClick={() => {
                    onAddNode('tool', effectiveLaneId);
                    setShowAddMenu(false);
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-slate-50 flex items-center gap-2.5 transition-colors group cursor-pointer"
                >
                  <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-600 border border-slate-200 flex items-center justify-center text-xs font-bold shrink-0">
                    <Wrench className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <div className="font-bold text-xs text-slate-800 group-hover:text-slate-900">
                      System / Tool (กล่องระบบสนับสนุน)
                    </div>
                    <div className="text-[10px] text-slate-500 font-medium">
                      ขั้นตอนอัตโนมัติ / ระบบ CRM / ERP
                    </div>
                  </div>
                </button>
              </div>
            </>
          )}
        </div>

        {/* Undo & Redo Controls */}
        <div className="flex items-center bg-white border border-slate-200 rounded-xl p-0.5 shadow-2xs">
          <button
            id="btn-editor-undo"
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            className="flex items-center gap-1 px-2 py-1 text-slate-700 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent rounded-lg font-semibold transition-colors cursor-pointer"
            title="ย้อนกลับ (Undo: Ctrl+Z)"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span className="hidden xl:inline text-[11px]">Undo</span>
          </button>
          <div className="w-[1px] h-4 bg-slate-200" />
          <button
            id="btn-editor-redo"
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            className="flex items-center gap-1 px-2 py-1 text-slate-700 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent rounded-lg font-semibold transition-colors cursor-pointer"
            title="ทำซ้ำ (Redo: Ctrl+Y / Ctrl+Shift+Z)"
          >
            <Redo2 className="w-3.5 h-3.5" />
            <span className="hidden xl:inline text-[11px]">Redo</span>
          </button>
        </div>

        {/* Copy / Paste / Duplicate / Delete Controls */}
        <div className="flex items-center bg-white border border-slate-200 rounded-xl p-0.5 shadow-2xs">
          {onCopy && (
            <button
              id="btn-editor-copy"
              type="button"
              onClick={onCopy}
              disabled={!hasSelection}
              className="flex items-center gap-1 px-2 py-1 text-slate-700 hover:text-blue-700 hover:bg-blue-50 disabled:opacity-30 disabled:hover:bg-transparent rounded-lg font-semibold transition-colors cursor-pointer"
              title="คัดลอกกล่องที่เลือก (Copy: Ctrl+C)"
            >
              <Copy className="w-3.5 h-3.5" />
              <span className="hidden 2xl:inline text-[11px]">คัดลอก</span>
            </button>
          )}
          {onPaste && (
            <>
              <div className="w-[1px] h-4 bg-slate-200" />
              <button
                id="btn-editor-paste"
                type="button"
                onClick={onPaste}
                disabled={!hasClipboard}
                className="flex items-center gap-1 px-2 py-1 text-slate-700 hover:text-blue-700 hover:bg-blue-50 disabled:opacity-30 disabled:hover:bg-transparent rounded-lg font-semibold transition-colors cursor-pointer"
                title="วางกล่องที่คัดลอกไว้ (Paste: Ctrl+V)"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span className="hidden 2xl:inline text-[11px]">วาง</span>
              </button>
            </>
          )}
          {onDuplicate && (
            <>
              <div className="w-[1px] h-4 bg-slate-200" />
              <button
                id="btn-editor-duplicate"
                type="button"
                onClick={onDuplicate}
                disabled={!hasSelection}
                className="flex items-center gap-1 px-2 py-1 text-slate-700 hover:text-blue-700 hover:bg-blue-50 disabled:opacity-30 disabled:hover:bg-transparent rounded-lg font-semibold transition-colors cursor-pointer"
                title="ทำสำเนากล่องทันที (Duplicate: Ctrl+D)"
              >
                <CopyPlus className="w-3.5 h-3.5" />
                <span className="hidden 2xl:inline text-[11px]">ทำสำเนา</span>
              </button>
            </>
          )}
          {onDeleteSelected && (
            <>
              <div className="w-[1px] h-4 bg-slate-200" />
              <button
                id="btn-editor-delete"
                type="button"
                onClick={onDeleteSelected}
                disabled={!hasSelection}
                className="flex items-center gap-1 px-2 py-1 text-rose-600 hover:text-rose-700 hover:bg-rose-50 disabled:opacity-30 disabled:hover:bg-transparent rounded-lg font-semibold transition-colors cursor-pointer"
                title="ลบกล่องหรือเส้นเชื่อมที่เลือก (Delete / Backspace)"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden 2xl:inline text-[11px]">ลบ</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Right: Persistence & Export/Import & Exit */}
      <div className="flex items-center flex-wrap gap-2">
        {/* Dirty / Saved Status */}
        {!isAdmin ? (
          isDirty || pendingDraftChangesCount > 0 ? (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-100 border border-indigo-300 text-indigo-950 text-[11px] font-bold">
              <span className="w-2 h-2 rounded-full bg-indigo-600 animate-ping" />
              <span>
                ร่างแก้ไข ({pendingDraftChangesCount || 1} จุด) — รอส่ง Admin อนุมัติ
              </span>
            </div>
          ) : (
            <div className="hidden lg:flex items-center gap-1 text-slate-600 text-[11px] font-semibold">
              <span>โหมดแก้ไขของ User (ต้องส่ง Approve ก่อนบันทึกหน้าหลัก)</span>
            </div>
          )
        ) : isDirty ? (
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-bold">
            <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
            <span>มีการแก้ไข (รวมเป็น 1 Version เมื่อกดเสร็จสิ้น)</span>
          </div>
        ) : null}

        {/* Save Changes (Admin) OR Submit for Approval (Non-Admin User) */}
        {isAdmin ? (
          <button
            id="btn-editor-save-changes"
            type="button"
            onClick={onSave}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer"
            title="บันทึกข้อมูลผังงานปัจจุบัน (ยังไม่สร้าง Version จนกว่าจะกด 'เสร็จสิ้น' ออกจากหน้า Edit) (Ctrl+S)"
          >
            <Save className="w-3.5 h-3.5" />
            <span>บันทึกหน้าหลัก (Save)</span>
          </button>
        ) : (
          <button
            id="btn-editor-submit-approval"
            type="button"
            onClick={onSave}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-black text-xs shadow-sm ring-2 ring-indigo-300 transition-all cursor-pointer"
            title="ส่งรายการแก้ไขไปให้ Master Admin กด Approve (Ctrl+S)"
          >
            <Send className="w-3.5 h-3.5" />
            <span>
              ส่งขออนุมัติ (Submit Approve)
              {pendingDraftChangesCount > 0 ? ` (${pendingDraftChangesCount})` : ''}
            </span>
          </button>
        )}

        {/* Discard Changes */}
        <button
          id="btn-editor-discard-changes"
          type="button"
          onClick={onDiscard}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200 text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
          title={
            isAdmin
              ? 'คืนค่าเริ่มต้นของหน้านี้'
              : 'ยกเลิกร่างที่แก้ไขและกลับไปใช้ผังงานหน้าหลักปัจจุบัน'
          }
        >
          <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
          <span className="hidden md:inline">
            {isAdmin ? 'คืนค่าเดิม' : 'ยกเลิกที่แก้ไข'}
          </span>
        </button>

        {/* Version History Button */}
        {onOpenVersionHistory && (
          <button
            id="btn-editor-version-history"
            type="button"
            onClick={onOpenVersionHistory}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-600 hover:text-slate-900 border border-slate-200 text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
            title="ดูประวัติเวอร์ชันและ Replay ไทม์ไลน์"
          >
            <History className="w-3.5 h-3.5 text-slate-500" />
            <span className="hidden xl:inline">ประวัติ</span>
          </button>
        )}

        {/* Exit Edit Mode Button */}
        <button
          id="btn-editor-exit"
          type="button"
          onClick={onExitEditMode}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
          title="เสร็จสิ้นและออกจากหน้า Edit (ระบบจะรวมทุกจุดที่แก้ไขในรอบนี้เป็น 1 Version อัตโนมัติ)"
        >
          <Check className="w-3.5 h-3.5 text-emerald-400 stroke-[2.5]" />
          <span>เสร็จสิ้น</span>
        </button>
      </div>
    </div>
  );
};
