/**
 * dtnBlackBox.ts
 * Aerospace Delay-Tolerant Networking (DTN) Store-and-Forward Black Box for UniSociety.
 *
 * Architecture & Safety Guarantees:
 * - Dedicated Isolated IndexedDB (`UniSocietyDTNBlackBox` v1):
 *   Completely separate from `UniSocietyChunks` Bucket 1 (`personal_view_cache`) so
 *   clicking "ล้างแคชส่วนตัวของฉัน" NEVER deletes or disrupts queued offline bundles.
 * - Zero-PII Compressed Bundles:
 *   Compresses posts, photos, audio, messages, or AI analysis summaries using native
 *   CompressionStream('gzip') when supported (with lightweight raw fallback) + Timestamp + SHA-256.
 * - Anti-Duplicate & Auto-Flush:
 *   Assigns every bundle a Unique Bundle ID (`bundleId`), maintains a delivered-ID ledger
 *   to block duplicate transmission, and silently flushes queued bundles when the browser
 *   returns online or connects to an eligible peer relay node via `p2pRelayPool.ts`.
 * - Zero UI clutter, zero heavy dependencies, and zero unhandled exceptions.
 */

import {
  computeChunkSha256,
  evaluateAdaptivePolicy,
  isRealTimeSessionActive,
  storeVerifiedRelayChunk,
  subscribeP2PRelayState,
  type RecordedMediaKind,
} from './p2pRelayPool';

export const DTN_DB_NAME = 'UniSocietyDTNBlackBox';
export const DTN_DB_VERSION = 1;
export const DTN_QUEUE_STORE = 'dtn_bundles';
export const DTN_DELIVERED_STORE = 'dtn_delivered_ids';

const MAX_DELIVERED_LEDGER_ENTRIES = 1000;
const MAX_RETRY_BACKOFF_MS = 10 * 60 * 1000;
const BASE_RETRY_BACKOFF_MS = 5000;
const MAX_P0_RETRY_BACKOFF_MS = 30 * 1000;
const BASE_P0_RETRY_BACKOFF_MS = 2000;
const P0_SHORT_VOICE_MAX_BYTES = 64 * 1024;
const P0_EMERGENCY_TEXT_MAX_BYTES = 16 * 1024;
const EMERGENCY_TEXT_PATTERN = /(?:^|\s|[^\p{L}\p{N}])(sos|help|emergency|mayday|ช่วยด้วย|ขอความช่วยเหลือ|ฉุกเฉิน|อันตราย|อุบัติเหตุ)(?:$|\s|[^\p{L}\p{N}])/iu;

export type DtnPayloadKind = 'emergency' | 'post' | 'photo' | 'audio' | 'message' | 'ai-analysis';

/**
 * Aerospace DTN Priority Classes:
 * - 0 (P0): Emergency help messages & short voice clips (few KB) — ALWAYS transmitted first.
 * - 1 (P1): Normal text posts, standard chat messages, lightweight AI summaries.
 * - 2 (P2): Heavy media payloads (large photos / videos) — deferred behind P0/P1 on weak links.
 */
export type DtnPriorityLevel = 0 | 1 | 2;

export interface DtnBundleRecord {
  bundleId: string;
  kind: DtnPayloadKind;
  priority: DtnPriorityLevel;
  isEmergency?: boolean;
  zeroPii: true;
  createdAt: number;
  sha256: string;
  encoding: 'gzip' | 'raw-utf8';
  originalBytes: number;
  compressedBytes: number;
  payload: Uint8Array;
  attempts: number;
  nextRetryAt: number;
  hopRelayedToPool: boolean;
}

export interface DtnDeliveredEntry {
  bundleId: string;
  sha256: string;
  deliveredAt: number;
  channel: 'origin-transport' | 'p2p-relay-pool';
}

export interface DtnEnqueueInput {
  kind: DtnPayloadKind;
  /** Zero-PII structured payload or binary media bytes */
  data: unknown;
  /** Optional caller-provided idempotency key to prevent duplicate enqueueing */
  idempotencyKey?: string;
  /** Optional explicit priority override (0 = P0 Emergency, 1 = P1 Normal, 2 = P2 Heavy Media) */
  priority?: DtnPriorityLevel;
  /** Explicitly flag as emergency help payload (automatically promoted to P0) */
  isEmergency?: boolean;
}

export interface DtnEnqueueResult {
  ok: boolean;
  duplicate: boolean;
  bundleId: string;
  priority: DtnPriorityLevel;
  sha256: string;
  encoding: 'gzip' | 'raw-utf8';
  originalBytes: number;
  compressedBytes: number;
}

export interface DtnFlushResult {
  attempted: number;
  delivered: number;
  relayedToP2P: number;
  skippedDuplicate: number;
  remaining: number;
  p0Delivered: number;
  pausedReason: string | null;
}

export interface DtnQueueStats {
  pendingCount: number;
  p0EmergencyPendingCount: number;
  pendingBytes: number;
  deliveredCount: number;
  isFlushing: boolean;
  isOnline: boolean;
}

export type DtnTransportSender = (bundle: DtnBundleRecord) => Promise<boolean>;

let registeredTransport: DtnTransportSender | null = null;
let autoFlushStarted = false;
let isCurrentlyFlushing = false;
let autoFlushCleanup: (() => void) | null = null;

function openDtnDB(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof window.indexedDB === 'undefined') {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DTN_DB_NAME, DTN_DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(DTN_QUEUE_STORE)) {
          const queueStore = db.createObjectStore(DTN_QUEUE_STORE, { keyPath: 'bundleId' });
          queueStore.createIndex('createdAt', 'createdAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(DTN_DELIVERED_STORE)) {
          const ledgerStore = db.createObjectStore(DTN_DELIVERED_STORE, { keyPath: 'bundleId' });
          ledgerStore.createIndex('deliveredAt', 'deliveredAt', { unique: false });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function serializeZeroPiiPayload(data: unknown): Uint8Array {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  try {
    const json = JSON.stringify(data ?? {});
    return new TextEncoder().encode(json);
  } catch {
    return new TextEncoder().encode('{}');
  }
}

/**
 * Compresses bytes using native browser `CompressionStream('gzip')` when available,
 * falling back cleanly to raw UTF-8 bytes on older low-end WebViews with zero external libraries.
 */
async function compressBytesLightweight(
  rawBytes: Uint8Array
): Promise<{ bytes: Uint8Array; encoding: 'gzip' | 'raw-utf8' }> {
  if (rawBytes.byteLength < 128) {
    return { bytes: rawBytes, encoding: 'raw-utf8' };
  }

  try {
    const CompressionStreamCtor = (
      globalThis as unknown as {
        CompressionStream?: new (format: string) => TransformStream<Uint8Array, Uint8Array>;
      }
    ).CompressionStream;

    if (typeof CompressionStreamCtor === 'function') {
      const stream = new CompressionStreamCtor('gzip');
      const writer = stream.writable.getWriter();
      const copy = new Uint8Array(rawBytes.byteLength);
      copy.set(rawBytes);
      void writer.write(copy);
      void writer.close();

      const reader = stream.readable.getReader();
      const chunks: Uint8Array[] = [];
      let totalLen = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          totalLen += value.byteLength;
        }
      }

      if (totalLen > 0 && totalLen < rawBytes.byteLength) {
        const merged = new Uint8Array(totalLen);
        let offset = 0;
        for (const chunk of chunks) {
          merged.set(chunk, offset);
          offset += chunk.byteLength;
        }
        return { bytes: merged, encoding: 'gzip' };
      }
    }
  } catch {
    // Clean fallback to raw-utf8 when CompressionStream is unsupported
  }

  return { bytes: rawBytes, encoding: 'raw-utf8' };
}

/**
 * Decompresses a DTN bundle payload back to raw Uint8Array bytes cleanly.
 */
export async function decompressDtnBundlePayload(bundle: DtnBundleRecord): Promise<Uint8Array> {
  if (bundle.encoding !== 'gzip') {
    return bundle.payload;
  }
  try {
    const DecompressionStreamCtor = (
      globalThis as unknown as {
        DecompressionStream?: new (format: string) => TransformStream<Uint8Array, Uint8Array>;
      }
    ).DecompressionStream;

    if (typeof DecompressionStreamCtor === 'function') {
      const stream = new DecompressionStreamCtor('gzip');
      const writer = stream.writable.getWriter();
      const copy = new Uint8Array(bundle.payload.byteLength);
      copy.set(bundle.payload);
      void writer.write(copy);
      void writer.close();

      const reader = stream.readable.getReader();
      const chunks: Uint8Array[] = [];
      let totalLen = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          totalLen += value.byteLength;
        }
      }
      const merged = new Uint8Array(totalLen);
      let offset = 0;
      for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return merged;
    }
  } catch {
    // Return stored payload safely if decompression fails
  }
  return bundle.payload;
}

function mapKindToRelayMediaKind(kind: DtnPayloadKind): RecordedMediaKind {
  if (kind === 'photo') return 'photo';
  if (kind === 'audio' || kind === 'emergency') return 'story';
  return 'popclip';
}

function hasEmergencyPayloadSignal(data: unknown): boolean {
  if (!data) return false;
  if (typeof data === 'string') {
    return EMERGENCY_TEXT_PATTERN.test(data);
  }
  if (typeof data === 'object' && !(data instanceof Uint8Array) && !(data instanceof ArrayBuffer)) {
    const rec = data as Record<string, unknown>;
    if (rec.isEmergency === true || rec.emergency === true || rec.sos === true || rec.priority === 0) {
      return true;
    }
    const candidateText = [rec.text, rec.message, rec.content, rec.body, rec.title]
      .filter((v): v is string => typeof v === 'string')
      .join(' ');
    if (candidateText && EMERGENCY_TEXT_PATTERN.test(candidateText)) {
      return true;
    }
  }
  return false;
}

/**
 * Deterministically assigns Aerospace DTN priority:
 * - P0 (0): Emergency help messages (`kind === 'emergency'`, `isEmergency: true`, SOS keywords)
 *           and short voice clips (`kind === 'audio'` <= 64 KB).
 * - P1 (1): Normal text posts, standard messages, and compact AI summaries.
 * - P2 (2): Heavy media payloads (photos or bundles > 64 KB).
 */
export function resolveDtnBundlePriority(
  kind: DtnPayloadKind,
  compressedBytes: number,
  options?: { priority?: DtnPriorityLevel; isEmergency?: boolean; data?: unknown }
): DtnPriorityLevel {
  if (options?.priority === 0 || options?.isEmergency === true || kind === 'emergency') {
    return 0;
  }
  if (kind === 'audio' && compressedBytes <= P0_SHORT_VOICE_MAX_BYTES) {
    return 0;
  }
  if (
    (kind === 'message' || kind === 'post') &&
    compressedBytes <= P0_EMERGENCY_TEXT_MAX_BYTES &&
    hasEmergencyPayloadSignal(options?.data)
  ) {
    return 0;
  }
  if (options?.priority === 1 || options?.priority === 2) {
    return options.priority;
  }
  if (kind === 'photo' || compressedBytes > P0_SHORT_VOICE_MAX_BYTES) {
    return 2;
  }
  return 1;
}

function getEffectiveBundlePriority(bundle: Partial<DtnBundleRecord>): DtnPriorityLevel {
  if (bundle.priority === 0 || bundle.isEmergency === true || bundle.kind === 'emergency') {
    return 0;
  }
  if (bundle.priority === 1 || bundle.priority === 2) {
    return bundle.priority;
  }
  const bytes = typeof bundle.compressedBytes === 'number' ? bundle.compressedBytes : 0;
  return resolveDtnBundlePriority(bundle.kind ?? 'message', bytes);
}

function buildUniqueBundleId(
  kind: DtnPayloadKind,
  sha256: string,
  createdAt: number,
  idempotencyKey?: string
): string {
  const cleanKey = (idempotencyKey || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 32);

  if (cleanKey) {
    return `dtn_${kind}_${cleanKey}_${sha256.slice(0, 12)}`;
  }

  const rand = Math.random().toString(36).slice(2, 6);
  return `dtn_${kind}_${createdAt.toString(36)}_${sha256.slice(0, 12)}_${rand}`;
}

async function hasDeliveredOrQueued(db: IDBDatabase, bundleId: string): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    try {
      const tx = db.transaction([DTN_QUEUE_STORE, DTN_DELIVERED_STORE], 'readonly');
      let found = false;
      const qReq = tx.objectStore(DTN_QUEUE_STORE).getKey(bundleId);
      qReq.onsuccess = () => {
        if (qReq.result !== undefined) found = true;
      };
      const dReq = tx.objectStore(DTN_DELIVERED_STORE).getKey(bundleId);
      dReq.onsuccess = () => {
        if (dReq.result !== undefined) found = true;
      };
      tx.oncomplete = () => resolve(found);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function markBundleDeliveredAndPrune(
  db: IDBDatabase,
  bundleId: string,
  sha256: string,
  channel: DtnDeliveredEntry['channel']
): Promise<void> {
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([DTN_QUEUE_STORE, DTN_DELIVERED_STORE], 'readwrite');
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();

      tx.objectStore(DTN_QUEUE_STORE).delete(bundleId);

      const deliveredStore = tx.objectStore(DTN_DELIVERED_STORE);
      deliveredStore.put({
        bundleId,
        sha256,
        deliveredAt: Date.now(),
        channel,
      } satisfies DtnDeliveredEntry);

      // Keep delivered ledger bounded for low-end devices
      const countReq = deliveredStore.count();
      countReq.onsuccess = () => {
        const overflow = countReq.result - MAX_DELIVERED_LEDGER_ENTRIES;
        if (overflow > 0) {
          let removed = 0;
          const idx = deliveredStore.index('deliveredAt');
          const cursorReq = idx.openCursor();
          cursorReq.onsuccess = () => {
            const cursor = cursorReq.result;
            if (cursor && removed < overflow) {
              cursor.delete();
              removed += 1;
              cursor.continue();
            }
          };
        }
      };
    } catch {
      resolve();
    }
  });
}

/**
 * Registers an optional custom network transport handler used when the device is back online.
 */
export function registerDtnTransport(sender: DtnTransportSender | null): void {
  registeredTransport = sender;
}

/**
 * Store-and-Forward Queue:
 * Compresses a Zero-PII payload, computes SHA-256 + Timestamp + Unique Bundle ID,
 * and saves it safely into the isolated `UniSocietyDTNBlackBox` IndexedDB queue.
 */
export async function enqueueDtnBundle(input: DtnEnqueueInput): Promise<DtnEnqueueResult> {
  const createdAt = Date.now();
  const rawBytes = serializeZeroPiiPayload(input.data);
  const { bytes: packedBytes, encoding } = await compressBytesLightweight(rawBytes);
  const sha256 = await computeChunkSha256(packedBytes);
  const priority = resolveDtnBundlePriority(input.kind, packedBytes.byteLength, {
    priority: input.priority,
    isEmergency: input.isEmergency,
    data: input.data,
  });
  const isEmergency = priority === 0 && (input.isEmergency === true || input.kind === 'emergency' || hasEmergencyPayloadSignal(input.data));
  const bundleId = buildUniqueBundleId(input.kind, sha256, createdAt, input.idempotencyKey);

  const db = await openDtnDB();
  if (!db) {
    return {
      ok: false,
      duplicate: false,
      bundleId,
      priority,
      sha256,
      encoding,
      originalBytes: rawBytes.byteLength,
      compressedBytes: packedBytes.byteLength,
    };
  }

  try {
    const duplicate = await hasDeliveredOrQueued(db, bundleId);
    if (duplicate) {
      return {
        ok: true,
        duplicate: true,
        bundleId,
        priority,
        sha256,
        encoding,
        originalBytes: rawBytes.byteLength,
        compressedBytes: packedBytes.byteLength,
      };
    }

    const record: DtnBundleRecord = {
      bundleId,
      kind: input.kind,
      priority,
      isEmergency,
      zeroPii: true,
      createdAt,
      sha256,
      encoding,
      originalBytes: rawBytes.byteLength,
      compressedBytes: packedBytes.byteLength,
      payload: packedBytes,
      attempts: 0,
      nextRetryAt: createdAt,
      hopRelayedToPool: false,
    };

    const stored = await new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction([DTN_QUEUE_STORE], 'readwrite');
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
        tx.objectStore(DTN_QUEUE_STORE).put(record);
      } catch {
        resolve(false);
      }
    });

    // Trigger immediate fast-lane flush for P0 Emergency / short voice clips when online
    if (stored && typeof navigator !== 'undefined' && navigator.onLine !== false) {
      window.setTimeout(() => {
        void flushDtnQueue();
      }, priority === 0 ? 50 : 250);
    }

    return {
      ok: stored,
      duplicate: false,
      bundleId,
      priority,
      sha256,
      encoding,
      originalBytes: rawBytes.byteLength,
      compressedBytes: packedBytes.byteLength,
    };
  } finally {
    try {
      db.close();
    } catch {
      // Ignore close errors safely
    }
  }
}

/**
 * Convenience helper to enqueue a P0 Emergency help message or short voice clip
 * guaranteed to jump ahead of large photos/videos on weak links and immediately upon reconnect.
 */
export async function enqueueEmergencyDtnBundle(
  data: unknown,
  kind: 'emergency' | 'audio' | 'message' = 'emergency',
  idempotencyKey?: string
): Promise<DtnEnqueueResult> {
  return enqueueDtnBundle({
    kind,
    data,
    idempotencyKey,
    priority: 0,
    isEmergency: true,
  });
}

/**
 * Quietly drains queued DTN bundles with SHA-256 verification and Unique Bundle ID
 * anti-duplicate protection. Pauses automatically during LIVE/Call/Meeting real-time sessions.
 */
export async function flushDtnQueue(maxBatchSize = 8): Promise<DtnFlushResult> {
  if (isCurrentlyFlushing) {
    return {
      attempted: 0,
      delivered: 0,
      relayedToP2P: 0,
      skippedDuplicate: 0,
      remaining: 0,
      p0Delivered: 0,
      pausedReason: 'already-flushing',
    };
  }

  const realTimeActive = isRealTimeSessionActive();
  const policy = evaluateAdaptivePolicy();
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  const canUseP2PRelay = policy.allowOutboundRelay;
  const isWeakNetwork = policy.tier === 'ultra-light' || policy.tier === 'eco';

  if (!isOnline && !canUseP2PRelay) {
    return {
      attempted: 0,
      delivered: 0,
      relayedToP2P: 0,
      skippedDuplicate: 0,
      remaining: 0,
      p0Delivered: 0,
      pausedReason: 'offline',
    };
  }

  isCurrentlyFlushing = true;
  const db = await openDtnDB();
  if (!db) {
    isCurrentlyFlushing = false;
    return {
      attempted: 0,
      delivered: 0,
      relayedToP2P: 0,
      skippedDuplicate: 0,
      remaining: 0,
      p0Delivered: 0,
      pausedReason: 'indexeddb-unavailable',
    };
  }

  let attempted = 0;
  let delivered = 0;
  let relayedToP2P = 0;
  let skippedDuplicate = 0;
  let remaining = 0;
  let p0Delivered = 0;

  try {
    const allQueued = await new Promise<DtnBundleRecord[]>((resolve) => {
      try {
        const tx = db.transaction([DTN_QUEUE_STORE], 'readonly');
        const req = tx.objectStore(DTN_QUEUE_STORE).getAll();
        req.onsuccess = () => resolve((req.result as DtnBundleRecord[]) || []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });

    const now = Date.now();
    // P0 Emergency Priority Queue Ordering:
    // 1. Priority strictly ascending: P0 (Emergency & short voice) -> P1 (Text) -> P2 (Heavy media)
    // 2. Within P0: smallest payload (few KB) transmitted first for instant breakthrough on weak signals
    // 3. Within same class: FIFO by createdAt
    const sortedDueBundles = allQueued
      .filter((b) => b.nextRetryAt <= now)
      .sort((a, b) => {
        const pa = getEffectiveBundlePriority(a);
        const pb = getEffectiveBundlePriority(b);
        if (pa !== pb) return pa - pb;
        if (pa === 0 && a.compressedBytes !== b.compressedBytes) {
          return a.compressedBytes - b.compressedBytes;
        }
        return a.createdAt - b.createdAt;
      });

    remaining = allQueued.length;

    // During LIVE / Call / Meeting real-time sessions, pause P1/P2 strictly,
    // while allowing tiny P0 Emergency help/short voice bundles to break through when online.
    const hasDueP0 = sortedDueBundles.some(
      (b) => getEffectiveBundlePriority(b) === 0 && b.compressedBytes <= P0_SHORT_VOICE_MAX_BYTES
    );

    if (realTimeActive && (!isOnline || !hasDueP0)) {
      return {
        attempted: 0,
        delivered: 0,
        relayedToP2P: 0,
        skippedDuplicate: 0,
        remaining,
        p0Delivered: 0,
        pausedReason: 'realtime-priority',
      };
    }

    // On ultra-light / weak networks or when P0 items are queued, protect bandwidth by deferring
    // heavy P2 media so P0 emergency messages & short voice clips always go through first.
    const filteredBundles = sortedDueBundles.filter((b) => {
      const p = getEffectiveBundlePriority(b);
      if (realTimeActive) {
        return p === 0 && b.compressedBytes <= P0_SHORT_VOICE_MAX_BYTES;
      }
      if (isWeakNetwork && p === 2 && (hasDueP0 || policy.tier === 'ultra-light')) {
        return false;
      }
      return true;
    });

    const batchLimit = Math.max(1, maxBatchSize);
    const dueBundles = filteredBundles.slice(0, batchLimit);

    for (const bundle of dueBundles) {
      const bundlePriority = getEffectiveBundlePriority(bundle);
      if (isRealTimeSessionActive() && (bundlePriority !== 0 || bundle.compressedBytes > P0_SHORT_VOICE_MAX_BYTES)) {
        break;
      }
      attempted += 1;

      // 1. Anti-Duplicate check against delivered ledger
      const alreadyDelivered = await new Promise<boolean>((resolve) => {
        try {
          const tx = db.transaction([DTN_DELIVERED_STORE], 'readonly');
          const req = tx.objectStore(DTN_DELIVERED_STORE).getKey(bundle.bundleId);
          req.onsuccess = () => resolve(req.result !== undefined);
          req.onerror = () => resolve(false);
        } catch {
          resolve(false);
        }
      });

      if (alreadyDelivered) {
        skippedDuplicate += 1;
        await new Promise<void>((resolve) => {
          try {
            const tx = db.transaction([DTN_QUEUE_STORE], 'readwrite');
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
            tx.objectStore(DTN_QUEUE_STORE).delete(bundle.bundleId);
          } catch {
            resolve();
          }
        });
        remaining = Math.max(0, remaining - 1);
        continue;
      }

      // 2. Verify SHA-256 integrity before transmitting
      const verifiedSha = await computeChunkSha256(bundle.payload);
      if (verifiedSha !== bundle.sha256) {
        // Corrupt bundle discarded safely
        await new Promise<void>((resolve) => {
          try {
            const tx = db.transaction([DTN_QUEUE_STORE], 'readwrite');
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
            tx.objectStore(DTN_QUEUE_STORE).delete(bundle.bundleId);
          } catch {
            resolve();
          }
        });
        remaining = Math.max(0, remaining - 1);
        continue;
      }

      // 3. Deliver via origin transport when online, OR hand off to Bucket 2 P2P Relay Pool
      let sentViaOrigin = false;
      if (isOnline && typeof registeredTransport === 'function') {
        try {
          sentViaOrigin = await registeredTransport(bundle);
        } catch {
          sentViaOrigin = false;
        }
      }

      if (sentViaOrigin) {
        await markBundleDeliveredAndPrune(db, bundle.bundleId, bundle.sha256, 'origin-transport');
        delivered += 1;
        if (bundlePriority === 0) p0Delivered += 1;
        remaining = Math.max(0, remaining - 1);
        continue;
      }

      if (canUseP2PRelay && !bundle.hopRelayedToPool) {
        const relayResult = await storeVerifiedRelayChunk(
          bundle.bundleId,
          bundle.payload,
          bundle.sha256,
          mapKindToRelayMediaKind(bundle.kind)
        );
        if (relayResult.ok && relayResult.verified) {
          relayedToP2P += 1;
          if (!registeredTransport) {
            await markBundleDeliveredAndPrune(db, bundle.bundleId, bundle.sha256, 'p2p-relay-pool');
            delivered += 1;
            if (bundlePriority === 0) p0Delivered += 1;
            remaining = Math.max(0, remaining - 1);
            continue;
          }
          // Mark hopRelayedToPool so we don't redundantly deposit into Bucket 2 while awaiting origin
          bundle.hopRelayedToPool = true;
        }
      }

      // 4. Schedule exponential backoff retry (faster recovery cadence for P0 Emergency bundles)
      const nextAttempts = bundle.attempts + 1;
      const baseBackoff = bundlePriority === 0 ? BASE_P0_RETRY_BACKOFF_MS : BASE_RETRY_BACKOFF_MS;
      const maxBackoff = bundlePriority === 0 ? MAX_P0_RETRY_BACKOFF_MS : MAX_RETRY_BACKOFF_MS;
      const backoffMs = Math.min(
        maxBackoff,
        baseBackoff * Math.pow(2, Math.min(nextAttempts, 8))
      );
      const updatedRecord: DtnBundleRecord = {
        ...bundle,
        priority: bundlePriority,
        attempts: nextAttempts,
        nextRetryAt: Date.now() + backoffMs,
      };
      await new Promise<void>((resolve) => {
        try {
          const tx = db.transaction([DTN_QUEUE_STORE], 'readwrite');
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
          tx.objectStore(DTN_QUEUE_STORE).put(updatedRecord);
        } catch {
          resolve();
        }
      });
    }

    return {
      attempted,
      delivered,
      relayedToP2P,
      skippedDuplicate,
      remaining,
      p0Delivered,
      pausedReason: realTimeActive ? 'realtime-p0-only' : null,
    };
  } finally {
    isCurrentlyFlushing = false;
    try {
      db.close();
    } catch {
      // Ignore close errors safely
    }
  }
}

/**
 * Returns live DTN Black Box queue statistics safely without mutating state.
 */
export async function getDtnQueueStats(): Promise<DtnQueueStats> {
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  const fallback: DtnQueueStats = {
    pendingCount: 0,
    p0EmergencyPendingCount: 0,
    pendingBytes: 0,
    deliveredCount: 0,
    isFlushing: isCurrentlyFlushing,
    isOnline,
  };

  const db = await openDtnDB();
  if (!db) return fallback;

  try {
    return await new Promise<DtnQueueStats>((resolve) => {
      try {
        const tx = db.transaction([DTN_QUEUE_STORE, DTN_DELIVERED_STORE], 'readonly');
        let pendingCount = 0;
        let p0EmergencyPendingCount = 0;
        let pendingBytes = 0;
        let deliveredCount = 0;

        const queueReq = tx.objectStore(DTN_QUEUE_STORE).openCursor();
        queueReq.onsuccess = () => {
          const cursor = queueReq.result;
          if (cursor) {
            const rec = cursor.value as Partial<DtnBundleRecord>;
            pendingCount += 1;
            if (getEffectiveBundlePriority(rec) === 0) {
              p0EmergencyPendingCount += 1;
            }
            pendingBytes += typeof rec.compressedBytes === 'number' ? rec.compressedBytes : 0;
            cursor.continue();
          }
        };

        const deliveredReq = tx.objectStore(DTN_DELIVERED_STORE).count();
        deliveredReq.onsuccess = () => {
          deliveredCount = deliveredReq.result || 0;
        };

        tx.oncomplete = () =>
          resolve({
            pendingCount,
            p0EmergencyPendingCount,
            pendingBytes,
            deliveredCount,
            isFlushing: isCurrentlyFlushing,
            isOnline,
          });
        tx.onerror = () => resolve(fallback);
        tx.onabort = () => resolve(fallback);
      } catch {
        resolve(fallback);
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
 * Starts silent automatic DTN Store-and-Forward flushing on Online/Offline transitions,
 * tab visibility return, and P2P Relay Pool availability events.
 */
export function startDtnAutoFlush(): () => void {
  if (typeof window === 'undefined') return () => {};
  if (autoFlushStarted && autoFlushCleanup) return autoFlushCleanup;

  autoFlushStarted = true;

  const handleOnline = () => {
    void flushDtnQueue();
  };

  const handleVisibility = () => {
    if (!document.hidden && navigator.onLine !== false) {
      void flushDtnQueue();
    }
  };

  window.addEventListener('online', handleOnline);
  document.addEventListener('visibilitychange', handleVisibility);

  const unsubscribeRelay = subscribeP2PRelayState((snapshot) => {
    if (!snapshot.realTimeActive && snapshot.policy.allowOutboundRelay) {
      void flushDtnQueue();
    }
  });

  // Perform one gentle startup sweep if already online
  if (typeof navigator !== 'undefined' && navigator.onLine !== false) {
    window.setTimeout(() => {
      void flushDtnQueue();
    }, 1500);
  }

  autoFlushCleanup = () => {
    window.removeEventListener('online', handleOnline);
    document.removeEventListener('visibilitychange', handleVisibility);
    unsubscribeRelay();
    autoFlushStarted = false;
    autoFlushCleanup = null;
  };

  return autoFlushCleanup;
}

export function stopDtnAutoFlush(): void {
  autoFlushCleanup?.();
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

/**
 * Default Real Origin Transport for Aerospace DTN Black Box:
 * On static hosting (e.g. Cloudflare Workers static assets), `/api/dtn/ingest` does not exist.
 * Only transmits when an explicit external relay URL is configured via `VITE_DTN_INGEST_URL`;
 * otherwise keeps Zero-PII bundles safely queued in IndexedDB with zero 404 network calls.
 */
async function defaultOriginDtnTransport(bundle: DtnBundleRecord): Promise<boolean> {
  const configuredEndpoint =
    (typeof import.meta !== 'undefined'
      ? (import.meta.env?.VITE_DTN_INGEST_URL as string | undefined)
      : undefined
    )?.trim() || '';
  if (!configuredEndpoint || typeof fetch !== 'function') return false;
  try {
    const resp = await fetch(configuredEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bundleId: bundle.bundleId,
        kind: bundle.kind,
        priority: bundle.priority,
        sha256: bundle.sha256,
        encoding: bundle.encoding,
        payloadBase64: bytesToBase64(bundle.payload),
      }),
    });
    if (!resp.ok) return false;
    const data = (await resp.json().catch(() => ({}))) as { ok?: boolean };
    return Boolean(data.ok);
  } catch {
    return false;
  }
}

// Auto-arm real server DTN transport & silent background DTN Online/Offline listener automatically when loaded in browser
if (typeof window !== 'undefined') {
  registerDtnTransport(defaultOriginDtnTransport);
  startDtnAutoFlush();
  void getDtnQueueStats().then(async (stats) => {
    try {
      const { updateLiveSystemContext } = await import('./liveSystemContext');
      updateLiveSystemContext({
        dtnPendingCount: stats.pendingCount,
        dtnP0EmergencyCount: stats.p0EmergencyPendingCount,
        dtnDeliveredCount: stats.deliveredCount,
      });
    } catch {
      // Ignore if context unavailable
    }
  });
}
