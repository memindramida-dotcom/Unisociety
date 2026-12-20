/**
 * p2pRelayPool.ts
 * Zero-PII Dual-Track Real-Time & P2P Relay Pool Engine for UniSociety / PopSocial.
 *
 * Strictly isolated to Bucket 2 (`relay_node_pool` inside IndexedDB `UniSocietyChunks` v2):
 * - NEVER reads, modifies, or deletes Bucket 1 (`personal_view_cache`), Saved Posts,
 *   personal albums, or any localStorage node/account keys.
 *
 * Core Capabilities:
 * 1. Dual-Track Priority:
 *    - Real-Time Track (LIVE / Call / Video Call / Meeting): Highest Low-Latency priority;
 *      immediately pauses outbound peer-cache relaying so calls/lives never stutter or drop.
 *    - Recorded Media Track (PopClips / Videos / Stories / Photos): Verifies & serves Zero-PII
 *      chunks strictly from Bucket 2 (`relay_node_pool`) with SHA-256 Checksum Verification
 *      to reject forged/corrupted chunks and malware payloads.
 * 2. Adaptive Bitrate / Quality (ABR) & Battery/Data Guard:
 *    - Dynamically adapts chunk size, target resolution/FPS, and outbound relay bandwidth
 *      based on connection speed, Data-Saver mode, battery level/charging, and device memory.
 * 3. Zero-Error Automatic Fallback & 24-Hour Relay Cycle Sync:
 *    - Reads the existing 24-hour relay cycle (`unisociety_relay_cycle_24h_v2`) seamlessly
 *      and falls back safely on low-end phones, offline states, or browsers without WebRTC/Battery APIs.
 */

import {
  CHUNK_CACHE_DB_NAME,
  CHUNK_CACHE_DB_VERSION,
  PERSONAL_VIEW_CACHE_STORE,
  RELAY_NODE_POOL_STORE,
  getChunkCacheStats,
  type CacheBucketStats,
} from './chunkedMedia';

export const RELAY_CYCLE_24H_STORAGE_KEY = 'unisociety_relay_cycle_24h_v2';
const RELAY_CYCLE_DURATION_MS = 24 * 60 * 60 * 1000;

export type RealTimeSessionKind = 'live' | 'call' | 'video-call' | 'meeting';
export type RecordedMediaKind = 'popclip' | 'video' | 'story' | 'photo';
export type AdaptiveQualityTier = 'ultra-light' | 'eco' | 'balanced' | 'high';

export type RelayPauseReason =
  | 'realtime-priority'
  | 'app-backgrounded'
  | 'relay-cycle-inactive'
  | 'low-battery'
  | 'save-data'
  | 'offline'
  | null;

export interface ActiveRealTimeSession {
  sessionId: string;
  kind: RealTimeSessionKind;
  startedAt: number;
}

export interface AdaptiveMediaPolicy {
  tier: AdaptiveQualityTier;
  chunkSizeKB: number;
  maxVideoHeight: 360 | 480 | 720 | 1080;
  maxVideoFps: 15 | 24 | 30;
  audioBitrateKbps: number;
  maxOutboundRelayKBps: number;
  allowOutboundRelay: boolean;
  pauseReason: RelayPauseReason;
  networkEffectiveType: string;
  downlinkMbps: number;
  saveData: boolean;
  batteryLevel: number | null;
  batteryCharging: boolean | null;
  isLowEndDevice: boolean;
}

export interface RelayCycle24hStatus {
  isActive: boolean;
  remainingMs: number;
  currentScore: number;
  totalEarned: number;
  relayedCount: number;
}

export interface VerifiedRelayChunkRecord {
  id: string;
  bucket: 'relay_node_pool';
  zeroPii: true;
  mediaKind: RecordedMediaKind;
  sha256: string;
  byteLength: number;
  data: Uint8Array;
  storedAt: number;
  lastServedAt?: number;
}

export interface StoreRelayChunkResult {
  ok: boolean;
  verified: boolean;
  sha256: string;
  byteLength: number;
  reason?: string;
}

export interface FetchRelayChunkResult {
  ok: boolean;
  verified: boolean;
  chunkId: string;
  sha256?: string;
  data?: Uint8Array;
  byteLength: number;
  fallbackToOrigin: boolean;
  reason?: string;
}

export interface ServePeerRelayResult {
  served: boolean;
  chunkId: string;
  bytesSent: number;
  sha256?: string;
  data?: Uint8Array;
  pauseReason: RelayPauseReason;
  fallbackUsed: boolean;
  message: string;
}

export interface P2PRelayPoolSnapshot {
  trackMode: 'realtime-priority' | 'relay-active' | 'relay-standby';
  realTimeActive: boolean;
  activeRealTimeSessions: ActiveRealTimeSession[];
  relayCycle24h: RelayCycle24hStatus;
  policy: AdaptiveMediaPolicy;
  relayPoolStats: CacheBucketStats;
  webrtcAvailable: boolean;
  fallbackMode: boolean;
}

// Browser optional API type guards (never rely on non-standard globals directly)
interface NetworkInformationLike {
  effectiveType?: string;
  downlink?: number;
  saveData?: boolean;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

interface BatteryManagerLike {
  level: number;
  charging: boolean;
}

interface NavigatorExtended extends Navigator {
  connection?: NetworkInformationLike;
  mozConnection?: NetworkInformationLike;
  webkitConnection?: NetworkInformationLike;
  deviceMemory?: number;
  getBattery?: () => Promise<BatteryManagerLike>;
}

// Runtime state (volatile in-memory — zero PII persisted)
const activeRealTimeSessionsMap = new Map<string, ActiveRealTimeSession>();
let cachedBatteryLevel: number | null = null;
let cachedBatteryCharging: boolean | null = null;
let batteryProbeAttempted = false;

// Outbound relay bandwidth token window (1-second sliding cap to prevent heat/data spikes)
let outboundWindowStartMs = 0;
let outboundWindowBytesSent = 0;

type RelayStateListener = (snapshot: P2PRelayPoolSnapshot) => void;
const stateListeners = new Set<RelayStateListener>();

function normalizeToUint8Array(payload: Uint8Array | ArrayBuffer | Blob | string): Promise<Uint8Array> {
  if (payload instanceof Uint8Array) {
    return Promise.resolve(payload);
  }
  if (payload instanceof ArrayBuffer) {
    return Promise.resolve(new Uint8Array(payload));
  }
  if (typeof Blob !== 'undefined' && payload instanceof Blob) {
    return payload.arrayBuffer().then((buf) => new Uint8Array(buf));
  }
  return Promise.resolve(new TextEncoder().encode(String(payload ?? '')));
}

/**
 * Lightweight pure-JS SHA-256 fallback (for non-HTTPS origins or restricted WebViews where
 * `crypto.subtle` is unavailable). Runs directly on raw Uint8Array bytes.
 */
function pureJsSha256BytesHex(bytes: Uint8Array): string {
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const W = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      W[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 =
        ((W[i - 15] >>> 7) | (W[i - 15] << 25)) ^
        ((W[i - 15] >>> 18) | (W[i - 15] << 14)) ^
        (W[i - 15] >>> 3);
      const s1 =
        ((W[i - 2] >>> 17) | (W[i - 2] << 15)) ^
        ((W[i - 2] >>> 19) | (W[i - 2] << 13)) ^
        (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }

    let a = H[0];
    let b = H[1];
    let c = H[2];
    let d = H[3];
    let e = H[4];
    let f = H[5];
    let g = H[6];
    let h = H[7];

    for (let i = 0; i < 64; i += 1) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H)
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

/**
 * Computes a lowercase hex SHA-256 checksum for any media chunk payload.
 * Uses hardware-accelerated Web Crypto API when available, with automatic pure-JS fallback.
 */
export async function computeChunkSha256(
  payload: Uint8Array | ArrayBuffer | Blob | string
): Promise<string> {
  const bytes = await normalizeToUint8Array(payload);
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fall through cleanly to pure-JS SHA-256
  }
  return pureJsSha256BytesHex(bytes);
}

function openRelayPoolDB(): Promise<IDBDatabase | null> {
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
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function probeBatteryAsync(): void {
  if (batteryProbeAttempted || typeof navigator === 'undefined') return;
  batteryProbeAttempted = true;
  const nav = navigator as NavigatorExtended;
  if (typeof nav.getBattery !== 'function') return;

  void nav
    .getBattery()
    .then((battery) => {
      cachedBatteryLevel = Number.isFinite(battery.level) ? battery.level : null;
      cachedBatteryCharging = typeof battery.charging === 'boolean' ? battery.charging : null;
    })
    .catch(() => {
      // Gracefully ignore restricted Battery API
    });
}

function isWebRtcAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof window.RTCPeerConnection === 'function';
}

/**
 * Reads the existing 24-hour relay cycle state safely (read-only; never resets or modifies node data).
 */
export function get24HourRelayCycleStatus(): RelayCycle24hStatus {
  const inactive: RelayCycle24hStatus = {
    isActive: false,
    remainingMs: 0,
    currentScore: 0,
    totalEarned: 0,
    relayedCount: 0,
  };
  if (typeof window === 'undefined') return inactive;

  try {
    const raw = window.localStorage.getItem(RELAY_CYCLE_24H_STORAGE_KEY);
    if (!raw) return inactive;
    const parsed = JSON.parse(raw) as Partial<{
      isActive: boolean;
      cycleStartTime: number;
      currentScore: number;
      totalEarned: number;
      relayedCount: number;
    }>;

    const cycleStart = typeof parsed.cycleStartTime === 'number' ? parsed.cycleStartTime : 0;
    const elapsed = cycleStart > 0 ? Math.max(0, Date.now() - cycleStart) : RELAY_CYCLE_DURATION_MS;
    const remainingMs = Math.max(0, RELAY_CYCLE_DURATION_MS - elapsed);
    const isActive = Boolean(parsed.isActive) && remainingMs > 0;

    return {
      isActive,
      remainingMs,
      currentScore: typeof parsed.currentScore === 'number' ? parsed.currentScore : 0,
      totalEarned: typeof parsed.totalEarned === 'number' ? parsed.totalEarned : 0,
      relayedCount: typeof parsed.relayedCount === 'number' ? parsed.relayedCount : 0,
    };
  } catch {
    return inactive;
  }
}

export function is24HourRelayCycleActive(): boolean {
  return get24HourRelayCycleStatus().isActive;
}

// ============================================================================
// TRACK 1: REAL-TIME PRIORITY (LIVE / CALL / VIDEO CALL / MEETING)
// ============================================================================

/**
 * Registers an active low-latency real-time session (LIVE, Call, Video Call, Meeting).
 * Immediately pauses outbound peer-chunk relaying so live streams & calls never stutter or drop.
 */
export function enterRealTimeSession(
  kind: RealTimeSessionKind,
  customSessionId?: string
): string {
  const sessionId =
    customSessionId?.trim() || `rt_${kind}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  activeRealTimeSessionsMap.set(sessionId, {
    sessionId,
    kind,
    startedAt: Date.now(),
  });
  void emitRelayPoolSnapshot();
  return sessionId;
}

/**
 * Releases a real-time session and cleanly resumes background Bucket 2 relay eligibility
 * once all active Live / Call / Meeting sessions have ended.
 */
export function exitRealTimeSession(sessionId: string): void {
  if (activeRealTimeSessionsMap.delete(sessionId)) {
    void emitRelayPoolSnapshot();
  }
}

export function isRealTimeSessionActive(): boolean {
  return activeRealTimeSessionsMap.size > 0;
}

export function getActiveRealTimeSessions(): ActiveRealTimeSession[] {
  return Array.from(activeRealTimeSessionsMap.values());
}

// ============================================================================
// ADAPTIVE QUALITY (ABR) & BATTERY / DATA GUARD
// ============================================================================

/**
 * Evaluates current network, Data-Saver, battery, and device capability to compute
 * a thermal-safe Adaptive Quality (ABR) & Outbound Bandwidth policy.
 */
export function evaluateAdaptivePolicy(): AdaptiveMediaPolicy {
  probeBatteryAsync();

  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
  const nav = (typeof navigator !== 'undefined' ? navigator : {}) as NavigatorExtended;
  const conn = nav.connection || nav.mozConnection || nav.webkitConnection;

  const networkEffectiveType = conn?.effectiveType || '4g';
  const downlinkMbps =
    typeof conn?.downlink === 'number' && Number.isFinite(conn.downlink) && conn.downlink > 0
      ? conn.downlink
      : 5;
  const saveData = Boolean(conn?.saveData);

  const deviceMem = typeof nav.deviceMemory === 'number' ? nav.deviceMemory : 4;
  const cpuCores = typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : 4;
  const isLowEndDevice = deviceMem <= 2 || cpuCores <= 2;

  const isLowBatteryUnplugged =
    cachedBatteryLevel !== null && cachedBatteryLevel < 0.2 && cachedBatteryCharging !== true;

  const realTimeActive = isRealTimeSessionActive();
  const relayCycleActive = is24HourRelayCycleActive();

  let tier: AdaptiveQualityTier = 'balanced';
  let chunkSizeKB = 256;
  let maxVideoHeight: 360 | 480 | 720 | 1080 = 720;
  let maxVideoFps: 15 | 24 | 30 = 24;
  let audioBitrateKbps = 48;
  let maxOutboundRelayKBps = 180;

  if (
    !isOnline ||
    saveData ||
    isLowBatteryUnplugged ||
    networkEffectiveType === 'slow-2g' ||
    networkEffectiveType === '2g' ||
    downlinkMbps < 1.0
  ) {
    tier = 'ultra-light';
    chunkSizeKB = 64;
    maxVideoHeight = 360;
    maxVideoFps = 15;
    audioBitrateKbps = 24;
    maxOutboundRelayKBps = 0;
  } else if (networkEffectiveType === '3g' || downlinkMbps < 2.5 || isLowEndDevice) {
    tier = 'eco';
    chunkSizeKB = 128;
    maxVideoHeight = 480;
    maxVideoFps = 24;
    audioBitrateKbps = 32;
    maxOutboundRelayKBps = 64;
  } else if (downlinkMbps >= 8 && !isLowEndDevice && cachedBatteryCharging !== false) {
    tier = 'high';
    chunkSizeKB = 512;
    maxVideoHeight = 1080;
    maxVideoFps = 30;
    audioBitrateKbps = 64;
    maxOutboundRelayKBps = 450;
  }

  const isAppBackgrounded = typeof document !== 'undefined' && Boolean(document.hidden);

  let pauseReason: RelayPauseReason = null;
  if (realTimeActive) {
    pauseReason = 'realtime-priority';
  } else if (isAppBackgrounded) {
    pauseReason = 'app-backgrounded';
  } else if (!isOnline) {
    pauseReason = 'offline';
  } else if (!relayCycleActive) {
    pauseReason = 'relay-cycle-inactive';
  } else if (saveData) {
    pauseReason = 'save-data';
  } else if (isLowBatteryUnplugged) {
    pauseReason = 'low-battery';
  }

  const allowOutboundRelay = pauseReason === null && maxOutboundRelayKBps > 0;
  if (!allowOutboundRelay) {
    maxOutboundRelayKBps = 0;
  }

  return {
    tier,
    chunkSizeKB,
    maxVideoHeight,
    maxVideoFps,
    audioBitrateKbps,
    maxOutboundRelayKBps,
    allowOutboundRelay,
    pauseReason,
    networkEffectiveType,
    downlinkMbps,
    saveData,
    batteryLevel: cachedBatteryLevel,
    batteryCharging: cachedBatteryCharging,
    isLowEndDevice,
  };
}

/**
 * Returns battery-safe, low-latency WebRTC MediaStreamConstraints tailored to the
 * current ABR policy for Live, Call, Video Call, or Meeting.
 */
export function getAdaptiveRealTimeConstraints(kind: RealTimeSessionKind): MediaStreamConstraints {
  const policy = evaluateAdaptivePolicy();
  const audioConstraints: MediaTrackConstraints = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  };

  if (kind === 'call') {
    return { audio: audioConstraints, video: false };
  }

  const targetHeight = Math.min(policy.maxVideoHeight, kind === 'meeting' ? 480 : 720);
  const targetWidth = Math.round((targetHeight * 16) / 9);

  return {
    audio: audioConstraints,
    video: {
      facingMode: 'user',
      width: { ideal: targetWidth, max: targetWidth },
      height: { ideal: targetHeight, max: targetHeight },
      frameRate: { ideal: policy.maxVideoFps, max: policy.maxVideoFps },
    },
  };
}

// ============================================================================
// TRACK 2: VERIFIED ZERO-PII RECORDED MEDIA RELAY (BUCKET 2 ONLY)
// ============================================================================

/**
 * Verifies a chunk's SHA-256 checksum and stores it strictly inside Bucket 2 (`relay_node_pool`).
 * Rejects forged, tampered, or mismatched chunks before they ever touch IndexedDB.
 */
export async function storeVerifiedRelayChunk(
  chunkId: string,
  payload: Uint8Array | ArrayBuffer | Blob | string,
  expectedSha256: string,
  mediaKind: RecordedMediaKind = 'popclip'
): Promise<StoreRelayChunkResult> {
  const cleanId = (chunkId || '').trim();
  const cleanExpected = (expectedSha256 || '').trim().toLowerCase();
  if (!cleanId || !/^[a-f0-9]{64}$/.test(cleanExpected)) {
    return {
      ok: false,
      verified: false,
      sha256: '',
      byteLength: 0,
      reason: 'invalid-chunk-id-or-sha256',
    };
  }

  const bytes = await normalizeToUint8Array(payload);
  const actualSha256 = await computeChunkSha256(bytes);

  if (actualSha256 !== cleanExpected) {
    return {
      ok: false,
      verified: false,
      sha256: actualSha256,
      byteLength: bytes.byteLength,
      reason: 'sha256-mismatch-rejected',
    };
  }

  const db = await openRelayPoolDB();
  if (!db) {
    return {
      ok: false,
      verified: true,
      sha256: actualSha256,
      byteLength: bytes.byteLength,
      reason: 'indexeddb-unavailable-fallback',
    };
  }

  try {
    if (!db.objectStoreNames.contains(RELAY_NODE_POOL_STORE)) {
      return {
        ok: false,
        verified: true,
        sha256: actualSha256,
        byteLength: bytes.byteLength,
        reason: 'relay-store-missing',
      };
    }

    const record: VerifiedRelayChunkRecord = {
      id: cleanId,
      bucket: 'relay_node_pool',
      zeroPii: true,
      mediaKind,
      sha256: actualSha256,
      byteLength: bytes.byteLength,
      data: bytes,
      storedAt: Date.now(),
    };

    const saved = await new Promise<boolean>((resolve) => {
      try {
        const tx = db.transaction([RELAY_NODE_POOL_STORE], 'readwrite');
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
        tx.objectStore(RELAY_NODE_POOL_STORE).put(record);
      } catch {
        resolve(false);
      }
    });

    if (saved) {
      void emitRelayPoolSnapshot();
    }

    return {
      ok: saved,
      verified: true,
      sha256: actualSha256,
      byteLength: bytes.byteLength,
      reason: saved ? undefined : 'write-failed-fallback',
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
 * Fetches a Zero-PII chunk from Bucket 2 (`relay_node_pool`) and re-verifies its SHA-256
 * checksum on read. Quarantines corrupted chunks automatically and falls back safely.
 */
export async function fetchVerifiedRelayChunk(
  chunkId: string,
  expectedSha256?: string
): Promise<FetchRelayChunkResult> {
  const cleanId = (chunkId || '').trim();
  if (!cleanId) {
    return {
      ok: false,
      verified: false,
      chunkId: '',
      byteLength: 0,
      fallbackToOrigin: true,
      reason: 'empty-chunk-id',
    };
  }

  const db = await openRelayPoolDB();
  if (!db) {
    return {
      ok: false,
      verified: false,
      chunkId: cleanId,
      byteLength: 0,
      fallbackToOrigin: true,
      reason: 'indexeddb-unavailable',
    };
  }

  try {
    if (!db.objectStoreNames.contains(RELAY_NODE_POOL_STORE)) {
      return {
        ok: false,
        verified: false,
        chunkId: cleanId,
        byteLength: 0,
        fallbackToOrigin: true,
        reason: 'relay-store-missing',
      };
    }

    const record = await new Promise<Partial<VerifiedRelayChunkRecord> | null>((resolve) => {
      try {
        const tx = db.transaction([RELAY_NODE_POOL_STORE], 'readonly');
        const req = tx.objectStore(RELAY_NODE_POOL_STORE).get(cleanId);
        req.onsuccess = () => resolve((req.result as Partial<VerifiedRelayChunkRecord>) ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });

    if (!record || !record.data) {
      return {
        ok: false,
        verified: false,
        chunkId: cleanId,
        byteLength: 0,
        fallbackToOrigin: true,
        reason: 'chunk-not-found',
      };
    }

    const bytes = await normalizeToUint8Array(record.data);
    const actualSha256 = await computeChunkSha256(bytes);
    const targetHash = (expectedSha256 || record.sha256 || '').trim().toLowerCase();

    if (targetHash && actualSha256 !== targetHash) {
      // Evict corrupted chunk ONLY from Bucket 2 so bad data is never served
      try {
        const delTx = db.transaction([RELAY_NODE_POOL_STORE], 'readwrite');
        delTx.objectStore(RELAY_NODE_POOL_STORE).delete(cleanId);
      } catch {
        // Ignore cleanup failure safely
      }
      return {
        ok: false,
        verified: false,
        chunkId: cleanId,
        byteLength: 0,
        fallbackToOrigin: true,
        reason: 'sha256-integrity-failed',
      };
    }

    return {
      ok: true,
      verified: true,
      chunkId: cleanId,
      sha256: actualSha256,
      data: bytes,
      byteLength: bytes.byteLength,
      fallbackToOrigin: false,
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
 * Serves a verified Zero-PII chunk from Bucket 2 (`relay_node_pool`) to a peer ONLY when:
 * - No Live / Call / Video Call / Meeting real-time session is active
 * - The 24-hour relay cycle is active
 * - Battery/Data Guard permits outbound relay
 * - Outbound bandwidth stays within the adaptive KB/s thermal-safe cap
 *
 * Always resolves cleanly (never throws) with an explicit automatic fallback signal.
 */
export async function servePeerRelayChunk(
  chunkId: string,
  expectedSha256?: string
): Promise<ServePeerRelayResult> {
  const policy = evaluateAdaptivePolicy();

  if (!policy.allowOutboundRelay) {
    return {
      served: false,
      chunkId,
      bytesSent: 0,
      pauseReason: policy.pauseReason,
      fallbackUsed: true,
      message:
        policy.pauseReason === 'realtime-priority'
          ? 'พักการส่งต่อแคชชั่วคราวเพื่อให้โหมดเรียลไทม์ (LIVE / Call / Meet) ลื่นไหลสูงสุด'
          : policy.pauseReason === 'relay-cycle-inactive'
            ? 'รอบโหนด 24 ชม. ยังไม่ได้เปิดใช้งาน ระบบสลับไปดึงจากแหล่งหลักให้อัตโนมัติ'
            : 'โหมดประหยัดแบตเตอรี่และอินเทอร์เน็ตทำงานอยู่ ระบบสลับไปแหล่งสำรองให้อัตโนมัติ',
    };
  }

  const now = Date.now();
  if (now - outboundWindowStartMs >= 1000) {
    outboundWindowStartMs = now;
    outboundWindowBytesSent = 0;
  }

  const maxBytesPerSecond = policy.maxOutboundRelayKBps * 1024;
  if (outboundWindowBytesSent >= maxBytesPerSecond) {
    return {
      served: false,
      chunkId,
      bytesSent: 0,
      pauseReason: null,
      fallbackUsed: true,
      message: 'จำกัดแบนด์วิดท์ขาออกเพื่อกันเครื่องร้อน ระบบสลับไปโหนดถัดไปให้อัตโนมัติ',
    };
  }

  const fetched = await fetchVerifiedRelayChunk(chunkId, expectedSha256);
  if (!fetched.ok || !fetched.data) {
    return {
      served: false,
      chunkId,
      bytesSent: 0,
      pauseReason: null,
      fallbackUsed: true,
      message: 'ไม่พบชิ้นส่วนหรือตรวจแฮชไม่ผ่าน ระบบสลับไปโหลดจากแหล่งสำรองให้อัตโนมัติ',
    };
  }

  outboundWindowBytesSent += fetched.byteLength;

  return {
    served: true,
    chunkId,
    bytesSent: fetched.byteLength,
    sha256: fetched.sha256,
    data: fetched.data,
    pauseReason: null,
    fallbackUsed: !isWebRtcAvailable(),
    message: 'ส่งต่อชิ้นส่วน Zero-PII ที่ผ่านการตรวจสอบ SHA-256 สำเร็จ',
  };
}

/**
 * Returns a complete, zero-throw status snapshot of the Dual-Track P2P Relay Pool.
 */
export async function getP2PRelayPoolSnapshot(): Promise<P2PRelayPoolSnapshot> {
  const [stats, policy, relayCycle24h] = await Promise.all([
    getChunkCacheStats(),
    Promise.resolve(evaluateAdaptivePolicy()),
    Promise.resolve(get24HourRelayCycleStatus()),
  ]);

  const realTimeActive = isRealTimeSessionActive();
  const trackMode: P2PRelayPoolSnapshot['trackMode'] = realTimeActive
    ? 'realtime-priority'
    : policy.allowOutboundRelay
      ? 'relay-active'
      : 'relay-standby';

  return {
    trackMode,
    realTimeActive,
    activeRealTimeSessions: getActiveRealTimeSessions(),
    relayCycle24h,
    policy,
    relayPoolStats: stats.relayNodePool,
    webrtcAvailable: isWebRtcAvailable(),
    fallbackMode: !isWebRtcAvailable() || !policy.allowOutboundRelay,
  };
}

async function emitRelayPoolSnapshot(): Promise<void> {
  if (stateListeners.size === 0) return;
  try {
    const snapshot = await getP2PRelayPoolSnapshot();
    stateListeners.forEach((listener) => {
      try {
        listener(snapshot);
      } catch {
        // Protect other subscribers cleanly
      }
    });
  } catch {
    // Never throw on background listener updates
  }
}

/**
 * Subscribes to real-time Dual-Track & Relay Pool state changes.
 */
export function subscribeP2PRelayState(listener: RelayStateListener): () => void {
  stateListeners.add(listener);
  void getP2PRelayPoolSnapshot().then((snap) => {
    try {
      listener(snap);
    } catch {
      // Ignore initial subscriber error
    }
  });
  return () => {
    stateListeners.delete(listener);
  };
}
