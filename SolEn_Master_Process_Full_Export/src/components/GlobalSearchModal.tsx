import React, { useState, useEffect, useRef } from 'react';
import { 
  Search, 
  X, 
  Layers, 
  Users, 
  Clock, 
  Wrench, 
  FileText, 
  ArrowRight, 
  GitFork, 
  Sparkles,
  Command
} from 'lucide-react';
import { SectionId, ProcessNode, FlowMode, getFlowModeShortLabel } from '../types';
import { searchGlobalProcesses, GlobalSearchResult, getAllNodesByMode } from '../data/allSectionsData';

interface GlobalSearchModalProps {
  isOpen: boolean;
  flowMode?: FlowMode;
  onClose: () => void;
  onSelectResult: (sectionId: SectionId, nodeId: string) => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  isOpen,
  flowMode = 'cni' as FlowMode,
  onClose,
  onSelectResult,
}) => {
  const [query, setQuery] = useState<string>('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'decision' | 'sla' | 'handoff'>('all');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    } else {
      setQuery('');
      setActiveFilter('all');
    }
  }, [isOpen]);

  // Global search results
  const rawResults = React.useMemo(() => {
    const modeNodes = getAllNodesByMode(flowMode);
    if (!query.trim()) {
      // Default to showing some key milestones if query is empty
      return modeNodes.slice(0, 12).map((item) => ({
        node: item,
        sectionMeta: item.sectionMeta,
        swimlaneMeta: item.swimlaneMeta,
        matchField: 'title' as const,
      }));
    }
    return searchGlobalProcesses(query, flowMode);
  }, [query, flowMode]);

  // Apply quick filter category
  const filteredResults = React.useMemo(() => {
    if (activeFilter === 'all') return rawResults;
    if (activeFilter === 'decision') return rawResults.filter((r) => r.node.type === 'decision');
    if (activeFilter === 'sla') return rawResults.filter((r) => Boolean(r.node.sla));
    if (activeFilter === 'handoff') return rawResults.filter((r) => r.node.type === 'handoff' || Boolean(r.node.crossSectionLink));
    return rawResults;
  }, [rawResults, activeFilter]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div 
        className="bg-white w-full max-w-3xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[80vh] animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Bar */}
        <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center gap-3 bg-white">
          <Search className="w-5 h-5 text-blue-600 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            placeholder="ค้นหากระบวนการ, รหัส (เช่น 3.15), ทีมผู้รับผิดชอบ, เอกสาร, SLA, ระบบ..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full text-sm sm:text-base text-slate-800 placeholder-slate-400 bg-transparent focus:outline-none font-medium"
          />
          {query ? (
            <button
              onClick={() => setQuery('')}
              className="p-1 text-slate-400 hover:text-slate-600 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <kbd className="hidden sm:inline-block px-2 py-0.5 text-[10px] font-mono bg-slate-100 text-slate-400 rounded border border-slate-200">
              ESC ปิด
            </kbd>
          )}
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors ml-1"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Filter Tags */}
        <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200/80 flex items-center justify-between text-xs overflow-x-auto">
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setActiveFilter('all')}
              className={`px-2.5 py-1 rounded-lg font-bold transition-all ${
                activeFilter === 'all'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 hover:bg-slate-200/70 border border-slate-200'
              }`}
            >
              ทั้งหมด ({rawResults.length})
            </button>
            <button
              onClick={() => setActiveFilter('decision')}
              className={`px-2.5 py-1 rounded-lg font-bold transition-all flex items-center gap-1 ${
                activeFilter === 'decision'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 hover:bg-slate-200/70 border border-slate-200'
              }`}
            >
              <GitFork className="w-3 h-3" />
              จุดตัดสินใจ
            </button>
            <button
              onClick={() => setActiveFilter('sla')}
              className={`px-2.5 py-1 rounded-lg font-bold transition-all flex items-center gap-1 ${
                activeFilter === 'sla'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 hover:bg-slate-200/70 border border-slate-200'
              }`}
            >
              <Clock className="w-3 h-3" />
              มี SLA
            </button>
            <button
              onClick={() => setActiveFilter('handoff')}
              className={`px-2.5 py-1 rounded-lg font-bold transition-all flex items-center gap-1 ${
                activeFilter === 'handoff'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white text-slate-600 hover:bg-slate-200/70 border border-slate-200'
              }`}
            >
              <ArrowRight className="w-3 h-3" />
              จุดส่งต่องาน
            </button>
          </div>

          <span className="text-[11px] text-slate-400 font-medium hidden sm:inline">
            ค้นหาครอบคลุม 6 Sections ({getFlowModeShortLabel(flowMode)})
          </span>
        </div>

        {/* Results List */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-4 divide-y divide-slate-100 custom-scrollbar">
          {filteredResults.length === 0 ? (
            <div className="p-8 text-center text-slate-400">
              <Search className="w-8 h-8 mx-auto mb-2 text-slate-300 stroke-1" />
              <p className="text-sm font-semibold text-slate-600">ไม่พบขั้นตอนที่ตรงกับคำค้นหา "{query}"</p>
              <p className="text-xs text-slate-400 mt-1">
                ลองค้นหาด้วยรหัสขั้นตอน (เช่น 1.10, 4.05) ชื่อเอกสาร หรือเครื่องมือ เช่น Pancake, ERP
              </p>
            </div>
          ) : (
            filteredResults.map(({ node, sectionMeta, swimlaneMeta, matchField, matchSnippet }) => (
              <div
                key={`${sectionMeta.id}-${node.id}`}
                onClick={() => {
                  onSelectResult(sectionMeta.id, node.id);
                  onClose();
                }}
                className="p-3.5 hover:bg-blue-50/50 rounded-2xl transition-all cursor-pointer group flex items-start justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  {/* Step Code, Section, Owner Badge */}
                  <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                    <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                      STEP {node.code}
                    </span>

                    <span className="text-[11px] font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                      {sectionMeta.shortTitle}
                    </span>

                    {swimlaneMeta && (
                      <span
                        className="text-[11px] font-bold px-2 py-0.5 rounded-full"
                        style={{
                          backgroundColor: `${swimlaneMeta.color}15`,
                          color: swimlaneMeta.color,
                          border: `1px solid ${swimlaneMeta.color}40`,
                        }}
                      >
                        {swimlaneMeta.name}
                      </span>
                    )}

                    {node.type === 'decision' && (
                      <span className="text-[10px] font-bold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                        Decision
                      </span>
                    )}

                    {node.sla && (
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {node.sla}
                      </span>
                    )}
                  </div>

                  {/* Process Name */}
                  <h4 className="text-sm font-bold text-slate-900 group-hover:text-blue-700 transition-colors leading-snug">
                    {node.title}
                  </h4>
                  {node.titleEn && (
                    <p className="text-xs text-slate-400 font-medium">
                      {node.titleEn}
                    </p>
                  )}

                  {/* Description snippet */}
                  <p className="text-xs text-slate-600 mt-1 line-clamp-1">
                    {node.description}
                  </p>

                  {/* Highlight match field info */}
                  {matchSnippet && (
                    <div className="mt-1 text-[11px] text-blue-600 font-semibold flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      <span>พบใน {matchField}: "{matchSnippet}"</span>
                    </div>
                  )}
                </div>

                {/* Right CTA */}
                <div className="shrink-0 pt-2 flex items-center text-xs font-bold text-blue-600 group-hover:translate-x-1 transition-transform">
                  <span className="hidden sm:inline">เปิดดู</span>
                  <ArrowRight className="w-4 h-4 ml-1" />
                </div>
              </div>
            ))
          )}
        </div>

        {/* Search Modal Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 text-xs text-slate-400 flex items-center justify-between">
          <span>คลิกเพื่อสลับไปยัง Section นั้น และซูมเปิดดูรายละเอียดขั้นตอนทันที</span>
          <span className="font-mono text-[11px]">80 Total Nodes Indexed</span>
        </div>
      </div>
    </div>
  );
};
