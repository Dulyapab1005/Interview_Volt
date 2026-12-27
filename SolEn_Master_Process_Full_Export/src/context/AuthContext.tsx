import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  BOOTSTRAPPED_ADMIN_EMAIL,
  EMAIL_REGEX,
  VALID_ID_REGEX,
  SECTION_ID_REGEX,
  MAX_DISPLAY_NAME_LENGTH,
  MAX_DEPARTMENT_LENGTH,
  MAX_PHOTO_URL_LENGTH,
  MAX_NODES_COUNT,
  MAX_EDGES_COUNT,
  MAX_SWIMLANES_COUNT,
  OperationType,
  handleFirestoreError,
  emailToPermissionId,
  sanitizeString,
} from '../firebase';
import {
  ProcessNode,
  ProcessEdge,
  Swimlane,
  SectionId,
  FlowApprovalRequest,
  FlowChangeItem,
} from '../types';
import {
  loadSavedNodes,
  loadSavedEdges,
  loadSavedSwimlanes,
  saveProcessData,
  clearSavedProcessData,
  saveFlowVersionSnapshot,
  syncSectionVersionHistoryWithRemote,
  loadFlowVersionHistory,
  hasStoredVersionHistory,
  SECTION_DIAGRAM_VERSIONS,
} from '../utils/storage';
import {
  subscribeSectionVersionsFromFirestore,
  syncVersionListToFirestore,
} from '../utils/firestoreVersions';
import { mergeApprovalRequestWithMaster, getChangeItemKey } from '../utils/approvalDiff';

export type UserRole = 'admin' | 'editor' | 'viewer';

export interface AppUserAccount {
  id: string;
  username: string;
  password: string;
  displayName: string;
  department: string;
  role: UserRole;
  isMasterAdmin?: boolean;
  updatedAt: string;
}

export interface UserPermissionRecord {
  permissionId: string;
  targetEmail: string;
  displayName: string;
  department: string;
  role: UserRole;
  managedByUid: string;
  workspaceAdminEmail: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface RegisteredUserRecord {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  workspaceAdminEmail: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CloudSectionPayload {
  nodes: ProcessNode[];
  edges: ProcessEdge[];
  swimlanes: Swimlane[];
  lastEditedByEmail?: string;
  updatedAt?: string;
  diagramVersion?: string;
}

type SectionUpdateListener = (
  sectionId: SectionId,
  payload: CloudSectionPayload | null
) => void;

export interface ActiveSessionUser {
  id: string;
  uid: string;
  username: string;
  email: string | null;
  displayName: string;
  photoURL?: string | null;
  department: string;
  role: UserRole;
  isMasterAdmin: boolean;
}

export function isRequestOwnedByUser(
  req: FlowApprovalRequest,
  currentUser: ActiveSessionUser | null
): boolean {
  if (!currentUser) return false;
  const reqId = (req.requesterId || '').trim().toLowerCase();
  const reqUsername = (req.requesterUsername || '').trim().toLowerCase();
  const reqDisplayName = (req.requesterDisplayName || '').trim().toLowerCase();

  const curId = (currentUser.id || '').trim().toLowerCase();
  const curUid = (currentUser.uid || '').trim().toLowerCase();
  const curUsername = (currentUser.username || '').trim().toLowerCase();
  const curDisplayName = (currentUser.displayName || '').trim().toLowerCase();

  if (reqId && (reqId === curId || reqId === curUid)) return true;
  if (reqUsername && (reqUsername === curUsername || reqUsername === curDisplayName)) return true;
  if (reqDisplayName && (reqDisplayName === curUsername || reqDisplayName === curDisplayName))
    return true;
  return false;
}

interface AuthContextValue {
  user: ActiveSessionUser | null;
  firebaseUser: User | null;
  authReady: boolean;
  role: UserRole;
  canEdit: boolean;
  isAdmin: boolean;
  isGuestMode: boolean;
  userDepartment: string;
  permissionId: string;
  userAccounts: AppUserAccount[];
  allPermissions: UserPermissionRecord[];
  registeredUsers: RegisteredUserRecord[];
  authError: string | null;
  isSigningIn: boolean;
  activeOnlineCount: number;
  lastOrgSyncTime: string | null;
  loginWithCredentials: (username: string, password: string) => Promise<boolean>;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  enterGuestMode: () => void;
  upsertUserAccount: (
    username: string,
    password: string,
    displayName: string,
    department: string,
    role: UserRole,
    editingAccountId?: string
  ) => Promise<void>;
  updateAccountRole: (accountId: string, newRole: UserRole) => Promise<void>;
  updateAccountCredentials: (
    accountId: string,
    newUsername: string,
    newPassword: string
  ) => Promise<void>;
  deleteUserAccount: (accountId: string) => Promise<void>;
  quickSwitchUser: (username: string) => void;
  saveSectionFlowToCloud: (
    sectionId: SectionId,
    nodes: ProcessNode[],
    edges: ProcessEdge[],
    swimlanes: Swimlane[]
  ) => Promise<boolean>;
  loadSectionFlowFromCloud: (sectionId: SectionId) => Promise<CloudSectionPayload | null>;
  resetSectionFlowInCloud: (sectionId: SectionId) => Promise<boolean>;
  forceSyncAllSectionsToOrg: () => Promise<boolean>;
  subscribeToSectionUpdates: (listener: SectionUpdateListener) => () => void;
  approvalRequests: FlowApprovalRequest[];
  pendingApprovalsCount: number;
  submitApprovalRequest: (params: {
    sectionId: SectionId;
    sectionCode: string;
    sectionTitle: string;
    nodes: ProcessNode[];
    edges: ProcessEdge[];
    swimlanes: Swimlane[];
    requesterNote: string;
    changesSummary: FlowChangeItem[];
    isVersionRollback?: boolean;
    targetVersionLabel?: string;
    targetVersionId?: string;
    distanceFromLatest?: number;
  }) => Promise<FlowApprovalRequest>;
  reviewApprovalRequest: (
    approvalId: string,
    decision: 'approved' | 'rejected',
    reviewComment?: string
  ) => Promise<FlowApprovalRequest | null>;
  reviewApprovalChangeItems: (
    approvalId: string,
    itemKeys: string[],
    decision: 'approved' | 'rejected',
    reviewComment?: string
  ) => Promise<FlowApprovalRequest | null>;
  reviewAllUserApprovals: (
    requesterKey: string,
    decision: 'approved' | 'rejected',
    reviewComment?: string
  ) => Promise<number>;
  deleteApprovalRequest: (approvalId: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const STORAGE_KEY_ACCOUNTS = 'solen_rbac_accounts_v3';
const LEGACY_STORAGE_KEY_ACCOUNTS = 'solen_rbac_accounts_v2';
const STORAGE_KEY_ACTIVE_SESSION = 'solen_rbac_active_session_v2';
const STORAGE_KEY_APPROVALS = 'solen_rbac_approvals_v3';

const FIRESTORE_WORKSPACE_COLLECTION = 'org_workspace';
const FIRESTORE_ACCOUNTS_DOC_ID = 'accounts_v10';
const WORKSPACE_VERIFICATION_TOKEN = 'solen_epc_2026_verified';

const ALL_SECTION_IDS: SectionId[] = [
  'section-1',
  'section-2',
  'section-3',
  'section-4',
  'section-5',
  'section-6',
  'res-section-1',
  'res-section-2',
  'res-section-3',
  'res-section-4',
  'res-section-5',
  'res-section-6',
];

const DEFAULT_ACCOUNTS: AppUserAccount[] = [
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

function sanitizeValidFirestoreId(raw: string, fallback = 'user_default'): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .slice(0, 128);
  return VALID_ID_REGEX.test(cleaned) ? cleaned : fallback;
}

function ensureBuiltInAccounts(list: AppUserAccount[]): AppUserAccount[] {
  const result = [...list];
  if (!result.some((a) => a.isMasterAdmin || a.username.toLowerCase() === 'admin')) {
    result.unshift(DEFAULT_ACCOUNTS[0]);
  }
  return result;
}

function loadStoredAccounts(): AppUserAccount[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ACCOUNTS);
    if (raw) {
      const parsed = JSON.parse(raw) as AppUserAccount[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return ensureBuiltInAccounts(parsed);
      }
    }

    const legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY_ACCOUNTS);
    if (legacyRaw) {
      const legacyParsed = JSON.parse(legacyRaw) as AppUserAccount[];
      if (Array.isArray(legacyParsed) && legacyParsed.length > 0) {
        const migrated = legacyParsed.map((acc) => {
          if (
            (acc.id === 'acc_master_admin' || acc.username.toLowerCase() === 'admin') &&
            acc.password === 'admin1234'
          ) {
            return { ...acc, password: '$0len2026#' };
          }
          return acc;
        });
        const finalMigrated = ensureBuiltInAccounts(migrated);
        localStorage.setItem(STORAGE_KEY_ACCOUNTS, JSON.stringify(finalMigrated));
        return finalMigrated;
      }
    }

    localStorage.setItem(STORAGE_KEY_ACCOUNTS, JSON.stringify(DEFAULT_ACCOUNTS));
    return DEFAULT_ACCOUNTS;
  } catch {
    return DEFAULT_ACCOUNTS;
  }
}

function saveStoredAccounts(accounts: AppUserAccount[]) {
  try {
    localStorage.setItem(STORAGE_KEY_ACCOUNTS, JSON.stringify(accounts));
  } catch (err) {
    console.error('Failed to save user accounts:', err);
  }
}

function loadStoredApprovals(): FlowApprovalRequest[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_APPROVALS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return [];
}

function saveStoredApprovals(approvals: FlowApprovalRequest[]) {
  try {
    localStorage.setItem(STORAGE_KEY_APPROVALS, JSON.stringify(approvals.slice(0, 50)));
  } catch (err) {
    console.warn('Failed to save approvals to localStorage:', err);
  }
}

function formatTimestamp(ts: unknown): string | undefined {
  if (!ts) return undefined;
  if (ts instanceof Timestamp) {
    return ts.toDate().toLocaleString('th-TH', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  if (typeof ts === 'string') return ts;
  return undefined;
}

function usernameToSyntheticEmail(username: string): string {
  const clean = username.trim().toLowerCase();
  if (EMAIL_REGEX.test(clean)) return clean;
  const safeSlug = clean.replace(/[^a-z0-9._\-]/g, '') || 'user';
  return `${safeSlug}@solen.local`;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userAccounts, setUserAccounts] = useState<AppUserAccount[]>(() => loadStoredAccounts());
  const [localSessionUsername, setLocalSessionUsername] = useState<string | null>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY_ACTIVE_SESSION);
    } catch {
      return null;
    }
  });

  const [authReady, setAuthReady] = useState<boolean>(false);
  const [isGuestMode, setIsGuestMode] = useState<boolean>(false);
  const [allPermissions, setAllPermissions] = useState<UserPermissionRecord[]>([]);
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUserRecord[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [activeOnlineCount, setActiveOnlineCount] = useState<number>(1);
  const [lastOrgSyncTime, setLastOrgSyncTime] = useState<string | null>(null);
  const [approvalRequests, setApprovalRequests] = useState<FlowApprovalRequest[]>(() =>
    loadStoredApprovals()
  );

  const orgRevisionRef = useRef<number>(0);
  const orgSectionsCacheRef = useRef<Record<string, CloudSectionPayload>>({});
  const sectionUpdatedAtMsRef = useRef<Record<string, number>>({});
  const sectionListenersRef = useRef<Set<SectionUpdateListener>>(new Set());

  const subscribeToSectionUpdates = useCallback((listener: SectionUpdateListener) => {
    sectionListenersRef.current.add(listener);
    return () => {
      sectionListenersRef.current.delete(listener);
    };
  }, []);

  const notifySectionListeners = useCallback(
    (sectionId: SectionId, payload: CloudSectionPayload | null) => {
      for (const listener of sectionListenersRef.current) {
        try {
          listener(sectionId, payload);
        } catch (err) {
          console.error('Error in section update listener:', err);
        }
      }
    },
    []
  );

  // Derive active user from either local username/password session or Firebase Google Auth
  const activeAccount = userAccounts.find(
    (a) =>
      localSessionUsername &&
      (a.username.toLowerCase() === localSessionUsername.toLowerCase() ||
        a.id === localSessionUsername)
  );

  const user: ActiveSessionUser | null = React.useMemo(() => {
    if (activeAccount) {
      return {
        id: activeAccount.id,
        uid: activeAccount.id,
        username: activeAccount.username,
        email: usernameToSyntheticEmail(activeAccount.username),
        displayName: activeAccount.displayName,
        photoURL: null,
        department: activeAccount.department,
        role: activeAccount.isMasterAdmin ? 'admin' : activeAccount.role,
        isMasterAdmin: Boolean(activeAccount.isMasterAdmin || activeAccount.role === 'admin'),
      };
    }

    if (firebaseUser && firebaseUser.email) {
      const email = firebaseUser.email.trim().toLowerCase();
      const isBootstrapped = email === BOOTSTRAPPED_ADMIN_EMAIL;
      const matchedAcc = userAccounts.find(
        (a) =>
          a.username.toLowerCase() === email ||
          usernameToSyntheticEmail(a.username) === email
      );
      const matchedPerm = allPermissions.find((p) => p.targetEmail === email);
      const resolvedRole: UserRole = isBootstrapped
        ? 'admin'
        : matchedAcc?.role || matchedPerm?.role || 'viewer';

      return {
        id: matchedAcc?.id || firebaseUser.uid,
        uid: firebaseUser.uid,
        username: matchedAcc?.username || email.split('@')[0],
        email,
        displayName: firebaseUser.displayName || matchedAcc?.displayName || email.split('@')[0],
        photoURL: firebaseUser.photoURL,
        department: isBootstrapped
          ? 'Management / Master Admin'
          : matchedAcc?.department || matchedPerm?.department || 'General',
        role: resolvedRole,
        isMasterAdmin: isBootstrapped || resolvedRole === 'admin',
      };
    }

    return null;
  }, [activeAccount, firebaseUser, userAccounts, allPermissions]);

  const role: UserRole = user ? user.role : 'viewer';
  const isAdmin = Boolean(user && (user.role === 'admin' || user.isMasterAdmin));
  const canEdit = Boolean(user && (user.role === 'admin' || user.role === 'editor'));
  const userDepartment = user?.department || 'Viewer (ดูได้อย่างเดียว)';
  const permissionId = user?.email ? emailToPermissionId(user.email) : 'perm_guest';

  // Strictly isolate approval requests for non-Admin Users so each User ONLY sees their own requests,
  // and exclude node position moves ('node-moved') from requiring approval.
  const visibleApprovalRequests = React.useMemo(() => {
    if (!user) return [];
    const baseList = isAdmin
      ? approvalRequests
      : approvalRequests.filter((r) => isRequestOwnedByUser(r, user));

    return baseList
      .map((r) => {
        const filteredSummary = (r.changesSummary || []).filter(
          (ch) => ch.type !== 'node-moved'
        );
        return {
          ...r,
          changesSummary: filteredSummary,
        };
      })
      .filter((r) => {
        const origSummary =
          approvalRequests.find((orig) => orig.id === r.id)?.changesSummary || [];
        if (origSummary.length > 0 && r.changesSummary.length === 0) {
          return false;
        }
        return true;
      });
  }, [approvalRequests, isAdmin, user]);

  const pendingApprovalsCount = React.useMemo(
    () => visibleApprovalRequests.filter((a) => a.status === 'pending').length,
    [visibleApprovalRequests]
  );

  // ==========================================================================
  // Write User Accounts directly to Cloud Firestore (/org_workspace/accounts_v10)
  // AND local Express Server (/api/org/accounts) so ais-dev & ais-pre always match!
  // ==========================================================================
  const pushAccountsToCloudAndServer = useCallback(
    async (accountsToPush: AppUserAccount[]) => {
      const safeAccounts = JSON.parse(
        JSON.stringify(ensureBuiltInAccounts(accountsToPush).slice(0, 200))
      ) as AppUserAccount[];
      const actorName = sanitizeString(user?.username || 'admin', 128, 'admin');

      // 1. Write directly to Google Cloud Firestore (shared between ais-dev and ais-pre!)
      try {
        const docRef = doc(db, FIRESTORE_WORKSPACE_COLLECTION, FIRESTORE_ACCOUNTS_DOC_ID);
        const snap = await getDoc(docRef);
        if (!snap.exists()) {
          await setDoc(docRef, {
            workspaceId: FIRESTORE_ACCOUNTS_DOC_ID,
            workspaceToken: WORKSPACE_VERIFICATION_TOKEN,
            accounts: safeAccounts,
            updatedBy: actorName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(docRef, {
            workspaceToken: WORKSPACE_VERIFICATION_TOKEN,
            accounts: safeAccounts,
            updatedBy: actorName,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        console.warn('Firestore accounts sync warning:', err);
      }

      // 2. Also update local container Express server
      try {
        const res = await fetch('/api/org/accounts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            accounts: safeAccounts,
            updatedBy: actorName,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (typeof data.revision === 'number') {
            orgRevisionRef.current = Math.max(orgRevisionRef.current, data.revision);
          }
        }
      } catch {
        // Non-blocking
      }

      setLastOrgSyncTime(
        new Date().toLocaleTimeString('th-TH', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    },
    [user?.username]
  );

  // ==========================================================================
  // Real-time Cloud Firestore Listener for User Accounts & All 5 Sections
  // Works across BOTH ais-dev and ais-pre without requiring Google Sign-In!
  // ==========================================================================
  useEffect(() => {
    const accountsDocRef = doc(db, FIRESTORE_WORKSPACE_COLLECTION, FIRESTORE_ACCOUNTS_DOC_ID);

    const unsubAccounts = onSnapshot(
      accountsDocRef,
      (snap) => {
        if (!snap.exists()) {
          // Seed Cloud Firestore with current accounts (including admin + FM01 + any local accounts)
          const initialAccounts = ensureBuiltInAccounts(loadStoredAccounts()).slice(0, 200);
          setDoc(accountsDocRef, {
            workspaceId: FIRESTORE_ACCOUNTS_DOC_ID,
            workspaceToken: WORKSPACE_VERIFICATION_TOKEN,
            accounts: initialAccounts,
            updatedBy: 'system-init',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch(() => {});
          return;
        }

        const data = snap.data();
        if (Array.isArray(data?.accounts) && data.accounts.length > 0) {
          const cloudAccounts = ensureBuiltInAccounts(data.accounts as AppUserAccount[]);
          setUserAccounts(cloudAccounts);
          saveStoredAccounts(cloudAccounts);
          setLastOrgSyncTime(
            formatTimestamp(data.updatedAt) ||
              new Date().toLocaleTimeString('th-TH', {
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
              })
          );
        }
        if (Array.isArray(data?.approvals)) {
          const cloudApprovals = data.approvals as FlowApprovalRequest[];
          setApprovalRequests(cloudApprovals);
          saveStoredApprovals(cloudApprovals);
        }
      },
      (err) => {
        console.warn('Firestore accounts listener warning:', err);
      }
    );

    // Subscribe in real-time to all 6 process sections in Cloud Firestore
    const unsubSections = ALL_SECTION_IDS.map((secId) => {
      const secRef = doc(db, 'process_sections', secId);
      return onSnapshot(
        secRef,
        (snap) => {
          if (!snap.exists()) {
            if (orgSectionsCacheRef.current[secId]) {
              delete orgSectionsCacheRef.current[secId];
              clearSavedProcessData(secId);
              notifySectionListeners(secId, null);
            }
            return;
          }
          const data = snap.data();
          const expectedVer = SECTION_DIAGRAM_VERSIONS[secId];
          if (
            Array.isArray(data?.nodes) &&
            data.nodes.length > 0 &&
            Array.isArray(data?.edges) &&
            Array.isArray(data?.swimlanes) &&
            data.swimlanes.length > 0 &&
            data.diagramVersion === expectedVer
          ) {
            const incomingMs =
              data.updatedAt instanceof Timestamp
                ? data.updatedAt.toMillis()
                : typeof data.updatedAt?.toMillis === 'function'
                ? data.updatedAt.toMillis()
                : 0;
            const currentMs = sectionUpdatedAtMsRef.current[secId] || 0;
            if (currentMs > 0 && incomingMs > 0 && incomingMs < currentMs) {
              return;
            }
            if (incomingMs > currentMs) {
              sectionUpdatedAtMsRef.current[secId] = incomingMs;
            }
            const payload: CloudSectionPayload = {
              nodes: data.nodes as ProcessNode[],
              edges: data.edges as ProcessEdge[],
              swimlanes: data.swimlanes as Swimlane[],
              lastEditedByEmail: data.lastEditedByEmail as string | undefined,
              updatedAt: formatTimestamp(data.updatedAt),
              diagramVersion: data.diagramVersion as string | undefined,
            };
            orgSectionsCacheRef.current[secId] = payload;
            saveProcessData(secId, payload.nodes, payload.edges, payload.swimlanes);
            notifySectionListeners(secId, payload);
          }
        },
        () => {
          // Ignore listener error if offline
        }
      );
    });

    // Subscribe in real-time to Cloud Firestore version histories for all 12 sections
    const unsubSectionVersions = ALL_SECTION_IDS.map((secId) =>
      subscribeSectionVersionsFromFirestore(secId, (cloudVersions) => {
        if (cloudVersions.length > 0) {
          // Cumulative merge: combine remote snapshots with local snapshots by ID without ever discarding older versions
          const merged = syncSectionVersionHistoryWithRemote(secId, cloudVersions, false, true);
          // Backfill any locally/server-retained snapshots missing from Firestore
          const cloudIds = new Set(cloudVersions.map((v) => v.id));
          const missingInCloud = merged.filter((item) => !cloudIds.has(item.id));
          if (missingInCloud.length > 0) {
            syncVersionListToFirestore(secId, missingInCloud).catch(() => {});
          }
        } else if (hasStoredVersionHistory(secId)) {
          // Migrate existing localStorage/server versions to Cloud Firestore subcollection
          const localHist = loadFlowVersionHistory(secId);
          if (localHist.length > 0) {
            syncVersionListToFirestore(secId, localHist).catch(() => {});
          }
        }
      })
    );

    return () => {
      unsubAccounts();
      unsubSections.forEach((u) => u());
      unsubSectionVersions.forEach((u) => u());
    };
  }, [notifySectionListeners]);

  // Also keep SSE connection to local container Express server for online presence count
  useEffect(() => {
    let isMounted = true;
    let eventSource: EventSource | null = null;

    // Fetch initial approvals from Express server on mount
    fetch('/api/org/approvals', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!isMounted || !data || !Array.isArray(data.approvals)) return;
        if (data.approvals.length > 0) {
          setApprovalRequests(data.approvals);
          saveStoredApprovals(data.approvals);
        }
      })
      .catch(() => {});

    if (typeof EventSource !== 'undefined') {
      try {
        eventSource = new EventSource('/api/org/stream');
        eventSource.addEventListener('init', (evt: MessageEvent) => {
          if (!isMounted) return;
          try {
            const data = JSON.parse(evt.data);
            if (Array.isArray(data.approvals) && data.approvals.length > 0) {
              setApprovalRequests(data.approvals);
              saveStoredApprovals(data.approvals);
            }
            if (data.versionHistories && typeof data.versionHistories === 'object') {
              for (const [secId, hist] of Object.entries(data.versionHistories)) {
                if (Array.isArray(hist) && hist.length > 0) {
                  const merged = syncSectionVersionHistoryWithRemote(secId as SectionId, hist);
                  syncVersionListToFirestore(secId as SectionId, merged).catch(() => {});
                }
              }
            }
          } catch {
            // ignore
          }
        });
        eventSource.addEventListener('full_sync', (evt: MessageEvent) => {
          if (!isMounted) return;
          try {
            const data = JSON.parse(evt.data);
            if (Array.isArray(data.approvals)) {
              setApprovalRequests(data.approvals);
              saveStoredApprovals(data.approvals);
            }
            if (data.versionHistories && typeof data.versionHistories === 'object') {
              for (const [secId, hist] of Object.entries(data.versionHistories)) {
                if (Array.isArray(hist) && hist.length > 0) {
                  const merged = syncSectionVersionHistoryWithRemote(secId as SectionId, hist);
                  syncVersionListToFirestore(secId as SectionId, merged).catch(() => {});
                }
              }
            }
          } catch {
            // ignore
          }
        });
        eventSource.addEventListener('version_history_updated', (evt: MessageEvent) => {
          if (!isMounted) return;
          try {
            const data = JSON.parse(evt.data);
            if (data.sectionId && Array.isArray(data.history)) {
              syncSectionVersionHistoryWithRemote(data.sectionId as SectionId, data.history, false, true);
            }
          } catch {
            // ignore
          }
        });
        eventSource.addEventListener('approvals_updated', (evt: MessageEvent) => {
          if (!isMounted) return;
          try {
            const data = JSON.parse(evt.data);
            if (Array.isArray(data.approvals)) {
              setApprovalRequests(data.approvals);
              saveStoredApprovals(data.approvals);
            }
          } catch {
            // ignore
          }
        });
        eventSource.addEventListener('presence', (evt: MessageEvent) => {
          if (!isMounted) return;
          try {
            const data = JSON.parse(evt.data);
            if (typeof data.activeOnlineCount === 'number') {
              setActiveOnlineCount(Math.max(1, data.activeOnlineCount));
            }
          } catch {
            // ignore
          }
        });
        eventSource.addEventListener('accounts_updated', (evt: MessageEvent) => {
          if (!isMounted) return;
          try {
            const data = JSON.parse(evt.data);
            if (Array.isArray(data.accounts) && data.accounts.length > 0) {
              const merged = ensureBuiltInAccounts(data.accounts);
              setUserAccounts(merged);
              saveStoredAccounts(merged);
            }
          } catch {
            // ignore
          }
        });
        eventSource.addEventListener('section_updated', (evt: MessageEvent) => {
          if (!isMounted) return;
          try {
            const data = JSON.parse(evt.data);
            const secId = data.sectionId as SectionId;
            const sec = data.section;
            const expectedVer = SECTION_DIAGRAM_VERSIONS[secId];
            if (
              secId &&
              sec &&
              Array.isArray(sec.nodes) &&
              sec.nodes.length > 0 &&
              Array.isArray(sec.edges) &&
              Array.isArray(sec.swimlanes) &&
              sec.diagramVersion === expectedVer
            ) {
              const payload: CloudSectionPayload = {
                nodes: sec.nodes,
                edges: sec.edges,
                swimlanes: sec.swimlanes,
                lastEditedByEmail: sec.lastEditedBy,
                updatedAt: sec.updatedAt,
                diagramVersion: sec.diagramVersion,
              };
              orgSectionsCacheRef.current[secId] = payload;
              saveProcessData(secId, payload.nodes, payload.edges, payload.swimlanes);
              notifySectionListeners(secId, payload);
            }
          } catch {
            // ignore
          }
        });
        eventSource.addEventListener('section_reset', (evt: MessageEvent) => {
          if (!isMounted) return;
          try {
            const data = JSON.parse(evt.data);
            const secId = data.sectionId as SectionId;
            if (secId) {
              delete orgSectionsCacheRef.current[secId];
              clearSavedProcessData(secId);
              notifySectionListeners(secId, null);
            }
          } catch {
            // ignore
          }
        });
      } catch {
        // ignore
      }
    }

    return () => {
      isMounted = false;
      if (eventSource) {
        eventSource.close();
      }
    };
  }, [notifySectionListeners]);

  // Sync Firebase Auth state when available
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (currentUser) => {
      setFirebaseUser(currentUser);

      if (!currentUser || !currentUser.email) {
        setAuthReady(true);
        return;
      }

      const email = currentUser.email.trim().toLowerCase();
      const isBootstrapped = email === BOOTSTRAPPED_ADMIN_EMAIL;
      const myPermId = emailToPermissionId(email);

      try {
        const userRef = doc(db, 'registered_users', currentUser.uid);
        let existingUserSnap;
        try {
          existingUserSnap = await getDoc(userRef);
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `registered_users/${currentUser.uid}`);
        }

        const safeDisplayName = sanitizeString(
          currentUser.displayName || email.split('@')[0],
          MAX_DISPLAY_NAME_LENGTH,
          'SolEn User'
        );
        const safePhotoURL = sanitizeString(currentUser.photoURL || '', MAX_PHOTO_URL_LENGTH, '');

        if (!existingUserSnap?.exists()) {
          try {
            await setDoc(userRef, {
              uid: currentUser.uid,
              email,
              displayName: safeDisplayName,
              photoURL: safePhotoURL,
              workspaceAdminEmail: BOOTSTRAPPED_ADMIN_EMAIL,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, `registered_users/${currentUser.uid}`);
          }
        } else {
          try {
            await updateDoc(userRef, {
              displayName: safeDisplayName,
              photoURL: safePhotoURL,
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, `registered_users/${currentUser.uid}`);
          }
        }

        if (isBootstrapped) {
          const adminRef = doc(db, 'admins', currentUser.uid);
          const adminSnap = await getDoc(adminRef);
          if (!adminSnap.exists()) {
            await setDoc(adminRef, {
              uid: currentUser.uid,
              sourcePermissionId: myPermId,
              grantedBy: currentUser.uid,
              createdAt: serverTimestamp(),
            });
          }

          const permRef = doc(db, 'user_permissions', myPermId);
          const permSnap = await getDoc(permRef);
          if (!permSnap.exists()) {
            await setDoc(permRef, {
              permissionId: myPermId,
              targetEmail: email,
              displayName: safeDisplayName,
              department: 'Management / Master Admin',
              role: 'admin',
              managedByUid: currentUser.uid,
              workspaceAdminEmail: BOOTSTRAPPED_ADMIN_EMAIL,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }
      } catch (err) {
        console.error('Error syncing Firebase user registration:', err);
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribeAuth();
  }, []);

  // Subscribe to cloud permissions when Firebase user is Admin
  useEffect(() => {
    if (!authReady || !firebaseUser || !firebaseUser.email) return;

    const email = firebaseUser.email.trim().toLowerCase();
    const isBootstrapped = email === BOOTSTRAPPED_ADMIN_EMAIL;
    if (!isBootstrapped) return;

    const permQuery = query(
      collection(db, 'user_permissions'),
      where('workspaceAdminEmail', '==', BOOTSTRAPPED_ADMIN_EMAIL)
    );

    const unsubAllPerms = onSnapshot(
      permQuery,
      (snapshot) => {
        const list: UserPermissionRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            permissionId: data.permissionId,
            targetEmail: data.targetEmail,
            displayName: data.displayName,
            department: data.department,
            role: data.role as UserRole,
            managedByUid: data.managedByUid,
            workspaceAdminEmail: data.workspaceAdminEmail,
            createdAt: formatTimestamp(data.createdAt),
            updatedAt: formatTimestamp(data.updatedAt),
          };
        });
        setAllPermissions(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'user_permissions');
      }
    );

    const usersQuery = query(
      collection(db, 'registered_users'),
      where('workspaceAdminEmail', '==', BOOTSTRAPPED_ADMIN_EMAIL)
    );
    const unsubRegUsers = onSnapshot(
      usersQuery,
      (snapshot) => {
        const list: RegisteredUserRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            uid: data.uid,
            email: data.email,
            displayName: data.displayName,
            photoURL: data.photoURL,
            workspaceAdminEmail: data.workspaceAdminEmail,
            createdAt: formatTimestamp(data.createdAt),
            updatedAt: formatTimestamp(data.updatedAt),
          };
        });
        setRegisteredUsers(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'registered_users');
      }
    );

    return () => {
      unsubAllPerms();
      unsubRegUsers();
    };
  }, [authReady, firebaseUser]);

  // Login with Username + Password (fetches latest accounts from Cloud Firestore first!)
  const loginWithCredentials = useCallback(
    async (usernameInput: string, passwordInput: string): Promise<boolean> => {
      setAuthError(null);
      setIsSigningIn(true);
      try {
        const cleanUser = usernameInput.trim().toLowerCase();
        const cleanPass = passwordInput;

        if (!cleanUser || !cleanPass) {
          setAuthError('กรุณากรอกรหัสผู้ใช้งาน (User) และรหัสผ่าน (Password)');
          return false;
        }

        let latestAccounts = userAccounts;

        // 1. Fetch freshest accounts directly from Cloud Firestore (shared across ais-dev and ais-pre)
        try {
          const cloudSnap = await getDocFromServer(
            doc(db, FIRESTORE_WORKSPACE_COLLECTION, FIRESTORE_ACCOUNTS_DOC_ID)
          );
          if (cloudSnap.exists()) {
            const cloudData = cloudSnap.data();
            if (Array.isArray(cloudData?.accounts) && cloudData.accounts.length > 0) {
              latestAccounts = ensureBuiltInAccounts(cloudData.accounts as AppUserAccount[]);
              setUserAccounts(latestAccounts);
              saveStoredAccounts(latestAccounts);
            }
          }
        } catch {
          // Fallback to local server or cached state
          try {
            const res = await fetch('/api/org/state', { cache: 'no-store' });
            if (res.ok) {
              const data = await res.json();
              if (Array.isArray(data.accounts) && data.accounts.length > 0) {
                latestAccounts = ensureBuiltInAccounts(data.accounts);
                setUserAccounts(latestAccounts);
                saveStoredAccounts(latestAccounts);
              }
            }
          } catch {
            // Use local state
          }
        }

        const matched = latestAccounts.find(
          (acc) =>
            acc.username.toLowerCase() === cleanUser &&
            (acc.password === cleanPass ||
              (acc.username.toLowerCase() === 'admin' &&
                (cleanPass === '$0len2026#' || cleanPass === 'admin1234')))
        );

        if (!matched) {
          setAuthError('รหัสผู้ใช้งาน (User) หรือรหัสผ่าน (Password) ไม่ถูกต้อง');
          return false;
        }

        setLocalSessionUsername(matched.username);
        localStorage.setItem(STORAGE_KEY_ACTIVE_SESSION, matched.username);
        setIsGuestMode(false);
        return true;
      } finally {
        setIsSigningIn(false);
      }
    },
    [userAccounts]
  );

  // Sign In with Google Popup
  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
      setLocalSessionUsername(null);
      localStorage.removeItem(STORAGE_KEY_ACTIVE_SESSION);
      setIsGuestMode(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('ไม่สามารถเข้าสู่ระบบด้วย Google ได้ กรุณาใช้รหัสผู้ใช้และรหัสผ่านแทน');
      }
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  // Sign Out
  const signOutUser = useCallback(async () => {
    setLocalSessionUsername(null);
    localStorage.removeItem(STORAGE_KEY_ACTIVE_SESSION);
    setIsGuestMode(false);
    setAuthError(null);
    if (firebaseUser) {
      await firebaseSignOut(auth);
    }
  }, [firebaseUser]);

  // Guest Mode (Read-Only Viewer)
  const enterGuestMode = useCallback(() => {
    setAuthError(null);
    setIsGuestMode(true);
  }, []);

  // Quick Switch User (for Master Admin testing)
  const quickSwitchUser = useCallback(
    (targetUsername: string) => {
      const found = userAccounts.find(
        (a) => a.username.toLowerCase() === targetUsername.toLowerCase()
      );
      if (!found) return;
      setLocalSessionUsername(found.username);
      localStorage.setItem(STORAGE_KEY_ACTIVE_SESSION, found.username);
      setIsGuestMode(false);
    },
    [userAccounts]
  );

  // Sync a local account to Firestore user_permissions if Firebase Admin is logged in
  const syncAccountToFirestore = useCallback(
    async (acc: AppUserAccount) => {
      if (!firebaseUser || firebaseUser.email?.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL) {
        return;
      }
      const targetEmail = usernameToSyntheticEmail(acc.username);
      const targetPermId = emailToPermissionId(targetEmail);
      const safeName = sanitizeString(acc.displayName, MAX_DISPLAY_NAME_LENGTH, acc.username);
      const safeDept = sanitizeString(acc.department, MAX_DEPARTMENT_LENGTH, 'General');
      const permRef = doc(db, 'user_permissions', targetPermId);

      try {
        const snap = await getDoc(permRef);
        if (!snap.exists()) {
          await setDoc(permRef, {
            permissionId: targetPermId,
            targetEmail,
            displayName: safeName,
            department: safeDept,
            role: acc.role,
            managedByUid: firebaseUser.uid,
            workspaceAdminEmail: BOOTSTRAPPED_ADMIN_EMAIL,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(permRef, {
            displayName: safeName,
            department: safeDept,
            role: acc.role,
            managedByUid: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          });
        }
      } catch {
        // Non-blocking cloud sync
      }
    },
    [firebaseUser]
  );

  // Create or Update User Account (Syncs immediately to Cloud Firestore + Org Server)
  const upsertUserAccount = useCallback(
    async (
      usernameInput: string,
      passwordInput: string,
      displayNameInput: string,
      departmentInput: string,
      newRole: UserRole,
      editingAccountId?: string
    ) => {
      if (!isAdmin) {
        throw new Error('เฉพาะ Master Admin เท่านั้นที่สามารถสร้างหรือแก้ไขบัญชีผู้ใช้ได้');
      }
      const cleanUsername = usernameInput.trim();
      if (!cleanUsername) {
        throw new Error('กรุณาระบุรหัสผู้ใช้งาน (User)');
      }
      if (!passwordInput.trim()) {
        throw new Error('กรุณากำหนดรหัสผ่าน (Password)');
      }

      const duplicate = userAccounts.find(
        (a) =>
          a.username.toLowerCase() === cleanUsername.toLowerCase() &&
          (!editingAccountId || a.id !== editingAccountId)
      );
      if (duplicate && editingAccountId) {
        throw new Error(`รหัสผู้ใช้งาน "${cleanUsername}" มีอยู่ในระบบแล้ว กรุณาใช้ชื่ออื่น`);
      }

      const nowStr = new Date().toLocaleString('th-TH', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

      const updatedList = [...userAccounts];
      const existingIdx = editingAccountId
        ? updatedList.findIndex((a) => a.id === editingAccountId)
        : updatedList.findIndex(
            (a) => a.username.toLowerCase() === cleanUsername.toLowerCase()
          );

      let savedAccount: AppUserAccount;
      if (existingIdx >= 0) {
        const prev = updatedList[existingIdx];
        const wasCurrentSession =
          localSessionUsername &&
          prev.username.toLowerCase() === localSessionUsername.toLowerCase();

        savedAccount = {
          ...prev,
          username: cleanUsername,
          password: passwordInput.trim(),
          displayName: sanitizeString(
            displayNameInput || prev.displayName,
            MAX_DISPLAY_NAME_LENGTH,
            cleanUsername
          ),
          department: sanitizeString(
            departmentInput || prev.department,
            MAX_DEPARTMENT_LENGTH,
            'General'
          ),
          role: prev.isMasterAdmin ? 'admin' : newRole,
          updatedAt: nowStr,
        };
        updatedList[existingIdx] = savedAccount;

        if (wasCurrentSession) {
          setLocalSessionUsername(cleanUsername);
          localStorage.setItem(STORAGE_KEY_ACTIVE_SESSION, cleanUsername);
        }
      } else {
        savedAccount = {
          id: `acc_${Date.now()}`,
          username: cleanUsername,
          password: passwordInput.trim(),
          displayName: sanitizeString(
            displayNameInput || cleanUsername,
            MAX_DISPLAY_NAME_LENGTH,
            cleanUsername
          ),
          department: sanitizeString(departmentInput, MAX_DEPARTMENT_LENGTH, 'General'),
          role: newRole,
          isMasterAdmin: false,
          updatedAt: nowStr,
        };
        updatedList.push(savedAccount);
      }

      setUserAccounts(updatedList);
      saveStoredAccounts(updatedList);
      await pushAccountsToCloudAndServer(updatedList);
      await syncAccountToFirestore(savedAccount);
    },
    [isAdmin, userAccounts, localSessionUsername, pushAccountsToCloudAndServer, syncAccountToFirestore]
  );

  // Change Role of an existing User Account by accountId
  const updateAccountRole = useCallback(
    async (accountId: string, newRole: UserRole) => {
      if (!isAdmin) {
        throw new Error('เฉพาะ Master Admin เท่านั้นที่สามารถเปลี่ยน Role ได้');
      }
      const nowStr = new Date().toLocaleString('th-TH', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

      let targetAcc: AppUserAccount | null = null;
      const updatedList = userAccounts.map((acc) => {
        if (acc.id === accountId) {
          if (acc.isMasterAdmin && acc.id === 'acc_master_admin') {
            return acc;
          }
          targetAcc = { ...acc, role: newRole, updatedAt: nowStr };
          return targetAcc;
        }
        return acc;
      });

      setUserAccounts(updatedList);
      saveStoredAccounts(updatedList);
      await pushAccountsToCloudAndServer(updatedList);
      if (targetAcc) {
        await syncAccountToFirestore(targetAcc);
      }
    },
    [isAdmin, userAccounts, pushAccountsToCloudAndServer, syncAccountToFirestore]
  );

  // Inline update of BOTH Username and Password for any account
  const updateAccountCredentials = useCallback(
    async (accountId: string, newUsername: string, newPassword: string) => {
      if (!isAdmin && user?.id !== accountId) {
        throw new Error('ไม่มีสิทธิ์แก้ไขข้อมูลผู้ใช้นี้');
      }
      const cleanUser = newUsername.trim();
      const cleanPass = newPassword.trim();
      if (!cleanUser) {
        throw new Error('รหัสผู้ใช้งาน (User) ต้องไม่เป็นค่าว่าง');
      }
      if (!cleanPass) {
        throw new Error('รหัสผ่าน (Password) ต้องไม่เป็นค่าว่าง');
      }

      const duplicate = userAccounts.find(
        (a) => a.id !== accountId && a.username.toLowerCase() === cleanUser.toLowerCase()
      );
      if (duplicate) {
        throw new Error(`รหัสผู้ใช้งาน "${cleanUser}" ซ้ำกับบัญชีอื่นในระบบ`);
      }

      const nowStr = new Date().toLocaleString('th-TH', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

      let updatedCurrentSessionUsername: string | null = null;

      const updatedList = userAccounts.map((acc) => {
        if (acc.id === accountId) {
          if (
            localSessionUsername &&
            acc.username.toLowerCase() === localSessionUsername.toLowerCase()
          ) {
            updatedCurrentSessionUsername = cleanUser;
          }
          return {
            ...acc,
            username: cleanUser,
            password: cleanPass,
            updatedAt: nowStr,
          };
        }
        return acc;
      });

      setUserAccounts(updatedList);
      saveStoredAccounts(updatedList);
      await pushAccountsToCloudAndServer(updatedList);

      if (updatedCurrentSessionUsername) {
        setLocalSessionUsername(updatedCurrentSessionUsername);
        localStorage.setItem(STORAGE_KEY_ACTIVE_SESSION, updatedCurrentSessionUsername);
      }
    },
    [isAdmin, user, userAccounts, localSessionUsername, pushAccountsToCloudAndServer]
  );

  // Delete User Account by accountId
  const deleteUserAccount = useCallback(
    async (accountId: string) => {
      if (!isAdmin) {
        throw new Error('เฉพาะ Master Admin เท่านั้นที่สามารถลบผู้ใช้ได้');
      }
      const target = userAccounts.find(
        (a) => a.id === accountId || a.username.toLowerCase() === accountId.toLowerCase()
      );
      if (!target) return;
      if (
        (target.isMasterAdmin && target.id === 'acc_master_admin') ||
        target.username.toLowerCase() === 'admin'
      ) {
        throw new Error('ไม่สามารถลบบัญชี Master Admin หลักได้');
      }

      const updatedList = userAccounts.filter(
        (acc) =>
          acc.id !== target.id &&
          acc.username.toLowerCase() !== target.username.toLowerCase()
      );
      setUserAccounts(updatedList);
      saveStoredAccounts(updatedList);
      await pushAccountsToCloudAndServer(updatedList);

      if (firebaseUser && firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL) {
        const targetEmail = usernameToSyntheticEmail(target.username);
        const targetPermId = emailToPermissionId(targetEmail);
        if (VALID_ID_REGEX.test(targetPermId)) {
          try {
            await deleteDoc(doc(db, 'user_permissions', targetPermId));
          } catch {
            // Ignore if not in Firestore
          }
        }
      }
    },
    [isAdmin, userAccounts, firebaseUser, pushAccountsToCloudAndServer]
  );

  // Save Section Flowchart directly to Cloud Firestore (/process_sections/{sectionId}) AND local Express Server
  const saveSectionFlowToCloud = useCallback(
    async (
      sectionId: SectionId,
      nodes: ProcessNode[],
      edges: ProcessEdge[],
      swimlanes: Swimlane[]
    ): Promise<boolean> => {
      if (!canEdit || !SECTION_ID_REGEX.test(sectionId)) {
        return false;
      }

      const boundedNodes = JSON.parse(
        JSON.stringify(nodes.slice(0, MAX_NODES_COUNT))
      ) as ProcessNode[];
      const boundedEdges = JSON.parse(
        JSON.stringify(edges.slice(0, MAX_EDGES_COUNT))
      ) as ProcessEdge[];
      const boundedSwimlanes = JSON.parse(
        JSON.stringify(swimlanes.slice(0, MAX_SWIMLANES_COUNT))
      ) as Swimlane[];
      if (boundedNodes.length === 0 || boundedSwimlanes.length === 0) {
        return false;
      }

      const nowDisplay = new Date().toLocaleTimeString('th-TH', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      const expectedDiagramVer = SECTION_DIAGRAM_VERSIONS[sectionId];

      const safeUid = sanitizeValidFirestoreId(
        firebaseUser?.uid || user?.uid || 'acc_master_admin',
        'acc_master_admin'
      );
      const safeEmail = sanitizeString(
        firebaseUser?.email || user?.email || user?.username || 'admin@solen.local',
        254,
        'admin@solen.local'
      );
      const safePermId = sanitizeValidFirestoreId(permissionId || 'perm_admin', 'perm_admin');

      let cloudSaved = false;

      // 1. Write directly to Google Cloud Firestore (shared between ais-dev and ais-pre!)
      try {
        const sectionRef = doc(db, 'process_sections', sectionId);
        const existingSnap = await getDoc(sectionRef);

        if (!existingSnap.exists()) {
          await setDoc(sectionRef, {
            sectionId,
            nodes: boundedNodes,
            edges: boundedEdges,
            swimlanes: boundedSwimlanes,
            diagramVersion: expectedDiagramVer,
            lastEditedByUid: safeUid,
            lastEditedByEmail: safeEmail,
            lastEditedByPermId: safePermId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(sectionRef, {
            nodes: boundedNodes,
            edges: boundedEdges,
            swimlanes: boundedSwimlanes,
            diagramVersion: expectedDiagramVer,
            lastEditedByUid: safeUid,
            lastEditedByEmail: safeEmail,
            lastEditedByPermId: safePermId,
            updatedAt: serverTimestamp(),
          });
        }
        cloudSaved = true;
      } catch (err) {
        console.warn(`Firestore section save warning for ${sectionId}:`, err);
      }

      // 2. Also update local container Express server
      try {
        const res = await fetch(`/api/org/sections/${sectionId}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nodes: boundedNodes,
            edges: boundedEdges,
            swimlanes: boundedSwimlanes,
            diagramVersion: expectedDiagramVer,
            lastEditedBy: user?.username || user?.email || 'admin',
            updatedAtDisplay: nowDisplay,
          }),
        });
        if (res.ok) {
          cloudSaved = true;
        }
      } catch {
        // Ignore if local API unreachable
      }

      sectionUpdatedAtMsRef.current[sectionId] = Date.now();
      orgSectionsCacheRef.current[sectionId] = {
        nodes: boundedNodes,
        edges: boundedEdges,
        swimlanes: boundedSwimlanes,
        lastEditedByEmail: safeEmail,
        updatedAt: nowDisplay,
        diagramVersion: expectedDiagramVer,
      };
      setLastOrgSyncTime(nowDisplay);

      return cloudSaved;
    },
    [canEdit, user, firebaseUser, permissionId]
  );

  // Load Section Flowchart from Cloud Firestore and Organization Server, picking the newest snapshot
  const loadSectionFlowFromCloud = useCallback(
    async (sectionId: SectionId): Promise<CloudSectionPayload | null> => {
      if (!SECTION_ID_REGEX.test(sectionId)) {
        return null;
      }

      const expectedDiagramVer = SECTION_DIAGRAM_VERSIONS[sectionId];
      let firestorePayload: CloudSectionPayload | null = null;
      let firestoreMs = -1;
      let serverPayload: CloudSectionPayload | null = null;
      let serverMs = -1;

      const parseTimeMs = (val: unknown): number => {
        if (!val) return 0;
        if (val instanceof Timestamp) return val.toMillis();
        if (typeof val === 'object' && typeof (val as { toMillis?: () => number }).toMillis === 'function') {
          return (val as { toMillis: () => number }).toMillis();
        }
        if (typeof val === 'string') {
          const parsed = Date.parse(val);
          return Number.isNaN(parsed) ? 0 : parsed;
        }
        return 0;
      };

      await Promise.all([
        // 1. Check Google Cloud Firestore
        (async () => {
          try {
            const sectionRef = doc(db, 'process_sections', sectionId);
            const snap = await getDoc(sectionRef);
            if (snap.exists()) {
              const data = snap.data();
              if (
                Array.isArray(data.nodes) &&
                data.nodes.length > 0 &&
                Array.isArray(data.edges) &&
                Array.isArray(data.swimlanes) &&
                data.swimlanes.length > 0 &&
                data.diagramVersion === expectedDiagramVer
              ) {
                firestoreMs = parseTimeMs(data.updatedAt);
                firestorePayload = {
                  nodes: data.nodes as ProcessNode[],
                  edges: data.edges as ProcessEdge[],
                  swimlanes: data.swimlanes as Swimlane[],
                  lastEditedByEmail: data.lastEditedByEmail as string | undefined,
                  updatedAt: formatTimestamp(data.updatedAt),
                  diagramVersion: data.diagramVersion as string | undefined,
                };
              }
            }
          } catch {
            // Ignore Firestore read error
          }
        })(),
        // 2. Check local container Express Server (which syncs with .solen_org_workspace_v10.json & /tmp)
        (async () => {
          try {
            const res = await fetch('/api/org/state', { cache: 'no-store' });
            if (res.ok) {
              const data = await res.json();
              const sec = data?.sections?.[sectionId];
              if (
                sec &&
                Array.isArray(sec.nodes) &&
                sec.nodes.length > 0 &&
                Array.isArray(sec.edges) &&
                Array.isArray(sec.swimlanes) &&
                sec.swimlanes.length > 0 &&
                sec.diagramVersion === expectedDiagramVer
              ) {
                serverMs = parseTimeMs(sec.updatedAtIso);
                serverPayload = {
                  nodes: sec.nodes,
                  edges: sec.edges,
                  swimlanes: sec.swimlanes,
                  lastEditedByEmail: sec.lastEditedBy,
                  updatedAt: sec.updatedAt,
                  diagramVersion: sec.diagramVersion,
                };
              }
            }
          } catch {
            // Ignore Express API error
          }
        })(),
      ]);

      let chosen: CloudSectionPayload | null = null;
      let chosenMs = 0;
      if (serverPayload && firestorePayload) {
        if (serverMs >= firestoreMs) {
          chosen = serverPayload;
          chosenMs = serverMs;
        } else {
          chosen = firestorePayload;
          chosenMs = firestoreMs;
        }
      } else if (serverPayload) {
        chosen = serverPayload;
        chosenMs = serverMs;
      } else if (firestorePayload) {
        chosen = firestorePayload;
        chosenMs = firestoreMs;
      }

      if (chosen) {
        if (chosenMs > (sectionUpdatedAtMsRef.current[sectionId] || 0)) {
          sectionUpdatedAtMsRef.current[sectionId] = chosenMs;
        }
        orgSectionsCacheRef.current[sectionId] = chosen;
        return chosen;
      }

      return orgSectionsCacheRef.current[sectionId] || null;
    },
    []
  );

  // Reset Section Flowchart in Cloud Firestore and Organization Server
  const resetSectionFlowInCloud = useCallback(
    async (sectionId: SectionId): Promise<boolean> => {
      if (!canEdit || !SECTION_ID_REGEX.test(sectionId)) return false;
      delete orgSectionsCacheRef.current[sectionId];
      try {
        await deleteDoc(doc(db, 'process_sections', sectionId));
      } catch {
        // Ignore if not found
      }
      try {
        await fetch(`/api/org/sections/${sectionId}`, {
          method: 'DELETE',
        });
      } catch {
        // Ignore
      }
      return true;
    },
    [canEdit]
  );

  // Sync approvals array to Cloud Firestore (/org_workspace/accounts_v10) with concurrent merge protection
  const pushApprovalsToFirestore = useCallback(
    async (
      nextApprovals: FlowApprovalRequest[],
      mergeHint?: { upserted?: FlowApprovalRequest; deletedId?: string }
    ) => {
      const safeAccounts = JSON.parse(
        JSON.stringify(ensureBuiltInAccounts(userAccounts).slice(0, 200))
      ) as AppUserAccount[];
      const actorName = sanitizeString(user?.username || 'user', 128, 'user');

      try {
        const docRef = doc(db, FIRESTORE_WORKSPACE_COLLECTION, FIRESTORE_ACCOUNTS_DOC_ID);
        let snap;
        try {
          snap = await getDocFromServer(docRef);
        } catch {
          snap = await getDoc(docRef);
        }

        // Merge with latest server approvals so two concurrent users never overwrite each other's requests
        let mergedList = [...nextApprovals];
        if (snap.exists()) {
          const serverData = snap.data();
          const serverApprovals = Array.isArray(serverData?.approvals)
            ? (serverData.approvals as FlowApprovalRequest[])
            : [];

          if (serverApprovals.length > 0) {
            const byId = new Map<string, FlowApprovalRequest>();
            // Start with server items
            for (const item of serverApprovals) {
              if (item && item.id) byId.set(item.id, item);
            }
            // Apply local list updates
            for (const item of nextApprovals) {
              if (item && item.id) {
                const existing = byId.get(item.id);
                // Prefer resolved status over pending if one side already reviewed it
                if (existing && existing.status !== 'pending' && item.status === 'pending') {
                  continue;
                }
                byId.set(item.id, item);
              }
            }
            if (mergeHint?.upserted) {
              byId.set(mergeHint.upserted.id, mergeHint.upserted);
            }
            if (mergeHint?.deletedId) {
              byId.delete(mergeHint.deletedId);
            }

            mergedList = Array.from(byId.values()).sort((a, b) => {
              const tA = a.createdAtIso || '';
              const tB = b.createdAtIso || '';
              return tB.localeCompare(tA);
            });
          }
        }

        // Keep at most 15 requests in Firestore so the document stays well below Firestore's 1MB limit
        const boundedList = mergedList.slice(0, 15);
        const safeApprovals = JSON.parse(JSON.stringify(boundedList)) as FlowApprovalRequest[];

        setApprovalRequests(safeApprovals);
        saveStoredApprovals(safeApprovals);

        if (!snap.exists()) {
          await setDoc(docRef, {
            workspaceId: FIRESTORE_ACCOUNTS_DOC_ID,
            workspaceToken: WORKSPACE_VERIFICATION_TOKEN,
            accounts: safeAccounts,
            approvals: safeApprovals,
            updatedBy: actorName,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(docRef, {
            workspaceToken: WORKSPACE_VERIFICATION_TOKEN,
            approvals: safeApprovals,
            updatedBy: actorName,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        console.warn('Firestore approvals sync warning:', err);
      }
    },
    [userAccounts, user?.username]
  );

  // Submit a Flow Change Approval Request (used by Non-Admin Users / Editors)
  const submitApprovalRequest = useCallback(
    async (params: {
      sectionId: SectionId;
      sectionCode: string;
      sectionTitle: string;
      nodes: ProcessNode[];
      edges: ProcessEdge[];
      swimlanes: Swimlane[];
      requesterNote: string;
      changesSummary: FlowChangeItem[];
      isVersionRollback?: boolean;
      targetVersionLabel?: string;
      targetVersionId?: string;
      distanceFromLatest?: number;
    }): Promise<FlowApprovalRequest> => {
      const nowStr = new Date().toLocaleString('th-TH', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });

      const normalizedSummary: FlowChangeItem[] = (params.changesSummary || [])
        .filter((ch) => ch.type !== 'node-moved')
        .map((ch, idx) => ({
          ...ch,
          id: getChangeItemKey(ch, idx),
          itemStatus: ch.itemStatus || 'pending',
        }));

      const newReq: FlowApprovalRequest = {
        id: `req_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        sectionId: params.sectionId,
        sectionCode: params.sectionCode,
        sectionTitle: params.sectionTitle,
        requesterId: user?.id || 'user_editor',
        requesterUsername: user?.username || 'Editor',
        requesterDisplayName: user?.displayName || user?.username || 'Editor',
        requesterDepartment: user?.department || 'General Team',
        requesterNote: (params.requesterNote || '').trim(),
        changesSummary: normalizedSummary,
        nodes: JSON.parse(JSON.stringify(params.nodes.slice(0, MAX_NODES_COUNT))),
        edges: JSON.parse(JSON.stringify(params.edges.slice(0, MAX_EDGES_COUNT))),
        swimlanes: JSON.parse(JSON.stringify(params.swimlanes.slice(0, MAX_SWIMLANES_COUNT))),
        status: 'pending',
        createdAt: nowStr,
        createdAtIso: new Date().toISOString(),
        isVersionRollback: params.isVersionRollback || false,
        targetVersionLabel: params.targetVersionLabel,
        targetVersionId: params.targetVersionId,
        distanceFromLatest: params.distanceFromLatest,
      };

      const nextList = [newReq, ...approvalRequests.filter((a) => a.id !== newReq.id)].slice(0, 40);
      setApprovalRequests(nextList);
      saveStoredApprovals(nextList);

      try {
        await fetch('/api/org/approvals', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ approval: newReq }),
        });
      } catch {
        // Non-blocking
      }

      await pushApprovalsToFirestore(nextList, { upserted: newReq });
      return newReq;
    },
    [user, approvalRequests, pushApprovalsToFirestore]
  );

  // Review (Approve or Reject) a Flow Change Request (Admin only)
  const reviewApprovalRequest = useCallback(
    async (
      approvalId: string,
      decision: 'approved' | 'rejected',
      reviewComment?: string
    ): Promise<FlowApprovalRequest | null> => {
      if (!isAdmin) {
        throw new Error('เฉพาะ Master Admin เท่านั้นที่สามารถอนุมัติหรือปฏิเสธคำขอได้');
      }

      const targetReq = approvalRequests.find((a) => a.id === approvalId);
      if (!targetReq) return null;

      const nowStr = new Date().toLocaleString('th-TH', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      const reviewerName = user?.displayName || user?.username || 'Master Admin';

      // Collect pending item keys so only unreviewed/pending items are merged when approving the remaining request
      const pendingKeys = new Set<string>();
      (targetReq.changesSummary || []).forEach((ch, idx) => {
        if ((ch.itemStatus || 'pending') === 'pending') {
          pendingKeys.add(getChangeItemKey(ch, idx));
        }
      });

      const isRollback = Boolean(targetReq.isVersionRollback);

      const mergedFlow =
        decision === 'approved'
          ? isRollback
            ? {
                nodes: targetReq.nodes,
                edges: targetReq.edges,
                swimlanes: targetReq.swimlanes,
              }
            : mergeApprovalRequestWithMaster(
                loadSavedNodes(targetReq.sectionId),
                loadSavedEdges(targetReq.sectionId),
                loadSavedSwimlanes(targetReq.sectionId),
                targetReq,
                pendingKeys.size > 0 ? pendingKeys : undefined
              )
          : {
              nodes: targetReq.nodes,
              edges: targetReq.edges,
              swimlanes: targetReq.swimlanes,
            };

      const updatedChangesSummary: FlowChangeItem[] = (targetReq.changesSummary || [])
        .filter((ch) => ch.type !== 'node-moved')
        .map((ch, idx) => {
          const currentStatus = ch.itemStatus || 'pending';
          if (currentStatus !== 'pending') return ch;
          return {
            ...ch,
            id: getChangeItemKey(ch, idx),
            itemStatus: decision,
            reviewedBy: reviewerName,
            reviewedAt: nowStr,
          };
        });

      const hasAnyApprovedItem =
        decision === 'approved' ||
        updatedChangesSummary.some((c) => c.itemStatus === 'approved');
      const finalRequestStatus: 'approved' | 'rejected' = hasAnyApprovedItem
        ? 'approved'
        : 'rejected';

      const updatedReq: FlowApprovalRequest = {
        ...targetReq,
        nodes: mergedFlow.nodes,
        edges: mergedFlow.edges,
        swimlanes: mergedFlow.swimlanes,
        changesSummary: updatedChangesSummary,
        status: finalRequestStatus,
        reviewedBy: reviewerName,
        reviewedAt: nowStr,
        reviewComment: (reviewComment || targetReq.reviewComment || '').trim(),
      };

      const nextList = approvalRequests.map((a) => (a.id === approvalId ? updatedReq : a));
      setApprovalRequests(nextList);
      saveStoredApprovals(nextList);

      // If approved, persist the merged flow into Master LocalStorage + Cloud Firestore + Express Server
      if (decision === 'approved') {
        saveProcessData(
          targetReq.sectionId,
          mergedFlow.nodes,
          mergedFlow.edges,
          mergedFlow.swimlanes
        );
        await saveSectionFlowToCloud(
          targetReq.sectionId,
          mergedFlow.nodes,
          mergedFlow.edges,
          mergedFlow.swimlanes
        );
        notifySectionListeners(targetReq.sectionId, {
          nodes: mergedFlow.nodes,
          edges: mergedFlow.edges,
          swimlanes: mergedFlow.swimlanes,
          lastEditedByEmail: `${targetReq.requesterDisplayName} (Approved by ${reviewerName})`,
          updatedAt: nowStr,
          diagramVersion: SECTION_DIAGRAM_VERSIONS[targetReq.sectionId],
        });

        const approvedChanges = updatedChangesSummary.filter((c) => c.itemStatus === 'approved');
        const summaryPreview =
          approvedChanges.length > 0
            ? approvedChanges.slice(0, 3).map((c) => (c.code ? `[${c.code}]` : c.title)).join(', ')
            : 'ปรับปรุงผังงาน';
        saveFlowVersionSnapshot(targetReq.sectionId, {
          authorName: `${targetReq.requesterDisplayName} (อนุมัติโดย ${reviewerName})`,
          authorRole: 'editor',
          summary: isRollback
            ? `อนุมัติคำขอย้อนคืนเวอร์ชัน ${targetReq.targetVersionLabel || ''} ของ ${targetReq.requesterDisplayName}`
            : `อนุมัติคำขอ ${targetReq.requesterDisplayName}: ${summaryPreview}`,
          nodes: mergedFlow.nodes,
          edges: mergedFlow.edges,
          swimlanes: mergedFlow.swimlanes,
          changeTags: isRollback
            ? ['Rollback', 'Approved', targetReq.requesterUsername]
            : ['Approved', targetReq.requesterUsername],
          changes: approvedChanges,
        });
      }

      try {
        await fetch(`/api/org/approvals/${approvalId}/review`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            decision,
            requestStatus: finalRequestStatus,
            reviewedBy: reviewerName,
            reviewComment: (reviewComment || targetReq.reviewComment || '').trim(),
            diagramVersion: SECTION_DIAGRAM_VERSIONS[targetReq.sectionId],
            mergedNodes: mergedFlow.nodes,
            mergedEdges: mergedFlow.edges,
            mergedSwimlanes: mergedFlow.swimlanes,
            updatedChangesSummary,
          }),
        });
      } catch {
        // Non-blocking
      }

      await pushApprovalsToFirestore(nextList, { upserted: updatedReq });
      return updatedReq;
    },
    [
      isAdmin,
      approvalRequests,
      user,
      saveSectionFlowToCloud,
      notifySectionListeners,
      pushApprovalsToFirestore,
    ]
  );

  // Review (Approve or Reject) specific individual change items within a request (Per-Item Granular Approval)
  const reviewApprovalChangeItems = useCallback(
    async (
      approvalId: string,
      itemKeys: string[],
      decision: 'approved' | 'rejected',
      reviewComment?: string
    ): Promise<FlowApprovalRequest | null> => {
      if (!isAdmin) {
        throw new Error('เฉพาะ Master Admin เท่านั้นที่สามารถอนุมัติหรือปฏิเสธรายการได้');
      }
      const targetReq = approvalRequests.find((a) => a.id === approvalId);
      if (!targetReq) return null;

      const keySet = new Set(itemKeys);
      if (keySet.size === 0) return targetReq;

      const nowStr = new Date().toLocaleString('th-TH', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      const reviewerName = user?.displayName || user?.username || 'Master Admin';

      // Only merge items that are currently pending and selected for approval
      const keysToMerge = new Set<string>();
      const updatedChangesSummary: FlowChangeItem[] = (targetReq.changesSummary || [])
        .filter((ch) => ch.type !== 'node-moved')
        .map((ch, idx) => {
          const k = getChangeItemKey(ch, idx);
          if (!keySet.has(k)) {
            return { ...ch, id: k, itemStatus: ch.itemStatus || 'pending' };
          }
          if (decision === 'approved' && (ch.itemStatus || 'pending') !== 'approved') {
            keysToMerge.add(k);
          }
          return {
            ...ch,
            id: k,
            itemStatus: decision,
            reviewedBy: reviewerName,
            reviewedAt: nowStr,
          };
        });

      let mergedFlow = {
        nodes: loadSavedNodes(targetReq.sectionId),
        edges: loadSavedEdges(targetReq.sectionId),
        swimlanes: loadSavedSwimlanes(targetReq.sectionId),
      };

      if (decision === 'approved' && keysToMerge.size > 0) {
        mergedFlow = mergeApprovalRequestWithMaster(
          mergedFlow.nodes,
          mergedFlow.edges,
          mergedFlow.swimlanes,
          targetReq,
          keysToMerge
        );
        saveProcessData(
          targetReq.sectionId,
          mergedFlow.nodes,
          mergedFlow.edges,
          mergedFlow.swimlanes
        );
        await saveSectionFlowToCloud(
          targetReq.sectionId,
          mergedFlow.nodes,
          mergedFlow.edges,
          mergedFlow.swimlanes
        );
        notifySectionListeners(targetReq.sectionId, {
          nodes: mergedFlow.nodes,
          edges: mergedFlow.edges,
          swimlanes: mergedFlow.swimlanes,
          lastEditedByEmail: `${targetReq.requesterDisplayName} (Approved ${keysToMerge.size} item(s) by ${reviewerName})`,
          updatedAt: nowStr,
          diagramVersion: SECTION_DIAGRAM_VERSIONS[targetReq.sectionId],
        });

        const approvedSpecificChanges = updatedChangesSummary.filter((c) => keysToMerge.has(c.id || ''));
        saveFlowVersionSnapshot(targetReq.sectionId, {
          authorName: `${targetReq.requesterDisplayName} (อนุมัติโดย ${reviewerName})`,
          authorRole: 'editor',
          summary: `อนุมัติจุดแก้ไข ${keysToMerge.size} รายการจาก ${targetReq.requesterDisplayName}`,
          nodes: mergedFlow.nodes,
          edges: mergedFlow.edges,
          swimlanes: mergedFlow.swimlanes,
          changeTags: ['Approved Partial', targetReq.requesterUsername],
          changes: approvedSpecificChanges,
        });
      }

      const stillHasPending = updatedChangesSummary.some(
        (c) => (c.itemStatus || 'pending') === 'pending'
      );
      const hasAnyApproved = updatedChangesSummary.some((c) => c.itemStatus === 'approved');
      const nextRequestStatus: 'pending' | 'approved' | 'rejected' = stillHasPending
        ? 'pending'
        : hasAnyApproved
        ? 'approved'
        : 'rejected';

      const updatedReq: FlowApprovalRequest = {
        ...targetReq,
        changesSummary: updatedChangesSummary,
        status: nextRequestStatus,
        reviewedBy: reviewerName,
        reviewedAt: nowStr,
        reviewComment:
          reviewComment !== undefined && reviewComment.trim()
            ? reviewComment.trim()
            : targetReq.reviewComment,
      };

      const nextList = approvalRequests.map((a) => (a.id === approvalId ? updatedReq : a));
      setApprovalRequests(nextList);
      saveStoredApprovals(nextList);

      try {
        await fetch(`/api/org/approvals/${approvalId}/review`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            decision: nextRequestStatus === 'pending' ? 'partial' : nextRequestStatus,
            requestStatus: nextRequestStatus,
            reviewedBy: reviewerName,
            reviewComment: updatedReq.reviewComment || '',
            diagramVersion: SECTION_DIAGRAM_VERSIONS[targetReq.sectionId],
            mergedNodes: decision === 'approved' ? mergedFlow.nodes : undefined,
            mergedEdges: decision === 'approved' ? mergedFlow.edges : undefined,
            mergedSwimlanes: decision === 'approved' ? mergedFlow.swimlanes : undefined,
            updatedChangesSummary,
          }),
        });
      } catch {
        // Non-blocking
      }

      await pushApprovalsToFirestore(nextList, { upserted: updatedReq });
      return updatedReq;
    },
    [
      isAdmin,
      approvalRequests,
      user,
      saveSectionFlowToCloud,
      notifySectionListeners,
      pushApprovalsToFirestore,
    ]
  );

  // Batch Approve or Reject ALL pending requests belonging to a specific User
  const reviewAllUserApprovals = useCallback(
    async (
      requesterKey: string,
      decision: 'approved' | 'rejected',
      reviewComment?: string
    ): Promise<number> => {
      if (!isAdmin) {
        throw new Error('เฉพาะ Master Admin เท่านั้นที่สามารถอนุมัติหรือปฏิเสธคำขอได้');
      }

      const cleanKey = requesterKey.trim().toLowerCase();
      const userPendingRequests = approvalRequests
        .filter(
          (r) =>
            r.status === 'pending' &&
            (r.requesterUsername.toLowerCase() === cleanKey ||
              r.requesterId.toLowerCase() === cleanKey ||
              r.requesterDisplayName.toLowerCase() === cleanKey)
        )
        // Sort oldest to newest when applying a user's sequential changes
        .sort((a, b) => (a.createdAtIso || '').localeCompare(b.createdAtIso || ''));

      if (userPendingRequests.length === 0) return 0;

      const nowStr = new Date().toLocaleString('th-TH', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      const reviewerName = user?.displayName || user?.username || 'Master Admin';

      const updatedById = new Map<string, FlowApprovalRequest>();
      const touchedSections = new Set<SectionId>();

      for (const targetReq of userPendingRequests) {
        const pendingKeys = new Set<string>();
        (targetReq.changesSummary || []).forEach((ch, idx) => {
          if ((ch.itemStatus || 'pending') === 'pending') {
            pendingKeys.add(getChangeItemKey(ch, idx));
          }
        });

        let mergedFlow = {
          nodes: targetReq.nodes,
          edges: targetReq.edges,
          swimlanes: targetReq.swimlanes,
        };

        if (decision === 'approved') {
          mergedFlow = mergeApprovalRequestWithMaster(
            loadSavedNodes(targetReq.sectionId),
            loadSavedEdges(targetReq.sectionId),
            loadSavedSwimlanes(targetReq.sectionId),
            targetReq,
            pendingKeys.size > 0 ? pendingKeys : undefined
          );
          saveProcessData(
            targetReq.sectionId,
            mergedFlow.nodes,
            mergedFlow.edges,
            mergedFlow.swimlanes
          );
          touchedSections.add(targetReq.sectionId);
        }

        const updatedChangesSummary: FlowChangeItem[] = (targetReq.changesSummary || []).map(
          (ch, idx) => {
            const currentStatus = ch.itemStatus || 'pending';
            if (currentStatus !== 'pending') return ch;
            return {
              ...ch,
              id: getChangeItemKey(ch, idx),
              itemStatus: decision,
              reviewedBy: reviewerName,
              reviewedAt: nowStr,
            };
          }
        );

        const hasAnyApproved =
          decision === 'approved' ||
          updatedChangesSummary.some((c) => c.itemStatus === 'approved');
        const finalStatus: 'approved' | 'rejected' = hasAnyApproved ? 'approved' : 'rejected';

        const updatedReq: FlowApprovalRequest = {
          ...targetReq,
          nodes: mergedFlow.nodes,
          edges: mergedFlow.edges,
          swimlanes: mergedFlow.swimlanes,
          changesSummary: updatedChangesSummary,
          status: finalStatus,
          reviewedBy: reviewerName,
          reviewedAt: nowStr,
          reviewComment: (reviewComment || targetReq.reviewComment || '').trim(),
        };

        updatedById.set(targetReq.id, updatedReq);

        try {
          await fetch(`/api/org/approvals/${targetReq.id}/review`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              decision: finalStatus,
              requestStatus: finalStatus,
              reviewedBy: reviewerName,
              reviewComment: updatedReq.reviewComment || '',
              diagramVersion: SECTION_DIAGRAM_VERSIONS[targetReq.sectionId],
              mergedNodes: mergedFlow.nodes,
              mergedEdges: mergedFlow.edges,
              mergedSwimlanes: mergedFlow.swimlanes,
              updatedChangesSummary,
            }),
          });
        } catch {
          // Non-blocking
        }
      }

      // Sync all touched sections to Cloud Firestore and notify active listeners
      for (const secId of touchedSections) {
        const finalNodes = loadSavedNodes(secId);
        const finalEdges = loadSavedEdges(secId);
        const finalSwimlanes = loadSavedSwimlanes(secId);
        await saveSectionFlowToCloud(secId, finalNodes, finalEdges, finalSwimlanes);
        notifySectionListeners(secId, {
          nodes: finalNodes,
          edges: finalEdges,
          swimlanes: finalSwimlanes,
          lastEditedByEmail: `${userPendingRequests[0].requesterDisplayName} (Approved all by ${reviewerName})`,
          updatedAt: nowStr,
          diagramVersion: SECTION_DIAGRAM_VERSIONS[secId],
        });
      }

      const nextList = approvalRequests.map((a) => updatedById.get(a.id) || a);
      setApprovalRequests(nextList);
      saveStoredApprovals(nextList);
      await pushApprovalsToFirestore(nextList);

      return userPendingRequests.length;
    },
    [
      isAdmin,
      approvalRequests,
      user,
      saveSectionFlowToCloud,
      notifySectionListeners,
      pushApprovalsToFirestore,
    ]
  );

  // Delete / Cancel an approval request (Users can only delete their own requests; Admin can delete any)
  const deleteApprovalRequest = useCallback(
    async (approvalId: string): Promise<void> => {
      const target = approvalRequests.find((a) => a.id === approvalId);
      if (!target) return;
      if (!isAdmin && !isRequestOwnedByUser(target, user)) {
        return;
      }

      const nextList = approvalRequests.filter((a) => a.id !== approvalId);
      setApprovalRequests(nextList);
      saveStoredApprovals(nextList);

      try {
        await fetch(`/api/org/approvals/${approvalId}`, {
          method: 'DELETE',
        });
      } catch {
        // Non-blocking
      }

      await pushApprovalsToFirestore(nextList, { deletedId: approvalId });
    },
    [approvalRequests, isAdmin, user, pushApprovalsToFirestore]
  );

  // Force push all User Accounts + all 6 Process Sections to Cloud Firestore & Organization Server
  const forceSyncAllSectionsToOrg = useCallback(async (): Promise<boolean> => {
    try {
      await pushAccountsToCloudAndServer(userAccounts);
      for (const secId of ALL_SECTION_IDS) {
        const n = loadSavedNodes(secId);
        const e = loadSavedEdges(secId);
        const s = loadSavedSwimlanes(secId);
        await saveSectionFlowToCloud(secId, n, e, s);
      }
      setLastOrgSyncTime(
        new Date().toLocaleTimeString('th-TH', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
      return true;
    } catch {
      return false;
    }
  }, [userAccounts, pushAccountsToCloudAndServer, saveSectionFlowToCloud]);

  return (
    <AuthContext.Provider
      value={{
        user,
        firebaseUser,
        authReady,
        role,
        canEdit,
        isAdmin,
        isGuestMode,
        userDepartment,
        permissionId,
        userAccounts,
        allPermissions,
        registeredUsers,
        authError,
        isSigningIn,
        activeOnlineCount,
        lastOrgSyncTime,
        loginWithCredentials,
        signInWithGoogle,
        signOutUser,
        enterGuestMode,
        upsertUserAccount,
        updateAccountRole,
        updateAccountCredentials,
        deleteUserAccount,
        quickSwitchUser,
        saveSectionFlowToCloud,
        loadSectionFlowFromCloud,
        resetSectionFlowInCloud,
        forceSyncAllSectionsToOrg,
        subscribeToSectionUpdates,
        approvalRequests: visibleApprovalRequests,
        pendingApprovalsCount,
        submitApprovalRequest,
        reviewApprovalRequest,
        reviewApprovalChangeItems,
        reviewAllUserApprovals,
        deleteApprovalRequest,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
