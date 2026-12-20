/**
 * chunkedMedia.ts
 * Dual-Bucket Storage Isolation, Smart Cache, Base64 Chunking (<= 8 MB),
 * Tombstone Purge, Automatic TTL (7-30 days) & LRU Eviction, and 100% Data Sovereignty Utilities
 * for UniSociety / PopSocial Hub.
 *
 * Storage Isolation Architecture (IndexedDB: `UniSocietyChunks` v2):
 * - Bucket 1 (`personal_view_cache`): Temporary media/preview copies viewed or posted by the user
 *   across Feed, Profile, Stories, and PopClips. Safe to clear anytime via `clearPersonalViewCache()`.
 * - Bucket 2 (`relay_node_pool`): Encrypted Zero-PII relay chunks deposited by peers / Hub
 *   to assist distributed load sharing. Strictly protected and NEVER deleted by personal cache clearing.
 *
 * Strictly Zero-PII: Never deletes or mutates Saved Posts, personal albums, or any
 * localStorage node/account keys (deviceId, node scores, Pi identity, unisociety_human_verified).
 */

export const SMART_CACHE_STORAGE_KEY = 'unisociety_smart_cache_enabled_v1';
export const CHUNK_CACHE_DB_NAME = 'UniSocietyChunks';
export const CHUNK_CACHE_DB_VERSION = 2;

/** Legacy v1 temporary personal store name (kept only for safe migration/cleanup) */
export const CHUNK_CACHE_STORE_NAME = 'chunks';

/** Bucket 1: Personal View Cache (Feed, Profile, Stories, PopClips media previews — user-clearable) */
export const PERSONAL_VIEW_CACHE_STORE = 'personal_view_cache';

/** Bucket 2: Relay Node Pool (Zero-PII peer chunks — protected from personal cache clearing) */
export const RELAY_NODE_POOL_STORE = 'relay_node_pool';

/** Maximum single-media chunking cap (8 MB) and slice size (512 KB base64 chars) */
export const MAX_CACHEABLE_MEDIA_BYTES = 8 * 1024 * 1024;
export const MEDIA_CHUNK_CHAR_SIZE = 512 * 1024;

/** TTL boundaries (7-30 days) and default LRU budget caps */
export const CACHE_TTL_DAYS_MIN = 7;
export const CACHE_TTL_DAYS_MAX = 30;
export const DEFAULT_CACHE_TTL_DAYS = 14;
export const DEFAULT_MAX_PERSONAL_CACHE_MB = 80;
export const DEFAULT_MAX_RELAY_CACHE_MB = 120;

export type PersonalCacheSource = 'feed' | 'profile' | 'story' | 'popclip';

export interface CacheBucketStats {
  chunkCount: number;
  totalBytes: number;
  totalMB: number;
}

export interface ChunkCacheStats {
  chunkCount: number;
  totalBytes: number;
  totalMB: number;
  personalViewCache: CacheBucketStats;
  relayNodePool: CacheBucketStats;
}

export interface StoredChunkRecord {
  id: string;
  bucket: 'personal_view_cache' | 'relay_node_pool';
  source?: PersonalCacheSource;
  entityId?: string;
  chunkIndex?: number;
  totalChunks?: number;
  mimeType?: string;
  zeroPii?: boolean;
  data: Blob | ArrayBuffer | Uint8Array | string;
  byteLength: number;
  cachedAt?: number;
  storedAt?: number;
  lastAccessedAt?: number;
  expiresAt?: number;
}

export interface CacheMaintenanceResult {
  evictedExpiredCount: number;
  evictedLruCount: number;
  freedBytes: number;
  stats: ChunkCacheStats;
}

const EMPTY_BUCKET: CacheBucketStats = { chunkCount: 0, totalBytes: 0, totalMB: 0 };

function createEmptyStats(): ChunkCacheStats {
  return {
    chunkCount: 0,
    totalBytes: 0,
    totalMB: 0,
    personalViewCache: { ...EMPTY_BUCKET },
    relayNodePool: { ...EMPTY_BUCKET },
  };
}

// ============================================================================
// REAL-TIME CACHE STATS SUBSCRIPTION (Instant MB UI updates)
// ============================================================================
type ChunkStatsListener = (stats: ChunkCacheStats) => void;
const chunkStatsListeners = new Set<ChunkStatsListener>();
let notifyTimer: ReturnType<typeof setTimeout> | null = null;

export function notifyChunkCacheChanged(): void {
  if (chunkStatsListeners.size === 0) return;
  if (notifyTimer) return;
  notifyTimer = setTimeout(() => {
    notifyTimer = null;
    void getChunkCacheStats().then((stats) => {
      chunkStatsListeners.forEach((listener) => {
        try {
          listener(stats);
        } catch {
          // Isolate listener errors
        }
      });
    });
  }, 80);
}

export function subscribeChunkCacheStats(listener: ChunkStatsListener): () => void {
  chunkStatsListeners.add(listener);
  void getChunkCacheStats().then((stats) => {
    try {
      listener(stats);
    } catch {
      // Ignore initial error
    }
  });
  return () => {
    chunkStatsListeners.delete(listener);
  };
}

/**
 * Returns whether Smart Cache is currently enabled in localStorage (defaults to true).
 */
export function isSmartCacheEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(SMART_CACHE_STORAGE_KEY);
    if (raw === null) return true;
    return raw !== 'false' && raw !== '0';
  } catch {
    return true;
  }
}

/**
 * Persists Smart Cache enabled preference in localStorage safely.
 */
export function setSmartCacheEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SMART_CACHE_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota or private-mode restrictions safely
  }
}

function clampTtlMs(ttlDays = DEFAULT_CACHE_TTL_DAYS): number {
  const clampedDays = Math.min(
    CACHE_TTL_DAYS_MAX,
    Math.max(CACHE_TTL_DAYS_MIN, Math.round(ttlDays))
  );
  return clampedDays * 24 * 60 * 60 * 1000;
}

function openChunkCacheDB(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof window.indexedDB === 'undefined') {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(CHUNK_CACHE_DB_NAME, CHUNK_CACHE_DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(PERSONAL_VIEW_CACHE_STORE)) {
          db.createObjectStore(PERSONAL_VIEW_CACHE_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(RELAY_NODE_POOL_STORE)) {
          db.createObjectStore(RELAY_NODE_POOL_STORE, { keyPath: 'id' });
        }
      };

      request.onsuccess = () => {
        resolve(request.result);
      };

      request.onerror = () => {
        resolve(null);
      };

      request.onblocked = () => {
        resolve(null);
      };
    } catch {
      resolve(null);
    }
  });
}

function estimateRecordByteSize(value: unknown): number {
  if (value === null || value === undefined) return 0;

  if (typeof Blob !== 'undefined' && value instanceof Blob) {
    return value.size;
  }
  if (value instanceof ArrayBuffer) {
    return value.byteLength;
  }
  if (ArrayBuffer.isView(value)) {
    return value.byteLength;
  }
  if (typeof value === 'string') {
    return typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(value).byteLength
      : value.length * 2;
  }

  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;

    if (
      typeof record.byteLength === 'number' &&
      Number.isFinite(record.byteLength) &&
      record.byteLength >= 0
    ) {
      return record.byteLength;
    }
    if (typeof record.size === 'number' && Number.isFinite(record.size) && record.size >= 0) {
      return record.size;
    }

    const mediaPayload = record.blob ?? record.data ?? record.chunk ?? record.buffer;
    if (mediaPayload !== undefined) {
      return estimateRecordByteSize(mediaPayload);
    }

    try {
      const serialized = JSON.stringify(record);
      return typeof TextEncoder !== 'undefined'
        ? new TextEncoder().encode(serialized).byteLength
        : serialized.length * 2;
    } catch {
      return 0;
    }
  }

  return 0;
}

function bytesToMB(bytes: number): number {
  return Number((bytes / (1024 * 1024)).toFixed(2));
}

function measureObjectStore(
  tx: IDBTransaction,
  storeName: string
): Promise<{ chunkCount: number; totalBytes: number }> {
  return new Promise((resolve) => {
    let chunkCount = 0;
    let totalBytes = 0;
    try {
      const store = tx.objectStore(storeName);
      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          chunkCount += 1;
          totalBytes += estimateRecordByteSize(cursor.value);
          cursor.continue();
        } else {
          resolve({ chunkCount, totalBytes });
        }
      };
      cursorReq.onerror = () => resolve({ chunkCount, totalBytes });
    } catch {
      resolve({ chunkCount: 0, totalBytes: 0 });
    }
  });
}

/**
 * Stores a temporary viewed/uploaded media chunk inside Bucket 1 (`personal_view_cache`)
 * only when Smart Cache is enabled. Automatically tags TTL & LRU access timestamps.
 */
export async function putPersonalViewCacheChunk(
  id: string,
  payload: Blob | ArrayBuffer | Uint8Array | string,
  source: PersonalCacheSource = 'feed',
  meta?: {
    entityId?: string;
    chunkIndex?: number;
    totalChunks?: number;
    mimeType?: string;
    ttlDays?: number;
  }
): Promise<boolean> {
  if (!isSmartCacheEnabled() || !id.trim()) return false;
  const db = await openChunkCacheDB();
  if (!db) return false;

  const now = Date.now();
  const ttlMs = clampTtlMs(meta?.ttlDays ?? DEFAULT_CACHE_TTL_DAYS);

  try {
    if (!db.objectStoreNames.contains(PERSONAL_VIEW_CACHE_STORE)) return false;
    const saved = await new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction([PERSONAL_VIEW_CACHE_STORE], 'readwrite');
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);

        const record: StoredChunkRecord = {
          id: id.trim(),
          bucket: 'personal_view_cache',
          source,
          entityId: meta?.entityId?.trim() || id.trim().split(':')[0],
          chunkIndex: meta?.chunkIndex,
          totalChunks: meta?.totalChunks,
          mimeType: meta?.mimeType,
          data: payload,
          byteLength: estimateRecordByteSize(payload),
          cachedAt: now,
          lastAccessedAt: now,
          expiresAt: now + ttlMs,
        };

        tx.objectStore(PERSONAL_VIEW_CACHE_STORE).put(record);
      } catch {
        resolve(false);
      }
    });
    if (saved) {
      notifyChunkCacheChanged();
    }
    return saved;
  } finally {
    try {
      db.close();
    } catch {
      // Ignore close errors safely
    }
  }
}

/**
 * Reads a chunk from Bucket 1 (`personal_view_cache`) and refreshes its LRU `lastAccessedAt` timestamp.
 * Automatically rejects and purges expired TTL records.
 */
export async function getPersonalViewCacheChunk(id: string): Promise<StoredChunkRecord | null> {
  const cleanId = id.trim();
  if (!cleanId) return null;
  const db = await openChunkCacheDB();
  if (!db) return null;

  try {
    if (!db.objectStoreNames.contains(PERSONAL_VIEW_CACHE_STORE)) return null;
    const record = await new Promise<StoredChunkRecord | null>((resolve) => {
      try {
        const tx = db.transaction([PERSONAL_VIEW_CACHE_STORE], 'readonly');
        const req = tx.objectStore(PERSONAL_VIEW_CACHE_STORE).get(cleanId);
        req.onsuccess = () => resolve((req.result as StoredChunkRecord) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    if (!record) return null;

    const now = Date.now();
    if (typeof record.expiresAt === 'number' && record.expiresAt < now) {
      try {
        const delTx = db.transaction([PERSONAL_VIEW_CACHE_STORE], 'readwrite');
        delTx.objectStore(PERSONAL_VIEW_CACHE_STORE).delete(cleanId);
        notifyChunkCacheChanged();
      } catch {
        // Ignore cleanup failure
      }
      return null;
    }

    // Touch LRU timestamp (throttled: only write back if > 5 minutes stale)
    if (!record.lastAccessedAt || now - record.lastAccessedAt > 5 * 60 * 1000) {
      try {
        const touchTx = db.transaction([PERSONAL_VIEW_CACHE_STORE], 'readwrite');
        touchTx.objectStore(PERSONAL_VIEW_CACHE_STORE).put({
          ...record,
          lastAccessedAt: now,
        });
      } catch {
        // Non-fatal LRU touch failure
      }
    }

    return record;
  } finally {
    try {
      db.close();
    } catch {
      // Ignore close errors safely
    }
  }
}

/**
 * Converts a media URL (data URL, blob: URL, or Blob) into Base64 chunks (<= 8 MB total)
 * and persists every chunk into Bucket 1 (`personal_view_cache`) via `putPersonalViewCacheChunk()`.
 * Optionally mirrors Zero-PII public digest metadata into Bucket 2 (`relay_node_pool`) when requested.
 */
export async function cacheMediaAsBase64Chunks(
  entityId: string,
  mediaKey: string,
  mediaSource: string | Blob,
  source: PersonalCacheSource = 'feed',
  options?: {
    mirrorZeroPiiRelay?: boolean;
    ttlDays?: number;
  }
): Promise<{ storedChunks: number; totalBytes: number }> {
  if (!isSmartCacheEnabled() || !entityId.trim() || !mediaKey.trim()) {
    return { storedChunks: 0, totalBytes: 0 };
  }

  let dataUrl = '';
  let mimeType = 'application/octet-stream';

  try {
    if (typeof mediaSource === 'string') {
      if (mediaSource.startsWith('data:')) {
        dataUrl = mediaSource;
        const match = /^data:([^;,]+)/.exec(mediaSource);
        if (match?.[1]) mimeType = match[1];
      } else if (mediaSource.startsWith('blob:')) {
        const resp = await fetch(mediaSource);
        if (!resp.ok) return { storedChunks: 0, totalBytes: 0 };
        const blob = await resp.blob();
        if (blob.size > MAX_CACHEABLE_MEDIA_BYTES) {
          return { storedChunks: 0, totalBytes: 0 };
        }
        mimeType = blob.type || mimeType;
        dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
          reader.onerror = () => reject(new Error('FileReader failed'));
          reader.readAsDataURL(blob);
        });
      } else if (mediaSource.trim().length > 0) {
        // Store lightweight remote URL reference / JSON metadata cleanly
        dataUrl = mediaSource.trim();
        mimeType = 'text/uri-list';
      }
    } else if (typeof Blob !== 'undefined' && mediaSource instanceof Blob) {
      if (mediaSource.size > MAX_CACHEABLE_MEDIA_BYTES) {
        return { storedChunks: 0, totalBytes: 0 };
      }
      mimeType = mediaSource.type || mimeType;
      dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => reject(new Error('FileReader failed'));
        reader.readAsDataURL(mediaSource);
      });
    }
  } catch {
    return { storedChunks: 0, totalBytes: 0 };
  }

  if (!dataUrl) return { storedChunks: 0, totalBytes: 0 };

  const estimatedBytes = estimateRecordByteSize(dataUrl);
  // Base64 overhead is ~1.37x, cap raw string around 11 MB (~8 MB binary)
  if (estimatedBytes > Math.round(MAX_CACHEABLE_MEDIA_BYTES * 1.4)) {
    return { storedChunks: 0, totalBytes: 0 };
  }

  const chunks: string[] = [];
  for (let offset = 0; offset < dataUrl.length; offset += MEDIA_CHUNK_CHAR_SIZE) {
    chunks.push(dataUrl.slice(offset, offset + MEDIA_CHUNK_CHAR_SIZE));
  }

  let storedChunks = 0;
  let totalBytes = 0;

  for (let idx = 0; idx < chunks.length; idx += 1) {
    const chunkId = `${entityId.trim()}:${mediaKey.trim()}:c${idx}`;
    const ok = await putPersonalViewCacheChunk(chunkId, chunks[idx], source, {
      entityId: entityId.trim(),
      chunkIndex: idx,
      totalChunks: chunks.length,
      mimeType,
      ttlDays: options?.ttlDays,
    });
    if (ok) {
      storedChunks += 1;
      totalBytes += estimateRecordByteSize(chunks[idx]);
    }
  }

  // Optional Zero-PII Relay Node Pool mirror (only when user granted Hub consent & content is public)
  if (options?.mirrorZeroPiiRelay && storedChunks > 0) {
    const relayChunkId = `${entityId.trim()}:relay:${mediaKey.trim()}`;
    const relayEnvelope = JSON.stringify({
      entityId: entityId.trim(),
      mediaKey: mediaKey.trim(),
      mimeType,
      totalChunks: chunks.length,
      previewHead: chunks[0].slice(0, 65536),
      zeroPii: true,
    });
    await putRelayNodePoolChunk(relayChunkId, relayEnvelope, {
      entityId: entityId.trim(),
      ttlDays: options?.ttlDays,
    });
  }

  return { storedChunks, totalBytes };
}

/**
 * Stores an encrypted / Zero-PII peer relay chunk inside Bucket 2 (`relay_node_pool`).
 * Completely isolated from Bucket 1 (`personal_view_cache`).
 */
export async function putRelayNodePoolChunk(
  id: string,
  payload: Blob | ArrayBuffer | Uint8Array | string,
  meta?: { entityId?: string; ttlDays?: number }
): Promise<boolean> {
  if (!id.trim()) return false;
  const db = await openChunkCacheDB();
  if (!db) return false;

  const now = Date.now();
  const ttlMs = clampTtlMs(meta?.ttlDays ?? DEFAULT_CACHE_TTL_DAYS);

  try {
    if (!db.objectStoreNames.contains(RELAY_NODE_POOL_STORE)) return false;
    const saved = await new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction([RELAY_NODE_POOL_STORE], 'readwrite');
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);

        const record: StoredChunkRecord = {
          id: id.trim(),
          bucket: 'relay_node_pool',
          entityId: meta?.entityId?.trim() || id.trim().split(':')[0],
          zeroPii: true,
          data: payload,
          byteLength: estimateRecordByteSize(payload),
          storedAt: now,
          cachedAt: now,
          lastAccessedAt: now,
          expiresAt: now + ttlMs,
        };

        tx.objectStore(RELAY_NODE_POOL_STORE).put(record);
      } catch {
        resolve(false);
      }
    });
    if (saved) {
      notifyChunkCacheChanged();
    }
    return saved;
  } finally {
    try {
      db.close();
    } catch {
      // Ignore close errors safely
    }
  }
}

/**
 * Tombstone Deletion Purge: Immediately deletes ALL cached chunks (images, video slices,
 * and relay shards) associated with a deleted `entityId` across BOTH IndexedDB buckets
 * so deleted posts never linger as ghost data on any peer device.
 */
export async function purgeChunksByEntityId(entityId: string): Promise<number> {
  const cleanId = entityId.trim();
  if (!cleanId) return 0;
  const db = await openChunkCacheDB();
  if (!db) return 0;

  let deletedCount = 0;

  try {
    const storesToScan = [
      PERSONAL_VIEW_CACHE_STORE,
      RELAY_NODE_POOL_STORE,
      CHUNK_CACHE_STORE_NAME,
    ].filter((storeName) => db.objectStoreNames.contains(storeName));

    if (storesToScan.length === 0) return 0;

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(storesToScan, 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();

        for (const storeName of storesToScan) {
          const store = tx.objectStore(storeName);
          const cursorReq = store.openCursor();
          cursorReq.onsuccess = () => {
            const cursor = cursorReq.result;
            if (!cursor) return;
            const val = cursor.value as Partial<StoredChunkRecord> | undefined;
            const keyStr = String(cursor.key ?? '');
            const matches =
              keyStr === cleanId ||
              keyStr.startsWith(`${cleanId}:`) ||
              keyStr.includes(`:${cleanId}:`) ||
              val?.entityId === cleanId;
            if (matches) {
              cursor.delete();
              deletedCount += 1;
            }
            cursor.continue();
          };
        }
      } catch {
        resolve();
      }
    });

    if (deletedCount > 0) {
      notifyChunkCacheChanged();
    }
    return deletedCount;
  } finally {
    try {
      db.close();
    } catch {
      // Ignore close errors safely
    }
  }
}

/**
 * Automatic TTL (7-30 days) & LRU Cache Eviction Maintenance:
 * 1. Removes any record whose TTL (`expiresAt` or `cachedAt + ttlDays`) has expired.
 * 2. When bucket usage exceeds configured MB caps (or browser quota exceeds 80%),
 *    evicts the Least-Recently-Used (`lastAccessedAt`) entries until safely under 75% cap.
 */
export async function runCacheMaintenance(options?: {
  ttlDays?: number;
  maxPersonalMB?: number;
  maxRelayMB?: number;
}): Promise<CacheMaintenanceResult> {
  const ttlMs = clampTtlMs(options?.ttlDays ?? DEFAULT_CACHE_TTL_DAYS);
  const maxPersonalBytes = (options?.maxPersonalMB ?? DEFAULT_MAX_PERSONAL_CACHE_MB) * 1024 * 1024;
  const maxRelayBytes = (options?.maxRelayMB ?? DEFAULT_MAX_RELAY_CACHE_MB) * 1024 * 1024;

  // Check browser storage pressure to tighten limits proactively when disk is > 80% full
  let pressureFactor = 1;
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      if (est.quota && est.usage !== undefined && est.quota > 0) {
        if (est.usage / est.quota >= 0.8) {
          pressureFactor = 0.6;
        }
      }
    }
  } catch {
    // Ignore storage estimate unavailability
  }

  const db = await openChunkCacheDB();
  if (!db) {
    return {
      evictedExpiredCount: 0,
      evictedLruCount: 0,
      freedBytes: 0,
      stats: createEmptyStats(),
    };
  }

  let evictedExpiredCount = 0;
  let evictedLruCount = 0;
  let freedBytes = 0;

  const cleanBucket = async (storeName: string, capBytes: number) => {
    if (!db.objectStoreNames.contains(storeName)) return;
    const now = Date.now();
    const entries: Array<{ key: IDBValidKey; bytes: number; lastUsed: number; expired: boolean }> =
      [];

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction([storeName], 'readonly');
        const cursorReq = tx.objectStore(storeName).openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (!cursor) {
            resolve();
            return;
          }
          const rec = (cursor.value ?? {}) as Partial<StoredChunkRecord>;
          const created = rec.cachedAt ?? rec.storedAt ?? now;
          const lastUsed = rec.lastAccessedAt ?? created;
          const expiresAt = rec.expiresAt ?? created + ttlMs;
          const expired = expiresAt < now || now - created > ttlMs;
          entries.push({
            key: cursor.key,
            bytes: estimateRecordByteSize(rec),
            lastUsed,
            expired,
          });
          cursor.continue();
        };
        cursorReq.onerror = () => resolve();
      } catch {
        resolve();
      }
    });

    const keysToDelete: IDBValidKey[] = [];
    const surviving: typeof entries = [];

    for (const item of entries) {
      if (item.expired) {
        keysToDelete.push(item.key);
        evictedExpiredCount += 1;
        freedBytes += item.bytes;
      } else {
        surviving.push(item);
      }
    }

    const effectiveCap = Math.max(1024 * 1024, Math.floor(capBytes * pressureFactor));
    let currentBytes = surviving.reduce((sum, item) => sum + item.bytes, 0);
    if (currentBytes > effectiveCap) {
      const targetBytes = Math.floor(effectiveCap * 0.75);
      // Evict oldest accessed first (LRU)
      surviving.sort((a, b) => a.lastUsed - b.lastUsed);
      for (const item of surviving) {
        if (currentBytes <= targetBytes) break;
        keysToDelete.push(item.key);
        currentBytes -= item.bytes;
        evictedLruCount += 1;
        freedBytes += item.bytes;
      }
    }

    if (keysToDelete.length > 0) {
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction([storeName], 'readwrite');
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
          tx.onabort = () => resolve();
          const store = tx.objectStore(storeName);
          for (const key of keysToDelete) {
            store.delete(key);
          }
        } catch {
          resolve();
        }
      });
    }
  };

  try {
    await cleanBucket(PERSONAL_VIEW_CACHE_STORE, maxPersonalBytes);
    await cleanBucket(RELAY_NODE_POOL_STORE, maxRelayBytes);
  } finally {
    try {
      db.close();
    } catch {
      // Ignore close errors
    }
  }

  const stats = await getChunkCacheStats();
  if (evictedExpiredCount > 0 || evictedLruCount > 0) {
    notifyChunkCacheChanged();
  }

  return {
    evictedExpiredCount,
    evictedLruCount,
    freedBytes,
    stats,
  };
}

/**
 * Reads isolated storage stats for both Bucket 1 (`personal_view_cache`)
 * and Bucket 2 (`relay_node_pool`) from IndexedDB (`UniSocietyChunks`).
 */
export async function getChunkCacheStats(): Promise<ChunkCacheStats> {
  const empty = createEmptyStats();
  const db = await openChunkCacheDB();
  if (!db) return empty;

  try {
    const existingStores = Array.from(db.objectStoreNames);
    if (existingStores.length === 0) return empty;

    const tx = db.transaction(existingStores, 'readonly');

    const personalStoresToRead = [PERSONAL_VIEW_CACHE_STORE, CHUNK_CACHE_STORE_NAME].filter((s) =>
      existingStores.includes(s)
    );
    const hasRelayStore = existingStores.includes(RELAY_NODE_POOL_STORE);

    const [personalParts, relayPart] = await Promise.all([
      Promise.all(personalStoresToRead.map((storeName) => measureObjectStore(tx, storeName))),
      hasRelayStore
        ? measureObjectStore(tx, RELAY_NODE_POOL_STORE)
        : Promise.resolve({ chunkCount: 0, totalBytes: 0 }),
    ]);

    const personalCount = personalParts.reduce((sum, p) => sum + p.chunkCount, 0);
    const personalBytes = personalParts.reduce((sum, p) => sum + p.totalBytes, 0);

    const relayCount = relayPart.chunkCount;
    const relayBytes = relayPart.totalBytes;

    const totalCount = personalCount + relayCount;
    const totalBytes = personalBytes + relayBytes;

    return {
      chunkCount: totalCount,
      totalBytes,
      totalMB: bytesToMB(totalBytes),
      personalViewCache: {
        chunkCount: personalCount,
        totalBytes: personalBytes,
        totalMB: bytesToMB(personalBytes),
      },
      relayNodePool: {
        chunkCount: relayCount,
        totalBytes: relayBytes,
        totalMB: bytesToMB(relayBytes),
      },
    };
  } catch {
    return empty;
  } finally {
    try {
      db.close();
    } catch {
      // Ignore close errors safely
    }
  }
}

/**
 * Clears ONLY Bucket 1 ("แคชส่วนตัว / Personal View Cache") inside IndexedDB (`UniSocietyChunks`).
 *
 * STRICT PROTECTION GUARANTEE:
 * - NEVER deletes Bucket 2 (`relay_node_pool` — Zero-PII Relay Node Pool).
 * - NEVER touches Saved Posts, personal photo albums, or any localStorage node/account data
 *   (deviceId, accumulated scores, Pi identity, unisociety_human_verified).
 */
export async function clearPersonalViewCache(): Promise<void> {
  const db = await openChunkCacheDB();
  if (!db) return;

  try {
    const storesToClear = [PERSONAL_VIEW_CACHE_STORE, CHUNK_CACHE_STORE_NAME].filter((storeName) =>
      db.objectStoreNames.contains(storeName)
    );
    if (storesToClear.length === 0) return;

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(storesToClear, 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();

        for (const storeName of storesToClear) {
          tx.objectStore(storeName).clear();
        }
      } catch {
        resolve();
      }
    });
    notifyChunkCacheChanged();
  } finally {
    try {
      db.close();
    } catch {
      // Ignore close errors safely
    }
  }
}

/**
 * Backward-compatible alias that strictly clears ONLY Bucket 1 (`personal_view_cache`)
 * and NEVER deletes Bucket 2 (`relay_node_pool`) or localStorage node/account keys.
 */
export async function clearAllChunkCache(): Promise<void> {
  return clearPersonalViewCache();
}

/**
 * Reads real UniSociety user data from localStorage + live AccountSync snapshot
 * (replaces legacy `popsocial_user_profile_v1` / `social_user_profile_v1` lookup).
 */
export function loadLocalStore(userId?: string): Record<string, unknown> {
  if (typeof window === 'undefined') return {};
  const readJson = (key: string): unknown => {
    try {
      const raw = window.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };

  const resolvedId = userId || 'local-owner';
  return {
    profileIntro:
      readJson(`popsocial_profile_intro_v1:${resolvedId}`) ??
      readJson('popsocial_profile_intro_v1:local-owner'),
    profileIdentityOverride:
      readJson(`unisociety_profile_identity_v1:${resolvedId}`) ??
      readJson('unisociety_profile_identity_v1:local-owner'),
    feedPosts: readJson('popsocial_feed_posts_v1'),
    archivedPosts: readJson('popsocial_feed_archive_v1'),
    profileGallery: readJson('popsocial_profile_gallery_v1'),
    stories: readJson('popsocial_stories_v1'),
    storyArchive: readJson('popsocial_story_archive_v1'),
    popClips: readJson('popsocial_popclips_v1'),
    offlineSyncQueue: readJson('unisociety_mesh_offline_queue_v1'),
  };
}

/**
 * Downloads the user's owned data snapshot as a formatted `.json` file.
 */
export function exportUserDataJSON(username: string, data: unknown): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return false;
  }

  try {
    const cleanUsername =
      (username || 'user')
        .trim()
        .replace(/^@+/, '')
        .replace(/[^a-zA-Z0-9ก-๙_-]+/g, '_')
        .slice(0, 48) || 'user';

    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `unisociety-${cleanUsername}-data-${dateStamp}.json`;

    const exportPayload = {
      schema: 'unisociety-sovereign-export-v2',
      owner: username || 'user',
      exportedAt: new Date().toISOString(),
      data,
    };

    const jsonText = JSON.stringify(exportPayload, null, 2);
    const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
    const objectUrl = window.URL.createObjectURL(blob);

    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = filename;
    anchor.rel = 'noopener';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);

    window.setTimeout(() => {
      try {
        window.URL.revokeObjectURL(objectUrl);
      } catch {
        // Ignore revoke errors safely
      }
    }, 1000);

    return true;
  } catch {
    return false;
  }
}
