import React from 'react';
import { 
  CheckCircle2, 
  ArrowRight, 
  Layers, 
  Users, 
  Search, 
  Zap, 
  ShieldCheck, 
  Clock, 
  GitFork, 
  FileText,
  Compass,
  Building2,
  CalendarCheck,
  PackageCheck,
  CheckCheck,
  Headphones,
  Home
} from 'lucide-react';
import { SectionId, SectionMeta, FlowMode, getFlowModeLabel, getFlowModeShortLabel } from '../types';
import { getAllSectionsListByMode, getAllNodesByMode, getMasterTeamsByMode } from '../data/allSectionsData';
import { loadSavedNodes, loadSavedSwimlanes } from '../utils/storage';

interface MasterOverviewProps {
  flowMode: FlowMode;
  onSwitchFlowMode: (mode: FlowMode) => void;
  onSelectSection: (sectionId: SectionId, targetNodeId?: string) => void;
  onOpenTeamView: (teamId?: string) => void;
  onOpenSearch: () => void;
}

export const MasterOverview: React.FC<MasterOverviewProps> = ({
  flowMode,
  onSwitchFlowMode,
  onSelectSection,
  onOpenTeamView,
  onOpenSearch,
}) => {
  const stageIcons = [
    Zap,              // 01 Lead Gen
    Compass,          // 02 Site Survey & Quotation
    CalendarCheck,    // 03 Payment & Hold Slot
    PackageCheck,     // 04 Procurement & Inventory
    CheckCheck,       // 05 Installation & Handover
    Headphones,       // 06 After-Sales Service
  ];

  const isResidential = flowMode === 'residential';
  const modeSectionsList = React.useMemo(() => {
    const baseList = getAllSectionsListByMode(flowMode);
    return baseList.map((bundle) => ({
      ...bundle,
      nodes: loadSavedNodes(bundle.meta.id),
      swimlanes: loadSavedSwimlanes(bundle.meta.id),
    }));
  }, [flowMode]);

  const modeNodes = React.useMemo(() => {
    return modeSectionsList.flatMap((sec) => sec.nodes);
  }, [modeSectionsList]);

  const modeTeams = React.useMemo(() => {
    return getMasterTeamsByMode(flowMode);
  }, [flowMode]);

  const totalStepsCount = modeNodes.length;
  const totalGatewaysCount = modeNodes.filter((n) => n.type === 'decision').length;
  const totalSlasCount = modeNodes.filter((n) => Boolean(n.sla)).length;
  const totalRolesCount = modeTeams.length;

  return (
    <div id="solen-master-overview" className="flex-1 overflow-y-auto bg-slate-50 text-slate-900 select-none custom-scrollbar">
      {/* Hero Header */}
      <div className="bg-gradient-to-b from-white via-white to-slate-50 border-b border-slate-200/80 px-6 lg:px-12 pt-8 pb-8">
        <div className="max-w-7xl mx-auto">
          {/* Top Mode Switcher Banner + Quick Actions */}
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            {/* Prominent Mode Switcher (C&I vs Residential) */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center p-1.5 bg-slate-100 border border-slate-200 rounded-2xl shadow-inner gap-1.5">
                <button
                  id="btn-overview-mode-cni"
                  type="button"
                  onClick={() => onSwitchFlowMode('cni')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer ${
                    flowMode === 'cni'
                      ? 'bg-blue-600 text-white shadow-sm ring-2 ring-blue-200'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                  }`}
                >
                  <Building2 className="w-4 h-4" />
                  <span>โหมด C&I (Commercial & Industrial)</span>
                </button>
                <button
                  id="btn-overview-mode-residential"
                  type="button"
                  onClick={() => onSwitchFlowMode('residential')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer ${
                    flowMode === 'residential'
                      ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-200'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                  }`}
                >
                  <Home className="w-4 h-4" />
                  <span>โหมด Residential (บ้านพักอาศัย)</span>
                </button>
              </div>

              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>6 Sections Interactive</span>
              </span>
            </div>

            {/* Quick Action Navigation */}
            <div className="flex items-center gap-2.5">
              <button
                id="btn-overview-search"
                onClick={onOpenSearch}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold shadow-xs hover:border-slate-300 transition-all group cursor-pointer"
              >
                <Search className="w-4 h-4 text-slate-400 group-hover:text-blue-600 transition-colors" />
                <span>ค้นหากระบวนการทั้งหมด</span>
                <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] font-mono bg-slate-100 text-slate-500 rounded border border-slate-200">
                  Ctrl+K
                </kbd>
              </button>

              <button
                id="btn-overview-team-view"
                onClick={() => onOpenTeamView()}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-white text-xs font-bold shadow-xs transition-all hover:shadow cursor-pointer ${
                  isResidential ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                <Users className="w-4 h-4 text-white/90" />
                <span>My Team View</span>
              </button>
            </div>
          </div>

          {/* Main Title & Description */}
          <div className="max-w-4xl">
            <div className="mb-3 flex items-center">
              <img src="/Logo-SolEn-800.png" alt="SolEn Logo" className="h-9 w-auto object-contain" />
            </div>
            <h1 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight leading-tight mb-3 flex flex-wrap items-center gap-3">
              <span>SolEn Master Process</span>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black border shadow-2xs ${
                  isResidential
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                    : 'bg-blue-50 text-blue-800 border-blue-300'
                }`}
              >
                {isResidential ? <Home className="w-3.5 h-3.5" /> : <Building2 className="w-3.5 h-3.5" />}
                <span>{getFlowModeShortLabel(flowMode)}</span>
              </span>
            </h1>
            <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
              สถาปัตยกรรมกระบวนการปฏิบัติงานมาตรฐาน (Solar EPC Standard Process) ตั้งแต่การรับลีด, สำรวจหน้างานและเสนอราคา, รับชำระเงินและล็อคสล็อต, จัดซื้อและเตรียมสต็อก, การติดตั้ง ส่งมอบงาน และยื่นขอขนานไฟปิดโครงการ ไปจนถึงการดูแลและบริการหลังการขาย (After-Sales Service / SolEn Care)
            </p>
          </div>

          {/* Master Quick Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-6 border-t border-slate-200/70">
            <div className="p-3 bg-white rounded-xl border border-slate-200/80 shadow-xs flex items-center gap-3">
              <div className={`p-2.5 rounded-lg ${isResidential ? 'bg-emerald-50 text-emerald-600' : 'bg-blue-50 text-blue-600'}`}>
                <Layers className="w-4 h-4" />
              </div>
              <div>
                <div className="text-lg font-black text-slate-900 leading-none">{modeSectionsList.length} Stages</div>
                <div className="text-[11px] text-slate-500 font-medium mt-0.5">{totalStepsCount} ขั้นตอนทั้งหมด</div>
              </div>
            </div>

            <div className="p-3 bg-white rounded-xl border border-slate-200/80 shadow-xs flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-amber-50 text-amber-600">
                <GitFork className="w-4 h-4" />
              </div>
              <div>
                <div className="text-lg font-black text-slate-900 leading-none">{totalGatewaysCount} Gateways</div>
                <div className="text-[11px] text-slate-500 font-medium mt-0.5">จุดตัดสินใจ & เงื่อนไข</div>
              </div>
            </div>

            <div className="p-3 bg-white rounded-xl border border-slate-200/80 shadow-xs flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-600">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <div className="text-lg font-black text-slate-900 leading-none">{totalSlasCount} SLAs</div>
                <div className="text-[11px] text-slate-500 font-medium mt-0.5">มาตรฐานเวลาส่งมอบงาน</div>
              </div>
            </div>

            <div className="p-3 bg-white rounded-xl border border-slate-200/80 shadow-xs flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-indigo-50 text-indigo-600">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <div className="text-lg font-black text-slate-900 leading-none">{totalRolesCount} Roles</div>
                <div className="text-[11px] text-slate-500 font-medium mt-0.5">ฝ่ายงานและผู้รับผิดชอบ</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Process Journey: Horizontal 6-Stage Section Cards */}
      <div className="max-w-7xl mx-auto px-6 lg:px-12 py-10">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              End-to-End Customer & Project Journey
            </h2>
            <p className="text-lg font-black text-slate-900">
              {modeSectionsList.length} ขั้นตอนหลักของกระบวนการ SolEn Master Process
            </p>
          </div>
          <div className="text-xs text-slate-500 flex items-center gap-2">
            <span>คลิกที่การ์ดเพื่อเข้าสู่ Interactive Flowchart ของแต่ละ Section</span>
          </div>
        </div>

        {/* 6 Stages Grid / Horizontal Journey */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 relative">
          {modeSectionsList.map((bundle, index) => {
            const { meta, swimlanes, nodes } = bundle;
            const Icon = stageIcons[index] || Layers;
            const stageNum = `0${index + 1}`;

            // Extract unique teams involved in this section
            const involvedTeams = swimlanes.map((l) => ({
              id: l.id,
              name: l.name,
              color: l.color,
            }));

            return (
              <div
                key={meta.id}
                id={`stage-card-${meta.id}`}
                onClick={() => onSelectSection(meta.id)}
                className="group relative bg-white hover:bg-gradient-to-b hover:from-white hover:to-blue-50/30 rounded-2xl border border-slate-200/90 hover:border-blue-500/50 p-5 shadow-xs hover:shadow-xl transition-all duration-300 flex flex-col justify-between cursor-pointer transform hover:-translate-y-1"
              >
                {/* Top: Stage Number & Status Badge */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-8 h-8 rounded-xl bg-slate-900 text-white font-mono font-black text-xs flex items-center justify-center shadow-xs transition-colors ${
                          isResidential ? 'group-hover:bg-emerald-600' : 'group-hover:bg-blue-600'
                        }`}
                      >
                        {stageNum}
                      </span>
                      <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                        {meta.code}
                      </span>
                    </div>

                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      Active
                    </span>
                  </div>

                  {/* Icon & Section Title */}
                  <div className="mb-3">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center mb-2.5 group-hover:scale-105 transition-transform ${
                        isResidential ? 'bg-emerald-50 text-emerald-600' : 'bg-blue-50 text-blue-600'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <h3 className="text-base font-bold text-slate-900 group-hover:text-blue-600 transition-colors leading-snug">
                      {meta.title}
                    </h3>
                    <p className="text-xs text-slate-400 font-medium mt-0.5 line-clamp-1">
                      {meta.titleEn}
                    </p>
                  </div>

                  {/* Short Description */}
                  <p className="text-xs text-slate-600 leading-relaxed mb-4 line-clamp-3">
                    {meta.description}
                  </p>
                </div>

                {/* Bottom Section: Teams Involved & Open Action */}
                <div className="pt-4 border-t border-slate-100 space-y-3">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1">
                      <Users className="w-3 h-3" />
                      <span>ทีมที่รับผิดชอบ ({involvedTeams.length})</span>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {involvedTeams.map((t) => (
                        <span
                          key={t.id}
                          className="text-[10px] font-semibold px-2 py-0.5 rounded-md truncate max-w-full"
                          style={{
                            backgroundColor: `${t.color}12`,
                            color: t.color,
                            border: `1px solid ${t.color}30`,
                          }}
                        >
                          {t.name}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Stage Metrics & CTA Button */}
                  <div className="pt-1 flex items-center justify-between text-xs text-slate-500">
                    <span className="font-semibold text-slate-700">
                      {nodes.length} ขั้นตอน
                    </span>
                    <span
                      className={`font-bold flex items-center gap-1 group-hover:translate-x-0.5 transition-transform ${
                        isResidential ? 'text-emerald-600' : 'text-blue-600'
                      }`}
                    >
                      <span>เปิดดูโฟลว์</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Roles Quick Access Section */}
        <div className="mt-12 bg-white rounded-2xl border border-slate-200/90 p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
            <div>
              <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-600" />
                <span>สำรวจกระบวนการตามบทบาทฝ่ายงาน (Roles & Responsibilities)</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                เลือกทีมของคุณเพื่อดูขั้นตอนที่ต้องรับผิดชอบ จุดส่งต่องานเข้า-ออก และการตัดสินใจตลอดกระบวนการ
              </p>
            </div>
            <button
              onClick={() => onOpenTeamView()}
              className="text-xs font-bold text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer"
            >
              <span>เปิดดู My Team View ฉบับเต็ม</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
            {modeTeams.map((team) => (
              <button
                key={team.id}
                onClick={() => onOpenTeamView(team.id)}
                className="p-3 rounded-xl border border-slate-200 hover:border-blue-400 bg-slate-50/50 hover:bg-blue-50/40 text-left transition-all group cursor-pointer"
              >
                <div className="flex items-center justify-between mb-1">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: team.color }}
                  />
                  <span className="text-[10px] font-bold text-slate-400 group-hover:text-blue-600">
                    {team.nodeCount} ขั้นตอน
                  </span>
                </div>
                <div className="text-xs font-bold text-slate-800 group-hover:text-blue-700 truncate">
                  {team.name}
                </div>
                <div className="text-[10px] text-slate-500 truncate mt-0.5">
                  {team.sectionsActive.length} Sections
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
