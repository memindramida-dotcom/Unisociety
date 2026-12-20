/**
 * Phase 0: Payload-First Security Rules Test Specification ("Dirty Dozen")
 *
 * Verifies that all 12 adversarial payloads targeting /users/{userId} and its
 * subcollections (posts, stories, clips, photos, gallery) violate the Eight Pillars
 * invariants enforced in firestore.rules and return PERMISSION_DENIED under the
 * Firebase Rules Emulator (`@firebase/rules-unit-testing`).
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  actorUid: string | null;
  emailVerified: boolean;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
  enforcedBy: string;
}

export const DIRTY_DOZEN_SECURITY_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Read on User Profile',
    actorUid: null,
    emailVerified: false,
    operation: 'get',
    path: '/users/userA',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isOwner(userId) -> isVerifiedUser() -> request.auth != null',
  },
  {
    id: 2,
    name: 'Unverified Email Token Spoofing',
    actorUid: 'userA',
    emailVerified: false,
    operation: 'create',
    path: '/users/userA',
    payload: { ownerId: 'userA', displayName: 'Spoofed' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'request.auth.token.email_verified == true',
  },
  {
    id: 3,
    name: 'Cross-User Post Read',
    actorUid: 'userB',
    emailVerified: true,
    operation: 'get',
    path: '/users/userA/posts/post-1',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isOwner(userId) -> request.auth.uid == userId',
  },
  {
    id: 4,
    name: 'Cross-User Ownership Spoofing on Create',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'create',
    path: '/users/userA/posts/post-1',
    payload: { ownerId: 'userB', postId: 'post-1', status: 'active' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidUserPost -> data.ownerId == request.auth.uid',
  },
  {
    id: 5,
    name: 'Shadow / Ghost Field Injection (isAdmin)',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'create',
    path: '/users/userA',
    payload: { ownerId: 'userA', displayName: 'A', isAdmin: true },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidUserProfile -> data.keys().hasOnly([...])',
  },
  {
    id: 6,
    name: 'KYC Self-Escalation via Profile Update',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'update',
    path: '/users/userA',
    payload: { kycStatus: 'verified' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().kycStatus == existing().kycStatus && affectedKeys().hasOnly([...])',
  },
  {
    id: 7,
    name: 'Client Timestamp Forgery on Story Create',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'create',
    path: '/users/userA/stories/story-1',
    payload: { ownerId: 'userA', storyId: 'story-1', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().createdAt == request.time',
  },
  {
    id: 8,
    name: 'Immutable ownerId / createdAtMs Mutation on Post Update',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'update',
    path: '/users/userA/posts/post-1',
    payload: { createdAtMs: 12345 },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'incoming().createdAtMs == existing().createdAtMs',
  },
  {
    id: 9,
    name: 'ID Poisoning Attack with Invalid Characters',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'create',
    path: '/users/userA/posts/bad$id.inject',
    payload: { ownerId: 'userA', postId: 'bad$id.inject' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidId(postId) -> ^[a-zA-Z0-9_\\-]+$',
  },
  {
    id: 10,
    name: 'Orphaned Subcollection Write Without Parent User Doc',
    actorUid: 'userOrphan',
    emailVerified: true,
    operation: 'create',
    path: '/users/userOrphan/posts/post-1',
    payload: { ownerId: 'userOrphan', postId: 'post-1', status: 'active' },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'hasParentUser(userId) -> exists(/databases/$(database)/documents/users/$(userId))',
  },
  {
    id: 11,
    name: 'Value Poisoning / Oversized Display Name (> 120 chars)',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'update',
    path: '/users/userA',
    payload: { displayName: 'x'.repeat(500) },
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'isValidUserProfile -> data.displayName.size() <= 120',
  },
  {
    id: 12,
    name: 'Blanket Collection Enumeration on /users',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'list',
    path: '/users',
    expected: 'PERMISSION_DENIED',
    enforcedBy: 'match /users/{userId} -> allow list: if false',
  },
];
