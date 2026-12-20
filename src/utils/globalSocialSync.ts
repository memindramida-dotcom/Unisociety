import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  isFirestoreQuotaPaused,
  logFirestoreError,
} from '../firebase';
import type { FeedComment, FeedPost } from '../types/feed';
import type { UserIdentity } from '../types/popsocial';
import type { FeedPopClipItem, FeedStoryItem } from '../components/feed/storiesAndClipsData';
import {
  compressImageDataUrlForCloud,
  sanitizeFirestoreDocId,
  stripUndefinedDeep,
} from './mediaPosterAndFit';
import { getPiSession } from './piIntegration';
const HUMAN_VERIFIED_STORAGE_KEY = 'unisociety_human_verified_v1';

export interface PublicProfileRecord {
  userId: string;
  visibility: 'public';
  displayName: string;
  roleTitle: string;
  bio?: string;
  avatarUrl?: string;
  piUsername?: string;
  piVerified: boolean;
  humanVerified: boolean;
  kycStatus: 'verified' | 'pending' | 'unverified';
}

export interface GlobalPostRecord {
  postId: string;
  ownerId: string;
  visibility: 'public';
  status?: 'active' | 'deleted';
  deletedAt?: number;
  createdAtMs: number;
  likesCount: number;
  commentsCount: number;
  payload: FeedPost;
}

export interface GlobalStoryRecord {
  storyId: string;
  ownerId: string;
  visibility: 'public';
  createdAtMs: number;
  payload: FeedStoryItem;
}

export interface GlobalClipRecord {
  clipId: string;
  ownerId: string;
  visibility: 'public';
  createdAtMs: number;
  payload: FeedPopClipItem;
}

interface GlobalCommentDoc {
  commentId: string;
  postId: string;
  ownerId: string;
  visibility: 'public';
  authorName: string;
  authorAvatarUrl?: string;
  text: string;
  createdAtMs: number;
}

const VALID_MIN_MS = 1600000000000;
const VALID_MAX_MS = 4102444800000;

function clampTimestampMs(value?: number): number {
  const now = Date.now();
  if (typeof value === 'number' && Number.isFinite(value) && value >= VALID_MIN_MS && value <= VALID_MAX_MS) {
    return Math.floor(value);
  }
  return now;
}

function normalizeKycStatus(
  raw: UserIdentity['kycStatus'] | undefined,
  piVerified: boolean,
  humanVerified: boolean
): 'verified' | 'pending' | 'unverified' {
  if (piVerified || humanVerified) return 'verified';
  if (raw === 'verified' || raw === 'pending' || raw === 'unverified') return raw;
  return 'unverified';
}

export function readLocalHumanVerified(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(HUMAN_VERIFIED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function isPublicPost(post: FeedPost): boolean {
  return post.privacy !== 'only-me';
}

function isPublicStory(story: FeedStoryItem): boolean {
  return !story.privacy || story.privacy === 'public';
}

/**
 * Strict Local-First Guard for Guest Mode:
 * Returns true ONLY when the user has actively signed in (Google Auth or verified Pi Network).
 * Guest visitors read immediately from Local-First storage (localStorage / IndexedDB) & P2P Mesh
 * without opening heavy automatic cloud queries on page load.
 */
export function hasSignedInCloudSession(): boolean {
  try {
    if (auth.currentUser && auth.currentUser.uid) {
      return true;
    }
  } catch {
    // Ignore auth init errors safely
  }
  const pi = getPiSession();
  return Boolean(pi?.verified && !pi.isFallback);
}

// ============================================================================
// REAL-TIME COMMUNITY SUBSCRIPTIONS (Local-First for Guests; Cloud on Login)
// ============================================================================

export function subscribePublicProfiles(
  onUpdate: (profiles: PublicProfileRecord[]) => void,
  options?: { allowGuestCloudSync?: boolean }
): Unsubscribe {
  if (isFirestoreQuotaPaused()) {
    return () => {};
  }
  if (!options?.allowGuestCloudSync && !hasSignedInCloudSession()) {
    return () => {};
  }
  const q = query(
    collection(db, 'publicProfiles'),
    where('visibility', '==', 'public'),
    limit(35)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const records: PublicProfileRecord[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as Partial<PublicProfileRecord>;
        if (!data || !data.displayName) return;
        records.push({
          userId: data.userId || docSnap.id,
          visibility: 'public',
          displayName: data.displayName,
          roleTitle: data.roleTitle || 'สมาชิก UniSociety',
          bio: data.bio,
          avatarUrl: data.avatarUrl,
          piUsername: data.piUsername,
          piVerified: Boolean(data.piVerified),
          humanVerified: Boolean(data.humanVerified),
          kycStatus:
            data.kycStatus === 'verified' || data.kycStatus === 'pending'
              ? data.kycStatus
              : 'unverified',
        });
      });
      onUpdate(records);
    },
    (error) => {
      logFirestoreError(error, OperationType.LIST, 'publicProfiles');
    }
  );
}

/**
 * Subscribes to `/globalPosts` and reports both active community posts AND tombstoned post IDs
 * (`status === 'deleted'`) so peer devices immediately purge deleted posts & their IndexedDB chunks.
 */
export function subscribeGlobalPosts(
  onUpdate: (records: GlobalPostRecord[], tombstonedIds?: string[]) => void,
  options?: { allowGuestCloudSync?: boolean }
): Unsubscribe {
  if (isFirestoreQuotaPaused()) {
    return () => {};
  }
  if (!options?.allowGuestCloudSync && !hasSignedInCloudSession()) {
    return () => {};
  }
  const q = query(
    collection(db, 'globalPosts'),
    where('visibility', '==', 'public'),
    limit(40)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const records: GlobalPostRecord[] = [];
      const tombstonedIds: string[] = [];

      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as Partial<GlobalPostRecord>;
        const resolvedPostId = data?.payload?.id || data?.postId || docSnap.id;

        if (data?.status === 'deleted') {
          if (resolvedPostId) tombstonedIds.push(resolvedPostId);
          if (docSnap.id && docSnap.id !== resolvedPostId) tombstonedIds.push(docSnap.id);
          return;
        }

        if (!data?.payload?.id) return;
        const createdAtMs = clampTimestampMs(data.createdAtMs ?? data.payload.createdAt);
        const likesCount =
          typeof data.likesCount === 'number' && Number.isFinite(data.likesCount)
            ? Math.max(0, Math.floor(data.likesCount))
            : Math.max(0, Math.floor(data.payload.likesCount ?? 0));
        const commentsCount =
          typeof data.commentsCount === 'number' && Number.isFinite(data.commentsCount)
            ? Math.max(0, Math.floor(data.commentsCount))
            : (data.payload.comments?.length ?? 0);

        records.push({
          postId: data.postId || docSnap.id,
          ownerId: data.ownerId || data.payload.authorId || '',
          visibility: 'public',
          status: 'active',
          createdAtMs,
          likesCount,
          commentsCount,
          payload: {
            ...data.payload,
            authorId: data.ownerId || data.payload.authorId,
            likesCount,
            createdAt: createdAtMs,
          },
        });
      });
      records.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(records, tombstonedIds);
    },
    (error) => {
      logFirestoreError(error, OperationType.LIST, 'globalPosts');
    }
  );
}

export function subscribeGlobalStories(
  onUpdate: (records: GlobalStoryRecord[]) => void,
  options?: { allowGuestCloudSync?: boolean }
): Unsubscribe {
  if (isFirestoreQuotaPaused()) {
    return () => {};
  }
  if (!options?.allowGuestCloudSync && !hasSignedInCloudSession()) {
    return () => {};
  }
  const q = query(
    collection(db, 'globalStories'),
    where('visibility', '==', 'public'),
    limit(25)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const cutoff = Date.now() - 24 * 60 * 60 * 1000;
      const records: GlobalStoryRecord[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as Partial<GlobalStoryRecord>;
        if (!data?.payload?.id) return;
        const createdAtMs = clampTimestampMs(data.createdAtMs ?? data.payload.createdAt);
        if (createdAtMs < cutoff) return;
        records.push({
          storyId: data.storyId || docSnap.id,
          ownerId: data.ownerId || data.payload.authorId || '',
          visibility: 'public',
          createdAtMs,
          payload: {
            ...data.payload,
            authorId: data.ownerId || data.payload.authorId,
            createdAt: createdAtMs,
          },
        });
      });
      records.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(records);
    },
    (error) => {
      logFirestoreError(error, OperationType.LIST, 'globalStories');
    }
  );
}

export function subscribeGlobalClips(
  onUpdate: (records: GlobalClipRecord[]) => void,
  options?: { allowGuestCloudSync?: boolean }
): Unsubscribe {
  if (isFirestoreQuotaPaused()) {
    return () => {};
  }
  if (!options?.allowGuestCloudSync && !hasSignedInCloudSession()) {
    return () => {};
  }
  const q = query(
    collection(db, 'globalClips'),
    where('visibility', '==', 'public'),
    limit(25)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const records: GlobalClipRecord[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as Partial<GlobalClipRecord>;
        if (!data?.payload?.id) return;
        const createdAtMs = clampTimestampMs(data.createdAtMs ?? data.payload.createdAt);
        records.push({
          clipId: data.clipId || docSnap.id,
          ownerId: data.ownerId || data.payload.authorId || '',
          visibility: 'public',
          createdAtMs,
          payload: {
            ...data.payload,
            authorId: data.ownerId || data.payload.authorId,
            createdAt: createdAtMs,
          },
        });
      });
      records.sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(records);
    },
    (error) => {
      logFirestoreError(error, OperationType.LIST, 'globalClips');
    }
  );
}

export async function fetchGlobalPostComments(postId: string): Promise<FeedComment[]> {
  if (isFirestoreQuotaPaused()) return [];
  const docId = sanitizeFirestoreDocId(postId, 'post');
  const colPath = `globalPosts/${docId}/comments`;
  try {
    const q = query(
      collection(db, 'globalPosts', docId, 'comments'),
      where('visibility', '==', 'public'),
      limit(30)
    );
    const snap = await getDocs(q);
    const comments: FeedComment[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as Partial<GlobalCommentDoc>;
      if (!data?.text || !data.authorName) return;
      comments.push({
        id: data.commentId || docSnap.id,
        authorId: data.ownerId,
        author: data.authorName,
        authorAvatar: 'ramida',
        authorAvatarUrl: data.authorAvatarUrl,
        text: data.text,
        timeAgo: 'เมื่อสักครู่',
        createdAt: clampTimestampMs(data.createdAtMs),
        likesCount: 0,
        likedByMe: false,
        replies: [],
      });
    });
    comments.sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0));
    return comments;
  } catch (error) {
    logFirestoreError(error, OperationType.LIST, colPath);
    return [];
  }
}

// ============================================================================
// REAL-TIME COMMUNITY PUBLISHERS (Verified Users Only)
// ============================================================================

export async function publishPublicProfile(
  uid: string,
  identity: UserIdentity,
  extra?: { bio?: string }
): Promise<boolean> {
  if (!uid || isFirestoreQuotaPaused()) return false;
  const docRef = doc(db, 'publicProfiles', uid);
  const docPath = `publicProfiles/${uid}`;

  try {
    const piSession = getPiSession();
    const piVerified = Boolean(piSession?.username);
    const humanVerified = readLocalHumanVerified();
    const kycStatus = normalizeKycStatus(identity.kycStatus, piVerified, humanVerified);

    let safeAvatar: string | undefined;
    if (identity.avatarUrl && !identity.avatarUrl.startsWith('blob:')) {
      safeAvatar = identity.avatarUrl.startsWith('data:')
        ? await compressImageDataUrlForCloud(identity.avatarUrl, 90_000)
        : identity.avatarUrl.slice(0, 4000);
    }

    const baseFields = stripUndefinedDeep({
      displayName: (identity.displayName || 'สมาชิก UniSociety').trim().slice(0, 120),
      roleTitle: (identity.roleTitle || 'สมาชิก UniSociety').trim().slice(0, 160),
      bio: typeof extra?.bio === 'string' ? extra.bio.trim().slice(0, 200) : undefined,
      avatarUrl: safeAvatar,
      piUsername: piSession?.username ? piSession.username.trim().slice(0, 64) : undefined,
      piVerified,
      humanVerified,
      kycStatus,
    });

    const snap = await getDoc(docRef);
    if (snap.exists()) {
      await updateDoc(docRef, {
        ...baseFields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        userId: uid,
        visibility: 'public',
        ...baseFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, docPath);
    return false;
  }
}

export async function publishGlobalPost(
  uid: string,
  preparedPost: FeedPost
): Promise<boolean> {
  if (!uid || isFirestoreQuotaPaused()) return false;
  const docId = sanitizeFirestoreDocId(preparedPost.id, 'post');
  const docRef = doc(db, 'globalPosts', docId);
  const docPath = `globalPosts/${docId}`;

  if (!isPublicPost(preparedPost)) {
    // Switching to 'only-me' writes a tombstone so peer caches immediately drop public copies
    await tombstoneGlobalPost(uid, preparedPost.id);
    return true;
  }

  try {
    const cleanPayload = stripUndefinedDeep({
      ...preparedPost,
      authorId: uid,
      isFollowing: false,
    }) as FeedPost;

    const likesCount = Math.max(0, Math.floor(cleanPayload.likesCount ?? 0));
    const commentsCount = Math.max(0, Math.floor(cleanPayload.comments?.length ?? 0));
    const createdAtMs = clampTimestampMs(cleanPayload.createdAt);

    const snap = await getDoc(docRef);
    if (snap.exists()) {
      const existingData = snap.data();
      // Respect terminal tombstone lock
      if (existingData?.status === 'deleted') return true;
      const existingOwner = existingData?.ownerId;
      if (existingOwner === uid) {
        await updateDoc(docRef, {
          payload: cleanPayload,
          likesCount,
          commentsCount,
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(docRef, {
          likesCount,
          commentsCount,
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      await setDoc(docRef, {
        postId: docId,
        ownerId: uid,
        visibility: 'public',
        status: 'active',
        createdAtMs,
        likesCount,
        commentsCount,
        payload: cleanPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, docPath);
    return false;
  }
}

export async function updateGlobalPostEngagement(
  postId: string,
  likesCount: number,
  commentsCount: number
): Promise<boolean> {
  if (!postId || isFirestoreQuotaPaused()) return false;
  const docId = sanitizeFirestoreDocId(postId, 'post');
  const docRef = doc(db, 'globalPosts', docId);
  const docPath = `globalPosts/${docId}`;
  try {
    const snap = await getDoc(docRef);
    if (!snap.exists() || snap.data()?.status === 'deleted') return false;
    await updateDoc(docRef, {
      likesCount: Math.max(0, Math.floor(likesCount)),
      commentsCount: Math.max(0, Math.floor(commentsCount)),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    logFirestoreError(error, OperationType.UPDATE, docPath);
    return false;
  }
}

export async function publishGlobalPostComment(
  uid: string,
  postId: string,
  comment: FeedComment
): Promise<boolean> {
  if (!uid || !postId || !comment?.text?.trim() || isFirestoreQuotaPaused()) return false;
  const postDocId = sanitizeFirestoreDocId(postId, 'post');
  const commentDocId = sanitizeFirestoreDocId(comment.id, 'comment');
  const commentRef = doc(db, 'globalPosts', postDocId, 'comments', commentDocId);
  const docPath = `globalPosts/${postDocId}/comments/${commentDocId}`;

  try {
    const parentSnap = await getDoc(doc(db, 'globalPosts', postDocId));
    if (!parentSnap.exists() || parentSnap.data()?.status === 'deleted') return false;

    const safeAvatar =
      comment.authorAvatarUrl && !comment.authorAvatarUrl.startsWith('blob:')
        ? comment.authorAvatarUrl.startsWith('data:')
          ? await compressImageDataUrlForCloud(comment.authorAvatarUrl, 60_000)
          : comment.authorAvatarUrl.slice(0, 4000)
        : undefined;

    const payload = stripUndefinedDeep({
      commentId: commentDocId,
      postId: postDocId,
      ownerId: uid,
      visibility: 'public',
      authorName: (comment.author || 'สมาชิก UniSociety').trim().slice(0, 120),
      authorAvatarUrl: safeAvatar,
      text: comment.text.trim().slice(0, 2000),
      createdAtMs: clampTimestampMs(comment.createdAt),
    });

    await setDoc(commentRef, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    logFirestoreError(error, OperationType.CREATE, docPath);
    return false;
  }
}

/**
 * Tombstone Deletion: Marks `/globalPosts/{postId}` with `status: "deleted"` and `deletedAt`
 * instead of silently deleting the document, so every peer device receives the tombstone
 * and immediately purges both the post and all associated media chunks from IndexedDB.
 */
export async function tombstoneGlobalPost(
  uid: string,
  postId: string,
  deletedAt = Date.now()
): Promise<boolean> {
  if (!uid || !postId || isFirestoreQuotaPaused()) return false;
  const docId = sanitizeFirestoreDocId(postId, 'post');
  const docRef = doc(db, 'globalPosts', docId);
  try {
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      if (snap.data()?.ownerId !== uid) return false;
      if (snap.data()?.status === 'deleted') return true;
      await updateDoc(docRef, {
        status: 'deleted',
        deletedAt,
        payload: {
          id: postId,
          deleted: true,
          deletedAt,
        },
        updatedAt: serverTimestamp(),
      });
      return true;
    }
    return true;
  } catch (error) {
    logFirestoreError(error, OperationType.UPDATE, `globalPosts/${docId}`);
    return false;
  }
}

export async function deleteGlobalPost(uid: string, postId: string): Promise<void> {
  await tombstoneGlobalPost(uid, postId, Date.now());
}

export async function publishGlobalStory(
  uid: string,
  preparedStory: FeedStoryItem
): Promise<boolean> {
  if (!uid || isFirestoreQuotaPaused()) return false;
  const docId = sanitizeFirestoreDocId(preparedStory.id, 'story');
  const docRef = doc(db, 'globalStories', docId);
  const docPath = `globalStories/${docId}`;

  if (!isPublicStory(preparedStory)) {
    try {
      const snap = await getDoc(docRef);
      if (snap.exists() && snap.data()?.ownerId === uid) {
        await deleteDoc(docRef);
      }
    } catch {
      // Ignore
    }
    return true;
  }

  try {
    const cleanPayload = stripUndefinedDeep({
      ...preparedStory,
      authorId: uid,
      isOwn: false,
    }) as FeedStoryItem;

    const createdAtMs = clampTimestampMs(cleanPayload.createdAt);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      if (snap.data()?.ownerId === uid) {
        await updateDoc(docRef, {
          payload: cleanPayload,
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      await setDoc(docRef, {
        storyId: docId,
        ownerId: uid,
        visibility: 'public',
        createdAtMs,
        payload: cleanPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, docPath);
    return false;
  }
}

export async function deleteGlobalStory(uid: string, storyId: string): Promise<void> {
  if (!uid || !storyId || isFirestoreQuotaPaused()) return;
  const docId = sanitizeFirestoreDocId(storyId, 'story');
  const docRef = doc(db, 'globalStories', docId);
  try {
    const snap = await getDoc(docRef);
    if (snap.exists() && snap.data()?.ownerId === uid) {
      await deleteDoc(docRef);
    }
  } catch (error) {
    logFirestoreError(error, OperationType.DELETE, `globalStories/${docId}`);
  }
}

export async function publishGlobalClip(
  uid: string,
  preparedClip: FeedPopClipItem
): Promise<boolean> {
  if (!uid || isFirestoreQuotaPaused()) return false;
  const docId = sanitizeFirestoreDocId(preparedClip.id, 'clip');
  const docRef = doc(db, 'globalClips', docId);
  const docPath = `globalClips/${docId}`;

  try {
    const cleanPayload = stripUndefinedDeep({
      ...preparedClip,
      authorId: uid,
      isFollowing: false,
    }) as FeedPopClipItem;

    const createdAtMs = clampTimestampMs(cleanPayload.createdAt);
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      if (snap.data()?.ownerId === uid) {
        await updateDoc(docRef, {
          payload: cleanPayload,
          updatedAt: serverTimestamp(),
        });
      }
    } else {
      await setDoc(docRef, {
        clipId: docId,
        ownerId: uid,
        visibility: 'public',
        createdAtMs,
        payload: cleanPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  } catch (error) {
    logFirestoreError(error, OperationType.WRITE, docPath);
    return false;
  }
}
