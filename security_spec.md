# UniSociety & PopSocial Cross-Device Sync Security Specification

## 1. Data Invariants
1. **Strict Owner Isolation (Zero-Trust):** Every document under `/users/{userId}` and its subcollections (`posts`, `stories`, `clips`, `photos`, `gallery`) is readable and writable **only** when `request.auth != null && request.auth.token.email_verified == true && request.auth.uid == userId`.
2. **Master Gate Relational Integrity:** Every subcollection write (`create`, `update`, `delete`) verifies `exists(/databases/$(database)/documents/users/$(userId))`. Orphaned subcollection records cannot exist without a parent user account document.
3. **Zero PII Exposure:** No email addresses, phone numbers, or street addresses are stored in `/users/{userId}`; `allow list` on `/users` is strictly forbidden.
4. **Immutable Ownership & Timestamps:** `ownerId` and `createdAt` (and `createdAtMs` on media items) can never be mutated after creation. All `createdAt` (on create) and `updatedAt` (on create/update) fields must equal `request.time`.
5. **No Self-Escalation:** `kycStatus` cannot be altered on `update` via client writes.
6. **Path ID & Payload Bounds:** Every document ID matches `^[a-zA-Z0-9_\-]+$` (`1..128` chars), and every string, list, and map has explicit upper size bounds to prevent resource exhaustion ("Denial of Wallet").
7. **Secure List Enforcement:** Every `allow list` rule explicitly verifies `resource.data.ownerId == request.auth.uid` (never delegating filtering to client code).
8. **Immutable Legal Consent Audit Trail (`/users/{userId}/legalConsents/{consentId}`):** Append-only subcollection requiring exact 64-char hex SHA-256 `charterContentHash`, validated `receiptId`, and `createdAt == request.time`; `update` and `delete` are permanently denied (`false`) so legal acceptance and withdrawal records are tamper-evident.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write:** Attempt `get` on `/users/userA` with `auth = null`.
2. **Unverified Email Spoofing:** Attempt `create` on `/users/userA` with `auth = { uid: 'userA', token: { email_verified: false } }`.
3. **Cross-User Read:** User `userB` attempts `get` on `/users/userA/posts/post-1`.
4. **Cross-User Ownership Spoofing:** User `userA` attempts `create` on `/users/userA/posts/post-1` with `{ ownerId: 'userB', ... }`.
5. **Shadow / Ghost Field Injection:** User `userA` attempts `create` on `/users/userA` with an unexpected field `{ isAdmin: true }`.
6. **KYC Self-Escalation Update:** User `userA` attempts `update` on `/users/userA` modifying `kycStatus` from `'pending'` to `'verified'`.
7. **Client Timestamp Forgery:** User `userA` attempts `create` on `/users/userA/stories/story-1` with a backdated `createdAt` != `request.time`.
8. **Immutable Field Mutation:** User `userA` attempts `update` on `/users/userA/posts/post-1` altering `createdAtMs` or `ownerId`.
9. **ID Poisoning Attack:** User `userA` attempts `create` on `/users/userA/posts/invalid$id!with.dots` or a 200-char document ID.
10. **Orphaned Subcollection Write:** User `userC` (whose `/users/userC` parent doc does not exist) attempts `create` on `/users/userC/posts/post-1`.
11. **Value Poisoning / Resource Exhaustion:** User `userA` attempts `update` on `/users/userA` setting `displayName` to a 500-character string or `hiddenSeedPostIds` to 150 items.
12. **Blanket Unscoped Collection Enumeration & Legal Tampering:** User `userA` attempts `list` on `/users` OR attempts `update`/`delete` on `/users/userA/legalConsents/UNI-CHARTER-2026-ABCDEF` to erase or backdate a signed consent record.
