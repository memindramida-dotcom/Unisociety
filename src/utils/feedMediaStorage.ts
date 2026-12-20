import type {
  ArchivedFeedPost,
  FeedComment,
  FeedMediaItem,
  FeedPost,
  TrashedFeedPost,
} from '../types/feed';
import { inferLegacyCreatedAt } from './relativeTime';
import { extractVideoPosterDataUrl } from './mediaPosterAndFit';
import { saveLocalVideoBlob } from './localVideoStore';
import { isMobileTouchDevice } from './mobileVideoPlayback';

const sanitizeComments = (comments: unknown): FeedComment[] => {
  if (!Array.isArray(comments)) return [];
  const now = Date.now();
  return comments
    .filter((c): c is FeedComment => Boolean(c && typeof c === 'object' && 'id' in c))
    .map((c) => {
      const hydratedCreatedAt =
        typeof c.createdAt === 'number' && Number.isFinite(c.createdAt)
          ? c.createdAt
          : inferLegacyCreatedAt(c.id, c.timeAgo, now);

      return {
        ...c,
        createdAt: hydratedCreatedAt,
        imageUrl:
          typeof c.imageUrl === 'string' && !c.imageUrl.startsWith('blob:')
            ? c.imageUrl
            : undefined,
        replies: Array.isArray(c.replies) ? sanitizeComments(c.replies) : [],
      };
    });
};

export const MAX_MEDIA_PER_POST = 10;
export const FEED_POSTS_STORAGE_KEY = 'unisociety_popsocial_feed_posts_v1';
export const FEED_TRASH_STORAGE_KEY = 'unisociety_popsocial_trash_posts_v1';
export const FEED_ARCHIVE_STORAGE_KEY = 'unisociety_popsocial_archive_posts_v1';

const MAX_INLINE_VIDEO_BYTES = 1.2 * 1024 * 1024; // Only tiny videos inline; larger clips stream straight from IndexedDB binary Blob URLs
const MAX_IMAGE_DIMENSION = 1440;
const SMART_VIDEO_COMPRESS_THRESHOLD_BYTES = 6 * 1024 * 1024;
const SMART_VIDEO_MAX_LONG_EDGE = 1280;
const SMART_VIDEO_TARGET_BPS = 2_600_000;
const SMART_AUDIO_TARGET_BPS = 128_000;
const SMART_VIDEO_MAX_TRANSCODE_SEC = 90;

export const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const isSupportedImageFile = (file: File): boolean =>
  file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|avif|heic)$/i.test(file.name);

export const isSupportedVideoFile = (file: File): boolean =>
  file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogg)$/i.test(file.name);

const readFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read file as Data URL'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('FileReader error'));
    reader.readAsDataURL(file);
  });

/**
 * Resize & compress large images into crisp Data URLs so multiple real photos
 * fit comfortably inside browser localStorage and survive page reloads.
 */
const compressImageToDataUrl = async (file: File): Promise<string> => {
  // Keep animated GIFs as-is via FileReader if modest in size
  if (file.type === 'image/gif' && file.size <= 1.5 * 1024 * 1024) {
    return readFileAsDataUrl(file);
  }

  const tempUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Image decode failed'));
      image.src = tempUrl;
    });

    const { naturalWidth: w, naturalHeight: h } = img;
    if (!w || !h) {
      return readFileAsDataUrl(file);
    }

    const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(w, h));
    const targetW = Math.max(1, Math.round(w * scale));
    const targetH = Math.max(1, Math.round(h * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return readFileAsDataUrl(file);
    }

    // Fill soft background before JPEG export so transparent PNGs never turn black
    ctx.fillStyle = '#FAF0F2';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Always output universally decodable JPEG so iOS Safari, Android Chrome, and WebViews
    // render identical crisp photos with zero WebP decoding incompatibility
    return canvas.toDataURL('image/jpeg', 0.84);
  } catch {
    return readFileAsDataUrl(file);
  } finally {
    URL.revokeObjectURL(tempUrl);
  }
};

export interface PreparedMediaResult {
  item: FeedMediaItem;
  objectUrlToTrack?: string;
}

const pickBestStreamingVideoMime = (): string | null => {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return null;
  }
  const candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  return candidates.find((mime) => MediaRecorder.isTypeSupported(mime)) ?? null;
};

/**
 * Adaptive client-side video optimizer for social streaming:
 * - Preserves already-efficient HD clips (<= 6 MB and <= 1920px) untouched with zero quality loss.
 * - Re-encodes oversized/4K uploads into crisp streaming bitrate (~2.6 Mbps video + 128 kbps stereo audio)
 *   only when the transcoded stream is valid and smaller than the original; falls back safely otherwise.
 */
const optimizeVideoForStreaming = async (file: File): Promise<Blob> => {
  if (typeof document === 'undefined' || typeof window === 'undefined') return file;
  // On mobile phones/tablets, real-time canvas + AudioContext + MediaRecorder transcoding of camera
  // videos spikes RAM and causes iOS/Android WebViews to reload/reset the Preview tab. Keep original file!
  if (isMobileTouchDevice()) return file;
  const preferredMime = pickBestStreamingVideoMime();
  if (!preferredMime) return file;

  const srcUrl = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.playsInline = true;
    video.preload = 'metadata';
    video.muted = false;
    video.src = srcUrl;

    const metaReady = await new Promise<boolean>((resolve) => {
      const timer = window.setTimeout(() => resolve(false), 3500);
      video.onloadedmetadata = () => {
        window.clearTimeout(timer);
        resolve(true);
      };
      video.onerror = () => {
        window.clearTimeout(timer);
        resolve(false);
      };
      try {
        video.load();
      } catch {
        window.clearTimeout(timer);
        resolve(false);
      }
    });

    if (!metaReady) return file;

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const duration = video.duration;
    const maxEdge = Math.max(vw, vh);

    const needsOptimization =
      file.size > SMART_VIDEO_COMPRESS_THRESHOLD_BYTES || maxEdge > 1920;

    if (
      !needsOptimization ||
      !vw ||
      !vh ||
      !Number.isFinite(duration) ||
      duration <= 0 ||
      duration > SMART_VIDEO_MAX_TRANSCODE_SEC
    ) {
      return file;
    }

    const scale = Math.min(1, SMART_VIDEO_MAX_LONG_EDGE / maxEdge);
    // Keep even dimensions for hardware H.264 / VP9 encoders
    const targetW = Math.max(2, Math.round((vw * scale) / 2) * 2);
    const targetH = Math.max(2, Math.round((vh * scale) / 2) * 2);

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof canvas.captureStream !== 'function') {
      return file;
    }

    const canvasStream = canvas.captureStream(30);
    const combinedStream = new MediaStream(canvasStream.getVideoTracks());

    // Capture original stereo audio silently into MediaRecorder via AudioContext destination
    // (never muting `video`, which would silence captured audio tracks on Chrome/Firefox!)
    let audioCtx: AudioContext | null = null;
    try {
      const AudioCtxCtor =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtxCtor) {
        audioCtx = new AudioCtxCtor();
        const sourceNode = audioCtx.createMediaElementSource(video);
        const destNode = audioCtx.createMediaStreamDestination();
        sourceNode.connect(destNode);
        destNode.stream.getAudioTracks().forEach((track) => combinedStream.addTrack(track));
      }
    } catch {
      // If browser restricts AudioContext routing, keep original file intact so audio is never lost
      if (audioCtx) {
        audioCtx.close().catch(() => {});
      }
      canvasStream.getTracks().forEach((t) => t.stop());
      return file;
    }

    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(combinedStream, {
      mimeType: preferredMime,
      videoBitsPerSecond: SMART_VIDEO_TARGET_BPS,
      audioBitsPerSecond: SMART_AUDIO_TARGET_BPS,
    });
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const recordedBlob = await new Promise<Blob | null>((resolve) => {
      let rafId = 0;
      const maxWaitMs = Math.min(SMART_VIDEO_MAX_TRANSCODE_SEC * 1000 + 4000, 95_000);
      const cleanupAudio = () => {
        if (audioCtx && audioCtx.state !== 'closed') {
          audioCtx.close().catch(() => {});
        }
      };
      const hardTimer = window.setTimeout(() => {
        window.cancelAnimationFrame(rafId);
        if (recorder.state !== 'inactive') recorder.stop();
        cleanupAudio();
        resolve(null);
      }, maxWaitMs);

      const drawFrame = () => {
        if (video.paused || video.ended) return;
        ctx.drawImage(video, 0, 0, targetW, targetH);
        rafId = window.requestAnimationFrame(drawFrame);
      };

      recorder.onstop = () => {
        window.clearTimeout(hardTimer);
        window.cancelAnimationFrame(rafId);
        combinedStream.getTracks().forEach((t) => t.stop());
        cleanupAudio();
        if (chunks.length === 0) {
          resolve(null);
          return;
        }
        resolve(new Blob(chunks, { type: preferredMime.split(';')[0] }));
      };

      recorder.onerror = () => {
        window.clearTimeout(hardTimer);
        window.cancelAnimationFrame(rafId);
        cleanupAudio();
        resolve(null);
      };

      video.onended = () => {
        if (recorder.state !== 'inactive') recorder.stop();
      };

      video.muted = false;
      video.volume = 1;
      recorder.start(250);
      video
        .play()
        .then(() => {
          rafId = window.requestAnimationFrame(drawFrame);
        })
        .catch(() => {
          window.clearTimeout(hardTimer);
          if (recorder.state !== 'inactive') recorder.stop();
          cleanupAudio();
          resolve(null);
        });
    });

    if (recordedBlob && recordedBlob.size > 0 && recordedBlob.size < file.size * 0.92) {
      return recordedBlob;
    }
    return file;
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(srcUrl);
  }
};

/**
 * Creates an isolated preview / Data URL for each selected media file so
 * files never overwrite or collide with each other.
 */
export const prepareMediaFile = async (
  file: File,
  indexOffset: number
): Promise<PreparedMediaResult> => {
  const uniqueId = `media-${Date.now()}-${indexOffset}-${Math.random().toString(36).slice(2, 7)}`;
  const isVideo = isSupportedVideoFile(file);

  if (isVideo) {
    const [posterUrl, optimizedBlob] = await Promise.all([
      extractVideoPosterDataUrl(file),
      optimizeVideoForStreaming(file),
    ]);
    const finalSizeLabel = formatFileSize(optimizedBlob.size);
    // Always persist the optimized video Blob in IndexedDB + app-level ObjectURL cache
    // so it streams smoothly across Feed <-> Profile switches and page reloads.
    const stableBlobUrl = await saveLocalVideoBlob(uniqueId, optimizedBlob);

    if (optimizedBlob.size <= MAX_INLINE_VIDEO_BYTES) {
      try {
        const inlineSource =
          optimizedBlob instanceof File
            ? optimizedBlob
            : new File([optimizedBlob], file.name, { type: optimizedBlob.type || file.type });
        const dataUrl = await readFileAsDataUrl(inlineSource);
        return {
          item: {
            id: uniqueId,
            kind: 'video',
            url: dataUrl,
            posterUrl,
            fileName: file.name,
            fileSizeLabel: finalSizeLabel,
            isSessionOnly: false,
          },
        };
      } catch {
        // Fallback to IndexedDB-backed stable blob URL below
      }
    }

    return {
      item: {
        id: uniqueId,
        kind: 'video',
        url: stableBlobUrl,
        posterUrl,
        fileName: file.name,
        fileSizeLabel: finalSizeLabel,
        isSessionOnly: false,
      },
    };
  }

  const sizeLabel = formatFileSize(file.size);

  // Image file -> compress cleanly into persistent Data URL
  try {
    const dataUrl = await compressImageToDataUrl(file);
    return {
      item: {
        id: uniqueId,
        kind: 'image',
        url: dataUrl,
        fileName: file.name,
        fileSizeLabel: sizeLabel,
        isSessionOnly: false,
      },
    };
  } catch {
    const objectUrl = URL.createObjectURL(file);
    return {
      item: {
        id: uniqueId,
        kind: 'image',
        url: objectUrl,
        fileName: file.name,
        fileSizeLabel: sizeLabel,
        isSessionOnly: true,
      },
      objectUrlToTrack: objectUrl,
    };
  }
};

const readTrashedPostsFromStorage = (): TrashedFeedPost[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FEED_TRASH_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is TrashedFeedPost =>
        Boolean(entry && typeof entry === 'object' && entry.post && typeof entry.post.id === 'string')
    );
  } catch {
    return [];
  }
};

/**
 * Safely moves a single post into dedicated trash storage without modifying
 * any other posts or comments on the main feed.
 */
export const movePostToTrashStorage = (post: FeedPost): void => {
  if (typeof window === 'undefined') return;
  try {
    const existing = readTrashedPostsFromStorage().filter((entry) => entry.post.id !== post.id);
    const safeMedia = post.media?.filter((m) => !m.url.startsWith('blob:'));
    const sanitizedPost: FeedPost = {
      ...post,
      media: safeMedia && safeMedia.length > 0 ? safeMedia : undefined,
      uploadedMediaUrl: post.uploadedMediaUrl?.startsWith('blob:')
        ? undefined
        : post.uploadedMediaUrl,
      comments: sanitizeComments(post.comments),
    };
    const nextTrash: TrashedFeedPost[] = [
      { post: sanitizedPost, trashedAt: Date.now() },
      ...existing,
    ].slice(0, 30);

    try {
      window.localStorage.setItem(FEED_TRASH_STORAGE_KEY, JSON.stringify(nextTrash));
    } catch {
      // Quota fallback: store lightweight post metadata in trash so ID stays tracked safely
      const compactTrash: TrashedFeedPost[] = nextTrash.map((entry) => ({
        ...entry,
        post: { ...entry.post, media: undefined, uploadedMediaUrl: undefined },
      }));
      window.localStorage.setItem(FEED_TRASH_STORAGE_KEY, JSON.stringify(compactTrash));
    }
  } catch {
    // Never crash UI if storage is unavailable
  }
};

/**
 * Removes a post ID from trash storage when the user clicks Undo.
 */
export const removePostFromTrashStorage = (postId: string): void => {
  if (typeof window === 'undefined') return;
  try {
    const next = readTrashedPostsFromStorage().filter((entry) => entry.post.id !== postId);
    window.localStorage.setItem(FEED_TRASH_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors safely
  }
};

export const loadArchivedPostsFromStorage = (): ArchivedFeedPost[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FEED_ARCHIVE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    const sanitizedArchive = parsed
      .filter(
        (entry): entry is ArchivedFeedPost =>
          Boolean(entry && typeof entry === 'object' && entry.post && typeof entry.post.id === 'string')
      )
      .map((entry) => ({
        archivedAt:
          typeof entry.archivedAt === 'number' && Number.isFinite(entry.archivedAt)
            ? entry.archivedAt
            : now,
        post: {
          ...entry.post,
          createdAt:
            typeof entry.post.createdAt === 'number' && Number.isFinite(entry.post.createdAt)
              ? entry.post.createdAt
              : inferLegacyCreatedAt(entry.post.id, entry.post.timeAgo, now),
          media: Array.isArray(entry.post.media)
            ? entry.post.media.filter((m) => m && typeof m.url === 'string' && !m.url.startsWith('blob:'))
            : undefined,
          comments: sanitizeComments(entry.post.comments),
          hashtags: Array.isArray(entry.post.hashtags) ? entry.post.hashtags : [],
        },
      }));
    const seenArchiveIds = new Set<string>();
    return sanitizedArchive.filter((entry) => {
      if (seenArchiveIds.has(entry.post.id)) return false;
      seenArchiveIds.add(entry.post.id);
      return true;
    });
  } catch {
    return [];
  }
};

/**
 * Safely moves a single post into Archive storage so it is hidden from
 * the main feed & public profile without permanent deletion.
 */
export const movePostToArchiveStorage = (post: FeedPost): ArchivedFeedPost[] => {
  if (typeof window === 'undefined') return [];
  try {
    const existing = loadArchivedPostsFromStorage().filter((entry) => entry.post.id !== post.id);
    const safeMedia = post.media?.filter((m) => !m.url.startsWith('blob:'));
    const safeMusicTrack =
      post.musicTrack &&
      post.musicTrack.localAudioId &&
      post.musicTrack.audioUrl?.startsWith('blob:')
        ? { ...post.musicTrack, audioUrl: undefined }
        : post.musicTrack;
    const sanitizedPost: FeedPost = {
      ...post,
      media: safeMedia && safeMedia.length > 0 ? safeMedia : undefined,
      uploadedMediaUrl: post.uploadedMediaUrl?.startsWith('blob:')
        ? undefined
        : post.uploadedMediaUrl,
      musicTrack: safeMusicTrack,
      comments: sanitizeComments(post.comments),
    };
    const nextArchive: ArchivedFeedPost[] = [
      { post: sanitizedPost, archivedAt: Date.now() },
      ...existing,
    ].slice(0, 50);

    try {
      window.localStorage.setItem(FEED_ARCHIVE_STORAGE_KEY, JSON.stringify(nextArchive));
    } catch {
      const compactArchive: ArchivedFeedPost[] = nextArchive.map((entry, idx) =>
        idx < 5
          ? entry
          : {
              ...entry,
              post: { ...entry.post, media: undefined, uploadedMediaUrl: undefined },
            }
      );
      window.localStorage.setItem(FEED_ARCHIVE_STORAGE_KEY, JSON.stringify(compactArchive));
    }
    return nextArchive;
  } catch {
    return [];
  }
};

/**
 * Removes a post from Archive storage (used when restoring to Profile/Feed or moving to trash).
 */
export const removePostFromArchiveStorage = (postId: string): ArchivedFeedPost[] => {
  if (typeof window === 'undefined') return [];
  try {
    const next = loadArchivedPostsFromStorage().filter((entry) => entry.post.id !== postId);
    window.localStorage.setItem(FEED_ARCHIVE_STORAGE_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
};

/**
 * Safely loads persisted feed posts from localStorage, stripping any dead blob: URLs
 * from previous sessions, hydrating real createdAt timestamps, and respecting trashed & archived posts.
 */
export const loadFeedPostsFromStorage = (seedPosts: FeedPost[]): FeedPost[] => {
  if (typeof window === 'undefined') return seedPosts;
  const hiddenIds = new Set<string>([
    ...readTrashedPostsFromStorage().map((entry) => entry.post.id),
    ...loadArchivedPostsFromStorage().map((entry) => entry.post.id),
  ]);
  const activeSeedPosts = seedPosts.filter((seed) => !hiddenIds.has(seed.id));

  try {
    const raw = window.localStorage.getItem(FEED_POSTS_STORAGE_KEY);
    if (!raw) return activeSeedPosts;

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return activeSeedPosts;

    const now = Date.now();
    const sanitized: FeedPost[] = parsed
      .filter(
        (item): item is FeedPost =>
          Boolean(item && typeof item === 'object' && item.id && !hiddenIds.has(item.id))
      )
      .map((post) => {
        const cleanedMedia = Array.isArray(post.media)
          ? post.media
              .map((m) => {
                if (!m || typeof m !== 'object') return null;
                if (m.kind === 'video') {
                  // Keep video entries even if url was ephemeral blob: — AccountSyncContext re-hydrates from IndexedDB / Firestore chunks!
                  return {
                    ...m,
                    url: typeof m.url === 'string' && !m.url.startsWith('blob:') ? m.url : '',
                  };
                }
                if (typeof m.url === 'string' && !m.url.startsWith('blob:')) {
                  return m;
                }
                return null;
              })
              .filter((m): m is FeedMediaItem => Boolean(m))
          : undefined;

        const cleanedUploadedUrl =
          typeof post.uploadedMediaUrl === 'string' && !post.uploadedMediaUrl.startsWith('blob:')
            ? post.uploadedMediaUrl
            : undefined;

        const hydratedCreatedAt =
          typeof post.createdAt === 'number' && Number.isFinite(post.createdAt)
            ? post.createdAt
            : inferLegacyCreatedAt(post.id, post.timeAgo, now);

        const cleanedMusicTrack =
          post.musicTrack &&
          post.musicTrack.localAudioId &&
          post.musicTrack.audioUrl?.startsWith('blob:')
            ? { ...post.musicTrack, audioUrl: undefined }
            : post.musicTrack;

        return {
          ...post,
          createdAt: hydratedCreatedAt,
          media: cleanedMedia && cleanedMedia.length > 0 ? cleanedMedia : undefined,
          uploadedMediaUrl: cleanedUploadedUrl,
          musicTrack: cleanedMusicTrack,
          comments: sanitizeComments(post.comments),
          hashtags: Array.isArray(post.hashtags) ? post.hashtags : [],
        };
      });

    // Deduplicate by post.id (keeping first/newest occurrence) and preserve non-trashed seed posts
    const seenIds = new Set<string>();
    const uniqueSanitized: FeedPost[] = [];
    for (const post of sanitized) {
      if (!seenIds.has(post.id)) {
        seenIds.add(post.id);
        uniqueSanitized.push(post);
      }
    }
    const missingSeeds = activeSeedPosts.filter((seed) => !seenIds.has(seed.id));
    return [...uniqueSanitized, ...missingSeeds];
  } catch {
    return activeSeedPosts;
  }
};

export interface SaveFeedResult {
  ok: boolean;
  quotaExceeded: boolean;
}

/**
 * Syncs feed posts to localStorage with multi-stage quota fallback so the app
 * never crashes even when users upload many photos or large videos.
 */
export const saveFeedPostsToStorage = (posts: FeedPost[]): SaveFeedResult => {
  if (typeof window === 'undefined') return { ok: true, quotaExceeded: false };

  // Preserve video item records (with id, posterUrl, cloudVideoId) even when url is a session blob:
  // so AccountSyncContext can re-hydrate the real video Blob from IndexedDB immediately on reload.
  const stripEphemeralBlobs = (list: FeedPost[]): FeedPost[] =>
    list.map((post) => {
      const safeMedia = post.media
        ?.map((m) => {
          if (m.kind === 'video') {
            return m.url.startsWith('blob:') ? { ...m, url: '' } : m;
          }
          return m.url.startsWith('blob:') ? null : m;
        })
        .filter((m): m is FeedMediaItem => Boolean(m));
      const safeMusicTrack =
        post.musicTrack &&
        post.musicTrack.localAudioId &&
        post.musicTrack.audioUrl?.startsWith('blob:')
          ? { ...post.musicTrack, audioUrl: undefined }
          : post.musicTrack;
      return {
        ...post,
        media: safeMedia && safeMedia.length > 0 ? safeMedia : undefined,
        uploadedMediaUrl: post.uploadedMediaUrl?.startsWith('blob:')
          ? undefined
          : post.uploadedMediaUrl,
        musicTrack: safeMusicTrack,
        comments: sanitizeComments(post.comments),
      };
    });

  const seenSaveIds = new Set<string>();
  const uniquePosts: FeedPost[] = [];
  for (const post of posts) {
    if (post?.id && !seenSaveIds.has(post.id)) {
      seenSaveIds.add(post.id);
      uniquePosts.push(post);
    }
  }
  const primaryPayload = stripEphemeralBlobs(uniquePosts);

  try {
    window.localStorage.setItem(FEED_POSTS_STORAGE_KEY, JSON.stringify(primaryPayload));
    return { ok: true, quotaExceeded: false };
  } catch {
    // Fallback 1: Strip inline base64 data-URLs from videos (they are already saved in IndexedDB!)
    // while keeping the video item metadata + posterUrl intact!
    try {
      const withoutHeavyVideos = primaryPayload.map((post) => {
        const compactMedia = post.media?.map((m) =>
          m.kind === 'video' && m.url.startsWith('data:') ? { ...m, url: '' } : m
        );
        return {
          ...post,
          media: compactMedia && compactMedia.length > 0 ? compactMedia : undefined,
        };
      });
      window.localStorage.setItem(FEED_POSTS_STORAGE_KEY, JSON.stringify(withoutHeavyVideos));
      return { ok: true, quotaExceeded: true };
    } catch {
      // Fallback 2: Keep newest user posts with photos intact (try 6 -> 3 -> 1) before stripping older cache entries
      for (const maxKept of [6, 3, 1]) {
        try {
          let keptImagePosts = 0;
          const compactPayload = primaryPayload.map((post) => {
            const hasInlineMedia = Boolean(post.media && post.media.length > 0);
            if (hasInlineMedia && keptImagePosts < maxKept) {
              keptImagePosts += 1;
              return post;
            }
            if (hasInlineMedia) {
              return { ...post, media: undefined, uploadedMediaUrl: undefined };
            }
            return post;
          });
          window.localStorage.setItem(FEED_POSTS_STORAGE_KEY, JSON.stringify(compactPayload));
          return { ok: true, quotaExceeded: true };
        } catch {
          // Try smaller retention window next
        }
      }
      return { ok: false, quotaExceeded: true };
    }
  }
};
