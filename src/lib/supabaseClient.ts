import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Supabase Client Configuration for UniSociety (Vercel: unisociety-mainnet)
 *
 * Local-First & Free-Tier Protection Policy:
 * - Reads credentials strictly from Vite environment variables:
 *     VITE_SUPABASE_URL
 *     VITE_SUPABASE_ANON_KEY
 * - Guest page loads NEVER trigger automatic Supabase network queries.
 * - All reads are served from Local-First Cache (in-memory + localStorage TTL) first.
 * - Network calls are strictly rate-limited (60s normal cooldown, 15s hard floor on
 *   manual refresh) and deduplicated in-flight, and only run on explicit Login, Post,
 *   Friend Action, or Manual Refresh.
 */

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

export const isSupabaseConfigured = (): boolean => Boolean(supabaseUrl && supabaseAnonKey);

if (!isSupabaseConfigured() && typeof console !== 'undefined') {
  console.warn(
    '[SupabaseConfig] Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. Running in Local-First fallback mode.'
  );
}

export const supabase: SupabaseClient | null = isSupabaseConfigured()
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export interface SupabaseProfileRecord {
  id: string;
  username?: string | null;
  display_name?: string | null;
  avatar_url?: string | null;
  role_title?: string | null;
  bio?: string | null;
  auth_provider?: 'pi_network' | 'google' | 'guest' | string | null;
  updated_at?: string;
}

export interface SupabaseFriendshipRecord {
  id?: string;
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted' | 'declined' | 'blocked';
  created_at?: string;
  updated_at?: string;
}

export interface SupabasePostRecord {
  id?: string;
  author_id: string;
  author_name?: string | null;
  author_avatar_url?: string | null;
  content: string;
  media_urls?: string[] | string | null;
  privacy?: string | null;
  created_at?: string;
}

export interface SupabaseLiveRoomRecord {
  id: string;
  host_id: string;
  host_name?: string | null;
  host_avatar_url?: string | null;
  title: string;
  category?: string | null;
  stream_mode: 'webrtc' | 'youtube';
  youtube_url?: string | null;
  is_live: boolean;
  viewer_count?: number | null;
  started_at?: string | null;
  updated_at?: string | null;
}

export interface SupabaseErrorInfo {
  code: string;
  message: string;
  details?: string | null;
  hint?: string | null;
}

export interface SupabaseResult<T> {
  ok: boolean;
  data: T;
  error: SupabaseErrorInfo | null;
}

const RESERVED_PLACEHOLDER_IDS = new Set(['local-owner', 'guest', 'google-user', '']);

export function isRealAccountUid(userId?: string | null): userId is string {
  if (!userId) return false;
  return !RESERVED_PLACEHOLDER_IDS.has(userId.trim());
}

/**
 * Normalizes media_urls safely from arrays, JSON-encoded strings, or single URL strings.
 * Strictly allows only http(s) URLs and rejects blob:, data:, base64, or empty strings.
 */
export function sanitizeMediaUrls(urls?: unknown): string[] {
  if (!urls) return [];
  let list: unknown[] = [];
  if (Array.isArray(urls)) {
    list = urls;
  } else if (typeof urls === 'string') {
    const rawStr = urls.trim();
    if (!rawStr) return [];
    if (rawStr.startsWith('[')) {
      try {
        const parsed = JSON.parse(rawStr) as unknown;
        if (Array.isArray(parsed)) {
          list = parsed;
        }
      } catch (err) {
        console.warn('[SupabaseMedia] Failed to parse media_urls JSON string:', err);
        return [];
      }
    } else {
      list = [rawStr];
    }
  } else {
    return [];
  }
  const cleaned: string[] = [];
  for (const raw of list) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (/^(blob:|data:|javascript:|vbscript:)/i.test(trimmed)) continue;
    if (!/^https?:\/\//i.test(trimmed)) continue;
    cleaned.push(trimmed);
  }
  return cleaned;
}

export function getAcceptedFriendIdsFromRows(
  rows: ReadonlyArray<SupabaseFriendshipRecord>,
  viewerUserId?: string | null
): string[] {
  if (!isRealAccountUid(viewerUserId)) return [];
  const uid = viewerUserId.trim();
  const ids = new Set<string>();
  for (const row of rows) {
    if (row.status !== 'accepted') continue;
    const peerId = row.requester_id === uid ? row.addressee_id : row.addressee_id === uid ? row.requester_id : '';
    if (isRealAccountUid(peerId) && peerId !== uid) {
      ids.add(peerId.trim());
    }
  }
  return Array.from(ids);
}

/**
 * Extracts all user IDs blocked in either direction from `friendships` rows (`status === 'blocked'`).
 */
export function getBlockedUserIdsFromRows(
  rows: ReadonlyArray<SupabaseFriendshipRecord>,
  viewerUserId?: string | null
): string[] {
  if (!isRealAccountUid(viewerUserId)) return [];
  const uid = viewerUserId.trim();
  const ids = new Set<string>();
  for (const row of rows) {
    if (row.status !== 'blocked') continue;
    const peerId = row.requester_id === uid ? row.addressee_id : row.addressee_id === uid ? row.requester_id : '';
    if (isRealAccountUid(peerId) && peerId !== uid) {
      ids.add(peerId.trim());
    }
  }
  return Array.from(ids);
}

// ============================================================================
// CENTRAL NEGATIVE SIGNALS (Local-First `blockedIds` + `notInterestedIds`)
// ============================================================================

const LOCAL_BLOCKED_IDS_KEY = 'unisociety_feed_blocked_ids_v1';
const LOCAL_NOT_INTERESTED_KEY = 'unisociety_feed_not_interested_v1';
const MAX_NEGATIVE_SIGNAL_ITEMS = 500;

function readLocalStringList(storageKey: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return Array.from(
      new Set(
        parsed
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .map((item) => item.trim())
      )
    ).slice(0, MAX_NEGATIVE_SIGNAL_ITEMS);
  } catch {
    return [];
  }
}

function writeLocalStringList(storageKey: string, items: ReadonlyArray<string>): void {
  if (typeof window === 'undefined') return;
  try {
    const unique = Array.from(
      new Set(items.filter((v) => typeof v === 'string' && v.trim().length > 0).map((v) => v.trim()))
    ).slice(0, MAX_NEGATIVE_SIGNAL_ITEMS);
    window.localStorage.setItem(storageKey, JSON.stringify(unique));
  } catch {
    // Ignore storage quota restrictions safely
  }
}

export function loadBlockedUserIds(): string[] {
  return readLocalStringList(LOCAL_BLOCKED_IDS_KEY);
}

export function saveBlockedUserIds(ids: ReadonlyArray<string>): string[] {
  const unique = Array.from(
    new Set(ids.filter((v) => typeof v === 'string' && v.trim().length > 0).map((v) => v.trim()))
  ).slice(0, MAX_NEGATIVE_SIGNAL_ITEMS);
  writeLocalStringList(LOCAL_BLOCKED_IDS_KEY, unique);
  return unique;
}

export function loadNotInterestedPostIds(): string[] {
  return readLocalStringList(LOCAL_NOT_INTERESTED_KEY);
}

export function addNotInterestedPostId(postId: string): string[] {
  const clean = (postId || '').trim();
  const current = readLocalStringList(LOCAL_NOT_INTERESTED_KEY);
  if (!clean) return current;
  const next = [clean, ...current.filter((id) => id !== clean)].slice(0, MAX_NEGATIVE_SIGNAL_ITEMS);
  writeLocalStringList(LOCAL_NOT_INTERESTED_KEY, next);
  return next;
}

/**
 * Central negative-signal filter: removes posts authored by blocked users or marked "not interested".
 * Public posts from everyone else remain visible (Cold-Start Public-by-Default).
 */
export function filterOutNegativeSignals<T extends { id?: string | null; author_id?: string | null }>(
  rows: ReadonlyArray<T>,
  blockedIds?: ReadonlyArray<string>,
  notInterestedIds?: ReadonlyArray<string>
): T[] {
  const blockedSet = new Set((blockedIds ?? []).map((id) => id.trim()).filter(Boolean));
  const hiddenSet = new Set((notInterestedIds ?? []).map((id) => id.trim()).filter(Boolean));
  if (blockedSet.size === 0 && hiddenSet.size === 0) return Array.from(rows);
  return rows.filter((row) => {
    const pid = typeof row.id === 'string' ? row.id.trim() : '';
    const aid = typeof row.author_id === 'string' ? row.author_id.trim() : '';
    if (pid && hiddenSet.has(pid)) return false;
    if (aid && blockedSet.has(aid)) return false;
    return true;
  });
}

/**
 * Builds a permanent shareable permalink for a post using the active origin.
 */
export function buildPostPermalink(postId: string): string {
  const safeId = encodeURIComponent((postId || '').trim());
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://unisociety.app';
  return `${origin}/?post=${safeId}`;
}

function toSupabaseError(err: unknown, fallbackCode = 'UNKNOWN_ERROR'): SupabaseErrorInfo {
  if (err && typeof err === 'object') {
    const rec = err as { code?: unknown; message?: unknown; details?: unknown; hint?: unknown };
    const code = typeof rec.code === 'string' && rec.code.trim() ? rec.code.trim() : fallbackCode;
    const details = typeof rec.details === 'string' && rec.details.trim() ? rec.details.trim() : null;
    const hint = typeof rec.hint === 'string' && rec.hint.trim() ? rec.hint.trim() : null;
    const msg =
      typeof rec.message === 'string' && rec.message.trim()
        ? rec.message.trim()
        : details || 'เกิดข้อผิดพลาดในการเชื่อมต่อฐานข้อมูล';
    return { code, message: msg, details, hint };
  }
  if (typeof err === 'string' && err.trim()) {
    return { code: fallbackCode, message: err.trim(), details: null, hint: null };
  }
  return { code: fallbackCode, message: 'เกิดข้อผิดพลาดในการเชื่อมต่อฐานข้อมูล', details: null, hint: null };
}

/**
 * Formats Supabase errors concisely with `code`, `message`, `details`, and `hint` for visible UI banners.
 */
export function formatSupabaseError(error?: SupabaseErrorInfo | null): string {
  if (!error) return 'เกิดข้อผิดพลาดที่ไม่ทราบสาเหตุ';
  const parts = [`${error.code}: ${error.message}`];
  if (error.details) parts.push(`details: ${error.details}`);
  if (error.hint) parts.push(`hint: ${error.hint}`);
  return parts.join(' | ');
}

function logSupabaseDiagnostic(scope: string, error: SupabaseErrorInfo): void {
  if (typeof console === 'undefined') return;
  const isRlsOrAuth =
    error.code === '42501' ||
    error.code === 'PGRST301' ||
    /row-level security|permission denied|unauthorized/i.test(`${error.message} ${error.details ?? ''}`);
  const payload = {
    code: error.code,
    message: error.message,
    details: error.details ?? null,
    hint: error.hint ?? null,
  };
  if (isRlsOrAuth) {
    console.error(`[SupabaseRLS:${scope}]`, payload);
  } else {
    console.warn(`[Supabase:${scope}]`, payload);
  }
}

export interface SupabasePostsCursor {
  createdAt: string;
  id: string;
}

export interface SupabasePostsPage {
  items: SupabasePostRecord[];
  nextCursor: SupabasePostsCursor | null;
  hasMore: boolean;
}

export interface SupabaseReadOptions {
  /** Only allow network fetch on explicit user action (login / manual refresh). Defaults to false to protect Guest loads. */
  allowNetwork?: boolean;
  /** Bypass standard cache TTL (still respects 15-second hard rate-limit floor unless bypassRateLimit is true). */
  forceRefresh?: boolean;
  /** Bypass in-memory rate-limit floor strictly for explicit login state transitions (e.g. Guest -> Pi/Google login). */
  bypassRateLimit?: boolean;
  /** Optional per-query cache TTL override in milliseconds. */
  cacheTtlMs?: number;
  /** Optional active user UID so private (`only-me` / `private`) posts are visible strictly to their author. */
  viewerUserId?: string | null;
  /** Optional confirmed accepted friend UIDs so `friends` / `followers` posts are visible to accepted friends. */
  friendIds?: ReadonlyArray<string>;
  /** Optional blocked user UIDs merged with Local-First negative signals. */
  blockedIds?: ReadonlyArray<string>;
  /** Optional keyset cursor (created_at, id) for deterministic O(log N) pagination without OFFSET. */
  cursor?: SupabasePostsCursor | null;
}

// ============================================================================
// LOCAL-FIRST CACHE (Memory + localStorage) & STRICT RATE-LIMITER
// ============================================================================

const CACHE_PREFIX = 'unisociety_sb_cache_v1:';
const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const STANDARD_RATE_LIMIT_MS = 60 * 1000; // 60 seconds between automatic/authenticated syncs
const FORCE_REFRESH_MIN_GAP_MS = 15 * 1000; // 15 seconds hard floor even on manual refresh

interface CacheEnvelope<T> {
  data: T;
  cachedAt: number;
}

const memoryCache = new Map<string, CacheEnvelope<unknown>>();
const lastNetworkFetchAt = new Map<string, number>();
const inFlightRequests = new Map<string, Promise<unknown>>();

function readCache<T>(key: string, maxAgeMs = DEFAULT_CACHE_TTL_MS): T | null {
  const now = Date.now();
  const mem = memoryCache.get(key) as CacheEnvelope<T> | undefined;
  if (mem && now - mem.cachedAt <= maxAgeMs) {
    return mem.data;
  }
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    if (!parsed || typeof parsed.cachedAt !== 'number') return null;
    if (now - parsed.cachedAt > maxAgeMs) return null;
    memoryCache.set(key, parsed);
    return parsed.data;
  } catch {
    return null;
  }
}

function readStaleCache<T>(key: string): T | null {
  const mem = memoryCache.get(key) as CacheEnvelope<T> | undefined;
  if (mem) return mem.data;
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    return parsed?.data ?? null;
  } catch {
    return null;
  }
}

function writeCache<T>(key: string, data: T): void {
  const envelope: CacheEnvelope<T> = { data, cachedAt: Date.now() };
  memoryCache.set(key, envelope);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(envelope));
  } catch {
    // Ignore localStorage quota restrictions safely
  }
}

function isRateLimited(key: string, forceRefresh = false): boolean {
  const last = lastNetworkFetchAt.get(key) ?? 0;
  const minGap = forceRefresh ? FORCE_REFRESH_MIN_GAP_MS : STANDARD_RATE_LIMIT_MS;
  return Date.now() - last < minGap;
}

async function runCachedRateLimitedResult<T>(
  cacheKey: string,
  fallbackValue: T,
  options: SupabaseReadOptions | undefined,
  fetcher: () => Promise<SupabaseResult<T>>
): Promise<SupabaseResult<T>> {
  const allowNetwork = Boolean(options?.allowNetwork);
  const forceRefresh = Boolean(options?.forceRefresh);
  const bypassRateLimit = Boolean(options?.bypassRateLimit);
  const cacheTtlMs =
    typeof options?.cacheTtlMs === 'number' && options.cacheTtlMs > 0
      ? options.cacheTtlMs
      : DEFAULT_CACHE_TTL_MS;

  // 1. Always serve fresh Local-First cache unless manual forceRefresh is requested.
  //    Never let a stale/empty [] cache block an explicit network read when not rate-limited.
  if (!forceRefresh) {
    const fresh = readCache<T>(cacheKey, cacheTtlMs);
    const isEmptyArrayCache = Array.isArray(fresh) && fresh.length === 0;
    if (fresh !== null && !(isEmptyArrayCache && allowNetwork && !isRateLimited(cacheKey, false))) {
      return { ok: true, data: fresh, error: null };
    }
  }

  // 2. Guest / non-network mode OR unconfigured Supabase: NEVER hit network
  if (!allowNetwork || !supabase) {
    const stale = readStaleCache<T>(cacheKey);
    if (stale !== null) return { ok: true, data: stale, error: null };
    return {
      ok: !supabase ? false : true,
      data: fallbackValue,
      error: !supabase ? { code: 'NOT_CONFIGURED', message: 'Supabase ยังไม่ได้ตั้งค่าตัวแปรเชื่อมต่อ' } : null,
    };
  }

  // 3. Hard Rate-Limit Guard (protects Supabase Free Tier from burst queries)
  if (!bypassRateLimit && isRateLimited(cacheKey, forceRefresh)) {
    const stale = readStaleCache<T>(cacheKey);
    return {
      ok: true,
      data: stale !== null ? stale : fallbackValue,
      error: null,
    };
  }

  // 4. Deduplicate concurrent identical requests
  const existing = inFlightRequests.get(cacheKey) as Promise<SupabaseResult<T>> | undefined;
  if (existing) return existing;

  lastNetworkFetchAt.set(cacheKey, Date.now());
  const promise = (async (): Promise<SupabaseResult<T>> => {
    try {
      const result = await fetcher();
      if (result.ok) {
        const staleBefore = readStaleCache<T>(cacheKey);
        const wouldOverwriteWithEmpty =
          !forceRefresh &&
          Array.isArray(result.data) &&
          result.data.length === 0 &&
          Array.isArray(staleBefore) &&
          staleBefore.length > 0;
        if (!wouldOverwriteWithEmpty) {
          writeCache(cacheKey, result.data);
        }
        return result;
      }
      if (result.error) {
        logSupabaseDiagnostic(cacheKey, result.error);
      }
      const stale = readStaleCache<T>(cacheKey);
      return {
        ok: false,
        data: stale !== null ? stale : fallbackValue,
        error: result.error,
      };
    } catch (err) {
      const errInfo = toSupabaseError(err, 'NETWORK_ERROR');
      logSupabaseDiagnostic(cacheKey, errInfo);
      const stale = readStaleCache<T>(cacheKey);
      return {
        ok: false,
        data: stale !== null ? stale : fallbackValue,
        error: errInfo,
      };
    } finally {
      inFlightRequests.delete(cacheKey);
    }
  })();

  inFlightRequests.set(cacheKey, promise);
  return promise;
}

function filterPostsByPrivacy(
  rows: SupabasePostRecord[],
  viewerUserId?: string | null,
  friendIds?: ReadonlyArray<string>,
  strictPublicOnly = false
): SupabasePostRecord[] {
  const realViewer = isRealAccountUid(viewerUserId) ? viewerUserId.trim() : null;
  const acceptedSet = new Set(
    (friendIds ?? []).filter((id) => isRealAccountUid(id)).map((id) => id.trim())
  );
  return rows.filter((row) => {
    const p = (row.privacy ?? 'public').trim().toLowerCase() || 'public';
    if (strictPublicOnly) {
      return p === 'public';
    }
    if (p === 'public') return true;
    if (realViewer && row.author_id === realViewer) return true;
    if ((p === 'friends' || p === 'followers') && acceptedSet.has(row.author_id)) {
      return true;
    }
    return false;
  });
}

// ============================================================================
// TABLE: `profiles`
// ============================================================================

export async function fetchSupabaseProfile(
  userId: string,
  options?: SupabaseReadOptions
): Promise<SupabaseResult<SupabaseProfileRecord | null>> {
  if (!userId) {
    return { ok: false, data: null, error: { code: 'INVALID_USER_ID', message: 'ไม่พบรหัสผู้ใช้' } };
  }
  return runCachedRateLimitedResult<SupabaseProfileRecord | null>(
    `profile:${userId}`,
    null,
    options,
    async () => {
      if (!supabase) {
        return { ok: false, data: null, error: { code: 'NOT_CONFIGURED', message: 'Supabase ยังไม่ได้ตั้งค่า' } };
      }
      const { data, error } = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url, role_title, bio, auth_provider, updated_at')
        .eq('id', userId)
        .maybeSingle();
      if (error) return { ok: false, data: null, error: toSupabaseError(error, 'PROFILE_FETCH_ERROR') };
      return { ok: true, data: (data as SupabaseProfileRecord | null) ?? null, error: null };
    }
  );
}

export async function fetchSupabaseProfilesByIds(
  userIds: ReadonlyArray<string>
): Promise<SupabaseResult<SupabaseProfileRecord[]>> {
  const uniqueIds = Array.from(new Set(userIds.filter((id) => isRealAccountUid(id)))).slice(0, 50);
  if (uniqueIds.length === 0) return { ok: true, data: [], error: null };
  if (!supabase) {
    return { ok: false, data: [], error: { code: 'NOT_CONFIGURED', message: 'Supabase ยังไม่ได้ตั้งค่า' } };
  }
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, username, display_name, avatar_url, role_title, bio, auth_provider, updated_at')
      .in('id', uniqueIds);
    if (error) {
      const errInfo = toSupabaseError(error, 'PROFILES_LOOKUP_ERROR');
      logSupabaseDiagnostic('fetchSupabaseProfilesByIds', errInfo);
      return { ok: false, data: [], error: errInfo };
    }
    const rows = Array.isArray(data) ? (data as SupabaseProfileRecord[]) : [];
    for (const row of rows) {
      writeCache(`profile:${row.id}`, row);
    }
    return { ok: true, data: rows, error: null };
  } catch (err) {
    const errInfo = toSupabaseError(err, 'PROFILES_LOOKUP_ERROR');
    logSupabaseDiagnostic('fetchSupabaseProfilesByIds', errInfo);
    return { ok: false, data: [], error: errInfo };
  }
}

export async function upsertSupabaseProfile(
  profile: SupabaseProfileRecord
): Promise<SupabaseResult<SupabaseProfileRecord | null>> {
  if (!isRealAccountUid(profile.id)) {
    return { ok: false, data: null, error: { code: 'INVALID_UID', message: 'ต้องใช้ UID จริงในการบันทึกโปรไฟล์' } };
  }
  const safeAvatar =
    typeof profile.avatar_url === 'string' && /^https?:\/\//i.test(profile.avatar_url.trim())
      ? profile.avatar_url.trim()
      : null;
  const payload: SupabaseProfileRecord = {
    ...profile,
    avatar_url: safeAvatar,
    updated_at: new Date().toISOString(),
  };
  if (!supabase) {
    return { ok: false, data: payload, error: { code: 'NOT_CONFIGURED', message: 'Supabase ยังไม่ได้ตั้งค่า' } };
  }
  try {
    const { data, error } = await supabase
      .from('profiles')
      .upsert(payload, { onConflict: 'id' })
      .select('id, username, display_name, avatar_url, role_title, bio, auth_provider, updated_at')
      .maybeSingle();
    if (error) {
      const errInfo = toSupabaseError(error, 'PROFILE_UPSERT_ERROR');
      logSupabaseDiagnostic('upsertSupabaseProfile', errInfo);
      return { ok: false, data: null, error: errInfo };
    }
    const saved = (data as SupabaseProfileRecord | null) ?? payload;
    writeCache(`profile:${profile.id}`, saved);
    lastNetworkFetchAt.delete(`profile:${profile.id}`);
    return { ok: true, data: saved, error: null };
  } catch (err) {
    const errInfo = toSupabaseError(err, 'PROFILE_UPSERT_ERROR');
    logSupabaseDiagnostic('upsertSupabaseProfile', errInfo);
    return { ok: false, data: null, error: errInfo };
  }
}

export async function searchSupabaseProfiles(
  query: string,
  limitCount = 12
): Promise<SupabaseResult<SupabaseProfileRecord[]>> {
  const cleaned = query.trim().replace(/[,()%*\\]/g, '').slice(0, 60);
  if (!cleaned) return { ok: true, data: [], error: null };
  if (!supabase) {
    return { ok: false, data: [], error: { code: 'NOT_CONFIGURED', message: 'Supabase ยังไม่ได้ตั้งค่า' } };
  }
  const safeLimit = Math.min(Math.max(1, Math.floor(limitCount)), 24);
  const cacheKey = `profiles:search:${cleaned.toLowerCase()}:${safeLimit}`;
  return runCachedRateLimitedResult<SupabaseProfileRecord[]>(
    cacheKey,
    [],
    { allowNetwork: true, forceRefresh: true },
    async () => {
      if (!supabase) {
        return { ok: false, data: [], error: { code: 'NOT_CONFIGURED', message: 'Supabase ยังไม่ได้ตั้งค่า' } };
      }
      const pattern = `%${cleaned}%`;
      const { data, error } = await supabase
        .from('profiles')
        .select('id, username, display_name, avatar_url, role_title, bio, auth_provider, updated_at')
        .or(`display_name.ilike.${pattern},username.ilike.${pattern}`)
        .limit(safeLimit);
      if (error) {
        return { ok: false, data: [], error: toSupabaseError(error, 'PROFILE_SEARCH_ERROR') };
      }
      return { ok: true, data: Array.isArray(data) ? (data as SupabaseProfileRecord[]) : [], error: null };
    }
  );
}

// ============================================================================
// TABLE: `friendships`
// ============================================================================

export async function fetchSupabaseFriendships(
  userId: string,
  options?: SupabaseReadOptions
): Promise<SupabaseResult<SupabaseFriendshipRecord[]>> {
  if (!isRealAccountUid(userId)) {
    return { ok: false, data: [], error: { code: 'INVALID_UID', message: 'ต้องเข้าสู่ระบบด้วยบัญชีจริงก่อนดึงรายชื่อเพื่อน' } };
  }
  return runCachedRateLimitedResult<SupabaseFriendshipRecord[]>(
    `friendships:${userId}`,
    [],
    options,
    async () => {
      if (!supabase) {
        return { ok: false, data: [], error: { code: 'NOT_CONFIGURED', message: 'Supabase ยังไม่ได้ตั้งค่า' } };
      }
      const { data, error } = await supabase
        .from('friendships')
        .select('id, requester_id, addressee_id, status, created_at, updated_at')
        .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
        .order('created_at', { ascending: false })
        .limit(100);
      if (error) {
        return { ok: false, data: [], error: toSupabaseError(error, 'FRIENDSHIPS_FETCH_ERROR') };
      }
      return { ok: true, data: Array.isArray(data) ? (data as SupabaseFriendshipRecord[]) : [], error: null };
    }
  );
}

export async function requestSupabaseFriendship(
  requesterId: string,
  addresseeId: string
): Promise<SupabaseResult<SupabaseFriendshipRecord | null>> {
  if (!supabase) {
    return { ok: false, data: null, error: { code: 'NOT_CONFIGURED', message: 'Supabase ยังไม่ได้ตั้งค่า' } };
  }
  if (!isRealAccountUid(requesterId) || !isRealAccountUid(addresseeId) || requesterId === addresseeId) {
    return { ok: false, data: null, error: { code: 'INVALID_FRIENDSHIP', message: 'ข้อมูลคู่เพื่อนไม่ถูกต้อง' } };
  }
  try {
    const { data, error } = await supabase
      .from('friendships')
      .upsert(
        {
          requester_id: requesterId,
          addressee_id: addresseeId,
          status: 'pending',
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'requester_id,addressee_id' }
      )
      .select('id, requester_id, addressee_id, status, created_at, updated_at')
      .maybeSingle();
    if (error) {
      const errInfo = toSupabaseError(error, 'FRIENDSHIP_REQUEST_ERROR');
      logSupabaseDiagnostic('requestSupabaseFriendship', errInfo);
      return { ok: false, data: null, error: errInfo };
    }
    const saved = (data as SupabaseFriendshipRecord | null) ?? null;
    if (saved) {
      const prev = readStaleCache<SupabaseFriendshipRecord[]>(`friendships:${requesterId}`) ?? [];
      const next = [
        saved,
        ...prev.filter(
          (f) => !(f.requester_id === requesterId && f.addressee_id === addresseeId)
        ),
      ];
      writeCache(`friendships:${requesterId}`, next);
      lastNetworkFetchAt.delete(`friendships:${requesterId}`);
      lastNetworkFetchAt.delete(`friendships:${addresseeId}`);
    }
    return { ok: true, data: saved, error: null };
  } catch (err) {
    const errInfo = toSupabaseError(err, 'FRIENDSHIP_REQUEST_ERROR');
    logSupabaseDiagnostic('requestSupabaseFriendship', errInfo);
    return { ok: false, data: null, error: errInfo };
  }
}

export async function updateSupabaseFriendshipStatus(
  requesterId: string,
  addresseeId: string,
  status: SupabaseFriendshipRecord['status']
): Promise<SupabaseResult<boolean>> {
  if (!supabase) {
    return { ok: false, data: false, error: { code: 'NOT_CONFIGURED', message: 'Supabase ยังไม่ได้ตั้งค่า' } };
  }
  if (!isRealAccountUid(requesterId) || !isRealAccountUid(addresseeId)) {
    return { ok: false, data: false, error: { code: 'INVALID_FRIENDSHIP', message: 'รหัสผู้ใช้ไม่ถูกต้อง' } };
  }
  try {
    const updatedAt = new Date().toISOString();
    const { data, error } = await supabase
      .from('friendships')
      .update({ status, updated_at: updatedAt })
      .eq('requester_id', requesterId)
      .eq('addressee_id', addresseeId)
      .select('id, requester_id, addressee_id, status, created_at, updated_at')
      .maybeSingle();
    if (error) {
      const errInfo = toSupabaseError(error, 'FRIENDSHIP_UPDATE_ERROR');
      logSupabaseDiagnostic('updateSupabaseFriendshipStatus', errInfo);
      return { ok: false, data: false, error: errInfo };
    }
    const updatedRow = (data as SupabaseFriendshipRecord | null) ?? null;
    if (!updatedRow) {
      const notFoundErr: SupabaseErrorInfo = {
        code: 'FRIENDSHIP_NOT_FOUND',
        message: 'ไม่พบรายการคำขอเป็นเพื่อนหรือไม่มีสิทธิ์อัปเดตสถานะ',
        details: null,
        hint: 'ตรวจสอบนโยบาย RLS บนตาราง friendships หรือยืนยันว่ายังมีรายการคำขออยู่',
      };
      logSupabaseDiagnostic('updateSupabaseFriendshipStatus', notFoundErr);
      return { ok: false, data: false, error: notFoundErr };
    }
    for (const uid of [requesterId, addresseeId]) {
      const cached = readStaleCache<SupabaseFriendshipRecord[]>(`friendships:${uid}`);
      if (cached) {
        writeCache(
          `friendships:${uid}`,
          cached.map((row) =>
            row.requester_id === requesterId && row.addressee_id === addresseeId
              ? updatedRow
              : row
          )
        );
      }
      lastNetworkFetchAt.delete(`friendships:${uid}`);
    }
    return { ok: true, data: true, error: null };
  } catch (err) {
    const errInfo = toSupabaseError(err, 'FRIENDSHIP_UPDATE_ERROR');
    logSupabaseDiagnostic('updateSupabaseFriendshipStatus', errInfo);
    return { ok: false, data: false, error: errInfo };
  }
}

// ============================================================================
// TABLE: `posts`
// ============================================================================

function normalizePostsCursor(cursor?: SupabasePostsCursor | null): SupabasePostsCursor | null {
  if (!cursor || typeof cursor.createdAt !== 'string' || typeof cursor.id !== 'string') {
    return null;
  }
  const ts = Date.parse(cursor.createdAt.trim());
  const cleanId = cursor.id.trim().replace(/[,()%*\\"]/g, '');
  if (!Number.isFinite(ts) || !cleanId) return null;
  return {
    createdAt: new Date(ts).toISOString(),
    id: cleanId,
  };
}

export async function fetchSupabasePosts(
  limitCount = 25,
  options?: SupabaseReadOptions
): Promise<SupabaseResult<SupabasePostRecord[]>> {
  const safeLimit = Math.min(Math.max(1, Math.floor(limitCount)), 40);
  const viewerId = isRealAccountUid(options?.viewerUserId) ? options!.viewerUserId.trim() : null;
  const cleanFriendIds = Array.from(
    new Set(
      (options?.friendIds ?? [])
        .filter((id) => isRealAccountUid(id))
        .map((id) => id.trim().replace(/[,()%*\\"]/g, ''))
        .filter(Boolean)
    )
  ).slice(0, 50);
  const normalizedCursor = normalizePostsCursor(options?.cursor);
  const scopeKey = viewerId || 'public';
  const cacheKey = normalizedCursor
    ? `posts:feed:${safeLimit}:${scopeKey}:${normalizedCursor.createdAt}:${normalizedCursor.id}`
    : `posts:feed:${safeLimit}:${scopeKey}`;

  const result = await runCachedRateLimitedResult<SupabasePostRecord[]>(
    cacheKey,
    [],
    options,
    async () => {
      if (!supabase) {
        return { ok: false, data: [], error: { code: 'NOT_CONFIGURED', message: 'Supabase ยังไม่ได้ตั้งค่า' } };
      }
      let query = supabase
        .from('posts')
        .select('id, author_id, author_name, author_avatar_url, content, media_urls, privacy, created_at')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(safeLimit);

      if (viewerId) {
        const cleanViewer = viewerId.replace(/[,()%*\\"]/g, '');
        if (cleanFriendIds.length > 0) {
          query = query.or(
            `privacy.eq.public,privacy.is.null,author_id.eq.${cleanViewer},and(privacy.in.(friends,followers),author_id.in.(${cleanFriendIds.join(',')}))`
          );
        } else {
          query = query.or(`privacy.eq.public,privacy.is.null,author_id.eq.${cleanViewer}`);
        }
      } else {
        query = query.or('privacy.eq.public,privacy.is.null');
      }

      if (normalizedCursor) {
        query = query.or(
          `created_at.lt.${normalizedCursor.createdAt},and(created_at.eq.${normalizedCursor.createdAt},id.lt.${normalizedCursor.id})`
        );
      }

      const { data, error } = await query;
      if (error) {
        const errInfo = toSupabaseError(error, 'POSTS_FETCH_ERROR');
        logSupabaseDiagnostic('fetchSupabasePosts', errInfo);
        return { ok: false, data: [], error: errInfo };
      }
      const rows = Array.isArray(data) ? (data as SupabasePostRecord[]) : [];
      const sanitized = rows.map((row) => ({
        ...row,
        media_urls: sanitizeMediaUrls(row.media_urls),
      }));
      return {
        ok: true,
        data: filterOutNegativeSignals(
          filterPostsByPrivacy(sanitized, viewerId, cleanFriendIds),
          options?.blockedIds
        ),
        error: null,
      };
    }
  );

  // Double-enforce privacy & negative-signal filters on cached reads too
  return {
    ...result,
    data: filterOutNegativeSignals(
      filterPostsByPrivacy(result.data, viewerId, cleanFriendIds),
      options?.blockedIds
    ),
  };
}

/**
 * Cold-Start & Guest Public Discovery Reader (Zero-PII, Zero-Cost):
 * - Fetches STRICTLY `privacy = 'public'` posts ONLY (never touches `profiles` or `friendships`).
 * - Strictly Cache-First (5-min TTL) + 60s network rate-limit floor (15s on `forceRefresh`).
 * - Filters out Local-First `blockedIds` and `notInterestedIds`.
 */
export async function fetchSupabasePublicDiscoveryPosts(
  limitCount = 25,
  options?: Pick<SupabaseReadOptions, 'forceRefresh' | 'bypassRateLimit' | 'cursor' | 'blockedIds'> & {
    notInterestedIds?: ReadonlyArray<string>;
  }
): Promise<SupabaseResult<SupabasePostRecord[]> & { rateLimited?: boolean }> {
  const safeLimit = Math.min(Math.max(1, Math.floor(limitCount)), 40);
  const normalizedCursor = normalizePostsCursor(options?.cursor);
  const cacheKey = normalizedCursor
    ? `posts:public-only:${safeLimit}:${normalizedCursor.createdAt}:${normalizedCursor.id}`
    : `posts:public-only:${safeLimit}`;
  const rateLimited =
    Boolean(options?.forceRefresh) &&
    !options?.bypassRateLimit &&
    isRateLimited(cacheKey, true);

  const result = await runCachedRateLimitedResult<SupabasePostRecord[]>(
    cacheKey,
    [],
    {
      allowNetwork: true,
      forceRefresh: options?.forceRefresh,
      bypassRateLimit: options?.bypassRateLimit,
      cacheTtlMs: 90 * 1000,
    },
    async () => {
      if (!supabase) {
        return { ok: false, data: [], error: { code: 'NOT_CONFIGURED', message: 'Supabase ยังไม่ได้ตั้งค่า' } };
      }
      let query = supabase
        .from('posts')
        .select('id, author_id, author_name, author_avatar_url, content, media_urls, privacy, created_at')
        .or('privacy.eq.public,privacy.is.null')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(safeLimit);

      if (normalizedCursor) {
        query = query.or(
          `created_at.lt.${normalizedCursor.createdAt},and(created_at.eq.${normalizedCursor.createdAt},id.lt.${normalizedCursor.id})`
        );
      }

      const { data, error } = await query;
      if (error) {
        const errInfo = toSupabaseError(error, 'PUBLIC_POSTS_FETCH_ERROR');
        logSupabaseDiagnostic('fetchSupabasePublicDiscoveryPosts', errInfo);
        return { ok: false, data: [], error: errInfo };
      }
      const rows = Array.isArray(data) ? (data as SupabasePostRecord[]) : [];
      const sanitized = rows.map((row) => ({
        ...row,
        media_urls: sanitizeMediaUrls(row.media_urls),
      }));
      return {
        ok: true,
        data: filterOutNegativeSignals(
          filterPostsByPrivacy(sanitized, null, [], true),
          options?.blockedIds,
          options?.notInterestedIds
        ),
        error: null,
      };
    }
  );

  return {
    ...result,
    rateLimited,
    data: filterOutNegativeSignals(
      filterPostsByPrivacy(result.data, null, [], true),
      options?.blockedIds,
      options?.notInterestedIds
    ),
  };
}

/**
 * Fetches ONLY the viewer's own non-public posts and confirmed accepted friends' `friends`/`followers` posts.
 * Kept strictly separate from public discovery so public posts render first and private posts never leak.
 */
export async function fetchSupabaseFriendAndOwnPosts(
  limitCount = 25,
  options?: Pick<
    SupabaseReadOptions,
    'allowNetwork' | 'forceRefresh' | 'bypassRateLimit' | 'viewerUserId' | 'friendIds' | 'blockedIds' | 'cursor'
  >
): Promise<SupabaseResult<SupabasePostRecord[]>> {
  const viewerId = isRealAccountUid(options?.viewerUserId) ? options!.viewerUserId.trim() : null;
  if (!viewerId) {
    return { ok: true, data: [], error: null };
  }
  const safeLimit = Math.min(Math.max(1, Math.floor(limitCount)), 40);
  const cleanViewer = viewerId.replace(/[,()%*\\"]/g, '');
  const cleanFriendIds = Array.from(
    new Set(
      (options?.friendIds ?? [])
        .filter((id) => isRealAccountUid(id))
        .map((id) => id.trim().replace(/[,()%*\\"]/g, ''))
        .filter((id) => id && id !== cleanViewer)
    )
  ).slice(0, 50);
  const normalizedCursor = normalizePostsCursor(options?.cursor);
  const friendsSig = cleanFriendIds.slice().sort().join(',') || 'self';
  const cacheKey = normalizedCursor
    ? `posts:scoped:${safeLimit}:${cleanViewer}:${friendsSig.slice(0, 32)}:${normalizedCursor.createdAt}:${normalizedCursor.id}`
    : `posts:scoped:${safeLimit}:${cleanViewer}:${friendsSig.slice(0, 32)}`;

  const result = await runCachedRateLimitedResult<SupabasePostRecord[]>(
    cacheKey,
    [],
    {
      allowNetwork: options?.allowNetwork,
      forceRefresh: options?.forceRefresh,
      bypassRateLimit: options?.bypassRateLimit,
    },
    async () => {
      if (!supabase) {
        return { ok: false, data: [], error: { code: 'NOT_CONFIGURED', message: 'Supabase ยังไม่ได้ตั้งค่า' } };
      }
      let query = supabase
        .from('posts')
        .select('id, author_id, author_name, author_avatar_url, content, media_urls, privacy, created_at')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(safeLimit);

      if (cleanFriendIds.length > 0) {
        query = query.or(
          `author_id.eq.${cleanViewer},and(privacy.in.(friends,followers),author_id.in.(${cleanFriendIds.join(',')}))`
        );
      } else {
        query = query.eq('author_id', cleanViewer);
      }

      if (normalizedCursor) {
        query = query.or(
          `created_at.lt.${normalizedCursor.createdAt},and(created_at.eq.${normalizedCursor.createdAt},id.lt.${normalizedCursor.id})`
        );
      }

      const { data, error } = await query;
      if (error) {
        const errInfo = toSupabaseError(error, 'SCOPED_POSTS_FETCH_ERROR');
        logSupabaseDiagnostic('fetchSupabaseFriendAndOwnPosts', errInfo);
        return { ok: false, data: [], error: errInfo };
      }
      const rows = Array.isArray(data) ? (data as SupabasePostRecord[]) : [];
      const sanitized = rows.map((row) => ({
        ...row,
        media_urls: sanitizeMediaUrls(row.media_urls),
      }));
      return {
        ok: true,
        data: filterOutNegativeSignals(
          filterPostsByPrivacy(sanitized, viewerId, cleanFriendIds),
          options?.blockedIds
        ),
        error: null,
      };
    }
  );

  return {
    ...result,
    data: filterOutNegativeSignals(
      filterPostsByPrivacy(result.data, viewerId, cleanFriendIds),
      options?.blockedIds
    ),
  };
}

/**
 * Fetches a single post by ID directly from Supabase (used by `/?post=<id>` deep-links
 * when the post is not yet present in Local-First state). Strictly enforces privacy.
 */
export async function fetchSupabasePostById(
  postId: string,
  options?: Pick<SupabaseReadOptions, 'viewerUserId' | 'friendIds'>
): Promise<SupabaseResult<SupabasePostRecord | null>> {
  const cleanPostId = (postId || '').trim();
  if (!cleanPostId) {
    return { ok: false, data: null, error: { code: 'INVALID_POST_ID', message: 'ไม่พบรหัสโพสต์' } };
  }
  if (!supabase) {
    return { ok: false, data: null, error: { code: 'NOT_CONFIGURED', message: 'Supabase ยังไม่ได้ตั้งค่า' } };
  }
  try {
    const { data, error } = await supabase
      .from('posts')
      .select('id, author_id, author_name, author_avatar_url, content, media_urls, privacy, created_at')
      .eq('id', cleanPostId)
      .maybeSingle();
    if (error) {
      const errInfo = toSupabaseError(error, 'POST_BY_ID_ERROR');
      logSupabaseDiagnostic('fetchSupabasePostById', errInfo);
      return { ok: false, data: null, error: errInfo };
    }
    if (!data) return { ok: true, data: null, error: null };
    const row = data as SupabasePostRecord;
    const sanitized: SupabasePostRecord = {
      ...row,
      media_urls: sanitizeMediaUrls(row.media_urls),
    };
    const visible = filterPostsByPrivacy([sanitized], options?.viewerUserId, options?.friendIds);
    return { ok: true, data: visible[0] ?? null, error: null };
  } catch (err) {
    const errInfo = toSupabaseError(err, 'POST_BY_ID_ERROR');
    logSupabaseDiagnostic('fetchSupabasePostById', errInfo);
    return { ok: false, data: null, error: errInfo };
  }
}

/**
 * Keyset-paginated posts reader using (created_at, id) without OFFSET or COUNT(*).
 * Requests limit + 1 rows to compute hasMore accurately.
 */
export async function fetchSupabasePostsPage(
  limitCount = 20,
  options?: SupabaseReadOptions
): Promise<SupabaseResult<SupabasePostsPage>> {
  const safeLimit = Math.min(Math.max(1, Math.floor(limitCount)), 39);
  const res = await fetchSupabasePosts(safeLimit + 1, options);
  if (!res.ok) {
    return {
      ok: false,
      data: { items: [], nextCursor: null, hasMore: false },
      error: res.error,
    };
  }
  const hasMore = res.data.length > safeLimit;
  const items = hasMore ? res.data.slice(0, safeLimit) : res.data;
  const lastItem = items[items.length - 1];
  const nextCursor =
    hasMore && lastItem?.created_at && lastItem?.id
      ? { createdAt: lastItem.created_at, id: lastItem.id }
      : null;
  return {
    ok: true,
    data: { items, nextCursor, hasMore },
    error: null,
  };
}

/**
 * Explicit on-demand refresh triggered ONLY when the user manually clicks Refresh.
 * Enforces the 15-second hard rate-limit floor and updates Local-First cache.
 */
export async function refreshSupabaseFeedOnDemand(
  limitCount = 25,
  viewerUserId?: string | null,
  friendIds?: ReadonlyArray<string>
): Promise<SupabaseResult<SupabasePostRecord[]> & { rateLimited: boolean }> {
  const safeLimit = Math.min(Math.max(1, Math.floor(limitCount)), 40);
  const viewerId = isRealAccountUid(viewerUserId) ? viewerUserId.trim() : null;
  const key = viewerId ? `posts:feed:${safeLimit}:${viewerId}` : `posts:feed:${safeLimit}:public`;
  const limited = isRateLimited(key, true);
  const res = await fetchSupabasePosts(safeLimit, {
    allowNetwork: true,
    forceRefresh: true,
    viewerUserId: viewerId,
    friendIds,
  });
  return { ...res, rateLimited: limited };
}

/**
 * Syncs profile + cached feed ONLY after an explicit Login event (rate-limited).
 */
export async function syncSupabaseOnLogin(
  profile: SupabaseProfileRecord
): Promise<SupabaseResult<{ profileSynced: boolean; postsCount: number }>> {
  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      data: { profileSynced: false, postsCount: 0 },
      error: { code: 'NOT_CONFIGURED', message: 'Supabase ยังไม่ได้ตั้งค่า' },
    };
  }
  if (!isRealAccountUid(profile.id)) {
    return {
      ok: false,
      data: { profileSynced: false, postsCount: 0 },
      error: { code: 'INVALID_UID', message: 'ไม่สามารถซิงก์บัญชี Guest / Placeholder ได้' },
    };
  }
  const loginSyncKey = `login-sync:${profile.id}`;
  if (isRateLimited(loginSyncKey, false)) {
    return { ok: true, data: { profileSynced: true, postsCount: 0 }, error: null };
  }
  lastNetworkFetchAt.set(loginSyncKey, Date.now());
  const [profRes, friendsRes] = await Promise.all([
    upsertSupabaseProfile(profile),
    fetchSupabaseFriendships(profile.id, { allowNetwork: true }),
  ]);
  const friendIds = getAcceptedFriendIdsFromRows(friendsRes.data, profile.id);
  const postsRes = await fetchSupabasePosts(25, {
    allowNetwork: true,
    viewerUserId: profile.id,
    friendIds,
  });
  const firstError = profRes.error || friendsRes.error || postsRes.error || null;
  if (firstError) logSupabaseDiagnostic('syncSupabaseOnLogin', firstError);
  return {
    ok: profRes.ok && postsRes.ok,
    data: { profileSynced: profRes.ok, postsCount: postsRes.data.length },
    error: firstError,
  };
}

export async function createSupabasePost(
  post: Omit<SupabasePostRecord, 'created_at'>
): Promise<SupabaseResult<SupabasePostRecord | null>> {
  if (!isRealAccountUid(post.author_id)) {
    return { ok: false, data: null, error: { code: 'INVALID_UID', message: 'ต้องเข้าสู่ระบบด้วยบัญชีจริงก่อนโพสต์ค่ะ' } };
  }
  const safeMedia = sanitizeMediaUrls(post.media_urls);
  const safeContent = typeof post.content === 'string' ? post.content.trim() : '';
  if (!safeContent && safeMedia.length === 0) {
    return {
      ok: false,
      data: null,
      error: {
        code: 'LOCAL_MEDIA_ONLY',
        message: 'โพสต์นี้มีเฉพาะสื่อในเครื่อง (blob/data) ที่ยังไม่อัปโหลดขึ้นคลาวด์ กรุณาเพิ่มข้อความเพื่อบันทึกขึ้น Supabase ค่ะ',
      },
    };
  }
  const safeAvatar =
    typeof post.author_avatar_url === 'string' && /^https?:\/\//i.test(post.author_avatar_url.trim())
      ? post.author_avatar_url.trim()
      : null;
  const safeAuthorName =
    typeof post.author_name === 'string' && post.author_name.trim()
      ? post.author_name.trim().slice(0, 120)
      : null;
  const safePrivacy =
    typeof post.privacy === 'string' && post.privacy.trim()
      ? post.privacy.trim().toLowerCase()
      : 'public';
  const optimistic: SupabasePostRecord = {
    id: typeof post.id === 'string' && post.id.trim() ? post.id.trim() : undefined,
    author_id: post.author_id.trim(),
    author_name: safeAuthorName,
    author_avatar_url: safeAvatar,
    content: safeContent,
    media_urls: safeMedia.length > 0 ? safeMedia : null,
    privacy: safePrivacy,
    created_at: new Date().toISOString(),
  };
  if (!supabase) {
    return { ok: false, data: null, error: { code: 'NOT_CONFIGURED', message: 'Supabase ยังไม่ได้ตั้งค่าตัวแปร VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY' } };
  }
  try {
    const { data, error } = await supabase
      .from('posts')
      .insert(optimistic)
      .select('id, author_id, author_name, author_avatar_url, content, media_urls, privacy, created_at')
      .maybeSingle();
    if (error) {
      const errInfo = toSupabaseError(error, 'POST_CREATE_ERROR');
      logSupabaseDiagnostic('createSupabasePost', errInfo);
      return { ok: false, data: null, error: errInfo };
    }
    const saved = (data as SupabasePostRecord | null) ?? optimistic;
    const isPublicPost = (saved.privacy || 'public').toLowerCase() === 'public';
    const keysToUpdate = [`posts:feed:25:${post.author_id}`];
    if (isPublicPost) {
      keysToUpdate.push('posts:feed:25:public', 'posts:public-only:25');
      lastNetworkFetchAt.delete('posts:public-only:25');
    }
    for (const cacheKey of keysToUpdate) {
      const cachedFeed = readStaleCache<SupabasePostRecord[]>(cacheKey) ?? [];
      writeCache(cacheKey, [saved, ...cachedFeed.filter((p) => p.id !== saved.id)].slice(0, 40));
    }
    return { ok: true, data: saved, error: null };
  } catch (err) {
    const errInfo = toSupabaseError(err, 'POST_CREATE_ERROR');
    logSupabaseDiagnostic('createSupabasePost', errInfo);
    return { ok: false, data: null, error: errInfo };
  }
}

// ============================================================================
// TABLE: `live_rooms` (Zero-Cost Live Directory + Realtime Sync)
// ============================================================================

const LIVE_ROOMS_CACHE_KEY = 'live_rooms:active';

async function fetchActiveLiveRoomsRaw(): Promise<SupabaseLiveRoomRecord[] | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('live_rooms')
      .select('id, host_id, host_name, host_avatar_url, title, category, stream_mode, youtube_url, is_live, viewer_count, started_at, updated_at')
      .eq('is_live', true)
      .order('started_at', { ascending: false })
      .limit(30);
    if (error) {
      logSupabaseDiagnostic('fetchActiveLiveRoomsRaw', toSupabaseError(error, 'LIVE_ROOMS_FETCH_ERROR'));
      return null;
    }
    if (!Array.isArray(data)) return [];
    const rows = data as SupabaseLiveRoomRecord[];
    writeCache(LIVE_ROOMS_CACHE_KEY, rows);
    return rows;
  } catch (err) {
    logSupabaseDiagnostic('fetchActiveLiveRoomsRaw', toSupabaseError(err, 'LIVE_ROOMS_FETCH_ERROR'));
    return null;
  }
}

export async function fetchSupabaseLiveRooms(
  options?: SupabaseReadOptions
): Promise<SupabaseLiveRoomRecord[]> {
  const res = await runCachedRateLimitedResult<SupabaseLiveRoomRecord[]>(
    LIVE_ROOMS_CACHE_KEY,
    [],
    options,
    async () => {
      const rows = await fetchActiveLiveRoomsRaw();
      if (rows === null) {
        return {
          ok: false,
          data: [],
          error: { code: 'LIVE_ROOMS_FETCH_ERROR', message: 'ไม่สามารถดึงรายการห้องไลฟ์สดได้' },
        };
      }
      return { ok: true, data: rows, error: null };
    }
  );
  return res.data;
}

export async function upsertSupabaseLiveRoom(
  room: SupabaseLiveRoomRecord
): Promise<SupabaseLiveRoomRecord | null> {
  if (!room.id || !room.host_id) return null;
  const nowIso = new Date().toISOString();
  const payload: SupabaseLiveRoomRecord = {
    ...room,
    started_at: room.started_at || nowIso,
    updated_at: nowIso,
  };
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('live_rooms')
      .upsert(payload, { onConflict: 'id' })
      .select()
      .maybeSingle();
    if (error) {
      logSupabaseDiagnostic('upsertSupabaseLiveRoom', toSupabaseError(error, 'LIVE_ROOM_UPSERT_ERROR'));
      return null;
    }
    const saved = (data as SupabaseLiveRoomRecord | null) ?? payload;
    const prev = readStaleCache<SupabaseLiveRoomRecord[]>(LIVE_ROOMS_CACHE_KEY) ?? [];
    const next = saved.is_live
      ? [saved, ...prev.filter((r) => r.id !== saved.id)]
      : prev.filter((r) => r.id !== saved.id);
    writeCache(LIVE_ROOMS_CACHE_KEY, next);
    return saved;
  } catch (err) {
    logSupabaseDiagnostic('upsertSupabaseLiveRoom', toSupabaseError(err, 'LIVE_ROOM_UPSERT_ERROR'));
    return null;
  }
}

export async function setSupabaseLiveRoomOffline(roomId: string): Promise<boolean> {
  if (!roomId) return false;
  const prev = readStaleCache<SupabaseLiveRoomRecord[]>(LIVE_ROOMS_CACHE_KEY) ?? [];
  writeCache(
    LIVE_ROOMS_CACHE_KEY,
    prev.filter((r) => r.id !== roomId)
  );
  if (!supabase) return false;
  try {
    const { error } = await supabase
      .from('live_rooms')
      .update({ is_live: false, updated_at: new Date().toISOString() })
      .eq('id', roomId);
    if (error) {
      logSupabaseDiagnostic('setSupabaseLiveRoomOffline', toSupabaseError(error, 'LIVE_ROOM_OFFLINE_ERROR'));
      return false;
    }
    return true;
  } catch (err) {
    logSupabaseDiagnostic('setSupabaseLiveRoomOffline', toSupabaseError(err, 'LIVE_ROOM_OFFLINE_ERROR'));
    return false;
  }
}

export function subscribeSupabaseLiveRooms(
  onUpdate: (rooms: SupabaseLiveRoomRecord[]) => void
): () => void {
  if (!supabase) return () => {};
  const sb = supabase;
  let disposed = false;
  let debounceTimer: number | null = null;

  const scheduleRefresh = () => {
    if (disposed) return;
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      void fetchActiveLiveRoomsRaw().then((rows) => {
        if (!disposed && rows) onUpdate(rows);
      });
    }, 350);
  };

  // Serve cached list immediately, then sync active rooms once on subscribe
  const cached = readStaleCache<SupabaseLiveRoomRecord[]>(LIVE_ROOMS_CACHE_KEY);
  if (cached && cached.length > 0) {
    onUpdate(cached);
  }
  void fetchActiveLiveRoomsRaw().then((rows) => {
    if (!disposed && rows) onUpdate(rows);
  });

  const channel = sb
    .channel('unisociety-live-rooms-changes')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'live_rooms' },
      () => {
        scheduleRefresh();
      }
    )
    .subscribe();

  return () => {
    disposed = true;
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    void sb.removeChannel(channel);
  };
}
