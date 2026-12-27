import React, { useState, useEffect, useRef } from 'react';
import { 
  Play, 
  Pause, 
  RotateCcw, 
  ChevronRight, 
  ChevronLeft, 
  X, 
  CheckCircle2, 
  HelpCircle, 
  ArrowRight,
  Sparkles,
  Info
} from 'lucide-react';
import { Scenario, ScenarioStep, ProcessNode } from '../types';

interface WalkthroughModeProps {
  onClose: () => void;
  onStepChange: (nodeId: string) => void;
  allNodes: ProcessNode[];
  scenarios: Scenario[];
}

export const WalkthroughMode: React.FC<WalkthroughModeProps> = ({
  onClose,
  onStepChange,
  allNodes,
  scenarios,
}) => {
  const [selectedScenarioIndex, setSelectedScenarioIndex] = useState<number>(0);
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const scenario = scenarios[selectedScenarioIndex] || scenarios[0];
  const currentStep = scenario?.steps[currentStepIndex];
  const currentNode = allNodes.find((n) => n.id === currentStep?.nodeId);

  const onStepChangeRef = useRef(onStepChange);
  useEffect(() => {
    onStepChangeRef.current = onStepChange;
  }, [onStepChange]);

  // Reset indices if scenarios change
  useEffect(() => {
    setSelectedScenarioIndex(0);
    setCurrentStepIndex(0);
    setIsPlaying(false);
  }, [scenarios]);

  // Trigger step change to highlight on canvas
  useEffect(() => {
    if (currentStep?.nodeId) {
      onStepChangeRef.current(currentStep.nodeId);
    }
  }, [currentStep?.nodeId]);

  // Handle auto-play loop
  useEffect(() => {
    if (!scenario) return;
    if (isPlaying) {
      timerRef.current = setInterval(() => {
        setCurrentStepIndex((prev) => {
          if (prev < scenario.steps.length - 1) {
            return prev + 1;
          } else {
            setIsPlaying(false);
            return prev;
          }
        });
      }, 2400);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPlaying, scenario]);

  if (!scenario) return null;

  const handleNext = () => {
    if (currentStepIndex < scenario.steps.length - 1) {
      setCurrentStepIndex((prev) => prev + 1);
    }
  };

  const handlePrev = () => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex((prev) => prev - 1);
    }
  };

  const handleReset = () => {
    setIsPlaying(false);
    setCurrentStepIndex(0);
  };

  const handleScenarioChange = (idx: number) => {
    setIsPlaying(false);
    setSelectedScenarioIndex(idx);
    setCurrentStepIndex(0);
  };

  return (
    <div
      id="walkthrough-simulator-bar"
      className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30 w-[94%] max-w-4xl bg-white/98 border border-slate-200 rounded-2xl p-4 shadow-2xl backdrop-blur-xl select-none text-slate-900"
    >
      {/* Header & Scenario Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold shadow-xs">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Process Simulation Walkthrough (จำลองสถานการณ์เดินเคส)
            </div>
            <div className="text-[11px] text-slate-500 font-medium">
              เลือกสถานการณ์เพื่อดูการไหลของขั้นตอนและเงื่อนไขแบบทีละก้าว
            </div>
          </div>
        </div>

        {/* Scenario Switcher Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
          {scenarios.map((sc, idx) => (
            <button
              key={sc.id}
              onClick={() => handleScenarioChange(idx)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all shadow-xs ${
                selectedScenarioIndex === idx
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {idx === 0 ? '🟢 เส้นทางสำเร็จ (Happy Path)' : idx === 1 ? '🔄 วนลูป/เจรจา' : '🚫 เส้นทางปฏิเสธ/Loss'}
            </button>
          ))}
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg ml-2"
            title="ปิดโหมดจำลอง"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Progress & Current Step Detail */}
      <div className="py-3 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex-1 min-w-0">
          {/* Step Counter */}
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500 mb-1">
            <span className="font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
              ขั้นตอนที่ {currentStepIndex + 1} จาก {scenario.steps.length}
            </span>
            {currentStep?.decisionChoice && (
              <span className="font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px]">
                เงื่อนไข: {currentStep.decisionChoice}
              </span>
            )}
          </div>

          {/* Current Node Name & Note */}
          <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <span className="font-mono text-blue-600 text-xs">[{currentNode?.code || 'N/A'}]</span>
            <span>{currentNode?.title || 'ขั้นตอนการทำงาน'}</span>
          </div>
          <div className="text-xs text-slate-600 mt-1 flex items-start gap-1.5">
            <Info className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
            <span>{currentStep?.note}</span>
          </div>
        </div>

        {/* Player Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={handlePrev}
            disabled={currentStepIndex === 0}
            className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:hover:bg-slate-100 text-slate-700 transition-colors shadow-xs"
            title="ย้อนกลับ 1 ขั้นตอน"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <button
            onClick={() => setIsPlaying(!isPlaying)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition-colors shadow-xs"
            title={isPlaying ? 'หยุดชั่วคราว' : 'เล่นอัตโนมัติ'}
          >
            {isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5 fill-white" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-white" />
                <span>Auto Play</span>
              </>
            )}
          </button>

          <button
            onClick={handleNext}
            disabled={currentStepIndex === scenario.steps.length - 1}
            className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:hover:bg-slate-100 text-slate-700 transition-colors shadow-xs"
            title="ถัดไป 1 ขั้นตอน"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <button
            onClick={handleReset}
            className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-900 transition-colors shadow-xs"
            title="เริ่มใหม่ตั้งแต่ขั้นตอนแรก"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Visual Step Progress Bar */}
      <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-blue-600 to-blue-400 transition-all duration-300 rounded-full"
          style={{
            width: `${((currentStepIndex + 1) / scenario.steps.length) * 100}%`,
          }}
        />
      </div>
    </div>
  );
};
