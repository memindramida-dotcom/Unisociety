/**
 * chunkedMedia.ts
 * Dual-Bucket Storage Isolation, Smart Cache & 100% Data Sovereignty Utilities
 * for UniSociety / PopSocial Hub.
 *
 * Storage Isolation Architecture (IndexedDB: `UniSocietyChunks` v2):
 * - Bucket 1 (`personal_view_cache`): Temporary media/preview copies viewed by the user
 *   across Feed, Profile, Stories, and PopClips. Safe to clear anytime via `clearPersonalViewCache()`.
 * - Bucket 2 (`relay_node_pool`): Encrypted Zero-PII relay chunks deposited by peers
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
 * Stores a temporary viewed media preview inside Bucket 1 (`personal_view_cache`)
 * only when Smart Cache is enabled.
 */
export async function putPersonalViewCacheChunk(
  id: string,
  payload: Blob | ArrayBuffer | Uint8Array | string,
  source: PersonalCacheSource = 'feed'
): Promise<boolean> {
  if (!isSmartCacheEnabled() || !id.trim()) return false;
  const db = await openChunkCacheDB();
  if (!db) return false;

  try {
    if (!db.objectStoreNames.contains(PERSONAL_VIEW_CACHE_STORE)) return false;
    return await new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction([PERSONAL_VIEW_CACHE_STORE], 'readwrite');
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);

        tx.objectStore(PERSONAL_VIEW_CACHE_STORE).put({
          id: id.trim(),
          bucket: 'personal_view_cache',
          source,
          data: payload,
          byteLength: estimateRecordByteSize(payload),
          cachedAt: Date.now(),
        });
      } catch {
        resolve(false);
      }
    });
  } finally {
    try {
      db.close();
    } catch {
      // Ignore close errors safely
    }
  }
}

/**
 * Stores an encrypted Zero-PII peer relay chunk inside Bucket 2 (`relay_node_pool`).
 * Completely isolated from Bucket 1 (`personal_view_cache`).
 */
export async function putRelayNodePoolChunk(
  id: string,
  payload: Blob | ArrayBuffer | Uint8Array | string
): Promise<boolean> {
  if (!id.trim()) return false;
  const db = await openChunkCacheDB();
  if (!db) return false;

  try {
    if (!db.objectStoreNames.contains(RELAY_NODE_POOL_STORE)) return false;
    return await new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction([RELAY_NODE_POOL_STORE], 'readwrite');
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);

        tx.objectStore(RELAY_NODE_POOL_STORE).put({
          id: id.trim(),
          bucket: 'relay_node_pool',
          zeroPii: true,
          data: payload,
          byteLength: estimateRecordByteSize(payload),
          storedAt: Date.now(),
        });
      } catch {
        resolve(false);
      }
    });
  } finally {
    try {
      db.close();
    } catch {
      // Ignore close errors safely
    }
  }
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
      schema: 'unisociety-sovereign-export-v1',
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
