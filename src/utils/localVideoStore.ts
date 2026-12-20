/**
 * Persistent local video blob vault (IndexedDB + in-memory ObjectURL cache)
 * + safe base64 chunking helpers for cross-device Firestore video sync.
 *
 * Ensures uploaded videos stay 100% playable across Feed <-> Profile navigation,
 * browser reloads, and Desktop <-> Mobile sync without turning into static images.
 */

const DB_NAME = 'unisociety_video_vault_v1';
const DB_VERSION = 1;
const STORE_NAME = 'videos';

// Cross-device Firestore chunking limits (8 MB raw video ~= 10.7M base64 chars -> <= 18 docs of 600KB)
export const MAX_CLOUD_SYNC_VIDEO_BYTES = 8 * 1024 * 1024;
export const VIDEO_CHUNK_BASE64_CHARS = 600_000;
export const MAX_VIDEO_CHUNKS = 20;

interface StoredVideoRecord {
  id: string;
  blob: Blob;
  mimeType: string;
  updatedAt: number;
}

interface MemoryVideoEntry {
  blob: Blob;
  objectUrl: string;
  mimeType: string;
}

const memoryCache = new Map<string, MemoryVideoEntry>();
let dbPromise: Promise<IDBDatabase | null> | null = null;
const failedCloudVideoIds = new Set<string>();
const failedCloudListeners = new Set<() => void>();

export const markCloudVideoHydrationFailed = (mediaId: string): void => {
  if (!mediaId || failedCloudVideoIds.has(mediaId)) return;
  failedCloudVideoIds.add(mediaId);
  failedCloudListeners.forEach((fn) => fn());
};

export const clearCloudVideoHydrationFailed = (mediaId: string): void => {
  if (!mediaId || !failedCloudVideoIds.has(mediaId)) return;
  failedCloudVideoIds.delete(mediaId);
  failedCloudListeners.forEach((fn) => fn());
};

export const isCloudVideoHydrationFailed = (mediaId?: string): boolean =>
  Boolean(mediaId && failedCloudVideoIds.has(mediaId));

export const subscribeCloudVideoHydrationFailed = (listener: () => void): (() => void) => {
  failedCloudListeners.add(listener);
  return () => {
    failedCloudListeners.delete(listener);
  };
};

const openVaultDb = (): Promise<IDBDatabase | null> => {
  if (typeof window === 'undefined' || typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
};

/**
 * Synchronously retrieves a live session ObjectURL if already cached in memory.
 */
export const getCachedLocalVideoUrl = (mediaId: string): string | undefined => {
  return memoryCache.get(mediaId)?.objectUrl;
};

/**
 * Synchronously retrieves the cached Blob if already in memory.
 */
export const getCachedLocalVideoBlob = (mediaId: string): Blob | undefined => {
  return memoryCache.get(mediaId)?.blob;
};

/**
 * Stores a video Blob/File in both in-memory cache and IndexedDB.
 * Returns a stable session ObjectURL that survives screen switches (Feed <-> Profile).
 */
export const saveLocalVideoBlob = async (mediaId: string, blob: Blob): Promise<string> => {
  const mimeType = blob.type || 'video/mp4';
  const existing = memoryCache.get(mediaId);
  let objectUrl = existing?.objectUrl;

  if (!objectUrl) {
    objectUrl = URL.createObjectURL(blob);
  }
  memoryCache.set(mediaId, { blob, objectUrl, mimeType });

  try {
    const db = await openVaultDb();
    if (db) {
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          const record: StoredVideoRecord = {
            id: mediaId,
            blob,
            mimeType,
            updatedAt: Date.now(),
          };
          store.put(record);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
          tx.onabort = () => resolve();
        } catch {
          resolve();
        }
      });
    }
  } catch {
    // In-memory objectUrl still works cleanly in current session
  }

  return objectUrl;
};

/**
 * Loads a video Blob from memory or IndexedDB and returns its live ObjectURL.
 */
export const loadLocalVideoEntry = async (
  mediaId: string
): Promise<{ blob: Blob; objectUrl: string; mimeType: string } | null> => {
  const cached = memoryCache.get(mediaId);
  if (cached) return cached;

  try {
    const db = await openVaultDb();
    if (!db) return null;

    const record = await new Promise<StoredVideoRecord | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(mediaId);
        req.onsuccess = () => resolve((req.result as StoredVideoRecord | undefined) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });

    if (!record || !record.blob) return null;
    const objectUrl = URL.createObjectURL(record.blob);
    const entry: MemoryVideoEntry = {
      blob: record.blob,
      objectUrl,
      mimeType: record.mimeType || record.blob.type || 'video/mp4',
    };
    memoryCache.set(mediaId, entry);
    return entry;
  } catch {
    return null;
  }
};

/**
 * Removes a video from memory & IndexedDB when its post/story/clip is permanently deleted.
 */
export const deleteLocalVideoBlob = async (mediaId: string): Promise<void> => {
  const existing = memoryCache.get(mediaId);
  if (existing) {
    URL.revokeObjectURL(existing.objectUrl);
    memoryCache.delete(mediaId);
  }

  try {
    const db = await openVaultDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(mediaId);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  } catch {
    // Ignore storage cleanup errors safely
  }
};

/**
 * Converts a data:video/... URL into a real Blob so it can be cached in IndexedDB and chunked cleanly.
 */
export const dataUrlToBlob = (dataUrl: string): Blob | null => {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return null;
    const header = dataUrl.slice(0, commaIdx);
    const base64 = dataUrl.slice(commaIdx + 1);
    const mimeMatch = header.match(/data:([^;]+);base64/i);
    const mimeType = mimeMatch ? mimeMatch[1] : 'video/mp4';
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  } catch {
    return null;
  }
};

/**
 * Splits a video Blob into base64 slices suitable for Firestore documents (< 700 KB each).
 */
export const blobToBase64Chunks = async (
  blob: Blob
): Promise<{ mimeType: string; chunks: string[] } | null> => {
  if (blob.size <= 0 || blob.size > MAX_CLOUD_SYNC_VIDEO_BYTES) {
    return null;
  }
  const mimeType = (blob.type || 'video/mp4').slice(0, 80);

  const fullBase64 = await new Promise<string | null>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        resolve(null);
        return;
      }
      const commaIdx = reader.result.indexOf(',');
      resolve(commaIdx >= 0 ? reader.result.slice(commaIdx + 1) : reader.result);
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });

  if (!fullBase64) return null;

  const chunks: string[] = [];
  for (let offset = 0; offset < fullBase64.length; offset += VIDEO_CHUNK_BASE64_CHARS) {
    chunks.push(fullBase64.slice(offset, offset + VIDEO_CHUNK_BASE64_CHARS));
  }
  if (chunks.length === 0 || chunks.length > MAX_VIDEO_CHUNKS) {
    return null;
  }
  return { mimeType, chunks };
};

/**
 * Reassembles ordered base64 chunks into a playable video Blob.
 */
export const base64ChunksToBlob = (chunks: string[], mimeType = 'video/mp4'): Blob | null => {
  try {
    const joined = chunks.join('');
    const binary = atob(joined);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType || 'video/mp4' });
  } catch {
    return null;
  }
};
