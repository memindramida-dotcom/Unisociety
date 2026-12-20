import type { StoryMusicTrack } from '../components/feed/storiesAndClipsData';
import type { PhotoMotionStyle } from '../types/feed';
import { loadLocalVideoEntry, saveLocalVideoBlob } from './localVideoStore';
import {
  notifyAppMediaAudioClaimed,
  registerAppAudioPauseHandler,
} from './singleAudioManager';

export type GlobalMusicLicenseFilter = 'all' | 'cc0' | 'cc-by';
export type MusicCatalogTab = 'all' | 'thai' | 'international' | 'mood' | 'royalty-free';

export type MusicDurationMode = 'full' | 'auto-video' | 'manual';

/** Platform-wide standard preview length (60 seconds / 1 minute) for internal library music */
export const STANDARD_MUSIC_PREVIEW_DURATION_SEC = 60;

export interface AudioMixSettings {
  originalVolumePct: number; // 0-100, default 100 (normal original audio when unmuted)
  muteOriginal: boolean; // default false; user explicitly mutes original audio to play selected music only
  musicVolumePct: number; // 0-100, default 65 (user-controlled level with zero automatic override)
  musicStartSec: number; // 0+ seconds start offset
  musicDurationMode?: MusicDurationMode; // 'full' (photo default) | 'auto-video' (video default) | 'manual'
  musicClipDurationSec?: number; // segment length in seconds when musicDurationMode === 'manual'
}

export const DEFAULT_AUDIO_MIX: AudioMixSettings = {
  originalVolumePct: 100,
  muteOriginal: false,
  musicVolumePct: 65,
  musicStartSec: 0,
};

export const normalizeAudioMix = (mix?: Partial<AudioMixSettings>): AudioMixSettings => {
  const clampPct = (v: unknown, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : fallback;
  const clampSec = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(600, Math.round(v))) : 0;

  const rawMode = mix?.musicDurationMode;
  const musicDurationMode: MusicDurationMode | undefined =
    rawMode === 'full' || rawMode === 'auto-video' || rawMode === 'manual' ? rawMode : undefined;

  const rawClipDur = mix?.musicClipDurationSec;
  const musicClipDurationSec =
    typeof rawClipDur === 'number' && Number.isFinite(rawClipDur) && rawClipDur > 0
      ? Math.max(5, Math.min(600, Math.round(rawClipDur)))
      : undefined;

  return {
    originalVolumePct: clampPct(mix?.originalVolumePct, DEFAULT_AUDIO_MIX.originalVolumePct),
    muteOriginal:
      typeof mix?.muteOriginal === 'boolean' ? mix.muteOriginal : DEFAULT_AUDIO_MIX.muteOriginal,
    musicVolumePct: clampPct(mix?.musicVolumePct, DEFAULT_AUDIO_MIX.musicVolumePct),
    musicStartSec: clampSec(mix?.musicStartSec),
    ...(musicDurationMode ? { musicDurationMode } : {}),
    ...(musicClipDurationSec !== undefined ? { musicClipDurationSec } : {}),
  };
};

/**
 * Resolves the effective playback window duration (in seconds) for background music:
 * - Standard internal library tracks default to 60 seconds (1 minute) across single photos,
 *   auto-rerun slideshows, and videos (bounded by shorter video lengths so audio never lingers).
 * - User-uploaded external MP3 tracks default to full length unless manually trimmed.
 */
export const resolveEffectiveMusicDurationSec = (
  mix: AudioMixSettings,
  options: {
    hasVideo: boolean;
    videoDurationSec?: number | null;
    isUserUploaded?: boolean;
  }
): number | null => {
  const safeVideoDur =
    typeof options.videoDurationSec === 'number' &&
    Number.isFinite(options.videoDurationSec) &&
    options.videoDurationSec > 0.5
      ? options.videoDurationSec
      : null;

  const defaultWindowSec = options.isUserUploaded ? null : STANDARD_MUSIC_PREVIEW_DURATION_SEC;

  if (options.hasVideo) {
    const mode: MusicDurationMode = mix.musicDurationMode ?? 'auto-video';
    if (mode === 'manual' && mix.musicClipDurationSec && mix.musicClipDurationSec > 0) {
      const target = options.isUserUploaded
        ? mix.musicClipDurationSec
        : Math.min(mix.musicClipDurationSec, STANDARD_MUSIC_PREVIEW_DURATION_SEC);
      return safeVideoDur ? Math.min(target, safeVideoDur) : target;
    }
    if (defaultWindowSec !== null) {
      return safeVideoDur ? Math.min(defaultWindowSec, safeVideoDur) : defaultWindowSec;
    }
    return safeVideoDur;
  }

  const photoMode: MusicDurationMode =
    mix.musicDurationMode ?? (options.isUserUploaded ? 'full' : 'manual');
  if (photoMode === 'manual') {
    const requested =
      mix.musicClipDurationSec && mix.musicClipDurationSec > 0
        ? mix.musicClipDurationSec
        : STANDARD_MUSIC_PREVIEW_DURATION_SEC;
    return options.isUserUploaded
      ? requested
      : Math.min(requested, STANDARD_MUSIC_PREVIEW_DURATION_SEC);
  }
  return defaultWindowSec;
};

/**
 * Parses a "m:ss" duration label into total seconds (returns null if invalid).
 */
export const parseDurationLabelSec = (label?: string): number | null => {
  if (!label) return null;
  const parts = label.trim().split(':');
  if (parts.length !== 2) return null;
  const mins = Number(parts[0]);
  const secs = Number(parts[1]);
  if (!Number.isFinite(mins) || !Number.isFinite(secs) || mins < 0 || secs < 0) return null;
  const total = mins * 60 + secs;
  return total > 0 ? total : null;
};

/**
 * Computes smart beat-synced slide pacing (seconds per photo) for Auto Photo-Beat Motion
 * based on photo count, motion preset, and optional music track duration.
 */
export const resolvePhotoMotionIntervalSec = (
  photoCount: number,
  style: PhotoMotionStyle,
  musicDurationSec?: number | null,
  customSecondsPerSlide?: number
): number => {
  if (
    typeof customSecondsPerSlide === 'number' &&
    Number.isFinite(customSecondsPerSlide) &&
    customSecondsPerSlide >= 1.5 &&
    customSecondsPerSlide <= 12
  ) {
    return Number(customSecondsPerSlide.toFixed(1));
  }

  const safeCount = Math.max(1, photoCount);
  if (style === 'cinematic-chill') return 4.6;
  if (style === 'upbeat-pop') return 2.4;
  if (style === 'shuffle-dynamic') return 3.1;

  // 'auto-beat': align slide cadence cleanly with the attached song's playable duration
  if (typeof musicDurationSec === 'number' && Number.isFinite(musicDurationSec) && musicDurationSec >= 6) {
    if (safeCount === 1) return 6.0;
    const rawPerPhoto = musicDurationSec / safeCount;
    // If dividing full song lands in the sweet spot (2.2s - 6.2s), use exact harmonic division
    if (rawPerPhoto >= 2.2 && rawPerPhoto <= 6.2) {
      return Number(rawPerPhoto.toFixed(2));
    }
    // For full-length 2-5 min MP3 tracks with few photos, pace comfortably on a 4-beat cadence (~3.6s-4.4s)
    if (rawPerPhoto > 6.2) {
      return safeCount <= 3 ? 4.4 : 3.6;
    }
    return 2.4;
  }

  return safeCount >= 5 ? 2.8 : 3.6;
};

const probeAudioFileDurationSec = (objectUrl: string): Promise<number | null> =>
  new Promise((resolve) => {
    if (typeof window === 'undefined') {
      resolve(null);
      return;
    }
    const probe = new Audio();
    probe.preload = 'metadata';
    let settled = false;
    const finish = (dur: number | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      probe.onloadedmetadata = null;
      probe.onerror = null;
      probe.removeAttribute('src');
      probe.load();
      resolve(dur);
    };
    const timer = window.setTimeout(() => finish(null), 4000);
    probe.onloadedmetadata = () => {
      const dur = Number.isFinite(probe.duration) && probe.duration > 0 ? probe.duration : null;
      finish(dur);
    };
    probe.onerror = () => finish(null);
    probe.src = objectUrl;
  });

const ALLOWED_AUDIO_EXT_RE = /\.(mp3|m4a|wav|ogg|aac|flac|webm|opus)$/i;
export const MAX_UPLOADED_AUDIO_BYTES = 40 * 1024 * 1024; // 40 MB full-length audio support

/**
 * Persists a user-uploaded full-length audio file (.mp3/.m4a/.wav/.ogg/.aac/.flac) in IndexedDB,
 * probes its exact playable duration, and builds a StoryMusicTrack ready for immediate playback & scrubbing.
 */
export const createUploadedAudioTrack = async (file: File): Promise<StoryMusicTrack> => {
  const isAudioMime = Boolean(file.type && file.type.toLowerCase().startsWith('audio/'));
  const isAudioExt = ALLOWED_AUDIO_EXT_RE.test(file.name);
  if (!isAudioMime && !isAudioExt) {
    throw new Error('กรุณาเลือกไฟล์เสียง (.mp3, .m4a, .wav, .ogg, .aac หรือ .flac)');
  }
  if (file.size <= 0) {
    throw new Error('ไฟล์เสียงว่างเปล่า กรุณาเลือกไฟล์อื่น');
  }
  if (file.size > MAX_UPLOADED_AUDIO_BYTES) {
    throw new Error('ไฟล์เสียงมีขนาดเกิน 40 MB กรุณาเลือกไฟล์ที่เล็กลง');
  }

  const localAudioId = `audio-upload-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const objectUrl = await saveLocalVideoBlob(localAudioId, file);
  const measuredDurSec = await probeAudioFileDurationSec(objectUrl);

  const cleanTitle =
    file.name
      .replace(ALLOWED_AUDIO_EXT_RE, '')
      .replace(/[_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80) || 'เพลงจากเครื่องของฉัน';

  const durationLabel =
    measuredDurSec && measuredDurSec > 0
      ? `${Math.floor(measuredDurSec / 60)}:${Math.floor(measuredDurSec % 60)
          .toString()
          .padStart(2, '0')}`
      : 'เต็มเพลง';

  return {
    id: localAudioId,
    title: cleanTitle,
    artist: 'อัปโหลดจากเครื่อง • เต็มเพลง',
    durationLabel,
    durationSec: measuredDurSec ? Math.round(measuredDurSec) : undefined,
    mood: 'เพลงจากเครื่อง (MP3 เต็มเพลง)',
    region: 'thai',
    isCopyrightFree: true,
    isUserUploaded: true,
    localAudioId,
    licenseType: 'creator-free',
    licenseCode: 'MP3 เต็มเพลง',
    licenseLabel: 'ไฟล์เสียงเต็มเพลงจากเครื่องผู้ใช้งาน (เล่นยาวต่อเนื่องไม่ตัด 30 วิ)',
    provider: 'ไฟล์เสียงจากเครื่อง',
    audioUrl: objectUrl,
    previewFreqHz: 349.23,
    melodyRatios: [1, 1.25, 1.5, 1.875, 1.5, 1.25, 1.333, 1.5],
  };
};

export interface GlobalMusicSearchResult {
  tracks: StoryMusicTrack[];
  totalCount: number;
  sourceLabel: string;
  queryUsed: string;
}

interface OpenverseAudioItem {
  id?: string;
  title?: string;
  creator?: string;
  url?: string;
  duration?: number;
  license?: string;
  license_version?: string;
  license_url?: string;
  provider?: string;
  source?: string;
  genres?: string[];
  attribution?: string;
  mature?: boolean;
  tags?: Array<{ name?: string }>;
}

interface OpenverseResponse {
  result_count?: number;
  results?: OpenverseAudioItem[];
}

interface ItunesSearchItem {
  wrapperType?: string;
  kind?: string;
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  previewUrl?: string;
  artworkUrl100?: string;
  artworkUrl60?: string;
  primaryGenreName?: string;
  country?: string;
  trackTimeMillis?: number;
  isStreamable?: boolean;
}

interface ItunesSearchResponse {
  resultCount?: number;
  results?: ItunesSearchItem[];
}

// Strict allow-list of copyright-safe open licenses (NO NC/ND/unverified licenses!)
const VERIFIED_SAFE_LICENSES = new Set(['cc0', 'pdm', 'by', 'by-sa']);

// Helpful Thai -> English keyword mapping so Thai searches query Openverse CC catalogs accurately
const THAI_OPENVERSE_KEYWORD_MAP: Array<[RegExp, string]> = [
  [/ชิลล์|ชิล|ผ่อนคลาย|สบาย|โลไฟ/g, 'chill'],
  [/ป๊อปไทย|เพลงไทยฮิต|อินดี้ไทย|ลูกทุ่ง|ไทย|กรุงเทพ/g, 'bangkok'],
  [/ป๊อป|สนุก|สดใส|แดนซ์/g, 'pop'],
  [/อะคูสติก|กีตาร์/g, 'acoustic'],
  [/เปียโน|เศร้า|ซึ้ง|อบอุ่น/g, 'piano'],
  [/แจ๊ส|คาเฟ่|กาแฟ/g, 'jazz'],
  [/รัก|โรแมนติก|หวาน/g, 'romantic'],
  [/ธรรมชาติ|ทะเล|ภูเขา|เช้า/g, 'ambient'],
  [/อิเล็กทรอนิกส์|บีท|ฮิปฮอป/g, 'beat'],
  [/คลาสสิก|ไวโอลิน/g, 'classical'],
  [/ร็อก|ร็อค/g, 'rock'],
  [/เอเชีย|ตะวันออก/g, 'asia'],
];

const THAI_SCRIPT_RE = /[\u0E00-\u0E7F]/;

const decodeHtmlEntities = (text: string): string =>
  text
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');

const formatDurationMs = (ms?: number): string => {
  if (!ms || !Number.isFinite(ms) || ms <= 0) return '0:30';
  const totalSec = Math.max(1, Math.round(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

const formatProviderName = (provider?: string): string => {
  switch ((provider || '').toLowerCase()) {
    case 'jamendo':
      return 'Jamendo';
    case 'freesound':
      return 'Freesound';
    case 'wikimedia_audio':
    case 'wikimedia':
      return 'Wikimedia Commons';
    default:
      return 'Openverse';
  }
};

const buildVerifiedLicenseBadge = (
  license: string,
  version?: string
): {
  licenseType: 'royalty-free' | 'creator-free';
  licenseCode: string;
  licenseLabel: string;
} => {
  const lc = license.toLowerCase();
  const ver = version ? ` ${version}` : '';
  if (lc === 'cc0' || lc === 'pdm') {
    return {
      licenseType: 'royalty-free',
      licenseCode: lc === 'pdm' ? 'Public Domain' : `CC0${ver || ' 1.0'}`,
      licenseLabel: 'ยืนยันไม่ติดลิขสิทธิ์ • CC0 สาธารณสมบัติ 100%',
    };
  }
  if (lc === 'by') {
    return {
      licenseType: 'creator-free',
      licenseCode: `CC BY${ver || ' 4.0'}`,
      licenseLabel: `ยืนยันไม่ติดลิขสิทธิ์ • CC BY${ver} (ใช้ได้เชิงพาณิชย์)`,
    };
  }
  return {
    licenseType: 'creator-free',
    licenseCode: `CC BY-SA${ver || ' 4.0'}`,
    licenseLabel: `ยืนยันไม่ติดลิขสิทธิ์ • CC BY-SA${ver} (ฟรีสำหรับครีเอเตอร์)`,
  };
};

const normalizeOpenverseQuery = (rawQuery: string, fallback = 'chill'): string => {
  const trimmed = rawQuery.trim();
  if (!trimmed) return fallback;

  let mapped = trimmed;
  let hadThaiMatch = false;
  for (const [pattern, replacement] of THAI_OPENVERSE_KEYWORD_MAP) {
    if (pattern.test(mapped)) {
      mapped = mapped.replace(pattern, ` ${replacement} `);
      hadThaiMatch = true;
    }
  }

  const stripped = mapped.replace(/[\u0E00-\u0E7F]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!stripped) return hadThaiMatch ? 'bangkok' : fallback;
  // Openverse matches single/two clean terms far better than long multi-word strings
  return stripped.split(' ').slice(0, 2).join(' ');
};

const dedupeTracks = (tracks: StoryMusicTrack[]): StoryMusicTrack[] => {
  const seenIds = new Set<string>();
  const seenUrls = new Set<string>();
  const out: StoryMusicTrack[] = [];
  for (const t of tracks) {
    if (seenIds.has(t.id)) continue;
    if (t.audioUrl && seenUrls.has(t.audioUrl)) continue;
    seenIds.add(t.id);
    if (t.audioUrl) seenUrls.add(t.audioUrl);
    out.push(t);
  }
  return out;
};

// In-memory cache to avoid duplicate network calls during rapid tab/filter switching
const searchCache = new Map<string, GlobalMusicSearchResult>();

// Source A: Openverse Global Verified Copyright-Free Audio (CC0 / CC BY / CC BY-SA)
export const searchGlobalRoyaltyFreeMusic = async (
  rawQuery: string,
  licenseFilter: GlobalMusicLicenseFilter = 'all',
  signal?: AbortSignal
): Promise<GlobalMusicSearchResult> => {
  const effectiveQuery = normalizeOpenverseQuery(rawQuery, 'chill');
  const cacheKey = `ov::${licenseFilter}::${effectiveQuery.toLowerCase()}`;
  const cached = searchCache.get(cacheKey);
  if (cached) return cached;

  const params = new URLSearchParams();
  params.set('q', effectiveQuery);
  params.set('mature', 'false');
  params.set('page_size', '20');

  if (licenseFilter === 'cc0') {
    params.set('license', 'cc0,pdm');
  } else if (licenseFilter === 'cc-by') {
    params.set('license', 'by,by-sa');
  } else {
    params.set('license', 'cc0,pdm,by,by-sa');
  }

  const endpoint = `https://api.openverse.org/v1/audio/?${params.toString()}`;
  const response = await fetch(endpoint, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(`Openverse API error (${response.status})`);
  }

  const payload = (await response.json()) as OpenverseResponse;
  const rawItems = Array.isArray(payload.results) ? payload.results : [];

  const seenUrls = new Set<string>();
  const verifiedTracks: StoryMusicTrack[] = [];

  for (const item of rawItems) {
    if (!item || item.mature) continue;
    const lc = (item.license || '').toLowerCase();
    if (!VERIFIED_SAFE_LICENSES.has(lc)) continue;

    const url = typeof item.url === 'string' ? item.url.trim() : '';
    if (!url.startsWith('https://')) continue;
    if (seenUrls.has(url)) continue;

    // Require at least 12 seconds so short sound effects are excluded
    const durationMs = typeof item.duration === 'number' ? item.duration : 0;
    if (durationMs > 0 && durationMs < 12000) continue;

    seenUrls.add(url);

    const badge = buildVerifiedLicenseBadge(lc, item.license_version);
    const genres = Array.isArray(item.genres)
      ? item.genres.filter((g): g is string => typeof g === 'string' && g.trim().length > 0)
      : [];
    const moodLabel =
      genres.length > 0
        ? genres.slice(0, 2).join(' • ')
        : lc === 'cc0' || lc === 'pdm'
          ? 'เมโลดี้สาธารณสมบัติ'
          : 'ดนตรีไม่ติดลิขสิทธิ์';

    const cleanTitle = decodeHtmlEntities((item.title || 'Untitled Track').trim())
      .replace(/\.(mp3|wav|ogg|flac|opus)$/i, '')
      .slice(0, 80);
    const cleanCreator = decodeHtmlEntities((item.creator || 'Independent Creator').trim()).slice(
      0,
      60
    );

    const looksThaiOrAsia =
      /thai|bangkok|siam|asia/i.test(`${cleanTitle} ${cleanCreator}`) ||
      THAI_SCRIPT_RE.test(`${cleanTitle} ${cleanCreator}`);

    verifiedTracks.push({
      id: `ov-${item.id || verifiedTracks.length}`,
      title: cleanTitle,
      artist: cleanCreator,
      durationLabel: formatDurationMs(durationMs),
      mood: moodLabel,
      region: looksThaiOrAsia ? 'thai' : 'international',
      isCopyrightFree: true,
      licenseType: badge.licenseType,
      licenseCode: badge.licenseCode,
      licenseLabel: badge.licenseLabel,
      licenseUrl: item.license_url,
      provider: formatProviderName(item.provider || item.source),
      attribution: item.attribution,
      audioUrl: url,
      previewFreqHz: 329.63 + (verifiedTracks.length % 5) * 32,
      melodyRatios: [1, 1.25, 1.5, 1.875, 1.5, 1.25, 1.333, 1.5],
    });
  }

  const result: GlobalMusicSearchResult = {
    tracks: verifiedTracks,
    totalCount:
      typeof payload.result_count === 'number' ? payload.result_count : verifiedTracks.length,
    sourceLabel: 'Openverse Global CC (Jamendo • Freesound • Wikimedia)',
    queryUsed: effectiveQuery,
  };

  searchCache.set(cacheKey, result);
  return result;
};

// Source B: Live iTunes Global & Thailand Music Search (Real Thai Songs, Thai Artists & Global Hits with 30s Audio Preview)
const fetchItunesMusicCatalog = async (
  rawQuery: string,
  country: 'TH' | 'US',
  defaultRegion: 'thai' | 'international',
  limit = 16,
  signal?: AbortSignal
): Promise<StoryMusicTrack[]> => {
  const term = rawQuery.trim() || (country === 'TH' ? 'Thai Pop' : 'Chill Pop');
  const params = new URLSearchParams({
    term,
    country,
    media: 'music',
    entity: 'song',
    limit: String(limit),
  });

  const response = await fetch(`https://itunes.apple.com/search?${params.toString()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new Error(`iTunes Search error (${response.status})`);
  }

  const payload = (await response.json()) as ItunesSearchResponse;
  const items = Array.isArray(payload.results) ? payload.results : [];

  const tracks: StoryMusicTrack[] = [];
  for (const item of items) {
    const previewUrl = typeof item.previewUrl === 'string' ? item.previewUrl.trim() : '';
    if (!previewUrl.startsWith('https://')) continue;
    const title = (item.trackName || '').trim();
    const artist = (item.artistName || '').trim();
    if (!title || !artist) continue;

    const hasThaiChars = THAI_SCRIPT_RE.test(`${title} ${artist} ${item.collectionName ?? ''}`);
    const region: 'thai' | 'international' =
      defaultRegion === 'thai' || hasThaiChars ? 'thai' : 'international';

    tracks.push({
      id: `itunes-${item.trackId ?? tracks.length}`,
      title: title.slice(0, 80),
      artist: artist.slice(0, 60),
      // Honest playable stream duration (iTunes public API provides 30s AAC sample streams, looped cleanly up to 60s post preview)
      durationLabel: '0:30',
      mood: item.primaryGenreName || (region === 'thai' ? 'เพลงไทย' : 'สากล'),
      region,
      isCopyrightFree: false,
      licenseType: 'commercial-preview',
      licenseCode: 'ลิขสิทธิ์ค่ายเพลง',
      licenseLabel: 'ตัวอย่างเพลงลิขสิทธิ์ • พรีวิวสูงสุด 60 วิ (ไฟล์ตัวอย่าง iTunes 30 วิ)',
      provider: country === 'TH' ? 'Thailand Music Catalog' : 'Global Music Catalog',
      artworkUrl: item.artworkUrl100 || item.artworkUrl60,
      audioUrl: previewUrl,
      previewFreqHz: 349.23 + (tracks.length % 5) * 28,
      melodyRatios: [1, 1.25, 1.5, 1.667, 1.5, 1.25, 1.125, 1],
    });
  }

  return tracks;
};

// Unified Multi-Source Global + Thai Music Search Engine
export const searchStoryMusicCatalog = async (
  rawQuery: string,
  categoryTab: MusicCatalogTab,
  options?: {
    onlyCopyrightFree?: boolean;
    licenseFilter?: GlobalMusicLicenseFilter;
  },
  signal?: AbortSignal
): Promise<GlobalMusicSearchResult> => {
  const onlyCopyrightFree =
    categoryTab === 'royalty-free' || Boolean(options?.onlyCopyrightFree);
  const licenseFilter = options?.licenseFilter ?? 'all';
  const trimmed = rawQuery.trim();
  const cacheKey = `unified::${categoryTab}::${onlyCopyrightFree ? 'cc' : 'any'}::${licenseFilter}::${trimmed.toLowerCase()}`;
  const cached = searchCache.get(cacheKey);
  if (cached) return cached;

  // 1. Strict Copyright-Free Mode (CC0 / CC BY / CC BY-SA ONLY — zero commercial songs!)
  if (onlyCopyrightFree) {
    const queryForCC =
      trimmed || (categoryTab === 'thai' ? 'bangkok' : 'chill');
    const ccRes = await searchGlobalRoyaltyFreeMusic(queryForCC, licenseFilter, signal);
    const filtered =
      categoryTab === 'international'
        ? ccRes.tracks
        : ccRes.tracks;
    const result: GlobalMusicSearchResult = {
      tracks: dedupeTracks(filtered),
      totalCount: ccRes.totalCount,
      sourceLabel: 'Openverse Verified Non-Copyright (CC0 • CC BY • CC BY-SA)',
      queryUsed: ccRes.queryUsed,
    };
    searchCache.set(cacheKey, result);
    return result;
  }

  // 2. Thai Music Tab ("เพลงไทย"): Real Thai Songs & Artists + Thai/Bangkok CC Tracks
  if (categoryTab === 'thai') {
    const thaiTerm = trimmed || 'Thai Pop';
    const [itunesRes, ccRes] = await Promise.allSettled([
      fetchItunesMusicCatalog(thaiTerm, 'TH', 'thai', 20, signal),
      searchGlobalRoyaltyFreeMusic(trimmed || 'bangkok', 'all', signal),
    ]);

    const thaiHits = itunesRes.status === 'fulfilled' ? itunesRes.value : [];
    const thaiCC =
      ccRes.status === 'fulfilled'
        ? ccRes.value.tracks.filter((t) => t.region === 'thai').slice(0, 4)
        : [];

    const combined = dedupeTracks([...thaiHits, ...thaiCC]);
    const result: GlobalMusicSearchResult = {
      tracks: combined,
      totalCount: combined.length,
      sourceLabel: 'คลังเพลงไทย (Thailand Catalog) + เพลงไม่ติดลิขสิทธิ์ CC',
      queryUsed: thaiTerm,
    };
    searchCache.set(cacheKey, result);
    return result;
  }

  // 3. International Tab ("เพลงสากล"): Openverse Global CC + International Hits
  if (categoryTab === 'international') {
    const intlTerm = trimmed || 'Acoustic Pop';
    const [ccRes, itunesRes] = await Promise.allSettled([
      searchGlobalRoyaltyFreeMusic(trimmed || 'acoustic', 'all', signal),
      fetchItunesMusicCatalog(intlTerm, 'US', 'international', 14, signal),
    ]);

    const ccTracks = ccRes.status === 'fulfilled' ? ccRes.value.tracks : [];
    const intlHits = itunesRes.status === 'fulfilled' ? itunesRes.value : [];

    // Interleave verified CC tracks and global catalog tracks for great variety
    const interleaved: StoryMusicTrack[] = [];
    const maxLen = Math.max(ccTracks.length, intlHits.length);
    for (let i = 0; i < maxLen; i++) {
      if (ccTracks[i]) interleaved.push(ccTracks[i]);
      if (intlHits[i]) interleaved.push(intlHits[i]);
    }

    const combined = dedupeTracks(interleaved);
    const result: GlobalMusicSearchResult = {
      tracks: combined,
      totalCount: (ccRes.status === 'fulfilled' ? ccRes.value.totalCount : 0) + intlHits.length,
      sourceLabel: 'คลังเพลงสากลทั่วโลก + Openverse CC ไม่ติดลิขสิทธิ์',
      queryUsed: intlTerm,
    };
    searchCache.set(cacheKey, result);
    return result;
  }

  // 3.5 Mood / Atmosphere Tab ("อารมณ์/บรรยากาศ"): Chill, Cafe, Acoustic, Piano, Romantic, Ambient
  if (categoryTab === 'mood') {
    const moodTerm = trimmed || 'chill ambient cafe piano';
    const [ccRes, thaiMoodRes, intlMoodRes] = await Promise.allSettled([
      searchGlobalRoyaltyFreeMusic(trimmed || 'chill', 'all', signal),
      fetchItunesMusicCatalog(trimmed ? `${trimmed} ชิลล์` : 'เพลงชิลล์ คาเฟ่ อะคูสติก', 'TH', 'thai', 10, signal),
      fetchItunesMusicCatalog(trimmed || 'lofi chill acoustic', 'US', 'international', 10, signal),
    ]);

    const ccTracks = ccRes.status === 'fulfilled' ? ccRes.value.tracks : [];
    const thaiMood = thaiMoodRes.status === 'fulfilled' ? thaiMoodRes.value : [];
    const intlMood = intlMoodRes.status === 'fulfilled' ? intlMoodRes.value : [];

    const interleaved: StoryMusicTrack[] = [];
    const maxLen = Math.max(ccTracks.length, thaiMood.length, intlMood.length);
    for (let i = 0; i < maxLen; i++) {
      if (ccTracks[i]) interleaved.push(ccTracks[i]);
      if (thaiMood[i]) interleaved.push(thaiMood[i]);
      if (intlMood[i]) interleaved.push(intlMood[i]);
    }

    const combined = dedupeTracks(interleaved);
    const result: GlobalMusicSearchResult = {
      tracks: combined,
      totalCount:
        (ccRes.status === 'fulfilled' ? ccRes.value.totalCount : 0) +
        thaiMood.length +
        intlMood.length,
      sourceLabel: 'หมวดอารมณ์ & บรรยากาศ (ชิลล์ • คาเฟ่ • โรแมนติก • อะคูสติก)',
      queryUsed: moodTerm,
    };
    searchCache.set(cacheKey, result);
    return result;
  }

  // 4. All Tab ("ทั้งหมด"): Balanced mix of Thai Music + Verified Global Non-Copyright CC + Global Hits
  const hasThaiInput = THAI_SCRIPT_RE.test(trimmed);
  const [thaiRes, ccRes, intlRes] = await Promise.allSettled([
    fetchItunesMusicCatalog(trimmed || 'Thai Pop', 'TH', 'thai', hasThaiInput ? 18 : 10, signal),
    searchGlobalRoyaltyFreeMusic(trimmed || 'chill', 'all', signal),
    hasThaiInput
      ? Promise.resolve<StoryMusicTrack[]>([])
      : fetchItunesMusicCatalog(trimmed || 'Pop Chill', 'US', 'international', 8, signal),
  ]);

  const thaiTracks = thaiRes.status === 'fulfilled' ? thaiRes.value : [];
  const ccTracks = ccRes.status === 'fulfilled' ? ccRes.value.tracks : [];
  const intlTracks = intlRes.status === 'fulfilled' ? intlRes.value : [];

  const merged: StoryMusicTrack[] = [];
  if (hasThaiInput) {
    merged.push(...thaiTracks, ...ccTracks.slice(0, 8));
  } else {
    const maxLen = Math.max(thaiTracks.length, ccTracks.length, intlTracks.length);
    for (let i = 0; i < maxLen; i++) {
      if (thaiTracks[i]) merged.push(thaiTracks[i]);
      if (ccTracks[i]) merged.push(ccTracks[i]);
      if (intlTracks[i]) merged.push(intlTracks[i]);
    }
  }

  const combined = dedupeTracks(merged);
  const result: GlobalMusicSearchResult = {
    tracks: combined,
    totalCount:
      (ccRes.status === 'fulfilled' ? ccRes.value.totalCount : 0) +
      thaiTracks.length +
      intlTracks.length,
    sourceLabel: 'คลังเพลงไทย + เพลงสากลทั่วโลก + Openverse CC ไม่ติดลิขสิทธิ์',
    queryUsed: trimmed || 'Thai & Global',
  };
  searchCache.set(cacheKey, result);
  return result;
};

// ============================================================================
// UNIFIED REAL AUDIO PLAYBACK & MANUAL MIXING ENGINE
// Guarantees clean single-track playback, exact user-defined volume control
// (zero automatic ducking / gain override), start offset, and complete node
// teardown with zero lingering or overlapping sound!
// ============================================================================
export interface StoryAudioState {
  trackId: string | null;
  isPlaying: boolean;
  isLoading: boolean;
  isMuted: boolean;
  volume: number; // User-configured volume 0..1
  startAtSec: number; // Start offset in seconds
  usingFallbackSynth: boolean;
  blockedByAutoplay: boolean;
  errorMessage: string | null;
  currentTimeSec: number;
  durationSec: number;
}

type AudioListener = (state: StoryAudioState) => void;

class StoryAudioEngine {
  private audioEl: HTMLAudioElement | null = null;
  private synthCtx: AudioContext | null = null;
  private synthMasterGain: GainNode | null = null;
  private synthLoopTimer: number | null = null;
  private loadGuardTimer: number | null = null;
  private volumeRampRaf: number | null = null;
  private activeTrack: StoryMusicTrack | null = null;
  private loopEnabled = true;
  private baseVolume = DEFAULT_AUDIO_MIX.musicVolumePct / 100;
  private startAtSec = 0;
  private maxPlayDurationSec: number | null = null;
  private appliedStartSeek = false;
  private listeners = new Set<AudioListener>();

  private state: StoryAudioState = {
    trackId: null,
    isPlaying: false,
    isLoading: false,
    isMuted: false,
    volume: DEFAULT_AUDIO_MIX.musicVolumePct / 100,
    startAtSec: 0,
    usingFallbackSynth: false,
    blockedByAutoplay: false,
    errorMessage: null,
    currentTimeSec: 0,
    durationSec: 0,
  };

  private emit() {
    const snapshot = { ...this.state };
    this.listeners.forEach((fn) => fn(snapshot));
  }

  subscribe(listener: AudioListener): () => void {
    this.listeners.add(listener);
    listener({ ...this.state });
    return () => {
      this.listeners.delete(listener);
    };
  }

  getState(): StoryAudioState {
    return { ...this.state };
  }

  private getEffectiveTargetVolume(): number {
    if (this.state.isMuted) return 0;
    return Math.max(0, Math.min(1, this.baseVolume));
  }

  private cancelVolumeRamp() {
    if (this.volumeRampRaf !== null) {
      window.cancelAnimationFrame(this.volumeRampRaf);
      this.volumeRampRaf = null;
    }
  }

  private applyTargetVolumeSmooth(durationMs = 220) {
    const target = this.getEffectiveTargetVolume();

    // Web Audio synth master gain smooth ramp
    if (this.synthCtx && this.synthMasterGain && this.synthCtx.state !== 'closed') {
      try {
        const now = this.synthCtx.currentTime;
        this.synthMasterGain.gain.cancelScheduledValues(now);
        this.synthMasterGain.gain.setValueAtTime(this.synthMasterGain.gain.value, now);
        this.synthMasterGain.gain.linearRampToValueAtTime(
          target,
          now + Math.max(0.03, durationMs / 1000)
        );
      } catch {
        // Ignore closed context
      }
    }

    // HTMLAudio smooth RAF volume ramp (eliminates sudden jumps or clicks)
    const audio = this.audioEl;
    if (!audio) return;
    audio.muted = this.state.isMuted || target <= 0.001;

    this.cancelVolumeRamp();
    if (durationMs <= 16 || this.state.isMuted) {
      audio.volume = target;
      return;
    }

    const startVol = Number.isFinite(audio.volume) ? audio.volume : target;
    if (Math.abs(target - startVol) < 0.005) {
      audio.volume = target;
      return;
    }

    const startTime = performance.now();
    const tick = (now: number) => {
      if (this.audioEl !== audio) {
        this.volumeRampRaf = null;
        return;
      }
      const progress = Math.min(1, (now - startTime) / durationMs);
      // Smooth ease-out curve for natural listening feel
      const eased = 1 - Math.pow(1 - progress, 2);
      audio.volume = Math.max(0, Math.min(1, startVol + (target - startVol) * eased));
      if (progress < 1) {
        this.volumeRampRaf = window.requestAnimationFrame(tick);
      } else {
        this.volumeRampRaf = null;
      }
    };
    this.volumeRampRaf = window.requestAnimationFrame(tick);
  }

  private clearLoadGuard() {
    if (this.loadGuardTimer !== null) {
      window.clearTimeout(this.loadGuardTimer);
      this.loadGuardTimer = null;
    }
  }

  private stopSynthOnly() {
    if (this.synthLoopTimer !== null) {
      window.clearInterval(this.synthLoopTimer);
      this.synthLoopTimer = null;
    }
    if (this.synthMasterGain) {
      try {
        this.synthMasterGain.disconnect();
      } catch {
        // Ignore disconnect error
      }
      this.synthMasterGain = null;
    }
    if (this.synthCtx) {
      this.synthCtx.close().catch(() => {});
      this.synthCtx = null;
    }
  }

  private stopAudioElementOnly() {
    this.clearLoadGuard();
    this.cancelVolumeRamp();
    if (this.audioEl) {
      this.audioEl.onplaying = null;
      this.audioEl.oncanplay = null;
      this.audioEl.onloadedmetadata = null;
      this.audioEl.ontimeupdate = null;
      this.audioEl.onerror = null;
      this.audioEl.onended = null;
      try {
        this.audioEl.pause();
        this.audioEl.removeAttribute('src');
        this.audioEl.load();
      } catch {
        // Ignore teardown errors
      }
      this.audioEl = null;
    }
  }

  stop() {
    this.stopAudioElementOnly();
    this.stopSynthOnly();
    this.activeTrack = null;
    this.maxPlayDurationSec = null;
    this.appliedStartSeek = false;
    this.state = {
      trackId: null,
      isPlaying: false,
      isLoading: false,
      isMuted: this.state.isMuted,
      volume: this.baseVolume,
      startAtSec: this.startAtSec,
      usingFallbackSynth: false,
      blockedByAutoplay: false,
      errorMessage: null,
      currentTimeSec: 0,
      durationSec: 0,
    };
    this.emit();
  }

  pause() {
    this.cancelVolumeRamp();
    if (this.audioEl && !this.audioEl.paused) {
      this.audioEl.pause();
    }
    if (this.synthCtx && this.synthCtx.state === 'running') {
      this.synthCtx.suspend().catch(() => {});
    }
    if (this.state.isPlaying || this.state.isLoading) {
      this.state = { ...this.state, isPlaying: false, isLoading: false };
      this.emit();
    }
  }

  async resume() {
    if (!this.activeTrack) return;
    if (!this.state.isMuted) {
      notifyAppMediaAudioClaimed();
    }
    if (this.state.usingFallbackSynth) {
      if (this.synthCtx && this.synthCtx.state === 'suspended') {
        await this.synthCtx.resume().catch(() => {});
        this.applyTargetVolumeSmooth(160);
        this.state = { ...this.state, isPlaying: true, blockedByAutoplay: false };
        this.emit();
      } else {
        this.startPolyphonicFallback(this.activeTrack);
      }
      return;
    }

    if (this.audioEl) {
      try {
        this.applyTargetVolumeSmooth(140);
        await this.audioEl.play();
        this.state = {
          ...this.state,
          isPlaying: true,
          isLoading: false,
          blockedByAutoplay: false,
          errorMessage: null,
        };
        this.emit();
      } catch (err) {
        const name = err instanceof Error ? err.name : '';
        if (name === 'AbortError') return;
        if (name === 'NotAllowedError') {
          this.state = { ...this.state, isPlaying: false, isLoading: false, blockedByAutoplay: true };
          this.emit();
        } else {
          this.startPolyphonicFallback(this.activeTrack);
        }
      }
    } else {
      await this.playTrack(this.activeTrack, {
        loop: this.loopEnabled,
        volume: this.baseVolume,
        startAtSec: this.startAtSec,
      });
    }
  }

  setMuted(muted: boolean) {
    if (!muted && (this.state.isPlaying || this.state.isLoading || Boolean(this.activeTrack))) {
      notifyAppMediaAudioClaimed();
    }
    this.state = { ...this.state, isMuted: muted };
    this.applyTargetVolumeSmooth(muted ? 40 : 120);
    if (!muted && this.audioEl && this.audioEl.paused && this.activeTrack) {
      const audio = this.audioEl;
      void audio
        .play()
        .then(() => {
          if (this.audioEl !== audio) return;
          this.state = {
            ...this.state,
            isPlaying: true,
            isLoading: false,
            blockedByAutoplay: false,
          };
          this.emit();
        })
        .catch((err: unknown) => {
          if (this.audioEl !== audio) return;
          const errName = err instanceof Error ? err.name : '';
          if (errName === 'NotAllowedError') {
            this.state = {
              ...this.state,
              isPlaying: false,
              isLoading: false,
              blockedByAutoplay: true,
            };
            this.emit();
          }
        });
    }
    if (this.synthCtx) {
      if (muted && this.synthCtx.state === 'running') {
        this.synthCtx.suspend().catch(() => {});
      } else if (!muted && this.synthCtx.state === 'suspended') {
        void this.synthCtx
          .resume()
          .then(() => {
            if (!this.synthCtx || this.synthCtx.state !== 'running') return;
            this.state = {
              ...this.state,
              isPlaying: true,
              blockedByAutoplay: false,
            };
            this.emit();
          })
          .catch(() => {});
      }
    }
    this.emit();
  }

  setVolume(vol01: number) {
    const safeVol = Number.isFinite(vol01) ? Math.max(0, Math.min(1, vol01)) : this.baseVolume;
    this.baseVolume = safeVol;
    this.state = { ...this.state, volume: safeVol };
    this.applyTargetVolumeSmooth(80);
    this.emit();
  }

  setStartAtSec(sec: number, seekNow = false) {
    const safeSec = Number.isFinite(sec) ? Math.max(0, Math.min(600, sec)) : 0;
    this.startAtSec = safeSec;
    this.state = { ...this.state, startAtSec: safeSec };
    if (this.audioEl) {
      this.audioEl.loop = this.loopEnabled && this.startAtSec <= 0 && this.maxPlayDurationSec === null;
      if (seekNow && this.audioEl.readyState >= 1) {
        const dur = Number.isFinite(this.audioEl.duration) ? this.audioEl.duration : 0;
        const clampedTarget = dur > 1 ? Math.min(safeSec, Math.max(0, dur - 1)) : safeSec;
        try {
          this.audioEl.currentTime = clampedTarget;
        } catch {
          // Ignore seek error while buffering
        }
      }
    }
    this.emit();
  }

  setMaxPlayDurationSec(sec: number | null) {
    const normalized =
      typeof sec === 'number' && Number.isFinite(sec) && sec > 0.5
        ? Math.max(0.5, Math.min(600, sec))
        : null;
    this.maxPlayDurationSec = normalized;
    if (this.audioEl) {
      this.audioEl.loop = this.loopEnabled && this.startAtSec <= 0 && this.maxPlayDurationSec === null;
    }
  }

  /**
   * Smoothly scrubs playback to any exact second in the active audio stream.
   * Works immediately while playing or paused without resetting track metadata.
   */
  seekToSec(sec: number) {
    const audio = this.audioEl;
    const dur =
      audio && Number.isFinite(audio.duration) && audio.duration > 0
        ? audio.duration
        : this.state.durationSec;
    const maxSec = dur > 0.5 ? Math.max(0, dur - 0.15) : 600;
    const safeSec = Number.isFinite(sec) ? Math.max(0, Math.min(maxSec, sec)) : 0;

    if (audio && audio.readyState >= 1) {
      try {
        audio.currentTime = safeSec;
      } catch {
        // Ignore seek error while stream buffers
      }
    }
    this.state = { ...this.state, currentTimeSec: safeSec };
    this.emit();
  }

  private startPolyphonicFallback(track: StoryMusicTrack) {
    this.stopAudioElementOnly();
    this.stopSynthOnly();

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        this.state = {
          ...this.state,
          isPlaying: false,
          isLoading: false,
          errorMessage: 'เบราว์เซอร์นี้ไม่รองรับการเล่นเสียง',
        };
        this.emit();
        return;
      }

      const ctx = new AudioCtx();
      this.synthCtx = ctx;
      const masterGain = ctx.createGain();
      masterGain.gain.value = this.getEffectiveTargetVolume();
      masterGain.connect(ctx.destination);
      this.synthMasterGain = masterGain;

      if (this.state.isMuted) {
        ctx.suspend().catch(() => {});
      } else if (ctx.state === 'suspended') {
        void ctx
          .resume()
          .then(() => {
            if (this.synthCtx !== ctx || ctx.state !== 'running') return;
            this.state = {
              ...this.state,
              isPlaying: true,
              blockedByAutoplay: false,
            };
            this.emit();
          })
          .catch(() => {});
      }

      const notes = track.melodyRatios?.length ? track.melodyRatios : [1, 1.25, 1.5, 1.875, 1.5, 1.25];
      const baseHz = track.previewFreqHz || 329.63;
      const stepSec = 0.32;
      const phraseMs = Math.round(notes.length * stepSec * 1000);

      const schedulePhrase = () => {
        if (!this.synthCtx || !this.synthMasterGain || this.synthCtx.state === 'closed') return;
        const now = this.synthCtx.currentTime;

        // Warm harmonic bass pad
        const pad = this.synthCtx.createOscillator();
        const padGain = this.synthCtx.createGain();
        pad.type = 'sine';
        pad.frequency.value = baseHz * 0.5;
        padGain.gain.setValueAtTime(0.001, now);
        padGain.gain.exponentialRampToValueAtTime(0.08, now + 0.12);
        padGain.gain.exponentialRampToValueAtTime(0.001, now + notes.length * stepSec);
        pad.connect(padGain);
        padGain.connect(this.synthMasterGain);
        pad.start(now);
        pad.stop(now + notes.length * stepSec + 0.05);

        // Audible melodic electric-piano notes
        notes.forEach((ratio, idx) => {
          if (!this.synthCtx || !this.synthMasterGain) return;
          const osc = this.synthCtx.createOscillator();
          const gain = this.synthCtx.createGain();
          osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
          osc.frequency.value = baseHz * ratio;
          const start = now + idx * stepSec;
          gain.gain.setValueAtTime(0.001, start);
          gain.gain.exponentialRampToValueAtTime(0.14, start + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.001, start + stepSec * 0.9);
          osc.connect(gain);
          gain.connect(this.synthMasterGain);
          osc.start(start);
          osc.stop(start + stepSec * 0.94);
        });
      };

      schedulePhrase();
      if (this.loopEnabled) {
        this.synthLoopTimer = window.setInterval(schedulePhrase, phraseMs);
      }

      const isSuspendedByPolicy = !this.state.isMuted && ctx.state === 'suspended';
      this.state = {
        trackId: track.id,
        isPlaying: !isSuspendedByPolicy,
        isLoading: false,
        isMuted: this.state.isMuted,
        volume: this.baseVolume,
        startAtSec: this.startAtSec,
        usingFallbackSynth: true,
        blockedByAutoplay: isSuspendedByPolicy,
        errorMessage: null,
        currentTimeSec: 0,
        durationSec: 0,
      };
      this.emit();
    } catch {
      this.state = {
        ...this.state,
        isPlaying: false,
        isLoading: false,
        errorMessage: 'ไม่สามารถเริ่มเสียงประกอบได้ในขณะนี้',
      };
      this.emit();
    }
  }

  async playTrack(
    track: StoryMusicTrack,
    options?: {
      loop?: boolean;
      startMuted?: boolean;
      volume?: number;
      startAtSec?: number;
      maxPlayDurationSec?: number | null;
    }
  ) {
    // Always tear down previous audio node / element cleanly so tracks never overlap
    this.stopAudioElementOnly();
    this.stopSynthOnly();

    this.activeTrack = track;
    this.loopEnabled = options?.loop ?? true;
    const muted = options?.startMuted ?? this.state.isMuted;
    if (!muted) {
      notifyAppMediaAudioClaimed();
    }
    if (typeof options?.volume === 'number' && Number.isFinite(options.volume)) {
      this.baseVolume = Math.max(0, Math.min(1, options.volume));
    }
    if (typeof options?.startAtSec === 'number' && Number.isFinite(options.startAtSec)) {
      this.startAtSec = Math.max(0, Math.min(600, options.startAtSec));
    } else {
      this.startAtSec = 0;
    }
    if (
      typeof options?.maxPlayDurationSec === 'number' &&
      Number.isFinite(options.maxPlayDurationSec) &&
      options.maxPlayDurationSec > 0.5
    ) {
      this.maxPlayDurationSec = Math.max(0.5, Math.min(600, options.maxPlayDurationSec));
    } else {
      this.maxPlayDurationSec = null;
    }
    this.appliedStartSeek = false;

    const hasPlayableSource = Boolean(track.audioUrl || track.localAudioId);

    this.state = {
      trackId: track.id,
      isPlaying: false,
      isLoading: hasPlayableSource,
      isMuted: muted,
      volume: this.baseVolume,
      startAtSec: this.startAtSec,
      usingFallbackSynth: false,
      blockedByAutoplay: false,
      errorMessage: null,
      currentTimeSec: this.startAtSec,
      durationSec: track.durationSec ?? 0,
    };
    this.emit();

    // Auto-hydrate full-length user-uploaded MP3/audio blobs from IndexedDB (survives page refresh!)
    let resolvedAudioUrl = track.audioUrl;
    if (track.localAudioId && (!resolvedAudioUrl || resolvedAudioUrl.startsWith('blob:'))) {
      const storedEntry = await loadLocalVideoEntry(track.localAudioId);
      // Abort if user switched tracks or stopped audio while IndexedDB was loading
      if (this.activeTrack?.id !== track.id) {
        return;
      }
      if (storedEntry?.objectUrl) {
        resolvedAudioUrl = storedEntry.objectUrl;
      }
    }

    if (!resolvedAudioUrl) {
      this.startPolyphonicFallback(track);
      return;
    }

    const audio = new Audio();
    audio.preload = 'auto';
    // Handle looping manually when startAtSec > 0 or maxPlayDurationSec is active so loops return cleanly to the chosen start point
    audio.loop = this.loopEnabled && this.startAtSec <= 0 && this.maxPlayDurationSec === null;
    const effectiveVol = this.getEffectiveTargetVolume();
    audio.muted = muted || effectiveVol <= 0.001;
    audio.volume = effectiveVol;
    audio.src = resolvedAudioUrl;
    this.audioEl = audio;

    // Guard against hanging streams (e.g. offline network) so sound always plays reliably
    this.loadGuardTimer = window.setTimeout(() => {
      if (this.audioEl === audio && this.state.isLoading && this.activeTrack?.id === track.id) {
        this.startPolyphonicFallback(track);
      }
    }, 5500);

    audio.onloadedmetadata = () => {
      if (this.audioEl !== audio) return;
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
      if (!this.appliedStartSeek && this.startAtSec > 0 && dur > 1) {
        this.appliedStartSeek = true;
        try {
          audio.currentTime = Math.min(this.startAtSec, Math.max(0, dur - 1));
        } catch {
          // Ignore seek errors
        }
      }
      this.state = { ...this.state, durationSec: dur };
      this.emit();
    };

    audio.ontimeupdate = () => {
      if (this.audioEl !== audio) return;
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : this.state.durationSec;
      const cur = audio.currentTime || 0;

      // Enforce manual or video-synced playback segment boundary cleanly
      if (this.maxPlayDurationSec !== null && this.maxPlayDurationSec > 0) {
        const effectiveStart = dur > 1 ? Math.min(this.startAtSec, Math.max(0, dur - 1)) : this.startAtSec;
        const endSec = effectiveStart + this.maxPlayDurationSec;
        if (cur >= endSec - 0.08) {
          if (this.loopEnabled) {
            try {
              audio.currentTime = effectiveStart;
            } catch {
              // Ignore seek errors
            }
          } else {
            audio.pause();
            this.state = { ...this.state, isPlaying: false, currentTimeSec: endSec, durationSec: dur };
            this.emit();
            return;
          }
        }
      }

      this.state = {
        ...this.state,
        currentTimeSec: audio.currentTime || 0,
        durationSec: dur,
      };
      this.emit();
    };

    audio.onplaying = () => {
      if (this.audioEl !== audio) return;
      this.clearLoadGuard();
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : this.state.durationSec;
      this.applyTargetVolumeSmooth(90);
      this.state = {
        trackId: track.id,
        isPlaying: true,
        isLoading: false,
        isMuted: this.state.isMuted,
        volume: this.baseVolume,
        startAtSec: this.startAtSec,
        usingFallbackSynth: false,
        blockedByAutoplay: false,
        errorMessage: null,
        currentTimeSec: audio.currentTime || 0,
        durationSec: dur,
      };
      this.emit();
    };

    audio.onended = () => {
      if (this.audioEl !== audio) return;
      if (this.loopEnabled) {
        try {
          const dur = Number.isFinite(audio.duration) ? audio.duration : 0;
          audio.currentTime = dur > 1 ? Math.min(this.startAtSec, Math.max(0, dur - 1)) : 0;
          void audio.play();
        } catch {
          // Ignore loop replay errors
        }
        return;
      }
      this.state = {
        ...this.state,
        isPlaying: false,
        currentTimeSec: this.state.durationSec || audio.currentTime || 0,
      };
      this.emit();
    };

    audio.onerror = () => {
      if (this.audioEl !== audio) return;
      this.clearLoadGuard();
      this.startPolyphonicFallback(track);
    };

    try {
      await audio.play();
    } catch (err) {
      if (this.audioEl !== audio) return;
      this.clearLoadGuard();
      const errName = err instanceof Error ? err.name : '';
      if (errName === 'AbortError') return;
      if (errName === 'NotAllowedError') {
        this.state = {
          trackId: track.id,
          isPlaying: false,
          isLoading: false,
          isMuted: muted,
          volume: this.baseVolume,
          startAtSec: this.startAtSec,
          usingFallbackSynth: false,
          blockedByAutoplay: true,
          errorMessage: null,
          currentTimeSec: this.startAtSec,
          durationSec: 0,
        };
        this.emit();
      } else {
        this.startPolyphonicFallback(track);
      }
    }
  }
}

export const storyAudioEngine = new StoryAudioEngine();

// Auto-pause in-app preview music immediately whenever Floating YouTube claims audio
registerAppAudioPauseHandler(() => {
  storyAudioEngine.pause();
});

/**
 * Applies strictly user-configured original video audio volume & Mute Original toggle
 * to an <HTMLVideoElement>, with ZERO automatic volume reduction or gain override.
 * When no background music is attached, plays original video audio normally.
 */
export const applyVideoManualAudioMix = (
  videoEl: HTMLVideoElement | null,
  mix: AudioMixSettings,
  globalMuted: boolean
): void => {
  if (!videoEl) return;
  const effectivePct = mix.muteOriginal ? 0 : Math.max(0, Math.min(100, mix.originalVolumePct));
  const targetOrigVol = effectivePct / 100;
  videoEl.volume = targetOrigVol;
  videoEl.muted = globalMuted || mix.muteOriginal || targetOrigVol <= 0.005;
};
