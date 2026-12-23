import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  isFirestoreQuotaError,
  isFirestoreQuotaPaused,
  logFirestoreError,
  markFirestoreQuotaPaused,
  resetFirestoreQuotaPaused,
  signInWithGoogleAccount,
  signOutGoogleAccount,
} from '../firebase';
import { DEFAULT_USER_IDENTITY } from '../config/popsocialData';
import { INITIAL_FEED_POSTS } from '../config/feedMockData';
import type {
  ArchivedFeedPost,
  CustomPhotoAlbum,
  FeedPost,
  ProfileGalleryStore,
  ProfilePhotoItem,
  SystemAlbumEngagement,
} from '../types/feed';
import type { UserIdentity } from '../types/popsocial';
import {
  INITIAL_ARCHIVED_STORIES,
  INITIAL_POPCLIPS,
  INITIAL_STORIES,
  isStoryOlderThan24h,
  loadPopClipsFromStorage,
  loadStoriesFromStorage,
  loadStoryArchiveFromStorage,
  savePopClipsToStorage,
  saveStoriesToStorage,
  saveStoryArchiveToStorage,
  type FeedPopClipItem,
  type FeedStoryItem,
  type StoryPrivacyLevel,
} from '../components/feed/storiesAndClipsData';
import {
  FEED_ARCHIVE_STORAGE_KEY,
  FEED_POSTS_STORAGE_KEY,
  loadArchivedPostsFromStorage,
  loadFeedPostsFromStorage,
  movePostToArchiveStorage,
  movePostToTrashStorage,
  removePostFromArchiveStorage,
  removePostFromTrashStorage,
  saveFeedPostsToStorage,
} from '../utils/feedMediaStorage';
import {
  PROFILE_GALLERY_STORAGE_KEY,
  loadProfileGalleryFromStorage,
  saveProfileGalleryToStorage,
} from '../utils/profileGalleryStorage';
import {
  MAX_FIRESTORE_DOC_ESTIMATE_CHARS,
  MAX_FIRESTORE_IMAGE_CHARS,
  MAX_FIRESTORE_VIDEO_CHARS,
  compressImageDataUrlForCloud,
  sanitizeFirestoreDocId,
  stripUndefinedDeep,
} from '../utils/mediaPosterAndFit';
import {
  base64ChunksToBlob,
  blobToBase64Chunks,
  clearCloudVideoHydrationFailed,
  dataUrlToBlob,
  deleteLocalVideoBlob,
  getCachedLocalVideoUrl,
  loadLocalVideoEntry,
  markCloudVideoHydrationFailed,
  saveLocalVideoBlob,
} from '../utils/localVideoStore';
import {
  deleteGlobalStory,
  fetchGlobalPostComments,
  publishGlobalClip,
  publishGlobalPost,
  publishGlobalPostComment,
  publishGlobalStory,
  publishPublicProfile,
  readLocalHumanVerified,
  subscribeGlobalClips,
  subscribeGlobalPosts,
  subscribeGlobalStories,
  subscribePublicProfiles,
  tombstoneGlobalPost,
  updateGlobalPostEngagement,
  type PublicProfileRecord,
} from '../utils/globalSocialSync';
import {
  purgeChunksByEntityId,
  runCacheMaintenance,
} from '../utils/chunkedMedia';
import { uniSocietyMeshHub } from '../services/UniSocietyMeshHub';
import {
  loadOwnerProfileIntro,
  saveOwnerProfileIntro,
  type ProfileIntroDetails,
} from '../components/profile/profileExtrasStorage';
import { updateLiveSystemContext } from '../utils/liveSystemContext';
import { getPiSession, subscribePiSession } from '../utils/piIntegration';
import {
  getPermanentVerifiedAccount,
  savePermanentVerifiedAccount,
  saveVerificationMeta,
  subscribeVerifiedAccount,
  type SyncedAccountProfile,
  type VerifiedAccountRecord,
} from '../utils/mobileVerifyClient';

const PROFILE_IDENTITY_STORAGE_PREFIX = 'unisociety_profile_identity_v1:';

interface LocalProfileIdentityOverride {
  displayName?: string;
  roleTitle?: string;
  bio?: string;
  intro?: ProfileIntroDetails;
  updatedAt: number;
}

function loadLocalProfileOverride(userId: string): LocalProfileIdentityOverride | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw =
      window.localStorage.getItem(`${PROFILE_IDENTITY_STORAGE_PREFIX}${userId}`) ??
      (userId !== 'local-owner'
        ? window.localStorage.getItem(`${PROFILE_IDENTITY_STORAGE_PREFIX}local-owner`)
        : null);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalProfileIdentityOverride>;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName : undefined,
      roleTitle: typeof parsed.roleTitle === 'string' ? parsed.roleTitle : undefined,
      bio: typeof parsed.bio === 'string' ? parsed.bio : undefined,
      intro: parsed.intro,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

function saveLocalProfileOverride(userId: string, data: LocalProfileIdentityOverride): void {
  if (typeof window === 'undefined') return;
  try {
    const serialized = JSON.stringify(data);
    window.localStorage.setItem(`${PROFILE_IDENTITY_STORAGE_PREFIX}${userId}`, serialized);
    if (userId !== 'local-owner') {
      window.localStorage.setItem(`${PROFILE_IDENTITY_STORAGE_PREFIX}local-owner`, serialized);
    }
  } catch {
    // Ignore storage quota errors safely
  }
}

const SEED_POST_IDS = new Set(INITIAL_FEED_POSTS.map((p) => p.id));
const SEED_STORY_IDS = new Set(INITIAL_STORIES.map((s) => s.id));
const SEED_ARCHIVED_STORY_IDS = new Set(INITIAL_ARCHIVED_STORIES.map((s) => s.id));
const SEED_CLIP_IDS = new Set(INITIAL_POPCLIPS.map((c) => c.id));

interface CloudUserProfileDoc {
  ownerId: string;
  displayName: string;
  roleTitle: string;
  followerSummary: string;
  kycStatus: UserIdentity['kycStatus'];
  bio?: string;
  intro?: ProfileIntroDetails;
  avatarUrl?: string;
  coverUrl?: string;
  hiddenSeedPostIds?: string[];
  hiddenSeedStoryIds?: string[];
}

interface CloudPostDoc {
  ownerId: string;
  postId: string;
  status: 'active' | 'archived' | 'trashed' | 'deleted';
  createdAtMs: number;
  archivedAtMs?: number;
  trashedAtMs?: number;
  deletedAtMs?: number;
  payload: FeedPost;
}

interface CloudStoryDoc {
  ownerId: string;
  storyId: string;
  bucket: 'active' | 'archived';
  createdAtMs: number;
  archivedAtMs?: number;
  payload: FeedStoryItem;
}

interface CloudClipDoc {
  ownerId: string;
  clipId: string;
  createdAtMs: number;
  payload: FeedPopClipItem;
}

interface CloudPhotoDoc {
  ownerId: string;
  photoId: string;
  kind: 'profile' | 'cover' | 'album';
  albumId?: string;
  url: string;
  caption?: string;
  privacy: ProfilePhotoItem['privacy'];
  createdAtMs: number;
}

interface CloudGalleryMetaDoc {
  ownerId: string;
  customAlbums: Array<Omit<CustomPhotoAlbum, 'photos'>>;
  systemEngagement: Record<'profile' | 'cover' | 'uploads', SystemAlbumEngagement>;
}

const mergeUniqueStoriesById = (
  incoming: FeedStoryItem[],
  existing: FeedStoryItem[]
): FeedStoryItem[] => {
  const seen = new Set<string>();
  const result: FeedStoryItem[] = [];
  for (const item of [...incoming, ...existing]) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      result.push(item);
    }
  }
  return result;
};

type CloudVideoUploader = (
  mediaId: string,
  sourceUrl: string
) => Promise<{ cloudVideoId: string; cloudVideoChunks: number; cloudVideoMime: string } | null>;

/**
 * Prepares a FeedPost for Firestore persistence within the 1MB document limit:
 * - Compresses inline images cleanly so they load identically across Desktop & Mobile.
 * - Keeps inline videos <= 580 KB directly, OR uploads videos up to 8 MB into owner-scoped
 *   Firestore mediaChunks so real playable video syncs across Desktop & Mobile.
 * - NEVER overwrites a video's `url` with a JPEG poster image (poster stays in `posterUrl`).
 */
async function preparePostForCloud(
  post: FeedPost,
  uploadVideoChunks?: CloudVideoUploader
): Promise<FeedPost> {
  const mediaList = Array.isArray(post.media) ? post.media : undefined;
  let preparedMedia: FeedPost['media'] = undefined;

  if (mediaList && mediaList.length > 0) {
    const imageCount = mediaList.filter((item) => item.kind === 'image').length;
    // Smart per-photo byte budget: 1-3 photos stay razor-sharp HD (200-220 KB),
    // 4-10 photos scale cleanly so ALL photos fit inside ONE Firestore document (< 760 KB)
    const perImageBudget = Math.max(
      48_000,
      Math.floor(Math.min(220_000, 600_000 / Math.max(1, imageCount)))
    );
    preparedMedia = await Promise.all(
      mediaList.map(async (item) => {
        const cleanPoster = item.posterUrl
          ? await compressImageDataUrlForCloud(item.posterUrl, 70_000)
          : undefined;

        if (item.kind === 'image') {
          // Convert ANY blob:, webp, png, or oversized image into a universally supported JPEG data URL
          const compressed = await compressImageDataUrlForCloud(item.url, perImageBudget);
          const finalUrl = compressed || cleanPoster || '';
          return {
            ...item,
            url: finalUrl,
            posterUrl: cleanPoster,
            isSessionOnly: !finalUrl,
          };
        }

        // Video item: keep playable small inline video OR upload real chunks for cross-device playback
        const isSmallInlineVideo =
          item.url.startsWith('data:video/') && item.url.length <= MAX_FIRESTORE_VIDEO_CHARS;
        if (isSmallInlineVideo) {
          return {
            ...item,
            posterUrl: cleanPoster,
            isSessionOnly: false,
          };
        }

        if (item.cloudVideoId && item.cloudVideoChunks && item.cloudVideoChunks > 0) {
          return {
            ...item,
            url: '',
            posterUrl: cleanPoster,
            isSessionOnly: false,
          };
        }

        if (uploadVideoChunks) {
          const uploaded = await uploadVideoChunks(item.id, item.url);
          if (uploaded) {
            return {
              ...item,
              url: '',
              posterUrl: cleanPoster,
              cloudVideoId: uploaded.cloudVideoId,
              cloudVideoChunks: uploaded.cloudVideoChunks,
              cloudVideoMime: uploaded.cloudVideoMime,
              isSessionOnly: false,
            };
          }
        }

        // Video exceeds 8 MB cloud chunk cap: keep video kind & posterUrl (never fake JPEG as video url)
        return {
          ...item,
          url: '',
          posterUrl: cleanPoster,
          isSessionOnly: true,
        };
      })
    );
    preparedMedia = preparedMedia.filter(
      (m) => Boolean(m.url || m.posterUrl || m.cloudVideoId || m.kind === 'video')
    );
    if (preparedMedia.length === 0) preparedMedia = undefined;
  }

  let uploadedMediaUrl = post.uploadedMediaUrl;
  if (uploadedMediaUrl) {
    if (uploadedMediaUrl.startsWith('blob:') || uploadedMediaUrl.startsWith('data:image/')) {
      const converted = await compressImageDataUrlForCloud(uploadedMediaUrl, 200_000);
      uploadedMediaUrl = converted || undefined;
    } else if (uploadedMediaUrl.length > MAX_FIRESTORE_VIDEO_CHARS) {
      uploadedMediaUrl = undefined;
    }
  }

  let authorAvatarUrl = post.authorAvatarUrl;
  if (authorAvatarUrl?.startsWith('blob:') || authorAvatarUrl?.startsWith('data:image/')) {
    const compressedAvatar = await compressImageDataUrlForCloud(authorAvatarUrl, 40_000);
    authorAvatarUrl = compressedAvatar || undefined;
  }

  // Sanitize attached musicTrack so ephemeral blob: or oversized inline audio data URLs
  // NEVER cause Firestore 1 MiB write rejection on photo+music posts
  let sanitizedMusicTrack = post.musicTrack;
  if (sanitizedMusicTrack) {
    let cleanAudioUrl = sanitizedMusicTrack.audioUrl;
    if (
      cleanAudioUrl &&
      (cleanAudioUrl.startsWith('blob:') ||
        (cleanAudioUrl.startsWith('data:') && cleanAudioUrl.length > 120_000))
    ) {
      cleanAudioUrl = undefined;
    }
    let cleanArtworkUrl = sanitizedMusicTrack.artworkUrl;
    if (cleanArtworkUrl?.startsWith('blob:') || cleanArtworkUrl?.startsWith('data:image/')) {
      cleanArtworkUrl = (await compressImageDataUrlForCloud(cleanArtworkUrl, 28_000)) || undefined;
    }
    sanitizedMusicTrack = {
      ...sanitizedMusicTrack,
      audioUrl: cleanAudioUrl,
      artworkUrl: cleanArtworkUrl,
    };
  }

  const sanitizedComments = (post.comments ?? []).map((c) => ({
    ...c,
    imageUrl: c.imageUrl?.startsWith('blob:') ? undefined : c.imageUrl,
  }));

  let candidateDoc = stripUndefinedDeep({
    ...post,
    authorAvatarUrl,
    musicTrack: sanitizedMusicTrack,
    media: preparedMedia,
    uploadedMediaUrl,
    comments: sanitizedComments,
    hashtags: Array.isArray(post.hashtags) ? post.hashtags.slice(0, 30) : [],
  });

  // Final Total-Document Size Guard: guarantee serialized payload ALWAYS stays comfortably below Firestore's 1 MiB cap
  if (candidateDoc.media && candidateDoc.media.length > 0) {
    const serializedSize = JSON.stringify(candidateDoc).length;
    if (serializedSize > MAX_FIRESTORE_DOC_ESTIMATE_CHARS) {
      const imageItems = candidateDoc.media.filter((m) => m.kind === 'image' && m.url);
      if (imageItems.length > 0) {
        const nonImageBytes = Math.max(
          20_000,
          serializedSize - imageItems.reduce((sum, m) => sum + m.url.length, 0)
        );
        const remainingForImages = Math.max(
          imageItems.length * 22_000,
          MAX_FIRESTORE_DOC_ESTIMATE_CHARS - nonImageBytes - 20_000
        );
        const tightPerImageBudget = Math.max(
          20_000,
          Math.floor(remainingForImages / imageItems.length)
        );
        const tightenedMedia = await Promise.all(
          candidateDoc.media.map(async (item) => {
            if (item.kind !== 'image' || !item.url) return item;
            const smaller = await compressImageDataUrlForCloud(item.url, tightPerImageBudget);
            return smaller ? { ...item, url: smaller } : item;
          })
        );
        candidateDoc = stripUndefinedDeep({
          ...candidateDoc,
          media: tightenedMedia,
        });
      }
    }
  }

  return candidateDoc;
}

async function prepareStoryForCloud(
  story: FeedStoryItem,
  uploadVideoChunks?: CloudVideoUploader
): Promise<FeedStoryItem> {
  const cleanPoster = story.posterUrl
    ? await compressImageDataUrlForCloud(story.posterUrl, 140_000)
    : undefined;

  let mediaUrl = story.mediaUrl;
  let cloudVideoId = story.cloudVideoId;
  let cloudVideoChunks = story.cloudVideoChunks;
  let cloudVideoMime = story.cloudVideoMime;

  if (story.mediaKind === 'image' && mediaUrl) {
    if (mediaUrl.startsWith('blob:') || mediaUrl.startsWith('data:image/')) {
      const converted = await compressImageDataUrlForCloud(mediaUrl, MAX_FIRESTORE_IMAGE_CHARS);
      mediaUrl = converted || undefined;
    }
  } else if (story.mediaKind === 'video') {
    const isSmallInline =
      Boolean(mediaUrl && mediaUrl.startsWith('data:video/') && mediaUrl.length <= MAX_FIRESTORE_VIDEO_CHARS);
    if (!isSmallInline) {
      if (!cloudVideoId && uploadVideoChunks && mediaUrl) {
        const uploaded = await uploadVideoChunks(story.id, mediaUrl);
        if (uploaded) {
          cloudVideoId = uploaded.cloudVideoId;
          cloudVideoChunks = uploaded.cloudVideoChunks;
          cloudVideoMime = uploaded.cloudVideoMime;
        }
      }
      mediaUrl = undefined;
    }
  }

  let authorAvatarUrl = story.authorAvatarUrl;
  if (authorAvatarUrl?.startsWith('blob:') || authorAvatarUrl?.startsWith('data:image/')) {
    authorAvatarUrl = (await compressImageDataUrlForCloud(authorAvatarUrl, 85_000)) || undefined;
  }

  return stripUndefinedDeep({
    ...story,
    mediaUrl,
    posterUrl: cleanPoster,
    cloudVideoId,
    cloudVideoChunks,
    cloudVideoMime,
    authorAvatarUrl,
  });
}

async function prepareClipForCloud(
  clip: FeedPopClipItem,
  uploadVideoChunks?: CloudVideoUploader
): Promise<FeedPopClipItem> {
  const cleanPoster = clip.posterUrl
    ? await compressImageDataUrlForCloud(clip.posterUrl, 140_000)
    : undefined;

  let mediaUrl = clip.mediaUrl;
  let cloudVideoId = clip.cloudVideoId;
  let cloudVideoChunks = clip.cloudVideoChunks;
  let cloudVideoMime = clip.cloudVideoMime;

  if (clip.mediaKind === 'video') {
    const isSmallInline =
      Boolean(mediaUrl && mediaUrl.startsWith('data:video/') && mediaUrl.length <= MAX_FIRESTORE_VIDEO_CHARS);
    if (!isSmallInline) {
      if (!cloudVideoId && uploadVideoChunks && mediaUrl) {
        const uploaded = await uploadVideoChunks(clip.id, mediaUrl);
        if (uploaded) {
          cloudVideoId = uploaded.cloudVideoId;
          cloudVideoChunks = uploaded.cloudVideoChunks;
          cloudVideoMime = uploaded.cloudVideoMime;
        }
      }
      mediaUrl = undefined;
    }
  } else if (clip.mediaKind === 'image' && mediaUrl) {
    if (mediaUrl.startsWith('blob:') || mediaUrl.startsWith('data:image/')) {
      const converted = await compressImageDataUrlForCloud(mediaUrl, MAX_FIRESTORE_IMAGE_CHARS);
      mediaUrl = converted || undefined;
    }
  }

  return stripUndefinedDeep({
    ...clip,
    mediaUrl,
    posterUrl: cleanPoster,
    cloudVideoId,
    cloudVideoChunks,
    cloudVideoMime,
  });
}

export interface AccountSyncContextValue {
  // Authentication & Cloud Sync state
  authReady: boolean;
  authUser: User | null;
  isCloudSynced: boolean;
  isSigningIn: boolean;
  syncError: string | null;
  clearSyncError: () => void;
  signInWithGoogle: () => Promise<boolean>;
  signOutAccount: () => Promise<void>;

  // Unified live user identity (synced across Desktop, Mobile, Sidebar, Hub, Feed, Stories & Profile)
  currentUserId: string;
  effectiveUser: UserIdentity;
  verifiedAccount: VerifiedAccountRecord | null;
  applyApprovedDeviceProfile: (profile: SyncedAccountProfile, sessionToken: string) => void;
  coverPhotoUrl?: string;
  isOwnPost: (post: FeedPost) => boolean;
  publicProfiles: PublicProfileRecord[];
  globalPostsCount: number;
  syncPublicProfileNow: () => Promise<boolean>;
  updateUserProfileIdentity: (patch: {
    displayName?: string;
    roleTitle?: string;
    bio?: string;
    intro?: ProfileIntroDetails;
  }) => Promise<boolean>;

  // Unified Feed Posts, Archive & Trash state
  posts: FeedPost[];
  archivedPosts: ArchivedFeedPost[];
  setPostsSynced: (updater: FeedPost[] | ((prev: FeedPost[]) => FeedPost[])) => void;
  upsertPost: (post: FeedPost, prependIfNew?: boolean) => Promise<boolean>;
  togglePinPost: (postId: string) => void;
  hidePost: (post: FeedPost) => void;
  archivePost: (post: FeedPost) => void;
  restoreArchivedPost: (postId: string) => void;
  trashPost: (post: FeedPost) => void;
  restoreTrashedPost: (post: FeedPost, restoreIndex?: number) => void;
  deleteArchivedPostPermanently: (postId: string) => void;

  // Unified Stories (24h active Feed), Story Archive (คลังสตอรี่) & PopClips state
  stories: FeedStoryItem[];
  archivedStories: FeedStoryItem[];
  clips: FeedPopClipItem[];
  publishStories: (newStories: FeedStoryItem[]) => void;
  updateStoryPrivacy: (storyId: string, privacy: StoryPrivacyLevel) => void;
  archiveStoryEarly: (storyId: string) => void;
  deleteActiveStory: (storyId: string) => void;
  deleteArchivedStory: (storyId: string) => void;
  repostArchivedStory: (archivedStory: FeedStoryItem) => void;
  addPopClip: (clip: FeedPopClipItem) => void;
  updatePopClip: (clip: FeedPopClipItem) => void;

  // Unified Profile Gallery Store (Profile Photos, Cover Photos, Custom Albums & Engagement)
  galleryStore: ProfileGalleryStore;
  updateGalleryStore: (updater: (prev: ProfileGalleryStore) => ProfileGalleryStore) => void;
  addSyncedProfilePhoto: (
    kind: 'profile' | 'cover' | 'album',
    photo: ProfilePhotoItem,
    albumId?: string
  ) => void;
  deleteSyncedProfilePhoto: (
    kind: 'profile' | 'cover' | 'album',
    photoId: string,
    albumId?: string
  ) => void;
}

const AccountSyncContext = createContext<AccountSyncContextValue | null>(null);

export const AccountSyncProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [cloudProfile, setCloudProfile] = useState<CloudUserProfileDoc | null>(null);
  const [publicProfiles, setPublicProfiles] = useState<PublicProfileRecord[]>([]);
  const [globalPostsCount, setGlobalPostsCount] = useState<number>(0);
  const [piSessionTick, setPiSessionTick] = useState<number>(0);
  const [verifiedAccount, setVerifiedAccount] = useState<VerifiedAccountRecord | null>(() =>
    getPermanentVerifiedAccount()
  );
  const globalPostIdsRef = useRef<Set<string>>(new Set());
  const fetchedGlobalCommentsCountRef = useRef<Map<string, number>>(new Map());

  // Unified single-source-of-truth state initialized instantaneously from local cache
  const [posts, setPosts] = useState<FeedPost[]>(() =>
    loadFeedPostsFromStorage(INITIAL_FEED_POSTS)
  );
  const [archivedPosts, setArchivedPosts] = useState<ArchivedFeedPost[]>(() =>
    loadArchivedPostsFromStorage()
  );
  const [galleryStore, setGalleryStore] = useState<ProfileGalleryStore>(() =>
    loadProfileGalleryFromStorage()
  );

  // Initial story bundle with 24h lifecycle sweep
  const initialStoriesBundle = useMemo(() => {
    const loadedStories = loadStoriesFromStorage();
    const loadedArchive = loadStoryArchiveFromStorage();
    const now = Date.now();
    const active: FeedStoryItem[] = [];
    const expiredOwn: FeedStoryItem[] = [];
    for (const s of loadedStories) {
      if (s.isOwn && isStoryOlderThan24h(s, now)) {
        expiredOwn.push({ ...s, archivedAt: s.archivedAt ?? now });
      } else {
        active.push(s);
      }
    }
    return {
      stories: active,
      archived: mergeUniqueStoriesById(expiredOwn, loadedArchive),
    };
  }, []);

  const [stories, setStories] = useState<FeedStoryItem[]>(initialStoriesBundle.stories);
  const [archivedStories, setArchivedStories] = useState<FeedStoryItem[]>(
    initialStoriesBundle.archived
  );
  const [clips, setClips] = useState<FeedPopClipItem[]>(() => loadPopClipsFromStorage());

  // Track which doc IDs already exist in Firestore so we use exact create vs update calls
  const parentReadyUidRef = useRef<string | null>(null);
  const parentReadyPromiseRef = useRef<Promise<boolean> | null>(null);
  const syncedUidRef = useRef<string | null>(null);
  const knownPostDocIdsRef = useRef<Set<string>>(new Set());
  // Tracks newly created/edited posts currently uploading to Firestore so an intermediate
  // sync never erases a fresh post before its media chunks & doc write complete.
  const pendingCloudPostsRef = useRef<Map<string, FeedPost>>(new Map());
  const knownStoryDocIdsRef = useRef<Set<string>>(new Set());
  const knownClipDocIdsRef = useRef<Set<string>>(new Set());
  const knownPhotoDocIdsRef = useRef<Set<string>>(new Set());
  const galleryMetaExistsRef = useRef<boolean>(false);
  const hiddenSeedPostsRef = useRef<Set<string>>(new Set());
  const hiddenSeedStoriesRef = useRef<Set<string>>(new Set());
  const uploadedCloudVideoIdsRef = useRef<Set<string>>(new Set());
  const hydratingCloudVideoIdsRef = useRef<Set<string>>(new Set());
  const failedCloudVideoIdsRef = useRef<Set<string>>(new Set());

  // Latest local state refs for safe async cloud writes & initial migration without re-subscribing
  const postsRef = useRef(posts);
  postsRef.current = posts;
  const archivedPostsRef = useRef(archivedPosts);
  archivedPostsRef.current = archivedPosts;
  const storiesRef = useRef(stories);
  storiesRef.current = stories;
  const archivedStoriesRef = useRef(archivedStories);
  archivedStoriesRef.current = archivedStories;
  const clipsRef = useRef(clips);
  clipsRef.current = clips;
  const galleryStoreRef = useRef(galleryStore);
  galleryStoreRef.current = galleryStore;
  const cloudPhotosCacheRef = useRef<CloudPhotoDoc[]>([]);
  const cloudGalleryMetaCacheRef = useRef<CloudGalleryMetaDoc | null>(null);

  const isCloudSynced = Boolean(authReady && authUser && authUser.emailVerified);
  const activeUid = isCloudSynced && authUser ? authUser.uid : null;
  const currentUserId = activeUid ?? verifiedAccount?.accountId ?? 'local-owner';

  const [localProfileOverride, setLocalProfileOverride] =
    useState<LocalProfileIdentityOverride | null>(() => loadLocalProfileOverride(currentUserId));

  useEffect(() => {
    setLocalProfileOverride(loadLocalProfileOverride(currentUserId));
  }, [currentUserId]);

  // Unified Live UserIdentity used across Sidebar, WelcomeCard, Feed, Stories, PopClips & Profile
  const effectiveUser = useMemo<UserIdentity>(() => {
    const latestGalleryAvatar = galleryStore.profilePhotos[0]?.url;
    const resolvedAvatar =
      latestGalleryAvatar ||
      cloudProfile?.avatarUrl ||
      authUser?.photoURL ||
      (verifiedAccount?.syncedFromTrustedDevice ? verifiedAccount.avatarUrl : undefined) ||
      verifiedAccount?.avatarUrl ||
      DEFAULT_USER_IDENTITY.avatarUrl;
    const resolvedDisplayName =
      localProfileOverride?.displayName?.trim() ||
      cloudProfile?.displayName?.trim() ||
      (verifiedAccount?.syncedFromTrustedDevice ? verifiedAccount.displayName : undefined) ||
      authUser?.displayName ||
      verifiedAccount?.displayName ||
      DEFAULT_USER_IDENTITY.displayName;
    const resolvedRoleTitle =
      localProfileOverride?.roleTitle?.trim() ||
      cloudProfile?.roleTitle ||
      (verifiedAccount?.syncedFromTrustedDevice ? verifiedAccount.roleTitle : undefined) ||
      verifiedAccount?.roleTitle ||
      DEFAULT_USER_IDENTITY.roleTitle;
    const resolvedFollowerSummary =
      (verifiedAccount?.syncedFromTrustedDevice ? verifiedAccount.followerSummary : undefined) ||
      cloudProfile?.followerSummary ||
      verifiedAccount?.followerSummary ||
      DEFAULT_USER_IDENTITY.followerSummary;

    const piSession = getPiSession();
    const isLocallyVerified =
      Boolean(verifiedAccount?.verified) ||
      Boolean(piSession?.verified && !piSession?.isFallback) ||
      readLocalHumanVerified();
    const resolvedKycStatus: UserIdentity['kycStatus'] =
      cloudProfile?.kycStatus === 'verified' || isLocallyVerified
        ? 'verified'
        : cloudProfile?.kycStatus || DEFAULT_USER_IDENTITY.kycStatus;

    return {
      displayName: resolvedDisplayName,
      roleTitle: resolvedRoleTitle,
      followerSummary: resolvedFollowerSummary,
      kycStatus: resolvedKycStatus,
      avatarUrl: resolvedAvatar,
    };
  }, [
    galleryStore.profilePhotos,
    cloudProfile,
    authUser,
    piSessionTick,
    verifiedAccount,
    localProfileOverride,
  ]);

  const coverPhotoUrl = galleryStore.coverPhotos[0]?.url || cloudProfile?.coverUrl;

  // Deterministic post ownership check (authorId first, safe legacy fallback, never seed posts)
  const isOwnPost = useCallback(
    (post: FeedPost): boolean => {
      if (SEED_POST_IDS.has(post.id)) return false;
      if (activeUid && post.authorId === activeUid) return true;
      if (post.authorId === 'local-owner') return true;
      if (!post.authorId) {
        return (
          post.authorAvatar === 'ramida' ||
          post.authorName === effectiveUser.displayName ||
          post.authorName === DEFAULT_USER_IDENTITY.displayName
        );
      }
      return false;
    },
    [activeUid, effectiveUser.displayName]
  );

  // Subscribe to Firebase Authentication state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (!user) {
        parentReadyUidRef.current = null;
        parentReadyPromiseRef.current = null;
        syncedUidRef.current = null;
        setCloudProfile(null);
        knownPostDocIdsRef.current.clear();
        knownStoryDocIdsRef.current.clear();
        knownClipDocIdsRef.current.clear();
        knownPhotoDocIdsRef.current.clear();
        uploadedCloudVideoIdsRef.current.clear();
        failedCloudVideoIdsRef.current.clear();
        galleryMetaExistsRef.current = false;
      }
    });
    return unsubscribe;
  }, []);

  // Re-evaluate effectiveUser & publicProfile when Pi Network session or Permanent Verified Account changes
  useEffect(() => {
    const unsubPi = subscribePiSession(() => {
      setPiSessionTick((n) => n + 1);
    });
    const unsubVerified = subscribeVerifiedAccount((nextAcc) => {
      setVerifiedAccount(nextAcc);
    });
    return () => {
      unsubPi();
      unsubVerified();
    };
  }, []);

  const applyApprovedDeviceProfile = useCallback(
    (profile: SyncedAccountProfile, sessionToken: string) => {
      const record: VerifiedAccountRecord = {
        accountId: profile.accountId,
        displayName: profile.displayName,
        roleTitle: profile.roleTitle || 'สมาชิก UniSociety',
        followerSummary: profile.followerSummary,
        avatarUrl: profile.avatarUrl,
        verified: true,
        verifiedMethod: profile.verifiedMethod,
        kycBadge: profile.kycBadge,
        piUsername: profile.piUsername,
        verifiedAt: profile.verifiedAt || Date.now(),
        verificationToken: sessionToken,
        syncedFromTrustedDevice: true,
      };
      savePermanentVerifiedAccount(record);
      saveVerificationMeta({
        verificationToken: sessionToken,
        kycBadge: profile.kycBadge,
        piUsername: profile.piUsername,
        trustTier:
          profile.kycBadge === 'verify' ? 'pi_kyc_verified' : 'liveness_verified_pending_kyc',
        verifiedAt: profile.verifiedAt || Date.now(),
        verifiedVia: 'one_tap_device_approve',
      });
      setVerifiedAccount(record);
    },
    []
  );

  // Publish signed-in user's Zero-PII public profile & KYC status to /publicProfiles/{uid}
  const syncPublicProfileNow = useCallback(async (): Promise<boolean> => {
    if (!authUser || !authUser.emailVerified || isFirestoreQuotaPaused()) return false;
    const bioText =
      localProfileOverride?.bio ??
      localProfileOverride?.intro?.bio ??
      cloudProfile?.bio ??
      loadOwnerProfileIntro(currentUserId).bio;
    return publishPublicProfile(authUser.uid, effectiveUser, { bio: bioText });
  }, [authUser, cloudProfile?.bio, currentUserId, effectiveUser, localProfileOverride]);

  useEffect(() => {
    if (!activeUid || isFirestoreQuotaPaused()) return;
    void syncPublicProfileNow();
  }, [activeUid, syncPublicProfileNow]);

  // Run deferred TTL & LRU IndexedDB Smart Cache maintenance once on mount
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void runCacheMaintenance();
    }, 4500);
    return () => window.clearTimeout(timer);
  }, []);

  // Real-time Shared Community Feed, Stories, PopClips & Public Profiles
  // Local-First for Guests: NEVER fires heavy cloud queries automatically when browsing as Guest.
  // Activates automatically once the user explicitly signs in (Google or Pi Network).
  const hasVerifiedPiAccount = Boolean(verifiedAccount?.verified && verifiedAccount?.accountId);
  useEffect(() => {
    if (isFirestoreQuotaPaused()) return;
    if (!activeUid && !hasVerifiedPiAccount) return;

    const unsubProfiles = subscribePublicProfiles((records) => {
      setPublicProfiles(records);
    });

    const unsubGlobalPosts = subscribeGlobalPosts((records, tombstonedIds = []) => {
      // Tombstone Deletion Enforcement: immediately purge tombstoned posts + IndexedDB chunks on every device
      if (tombstonedIds.length > 0) {
        const tombSet = new Set(tombstonedIds);
        tombstonedIds.forEach((deadId) => {
          void purgeChunksByEntityId(deadId);
          void deleteLocalVideoBlob(deadId);
        });
        setPosts((prev) => {
          const hadAny = prev.some((p) => tombSet.has(p.id));
          if (!hadAny) return prev;
          const filtered = prev.filter((p) => !tombSet.has(p.id));
          postsRef.current = filtered;
          saveFeedPostsToStorage(filtered);
          return filtered;
        });
      }

      setGlobalPostsCount(records.length);
      const nextGlobalIds = new Set<string>();
      records.forEach((r) => {
        nextGlobalIds.add(r.postId);
        if (r.payload.id) nextGlobalIds.add(r.payload.id);
      });
      globalPostIdsRef.current = nextGlobalIds;

      if (records.length === 0) return;

      setPosts((prev) => {
        const prevMap = new Map(prev.map((p) => [p.id, p]));
        const incomingById = new Map<string, FeedPost>();

        for (const rec of records) {
          const postId = rec.payload.id || rec.postId;
          if (!postId || hiddenSeedPostsRef.current.has(postId)) continue;
          const existing = prevMap.get(postId);
          // Merge comments (preserve both embedded payload comments and any locally fetched subcollection comments)
          const mergedCommentsMap = new Map<string, FeedPost['comments'][number]>();
          for (const c of rec.payload.comments ?? []) {
            if (c?.id) mergedCommentsMap.set(c.id, c);
          }
          for (const c of existing?.comments ?? []) {
            if (c?.id && !mergedCommentsMap.has(c.id)) {
              mergedCommentsMap.set(c.id, c);
            }
          }
          const mergedComments = Array.from(mergedCommentsMap.values()).sort(
            (a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0)
          );

          incomingById.set(postId, {
            ...rec.payload,
            id: postId,
            authorId: rec.ownerId || rec.payload.authorId,
            likesCount: Math.max(rec.likesCount, existing?.likesCount ?? 0),
            likedByMe: existing?.likedByMe ?? false,
            myReaction: existing?.myReaction,
            comments: mergedComments,
            createdAt: rec.createdAtMs,
          });
        }

        const result: FeedPost[] = [];
        const usedIds = new Set<string>();

        // 1) Pending local uploads not yet in global snapshot
        pendingCloudPostsRef.current.forEach((pendingPost) => {
          if (!usedIds.has(pendingPost.id)) {
            usedIds.add(pendingPost.id);
            result.push(pendingPost);
          }
        });

        // 2) Live global posts sorted newest first
        const globalSorted = Array.from(incomingById.values()).sort(
          (a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)
        );
        for (const gp of globalSorted) {
          if (!usedIds.has(gp.id)) {
            usedIds.add(gp.id);
            result.push(gp);
          }
        }

        // 3) Remaining local own posts & visible seed posts
        for (const existing of prev) {
          if (!usedIds.has(existing.id) && !hiddenSeedPostsRef.current.has(existing.id)) {
            usedIds.add(existing.id);
            result.push(existing);
          }
        }

        postsRef.current = result;
        saveFeedPostsToStorage(result);
        return result;
      });

      // Fetch cross-user comments from /globalPosts/{postId}/comments when commentsCount grew
      records.forEach((rec) => {
        const postId = rec.payload.id || rec.postId;
        if (!postId || rec.commentsCount <= 0) return;
        const lastFetched = fetchedGlobalCommentsCountRef.current.get(postId) ?? -1;
        if (lastFetched >= rec.commentsCount) return;
        fetchedGlobalCommentsCountRef.current.set(postId, rec.commentsCount);

        void fetchGlobalPostComments(postId).then((remoteComments) => {
          if (remoteComments.length === 0) return;
          setPosts((prev) => {
            let changed = false;
            const next = prev.map((p) => {
              if (p.id !== postId) return p;
              const existingIds = new Set(p.comments.map((c) => c.id));
              const newOnes = remoteComments.filter((rc) => !existingIds.has(rc.id));
              if (newOnes.length === 0) return p;
              changed = true;
              const merged = [...p.comments, ...newOnes].sort(
                (a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0)
              );
              return { ...p, comments: merged };
            });
            if (changed) {
              postsRef.current = next;
              saveFeedPostsToStorage(next);
            }
            return changed ? next : prev;
          });
        });
      });
    });

    const unsubGlobalStories = subscribeGlobalStories((records) => {
      if (records.length === 0) return;
      setStories((prev) => {
        const incoming: FeedStoryItem[] = records
          .filter((r) => !hiddenSeedStoriesRef.current.has(r.payload.id || r.storyId))
          .map((r) => ({
            ...r.payload,
            id: r.payload.id || r.storyId,
            authorId: r.ownerId || r.payload.authorId,
            isOwn: Boolean(activeUid && r.ownerId === activeUid),
            createdAt: r.createdAtMs,
          }));
        const merged = mergeUniqueStoriesById(incoming, prev);
        storiesRef.current = merged;
        saveStoriesToStorage(merged);
        return merged;
      });
    });

    const unsubGlobalClips = subscribeGlobalClips((records) => {
      if (records.length === 0) return;
      setClips((prev) => {
        const seen = new Set<string>();
        const merged: FeedPopClipItem[] = [];
        for (const r of records) {
          const id = r.payload.id || r.clipId;
          if (!id || seen.has(id)) continue;
          seen.add(id);
          merged.push({
            ...r.payload,
            id,
            authorId: r.ownerId || r.payload.authorId,
            createdAt: r.createdAtMs,
          });
        }
        for (const c of prev) {
          if (c?.id && !seen.has(c.id)) {
            seen.add(c.id);
            merged.push(c);
          }
        }
        clipsRef.current = merged;
        savePopClipsToStorage(merged);
        return merged;
      });
    });

    return () => {
      unsubProfiles();
      unsubGlobalPosts();
      unsubGlobalStories();
      unsubGlobalClips();
    };
  }, [activeUid, hasVerifiedPiAccount]);

  // Continuously sync real community & profile state into Pink Tikky's Live System Context
  useEffect(() => {
    const recentFeedHighlights = posts.slice(0, 4).map((p) => ({
      author: p.authorName || 'สมาชิก UniSociety',
      snippet: (p.content || p.media?.[0]?.fileName || 'โพสต์สื่อในฟีด').replace(/\s+/g, ' ').trim().slice(0, 100),
      likes: p.likesCount ?? 0,
      comments: p.comments?.length ?? 0,
      isAiGenerated: Boolean(p.isAiGenerated),
    }));

    updateLiveSystemContext({
      userDisplayName: effectiveUser.displayName,
      userRoleTitle: effectiveUser.roleTitle,
      kycStatus: effectiveUser.kycStatus,
      totalPosts: posts.length,
      globalPostsCount,
      recentFeedHighlights,
      activeStoriesCount: stories.length,
      popClipsCount: clips.length,
    });
  }, [effectiveUser, posts, globalPostsCount, stories.length, clips.length]);

  // Ensure /users/{uid} parent document exists (Master Gate requirement) — deduplicated & quota-safe
  const ensureParentUserDoc = useCallback(
    async (user: User): Promise<boolean> => {
      const uid = user.uid;
      if (parentReadyUidRef.current === uid) return true;
      if (isFirestoreQuotaPaused()) return false;
      if (parentReadyPromiseRef.current) return parentReadyPromiseRef.current;

      const userDocPath = `users/${uid}`;
      const userDocRef = doc(db, 'users', uid);

      const run = (async (): Promise<boolean> => {
        try {
          const snap = await getDoc(userDocRef);
          if (snap.exists()) {
            const data = snap.data() as CloudUserProfileDoc;
            setCloudProfile(data);
            const nextHiddenPosts = new Set(data.hiddenSeedPostIds ?? []);
            const nextHiddenStories = new Set(data.hiddenSeedStoryIds ?? []);
            hiddenSeedPostsRef.current = nextHiddenPosts;
            hiddenSeedStoriesRef.current = nextHiddenStories;
            if (nextHiddenPosts.size > 0) {
              setPosts((prev) => prev.filter((p) => !nextHiddenPosts.has(p.id)));
            }
            if (nextHiddenStories.size > 0) {
              setStories((prev) => prev.filter((s) => !nextHiddenStories.has(s.id)));
            }
            parentReadyUidRef.current = uid;
            return true;
          }

          const localAvatar = galleryStoreRef.current.profilePhotos[0]?.url;
          const localCover = galleryStoreRef.current.coverPhotos[0]?.url;
          const safeAvatar = localAvatar
            ? await compressImageDataUrlForCloud(localAvatar, 95_000)
            : user.photoURL || undefined;
          const safeCover = localCover
            ? await compressImageDataUrlForCloud(localCover, 120_000)
            : undefined;

          const initialDoc: Record<string, unknown> = stripUndefinedDeep({
            ownerId: uid,
            displayName: (user.displayName || DEFAULT_USER_IDENTITY.displayName).slice(0, 120),
            roleTitle: DEFAULT_USER_IDENTITY.roleTitle.slice(0, 160),
            followerSummary: DEFAULT_USER_IDENTITY.followerSummary.slice(0, 120),
            kycStatus: DEFAULT_USER_IDENTITY.kycStatus,
            avatarUrl: safeAvatar,
            coverUrl: safeCover,
            hiddenSeedPostIds: Array.from(hiddenSeedPostsRef.current).slice(0, 100),
            hiddenSeedStoryIds: Array.from(hiddenSeedStoriesRef.current).slice(0, 100),
          });

          await setDoc(userDocRef, {
            ...initialDoc,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          parentReadyUidRef.current = uid;
          return true;
        } catch (error) {
          logFirestoreError(error, OperationType.WRITE, userDocPath);
          if (isFirestoreQuotaError(error)) {
            markFirestoreQuotaPaused();
            setSyncError(
              'โควต้าซิงก์คลาวด์ฟรีวันนี้ครบกำหนดแล้ว แอปจะบันทึกข้อมูลบนเครื่องต่อให้อัตโนมัติ (รีเซ็ตโควต้าใหม่วันพรุ่งนี้)'
            );
          } else {
            setSyncError('ไม่สามารถเชื่อมต่อข้อมูลบัญชีบนคลาวด์ได้ชั่วคราว');
          }
          return false;
        } finally {
          parentReadyPromiseRef.current = null;
        }
      })();

      parentReadyPromiseRef.current = run;
      return run;
    },
    []
  );

  // Sync /users/{uid} profile fields cleanly via updateDoc (respecting immutable fields)
  const updateCloudProfileFields = useCallback(
    async (fields: Partial<Omit<CloudUserProfileDoc, 'ownerId' | 'kycStatus'>>) => {
      if (!authUser || !authUser.emailVerified || isFirestoreQuotaPaused()) return;
      const ok = await ensureParentUserDoc(authUser);
      if (!ok) return;

      const uid = authUser.uid;
      const userDocPath = `users/${uid}`;
      try {
        const cleaned: Record<string, unknown> = stripUndefinedDeep({ ...fields });
        if (typeof cleaned.avatarUrl === 'string' && cleaned.avatarUrl.startsWith('data:image/')) {
          cleaned.avatarUrl = await compressImageDataUrlForCloud(
            cleaned.avatarUrl,
            MAX_FIRESTORE_IMAGE_CHARS
          );
        }
        if (typeof cleaned.coverUrl === 'string' && cleaned.coverUrl.startsWith('data:image/')) {
          cleaned.coverUrl = await compressImageDataUrlForCloud(
            cleaned.coverUrl,
            MAX_FIRESTORE_IMAGE_CHARS
          );
        }
        await updateDoc(doc(db, 'users', uid), {
          ...cleaned,
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        logFirestoreError(error, OperationType.UPDATE, userDocPath);
      }
    },
    [authUser, ensureParentUserDoc]
  );

  // Save editable Display Name + Bio / Intro to localStorage AND Firestore (/users/{uid} + /publicProfiles/{uid})
  const updateUserProfileIdentity = useCallback(
    async (patch: {
      displayName?: string;
      roleTitle?: string;
      bio?: string;
      intro?: ProfileIntroDetails;
    }): Promise<boolean> => {
      const cleanName =
        typeof patch.displayName === 'string' && patch.displayName.trim()
          ? patch.displayName.trim().slice(0, 120)
          : undefined;
      const cleanRole =
        typeof patch.roleTitle === 'string' && patch.roleTitle.trim()
          ? patch.roleTitle.trim().slice(0, 160)
          : undefined;
      const cleanBio =
        typeof patch.bio === 'string'
          ? patch.bio.trim().slice(0, 200)
          : typeof patch.intro?.bio === 'string'
            ? patch.intro.bio.trim().slice(0, 200)
            : undefined;

      // 1. Optimistic local persistence (localStorage)
      const nextOverride: LocalProfileIdentityOverride = {
        ...localProfileOverride,
        displayName: cleanName ?? localProfileOverride?.displayName,
        roleTitle: cleanRole ?? localProfileOverride?.roleTitle,
        bio: cleanBio !== undefined ? cleanBio : localProfileOverride?.bio,
        intro: patch.intro ?? localProfileOverride?.intro,
        updatedAt: Date.now(),
      };
      setLocalProfileOverride(nextOverride);
      saveLocalProfileOverride(currentUserId, nextOverride);

      if (patch.intro) {
        saveOwnerProfileIntro(currentUserId, patch.intro);
      } else if (cleanBio !== undefined) {
        const currentIntro = loadOwnerProfileIntro(currentUserId);
        saveOwnerProfileIntro(currentUserId, { ...currentIntro, bio: cleanBio });
      }

      // Sync local permanent verifiedAccount record if present so header/profile stay 100% consistent
      if (verifiedAccount && (cleanName || cleanRole)) {
        const updatedAcc: VerifiedAccountRecord = {
          ...verifiedAccount,
          displayName: cleanName ?? verifiedAccount.displayName,
          roleTitle: cleanRole ?? verifiedAccount.roleTitle,
        };
        savePermanentVerifiedAccount(updatedAcc);
        setVerifiedAccount(updatedAcc);
      }

      // Update in-memory cloudProfile optimistically
      setCloudProfile((prev) =>
        prev
          ? {
              ...prev,
              displayName: cleanName ?? prev.displayName,
              roleTitle: cleanRole ?? prev.roleTitle,
              bio: cleanBio !== undefined ? cleanBio : prev.bio,
              intro: patch.intro ?? prev.intro,
            }
          : prev
      );

      // 2. Real Firestore sync (/users/{uid} + /publicProfiles/{uid}), or enqueue for offline flush
      const canWriteCloud = Boolean(
        authUser &&
          authUser.emailVerified &&
          !isFirestoreQuotaPaused() &&
          (typeof navigator === 'undefined' || navigator.onLine)
      );

      if (!canWriteCloud) {
        uniSocietyMeshHub.enqueueOfflineAction(
          'profile_update',
          { entityId: currentUserId, zeroPii: true },
          {
            displayName: cleanName,
            roleTitle: cleanRole,
            bio: cleanBio,
            intro: patch.intro,
          }
        );
        return false;
      }

      try {
        const cloudFields: Partial<Omit<CloudUserProfileDoc, 'ownerId' | 'kycStatus'>> = {};
        if (cleanName) cloudFields.displayName = cleanName;
        if (cleanRole) cloudFields.roleTitle = cleanRole;
        if (cleanBio !== undefined) cloudFields.bio = cleanBio;
        if (patch.intro) {
          cloudFields.intro = {
            bio: (patch.intro.bio || '').slice(0, 200),
            work: (patch.intro.work || '').slice(0, 120),
            education: (patch.intro.education || '').slice(0, 120),
            currentCity: (patch.intro.currentCity || '').slice(0, 80),
            hometown: (patch.intro.hometown || '').slice(0, 80),
            relationship: (patch.intro.relationship || '').slice(0, 60),
            website: (patch.intro.website || '').slice(0, 160),
            joinedDate: (patch.intro.joinedDate || '').slice(0, 60),
            hobbies: Array.isArray(patch.intro.hobbies)
              ? patch.intro.hobbies.slice(0, 8).map((h) => String(h).slice(0, 48))
              : [],
          };
        }
        if (Object.keys(cloudFields).length > 0) {
          await updateCloudProfileFields(cloudFields);
        }
        const nextIdentity: UserIdentity = {
          ...effectiveUser,
          displayName: cleanName ?? effectiveUser.displayName,
          roleTitle: cleanRole ?? effectiveUser.roleTitle,
        };
        const pubOk = await publishPublicProfile(authUser!.uid, nextIdentity, { bio: cleanBio });
        return pubOk;
      } catch {
        uniSocietyMeshHub.enqueueOfflineAction(
          'profile_update',
          { entityId: currentUserId, zeroPii: true },
          {
            displayName: cleanName,
            roleTitle: cleanRole,
            bio: cleanBio,
            intro: patch.intro,
          }
        );
        return false;
      }
    },
    [
      authUser,
      currentUserId,
      effectiveUser,
      localProfileOverride,
      updateCloudProfileFields,
      verifiedAccount,
    ]
  );

  // Helper: upload real video binary chunks (up to 8 MB) into /users/{uid}/mediaChunks/{chunkId}
  const uploadVideoChunksToCloud = useCallback<CloudVideoUploader>(
    async (mediaId: string, sourceUrl: string) => {
      if (!authUser || !authUser.emailVerified || isFirestoreQuotaPaused()) return null;
      const ok = await ensureParentUserDoc(authUser);
      if (!ok) return null;

      const uid = authUser.uid;
      const cloudVideoId = sanitizeFirestoreDocId(mediaId, 'vid');

      let blob: Blob | null = null;
      const localEntry = await loadLocalVideoEntry(mediaId);
      if (localEntry?.blob) {
        blob = localEntry.blob;
      } else if (sourceUrl.startsWith('data:video/')) {
        blob = dataUrlToBlob(sourceUrl);
      } else if (sourceUrl.startsWith('blob:')) {
        try {
          const resp = await fetch(sourceUrl);
          if (resp.ok) blob = await resp.blob();
        } catch {
          blob = null;
        }
      }
      if (!blob) return null;

      const chunked = await blobToBase64Chunks(blob);
      if (!chunked) return null;

      const totalChunks = chunked.chunks.length;
      const safeMime = (chunked.mimeType || 'video/mp4').slice(0, 80);

      if (uploadedCloudVideoIdsRef.current.has(cloudVideoId)) {
        return { cloudVideoId, cloudVideoChunks: totalChunks, cloudVideoMime: safeMime };
      }

      try {
        // Check whether chunk 0 already exists in cloud to avoid redundant writes
        const firstChunkId = `${cloudVideoId}_c0`;
        const firstSnap = await getDoc(doc(db, 'users', uid, 'mediaChunks', firstChunkId));
        if (firstSnap.exists()) {
          const existingTotal = Number(firstSnap.data()?.totalChunks ?? 0);
          if (existingTotal === totalChunks) {
            uploadedCloudVideoIdsRef.current.add(cloudVideoId);
            return { cloudVideoId, cloudVideoChunks: totalChunks, cloudVideoMime: safeMime };
          }
        }

        for (let idx = 0; idx < totalChunks; idx += 1) {
          const chunkDocId = `${cloudVideoId}_c${idx}`;
          const chunkPath = `users/${uid}/mediaChunks/${chunkDocId}`;
          const chunkRef = doc(db, 'users', uid, 'mediaChunks', chunkDocId);
          try {
            const existing = idx === 0 ? firstSnap : await getDoc(chunkRef);
            if (!existing.exists()) {
              await setDoc(chunkRef, {
                ownerId: uid,
                mediaId: cloudVideoId,
                chunkIndex: idx,
                totalChunks,
                mimeType: safeMime,
                data: chunked.chunks[idx],
                createdAt: serverTimestamp(),
              });
            }
          } catch (error) {
            logFirestoreError(error, OperationType.WRITE, chunkPath);
            return null;
          }
        }

        uploadedCloudVideoIdsRef.current.add(cloudVideoId);
        return { cloudVideoId, cloudVideoChunks: totalChunks, cloudVideoMime: safeMime };
      } catch (error) {
        logFirestoreError(error, OperationType.WRITE, `users/${uid}/mediaChunks/${cloudVideoId}`);
        return null;
      }
    },
    [authUser, ensureParentUserDoc]
  );

  // Helper: reassemble real video chunks from Firestore and persist into local IndexedDB vault
  const downloadVideoChunksFromCloud = useCallback(
    async (
      uid: string,
      cloudVideoId: string,
      totalChunks: number,
      mimeType: string,
      localMediaId: string
    ): Promise<string | null> => {
      if (totalChunks <= 0 || totalChunks > 20 || isFirestoreQuotaPaused()) return null;
      try {
        const snaps = await Promise.all(
          Array.from({ length: totalChunks }, (_, idx) =>
            getDoc(doc(db, 'users', uid, 'mediaChunks', `${cloudVideoId}_c${idx}`))
          )
        );
        const parts: string[] = [];
        for (const snap of snaps) {
          if (!snap.exists()) return null;
          const data = snap.data()?.data;
          if (typeof data !== 'string' || data.length === 0) return null;
          parts.push(data);
        }
        const blob = base64ChunksToBlob(parts, mimeType || 'video/mp4');
        if (!blob) return null;
        const objectUrl = await saveLocalVideoBlob(localMediaId, blob);
        return objectUrl;
      } catch (error) {
        logFirestoreError(error, OperationType.GET, `users/${uid}/mediaChunks/${cloudVideoId}`);
        return null;
      }
    },
    []
  );

  // Helper: clean up video chunks from Firestore when an owner permanently deletes a post
  const deleteCloudVideoChunks = useCallback(
    async (uid: string, cloudVideoId: string, totalChunks: number) => {
      const safeCount = Math.min(Math.max(0, totalChunks), 20);
      await Promise.all(
        Array.from({ length: safeCount }, (_, idx) =>
          deleteDoc(doc(db, 'users', uid, 'mediaChunks', `${cloudVideoId}_c${idx}`)).catch(() => {
            // Best-effort cleanup for orphaned video chunks
          })
        )
      );
      uploadedCloudVideoIdsRef.current.delete(cloudVideoId);
    },
    []
  );

  // Synchronous video URL preservation so Firestore snapshots NEVER overwrite active playable video URLs
  const rehydratePostMediaSync = useCallback(
    (post: FeedPost, prevById: Map<string, FeedPost>): FeedPost => {
      if (!post.media || post.media.length === 0) return post;
      const prevPost = prevById.get(post.id);
      const prevMediaById = new Map((prevPost?.media ?? []).map((m) => [m.id, m]));
      let changed = false;

      const nextMedia = post.media.map((item) => {
        if (item.kind !== 'video') return item;
        const cached = getCachedLocalVideoUrl(item.id);
        if (cached) {
          if (item.url !== cached || item.isSessionOnly) changed = true;
          return { ...item, url: cached, isSessionOnly: false };
        }
        const prevItem = prevMediaById.get(item.id);
        if (
          prevItem &&
          prevItem.url &&
          (prevItem.url.startsWith('blob:') || prevItem.url.startsWith('data:video/'))
        ) {
          if (item.url !== prevItem.url) changed = true;
          return { ...item, url: prevItem.url, isSessionOnly: false };
        }
        // Scrub any legacy broken record where poster JPEG was written into video `url`
        if (item.url && item.url.startsWith('data:image/')) {
          changed = true;
          return { ...item, url: '' };
        }
        return item;
      });

      return changed ? { ...post, media: nextMedia } : post;
    },
    []
  );

  const rehydrateStorySync = useCallback(
    (story: FeedStoryItem, prevById: Map<string, FeedStoryItem>): FeedStoryItem => {
      if (story.mediaKind !== 'video') return story;
      const cached = getCachedLocalVideoUrl(story.id);
      if (cached) {
        return { ...story, mediaUrl: cached };
      }
      const prevStory = prevById.get(story.id);
      if (
        prevStory?.mediaUrl &&
        (prevStory.mediaUrl.startsWith('blob:') || prevStory.mediaUrl.startsWith('data:video/'))
      ) {
        return { ...story, mediaUrl: prevStory.mediaUrl };
      }
      if (story.mediaUrl && story.mediaUrl.startsWith('data:image/')) {
        return { ...story, mediaUrl: undefined };
      }
      return story;
    },
    []
  );

  const rehydrateClipSync = useCallback(
    (clip: FeedPopClipItem, prevById: Map<string, FeedPopClipItem>): FeedPopClipItem => {
      if (clip.mediaKind !== 'video') return clip;
      const cached = getCachedLocalVideoUrl(clip.id);
      if (cached) {
        return { ...clip, mediaUrl: cached };
      }
      const prevClip = prevById.get(clip.id);
      if (
        prevClip?.mediaUrl &&
        (prevClip.mediaUrl.startsWith('blob:') || prevClip.mediaUrl.startsWith('data:video/'))
      ) {
        return { ...clip, mediaUrl: prevClip.mediaUrl };
      }
      if (clip.mediaUrl && clip.mediaUrl.startsWith('data:image/')) {
        return { ...clip, mediaUrl: undefined };
      }
      return clip;
    },
    []
  );

  // Async background hydration: restores playable videos from IndexedDB OR Firestore mediaChunks
  const hydrateMissingVideos = useCallback(
    async (
      postsList: FeedPost[],
      archivedList: ArchivedFeedPost[],
      storiesList: FeedStoryItem[],
      archivedStoriesList: FeedStoryItem[],
      clipsList: FeedPopClipItem[],
      uid: string | null
    ) => {
      type VideoTask = {
        localId: string;
        cloudVideoId?: string;
        cloudVideoChunks?: number;
        cloudVideoMime?: string;
      };
      const tasks = new Map<string, VideoTask>();

      const needsPlayableUrl = (url?: string): boolean => {
        if (!url) return true;
        if (url.startsWith('blob:') || url.startsWith('data:video/') || url.startsWith('https://')) {
          return false;
        }
        return true;
      };

      const collectPost = (post: FeedPost) => {
        (post.media ?? []).forEach((m) => {
          if (
            m.kind === 'video' &&
            needsPlayableUrl(m.url) &&
            !hydratingCloudVideoIdsRef.current.has(m.id) &&
            !failedCloudVideoIdsRef.current.has(m.id)
          ) {
            tasks.set(m.id, {
              localId: m.id,
              cloudVideoId: m.cloudVideoId,
              cloudVideoChunks: m.cloudVideoChunks,
              cloudVideoMime: m.cloudVideoMime,
            });
          }
        });
      };

      postsList.forEach(collectPost);
      archivedList.forEach((a) => collectPost(a.post));

      [...storiesList, ...archivedStoriesList].forEach((s) => {
        if (
          s.mediaKind === 'video' &&
          needsPlayableUrl(s.mediaUrl) &&
          !hydratingCloudVideoIdsRef.current.has(s.id) &&
          !failedCloudVideoIdsRef.current.has(s.id)
        ) {
          tasks.set(s.id, {
            localId: s.id,
            cloudVideoId: s.cloudVideoId,
            cloudVideoChunks: s.cloudVideoChunks,
            cloudVideoMime: s.cloudVideoMime,
          });
        }
      });

      clipsList.forEach((c) => {
        if (
          c.mediaKind === 'video' &&
          needsPlayableUrl(c.mediaUrl) &&
          !hydratingCloudVideoIdsRef.current.has(c.id) &&
          !failedCloudVideoIdsRef.current.has(c.id)
        ) {
          tasks.set(c.id, {
            localId: c.id,
            cloudVideoId: c.cloudVideoId,
            cloudVideoChunks: c.cloudVideoChunks,
            cloudVideoMime: c.cloudVideoMime,
          });
        }
      });

      if (tasks.size === 0) return;

      const resolvedUrls = new Map<string, string>();

      await Promise.all(
        Array.from(tasks.values()).map(async (task) => {
          hydratingCloudVideoIdsRef.current.add(task.localId);
          try {
            const localEntry = await loadLocalVideoEntry(task.localId);
            if (localEntry?.objectUrl) {
              clearCloudVideoHydrationFailed(task.localId);
              resolvedUrls.set(task.localId, localEntry.objectUrl);
              return;
            }
            if (
              uid &&
              !isFirestoreQuotaPaused() &&
              task.cloudVideoId &&
              task.cloudVideoChunks &&
              task.cloudVideoChunks > 0
            ) {
              const cloudUrl = await downloadVideoChunksFromCloud(
                uid,
                task.cloudVideoId,
                task.cloudVideoChunks,
                task.cloudVideoMime || 'video/mp4',
                task.localId
              );
              if (cloudUrl) {
                clearCloudVideoHydrationFailed(task.localId);
                resolvedUrls.set(task.localId, cloudUrl);
              } else {
                // Prevent infinite re-download loops & infinite 'กำลังโหลดวิดีโอ...' spinner on mobile
                failedCloudVideoIdsRef.current.add(task.localId);
                markCloudVideoHydrationFailed(task.localId);
              }
            } else if (task.cloudVideoId) {
              // Quota paused, signed out, or missing chunk metadata — stop infinite spinner cleanly
              failedCloudVideoIdsRef.current.add(task.localId);
              markCloudVideoHydrationFailed(task.localId);
            }
          } finally {
            hydratingCloudVideoIdsRef.current.delete(task.localId);
          }
        })
      );

      if (resolvedUrls.size === 0) return;

      // Patch React state directly (does NOT trigger Firestore re-writes)
      setPosts((prev) =>
        prev.map((post) => {
          if (!post.media?.some((m) => m.kind === 'video' && resolvedUrls.has(m.id))) {
            return post;
          }
          return {
            ...post,
            media: post.media.map((m) => {
              const nextUrl = resolvedUrls.get(m.id);
              return nextUrl ? { ...m, url: nextUrl, isSessionOnly: false } : m;
            }),
          };
        })
      );

      setArchivedPosts((prev) =>
        prev.map((entry) => {
          if (!entry.post.media?.some((m) => m.kind === 'video' && resolvedUrls.has(m.id))) {
            return entry;
          }
          return {
            ...entry,
            post: {
              ...entry.post,
              media: entry.post.media.map((m) => {
                const nextUrl = resolvedUrls.get(m.id);
                return nextUrl ? { ...m, url: nextUrl, isSessionOnly: false } : m;
              }),
            },
          };
        })
      );

      setStories((prev) =>
        prev.map((s) => {
          const nextUrl = resolvedUrls.get(s.id);
          return nextUrl ? { ...s, mediaUrl: nextUrl } : s;
        })
      );

      setArchivedStories((prev) =>
        prev.map((s) => {
          const nextUrl = resolvedUrls.get(s.id);
          return nextUrl ? { ...s, mediaUrl: nextUrl } : s;
        })
      );

      setClips((prev) =>
        prev.map((c) => {
          const nextUrl = resolvedUrls.get(c.id);
          return nextUrl ? { ...c, mediaUrl: nextUrl } : c;
        })
      );
    },
    [downloadVideoChunksFromCloud]
  );

  // Hydrate locally persisted IndexedDB videos immediately on first mount (even before sign-in)
  useEffect(() => {
    void hydrateMissingVideos(
      postsRef.current,
      archivedPostsRef.current,
      storiesRef.current,
      archivedStoriesRef.current,
      clipsRef.current,
      activeUid
    );
  }, [activeUid, hydrateMissingVideos]);

  // Helper: write a single FeedPost to /users/{uid}/posts/{postId}
  const syncPostToCloud = useCallback(
    async (
      post: FeedPost,
      status: 'active' | 'archived' | 'trashed' | 'deleted',
      meta?: { archivedAtMs?: number; trashedAtMs?: number; deletedAtMs?: number }
    ): Promise<boolean> => {
      if (
        !authUser ||
        !authUser.emailVerified ||
        isFirestoreQuotaPaused() ||
        (typeof navigator !== 'undefined' && !navigator.onLine)
      ) {
        if (!SEED_POST_IDS.has(post.id)) {
          uniSocietyMeshHub.enqueueOfflineAction(
            status === 'deleted' ? 'post_tombstone' : 'post_upsert',
            { entityId: post.id, status, zeroPii: true },
            { postId: post.id, post, status, meta }
          );
        }
        return false;
      }
      const ok = await ensureParentUserDoc(authUser);
      if (!ok) {
        if (!SEED_POST_IDS.has(post.id)) {
          uniSocietyMeshHub.enqueueOfflineAction(
            status === 'deleted' ? 'post_tombstone' : 'post_upsert',
            { entityId: post.id, status, zeroPii: true },
            { postId: post.id, post, status, meta }
          );
        }
        return false;
      }

      const uid = authUser.uid;
      const docId = sanitizeFirestoreDocId(post.id, 'post');
      const docPath = `users/${uid}/posts/${docId}`;
      const docRef = doc(db, 'users', uid, 'posts', docId);

      if (status === 'active') {
        pendingCloudPostsRef.current.set(post.id, post);
      } else {
        pendingCloudPostsRef.current.delete(post.id);
      }

      try {
        const stampedPost: FeedPost = isOwnPost(post)
          ? {
              ...post,
              authorId: uid,
              authorName: effectiveUser.displayName,
              authorAvatar: 'ramida',
              authorAvatarUrl: effectiveUser.avatarUrl,
              isFollowing: false,
            }
          : post;

        const prepared = await preparePostForCloud(stampedPost, uploadVideoChunksToCloud);
        const createdAtMs =
          typeof prepared.createdAt === 'number' && prepared.createdAt > 0
            ? prepared.createdAt
            : Date.now();

        const alreadyKnown = knownPostDocIdsRef.current.has(docId);
        let existsInCloud = alreadyKnown;
        if (!alreadyKnown) {
          const snap = await getDoc(docRef);
          existsInCloud = snap.exists();
          if (existsInCloud) knownPostDocIdsRef.current.add(docId);
        }

        if (existsInCloud) {
          const updatePayload: Record<string, unknown> = {
            status,
            payload: prepared,
            updatedAt: serverTimestamp(),
          };
          if (typeof meta?.archivedAtMs === 'number') {
            updatePayload.archivedAtMs = meta.archivedAtMs;
          }
          if (typeof meta?.trashedAtMs === 'number') {
            updatePayload.trashedAtMs = meta.trashedAtMs;
          }
          if (typeof meta?.deletedAtMs === 'number') {
            updatePayload.deletedAtMs = meta.deletedAtMs;
          }
          await updateDoc(docRef, updatePayload);
        } else {
          const createPayload: Record<string, unknown> = stripUndefinedDeep({
            ownerId: uid,
            postId: docId,
            status,
            createdAtMs,
            archivedAtMs: meta?.archivedAtMs,
            trashedAtMs: meta?.trashedAtMs,
            deletedAtMs: meta?.deletedAtMs,
            payload: prepared,
          });
          await setDoc(docRef, {
            ...createPayload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          knownPostDocIdsRef.current.add(docId);
        }
        pendingCloudPostsRef.current.delete(post.id);
        // Mirror non-seed active posts to shared /globalPosts for cross-device real-time community feed
        if (!SEED_POST_IDS.has(post.id)) {
          if (status === 'active' && isOwnPost(post)) {
            void publishGlobalPost(uid, prepared);
          } else if (status === 'archived' || status === 'trashed' || status === 'deleted') {
            void tombstoneGlobalPost(uid, post.id, meta?.deletedAtMs ?? Date.now());
          }
        }
        return true;
      } catch (error) {
        logFirestoreError(error, OperationType.WRITE, docPath);
        if (isFirestoreQuotaError(error)) {
          setSyncError(
            'โควต้าซิงก์คลาวด์ฟรีวันนี้ครบกำหนดแล้ว โพสต์นี้ถูกบันทึกไว้บนเครื่องของคุณแล้ว'
          );
        } else {
          setSyncError('ไม่สามารถซิงก์โพสต์และรูปภาพขึ้นคลาวด์ได้ชั่วคราว กรุณาลองรีเฟรชอีกครั้ง');
        }
        return false;
      }
    },
    [
      authUser,
      effectiveUser.avatarUrl,
      effectiveUser.displayName,
      ensureParentUserDoc,
      isOwnPost,
      uploadVideoChunksToCloud,
    ]
  );

  // Helper: write a single Story to /users/{uid}/stories/{storyId}
  const syncStoryToCloud = useCallback(
    async (story: FeedStoryItem, bucket: 'active' | 'archived') => {
      if (!authUser || !authUser.emailVerified || isFirestoreQuotaPaused()) return;
      const ok = await ensureParentUserDoc(authUser);
      if (!ok) return;

      const uid = authUser.uid;
      const docId = sanitizeFirestoreDocId(story.id, 'story');
      const docPath = `users/${uid}/stories/${docId}`;
      const docRef = doc(db, 'users', uid, 'stories', docId);

      try {
        const stampedStory: FeedStoryItem = story.isOwn
          ? {
              ...story,
              authorId: uid,
              authorName: effectiveUser.displayName,
              authorAvatarUrl: effectiveUser.avatarUrl,
            }
          : story;
        const prepared = await prepareStoryForCloud(stampedStory, uploadVideoChunksToCloud);
        const createdAtMs =
          typeof prepared.createdAt === 'number' && prepared.createdAt > 0
            ? prepared.createdAt
            : Date.now();
        const archivedAtMs =
          bucket === 'archived'
            ? typeof prepared.archivedAt === 'number' && prepared.archivedAt >= 0
              ? prepared.archivedAt
              : Date.now()
            : undefined;

        const alreadyKnown = knownStoryDocIdsRef.current.has(docId);
        let existsInCloud = alreadyKnown;
        if (!alreadyKnown) {
          const snap = await getDoc(docRef);
          existsInCloud = snap.exists();
          if (existsInCloud) knownStoryDocIdsRef.current.add(docId);
        }

        if (existsInCloud) {
          const updatePayload: Record<string, unknown> = {
            bucket,
            payload: prepared,
            updatedAt: serverTimestamp(),
          };
          if (typeof archivedAtMs === 'number') {
            updatePayload.archivedAtMs = archivedAtMs;
          }
          await updateDoc(docRef, updatePayload);
        } else {
          const createPayload: Record<string, unknown> = stripUndefinedDeep({
            ownerId: uid,
            storyId: docId,
            bucket,
            createdAtMs,
            archivedAtMs,
            payload: prepared,
          });
          await setDoc(docRef, {
            ...createPayload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          knownStoryDocIdsRef.current.add(docId);
        }
        if (!SEED_STORY_IDS.has(story.id)) {
          if (bucket === 'active') {
            void publishGlobalStory(uid, prepared);
          } else {
            void deleteGlobalStory(uid, story.id);
          }
        }
      } catch (error) {
        logFirestoreError(error, OperationType.WRITE, docPath);
      }
    },
    [
      authUser,
      effectiveUser.avatarUrl,
      effectiveUser.displayName,
      ensureParentUserDoc,
      uploadVideoChunksToCloud,
    ]
  );

  // Helper: delete a Story document from Firestore
  const deleteStoryFromCloud = useCallback(
    async (storyId: string) => {
      if (!authUser || !authUser.emailVerified || isFirestoreQuotaPaused()) return;
      const ok = await ensureParentUserDoc(authUser);
      if (!ok) return;

      const uid = authUser.uid;
      const docId = sanitizeFirestoreDocId(storyId, 'story');
      const docPath = `users/${uid}/stories/${docId}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'stories', docId));
        knownStoryDocIdsRef.current.delete(docId);
        void deleteGlobalStory(uid, storyId);
      } catch (error) {
        logFirestoreError(error, OperationType.DELETE, docPath);
      }
    },
    [authUser, ensureParentUserDoc]
  );

  // Helper: write a PopClip document to Firestore
  const syncClipToCloud = useCallback(
    async (clip: FeedPopClipItem) => {
      if (!authUser || !authUser.emailVerified || isFirestoreQuotaPaused()) return;
      const ok = await ensureParentUserDoc(authUser);
      if (!ok) return;

      const uid = authUser.uid;
      const docId = sanitizeFirestoreDocId(clip.id, 'clip');
      const docPath = `users/${uid}/clips/${docId}`;
      const docRef = doc(db, 'users', uid, 'clips', docId);

      try {
        const isOwnClip =
          !SEED_CLIP_IDS.has(clip.id) &&
          (clip.authorId === uid ||
            clip.authorId === 'local-owner' ||
            clip.authorAvatar === 'ramida');
        const stampedClip: FeedPopClipItem = isOwnClip
          ? {
              ...clip,
              authorId: uid,
              authorName: effectiveUser.displayName,
              isFollowing: false,
            }
          : clip;
        const prepared = await prepareClipForCloud(stampedClip, uploadVideoChunksToCloud);
        const createdAtMs =
          typeof prepared.createdAt === 'number' && prepared.createdAt > 0
            ? prepared.createdAt
            : Date.now();
        const alreadyKnown = knownClipDocIdsRef.current.has(docId);
        let existsInCloud = alreadyKnown;
        if (!alreadyKnown) {
          const snap = await getDoc(docRef);
          existsInCloud = snap.exists();
          if (existsInCloud) knownClipDocIdsRef.current.add(docId);
        }

        if (existsInCloud) {
          await updateDoc(docRef, {
            payload: prepared,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(docRef, {
            ownerId: uid,
            clipId: docId,
            createdAtMs,
            payload: prepared,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          knownClipDocIdsRef.current.add(docId);
        }
        if (!SEED_CLIP_IDS.has(clip.id)) {
          void publishGlobalClip(uid, prepared);
        }
      } catch (error) {
        logFirestoreError(error, OperationType.WRITE, docPath);
      }
    },
    [authUser, effectiveUser.displayName, ensureParentUserDoc, uploadVideoChunksToCloud]
  );

  // Helper: write an individual profile/cover/album photo to /users/{uid}/photos/{photoId}
  const syncPhotoToCloud = useCallback(
    async (kind: 'profile' | 'cover' | 'album', photo: ProfilePhotoItem, albumId?: string) => {
      if (!authUser || !authUser.emailVerified || isFirestoreQuotaPaused()) return;
      if (!photo.url || photo.url.startsWith('blob:')) return;
      const ok = await ensureParentUserDoc(authUser);
      if (!ok) return;

      const uid = authUser.uid;
      const docId = sanitizeFirestoreDocId(photo.id, 'photo');
      const docPath = `users/${uid}/photos/${docId}`;
      const docRef = doc(db, 'users', uid, 'photos', docId);

      try {
        const compressedUrl = await compressImageDataUrlForCloud(
          photo.url,
          MAX_FIRESTORE_IMAGE_CHARS
        );
        const alreadyKnown = knownPhotoDocIdsRef.current.has(docId);
        let existsInCloud = alreadyKnown;
        if (!alreadyKnown) {
          const snap = await getDoc(docRef);
          existsInCloud = snap.exists();
          if (existsInCloud) knownPhotoDocIdsRef.current.add(docId);
        }

        if (existsInCloud) {
          await updateDoc(
            docRef,
            stripUndefinedDeep({
              caption: (photo.caption ?? '').slice(0, 500),
              privacy: photo.privacy ?? 'public',
              albumId: albumId ? albumId.slice(0, 128) : undefined,
              updatedAt: serverTimestamp(),
            })
          );
        } else {
          const payload = stripUndefinedDeep({
            ownerId: uid,
            photoId: docId,
            kind,
            albumId: albumId ? albumId.slice(0, 128) : undefined,
            url: compressedUrl,
            caption: photo.caption ? photo.caption.slice(0, 500) : undefined,
            privacy: photo.privacy ?? 'public',
            createdAtMs: photo.createdAt > 0 ? photo.createdAt : Date.now(),
          });
          await setDoc(docRef, {
            ...payload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          knownPhotoDocIdsRef.current.add(docId);
        }
      } catch (error) {
        logFirestoreError(error, OperationType.WRITE, docPath);
      }
    },
    [authUser, ensureParentUserDoc]
  );

  // Helper: write lightweight custom albums metadata + system engagement to /users/{uid}/gallery/meta
  const syncGalleryMetaToCloud = useCallback(
    async (store: ProfileGalleryStore) => {
      if (!authUser || !authUser.emailVerified || isFirestoreQuotaPaused()) return;
      const ok = await ensureParentUserDoc(authUser);
      if (!ok) return;

      const uid = authUser.uid;
      const docPath = `users/${uid}/gallery/meta`;
      const docRef = doc(db, 'users', uid, 'gallery', 'meta');

      const customAlbumsMeta = store.customAlbums.slice(0, 50).map((album) => {
        const { photos: _omitPhotos, ...meta } = album;
        return stripUndefinedDeep(meta);
      });
      const cleanEngagement = stripUndefinedDeep(store.systemEngagement);

      try {
        let existsInCloud = galleryMetaExistsRef.current;
        if (!existsInCloud) {
          const snap = await getDoc(docRef);
          existsInCloud = snap.exists();
          galleryMetaExistsRef.current = existsInCloud;
        }

        if (existsInCloud) {
          await updateDoc(docRef, {
            customAlbums: customAlbumsMeta,
            systemEngagement: cleanEngagement,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(docRef, {
            ownerId: uid,
            customAlbums: customAlbumsMeta,
            systemEngagement: cleanEngagement,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          galleryMetaExistsRef.current = true;
        }
      } catch (error) {
        logFirestoreError(error, OperationType.WRITE, docPath);
      }
    },
    [authUser, ensureParentUserDoc]
  );

  // Reconstruct unified ProfileGalleryStore from live cloud photos + cloud gallery meta
  const rebuildGalleryFromCloud = useCallback(() => {
    const photos = cloudPhotosCacheRef.current;
    const meta = cloudGalleryMetaCacheRef.current;

    const sortedPhotos = [...photos].sort((a, b) => b.createdAtMs - a.createdAtMs);
    const profilePhotos: ProfilePhotoItem[] = [];
    const coverPhotos: ProfilePhotoItem[] = [];
    const albumPhotosMap = new Map<string, ProfilePhotoItem[]>();

    for (const p of sortedPhotos) {
      const item: ProfilePhotoItem = {
        id: p.photoId,
        url: p.url,
        caption: p.caption,
        createdAt: p.createdAtMs,
        privacy: p.privacy,
        albumId: p.albumId || (p.kind === 'profile' ? 'system-profile' : 'system-cover'),
      };
      if (p.kind === 'profile') {
        profilePhotos.push(item);
      } else if (p.kind === 'cover') {
        coverPhotos.push(item);
      } else if (p.kind === 'album' && p.albumId) {
        const bucket = albumPhotosMap.get(p.albumId) ?? [];
        bucket.push(item);
        albumPhotosMap.set(p.albumId, bucket);
      }
    }

    setGalleryStore((prev) => {
      const customAlbums: CustomPhotoAlbum[] = (meta?.customAlbums ?? prev.customAlbums).map(
        (albumMeta) => ({
          ...albumMeta,
          photos: albumPhotosMap.get(albumMeta.id) ?? [],
        })
      );

      const next: ProfileGalleryStore = {
        profilePhotos,
        coverPhotos,
        customAlbums,
        systemEngagement: meta?.systemEngagement ?? prev.systemEngagement,
      };
      saveProfileGalleryToStorage(next);
      return next;
    });
  }, []);

  // ===========================================================================
  // QUOTA-EFFICIENT BOUNDED ONE-TIME CLOUD SYNC ON SIGN-IN (Avoids 6x onSnapshot Read Burn)
  // ===========================================================================
  const authUserRef = useRef<User | null>(authUser);
  authUserRef.current = authUser;

  useEffect(() => {
    if (!authReady || !activeUid) return;
    if (isFirestoreQuotaPaused()) return;
    if (syncedUidRef.current === activeUid) return;

    const currentUser = authUserRef.current;
    if (!currentUser || !currentUser.emailVerified) return;

    // Short 8s cooldown guard across rapid dev reloads so switching Desktop -> Mobile
    // always pulls newly published posts + photos immediately without burning read quota
    const syncStampKey = `unisociety_cloud_sync_ts_${activeUid}`;
    try {
      const lastSyncTs = Number(window.sessionStorage.getItem(syncStampKey) || '0');
      if (Number.isFinite(lastSyncTs) && Date.now() - lastSyncTs < 8_000) {
        syncedUidRef.current = activeUid;
        return;
      }
    } catch {
      // Ignore sessionStorage restrictions
    }

    const uid = activeUid;
    let cancelled = false;

    const syncOnce = async () => {
      // 1. Ensures /users/{uid} exists AND loads profile/hidden seed IDs in a single read
      const ready = await ensureParentUserDoc(currentUser);
      if (!ready || cancelled || isFirestoreQuotaPaused()) return;

      syncedUidRef.current = uid;
      try {
        window.sessionStorage.setItem(syncStampKey, String(Date.now()));
      } catch {
        // Ignore
      }

      // 2. Bounded one-time fetch for Posts (/users/{uid}/posts)
      const postsPath = `users/${uid}/posts`;
      try {
        const postsSnap = await getDocs(
          query(collection(db, 'users', uid, 'posts'), where('ownerId', '==', uid), limit(50))
        );
        if (cancelled) return;

        const cloudDocs: CloudPostDoc[] = [];
        knownPostDocIdsRef.current.clear();
        postsSnap.forEach((docSnap) => {
          knownPostDocIdsRef.current.add(docSnap.id);
          cloudDocs.push(docSnap.data() as CloudPostDoc);
        });

        const prevPostMap = new Map(postsRef.current.map((p) => [p.id, p]));
        const prevArchivedMap = new Map(archivedPostsRef.current.map((a) => [a.post.id, a.post]));
        const activeFromCloud: FeedPost[] = [];
        const archivedFromCloud: ArchivedFeedPost[] = [];
        const cloudHandledIds = new Set<string>();

        cloudDocs.sort((a, b) => b.createdAtMs - a.createdAtMs);
        const seenActivePostIds = new Set<string>();
        const seenArchivedPostIds = new Set<string>();
        for (const entry of cloudDocs) {
          const postId = entry.payload?.id || entry.postId;
          if (!postId) continue;
          cloudHandledIds.add(postId);
          if (entry.status === 'deleted') {
            // Tombstone cleanup: immediately purge any lingering local chunks for deleted posts
            void purgeChunksByEntityId(postId);
            void deleteLocalVideoBlob(postId);
            continue;
          }
          if (entry.status === 'active' && !hiddenSeedPostsRef.current.has(postId)) {
            if (!seenActivePostIds.has(postId)) {
              seenActivePostIds.add(postId);
              activeFromCloud.push(rehydratePostMediaSync(entry.payload, prevPostMap));
            }
          } else if (entry.status === 'archived') {
            if (!seenArchivedPostIds.has(postId)) {
              seenArchivedPostIds.add(postId);
              archivedFromCloud.push({
                post: rehydratePostMediaSync(entry.payload, prevArchivedMap),
                archivedAt: entry.archivedAtMs ?? entry.createdAtMs,
              });
            }
          }
        }

        const pendingUploads: FeedPost[] = [];
        pendingCloudPostsRef.current.forEach((pendingPost, pendingId) => {
          if (cloudHandledIds.has(pendingId)) {
            pendingCloudPostsRef.current.delete(pendingId);
          } else if (!seenActivePostIds.has(pendingId)) {
            seenActivePostIds.add(pendingId);
            pendingUploads.push(pendingPost);
          }
        });
        pendingUploads.sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));

        // Preserve any non-deleted local-only, offline-queued, or Supabase-synced posts that are not yet in Firestore
        const preservedLocalPosts = postsRef.current.filter(
          (localPost) =>
            Boolean(localPost?.id) &&
            !SEED_POST_IDS.has(localPost.id) &&
            !cloudHandledIds.has(localPost.id) &&
            !seenActivePostIds.has(localPost.id) &&
            !hiddenSeedPostsRef.current.has(localPost.id)
        );
        for (const preserved of preservedLocalPosts) {
          seenActivePostIds.add(preserved.id);
        }

        const visibleSeeds = INITIAL_FEED_POSTS.filter(
          (seed) =>
            !cloudHandledIds.has(seed.id) &&
            !seenActivePostIds.has(seed.id) &&
            !hiddenSeedPostsRef.current.has(seed.id)
        );
        const mergedActive = [...pendingUploads, ...activeFromCloud, ...preservedLocalPosts, ...visibleSeeds]
          .sort((a, b) => {
            const aIsSeed = SEED_POST_IDS.has(a.id);
            const bIsSeed = SEED_POST_IDS.has(b.id);
            if (aIsSeed !== bIsSeed) return aIsSeed ? 1 : -1;
            return (b.createdAt ?? 0) - (a.createdAt ?? 0);
          });
        postsRef.current = mergedActive;
        setPosts(mergedActive);
        setArchivedPosts(archivedFromCloud);
        const saveResult = saveFeedPostsToStorage(mergedActive);
        if (!saveResult.ok && saveResult.quotaExceeded) {
          setSyncError(
            'พื้นที่เก็บข้อมูลในเครื่องเต็ม (localStorage quota) บางโพสต์หรือสื่ออาจต้องซิงก์ขึ้นคลาวด์เพื่อเก็บรักษา'
          );
        }
        void hydrateMissingVideos(mergedActive, archivedFromCloud, [], [], [], uid);
      } catch (error) {
        logFirestoreError(error, OperationType.LIST, postsPath);
        if (isFirestoreQuotaError(error)) return;
      }

      if (cancelled || isFirestoreQuotaPaused()) return;

      // 3. Bounded one-time fetch for Stories & Archive (/users/{uid}/stories)
      const storiesPath = `users/${uid}/stories`;
      try {
        const storiesSnap = await getDocs(
          query(collection(db, 'users', uid, 'stories'), where('ownerId', '==', uid), limit(20))
        );
        if (cancelled) return;

        const cloudDocs: CloudStoryDoc[] = [];
        knownStoryDocIdsRef.current.clear();
        storiesSnap.forEach((docSnap) => {
          knownStoryDocIdsRef.current.add(docSnap.id);
          cloudDocs.push(docSnap.data() as CloudStoryDoc);
        });

        const prevStoryMap = new Map(storiesRef.current.map((s) => [s.id, s]));
        const prevArchiveStoryMap = new Map(archivedStoriesRef.current.map((s) => [s.id, s]));
        const now = Date.now();
        const activeFromCloud: FeedStoryItem[] = [];
        const archivedFromCloud: FeedStoryItem[] = [];
        const cloudIds = new Set<string>();

        cloudDocs.sort((a, b) => b.createdAtMs - a.createdAtMs);
        for (const entry of cloudDocs) {
          cloudIds.add(entry.payload.id);
          if (entry.bucket === 'archived' || (entry.payload.isOwn && isStoryOlderThan24h(entry.payload, now))) {
            archivedFromCloud.push({
              ...rehydrateStorySync(entry.payload, prevArchiveStoryMap),
              archivedAt: entry.archivedAtMs ?? entry.payload.archivedAt ?? now,
            });
          } else {
            activeFromCloud.push(rehydrateStorySync(entry.payload, prevStoryMap));
          }
        }

        const visibleSeedStories = INITIAL_STORIES.filter(
          (seed) => !cloudIds.has(seed.id) && !hiddenSeedStoriesRef.current.has(seed.id)
        );
        const visibleSeedArchive = INITIAL_ARCHIVED_STORIES.filter(
          (seed) => !cloudIds.has(seed.id) && !hiddenSeedStoriesRef.current.has(seed.id)
        );

        const mergedActiveStories = [...activeFromCloud, ...visibleSeedStories];
        const mergedArchivedStories = mergeUniqueStoriesById(archivedFromCloud, visibleSeedArchive);

        setStories(mergedActiveStories);
        setArchivedStories(mergedArchivedStories);
        saveStoriesToStorage(mergedActiveStories);
        saveStoryArchiveToStorage(mergedArchivedStories);
        void hydrateMissingVideos([], [], mergedActiveStories, mergedArchivedStories, [], uid);
      } catch (error) {
        logFirestoreError(error, OperationType.LIST, storiesPath);
        if (isFirestoreQuotaError(error)) return;
      }

      if (cancelled || isFirestoreQuotaPaused()) return;

      // 4. Bounded one-time fetch for PopClips (/users/{uid}/clips)
      const clipsPath = `users/${uid}/clips`;
      try {
        const clipsSnap = await getDocs(
          query(collection(db, 'users', uid, 'clips'), where('ownerId', '==', uid), limit(15))
        );
        if (cancelled) return;

        const cloudClips: CloudClipDoc[] = [];
        knownClipDocIdsRef.current.clear();
        clipsSnap.forEach((docSnap) => {
          knownClipDocIdsRef.current.add(docSnap.id);
          cloudClips.push(docSnap.data() as CloudClipDoc);
        });
        const prevClipMap = new Map(clipsRef.current.map((c) => [c.id, c]));
        cloudClips.sort((a, b) => b.createdAtMs - a.createdAtMs);
        const cloudIds = new Set(cloudClips.map((c) => c.payload.id));
        const mergedClips = [
          ...cloudClips.map((c) => rehydrateClipSync(c.payload, prevClipMap)),
          ...INITIAL_POPCLIPS.filter((seed) => !cloudIds.has(seed.id)),
        ];
        setClips(mergedClips);
        savePopClipsToStorage(mergedClips);
        void hydrateMissingVideos([], [], [], [], mergedClips, uid);
      } catch (error) {
        logFirestoreError(error, OperationType.LIST, clipsPath);
        if (isFirestoreQuotaError(error)) return;
      }

      if (cancelled || isFirestoreQuotaPaused()) return;

      // 5. Bounded one-time fetch for Photos & Gallery Meta
      const photosPath = `users/${uid}/photos`;
      const galleryPath = `users/${uid}/gallery/meta`;
      try {
        const [photosSnap, galleryMetaSnap] = await Promise.all([
          getDocs(
            query(collection(db, 'users', uid, 'photos'), where('ownerId', '==', uid), limit(25))
          ),
          getDoc(doc(db, 'users', uid, 'gallery', 'meta')),
        ]);
        if (cancelled) return;

        const list: CloudPhotoDoc[] = [];
        knownPhotoDocIdsRef.current.clear();
        photosSnap.forEach((docSnap) => {
          knownPhotoDocIdsRef.current.add(docSnap.id);
          list.push(docSnap.data() as CloudPhotoDoc);
        });
        cloudPhotosCacheRef.current = list;

        galleryMetaExistsRef.current = galleryMetaSnap.exists();
        if (galleryMetaSnap.exists()) {
          cloudGalleryMetaCacheRef.current = galleryMetaSnap.data() as CloudGalleryMetaDoc;
        }
        rebuildGalleryFromCloud();
      } catch (error) {
        logFirestoreError(error, OperationType.LIST, `${photosPath} | ${galleryPath}`);
      }
    };

    void syncOnce();

    // Gently refresh posts when user returns to this device/tab (throttled to >= 20s)
    // so posts published from Desktop appear with all photos on Mobile automatically
    const onVisibilityRefresh = () => {
      if (document.visibilityState !== 'visible' || cancelled || isFirestoreQuotaPaused()) return;
      try {
        const lastSyncTs = Number(window.sessionStorage.getItem(syncStampKey) || '0');
        if (Number.isFinite(lastSyncTs) && Date.now() - lastSyncTs < 20_000) return;
      } catch {
        // Continue
      }
      void syncOnce();
    };
    document.addEventListener('visibilitychange', onVisibilityRefresh);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibilityRefresh);
    };
  }, [
    authReady,
    activeUid,
    ensureParentUserDoc,
    hydrateMissingVideos,
    rebuildGalleryFromCloud,
    rehydrateClipSync,
    rehydratePostMediaSync,
    rehydrateStorySync,
  ]);

  // Same-browser cross-tab storage sync (even when browsing locally before signing in)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onStorage = (e: StorageEvent) => {
      if (isCloudSynced) return; // Cloud snapshot is authoritative when signed in
      if (e.key === FEED_POSTS_STORAGE_KEY) {
        setPosts(loadFeedPostsFromStorage(INITIAL_FEED_POSTS));
      } else if (e.key === FEED_ARCHIVE_STORAGE_KEY) {
        setArchivedPosts(loadArchivedPostsFromStorage());
      } else if (e.key === PROFILE_GALLERY_STORAGE_KEY) {
        setGalleryStore(loadProfileGalleryFromStorage());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [isCloudSynced]);

  // Unified 24-hour Story lifecycle sweep (runs centrally for BOTH Desktop & Mobile)
  useEffect(() => {
    const sweepExpiredOwnStories = () => {
      const now = Date.now();
      const current = storiesRef.current;
      const expiredOwn: FeedStoryItem[] = [];
      const stillActive: FeedStoryItem[] = [];

      for (const s of current) {
        if (s.isOwn && isStoryOlderThan24h(s, now)) {
          expiredOwn.push({ ...s, archivedAt: s.archivedAt ?? now });
        } else {
          stillActive.push(s);
        }
      }
      if (expiredOwn.length === 0) return;

      setStories(stillActive);
      saveStoriesToStorage(stillActive);
      setArchivedStories((prevArch) => {
        const merged = mergeUniqueStoriesById(expiredOwn, prevArch);
        saveStoryArchiveToStorage(merged);
        return merged;
      });

      // Mirror transition to Firestore so all devices move the story to คลังสตอรี่ simultaneously
      expiredOwn.forEach((expired) => {
        void syncStoryToCloud(expired, 'archived');
      });
    };

    const intervalId = window.setInterval(sweepExpiredOwnStories, 60_000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        sweepExpiredOwnStories();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [syncStoryToCloud]);

  // Migrate any local-only user-created items up to cloud right after signing in
  const migrateLocalDraftsOnSignIn = useCallback(
    async (user: User) => {
      if (isFirestoreQuotaPaused()) return;
      const ok = await ensureParentUserDoc(user);
      if (!ok || isFirestoreQuotaPaused()) return;

      // Upload any locally created posts that aren't default seeds
      const localOwnPosts = postsRef.current.filter((p) => !SEED_POST_IDS.has(p.id));
      for (const post of localOwnPosts.slice(0, 15)) {
        const docId = sanitizeFirestoreDocId(post.id, 'post');
        const snap = await getDoc(doc(db, 'users', user.uid, 'posts', docId));
        if (!snap.exists()) {
          const stampedPost: FeedPost = {
            ...post,
            authorId: user.uid,
            authorName: user.displayName || post.authorName,
            isFollowing: false,
          };
          const prepared = await preparePostForCloud(stampedPost, uploadVideoChunksToCloud);
          await setDoc(doc(db, 'users', user.uid, 'posts', docId), {
            ownerId: user.uid,
            postId: docId,
            status: 'active',
            createdAtMs: post.createdAt ?? Date.now(),
            payload: prepared,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          knownPostDocIdsRef.current.add(docId);
        }
      }

      // Upload locally created active stories
      const localOwnStories = storiesRef.current.filter(
        (s) => s.isOwn && !SEED_STORY_IDS.has(s.id)
      );
      for (const story of localOwnStories.slice(0, 15)) {
        const docId = sanitizeFirestoreDocId(story.id, 'story');
        const snap = await getDoc(doc(db, 'users', user.uid, 'stories', docId));
        if (!snap.exists()) {
          const stampedStory: FeedStoryItem = {
            ...story,
            authorId: user.uid,
            authorName: user.displayName || story.authorName,
          };
          const prepared = await prepareStoryForCloud(stampedStory, uploadVideoChunksToCloud);
          await setDoc(doc(db, 'users', user.uid, 'stories', docId), {
            ownerId: user.uid,
            storyId: docId,
            bucket: 'active',
            createdAtMs: story.createdAt ?? Date.now(),
            payload: prepared,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          knownStoryDocIdsRef.current.add(docId);
        }
      }

      // Upload locally created PopClips
      const localOwnClips = clipsRef.current.filter((c) => !SEED_CLIP_IDS.has(c.id));
      for (const clip of localOwnClips.slice(0, 15)) {
        const docId = sanitizeFirestoreDocId(clip.id, 'clip');
        const snap = await getDoc(doc(db, 'users', user.uid, 'clips', docId));
        if (!snap.exists()) {
          const stampedClip: FeedPopClipItem = {
            ...clip,
            authorId: user.uid,
            authorName: user.displayName || clip.authorName,
            isFollowing: false,
          };
          const prepared = await prepareClipForCloud(stampedClip, uploadVideoChunksToCloud);
          await setDoc(doc(db, 'users', user.uid, 'clips', docId), {
            ownerId: user.uid,
            clipId: docId,
            createdAtMs: clip.createdAt ?? Date.now(),
            payload: prepared,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          knownClipDocIdsRef.current.add(docId);
        }
      }

      // Upload locally uploaded profile/cover photos if cloud doesn't have them yet
      const localGallery = galleryStoreRef.current;
      for (const p of localGallery.profilePhotos.slice(0, 5)) {
        if (!p.url || p.url.startsWith('blob:')) continue;
        const docId = sanitizeFirestoreDocId(p.id, 'photo');
        const snap = await getDoc(doc(db, 'users', user.uid, 'photos', docId));
        if (!snap.exists()) {
          const url = await compressImageDataUrlForCloud(p.url, MAX_FIRESTORE_IMAGE_CHARS);
          await setDoc(doc(db, 'users', user.uid, 'photos', docId), stripUndefinedDeep({
            ownerId: user.uid,
            photoId: docId,
            kind: 'profile',
            url,
            caption: p.caption?.slice(0, 500),
            privacy: p.privacy ?? 'public',
            createdAtMs: p.createdAt > 0 ? p.createdAt : Date.now(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }));
          knownPhotoDocIdsRef.current.add(docId);
        }
      }
      for (const p of localGallery.coverPhotos.slice(0, 5)) {
        if (!p.url || p.url.startsWith('blob:')) continue;
        const docId = sanitizeFirestoreDocId(p.id, 'photo');
        const snap = await getDoc(doc(db, 'users', user.uid, 'photos', docId));
        if (!snap.exists()) {
          const url = await compressImageDataUrlForCloud(p.url, MAX_FIRESTORE_IMAGE_CHARS);
          await setDoc(doc(db, 'users', user.uid, 'photos', docId), stripUndefinedDeep({
            ownerId: user.uid,
            photoId: docId,
            kind: 'cover',
            url,
            caption: p.caption?.slice(0, 500),
            privacy: p.privacy ?? 'public',
            createdAtMs: p.createdAt > 0 ? p.createdAt : Date.now(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }));
          knownPhotoDocIdsRef.current.add(docId);
        }
      }
    },
    [ensureParentUserDoc, uploadVideoChunksToCloud]
  );

  // Auth actions
  const signInWithGoogle = useCallback(async (): Promise<boolean> => {
    setIsSigningIn(true);
    setSyncError(null);
    resetFirestoreQuotaPaused();
    try {
      const user = await signInWithGoogleAccount();
      if (user && user.emailVerified && !isFirestoreQuotaPaused()) {
        try {
          await migrateLocalDraftsOnSignIn(user);
        } catch (migrateErr) {
          logFirestoreError(migrateErr, OperationType.WRITE, `users/${user.uid}`);
        }
      }
      return true;
    } catch (error) {
      const errObj = error as { code?: unknown; message?: unknown } | null;
      const errCode =
        errObj && typeof errObj.code === 'string' && errObj.code.trim()
          ? errObj.code.trim()
          : 'unknown-error';
      const errMessage =
        error instanceof Error
          ? error.message
          : typeof errObj?.message === 'string'
            ? errObj.message
            : String(error);
      console.error('[GoogleAuth] signInWithGoogle failed:', {
        code: errCode,
        message: errMessage,
        origin: typeof window !== 'undefined' ? window.location.origin : '',
        raw: error,
      });
      if (
        errCode === 'auth/popup-closed-by-user' ||
        errCode === 'auth/cancelled-popup-request' ||
        errMessage.includes('popup-closed-by-user') ||
        errMessage.includes('cancelled-popup-request')
      ) {
        return false;
      }
      setSyncError(
        `ไม่สามารถเข้าสู่ระบบเพื่อซิงก์บัญชีได้ (${errCode}: ${errMessage})`
      );
      return false;
    } finally {
      setIsSigningIn(false);
    }
  }, [migrateLocalDraftsOnSignIn]);

  const signOutAccount = useCallback(async () => {
    try {
      await signOutGoogleAccount();
    } catch {
      setSyncError('เกิดข้อผิดพลาดขณะออกจากระบบ');
    }
  }, []);

  // ===========================================================================
  // UNIFIED MUTATION ACTIONS (Instant Local State + Immediate Cloud Sync)
  // ===========================================================================
  const setPostsSynced = useCallback(
    (updater: FeedPost[] | ((prev: FeedPost[]) => FeedPost[])) => {
      const prev = postsRef.current;
      const rawNext = typeof updater === 'function' ? updater(prev) : updater;
      const seenIds = new Set<string>();
      const next: FeedPost[] = [];
      for (const post of rawNext) {
        if (post?.id && !seenIds.has(post.id)) {
          seenIds.add(post.id);
          next.push(post);
        }
      }
      postsRef.current = next;
      setPosts(next);
      saveFeedPostsToStorage(next);

      const prevById = new Map(prev.map((p) => [p.id, p]));
      for (const post of next) {
        const prevPost = prevById.get(post.id);
        if (prevPost !== post) {
          if (isOwnPost(post) || SEED_POST_IDS.has(post.id)) {
            void syncPostToCloud(post, 'active');
          } else if (
            authUser &&
            authUser.emailVerified &&
            globalPostIdsRef.current.has(post.id)
          ) {
            // Cross-user engagement on someone else's public global post (likes + real comments)
            const prevLikes = prevPost?.likesCount ?? 0;
            const prevCommentCount = prevPost?.comments?.length ?? 0;
            if (post.likesCount !== prevLikes || post.comments.length !== prevCommentCount) {
              void updateGlobalPostEngagement(post.id, post.likesCount, post.comments.length);
            }
            if (post.comments.length > prevCommentCount) {
              const prevCommentIds = new Set((prevPost?.comments ?? []).map((c) => c.id));
              post.comments
                .filter((c) => !prevCommentIds.has(c.id))
                .forEach((addedComment) => {
                  void publishGlobalPostComment(authUser.uid, post.id, addedComment);
                });
            }
          }
        }
      }
    },
    [authUser, isOwnPost, syncPostToCloud]
  );

  const upsertPost = useCallback(
    async (post: FeedPost, prependIfNew = false): Promise<boolean> => {
      const prev = postsRef.current;
      const exists = prev.some((p) => p.id === post.id);
      const next = exists
        ? prev.map((p) => (p.id === post.id ? post : p))
        : prependIfNew
          ? [post, ...prev.filter((p) => p.id !== post.id)]
          : [...prev, post];
      postsRef.current = next;
      setPosts(next);
      const saveResult = saveFeedPostsToStorage(next);
      if (!saveResult.ok && saveResult.quotaExceeded) {
        setSyncError(
          'พื้นที่เก็บข้อมูลในเครื่องเต็มชั่วคราว (localStorage quota) ระบบกำลังพยายามซิงก์โพสต์นี้ขึ้นคลาวด์แทน'
        );
      }

      // Stage 1: Real IndexedDB Smart Cache persistence (Base64 chunks <= 8 MB) + background fan-out
      const mediaItems: Array<{ key: string; url: string }> = [];
      for (const m of post.media ?? []) {
        if (m.url) {
          mediaItems.push({ key: m.id, url: m.url });
        }
      }
      if (mediaItems.length === 0 && post.uploadedMediaUrl) {
        mediaItems.push({ key: 'uploaded', url: post.uploadedMediaUrl });
      }
      if (mediaItems.length > 0) {
        void uniSocietyMeshHub.stageBackgroundSync({
          entityId: post.id,
          actionType: 'post_upsert',
          source: post.origin === 'profile' ? 'profile' : 'feed',
          mediaItems,
          isPublic: post.privacy !== 'only-me',
        });
      }

      return syncPostToCloud(post, 'active');
    },
    [syncPostToCloud]
  );

  const archivePost = useCallback(
    (post: FeedPost) => {
      const archivedAtMs = Date.now();
      const nextArchived = movePostToArchiveStorage(post);
      setArchivedPosts(nextArchived);
      setPosts((prev) => {
        const next = prev.filter((p) => p.id !== post.id);
        saveFeedPostsToStorage(next);
        return next;
      });

      if (SEED_POST_IDS.has(post.id)) {
        hiddenSeedPostsRef.current.add(post.id);
        void updateCloudProfileFields({
          hiddenSeedPostIds: Array.from(hiddenSeedPostsRef.current).slice(0, 100),
        });
      }
      void syncPostToCloud(post, 'archived', { archivedAtMs });
    },
    [syncPostToCloud, updateCloudProfileFields]
  );

  const restoreArchivedPost = useCallback(
    (postId: string) => {
      const target = archivedPostsRef.current.find((entry) => entry.post.id === postId);
      if (!target) return;
      const nextArchive = removePostFromArchiveStorage(postId);
      setArchivedPosts(nextArchive);
      setPosts((prev) => {
        if (prev.some((p) => p.id === target.post.id)) return prev;
        const next = [target.post, ...prev];
        saveFeedPostsToStorage(next);
        return next;
      });

      if (SEED_POST_IDS.has(postId)) {
        hiddenSeedPostsRef.current.delete(postId);
        void updateCloudProfileFields({
          hiddenSeedPostIds: Array.from(hiddenSeedPostsRef.current).slice(0, 100),
        });
      }
      void syncPostToCloud(target.post, 'active');
    },
    [syncPostToCloud, updateCloudProfileFields]
  );

  const togglePinPost = useCallback(
    (postId: string) => {
      const target = postsRef.current.find((p) => p.id === postId);
      if (!target || !isOwnPost(target)) return;
      const willPin = !target.isPinned;
      const changedPosts: FeedPost[] = [];

      setPosts((prev) => {
        const next = prev.map((p) => {
          if (p.id === postId) {
            const updated = { ...p, isPinned: willPin };
            changedPosts.push(updated);
            return updated;
          }
          if (willPin && p.isPinned && isOwnPost(p)) {
            const unpinned = { ...p, isPinned: false };
            changedPosts.push(unpinned);
            return unpinned;
          }
          return p;
        });
        saveFeedPostsToStorage(next);
        return next;
      });

      changedPosts.forEach((changed) => {
        void syncPostToCloud(changed, 'active');
      });
    },
    [isOwnPost, syncPostToCloud]
  );

  const hidePost = useCallback(
    (post: FeedPost) => {
      movePostToTrashStorage(post);
      setPosts((prev) => {
        const next = prev.filter((p) => p.id !== post.id);
        saveFeedPostsToStorage(next);
        return next;
      });
      hiddenSeedPostsRef.current.add(post.id);
      void updateCloudProfileFields({
        hiddenSeedPostIds: Array.from(hiddenSeedPostsRef.current).slice(0, 100),
      });
    },
    [updateCloudProfileFields]
  );

  const trashPost = useCallback(
    (post: FeedPost) => {
      const deletedAt = Date.now();
      movePostToTrashStorage(post);
      setPosts((prev) => {
        const next = prev.filter((p) => p.id !== post.id);
        saveFeedPostsToStorage(next);
        return next;
      });

      // Immediately purge local IndexedDB chunks & broadcast Tombstone to any external RELAY_NODES
      void uniSocietyMeshHub.broadcastTombstone(post.id, deletedAt);

      if (SEED_POST_IDS.has(post.id)) {
        hiddenSeedPostsRef.current.add(post.id);
        void updateCloudProfileFields({
          hiddenSeedPostIds: Array.from(hiddenSeedPostsRef.current).slice(0, 100),
        });
        return;
      }

      if (authUser && authUser.emailVerified && !isFirestoreQuotaPaused() && navigator.onLine) {
        const uid = authUser.uid;
        void syncPostToCloud(post, 'deleted', { deletedAtMs: deletedAt });
        void tombstoneGlobalPost(uid, post.id, deletedAt);
      } else {
        uniSocietyMeshHub.enqueueOfflineAction(
          'post_tombstone',
          { entityId: post.id, status: 'deleted', deletedAt, zeroPii: true },
          { postId: post.id, post, deletedAt }
        );
      }
    },
    [authUser, syncPostToCloud, updateCloudProfileFields]
  );

  const restoreTrashedPost = useCallback(
    (post: FeedPost, restoreIndex = 0) => {
      removePostFromTrashStorage(post.id);
      setPosts((prev) => {
        if (prev.some((p) => p.id === post.id)) return prev;
        const copy = [...prev];
        const idx = Math.max(0, Math.min(restoreIndex, copy.length));
        copy.splice(idx, 0, post);
        saveFeedPostsToStorage(copy);
        return copy;
      });

      if (SEED_POST_IDS.has(post.id)) {
        hiddenSeedPostsRef.current.delete(post.id);
        void updateCloudProfileFields({
          hiddenSeedPostIds: Array.from(hiddenSeedPostsRef.current).slice(0, 100),
        });
      }
      void syncPostToCloud(post, 'active');
    },
    [syncPostToCloud, updateCloudProfileFields]
  );

  const deleteArchivedPostPermanently = useCallback(
    (postId: string) => {
      const deletedAt = Date.now();
      const target = archivedPostsRef.current.find((entry) => entry.post.id === postId);
      const nextArchive = removePostFromArchiveStorage(postId);
      setArchivedPosts(nextArchive);

      // Immediately purge all IndexedDB chunks & broadcast Tombstone across relays
      void uniSocietyMeshHub.broadcastTombstone(postId, deletedAt);

      if (target) {
        movePostToTrashStorage(target.post);
        (target.post.media ?? []).forEach((m) => {
          if (m.kind === 'video') {
            void deleteLocalVideoBlob(m.id);
          }
        });
      }

      if (SEED_POST_IDS.has(postId)) {
        hiddenSeedPostsRef.current.add(postId);
        void updateCloudProfileFields({
          hiddenSeedPostIds: Array.from(hiddenSeedPostsRef.current).slice(0, 100),
        });
        return;
      }

      if (authUser && authUser.emailVerified && !isFirestoreQuotaPaused() && navigator.onLine) {
        const uid = authUser.uid;
        if (target?.post) {
          void syncPostToCloud(target.post, 'deleted', { deletedAtMs: deletedAt });
        }
        void tombstoneGlobalPost(uid, postId, deletedAt);

        (target?.post.media ?? []).forEach((m) => {
          if (m.kind === 'video' && m.cloudVideoId && m.cloudVideoChunks) {
            void deleteCloudVideoChunks(uid, m.cloudVideoId, m.cloudVideoChunks);
          }
        });
      } else {
        uniSocietyMeshHub.enqueueOfflineAction(
          'post_tombstone',
          { entityId: postId, status: 'deleted', deletedAt, zeroPii: true },
          { postId, post: target?.post, deletedAt }
        );
      }
    },
    [authUser, deleteCloudVideoChunks, syncPostToCloud, updateCloudProfileFields]
  );

  // Stories actions
  const publishStories = useCallback(
    (newStories: FeedStoryItem[]) => {
      if (newStories.length === 0) return;
      const stamped = newStories.map((story) =>
        story.isOwn
          ? {
              ...story,
              authorId: currentUserId,
              authorName: effectiveUser.displayName,
              authorAvatarUrl: effectiveUser.avatarUrl,
            }
          : story
      );
      setStories((prev) => {
        const next = [...stamped, ...prev];
        saveStoriesToStorage(next);
        return next;
      });
      stamped.forEach((story) => {
        if (story.mediaUrl) {
          void uniSocietyMeshHub.stageBackgroundSync({
            entityId: story.id,
            actionType: 'story_upsert',
            source: 'story',
            mediaItems: [{ key: 'media', url: story.mediaUrl }],
            isPublic: !story.privacy || story.privacy === 'public',
          });
        }
        if (story.mediaKind === 'video' && story.mediaUrl?.startsWith('blob:')) {
          const blobUrl = story.mediaUrl;
          void fetch(blobUrl)
            .then((r) => (r.ok ? r.blob() : null))
            .then((blob) => (blob ? saveLocalVideoBlob(story.id, blob) : null))
            .catch(() => null)
            .finally(() => {
              void syncStoryToCloud(story, 'active');
            });
        } else {
          void syncStoryToCloud(story, 'active');
        }
      });
    },
    [currentUserId, effectiveUser.avatarUrl, effectiveUser.displayName, syncStoryToCloud]
  );

  const updateStoryPrivacy = useCallback(
    (storyId: string, privacy: StoryPrivacyLevel) => {
      let updatedActive: FeedStoryItem | null = null;
      let updatedArchive: FeedStoryItem | null = null;

      setStories((prev) => {
        const next = prev.map((s) => {
          if (s.id === storyId) {
            updatedActive = { ...s, privacy };
            return updatedActive;
          }
          return s;
        });
        saveStoriesToStorage(next);
        return next;
      });

      setArchivedStories((prev) => {
        const next = prev.map((s) => {
          if (s.id === storyId) {
            updatedArchive = { ...s, privacy };
            return updatedArchive;
          }
          return s;
        });
        saveStoryArchiveToStorage(next);
        return next;
      });

      if (updatedActive) {
        void syncStoryToCloud(updatedActive, 'active');
      } else if (updatedArchive) {
        void syncStoryToCloud(updatedArchive, 'archived');
      }
    },
    [syncStoryToCloud]
  );

  const archiveStoryEarly = useCallback(
    (storyId: string) => {
      const target = storiesRef.current.find((s) => s.id === storyId);
      if (!target) return;
      const archivedItem: FeedStoryItem = { ...target, archivedAt: Date.now() };
      setStories((prev) => {
        const next = prev.filter((s) => s.id !== storyId);
        saveStoriesToStorage(next);
        return next;
      });
      setArchivedStories((prev) => {
        const next = mergeUniqueStoriesById([archivedItem], prev);
        saveStoryArchiveToStorage(next);
        return next;
      });
      void syncStoryToCloud(archivedItem, 'archived');
    },
    [syncStoryToCloud]
  );

  const deleteActiveStory = useCallback(
    (storyId: string) => {
      setStories((prev) => {
        const next = prev.filter((s) => s.id !== storyId);
        saveStoriesToStorage(next);
        return next;
      });
      if (SEED_STORY_IDS.has(storyId)) {
        hiddenSeedStoriesRef.current.add(storyId);
        void updateCloudProfileFields({
          hiddenSeedStoryIds: Array.from(hiddenSeedStoriesRef.current).slice(0, 100),
        });
      } else {
        void deleteStoryFromCloud(storyId);
      }
    },
    [deleteStoryFromCloud, updateCloudProfileFields]
  );

  const deleteArchivedStory = useCallback(
    (storyId: string) => {
      setArchivedStories((prev) => {
        const next = prev.filter((s) => s.id !== storyId);
        saveStoryArchiveToStorage(next);
        return next;
      });
      if (SEED_ARCHIVED_STORY_IDS.has(storyId)) {
        hiddenSeedStoriesRef.current.add(storyId);
        void updateCloudProfileFields({
          hiddenSeedStoryIds: Array.from(hiddenSeedStoriesRef.current).slice(0, 100),
        });
      } else {
        void deleteStoryFromCloud(storyId);
      }
    },
    [deleteStoryFromCloud, updateCloudProfileFields]
  );

  const repostArchivedStory = useCallback(
    (archivedStory: FeedStoryItem) => {
      const freshStory: FeedStoryItem = {
        ...archivedStory,
        id: `story-repost-${Date.now()}`,
        createdAt: Date.now(),
        isOwn: true,
        archivedAt: undefined,
      };
      setStories((prev) => {
        const next = [freshStory, ...prev];
        saveStoriesToStorage(next);
        return next;
      });
      void syncStoryToCloud(freshStory, 'active');
    },
    [syncStoryToCloud]
  );

  const addPopClip = useCallback(
    (clip: FeedPopClipItem) => {
      setClips((prev) => {
        const next = [clip, ...prev];
        savePopClipsToStorage(next);
        return next;
      });
      if (clip.mediaUrl) {
        void uniSocietyMeshHub.stageBackgroundSync({
          entityId: clip.id,
          actionType: 'clip_upsert',
          source: 'popclip',
          mediaItems: [{ key: 'media', url: clip.mediaUrl }],
          isPublic: true,
        });
      }
      void syncClipToCloud(clip);
    },
    [syncClipToCloud]
  );

  const updatePopClip = useCallback(
    (clip: FeedPopClipItem) => {
      setClips((prev) => {
        const next = prev.map((c) => (c.id === clip.id ? clip : c));
        savePopClipsToStorage(next);
        return next;
      });
      if (!SEED_CLIP_IDS.has(clip.id)) {
        void syncClipToCloud(clip);
      } else {
        void syncClipToCloud(clip);
      }
    },
    [syncClipToCloud]
  );

  // Profile Gallery actions (side effects run ONCE outside React state updater to prevent StrictMode double writes)
  const updateGalleryStore = useCallback(
    (updater: (prev: ProfileGalleryStore) => ProfileGalleryStore) => {
      const prev = galleryStoreRef.current;
      const next = updater(prev);
      galleryStoreRef.current = next;
      setGalleryStore(next);
      saveProfileGalleryToStorage(next);

      if (isFirestoreQuotaPaused()) return;
      void syncGalleryMetaToCloud(next);

      // Sync any newly added photos in custom albums automatically
      const prevPhotoIds = new Set<string>([
        ...prev.profilePhotos.map((p) => p.id),
        ...prev.coverPhotos.map((p) => p.id),
        ...prev.customAlbums.flatMap((a) => a.photos.map((p) => p.id)),
      ]);

      next.profilePhotos.forEach((p) => {
        if (!prevPhotoIds.has(p.id)) {
          void syncPhotoToCloud('profile', p);
        }
      });
      next.coverPhotos.forEach((p) => {
        if (!prevPhotoIds.has(p.id)) {
          void syncPhotoToCloud('cover', p);
        }
      });
      next.customAlbums.forEach((album) => {
        album.photos.forEach((p) => {
          if (!prevPhotoIds.has(p.id)) {
            void syncPhotoToCloud('album', p, album.id);
          }
        });
      });

      // Keep top profile/cover URL synced on /users/{uid} root doc
      const nextAvatar = next.profilePhotos[0]?.url;
      const nextCover = next.coverPhotos[0]?.url;
      if (nextAvatar && nextAvatar !== prev.profilePhotos[0]?.url) {
        void updateCloudProfileFields({ avatarUrl: nextAvatar });
      }
      if (nextCover && nextCover !== prev.coverPhotos[0]?.url) {
        void updateCloudProfileFields({ coverUrl: nextCover });
      }
    },
    [syncGalleryMetaToCloud, syncPhotoToCloud, updateCloudProfileFields]
  );

  const addSyncedProfilePhoto = useCallback(
    (kind: 'profile' | 'cover' | 'album', photo: ProfilePhotoItem, albumId?: string) => {
      updateGalleryStore((prev) => {
        if (kind === 'profile') {
          return { ...prev, profilePhotos: [photo, ...prev.profilePhotos] };
        }
        if (kind === 'cover') {
          return { ...prev, coverPhotos: [photo, ...prev.coverPhotos] };
        }
        return {
          ...prev,
          customAlbums: prev.customAlbums.map((a) =>
            a.id === albumId ? { ...a, photos: [photo, ...a.photos] } : a
          ),
        };
      });
    },
    [updateGalleryStore]
  );

  const deleteSyncedProfilePhoto = useCallback(
    (kind: 'profile' | 'cover' | 'album', photoId: string, albumId?: string) => {
      updateGalleryStore((prev) => {
        if (kind === 'profile') {
          return { ...prev, profilePhotos: prev.profilePhotos.filter((p) => p.id !== photoId) };
        }
        if (kind === 'cover') {
          return { ...prev, coverPhotos: prev.coverPhotos.filter((p) => p.id !== photoId) };
        }
        return {
          ...prev,
          customAlbums: prev.customAlbums.map((a) =>
            a.id === albumId ? { ...a, photos: a.photos.filter((p) => p.id !== photoId) } : a
          ),
        };
      });

      if (activeUid && !isFirestoreQuotaPaused()) {
        const docId = sanitizeFirestoreDocId(photoId, 'photo');
        const docPath = `users/${activeUid}/photos/${docId}`;
        void deleteDoc(doc(db, 'users', activeUid, 'photos', docId))
          .then(() => {
            knownPhotoDocIdsRef.current.delete(docId);
          })
          .catch((error) => {
            logFirestoreError(error, OperationType.DELETE, docPath);
          });
      }
    },
    [activeUid, updateGalleryStore]
  );

  // Register real Firestore handlers for UniSocietyMeshHub offline queue flush
  useEffect(() => {
    uniSocietyMeshHub.registerFirestoreHandlers({
      onPostUpsert: async (payload) => {
        const post = payload.post as FeedPost | undefined;
        const status =
          (payload.status as 'active' | 'archived' | 'trashed' | 'deleted' | undefined) ?? 'active';
        if (!post || !authUser || !authUser.emailVerified) return false;
        return syncPostToCloud(post, status);
      },
      onPostTombstone: async (payload) => {
        const postId = typeof payload.postId === 'string' ? payload.postId : '';
        const post = payload.post as FeedPost | undefined;
        const deletedAt =
          typeof payload.deletedAt === 'number' ? payload.deletedAt : Date.now();
        if (!postId || !authUser || !authUser.emailVerified) return false;
        if (post) {
          await syncPostToCloud(post, 'deleted', { deletedAtMs: deletedAt });
        }
        return tombstoneGlobalPost(authUser.uid, postId, deletedAt);
      },
      onProfileUpdate: async (payload) => {
        if (!authUser || !authUser.emailVerified) return false;
        return updateUserProfileIdentity({
          displayName: typeof payload.displayName === 'string' ? payload.displayName : undefined,
          roleTitle: typeof payload.roleTitle === 'string' ? payload.roleTitle : undefined,
          bio: typeof payload.bio === 'string' ? payload.bio : undefined,
          intro: payload.intro as ProfileIntroDetails | undefined,
        });
      },
      onStoryUpsert: async (payload) => {
        const story = payload.story as FeedStoryItem | undefined;
        if (!story || !authUser || !authUser.emailVerified) return false;
        await syncStoryToCloud(story, 'active');
        return true;
      },
      onClipUpsert: async (payload) => {
        const clip = payload.clip as FeedPopClipItem | undefined;
        if (!clip || !authUser || !authUser.emailVerified) return false;
        await syncClipToCloud(clip);
        return true;
      },
    });
  }, [authUser, syncClipToCloud, syncPostToCloud, syncStoryToCloud, updateUserProfileIdentity]);

  const value = useMemo<AccountSyncContextValue>(
    () => ({
      authReady,
      authUser,
      isCloudSynced,
      isSigningIn,
      syncError,
      clearSyncError: () => setSyncError(null),
      signInWithGoogle,
      signOutAccount,
      currentUserId,
      effectiveUser,
      verifiedAccount,
      applyApprovedDeviceProfile,
      coverPhotoUrl,
      isOwnPost,
      publicProfiles,
      globalPostsCount,
      syncPublicProfileNow,
      updateUserProfileIdentity,
      posts,
      archivedPosts,
      setPostsSynced,
      upsertPost,
      togglePinPost,
      hidePost,
      archivePost,
      restoreArchivedPost,
      trashPost,
      restoreTrashedPost,
      deleteArchivedPostPermanently,
      stories,
      archivedStories,
      clips,
      publishStories,
      updateStoryPrivacy,
      archiveStoryEarly,
      deleteActiveStory,
      deleteArchivedStory,
      repostArchivedStory,
      addPopClip,
      updatePopClip,
      galleryStore,
      updateGalleryStore,
      addSyncedProfilePhoto,
      deleteSyncedProfilePhoto,
    }),
    [
      authReady,
      authUser,
      isCloudSynced,
      isSigningIn,
      syncError,
      signInWithGoogle,
      signOutAccount,
      currentUserId,
      effectiveUser,
      verifiedAccount,
      applyApprovedDeviceProfile,
      coverPhotoUrl,
      isOwnPost,
      publicProfiles,
      globalPostsCount,
      syncPublicProfileNow,
      updateUserProfileIdentity,
      posts,
      archivedPosts,
      setPostsSynced,
      upsertPost,
      togglePinPost,
      hidePost,
      archivePost,
      restoreArchivedPost,
      trashPost,
      restoreTrashedPost,
      deleteArchivedPostPermanently,
      stories,
      archivedStories,
      clips,
      publishStories,
      updateStoryPrivacy,
      archiveStoryEarly,
      deleteActiveStory,
      deleteArchivedStory,
      repostArchivedStory,
      addPopClip,
      updatePopClip,
      galleryStore,
      updateGalleryStore,
      addSyncedProfilePhoto,
      deleteSyncedProfilePhoto,
    ]
  );

  return <AccountSyncContext.Provider value={value}>{children}</AccountSyncContext.Provider>;
};

export const useAccountSync = (): AccountSyncContextValue => {
  const ctx = useContext(AccountSyncContext);
  if (!ctx) {
    throw new Error('useAccountSync must be used within AccountSyncProvider');
  }
  return ctx;
};
