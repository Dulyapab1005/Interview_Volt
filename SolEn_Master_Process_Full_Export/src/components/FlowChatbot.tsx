import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  Bot,
  Send,
  X,
  RotateCcw,
  PanelRightClose,
  PanelRightOpen,
  ArrowUpRight,
  Building2,
  Home,
  Copy,
  Check,
  Plus,
  Bookmark,
  Wand2,
  Clock,
  ExternalLink,
  Image as ImageIcon,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Download,
} from 'lucide-react';
import { FlowMode, SectionId, ProcessNode, ProcessEdge, Swimlane } from '../types';
import { resolveNodeReference, extractNodeCitations, ResolvedNodeRef, generateLocalFallbackAnswer } from '../data/flowKnowledge';
import { useAuth } from '../context/AuthContext';
import { loadSavedNodes, loadSavedSwimlanes, loadSavedEdges, syncNodeConnections } from '../utils/storage';
import { loadUserSectionDraft } from '../utils/approvalDiff';

export interface ChatActionStep {
  id: string;
  label: string;
  status?: 'done' | 'running' | 'pending';
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  image?: string;
  images?: string[];
  timestamp: string;
  source?: 'gemini' | 'fallback';
  model?: string;
  modelLabel?: string;
  latencyDisplay?: string;
  actions?: ChatActionStep[];
  citations?: ResolvedNodeRef[];
}

interface FlowChatbotProps {
  isOpen: boolean;
  onToggle: () => void;
  onClose?: () => void;
  flowMode: FlowMode;
  onSwitchFlowMode?: (mode: FlowMode) => void;
  currentSectionId: SectionId | 'overview';
  activeNodes?: ProcessNode[];
  activeEdges?: ProcessEdge[];
  onNavigateToNode: (sectionId: SectionId, nodeId: string) => void;
}

const SUGGESTED_PROMPTS = [
  'ขอขั้นตอน Section 2 (Site Survey & Quotation) อย่างละเอียด',
  'การยื่นขอขนานไฟกับการไฟฟ้า (PEA/MEA) ใน Section 6 มีขั้นตอนอย่างไร?',
  'ขั้นตอนการชำระเงินมัดจำและการล็อคคิวช่างใน Section 3',
  'หน้าที่และ SLA ของฝ่ายจัดซื้อ (Procurement) ใน Section 4',
  'ในกรณีที่ไม่ใช่เคส Standard Package ใน Section 2 ต้องทำอย่างไรต่อ?',
];

const createWelcomeMessage = (): ChatMessage => ({
  id: `msg-welcome-${Date.now()}`,
  role: 'assistant',
  content: 'สวัสดีครับ ผม SolEn AI ผู้ช่วยอัจฉริยะประจำระบบ SolEn Master Process มีอะไรให้ผมช่วยไหมครับ สามารถสอบถามขั้นตอนการทำงาน ข้อมูลผังงาน หรือส่งรูปภาพมาให้ผมวิเคราะห์ได้เลยครับ',
  timestamp: new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }),
  modelLabel: 'SolEn AI',
});

export const FlowChatbot: React.FC<FlowChatbotProps> = ({
  isOpen,
  onToggle,
  onClose,
  flowMode,
  onSwitchFlowMode,
  currentSectionId,
  activeNodes,
  activeEdges,
  onNavigateToNode,
}) => {
  const { user } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>(() => [createWelcomeMessage()]);

  const prevIsOpenRef = useRef<boolean>(isOpen);
  const prevUserIdRef = useRef<string | undefined>(user?.id);

  // Requirement: เมื่อปิดแล้วเปิดใหม่จะ Reset แชท และแชทของแต่ละ User ต้องแยกกันไม่เกี่ยวข้องกัน
  useEffect(() => {
    const isNowOpening = isOpen && !prevIsOpenRef.current;
    const hasUserSwitched = user?.id !== prevUserIdRef.current;

    if (isNowOpening || hasUserSwitched) {
      setMessages([createWelcomeMessage()]);
      setInputQuery('');
      setAttachedImages([]);
      setShowSuggestions(false);
    }

    prevIsOpenRef.current = isOpen;
    prevUserIdRef.current = user?.id;
  }, [isOpen, user?.id]);

  const [inputQuery, setInputQuery] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isCopiedId, setIsCopiedId] = useState<string | null>(null);
  const [isBookmarkedId, setIsBookmarkedId] = useState<string | null>(null);
  const [showSuggestions, setShowSuggestions] = useState<boolean>(false);
  const [layoutMode, setLayoutMode] = useState<'sidebar' | 'floating'>('sidebar');
  const [selectedModel, setSelectedModel] = useState<string>('gemini-3.8-flash');
  const [hasCanvasLiveUpdate, setHasCanvasLiveUpdate] = useState<boolean>(false);
  const prevNodesSignatureRef = useRef<string>('');

  useEffect(() => {
    if (!activeNodes || activeNodes.length === 0) return;
    const currentSig = activeNodes.map((n) => `${n.id}:${n.title}:${n.sla}`).join('|');
    if (prevNodesSignatureRef.current && prevNodesSignatureRef.current !== currentSig && isOpen) {
      setHasCanvasLiveUpdate(true);
    }
    prevNodesSignatureRef.current = currentSig;
  }, [activeNodes, isOpen]);

  // Image Attachment for AI Visual Analysis
  const [attachedImages, setAttachedImages] = useState<Array<{
    data: string; // Base64 without header
    mimeType: string;
    previewUrl: string;
    name?: string;
  }>>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Lightbox / Image Zoom Viewer State
  const [selectedViewerImage, setSelectedViewerImage] = useState<{
    url: string;
    title?: string;
  } | null>(null);
  const [zoomScale, setZoomScale] = useState<number>(1);

  // Reset zoom scale on new image open
  useEffect(() => {
    setZoomScale(1);
  }, [selectedViewerImage]);

  // Handle ESC key to close image viewer
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedViewerImage) {
        setSelectedViewerImage(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedViewerImage]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
      setTimeout(() => {
        textareaRef.current?.focus();
      }, 100);
    }
  }, [isOpen, messages]);

  // Adjust textarea height automatically and eliminate scrollbar arrows
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      const scrollHeight = textareaRef.current.scrollHeight;
      const targetHeight = Math.min(scrollHeight, 120);
      textareaRef.current.style.height = `${targetHeight}px`;
      if (scrollHeight > 120) {
        textareaRef.current.style.overflowY = 'auto';
      } else {
        textareaRef.current.style.overflowY = 'hidden';
      }
    }
  }, [inputQuery]);

  const processImageFiles = (files: FileList | null) => {
    if (!files) return;
    const newImages = Array.from(files).filter(f => f.type.startsWith('image/'));
    
    newImages.forEach(file => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const result = event.target?.result as string;
        if (!result) return;
        const split = result.split(';base64,');
        const header = split[0];
        const base64Data = split[1] || '';
        let mimeType = file.type || 'image/png';
        if (header.includes(':')) {
          mimeType = header.split(':')[1] || mimeType;
        }
        setAttachedImages(prev => [...prev, {
          data: base64Data,
          mimeType,
          previewUrl: result,
          name: file.name,
        }]);
      };
      reader.readAsDataURL(file);
    });
  };

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    processImageFiles(e.target.files);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const files = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith('image/')) {
        const file = items[i].getAsFile();
        if (file) {
          files.push(file);
        }
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      // Mock FileList for processImageFiles
      const dataTransfer = new DataTransfer();
      files.forEach(f => dataTransfer.items.add(f));
      processImageFiles(dataTransfer.files);
    }
  };

  const handleSendMessage = async (textToSend?: string) => {
    const query = (textToSend || inputQuery).trim();
    if ((!query && attachedImages.length === 0) || isLoading) return;

    setShowSuggestions(false);
    const userMsgId = `user-${Date.now()}`;
    const currentImgs = attachedImages;
    const userMsg: ChatMessage = {
      id: userMsgId,
      role: 'user',
      content: query || (currentImgs.length > 0 ? `กรุณาวิเคราะห์รูปภาพทั้ง ${currentImgs.length} รูปในบริบทของระบบงาน SolEn` : ''),
      image: currentImgs.length > 0 ? currentImgs[0].previewUrl : undefined,
      images: currentImgs.length > 0 ? currentImgs.map(img => img.previewUrl) : undefined,
      timestamp: new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }),
    };

    // Requirement: ส่งประวัติการสนทนาของรอบก่อนหน้า (Prior turns) เพื่อให้ AI เข้าใจบริบทต่อเนื่อง
    const historyPayload = messages
      .filter((m) => 
        !m.id.startsWith('msg-welcome') && 
        m.content?.trim() && 
        !m.content.includes('ขออภัยครับ ระบบกำลังเชื่อมต่อกับ AI') &&
        !m.content.includes('ขออภัยครับ การเชื่อมต่อเครือข่ายขัดข้อง')
      )
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInputQuery('');
    setAttachedImages([]);
    setIsLoading(true);
    setHasCanvasLiveUpdate(false);
    const requestStartTime = Date.now();

    // Dynamically collect client's current saved flow sections and connection lines (with draft & live activeNodes priority)
    const clientSectionsPayload: Record<string, { nodes: any[]; edges: any[]; swimlanes: any[] }> = {};
    const relevantSecIds: SectionId[] = flowMode === 'residential'
      ? ['res-section-1', 'res-section-2', 'res-section-3', 'res-section-4', 'res-section-5', 'res-section-6']
      : ['section-1', 'section-2', 'section-3', 'section-4', 'section-5', 'section-6'];

    for (const sId of relevantSecIds) {
      try {
        const isCurrentActive = currentSectionId === sId;
        let sNodes: ProcessNode[] = [];
        let sEdges: ProcessEdge[] = [];
        let sLanes: Swimlane[] = [];

        if (isCurrentActive && activeNodes && activeNodes.length > 0) {
          sNodes = activeNodes;
          sEdges = (activeEdges && activeEdges.length > 0) ? activeEdges : loadSavedEdges(sId);
          sLanes = loadSavedSwimlanes(sId);
        } else {
          // Check for user draft first so unapproved user changes reflect in chatbot in real-time
          const userDraft = user?.id ? loadUserSectionDraft(user.id, sId) : null;
          if (userDraft && userDraft.nodes && userDraft.nodes.length > 0) {
            sNodes = userDraft.nodes;
            sEdges = userDraft.edges && userDraft.edges.length > 0 ? userDraft.edges : loadSavedEdges(sId);
            sLanes = userDraft.swimlanes && userDraft.swimlanes.length > 0 ? userDraft.swimlanes : loadSavedSwimlanes(sId);
          } else {
            sNodes = loadSavedNodes(sId);
            sEdges = loadSavedEdges(sId);
            sLanes = loadSavedSwimlanes(sId);
          }
        }

        const syncedNodes = syncNodeConnections(sNodes, sEdges);

        if (syncedNodes && syncedNodes.length > 0) {
          clientSectionsPayload[sId] = {
            nodes: syncedNodes.map((n) => ({
              id: n.id,
              code: n.code,
              title: n.title,
              sla: n.sla,
              swimlaneId: n.swimlaneId,
              tools: n.tools,
              description: n.description,
              businessRules: n.businessRules,
              inputs: n.inputs,
              outputs: n.outputs,
              downstreamIds: n.downstreamIds,
              upstreamIds: n.upstreamIds,
            })),
            edges: (sEdges || []).map((e) => ({
              id: e.id,
              source: e.source,
              target: e.target,
              label: e.label,
              type: e.type,
            })),
            swimlanes: sLanes.map((l) => ({ id: l.id, name: l.name })),
          };
        }
      } catch {
        // ignore
      }
    }

    const postBody = JSON.stringify({
      message: userMsg.content,
      images: currentImgs.map(img => ({ data: img.data, mimeType: img.mimeType })),
      history: historyPayload,
      flowMode,
      selectedModel,
      responseStyle: 'concise',
      currentSectionId: currentSectionId === 'overview' ? undefined : currentSectionId,
      clientSections: clientSectionsPayload,
      userId: user?.id,
      userName: user?.displayName || user?.username,
    });

    try {
      let res: Response | null = null;
      try {
        res = await fetch('/api/gemini/flow-chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: postBody,
        });
        if (!res.ok) {
          // Quick retry after 600ms in case of cold-start or temporary network glitch
          await new Promise((r) => setTimeout(r, 600));
          res = await fetch('/api/gemini/flow-chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: postBody,
          });
        }
      } catch {
        // Network retry on connection drop
        await new Promise((r) => setTimeout(r, 600));
        res = await fetch('/api/gemini/flow-chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: postBody,
        });
      }

      let data: any = null;
      if (res && res.ok) {
        try {
          data = await res.json();
        } catch {
          // ignore
        }
      }

      const elapsedSec = `${((Date.now() - requestStartTime) / 1000).toFixed(1)}s`;
      let answerText = data?.answer;
      let modelLabel = data?.modelLabel || 'SolEn AI';
      let latencyDisplay = data?.latencyDisplay || elapsedSec;
      let source: 'gemini' | 'fallback' = data?.source === 'fallback' ? 'fallback' : 'gemini';
      let model = data?.model || selectedModel;

      if (!answerText) {
        // Intelligent semantic fallback from SolEn Knowledge Engine using live section data & history
        const fallback = generateLocalFallbackAnswer(query, flowMode, clientSectionsPayload, historyPayload);
        answerText = fallback.answer;
        modelLabel = 'SolEn AI';
        source = 'fallback';
        latencyDisplay = elapsedSec;
      }

      const citations = data?.citations?.length
        ? data.citations
        : extractNodeCitations(answerText, flowMode, clientSectionsPayload);

      const botMsgId = `bot-${Date.now()}`;
      const botMsg: ChatMessage = {
        id: botMsgId,
        role: 'assistant',
        content: answerText,
        timestamp: new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }),
        source,
        model,
        modelLabel,
        latencyDisplay,
        citations,
        actions: data?.actions,
      };

      setMessages((prev) => [...prev, botMsg]);
    } catch {
      const elapsedSec = `${((Date.now() - requestStartTime) / 1000).toFixed(1)}s`;
      const fallback = generateLocalFallbackAnswer(query, flowMode, clientSectionsPayload, historyPayload);
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          role: 'assistant',
          content: fallback.answer,
          timestamp: new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }),
          source: 'fallback',
          model: selectedModel,
          modelLabel: 'SolEn AI',
          latencyDisplay: elapsedSec,
          citations: fallback.citations,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleClearHistory = () => {
    setMessages([createWelcomeMessage()]);
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setIsCopiedId(id);
    setTimeout(() => setIsCopiedId(null), 2000);
  };

  const handleBookmark = (id: string) => {
    setIsBookmarkedId(id);
    setTimeout(() => setIsBookmarkedId(null), 2000);
  };

  // Render markdown bold, bullet lines, code blocks, and interactive citations inside text
  const renderFormattedText = (text: string) => {
    const lines = text.split('\n');
    return lines.map((line, idx) => {
      // Markdown header ###
      if (line.startsWith('### ')) {
        return (
          <h4 key={idx} className="font-bold text-sm text-amber-300 mt-3 mb-1">
            {line.replace('### ', '')}
          </h4>
        );
      }
      if (line.startsWith('## ')) {
        return (
          <h3 key={idx} className="font-black text-sm text-amber-200 mt-3 mb-1.5 border-b border-slate-700/60 pb-1">
            {line.replace('## ', '')}
          </h3>
        );
      }

      // Parse markdown bold **text**, inline code `code`, and node citations [S0X-YY]
      const parts = line.split(/(\*\*.*?\*\*|`.*?`|\[[A-Za-z0-9_.\-\s]+\])/g);

      const isListItem = line.trim().startsWith('- ') || line.trim().startsWith('* ');
      const isNumbered = /^\d+\.\s/.test(line.trim());

      return (
        <div
          key={idx}
          className={`${
            isListItem ? 'pl-3.5 my-1 relative before:content-["•"] before:absolute before:left-1 before:text-amber-400' : isNumbered ? 'pl-2 my-1' : 'my-1 min-h-[1.2rem]'
          }`}
        >
          {parts.map((part, pIdx) => {
            if (part.startsWith('**') && part.endsWith('**')) {
              return (
                <strong key={pIdx} className="font-bold text-white text-[12.5px]">
                  {part.slice(2, -2)}
                </strong>
              );
            }

            if (part.startsWith('`') && part.endsWith('`')) {
              return (
                <code
                  key={pIdx}
                  className="px-1.5 py-0.5 mx-0.5 text-[11px] font-mono rounded bg-slate-800 text-amber-300 border border-slate-700/80"
                >
                  {part.slice(1, -1)}
                </code>
              );
            }

            // Check if this part is a node citation e.g. [S01-01] or [S02-04]
            if (part.startsWith('[') && part.endsWith(']')) {
              const resolved = resolveNodeReference(part, flowMode);
              if (resolved) {
                return (
                  <button
                    key={pIdx}
                    type="button"
                    onClick={() => onNavigateToNode(resolved.sectionId, resolved.nodeId)}
                    className="inline-flex items-center gap-1 mx-1 px-1.5 py-0.5 text-[11px] font-mono font-bold rounded-md bg-amber-500/20 hover:bg-amber-400 text-amber-200 hover:text-slate-950 border border-amber-400/40 hover:border-amber-400 transition-all cursor-pointer align-baseline shadow-xs"
                    title={`คลิกเพื่อเปิดดู [${resolved.code}] ${resolved.title} บนแผนผัง`}
                  >
                    <span>{part}</span>
                    <ArrowUpRight className="w-2.5 h-2.5 shrink-0" />
                  </button>
                );
              }
            }

            return <span key={pIdx}>{part}</span>;
          })}
        </div>
      );
    });
  };

  if (!isOpen) return null;

  return (
    <>
      <div
        id="flow-chatbot-panel"
      className={`fixed z-50 transition-all duration-300 flex flex-col overflow-hidden bg-[#131314] text-slate-100 border border-slate-800 shadow-2xl ${
        layoutMode === 'sidebar'
          ? 'top-0 right-0 h-screen w-full sm:w-[480px] md:w-[520px] border-l border-slate-800 shadow-2xl'
          : 'bottom-4 right-4 sm:bottom-6 sm:right-6 w-[94vw] sm:w-[500px] h-[640px] max-h-[88vh] rounded-3xl border border-slate-700/80'
      }`}
    >
      {/* Top SolEn AI Header */}
      <div className="px-3.5 py-2.5 bg-[#1e1f20] border-b border-slate-800/80 flex items-center justify-between gap-2 shrink-0 select-none">
        {/* Left: Logo & Title (never shrink, never wrap) */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-gradient-to-tr from-amber-500 via-amber-400 to-amber-200 flex items-center justify-center text-slate-950 shadow-md shrink-0">
            <Sparkles className="w-4 h-4 fill-slate-950" />
          </div>
          <div className="shrink-0 flex items-center gap-1.5">
            <h3 className="text-sm font-black text-white whitespace-nowrap tracking-wide">
              SolEn AI
            </h3>
          </div>
        </div>

        {/* Header Right Actions */}
        <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 shrink justify-end">
          {/* Mode Switcher */}
          {onSwitchFlowMode && (
            <button
              type="button"
              onClick={() => onSwitchFlowMode(flowMode === 'residential' ? 'cni' : 'residential')}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-semibold border border-slate-700 transition-colors cursor-pointer shrink-0"
              title="สลับโหมดคำถามระหว่าง C&I และ Residential"
            >
              {flowMode === 'residential' ? (
                <>
                  <Home className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="whitespace-nowrap">Residential</span>
                </>
              ) : (
                <>
                  <Building2 className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                  <span className="whitespace-nowrap">C&I</span>
                </>
              )}
            </button>
          )}

          {/* Live Sync Status Badge */}
          <div className="hidden xs:flex items-center gap-1.5 px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-[10px] font-semibold select-none shrink-0" title="ผังงานบนหน้าจอเชื่อมต่อแบบเรียลไทม์กับ AI ตลอดเวลา">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <span className="whitespace-nowrap">Live Sync</span>
          </div>

          {/* Model Selector */}
          <select
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            className="px-2 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-colors cursor-pointer outline-none max-w-[125px] sm:max-w-[145px] truncate shrink"
            title="เลือก Model AI สำหรับการประมวลผล"
          >
            <option value="gemini-3.8-flash">Gemini 3.8 Flash</option>
            <option value="gemini-3.1-flash-lite">Gemini 3.1 Lite (เร็ว)</option>
            <option value="gemini-flash-latest">Gemini Flash</option>
          </select>

          {/* New Chat */}
          <button
            type="button"
            onClick={handleClearHistory}
            className="p-1 sm:p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shrink-0"
            title="เริ่มบทสนทนาใหม่ (+ New Chat)"
          >
            <RotateCcw className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>

          {/* Layout Switcher (Sidebar vs Floating) */}
          <button
            type="button"
            onClick={() => setLayoutMode((prev) => (prev === 'sidebar' ? 'floating' : 'sidebar'))}
            className="hidden sm:flex p-1 sm:p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shrink-0"
            title={layoutMode === 'sidebar' ? 'เปลี่ยนเป็นหน้าต่างลอย' : 'ตรึงชิดขวา (Sidebar)'}
          >
            {layoutMode === 'sidebar' ? (
              <PanelRightClose className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            ) : (
              <PanelRightOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            )}
          </button>

          {/* Close */}
          <button
            type="button"
            onClick={() => {
              setMessages([createWelcomeMessage()]);
              setInputQuery('');
              setAttachedImages([]);
              if (onClose) {
                onClose();
              } else {
                onToggle();
              }
            }}
            className="p-1 sm:p-1.5 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shrink-0"
            title="ปิดหน้าต่างแชท"
          >
            <X className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5 text-xs select-text custom-scrollbar bg-[#131314]">
        {messages.map((msg) => {
          const isUser = msg.role === 'user';

          return (
            <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} group`}>
              {/* Assistant Header Info */}
              {!isUser && (
                <div className="flex items-center gap-2 mb-1.5 px-1 select-none flex-wrap">
                  <span className="font-bold text-white text-xs flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    <span>{msg.modelLabel || 'SolEn AI'}</span>
                  </span>
                  {msg.model && (
                    <span className="px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20 text-[10px] font-mono font-medium">
                      {msg.model}
                    </span>
                  )}
                  {msg.latencyDisplay && (
                    <>
                      <span className="text-slate-600">•</span>
                      <span className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-500" />
                        <span>Ran for {msg.latencyDisplay}</span>
                      </span>
                    </>
                  )}
                </div>
              )}

                  {/* Message Bubble Content */}
                  <div
                    className={`relative text-xs leading-relaxed ${
                      isUser
                        ? 'max-w-[85%] rounded-2xl px-4 py-2.5 bg-[#282a2c] text-white border border-slate-700/60 font-normal shadow-sm'
                        : 'w-full max-w-[96%] rounded-2xl px-4 py-3 bg-[#1e1f20]/90 text-slate-200 border border-slate-800'
                    }`}
                  >
                    {/* Attached Images with Click-to-Zoom */}
                    {(() => {
                      const allImgs = (msg.images && msg.images.length > 0) ? msg.images : (msg.image ? [msg.image] : []);
                      if (allImgs.length === 0) return null;
                      return (
                        <div className="mb-2.5 flex flex-wrap gap-2">
                          {allImgs.map((imgSrc, imgIdx) => (
                            <div
                              key={imgIdx}
                              onClick={() => setSelectedViewerImage({ url: imgSrc, title: `รูปภาพวิเคราะห์ ${allImgs.length > 1 ? `(${imgIdx + 1}/${allImgs.length})` : ''}` })}
                              className="group/img relative cursor-pointer rounded-xl overflow-hidden border border-slate-700/80 bg-slate-950/90 shadow-md hover:border-amber-400 hover:ring-2 hover:ring-amber-400/30 transition-all max-w-[280px]"
                              title="คลิกเพื่อเปิดดูภาพขนาดเต็ม (Zoom in/out)"
                            >
                              <img
                                src={imgSrc}
                                alt={`รูปภาพวิเคราะห์ ${imgIdx + 1}`}
                                className="w-full max-h-56 object-contain rounded-xl transition-transform duration-200 group-hover/img:scale-[1.03]"
                              />
                              {/* Hover overlay hint */}
                              <div className="absolute inset-0 bg-slate-950/60 opacity-0 group-hover/img:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1.5 text-white p-2 text-center backdrop-blur-[1px]">
                                <div className="p-1.5 rounded-full bg-amber-500 text-slate-950 shadow-md">
                                  <Maximize2 className="w-3.5 h-3.5" />
                                </div>
                                <span className="text-[11px] font-semibold text-amber-300">คลิกเพื่อดูภาพขนาดเต็ม</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                    {isUser ? msg.content : renderFormattedText(msg.content)}
                  </div>

                  {/* AI Studio Action Row Footer on Assistant Messages */}
                  {!isUser && (
                    <div className="flex items-center gap-3 mt-1.5 px-2 text-slate-500 text-[11px] select-none">
                      <button
                        type="button"
                        onClick={() => handleCopy(msg.id, msg.content)}
                        className="hover:text-slate-300 flex items-center gap-1 transition-colors cursor-pointer"
                        title="คัดลอกคำตอบ"
                      >
                        {isCopiedId === msg.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span className="text-emerald-400">คัดลอกแล้ว</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>คัดลอก</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleBookmark(msg.id)}
                        className="hover:text-slate-300 flex items-center gap-1 transition-colors cursor-pointer"
                        title="บุ๊กมาร์กคำตอบนี้"
                      >
                        {isBookmarkedId === msg.id ? (
                          <>
                            <Check className="w-3 h-3 text-amber-400" />
                            <span className="text-amber-400">บันทึกแล้ว</span>
                          </>
                        ) : (
                          <>
                            <Bookmark className="w-3 h-3" />
                            <span>บันทึก</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const lastUser = [...messages].reverse().find((m) => m.role === 'user');
                          if (lastUser) handleSendMessage(lastUser.content);
                        }}
                        className="hover:text-slate-300 flex items-center gap-1 transition-colors cursor-pointer"
                        title="ลองประมวลผลคำตอบใหม่อีกครั้ง"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>สร้างใหม่</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}

            {/* Loading Typing Indicator (AI Studio Style) */}
            {isLoading && (
              <div className="flex flex-col items-start space-y-2 select-none">
                <div className="flex items-center gap-2 px-1">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400 animate-spin" />
                  <span className="font-bold text-white text-xs">Gemini กำลังค้นหาข้อมูล SOP...</span>
                </div>
                <div className="bg-[#1e1f20] border border-slate-800 rounded-2xl px-4 py-3 flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-amber-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                  <div className="w-2 h-2 rounded-full bg-amber-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                  <div className="w-2 h-2 rounded-full bg-amber-400 animate-bounce" style={{ animationDelay: '300ms' }} />
                  <span className="text-xs text-slate-400 ml-2">สืบค้นกระบวนการและวิเคราะห์รหัส Node...</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Quick Suggestions Drawer */}
          {showSuggestions && (
            <div className="p-3 bg-[#1e1f20] border-t border-slate-800 shrink-0 space-y-1.5 animate-in fade-in slide-in-from-bottom-2 duration-150">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 mb-1">
                <span>คำถามแนะนำเกี่ยวกับ SolEn Master Process:</span>
                <button
                  type="button"
                  onClick={() => setShowSuggestions(false)}
                  className="hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex flex-col gap-1.5 max-h-36 overflow-y-auto custom-scrollbar">
                {SUGGESTED_PROMPTS.map((prompt, pIdx) => (
                  <button
                    key={pIdx}
                    type="button"
                    onClick={() => {
                      handleSendMessage(prompt);
                    }}
                    className="text-left px-3 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/90 text-slate-200 hover:text-white text-xs transition-colors border border-slate-700/50 cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* SolEn AI Bottom Prompt Box */}
          <div className="p-3.5 bg-[#131314] border-t border-slate-800 shrink-0">
            <div className="relative rounded-2xl bg-[#1e1f20] border border-slate-700/80 focus-within:border-amber-400 focus-within:ring-1 focus-within:ring-amber-400/40 transition-all p-2.5">
              {/* Attached Images Preview Row */}
              {attachedImages.length > 0 && (
                <div className="flex gap-2 mb-2 overflow-x-auto pb-1 custom-scrollbar animate-in fade-in slide-in-from-bottom-1 duration-150">
                  {attachedImages.map((img, idx) => (
                    <div key={idx} className="relative p-1 rounded-xl bg-slate-900/90 border border-amber-500/30 shrink-0">
                      <img
                        src={img.previewUrl}
                        alt="Preview"
                        onClick={() => setSelectedViewerImage({ url: img.previewUrl, title: img.name || `ภาพตัวอย่างที่แนบ (${idx + 1})` })}
                        className="w-12 h-12 object-cover rounded-lg border border-amber-500/40 bg-slate-950 cursor-pointer hover:opacity-85 hover:ring-1 hover:ring-amber-400 transition-all"
                        title="คลิกเพื่อเปิดดูภาพขนาดเต็ม (Zoom)"
                      />
                      <button
                        type="button"
                        onClick={() => setAttachedImages(prev => prev.filter((_, i) => i !== idx))}
                        className="absolute -top-1.5 -right-1.5 p-0.5 bg-slate-800 hover:bg-rose-900 text-slate-300 hover:text-white rounded-full border border-slate-700 transition-colors cursor-pointer"
                        title="ลบรูปภาพนี้"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Textarea with paste support for screenshots */}
              <textarea
                ref={textareaRef}
                value={inputQuery}
                disabled={isLoading}
                rows={1}
                onChange={(e) => setInputQuery(e.target.value)}
                onPaste={handlePaste}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage();
                  }
                }}
                placeholder={
                  attachedImages.length > 0
                    ? 'พิมพ์คำถามเกี่ยวกับภาพเหล่านี้ หรือกดส่งเพื่อให้ SolEn AI วิเคราะห์ได้เลย...'
                    : 'ถามเกี่ยวกับขั้นตอน SOP, รหัส Node, SLA หรือกดแนบรูปเพื่อวิเคราะห์...'
                }
                style={{
                  resize: 'none',
                  overflow: 'hidden',
                  scrollbarWidth: 'none',
                  msOverflowStyle: 'none',
                }}
                className="w-full bg-transparent text-xs text-white placeholder:text-slate-500 focus:outline-none resize-none overflow-hidden max-h-32 leading-relaxed px-1 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden [&::-webkit-scrollbar-button]:hidden [&::-webkit-resizer]:hidden"
              />

              {/* Hidden File Input for Image Analysis */}
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*"
                onChange={handleImageFileChange}
                className="hidden"
              />

              {/* Bottom Toolbar inside the box */}
              <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-slate-800/60 select-none">
                {/* Left: Quick Prompts (+) & Image Analysis Attachment */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowSuggestions((prev) => !prev)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                    title="ตัวอย่างคำถามแนะนำ (+)"
                  >
                    <Plus className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                      attachedImages.length > 0
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800 border border-slate-700/60'
                    }`}
                    title="แนบรูปภาพเพื่อวิเคราะห์ (ผังงาน, รูปหน้างาน Site Survey, SLD, เนมเพลท Inverter, บิลไฟ)"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-amber-400" />
                    <span className="text-[11px]">วิเคราะห์รูปภาพ</span>
                  </button>
                </div>

                {/* Right: Circular Send Button */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSendMessage()}
                    disabled={(!inputQuery.trim() && attachedImages.length === 0) || isLoading}
                    className="w-7 h-7 rounded-full bg-white hover:bg-slate-200 disabled:bg-slate-700 disabled:text-slate-500 text-slate-950 flex items-center justify-center transition-all cursor-pointer shadow-md disabled:cursor-not-allowed shrink-0"
                    title="ส่งคำถาม / วิเคราะห์ (Enter)"
                  >
                    <Send className="w-3.5 h-3.5 fill-slate-950" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Lightbox / High-Resolution Image Viewer Modal */}
        {selectedViewerImage && (
          <div
            id="image-viewer-lightbox"
            className="fixed inset-0 z-[9999] bg-black/92 backdrop-blur-md flex flex-col select-none animate-in fade-in duration-200"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setSelectedViewerImage(null);
              }
            }}
          >
            {/* Header Bar */}
            <div className="flex items-center justify-between px-4 py-3 bg-slate-950/90 border-b border-slate-800 text-white shrink-0 z-10">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-1.5 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/30">
                  <ImageIcon className="w-4 h-4" />
                </div>
                <div className="truncate">
                  <h3 className="text-xs sm:text-sm font-bold text-slate-100 truncate">
                    {selectedViewerImage.title || 'ดูรูปภาพสำหรับวิเคราะห์'}
                  </h3>
                  <p className="text-[10px] text-slate-400">
                    ซูม: {Math.round(zoomScale * 100)}% • ดับเบิ้ลคลิกเพื่อสลับ 100% / 200%
                  </p>
                </div>
              </div>

              {/* Viewer Controls */}
              <div className="flex items-center gap-1.5 sm:gap-2">
                {/* Zoom Out */}
                <button
                  type="button"
                  onClick={() => setZoomScale((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                  className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700 text-xs flex items-center gap-1 transition-colors cursor-pointer"
                  title="ย่อขนาด (-)"
                >
                  <ZoomOut className="w-4 h-4" />
                  <span className="hidden sm:inline">ย่อ</span>
                </button>

                {/* Reset Zoom */}
                <button
                  type="button"
                  onClick={() => setZoomScale(1)}
                  className="px-2 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-amber-300 border border-slate-700 text-xs font-mono font-medium transition-colors cursor-pointer"
                  title="รีเซ็ตขนาด 100%"
                >
                  {Math.round(zoomScale * 100)}%
                </button>

                {/* Zoom In */}
                <button
                  type="button"
                  onClick={() => setZoomScale((z) => Math.min(4, Number((z + 0.25).toFixed(2))))}
                  className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700 text-xs flex items-center gap-1 transition-colors cursor-pointer"
                  title="ขยายขนาด (+)"
                >
                  <ZoomIn className="w-4 h-4" />
                  <span className="hidden sm:inline">ขยาย</span>
                </button>

                <div className="h-4 w-px bg-slate-800 mx-1 hidden sm:block" />

                {/* Download / Save */}
                <a
                  href={selectedViewerImage.url}
                  download={selectedViewerImage.title ? `${selectedViewerImage.title}.png` : 'solen-analysis-image.png'}
                  className="p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700 text-xs flex items-center gap-1 transition-colors cursor-pointer"
                  title="ดาวน์โหลดรูปภาพ"
                >
                  <Download className="w-4 h-4 text-amber-400" />
                  <span className="hidden sm:inline">ดาวน์โหลด</span>
                </a>

                {/* Open in new window / tab */}
                <button
                  type="button"
                  onClick={() => {
                    const w = window.open('');
                    if (w) {
                      w.document.write(`<title>SolEn Process Image</title><body style="margin:0;background:#111;display:flex;align-items:center;justify-content:center;height:100vh;"><img src="${selectedViewerImage.url}" style="max-width:100%;max-height:100%;object-fit:contain;" /></body>`);
                    }
                  }}
                  className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-700 transition-colors cursor-pointer"
                  title="เปิดในแท็บใหม่"
                >
                  <ExternalLink className="w-4 h-4" />
                </button>

                {/* Close Button */}
                <button
                  type="button"
                  onClick={() => setSelectedViewerImage(null)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-900/80 text-slate-300 hover:text-white border border-slate-700 hover:border-rose-700 transition-colors ml-1 cursor-pointer"
                  title="ปิด (Esc)"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Main Viewport Container */}
            <div
              className="flex-1 overflow-auto p-4 sm:p-8 flex items-center justify-center cursor-zoom-out custom-scrollbar"
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  setSelectedViewerImage(null);
                }
              }}
            >
              <div
                className="relative transition-transform duration-150 ease-out flex items-center justify-center max-w-full max-h-full"
                style={{
                  transform: `scale(${zoomScale})`,
                  transformOrigin: 'center center',
                }}
                onDoubleClick={() => setZoomScale((prev) => (prev > 1.2 ? 1 : 2))}
              >
                <img
                  src={selectedViewerImage.url}
                  alt={selectedViewerImage.title || 'รูปภาพสำหรับวิเคราะห์'}
                  className="max-w-[92vw] max-h-[82vh] object-contain rounded-xl shadow-2xl border border-slate-800/80 cursor-default select-none pointer-events-auto"
                  draggable={false}
                />
              </div>
            </div>

            {/* Bottom helper footnote */}
            <div className="py-2 px-4 bg-slate-950/80 border-t border-slate-800/80 text-center text-[11px] text-slate-400 shrink-0">
              <span>ดับเบิ้ลคลิกที่ภาพเพื่อขยาย 200% • คลิกปุ่ม ย่อ/ขยาย ด้านบน • กด <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[10px]">Esc</kbd> หรือคลิกนอกภาพเพื่อปิด</span>
            </div>
          </div>
        )}
      </>
    );
  };
