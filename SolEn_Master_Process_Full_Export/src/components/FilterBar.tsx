import React from 'react';
import { 
  Users, 
  Layers, 
  CheckCircle2, 
  GitBranch, 
  Clock, 
  Filter, 
  ArrowRight, 
  HelpCircle,
  Eye,
  Activity,
  Compass
} from 'lucide-react';
import { SwimlaneId, NodeType, Swimlane } from '../types';

interface FilterBarProps {
  swimlanes: Swimlane[];
  selectedSwimlane: SwimlaneId | 'all';
  onSelectSwimlane: (s: SwimlaneId | 'all') => void;
  selectedType: NodeType | 'all';
  onSelectType: (t: NodeType | 'all') => void;
  highlightLineageMode: 'direct' | 'full';
  onToggleLineageMode: () => void;
  selectedNodeId: string | null;
  onClearSelection: () => void;
  matchCount: number | null;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  swimlanes,
  selectedSwimlane,
  onSelectSwimlane,
  selectedType,
  onSelectType,
  highlightLineageMode,
  onToggleLineageMode,
  selectedNodeId,
  onClearSelection,
  matchCount,
}) => {
  return (
    <div id="filter-bar" className="bg-slate-50/90 border-b border-slate-200 px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs backdrop-blur-md select-none z-20">
      {/* Team / Swimlane Filters */}
      <div className="flex items-center flex-wrap gap-2">
        <div className="flex items-center gap-1.5 text-slate-500 font-bold uppercase tracking-wider mr-1 text-[10px]">
          <Users className="w-3.5 h-3.5 text-slate-400" />
          <span>ทีม / Swimlane:</span>
        </div>

        <div className="flex bg-white border border-slate-200 rounded-lg p-0.5 shadow-xs flex-wrap gap-0.5">
          <button
            id="filter-team-all"
            onClick={() => onSelectSwimlane('all')}
            className={`px-3 py-1 rounded-md text-xs font-bold transition-all ${
              selectedSwimlane === 'all'
                ? 'bg-slate-800 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            ALL TEAMS
          </button>

          {swimlanes.map((lane) => {
            const isActive = selectedSwimlane === lane.id;
            return (
              <button
                key={lane.id}
                id={`filter-team-${lane.id}`}
                onClick={() => onSelectSwimlane(lane.id)}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold transition-all ${
                  isActive
                    ? 'shadow-xs text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
                style={{
                  backgroundColor: isActive ? lane.color : undefined,
                }}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: isActive ? '#ffffff' : lane.color }}
                />
                <span className="uppercase">{lane.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Node Type Filter & Lineage Controls */}
      <div className="flex items-center flex-wrap gap-3">
        {/* Node Type Selector */}
        <div className="flex items-center gap-1.5">
          <span className="text-slate-500 font-bold uppercase tracking-wider text-[10px]">
            ประเภท:
          </span>
          <select
            id="filter-node-type-select"
            value={selectedType}
            onChange={(e) => onSelectType(e.target.value as NodeType | 'all')}
            className="bg-white text-slate-800 border border-slate-200 rounded-lg px-2.5 py-1 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer shadow-xs"
          >
            <option value="all">ทั้งหมด (All Types)</option>
            <option value="start">จุดเริ่มต้น (Start)</option>
            <option value="process">ขั้นตอนปฏิบัติ (Process)</option>
            <option value="decision">จุดตัดสินใจ (Decision)</option>
            <option value="end">จุดสิ้นสุด / ปิดเคส (End)</option>
            <option value="handoff">ส่งต่อข้าม Section (Handoff)</option>
          </select>
        </div>

        {/* Highlight Lineage Switch */}
        <div className="flex items-center bg-white border border-slate-200 rounded-lg p-0.5 text-[11px] shadow-xs">
          <button
            id="btn-lineage-direct"
            onClick={() => highlightLineageMode === 'full' && onToggleLineageMode()}
            className={`px-2.5 py-1 rounded font-semibold transition-colors ${
              highlightLineageMode === 'direct'
                ? 'bg-blue-50 text-blue-700 font-bold border border-blue-200'
                : 'text-slate-500 hover:text-slate-800'
            }`}
            title="ไฮไลต์เฉพาะขั้นตอนก่อนหน้าและถัดไป 1 ลำดับ"
          >
            Direct (1-Step)
          </button>
          <button
            id="btn-lineage-full"
            onClick={() => highlightLineageMode === 'direct' && onToggleLineageMode()}
            className={`px-2.5 py-1 rounded font-semibold transition-colors ${
              highlightLineageMode === 'full'
                ? 'bg-blue-50 text-blue-700 font-bold border border-blue-200'
                : 'text-slate-500 hover:text-slate-800'
            }`}
            title="ไฮไลต์เส้นทางทั้งหมดจากต้นน้ำถึงปลายน้ำ"
          >
            Full Ancestry
          </button>
        </div>

        {/* Selected Clear */}
        {selectedNodeId && (
          <button
            id="btn-clear-selection"
            onClick={onClearSelection}
            className="flex items-center gap-1 text-[11px] bg-white hover:bg-slate-100 text-slate-700 px-2.5 py-1 rounded-lg border border-slate-200 shadow-xs font-semibold transition-colors"
          >
            <span>ล้างการเลือก</span>
          </button>
        )}

        {matchCount !== null && (
          <div className="text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full">
            พบ {matchCount} ขั้นตอน
          </div>
        )}
      </div>
    </div>
  );
};
