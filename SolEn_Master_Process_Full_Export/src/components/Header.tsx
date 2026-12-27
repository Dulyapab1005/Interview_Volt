import React, { useState, useRef, useEffect } from 'react';
import { 
  GitFork, 
  Clock, 
  Search, 
  X, 
  Play, 
  Image as ImageIcon, 
  Maximize2, 
  RotateCcw, 
  Sparkles, 
  Layers, 
  HelpCircle,
  Activity,
  ShieldCheck,
  ChevronDown,
  ArrowRight,
  CheckCircle2,
  Lock,
  LayoutGrid,
  Users,
  LogOut,
  Plus,
  FileCheck2,
  Building2,
  Home,
  History
} from 'lucide-react';
import { SectionId, SectionMeta, NodeType, FlowMode, getFlowModeShortLabel } from '../types';
import { getSectionsConfigByMode, findSectionMetaById } from '../data/processData';

interface HeaderProps {
  currentVersionLabel?: string;
  flowMode: FlowMode;
  onSwitchFlowMode: (mode: FlowMode) => void;
  currentSectionId: SectionId | 'overview';
  onSelectSection: (sectionId: SectionId | 'overview') => void;
  onOpenTeamView: (teamId?: string) => void;
  onOpenSearch: () => void;
  onResetView: () => void;
  onFitView: () => void;
  onToggleWalkthrough: () => void;
  isWalkthroughActive: boolean;
  onToggleOriginalModal: () => void;
  selectedNodeId: string | null;
  needsVerificationCount: number;
  isEditMode: boolean;
  onToggleEditMode: () => void;
  onQuickAddNode?: (type: NodeType) => void;
  totalNodes: number;
  decisionNodes: number;
  slaNodes: number;
  canEdit: boolean;
  userRole: 'admin' | 'editor' | 'viewer';
  userEmail?: string | null;
  userDisplayName?: string | null;
  userPhotoURL?: string | null;
  onOpenPermissionsModal: () => void;
  pendingApprovalsCount?: number;
  onOpenApprovalsModal?: () => void;
  onOpenChatbot?: () => void;
  onOpenVersionHistory?: () => void;
  onLogout: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentVersionLabel,
  flowMode,
  onSwitchFlowMode,
  currentSectionId,
  onSelectSection,
  onOpenTeamView,
  onOpenSearch,
  onOpenChatbot,
  onOpenVersionHistory,
  onResetView,
  onFitView,
  onToggleWalkthrough,
  isWalkthroughActive,
  onToggleOriginalModal,
  selectedNodeId,
  needsVerificationCount,
  isEditMode,
  onToggleEditMode,
  onQuickAddNode,
  totalNodes,
  decisionNodes,
  slaNodes,
  canEdit,
  userRole,
  userEmail,
  userDisplayName,
  userPhotoURL,
  onOpenPermissionsModal,
  pendingApprovalsCount = 0,
  onOpenApprovalsModal,
  onLogout,
}) => {
  const [isSectionDropdownOpen, setIsSectionDropdownOpen] = useState<boolean>(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const isOverview = currentSectionId === 'overview';
  const modeSections = getSectionsConfigByMode(flowMode);
  const activeSection = !isOverview 
    ? (modeSections.find((s) => s.id === currentSectionId) || findSectionMetaById(currentSectionId))
    : null;
  const isResidential = flowMode === 'residential';

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsSectionDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <header id="solen-header" className="bg-white border-b border-slate-200 text-slate-900 select-none z-30 sticky top-0 shadow-xs">
      {/* Primary Navigation Bar */}
      <div className="px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Left: Brand Logo, Mode Switcher & Section Title Dropdown */}
        <div className="flex items-center gap-3 flex-wrap">
          <button
            onClick={() => onSelectSection('overview')}
            className="p-1 flex items-center justify-center hover:opacity-90 transition-opacity group cursor-pointer"
            title="ไปที่หน้า SolEn Master Process Overview"
          >
            <img src="/Logo-SolEn-800.png" alt="SolEn Logo" className="h-7 w-auto object-contain group-hover:scale-105 transition-transform" />
          </button>
          
          <div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => onSelectSection('overview')}
                className="text-sm sm:text-base font-black text-slate-900 hover:text-blue-600 transition-colors uppercase tracking-tight text-left leading-none"
              >
                SolEn Master Process
              </button>
              <button
                id="btn-version-history-badge"
                type="button"
                onClick={onOpenVersionHistory}
                className={`hidden sm:inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border transition-all cursor-pointer hover:shadow-2xs ${
                  isResidential
                    ? 'bg-emerald-50 hover:bg-emerald-100/90 text-emerald-700 border-emerald-200'
                    : 'bg-blue-50 hover:bg-blue-100/90 text-blue-700 border-blue-200'
                }`}
                title="ดูประวัติเวอร์ชันและ Replay ไทม์ไลน์ (Version History)"
              >
                <History className="w-3 h-3 text-slate-500" />
                <span>{currentVersionLabel ? currentVersionLabel.toUpperCase() : 'V2.0'}</span>
              </button>
              {isEditMode && (
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-500 text-slate-950 shadow-xs animate-pulse">
                  Edit Mode
                </span>
              )}
            </div>

            {/* Sub-label & dropdown trigger */}
            <div className="relative mt-0.5" ref={dropdownRef}>
              <button
                id="btn-section-switcher"
                onClick={() => setIsSectionDropdownOpen(!isSectionDropdownOpen)}
                className="text-xs font-semibold text-slate-700 hover:text-blue-700 flex items-center gap-1.5 px-1.5 py-0.5 -ml-1.5 rounded-lg hover:bg-slate-100 transition-colors group"
                title="คลิกเพื่อสลับ Section ของกระบวนการ"
              >
                {isOverview ? (
                  <span className={`font-bold flex items-center gap-1 ${isResidential ? 'text-emerald-700' : 'text-blue-700'}`}>
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span>Overview (Master Process)</span>
                  </span>
                ) : activeSection ? (
                  <>
                    <span className={`font-bold ${isResidential ? 'text-emerald-700' : 'text-blue-700'}`}>{activeSection.code}:</span>
                    <span className="text-slate-800 font-bold group-hover:text-blue-700 truncate max-w-[180px] sm:max-w-xs">{activeSection.title}</span>
                  </>
                ) : null}
                <ChevronDown className={`w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600 transition-transform duration-200 ${isSectionDropdownOpen ? 'rotate-180' : ''}`} />
              </button>

              {/* Section Dropdown Menu */}
              {isSectionDropdownOpen && (
                <div className="absolute left-0 top-full mt-1.5 w-84 sm:w-96 bg-white border border-slate-200 rounded-2xl shadow-2xl p-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 mb-1 flex items-center justify-between">
                    <span>เลือก Section ({getFlowModeShortLabel(flowMode)} Mode)</span>
                    <span className={isResidential ? 'text-emerald-600' : 'text-blue-600'}>6 Stages</span>
                  </div>

                  {/* Overview Choice in Dropdown */}
                  <button
                    onClick={() => {
                      onSelectSection('overview');
                      setIsSectionDropdownOpen(false);
                    }}
                    className={`w-full text-left p-2.5 rounded-xl transition-all flex items-center justify-between gap-2.5 mb-1 ${
                      isOverview
                        ? 'bg-blue-50 border border-blue-200 text-blue-900'
                        : 'hover:bg-slate-50 text-slate-700 border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <div className={`p-1.5 rounded-lg ${isResidential ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}`}>
                        <LayoutGrid className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="font-bold text-xs">00. Master Process Overview ({getFlowModeShortLabel(flowMode)})</div>
                        <div className="text-[11px] text-slate-500">ภาพรวมเส้นทางกระบวนการทั้งหมด 6 ขั้นตอน</div>
                      </div>
                    </div>
                    {isOverview && <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />}
                  </button>

                  <div className="border-t border-slate-100 my-1 pt-1 space-y-1">
                    {modeSections.map((section) => {
                      const isActive = !isOverview && section.id === currentSectionId;

                      return (
                        <button
                          key={section.id}
                          onClick={() => {
                            onSelectSection(section.id);
                            setIsSectionDropdownOpen(false);
                          }}
                          className={`w-full text-left p-2.5 rounded-xl transition-all flex items-start justify-between gap-2.5 ${
                            isActive
                              ? 'bg-blue-50 border border-blue-200 text-blue-900'
                              : 'hover:bg-slate-50 text-slate-700 border border-transparent'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 mb-0.5">
                              <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                                isActive ? (isResidential ? 'bg-emerald-600 text-white' : 'bg-blue-600 text-white') : 'bg-slate-100 text-slate-600'
                              }`}>
                                {section.code}
                              </span>
                              <span className="font-bold text-xs truncate">
                                {section.shortTitle}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 line-clamp-1 leading-snug">
                              {section.description}
                            </p>
                          </div>

                          <div className="shrink-0 pt-0.5">
                            {isActive ? (
                              <CheckCircle2 className="w-4 h-4 text-blue-600" />
                            ) : (
                              <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Prominent C&I vs Residential Mode Switcher Toggle */}
          <div
            id="flow-mode-switcher-header"
            className="flex items-center p-1 bg-slate-100 border border-slate-200/90 rounded-2xl shadow-inner gap-1 ml-1"
            title="สลับโหมดผังกระบวนการระหว่าง C&I และ Residential"
          >
            <button
              id="btn-mode-cni"
              type="button"
              onClick={() => onSwitchFlowMode('cni')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                flowMode === 'cni'
                  ? 'bg-blue-600 text-white shadow-xs ring-1 ring-blue-700/20'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
              }`}
              title="สลับไปยัง Flow โหมด C&I (Commercial & Industrial)"
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>C&I</span>
            </button>
            <button
              id="btn-mode-residential"
              type="button"
              onClick={() => onSwitchFlowMode('residential')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                flowMode === 'residential'
                  ? 'bg-emerald-600 text-white shadow-xs ring-1 ring-emerald-700/20'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
              }`}
              title="สลับไปยัง Flow โหมด Residential (บ้านพักอาศัย)"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Residential</span>
            </button>
          </div>
        </div>

        {/* Center: Persistent Navigation Tabs (Overview + Sections 1-6) */}
        <div className="hidden xl:flex items-center p-1 bg-slate-100 border border-slate-200 rounded-2xl gap-0.5 shadow-inner">
          <button
            onClick={() => onSelectSection('overview')}
            className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 ${
              isOverview
                ? isResidential
                  ? 'bg-white text-emerald-700 shadow-xs ring-1 ring-emerald-200'
                  : 'bg-white text-blue-700 shadow-xs ring-1 ring-blue-200'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Overview</span>
          </button>

          {modeSections.map((sec, idx) => {
            const isActive = !isOverview && currentSectionId === sec.id;
            return (
              <button
                key={sec.id}
                onClick={() => onSelectSection(sec.id)}
                className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 ${
                  isActive
                    ? isResidential
                      ? 'bg-white text-emerald-700 shadow-xs ring-1 ring-emerald-200'
                      : 'bg-white text-blue-700 shadow-xs ring-1 ring-blue-200'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/50'
                }`}
                title={sec.title}
              >
                <span>{`0${idx + 1}. ${sec.shortTitle.split('.')[1]?.trim() || sec.shortTitle}`}</span>
              </button>
            );
          })}
        </div>

        {/* Right: Actions, Global Search, Team View, Edit Mode */}
        <div className="flex items-center gap-2">
          {/* Global Search Button / Trigger */}
          <button
            id="btn-global-search-header"
            onClick={onOpenSearch}
            className="flex items-center gap-2 px-3 py-1.5 text-xs bg-slate-100 hover:bg-slate-200/70 border border-slate-200 rounded-full text-slate-600 hover:text-slate-900 transition-all shadow-xs group"
            title="ค้นหากระบวนการทั่วทั้ง 5 Sections (Ctrl+K)"
          >
            <Search className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600" />
            <span className="hidden xl:inline">ค้นหากระบวนการ...</span>
            <span className="xl:hidden">ค้นหา</span>
            <kbd className="hidden sm:inline-block px-1.5 py-0.2 text-[9px] font-mono bg-white text-slate-400 rounded border border-slate-200">
              ⌘K
            </kbd>
          </button>

          {/* My Team View Button */}
          <button
            id="btn-my-team-view"
            onClick={() => onOpenTeamView()}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 rounded-xl shadow-xs transition-all hover:border-slate-300"
            title="มุมมองตามทีม (My Team View)"
          >
            <Users className="w-3.5 h-3.5 text-blue-600" />
            <span className="hidden sm:inline">My Team</span>
          </button>

          {/* SolEn AI Assistant Header Button (Available Everywhere) */}
          {onOpenChatbot && (
            <button
              id="btn-open-chatbot-header"
              onClick={onOpenChatbot}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-black bg-gradient-to-r from-amber-500/15 via-amber-400/20 to-amber-500/15 hover:from-amber-500/25 hover:to-amber-500/25 text-amber-900 border border-amber-400/60 rounded-xl shadow-xs transition-all hover:scale-102 cursor-pointer"
              title="เปิด SolEn AI ผู้ช่วยอัจฉริยะประจำระบบ SolEn"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-600 fill-amber-500" />
              <span>SolEn AI</span>
            </button>
          )}

          {/* If inside Section Canvas (Not Overview) */}
          {!isOverview && (
            <>

              {/* Simulation Mode */}
              {!isEditMode && (
                <button
                  id="btn-walkthrough-mode"
                  onClick={onToggleWalkthrough}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl transition-all shadow-xs ${
                    isWalkthroughActive
                      ? 'bg-blue-700 text-white ring-2 ring-blue-300'
                      : 'bg-blue-600 hover:bg-blue-700 text-white'
                  }`}
                  title="จำลองสถานการณ์การเดินเคส (Process Walkthrough Simulation)"
                >
                  <Play className={`w-3.5 h-3.5 ${isWalkthroughActive ? 'fill-white' : ''}`} />
                  <span className="hidden md:inline">จำลองโฟลว์</span>
                </button>
              )}

              {/* View Original Reference Image */}
              <button
                id="btn-view-original-diagram"
                onClick={onToggleOriginalModal}
                className="hidden md:flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl shadow-xs transition-colors"
                title="ดูภาพแผนผังต้นฉบับ (Original Master Flowchart)"
              >
                <ImageIcon className="w-3.5 h-3.5 text-slate-500" />
                <span>ผังต้นฉบับ</span>
              </button>

              {/* Version History Button */}
              {onOpenVersionHistory && (
                <button
                  id="btn-view-version-history"
                  onClick={onOpenVersionHistory}
                  className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl shadow-xs transition-colors cursor-pointer"
                  title="ดูประวัติเวอร์ชันและ Replay ไทม์ไลน์"
                >
                  <History className="w-3.5 h-3.5 text-slate-500" />
                  <span>ประวัติเวอร์ชัน</span>
                </button>
              )}

              {/* Canvas Controls */}
              <div className="flex items-center border border-slate-200 rounded-xl overflow-hidden bg-white shadow-xs">
                <button
                  id="btn-fit-view"
                  onClick={onFitView}
                  className="p-1.5 hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                  title="พอดีหน้าจอ (Fit to Screen)"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
                <div className="w-[1px] h-4 bg-slate-200" />
                <button
                  id="btn-reset-view"
                  onClick={onResetView}
                  className="p-1.5 hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
                  title="รีเซ็ตมุมมอง 100%"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          )}

          {/* Approval Center Button (For Admin to Approve/Reject & Users to check status) */}
          {onOpenApprovalsModal && (
            <button
              id="btn-open-approvals-center"
              onClick={onOpenApprovalsModal}
              className={`relative flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl border shadow-xs transition-all cursor-pointer ${
                pendingApprovalsCount > 0
                  ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300 ring-2 ring-amber-200/70'
                  : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-200'
              }`}
              title="ศูนย์อนุมัติการแก้ไขผังงาน (Flow Approval Center)"
            >
              <FileCheck2
                className={`w-3.5 h-3.5 ${
                  pendingApprovalsCount > 0 ? 'text-amber-600' : 'text-indigo-600'
                }`}
              />
              <span className="hidden sm:inline">
                {userRole === 'admin' ? 'อนุมัติ Flow' : 'สถานะขออนุมัติ'}
              </span>
              {pendingApprovalsCount > 0 && (
                <span className="px-1.5 py-0.2 text-[10px] font-black rounded-full bg-amber-500 text-slate-950 animate-pulse">
                  {pendingApprovalsCount}
                </span>
              )}
            </button>
          )}

          {/* Edit Mode Toggle (Always visible for Editor & Master Admin; auto-opens Section if clicked from Overview) */}
          {canEdit ? (
            <button
              id="btn-toggle-edit-mode"
              onClick={onToggleEditMode}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer ${
                isEditMode
                  ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 ring-2 ring-amber-300'
                  : 'bg-slate-900 hover:bg-slate-800 text-white'
              }`}
              title={isEditMode ? 'สลับกลับไปยังโหมดดูงาน (View Mode)' : 'เข้าสู่โหมดแก้ไขและสร้างกล่อง (Edit Mode)'}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{isEditMode ? 'Exit Edit' : 'Edit Mode'}</span>
              <span className="sm:hidden">{isEditMode ? 'Exit' : 'Edit'}</span>
            </button>
          ) : (
            <div
              id="badge-locked-view-only"
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xl bg-slate-100 text-slate-600 border border-slate-300 select-none"
              title="บัญชีของคุณเป็นสิทธิ์ดูอย่างเดียว (Viewer)"
            >
              <Lock className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">View Only (ดูอย่างเดียว)</span>
              <span className="sm:hidden">View Only</span>
            </div>
          )}

          {/* User Profile Badge (Clickable to open User Management ONLY for Master Admin) */}
          {userRole === 'admin' ? (
            <button
              id="btn-user-permissions"
              onClick={onOpenPermissionsModal}
              className="flex items-center gap-2 pl-2 pr-3 py-1 bg-white hover:bg-slate-50 border border-slate-200 hover:border-blue-300 rounded-full shadow-xs transition-all cursor-pointer"
              title="จัดการบัญชีผู้ใช้และกำหนดสิทธิ์ (Master Admin Role Settings)"
            >
              {userPhotoURL ? (
                <img
                  src={userPhotoURL}
                  alt={userDisplayName || 'User'}
                  className="w-6 h-6 rounded-full object-cover border border-slate-300"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-6 h-6 rounded-full bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center">
                  {userDisplayName ? userDisplayName.slice(0, 2).toUpperCase() : userEmail ? userEmail[0].toUpperCase() : 'AD'}
                </div>
              )}
              <div className="hidden md:flex flex-col items-start leading-none">
                <span className="text-[11px] font-bold text-slate-800 max-w-[110px] truncate">
                  {userDisplayName || (userEmail ? userEmail.split('@')[0] : 'Admin')}
                </span>
              </div>
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full border bg-indigo-50 text-indigo-700 border-indigo-200">
                Master Admin
              </span>
            </button>
          ) : (
            <div
              id="badge-active-user"
              className="flex items-center gap-2 pl-2 pr-3 py-1 bg-slate-50 border border-slate-200 rounded-full select-none"
              title={`ผู้ใช้งาน: ${userDisplayName || ''} (${userRole === 'editor' ? 'Editor - แก้ไขผังงานได้' : 'Viewer - ดูอย่างเดียว'})`}
            >
              {userPhotoURL ? (
                <img
                  src={userPhotoURL}
                  alt={userDisplayName || 'User'}
                  className="w-6 h-6 rounded-full object-cover border border-slate-300"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-6 h-6 rounded-full bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center">
                  {userDisplayName ? userDisplayName.slice(0, 2).toUpperCase() : userEmail ? userEmail[0].toUpperCase() : 'U'}
                </div>
              )}
              <div className="hidden md:flex flex-col items-start leading-none">
                <span className="text-[11px] font-bold text-slate-800 max-w-[110px] truncate">
                  {userDisplayName || (userEmail ? userEmail.split('@')[0] : 'User')}
                </span>
              </div>
              <span
                className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${
                  userRole === 'editor'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                {userRole === 'editor' ? 'Editor' : 'Viewer'}
              </span>
            </div>
          )}

          {/* Direct Logout Button on Header */}
          <button
            id="btn-logout-header"
            onClick={onLogout}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl shadow-xs transition-all cursor-pointer"
            title="ออกจากระบบ (Logout)"
          >
            <LogOut className="w-3.5 h-3.5 text-rose-600" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </div>
    </header>
  );
};
