import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, SECTION_ID_REGEX } from '../firebase';
import { FlowVersionSnapshot, SectionId } from '../types';

const VALID_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;

function sanitizeVersionDocId(id: string): string {
  const cleaned = (id || `ver-${Date.now()}`)
    .replace(/[^a-zA-Z0-9_\-]/g, '-')
    .slice(0, 128);
  return VALID_ID_REGEX.test(cleaned) ? cleaned : `ver-${Date.now()}`;
}

function buildFirestoreVersionPayload(
  sectionId: SectionId,
  snapshot: FlowVersionSnapshot
): Record<string, unknown> | null {
  if (!SECTION_ID_REGEX.test(sectionId)) return null;
  if (!Array.isArray(snapshot.nodes) || snapshot.nodes.length === 0) return null;
  if (!Array.isArray(snapshot.swimlanes) || snapshot.swimlanes.length === 0) return null;

  const safeId = sanitizeVersionDocId(snapshot.id);
  const boundedNodes = JSON.parse(JSON.stringify(snapshot.nodes.slice(0, 150)));
  const boundedEdges = JSON.parse(
    JSON.stringify(Array.isArray(snapshot.edges) ? snapshot.edges.slice(0, 250) : [])
  );
  const boundedSwimlanes = JSON.parse(JSON.stringify(snapshot.swimlanes.slice(0, 20)));

  const payload: Record<string, unknown> = {
    id: safeId,
    sectionId,
    versionLabel: (snapshot.versionLabel || 'v2.1').trim().slice(0, 80) || 'v2.1',
    timestamp: Math.max(0, Math.round(Number(snapshot.timestamp) || Date.now())),
    timeFormatted: (snapshot.timeFormatted || 'บันทึกด้วยตนเอง').trim().slice(0, 120) || 'บันทึกด้วยตนเอง',
    authorName: (snapshot.authorName || 'Admin').trim().slice(0, 128) || 'Admin',
    summary: (snapshot.summary || '').trim().slice(0, 1000),
    nodeCount: boundedNodes.length,
    edgeCount: boundedEdges.length,
    nodes: boundedNodes,
    edges: boundedEdges,
    swimlanes: boundedSwimlanes,
  };

  if (
    snapshot.authorRole === 'admin' ||
    snapshot.authorRole === 'editor' ||
    snapshot.authorRole === 'viewer'
  ) {
    payload.authorRole = snapshot.authorRole;
  }

  if (Array.isArray(snapshot.changeTags) && snapshot.changeTags.length > 0) {
    const cleanTags = snapshot.changeTags
      .map((t) => String(t || '').trim())
      .filter(Boolean)
      .slice(0, 20);
    if (cleanTags.length > 0) {
      payload.changeTags = cleanTags;
    }
  }

  if (Array.isArray(snapshot.changes) && snapshot.changes.length > 0) {
    payload.changes = JSON.parse(JSON.stringify(snapshot.changes.slice(0, 200)));
  }

  if (typeof snapshot.isMasterBaseline === 'boolean') {
    payload.isMasterBaseline = snapshot.isMasterBaseline;
  }

  return payload;
}

function docDataToSnapshot(data: Record<string, unknown>): FlowVersionSnapshot | null {
  if (
    !data ||
    typeof data.id !== 'string' ||
    typeof data.sectionId !== 'string' ||
    !Array.isArray(data.nodes) ||
    data.nodes.length === 0 ||
    !Array.isArray(data.swimlanes) ||
    data.swimlanes.length === 0
  ) {
    return null;
  }

  return {
    id: data.id,
    sectionId: data.sectionId as SectionId,
    versionLabel: typeof data.versionLabel === 'string' ? data.versionLabel : 'v2.1',
    timestamp: typeof data.timestamp === 'number' ? data.timestamp : 0,
    timeFormatted: typeof data.timeFormatted === 'string' ? data.timeFormatted : '',
    authorName: typeof data.authorName === 'string' ? data.authorName : 'Admin',
    authorRole:
      data.authorRole === 'admin' || data.authorRole === 'editor' || data.authorRole === 'viewer'
        ? data.authorRole
        : undefined,
    summary: typeof data.summary === 'string' ? data.summary : '',
    nodeCount: typeof data.nodeCount === 'number' ? data.nodeCount : data.nodes.length,
    edgeCount:
      typeof data.edgeCount === 'number'
        ? data.edgeCount
        : Array.isArray(data.edges)
          ? data.edges.length
          : 0,
    nodes: data.nodes as FlowVersionSnapshot['nodes'],
    edges: Array.isArray(data.edges) ? (data.edges as FlowVersionSnapshot['edges']) : [],
    swimlanes: data.swimlanes as FlowVersionSnapshot['swimlanes'],
    changeTags: Array.isArray(data.changeTags) ? (data.changeTags as string[]) : undefined,
    changes: Array.isArray(data.changes)
      ? (data.changes as FlowVersionSnapshot['changes'])
      : undefined,
    isMasterBaseline: typeof data.isMasterBaseline === 'boolean' ? data.isMasterBaseline : undefined,
  };
}

export function sortVersionSnapshotsList(list: FlowVersionSnapshot[]): FlowVersionSnapshot[] {
  return [...list].sort((a, b) => {
    const aBase = Boolean(a.isMasterBaseline || a.id.startsWith('ver-base'));
    const bBase = Boolean(b.isMasterBaseline || b.id.startsWith('ver-base'));
    if (aBase !== bBase) return aBase ? 1 : -1;
    return (b.timestamp || 0) - (a.timestamp || 0);
  });
}

function isPermissionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: string; message?: string };
  return (
    record.code === 'permission-denied' ||
    (typeof record.message === 'string' &&
      record.message.toLowerCase().includes('missing or insufficient permissions'))
  );
}

/**
 * Fetch all version snapshots for a section directly from Cloud Firestore.
 */
export async function fetchSectionVersionsFromFirestore(
  sectionId: SectionId
): Promise<FlowVersionSnapshot[]> {
  if (!SECTION_ID_REGEX.test(sectionId)) return [];
  const colPath = `process_sections/${sectionId}/versions`;
  try {
    const versionsRef = collection(db, 'process_sections', sectionId, 'versions');
    const q = query(versionsRef, where('sectionId', '==', sectionId));
    const snap = await getDocs(q);
    const items: FlowVersionSnapshot[] = [];
    snap.forEach((docSnap) => {
      const converted = docDataToSnapshot(docSnap.data() as Record<string, unknown>);
      if (converted) {
        items.push(converted);
      }
    });
    return sortVersionSnapshotsList(items);
  } catch (err) {
    if (isPermissionError(err)) {
      try {
        handleFirestoreError(err, OperationType.LIST, colPath);
      } catch {
        // Logged via handleFirestoreError
      }
    } else {
      console.warn(`Failed to fetch Firestore versions for ${sectionId}:`, err);
    }
    return [];
  }
}

/**
 * Subscribe in real time to version snapshots for a section in Cloud Firestore.
 */
export function subscribeSectionVersionsFromFirestore(
  sectionId: SectionId,
  onVersions: (versions: FlowVersionSnapshot[]) => void
): () => void {
  if (!SECTION_ID_REGEX.test(sectionId)) return () => {};
  const colPath = `process_sections/${sectionId}/versions`;
  const versionsRef = collection(db, 'process_sections', sectionId, 'versions');
  const q = query(versionsRef, where('sectionId', '==', sectionId));

  return onSnapshot(
    q,
    (snap) => {
      const items: FlowVersionSnapshot[] = [];
      snap.forEach((docSnap) => {
        const converted = docDataToSnapshot(docSnap.data() as Record<string, unknown>);
        if (converted) {
          items.push(converted);
        }
      });
      onVersions(sortVersionSnapshotsList(items));
    },
    (err) => {
      if (isPermissionError(err)) {
        try {
          handleFirestoreError(err, OperationType.LIST, colPath);
        } catch {
          // Logged via handleFirestoreError
        }
      }
    }
  );
}

/**
 * Create or update a single version snapshot in Cloud Firestore.
 */
export async function saveSectionVersionToFirestore(
  sectionId: SectionId,
  snapshot: FlowVersionSnapshot
): Promise<boolean> {
  const payload = buildFirestoreVersionPayload(sectionId, snapshot);
  if (!payload) return false;
  const safeId = payload.id as string;
  const docPath = `process_sections/${sectionId}/versions/${safeId}`;
  const docRef = doc(db, 'process_sections', sectionId, 'versions', safeId);

  try {
    const existingSnap = await getDoc(docRef);
    if (!existingSnap.exists()) {
      await setDoc(docRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = existingSnap.data() as Record<string, unknown>;
      const existingChangesLen = Array.isArray(existingData.changes) ? existingData.changes.length : 0;
      const payloadChangesLen = Array.isArray(payload.changes) ? (payload.changes as unknown[]).length : 0;
      const isIdentical =
        existingData.versionLabel === payload.versionLabel &&
        existingData.summary === payload.summary &&
        existingData.nodeCount === payload.nodeCount &&
        existingData.edgeCount === payload.edgeCount &&
        existingChangesLen === payloadChangesLen &&
        Boolean(existingData.isMasterBaseline) === Boolean(payload.isMasterBaseline);

      if (isIdentical) {
        return true;
      }

      const updatePayload: Record<string, unknown> = {
        versionLabel: payload.versionLabel,
        summary: payload.summary,
        nodes: payload.nodes,
        edges: payload.edges,
        swimlanes: payload.swimlanes,
        nodeCount: payload.nodeCount,
        edgeCount: payload.edgeCount,
        authorName: payload.authorName,
        timeFormatted: payload.timeFormatted,
        timestamp: payload.timestamp,
        updatedAt: serverTimestamp(),
      };
      if ('authorRole' in payload) {
        updatePayload.authorRole = payload.authorRole;
      }
      if ('isMasterBaseline' in payload) {
        updatePayload.isMasterBaseline = payload.isMasterBaseline;
      }
      if ('changeTags' in payload) {
        updatePayload.changeTags = payload.changeTags;
      }
      if ('changes' in payload) {
        updatePayload.changes = payload.changes;
      }
      await updateDoc(docRef, updatePayload);
    }
    return true;
  } catch (err) {
    if (isPermissionError(err)) {
      try {
        handleFirestoreError(err, OperationType.WRITE, docPath);
      } catch {
        // Logged via handleFirestoreError
      }
    } else {
      console.warn(`Failed to save version ${safeId} to Firestore:`, err);
    }
    return false;
  }
}

/**
 * Upload any missing snapshots from a list to Cloud Firestore.
 */
export async function syncVersionListToFirestore(
  sectionId: SectionId,
  snapshots: FlowVersionSnapshot[]
): Promise<void> {
  if (!SECTION_ID_REGEX.test(sectionId) || !Array.isArray(snapshots) || snapshots.length === 0) {
    return;
  }
  await Promise.all(
    snapshots.map((snap) => saveSectionVersionToFirestore(sectionId, snap).catch(() => false))
  );
}

/**
 * Delete a version snapshot from Cloud Firestore.
 */
export async function deleteSectionVersionFromFirestore(
  sectionId: SectionId,
  versionId: string
): Promise<boolean> {
  if (!SECTION_ID_REGEX.test(sectionId)) return false;
  const safeId = sanitizeVersionDocId(versionId);
  const docPath = `process_sections/${sectionId}/versions/${safeId}`;
  try {
    await deleteDoc(doc(db, 'process_sections', sectionId, 'versions', safeId));
    return true;
  } catch (err) {
    if (isPermissionError(err)) {
      try {
        handleFirestoreError(err, OperationType.DELETE, docPath);
      } catch {
        // Logged via handleFirestoreError
      }
    } else {
      console.warn(`Failed to delete version ${safeId} from Firestore:`, err);
    }
    return false;
  }
}
