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
  media_urls?: string[] | null;
  privacy?: string | null;
  created_at?: string;
}

export interface SupabaseReadOptions {
  /** Only allow network fetch on explicit user action (login / manual refresh). Defaults to false to protect Guest loads. */
  allowNetwork?: boolean;
  /** Bypass standard 5-minute cache TTL (still respects 15-second hard rate-limit floor). */
  forceRefresh?: boolean;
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

async function runCachedRateLimitedQuery<T>(
  cacheKey: string,
  fallbackValue: T,
  options: SupabaseReadOptions | undefined,
  fetcher: () => Promise<T | null>
): Promise<T> {
  const allowNetwork = Boolean(options?.allowNetwork);
  const forceRefresh = Boolean(options?.forceRefresh);

  // 1. Always serve fresh Local-First cache unless manual forceRefresh is requested
  if (!forceRefresh) {
    const fresh = readCache<T>(cacheKey);
    if (fresh !== null) return fresh;
  }

  // 2. Guest / non-network mode OR unconfigured Supabase: NEVER hit network
  if (!allowNetwork || !supabase) {
    const stale = readStaleCache<T>(cacheKey);
    return stale !== null ? stale : fallbackValue;
  }

  // 3. Hard Rate-Limit Guard (protects Supabase Free Tier from burst queries)
  if (isRateLimited(cacheKey, forceRefresh)) {
    const stale = readStaleCache<T>(cacheKey);
    return stale !== null ? stale : fallbackValue;
  }

  // 4. Deduplicate concurrent identical requests
  const existing = inFlightRequests.get(cacheKey) as Promise<T> | undefined;
  if (existing) return existing;

  lastNetworkFetchAt.set(cacheKey, Date.now());
  const promise = (async (): Promise<T> => {
    try {
      const result = await fetcher();
      if (result !== null) {
        writeCache(cacheKey, result);
        return result;
      }
      const stale = readStaleCache<T>(cacheKey);
      return stale !== null ? stale : fallbackValue;
    } catch {
      const stale = readStaleCache<T>(cacheKey);
      return stale !== null ? stale : fallbackValue;
    } finally {
      inFlightRequests.delete(cacheKey);
    }
  })();

  inFlightRequests.set(cacheKey, promise);
  return promise;
}

// ============================================================================
// TABLE: `profiles`
// ============================================================================

export async function fetchSupabaseProfile(
  userId: string,
  options?: SupabaseReadOptions
): Promise<SupabaseProfileRecord | null> {
  if (!userId) return null;
  return runCachedRateLimitedQuery<SupabaseProfileRecord | null>(
    `profile:${userId}`,
    null,
    options,
    async () => {
      if (!supabase) return null;
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();
      if (error) return null;
      return (data as SupabaseProfileRecord | null) ?? null;
    }
  );
}

export async function upsertSupabaseProfile(
  profile: SupabaseProfileRecord
): Promise<SupabaseProfileRecord | null> {
  if (!profile.id) return null;
  const payload: SupabaseProfileRecord = {
    ...profile,
    updated_at: new Date().toISOString(),
  };
  writeCache(`profile:${profile.id}`, payload);
  if (!supabase) return payload;
  try {
    const { data, error } = await supabase
      .from('profiles')
      .upsert(payload, { onConflict: 'id' })
      .select()
      .maybeSingle();
    if (error) return null;
    const saved = (data as SupabaseProfileRecord | null) ?? payload;
    writeCache(`profile:${profile.id}`, saved);
    return saved;
  } catch {
    return null;
  }
}

// ============================================================================
// TABLE: `friendships`
// ============================================================================

export async function fetchSupabaseFriendships(
  userId: string,
  options?: SupabaseReadOptions
): Promise<SupabaseFriendshipRecord[]> {
  if (!userId) return [];
  return runCachedRateLimitedQuery<SupabaseFriendshipRecord[]>(
    `friendships:${userId}`,
    [],
    options,
    async () => {
      if (!supabase) return null;
      const { data, error } = await supabase
        .from('friendships')
        .select('*')
        .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
        .order('created_at', { ascending: false })
        .limit(100);
      if (error || !Array.isArray(data)) return null;
      return data as SupabaseFriendshipRecord[];
    }
  );
}

export async function requestSupabaseFriendship(
  requesterId: string,
  addresseeId: string
): Promise<SupabaseFriendshipRecord | null> {
  if (!supabase || !requesterId || !addresseeId || requesterId === addresseeId) return null;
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
      .select()
      .maybeSingle();
    if (error) return null;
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
    }
    return saved;
  } catch {
    return null;
  }
}

export async function updateSupabaseFriendshipStatus(
  requesterId: string,
  addresseeId: string,
  status: SupabaseFriendshipRecord['status']
): Promise<boolean> {
  if (!supabase || !requesterId || !addresseeId) return false;
  try {
    const { error } = await supabase
      .from('friendships')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('requester_id', requesterId)
      .eq('addressee_id', addresseeId);
    return !error;
  } catch {
    return false;
  }
}

// ============================================================================
// TABLE: `posts`
// ============================================================================

export async function fetchSupabasePosts(
  limitCount = 25,
  options?: SupabaseReadOptions
): Promise<SupabasePostRecord[]> {
  const safeLimit = Math.min(Math.max(1, Math.floor(limitCount)), 40);
  return runCachedRateLimitedQuery<SupabasePostRecord[]>(
    `posts:feed:${safeLimit}`,
    [],
    options,
    async () => {
      if (!supabase) return null;
      const { data, error } = await supabase
        .from('posts')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(safeLimit);
      if (error || !Array.isArray(data)) return null;
      return data as SupabasePostRecord[];
    }
  );
}

/**
 * Explicit on-demand refresh triggered ONLY when the user manually clicks Refresh.
 * Enforces the 15-second hard rate-limit floor and updates Local-First cache.
 */
export async function refreshSupabaseFeedOnDemand(
  limitCount = 25
): Promise<{ posts: SupabasePostRecord[]; rateLimited: boolean }> {
  const safeLimit = Math.min(Math.max(1, Math.floor(limitCount)), 40);
  const key = `posts:feed:${safeLimit}`;
  const limited = isRateLimited(key, true);
  const posts = await fetchSupabasePosts(safeLimit, {
    allowNetwork: true,
    forceRefresh: true,
  });
  return { posts, rateLimited: limited };
}

/**
 * Syncs profile + cached feed ONLY after an explicit Login event (rate-limited).
 */
export async function syncSupabaseOnLogin(profile: SupabaseProfileRecord): Promise<void> {
  if (!isSupabaseConfigured() || !profile.id) return;
  const loginSyncKey = `login-sync:${profile.id}`;
  if (isRateLimited(loginSyncKey, false)) return;
  lastNetworkFetchAt.set(loginSyncKey, Date.now());
  await Promise.allSettled([
    upsertSupabaseProfile(profile),
    fetchSupabaseFriendships(profile.id, { allowNetwork: true }),
    fetchSupabasePosts(25, { allowNetwork: true }),
  ]);
}

export async function createSupabasePost(
  post: Omit<SupabasePostRecord, 'created_at'>
): Promise<SupabasePostRecord | null> {
  if (!post.author_id) return null;
  const optimistic: SupabasePostRecord = {
    ...post,
    created_at: new Date().toISOString(),
  };
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from('posts')
      .insert(optimistic)
      .select()
      .maybeSingle();
    if (error) return null;
    const saved = (data as SupabasePostRecord | null) ?? optimistic;
    const cachedFeed = readStaleCache<SupabasePostRecord[]>('posts:feed:25') ?? [];
    writeCache('posts:feed:25', [saved, ...cachedFeed.filter((p) => p.id !== saved.id)].slice(0, 40));
    return saved;
  } catch {
    return null;
  }
}
