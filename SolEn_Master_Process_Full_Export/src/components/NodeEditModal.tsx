import React, { useState, useEffect } from 'react';
import {
  X,
  Trash2,
  Clock,
  Wrench,
  FileText,
  Copy,
  Share2,
  Plus,
} from 'lucide-react';
import { ProcessNode, NodeType, SwimlaneId, Swimlane, ProcessEdge, SectionId } from '../types';
import { SECTIONS_CONFIG } from '../data/processData';

interface NodeEditModalProps {
  isOpen: boolean;
  node: ProcessNode | null;
  swimlanes: Swimlane[];
  edges: ProcessEdge[];
  onSaveNode: (updatedNode: ProcessNode) => void;
  onDeleteNode: (nodeId: string) => void;
  onDuplicateNode?: (node: ProcessNode) => void;
  onClose: () => void;
}

const SLA_PRESETS = ['15 นาที', '30 นาที', '1 ชั่วโมง', '4 ชั่วโมง', '1 วันทำการ', '3 วันทำการ'];

const TOOL_PRESETS = [
  'Pancake CRM',
  'LINE OA',
  'โทรศัพท์ (Phone)',
  'Google Calendar',
  'Google Maps',
  'Solar Design / PVsyst',
  'ระบบใบเสนอราคา / ERP',
  'Google Drive',
];

export const NodeEditModal: React.FC<NodeEditModalProps> = ({
  isOpen,
  node,
  swimlanes,
  edges,
  onSaveNode,
  onDeleteNode,
  onDuplicateNode,
  onClose,
}) => {
  // Local Form State
  const [code, setCode] = useState(node?.code || '');
  const [title, setTitle] = useState(node?.title || '');
  const [titleEn, setTitleEn] = useState(node?.titleEn || '');
  const [type, setType] = useState<NodeType>(node?.type || 'process');
  const [swimlaneId, setSwimlaneId] = useState<SwimlaneId>(node?.swimlaneId || 'customer');
  const [sla, setSla] = useState(node?.sla || '');
  const [description, setDescription] = useState(node?.description || '');
  const [toolsList, setToolsList] = useState<string[]>(node?.tools || []);
  const [customToolInput, setCustomToolInput] = useState('');
  const [inputsStr, setInputsStr] = useState((node?.inputs || []).join('\n'));
  const [outputsStr, setOutputsStr] = useState((node?.outputs || []).join('\n'));
  const [businessRulesStr, setBusinessRulesStr] = useState((node?.businessRules || []).join('\n'));
  const [needsVerification, setNeedsVerification] = useState(Boolean(node?.needsVerification));
  const [verificationNotes, setVerificationNotes] = useState(node?.verificationNotes || '');

  // Cross-Section Handoff State
  const [hasCrossSectionLink, setHasCrossSectionLink] = useState(Boolean(node?.crossSectionLink));
  const [targetSection, setTargetSection] = useState<SectionId>(
    node?.crossSectionLink?.targetSection || 'section-2'
  );
  const [linkDirection, setLinkDirection] = useState<'forward' | 'backward'>(
    node?.crossSectionLink?.direction || 'forward'
  );
  const [linkLabel, setLinkLabel] = useState(
    node?.crossSectionLink?.label || 'ส่งต่อไปยัง Section ถัดไป'
  );

  // Reset form when node changes
  useEffect(() => {
    if (node) {
      setCode(node.code);
      setTitle(node.title);
      setTitleEn(node.titleEn);
      setType(node.type);
      setSwimlaneId(node.swimlaneId);
      setSla(node.sla || '');
      setDescription(node.description || '');
      setToolsList(node.tools || []);
      setCustomToolInput('');
      setInputsStr((node.inputs || []).join('\n'));
      setOutputsStr((node.outputs || []).join('\n'));
      setBusinessRulesStr((node.businessRules || []).join('\n'));
      setNeedsVerification(Boolean(node.needsVerification));
      setVerificationNotes(node.verificationNotes || '');
      setHasCrossSectionLink(Boolean(node.crossSectionLink) || node.type === 'handoff');
      setTargetSection(node.crossSectionLink?.targetSection || 'section-2');
      setLinkDirection(node.crossSectionLink?.direction || 'forward');
      setLinkLabel(node.crossSectionLink?.label || 'ส่งต่อไปยัง Section ถัดไป');
    }
  }, [node]);

  if (!isOpen || !node) return null;

  // Count connected edges
  const connectedEdgesCount = edges.filter(
    (e) => e.source === node.id || e.target === node.id
  ).length;

  const toggleToolPreset = (toolName: string) => {
    setToolsList((prev) =>
      prev.includes(toolName) ? prev.filter((t) => t !== toolName) : [...prev, toolName]
    );
  };

  const handleAddCustomTool = () => {
    const trimmed = customToolInput.trim();
    if (!trimmed) return;
    if (!toolsList.includes(trimmed)) {
      setToolsList((prev) => [...prev, trimmed]);
    }
    setCustomToolInput('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    const inputs = inputsStr
      .split('\n')
      .map((i) => i.trim())
      .filter(Boolean);

    const outputs = outputsStr
      .split('\n')
      .map((o) => o.trim())
      .filter(Boolean);

    const businessRules = businessRulesStr
      .split('\n')
      .map((b) => b.trim())
      .filter(Boolean);

    // Automatically reposition node.y if user changed the Swimlane dropdown
    let updatedY = node.y;
    if (swimlaneId !== node.swimlaneId) {
      const targetLane = swimlanes.find((l) => l.id === swimlaneId);
      if (targetLane) {
        updatedY = targetLane.y + 45;
      }
    }

    const updated: ProcessNode = {
      ...node,
      code: code.trim() || node.code,
      title: title.trim(),
      titleEn: titleEn.trim() || title.trim(),
      type,
      swimlaneId,
      y: updatedY,
      sla: sla.trim() || undefined,
      description: description.trim() || title.trim(),
      tools: toolsList.length > 0 ? toolsList : undefined,
      inputs: inputs.length > 0 ? inputs : undefined,
      outputs: outputs.length > 0 ? outputs : undefined,
      businessRules: businessRules.length > 0 ? businessRules : undefined,
      needsVerification,
      verificationNotes: needsVerification ? verificationNotes.trim() : undefined,
      crossSectionLink:
        hasCrossSectionLink || type === 'handoff'
          ? {
              targetSection,
              targetNodeId: node.crossSectionLink?.targetNodeId || '',
              direction: linkDirection,
              label: linkLabel.trim() || `เชื่อมต่อไปยัง ${targetSection}`,
            }
          : undefined,
    };

    onSaveNode(updated);
    onClose();
  };

  return (
    <div
      id="node-edit-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 select-none animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        id="node-edit-modal-box"
        className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl flex flex-col max-h-[92vh] shadow-2xl overflow-hidden text-slate-900 animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold shadow-xs">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 leading-tight">
                ตั้งค่าขั้นตอน (Configure Node): [{node.code}] {node.title}
              </h2>
              <p className="text-xs text-slate-500 font-medium">
                ปรับปรุงชื่อ ทีมผู้รับผิดชอบ (ย้ายแถบ Swimlane อัตโนมัติ) SLA และเครื่องมือที่ใช้
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto p-6 space-y-4 custom-scrollbar text-xs"
        >
          {/* Row 1: Code & Type & Swimlane */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-700 font-bold mb-1">
                รหัสขั้นตอน (Step Code)
              </label>
              <input
                id="input-node-code"
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="เช่น 1.24"
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 font-mono font-bold focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
                required
              />
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1">
                ประเภทโหนด (Node Type)
              </label>
              <select
                id="select-node-type"
                value={type}
                onChange={(e) => {
                  const newType = e.target.value as NodeType;
                  setType(newType);
                  if (newType === 'handoff') setHasCrossSectionLink(true);
                }}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
              >
                <option value="process">Process (ขั้นตอนปฏิบัติงาน)</option>
                <option value="decision">Decision (จุดตัดสินใจ / แยกสาขา)</option>
                <option value="start">Start (จุดเริ่มต้น)</option>
                <option value="end">End (จุดสิ้นสุด / ปิดเคส)</option>
                <option value="handoff">Handoff (ส่งต่อข้าม Section)</option>
                <option value="tool">System / Tool (ระบบสนับสนุน)</option>
              </select>
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1">
                ทีมผู้รับผิดชอบ (Swimlane)
              </label>
              <select
                id="select-node-swimlane"
                value={swimlaneId}
                onChange={(e) => setSwimlaneId(e.target.value as SwimlaneId)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
              >
                {swimlanes.map((lane) => (
                  <option key={lane.id} value={lane.id}>
                    {lane.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 2: Title TH & Title EN */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 font-bold mb-1">
                ชื่อขั้นตอนภาษาไทย (Title Thai) <span className="text-rose-500">*</span>
              </label>
              <input
                id="input-node-title-th"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="เช่น วิศวกรจัดทำใบเสนอราคาเบื้องต้น"
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
                required
              />
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1">
                ชื่อภาษาอังกฤษ (Title English)
              </label>
              <input
                id="input-node-title-en"
                type="text"
                value={titleEn}
                onChange={(e) => setTitleEn(e.target.value)}
                placeholder="e.g. Sales Engineer Prepares Preliminary Quotation"
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
              />
            </div>
          </div>

          {/* Row 3: SLA with Quick-Select Presets */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-slate-700 font-bold flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-emerald-600" />
                <span>ข้อตกลงระดับการบริการ (SLA)</span>
              </label>
              <div className="flex flex-wrap items-center gap-1">
                {SLA_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setSla(preset)}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-all cursor-pointer ${
                      sla === preset
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white hover:bg-emerald-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
                {sla && (
                  <button
                    type="button"
                    onClick={() => setSla('')}
                    className="px-2 py-0.5 rounded-md text-[10px] font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    ล้างค่า
                  </button>
                )}
              </div>
            </div>
            <input
              id="input-node-sla"
              type="text"
              value={sla}
              onChange={(e) => setSla(e.target.value)}
              placeholder="พิมพ์ระบุ SLA เอง หรือคลิกเลือกจากปุ่มด่วนด้านบน"
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
            />
          </div>

          {/* Row 4: Interactive Tools / Systems Selector */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <label className="block text-slate-700 font-bold flex items-center gap-1.5">
              <Wrench className="w-3.5 h-3.5 text-blue-600" />
              <span>ระบบและเครื่องมือที่ใช้ (Tools / Systems) — คลิกเพื่อเลือกหรือเพิ่มใหม่</span>
            </label>

            {/* Quick-toggle Tool Chips */}
            <div className="flex flex-wrap gap-1.5">
              {TOOL_PRESETS.map((preset) => {
                const active = toolsList.includes(preset);
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => toggleToolPreset(preset)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                      active
                        ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                        : 'bg-white hover:bg-blue-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {active ? `✓ ${preset}` : `+ ${preset}`}
                  </button>
                );
              })}
            </div>

            {/* Selected Custom Tools + Add Input */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {toolsList
                .filter((t) => !TOOL_PRESETS.includes(t))
                .map((customTool) => (
                  <span
                    key={customTool}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-100 text-blue-800 border border-blue-300 text-[11px] font-bold"
                  >
                    <span>{customTool}</span>
                    <button
                      type="button"
                      onClick={() => toggleToolPreset(customTool)}
                      className="text-blue-600 hover:text-blue-900 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}

              <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
                <input
                  type="text"
                  value={customToolInput}
                  onChange={(e) => setCustomToolInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomTool();
                    }
                  }}
                  placeholder="เพิ่มเครื่องมืออื่นๆ แล้วกด Enter..."
                  className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="button"
                  onClick={handleAddCustomTool}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>เพิ่ม</span>
                </button>
              </div>
            </div>
          </div>

          {/* Description */}
          <div>
            <label className="block text-slate-700 font-bold mb-1">
              คำอธิบายกระบวนการโดยละเอียด (Process Description)
            </label>
            <textarea
              id="textarea-node-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="ระบุสิ่งที่ผู้ปฏิบัติงานต้องดำเนินการในขั้นตอนนี้..."
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
            />
          </div>

          {/* Inputs and Outputs */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 font-bold mb-1">
                ข้อมูลนำเข้า (Inputs, บรรทัดละ 1 ข้อ)
              </label>
              <textarea
                id="textarea-node-inputs"
                rows={2}
                value={inputsStr}
                onChange={(e) => setInputsStr(e.target.value)}
                placeholder="เช่น บิลค่าไฟย้อนหลัง&#10;พิกัดสถานที่ติดตั้ง"
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-bold mb-1">
                ผลลัพธ์ที่ได้ (Outputs / Deliverables, บรรทัดละ 1 ข้อ)
              </label>
              <textarea
                id="textarea-node-outputs"
                rows={2}
                value={outputsStr}
                onChange={(e) => setOutputsStr(e.target.value)}
                placeholder="เช่น เอกสารใบเสนอราคา (PDF)&#10;บันทึกผลใน CRM"
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
              />
            </div>
          </div>

          {/* Business Rules */}
          <div>
            <label className="block text-slate-700 font-bold mb-1">
              กฎธุรกิจและเงื่อนไข (Business Rules, บรรทัดละ 1 ข้อ)
            </label>
            <textarea
              id="textarea-node-rules"
              rows={2}
              value={businessRulesStr}
              onChange={(e) => setBusinessRulesStr(e.target.value)}
              placeholder="เช่น ต้องตรวจสอบกำลังการใช้ไฟฟ้าไม่ต่ำกว่า 5 kW ก่อนนัดสำรวจ"
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-xs"
            />
          </div>

          {/* Cross-Section Handoff Configuration */}
          <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2.5">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={hasCrossSectionLink}
                onChange={(e) => setHasCrossSectionLink(e.target.checked)}
                className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300"
              />
              <span className="font-bold text-blue-900 flex items-center gap-1.5">
                <Share2 className="w-3.5 h-3.5 text-blue-600" />
                <span>เชื่อมต่อข้าม Section (Cross-Section Handoff Link)</span>
              </span>
            </label>

            {hasCrossSectionLink && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Section ปลายทาง
                  </label>
                  <select
                    value={targetSection}
                    onChange={(e) => setTargetSection(e.target.value as SectionId)}
                    className="w-full px-2.5 py-1.5 bg-white border border-blue-300 rounded-lg text-slate-900 font-semibold"
                  >
                    {SECTIONS_CONFIG.map((sec) => (
                      <option key={sec.id} value={sec.id}>
                        {sec.code}: {sec.shortTitle}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    ทิศทางการส่งต่อ
                  </label>
                  <select
                    value={linkDirection}
                    onChange={(e) => setLinkDirection(e.target.value as 'forward' | 'backward')}
                    className="w-full px-2.5 py-1.5 bg-white border border-blue-300 rounded-lg text-slate-900 font-semibold"
                  >
                    <option value="forward">ส่งต่อไปยัง Section ถัดไป</option>
                    <option value="backward">รับช่วงต่อจาก Section ก่อนหน้า</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    ข้อความบนปุ่มเชื่อมโยง
                  </label>
                  <input
                    type="text"
                    value={linkLabel}
                    onChange={(e) => setLinkLabel(e.target.value)}
                    placeholder="เช่น ไปยัง Section 2"
                    className="w-full px-2.5 py-1.5 bg-white border border-blue-300 rounded-lg text-slate-900"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Needs Verification Checkbox */}
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                id="checkbox-node-verify"
                type="checkbox"
                checked={needsVerification}
                onChange={(e) => setNeedsVerification(e.target.checked)}
                className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500 border-slate-300"
              />
              <span className="font-bold text-amber-900">
                ต้องการการยืนยันข้อมูลจากทีมงาน (Needs Verification Flag)
              </span>
            </label>

            {needsVerification && (
              <input
                id="input-node-verify-notes"
                type="text"
                value={verificationNotes}
                onChange={(e) => setVerificationNotes(e.target.value)}
                placeholder="ระบุสิ่งที่ต้องการยืนยัน เช่น ต้องยืนยันตัวเลข SLA กับทีม CS อีกครั้ง"
                className="w-full px-3 py-1.5 bg-white border border-amber-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-500 text-xs shadow-xs"
              />
            )}
          </div>
        </form>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {/* Delete Node Button */}
            <button
              id="btn-delete-node"
              type="button"
              onClick={() => onDeleteNode(node.id)}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-rose-600 hover:text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-xl transition-colors shadow-xs cursor-pointer"
              title="ลบขั้นตอนนี้ออกจากผังกระบวนการ"
            >
              <Trash2 className="w-4 h-4" />
              <span>ลบขั้นตอนนี้</span>
              {connectedEdgesCount > 0 && (
                <span className="text-[10px] bg-rose-100 px-1.5 py-0.5 rounded-full">
                  {connectedEdgesCount} เส้นเชื่อม
                </span>
              )}
            </button>

            {/* Duplicate Node Button */}
            {onDuplicateNode && (
              <button
                id="btn-duplicate-node"
                type="button"
                onClick={() => {
                  onDuplicateNode(node);
                  onClose();
                }}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 hover:text-blue-700 hover:bg-blue-50 border border-slate-200 rounded-xl transition-colors shadow-xs cursor-pointer"
                title="คัดลอกขั้นตอนนี้เป็นกล่องใหม่"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>คัดลอกโหนด (Duplicate)</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              id="btn-cancel-edit-node"
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
            >
              ยกเลิก
            </button>
            <button
              id="btn-save-edit-node"
              type="button"
              onClick={handleSubmit}
              className="px-5 py-2 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              บันทึกการแก้ไข
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
