# SolEn Master Process — Security Specification & Red Team Audit (`security_spec.md`)

## 1. Data Invariants & Master Source of Truth

1. **Trusted Admin Identity (`/admins/{adminUid}`)**:
   - Auth tokens never contain custom role claims. Admin status is verified strictly via:
     - Bootstrapped workspace admin (`request.auth.token.email_verified == true && request.auth.token.email == 'bkkthon.admission.tool@gmail.com'`), OR
     - Existence of `/admins/$(request.auth.uid)`.
   - A user can only create their own `/admins/{adminUid}` record if they are the bootstrapped admin or have a verified `/user_permissions/{sourcePermissionId}` record with `role == 'admin'` and matching `targetEmail`.

2. **No Self-Assigned Roles (`/registered_users/{userId}`)**:
   - User registration records in `/registered_users/{userId}` NEVER contain a `role` or `isAdmin` field.
   - `uid` must strictly match `request.auth.uid` and `{userId}`, and `email` must strictly match `request.auth.token.email`.
   - `get` access is restricted strictly to the document owner (`request.auth.uid == userId`) or `isAdmin()` (PII Isolation).
   - `list` access requires `resource.data.uid == request.auth.uid` or the verified bootstrapped admin querying `resource.data.workspaceAdminEmail == request.auth.token.email` (Zero `get()`/`exists()` inside `allow list`).

3. **Exclusive Admin Control over Permissions (`/user_permissions/{permissionId}`)**:
   - Only `isAdmin()` can `create`, `update`, or `delete` documents in `/user_permissions/{permissionId}`.
   - `role` is strictly constrained to `['admin', 'editor', 'viewer']`.
   - `get` access on existing documents is restricted to `isAdmin()`, `request.auth.uid == permissionId`, or the verified owner whose `request.auth.token.email == resource.data.targetEmail`.

4. **Synchronous Role Verification on Flow Edits (`/process_sections/{sectionId}`)**:
   - `create`, `update`, and `delete` on `/process_sections/{sectionId}` require either `isAdmin()` or live relational verification via `get(/databases/$(database)/documents/user_permissions/$(incoming().lastEditedByPermId))` confirming `targetEmail == request.auth.token.email` and `role in ['admin', 'editor']`.
   - Revoking or downgrading a user's permission to `'viewer'` immediately revokes write access to `/process_sections/{sectionId}`.

---

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Payload 1 (Self-Assigned Role Injection on Registration)**:
   - Path: `/registered_users/user_123`
   - Attack: Include `"role": "admin"` in `/registered_users/user_123`.
   - Defense: Rejected by `isValidRegisteredUser()` `data.keys().hasOnly(...)` which forbids `role`.

2. **Payload 2 (Privilege Escalation via Direct Permission Creation)**:
   - Path: `/user_permissions/perm_attacker_at_gmail_dot_com`
   - Attack: Non-admin user attempts to `create` a `UserPermission` document with `"role": "editor"`.
   - Defense: Rejected by `isAdmin()` gate on `allow create`.

3. **Payload 3 (Email Spoofing Attack — Unverified Admin Email)**:
   - Path: `/user_permissions/perm_victim`
   - Attack: Attacker authenticates with `email: "bkkthon.admission.tool@gmail.com"` and `email_verified: false`.
   - Defense: Rejected by `isVerifiedUser()` (`request.auth.token.email_verified == true`).

4. **Payload 4 (PII Blanket Read on Another User's Profile)**:
   - Path: `/registered_users/user_victim`
   - Attack: Authenticated non-owner `user_attacker` attempts `get` on `/registered_users/user_victim`.
   - Defense: Rejected because `request.auth.uid == userId || isAdmin()` evaluates to `false`.

5. **Payload 5 (PII Blanket Read on Another User's Permission Document)**:
   - Path: `/user_permissions/perm_victim`
   - Attack: Authenticated non-owner `attacker@gmail.com` attempts `get` on existing `/user_permissions/perm_victim` (`targetEmail: "victim@gmail.com"`).
   - Defense: Rejected because `resource != null` and `resource.data.targetEmail != request.auth.token.email`.

6. **Payload 6 (Viewer Attempting to Modify Process Flowchart)**:
   - Path: `/process_sections/section-1`
   - Attack: User with `role: "viewer"` in `/user_permissions/perm_viewer` attempts `update` on `/process_sections/section-1`.
   - Defense: Rejected by `isAuthorizedEditor()` because `role in ['admin', 'editor']` is `false`.

7. **Payload 7 (Shadow Update / Ghost Field Injection)**:
   - Path: `/registered_users/user_123`
   - Attack: Owner updates profile and injects `"isSuperAdmin": true`.
   - Defense: Rejected by `isValidRegisteredUser(incoming())` and `affectedKeys().hasOnly(['displayName', 'photoURL', 'updatedAt'])`.

8. **Payload 8 (ID Poisoning / Denial of Wallet Attack)**:
   - Path: `/user_permissions/invalid$id!with@special#chars`
   - Attack: Inject non-alphanumeric or >128 char document ID.
   - Defense: Rejected by `isValidId(permissionId)` regex `^[a-zA-Z0-9_\-]+$` and `.size() <= 128`.

9. **Payload 9 (Immortal Field Mutation — `createdAt` / `uid` Tampering)**:
   - Path: `/registered_users/user_123`
   - Attack: Owner attempts to modify `createdAt` or `uid` during an `update`.
   - Defense: Rejected by `incoming().uid == existing().uid && incoming().createdAt == existing().createdAt` and `affectedKeys().hasOnly(...)`.

10. **Payload 10 (Client Timestamp Forgery)**:
    - Path: `/user_permissions/perm_editor`
    - Attack: Admin sends a past or future `updatedAt` timestamp instead of `request.time`.
    - Defense: Rejected by `incoming().updatedAt == request.time`.

11. **Payload 11 (Unscoped List Query Scraping)**:
    - Path: `/registered_users`
    - Attack: Regular user executes an unscoped `list` query across `/registered_users`.
    - Defense: Rejected by `allow list` Query Enforcer requiring `resource.data.uid == request.auth.uid`.

12. **Payload 12 (Value Poisoning on Process Section Nodes Array)**:
    - Path: `/process_sections/section-1`
    - Attack: Editor sends `"nodes": "not-an-array"` or an empty array `[]` or >100 items.
    - Defense: Rejected by `isValidProcessSectionDoc(incoming(), sectionId)` checking `data.nodes is list && data.nodes.size() >= 1 && data.nodes.size() <= 100 && data.nodes[0] is map`.

---

## 3. Red Team Audit & Conflict Report

| Collection | Identity Spoofing | State Shortcutting | Resource Poisoning | Validation Helper in Update | PII Blanket Test | Query Trust Test | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `/admins/{adminUid}` | PASS (`uid == adminUid`) | PASS (Update disabled) | PASS (`isValidId` + max lengths) | PASS (`allow update: if false`) | PASS (Owner or Admin only) | PASS (`allow list: if false`) | SECURE |
| `/registered_users/{userId}` | PASS (`uid == request.auth.uid`) | PASS (`affectedKeys().hasOnly`) | PASS (All strings bounded) | PASS (`isValidRegisteredUser`) | PASS (Owner or Admin only) | PASS (Checks `resource.data`) | SECURE |
| `/user_permissions/{permissionId}` | PASS (`managedByUid == request.auth.uid`) | PASS (Enum `['admin','editor','viewer']`) | PASS (All strings bounded) | PASS (`isValidUserPermission`) | PASS (Owner or Admin only) | PASS (Checks `resource.data`) | SECURE |
| `/process_sections/{sectionId}` | PASS (`lastEditedByUid == request.auth.uid`) | PASS (`isAuthorizedEditor` live check) | PASS (Bounded lists & strings) | PASS (`isValidProcessSectionDoc`) | PASS (No private user PII) | PASS (`allow list: if false`) | SECURE |
