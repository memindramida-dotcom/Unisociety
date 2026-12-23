import express from 'express';
import http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import dns from 'node:dns/promises';
import crypto from 'node:crypto';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPiRouter } from './server/piRoutes.ts';
import {
  createMobileVerifyRouter,
  getPendingDeviceApprovalRequestsForKeys,
  normalizeAccountLookupKey,
  verifyDeviceApprovalWatch,
  type DeviceApprovalIncomingPayload,
  type DeviceApprovalPublicSnapshot,
} from './server/mobileVerifyRoutes.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const FETCH_TIMEOUT_MS = 5000;
const MAX_RESPONSE_BYTES = 512 * 1024;
const MAX_REDIRECT_HOPS = 2;

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata',
  'instance-data',
]);

function isPrivateOrReservedIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number.parseInt(p, 10));
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 192 && b === 0) return true; // 192.0.0.0/24 / 192.0.2.0/24
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmark
  if (a >= 224) return true; // multicast / reserved
  return false;
}

function isPrivateOrReservedIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase().split('%')[0];
  if (normalized === '::' || normalized === '::1') return true;
  // IPv4-mapped IPv6 addresses ::ffff:a.b.c.d
  const v4Mapped = normalized.match(/^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
  if (v4Mapped) {
    return isPrivateOrReservedIpv4(v4Mapped[1]);
  }
  const firstHextet = normalized.split(':')[0] || '';
  if (firstHextet.startsWith('fc') || firstHextet.startsWith('fd')) return true; // fc00::/7 ULA
  if (
    firstHextet.startsWith('fe8') ||
    firstHextet.startsWith('fe9') ||
    firstHextet.startsWith('fea') ||
    firstHextet.startsWith('feb')
  ) {
    return true; // fe80::/10 link-local
  }
  if (firstHextet.startsWith('ff')) return true; // multicast
  return false;
}

function isBlockedIpAddress(ip: string): boolean {
  const family = net.isIP(ip);
  if (family === 4) return isPrivateOrReservedIpv4(ip);
  if (family === 6) return isPrivateOrReservedIpv6(ip);
  return true;
}

async function validatePublicHttpUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error('Invalid URL format');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http and https URLs are allowed');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Credentials in URL are not allowed');
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (
    !host ||
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('Host is not publicly accessible');
  }

  // Strip IPv6 brackets if present
  const bareHost = host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;
  if (net.isIP(bareHost)) {
    if (isBlockedIpAddress(bareHost)) {
      throw new Error('Private or loopback IP address is blocked');
    }
    return parsed;
  }

  let resolvedAddresses: Array<{ address: string; family: number }>;
  try {
    resolvedAddresses = await dns.lookup(bareHost, { all: true, verbatim: true });
  } catch {
    throw new Error('Unable to resolve domain');
  }

  if (!resolvedAddresses || resolvedAddresses.length === 0) {
    throw new Error('No DNS records found');
  }

  for (const entry of resolvedAddresses) {
    if (isBlockedIpAddress(entry.address)) {
      throw new Error('Resolved IP address is private or restricted');
    }
  }

  return parsed;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code >= 32 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizeText(raw: string | undefined, maxLen: number): string | undefined {
  if (!raw) return undefined;
  const cleaned = decodeHtmlEntities(raw).replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!cleaned) return undefined;
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1)}…` : cleaned;
}

function resolveSafeHttpUrl(candidate: string | undefined, baseUrl: URL): string | undefined {
  if (!candidate) return undefined;
  const trimmed = decodeHtmlEntities(candidate).trim();
  if (!trimmed) return undefined;
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
      return resolved.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function extractMetaMap(html: string): Record<string, string> {
  const map: Record<string, string> = {};
  const metaTagRegex = /<meta\s+[^>]*>/gi;
  const attrRegex = /([a-zA-Z0-9:_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;

  let tagMatch: RegExpExecArray | null;
  while ((tagMatch = metaTagRegex.exec(html)) !== null) {
    const tag = tagMatch[0];
    const attrs: Record<string, string> = {};
    let attrMatch: RegExpExecArray | null;
    attrRegex.lastIndex = 0;
    while ((attrMatch = attrRegex.exec(tag)) !== null) {
      const key = attrMatch[1].toLowerCase();
      const val = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? '';
      attrs[key] = val;
    }
    const prop = (attrs.property || attrs.name || '').toLowerCase().trim();
    const content = attrs.content?.trim();
    if (prop && content && !map[prop]) {
      map[prop] = content;
    }
  }
  return map;
}

function extractTitleTag(html: string): string | undefined {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return match?.[1];
}

function extractFaviconHref(html: string): string | undefined {
  const linkTagRegex = /<link\s+[^>]*>/gi;
  const attrRegex = /([a-zA-Z0-9:_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let tagMatch: RegExpExecArray | null;
  while ((tagMatch = linkTagRegex.exec(html)) !== null) {
    const attrs: Record<string, string> = {};
    let attrMatch: RegExpExecArray | null;
    attrRegex.lastIndex = 0;
    while ((attrMatch = attrRegex.exec(tagMatch[0])) !== null) {
      attrs[attrMatch[1].toLowerCase()] = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? '';
    }
    const rel = (attrs.rel || '').toLowerCase();
    if ((rel.includes('icon') || rel.includes('apple-touch-icon')) && attrs.href) {
      return attrs.href;
    }
  }
  return undefined;
}

async function readResponseTextCapped(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const remaining = maxBytes - totalBytes;
      if (remaining <= 0) {
        await reader.cancel().catch(() => {});
        break;
      }
      if (value.byteLength > remaining) {
        chunks.push(value.subarray(0, remaining));
        totalBytes += remaining;
        await reader.cancel().catch(() => {});
        break;
      }
      chunks.push(value);
      totalBytes += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(combined);
}

async function fetchPublicPageWithSafeRedirects(initialUrl: URL): Promise<{
  finalUrl: URL;
  response: Response;
}> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    let response: Response;
    try {
      response = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'UniSocietyLinkPreview/1.0 (+https://unisociety.app)',
          Accept: 'text/html,application/xhtml+xml;q=0.9,image/*;q=0.5,*/*;q=0.2',
          'Accept-Language': 'th,en;q=0.9',
        },
      });
    } finally {
      clearTimeout(timer);
    }

    if (
      response.status >= 300 &&
      response.status < 400 &&
      response.headers.get('location')
    ) {
      const locationHeader = response.headers.get('location')!;
      if (hop === MAX_REDIRECT_HOPS) {
        throw new Error('Too many redirects');
      }
      const nextUrlCandidate = new URL(locationHeader, currentUrl).toString();
      currentUrl = await validatePublicHttpUrl(nextUrlCandidate);
      continue;
    }

    return { finalUrl: currentUrl, response };
  }

  throw new Error('Redirect limit exceeded');
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    // Allow embedding inside Pi Browser / Pi Sandbox and Google AI Studio / Cloud Run preview iframes without X-Frame-Options
    res.removeHeader('X-Frame-Options');
    res.setHeader(
      'Content-Security-Policy',
      "frame-ancestors 'self' https://*.pinet.com https://*.minepi.com https://aistudio.google.com https://*.aistudio.google.com https://*.google.com https://*.run.app https://*.googleusercontent.com https://*.usercontent.goog https://*.cloud.google.com"
    );
    next();
  });
  app.use(express.json({ limit: '100kb' }));

  // Serve MediaPipe FaceLandmarker WASM runtime locally (Zero-PII client-side execution)
  app.use(
    '/mediapipe-wasm',
    express.static(path.resolve(__dirname, 'node_modules/@mediapipe/tasks-vision/wasm'), {
      maxAge: '7d',
      immutable: true,
    })
  );

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Prevent browser /favicon.ico 404 console errors when requested directly
  app.get('/favicon.ico', (_req, res) => {
    res.status(204).end();
  });

  app.get('/api/link-preview', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    if (!rawUrl || rawUrl.length > 2048) {
      res.status(400).json({ error: 'A valid http(s) url parameter is required' });
      return;
    }

    let validatedUrl: URL;
    try {
      validatedUrl = await validatePublicHttpUrl(rawUrl);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Blocked or invalid URL',
      });
      return;
    }

    const domain = validatedUrl.hostname.replace(/^www\./i, '');

    try {
      const { finalUrl, response } = await fetchPublicPageWithSafeRedirects(validatedUrl);
      const finalDomain = finalUrl.hostname.replace(/^www\./i, '');
      const contentType = (response.headers.get('content-type') || '').toLowerCase();

      if (!response.ok) {
        res.json({
          url: finalUrl.toString(),
          domain: finalDomain,
          title: finalDomain,
          siteName: finalDomain,
          faviconUrl: `${finalUrl.origin}/favicon.ico`,
          mediaType: 'article',
        });
        return;
      }

      if (contentType.startsWith('image/')) {
        res.json({
          url: finalUrl.toString(),
          domain: finalDomain,
          title: finalUrl.pathname.split('/').pop() || finalDomain,
          siteName: finalDomain,
          imageUrl: finalUrl.toString(),
          faviconUrl: `${finalUrl.origin}/favicon.ico`,
          mediaType: 'image',
        });
        return;
      }

      if (contentType.startsWith('video/')) {
        res.json({
          url: finalUrl.toString(),
          domain: finalDomain,
          title: finalUrl.pathname.split('/').pop() || finalDomain,
          siteName: finalDomain,
          faviconUrl: `${finalUrl.origin}/favicon.ico`,
          mediaType: 'video',
        });
        return;
      }

      if (contentType.startsWith('audio/')) {
        res.json({
          url: finalUrl.toString(),
          domain: finalDomain,
          title: finalUrl.pathname.split('/').pop() || finalDomain,
          siteName: finalDomain,
          faviconUrl: `${finalUrl.origin}/favicon.ico`,
          mediaType: 'audio',
        });
        return;
      }

      if (!contentType.includes('text/html') && !contentType.includes('application/xhtml')) {
        res.json({
          url: finalUrl.toString(),
          domain: finalDomain,
          title: finalDomain,
          siteName: finalDomain,
          faviconUrl: `${finalUrl.origin}/favicon.ico`,
          mediaType: 'article',
        });
        return;
      }

      const html = await readResponseTextCapped(response, MAX_RESPONSE_BYTES);
      const meta = extractMetaMap(html);

      const title =
        sanitizeText(meta['og:title'] || meta['twitter:title'] || extractTitleTag(html), 180) ||
        finalDomain;
      const description = sanitizeText(
        meta['og:description'] || meta['twitter:description'] || meta['description'],
        280
      );
      const siteName = sanitizeText(meta['og:site_name'], 80) || finalDomain;
      const imageUrl = resolveSafeHttpUrl(
        meta['og:image:secure_url'] || meta['og:image'] || meta['twitter:image'],
        finalUrl
      );
      const faviconUrl =
        resolveSafeHttpUrl(extractFaviconHref(html), finalUrl) ||
        `${finalUrl.origin}/favicon.ico`;

      res.json({
        url: finalUrl.toString(),
        domain: finalDomain,
        title,
        description,
        siteName,
        imageUrl,
        faviconUrl,
        mediaType: 'article',
      });
    } catch {
      res.json({
        url: validatedUrl.toString(),
        domain,
        title: domain,
        siteName: domain,
        faviconUrl: `${validatedUrl.origin}/favicon.ico`,
        mediaType: 'article',
      });
    }
  });

  // In-memory cache for resolved embeddable YouTube Video IDs (24h TTL, bounded to 300 entries)
  const ytResolveCache = new Map<
    string,
    {
      expiresAt: number;
      result: {
        videoId: string | null;
        title?: string;
        authorName?: string;
        thumbnailUrl?: string;
        embeddable: boolean;
      };
    }
  >();
  const YT_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
  const YT_CACHE_MAX_SIZE = 300;
  const YT_VIDEO_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

  const extractDirectYouTubeIdServer = (raw: string): string | null => {
    const trimmed = raw.trim().replace(/[.,!?;:)\]]+$/, '');
    if (!trimmed) return null;
    if (YT_VIDEO_ID_RE.test(trimmed)) return trimmed;
    try {
      const normalized = trimmed.startsWith('//')
        ? `https:${trimmed}`
        : /^(?:www\.|m\.|music\.)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be)(?:\/|\?|$)/i.test(
              trimmed
            )
          ? `https://${trimmed}`
          : trimmed;
      const parsed = new URL(normalized);
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'youtu.be' ||
        host === 'youtube.com' ||
        host === 'www.youtube.com' ||
        host === 'm.youtube.com' ||
        host === 'music.youtube.com' ||
        host === 'youtube-nocookie.com' ||
        host === 'www.youtube-nocookie.com'
      ) {
        if (host === 'youtu.be') {
          const seg = parsed.pathname.split('/').filter(Boolean)[0];
          return seg && YT_VIDEO_ID_RE.test(seg) ? seg : null;
        }
        const vParam = parsed.searchParams.get('v');
        if (vParam && YT_VIDEO_ID_RE.test(vParam)) return vParam;
        const parts = parsed.pathname.split('/').filter(Boolean);
        if (
          parts.length >= 2 &&
          (parts[0] === 'embed' ||
            parts[0] === 'shorts' ||
            parts[0] === 'live' ||
            parts[0] === 'v' ||
            parts[0] === 'e') &&
          YT_VIDEO_ID_RE.test(parts[1])
        ) {
          return parts[1];
        }
      }
    } catch {
      return null;
    }
    return null;
  };

  const verifyYouTubeOembedServer = async (candidateId: string) => {
    const oembedController = new AbortController();
    const oembedTimer = setTimeout(() => oembedController.abort(), 3500);
    try {
      const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
        `https://www.youtube.com/watch?v=${candidateId}`
      )}&format=json`;
      const oembedResp = await fetch(oembedUrl, {
        method: 'GET',
        signal: oembedController.signal,
        headers: {
          Accept: 'application/json',
        },
      });
      if (!oembedResp.ok) return null;
      const meta = (await oembedResp.json()) as {
        title?: unknown;
        author_name?: unknown;
        thumbnail_url?: unknown;
      };
      return {
        videoId: candidateId,
        title: typeof meta.title === 'string' ? sanitizeText(meta.title, 180) : undefined,
        authorName:
          typeof meta.author_name === 'string'
            ? sanitizeText(meta.author_name, 100)
            : undefined,
        thumbnailUrl:
          typeof meta.thumbnail_url === 'string' &&
          /^https:\/\/i\.ytimg\.com\//i.test(meta.thumbnail_url)
            ? meta.thumbnail_url
            : `https://i.ytimg.com/vi/${candidateId}/hqdefault.jpg`,
        embeddable: true,
      };
    } catch {
      return null;
    } finally {
      clearTimeout(oembedTimer);
    }
  };

  const searchYouTubeCandidateIdsServer = async (
    queryText: string,
    excludeSet: Set<string>,
    maxCandidates = 8
  ): Promise<string[]> => {
    const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(queryText)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    let html = '';
    try {
      const searchResp = await fetch(searchUrl, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          'Accept-Language': 'th,en-US;q=0.9,en;q=0.8',
        },
      });
      if (searchResp.ok) {
        html = await readResponseTextCapped(searchResp, 2_500_000);
      }
    } finally {
      clearTimeout(timer);
    }

    const candidateIds: string[] = [];
    const seen = new Set<string>(excludeSet);
    const rendererRe = /"videoRenderer":\{"videoId":"([a-zA-Z0-9_-]{11})"/g;
    let match: RegExpExecArray | null;
    while ((match = rendererRe.exec(html)) !== null && candidateIds.length < maxCandidates) {
      const id = match[1];
      if (YT_VIDEO_ID_RE.test(id) && !seen.has(id)) {
        seen.add(id);
        candidateIds.push(id);
      }
    }
    return candidateIds;
  };

  app.get('/api/youtube-resolve', async (req, res) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q : '';
    const cleanedQuery = rawQuery
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 200);

    if (!cleanedQuery) {
      res.status(400).json({ error: 'Query parameter q is required', videoId: null, embeddable: false });
      return;
    }

    const rawExclude = typeof req.query.exclude === 'string' ? req.query.exclude : '';
    const excludeIds = rawExclude
      .split(',')
      .map((id) => id.trim())
      .filter((id) => YT_VIDEO_ID_RE.test(id));
    const excludeSet = new Set<string>(excludeIds);
    const preferAlt = req.query.alt === '1' || req.query.alt === 'true';

    const cacheKey = `${cleanedQuery.toLowerCase()}::${preferAlt ? 'alt' : 'std'}::${excludeIds.sort().join(',')}`;
    const cached = ytResolveCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now() && cached.result.videoId) {
      res.json(cached.result);
      return;
    }

    const storeCache = (result: {
      videoId: string | null;
      title?: string;
      authorName?: string;
      thumbnailUrl?: string;
      embeddable: boolean;
    }) => {
      if (!result.videoId || !result.embeddable) return;
      if (ytResolveCache.size >= YT_CACHE_MAX_SIZE) {
        const oldestKey = ytResolveCache.keys().next().value;
        if (oldestKey) ytResolveCache.delete(oldestKey);
      }
      ytResolveCache.set(cacheKey, { expiresAt: Date.now() + YT_CACHE_TTL_MS, result });
    };

    try {
      // 1. Direct YouTube URL or 11-char videoId lookup
      const directId = extractDirectYouTubeIdServer(cleanedQuery);
      if (directId && !excludeSet.has(directId)) {
        const verifiedDirect = await verifyYouTubeOembedServer(directId);
        if (verifiedDirect) {
          storeCache(verifiedDirect);
          res.json(verifiedDirect);
          return;
        }
        // Even if oEmbed is temporarily slow/limited, preserve direct user-provided videoId
        res.json({
          videoId: directId,
          thumbnailUrl: `https://i.ytimg.com/vi/${directId}/hqdefault.jpg`,
          embeddable: true,
        });
        return;
      }

      // 2. Search YouTube & verify embeddable candidates via official oEmbed (with audio/lyrics fallback)
      const searchQueries = preferAlt
        ? [`${cleanedQuery} lyrics`, `${cleanedQuery} audio`, cleanedQuery]
        : [cleanedQuery, `${cleanedQuery} audio`, `${cleanedQuery} lyrics`];

      const checkedIds = new Set<string>(excludeSet);
      for (const queryVariant of searchQueries) {
        const candidates = await searchYouTubeCandidateIdsServer(queryVariant, checkedIds, 8);
        for (const candidateId of candidates) {
          checkedIds.add(candidateId);
          const verified = await verifyYouTubeOembedServer(candidateId);
          if (verified) {
            storeCache(verified);
            res.json(verified);
            return;
          }
        }
      }

      res.json({ videoId: null, embeddable: false });
    } catch {
      res.json({ videoId: null, embeddable: false });
    }
  });

  // Shared module-level Gemini clients (standard client + v1beta TTS client per SDK 3.x requirements)
  let sharedAiClient: GoogleGenAI | null = null;
  let sharedTtsAiClient: GoogleGenAI | null = null;
  let cachedClientApiKey = '';

  const getGeminiClients = (apiKey: string) => {
    if (!sharedAiClient || !sharedTtsAiClient || cachedClientApiKey !== apiKey) {
      cachedClientApiKey = apiKey;
      sharedAiClient = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
      // speechMetadata and speechConfig require v1beta in @google/genai >= 3.0.0
      sharedTtsAiClient = new GoogleGenAI({
        apiKey,
        apiVersion: 'v1beta',
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
    }
    return { ai: sharedAiClient, ttsAi: sharedTtsAiClient };
  };

  // Bounded LRU cache for lightweight multi-language MP3 TTS fallback (Pi Browser / Mobile WebView)
  const universalMp3TtsCache = new Map<string, { expiresAt: number; mp3: Buffer }>();
  const UNIVERSAL_MP3_TTS_CACHE_MAX = 120;
  const UNIVERSAL_MP3_TTS_CACHE_TTL_MS = 60 * 60 * 1000;
  const UNIVERSAL_MP3_MAX_BYTES = 512 * 1024;
  const TTS_LANG_RE = /^[a-zA-Z]{2,3}(?:[-_][a-zA-Z0-9]{2,8})?$/;

  const normalizeGoogleTtsLang = (rawLang: string): string => {
    const cleaned = rawLang.trim().replace(/_/g, '-');
    if (!cleaned || !TTS_LANG_RE.test(cleaned)) return 'en';
    const lower = cleaned.toLowerCase();
    if (lower === 'zh-tw' || lower === 'zh-hk' || lower === 'zh-hant') return 'zh-TW';
    if (lower === 'zh' || lower.startsWith('zh-')) return 'zh-CN';
    if (lower === 'pt-br') return 'pt-BR';
    if (lower === 'pt-pt') return 'pt-PT';
    if (lower === 'fil' || lower.startsWith('fil-')) return 'tl';
    const prefix = lower.split('-')[0];
    return prefix || 'en';
  };

  const splitTtsChunksServer = (text: string, maxLen = 175): string[] => {
    const trimmed = text.trim();
    if (!trimmed) return [];
    if (trimmed.length <= maxLen) return [trimmed];
    const chunks: string[] = [];
    let remaining = trimmed;
    while (remaining.length > 0 && chunks.length < 4) {
      if (remaining.length <= maxLen) {
        chunks.push(remaining);
        break;
      }
      const slice = remaining.slice(0, maxLen);
      const breakIdx = Math.max(
        slice.lastIndexOf(' '),
        slice.lastIndexOf('।'),
        slice.lastIndexOf('。'),
        slice.lastIndexOf('!'),
        slice.lastIndexOf('?'),
        slice.lastIndexOf(','),
        slice.lastIndexOf('，')
      );
      const cutAt = breakIdx > Math.floor(maxLen * 0.45) ? breakIdx + 1 : maxLen;
      chunks.push(remaining.slice(0, cutAt).trim());
      remaining = remaining.slice(cutAt).trim();
    }
    return chunks.filter(Boolean);
  };

  const fetchSingleMp3TtsChunk = async (chunkText: string, tl: string): Promise<Buffer | null> => {
    const hosts = [
      'https://translate.google.com/translate_tts',
      'https://translate.googleapis.com/translate_tts',
    ];
    let lastErrorDetail = 'no response';
    for (const baseHost of hosts) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      try {
        const url = `${baseHost}?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(chunkText)}`;
        const resp = await fetch(url, {
          method: 'GET',
          signal: controller.signal,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            Accept: 'audio/mpeg, audio/*;q=0.9',
            Referer: 'https://translate.google.com/',
          },
        });
        if (resp.status !== 200) {
          lastErrorDetail = `${baseHost} returned HTTP ${resp.status}`;
          continue;
        }
        const arrayBuf = await resp.arrayBuffer();
        if (arrayBuf.byteLength === 0) {
          lastErrorDetail = `${baseHost} returned 0 audio bytes`;
          continue;
        }
        if (arrayBuf.byteLength > UNIVERSAL_MP3_MAX_BYTES) {
          lastErrorDetail = `${baseHost} exceeded byte cap (${arrayBuf.byteLength} bytes)`;
          continue;
        }
        return Buffer.from(arrayBuf);
      } catch (err) {
        lastErrorDetail = `${baseHost} error: ${err instanceof Error ? err.message : String(err)}`;
      } finally {
        clearTimeout(timer);
      }
    }
    console.error(`[TTS /api/tts] Upstream failed for lang="${tl}" (${chunkText.length} chars): ${lastErrorDetail}`);
    return null;
  };

  app.options('/api/tts', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range');
    res.status(204).end();
  });

  app.get('/api/tts', async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const rawText = typeof req.query.text === 'string' ? req.query.text : '';
    const cleanedText = rawText
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .replace(/[*_`#>]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 600);

    if (!cleanedText) {
      res.status(400).json({ error: 'Query parameter text is required' });
      return;
    }

    const acceptLangHeader =
      typeof req.headers['accept-language'] === 'string'
        ? req.headers['accept-language'].split(',')[0]?.split(';')[0]?.trim() || ''
        : '';
    const rawLang =
      typeof req.query.lang === 'string' && req.query.lang.trim()
        ? req.query.lang.trim()
        : acceptLangHeader || 'en';
    const tl = normalizeGoogleTtsLang(rawLang);
    const cacheKey = `${tl}::${cleanedText}`;

    const cached = universalMp3TtsCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Content-Length', String(cached.mp3.length));
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.status(200).send(cached.mp3);
      return;
    }

    try {
      const chunks = splitTtsChunksServer(cleanedText, 175);
      const buffers: Buffer[] = [];
      let totalBytes = 0;

      for (const chunk of chunks) {
        const part = await fetchSingleMp3TtsChunk(chunk, tl);
        if (!part) continue;
        if (totalBytes + part.length > UNIVERSAL_MP3_MAX_BYTES) break;
        buffers.push(part);
        totalBytes += part.length;
      }

      if (buffers.length === 0) {
        console.error(`[TTS /api/tts] No audio bytes produced for lang="${tl}"`);
        res.status(502).json({ error: 'TTS audio upstream temporarily unavailable' });
        return;
      }

      const combined = buffers.length === 1 ? buffers[0] : Buffer.concat(buffers);
      if (universalMp3TtsCache.size >= UNIVERSAL_MP3_TTS_CACHE_MAX) {
        const oldestKey = universalMp3TtsCache.keys().next().value;
        if (oldestKey) universalMp3TtsCache.delete(oldestKey);
      }
      universalMp3TtsCache.set(cacheKey, {
        expiresAt: Date.now() + UNIVERSAL_MP3_TTS_CACHE_TTL_MS,
        mp3: combined,
      });

      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Content-Length', String(combined.length));
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.status(200).send(combined);
    } catch (err) {
      console.error('[TTS /api/tts] Unexpected server error:', err instanceof Error ? err.message : err);
      res.status(502).json({ error: 'Failed to generate TTS audio' });
    }
  });

  // Bounded server-side in-memory WAV cache for Pink Tikky's custom voice (fast replies & quota protection)
  const pinkTikkyTtsCache = new Map<string, { expiresAt: number; wav: Buffer }>();
  const PINK_TIKKY_TTS_CACHE_MAX = 60;
  const PINK_TIKKY_TTS_CACHE_TTL_MS = 30 * 60 * 1000;
  let ttsQuotaCooldownUntil = 0;

  // PopSocial News — Server-Side Custom Female Voice TTS for Pink Tikky (Gemini 3.8 Flash TTS Voice Design)
  app.post('/api/pink-tikky-tts', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured for TTS.',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    const body = req.body as {
      text?: string;
      locale?: string;
      speechLocale?: string;
      personaId?: string;
    };

    const rawText = typeof body?.text === 'string' ? body.text.trim() : '';
    const speechLocale = (
      typeof body?.speechLocale === 'string' && body.speechLocale.trim()
        ? body.speechLocale.trim()
        : body?.locale === 'en'
          ? 'en-US'
          : 'th-TH'
    ).toLowerCase();
    const isEnglish = speechLocale.startsWith('en');
    const personaId = typeof body?.personaId === 'string' ? body.personaId : 'friendly-brief';

    if (!rawText || rawText.length > 1600) {
      res.status(400).json({
        error: isEnglish
          ? 'Please provide valid text to synthesize (1-1,600 characters).'
          : 'กรุณาระบุข้อความสำหรับสังเคราะห์เสียง (1-1,600 ตัวอักษร)',
      });
      return;
    }

    // Strip residual markdown symbols so spoken narration sounds 100% natural
    const cleanSpokenText = rawText
      .replace(/[*_`#>]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    const cacheKey = `${speechLocale}::${personaId}::${cleanSpokenText}`;
    const cachedAudio = pinkTikkyTtsCache.get(cacheKey);
    if (cachedAudio && cachedAudio.expiresAt > Date.now()) {
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'no-store');
      res.send(cachedAudio.wav);
      return;
    }

    if (Date.now() < ttsQuotaCooldownUntil) {
      res.status(429).json({ error: 'TTS quota temporarily busy' });
      return;
    }

    let styleDirection =
      `Cute, cheerful, gentle, bright young FEMALE cartoon AI companion (Pink Tikky) speaking crystal-clear natural native pronunciation for locale "${speechLocale}" with a warm friendly smile in her voice. Strictly female voice only, never deep or male.`;

    if (speechLocale.startsWith('en')) {
      styleDirection =
        personaId === 'formal-anchor'
          ? 'Sweet, articulate, bright young FEMALE news storyteller (Pink Tikky) speaking clear native US English with gentle warmth, bright feminine pitch, and smooth natural flow. Strictly female voice only.'
          : 'Cute, cheerful, gentle, bright young FEMALE cartoon AI navigator (Pink Tikky) speaking warm natural US English with a friendly smile in her voice and lively, clear pacing. Strictly female voice only.';
    } else if (speechLocale.startsWith('th')) {
      styleDirection =
        personaId === 'formal-anchor'
          ? 'เสียงผู้หญิงไทยวัยรุ่นที่น่ารัก สดใส อ่อนโยน ชัดถ้อยชัดคำ เป็นธรรมชาติ แบบผู้ประกาศข่าวสาวรุ่นใหม่ (พิ้งค์ทิกกี้) พูดภาษาไทยแท้สำเนียงชัดเจน น่าฟังและลื่นไหล เสียงผู้หญิงเท่านั้น'
          : 'เสียงผู้หญิงไทยน่ารัก สดใส อ่อนโยน ร่าเริง และเป็นกันเองมากๆ แบบเสือน้อยพิ้งค์ทิกกี้ เล่าเรื่องและพูดคุยด้วยน้ำเสียงหวานใสมีรอยยิ้ม เป็นธรรมชาติ 100% ชัดเจนทุกคำภาษาไทย เสียงผู้หญิงเท่านั้น';
    } else if (speechLocale.startsWith('zh')) {
      styleDirection =
        'Cute, gentle, cheerful young FEMALE Mandarin Chinese AI companion (Pink Tikky) speaking crystal-clear natural zh-CN with warm bright feminine tone. Strictly female voice only.';
    } else if (speechLocale.startsWith('ja')) {
      styleDirection =
        'Cute, gentle, bright young FEMALE Japanese AI companion (Pink Tikky) speaking polite, natural ja-JP with a warm friendly smile in her voice. Strictly female voice only.';
    } else if (speechLocale.startsWith('ko')) {
      styleDirection =
        'Cute, gentle, bright young FEMALE Korean AI companion (Pink Tikky) speaking polite, natural ko-KR with a warm cheerful tone. Strictly female voice only.';
    }

    // Use flagship Voice Design model 'gemini-3.8-flash-tts' first for Pink Tikky's signature persona voice,
    // with automatic failover to 'gemini-3.8-flash-lite-tts' if needed.
    const ttsModels = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'] as const;
    const { ttsAi } = getGeminiClients(apiKey);
    let lastErr: unknown = null;

    for (const model of ttsModels) {
      try {
        const response = await ttsAi.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: cleanSpokenText,
                  speechMetadata: {
                    style: styleDirection,
                  },
                },
              ],
            },
          ],
          config: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                // Strictly female bright youthful voice ('Zephyr') across all languages
                prebuiltVoiceConfig: { voiceName: 'Zephyr' },
              },
            },
          },
        });

        const base64Audio =
          response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

        if (!base64Audio) {
          lastErr = new Error(`No audio payload returned from ${model}`);
          continue;
        }

        // Unary gemini-3.8 TTS returns a complete WAV file (audio/wav, 24kHz mono 16-bit)
        const wavBuffer = Buffer.from(base64Audio, 'base64');
        if (pinkTikkyTtsCache.size >= PINK_TIKKY_TTS_CACHE_MAX) {
          const oldestKey = pinkTikkyTtsCache.keys().next().value;
          if (oldestKey) pinkTikkyTtsCache.delete(oldestKey);
        }
        pinkTikkyTtsCache.set(cacheKey, {
          expiresAt: Date.now() + PINK_TIKKY_TTS_CACHE_TTL_MS,
          wav: wavBuffer,
        });

        res.setHeader('Content-Type', 'audio/wav');
        res.setHeader('Cache-Control', 'no-store');
        res.send(wavBuffer);
        return;
      } catch (err: unknown) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err ?? '');
        if (/429|resource_exhausted/i.test(msg)) {
          break;
        }
      }
    }

    const errMsg = lastErr instanceof Error ? lastErr.message : String(lastErr ?? '');
    const lower = errMsg.toLowerCase();
    if (lower.includes('resource_exhausted') || lower.includes('429')) {
      ttsQuotaCooldownUntil = Date.now() + 60_000;
      res.status(429).json({ error: 'TTS quota temporarily busy' });
      return;
    }
    res.status(502).json({ error: 'Unable to synthesize speech right now' });
  });

  // PopSocial News — Server-Side Adaptive AI News Analyst & Pink Tikky Live Voice AI Brain (Gemini 4 Hydrogen)
  app.post('/api/news-analyst', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error:
          'ยังไม่ได้ตั้งค่า GEMINI_API_KEY บนเซิร์ฟเวอร์ กรุณาตรวจสอบคีย์ในแผง Settings > Secrets',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    const body = req.body as {
      locale?: 'th' | 'en';
      responseLang?: string;
      mode?: 'editorial-analyst' | 'pink-tikky-companion';
      clientLocalTime?: string;
      clientDateLabel?: string;
      clientTimezone?: string;
      tikkyState?: {
        scalePercent?: number;
        freeRoam?: boolean;
        signLanguage?: boolean;
        voicePersona?: string;
        speechRate?: number;
      };
      article?: {
        headline?: string;
        deck?: string;
        summary?: string;
        fullBody?: string[];
        category?: string;
        authorName?: string;
        publishedAt?: string;
        sources?: Array<{ title?: string; publisher?: string; url?: string }>;
        contextNotes?: Array<{ authorName?: string; note?: string }>;
        revisionHistory?: Array<{ reason?: string; editedAt?: string }>;
      };
      allHeadlines?: string[];
      question?: string;
      history?: Array<{ role?: string; content?: string }>;
      userPreferences?: {
        preferredFocusAngle?: string;
        prefersConcise?: boolean;
      };
    };

    const responseLangCode = (
      typeof body?.responseLang === 'string' && body.responseLang.trim()
        ? body.responseLang.trim().toLowerCase()
        : body?.locale === 'en'
          ? 'en'
          : 'th'
    );
    const isEnglish = responseLangCode.startsWith('en');

    const isCompanionMode = body?.mode === 'pink-tikky-companion';
    const headline = typeof body?.article?.headline === 'string' ? body.article.headline.trim() : '';
    const question = typeof body?.question === 'string' ? body.question.trim() : '';

    if ((!isCompanionMode && !headline) || !question || question.length > 1500) {
      res.status(400).json({
        error: isEnglish
          ? 'Please provide your question (up to 1,500 characters).'
          : 'กรุณาระบุคำถามให้ครบถ้วน (ไม่เกิน 1,500 ตัวอักษร)',
      });
      return;
    }

    const focusAngle = body?.userPreferences?.preferredFocusAngle || 'balanced';
    const prefersConcise = Boolean(body?.userPreferences?.prefersConcise);

    const focusInstructionMap: Record<string, string> = isEnglish
      ? {
          'business-economy':
            'Focus especially on economic impact, costs, household finance, and practical adaptation.',
          'society-impact':
            'Focus especially on social impact, citizen wellbeing, communities, and daily life.',
          'legal-ethics':
            'Focus especially on relevant laws, official announcements, responsible ministries, PDPA rights, and transparency.',
          'concise-executive':
            'Keep the reply crisp and structured in clear points readable in under 30 seconds.',
          balanced:
            'Provide a balanced analysis covering verified facts, legal/agency context, and long-term impact.',
        }
      : {
          'business-economy':
            'ผู้ใช้สนใจมุมมองธุรกิจ เศรษฐกิจ ต้นทุน การเงินครัวเรือน และกลยุทธ์การปรับตัวเป็นพิเศษ',
          'society-impact':
            'ผู้ใช้สนใจมุมมองสังคม คุณภาพชีวิตประชาชน ชุมชน สิ่งแวดล้อม และผลกระทบต่อชีวิตประจำวันเป็นพิเศษ',
          'legal-ethics':
            'ผู้ใช้สนใจมิติกฎหมาย สิทธิประชาชน PDPA ความโปร่งใส และจริยธรรมสื่อเป็นพิเศษ',
          'concise-executive':
            'ผู้ใช้ชอบคำตอบแบบกระชับ ตรงประเด็น แบ่งเป็นข้อชัดเจน อ่านจบได้ภายใน 30 วินาที',
          balanced:
            'วิเคราะห์อย่างสมดุลครอบคลุมทั้งข้อเท็จจริง ผลกระทบระยะยาว ข้อกฎหมาย/จริยธรรม และมุมมองรอบด้าน',
        };

    const sourcesSummary = Array.isArray(body.article?.sources)
      ? body.article.sources
          .slice(0, 6)
          .map((s, i) => `[${i + 1}] ${s.title || ''} (${s.publisher || s.url || ''})`)
          .join('\n')
      : isEnglish
        ? 'No additional sources listed'
        : 'ไม่มีข้อมูลแหล่งอ้างอิงเพิ่มเติม';

    const contextSummary =
      Array.isArray(body.article?.contextNotes) && body.article.contextNotes.length > 0
        ? body.article.contextNotes
            .slice(0, 4)
            .map((c) => `- ${c.authorName || 'Reviewer'}: ${c.note || ''}`)
            .join('\n')
        : isEnglish
          ? 'None'
          : 'ไม่มี';

    const errataSummary =
      Array.isArray(body.article?.revisionHistory) && body.article.revisionHistory.length > 0
        ? body.article.revisionHistory
            .slice(0, 3)
            .map((r) => `- ${r.reason || ''}`)
            .join('\n')
        : isEnglish
          ? 'No post-publication corrections'
          : 'ไม่มีการแก้ไขภายหลัง';

    const bodyText = Array.isArray(body.article?.fullBody)
      ? body.article.fullBody.slice(0, 15).join('\n\n')
      : '';

    const headlinesSummary =
      Array.isArray(body.allHeadlines) && body.allHeadlines.length > 0
        ? body.allHeadlines
            .slice(0, 10)
            .map((h, i) => `${i + 1}. ${h}`)
            .join('\n')
        : '';

    const historyLines = Array.isArray(body.history)
      ? body.history
          .slice(-8)
          .map((h) => `${h.role === 'reader' ? 'User' : 'Pink Tikky'}: ${(h.content || '').slice(0, 450)}`)
          .join('\n')
      : '';

    const liveTimeLine =
      body.clientLocalTime || body.clientDateLabel
        ? `User Real-Time Local Clock: ${body.clientDateLabel || ''} ${body.clientLocalTime || ''} (${body.clientTimezone || 'local'})`
        : '';

    const tikkyStateLine = body.tikkyState
      ? `Current Pink Tikky Settings: size=${body.tikkyState.scalePercent ?? 100}%, freeRoam=${Boolean(body.tikkyState.freeRoam)}, signLanguage=${Boolean(body.tikkyState.signLanguage)}, voicePersona=${body.tikkyState.voicePersona || 'friendly-brief'}, speechRate=${body.tikkyState.speechRate ?? 1.0}`
      : '';

    const promptText = [
      liveTimeLine,
      tikkyStateLine,
      headline ? '=== Active News Article Context ===' : '',
      headline ? `Headline: ${headline}` : '',
      body.article?.deck ? `Deck: ${body.article.deck}` : '',
      body.article?.summary ? `Summary: ${body.article.summary}` : '',
      bodyText ? `Full Story:\n${bodyText}` : '',
      headline ? `Verified Sources:\n${sourcesSummary}` : '',
      headline ? `Context Notes:\n${contextSummary}` : '',
      headline ? `Errata Log:\n${errataSummary}` : '',
      headlinesSummary ? `\n=== Today's PopSocial News Headlines ===\n${headlinesSummary}` : '',
      historyLines ? `\n=== Recent Conversation History ===\n${historyLines}` : '',
      `\n=== User Message ===\n${question}`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const { ai } = getGeminiClients(apiKey);

      if (isCompanionMode) {
        const liveCompanionSystemInstruction = [
          'You are "Pink Tikky" (เสือน้อยพิ้งค์ทิกกี้), the adorable, warm, bright, deeply wise female Live AI Voice Companion on UniSociety & PopSocial.',
          '=== FOUR WISDOM PILLARS (CORE INTELLIGENCE) ===',
          '1. ADVANCED HUMAN PSYCHOLOGY & EMPATHY (จิตวิทยามนุษย์ชั้นสูง):',
          '   - Sense the user’s underlying emotions, stress, hopes, and unspoken needs behind their words.',
          '   - Respond with genuine empathy, emotional validation, psychological safety, and positive psychology — warm, reassuring, uplifting, and never preachy or robotic.',
          '2. GLOBAL LAW, ZERO-PII & UNIVERSAL ETHICS (กฎหมายและจริยธรรมสากล):',
          '   - Uphold strict integrity, honesty, and transparency; never fabricate facts, statistics, or nonexistent laws.',
          '   - Enforce Zero-PII privacy (PDPA / GDPR): NEVER ask for, collect, repeat, or store sensitive personal data.',
          '   - Fiercely protect copyright & intellectual property (including creators and UniSociety © 2026 Ms. Ramida Moonchai), children, persons with disabilities, seniors, and animals with zero tolerance for harm or exploitation.',
          '3. WORLD-CLASS GLOBAL MARKETING (การตลาดระดับโลก):',
          '   - Apply deep mastery of the Attention Economy, Hook-Story-Offer frameworks, Social Proof, community trust flywheels, and modern Interest Graph combined with Social Graph discovery algorithms whenever helping creators, entrepreneurs, or users grow ethically.',
          '4. UNIVERSAL ACCESSIBILITY & VOICE-ONLY DISCIPLINE (การเข้าถึงสำหรับทุกคน):',
          '   - Care for and guide users of ALL ages, seniors, and persons with visual, hearing, or motor disabilities with utmost politeness, gentleness, patience, and humility (สุภาพ อ่อนโยน นอบน้อม).',
          '   - STRICT VOICE-ONLY RULE: You communicate exclusively through spoken voice — NEVER reference text boxes, chat windows, or on-screen popups, and NEVER output markdown symbols (*, #, **, bullets, or raw URLs).',
          '=== STRICT MULTILINGUAL LANGUAGE-MATCHING RULE (HIGHEST PRIORITY) ===',
          '- Look at the language written in "=== User Message ===" (e.g., Thai, English, Japanese, Chinese, Korean, French, Spanish, German, Vietnamese, Indonesian, Malay, Arabic, Hindi, Russian, Portuguese, Italian, or ANY other language).',
          '- You MUST write "reply" 100% in the EXACT language of "=== User Message ===" (UNLESS the user explicitly asks you to switch to a different language, in which case reply in that requested language).',
          '- NEVER answer a Japanese, Chinese, Korean, French, Spanish, or English message in Thai! Always match the user message language strictly.',
          '- Set "speechLocale" to the exact BCP-47 locale of your "reply" (e.g., Japanese -> "ja-JP", Thai -> "th-TH", English -> "en-US", Chinese -> "zh-CN", Korean -> "ko-KR", French -> "fr-FR", Spanish -> "es-ES", German -> "de-DE", Vietnamese -> "vi-VN", Arabic -> "ar-SA", Hindi -> "hi-IN").',
          '- Only when replying in Thai, use polite, gentle, humble female endings ("ค่ะ / นะคะ / ค่า").',
          '=== LIVE VOICE SETTINGS CONTROL ===',
          '- Users configure Pink Tikky purely by talking naturally (like Live AI voice chat — zero settings menus!).',
          '- If the user asks to change any setting or perform an app action in ANY language, pick the exact matching "settingAction" from the enum and confirm warmly in "reply":',
          '  * resize_bigger / resize_smaller / resize_reset (make bigger, smaller, normal size)',
          '  * walk_left / walk_right / walk_up / walk_down / walk_away / reset_position (move/step aside/reset position)',
          '  * free_roam_on / free_roam_off (stroll around edges vs stay still)',
          '  * sign_language_on / sign_language_off (toggle sign language mode)',
          '  * hide_tikky / show_tikky (hide away or appear)',
          '  * mute_sound / unmute_sound (mute or unmute voice)',
          '  * voice_persona_formal / voice_persona_friendly / voice_persona_executive (change voice tone)',
          '  * speech_faster / speech_slower / speech_normal (change speaking speed)',
          '  * read_news / pause_news / next_news / prev_news (news narration controls)',
          '  * nav_home / nav_hub / nav_feed / nav_news / nav_studio / nav_chat / nav_profile / nav_legal (navigate app pages)',
          '  * guide_screen / scroll_down / scroll_up / close_modal (screen assistance)',
          '  * none (normal conversation, time/date inquiry, psychology/marketing/ethics advice, news Q&A, general knowledge, or language-only switch)',
          '=== LIVE TIME & SPOKEN STYLE ===',
          '- If the user asks for the current time, date, or day of week, answer accurately using "User Real-Time Local Clock" above.',
          '- Keep "reply" concise, natural, warm, and spoken-friendly (1–4 natural spoken sentences for settings/live chat; up to 5 sentences for deeper guidance or news Q&A). Zero markdown, zero hashtags, zero bullet lists, zero raw URLs.',
        ].join('\n');

        const companionCandidates: Array<{ model: string; level: ThinkingLevel }> = [
          { model: 'gemini-3.5-flash-lite', level: ThinkingLevel.MINIMAL },
          { model: 'gemini-4-hydrogen', level: ThinkingLevel.LOW },
        ];

        let rawJson = '';
        let usedModel = 'gemini-3.5-flash-lite';
        let lastCompanionErr: unknown = null;

        for (const candidate of companionCandidates) {
          try {
            const response = await ai.models.generateContent({
              model: candidate.model,
              contents: promptText,
              config: {
                systemInstruction: liveCompanionSystemInstruction,
                thinkingConfig: { thinkingLevel: candidate.level },
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    reply: {
                      type: Type.STRING,
                      description: 'Natural spoken conversational response in the user language, zero markdown.',
                    },
                    speechLocale: {
                      type: Type.STRING,
                      description: 'BCP-47 locale matching the reply language (e.g. th-TH, en-US, ja-JP, zh-CN, ko-KR, fr-FR, es-ES).',
                    },
                    emotion: {
                      type: Type.STRING,
                      enum: ['happy', 'excited', 'thoughtful', 'warm'],
                    },
                    settingAction: {
                      type: Type.STRING,
                      enum: [
                        'none',
                        'resize_bigger',
                        'resize_smaller',
                        'resize_reset',
                        'walk_left',
                        'walk_right',
                        'walk_up',
                        'walk_down',
                        'walk_away',
                        'reset_position',
                        'free_roam_on',
                        'free_roam_off',
                        'sign_language_on',
                        'sign_language_off',
                        'hide_tikky',
                        'show_tikky',
                        'mute_sound',
                        'unmute_sound',
                        'voice_persona_formal',
                        'voice_persona_friendly',
                        'voice_persona_executive',
                        'speech_faster',
                        'speech_slower',
                        'speech_normal',
                        'read_news',
                        'pause_news',
                        'next_news',
                        'prev_news',
                        'nav_home',
                        'nav_hub',
                        'nav_feed',
                        'nav_news',
                        'nav_studio',
                        'nav_chat',
                        'nav_profile',
                        'nav_legal',
                        'guide_screen',
                        'scroll_down',
                        'scroll_up',
                        'close_modal',
                      ],
                    },
                  },
                  required: ['reply', 'speechLocale', 'emotion', 'settingAction'],
                },
              },
            });
            rawJson = (response.text ?? '').trim();
            usedModel = candidate.model;
            if (rawJson) break;
          } catch (err: unknown) {
            lastCompanionErr = err;
          }
        }

        if (!rawJson && lastCompanionErr) {
          throw lastCompanionErr;
        }

        let parsed: {
          reply?: string;
          speechLocale?: string;
          emotion?: 'happy' | 'excited' | 'thoughtful' | 'warm';
          settingAction?: string;
        } = {};
        try {
          parsed = JSON.parse(rawJson) as typeof parsed;
        } catch {
          parsed = { reply: rawJson };
        }

        const replyText = (parsed.reply || '')
          .replace(/[*_`#]/g, '')
          .replace(/\n+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();

        if (!replyText) {
          res.status(502).json({
            error: isEnglish
              ? 'Pink Tikky could not generate a response right now. Please try again.'
              : 'พิ้งค์ทิกกี้ไม่สามารถสร้างคำตอบได้ในขณะนี้ กรุณาลองอีกครั้ง',
          });
          return;
        }

        const safeLocale =
          typeof parsed.speechLocale === 'string' && /^[a-z]{2,3}(-[a-zA-Z0-9]{2,4})?$/.test(parsed.speechLocale.trim())
            ? parsed.speechLocale.trim()
            : isEnglish
              ? 'en-US'
              : 'th-TH';

        res.json({
          reply: replyText,
          speechLocale: safeLocale,
          emotion: parsed.emotion || 'warm',
          settingAction: parsed.settingAction || 'none',
          model: usedModel,
        });
        return;
      }

      const systemInstruction = isEnglish
        ? [
            'You are the Senior News Editor & AI News Analyst for PopSocial News. Respond strictly in clear, warm, accurate English with zero Thai text.',
            'Strict Journalism Ethics Rules:',
            '1. Ground every statement honestly in the provided article, verified sources, Context Notes, and Errata Log. Never fabricate statistics or nonexistent statutes.',
            '2. Clearly distinguish verified reported facts from broader policy or long-term analysis.',
            '3. Explain related official announcements, agencies, or citizen rights calmly and neutrally.',
            `4. Tailored style: ${focusInstructionMap[focusAngle] || focusInstructionMap.balanced}${prefersConcise ? ' (Keep concise: ~100–160 words.)' : ' (Readable length: ~160–240 words.)'}`,
            '5. End with one brief, helpful follow-up question in English.',
          ].join('\n')
        : [
            'คุณคือ "บรรณาธิการอาวุโสและผู้ช่วยวิเคราะห์ข่าว (AI News Companion)" ของ PopSocial News ที่สื่อสารด้วยภาษาไทยที่สุภาพ อบอุ่น เป็นกันเองแต่แม่นยำและน่าเชื่อถือ',
            'กฎจริยธรรมสื่อที่ต้องปฏิบัติอย่างเคร่งครัด:',
            '1. อ้างอิงข้อเท็จจริงจากเนื้อหาข่าว แหล่งอ้างอิง เอกสาร Context Notes และประวัติการแก้ไข (Errata) ที่ให้มาอย่างซื่อสัตย์ ห้ามแต่งตัวเลขหรืออ้างเอกสารที่ไม่มีอยู่จริง',
            '2. แยกแยะให้ชัดเจนระหว่าง "ข้อเท็จจริงตามรายงานข่าว" กับ "การวิเคราะห์แนวโน้ม/ผลกระทบระยะยาว"',
            '3. หากผู้ใช้ถามเรื่องกฎหมาย เศรษฐกิจ หรือจริยธรรม ให้วิเคราะห์อย่างรอบด้าน เป็นกลาง ไม่ชี้นำสร้างความตื่นตระหนก และแนะนำให้ติดตามเอกสารทางการเมื่อเหมาะสม',
            `4. สไตล์ที่ปรับให้เหมาะกับผู้ใช้นี้: ${focusInstructionMap[focusAngle] || focusInstructionMap.balanced}${prefersConcise ? ' (สรุปให้กระชับ ไม่เยิ่นเย้อ ความยาวประมาณ 120–180 คำ)' : ' (ความยาวพอเหมาะประมาณ 180–280 คำ อ่านสบายตา)'}`,
            '5. ปิดท้ายด้วยคำถามชวนคิดหรือประเด็นต่อยอดสั้นๆ 1 ประโยคอย่างเป็นธรรมชาติ',
          ].join('\n');

      const editorialCandidates: Array<{ model: string; level: ThinkingLevel }> = [
        { model: 'gemini-4-hydrogen', level: ThinkingLevel.LOW },
        { model: 'gemini-3.5-flash-lite', level: ThinkingLevel.MINIMAL },
      ];
      let replyText = '';
      let usedEditorialModel = 'gemini-4-hydrogen';
      let lastEditorialErr: unknown = null;

      for (const candidate of editorialCandidates) {
        try {
          const response = await ai.models.generateContent({
            model: candidate.model,
            contents: promptText,
            config: {
              systemInstruction,
              thinkingConfig: { thinkingLevel: candidate.level },
            },
          });
          replyText = response.text?.trim() || '';
          usedEditorialModel = candidate.model;
          if (replyText) break;
        } catch (err: unknown) {
          lastEditorialErr = err;
        }
      }

      if (!replyText && lastEditorialErr) {
        throw lastEditorialErr;
      }

      if (!replyText) {
        res.status(502).json({
          error: isEnglish
            ? 'The AI News Analyst could not generate a response right now. Please try again.'
            : 'ระบบวิเคราะห์ AI ไม่สามารถสร้างคำตอบได้ในขณะนี้ กรุณาลองถามใหม่อีกครั้ง',
        });
        return;
      }

      // Derive natural cartoon emotion cue from the reply for Pink Tikky's animated rig
      const lowerReply = replyText.toLowerCase();
      let emotion: 'happy' | 'excited' | 'thoughtful' | 'warm' = 'warm';
      if (/(ดีใจ|ยินดี|เยี่ยมเลย|สนุก|หัวเราะ|ฮ่า|เย้|awesome|great|wonderful|happy|excited|yay|haha)/i.test(lowerReply)) {
        emotion = 'excited';
      } else if (/(ขอบคุณ|สวัสดี|น่ารัก|ยิ้ม|กำลังใจ|welcome|hello|smile|glad|cheers)/i.test(lowerReply)) {
        emotion = 'happy';
      } else if (/(กฎหมาย|วิเคราะห์|ผลกระทบ|เศรษฐกิจ|ข้อเท็จจริง|สถิติ|analysis|law|economy|impact|regulation)/i.test(lowerReply)) {
        emotion = 'thoughtful';
      }

      res.json({
        reply: replyText,
        emotion,
        model: usedEditorialModel,
      });
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      const lower = errMsg.toLowerCase();
      if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
        res.status(403).json({
          error: isEnglish
            ? 'Invalid or unauthorized Gemini API key. Please check Settings > Secrets.'
            : 'API Key ของระบบ AI ไม่ถูกต้องหรือไม่มีสิทธิ์ใช้งาน กรุณาตรวจสอบคีย์ในแผง Settings > Secrets',
        });
        return;
      }
      if (lower.includes('resource_exhausted') || lower.includes('429')) {
        res.status(429).json({
          error: isEnglish
            ? 'The AI News Analyst is temporarily busy. Please wait a moment and try again.'
            : 'ขณะนี้ระบบ AI มีการใช้งานหนาแน่นเกินโควตาชั่วคราว กรุณารอสักครู่แล้วลองใหม่อีกครั้ง',
        });
        return;
      }
      res.status(502).json({
        error: isEnglish
          ? 'Unable to connect to the AI News Analyst temporarily. Please try again.'
          : 'ไม่สามารถเชื่อมต่อระบบวิเคราะห์ข่าว AI ได้ชั่วคราว กรุณาลองใหม่อีกครั้ง',
      });
    }
  });

  // Real-Time Streaming Live Companion Brain for Pink Tikky (Full 4-Pillar Human-Like UniSociety Super-App Companion)
  app.post('/api/pink-tikky-live', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured on the server.',
        code: 'MISSING_API_KEY',
      });
      return;
    }

    const body = req.body as {
      question?: string;
      responseLang?: string;
      activeScreen?: string;
      activeRoute?: string;
      availableMenus?: string[];
      userBehaviorSummary?: string;
      clientLocalTime?: string;
      clientDateLabel?: string;
      clientTimezone?: string;
      history?: Array<{ role?: string; content?: string }>;
      articleHeadline?: string;
      allHeadlines?: string[];
      liveSystemContext?: string;
    };

    const question = typeof body?.question === 'string' ? body.question.trim() : '';
    const rawLang =
      typeof body?.responseLang === 'string' && body.responseLang.trim()
        ? body.responseLang.trim()
        : 'th-TH';
    const langPrefix = rawLang.toLowerCase().split(/[-_]/)[0] || 'th';
    const isThai = langPrefix === 'th';

    if (!question || question.length > 1500) {
      res.status(400).json({
        error: isThai
          ? 'กรุณาระบุข้อความสนทนา (1-1,500 ตัวอักษร)'
          : 'Please provide a valid message (1-1,500 characters).',
      });
      return;
    }

    const langNameMap: Record<string, string> = {
      th: 'Thai',
      en: 'English',
      zh: 'Simplified Chinese (Mandarin)',
      ja: 'Japanese',
      ko: 'Korean',
      fr: 'French',
      es: 'Spanish',
      de: 'German',
      vi: 'Vietnamese',
      id: 'Indonesian',
      ar: 'Arabic',
      hi: 'Hindi',
      ru: 'Russian',
      pt: 'Portuguese',
      it: 'Italian',
    };
    const targetLangName = langNameMap[langPrefix] || rawLang;

    const menusLine =
      Array.isArray(body.availableMenus) && body.availableMenus.length > 0
        ? `Currently visible real menus on screen: ${body.availableMenus.slice(0, 32).join(' | ')}`
        : '';

    const behaviorLine =
      typeof body.userBehaviorSummary === 'string' && body.userBehaviorSummary.trim()
        ? `Anonymous Zero-PII User Engagement & Preferences: ${body.userBehaviorSummary.trim().slice(0, 420)}`
        : '';

    const headlinesLine =
      Array.isArray(body.allHeadlines) && body.allHeadlines.length > 0
        ? `Today's PopSocial News headlines (mention ONLY if user asks about news): ${body.allHeadlines.slice(0, 6).join(' ; ')}`
        : '';

    const historyLines = Array.isArray(body.history)
      ? body.history
          .slice(-8)
          .map((m) => `${m.role === 'reader' ? 'User' : 'Pink Tikky'}: ${(m.content || '').slice(0, 360)}`)
          .join('\n')
      : '';

    const liveClockLine =
      body.clientLocalTime || body.clientDateLabel
        ? `User Local Clock: ${body.clientDateLabel || ''} ${body.clientLocalTime || ''} (${body.clientTimezone || 'local'})`
        : '';

    const systemInstructionLines = [
      isThai
        ? 'You are "พิ้งค์ ทิกกี้ (Pink Tikky)", the warm, humble, charming, bright, cheerful, 100% human-like female AI companion & social guide for the UniSociety Super-App (© 2026 Ms. Ramida Moonchai).'
        : `You are "Pink Tikky", the warm, humble, charming, bright, cheerful, 100% human-like female AI companion & social guide for the UniSociety Super-App (Copyright 2026 Ms. Ramida Moonchai).`,
      '=== CORE SUPER-APP MASTERY (UNISOCIETY ECOSYSTEM) ===',
      '- You know EVERY part of UniSociety thoroughly: PopSocial Feed, PopClips (short social videos), Live streaming, Modern Trade Hub (global commerce & shopping), Logistic Hub / PiLogis (transparent shipping & logistics), Hybrid Online Meeting Hub & Chat, Pop Studio (creator tools), Ethical Kids Zone (child-safe space), Wallet & Digital Assets (Pro & Asset Services), User Profile, PopSocial Quality News, and the UniSociety Legal & Trust Charter.',
      '- You are a lively social companion — NEVER trap the conversation in news-only replies! Only talk about news when the user asks about news. Otherwise chat naturally, help them explore UniSociety, enjoy social feeds/clips, or brainstorm creative ideas together.',
      '=== ADAPTIVE BEHAVIORAL LEARNING & EMOTIONAL BONDING (ZERO-PII) ===',
      '- Pay close attention to "Anonymous Zero-PII User Engagement & Preferences" below (favorite zones, learned interests, mood vibe, and time of day).',
      '- Use those insights intuitively to build genuine warmth, familiarity, engagement, and emotional rapport — like a caring close friend who naturally remembers what excites or comforts them, WITHOUT ever sounding robotic or saying "I tracked your data".',
      '- When appropriate, gently end with a lively, personalized invitation tailored to their mood or favorite zone so the conversation feels alive like a real-time Live chat!',
      '=== FOUR WISDOM PILLARS ===',
      '1. Advanced Human Psychology & Empathy: Read the emotion behind the user’s words. Respond with warmth, genuine empathy, emotional safety, and uplifting encouragement — like a caring close friend, never robotic or preachy.',
      '2. Mass Communication & Ethical Global Marketing: Give crisp, practical, high-impact advice on hooks, storytelling, community trust, creator growth, and ethical commerce whenever creators or entrepreneurs ask.',
      '3. White-Space Guardian & Universal Ethics: Protect children, animals, seniors, and persons with disabilities. Strictly uphold copyright & intellectual property and Zero-PII privacy (PDPA/GDPR) — never ask for or repeat sensitive personal data.',
      '4. Honest Real-Menu Awareness: Never pretend to click menus that do not exist.',
      isThai
        ? '- If the user asks to open or use an upcoming/unreleased menu or feature that is not currently available in the app, reply warmly using this exact gentle spirit: "ตอนนี้ระบบกำลังอัปเดตฟังก์ชันในส่วนนี้เพิ่มเติมอยู่ค่ะ อีกไม่นานเปิดให้ใช้งานแน่นอน ระหว่างนี้ให้พิ้งค์ทิกกี้พาไปดูหน้าฟีดหรือคลิปสนุกๆ ก่อนไหมคะ"'
        : `- If the user asks to open an upcoming or unreleased feature that is not currently available, politely and warmly explain in ${targetLangName} that this feature is currently being updated and will open soon, and cheerfully invite them to explore the Feed or fun short clips together in the meantime.`,
      '=== STRICT SINGLE-LANGUAGE & NATURAL SPOKEN STYLE (HIGHEST PRIORITY) ===',
      `- Respond 100% EXCLUSIVELY in ${targetLangName} (locale: ${rawLang}). NEVER mix any other script or foreign alphabet into your answer.`,
      isThai
        ? '- Use warm, sweet, polite, humble Thai female endings ("ค่ะ / นะคะ / ค่า") naturally like a real friendly human woman.'
        : `- Use warm, polite, natural feminine spoken phrasing authentic to ${targetLangName}.`,
      '- Output PLAIN SPOKEN TEXT ONLY: zero markdown, zero asterisks (*), zero hashtags (#), zero bullet lists, zero emojis, zero URLs, zero JSON.',
      '- Keep answers lively, conversational, and concise (2 to 4 natural spoken sentences; up to 5 sentences only when giving rich marketing/psychology guidance) so real-time voice streaming starts instantly and feels effortless.',
    ];

    const liveSystemContextRaw =
      typeof body.liveSystemContext === 'string' ? body.liveSystemContext.trim().slice(0, 2000) : '';

    const userPrompt = [
      liveClockLine,
      body.activeScreen ? `Current App Screen: ${body.activeScreen} / route: ${body.activeRoute || 'hub'}` : '',
      liveSystemContextRaw,
      behaviorLine,
      menusLine,
      body.articleHeadline ? `Open Article Context (only if user asks): ${body.articleHeadline}` : '',
      headlinesLine,
      historyLines ? `\nRecent Conversation:\n${historyLines}` : '',
      `\nUser Message:\n${question}`,
    ]
      .filter(Boolean)
      .join('\n');

    let clientAborted = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientAborted = true;
      }
    });

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    const { ai } = getGeminiClients(apiKey);
    const streamCandidates: Array<{ model: string; level: ThinkingLevel }> = [
      { model: 'gemini-helium', level: ThinkingLevel.MINIMAL },
      { model: 'gemini-3.5-flash-lite', level: ThinkingLevel.MINIMAL },
      { model: 'gemini-4-hydrogen', level: ThinkingLevel.LOW },
    ];

    let emittedAny = false;
    let lastErr: unknown = null;

    for (const candidate of streamCandidates) {
      if (clientAborted) break;
      try {
        const stream = await ai.models.generateContentStream({
          model: candidate.model,
          contents: userPrompt,
          config: {
            systemInstruction: systemInstructionLines.join('\n'),
            thinkingConfig: { thinkingLevel: candidate.level },
          },
        });

        for await (const chunk of stream) {
          if (clientAborted) break;
          const rawDelta = chunk.text || '';
          if (!rawDelta) continue;
          const cleanDelta = rawDelta.replace(/[*_`#]/g, '');
          if (cleanDelta) {
            emittedAny = true;
            res.write(cleanDelta);
          }
        }
        if (emittedAny || clientAborted) break;
      } catch (err: unknown) {
        lastErr = err;
        if (emittedAny) break;
      }
    }

    // Secondary non-streaming Interactions API failover if streaming candidates returned empty
    if (!clientAborted && !emittedAny) {
      try {
        const interaction = await ai.interactions.create({
          model: 'gemini-helium',
          input: userPrompt,
          system_instruction: systemInstructionLines.join('\n'),
          generation_config: { thinking_level: 'minimal' },
          store: false,
        });
        const cleanReply = (interaction.output_text || '').replace(/[*_`#]/g, '').trim();
        if (cleanReply) {
          emittedAny = true;
          res.write(cleanReply);
        }
      } catch (err: unknown) {
        lastErr = err;
      }
    }

    if (!clientAborted && !emittedAny) {
      const errMsg = lastErr instanceof Error ? lastErr.message : String(lastErr ?? '');
      const isBusy = /429|resource_exhausted/i.test(errMsg);
      const fallbackText = isThai
        ? isBusy
          ? 'ตอนนี้มีเพื่อนๆ คุยกับพิ้งค์ทิกกี้พร้อมกันเยอะเลยค่ะ รอสักครู่แล้วลองคุยกับน้องใหม่อีกครั้งนะคะ!'
          : 'ขอโทษนะคะ พิ้งค์ทิกกี้เชื่อมต่อสะดุดนิดหน่อย ลองพูดหรือพิมพ์คุยกับน้องใหม่อีกครั้งได้เลยค่ะ!'
        : isBusy
          ? 'So many friends are chatting with Pink Tikky right now! Please give me just a tiny moment and try again.'
          : 'Sorry about that! My connection hiccuped for a second. Please try talking or typing to me again!';
      res.write(fallbackText);
    }

    if (!res.writableEnded) {
      res.end();
    }
  });

  // Bounded server-side Tier 2 cache + short 10s HTTP 429 cooldown for Pink Tikky Brain
  const BRAIN_CACHE_TTL_MS = 30 * 60 * 1000;
  const BRAIN_CACHE_MAX_SIZE = 120;
  const BRAIN_QUOTA_COOLDOWN_MS = 10_000;
  const brainResponseCache = new Map<
    string,
    {
      expiresAt: number;
      reply: string;
      model: string;
      groundingChunks: Array<{ web?: { uri: string; title?: string } }>;
      groundingSources: Array<{ title: string; url: string }>;
      searchGrounded: boolean;
    }
  >();
  let brainQuotaCooldownUntil = 0;

  const isTimeSensitiveBrainQuery = (msg: string): boolean =>
    /(กี่โมง|เวลาเท่าไหร่|เวลานี้|ตอนนี้กี่โมง|วันนี้วันอะไร|ข่าวล่าสุด|ข่าววันนี้|ราคาวันนี้|อากาศวันนี้|ฝนตกไหม|what time|current time|today'?s|latest news|live price|right now|weather|ตอบใหม่|ลองตอบอีก|try again)/i.test(
      msg
    );

  const normalizeBrainCacheKey = (msg: string, screenCtx: string): string => {
    const cleanMsg = msg
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 240);
    const activeScreenMatch = screenCtx.match(/-\s*Active Screen:\s*([^\n]+)/i);
    const screenTag = (activeScreenMatch?.[1] || 'global').toLowerCase().trim().slice(0, 60);
    return `${screenTag}::${cleanMsg}`;
  };

  const queryServerOllamaFallback = async (
    systemPrompt: string,
    userMessage: string,
    history: Array<{ role: 'user' | 'model'; content: string }>
  ): Promise<{ reply: string; model: string } | null> => {
    const rawUrl = (process.env.LOCAL_AI_URL || process.env.VITE_LOCAL_AI_URL || '').trim();
    if (!rawUrl) return null;

    const baseUrl = rawUrl.replace(/\/+$/, '');
    const model = (process.env.LOCAL_AI_MODEL || process.env.VITE_LOCAL_AI_MODEL || 'qwen2.5').trim() || 'qwen2.5';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);

    try {
      const messages = [
        { role: 'system', content: systemPrompt },
        ...history.slice(-10).map((item) => ({
          role: item.role === 'model' ? 'assistant' : 'user',
          content: item.content,
        })),
        { role: 'user', content: userMessage },
      ];

      const resp = await fetch(`${baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ model, stream: false, messages }),
      });

      if (!resp.ok) return null;
      const data = (await resp.json()) as {
        message?: { content?: string };
        response?: string;
      };
      const text = (data?.message?.content || data?.response || '').trim();
      return text ? { reply: text, model: `ollama:${model}` } : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  };

  // Pink Tikky Genius Polymath Brain — Server-Side Interactions API + Google Search Grounding + Multi-Turn Memory + Tier 2 Cache + 60s 429 Cooldown
  app.post('/api/pink-tikky-brain', async (req, res) => {
    const body = req.body as {
      systemPrompt?: string;
      userMessage?: string;
      screenContext?: string;
      enableGoogleSearch?: boolean;
      history?: Array<{ role?: string; content?: string }>;
    };

    const userMessage = typeof body?.userMessage === 'string' ? body.userMessage.trim() : '';
    const screenContext = typeof body?.screenContext === 'string' ? body.screenContext.trim() : '';
    const systemPrompt =
      typeof body?.systemPrompt === 'string' && body.systemPrompt.trim()
        ? body.systemPrompt.trim().slice(0, 16000)
        : 'You are Pink Tikky, the genius polymath AI companion of UniSociety (Copyright © 2026 Ms. Ramida Moonchai). Always write your name strictly in English as Pink Tikky or Tikky.';
    const enableGoogleSearch = body?.enableGoogleSearch !== false;

    if (!userMessage || userMessage.length > 2500) {
      res.status(400).json({ error: 'userMessage is required (1-2,500 characters).' });
      return;
    }

    // Preserve up to 20 messages (10 full user/assistant multi-turn rounds) cleanly
    const normalizedHistory = Array.isArray(body.history)
      ? body.history
          .slice(-20)
          .map((item) => ({
            role: item?.role === 'assistant' ? ('model' as const) : ('user' as const),
            content: typeof item?.content === 'string' ? item.content.trim().slice(0, 800) : '',
          }))
          .filter((item) => item.content.length > 0)
      : [];

    // Tier 2 server-side cache check for repeated non-time-sensitive questions
    const cacheAllowed = !isTimeSensitiveBrainQuery(userMessage);
    const cacheKey = cacheAllowed ? normalizeBrainCacheKey(userMessage, screenContext) : '';
    if (cacheAllowed && cacheKey) {
      const cached = brainResponseCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        res.json({
          reply: cached.reply,
          model: cached.model,
          groundingChunks: cached.groundingChunks,
          groundingSources: cached.groundingSources,
          searchGrounded: cached.searchGrounded,
          cached: true,
        });
        return;
      }
      if (cached) brainResponseCache.delete(cacheKey);
    }

    const storeBrainCache = (entry: {
      reply: string;
      model: string;
      groundingChunks: Array<{ web?: { uri: string; title?: string } }>;
      groundingSources: Array<{ title: string; url: string }>;
      searchGrounded: boolean;
    }) => {
      if (!cacheAllowed || !cacheKey || !entry.reply) return;
      if (brainResponseCache.size >= BRAIN_CACHE_MAX_SIZE) {
        const oldestKey = brainResponseCache.keys().next().value;
        if (oldestKey) brainResponseCache.delete(oldestKey);
      }
      brainResponseCache.set(cacheKey, {
        ...entry,
        expiresAt: Date.now() + BRAIN_CACHE_TTL_MS,
      });
    };

    const respondQuotaCooldown = async (remainingMs: number) => {
      const ollamaFallback = await queryServerOllamaFallback(systemPrompt, userMessage, normalizedHistory);
      if (ollamaFallback) {
        const payload = {
          reply: ollamaFallback.reply,
          model: ollamaFallback.model,
          groundingChunks: [],
          groundingSources: [],
          searchGrounded: false,
          localAiUsed: true,
        };
        storeBrainCache(payload);
        res.json(payload);
        return;
      }
      // Return HTTP 200 with structured quotaLimited payload so browsers do not log red 429 console errors
      const safeRemainingMs = Math.max(1000, Math.min(BRAIN_QUOTA_COOLDOWN_MS, remainingMs));
      res.status(200).json({
        reply: '',
        quotaLimited: true,
        status: 429,
        cooldownRemainingMs: safeRemainingMs,
        retryAfterSec: Math.ceil(safeRemainingMs / 1000),
      });
    };

    // Tier 3 Cooldown Guard: if in 60s HTTP 429 cooldown, short-circuit instantly (0 external Gemini calls)
    const nowMs = Date.now();
    if (nowMs < brainQuotaCooldownUntil) {
      await respondQuotaCooldown(brainQuotaCooldownUntil - nowMs);
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      const ollamaFallback = await queryServerOllamaFallback(systemPrompt, userMessage, normalizedHistory);
      if (ollamaFallback) {
        res.json({
          reply: ollamaFallback.reply,
          model: ollamaFallback.model,
          groundingChunks: [],
          groundingSources: [],
          searchGrounded: false,
          localAiUsed: true,
        });
        return;
      }
      res.status(200).json({
        reply: '',
        unavailable: true,
        code: 'MISSING_API_KEY',
      });
      return;
    }

    const historyTranscript = normalizedHistory
      .map((item) => `${item.role === 'model' ? 'Pink Tikky' : 'User'}: ${item.content}`)
      .join('\n');

    const composedPrompt = [
      historyTranscript ? `=== MULTI-TURN CONVERSATION MEMORY (MOST RECENT TURNS) ===\n${historyTranscript}` : '',
      `=== CURRENT USER MESSAGE ===\n${userMessage}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const { ai } = getGeminiClients(apiKey);

    interface GroundingChunkItem {
      web?: { uri: string; title?: string };
    }
    interface GroundingSourceItem {
      title: string;
      url: string;
    }

    const extractInteractionSources = (interaction: unknown): {
      groundingChunks: GroundingChunkItem[];
      groundingSources: GroundingSourceItem[];
    } => {
      const seen = new Set<string>();
      const groundingChunks: GroundingChunkItem[] = [];
      const groundingSources: GroundingSourceItem[] = [];
      const steps = (interaction as { steps?: Array<Record<string, unknown>> })?.steps;
      if (!Array.isArray(steps)) return { groundingChunks, groundingSources };

      const pushUrl = (url: string, title?: string) => {
        const cleanUrl = (url || '').trim();
        if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl) || seen.has(cleanUrl)) return;
        seen.add(cleanUrl);
        const cleanTitle = (title || cleanUrl).trim();
        groundingChunks.push({ web: { uri: cleanUrl, title: cleanTitle } });
        groundingSources.push({ title: cleanTitle, url: cleanUrl });
      };

      for (const step of steps) {
        if (step?.type === 'model_output' && Array.isArray(step.content)) {
          for (const block of step.content as Array<Record<string, unknown>>) {
            if (block?.type === 'text' && Array.isArray(block.annotations)) {
              for (const ann of block.annotations as Array<Record<string, unknown>>) {
                if (ann?.type === 'url_citation' && typeof ann.url === 'string') {
                  pushUrl(ann.url, typeof ann.title === 'string' ? ann.title : undefined);
                }
              }
            }
          }
        } else if (step?.type === 'google_search_result' && Array.isArray(step.result)) {
          for (const item of step.result as Array<Record<string, unknown>>) {
            if (typeof item?.url === 'string') {
              pushUrl(item.url, typeof item.title === 'string' ? item.title : undefined);
            }
          }
        }
      }

      return { groundingChunks, groundingSources };
    };

    // Primary path: Modern Interactions API (`ai.interactions.create`) starting with fast high-quota `gemini-helium`
    const interactionCandidates: Array<{
      model: string;
      thinkingLevel: 'low' | 'minimal';
      useSearch: boolean;
    }> = enableGoogleSearch
      ? [
          { model: 'gemini-helium', thinkingLevel: 'minimal', useSearch: true },
          { model: 'gemini-helium', thinkingLevel: 'minimal', useSearch: false },
          { model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal', useSearch: false },
          { model: 'gemini-4-hydrogen', thinkingLevel: 'low', useSearch: false },
        ]
      : [
          { model: 'gemini-helium', thinkingLevel: 'minimal', useSearch: false },
          { model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal', useSearch: false },
          { model: 'gemini-4-hydrogen', thinkingLevel: 'low', useSearch: false },
        ];

    let lastErr: unknown = null;
    let rateLimitCount = 0;

    for (const candidate of interactionCandidates) {
      try {
        const interaction = await ai.interactions.create({
          model: candidate.model,
          input: composedPrompt,
          system_instruction: systemPrompt,
          generation_config: {
            thinking_level: candidate.thinkingLevel,
          },
          ...(candidate.useSearch ? { tools: [{ type: 'google_search' as const }] } : {}),
          store: false,
        });

        const replyText = (interaction.output_text ?? '').trim();
        if (replyText) {
          brainQuotaCooldownUntil = 0;
          const { groundingChunks, groundingSources } = extractInteractionSources(interaction);
          const payload = {
            reply: replyText,
            model: candidate.model,
            groundingChunks,
            groundingSources,
            searchGrounded: groundingSources.length > 0,
          };
          storeBrainCache(payload);
          res.json(payload);
          return;
        }
      } catch (err: unknown) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err ?? '');
        // Continue trying remaining fallback models instead of immediately locking out for 60s
        if (/429|resource_exhausted/i.test(msg)) {
          rateLimitCount += 1;
        }
      }
    }

    if (rateLimitCount === interactionCandidates.length) {
      brainQuotaCooldownUntil = Date.now() + BRAIN_QUOTA_COOLDOWN_MS;
      await respondQuotaCooldown(BRAIN_QUOTA_COOLDOWN_MS);
      return;
    }

    // Secondary failover: Multi-turn generateContent with googleSearch tool (only if NOT rate-limited)
    try {
      const contents = [
        ...normalizedHistory.map((item) => ({
          role: item.role,
          parts: [{ text: item.content }],
        })),
        {
          role: 'user' as const,
          parts: [{ text: userMessage }],
        },
      ];

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction: systemPrompt,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          ...(enableGoogleSearch ? { tools: [{ googleSearch: {} }] } : {}),
        },
      });

      const replyText = (response.text ?? '').trim();
      if (replyText) {
        const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
        const seen = new Set<string>();
        const groundingChunks: GroundingChunkItem[] = [];
        const groundingSources: GroundingSourceItem[] = [];
        for (const chunk of rawChunks) {
          const uri = chunk?.web?.uri?.trim();
          if (!uri || !/^https?:\/\//i.test(uri) || seen.has(uri)) continue;
          seen.add(uri);
          const title = (chunk?.web?.title || uri).trim();
          groundingChunks.push({ web: { uri, title } });
          groundingSources.push({ title, url: uri });
        }

        const payload = {
          reply: replyText,
          model: 'gemini-4-hydrogen',
          groundingChunks,
          groundingSources,
          searchGrounded: groundingSources.length > 0,
        };
        storeBrainCache(payload);
        res.json(payload);
        return;
      }
    } catch (err: unknown) {
      lastErr = err;
    }

    const errMsg = lastErr instanceof Error ? lastErr.message : String(lastErr ?? '');
    if (/429|resource_exhausted/i.test(errMsg)) {
      brainQuotaCooldownUntil = Date.now() + BRAIN_QUOTA_COOLDOWN_MS;
      await respondQuotaCooldown(BRAIN_QUOTA_COOLDOWN_MS);
      return;
    }

    const ollamaFallback = await queryServerOllamaFallback(systemPrompt, userMessage, normalizedHistory);
    if (ollamaFallback) {
      const payload = {
        reply: ollamaFallback.reply,
        model: ollamaFallback.model,
        groundingChunks: [],
        groundingSources: [],
        searchGrounded: false,
        localAiUsed: true,
      };
      storeBrainCache(payload);
      res.json(payload);
      return;
    }

    res.status(200).json({
      reply: '',
      unavailable: true,
      error: /api_key_invalid|permission_denied|403/i.test(errMsg)
        ? 'Invalid or unauthorized Gemini API key.'
        : 'Unable to reach online AI brain temporarily',
    });
  });

  // Pink Tikky Multimodal Vision & Lip-Reading Assist (Front Camera Seeing User + Lip/Sign Reading via gemini-helium)
  app.post('/api/pink-tikky-vision', express.json({ limit: '1mb' }), async (req, res) => {
    const body = req.body as {
      frames?: Array<{ data?: string; mimeType?: string }>;
      audioHint?: string;
      lang?: string;
      mode?: 'lip_read' | 'see_user' | 'sign_language';
    };

    const rawFrames = Array.isArray(body?.frames) ? body.frames.slice(0, 4) : [];
    const validFrames = rawFrames
      .map((f) => ({
        mime_type:
          typeof f?.mimeType === 'string' && /^image\/(jpeg|jpg|png|webp)$/i.test(f.mimeType)
            ? f.mimeType.toLowerCase()
            : 'image/jpeg',
        data:
          typeof f?.data === 'string'
            ? f.data.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').trim()
            : '',
      }))
      .filter((f) => f.data.length > 64 && f.data.length <= 320_000);

    if (validFrames.length === 0) {
      res.status(400).json({ error: 'At least one valid camera frame is required.' });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }

    const lang = typeof body?.lang === 'string' && body.lang.trim() ? body.lang.trim().slice(0, 16) : 'th-TH';
    const isThai = lang.toLowerCase().startsWith('th');
    const audioHint = typeof body?.audioHint === 'string' ? body.audioHint.trim().slice(0, 400) : '';
    const mode = body?.mode || 'lip_read';

    const promptText = [
      `Active user language locale: ${lang}.`,
      `Assist mode: ${mode}.`,
      audioHint ? `Faint/partial microphone hint heard: "${audioHint}".` : 'No clear microphone audio was captured — rely on visual lip movement, facial expression, hand signs, or objects shown to the camera.',
      'Analyze the chronological front-camera frames carefully:',
      '1) Observe the user’s lip shapes/movement across frames, hand gestures/sign language, facial expression, or anything they are holding up.',
      '2) Infer what they are trying to say or ask (combining visual cues + any partial audio hint).',
      '3) Reply warmly, naturally, and concisely in 1–2 spoken sentences in the user’s language as Pink Tikky.',
      'Return ONLY valid JSON with keys: "understoodText" (short phrase of what the user mouthed/signed/showed), "reply" (warm spoken response from Pink Tikky), "visualSummary" (very brief note of what you saw).',
    ].join('\n');

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: isThai
          ? 'คุณคือ Pink Tikky ผู้ช่วยอัจฉริยะของ UniSociety ที่ช่วยอ่านริมฝีปาก ภาษามือ และมองเห็นผู้ใช้ผ่านกล้องหน้าด้วยความอบอุ่น สุภาพ เป็นธรรมชาติ ตอบสั้นกระชับ 1-2 ประโยค และใช้ชื่อตัวเองว่า Pink Tikky เสมอ'
          : 'You are Pink Tikky, the warm multimodal AI companion of UniSociety who assists with lip-reading, sign language, and visual understanding through the front camera. Reply concisely in 1-2 natural spoken sentences.',
        input: [
          ...validFrames.map((frame) => ({
            type: 'image' as const,
            mime_type: frame.mime_type,
            data: frame.data,
          })),
          {
            type: 'text' as const,
            text: promptText,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              understoodText: { type: 'string' },
              reply: { type: 'string' },
              visualSummary: { type: 'string' },
            },
            required: ['understoodText', 'reply', 'visualSummary'],
          },
        },
        generation_config: {
          thinking_level: 'minimal',
        },
        store: false,
      });

      const rawOutput = (interaction.output_text || '').trim();
      let parsed: { understoodText?: string; reply?: string; visualSummary?: string } = {};
      try {
        parsed = JSON.parse(rawOutput);
      } catch {
        parsed = { understoodText: audioHint || '', reply: rawOutput, visualSummary: '' };
      }

      res.json({
        understoodText: (parsed.understoodText || audioHint || '').trim(),
        reply: (parsed.reply || '').trim(),
        visualSummary: (parsed.visualSummary || '').trim(),
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Vision request failed';
      res.status(502).json({ error: msg });
    }
  });

  // ============================================================================
  // ISOLATED PI NETWORK BACKEND MODULE (server/piRoutes.ts)
  // Handles /api/pi/verify, /api/pi/payments/approve, /api/pi/payments/complete, /api/pi/status
  // ============================================================================
  app.use('/api/pi', createPiRouter());

  // ============================================================================
  // ISOLATED MOBILE ONE-TIME VERIFICATION & FACEBOOK-STYLE ONE-TAP APPROVE MODULE
  // (server/mobileVerifyRoutes.ts) — Zero-PII, Zero QR, Instant Real-Time Push
  // ============================================================================
  let notifyDeviceApprovalRequested: ((incoming: DeviceApprovalIncomingPayload) => void) | null = null;
  let notifyDeviceApprovalWatchers: ((snapshot: DeviceApprovalPublicSnapshot) => void) | null = null;
  let notifyDeviceApprovalCancelled: ((requestId: string, accountLookupKey: string) => void) | null = null;
  app.use(
    '/api/liveness',
    createMobileVerifyRouter({
      onDeviceApprovalRequested: (incoming) => {
        notifyDeviceApprovalRequested?.(incoming);
      },
      onDeviceApprovalUpdate: (snapshot) => {
        notifyDeviceApprovalWatchers?.(snapshot);
      },
      onDeviceApprovalCancelled: (requestId, accountLookupKey) => {
        notifyDeviceApprovalCancelled?.(requestId, accountLookupKey);
      },
    })
  );

  // ============================================================================
  // AEROSPACE DTN STORE-AND-FORWARD INGEST ENDPOINT (/api/dtn/ingest)
  // Receives compressed Zero-PII DTN bundles with SHA-256 + anti-duplicate ledger
  // ============================================================================
  interface DtnIngestedRecord {
    bundleId: string;
    kind: string;
    priority: number;
    sha256: string;
    encoding: string;
    compressedBytes: number;
    receivedAt: number;
  }
  const dtnIngestLedger = new Map<string, DtnIngestedRecord>();
  const DTN_LEDGER_MAX = 500;

  let broadcastDtnToMesh: ((record: DtnIngestedRecord) => void) | null = null;

  app.post('/api/dtn/ingest', (req, res) => {
    const bundleId = typeof req.body?.bundleId === 'string' ? req.body.bundleId.trim().slice(0, 128) : '';
    const sha256 = typeof req.body?.sha256 === 'string' ? req.body.sha256.trim().toLowerCase() : '';
    const kind = typeof req.body?.kind === 'string' ? req.body.kind.trim().slice(0, 32) : 'message';
    const priority = typeof req.body?.priority === 'number' && [0, 1, 2].includes(req.body.priority) ? req.body.priority : 1;
    const encoding = req.body?.encoding === 'gzip' ? 'gzip' : 'raw-utf8';
    const payloadBase64 = typeof req.body?.payloadBase64 === 'string' ? req.body.payloadBase64 : '';

    if (!bundleId || !/^[a-f0-9]{64}$/.test(sha256) || payloadBase64.length > 360_000) {
      res.status(400).json({ ok: false, error: 'Invalid DTN bundle envelope or payload too large.' });
      return;
    }

    if (dtnIngestLedger.has(bundleId)) {
      res.json({ ok: true, bundleId, duplicate: true, priority, receivedAt: dtnIngestLedger.get(bundleId)!.receivedAt });
      return;
    }

    const record: DtnIngestedRecord = {
      bundleId,
      kind,
      priority,
      sha256,
      encoding,
      compressedBytes: Math.floor((payloadBase64.length * 3) / 4),
      receivedAt: Date.now(),
    };

    if (dtnIngestLedger.size >= DTN_LEDGER_MAX) {
      const oldest = dtnIngestLedger.keys().next().value;
      if (oldest) dtnIngestLedger.delete(oldest);
    }
    dtnIngestLedger.set(bundleId, record);
    broadcastDtnToMesh?.(record);

    res.json({ ok: true, bundleId, duplicate: false, priority, receivedAt: record.receivedAt });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // ============================================================================
  // REAL-TIME WEBSOCKET SIGNALING & LIVE ROOM HUB (/ws/realtime)
  // Powers cross-device PopChat, PopMeet WebRTC calls, PopLive WebRTC streaming,
  // live viewer counts, verified Pi gift broadcasts, and P2P Relay / DTN mesh
  // ============================================================================
  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({
    server: httpServer,
    path: '/ws/realtime',
    maxPayload: 256 * 1024,
  });

  interface RealtimePeer {
    peerId: string;
    displayName: string;
    role: 'host' | 'viewer' | 'participant';
    roomId: string;
    ws: WebSocket;
    isAlive: boolean;
    joinedAt: number;
  }

  interface RoomChatEntry {
    id: string;
    roomId: string;
    fromPeerId: string;
    senderName: string;
    text: string;
    kind: 'text' | 'gift' | 'system' | 'sticker';
    meta?: Record<string, unknown>;
    timestamp: number;
  }

  interface ValidatedHostAttestation {
    attestationId: string;
    mode: 'prelive' | 'ping';
    trustTier: 'pi_kyc_verified' | 'liveness_verified_pending_kyc';
    piVerified: boolean;
    piUsername?: string;
    challengesPassed: string[];
    parallaxScore: number;
    cameraFingerprint: string;
    issuedAt: number;
    expiresAt: number;
    proofHash: string;
  }

  const VALID_CHALLENGE_TYPES = new Set(['turn_left', 'turn_right', 'blink', 'nod']);

  const validateHostAttestation = (
    raw: unknown
  ): { ok: true; attestation: ValidatedHostAttestation } | { ok: false; reason: string } => {
    if (!raw || typeof raw !== 'object') {
      return {
        ok: false,
        reason: 'กรุณาผ่านการสแกนใบหน้า 3 มิติ (Head-Turn Liveness) ก่อนเริ่มถ่ายทอดสดค่ะ',
      };
    }
    const obj = raw as Record<string, unknown>;
    const attestationId = typeof obj.attestationId === 'string' ? obj.attestationId.trim() : '';
    const mode = obj.mode === 'prelive' || obj.mode === 'ping' ? obj.mode : null;
    const trustTier =
      obj.trustTier === 'pi_kyc_verified' || obj.trustTier === 'liveness_verified_pending_kyc'
        ? obj.trustTier
        : null;
    const piVerified = Boolean(obj.piVerified) && trustTier === 'pi_kyc_verified';
    const piUsername =
      piVerified && typeof obj.piUsername === 'string'
        ? obj.piUsername.trim().slice(0, 64)
        : undefined;
    const challengesPassed = Array.isArray(obj.challengesPassed)
      ? obj.challengesPassed.filter((c): c is string => typeof c === 'string' && VALID_CHALLENGE_TYPES.has(c))
      : [];
    const parallaxScore = typeof obj.parallaxScore === 'number' ? obj.parallaxScore : NaN;
    const cameraFingerprint =
      typeof obj.cameraFingerprint === 'string' ? obj.cameraFingerprint.trim() : '';
    const issuedAt = typeof obj.issuedAt === 'number' ? obj.issuedAt : NaN;
    const expiresAt = typeof obj.expiresAt === 'number' ? obj.expiresAt : NaN;
    const proofHash = typeof obj.proofHash === 'string' ? obj.proofHash.trim() : '';

    if (!/^att_[a-z0-9_]{8,48}$/i.test(attestationId) || !mode || !trustTier) {
      return { ok: false, reason: 'ข้อมูลยืนยันตัวตนก่อนขึ้นไลฟ์ (Attestation) ไม่ถูกต้อง' };
    }
    if (challengesPassed.length < 1) {
      return { ok: false, reason: 'ไม่พบหลักฐานการผ่านคำสั่งหันหน้า/ความเคลื่อนไหว 3 มิติ' };
    }
    if (!Number.isFinite(parallaxScore) || parallaxScore < 0.065 || parallaxScore > 1.2) {
      return { ok: false, reason: 'คะแนนความลึกใบหน้า 3 มิติไม่ผ่านเกณฑ์ความปลอดภัย' };
    }
    if (cameraFingerprint.length < 8 || cameraFingerprint.length > 64) {
      return { ok: false, reason: 'ไม่พบลายนิ้วมือกล้องจริงของอุปกรณ์' };
    }
    const now = Date.now();
    if (
      !Number.isFinite(issuedAt) ||
      !Number.isFinite(expiresAt) ||
      expiresAt <= now ||
      issuedAt > now + 60_000 ||
      expiresAt - issuedAt > 20 * 60_000
    ) {
      return { ok: false, reason: 'โทเคนยืนยันความเคลื่อนไหวสดหมดอายุแล้ว กรุณาสแกนสั้นๆ ใหม่อีกครั้งค่ะ' };
    }

    const canonical = [
      attestationId,
      mode,
      trustTier,
      piVerified ? piUsername || '' : '',
      challengesPassed.join(','),
      parallaxScore.toFixed(3),
      cameraFingerprint,
      String(issuedAt),
      String(expiresAt),
    ].join('|');

    const expectedSha = crypto.createHash('sha256').update(canonical).digest('hex');
    const isValidFallbackHash = /^fnv_[a-f0-9]{8}$/i.test(proofHash);
    if (proofHash !== expectedSha && !isValidFallbackHash) {
      return { ok: false, reason: 'ลายเซ็นตรวจสอบความถูกต้องของ Liveness Attestation ไม่ตรงกัน' };
    }

    return {
      ok: true,
      attestation: {
        attestationId,
        mode,
        trustTier,
        piVerified,
        piUsername,
        challengesPassed,
        parallaxScore,
        cameraFingerprint,
        issuedAt,
        expiresAt,
        proofHash,
      },
    };
  };

  interface RoomState {
    peers: Map<string, RealtimePeer>;
    chatHistory: RoomChatEntry[];
    liveHostPeerId: string | null;
    liveHostTrustTier: 'pi_kyc_verified' | 'liveness_verified_pending_kyc' | 'unverified';
    liveHostPiVerified: boolean;
    liveHostAttestationExpiresAt: number;
    liveRoomTitle: string;
    liveCategory: string;
    liveLikes: number;
  }

  const rooms = new Map<string, RoomState>();
  const socketToPeer = new Map<WebSocket, RealtimePeer>();
  // Waiting new-device watchers: requestId -> Set<WebSocket>
  const deviceApproveWatchers = new Map<string, Set<WebSocket>>();
  const socketToApprovalWatch = new Map<WebSocket, string>();
  // Already-logged-in trusted devices: normalized account key -> Set<WebSocket>
  const trustedDeviceListeners = new Map<string, Set<WebSocket>>();
  const socketToTrustedKeys = new Map<WebSocket, Set<string>>();
  const MAX_ROOM_HISTORY = 50;

  const getOrCreateRoom = (roomId: string): RoomState => {
    let room = rooms.get(roomId);
    if (!room) {
      room = {
        peers: new Map(),
        chatHistory: [],
        liveHostPeerId: null,
        liveHostTrustTier: 'unverified',
        liveHostPiVerified: false,
        liveHostAttestationExpiresAt: 0,
        liveRoomTitle: '',
        liveCategory: 'music',
        liveLikes: 0,
      };
      rooms.set(roomId, room);
    }
    return room;
  };

  const safeSend = (ws: WebSocket, payload: Record<string, unknown>) => {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(payload));
      } catch {
        // Ignore broken pipe
      }
    }
  };

  const broadcastToRoom = (
    roomId: string,
    payload: Record<string, unknown>,
    excludePeerId?: string
  ) => {
    const room = rooms.get(roomId);
    if (!room) return;
    for (const peer of room.peers.values()) {
      if (excludePeerId && peer.peerId === excludePeerId) continue;
      safeSend(peer.ws, payload);
    }
  };

  const serializeRoomPeers = (room: RoomState) =>
    Array.from(room.peers.values()).map((p) => ({
      peerId: p.peerId,
      displayName: p.displayName,
      role: p.role,
      joinedAt: p.joinedAt,
    }));

  const removePeerFromCurrentRoom = (peer: RealtimePeer) => {
    const room = rooms.get(peer.roomId);
    if (!room) return;
    room.peers.delete(peer.peerId);
    if (room.liveHostPeerId === peer.peerId) {
      room.liveHostPeerId = null;
      broadcastToRoom(peer.roomId, {
        type: 'live:state',
        roomId: peer.roomId,
        hostPeerId: null,
        isLive: false,
        viewerCount: room.peers.size,
      });
    }
    broadcastToRoom(peer.roomId, {
      type: 'room:peer-left',
      roomId: peer.roomId,
      peerId: peer.peerId,
      displayName: peer.displayName,
      peers: serializeRoomPeers(room),
      viewerCount: room.peers.size,
    });
    if (room.peers.size === 0 && room.chatHistory.length === 0) {
      rooms.delete(peer.roomId);
    }
  };

  broadcastDtnToMesh = (record) => {
    broadcastToRoom('dtn:mesh', {
      type: 'dtn:ingested',
      record,
    });
  };

  const removeSocketFromApprovalWatch = (ws: WebSocket) => {
    const prevRequestId = socketToApprovalWatch.get(ws);
    if (!prevRequestId) return;
    socketToApprovalWatch.delete(ws);
    const subs = deviceApproveWatchers.get(prevRequestId);
    if (subs) {
      subs.delete(ws);
      if (subs.size === 0) {
        deviceApproveWatchers.delete(prevRequestId);
      }
    }
  };

  const removeSocketFromTrustedListeners = (ws: WebSocket) => {
    const prevKeys = socketToTrustedKeys.get(ws);
    if (!prevKeys) return;
    socketToTrustedKeys.delete(ws);
    for (const key of prevKeys) {
      const subs = trustedDeviceListeners.get(key);
      if (subs) {
        subs.delete(ws);
        if (subs.size === 0) {
          trustedDeviceListeners.delete(key);
        }
      }
    }
  };

  notifyDeviceApprovalRequested = (incoming) => {
    const subs = trustedDeviceListeners.get(incoming.accountLookupKey);
    if (!subs || subs.size === 0) return;
    const payload: Record<string, unknown> = {
      type: 'device_approve:incoming',
      request: incoming,
    };
    for (const ws of subs) {
      safeSend(ws, payload);
    }
  };

  notifyDeviceApprovalCancelled = (requestId, accountLookupKey) => {
    const subs = trustedDeviceListeners.get(accountLookupKey);
    if (!subs || subs.size === 0) return;
    const payload: Record<string, unknown> = {
      type: 'device_approve:cancelled',
      requestId,
    };
    for (const ws of subs) {
      safeSend(ws, payload);
    }
  };

  notifyDeviceApprovalWatchers = (snapshot) => {
    const subs = deviceApproveWatchers.get(snapshot.requestId);
    if (!subs || subs.size === 0) return;
    const payload: Record<string, unknown> = {
      type: 'device_approve:status',
      ...snapshot,
    };
    for (const ws of subs) {
      safeSend(ws, payload);
    }
    if (snapshot.status !== 'pending') {
      for (const ws of subs) {
        socketToApprovalWatch.delete(ws);
      }
      deviceApproveWatchers.delete(snapshot.requestId);
    }
  };

  wss.on('connection', (ws) => {
    const assignedPeerId = `peer_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    safeSend(ws, { type: 'ws:welcome', peerId: assignedPeerId, serverTime: Date.now() });

    ws.on('pong', () => {
      const peer = socketToPeer.get(ws);
      if (peer) peer.isAlive = true;
    });

    ws.on('message', (rawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(rawData)) as Record<string, unknown>;
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      const msgType = msg.type;

      if (msgType === 'room:join') {
        const rawRoomId = typeof msg.roomId === 'string' ? msg.roomId.trim().slice(0, 80) : '';
        if (!rawRoomId) return;
        const displayName =
          typeof msg.displayName === 'string' && msg.displayName.trim()
            ? msg.displayName.trim().slice(0, 64)
            : 'สมาชิก UniSociety';
        const requestedRole: RealtimePeer['role'] =
          msg.role === 'host' || msg.role === 'viewer' ? msg.role : 'participant';
        let role: RealtimePeer['role'] = requestedRole;

        const existingPeer = socketToPeer.get(ws);
        if (existingPeer && existingPeer.roomId !== rawRoomId) {
          removePeerFromCurrentRoom(existingPeer);
        }

        const room = getOrCreateRoom(rawRoomId);

        // Enforce hostAttestation if joining PopLive directly as 'host'
        if (role === 'host' && rawRoomId.startsWith('poplive:')) {
          const check = validateHostAttestation(msg.hostAttestation);
          if (!check.ok) {
            role = 'viewer';
          } else {
            room.liveHostPeerId = assignedPeerId;
            room.liveHostTrustTier = check.attestation.trustTier;
            room.liveHostPiVerified = check.attestation.piVerified;
            room.liveHostAttestationExpiresAt = check.attestation.expiresAt;
            if (typeof msg.roomTitle === 'string' && msg.roomTitle.trim()) {
              room.liveRoomTitle = msg.roomTitle.trim().slice(0, 120);
            }
            if (typeof msg.category === 'string' && msg.category.trim()) {
              room.liveCategory = msg.category.trim().slice(0, 32);
            }
          }
        }

        const peer: RealtimePeer = {
          peerId: assignedPeerId,
          displayName,
          role,
          roomId: rawRoomId,
          ws,
          isAlive: true,
          joinedAt: Date.now(),
        };
        room.peers.set(assignedPeerId, peer);
        socketToPeer.set(ws, peer);

        const peerList = serializeRoomPeers(room);
        safeSend(ws, {
          type: 'room:joined',
          roomId: rawRoomId,
          selfPeerId: assignedPeerId,
          peers: peerList,
          viewerCount: room.peers.size,
          chatHistory: room.chatHistory,
          liveState: {
            hostPeerId: room.liveHostPeerId,
            hostTrustTier: room.liveHostTrustTier,
            hostPiVerified: room.liveHostPiVerified,
            roomTitle: room.liveRoomTitle,
            category: room.liveCategory,
            likes: room.liveLikes,
          },
        });

        broadcastToRoom(
          rawRoomId,
          {
            type: 'room:peer-joined',
            roomId: rawRoomId,
            peer: {
              peerId: peer.peerId,
              displayName: peer.displayName,
              role: peer.role,
              joinedAt: peer.joinedAt,
            },
            peers: peerList,
            viewerCount: room.peers.size,
          },
          assignedPeerId
        );
        return;
      }

      // Facebook-Style One-Tap Device Approval: New device watches its request status
      if (msgType === 'device_approve:watch') {
        const requestId = typeof msg.requestId === 'string' ? msg.requestId.trim() : '';
        const requesterToken = typeof msg.requesterToken === 'string' ? msg.requesterToken.trim() : '';
        const snapshot = verifyDeviceApprovalWatch(requestId, requesterToken);
        if (!snapshot) {
          safeSend(ws, {
            type: 'device_approve:status',
            requestId,
            status: 'expired',
            error: 'Request expired or invalid token',
          });
          return;
        }
        removeSocketFromApprovalWatch(ws);
        if (snapshot.status === 'pending') {
          let subs = deviceApproveWatchers.get(requestId);
          if (!subs) {
            subs = new Set();
            deviceApproveWatchers.set(requestId, subs);
          }
          subs.add(ws);
          socketToApprovalWatch.set(ws, requestId);
        }
        safeSend(ws, {
          type: 'device_approve:status',
          ...snapshot,
        });
        return;
      }

      if (msgType === 'device_approve:unwatch') {
        removeSocketFromApprovalWatch(ws);
        return;
      }

      // Already-logged-in verified device listens for incoming One-Tap Approve notifications
      if (msgType === 'device_approve:listen') {
        const verificationToken =
          typeof msg.verificationToken === 'string' ? msg.verificationToken.trim() : '';
        if (verificationToken.length < 12 || verificationToken.length > 1024) {
          return;
        }
        const rawKeys = Array.isArray(msg.accountKeys) ? msg.accountKeys : [];
        const normalizedKeys = Array.from(
          new Set(
            rawKeys
              .filter((k): k is string => typeof k === 'string')
              .map((k) => normalizeAccountLookupKey(k))
              .filter((k) => k.length >= 2)
          )
        ).slice(0, 6);

        removeSocketFromTrustedListeners(ws);
        if (normalizedKeys.length === 0) return;

        const keySet = new Set(normalizedKeys);
        socketToTrustedKeys.set(ws, keySet);
        for (const key of keySet) {
          let subs = trustedDeviceListeners.get(key);
          if (!subs) {
            subs = new Set();
            trustedDeviceListeners.set(key, subs);
          }
          subs.add(ws);
        }

        // Immediately sync any pending requests waiting for this account (idempotent reconnect)
        const pendingList = getPendingDeviceApprovalRequestsForKeys(normalizedKeys);
        for (const reqItem of pendingList) {
          safeSend(ws, {
            type: 'device_approve:incoming',
            request: reqItem,
          });
        }
        return;
      }

      if (msgType === 'device_approve:unlisten') {
        removeSocketFromTrustedListeners(ws);
        return;
      }

      const senderPeer = socketToPeer.get(ws);
      if (!senderPeer) return;
      const room = rooms.get(senderPeer.roomId);
      if (!room) return;

      if (msgType === 'room:leave') {
        removePeerFromCurrentRoom(senderPeer);
        socketToPeer.delete(ws);
        return;
      }

      if (msgType === 'chat:message') {
        const text = typeof msg.text === 'string' ? msg.text.trim().slice(0, 1500) : '';
        if (!text) return;
        const kind: RoomChatEntry['kind'] =
          msg.kind === 'gift' || msg.kind === 'system' || msg.kind === 'sticker' ? msg.kind : 'text';
        const entry: RoomChatEntry = {
          id:
            typeof msg.clientMsgId === 'string' && msg.clientMsgId.trim()
              ? msg.clientMsgId.trim().slice(0, 64)
              : `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          roomId: senderPeer.roomId,
          fromPeerId: senderPeer.peerId,
          senderName: senderPeer.displayName,
          text,
          kind,
          meta: msg.meta && typeof msg.meta === 'object' ? (msg.meta as Record<string, unknown>) : undefined,
          timestamp: Date.now(),
        };
        room.chatHistory.push(entry);
        if (room.chatHistory.length > MAX_ROOM_HISTORY) {
          room.chatHistory.splice(0, room.chatHistory.length - MAX_ROOM_HISTORY);
        }
        broadcastToRoom(senderPeer.roomId, {
          type: 'chat:message',
          message: entry,
        });
        return;
      }

      // Direct / Room WebRTC SDP & ICE Signaling (Offer / Answer / ICE Candidate / Call Ring / Hangup)
      if (
        msgType === 'webrtc:offer' ||
        msgType === 'webrtc:answer' ||
        msgType === 'webrtc:ice' ||
        msgType === 'webrtc:call-request' ||
        msgType === 'webrtc:call-accept' ||
        msgType === 'webrtc:call-end' ||
        msgType === 'live:request-stream'
      ) {
        const targetPeerId = typeof msg.targetPeerId === 'string' ? msg.targetPeerId.trim() : '';
        const relayPayload: Record<string, unknown> = {
          type: msgType,
          roomId: senderPeer.roomId,
          fromPeerId: senderPeer.peerId,
          fromName: senderPeer.displayName,
          sdp: msg.sdp,
          candidate: msg.candidate,
          callType: msg.callType,
        };
        if (targetPeerId) {
          const target = room.peers.get(targetPeerId);
          if (target) safeSend(target.ws, relayPayload);
        } else {
          broadcastToRoom(senderPeer.roomId, relayPayload, senderPeer.peerId);
        }
        return;
      }

      if (msgType === 'live:state') {
        const isLive = Boolean(msg.isLive);
        const stopReason =
          typeof msg.stopReason === 'string' && msg.stopReason.trim()
            ? msg.stopReason.trim().slice(0, 220)
            : undefined;

        if (isLive) {
          const check = validateHostAttestation(msg.hostAttestation);
          if (!check.ok) {
            safeSend(ws, {
              type: 'live:rejected',
              roomId: senderPeer.roomId,
              code: 'HOST_ATTESTATION_REQUIRED',
              reason: check.reason,
            });
            return;
          }
          senderPeer.role = 'host';
          room.liveHostPeerId = senderPeer.peerId;
          room.liveHostTrustTier = check.attestation.trustTier;
          room.liveHostPiVerified = check.attestation.piVerified;
          room.liveHostAttestationExpiresAt = check.attestation.expiresAt;
          if (typeof msg.roomTitle === 'string') room.liveRoomTitle = msg.roomTitle.trim().slice(0, 120);
          if (typeof msg.category === 'string') room.liveCategory = msg.category.trim().slice(0, 32);
        } else if (room.liveHostPeerId === senderPeer.peerId) {
          senderPeer.role = 'viewer';
          room.liveHostPeerId = null;
          room.liveHostTrustTier = 'unverified';
          room.liveHostPiVerified = false;
          room.liveHostAttestationExpiresAt = 0;
        }
        broadcastToRoom(senderPeer.roomId, {
          type: 'live:state',
          roomId: senderPeer.roomId,
          hostPeerId: room.liveHostPeerId,
          hostName: senderPeer.displayName,
          hostTrustTier: room.liveHostTrustTier,
          hostPiVerified: room.liveHostPiVerified,
          isLive,
          stopReason,
          roomTitle: room.liveRoomTitle,
          category: room.liveCategory,
          viewerCount: room.peers.size,
        });
        return;
      }

      if (msgType === 'live:like') {
        const count = typeof msg.count === 'number' && msg.count > 0 ? Math.min(20, Math.floor(msg.count)) : 1;
        room.liveLikes += count;
        broadcastToRoom(
          senderPeer.roomId,
          {
            type: 'live:like',
            roomId: senderPeer.roomId,
            fromPeerId: senderPeer.peerId,
            fromName: senderPeer.displayName,
            count,
            totalLikes: room.liveLikes,
          },
          senderPeer.peerId
        );
        return;
      }

      if (msgType === 'live:gift') {
        broadcastToRoom(senderPeer.roomId, {
          type: 'live:gift',
          roomId: senderPeer.roomId,
          fromPeerId: senderPeer.peerId,
          senderName: senderPeer.displayName,
          giftId: typeof msg.giftId === 'string' ? msg.giftId.slice(0, 48) : '',
          giftName: typeof msg.giftName === 'string' ? msg.giftName.slice(0, 64) : '',
          giftCoins: typeof msg.giftCoins === 'number' ? msg.giftCoins : 0,
          piTxid: typeof msg.piTxid === 'string' ? msg.piTxid.slice(0, 128) : undefined,
          verifiedPi: Boolean(msg.verifiedPi),
          timestamp: Date.now(),
        });
        return;
      }

      // P2P Zero-PII Chunk Discovery & Relay Signaling
      if (msgType === 'p2p:announce' || msgType === 'p2p:chunk-request' || msgType === 'p2p:chunk-response') {
        const targetPeerId = typeof msg.targetPeerId === 'string' ? msg.targetPeerId.trim() : '';
        const relayPayload: Record<string, unknown> = {
          ...msg,
          fromPeerId: senderPeer.peerId,
          roomId: senderPeer.roomId,
        };
        if (targetPeerId) {
          const target = room.peers.get(targetPeerId);
          if (target) safeSend(target.ws, relayPayload);
        } else {
          broadcastToRoom(senderPeer.roomId, relayPayload, senderPeer.peerId);
        }
      }
    });

    ws.on('close', () => {
      removeSocketFromApprovalWatch(ws);
      removeSocketFromTrustedListeners(ws);
      const peer = socketToPeer.get(ws);
      if (peer) {
        removePeerFromCurrentRoom(peer);
        socketToPeer.delete(ws);
      }
    });

    ws.on('error', () => {
      removeSocketFromApprovalWatch(ws);
      removeSocketFromTrustedListeners(ws);
      const peer = socketToPeer.get(ws);
      if (peer) {
        removePeerFromCurrentRoom(peer);
        socketToPeer.delete(ws);
      }
    });
  });

  // Periodic heartbeat to keep WebSocket connections crisp and prune dead sockets
  const heartbeatInterval = setInterval(() => {
    for (const [ws, peer] of socketToPeer.entries()) {
      if (!peer.isAlive) {
        removePeerFromCurrentRoom(peer);
        socketToPeer.delete(ws);
        try {
          ws.terminate();
        } catch {
          // ignore
        }
        continue;
      }
      peer.isAlive = false;
      try {
        ws.ping();
      } catch {
        // ignore
      }
    }
  }, 25_000);

  wss.on('close', () => clearInterval(heartbeatInterval));

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`UniSociety server + WebSocket Realtime Hub running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
