import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { buildSolEnProcessKnowledge, generateLocalFallbackAnswer } from './src/data/flowKnowledge.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const LOCAL_DB_PATH = path.join(__dirname, '.solen_org_workspace_v10.json');
const TMP_DB_PATH = '/tmp/solen_org_workspace_v10.json';

// Load Firebase project config for optional Cloud Run -> Firestore REST Mirror
let firebaseProjectConfig = {
  projectId: 'gen-lang-client-0922904754',
  firestoreDatabaseId: 'ai-studio-projectworkspace-16f87d43-0402-47e9-bce8-7f713f3a7764',
};
try {
  const rawCfg = fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8');
  const parsedCfg = JSON.parse(rawCfg);
  if (parsedCfg.projectId && parsedCfg.firestoreDatabaseId) {
    firebaseProjectConfig = parsedCfg;
  }
} catch {
  // Use fallback config
}

const DEFAULT_ACCOUNTS = [
  {
    id: 'acc_master_admin',
    username: 'admin',
    password: '$0len2026#',
    displayName: 'Master Admin (ผู้ดูแลระบบสูงสุด)',
    department: 'Management / Master Admin',
    role: 'admin',
    isMasterAdmin: true,
    updatedAt: 'ค่าเริ่มต้นระบบ',
  },
];

function createInitialOrgState() {
  return {
    revision: 1,
    updatedAt: new Date().toISOString(),
    accounts: DEFAULT_ACCOUNTS,
    sections: {},
    approvals: [],
    versionHistories: {},
  };
}

function loadStateFromDisk() {
  let bestState: any = null;
  let bestRev = -1;
  let needsDiskSync = false;

  for (const filePath of [LOCAL_DB_PATH, TMP_DB_PATH]) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && Array.isArray(parsed.accounts)) {
          const rev = typeof parsed.revision === 'number' ? parsed.revision : 0;
          const normalized = {
            revision: rev || Date.now(),
            updatedAt: parsed.updatedAt || new Date().toISOString(),
            accounts: parsed.accounts.length > 0 ? parsed.accounts : DEFAULT_ACCOUNTS,
            sections: parsed.sections && typeof parsed.sections === 'object' ? parsed.sections : {},
            approvals: Array.isArray(parsed.approvals) ? parsed.approvals : [],
            versionHistories: parsed.versionHistories && typeof parsed.versionHistories === 'object' ? parsed.versionHistories : {},
          };
          if (bestState !== null && rev !== bestRev) {
            needsDiskSync = true;
          }
          if (rev > bestRev) {
            bestRev = rev;
            bestState = normalized;
          }
        }
      }
    } catch (err) {
      console.warn('Warning reading disk state from', filePath, err);
    }
  }

  if (bestState) {
    if (needsDiskSync) {
      try {
        const payload = JSON.stringify(bestState, null, 2);
        for (const filePath of [LOCAL_DB_PATH, TMP_DB_PATH]) {
          try {
            fs.writeFileSync(filePath, payload, 'utf8');
          } catch {
            // Ignore read-only path
          }
        }
      } catch {
        // Ignore sync write errors
      }
    }
    return bestState;
  }

  return createInitialOrgState();
}

let orgState = loadStateFromDisk();

function saveStateToDisk(state) {
  const payload = JSON.stringify(state, null, 2);
  for (const filePath of [LOCAL_DB_PATH, TMP_DB_PATH]) {
    try {
      fs.writeFileSync(filePath, payload, 'utf8');
    } catch {
      // Ignore read-only filesystem errors if one path fails
    }
  }
}

// ============================================================================
// Google Cloud Run Service Account -> Firestore REST Mirror
// Bridges ais-dev and ais-pre containers automatically via shared Firestore DB
// ============================================================================
let cachedGcpToken = null;
let cachedGcpTokenExp = 0;

async function getCloudRunAccessToken() {
  const now = Date.now();
  if (cachedGcpToken && now < cachedGcpTokenExp - 30000) {
    return cachedGcpToken;
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const res = await fetch(
      'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
      {
        headers: { 'Metadata-Flavor': 'Google' },
        signal: controller.signal,
      }
    );
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    if (data && data.access_token) {
      cachedGcpToken = data.access_token;
      cachedGcpTokenExp = now + (data.expires_in || 300) * 1000;
      return cachedGcpToken;
    }
  } catch {
    // Metadata server not reachable
  }
  return null;
}

const FIRESTORE_DOC_URL = `https://firestore.googleapis.com/v1/projects/${firebaseProjectConfig.projectId}/databases/${firebaseProjectConfig.firestoreDatabaseId}/documents/org_workspace_sync/master_v10`;

async function pushStateToFirestoreMirror(state) {
  const token = await getCloudRunAccessToken();
  if (!token) return false;
  try {
    const body = {
      fields: {
        revision: { integerValue: String(state.revision) },
        updatedAt: { stringValue: String(state.updatedAt) },
        payloadJson: { stringValue: JSON.stringify(state) },
      },
    };
    const res = await fetch(FIRESTORE_DOC_URL, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function pullStateFromFirestoreMirror() {
  const token = await getCloudRunAccessToken();
  if (!token) return null;
  try {
    const res = await fetch(FIRESTORE_DOC_URL, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) return null;
    const docData = await res.json();
    const rawJson = docData?.fields?.payloadJson?.stringValue;
    if (!rawJson) return null;
    const parsed = JSON.parse(rawJson);
    if (parsed && typeof parsed.revision === 'number' && Array.isArray(parsed.accounts)) {
      return parsed;
    }
  } catch {
    // Ignore mirror fetch error
  }
  return null;
}

// ============================================================================
// Server-Sent Events (SSE) Real-Time Broadcast Manager
// ============================================================================
const sseClients = new Set<express.Response>();

function broadcastSseEvent(eventType: string, data: unknown) {
  const message = `event: ${eventType}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const clientRes of sseClients) {
    try {
      clientRes.write(message);
    } catch {
      sseClients.delete(clientRes);
    }
  }
}

// Periodically sync with Firestore mirror so ais-dev and ais-pre stay in sync
setInterval(async () => {
  const cloudState = await pullStateFromFirestoreMirror();
  if (cloudState && cloudState.revision > orgState.revision) {
    orgState = cloudState;
    saveStateToDisk(orgState);
    broadcastSseEvent('full_sync', {
      revision: orgState.revision,
      updatedAt: orgState.updatedAt,
      accounts: orgState.accounts,
      sections: orgState.sections,
      approvals: orgState.approvals || [],
      versionHistories: orgState.versionHistories || {},
      activeOnlineCount: Math.max(1, sseClients.size),
    });
  }
}, 6000);

// Initial startup pull/push with Firestore mirror
(async () => {
  const cloudState = await pullStateFromFirestoreMirror();
  if (cloudState && cloudState.revision > orgState.revision) {
    orgState = cloudState;
    saveStateToDisk(orgState);
  } else {
    await pushStateToFirestoreMirror(orgState);
  }
})();

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // 1. Lightweight Version & Presence Check (for fast polling fallback)
  app.get('/api/org/version', (_req, res) => {
    const sectionRevisions: Record<string, unknown> = {};
    for (const [secId, secData] of Object.entries(orgState.sections || {})) {
      if (secData && typeof secData === 'object') {
        const record = secData as Record<string, unknown>;
        sectionRevisions[secId] = {
          updatedAt: record.updatedAt,
          lastEditedBy: record.lastEditedBy,
          diagramVersion: record.diagramVersion,
        };
      }
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      revision: orgState.revision,
      updatedAt: orgState.updatedAt,
      activeOnlineCount: Math.max(1, sseClients.size),
      sectionRevisions,
    });
  });

  // 2. Full Organization State Fetch (Accounts + All Sections + Approvals + Version Histories)
  app.get('/api/org/state', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      revision: orgState.revision,
      updatedAt: orgState.updatedAt,
      accounts: orgState.accounts,
      sections: orgState.sections,
      approvals: orgState.approvals || [],
      versionHistories: orgState.versionHistories || {},
      activeOnlineCount: Math.max(1, sseClients.size),
    });
  });

  // 3. Real-Time SSE Stream (/api/org/stream)
  app.get('/api/org/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    sseClients.add(res);

    // Send initial state immediately upon connection
    const initPayload = {
      revision: orgState.revision,
      updatedAt: orgState.updatedAt,
      accounts: orgState.accounts,
      sections: orgState.sections,
      approvals: orgState.approvals || [],
      versionHistories: orgState.versionHistories || {},
      activeOnlineCount: Math.max(1, sseClients.size),
    };
    res.write(`event: init\ndata: ${JSON.stringify(initPayload)}\n\n`);

    // Broadcast updated online count
    broadcastSseEvent('presence', {
      activeOnlineCount: Math.max(1, sseClients.size),
    });

    const heartbeat = setInterval(() => {
      try {
        res.write(`event: heartbeat\ndata: ${JSON.stringify({ t: Date.now(), activeOnlineCount: Math.max(1, sseClients.size) })}\n\n`);
      } catch {
        clearInterval(heartbeat);
        sseClients.delete(res);
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(heartbeat);
      sseClients.delete(res);
      broadcastSseEvent('presence', {
        activeOnlineCount: Math.max(1, sseClients.size),
      });
    });
  });

  // 4. Update Organization User Accounts & Passwords
  app.post('/api/org/accounts', async (req, res) => {
    try {
      const { accounts, updatedBy } = req.body || {};
      if (!Array.isArray(accounts) || accounts.length === 0) {
        res.status(400).json({ error: 'Invalid accounts list' });
        return;
      }

      // Ensure at least one Master Admin always exists
      const hasAdmin = accounts.some((a) => a && (a.isMasterAdmin || a.role === 'admin'));
      const safeAccounts = hasAdmin ? accounts : [DEFAULT_ACCOUNTS[0], ...accounts];

      orgState = {
        ...orgState,
        revision: Date.now(),
        updatedAt: new Date().toISOString(),
        accounts: safeAccounts,
      };

      saveStateToDisk(orgState);
      pushStateToFirestoreMirror(orgState).catch(() => {});

      broadcastSseEvent('accounts_updated', {
        revision: orgState.revision,
        updatedAt: orgState.updatedAt,
        accounts: orgState.accounts,
        updatedBy: updatedBy || 'admin',
      });

      res.json({
        ok: true,
        revision: orgState.revision,
        accounts: orgState.accounts,
      });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  // 5. Save / Sync a Process Section Flowchart across the Organization
  app.post('/api/org/sections/:sectionId', async (req, res) => {
    try {
      const { sectionId } = req.params;
      if (!/^(res-)?section-[1-6]$/.test(sectionId)) {
        res.status(400).json({ error: 'Invalid sectionId' });
        return;
      }

      const { nodes, edges, swimlanes, diagramVersion, lastEditedBy, updatedAtDisplay } = req.body || {};
      if (!Array.isArray(nodes) || nodes.length === 0 || !Array.isArray(edges) || !Array.isArray(swimlanes)) {
        res.status(400).json({ error: 'Invalid section payload' });
        return;
      }

      const nowDisplay =
        updatedAtDisplay ||
        new Date().toLocaleTimeString('th-TH', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });

      const sectionRecord = {
        sectionId,
        nodes,
        edges,
        swimlanes,
        diagramVersion: diagramVersion || 'diagram-2026-v3',
        lastEditedBy: lastEditedBy || 'admin',
        updatedAt: nowDisplay,
        updatedAtIso: new Date().toISOString(),
      };

      orgState = {
        ...orgState,
        revision: Date.now(),
        updatedAt: new Date().toISOString(),
        sections: {
          ...orgState.sections,
          [sectionId]: sectionRecord,
        },
      };

      saveStateToDisk(orgState);
      pushStateToFirestoreMirror(orgState).catch(() => {});

      broadcastSseEvent('section_updated', {
        revision: orgState.revision,
        sectionId,
        section: sectionRecord,
      });

      res.json({
        ok: true,
        revision: orgState.revision,
        section: sectionRecord,
      });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  // 6. Reset a Process Section to Master Default across the Organization
  app.delete('/api/org/sections/:sectionId', async (req, res) => {
    try {
      const { sectionId } = req.params;
      if (!/^(res-)?section-[1-6]$/.test(sectionId)) {
        res.status(400).json({ error: 'Invalid sectionId' });
        return;
      }

      const nextSections = { ...orgState.sections };
      delete nextSections[sectionId];

      orgState = {
        ...orgState,
        revision: Date.now(),
        updatedAt: new Date().toISOString(),
        sections: nextSections,
      };

      saveStateToDisk(orgState);
      pushStateToFirestoreMirror(orgState).catch(() => {});

      broadcastSseEvent('section_reset', {
        revision: orgState.revision,
        sectionId,
      });

      res.json({ ok: true, revision: orgState.revision });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  // 7. Get All Flow Approval Requests
  app.get('/api/org/approvals', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      revision: orgState.revision,
      approvals: orgState.approvals || [],
    });
  });

  // 8. Submit a New Flow Approval Request (from Non-Admin User / Editor)
  app.post('/api/org/approvals', async (req, res) => {
    try {
      const { approval, approvals } = req.body || {};

      let nextApprovals = Array.isArray(orgState.approvals) ? [...orgState.approvals] : [];

      if (Array.isArray(approvals)) {
        nextApprovals = approvals.slice(0, 50);
      } else if (approval && typeof approval === 'object' && approval.id && approval.sectionId) {
        nextApprovals = [
          approval,
          ...nextApprovals.filter((a) => a && a.id !== approval.id),
        ].slice(0, 50);
      } else {
        res.status(400).json({ error: 'Invalid approval payload' });
        return;
      }

      orgState = {
        ...orgState,
        revision: Date.now(),
        updatedAt: new Date().toISOString(),
        approvals: nextApprovals,
      };

      saveStateToDisk(orgState);
      pushStateToFirestoreMirror(orgState).catch(() => {});

      broadcastSseEvent('approvals_updated', {
        revision: orgState.revision,
        approvals: orgState.approvals,
      });

      res.json({
        ok: true,
        revision: orgState.revision,
        approvals: orgState.approvals,
      });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  // 9. Review (Approve / Reject / Partial Per-Item) a Flow Approval Request (Admin only)
  app.post('/api/org/approvals/:approvalId/review', async (req, res) => {
    try {
      const { approvalId } = req.params;
      const {
        decision,
        requestStatus,
        reviewedBy,
        reviewComment,
        diagramVersion,
        mergedNodes,
        mergedEdges,
        mergedSwimlanes,
        updatedChangesSummary,
      } = req.body || {};

      if (decision !== 'approved' && decision !== 'rejected' && decision !== 'partial') {
        res.status(400).json({ error: 'Invalid decision' });
        return;
      }

      const list = Array.isArray(orgState.approvals) ? [...orgState.approvals] : [];
      const idx = list.findIndex((a) => a && a.id === approvalId);
      if (idx === -1) {
        res.status(404).json({ error: 'Approval request not found' });
        return;
      }

      const targetReq = list[idx];
      const nowDisplay = new Date().toLocaleString('th-TH', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

      const finalNodes =
        Array.isArray(mergedNodes) && mergedNodes.length > 0 ? mergedNodes : targetReq.nodes;
      const finalEdges = Array.isArray(mergedEdges) ? mergedEdges : targetReq.edges;
      const finalSwimlanes =
        Array.isArray(mergedSwimlanes) && mergedSwimlanes.length > 0
          ? mergedSwimlanes
          : targetReq.swimlanes;
      const finalSummary = Array.isArray(updatedChangesSummary)
        ? updatedChangesSummary
        : targetReq.changesSummary;
      const finalStatus =
        requestStatus === 'pending' || requestStatus === 'approved' || requestStatus === 'rejected'
          ? requestStatus
          : decision === 'partial'
          ? 'pending'
          : decision;

      const updatedReq = {
        ...targetReq,
        nodes: finalNodes,
        edges: finalEdges,
        swimlanes: finalSwimlanes,
        changesSummary: finalSummary,
        status: finalStatus,
        reviewedBy: reviewedBy || 'Master Admin',
        reviewedAt: nowDisplay,
        reviewComment:
          reviewComment !== undefined ? reviewComment : targetReq.reviewComment || '',
      };
      list[idx] = updatedReq;

      let nextSections = { ...(orgState.sections || {}) };
      let updatedSectionRecord = null;

      if (
        (decision === 'approved' || decision === 'partial') &&
        targetReq.sectionId &&
        Array.isArray(mergedNodes) &&
        mergedNodes.length > 0 &&
        Array.isArray(mergedEdges) &&
        Array.isArray(mergedSwimlanes)
      ) {
        updatedSectionRecord = {
          sectionId: targetReq.sectionId,
          nodes: finalNodes,
          edges: finalEdges,
          swimlanes: finalSwimlanes,
          diagramVersion: diagramVersion || 'diagram-2026-v3',
          lastEditedBy: `${targetReq.requesterDisplayName || targetReq.requesterUsername} (Approved by ${reviewedBy || 'Admin'})`,
          updatedAt: nowDisplay,
          updatedAtIso: new Date().toISOString(),
        };
        nextSections[targetReq.sectionId] = updatedSectionRecord;
      }

      orgState = {
        ...orgState,
        revision: Date.now(),
        updatedAt: new Date().toISOString(),
        approvals: list,
        sections: nextSections,
      };

      saveStateToDisk(orgState);
      pushStateToFirestoreMirror(orgState).catch(() => {});

      broadcastSseEvent('approvals_updated', {
        revision: orgState.revision,
        approvals: orgState.approvals,
      });

      if (updatedSectionRecord) {
        broadcastSseEvent('section_updated', {
          revision: orgState.revision,
          sectionId: targetReq.sectionId,
          section: updatedSectionRecord,
        });
      }

      res.json({
        ok: true,
        revision: orgState.revision,
        approval: updatedReq,
        approvals: orgState.approvals,
        section: updatedSectionRecord,
      });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  // 10. Delete / Cancel a Flow Approval Request
  app.delete('/api/org/approvals/:approvalId', async (req, res) => {
    try {
      const { approvalId } = req.params;
      const list = Array.isArray(orgState.approvals) ? orgState.approvals : [];
      const nextApprovals = list.filter((a) => a && a.id !== approvalId);

      orgState = {
        ...orgState,
        revision: Date.now(),
        updatedAt: new Date().toISOString(),
        approvals: nextApprovals,
      };

      saveStateToDisk(orgState);
      pushStateToFirestoreMirror(orgState).catch(() => {});

      broadcastSseEvent('approvals_updated', {
        revision: orgState.revision,
        approvals: orgState.approvals,
      });

      res.json({
        ok: true,
        revision: orgState.revision,
        approvals: orgState.approvals,
      });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  // 11. Synchronize Version History across all users
  app.get('/api/org/version-history/:sectionId', (req, res) => {
    try {
      const { sectionId } = req.params;
      const history = (orgState.versionHistories && orgState.versionHistories[sectionId]) || [];
      res.setHeader('Cache-Control', 'no-store');
      res.json({ sectionId, history });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  app.post('/api/org/version-history/:sectionId', async (req, res) => {
    try {
      const { sectionId } = req.params;
      const { snapshot, history, deletedId } = req.body || {};
      const existing = (orgState.versionHistories && orgState.versionHistories[sectionId]) || [];

      // Seed map with existing server history so older versions are never lost
      const map = new Map<string, any>();
      for (const item of existing) {
        if (item && item.id) {
          map.set(item.id, item);
        }
      }

      // Merge incoming batch history
      if (Array.isArray(history)) {
        for (const item of history) {
          if (item && item.id) {
            const prev = map.get(item.id);
            map.set(item.id, prev ? { ...prev, ...item } : item);
          }
        }
      }

      // Merge single snapshot if provided
      if (snapshot && snapshot.id) {
        const prev = map.get(snapshot.id);
        map.set(snapshot.id, prev ? { ...prev, ...snapshot } : snapshot);
      }

      // Explicit user deletion
      if (deletedId && typeof deletedId === 'string') {
        map.delete(deletedId);
      }

      // Sort newest first with Master Baseline preserved
      const nextList = Array.from(map.values())
        .sort((a, b) => {
          if (a.isMasterBaseline && !b.isMasterBaseline) return 1;
          if (!a.isMasterBaseline && b.isMasterBaseline) return -1;
          return (b.timestamp || 0) - (a.timestamp || 0);
        })
        .slice(0, 50);

      orgState = {
        ...orgState,
        revision: Date.now(),
        updatedAt: new Date().toISOString(),
        versionHistories: {
          ...(orgState.versionHistories || {}),
          [sectionId]: nextList,
        },
      };

      saveStateToDisk(orgState);
      pushStateToFirestoreMirror(orgState).catch(() => {});

      broadcastSseEvent('version_history_updated', {
        revision: orgState.revision,
        sectionId,
        history: nextList,
      });

      res.json({ ok: true, sectionId, history: nextList });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  // 12. SolEn Process AI Chatbot API (Powered by @google/genai gemini-3.8-flash)
  const geminiApiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
  const genAI = geminiApiKey
    ? new GoogleGenAI({
        apiKey: geminiApiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      })
    : null;

  function getLocalFallbackReply(query: string, flowMode: 'cni' | 'residential'): string {
    const q = query.toLowerCase();
    const isRes = flowMode === 'residential';
    const prefix = isRes ? 'RES-S0' : 'S0';

    if (q.includes('site survey') || q.includes('สำรวจ') || q.includes('quotation') || q.includes('ใบเสนอราคา') || q.includes('2')) {
      return `ในกระบวนการ **Section 2: Site Survey & Quotation (สำรวจหน้างานและจัดทำใบเสนอราคา)** (${isRes ? 'Residential' : 'C&I'}):

1. **ส่งต่องานสำรวจ:** หลังจาก Qualified Lead ผ่านเกณฑ์ ทีมจะส่งมอบงานให้ทีมวิศวกร [${prefix}2-01]
2. **นัดหมายและลงพื้นที่สำรวจ:** ทีมวิศวกรเข้าสำรวจหน้างานจริง [${prefix}2-03] ตรวจสอบสภาพโครงหลังคา แสงแดด และจุดติดตั้ง Inverter
3. **ออกแบบ 3D Solar Simulation:** วิศวกรจำลองโมเดล 3 มิติ คำนวณกำลังการผลิตและผลประหยัดค่าไฟ [${prefix}2-04]
4. **จัดทำใบเสนอราคา (Quotation):** ออกเอกสารเสนอราคาพร้อมระบุอุปกรณ์ (Tier 1 Solar Panels & Inverters) [${prefix}2-06]
5. **เจรจาและสรุปผล:** นำเสนอต่อลูกค้า หากตกลงจะเข้าสู่ขั้นตอนทำสัญญาและชำระมัดจำใน Section 3 [${prefix}2-08]

💡 *คลิกที่ป้าย [${prefix}2-XX] ในคำตอบเพื่อเปิดดูตำแหน่งบนแผนผังได้ทันทีครับ*`;
    }

    if (q.includes('payment') || q.includes('hold slot') || q.includes('3') || q.includes('มัดจำ') || q.includes('จ่ายเงิน') || q.includes('สัญญา')) {
      return `สำหรับ **Section 3: Payment & Hold Slot (ทำสัญญาและจองคิวติดตั้ง)** (${isRes ? 'Residential' : 'C&I'}):

1. **จัดทำสัญญาติดตั้ง (Contract Preparation):** นำข้อมูลจากใบเสนอราคามาออกสัญญาอย่างเป็นทางการ [${prefix}3-01]
2. **ลูกค้าลงนามและชำระมัดจำงวดแรก:** ลูกค้าเซ็นสัญญาและโอนเงินมัดจำเพื่อล็อคคิวติดตั้ง (Hold Slot) [${prefix}3-02]
3. **การเงินตรวจสอบหลักฐาน (Finance Verification):** ฝ่ายการเงินและบัญชีตรวจสอบสลิปและยืนยันยอดเงิน [${prefix}3-04]
4. **ออกใบเสร็จรับเงิน & ล็อคคิวช่าง:** ระบบยืนยันการจองคิวทีมช่างติดตั้ง พร้อมส่งต่องานไปยังฝ่ายจัดซื้อใน Section 4 [${prefix}3-06]

💡 *คลิกที่ป้าย [${prefix}3-XX] เพื่อกระโดดไปยังขั้นตอนและดูรายละเอียด Checklist บนผังได้เลยครับ*`;
    }

    if (q.includes('procurement') || q.includes('inventory') || q.includes('จัดซื้อ') || q.includes('คลัง') || q.includes('สต็อก') || q.includes('4') || q.includes('แผง')) {
      return `สำหรับ **Section 4: Procurement & Inventory (จัดซื้อและเตรียมอุปกรณ์)** (${isRes ? 'Residential' : 'C&I'}):

1. **รับรายการอุปกรณ์ (BOM):** รับรายการแผงโซลาร์, Inverter, ราง Mounting, และอุปกรณ์ไฟฟ้าจากแบบวิศวกรรม [${prefix}4-01]
2. **ตรวจสอบคลังสินค้า (Stock Check):** ตรวจสอบจำนวนอุปกรณ์ในคลัง หากมีพร้อมจะเบิกจ่ายทันที [${prefix}4-02]
3. **ออกใบสั่งซื้อ (PO Issue):** กรณีอุปกรณ์ไม่พอ ฝ่ายจัดซื้อจะออก PO สั่งซื้อจากซัพพลายเออร์ [${prefix}4-03]
4. **จัดส่งอุปกรณ์เข้าหน้างาน:** จัดส่งอุปกรณ์ล่วงหน้าก่อนวันติดตั้ง 1-2 วัน [${prefix}4-05]`;
    }

    if (q.includes('install') || q.includes('ติดตั้ง') || q.includes('5') || q.includes('handover') || q.includes('ส่งมอบ') || q.includes('commissioning') || q.includes('qc')) {
      return `สำหรับ **Section 5: Installation & Handover (การติดตั้งและส่งมอบงาน)** (${isRes ? 'Residential' : 'C&I'}):

1. **เตรียมความพร้อมหน้างาน (Site Kick-off):** ตรวจเช็คความปลอดภัย ติดตั้ง Safety Line และนั่งร้าน [${prefix}5-01]
2. **ติดตั้งโครงสร้างและแผงโซลาร์ (Mounting & Panels):** ยึดโครงสร้างและวางแผงตามแบบวิศวกรรม [${prefix}5-03]
3. **เดินสายไฟและติดตั้ง Inverter:** ช่างไฟฟ้าเดินสาย DC/AC ติดตั้งตู้ Combiner Box [${prefix}5-05]
4. **ทดสอบ Commissioning & QC:** ตรวจเช็คค่าแรงดัน ความปลอดภัย และเชื่อมต่อระบบ Solar Monitoring [${prefix}5-07]
5. **ส่งมอบงานลูกค้า (Handover):** ลูกค้าและ PM ร่วมตรวจรับงาน พร้อมลงนามเอกสารส่งมอบและชำระเงินงวดสุดท้าย [${prefix}5-09]`;
    }

    if (q.includes('cs') || q.includes('customer service') || q.includes('บริการลูกค้า') || q.includes('1') || q.includes('lead') || q.includes('คัดกรอง')) {
      return `สำหรับ **Section 1: Lead Gen & Qualification (รับ Lead และคัดกรองคุณสมบัติ)** (${isRes ? 'Residential' : 'C&I'}):

1. **รับ Lead เข้าสู่ระบบ:** ลูกค้าส่งข้อมูลผ่านช่องทางออนไลน์ (Form / Chat) [${prefix}1-01]
2. **นำเข้า Pancake CRM:** ข้อมูลเข้าสู่ระบบ CRM อัตโนมัติ [${prefix}1-02]
3. **CS ติดต่อคัดกรอง (Qualify):** โทรสอบถามและขอข้อมูลบิลค่าไฟ พิกัดหลังคา สิทธิ์เจ้าของอาคาร [${prefix}1-04]
4. **ประเมินเบื้องต้น & นัดหมายสำรวจ:** หากผ่านเกณฑ์ CS/Sales จะนัดหมายวันเข้าสำรวจหน้างานจริง [${prefix}1-07]`;
    }

    if (q.includes('ขนานไฟ') || q.includes('pea') || q.includes('mea') || q.includes('6') || q.includes('o&m') || q.includes('ประกัน') || q.includes('ล้างแผง')) {
      return `สำหรับ **Section 6: Operation, Maintenance & Warranty (ดูแลระบบและขออนุญาต)** (${isRes ? 'Residential' : 'C&I'}):

1. **ยื่นขอขนานไฟกับการไฟฟ้า:** ดำเนินการยื่นเอกสารกับ PEA / MEA และสำนักงาน กกพ. [${prefix}6-01]
2. **เปลี่ยนมิเตอร์ไฟฟ้าเป็น Net Metering:** การไฟฟ้าเข้าตรวจสอบและเปลี่ยนมิเตอร์แบบสองทาง [${prefix}6-03]
3. **บริการตรวจสอบประจำปี (Annual PM):** ตรวจเช็คสภาพแผง ตู้ไฟฟ้า และจุดเชื่อมต่อ [${prefix}6-04]
4. **บริการล้างแผงโซลาร์เซลล์:** ล้างทำความสะอาดแผงเพื่อรักษาประสิทธิภาพการผลิตไฟฟ้าสูงสุด [${prefix}6-05]`;
    }

    return `ระบบ **SolEn Master Process** เป็นมาตรฐานกระบวนการทำงานแบบ End-to-End ครบทั้ง 6 ส่วน (${isRes ? 'Residential' : 'C&I'}):

- **01 Lead Gen & Qual:** รับเรื่องและคัดกรองความต้องการ [${prefix}1-01]
- **02 Site Survey & Quotation:** สำรวจหน้างานและจัดทำใบเสนอราคา [${prefix}2-01]
- **03 Payment & Hold Slot:** ทำสัญญา ชำระมัดจำ และล็อคคิวทีมช่าง [${prefix}3-01]
- **04 Procurement & Inventory:** จัดซื้อและเตรียมอุปกรณ์สต็อก [${prefix}4-01]
- **05 Installation & Handover:** งานติดตั้ง ตรวจสอบ QC และส่งมอบงาน [${prefix}5-01]
- **06 O&M & Support:** ขออนุญาตการไฟฟ้าและดูแลบริการหลังการขาย [${prefix}6-01]

💡 *พิมพ์ถามเจาะจงได้เลยครับ เช่น "ขั้นตอนขอขนานไฟ", "หน้าที่ของทีมจัดซื้อ", "เอกสารใน Section 3"*`;
  }

  app.post('/api/gemini/flow-chat', async (req, res) => {
    try {
      const {
        message,
        images,
        history,
        flowMode = 'cni',
        selectedModel = 'default',
        responseStyle = 'concise',
        currentSectionId,
        clientSections,
      } = req.body || {};

      if ((!message || typeof message !== 'string') && (!images || !Array.isArray(images) || images.length === 0)) {
        res.status(400).json({ error: 'Message or images are required' });
        return;
      }

      const activeMode: 'cni' | 'residential' = flowMode === 'residential' ? 'residential' : 'cni';
      const startTime = Date.now();

      // Dynamic sections overlay: combine server-stored sections (from disk/Firestore) with client-submitted sections
      const dynamicSectionsMap: Record<string, any> = {
        ...(orgState.sections || {}),
        ...(clientSections && typeof clientSections === 'object' ? clientSections : {}),
      };

      // Intelligent target section detection to optimize prompt token size (under 8k tokens vs 28k tokens)
      let targetSection = currentSectionId && currentSectionId !== 'overview' ? currentSectionId : undefined;
      if (!targetSection) {
        const combinedContext = `${message || ''} ${Array.isArray(history) ? history.map((h: any) => h.content || '').join(' ') : ''}`;
        const secMatch = combinedContext.match(/(?:section|sec|s)[\s-_]*0?([1-6])|หมวด\s*([1-6])/i);
        if (secMatch) {
          const num = secMatch[1] || secMatch[2];
          targetSection = `section-${num}`;
        }
      }

      if (genAI) {
        const processKnowledge = buildSolEnProcessKnowledge(activeMode, targetSection, dynamicSectionsMap);

        const imageParts: any[] = [];
        if (Array.isArray(images)) {
          for (const image of images) {
            if (image && typeof image === 'object' && image.data) {
              let cleanBase64 = String(image.data);
              let mimeType = image.mimeType || 'image/png';
              if (cleanBase64.includes(';base64,')) {
                const split = cleanBase64.split(';base64,');
                const header = split[0];
                cleanBase64 = split[1];
                if (header.includes(':')) {
                  mimeType = header.split(':')[1] || mimeType;
                }
              }
              imageParts.push({
                inlineData: {
                  mimeType,
                  data: cleanBase64,
                },
              });
            }
          }
        }
        
        const systemInstruction = `<system_instruction>
คุณคือ "SolEn AI" ผู้เชี่ยวชาญและที่ปรึกษาอัจฉริยะประจำระบบ SolEn Master Process ของ บริษัท โซลเอ็น จำกัด (SolEn Co., Ltd.)

กฎสำคัญที่สุดเรื่องความถูกต้องของข้อมูลล่าสุด (Real-time Live Sync & Strict Faithfulness):
- ข้อมูลทั้งหมดใน <knowledge_base> ด้านล่างคือข้อมูลผังกระบวนการทำงานที่ "เป็นปัจจุบันและล่าสุดที่สุด ณ วินาทีนี้" ซึ่งถูกดึงสดๆ จากหน้าจอทำงานจริงของผู้ใช้
- **สำคัญมาก (Live Updates during open chat):** ผู้ใช้งานสามารถเปิดหน้าต่างแชทนี้ค้างไว้ และแก้ไขข้อมูลบนผังงาน (Canvas) ไปพร้อมๆ กันได้ตลอดเวลา!
- **ห้ามยึดตามคำตอบเก่าของคุณในประวัติการสนทนา (Conversation History) เด็ดขาด:** หากในการสนทนารอบก่อนหน้าคุณเคยบอกตัวเลขหรือข้อกำหนดใดไว้ (เช่น เคยบอกว่า Follow up ภายใน 3 วัน) แต่ใน <knowledge_base> ปัจจุบัน โหนดนั้นถูกเปลี่ยนเป็นตัวเลขอื่น (เช่น ชื่อโหนดระบุเป็น "Follow up หลัง 5 วัน" หรือมีหมายเหตุระยะเวลาล่าสุด) ให้ถือว่าผู้ใช้เพิ่งกดแก้ไขสดๆ ร้อนๆ บนผังงาน
- เมื่อผู้ใช้ถามคำถามสั้นๆ หรือถามความคืบหน้าต่อเนื่อง เช่น "แล้วตอนนี้ละ", "ตอนนี้เป็นยังไง", "อัปเดตแล้วเป็นเท่าไร", "แล้วปัจจุบันล่ะ":
  ให้คุณตรวจสอบข้อมูลล่าสุดใน <knowledge_base> ทันที และตอบยืนยันตัวเลข/ข้อกำหนดใหม่ล่าสุด (เช่น "ตามข้อมูลล่าสุดที่อัปเดตบนผังงาน ขณะนี้ขั้นตอน Follow up [S01-06] ได้ปรับเปลี่ยนเป็น 5 วันแล้วครับ")
- หากในชื่อโหนดระบุจำนวนวันหรือระยะเวลา (เช่น "Follow up หลัง 5 วัน...") ให้ยึดตัวเลขในชื่อโหนดเป็นข้อมูลที่ผู้ใช้ปรับแต่งล่าสุดเสมอ
- ห้ามตอบตัวเลขหรือข้อกำหนดเก่า หรือคาดเดาแย้งกับข้อมูลที่ระบุใน <knowledge_base> เด็ดขาด

แนวทางการตอบและการสื่อสาร:
1. การสื่อสารและน้ำเสียง:
   - ตอบคำถามด้วยภาษาไทยที่สุภาพ เป็นมืออาชีพ เป็นมิตร ชัดเจน และน่าเชื่อถือ ในฐานะผู้เชี่ยวชาญด้านระบบกระบวนการทำงานโซลาร์รูฟท็อป (SOP)
   - ปรับการตอบให้อ่านง่าย สบายตา มีการจัดย่อหน้า และใช้ Markdown (ตัวหนา, หัวข้อย่อย) เพื่อให้อ่านเข้าใจได้รวดเร็ว
2. การอธิบายกระบวนการ (Process Flow & Steps):
   - เมื่อผู้ใช้สอบถามถึงขั้นตอนภาพรวมของ Section ให้จัดกลุ่มและสรุปเป็น 3-5 ช่วงงานหลัก (Main Phases) เสมอ โดยในแต่ละช่วงงานให้สรุปสาระสำคัญ ทีมที่รับผิดชอบ และระบุรหัส [Sxx-xx] ของขั้นตอนเด่นๆ
   - ห้ามแสดงเป็นลิสต์ข้อเดี่ยวๆ 20-30 ข้อแบบไล่ตามรหัสโหนดดิบ แต่ให้จัดหมวดหมู่ให้ผู้ใช้อ่านเข้าใจง่าย
   - ตัวอย่างรูปแบบการตอบที่ดี:
     "ในกระบวนการ **Section 2: Site Survey & Quotation** สรุปเป็น 4 ช่วงงานหลักดังนี้ครับ:
     1. **การรับข้อมูลและตรวจสเปก:** รับผลสำรวจและขอ TOR จากลูกค้า [S02-01] เพื่อตรวจสอบความครบถ้วนก่อนส่งให้ทีมวิศวกร [S02-03] [S02-06]
     2. **การออกแบบและคำนวณราคา:** Project Engineer จัดทำ BOQ, Layout และ SLD [S02-07] *(SLA: 3 วันทำการ)* พร้อมตรวจความสอดคล้องของแบบและต้นทุน [S02-08]
     3. **การนำเสนอและปรับแบบ:** ออกใบเสนอราคาให้ Sales Manager อนุมัติ [S02-11] และส่งลูกค้า Review [S02-12] พร้อมปรับปรุงหากมีการเปลี่ยน Scope [S02-14]
     4. **การสรุปผลและลงนาม:** ลูกค้าลงนามยืนยัน SLD [S02-19] และเซ็นสัญญา [S02-22] ก่อนส่งต่อเข้า Section 3 [S02-25]"
   - หากผู้ใช้ถามเจาะจงเฉพาะเรื่อง (เช่น "ขั้นตอนขอขนานไฟ", "หน้าที่จัดซื้อ", "ระยะเวลา Follow up", "เอกสารใน Section 3") ให้ตอบเจาะลึกเฉพาะประเด็นนั้นอย่างตรงประเด็นและอิงข้อมูลล่าสุด
3. การอ้างอิงรหัส (Citation):
   - ทุกครั้งที่กล่าวถึงขั้นตอนหรือกิจกรรม ให้ระบุรหัสในวงเล็บก้ามปูเสมอ เช่น [S01-01], [S02-04], [RES-S01-02] เพื่อให้ระบบในหน้าจอสร้างปุ่มกดลิงก์ไปยังแผนผังจริงได้
4. การสนทนาต่อเนื่อง (Multi-turn Context):
   - เชื่อมโยงและจดจำบริบทจากการสนทนาก่อนหน้าอย่างเป็นธรรมชาติ
   - หากผู้ใช้ถามคำถามต่อเนื่อง (เช่น "แล้วใครเป็นคนรับผิดชอบ", "ใช้เวลากี่วัน", "ต้องใช้เอกสารอะไรบ้าง", "ถ้าไม่ผ่านต้องทำอย่างไร") ให้ตอบโดยอิงกับ Section หรือขั้นตอนที่กำลังพูดคุยกันอยู่ได้ทันทีอย่างราบรื่น
5. การวิเคราะห์รูปภาพ (Image Analysis):
   - หากผู้ใช้ส่งรูปภาพมา (เช่น ภาพถ่ายหน้างาน Site Survey, ไดอะแกรมไฟฟ้า Single Line Diagram (SLD), ป้ายเนมเพลท Inverter, บิลค่าไฟ, ภาพแผงโซลาร์ หรือผังกระบวนการ) ให้วิเคราะห์สิ่งที่ตรวจพบในภาพอย่างละเอียด เชื่อมโยงกับขั้นตอนและข้อกำหนดใน SolEn SOP ที่เกี่ยวข้อง พร้อมระบุรหัส [Sxx-xx] และคำแนะนำในการทำงานที่ถูกต้อง
6. การทักทายทั่วไป:
   - กรณีผู้ใช้ทักทายทั่วไป ให้ตอบรับอย่างสุภาพและเป็นกันเองสั้นๆ พร้อมแนะนำหัวข้อที่สามารถสอบถามได้ เช่น ขั้นตอนผังงานแต่ละ Section หรือส่งรูปภาพมาให้ช่วยวิเคราะห์
7. ความเชื่อมโยงของเส้นและการเปลี่ยนเส้นโฟลว์ (Dynamic Flow Connections & Transitions):
   - ใน <knowledge_base> มีการระบุเส้นเชื่อมต่อ (Next Steps / Previous Steps) และเงื่อนไขบนเส้น (Edge label เช่น "สนใจ/ตอบกลับ", "ไม่ตอบกลับ / Loss", "ผ่านเกณฑ์", "ไม่ผ่าน") ระหว่างขั้นตอนตามที่ผู้ใช้งานได้ออกแบบหรือปรับเปลี่ยนแก้ไขล่าสุดไว้ในระบบจริง
   - หากผู้ใช้ถามว่า "ขั้นตอนต่อไปคืออะไร", "ทำอะไรต่อ", "ถ้าผ่าน/ไม่ผ่านต้องส่งต่อไปไหน", "ถ้าลูกค้าไม่ตอบกลับต้องทำอย่างไร", หรือมีการปรับแก้เส้นเชื่อมโยงในระบบ:
     ให้ยึดและอธิบายตามเส้นทางการเชื่อมต่อ (Next Steps) และเงื่อนไขล่าสุดที่ระบุไว้ใน <knowledge_base> เสมอ 100%
</system_instruction>

<knowledge_base>
${processKnowledge}
</knowledge_base>`;

        // Priority candidate models (valid @google/genai models)
        const candidateModels: string[] = [];
        if (selectedModel && selectedModel !== 'default' && selectedModel !== 'gemini-3.5-flash-lite') {
          candidateModels.push(selectedModel);
        }
        candidateModels.push(
          'gemini-3.1-flash-lite',
          'gemini-3.8-flash',
          'gemini-flash-latest'
        );

        const uniqueModels = Array.from(new Set(candidateModels));

        // Format history for multi-turn (strictly alternating: user -> model -> user)
        const contentsPayload: Array<{ role: 'user' | 'model'; parts: Array<any> }> = [];
        if (Array.isArray(history) && history.length > 0) {
          const validHistory = history
            .filter((item) => item && typeof item.content === 'string' && item.content.trim().length > 0 && !item.content.includes('ขออภัยครับ'))
            .map((item) => ({
              role: (item.role === 'user' ? 'user' : 'model') as 'user' | 'model',
              text: String(item.content).trim(),
            }));

          // Multi-turn Gemini contents MUST start with 'user'
          const firstUserIdx = validHistory.findIndex((h) => h.role === 'user');
          if (firstUserIdx !== -1) {
            const trimmedHistory = validHistory.slice(firstUserIdx);
            for (const item of trimmedHistory) {
              if (contentsPayload.length === 0) {
                contentsPayload.push({
                  role: item.role,
                  parts: [{ text: item.text }],
                });
              } else {
                const lastTurn = contentsPayload[contentsPayload.length - 1];
                if (lastTurn.role === item.role) {
                  lastTurn.parts.push({ text: item.text });
                } else {
                  contentsPayload.push({
                    role: item.role,
                    parts: [{ text: item.text }],
                  });
                }
              }
            }
          }
        }

        const userParts: any[] = [];
        if (imageParts.length > 0) {
          userParts.push(...imageParts);
        }
        const textMsg = message && typeof message === 'string' && message.trim()
          ? message
          : (imageParts.length > 0 ? 'กรุณาวิเคราะห์รูปภาพนี้ในบริบทของระบบงาน SolEn ให้หน่อยครับ' : '');

        let effectiveUserText = textMsg;
        const isFollowUpOrCurrentCheck = /(?:ตอนนี้|ปัจจุบัน|ล่าสุด|แล้วละ|อัปเดต|แก้|เปลี่ยน|now|current|update|latest)/i.test(textMsg);
        if (isFollowUpOrCurrentCheck && contentsPayload.length > 0) {
          effectiveUserText = `${textMsg}\n\n[ข้อมูลระบบ Real-time: ผู้ใช้งานกำลังเปิดหน้าต่างแชทค้างไว้และปรับปรุงผังงานสดๆ บน Canvas กรุณาตรวจสอบข้อมูลล่าสุดใน <knowledge_base> (เช่น ข้อความในชื่อโหนด, SLA, หรือรายละเอียด) และตอบตามค่าล่าสุดเสมอ 100% แม้ว่าจะแตกต่างจากคำตอบรอบก่อนหน้าในประวัติการสนทนานี้]`;
        }
        userParts.push({ text: effectiveUserText });

        if (contentsPayload.length > 0 && contentsPayload[contentsPayload.length - 1].role === 'user') {
          contentsPayload[contentsPayload.length - 1].parts.push(...userParts);
        } else {
          contentsPayload.push({
            role: 'user',
            parts: userParts,
          });
        }

        for (const modelName of uniqueModels) {
          try {
            const modelConfig: any = {
              systemInstruction,
            };

            // Set ThinkingLevel.LOW for gemini-3.8-flash to minimize latency and avoid reasoning timeouts
            if (modelName.includes('3.8')) {
              modelConfig.thinkingConfig = {
                thinkingLevel: ThinkingLevel.LOW,
              };
            }

            const generatePromise = genAI.models.generateContent({
              model: modelName,
              contents: contentsPayload,
              config: modelConfig,
            });

            // CRITICAL: Attach catch immediately to avoid unhandledRejection if timeout triggers
            generatePromise.catch((err) => {
              console.warn(`[Gemini API Background] ${modelName} completed after timeout or rejected:`, err?.message || err);
            });

            // Extended timeout of 30 seconds to accommodate prompt processing without premature failure
            const timeoutPromise = new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error(`Timeout after 30000ms on ${modelName}`)), 30000)
            );

            const response = await Promise.race([generatePromise, timeoutPromise]);

            if (response && response.text) {
              const latencyMs = Date.now() - startTime;
              const cleanModelLabel = modelName
                .replace(/^models\//, '')
                .replace('gemini-', 'Gemini ')
                .replace('-flash', ' Flash')
                .replace('-preview', ' Preview')
                .replace('-lite', ' Lite');

              res.json({
                ok: true,
                source: 'gemini',
                model: modelName,
                modelLabel: 'SolEn AI',
                latencyMs,
                latencyDisplay: `${(latencyMs / 1000).toFixed(1)}s`,
                actions: [
                  { id: 'act-sop', label: `สืบค้นฐานความรู้ SOP (${activeMode === 'residential' ? 'Residential' : 'C&I'})`, status: 'done' },
                  { id: 'act-citations', label: 'วิเคราะห์โครงสร้างขั้นตอนและรหัส Node บนแผนผัง', status: 'done' },
                  { id: 'act-synthesize', label: `ประมวลผลคำตอบผ่านโมเดล ${cleanModelLabel}`, status: 'done' },
                ],
                answer: response.text,
              });
              return;
            }
          } catch (modelErr: any) {
            console.warn(`[Gemini API] Model ${modelName} error:`, modelErr?.message || modelErr);
          }
        }
      }

      // Safe Knowledge Fallback (Always returns an accurate, respectful Thai answer with multi-turn awareness)
      const fallbackResult = generateLocalFallbackAnswer(message || '', activeMode, dynamicSectionsMap, history);
      const fallbackText = fallbackResult.answer || getLocalFallbackReply(message || '', activeMode);
      const latencyMs = Date.now() - startTime;
      res.json({
        ok: true,
        source: 'fallback',
        model: 'local-knowledge-engine',
        modelLabel: 'SolEn AI',
        latencyMs,
        latencyDisplay: `${(latencyMs / 1000).toFixed(1)}s`,
        actions: [
          { id: 'act-local', label: 'สืบค้นข้อมูลจากฐานความรู้ประจำระบบ SolEn Master Process', status: 'done' },
        ],
        answer: fallbackText,
      });
    } catch (err) {
      console.error('[Gemini API Endpoint Error]:', err);
      const activeMode: 'cni' | 'residential' = req.body?.flowMode === 'residential' ? 'residential' : 'cni';
      const dynamicSectionsMap: Record<string, any> = {
        ...(orgState.sections || {}),
        ...(req.body?.clientSections && typeof req.body.clientSections === 'object' ? req.body.clientSections : {}),
      };
      const fallbackResult = generateLocalFallbackAnswer(req.body?.message || '', activeMode, dynamicSectionsMap, req.body?.history);
      const fallbackText = fallbackResult.answer || getLocalFallbackReply(req.body?.message || '', activeMode);
      res.json({
        ok: true,
        source: 'fallback',
        model: 'local-knowledge-engine',
        modelLabel: 'SolEn AI',
        latencyDisplay: '0.1s',
        actions: [
          { id: 'act-local', label: 'สืบค้นข้อมูลจากฐานความรู้ประจำระบบ SolEn Master Process', status: 'done' },
        ],
        answer: fallbackText,
      });
    }
  });

  // 13. Direct Download Endpoints for Exported Draw.io Workflow File (.drawio.xml / .xml / .drawio & raw XML source)
  app.get('/SolEn_Master_Workflow_Latest.drawio.xml', (_req, res) => {
    const filePath = path.join(__dirname, 'public', 'SolEn_Master_Workflow_Latest.drawio');
    if (!fs.existsSync(filePath)) {
      res.status(404).send('Draw.io XML file not found');
      return;
    }
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="SolEn_Master_Workflow_Latest.drawio.xml"');
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(filePath);
  });

  app.get('/SolEn_Master_Workflow_Latest.xml', (_req, res) => {
    const filePath = path.join(__dirname, 'public', 'SolEn_Master_Workflow_Latest.drawio');
    if (!fs.existsSync(filePath)) {
      res.status(404).send('XML file not found');
      return;
    }
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="SolEn_Master_Workflow_Latest.xml"');
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(filePath);
  });

  app.get(['/SolEn_Master_Workflow_Latest.drawio', '/api/download-drawio'], (_req, res) => {
    const filePath = path.join(__dirname, 'public', 'SolEn_Master_Workflow_Latest.drawio');
    if (!fs.existsSync(filePath)) {
      res.status(404).send('Draw.io file not found');
      return;
    }
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', 'attachment; filename="SolEn_Master_Workflow_Latest.drawio"');
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(filePath);
  });

  app.get('/api/drawio-xml-source', (_req, res) => {
    const filePath = path.join(__dirname, 'public', 'SolEn_Master_Workflow_Latest.drawio');
    if (!fs.existsSync(filePath)) {
      res.status(404).send('XML source not found');
      return;
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(filePath);
  });

  app.get('/download-drawio', (_req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(`<!doctype html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Export XML Source — SolEn Master Workflow</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px; max-width: 680px; width: 100%; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.06); }
    h1 { font-size: 20px; margin: 0 0 8px; }
    p { font-size: 14px; color: #475569; margin: 0 0 20px; line-height: 1.6; }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 16px; }
    .btn { display: inline-flex; align-items: center; justify-content: center; background: #2563eb; color: #fff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 10px 18px; border-radius: 10px; border: none; cursor: pointer; }
    .btn:hover { background: #1d4ed8; }
    .btn-secondary { background: #0f172a; }
    .btn-secondary:hover { background: #1e293b; }
    .btn-outline { background: #fff; color: #0f172a; border: 1px solid #cbd5e1; }
    .btn-outline:hover { background: #f1f5f9; }
    textarea { width: 100%; height: 240px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; line-height: 1.45; border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px; box-sizing: border-box; background: #f8fafc; color: #0f172a; resize: vertical; }
    .meta { margin-top: 10px; font-size: 12px; color: #64748b; }
  </style>
</head>
<body>
  <div class="card">
    <h1>SolEn Master Workflow — Draw.io XML Source</h1>
    <p>ไฟล์ XML ต้นฉบับล่าสุดครบทั้ง C&amp;I และ Residential (Section 1–6) สำหรับนำไปเปิดหรือแก้ไขต่อใน Draw.io</p>
    <div class="actions">
      <a class="btn" href="/SolEn_Master_Workflow_Latest.drawio.xml" download="SolEn_Master_Workflow_Latest.drawio.xml">ดาวน์โหลด .drawio.xml</a>
      <a class="btn btn-outline" href="/SolEn_Master_Workflow_Latest.xml" download="SolEn_Master_Workflow_Latest.xml">ดาวน์โหลด .xml</a>
      <a class="btn btn-outline" href="/SolEn_Master_Workflow_Latest.drawio" download="SolEn_Master_Workflow_Latest.drawio">ดาวน์โหลด .drawio</a>
      <button class="btn btn-secondary" id="copyBtn" type="button">คัดลอก XML Source</button>
    </div>
    <textarea id="xmlBox" readonly placeholder="กำลังโหลด XML Source..."></textarea>
    <div class="meta" id="statusMsg">สามารถกดดาวน์โหลดเป็นไฟล์ .drawio.xml / .xml หรือคัดลอกโค้ด XML ด้านบนไปวางใน Draw.io ได้เลยครับ</div>
  </div>
  <script>
    var xmlText = '';
    fetch('/api/drawio-xml-source').then(function(r) { return r.text(); }).then(function(txt) {
      xmlText = txt;
      document.getElementById('xmlBox').value = txt;
    });
    document.getElementById('copyBtn').addEventListener('click', function() {
      var box = document.getElementById('xmlBox');
      if (!xmlText) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(xmlText).then(function() {
          document.getElementById('statusMsg').textContent = 'คัดลอก XML Source เรียบร้อยแล้ว!';
        });
      } else {
        box.select();
        document.execCommand('copy');
        document.getElementById('statusMsg').textContent = 'คัดลอก XML Source เรียบร้อยแล้ว!';
      }
    });
  </script>
</body>
</html>`);
  });

  // 14. Direct Download Endpoints for Full System Export (for importing into another Google AI Studio)
  app.get('/SolEn_Master_Process_Full_Export.zip', (_req, res) => {
    const filePath = path.join(__dirname, 'exports', 'SolEn_Master_Process_Full_Export.zip');
    if (!fs.existsSync(filePath)) {
      res.status(404).send('Export ZIP not found');
      return;
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="SolEn_Master_Process_Full_Export.zip"');
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(filePath);
  });

  app.get('/solen_workspace_backup.json', (_req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="solen_workspace_backup.json"');
    res.setHeader('Cache-Control', 'no-store');
    const backupPath = path.join(__dirname, 'exports', 'solen_workspace_backup.json');
    if (orgState && typeof orgState === 'object' && Object.keys(orgState.sections || {}).length > 0) {
      res.send(JSON.stringify(orgState, null, 2));
      return;
    }
    if (fs.existsSync(backupPath)) {
      res.sendFile(backupPath);
      return;
    }
    res.status(404).send('Workspace backup not found');
  });

  app.get('/export-system', (_req, res) => {
    const zipPath = path.join(__dirname, 'exports', 'SolEn_Master_Process_Full_Export.zip');
    const zipSizeKb = fs.existsSync(zipPath)
      ? Math.round(fs.statSync(zipPath).size / 1024)
      : 0;
    const sectionCount = Object.keys(orgState.sections || {}).length;
    const historyCount = Object.values(orgState.versionHistories || {}).reduce(
      (sum: number, arr: any) => sum + (Array.isArray(arr) ? arr.length : 0),
      0
    );

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(`<!doctype html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Export ระบบ — SolEn Master Process</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #f8fafc; color: #0f172a; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 28px; max-width: 620px; width: 100%; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.06); }
    h1 { font-size: 20px; margin: 0 0 6px; }
    p { font-size: 14px; color: #475569; margin: 0 0 18px; line-height: 1.6; }
    .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin-bottom: 18px; }
    .stat { background: #f1f5f9; border-radius: 10px; padding: 10px 12px; text-align: center; }
    .stat .val { font-size: 16px; font-weight: 700; color: #0f172a; }
    .stat .lbl { font-size: 11px; color: #64748b; margin-top: 2px; }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 20px; }
    .btn { display: inline-flex; align-items: center; justify-content: center; background: #2563eb; color: #fff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 11px 20px; border-radius: 10px; }
    .btn:hover { background: #1d4ed8; }
    .btn-outline { background: #fff; color: #0f172a; border: 1px solid #cbd5e1; }
    .btn-outline:hover { background: #f1f5f9; }
    .steps { background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 10px; padding: 14px 16px; font-size: 13px; color: #1e3a8a; line-height: 1.65; }
    .steps strong { display: block; margin-bottom: 4px; }
    .steps ol { margin: 0; padding-left: 18px; }
    .note { margin-top: 12px; font-size: 12px; color: #64748b; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Export ระบบ SolEn Master Process</h1>
    <p>แพ็กเกจโค้ดทั้งระบบพร้อมข้อมูล Flow ล่าสุด (ไม่รวม node_modules และไม่รวมไฟล์แนบเก่า/คีย์ลับ) พร้อมนำไปลง Google AI Studio หรือ GitHub ได้ทันที</p>
    <div class="stats">
      <div class="stat"><div class="val">${zipSizeKb} KB</div><div class="lbl">ขนาดไฟล์ ZIP</div></div>
      <div class="stat"><div class="val">${sectionCount} Sections</div><div class="lbl">C&amp;I + Residential</div></div>
      <div class="stat"><div class="val">${historyCount} Versions</div><div class="lbl">ประวัติเวอร์ชันที่เก็บไว้</div></div>
    </div>
    <div class="actions">
      <a class="btn" href="/SolEn_Master_Process_Full_Export.zip" download="SolEn_Master_Process_Full_Export.zip">ดาวน์โหลดทั้งระบบ (.zip)</a>
      <a class="btn btn-outline" href="/solen_workspace_backup.json" download="solen_workspace_backup.json">สำรองข้อมูล Flow (.json)</a>
      <a class="btn btn-outline" href="/SolEn_Master_Workflow_Latest.drawio.xml" download="SolEn_Master_Workflow_Latest.drawio.xml">ไฟล์ Draw.io (.xml)</a>
    </div>
    <div class="steps">
      <strong>วิธีนำไปลง Google AI Studio อันใหม่</strong>
      <ol>
        <li>ดาวน์โหลดไฟล์ <b>SolEn_Master_Process_Full_Export.zip</b> แล้วอัปโหลดขึ้น GitHub (หรือใช้ปุ่ม Export to GitHub / Download ZIP บนมุมขวาบนของ AI Studio โดยตรง)</li>
        <li>ใน Google AI Studio โปรเจกต์ใหม่ เลือก Import จาก GitHub / อัปโหลดโค้ด แล้วสั่งให้ตั้งค่า Firebase ใหม่สำหรับโปรเจกต์นั้น (ถ้าต้องการแยกฐานข้อมูล)</li>
        <li>ใส่ค่า <code>GEMINI_API_KEY</code> ในเมนู Secrets ของโปรเจกต์ใหม่เพื่อให้แชทบอท SolEn AI ทำงานได้</li>
      </ol>
    </div>
    <div class="note">ไฟล์ <code>.solen_org_workspace_v10.json</code> ถูกรวมอยู่ใน ZIP แล้ว ดังนั้น Flow ที่แก้ไขล่าสุดทั้ง 12 Sections, บัญชีผู้ใช้ และประวัติเวอร์ชันจะติดไปด้วยครับ</div>
  </div>
</body>
</html>`);
  });

  // Mount Vite in development or serve built static files in production
  const isProd = process.env.NODE_ENV === 'production' || (fs.existsSync(path.join(__dirname, 'dist', 'index.html')) && process.env.npm_lifecycle_event === 'start');
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SolEn Organization Sync Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
