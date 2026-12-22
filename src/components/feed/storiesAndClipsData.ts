import type { FeedAvatarVariant, FeedComment } from '../../types/feed';
import type { AudioMixSettings } from '../../utils/storyMusicEngine';

export type VerticalSceneId =
  | 'ari-latte-pour'
  | 'chiangmai-mist-trail'
  | 'botanical-gold-light'
  | 'sunset-river-walk'
  | 'acoustic-night-live'
  | 'matcha-craft-bar'
  | 'bangkok-neon-stroll'
  | 'studio-color-grade';

export type StoryGradientId = 'emerald-gold' | 'pearl-rose' | 'sunset-amber' | 'deep-forest';

export type StoryPrivacyLevel = 'public' | 'friends' | 'custom';

export type StoryEffectId =
  | 'original'
  | 'warm-glow'
  | 'pastel-blush'
  | 'emerald-vivid'
  | 'vintage-film'
  | 'golden-hour'
  | 'mono-classic'
  | 'dream-sparkle';

export type StoryOverlayZone =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'middle-left'
  | 'middle-center'
  | 'middle-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export type StoryCropAspect = 'free' | '9:16' | '4:5' | '1:1' | '16:9';

export interface StoryMusicTrack {
  id: string;
  title: string;
  artist: string;
  durationLabel: string;
  mood: string;
  region?: 'thai' | 'international';
  isCopyrightFree?: boolean;
  licenseType: 'royalty-free' | 'creator-free' | 'commercial-preview';
  licenseCode?: string;
  licenseLabel: string;
  licenseUrl?: string;
  provider?: string;
  attribution?: string;
  artworkUrl?: string;
  audioUrl?: string;
  localAudioId?: string;
  isUserUploaded?: boolean;
  durationSec?: number;
  youtubeUrl?: string;
  youtubeVideoId?: string;
  previewFreqHz: number;
  melodyRatios: number[];
}

/**
 * Returns true ONLY for music tracks chosen from PopSocial's internal music library.
 * User-uploaded external audio files (`isUserUploaded` / `localAudioId`) return false
 * so external audio plays natively without showing YouTube links or floating players.
 */
export const isInternalLibraryMusicTrack = (
  track?: Pick<StoryMusicTrack, 'isUserUploaded' | 'localAudioId'> | null
): boolean => Boolean(track && !track.isUserUploaded && !track.localAudioId);

const YOUTUBE_ALLOWED_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'youtu.be',
]);

const YOUTUBE_VIDEO_ID_PATTERN = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Normalizes a raw YouTube URL (including protocol-less and protocol-relative forms)
 * and strips common trailing punctuation when pasted inside chat/post copy.
 */
const normalizeYouTubeUrlInput = (raw: string): string => {
  const cleaned = raw.trim().replace(/[.,!?;:)\]]+$/, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('//')) return `https:${cleaned}`;
  if (/^(?:www\.|m\.|music\.)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be)(?:\/|\?|$)/i.test(cleaned)) {
    return `https://${cleaned}`;
  }
  return cleaned;
};

/**
 * Extracts a validated 11-character YouTube Video ID from a raw ID or any standard YouTube URL
 * (`watch?v=`, `youtu.be/`, `shorts/`, `embed/`, `live/`, `/v/`, `/e/`, `attribution_link`,
 * `music.youtube.com`, `m.youtube.com`, `youtube-nocookie.com`).
 * Supports URLs with or without protocol. Returns `null` for search URLs or invalid inputs.
 */
export const extractYouTubeVideoId = (raw?: string | null): string | null => {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/[.,!?;:)\]]+$/, '');
  if (!trimmed) return null;
  if (YOUTUBE_VIDEO_ID_PATTERN.test(trimmed)) {
    return trimmed;
  }
  try {
    const normalizedInput = normalizeYouTubeUrlInput(trimmed);
    const parsed = new URL(normalizedInput);
    const host = parsed.hostname.toLowerCase();
    if (
      (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
      !YOUTUBE_ALLOWED_HOSTS.has(host)
    ) {
      return null;
    }
    if (host === 'youtu.be') {
      const seg = parsed.pathname.split('/').filter(Boolean)[0];
      return seg && YOUTUBE_VIDEO_ID_PATTERN.test(seg) ? seg : null;
    }
    const vParam = parsed.searchParams.get('v');
    if (vParam && YOUTUBE_VIDEO_ID_PATTERN.test(vParam)) {
      return vParam;
    }
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts[0] === 'attribution_link') {
      const nested = parsed.searchParams.get('u');
      if (nested) {
        return extractYouTubeVideoId(`https://www.youtube.com${nested.startsWith('/') ? nested : `/${nested}`}`);
      }
    }
    if (
      parts.length >= 2 &&
      (parts[0] === 'embed' ||
        parts[0] === 'shorts' ||
        parts[0] === 'live' ||
        parts[0] === 'v' ||
        parts[0] === 'e') &&
      YOUTUBE_VIDEO_ID_PATTERN.test(parts[1])
    ) {
      return parts[1];
    }
  } catch {
    return null;
  }
  return null;
};

/**
 * Extracts optional start timestamp in seconds from YouTube `t=` or `start=` parameters
 * (supports `90`, `90s`, `1m30s`, `1h2m3s`).
 */
export const extractYouTubeStartSeconds = (raw?: string | null): number | null => {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const parsed = new URL(normalizeYouTubeUrlInput(raw));
    const rawTime =
      parsed.searchParams.get('start') ||
      parsed.searchParams.get('t') ||
      (parsed.hash ? new URLSearchParams(parsed.hash.replace(/^#/, '')).get('t') : null);
    if (!rawTime) return null;
    const clean = rawTime.trim().toLowerCase();
    if (/^\d+$/.test(clean)) {
      const sec = Number.parseInt(clean, 10);
      return sec > 0 ? sec : null;
    }
    const hms = clean.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
    if (hms && (hms[1] || hms[2] || hms[3])) {
      const total =
        Number.parseInt(hms[1] || '0', 10) * 3600 +
        Number.parseInt(hms[2] || '0', 10) * 60 +
        Number.parseInt(hms[3] || '0', 10);
      return total > 0 ? total : null;
    }
  } catch {
    return null;
  }
  return null;
};

/**
 * Resolves a safe YouTube URL & embeddable Video ID for listening to the full track:
 * 1. If the track has a valid `youtubeVideoId` or direct YouTube video URL, returns it directly with `videoId`.
 * 2. Otherwise returns a URL-encoded YouTube search URL (`videoId: null`, `isDirect: false`).
 */
export const resolveMusicYouTubeUrl = (
  track: Pick<StoryMusicTrack, 'title' | 'artist' | 'youtubeUrl' | 'youtubeVideoId' | 'licenseUrl'>
): { href: string; isDirect: boolean; videoId: string | null } => {
  const directId =
    extractYouTubeVideoId(track.youtubeVideoId) ||
    extractYouTubeVideoId(track.youtubeUrl) ||
    extractYouTubeVideoId(track.licenseUrl);

  if (directId) {
    return {
      href: `https://www.youtube.com/watch?v=${directId}`,
      isDirect: true,
      videoId: directId,
    };
  }

  const candidates = [track.youtubeUrl, track.licenseUrl];
  for (const raw of candidates) {
    if (typeof raw !== 'string' || !raw.trim()) continue;
    try {
      const parsed = new URL(raw.trim());
      if (
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        YOUTUBE_ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())
      ) {
        return { href: parsed.toString(), isDirect: true, videoId: null };
      }
    } catch {
      // Ignore invalid URL and fall back to YouTube search
    }
  }

  const query = [track.title, track.artist]
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
    .filter(Boolean)
    .join(' ');
  return {
    href: `https://www.youtube.com/results?search_query=${encodeURIComponent(query || 'music')}`,
    isDirect: false,
    videoId: null,
  };
};

export interface StoryOverlayItem {
  id: string;
  kind: 'text' | 'sticker' | 'mention';
  content: string;
  zone: StoryOverlayZone;
  xPct?: number;
  yPct?: number;
  styleVariant?: 'transparent' | 'emerald' | 'white' | 'gold' | 'rose';
}

export interface StoryLinkAttachment {
  url: string;
  label: string;
  zone: StoryOverlayZone;
  xPct?: number;
  yPct?: number;
}

export type StoryDurationMode = 'auto-music' | '15' | '30' | '45' | '60' | '90' | '120';

export const STORY_DURATION_PRESETS: Array<{
  id: StoryDurationMode;
  label: string;
  shortLabel: string;
  seconds?: number;
}> = [
  { id: 'auto-music', label: 'เล่นยาวตามเพลง', shortLabel: 'ตามเพลง' },
  { id: '15', label: '15 วินาที', shortLabel: '15 วิ', seconds: 15 },
  { id: '30', label: '30 วินาที', shortLabel: '30 วิ', seconds: 30 },
  { id: '45', label: '45 วินาที (แนะนำ)', shortLabel: '45 วิ', seconds: 45 },
  { id: '60', label: '60 วินาที (1 นาที)', shortLabel: '1 นาที', seconds: 60 },
  { id: '90', label: '90 วินาที', shortLabel: '1:30 นาที', seconds: 90 },
  { id: '120', label: '120 วินาที (2 นาที)', shortLabel: '2 นาที', seconds: 120 },
];

export const parseDurationLabelToSec = (label?: string): number | null => {
  if (!label) return null;
  const parts = label.trim().split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
};

export const formatSecondsMmSs = (sec: number): string => {
  const safe = Math.max(0, Math.round(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
};

export const resolveStoryDurationSec = (story: {
  durationMode?: StoryDurationMode;
  durationSec?: number;
  musicTrack?: StoryMusicTrack;
  mediaKind?: FeedStoryItem['mediaKind'];
  trimStartSec?: number;
  trimEndSec?: number;
}): number => {
  if (story.durationMode === 'auto-music' && story.musicTrack) {
    const parsed = parseDurationLabelToSec(story.musicTrack.durationLabel);
    if (parsed && parsed >= 15) return parsed;
    return 60;
  }
  if (story.durationMode && story.durationMode !== 'auto-music') {
    const num = Number(story.durationMode);
    if (Number.isFinite(num) && num >= 10) return num;
  }
  if (
    story.mediaKind === 'video' &&
    typeof story.trimEndSec === 'number' &&
    typeof story.trimStartSec === 'number' &&
    story.trimEndSec > story.trimStartSec + 1
  ) {
    return Math.max(15, Math.round(story.trimEndSec - story.trimStartSec));
  }
  if (typeof story.durationSec === 'number' && story.durationSec >= 15) {
    return story.durationSec;
  }
  // If an older story had short legacy durationSec (< 15), gracefully upgrade to 45s (or full music!)
  if (story.musicTrack) {
    const parsed = parseDurationLabelToSec(story.musicTrack.durationLabel);
    if (parsed && parsed >= 15) return parsed;
    return 60;
  }
  return 45;
};

export interface FeedStoryItem {
  id: string;
  authorId?: string;
  authorName: string;
  authorAvatar: FeedAvatarVariant;
  authorAvatarUrl?: string;
  createdAt: number;
  caption?: string;
  mediaKind: 'scene' | 'image' | 'video' | 'text';
  sceneId?: VerticalSceneId;
  mediaUrl?: string;
  posterUrl?: string;
  cloudVideoId?: string;
  cloudVideoChunks?: number;
  cloudVideoMime?: string;
  gradientId?: StoryGradientId;
  isOwn?: boolean;
  durationSec?: number;
  durationMode?: StoryDurationMode;
  // Rich Facebook-style Story Editor metadata
  musicTrack?: StoryMusicTrack;
  audioMix?: AudioMixSettings;
  effectId?: StoryEffectId;
  isBoomerang?: boolean;
  overlays?: StoryOverlayItem[];
  linkAttachment?: StoryLinkAttachment;
  privacy?: StoryPrivacyLevel;
  customAudienceNames?: string[];
  allowInteraction?: boolean;
  // Video framing, crop aspect & trimmed time range metadata
  mediaZoom?: number;
  panNormX?: number;
  panNormY?: number;
  videoCropAspect?: StoryCropAspect;
  trimStartSec?: number;
  trimEndSec?: number;
  // Story Archive metadata
  archivedAt?: number;
}

export const STORY_EFFECT_OPTIONS: Array<{
  id: StoryEffectId;
  label: string;
  filterClass: string;
  canvasFilter: string;
  overlayTintClass: string;
  swatchClass: string;
}> = [
  {
    id: 'original',
    label: 'ต้นฉบับ',
    filterClass: 'story-fx-original',
    canvasFilter: 'none',
    overlayTintClass: '',
    swatchClass: 'bg-gradient-to-br from-slate-200 to-slate-400',
  },
  {
    id: 'warm-glow',
    label: 'อุ่นละมุน',
    filterClass: 'story-fx-warm-glow',
    canvasFilter: 'brightness(1.08) contrast(1.08) saturate(1.42) sepia(0.28)',
    overlayTintClass: 'bg-gradient-to-tr from-amber-500/20 via-transparent to-yellow-200/25',
    swatchClass: 'bg-gradient-to-br from-amber-200 to-orange-500',
  },
  {
    id: 'pastel-blush',
    label: 'ชมพูพาสเทล',
    filterClass: 'story-fx-pastel-blush',
    canvasFilter: 'brightness(1.1) contrast(0.95) saturate(1.32) hue-rotate(-14deg)',
    overlayTintClass: 'bg-gradient-to-b from-rose-300/28 via-pink-200/14 to-rose-400/22',
    swatchClass: 'bg-gradient-to-br from-pink-200 to-rose-500',
  },
  {
    id: 'emerald-vivid',
    label: 'มรกตคมชัด',
    filterClass: 'story-fx-emerald-vivid',
    canvasFilter: 'contrast(1.18) saturate(1.55) hue-rotate(8deg) brightness(1.03)',
    overlayTintClass: 'bg-gradient-to-t from-emerald-900/28 via-transparent to-teal-300/18',
    swatchClass: 'bg-gradient-to-br from-emerald-300 to-emerald-800',
  },
  {
    id: 'vintage-film',
    label: 'ฟิล์มวินเทจ',
    filterClass: 'story-fx-vintage-film',
    canvasFilter: 'sepia(0.58) contrast(1.12) brightness(0.96) saturate(0.88)',
    overlayTintClass: 'bg-gradient-to-br from-amber-900/26 via-transparent to-amber-300/24',
    swatchClass: 'bg-gradient-to-br from-yellow-200 to-amber-800',
  },
  {
    id: 'golden-hour',
    label: 'ประกายทอง',
    filterClass: 'story-fx-golden-hour',
    canvasFilter: 'brightness(1.12) contrast(1.1) saturate(1.65) sepia(0.35)',
    overlayTintClass: 'bg-gradient-to-tr from-[#D4AF37]/30 via-transparent to-[#FFF3B0]/32',
    swatchClass: 'bg-gradient-to-br from-[#F7DE91] to-[#B68E27]',
  },
  {
    id: 'dream-sparkle',
    label: 'ฟุ้งประกาย',
    filterClass: 'story-fx-dream-sparkle',
    canvasFilter: 'brightness(1.12) contrast(1.06) saturate(1.38)',
    overlayTintClass: 'bg-gradient-to-br from-pink-300/24 via-amber-100/16 to-emerald-300/20',
    swatchClass: 'bg-gradient-to-br from-fuchsia-200 via-amber-200 to-emerald-300',
  },
  {
    id: 'mono-classic',
    label: 'ขาวดำ',
    filterClass: 'story-fx-mono-classic',
    canvasFilter: 'grayscale(1) contrast(1.25) brightness(1.04)',
    overlayTintClass: 'bg-gradient-to-b from-black/15 via-transparent to-black/25',
    swatchClass: 'bg-gradient-to-br from-neutral-300 to-neutral-900',
  },
];

// Verified global & Thai-inspired copyright-safe default tracks (real playable CC0 / CC BY MP3 streams from Openverse: Jamendo & Freesound)
export const STORY_MUSIC_CATALOG: StoryMusicTrack[] = [
  {
    id: 'ov-1243faa0-6d47-481c-b0ee-600aec8f2790',
    title: 'Streets of Bangkok (ถนนกรุงเทพฯ)',
    artist: 'Destructurhead',
    durationLabel: '5:09',
    mood: 'กรุงเทพฯ • ไทย • บรรยากาศเมือง',
    region: 'thai',
    isCopyrightFree: true,
    licenseType: 'creator-free',
    licenseCode: 'CC BY-SA 3.0',
    licenseLabel: 'ยืนยันไม่ติดลิขสิทธิ์ • CC BY-SA 3.0 (ฟรีสำหรับครีเอเตอร์)',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    provider: 'Jamendo',
    attribution: '"Streets of Bangkok" by Destructurhead (CC BY-SA 3.0)',
    audioUrl: 'https://prod-1.storage.jamendo.com/?trackid=1247685&format=mp32',
    previewFreqHz: 329.63,
    melodyRatios: [1, 1.125, 1.25, 1.5, 1.667, 1.5, 1.25, 1],
  },
  {
    id: 'ov-35dc0c87-c930-4315-8605-524852ba151f',
    title: 'Meditation in Asia (ชิลล์เอเชีย-ไทย)',
    artist: 'Mazelo Nostra',
    durationLabel: '5:40',
    mood: 'เอเชีย • ผ่อนคลาย • ไทย',
    region: 'thai',
    isCopyrightFree: true,
    licenseType: 'creator-free',
    licenseCode: 'CC BY-SA 3.0',
    licenseLabel: 'ยืนยันไม่ติดลิขสิทธิ์ • CC BY-SA 3.0 (ฟรีสำหรับครีเอเตอร์)',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    provider: 'Jamendo',
    attribution: '"Meditation in Asia" by Mazelo Nostra (CC BY-SA 3.0)',
    audioUrl: 'https://prod-1.storage.jamendo.com/?trackid=1740775&format=mp32',
    youtubeVideoId: 'L52T5mDY29M',
    youtubeUrl: 'https://www.youtube.com/watch?v=L52T5mDY29M',
    previewFreqHz: 293.66,
    melodyRatios: [1, 1.125, 1.333, 1.5, 1.667, 1.5, 1.333, 1],
  },
  {
    id: 'ov-ea4ef155-35a9-46bb-b136-4e4f8f2223d9',
    title: 'Lucky Acoustic',
    artist: 'Jesse Keller',
    durationLabel: '3:22',
    mood: 'สดใส • อะคูสติก',
    region: 'international',
    isCopyrightFree: true,
    licenseType: 'creator-free',
    licenseCode: 'CC BY 3.0',
    licenseLabel: 'ยืนยันไม่ติดลิขสิทธิ์ • CC BY 3.0 (ใช้ได้เชิงพาณิชย์)',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
    provider: 'Jamendo',
    attribution: '"Lucky Acoustic" by Jesse Keller (CC BY 3.0)',
    audioUrl: 'https://prod-1.storage.jamendo.com/?trackid=1540859&format=mp32',
    youtubeVideoId: 'DUMwoV1_P3c',
    youtubeUrl: 'https://www.youtube.com/watch?v=DUMwoV1_P3c',
    previewFreqHz: 329.63,
    melodyRatios: [1, 1.25, 1.5, 1.875, 1.5, 1.25, 1.333, 1.5],
  },
  {
    id: 'ov-2ede71c8-18be-4a17-ab28-aa3bb1dac503',
    title: 'Chill Lofi Melody Loop 95 BPM',
    artist: 'holizna',
    durationLabel: '0:40',
    mood: 'ชิลล์ • Lo-fi • คาเฟ่',
    region: 'international',
    isCopyrightFree: true,
    licenseType: 'royalty-free',
    licenseCode: 'CC0 1.0',
    licenseLabel: 'ยืนยันไม่ติดลิขสิทธิ์ • CC0 สาธารณสมบัติ 100%',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    provider: 'Freesound',
    attribution: '"Chill Lofi Melody Loop 95 BPM" by holizna (CC0 1.0)',
    audioUrl: 'https://cdn.freesound.org/previews/629/629147_12574855-hq.mp3',
    previewFreqHz: 311.13,
    melodyRatios: [1, 1.2, 1.5, 1.8, 1.5, 1.2, 1.333, 1],
  },
  {
    id: 'ov-6124356e-404c-412c-9301-af9bcbce2fe6',
    title: 'Calm Chill Hip Hop Beat',
    artist: 'klaudux',
    durationLabel: '2:13',
    mood: 'ชิลล์ • บีท • Lo-fi',
    region: 'international',
    isCopyrightFree: true,
    licenseType: 'royalty-free',
    licenseCode: 'CC0 1.0',
    licenseLabel: 'ยืนยันไม่ติดลิขสิทธิ์ • CC0 สาธารณสมบัติ 100%',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    provider: 'Freesound',
    attribution: '"Hip Hop beat Chill, calm, music" by klaudux (CC0 1.0)',
    audioUrl: 'https://cdn.freesound.org/previews/264/264081_4123808-hq.mp3',
    previewFreqHz: 261.63,
    melodyRatios: [1, 1.25, 1.5, 1.667, 1.5, 1.25, 1.125, 1],
  },
  {
    id: 'ov-5893b2f7-841d-4fdf-a10e-d258ac144a82',
    title: 'Soft Orange Glow',
    artist: 'Josh Woodward',
    durationLabel: '3:16',
    mood: 'ป๊อป • อบอุ่น',
    region: 'international',
    isCopyrightFree: true,
    licenseType: 'creator-free',
    licenseCode: 'CC BY 3.0',
    licenseLabel: 'ยืนยันไม่ติดลิขสิทธิ์ • CC BY 3.0 (ใช้ได้เชิงพาณิชย์)',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
    provider: 'Jamendo',
    attribution: '"Soft Orange Glow" by Josh Woodward (CC BY 3.0)',
    audioUrl: 'https://prod-1.storage.jamendo.com/?trackid=215756&format=mp32',
    youtubeVideoId: 'NHMHbarv5UY',
    youtubeUrl: 'https://www.youtube.com/watch?v=NHMHbarv5UY',
    previewFreqHz: 392.0,
    melodyRatios: [1, 1.125, 1.25, 1.5, 1.667, 1.5, 1.25, 1],
  },
  {
    id: 'ov-e7fc9ba2-c3bf-4eba-986f-598c0def9453',
    title: 'Melancholy Piano Melody',
    artist: 'SamRodeghier',
    durationLabel: '0:57',
    mood: 'เปียโน • ชิลล์',
    region: 'international',
    isCopyrightFree: true,
    licenseType: 'royalty-free',
    licenseCode: 'CC0 1.0',
    licenseLabel: 'ยืนยันไม่ติดลิขสิทธิ์ • CC0 สาธารณสมบัติ 100%',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    provider: 'Freesound',
    attribution: '"Melancholy Piano Melody" by SamRodeghier (CC0 1.0)',
    audioUrl: 'https://cdn.freesound.org/previews/496/496113_3402804-hq.mp3',
    previewFreqHz: 293.66,
    melodyRatios: [1, 1.2, 1.5, 1.8, 1.5, 1.2, 1.333, 1],
  },
  {
    id: 'ov-022ba3a1-f275-4696-8d8a-2e5a527a6faa',
    title: 'Chill Guitar with Drums',
    artist: 'joshuaempyre',
    durationLabel: '0:59',
    mood: 'กีตาร์ • อะคูสติก • ชิลล์',
    region: 'international',
    isCopyrightFree: true,
    licenseType: 'creator-free',
    licenseCode: 'CC BY 4.0',
    licenseLabel: 'ยืนยันไม่ติดลิขสิทธิ์ • CC BY 4.0 (ใช้ได้เชิงพาณิชย์)',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    provider: 'Freesound',
    attribution: '"Chill Guitar with Drums" by joshuaempyre (CC BY 4.0)',
    audioUrl: 'https://cdn.freesound.org/previews/250/250750_4146089-hq.mp3',
    previewFreqHz: 349.23,
    melodyRatios: [1, 1.25, 1.5, 1.875, 1.5, 1.25, 1.125, 1],
  },
  {
    id: 'ov-1bc35d8f-2c58-4e9b-aa5b-12a21e4a2a44',
    title: 'BARCELONA (acoustic)',
    artist: 'Bane Djakovic',
    durationLabel: '3:29',
    mood: 'ชิลล์ • อะคูสติก',
    region: 'international',
    isCopyrightFree: true,
    licenseType: 'creator-free',
    licenseCode: 'CC BY 3.0',
    licenseLabel: 'ยืนยันไม่ติดลิขสิทธิ์ • CC BY 3.0 (ใช้ได้เชิงพาณิชย์)',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
    provider: 'Jamendo',
    attribution: '"BARCELONA (acoustic)" by Bane Djakovic (CC BY 3.0)',
    audioUrl: 'https://prod-1.storage.jamendo.com/?trackid=994896&format=mp32',
    youtubeVideoId: 'aplokJCZMic',
    youtubeUrl: 'https://www.youtube.com/watch?v=aplokJCZMic',
    previewFreqHz: 349.23,
    melodyRatios: [1, 1.125, 1.333, 1.5, 1.333, 1.25, 1.125, 1],
  },
  {
    id: 'ov-b9092e94-aab0-4a26-bfdc-f0d6a417f1be',
    title: 'Old Jazz Cafe (BK Club Mix)',
    artist: "DJ A'Kira",
    durationLabel: '4:07',
    mood: 'แจ๊ส • คาเฟ่',
    region: 'international',
    isCopyrightFree: true,
    licenseType: 'creator-free',
    licenseCode: 'CC BY-SA 3.0',
    licenseLabel: 'ยืนยันไม่ติดลิขสิทธิ์ • CC BY-SA 3.0 (ฟรีสำหรับครีเอเตอร์)',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    provider: 'Jamendo',
    attribution: '"Old Jazz Cafe" by DJ A\'Kira (CC BY-SA 3.0)',
    audioUrl: 'https://prod-1.storage.jamendo.com/?trackid=544362&format=mp32',
    previewFreqHz: 261.63,
    melodyRatios: [1, 1.25, 1.5, 1.667, 1.5, 1.25, 1.125, 1],
  },
  {
    id: 'ov-c10a8654-38e5-4c70-bdce-391f95ba10cb',
    title: 'Emotional Piano Melody',
    artist: 'iliyabylich04',
    durationLabel: '1:09',
    mood: 'เปียโน • ละมุน',
    region: 'international',
    isCopyrightFree: true,
    licenseType: 'royalty-free',
    licenseCode: 'CC0 1.0',
    licenseLabel: 'ยืนยันไม่ติดลิขสิทธิ์ • CC0 สาธารณสมบัติ 100%',
    licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
    provider: 'Freesound',
    attribution: '"Emotional Piano Melody" by iliyabylich04 (CC0 1.0)',
    audioUrl: 'https://cdn.freesound.org/previews/641/641077_14128260-hq.mp3',
    previewFreqHz: 369.99,
    melodyRatios: [1, 1.25, 1.5, 1.875, 2, 1.5, 1.25, 1.5],
  },
  {
    id: 'ov-fff9189a-faed-4330-a4a3-9e3516dd11fb',
    title: 'All My Life (Pop Mix)',
    artist: 'Hasenchat',
    durationLabel: '5:43',
    mood: 'ป๊อป • แดนซ์',
    region: 'international',
    isCopyrightFree: true,
    licenseType: 'creator-free',
    licenseCode: 'CC BY-SA 3.0',
    licenseLabel: 'ยืนยันไม่ติดลิขสิทธิ์ • CC BY-SA 3.0 (ฟรีสำหรับครีเอเตอร์)',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    provider: 'Jamendo',
    attribution: '"All My Life (Pop Mix)" by Hasenchat (CC BY-SA 3.0)',
    audioUrl: 'https://prod-1.storage.jamendo.com/?trackid=1270845&format=mp32',
    youtubeVideoId: 'uxFP6FPynKk',
    youtubeUrl: 'https://www.youtube.com/watch?v=uxFP6FPynKk',
    previewFreqHz: 440.0,
    melodyRatios: [1, 1.25, 1.5, 2, 1.5, 1.25, 1.125, 1.5],
  },
];

export const STORY_STICKER_CATALOG: Array<{ id: string; text: string; category: string }> = [
  { id: 'stk-sparkle', text: '✨ ปังมาก', category: 'ยอดนิยม' },
  { id: 'stk-love', text: '💛 รักเลย', category: 'ยอดนิยม' },
  { id: 'stk-coffee', text: '☕ คาเฟ่ไทม์', category: 'ไลฟ์สไตล์' },
  { id: 'stk-checkin', text: '📍 เช็กอิน', category: 'ไลฟ์สไตล์' },
  { id: 'stk-vibe', text: '🌸 มู้ดดีมาก', category: 'อารมณ์' },
  { id: 'stk-fire', text: '🔥 ฮอตสุดๆ', category: 'ยอดนิยม' },
  { id: 'stk-music', text: '🎶 ฟังเพลิน', category: 'ดนตรี' },
  { id: 'stk-vip', text: '👑 PopSocial', category: 'แบรนด์' },
  { id: 'stk-heart-eyes', text: '😍', category: 'อีโมจิ' },
  { id: 'stk-party', text: '🎉', category: 'อีโมจิ' },
  { id: 'stk-leaf', text: '🌿', category: 'อีโมจิ' },
  { id: 'stk-star', text: '⭐', category: 'อีโมจิ' },
];

export const STORY_COMMUNITY_USERS: Array<{
  id: string;
  name: string;
  handle: string;
  avatar: FeedAvatarVariant;
}> = [
  { id: 'u-khaohom', name: 'น้องข้าวหอม', handle: '@khaohom', avatar: 'khaohom' },
  { id: 'u-pmark', name: 'พี่มาร์ค', handle: '@pmark', avatar: 'pmark' },
  { id: 'u-somsai', name: 'ส้มใส', handle: '@somsai', avatar: 'somsai' },
  { id: 'u-nene', name: 'เนเน่', handle: '@nene', avatar: 'nene' },
  { id: 'u-songkhun', name: 'ซองคุณ', handle: '@songkhun', avatar: 'songkhun' },
  { id: 'u-boss', name: 'บอส', handle: '@boss', avatar: 'boss' },
  { id: 'u-milin', name: 'มิลิน', handle: '@milin', avatar: 'milin' },
  { id: 'u-tonnam', name: 'ต้นน้ำ', handle: '@tonnam', avatar: 'tonnam' },
];

export const getStoryEffectOption = (effectId?: StoryEffectId) =>
  STORY_EFFECT_OPTIONS.find((e) => e.id === effectId) ?? STORY_EFFECT_OPTIONS[0];

export const getStoryEffectFilterClass = (effectId?: StoryEffectId): string =>
  getStoryEffectOption(effectId).filterClass;

export const getStoryEffectOverlayTintClass = (effectId?: StoryEffectId): string =>
  getStoryEffectOption(effectId).overlayTintClass;

// Static compiled Tailwind coordinate maps (10%–90% in smooth 5% steps, zero inline styles!)
const X_PCT_CLASSES: Record<number, string> = {
  10: 'left-[10%]',
  15: 'left-[15%]',
  20: 'left-[20%]',
  25: 'left-[25%]',
  30: 'left-[30%]',
  35: 'left-[35%]',
  40: 'left-[40%]',
  45: 'left-[45%]',
  50: 'left-[50%]',
  55: 'left-[55%]',
  60: 'left-[60%]',
  65: 'left-[65%]',
  70: 'left-[70%]',
  75: 'left-[75%]',
  80: 'left-[80%]',
  85: 'left-[85%]',
  90: 'left-[90%]',
};

const Y_PCT_CLASSES: Record<number, string> = {
  15: 'top-[15%]',
  20: 'top-[20%]',
  25: 'top-[25%]',
  30: 'top-[30%]',
  35: 'top-[35%]',
  40: 'top-[40%]',
  45: 'top-[45%]',
  50: 'top-[50%]',
  55: 'top-[55%]',
  60: 'top-[60%]',
  65: 'top-[65%]',
  70: 'top-[70%]',
  75: 'top-[75%]',
  80: 'top-[80%]',
  85: 'top-[85%]',
};

export const snapPercentToStep = (val: number, min: number, max: number): number => {
  const clamped = Math.min(max, Math.max(min, val));
  return Math.round(clamped / 5) * 5;
};

export const getStoryOverlayZoneClass = (zone: StoryOverlayZone): string => {
  switch (zone) {
    case 'top-left':
      return 'top-[22%] left-[24%] -translate-x-1/2 -translate-y-1/2';
    case 'top-center':
      return 'top-[22%] left-[50%] -translate-x-1/2 -translate-y-1/2';
    case 'top-right':
      return 'top-[22%] left-[76%] -translate-x-1/2 -translate-y-1/2';
    case 'middle-left':
      return 'top-[50%] left-[24%] -translate-x-1/2 -translate-y-1/2';
    case 'middle-center':
      return 'top-[50%] left-[50%] -translate-x-1/2 -translate-y-1/2';
    case 'middle-right':
      return 'top-[50%] left-[76%] -translate-x-1/2 -translate-y-1/2';
    case 'bottom-left':
      return 'top-[74%] left-[24%] -translate-x-1/2 -translate-y-1/2';
    case 'bottom-center':
      return 'top-[74%] left-[50%] -translate-x-1/2 -translate-y-1/2';
    case 'bottom-right':
      return 'top-[74%] left-[76%] -translate-x-1/2 -translate-y-1/2';
  }
};

export const getStoryOverlayPositionClass = (
  xPct?: number,
  yPct?: number,
  fallbackZone: StoryOverlayZone = 'middle-center'
): string => {
  if (typeof xPct === 'number' && typeof yPct === 'number') {
    const sx = snapPercentToStep(xPct, 10, 90);
    const sy = snapPercentToStep(yPct, 15, 85);
    return `${X_PCT_CLASSES[sx] ?? 'left-[50%]'} ${Y_PCT_CLASSES[sy] ?? 'top-[50%]'} -translate-x-1/2 -translate-y-1/2`;
  }
  return getStoryOverlayZoneClass(fallbackZone);
};

export const getStoryPrivacyLabel = (privacy?: StoryPrivacyLevel): string => {
  switch (privacy ?? 'public') {
    case 'friends':
      return 'เพื่อน';
    case 'custom':
      return 'กำหนดเอง';
    default:
      return 'สาธารณะ';
  }
};

// Static compiled Tailwind transform maps for video zoom out (< 100%) / zoom in (> 100%) & free 2D pan (zero inline styles!)
const VIDEO_ZOOM_STEPS: Array<{ threshold: number; cls: string }> = [
  { threshold: 0.45, cls: 'scale-[0.4]' },
  { threshold: 0.55, cls: 'scale-[0.5]' },
  { threshold: 0.65, cls: 'scale-[0.6]' },
  { threshold: 0.75, cls: 'scale-[0.7]' },
  { threshold: 0.85, cls: 'scale-[0.8]' },
  { threshold: 0.95, cls: 'scale-[0.9]' },
  { threshold: 1.05, cls: 'scale-100' },
  { threshold: 1.15, cls: 'scale-[1.1]' },
  { threshold: 1.27, cls: 'scale-[1.2]' },
  { threshold: 1.42, cls: 'scale-[1.35]' },
  { threshold: 1.6, cls: 'scale-[1.5]' },
  { threshold: 1.8, cls: 'scale-[1.7]' },
  { threshold: 2.05, cls: 'scale-[1.95]' },
  { threshold: 2.35, cls: 'scale-[2.25]' },
  { threshold: 99, cls: 'scale-[2.5]' },
];

const PAN_X_CLASSES: Record<number, string> = {
  [-35]: '-translate-x-[35%]',
  [-30]: '-translate-x-[30%]',
  [-25]: '-translate-x-[25%]',
  [-20]: '-translate-x-[20%]',
  [-15]: '-translate-x-[15%]',
  [-10]: '-translate-x-[10%]',
  [-5]: '-translate-x-[5%]',
  [0]: 'translate-x-0',
  [5]: 'translate-x-[5%]',
  [10]: 'translate-x-[10%]',
  [15]: 'translate-x-[15%]',
  [20]: 'translate-x-[20%]',
  [25]: 'translate-x-[25%]',
  [30]: 'translate-x-[30%]',
  [35]: 'translate-x-[35%]',
};

const PAN_Y_CLASSES: Record<number, string> = {
  [-35]: '-translate-y-[35%]',
  [-30]: '-translate-y-[30%]',
  [-25]: '-translate-y-[25%]',
  [-20]: '-translate-y-[20%]',
  [-15]: '-translate-y-[15%]',
  [-10]: '-translate-y-[10%]',
  [-5]: '-translate-y-[5%]',
  [0]: 'translate-y-0',
  [5]: 'translate-y-[5%]',
  [10]: 'translate-y-[10%]',
  [15]: 'translate-y-[15%]',
  [20]: 'translate-y-[20%]',
  [25]: 'translate-y-[25%]',
  [30]: 'translate-y-[30%]',
  [35]: 'translate-y-[35%]',
};

export const getStoryVideoTransformClass = (
  zoom = 1,
  panNormX = 0,
  panNormY = 0
): string => {
  const scaleCls =
    VIDEO_ZOOM_STEPS.find((s) => zoom <= s.threshold)?.cls ?? 'scale-100';
  const sx = snapPercentToStep(panNormX * 100, -35, 35);
  const sy = snapPercentToStep(panNormY * 100, -35, 35);
  return `origin-top ${PAN_X_CLASSES[sx] ?? 'translate-x-0'} ${PAN_Y_CLASSES[sy] ?? 'translate-y-0'} ${scaleCls}`;
};

export const getStoryVideoCropFrameClass = (aspect?: StoryCropAspect): string => {
  switch (aspect) {
    case '1:1':
      return 'w-full max-w-full max-h-full aspect-square rounded-2xl overflow-hidden bg-[#0A1C15]/90 shadow-2xl border border-[#D4AF37]/35';
    case '4:5':
      return 'w-full max-w-full max-h-full aspect-[4/5] rounded-2xl overflow-hidden bg-[#0A1C15]/90 shadow-2xl border border-[#D4AF37]/35';
    case '16:9':
      return 'w-full max-w-full max-h-full aspect-video rounded-2xl overflow-hidden bg-[#0A1C15]/90 shadow-2xl border border-[#D4AF37]/35';
    default:
      return 'w-full h-full max-w-full max-h-full overflow-hidden';
  }
};

export interface FeedPopClipItem {
  id: string;
  authorId?: string;
  authorName: string;
  authorAvatar: FeedAvatarVariant;
  authorAvatarUrl?: string;
  createdAt: number;
  title: string;
  caption: string;
  hashtags: string[];
  audioLabel: string;
  viewsCount: number;
  likesCount: number;
  likedByMe: boolean;
  savedByMe?: boolean;
  isFollowing: boolean;
  sharesCount: number;
  comments: FeedComment[];
  durationLabel: string;
  mediaKind: 'scene' | 'video' | 'image';
  sceneId?: VerticalSceneId;
  mediaUrl?: string;
  posterUrl?: string;
  cloudVideoId?: string;
  cloudVideoChunks?: number;
  cloudVideoMime?: string;
  isOwn?: boolean;
}

const STORIES_STORAGE_KEY = 'unisociety_popsocial_stories_v1';
const STORY_ARCHIVE_STORAGE_KEY = 'unisociety_popsocial_story_archive_v1';
const CLIPS_STORAGE_KEY = 'unisociety_popsocial_clips_v1';

const BASE_NOW = Date.now();
const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
export const STORY_LIFETIME_MS = DAY;

export const isStoryOlderThan24h = (story: FeedStoryItem, now = Date.now()): boolean =>
  now - story.createdAt >= STORY_LIFETIME_MS;

export const formatRemainingStoryHours = (createdAt: number, now = Date.now()): string => {
  const remMs = STORY_LIFETIME_MS - (now - createdAt);
  if (remMs <= 0) return 'ครบ 24 ชม. แล้ว';
  const remHours = Math.ceil(remMs / HOUR);
  if (remHours <= 1) {
    const remMins = Math.max(1, Math.ceil(remMs / MIN));
    return `เหลือ ${remMins} นาที`;
  }
  return `เหลือ ${remHours} ชม.`;
};

export const INITIAL_STORIES: FeedStoryItem[] = [
  {
    id: 'story-khaohom',
    authorName: 'น้องข้าวหอม',
    authorAvatar: 'khaohom',
    createdAt: BASE_NOW - 18 * MIN,
    caption: 'ลาเต้เย็นแก้วแรกของวัน ย่านอารีย์แสงบ่ายสวยมากค่า ✨☕',
    mediaKind: 'scene',
    sceneId: 'ari-latte-pour',
    durationSec: 45,
    durationMode: '45',
  },
  {
    id: 'story-pmark',
    authorName: 'พี่มาร์ค',
    authorAvatar: 'pmark',
    createdAt: BASE_NOW - 45 * MIN,
    caption: 'ทะเลหมอกยามเช้าที่เชียงใหม่ อากาศ 17 องศา สดชื่นสุด ๆ 🏔️🌿',
    mediaKind: 'scene',
    sceneId: 'chiangmai-mist-trail',
    durationSec: 45,
    durationMode: '45',
  },
  {
    id: 'story-somsai',
    authorName: 'ส้มใส',
    authorAvatar: 'somsai',
    createdAt: BASE_NOW - 1.5 * HOUR,
    caption: 'แสงทองกระทบกระจกเรือนพฤกษศาสตร์ กำลังเก็บสีไปทำโทนสไลด์ใหม่ 💛',
    mediaKind: 'scene',
    sceneId: 'botanical-gold-light',
    durationSec: 45,
    durationMode: '45',
  },
  {
    id: 'story-nene',
    authorName: 'เนเน่',
    authorAvatar: 'nene',
    createdAt: BASE_NOW - 2.3 * HOUR,
    caption: 'เดินรับลมเย็นริมน้ำก่อนเริ่มไลฟ์ค่ำนี้ เจอกัน 19:30 น. นะคะ 🌸',
    mediaKind: 'scene',
    sceneId: 'sunset-river-walk',
    durationSec: 45,
    durationMode: '45',
  },
  {
    id: 'story-songkhun',
    authorName: 'ซองคุณ',
    authorAvatar: 'songkhun',
    createdAt: BASE_NOW - 3.5 * HOUR,
    caption: 'ลองสูตรเกรดสีฟิล์มใน Pop Studio จบใน 2 นาที 🎬✨',
    mediaKind: 'scene',
    sceneId: 'studio-color-grade',
    durationSec: 45,
    durationMode: '45',
  },
  {
    id: 'story-milin',
    authorName: 'มิลิน',
    authorAvatar: 'milin',
    createdAt: BASE_NOW - 5 * HOUR,
    caption: 'ซ้อมเพลงอะคูสติกเตรียมไลฟ์คืนนี้ ใครอยากขอเพลงทักมาได้เลย 🎸',
    mediaKind: 'scene',
    sceneId: 'acoustic-night-live',
    durationSec: 45,
    durationMode: '45',
  },
];

export const INITIAL_ARCHIVED_STORIES: FeedStoryItem[] = [
  {
    id: 'story-archive-seed-1',
    authorName: 'คุณรมิดา สุขใจ',
    authorAvatar: 'ramida',
    createdAt: BASE_NOW - 2 * DAY,
    archivedAt: BASE_NOW - 1 * DAY,
    caption: 'วันพักผ่อนสุดละมุนในสวนพฤกษศาสตร์ แสงทองสวยมาก 🌿✨',
    mediaKind: 'scene',
    sceneId: 'botanical-gold-light',
    isOwn: true,
    durationSec: 60,
    durationMode: 'auto-music',
    musicTrack: STORY_MUSIC_CATALOG[0],
    effectId: 'golden-hour',
    privacy: 'public',
    allowInteraction: true,
    overlays: [
      {
        id: 'arch-ov-1',
        kind: 'text',
        content: 'Golden Afternoon ✨',
        zone: 'middle-center',
        xPct: 50,
        yPct: 45,
        styleVariant: 'emerald',
      },
    ],
  },
  {
    id: 'story-archive-seed-2',
    authorName: 'คุณรมิดา สุขใจ',
    authorAvatar: 'ramida',
    createdAt: BASE_NOW - 5 * DAY,
    archivedAt: BASE_NOW - 4 * DAY,
    caption: 'กาแฟแก้วโปรดและเพลงเปียโนเบาๆ ก่อนเริ่มงานเช้านี้ ☕🎹',
    mediaKind: 'scene',
    sceneId: 'ari-latte-pour',
    isOwn: true,
    durationSec: 57,
    durationMode: 'auto-music',
    musicTrack: STORY_MUSIC_CATALOG[2],
    effectId: 'warm-glow',
    privacy: 'friends',
    allowInteraction: true,
  },
];

export const INITIAL_POPCLIPS: FeedPopClipItem[] = [
  {
    id: 'clip-matcha-craft',
    authorName: 'น้องข้าวหอม',
    authorAvatar: 'khaohom',
    createdAt: BASE_NOW - 1 * HOUR,
    title: 'ชงมัทฉะเย็นสูตรละมุนใน 15 วินาที',
    caption: 'ตีผงมัทฉะเกรดพิธีการให้ขึ้นฟองเนียน ๆ ราดบนนมโอ๊ตเย็น หอมฟุ้งสุด ๆ 🍵✨',
    hashtags: ['#PopClips', '#คาเฟ่กรุงเทพ', '#มัทฉะ'],
    audioLabel: 'เสียงต้นฉบับ • น้องข้าวหอม (Acoustic Cafe)',
    viewsCount: 24800,
    likesCount: 1840,
    likedByMe: false,
    isFollowing: false,
    sharesCount: 142,
    durationLabel: '0:15',
    mediaKind: 'scene',
    sceneId: 'matcha-craft-bar',
    comments: [
      {
        id: 'cc-1',
        author: 'ส้มใส',
        authorAvatar: 'somsai',
        text: 'สีมัทฉะสวยมากกก เห็นแล้วหิวเลยค่า 🍵',
        timeAgo: '30 นาทีที่แล้ว',
        createdAt: BASE_NOW - 30 * MIN,
      },
    ],
  },
  {
    id: 'clip-chiangmai-sunrise',
    authorName: 'พี่มาร์ค',
    authorAvatar: 'pmark',
    createdAt: BASE_NOW - 2.5 * HOUR,
    title: 'เปิดหน้าต่างเจอทะเลหมอกเชียงใหม่',
    caption: 'พาเดินชมวิวพระอาทิตย์ขึ้นบนดอยสุเทพ ใช้ฟิลเตอร์ทองอุ่นใน Pop Studio 🏔️',
    hashtags: ['#PopClips', '#เชียงใหม่', '#เที่ยวไทย'],
    audioLabel: 'Morning Mist Lo-fi • PopAudio',
    viewsCount: 41200,
    likesCount: 3290,
    likedByMe: true,
    isFollowing: true,
    sharesCount: 318,
    durationLabel: '0:24',
    mediaKind: 'scene',
    sceneId: 'chiangmai-mist-trail',
    comments: [
      {
        id: 'cc-2',
        author: 'บอส',
        authorAvatar: 'boss',
        text: 'มู้ดดีมากครับพี่มาร์ค น่าไปพักผ่อนสุด ๆ',
        timeAgo: '1 ชั่วโมงที่แล้ว',
        createdAt: BASE_NOW - 1 * HOUR,
      },
    ],
  },
  {
    id: 'clip-studio-grade',
    authorName: 'ซองคุณ',
    authorAvatar: 'songkhun',
    createdAt: BASE_NOW - 4 * HOUR,
    title: 'ทริคปรับสีคลิปโทนชมพู-เขียวมรกต',
    caption: 'แชร์ 3 สเต็ปง่าย ๆ ให้คลิปสั้นดูละมุนพรีเมียมเหมือนถ่ายด้วยกล้องฟิล์ม 🎬',
    hashtags: ['#PopStudio', '#PopClips', '#ตัดต่อคลิป'],
    audioLabel: 'Studio Beat Soft Groove • ซองคุณ',
    viewsCount: 18600,
    likesCount: 1520,
    likedByMe: false,
    isFollowing: true,
    sharesCount: 204,
    durationLabel: '0:19',
    mediaKind: 'scene',
    sceneId: 'studio-color-grade',
    comments: [],
  },
  {
    id: 'clip-bkk-night',
    authorName: 'ต้นน้ำ',
    authorAvatar: 'tonnam',
    createdAt: BASE_NOW - 6 * HOUR,
    title: 'เดินถ่ายไฟเมืองกรุงยามค่ำคืน',
    caption: 'รวมมุมลับถ่ายรูปแสงไฟสวย ๆ ย่านทรงวาด-เยาวราช เดินชิลได้ทั้งคืน 📸✨',
    hashtags: ['#PopClips', '#กรุงเทพกลางคืน', '#ถ่ายรูป'],
    audioLabel: 'City Lights Chill • PopAudio',
    viewsCount: 35900,
    likesCount: 2710,
    likedByMe: false,
    isFollowing: false,
    sharesCount: 276,
    durationLabel: '0:28',
    mediaKind: 'scene',
    sceneId: 'bangkok-neon-stroll',
    comments: [],
  },
  {
    id: 'clip-botanical-art',
    authorName: 'ส้มใส',
    authorAvatar: 'somsai',
    createdAt: BASE_NOW - 8 * HOUR,
    title: 'เบื้องหลังจัดแสงเรือนกระจกสีทอง',
    caption: 'เปลี่ยนมุมสวนธรรมดาให้กลายเป็นฉากถ่ายคอนเทนต์สุดละมุนด้วยแสงธรรมชาติ 🌿💛',
    hashtags: ['#PopClips', '#DesignInspiration', '#AIArt'],
    audioLabel: 'Golden Bloom Ambient • ส้มใส',
    viewsCount: 12400,
    likesCount: 980,
    likedByMe: false,
    isFollowing: false,
    sharesCount: 89,
    durationLabel: '0:16',
    mediaKind: 'scene',
    sceneId: 'botanical-gold-light',
    comments: [],
  },
  {
    id: 'clip-acoustic-session',
    authorName: 'มิลิน',
    authorAvatar: 'milin',
    createdAt: BASE_NOW - 10 * HOUR,
    title: 'เล่นกีตาร์อะคูสติกสั้น ๆ ก่อนนอน',
    caption: 'ทำนองเบา ๆ ให้ทุกคนพักสายตาและผ่อนคลายหลังเลิกงานนะคะ 🎸🌙',
    hashtags: ['#PopClips', '#ดนตรีอะคูสติก', '#ผ่อนคลาย'],
    audioLabel: 'เสียงต้นฉบับ • มิลิน Acoustic',
    viewsCount: 15300,
    likesCount: 1410,
    likedByMe: false,
    isFollowing: true,
    sharesCount: 112,
    durationLabel: '0:22',
    mediaKind: 'scene',
    sceneId: 'acoustic-night-live',
    comments: [],
  },
  {
    id: 'clip-river-sunset',
    authorName: 'เนเน่',
    authorAvatar: 'nene',
    createdAt: BASE_NOW - 12 * HOUR,
    title: 'แสงเย็นสีชมพูทองริมแม่น้ำ',
    caption: 'บันทึกความสวยงาม 20 วินาทีของท้องฟ้าเย็นนี้ ฝากกำลังใจให้ทุกคนในชุมชนนะคะ 🌸',
    hashtags: ['#PopClips', '#PopSocial', '#Sunset'],
    audioLabel: 'Evening Breeze • PopAudio',
    viewsCount: 9800,
    likesCount: 860,
    likedByMe: false,
    isFollowing: true,
    sharesCount: 64,
    durationLabel: '0:20',
    mediaKind: 'scene',
    sceneId: 'sunset-river-walk',
    comments: [],
  },
  {
    id: 'clip-ari-latte',
    authorName: 'น้องข้าวหอม',
    authorAvatar: 'khaohom',
    createdAt: BASE_NOW - 15 * HOUR,
    title: 'เทลาเต้อาร์ตรูปหัวใจแบบสโลว์โมชัน',
    caption: 'ฟองนมนุ่มมาก เททีไรใจฟูทุกที ใครสายกาแฟห้ามพลาดคลิปนี้เลยค่า ☕💛',
    hashtags: ['#PopClips', '#LatteArt', '#คาเฟ่'],
    audioLabel: 'Warm Coffee Jazz • PopAudio',
    viewsCount: 29400,
    likesCount: 2350,
    likedByMe: false,
    isFollowing: false,
    sharesCount: 195,
    durationLabel: '0:14',
    mediaKind: 'scene',
    sceneId: 'ari-latte-pour',
    comments: [],
  },
];

export const formatThaiCompactCount = (count: number): string => {
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')} ล้าน`;
  }
  if (count >= 10_000) {
    return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')} พัน`;
  }
  if (count >= 1_000) {
    return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')} พัน`;
  }
  return count.toLocaleString('th-TH');
};

export const loadStoriesFromStorage = (): FeedStoryItem[] => {
  if (typeof window === 'undefined') return INITIAL_STORIES;
  try {
    const raw = window.localStorage.getItem(STORIES_STORAGE_KEY);
    if (!raw) return INITIAL_STORIES;
    const parsed = JSON.parse(raw) as FeedStoryItem[];
    if (!Array.isArray(parsed) || parsed.length === 0) return INITIAL_STORIES;
    const cleaned = parsed.filter(
      (s) => s && typeof s.id === 'string' && (!s.mediaUrl || !s.mediaUrl.startsWith('blob:'))
    );
    const seedIds = new Set(cleaned.map((s) => s.id));
    const missingSeeds = INITIAL_STORIES.filter((seed) => !seedIds.has(seed.id));
    return [...cleaned, ...missingSeeds];
  } catch {
    return INITIAL_STORIES;
  }
};

export interface SaveStoryStorageResult {
  ok: boolean;
  quotaFallbackUsed: boolean;
}

const persistStoryListWithFallback = (
  storageKey: string,
  items: FeedStoryItem[]
): SaveStoryStorageResult => {
  if (typeof window === 'undefined') return { ok: true, quotaFallbackUsed: false };

  // Strip ephemeral blob: URLs (keep all metadata/text/music safely instead of dropping the whole story!)
  const sanitized: FeedStoryItem[] = items.map((s) =>
    s.mediaUrl && s.mediaUrl.startsWith('blob:')
      ? { ...s, mediaUrl: undefined }
      : s
  );

  try {
    window.localStorage.setItem(storageKey, JSON.stringify(sanitized));
    return { ok: true, quotaFallbackUsed: false };
  } catch {
    // Mobile Quota Fallback 1: Drop inline data-URL videos from older items first
    try {
      let keptHeavyVideos = 0;
      const lighterVideos = sanitized.map((s) => {
        if (s.mediaKind === 'video' && s.mediaUrl?.startsWith('data:')) {
          if (keptHeavyVideos < 1) {
            keptHeavyVideos += 1;
            return s;
          }
          return { ...s, mediaUrl: undefined };
        }
        return s;
      });
      window.localStorage.setItem(storageKey, JSON.stringify(lighterVideos));
      return { ok: true, quotaFallbackUsed: true };
    } catch {
      // Mobile Quota Fallback 2: Keep newest 4 own stories with full inline images and keep metadata/music for older ones
      try {
        let keptImages = 0;
        const compact = sanitized.map((s) => {
          if (s.mediaUrl?.startsWith('data:')) {
            if (s.isOwn && keptImages < 4) {
              keptImages += 1;
              return s;
            }
            return { ...s, mediaUrl: undefined };
          }
          return s;
        });
        window.localStorage.setItem(storageKey, JSON.stringify(compact));
        return { ok: true, quotaFallbackUsed: true };
      } catch {
        return { ok: false, quotaFallbackUsed: true };
      }
    }
  }
};

export const saveStoriesToStorage = (stories: FeedStoryItem[]): SaveStoryStorageResult =>
  persistStoryListWithFallback(STORIES_STORAGE_KEY, stories);

export const loadStoryArchiveFromStorage = (): FeedStoryItem[] => {
  if (typeof window === 'undefined') return INITIAL_ARCHIVED_STORIES;
  try {
    const raw = window.localStorage.getItem(STORY_ARCHIVE_STORAGE_KEY);
    if (!raw) return INITIAL_ARCHIVED_STORIES;
    const parsed = JSON.parse(raw) as FeedStoryItem[];
    if (!Array.isArray(parsed)) return INITIAL_ARCHIVED_STORIES;
    return parsed.filter((s) => s && typeof s.id === 'string');
  } catch {
    return INITIAL_ARCHIVED_STORIES;
  }
};

export const saveStoryArchiveToStorage = (
  archived: FeedStoryItem[]
): SaveStoryStorageResult =>
  persistStoryListWithFallback(STORY_ARCHIVE_STORAGE_KEY, archived);

export const loadPopClipsFromStorage = (): FeedPopClipItem[] => {
  if (typeof window === 'undefined') return INITIAL_POPCLIPS;
  try {
    const raw = window.localStorage.getItem(CLIPS_STORAGE_KEY);
    if (!raw) return INITIAL_POPCLIPS;
    const parsed = JSON.parse(raw) as FeedPopClipItem[];
    if (!Array.isArray(parsed) || parsed.length === 0) return INITIAL_POPCLIPS;
    const cleaned = parsed.filter(
      (c) => c && typeof c.id === 'string' && (!c.mediaUrl || !c.mediaUrl.startsWith('blob:'))
    );
    const existingIds = new Set(cleaned.map((c) => c.id));
    const missingSeeds = INITIAL_POPCLIPS.filter((seed) => !existingIds.has(seed.id));
    return [...cleaned, ...missingSeeds];
  } catch {
    return INITIAL_POPCLIPS;
  }
};

export const savePopClipsToStorage = (clips: FeedPopClipItem[]): void => {
  if (typeof window === 'undefined') return;
  try {
    const persistable = clips.filter((c) => !c.mediaUrl || !c.mediaUrl.startsWith('blob:'));
    window.localStorage.setItem(CLIPS_STORAGE_KEY, JSON.stringify(persistable));
  } catch {
    // Ignore storage quota errors gracefully
  }
};
