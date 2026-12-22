import type { FeedLinkPreview } from '../types/feed';
import {
  extractYouTubeStartSeconds,
  extractYouTubeVideoId,
} from '../components/feed/storiesAndClipsData';

const previewCache = new Map<string, FeedLinkPreview>();

const URL_MATCH_REGEX =
  /(?:^|[\s(>])((?:(?:https?:\/\/|\/\/|www\.)|(?:m\.|music\.)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be)\/)[^\s<>()[\]{}"'`]+(?:\([^\s<>()[\]{}"'`]*\)|[^\s<>()[\]{}"'`.,!?;:]))/i;

function normalizeCandidateUrl(raw: string): string {
  const trimmed = raw.trim().replace(/[.,!?;:)\]]+$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  if (
    /^(?:www\.|m\.|music\.)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be)(?:\/|\?|$)/i.test(trimmed) ||
    /^www\./i.test(trimmed)
  ) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

export function extractFirstUrl(text: string): string | null {
  if (!text) return null;
  const match = text.match(URL_MATCH_REGEX);
  if (!match?.[1]) return null;
  const normalized = normalizeCandidateUrl(match[1]);
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname || !parsed.hostname.includes('.')) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function isSafeHttpUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function getDomain(url: URL): string {
  return url.hostname.replace(/^www\./i, '').toLowerCase();
}

export function isYouTubeEmbedUrl(rawUrl?: string): boolean {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    const host = getDomain(parsed);
    return (
      (host === 'youtube.com' || host === 'youtube-nocookie.com') &&
      parsed.pathname.startsWith('/embed/')
    );
  } catch {
    return false;
  }
}

export function ensureYouTubeEmbedJsApi(
  rawEmbedUrl: string,
  options?: { useStandardHost?: boolean; startSeconds?: number | null }
): string {
  try {
    const parsed = new URL(normalizeCandidateUrl(rawEmbedUrl));
    const host = getDomain(parsed);
    if (
      (host !== 'youtube.com' && host !== 'youtube-nocookie.com') ||
      !parsed.pathname.startsWith('/embed/')
    ) {
      return rawEmbedUrl;
    }
    parsed.protocol = 'https:';
    parsed.hostname = options?.useStandardHost
      ? 'www.youtube.com'
      : 'www.youtube-nocookie.com';
    parsed.searchParams.set('enablejsapi', '1');
    parsed.searchParams.set('playsinline', '1');
    if (!parsed.searchParams.has('rel')) {
      parsed.searchParams.set('rel', '0');
    }
    if (!parsed.searchParams.has('modestbranding')) {
      parsed.searchParams.set('modestbranding', '1');
    }
    if (typeof options?.startSeconds === 'number' && options.startSeconds > 0) {
      parsed.searchParams.set('start', String(Math.floor(options.startSeconds)));
    }
    if (
      typeof window !== 'undefined' &&
      window.location?.origin &&
      /^https?:\/\//i.test(window.location.origin)
    ) {
      parsed.searchParams.set('origin', window.location.origin);
    }
    return parsed.toString();
  } catch {
    return rawEmbedUrl;
  }
}

export function resolveClientMediaEmbed(rawUrl: string): FeedLinkPreview | null {
  const normalizedRaw = normalizeCandidateUrl(rawUrl);
  let parsed: URL;
  try {
    parsed = new URL(normalizedRaw);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;

  const domain = getDomain(parsed);
  const pathLower = parsed.pathname.toLowerCase();
  const faviconUrl = `${parsed.origin}/favicon.ico`;

  // 1. YouTube (watch, youtu.be, shorts, embed, live, /v/, /e/, music.youtube, m.youtube, youtube-nocookie)
  const ytId = extractYouTubeVideoId(parsed.toString());
  if (ytId) {
    const startSeconds = extractYouTubeStartSeconds(parsed.toString());
    const embedBase = new URL(`https://www.youtube-nocookie.com/embed/${ytId}`);
    const listParam = parsed.searchParams.get('list');
    if (listParam && /^[a-zA-Z0-9_-]{8,64}$/.test(listParam)) {
      embedBase.searchParams.set('list', listParam);
    }
    const isShorts = pathLower.startsWith('/shorts/');
    const isMusic = domain === 'music.youtube.com';
    return {
      url: parsed.toString(),
      domain,
      title: isShorts ? 'YouTube Shorts' : isMusic ? 'YouTube Music' : 'YouTube Video',
      siteName: isMusic ? 'YouTube Music' : 'YouTube',
      provider: 'YouTube',
      imageUrl: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
      faviconUrl: 'https://www.youtube.com/favicon.ico',
      mediaType: 'embed',
      embedUrl: ensureYouTubeEmbedJsApi(embedBase.toString(), { startSeconds }),
    };
  }

  // 2. Vimeo
  if (domain === 'vimeo.com' || domain === 'player.vimeo.com') {
    const vimeoMatch = parsed.pathname.match(/\/(?:video\/)?(\d{5,15})/);
    if (vimeoMatch?.[1]) {
      return {
        url: parsed.toString(),
        domain,
        title: 'Vimeo Video',
        siteName: 'Vimeo',
        provider: 'Vimeo',
        faviconUrl,
        mediaType: 'embed',
        embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}`,
      };
    }
  }

  // 3. TikTok
  if (domain === 'tiktok.com' || domain === 'm.tiktok.com') {
    const tiktokMatch = parsed.pathname.match(/\/video\/(\d{6,25})/);
    if (tiktokMatch?.[1]) {
      return {
        url: parsed.toString(),
        domain,
        title: 'TikTok Video',
        siteName: 'TikTok',
        provider: 'TikTok',
        faviconUrl,
        mediaType: 'embed',
        embedUrl: `https://www.tiktok.com/embed/v2/${tiktokMatch[1]}`,
      };
    }
  }

  // 4. Dailymotion
  if (domain === 'dailymotion.com' || domain === 'dai.ly') {
    const dmMatch =
      domain === 'dai.ly'
        ? parsed.pathname.match(/^\/([a-zA-Z0-9]+)/)
        : parsed.pathname.match(/\/video\/([a-zA-Z0-9]+)/);
    if (dmMatch?.[1]) {
      return {
        url: parsed.toString(),
        domain,
        title: 'Dailymotion Video',
        siteName: 'Dailymotion',
        provider: 'Dailymotion',
        faviconUrl,
        mediaType: 'embed',
        embedUrl: `https://www.dailymotion.com/embed/video/${dmMatch[1]}`,
      };
    }
  }

  // 5. Spotify (track, album, playlist, episode, show)
  if (domain === 'open.spotify.com') {
    const spMatch = parsed.pathname.match(
      /^\/(?:intl-[a-z]{2}\/)?(track|album|playlist|episode|show)\/([a-zA-Z0-9]+)/
    );
    if (spMatch?.[1] && spMatch?.[2]) {
      return {
        url: parsed.toString(),
        domain,
        title: `Spotify ${spMatch[1]}`,
        siteName: 'Spotify',
        provider: 'Spotify',
        faviconUrl,
        mediaType: 'embed',
        embedUrl: `https://open.spotify.com/embed/${spMatch[1]}/${spMatch[2]}?utm_source=generator`,
      };
    }
  }

  // 6. SoundCloud
  if (domain === 'soundcloud.com' && parsed.pathname.split('/').filter(Boolean).length >= 2) {
    return {
      url: parsed.toString(),
      domain,
      title: 'SoundCloud Audio',
      siteName: 'SoundCloud',
      provider: 'SoundCloud',
      faviconUrl,
      mediaType: 'embed',
      embedUrl: `https://w.soundcloud.com/player/?url=${encodeURIComponent(parsed.toString())}&color=%231b4332&auto_play=false&show_teaser=false`,
    };
  }

  // 7. Loom
  if (domain === 'loom.com') {
    const loomMatch = parsed.pathname.match(/\/(?:share|embed)\/([a-zA-Z0-9]+)/);
    if (loomMatch?.[1]) {
      return {
        url: parsed.toString(),
        domain,
        title: 'Loom Video',
        siteName: 'Loom',
        provider: 'Loom',
        faviconUrl,
        mediaType: 'embed',
        embedUrl: `https://www.loom.com/embed/${loomMatch[1]}`,
      };
    }
  }

  // 8. Streamable
  if (domain === 'streamable.com') {
    const stMatch = parsed.pathname.match(/^\/(?:e\/)?([a-zA-Z0-9]{4,16})$/);
    if (stMatch?.[1]) {
      return {
        url: parsed.toString(),
        domain,
        title: 'Streamable Video',
        siteName: 'Streamable',
        provider: 'Streamable',
        faviconUrl,
        mediaType: 'embed',
        embedUrl: `https://streamable.com/e/${stMatch[1]}`,
      };
    }
  }

  // 9. Direct Video URLs
  if (/\.(mp4|webm|mov|m4v|ogv)$/i.test(pathLower)) {
    return {
      url: parsed.toString(),
      domain,
      title: decodeURIComponent(parsed.pathname.split('/').pop() || domain),
      siteName: domain,
      faviconUrl,
      mediaType: 'video',
    };
  }

  // 10. Direct Audio URLs
  if (/\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(pathLower)) {
    return {
      url: parsed.toString(),
      domain,
      title: decodeURIComponent(parsed.pathname.split('/').pop() || domain),
      siteName: domain,
      faviconUrl,
      mediaType: 'audio',
    };
  }

  // 11. Direct Image URLs
  if (/\.(jpg|jpeg|png|webp|gif|avif|svg)$/i.test(pathLower)) {
    return {
      url: parsed.toString(),
      domain,
      title: decodeURIComponent(parsed.pathname.split('/').pop() || domain),
      siteName: domain,
      imageUrl: parsed.toString(),
      faviconUrl,
      mediaType: 'image',
    };
  }

  return null;
}

export async function fetchUniversalLinkPreview(rawUrl: string): Promise<FeedLinkPreview> {
  const normalizedRaw = normalizeCandidateUrl(rawUrl);
  const cached = previewCache.get(normalizedRaw) ?? previewCache.get(rawUrl);
  if (cached) return cached;

  let parsed: URL;
  try {
    parsed = new URL(normalizedRaw);
  } catch {
    return {
      url: rawUrl,
      domain: rawUrl,
      title: rawUrl,
      mediaType: 'article',
    };
  }

  const domain = getDomain(parsed);
  const directEmbed = resolveClientMediaEmbed(parsed.toString());

  // For direct binary media (video/audio/image), no HTML metadata fetch needed
  if (
    directEmbed &&
    (directEmbed.mediaType === 'video' ||
      directEmbed.mediaType === 'audio' ||
      directEmbed.mediaType === 'image')
  ) {
    previewCache.set(normalizedRaw, directEmbed);
    return directEmbed;
  }

  const fallbackCard: FeedLinkPreview = directEmbed ?? {
    url: parsed.toString(),
    domain,
    title: domain,
    siteName: domain,
    faviconUrl: `${parsed.origin}/favicon.ico`,
    mediaType: 'article',
  };

  const serverApiEnabled =
    typeof import.meta !== 'undefined' &&
    import.meta.env?.VITE_ENABLE_SERVER_API === 'true';

  if (!serverApiEnabled) {
    previewCache.set(normalizedRaw, fallbackCard);
    return fallbackCard;
  }

  try {
    const res = await fetch(`/api/link-preview?url=${encodeURIComponent(parsed.toString())}`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      previewCache.set(normalizedRaw, fallbackCard);
      return fallbackCard;
    }

    const data = (await res.json()) as Partial<FeedLinkPreview>;
    const merged: FeedLinkPreview = directEmbed
      ? {
          ...directEmbed,
          title:
            data.title && data.title.toLowerCase() !== domain
              ? data.title
              : directEmbed.title,
          description: data.description || directEmbed.description,
          siteName: data.siteName || directEmbed.siteName,
          imageUrl: data.imageUrl || directEmbed.imageUrl,
          faviconUrl: data.faviconUrl || directEmbed.faviconUrl,
        }
      : {
          url: isSafeHttpUrl(data.url) ? data.url! : parsed.toString(),
          domain: data.domain || domain,
          title: data.title || domain,
          description: data.description,
          siteName: data.siteName || domain,
          imageUrl: isSafeHttpUrl(data.imageUrl) ? data.imageUrl : undefined,
          faviconUrl: isSafeHttpUrl(data.faviconUrl)
            ? data.faviconUrl
            : `${parsed.origin}/favicon.ico`,
          mediaType: data.mediaType || 'article',
        };

    previewCache.set(rawUrl, merged);
    return merged;
  } catch {
    previewCache.set(rawUrl, fallbackCard);
    return fallbackCard;
  }
}
