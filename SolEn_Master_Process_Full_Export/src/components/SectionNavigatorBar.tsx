import React from 'react';
import { ArrowLeft, ArrowRight, LayoutGrid, CheckCircle2 } from 'lucide-react';
import { SectionId, getFlowModeFromSectionId } from '../types';
import { getSectionsConfigByMode } from '../data/processData';

interface SectionNavigatorBarProps {
  currentSectionId: SectionId;
  onSelectSection: (sectionId: SectionId, targetNodeId?: string) => void;
  onGoToOverview: () => void;
}

export const SectionNavigatorBar: React.FC<SectionNavigatorBarProps> = ({
  currentSectionId,
  onSelectSection,
  onGoToOverview,
}) => {
  const mode = getFlowModeFromSectionId(currentSectionId);
  const modeSections = getSectionsConfigByMode(mode);
  const currentIndex = modeSections.findIndex((s) => s.id === currentSectionId);
  const prevSection = currentIndex > 0 ? modeSections[currentIndex - 1] : null;
  const nextSection = currentIndex < modeSections.length - 1 ? modeSections[currentIndex + 1] : null;

  return (
    <div
      id="section-navigator-bar"
      className="bg-white/95 backdrop-blur-xs border-t border-slate-200/90 px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3 text-xs select-none shadow-sm z-20"
    >
      {/* Left: Previous Section Navigation */}
      <div className="flex items-center gap-2 min-w-[140px] sm:min-w-[220px]">
        {prevSection ? (
          <button
            id="btn-nav-prev-section"
            onClick={() => onSelectSection(prevSection.id)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200/80 text-slate-800 font-bold transition-all group"
            title={`ย้อนกลับไปยัง ${prevSection.title}`}
          >
            <ArrowLeft className="w-4 h-4 text-slate-500 group-hover:-translate-x-0.5 transition-transform" />
            <span className="truncate">
              ← {prevSection.shortTitle}
            </span>
          </button>
        ) : (
          <button
            onClick={onGoToOverview}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-600 font-semibold transition-all"
            title="กลับไปยังหน้าภาพรวมกระบวนการทั้งหมด"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-blue-600" />
            <span>Overview (Master Process)</span>
          </button>
        )}
      </div>

      {/* Center: Stage Progress Tracker & Overview Button */}
      <div className="hidden md:flex items-center gap-3">
        <button
          onClick={onGoToOverview}
          className="text-[11px] font-bold text-slate-500 hover:text-blue-700 flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-slate-100 transition-colors"
        >
          <LayoutGrid className="w-3.5 h-3.5" />
          <span>Overview</span>
        </button>

        <span className="text-slate-300">|</span>

        {/* 6 Stage Dots */}
        <div className="flex items-center gap-1.5">
          {modeSections.map((sec, idx) => {
            const isActive = sec.id === currentSectionId;
            const isPassed = idx < currentIndex;

            return (
              <button
                key={sec.id}
                onClick={() => onSelectSection(sec.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                  isActive
                    ? mode === 'residential'
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-blue-600 text-white shadow-xs'
                    : isPassed
                    ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100/70 border border-emerald-200'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
                title={sec.title}
              >
                <span>{`0${idx + 1}`}</span>
                {isPassed && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
              </button>
            );
          })}
        </div>

        <span className="text-xs text-slate-500 font-medium ml-1">
          Stage {currentIndex + 1} of {modeSections.length}
        </span>
      </div>

      {/* Right: Next Section Navigation */}
      <div className="flex items-center justify-end gap-2 min-w-[140px] sm:min-w-[220px]">
        {nextSection ? (
          <button
            id="btn-nav-next-section"
            onClick={() => onSelectSection(nextSection.id)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold transition-all shadow-xs group"
            title={`ไปยัง ${nextSection.title}`}
          >
            <span className="truncate">
              {nextSection.shortTitle} →
            </span>
            <ArrowRight className="w-4 h-4 text-blue-200 group-hover:translate-x-0.5 transition-transform" />
          </button>
        ) : (
          <button
            onClick={onGoToOverview}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition-all shadow-xs"
            title="สิ้นสุดกระบวนการ กลับไปยังหน้าภาพรวม"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>จบกระบวนการ (Overview)</span>
          </button>
        )}
      </div>
    </div>
  );
};
