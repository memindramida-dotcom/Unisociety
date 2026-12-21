import {
  extractYouTubeVideoId,
  resolveMusicYouTubeUrl,
  type StoryMusicTrack,
} from '../components/feed/storiesAndClipsData';

export interface YouTubeResolutionResult {
  videoId: string | null;
  watchUrl: string;
  embedUrl: string | null;
  resolvedTitle?: string;
  resolvedAuthor?: string;
  resolvedThumbnailUrl?: string;
}

const STORAGE_KEY = 'popsocial_yt_vid_cache_v1';
const memoryCache = new Map<string, YouTubeResolutionResult>();
const inFlightRequests = new Map<string, Promise<YouTubeResolutionResult>>();

const buildTrackCacheKey = (
  track: Pick<StoryMusicTrack, 'title' | 'artist'>
): string => {
  const title = (track.title || '').trim().toLowerCase();
  const artist = (track.artist || '').trim().toLowerCase();
  return `${title}::${artist}`;
};

const buildSearchQuery = (
  track: Pick<StoryMusicTrack, 'title' | 'artist'>
): string => {
  const parts = [track.title, track.artist]
    .map((p) => (typeof p === 'string' ? p.trim() : ''))
    .filter(Boolean);
  return parts.join(' ');
};

const readSessionCache = (): Record<string, YouTubeResolutionResult> => {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, YouTubeResolutionResult>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const writeSessionCache = (key: string, value: YouTubeResolutionResult): void => {
  if (typeof window === 'undefined') return;
  try {
    const existing = readSessionCache();
    const keys = Object.keys(existing);
    if (keys.length > 120) {
      delete existing[keys[0]];
    }
    existing[key] = value;
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
  } catch {
    // Ignore sessionStorage quota restrictions
  }
};

/**
 * Verified embeddable YouTube Video IDs (confirmed via YouTube oEmbed API).
 * Ensures instant in-app <iframe> playback even when deployed on static/edge hosts
 * without the Express `/api/youtube-resolve` route.
 */
const VERIFIED_YOUTUBE_TRACKS: ReadonlyArray<{
  match: (title: string, artist: string) => boolean;
  videoId: string;
  resolvedTitle: string;
  resolvedAuthor: string;
}> = [
  {
    match: (title, artist) =>
      title.includes('หนาว') && /(gluay|gluy|กล้วย)/i.test(`${title} ${artist}`),
    videoId: '3haGqvydrlk',
    resolvedTitle: 'หนาว',
    resolvedAuthor: 'Gluy Stamp - Topic',
  },
  {
    match: (title, artist) =>
      title.includes('meditation in asia') || artist.includes('mazelo nostra'),
    videoId: 'L52T5mDY29M',
    resolvedTitle: 'Meditation in Asia',
    resolvedAuthor: 'Mazelo Nostra - Topic',
  },
  {
    match: (title, artist) =>
      title.includes('lucky acoustic') || artist.includes('jesse keller'),
    videoId: 'DUMwoV1_P3c',
    resolvedTitle: 'Lucky Acoustic (Acoustic)',
    resolvedAuthor: 'Jesse Keller - Topic',
  },
  {
    match: (title, artist) =>
      title.includes('soft orange glow') && artist.includes('josh woodward'),
    videoId: 'NHMHbarv5UY',
    resolvedTitle: 'Josh Woodward: "Soft Orange Glow" (Acoustic Performance)',
    resolvedAuthor: 'Josh Woodward',
  },
  {
    match: (title, artist) =>
      title.includes('barcelona') && artist.includes('bane djakovic'),
    videoId: 'aplokJCZMic',
    resolvedTitle: 'Bane Djakovic - Travel memoires - Barcelona (acoustic)',
    resolvedAuthor: 'Bane Djakovic',
  },
  {
    match: (title, artist) =>
      title.includes('all my life') && artist.includes('hasenchat'),
    videoId: 'uxFP6FPynKk',
    resolvedTitle: 'HasenChat Music All my Life',
    resolvedAuthor: 'HasenChat',
  },
];

const findVerifiedYouTubeEntry = (
  track: Pick<StoryMusicTrack, 'title' | 'artist'>
) => {
  const title = (track.title || '').trim().toLowerCase();
  const artist = (track.artist || '').trim().toLowerCase();
  if (!title && !artist) return null;
  return VERIFIED_YOUTUBE_TRACKS.find((entry) => entry.match(title, artist)) ?? null;
};

export const buildYouTubeEmbedUrl = (videoId: string): string => {
  const safeId = extractYouTubeVideoId(videoId);
  if (!safeId) return '';
  const params = new URLSearchParams({
    autoplay: '1',
    enablejsapi: '1',
    playsinline: '1',
    rel: '0',
    modestbranding: '1',
  });
  if (typeof window !== 'undefined' && window.location?.origin) {
    params.set('origin', window.location.origin);
  }
  return `https://www.youtube-nocookie.com/embed/${safeId}?${params.toString()}`;
};

export const toYouTubeEmbedUrl = (rawUrlOrId?: string | null): string =>
  buildYouTubeEmbedUrl(rawUrlOrId || '');

export const getCachedYouTubeVideoId = (
  track: Pick<StoryMusicTrack, 'title' | 'artist' | 'youtubeUrl' | 'youtubeVideoId' | 'licenseUrl'>
): string | null => {
  const direct = resolveMusicYouTubeUrl(track);
  if (direct.videoId) return direct.videoId;

  const verified = findVerifiedYouTubeEntry(track);
  if (verified?.videoId) return verified.videoId;

  const key = buildTrackCacheKey(track);
  if (!key || key === '::') return null;

  const mem = memoryCache.get(key);
  if (mem?.videoId) return mem.videoId;

  const stored = readSessionCache()[key];
  if (stored?.videoId) {
    memoryCache.set(key, stored);
    return stored.videoId;
  }
  return null;
};

/**
 * Resolves a real, embeddable YouTube Video ID for a track:
 * 1. Uses `track.youtubeVideoId` / direct YouTube URL immediately if present.
 * 2. Checks memory & sessionStorage cache.
 * 3. Queries `/api/youtube-resolve` (which verifies embeddability via YouTube oEmbed).
 * 4. Always returns a safe `watchUrl` fallback if no embeddable video exists.
 */
export const resolveTrackYouTubeVideoId = async (
  track: Pick<StoryMusicTrack, 'title' | 'artist' | 'youtubeUrl' | 'youtubeVideoId' | 'licenseUrl'>
): Promise<YouTubeResolutionResult> => {
  const direct = resolveMusicYouTubeUrl(track);
  if (direct.videoId) {
    return {
      videoId: direct.videoId,
      watchUrl: `https://www.youtube.com/watch?v=${direct.videoId}`,
      embedUrl: buildYouTubeEmbedUrl(direct.videoId),
      resolvedThumbnailUrl: `https://i.ytimg.com/vi/${direct.videoId}/hqdefault.jpg`,
    };
  }

  const verified = findVerifiedYouTubeEntry(track);
  if (verified?.videoId) {
    const verifiedResult: YouTubeResolutionResult = {
      videoId: verified.videoId,
      watchUrl: `https://www.youtube.com/watch?v=${verified.videoId}`,
      embedUrl: buildYouTubeEmbedUrl(verified.videoId),
      resolvedTitle: verified.resolvedTitle,
      resolvedAuthor: verified.resolvedAuthor,
      resolvedThumbnailUrl: `https://i.ytimg.com/vi/${verified.videoId}/hqdefault.jpg`,
    };
    const verifiedKey = buildTrackCacheKey(track);
    if (verifiedKey && verifiedKey !== '::') {
      memoryCache.set(verifiedKey, verifiedResult);
      writeSessionCache(verifiedKey, verifiedResult);
    }
    return verifiedResult;
  }

  const key = buildTrackCacheKey(track);
  if (!key || key === '::') {
    return {
      videoId: null,
      watchUrl: direct.href,
      embedUrl: null,
    };
  }

  const memHit = memoryCache.get(key);
  if (memHit) return memHit;

  const sessionHit = readSessionCache()[key];
  if (sessionHit) {
    memoryCache.set(key, sessionHit);
    return sessionHit;
  }

  const existingFlight = inFlightRequests.get(key);
  if (existingFlight) return existingFlight;

  const query = buildSearchQuery(track);
  const requestPromise = (async (): Promise<YouTubeResolutionResult> => {
    try {
      const resp = await fetch(`/api/youtube-resolve?q=${encodeURIComponent(query)}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (!resp.ok) {
        return { videoId: null, watchUrl: direct.href, embedUrl: null };
      }
      const data = (await resp.json()) as {
        videoId?: string | null;
        title?: string;
        authorName?: string;
        thumbnailUrl?: string;
        embeddable?: boolean;
      };
      const validId = data.embeddable ? extractYouTubeVideoId(data.videoId) : null;
      const result: YouTubeResolutionResult = validId
        ? {
            videoId: validId,
            watchUrl: `https://www.youtube.com/watch?v=${validId}`,
            embedUrl: buildYouTubeEmbedUrl(validId),
            resolvedTitle: data.title,
            resolvedAuthor: data.authorName,
            resolvedThumbnailUrl:
              data.thumbnailUrl || `https://i.ytimg.com/vi/${validId}/hqdefault.jpg`,
          }
        : {
            videoId: null,
            watchUrl: direct.href,
            embedUrl: null,
          };

      memoryCache.set(key, result);
      writeSessionCache(key, result);
      return result;
    } catch {
      return { videoId: null, watchUrl: direct.href, embedUrl: null };
    } finally {
      inFlightRequests.delete(key);
    }
  })();

  inFlightRequests.set(key, requestPromise);
  return requestPromise;
};

/**
 * Returns a track enriched with `youtubeVideoId` and `youtubeUrl` if resolvable,
 * without mutating the original object.
 */
export const enrichTrackWithYouTubeVideoId = async (
  track: StoryMusicTrack
): Promise<StoryMusicTrack> => {
  if (extractYouTubeVideoId(track.youtubeVideoId) || extractYouTubeVideoId(track.youtubeUrl)) {
    const id = extractYouTubeVideoId(track.youtubeVideoId) || extractYouTubeVideoId(track.youtubeUrl)!;
    return {
      ...track,
      youtubeVideoId: id,
      youtubeUrl: `https://www.youtube.com/watch?v=${id}`,
    };
  }
  const resolved = await resolveTrackYouTubeVideoId(track);
  if (!resolved.videoId) return track;
  return {
    ...track,
    youtubeVideoId: resolved.videoId,
    youtubeUrl: resolved.watchUrl,
  };
};
