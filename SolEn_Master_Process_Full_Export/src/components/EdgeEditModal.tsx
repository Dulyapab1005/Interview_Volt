import React, { useState, useEffect } from 'react';
import { 
  GitBranch, 
  X, 
  Trash2, 
  ArrowRight, 
  Check, 
  Sparkles, 
  Activity, 
  Layers,
  Repeat
} from 'lucide-react';
import { ProcessEdge, ProcessNode, HandlePosition } from '../types';

const HANDLE_OPTIONS: { value: HandlePosition | ''; label: string }[] = [
  { value: '', label: 'อัตโนมัติ (Auto - แยกจุดเชื่อมไม่ให้ทับกัน)' },
  { value: 'top-left', label: 'ด้านบน - ซ้าย (Top-Left)' },
  { value: 'top', label: 'ด้านบน - กลาง (Top-Center)' },
  { value: 'top-right', label: 'ด้านบน - ขวา (Top-Right)' },
  { value: 'right-top', label: 'ด้านขวา - บน (Right-Top)' },
  { value: 'right', label: 'ด้านขวา - กลาง (Right-Center)' },
  { value: 'right-bottom', label: 'ด้านขวา - ล่าง (Right-Bottom)' },
  { value: 'bottom-left', label: 'ด้านล่าง - ซ้าย (Bottom-Left)' },
  { value: 'bottom', label: 'ด้านล่าง - กลาง (Bottom-Center)' },
  { value: 'bottom-right', label: 'ด้านล่าง - ขวา (Bottom-Right)' },
  { value: 'left-top', label: 'ด้านซ้าย - บน (Left-Top)' },
  { value: 'left', label: 'ด้านซ้าย - กลาง (Left-Center)' },
  { value: 'left-bottom', label: 'ด้านซ้าย - ล่าง (Left-Bottom)' },
];

interface EdgeEditModalProps {
  isOpen: boolean;
  edge: ProcessEdge | null;
  nodes: ProcessNode[];
  onSaveEdge: (updatedEdge: ProcessEdge) => void;
  onDeleteEdge: (edgeId: string) => void;
  onClose: () => void;
}

const PRESET_LABELS = [
  'ใช่',
  'ไม่ใช่',
  'สนใจ',
  'ไม่สนใจ',
  'ตรง Criteria',
  'ไม่ตรง Criteria',
  'ติดต่อได้',
  'ติดต่อไม่ได้',
  'ยังไม่เกิน 3 ครั้ง',
  'ครบ 3 ครั้งแล้ว',
  'ส่งต่อ Section 2',
];

export const EdgeEditModal: React.FC<EdgeEditModalProps> = ({
  isOpen,
  edge,
  nodes,
  onSaveEdge,
  onDeleteEdge,
  onClose,
}) => {
  const [label, setLabel] = useState(edge?.label || '');
  const [type, setType] = useState<ProcessEdge['type']>(edge?.type || 'default');
  const [style, setStyle] = useState<ProcessEdge['style']>(edge?.style || 'solid');
  const [source, setSource] = useState(edge?.source || '');
  const [target, setTarget] = useState(edge?.target || '');
  const [sourceHandle, setSourceHandle] = useState<HandlePosition | ''>(edge?.sourceHandle || '');
  const [targetHandle, setTargetHandle] = useState<HandlePosition | ''>(edge?.targetHandle || '');

  useEffect(() => {
    if (edge) {
      setLabel(edge.label || '');
      setType(edge.type || 'default');
      setStyle(edge.style || 'solid');
      setSource(edge.source);
      setTarget(edge.target);
      setSourceHandle(edge.sourceHandle || '');
      setTargetHandle(edge.targetHandle || '');
    }
  }, [edge]);

  if (!isOpen || !edge) return null;

  const sourceNode = nodes.find((n) => n.id === source);
  const targetNode = nodes.find((n) => n.id === target);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const updated: ProcessEdge = {
      ...edge,
      source,
      target,
      sourceHandle: sourceHandle || undefined,
      targetHandle: targetHandle || undefined,
      label: label.trim() || undefined,
      type,
      style,
    };
    onSaveEdge(updated);
    onClose();
  };

  return (
    <div
      id="edge-edit-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 select-none animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        id="edge-edit-modal-box"
        className="w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-6 shadow-2xl space-y-4 text-slate-900 animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500 text-white flex items-center justify-center font-bold shadow-xs">
              <GitBranch className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 leading-tight">
                แก้ไขเส้นเชื่อมโยง (Edit Connection)
              </h3>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                ปรับปรุงข้อความเงื่อนไข (Yes/No), รูปแบบเส้น, และจุดเชื่อมต่อ
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Source -> Target Nodes Preview */}
        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-2 text-xs">
          <div className="flex-1 min-w-0">
            <span className="text-[10px] text-slate-400 font-bold uppercase block">
              ต้นทาง (Source)
            </span>
            <div className="font-bold text-slate-800 truncate">
              [{sourceNode?.code || '?'}] {sourceNode?.title || 'Unknown'}
            </div>
          </div>
          <div className="w-6 h-6 rounded-full bg-slate-200 text-slate-600 flex items-center justify-center shrink-0">
            <ArrowRight className="w-3.5 h-3.5" />
          </div>
          <div className="flex-1 min-w-0 text-right">
            <span className="text-[10px] text-slate-400 font-bold uppercase block">
              ปลายทาง (Target)
            </span>
            <div className="font-bold text-slate-800 truncate">
              [{targetNode?.code || '?'}] {targetNode?.title || 'Unknown'}
            </div>
          </div>
        </div>

        {/* Reconnect Nodes Dropdowns */}
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block text-slate-700 font-bold mb-1">
              เปลี่ยนโหนดต้นทาง
            </label>
            <select
              id="select-edge-source"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
            >
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  [{n.code}] {n.title.slice(0, 24)}...
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1">
              เปลี่ยนโหนดปลายทาง
            </label>
            <select
              id="select-edge-target"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
            >
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  [{n.code}] {n.title.slice(0, 24)}...
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1">
              จุดเชื่อมออกต้นทาง (3 จุดต่อด้าน)
            </label>
            <select
              value={sourceHandle}
              onChange={(e) => setSourceHandle(e.target.value as HandlePosition | '')}
              className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
            >
              {HANDLE_OPTIONS.map((opt) => (
                <option key={`modal-src-${opt.value}`} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1">
              จุดเชื่อมเข้าปลายทาง (3 จุดต่อด้าน)
            </label>
            <select
              value={targetHandle}
              onChange={(e) => setTargetHandle(e.target.value as HandlePosition | '')}
              className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
            >
              {HANDLE_OPTIONS.map((opt) => (
                <option key={`modal-tgt-${opt.value}`} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Branch Label Input */}
        <div className="text-xs space-y-1.5">
          <label className="block text-slate-700 font-bold">
            ข้อความบนเส้น / เงื่อนไข (Branch Label)
          </label>
          <input
            id="input-edge-label"
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="เช่น ใช่ / สนใจ / ตรง Criteria (เว้นว่างได้)"
            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
          />

          {/* Preset Buttons */}
          <div className="flex items-center flex-wrap gap-1.5 pt-1">
            <span className="text-[10px] text-slate-400 font-bold">เลือกข้อความสำเร็จรูป:</span>
            {PRESET_LABELS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setLabel(preset)}
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
                  label === preset
                    ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                    : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        {/* Edge Type & Style */}
        <div className="grid grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block text-slate-700 font-bold mb-1">
              ประเภทเส้น (Type / Color)
            </label>
            <select
              id="select-edge-type"
              value={type}
              onChange={(e) => setType(e.target.value as any)}
              className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
            >
              <option value="default">ทั่วไป (Slate Default)</option>
              <option value="branch-yes">สาขาผ่าน / ใช่ (Emerald)</option>
              <option value="branch-no">สาขาไม่ผ่าน / ไม่ใช่ (Rose)</option>
              <option value="loopback">วนกลับ / Retry (Amber)</option>
              <option value="handoff">ส่งต่อ Section 2 (Blue)</option>
            </select>
          </div>

          <div>
            <label className="block text-slate-700 font-bold mb-1">
              รูปแบบเส้น (Line Style)
            </label>
            <select
              id="select-edge-style"
              value={style}
              onChange={(e) => setStyle(e.target.value as any)}
              className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
            >
              <option value="solid">เส้นทึบ (Solid Line)</option>
              <option value="dashed">เส้นประ (Dashed Line)</option>
            </select>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
          <button
            id="btn-delete-edge"
            type="button"
            onClick={() => onDeleteEdge(edge.id)}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-xl transition-colors shadow-xs"
            title="ลบเส้นเชื่อมโยงนี้ (Delete / Backspace)"
          >
            <Trash2 className="w-4 h-4" />
            <span>Delete Connection (ลบเส้น)</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              id="btn-cancel-edge"
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-colors"
            >
              ยกเลิก
            </button>
            <button
              id="btn-save-edge"
              type="button"
              onClick={() => handleSubmit()}
              className="px-5 py-2 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-xs transition-colors"
            >
              บันทึก
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
