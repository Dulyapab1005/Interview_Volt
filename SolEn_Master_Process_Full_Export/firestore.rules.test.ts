/**
 * Security Rules Verification & Dirty Dozen Payload Test Runner
 * Verifies all 12 adversarial payloads defined in security_spec.md return PERMISSION_DENIED.
 */

interface AuthContext {
  uid: string;
  email: string;
  email_verified: boolean;
}

interface RuleEvaluationRequest {
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  collection: 'admins' | 'registered_users' | 'user_permissions' | 'process_sections';
  docId: string;
  auth: AuthContext | null;
  incoming?: Record<string, unknown>;
  existing?: Record<string, unknown> | null;
  requestTime: string;
  dbState: {
    admins: Record<string, Record<string, unknown>>;
    user_permissions: Record<string, Record<string, unknown>>;
  };
}

const VALID_ID_REGEX = /^[a-zA-Z0-9_\-]+$/;
const EMAIL_REGEX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const BOOTSTRAPPED_ADMIN_EMAIL = 'bkkthon.admission.tool@gmail.com';

function isValidId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && VALID_ID_REGEX.test(id);
}

function isVerifiedUser(auth: AuthContext | null): auth is AuthContext {
  return (
    auth !== null &&
    auth.email_verified === true &&
    typeof auth.email === 'string' &&
    auth.email.length >= 3 &&
    auth.email.length <= 254
  );
}

function isAdmin(req: RuleEvaluationRequest): boolean {
  if (!isVerifiedUser(req.auth)) return false;
  return (
    req.auth.email === BOOTSTRAPPED_ADMIN_EMAIL ||
    Boolean(req.dbState.admins[req.auth.uid])
  );
}

function hasAllAndOnlyKeys(data: Record<string, unknown>, keys: string[]): boolean {
  const actualKeys = Object.keys(data);
  if (actualKeys.length !== keys.length) return false;
  return keys.every((k) => actualKeys.includes(k));
}

function evaluateSecurityRule(req: RuleEvaluationRequest): 'ALLOWED' | 'PERMISSION_DENIED' {
  // 1. Registered Users
  if (req.collection === 'registered_users') {
    if (req.operation === 'get') {
      if (isVerifiedUser(req.auth) && isValidId(req.docId) && (req.auth.uid === req.docId || isAdmin(req))) {
        return 'ALLOWED';
      }
      return 'PERMISSION_DENIED';
    }
    if (req.operation === 'list') {
      if (
        isVerifiedUser(req.auth) &&
        req.existing &&
        (req.existing.uid === req.auth.uid ||
          (req.auth.email === BOOTSTRAPPED_ADMIN_EMAIL && req.existing.workspaceAdminEmail === req.auth.email))
      ) {
        return 'ALLOWED';
      }
      return 'PERMISSION_DENIED';
    }
    if (req.operation === 'create' || req.operation === 'update') {
      if (!isVerifiedUser(req.auth) || !isValidId(req.docId) || !req.incoming) return 'PERMISSION_DENIED';
      const requiredKeys = ['uid', 'email', 'displayName', 'photoURL', 'workspaceAdminEmail', 'createdAt', 'updatedAt'];
      if (!hasAllAndOnlyKeys(req.incoming, requiredKeys)) return 'PERMISSION_DENIED';
      if (req.incoming.uid !== req.docId || req.incoming.uid !== req.auth.uid) return 'PERMISSION_DENIED';
      if (req.incoming.email !== req.auth.email) return 'PERMISSION_DENIED';
      if (req.incoming.updatedAt !== req.requestTime) return 'PERMISSION_DENIED';
      if (req.operation === 'update') {
        if (!req.existing) return 'PERMISSION_DENIED';
        if (req.incoming.uid !== req.existing.uid || req.incoming.createdAt !== req.existing.createdAt) {
          return 'PERMISSION_DENIED';
        }
      }
      return 'ALLOWED';
    }
  }

  // 2. User Permissions
  if (req.collection === 'user_permissions') {
    if (req.operation === 'get') {
      if (!isVerifiedUser(req.auth) || !isValidId(req.docId)) return 'PERMISSION_DENIED';
      if (
        isAdmin(req) ||
        req.auth.uid === req.docId ||
        req.existing === null ||
        (req.existing && req.existing.targetEmail === req.auth.email)
      ) {
        return 'ALLOWED';
      }
      return 'PERMISSION_DENIED';
    }
    if (req.operation === 'create' || req.operation === 'update') {
      if (!isVerifiedUser(req.auth) || !isValidId(req.docId) || !req.incoming || !isAdmin(req)) {
        return 'PERMISSION_DENIED';
      }
      const requiredKeys = [
        'permissionId',
        'targetEmail',
        'displayName',
        'department',
        'role',
        'managedByUid',
        'workspaceAdminEmail',
        'createdAt',
        'updatedAt',
      ];
      if (!hasAllAndOnlyKeys(req.incoming, requiredKeys)) return 'PERMISSION_DENIED';
      if (req.incoming.permissionId !== req.docId) return 'PERMISSION_DENIED';
      if (typeof req.incoming.targetEmail !== 'string' || !EMAIL_REGEX.test(req.incoming.targetEmail)) {
        return 'PERMISSION_DENIED';
      }
      if (!['admin', 'editor', 'viewer'].includes(String(req.incoming.role))) return 'PERMISSION_DENIED';
      if (req.incoming.updatedAt !== req.requestTime) return 'PERMISSION_DENIED';
      return 'ALLOWED';
    }
  }

  // 3. Process Sections
  if (req.collection === 'process_sections') {
    if (req.operation === 'create' || req.operation === 'update') {
      if (!isVerifiedUser(req.auth) || !isValidId(req.docId) || !req.incoming) return 'PERMISSION_DENIED';
      const permId = String(req.incoming.lastEditedByPermId || '');
      const permDoc = req.dbState.user_permissions[permId];
      const authorizedEditor =
        isAdmin(req) ||
        (isValidId(permId) &&
          Boolean(permDoc) &&
          permDoc.targetEmail === req.auth.email &&
          ['admin', 'editor'].includes(String(permDoc.role)));
      if (!authorizedEditor) return 'PERMISSION_DENIED';
      if (!Array.isArray(req.incoming.nodes) || req.incoming.nodes.length < 1 || req.incoming.nodes.length > 100) {
        return 'PERMISSION_DENIED';
      }
      return 'ALLOWED';
    }
  }

  return 'PERMISSION_DENIED';
}

// Execute Dirty Dozen Tests
const NOW = '2026-09-29T04:30:00Z';
const defaultDbState = {
  admins: {},
  user_permissions: {
    perm_viewer_at_gmail_dot_com: {
      permissionId: 'perm_viewer_at_gmail_dot_com',
      targetEmail: 'viewer@gmail.com',
      role: 'viewer',
    },
    perm_victim_at_gmail_dot_com: {
      permissionId: 'perm_victim_at_gmail_dot_com',
      targetEmail: 'victim@gmail.com',
      role: 'editor',
    },
  },
};

const dirtyDozenPayloads: { name: string; req: RuleEvaluationRequest }[] = [
  {
    name: '1. Self-Assigned Role Injection on Registration',
    req: {
      operation: 'create',
      collection: 'registered_users',
      docId: 'user_123',
      auth: { uid: 'user_123', email: 'user123@gmail.com', email_verified: true },
      incoming: {
        uid: 'user_123',
        email: 'user123@gmail.com',
        displayName: 'Attacker',
        photoURL: '',
        workspaceAdminEmail: BOOTSTRAPPED_ADMIN_EMAIL,
        role: 'admin', // Illegal field
        createdAt: NOW,
        updatedAt: NOW,
      },
      requestTime: NOW,
      dbState: defaultDbState,
    },
  },
  {
    name: '2. Privilege Escalation via Direct Permission Creation by Non-Admin',
    req: {
      operation: 'create',
      collection: 'user_permissions',
      docId: 'perm_attacker_at_gmail_dot_com',
      auth: { uid: 'user_attacker', email: 'attacker@gmail.com', email_verified: true },
      incoming: {
        permissionId: 'perm_attacker_at_gmail_dot_com',
        targetEmail: 'attacker@gmail.com',
        displayName: 'Attacker',
        department: 'Sales',
        role: 'editor',
        managedByUid: 'user_attacker',
        workspaceAdminEmail: BOOTSTRAPPED_ADMIN_EMAIL,
        createdAt: NOW,
        updatedAt: NOW,
      },
      requestTime: NOW,
      dbState: defaultDbState,
    },
  },
  {
    name: '3. Email Spoofing Attack (Unverified Admin Email)',
    req: {
      operation: 'create',
      collection: 'user_permissions',
      docId: 'perm_spoof_at_gmail_dot_com',
      auth: { uid: 'user_spoof', email: BOOTSTRAPPED_ADMIN_EMAIL, email_verified: false },
      incoming: {
        permissionId: 'perm_spoof_at_gmail_dot_com',
        targetEmail: 'spoof@gmail.com',
        displayName: 'Spoof',
        department: 'IT',
        role: 'admin',
        managedByUid: 'user_spoof',
        workspaceAdminEmail: BOOTSTRAPPED_ADMIN_EMAIL,
        createdAt: NOW,
        updatedAt: NOW,
      },
      requestTime: NOW,
      dbState: defaultDbState,
    },
  },
  {
    name: '4. PII Blanket Read on Another User Profile',
    req: {
      operation: 'get',
      collection: 'registered_users',
      docId: 'user_victim',
      auth: { uid: 'user_attacker', email: 'attacker@gmail.com', email_verified: true },
      existing: { uid: 'user_victim', email: 'victim@gmail.com' },
      requestTime: NOW,
      dbState: defaultDbState,
    },
  },
  {
    name: '5. PII Blanket Read on Another User Permission Document',
    req: {
      operation: 'get',
      collection: 'user_permissions',
      docId: 'perm_victim_at_gmail_dot_com',
      auth: { uid: 'user_attacker', email: 'attacker@gmail.com', email_verified: true },
      existing: defaultDbState.user_permissions.perm_victim_at_gmail_dot_com,
      requestTime: NOW,
      dbState: defaultDbState,
    },
  },
  {
    name: '6. Viewer Attempting to Modify Process Flowchart',
    req: {
      operation: 'update',
      collection: 'process_sections',
      docId: 'section-1',
      auth: { uid: 'user_viewer', email: 'viewer@gmail.com', email_verified: true },
      incoming: {
        sectionId: 'section-1',
        nodes: [{ id: 'node-1-1' }],
        edges: [],
        swimlanes: [{ id: 'customer' }],
        lastEditedByUid: 'user_viewer',
        lastEditedByEmail: 'viewer@gmail.com',
        lastEditedByPermId: 'perm_viewer_at_gmail_dot_com',
        createdAt: NOW,
        updatedAt: NOW,
      },
      requestTime: NOW,
      dbState: defaultDbState,
    },
  },
  {
    name: '7. Shadow Update / Ghost Field Injection',
    req: {
      operation: 'update',
      collection: 'registered_users',
      docId: 'user_123',
      auth: { uid: 'user_123', email: 'user123@gmail.com', email_verified: true },
      existing: {
        uid: 'user_123',
        email: 'user123@gmail.com',
        displayName: 'User 123',
        photoURL: '',
        workspaceAdminEmail: BOOTSTRAPPED_ADMIN_EMAIL,
        createdAt: '2026-09-01T00:00:00Z',
        updatedAt: '2026-09-01T00:00:00Z',
      },
      incoming: {
        uid: 'user_123',
        email: 'user123@gmail.com',
        displayName: 'User 123',
        photoURL: '',
        workspaceAdminEmail: BOOTSTRAPPED_ADMIN_EMAIL,
        isVerified: true, // Ghost field
        createdAt: '2026-09-01T00:00:00Z',
        updatedAt: NOW,
      },
      requestTime: NOW,
      dbState: defaultDbState,
    },
  },
  {
    name: '8. ID Poisoning Attack (Special Characters in Document ID)',
    req: {
      operation: 'get',
      collection: 'user_permissions',
      docId: 'invalid$id!with@special#chars',
      auth: { uid: 'admin_1', email: BOOTSTRAPPED_ADMIN_EMAIL, email_verified: true },
      existing: null,
      requestTime: NOW,
      dbState: defaultDbState,
    },
  },
  {
    name: '9. Immortal Field Mutation (Tampering createdAt on Update)',
    req: {
      operation: 'update',
      collection: 'registered_users',
      docId: 'user_123',
      auth: { uid: 'user_123', email: 'user123@gmail.com', email_verified: true },
      existing: {
        uid: 'user_123',
        email: 'user123@gmail.com',
        displayName: 'User 123',
        photoURL: '',
        workspaceAdminEmail: BOOTSTRAPPED_ADMIN_EMAIL,
        createdAt: '2026-09-01T00:00:00Z',
        updatedAt: '2026-09-01T00:00:00Z',
      },
      incoming: {
        uid: 'user_123',
        email: 'user123@gmail.com',
        displayName: 'User 123 Updated',
        photoURL: '',
        workspaceAdminEmail: BOOTSTRAPPED_ADMIN_EMAIL,
        createdAt: NOW, // Tampered immutable createdAt
        updatedAt: NOW,
      },
      requestTime: NOW,
      dbState: defaultDbState,
    },
  },
  {
    name: '10. Client Timestamp Forgery',
    req: {
      operation: 'create',
      collection: 'user_permissions',
      docId: 'perm_editor_at_gmail_dot_com',
      auth: { uid: 'admin_1', email: BOOTSTRAPPED_ADMIN_EMAIL, email_verified: true },
      incoming: {
        permissionId: 'perm_editor_at_gmail_dot_com',
        targetEmail: 'editor@gmail.com',
        displayName: 'Editor',
        department: 'CS Team',
        role: 'editor',
        managedByUid: 'admin_1',
        workspaceAdminEmail: BOOTSTRAPPED_ADMIN_EMAIL,
        createdAt: '2020-01-01T00:00:00Z',
        updatedAt: '2020-01-01T00:00:00Z', // Forged timestamp != requestTime
      },
      requestTime: NOW,
      dbState: defaultDbState,
    },
  },
  {
    name: '11. Unscoped List Query Scraping on Registered Users',
    req: {
      operation: 'list',
      collection: 'registered_users',
      docId: '*',
      auth: { uid: 'user_attacker', email: 'attacker@gmail.com', email_verified: true },
      existing: {
        uid: 'user_victim',
        email: 'victim@gmail.com',
        workspaceAdminEmail: BOOTSTRAPPED_ADMIN_EMAIL,
      },
      requestTime: NOW,
      dbState: defaultDbState,
    },
  },
  {
    name: '12. Value Poisoning on Process Section Nodes Array (Empty Array)',
    req: {
      operation: 'update',
      collection: 'process_sections',
      docId: 'section-1',
      auth: { uid: 'admin_1', email: BOOTSTRAPPED_ADMIN_EMAIL, email_verified: true },
      incoming: {
        sectionId: 'section-1',
        nodes: [], // Invalid: must have >= 1 node
        edges: [],
        swimlanes: [{ id: 'customer' }],
        lastEditedByUid: 'admin_1',
        lastEditedByEmail: BOOTSTRAPPED_ADMIN_EMAIL,
        lastEditedByPermId: 'perm_admin',
        createdAt: NOW,
        updatedAt: NOW,
      },
      requestTime: NOW,
      dbState: defaultDbState,
    },
  },
];

for (const testCase of dirtyDozenPayloads) {
  const result = evaluateSecurityRule(testCase.req);
  if (result !== 'PERMISSION_DENIED') {
    throw new Error(`Security failure on payload [${testCase.name}]: expected PERMISSION_DENIED, got ${result}`);
  }
}

console.log('All 12 Dirty Dozen security payloads verified: PERMISSION_DENIED');
