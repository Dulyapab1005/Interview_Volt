import React, { useState, useRef, useEffect } from 'react';
import { 
  X, 
  ZoomIn, 
  ZoomOut, 
  RotateCcw, 
  Image as ImageIcon, 
  CheckCircle2, 
  AlertCircle,
  FileSpreadsheet,
  Upload,
  Layers,
  ArrowRight
} from 'lucide-react';
import { getSectionInitialData, findSectionMetaById } from '../data/processData';
import { SectionId, getFlowModeFromSectionId, getFlowModeShortLabel } from '../types';

interface OriginalDiagramModalProps {
  isOpen: boolean;
  onClose: () => void;
  sectionId?: SectionId;
}

export const OriginalDiagramModal: React.FC<OriginalDiagramModalProps> = ({ 
  isOpen, 
  onClose,
  sectionId = 'section-1'
}) => {
  const [activeTab, setActiveTab] = useState<'matrix' | 'image'>('matrix');
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number; scrollLeft: number; scrollTop: number }>({
    x: 0,
    y: 0,
    scrollLeft: 0,
    scrollTop: 0,
  });

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0 && e.button !== 1) return;
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('input') || target.closest('label') || target.closest('a')) return;
    if (!scrollContainerRef.current) return;

    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      scrollLeft: scrollContainerRef.current.scrollLeft,
      scrollTop: scrollContainerRef.current.scrollTop,
    };
  };

  useEffect(() => {
    if (!isDragging) return;
    const handleMouseMove = (e: MouseEvent) => {
      if (!scrollContainerRef.current) return;
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      scrollContainerRef.current.scrollLeft = dragStartRef.current.scrollLeft - dx;
      scrollContainerRef.current.scrollTop = dragStartRef.current.scrollTop - dy;
    };
    const handleMouseUp = () => setIsDragging(false);
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);

  if (!isOpen) return null;

  const targetSectionId = (sectionId || 'section-1') as SectionId;
  const currentSectionMeta = findSectionMetaById(targetSectionId);
  const sectionData = getSectionInitialData(targetSectionId);
  const currentNodes = sectionData.nodes;
  const currentSwimlanes = sectionData.swimlanes;
  const modeLabel = getFlowModeShortLabel(getFlowModeFromSectionId(targetSectionId));

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setUploadedImageUrl(url);
      setActiveTab('image');
    }
  };

  return (
    <div
      id="original-diagram-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 select-none"
    >
      <div className="w-full max-w-6xl h-[90vh] bg-white border border-slate-200 rounded-2xl flex flex-col shadow-2xl overflow-hidden text-slate-900">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shadow-xs">
              <ImageIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                ผังกระบวนการต้นฉบับ (Original Master Flowchart V2.0)
                <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                  {currentSectionMeta.code} Comparison
                </span>
              </h2>
              <p className="text-xs text-slate-500 font-medium">
                ตรวจสอบและเปรียบเทียบโหนด ข้อมูล และเงื่อนไข Yes/No ของ {currentSectionMeta.title} แบบ 1:1
              </p>
            </div>
          </div>

          {/* Tab Switcher & Actions */}
          <div className="flex items-center gap-3">
            <div className="flex items-center bg-slate-100 rounded-lg p-1 border border-slate-200 text-xs">
              <button
                onClick={() => setActiveTab('matrix')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-bold transition-all ${
                  activeTab === 'matrix'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>ตารางเทียบกระบวนการ (Mapping Matrix)</span>
              </button>
              <button
                onClick={() => setActiveTab('image')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md font-bold transition-all ${
                  activeTab === 'image'
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>ภาพผังต้นฉบับ (Diagram Viewer)</span>
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
              title="ปิด"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body with Drag-to-Scroll Panning */}
        <div
          ref={scrollContainerRef}
          onMouseDown={handleMouseDown}
          className={`flex-1 overflow-auto bg-slate-50 p-6 custom-scrollbar select-none transition-colors ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          {activeTab === 'matrix' ? (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 p-4 rounded-xl flex items-center justify-between shadow-xs">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    รายการโหนดทั้งหมดใน {currentSectionMeta.title} ({currentNodes.length} ขั้นตอน)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    คงไว้ครบถ้วนทุกขั้นตอน จุดตัดสินใจ เงื่อนไข Yes/No และลูป Retry
                  </p>
                </div>
                <div className="text-xs text-emerald-700 font-bold bg-emerald-50 border border-emerald-300 px-3 py-1.5 rounded-lg flex items-center gap-1.5 shadow-xs">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>ครอบคลุม 100% ของ {currentSectionMeta.code}</span>
                </div>
              </div>

              {/* Table */}
              <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs bg-white">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-700 font-bold border-b border-slate-200">
                    <tr>
                      <th className="p-3 w-16 text-center">รหัส</th>
                      <th className="p-3">ทีม / Swimlane</th>
                      <th className="p-3">ชื่อขั้นตอน (To-Be Flowchart)</th>
                      <th className="p-3">ประเภทโหนด</th>
                      <th className="p-3">SLA / ระยะเวลา</th>
                      <th className="p-3">ระบบที่ใช้</th>
                      <th className="p-3">เงื่อนไขเส้นทาง (Branch/Loop)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white text-slate-700">
                    {currentNodes.map((n) => {
                      const lane = currentSwimlanes.find(l => l.id === n.swimlaneId);
                      return (
                        <tr key={n.id} className="hover:bg-blue-50/40 transition-colors">
                          <td className="p-3 text-center font-mono font-bold text-blue-700">
                            {n.code}
                          </td>
                          <td className="p-3 font-medium">
                            <span
                              className="px-2 py-0.5 rounded-full text-[11px] font-bold"
                              style={{
                                backgroundColor: lane ? `${lane.color}15` : '#f1f5f9',
                                color: lane ? lane.color : '#475569',
                                border: `1px solid ${lane ? `${lane.color}35` : '#cbd5e1'}`
                              }}
                            >
                              {lane ? lane.name : n.swimlaneId}
                            </span>
                          </td>
                          <td className="p-3 font-bold text-slate-900">
                            <div>{n.title}</div>
                            <div className="text-[10px] text-slate-500 font-normal">{n.titleEn}</div>
                          </td>
                          <td className="p-3">
                            <span className="capitalize px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-semibold">
                              {n.type}
                            </span>
                          </td>
                          <td className="p-3">
                            {n.sla ? (
                              <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">{n.sla}</span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="p-3 text-slate-600 font-medium">
                            {n.tools?.join(', ') || '-'}
                          </td>
                          <td className="p-3 text-slate-600">
                            {n.type === 'decision' ? (
                              <span className="text-amber-700 font-bold bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                                แยกสาขาเงื่อนไข (Decision Branch)
                              </span>
                            ) : n.type === 'handoff' ? (
                              <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                                ➔ ส่งต่อข้าม Section
                              </span>
                            ) : n.crossSectionLink ? (
                              <span className="text-purple-700 font-bold bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                                {n.crossSectionLink.label}
                              </span>
                            ) : (
                              'เชื่อมต่อลำดับถัดไป'
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center min-h-[400px]">
              {uploadedImageUrl ? (
                <div className="flex flex-col items-center gap-4">
                  <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg p-1.5 shadow-xs">
                    <button
                      onClick={() => setZoom((prev) => Math.max(prev - 0.2, 0.4))}
                      className="p-1 text-slate-600 hover:text-slate-900 rounded"
                    >
                      <ZoomOut className="w-4 h-4" />
                    </button>
                    <span className="text-xs font-mono font-bold px-2 text-slate-700">
                      {Math.round(zoom * 100)}%
                    </span>
                    <button
                      onClick={() => setZoom((prev) => Math.min(prev + 0.2, 3))}
                      className="p-1 text-slate-600 hover:text-slate-900 rounded"
                    >
                      <ZoomIn className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setZoom(1)}
                      className="p-1 text-slate-600 hover:text-slate-900 rounded"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  </div>
                  <div
                    className="transition-transform duration-150 origin-top"
                    style={{ transform: `scale(${zoom})` }}
                  >
                    <img
                      src={uploadedImageUrl}
                      alt="Uploaded Process Flow"
                      className="max-w-4xl rounded-xl shadow-2xl border border-slate-200"
                    />
                  </div>
                </div>
              ) : (
                <div className="text-center p-8 max-w-md bg-white border border-dashed border-slate-300 rounded-2xl shadow-xs">
                  <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center mx-auto mb-3">
                    <Upload className="w-6 h-6" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">
                    อัปโหลดไฟล์ภาพผังงานต้นฉบับ
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 mb-4">
                    เลือกรูปภาพ `SolEn Workflow_To be V2.0.jpg` จากเครื่องเพื่อดูเปรียบเทียบในหน้านี้
                  </p>
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs cursor-pointer transition-colors shadow-xs">
                    <Upload className="w-4 h-4" />
                    <span>เลือกไฟล์รูปภาพ</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-white text-xs text-slate-500 flex items-center justify-between">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>กระบวนการใน {currentSectionMeta.code} ถูกจัดโครงสร้างให้คลิกสำรวจได้แบบ Interactive ทั้งหมด</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition-colors shadow-xs"
          >
            กลับสู่หน้าระบบ Interactive
          </button>
        </div>
      </div>
    </div>
  );
};
