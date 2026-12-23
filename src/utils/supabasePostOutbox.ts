/**
 * supabasePostOutbox.ts
 * Small persistent localStorage outbox for Supabase post writes that fail due to offline
 * or transient network errors. Strictly skips non-retryable errors (42501 RLS, NOT_CONFIGURED,
 * INVALID_UID, LOCAL_MEDIA_ONLY) so permissions or missing env are surfaced clearly instead
 * of retrying endlessly.
 */

import {
  createSupabasePost,
  isSupabaseConfigured,
  sanitizeMediaUrls,
  upsertSupabaseProfile,
  type SupabaseErrorInfo,
  type SupabasePostRecord,
} from '../lib/supabaseClient';

export interface PendingSupabasePostItem {
  post: Omit<SupabasePostRecord, 'created_at'>;
  profileHint?: {
    username?: string;
    display_name?: string;
    role_title?: string;
    avatar_url?: string;
    auth_provider?: string;
  };
  attempts: number;
  lastErrorCode?: string;
  lastErrorMessage?: string;
  createdAt: number;
  nextRetryAt: number;
}

const OUTBOX_STORAGE_KEY = 'unisociety_sb_pending_posts_v1';
const MAX_OUTBOX_ITEMS = 30;
const MAX_ATTEMPTS = 8;

const NON_RETRYABLE_CODES = new Set([
  '42501',
  'PGRST301',
  'NOT_CONFIGURED',
  'INVALID_UID',
  'LOCAL_MEDIA_ONLY',
]);

export function isNonRetryableSupabaseError(error?: SupabaseErrorInfo | null): boolean {
  if (!error) return false;
  if (NON_RETRYABLE_CODES.has(error.code)) return true;
  if (/row-level security|permission denied|unauthorized/i.test(`${error.message} ${error.details ?? ''}`)) {
    return true;
  }
  return false;
}

export function loadPendingSupabasePosts(): PendingSupabasePostItem[] {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(OUTBOX_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is PendingSupabasePostItem =>
          Boolean(
            item &&
              typeof item === 'object' &&
              item.post &&
              typeof item.post.author_id === 'string' &&
              typeof item.createdAt === 'number'
          )
      )
      .slice(0, MAX_OUTBOX_ITEMS);
  } catch {
    return [];
  }
}

function savePendingSupabasePosts(items: PendingSupabasePostItem[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(OUTBOX_STORAGE_KEY, JSON.stringify(items.slice(0, MAX_OUTBOX_ITEMS)));
  } catch {
    // Ignore storage quota errors safely
  }
}

export function enqueuePendingSupabasePost(
  post: Omit<SupabasePostRecord, 'created_at'>,
  profileHint?: PendingSupabasePostItem['profileHint'],
  error?: SupabaseErrorInfo | null
): void {
  const safeMedia = sanitizeMediaUrls(post.media_urls);
  const safeContent = typeof post.content === 'string' ? post.content.trim() : '';
  if (!safeContent && safeMedia.length === 0) return;

  const existing = loadPendingSupabasePosts();
  const postId = typeof post.id === 'string' ? post.id.trim() : '';
  const deduped = postId
    ? existing.filter((item) => item.post.id !== postId)
    : existing;

  const now = Date.now();
  const nextItem: PendingSupabasePostItem = {
    post: {
      ...post,
      content: safeContent,
      media_urls: safeMedia.length > 0 ? safeMedia : null,
    },
    profileHint,
    attempts: 1,
    lastErrorCode: error?.code,
    lastErrorMessage: error?.message,
    createdAt: now,
    nextRetryAt: now + 15_000,
  };
  savePendingSupabasePosts([nextItem, ...deduped]);
}

let flushInFlight: Promise<{ flushed: number; remaining: number; lastError: SupabaseErrorInfo | null }> | null =
  null;

export async function flushPendingSupabasePosts(
  ignoreBackoff = false
): Promise<{ flushed: number; remaining: number; lastError: SupabaseErrorInfo | null }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { flushed: 0, remaining: loadPendingSupabasePosts().length, lastError: null };
  }
  if (!isSupabaseConfigured()) {
    return { flushed: 0, remaining: loadPendingSupabasePosts().length, lastError: null };
  }
  if (flushInFlight) return flushInFlight;

  flushInFlight = (async () => {
    const queue = loadPendingSupabasePosts();
    if (queue.length === 0) {
      return { flushed: 0, remaining: 0, lastError: null };
    }
    const now = Date.now();
    const kept: PendingSupabasePostItem[] = [];
    let flushed = 0;
    let lastError: SupabaseErrorInfo | null = null;

    for (const item of queue) {
      if (!ignoreBackoff && item.nextRetryAt > now) {
        kept.push(item);
        continue;
      }

      if (item.profileHint) {
        const profRes = await upsertSupabaseProfile({
          id: item.post.author_id,
          username: item.profileHint.username,
          display_name: item.profileHint.display_name,
          role_title: item.profileHint.role_title,
          avatar_url: item.profileHint.avatar_url,
          auth_provider: item.profileHint.auth_provider,
        });
        if (!profRes.ok && profRes.error) {
          lastError = profRes.error;
        }
      }

      const res = await createSupabasePost(item.post);
      if (res.ok) {
        flushed += 1;
        continue;
      }

      lastError = res.error ?? lastError;
      if (isNonRetryableSupabaseError(res.error) || item.attempts >= MAX_ATTEMPTS) {
        // Drop permanent failures from retry loop so we never spam Supabase; error is surfaced via lastError
        continue;
      }

      const nextAttempts = item.attempts + 1;
      const backoffMs = Math.min(10 * 60 * 1000, 15_000 * Math.pow(2, Math.min(nextAttempts, 5)));
      kept.push({
        ...item,
        attempts: nextAttempts,
        lastErrorCode: res.error?.code,
        lastErrorMessage: res.error?.message,
        nextRetryAt: now + backoffMs,
      });
    }

    savePendingSupabasePosts(kept);
    return { flushed, remaining: kept.length, lastError };
  })();

  try {
    return await flushInFlight;
  } finally {
    flushInFlight = null;
  }
}
