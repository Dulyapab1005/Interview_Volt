import React, { useState, useMemo } from 'react';
import { 
  X, 
  Users, 
  ArrowRight, 
  ArrowLeft, 
  Layers, 
  Clock, 
  GitFork, 
  CheckSquare, 
  ExternalLink,
  ChevronRight,
  Filter,
  Sparkles,
  Share2,
  FileText
} from 'lucide-react';
import { SectionId, ProcessNode, FlowMode, getFlowModeShortLabel } from '../types';
import { getMasterTeamsByMode, getTeamViewData, MasterTeamInfo } from '../data/allSectionsData';

interface MyTeamViewModalProps {
  isOpen: boolean;
  flowMode?: FlowMode;
  initialTeamId?: string;
  onClose: () => void;
  onNavigateToProcess: (sectionId: SectionId, nodeId: string) => void;
}

export const MyTeamViewModal: React.FC<MyTeamViewModalProps> = ({
  isOpen,
  flowMode = 'cni' as FlowMode,
  initialTeamId,
  onClose,
  onNavigateToProcess,
}) => {
  const modeTeams = useMemo(() => getMasterTeamsByMode(flowMode), [flowMode]);
  const [selectedTeamId, setSelectedTeamId] = useState<string>(
    initialTeamId || modeTeams[1]?.id || modeTeams[0]?.id || 'sales'
  );

  // Sync initialTeamId if it changes
  React.useEffect(() => {
    if (initialTeamId) {
      setSelectedTeamId(initialTeamId);
    }
  }, [initialTeamId]);

  const teamData = useMemo(() => {
    return getTeamViewData(selectedTeamId, flowMode);
  }, [selectedTeamId, flowMode]);

  if (!isOpen) return null;

  const currentTeam = teamData?.team || modeTeams[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white w-full max-w-5xl h-[90vh] rounded-3xl shadow-2xl flex flex-col overflow-hidden border border-slate-200">
        {/* Modal Top Header */}
        <div className="p-5 sm:px-8 border-b border-slate-200 bg-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div 
              className="w-10 h-10 rounded-2xl flex items-center justify-center text-white shadow-sm"
              style={{ backgroundColor: currentTeam.color }}
            >
              <Users className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                  My Team View — {currentTeam.name}
                </h2>
                <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-slate-100 text-slate-700 border border-slate-200">
                  {getFlowModeShortLabel(flowMode)}
                </span>
                <span className="text-xs px-2.5 py-0.5 rounded-full font-bold bg-blue-50 text-blue-700 border border-blue-200">
                  {teamData?.totalProcesses || 0} ขั้นตอน
                </span>
              </div>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                {currentTeam.role} • มีบทบาทใน {currentTeam.sectionsActive.length} Sections
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors"
            title="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Team Selector Pills */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200/80 overflow-x-auto flex items-center gap-2 custom-scrollbar">
          <div className="text-xs font-bold text-slate-400 uppercase tracking-wider shrink-0 mr-1 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" />
            <span>เลือกทีม:</span>
          </div>

          {modeTeams.map((team) => {
            const isSelected = team.id === selectedTeamId;
            return (
              <button
                key={team.id}
                onClick={() => setSelectedTeamId(team.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-2 ${
                  isSelected
                    ? 'text-white shadow-sm ring-2 ring-offset-1'
                    : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200/80'
                }`}
                style={{
                  backgroundColor: isSelected ? team.color : undefined,
                  borderColor: isSelected ? team.color : undefined,
                }}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: isSelected ? '#ffffff' : team.color }}
                />
                <span>{team.name}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-md ${
                    isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {team.nodeCount}
                </span>
              </button>
            );
          })}
        </div>

        {/* Main Content Body */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-8 bg-slate-50/40 custom-scrollbar">
          {/* Summary / Role description box */}
          <div className="p-4 rounded-2xl bg-white border border-slate-200/90 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                ขอบเขตความรับผิดชอบหลัก (Core Responsibilities)
              </span>
              <p className="text-xs sm:text-sm text-slate-700 font-medium mt-0.5">
                {currentTeam.role}
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs shrink-0">
              <div className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-800 border border-blue-200 font-bold flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-blue-600" />
                <span>{teamData?.processesBySection.length || 0} Phases</span>
              </div>
              <div className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 font-bold flex items-center gap-1.5">
                <GitFork className="w-3.5 h-3.5 text-amber-600" />
                <span>{teamData?.decisions.length || 0} Decisions</span>
              </div>
            </div>
          </div>

          {/* 1. Processes Owned by this Team (grouped by Section) */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <CheckSquare className="w-4 h-4 text-blue-600" />
                  <span>ขั้นตอนที่ทีมนี้เป็นผู้รับผิดชอบ (Processes Owned by {currentTeam.name})</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  คลิกที่ขั้นตอนใดก็ได้เพื่อเปิดแผนผังและกระโดดไปยังโหนดนั้นทันที
                </p>
              </div>
            </div>

            <div className="space-y-4">
              {teamData?.processesBySection.map(({ section, nodes }) => (
                <div key={section.id} className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
                  <div className="px-4 py-3 bg-slate-100/70 border-b border-slate-200/70 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-800 text-white">
                        {section.code}
                      </span>
                      <span className="font-bold text-xs text-slate-800">
                        {section.title}
                      </span>
                    </div>
                    <span className="text-xs text-slate-500 font-semibold">
                      {nodes.length} ขั้นตอน
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {nodes.map((node) => (
                      <div
                        key={node.id}
                        onClick={() => {
                          onNavigateToProcess(section.id, node.id);
                          onClose();
                        }}
                        className="p-4 hover:bg-blue-50/40 transition-colors flex items-start justify-between gap-4 cursor-pointer group"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                              STEP {node.code}
                            </span>
                            <span className="text-xs font-bold text-slate-900 group-hover:text-blue-700 transition-colors">
                              {node.title}
                            </span>
                            {node.type === 'decision' && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                                Decision
                              </span>
                            )}
                            {node.sla && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                                <Clock className="w-3 h-3" /> {node.sla}
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                            {node.description}
                          </p>

                          {/* Tools & Outputs Tags */}
                          <div className="flex flex-wrap items-center gap-2 mt-2">
                            {node.tools && node.tools.length > 0 && (
                              <div className="flex items-center gap-1">
                                {node.tools.map((t, idx) => (
                                  <span key={idx} className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-medium">
                                    🛠️ {t}
                                  </span>
                                ))}
                              </div>
                            )}

                            {node.crossSectionLink && (
                              <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200 flex items-center gap-1">
                                <Share2 className="w-3 h-3 text-indigo-600" />
                                {node.crossSectionLink.label}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0 flex items-center text-xs font-bold text-blue-600 group-hover:translate-x-1 transition-transform">
                          <span>ไปยังโฟลว์</span>
                          <ChevronRight className="w-4 h-4 ml-0.5" />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 2 & 3. Incoming & Outgoing Handoffs Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Incoming Handoffs: Who sends work to this team? */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs">
              <div className="flex items-center gap-2 mb-3 pb-3 border-b border-slate-100">
                <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                  <ArrowLeft className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Incoming Handoffs (ใครส่งต่องานมาให้ทีมนี้?)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    ขั้นตอนที่ส่งงานต่อมายัง {currentTeam.name}
                  </p>
                </div>
              </div>

              {teamData && teamData.incomingHandoffs.length > 0 ? (
                <div className="space-y-2.5 max-h-80 overflow-y-auto custom-scrollbar pr-1">
                  {teamData.incomingHandoffs.map((item, idx) => (
                    <div
                      key={idx}
                      onClick={() => {
                        onNavigateToProcess(item.targetSectionId, item.targetNode.id);
                        onClose();
                      }}
                      className="p-3 rounded-xl bg-slate-50 hover:bg-blue-50/50 border border-slate-200/80 transition-all cursor-pointer group"
                    >
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="font-bold text-slate-600">
                          จาก: <span className="text-blue-700">{item.sourceTeamName}</span>
                        </span>
                        {item.isCrossSection && (
                          <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.2 rounded border border-indigo-200">
                            Cross-Section
                          </span>
                        )}
                      </div>

                      <div className="text-xs font-bold text-slate-800 group-hover:text-blue-700 flex items-center gap-1.5">
                        <span className="font-mono text-slate-500">{item.sourceNode.code}</span>
                        <span>{item.sourceNode.title}</span>
                      </div>

                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-1.5">
                        <ArrowRight className="w-3 h-3 text-slate-400" />
                        <span>ส่งต่อมายัง:</span>
                        <span className="font-bold text-slate-700">{item.targetNode.code}: {item.targetNode.title}</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-slate-400 italic p-6 text-center">
                  ไม่มีจุดรับช่วงต่องานจากภายนอกทีม
                </div>
              )}
            </div>

            {/* Outgoing Handoffs: Who receives work from this team? */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs">
              <div className="flex items-center gap-2 mb-3 pb-3 border-b border-slate-100">
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
                  <ArrowRight className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Outgoing Handoffs (ทีมนี้ส่งต่องานไปให้ใคร?)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    ขั้นตอนที่ {currentTeam.name} ส่งต่อให้ทีมถัดไป
                  </p>
                </div>
              </div>

              {teamData && teamData.outgoingHandoffs.length > 0 ? (
                <div className="space-y-2.5 max-h-80 overflow-y-auto custom-scrollbar pr-1">
                  {teamData.outgoingHandoffs.map((item, idx) => (
                    <div
                      key={idx}
                      onClick={() => {
                        onNavigateToProcess(item.sourceSectionId, item.sourceNode.id);
                        onClose();
                      }}
                      className="p-3 rounded-xl bg-slate-50 hover:bg-emerald-50/50 border border-slate-200/80 transition-all cursor-pointer group"
                    >
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="font-bold text-slate-600">
                          ส่งต่อไปยัง: <span className="text-emerald-700">{item.targetTeamName}</span>
                        </span>
                        {item.isCrossSection && (
                          <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-1.5 py-0.2 rounded border border-indigo-200">
                            Cross-Section
                          </span>
                        )}
                      </div>

                      <div className="text-xs font-bold text-slate-800 group-hover:text-emerald-700 flex items-center gap-1.5">
                        <span className="font-mono text-slate-500">{item.sourceNode.code}</span>
                        <span>{item.sourceNode.title}</span>
                      </div>

                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-1.5">
                        <ArrowRight className="w-3 h-3 text-slate-400" />
                        <span>ผู้รับช่วงต่อ:</span>
                        <span className="font-bold text-slate-700">{item.targetNode.code}: {item.targetNode.title}</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-slate-400 italic p-6 text-center">
                  ไม่มีจุดส่งต่องานไปยังภายนอกทีม
                </div>
              )}
            </div>
          </div>

          {/* 4. Decisions involving this team */}
          {teamData && teamData.decisions.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs">
              <div className="flex items-center gap-2 mb-3 pb-3 border-b border-slate-100">
                <div className="p-2 rounded-xl bg-amber-50 text-amber-600">
                  <GitFork className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Decisions & Conditions ({teamData.decisions.length} จุดตัดสินใจ)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    เงื่อนไขและจุดตัดทางเลือกที่อยู่ในความรับผิดชอบของ {currentTeam.name}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {teamData.decisions.map(({ node, section }) => (
                  <div
                    key={node.id}
                    onClick={() => {
                      onNavigateToProcess(section.id, node.id);
                      onClose();
                    }}
                    className="p-3.5 rounded-xl bg-amber-50/40 hover:bg-amber-50 border border-amber-200/70 transition-all cursor-pointer group"
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-mono text-xs font-bold text-amber-800 bg-amber-100/80 px-1.5 py-0.5 rounded">
                        STEP {node.code}
                      </span>
                      <span className="text-[10px] font-bold text-slate-500">
                        {section.shortTitle}
                      </span>
                    </div>
                    <h4 className="text-xs font-bold text-slate-900 group-hover:text-amber-900 leading-snug">
                      {node.title}
                    </h4>
                    <p className="text-[11px] text-slate-600 mt-1 line-clamp-2">
                      {node.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 px-6 border-t border-slate-200 bg-white flex items-center justify-between">
          <span className="text-xs text-slate-400">
            แสดงข้อมูลกระบวนการแบบ Real-time ตาม Master To-Be V2.0 Architecture
          </span>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-colors"
          >
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  );
};
