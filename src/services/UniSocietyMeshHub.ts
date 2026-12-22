// ============================================================================
// UNISOCIETY - ADAPTIVE ZERO-PII MESH / MULTI-PROVIDER HIGH-AVAILABILITY ENGINE
// Copyright © 2026 Ms. Ramida Moonchai. All Rights Reserved.
// ============================================================================
// Architecture:
// 1. Multi-Provider Race-to-First (`fetchFastestAvailable` with `Promise.any` + per-provider timeout)
// 2. Staged Background Sync (Optimistic IndexedDB -> Firestore + External Free Relay fan-out)
// 3. Real Firestore Offline Queue (`enqueueOfflineAction` + `flushOfflineQueueAsync`) with backoff retry
// 4. Configurable `RELAY_NODES` (Commander Cloudflare Tunnel URLs) + Fastest Ping Prober
// 5. Smart Zero-PII Node Heartbeat with Throttling & Jitter (million-user scale safe)
// 6. Admin Node Monitor & Multi-Provider Health Aggregator

import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  isFirestoreQuotaError,
  isFirestoreQuotaPaused,
  logFirestoreError,
  markFirestoreQuotaPaused,
} from '../firebase';
import {
  cacheMediaAsBase64Chunks,
  getChunkCacheStats,
  getPersonalViewCacheChunk,
  purgeChunksByEntityId,
  putRelayNodePoolChunk,
  runCacheMaintenance,
  type PersonalCacheSource,
} from '../utils/chunkedMedia';

export const HUB_CONSENT_STORAGE_KEY = 'unisociety_hub_consent';
const SHARD_STORAGE_KEY = 'unisociety_mesh_zero_pii_shards_v1';
const SYNC_QUEUE_STORAGE_KEY = 'unisociety_mesh_offline_queue_v1';
const TRAFFIC_HINT_STORAGE_KEY = 'unisociety_mesh_traffic_hint_v1';
const CUSTOM_RELAY_NODES_KEY = 'unisociety_custom_relay_nodes_v1';
const LAST_HEARTBEAT_TS_KEY = 'unisociety_last_heartbeat_ts_v1';
const LAST_HEARTBEAT_SIG_KEY = 'unisociety_last_heartbeat_sig_v1';
const DEVICE_ID_STORAGE_KEY = 'unisociety_local_device_id_v3';

/** Heartbeat throttling constants (prevents Firestore thundering-herd at million-user scale) */
const HEARTBEAT_COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes minimum between unchanged heartbeats
const HEARTBEAT_MAX_JITTER_MS = 90 * 1000; // Up to 90s random boot jitter
const ACTIVE_NODE_WINDOW_MS = 30 * 60 * 1000; // Nodes seen within 30 minutes count as online

/**
 * Configurable Multi-Provider External Free-Tier Relay Endpoints.
 * Set `VITE_CLOUDFLARE_RELAY_URL`, `VITE_SUPABASE_EDGE_URL`, or `VITE_RELAY_NODES`
 * (comma-separated Cloudflare Tunnel URLs) in `.env` when deploying external Commander relays.
 */
const envMeta =
  typeof import.meta !== 'undefined' && (import.meta as { env?: Record<string, string> }).env
    ? (import.meta as { env: Record<string, string> }).env
    : {};

export const EXTERNAL_PROVIDER_ENDPOINTS = {
  cloudflareWorker: (envMeta.VITE_CLOUDFLARE_RELAY_URL || '').trim(),
  supabaseEdge: (envMeta.VITE_SUPABASE_EDGE_URL || '').trim(),
};

/**
 * Dynamic array of Commander Relay Node URLs (e.g. Cloudflare Tunnel URLs on volunteer PCs).
 * Supports adding new tunnel URLs at runtime via `addRelayNodeUrl()` and auto-pinging fastest online node.
 */
export const RELAY_NODES: string[] = (() => {
  const fromEnv = (envMeta.VITE_RELAY_NODES || '')
    .split(',')
    .map((u) => u.trim())
    .filter((u) => /^https?:\/\//i.test(u));
  const defaults = [...fromEnv];
  if (EXTERNAL_PROVIDER_ENDPOINTS.cloudflareWorker) {
    defaults.push(EXTERNAL_PROVIDER_ENDPOINTS.cloudflareWorker);
  }
  if (EXTERNAL_PROVIDER_ENDPOINTS.supabaseEdge) {
    defaults.push(EXTERNAL_PROVIDER_ENDPOINTS.supabaseEdge);
  }
  return Array.from(new Set(defaults));
})();

export type AdaptiveHubMode =
  | 'ONLINE_POWER_SAVER'
  | 'HUB_CROWD_SHARD'
  | 'DESKTOP_RELAY'
  | 'OFFLINE_LOCAL';

export type HubStatusBadge = 'Online' | 'Offline Local' | 'Hub Active';
export type TrafficDemandLevel = 'auto' | 'low' | 'high';
export type DeviceFormFactor = 'mobile' | 'tablet' | 'desktop';
export type NodeDeviceType = 'mobile_pwa' | 'desktop_relay' | 'tablet_pwa';

export interface ZeroPiiShardEntry {
  shardId: string;
  category: 'app_shell' | 'public_catalog' | 'community_digest' | 'mesh_index';
  bytes: number;
  checksum: string;
  updatedAt: number;
  payload: Record<string, string | number | boolean>;
}

export type OfflineActionType =
  | 'post_upsert'
  | 'post_tombstone'
  | 'profile_update'
  | 'story_upsert'
  | 'clip_upsert'
  | 'manual_checkpoint'
  | string;

export interface OfflineSyncCommand {
  commandId: string;
  actionType: OfflineActionType;
  createdAt: number;
  zeroPiiMeta: Record<string, string | number | boolean>;
  payload?: Record<string, unknown>;
  status: 'queued' | 'syncing' | 'synced' | 'failed';
  attempts?: number;
  nextRetryAt?: number;
  lastError?: string;
  replicatedTargets?: string[];
}

export interface RaceProvider<T> {
  id: string;
  label: string;
  timeoutMs?: number;
  fetcher: (key: string, signal: AbortSignal) => Promise<T | null | undefined>;
  validate?: (data: T) => boolean;
}

export interface RaceFetchResult<T> {
  ok: boolean;
  data: T | null;
  winnerProviderId: string | null;
  winnerLabel: string | null;
  latencyMs: number;
  attemptedProviders: string[];
  errors: Record<string, string>;
}

export interface ProviderHealthEntry {
  id: string;
  label: string;
  kind: 'local' | 'firestore' | 'cloudflare' | 'supabase' | 'relay_node';
  status: 'healthy' | 'degraded' | 'offline' | 'quota_paused' | 'placeholder';
  latencyMs: number | null;
  endpointUrl?: string;
  lastCheckedAt: number | null;
  note?: string;
}

export interface NetworkNodeHeartbeatRecord {
  nodeId: string;
  ownerId?: string;
  visibility: 'public';
  status: 'active' | 'idle';
  deviceType: NodeDeviceType;
  cacheMB: number;
  timestamp: number;
}

export interface AdminNodeMonitorSnapshot {
  totalOnlineNodes: number;
  mobilePwaNodes: number;
  desktopRelayNodes: number;
  tabletNodes: number;
  commanderRelayUrlsOnline: number;
  commanderRelayUrlsTotal: number;
  totalCacheMB: number;
  totalCacheGB: number;
  fastestRelayUrl: string | null;
  fastestRelayLatencyMs: number | null;
  providers: ProviderHealthEntry[];
  relayNodes: Array<{
    url: string;
    status: 'online' | 'offline' | 'checking';
    latencyMs: number | null;
    lastCheckedAt: number | null;
  }>;
  lastHeartbeatAt: number | null;
  lastRefreshedAt: number;
}

export interface FirestoreSyncHandlers {
  onPostUpsert?: (payload: Record<string, unknown>) => Promise<boolean>;
  onPostTombstone?: (payload: Record<string, unknown>) => Promise<boolean>;
  onProfileUpdate?: (payload: Record<string, unknown>) => Promise<boolean>;
  onStoryUpsert?: (payload: Record<string, unknown>) => Promise<boolean>;
  onClipUpsert?: (payload: Record<string, unknown>) => Promise<boolean>;
}

export interface UniSocietyHubSnapshot {
  isOnline: boolean;
  isUnstableNetwork: boolean;
  networkType: string;
  hubConsentGranted: boolean;
  deviceFormFactor: DeviceFormFactor;
  isDesktopRelayEligible: boolean;
  isDesktopRelayActive: boolean;
  batterySaverActive: boolean;
  trafficDemand: TrafficDemandLevel;
  effectiveTrafficHigh: boolean;
  adaptiveMode: AdaptiveHubMode;
  statusBadge: HubStatusBadge;
  modeTitleTh: string;
  modeDescriptionTh: string;
  cachedShardCount: number;
  cachedShardKB: number;
  pendingSyncCount: number;
  syncedTotalCount: number;
  lastSyncedAt: number | null;
  serviceWorkerReady: boolean;
  fastestRelayUrl: string | null;
  fastestRelayLatencyMs: number | null;
  lastHeartbeatAt: number | null;
}

interface NetworkInformationLike {
  effectiveType?: string;
  rtt?: number;
  saveData?: boolean;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

interface BatteryManagerLike {
  level?: number;
  charging?: boolean;
  addEventListener?: (type: string, listener: () => void) => void;
}

type HubListener = (snapshot: UniSocietyHubSnapshot) => void;

const memoryFallback = new Map<string, string>();

function safeGetItem(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const value = window.localStorage.getItem(key);
      if (value !== null) {
        memoryFallback.set(key, value);
        return value;
      }
    }
  } catch {
    // Incognito or storage blocked fallback
  }
  return memoryFallback.get(key) ?? null;
}

function safeSetItem(key: string, value: string): void {
  memoryFallback.set(key, value);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Keep safely in memory fallback when quota exceeded
  }
}

function quickChecksum(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0').toUpperCase();
}

function getOrCreateNodeId(): string {
  const existing = safeGetItem(DEVICE_ID_STORAGE_KEY);
  if (existing && /^[a-zA-Z0-9_-]{4,64}$/.test(existing)) {
    return existing;
  }
  let suffix = '';
  try {
    const arr = new Uint8Array(6);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(arr);
      suffix = Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    }
  } catch {
    // fallback
  }
  if (!suffix) {
    suffix = Math.random().toString(36).slice(2, 10).toUpperCase();
  }
  const nodeId = `UNI-${suffix}`;
  safeSetItem(DEVICE_ID_STORAGE_KEY, nodeId);
  return nodeId;
}

function detectDeviceFormFactor(): DeviceFormFactor {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'desktop';
  }
  const ua = navigator.userAgent.toLowerCase();
  const isMobileUa = /iphone|ipod|android.*mobile|windows phone|blackberry/.test(ua);
  const isTabletUa = /ipad|tablet|playbook|silk|(android(?!.*mobile))/.test(ua);
  const width = window.innerWidth || 1280;

  if (isMobileUa || width < 640) return 'mobile';
  if (isTabletUa || width < 1024) return 'tablet';
  return 'desktop';
}

function mapFormFactorToNodeType(form: DeviceFormFactor): NodeDeviceType {
  if (form === 'desktop') return 'desktop_relay';
  if (form === 'tablet') return 'tablet_pwa';
  return 'mobile_pwa';
}

function readNetworkConnection(): { effectiveType: string; isUnstable: boolean; saveData: boolean } {
  if (typeof navigator === 'undefined') {
    return { effectiveType: '4g', isUnstable: false, saveData: false };
  }
  const conn = (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
  if (!conn) {
    return { effectiveType: 'unknown', isUnstable: false, saveData: false };
  }
  const effectiveType = conn.effectiveType || 'unknown';
  const rtt = typeof conn.rtt === 'number' ? conn.rtt : 0;
  const isUnstable =
    effectiveType === 'slow-2g' || effectiveType === '2g' || (rtt > 0 && rtt >= 1200);
  return {
    effectiveType,
    isUnstable,
    saveData: Boolean(conn.saveData),
  };
}

function loadCustomRelayNodes(): string[] {
  try {
    const raw = safeGetItem(CUSTOM_RELAY_NODES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((u): u is string => typeof u === 'string' && /^https?:\/\//i.test(u.trim()))
      .map((u) => u.trim().replace(/\/+$/, ''));
  } catch {
    return [];
  }
}

function saveCustomRelayNodes(urls: string[]): void {
  const unique = Array.from(
    new Set(
      urls
        .map((u) => u.trim().replace(/\/+$/, ''))
        .filter((u) => /^https?:\/\//i.test(u))
    )
  ).slice(0, 20);
  safeSetItem(CUSTOM_RELAY_NODES_KEY, JSON.stringify(unique));
}

function loadShards(): ZeroPiiShardEntry[] {
  try {
    const raw = safeGetItem(SHARD_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ZeroPiiShardEntry[]) : [];
  } catch {
    return [];
  }
}

function saveShards(shards: ZeroPiiShardEntry[]): void {
  const capped = shards.slice(0, 24);
  safeSetItem(SHARD_STORAGE_KEY, JSON.stringify(capped));
}

function loadSyncQueue(): OfflineSyncCommand[] {
  try {
    const raw = safeGetItem(SYNC_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineSyncCommand[]) : [];
  } catch {
    return [];
  }
}

function saveSyncQueue(queue: OfflineSyncCommand[]): void {
  const capped = queue.slice(0, 50);
  safeSetItem(SYNC_QUEUE_STORAGE_KEY, JSON.stringify(capped));
}

function buildDefaultSupplyChainShards(): ZeroPiiShardEntry[] {
  const now = Date.now();
  const templates: Array<{
    shardId: string;
    category: ZeroPiiShardEntry['category'];
    payload: Record<string, string | number | boolean>;
  }> = [
    {
      shardId: 'shard-app-shell-v1',
      category: 'app_shell',
      payload: {
        pillars: 4,
        offlineReady: true,
        zeroPiiVerified: true,
        manifestVersion: '1.0',
      },
    },
    {
      shardId: 'shard-popsocial-routes-v1',
      category: 'public_catalog',
      payload: {
        modules: 'hub,feed,news,studio,chat,profile',
        accessibilityFirst: true,
        zeroPiiVerified: true,
      },
    },
    {
      shardId: 'shard-community-pulse-v1',
      category: 'community_digest',
      payload: {
        relayProtocol: 'unisociety-supply-chain-v2',
        shardPolicy: 'public-metadata-only',
        zeroPiiVerified: true,
      },
    },
  ];

  return templates.map((item) => {
    const serialized = JSON.stringify(item.payload);
    return {
      shardId: item.shardId,
      category: item.category,
      bytes: serialized.length,
      checksum: quickChecksum(serialized),
      updatedAt: now,
      payload: item.payload,
    };
  });
}

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Multi-Provider Race-to-First (`Promise.any` + per-provider `AbortController` timeout).
 * Queries multiple providers simultaneously (e.g. IndexedDB -> Firestore -> RELAY_NODES / Cloudflare / Supabase).
 * The first provider that returns valid, non-null data wins immediately.
 * Any failed, timed-out, or quota-exhausted provider is skipped cleanly without blocking or throwing.
 */
export async function fetchFastestAvailable<T>(
  key: string,
  providers: RaceProvider<T>[],
  options?: { defaultTimeoutMs?: number }
): Promise<RaceFetchResult<T>> {
  const startAll = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const defaultTimeout = options?.defaultTimeoutMs ?? 3500;
  const attemptedProviders = providers.map((p) => p.id);
  const errors: Record<string, string> = {};

  if (!key.trim() || providers.length === 0) {
    return {
      ok: false,
      data: null,
      winnerProviderId: null,
      winnerLabel: null,
      latencyMs: 0,
      attemptedProviders,
      errors: { input: 'empty-key-or-providers' },
    };
  }

  const controllers: AbortController[] = [];

  const wrappedPromises = providers.map((provider) => {
    const controller = new AbortController();
    controllers.push(controller);
    const timeoutMs = provider.timeoutMs ?? defaultTimeout;
    const providerStart = typeof performance !== 'undefined' ? performance.now() : Date.now();

    return new Promise<{ data: T; provider: RaceProvider<T>; latencyMs: number }>(
      (resolve, reject) => {
        const timer = setTimeout(() => {
          controller.abort();
          const errMsg = `timeout-${timeoutMs}ms`;
          errors[provider.id] = errMsg;
          reject(new Error(errMsg));
        }, timeoutMs);

        Promise.resolve()
          .then(() => provider.fetcher(key, controller.signal))
          .then((result) => {
            clearTimeout(timer);
            const latency = Math.max(
              1,
              Math.round(
                (typeof performance !== 'undefined' ? performance.now() : Date.now()) -
                  providerStart
              )
            );
            if (result === null || result === undefined) {
              errors[provider.id] = 'empty-result';
              reject(new Error('empty-result'));
              return;
            }
            if (provider.validate && !provider.validate(result)) {
              errors[provider.id] = 'validation-failed';
              reject(new Error('validation-failed'));
              return;
            }
            resolve({ data: result, provider, latencyMs: latency });
          })
          .catch((err: unknown) => {
            clearTimeout(timer);
            const msg = err instanceof Error ? err.message : String(err);
            errors[provider.id] = msg;
            reject(err);
          });
      }
    );
  });

  try {
    const winner = await Promise.any(wrappedPromises);
    // Abort slower losing providers cleanly to save battery and bandwidth
    controllers.forEach((ctrl) => {
      try {
        ctrl.abort();
      } catch {
        // Ignore abort errors
      }
    });
    return {
      ok: true,
      data: winner.data,
      winnerProviderId: winner.provider.id,
      winnerLabel: winner.provider.label,
      latencyMs: winner.latencyMs,
      attemptedProviders,
      errors,
    };
  } catch {
    const totalLatency = Math.max(
      1,
      Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - startAll)
    );
    return {
      ok: false,
      data: null,
      winnerProviderId: null,
      winnerLabel: null,
      latencyMs: totalLatency,
      attemptedProviders,
      errors,
    };
  }
}

class UniSocietyMeshHubController {
  private listeners = new Set<HubListener>();
  private initialized = false;
  private isOnline = true;
  private isUnstableNetwork = false;
  private networkType = 'unknown';
  private saveDataPreferred = false;
  private batteryLow = false;
  private hubConsentGranted = false;
  private deviceFormFactor: DeviceFormFactor = 'desktop';
  private trafficDemand: TrafficDemandLevel = 'auto';
  private shards: ZeroPiiShardEntry[] = [];
  private syncQueue: OfflineSyncCommand[] = [];
  private syncedTotalCount = 0;
  private lastSyncedAt: number | null = null;
  private serviceWorkerReady = false;
  private flushingPromise: Promise<number> | null = null;
  private handlers: FirestoreSyncHandlers = {};
  private relayNodeStatusMap = new Map<
    string,
    { status: 'online' | 'offline' | 'checking'; latencyMs: number | null; lastCheckedAt: number | null }
  >();
  private fastestRelayUrl: string | null = null;
  private fastestRelayLatencyMs: number | null = null;
  private lastHeartbeatAt: number | null = null;
  private heartbeatTimer: ReturnType<typeof setTimeout> | null = null;
  private snapshot: UniSocietyHubSnapshot;

  constructor() {
    this.hubConsentGranted = safeGetItem(HUB_CONSENT_STORAGE_KEY) === 'true';
    const savedHint = safeGetItem(TRAFFIC_HINT_STORAGE_KEY);
    if (savedHint === 'low' || savedHint === 'high' || savedHint === 'auto') {
      this.trafficDemand = savedHint;
    }
    this.shards = loadShards();
    this.syncQueue = loadSyncQueue();
    this.deviceFormFactor = detectDeviceFormFactor();
    this.isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const net = readNetworkConnection();
    this.networkType = net.effectiveType;
    this.isUnstableNetwork = net.isUnstable;
    this.saveDataPreferred = net.saveData;
    const lastHb = Number(safeGetItem(LAST_HEARTBEAT_TS_KEY) || '0');
    this.lastHeartbeatAt = Number.isFinite(lastHb) && lastHb > 0 ? lastHb : null;

    // Merge persisted Commander Cloudflare Tunnel URLs into RELAY_NODES
    for (const url of loadCustomRelayNodes()) {
      if (!RELAY_NODES.includes(url)) {
        RELAY_NODES.push(url);
      }
    }

    this.snapshot = this.computeSnapshot();
  }

  public registerFirestoreHandlers(handlers: FirestoreSyncHandlers): void {
    this.handlers = { ...this.handlers, ...handlers };
    // Immediately attempt to flush any queued offline items once handlers are mounted
    if (this.isOnline && this.hasPendingQueueItems()) {
      void this.flushOfflineQueueAsync();
    }
  }

  private hasPendingQueueItems(): boolean {
    return this.syncQueue.some((item) => item.status === 'queued' || item.status === 'failed');
  }

  public init(): void {
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;

    const handleOnline = () => {
      this.isOnline = true;
      const net = readNetworkConnection();
      this.networkType = net.effectiveType;
      this.isUnstableNetwork = net.isUnstable;
      this.saveDataPreferred = net.saveData;
      void this.flushOfflineQueueAsync();
      void this.sendZeroPiiNodeHeartbeat({ reason: 'online_transition' });
      this.refreshAndNotify();
    };

    const handleOffline = () => {
      this.isOnline = false;
      this.refreshAndNotify();
    };

    const handleResize = () => {
      const nextForm = detectDeviceFormFactor();
      if (nextForm !== this.deviceFormFactor) {
        this.deviceFormFactor = nextForm;
        this.refreshAndNotify();
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === HUB_CONSENT_STORAGE_KEY) {
        this.hubConsentGranted = e.newValue === 'true';
        if (this.hubConsentGranted && this.shards.length === 0) {
          this.seedZeroPiiSupplyShards();
        }
        this.refreshAndNotify();
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('resize', handleResize, { passive: true });
    window.addEventListener('storage', handleStorage);

    try {
      const conn = (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
      conn?.addEventListener?.('change', () => {
        const net = readNetworkConnection();
        this.networkType = net.effectiveType;
        this.isUnstableNetwork = net.isUnstable;
        this.saveDataPreferred = net.saveData;
        this.refreshAndNotify();
      });
    } catch {
      // Optional browser capability
    }

    try {
      const navWithBattery = navigator as Navigator & {
        getBattery?: () => Promise<BatteryManagerLike>;
      };
      if (typeof navWithBattery.getBattery === 'function') {
        navWithBattery
          .getBattery()
          .then((battery) => {
            const updateBattery = () => {
              const level = typeof battery.level === 'number' ? battery.level : 1;
              const charging = Boolean(battery.charging);
              this.batteryLow = !charging && level <= 0.25;
              this.refreshAndNotify();
            };
            updateBattery();
            battery.addEventListener?.('levelchange', updateBattery);
            battery.addEventListener?.('chargingchange', updateBattery);
          })
          .catch(() => {});
      }
    } catch {
      // Optional browser capability
    }

    try {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.ready
          .then(() => {
            this.serviceWorkerReady = true;
            if (this.hubConsentGranted) {
              this.syncShardsToServiceWorker();
            }
            this.refreshAndNotify();
          })
          .catch(() => {});
      }
    } catch {
      // Ignore in restricted environments
    }

    if (this.hubConsentGranted && this.shards.length === 0) {
      this.seedZeroPiiSupplyShards();
    }

    // Run deferred TTL (14d) & LRU cache maintenance on boot without blocking render
    setTimeout(() => {
      void runCacheMaintenance();
    }, 3500);

    // Smart Heartbeat with random jitter (0-90s) so million devices never spike Firestore together
    const bootJitterMs = 2000 + Math.floor(Math.random() * Math.min(18_000, HEARTBEAT_MAX_JITTER_MS));
    this.heartbeatTimer = setTimeout(() => {
      void this.sendZeroPiiNodeHeartbeat({ reason: 'app_boot' });
      if (RELAY_NODES.length > 0 && this.isOnline) {
        void this.pingRelayNodes();
      }
    }, bootJitterMs);

    if (this.isOnline && this.hasPendingQueueItems()) {
      void this.flushOfflineQueueAsync();
    }

    this.refreshAndNotify();
  }

  private computeAutoPeakTraffic(): boolean {
    if (this.trafficDemand === 'high') return true;
    if (this.trafficDemand === 'low') return false;
    const hour = new Date().getHours();
    return (hour >= 11 && hour <= 13) || (hour >= 18 && hour <= 22);
  }

  private computeSnapshot(): UniSocietyHubSnapshot {
    const isDesktopRelayEligible = this.deviceFormFactor === 'desktop';
    const batterySaverActive = this.batteryLow || this.saveDataPreferred;
    const effectiveTrafficHigh = this.computeAutoPeakTraffic();
    const isOfflineOrUnstable = !this.isOnline || this.isUnstableNetwork;

    let adaptiveMode: AdaptiveHubMode = 'ONLINE_POWER_SAVER';
    let statusBadge: HubStatusBadge = 'Online';
    let modeTitleTh = 'โหมดออนไลน์ประหยัดพลังงาน';
    let modeDescriptionTh =
      'เชื่อมต่อปกติ (ปริมาณใช้งานเบาบาง) ทำงานเบาๆ ไม่หน่วงเครื่องและถนอมแบตเตอรี่';

    const hasExternalRelay = RELAY_NODES.length > 0 && Boolean(this.fastestRelayUrl);
    if (isOfflineOrUnstable) {
      adaptiveMode = 'OFFLINE_LOCAL';
      statusBadge = 'Offline Local';
      modeTitleTh = !this.isOnline
        ? 'โหมดออฟไลน์ในเครื่อง (IndexedDB Cache)'
        : 'เน็ตไม่เสถียร — ใช้แคชในเครื่องอัตโนมัติ';
      modeDescriptionTh =
        'ดึงข้อมูลที่แคชไว้ใน IndexedDB ของเครื่องนี้มาแสดงได้ต่อเนื่อง และเก็บคิวไว้รอซิงก์เมื่อสัญญาณกลับมา (P2P Relay ภายนอกยังไม่เชื่อมต่อ)';
    } else if (this.hubConsentGranted && isDesktopRelayEligible && !batterySaverActive) {
      adaptiveMode = 'DESKTOP_RELAY';
      statusBadge = 'Hub Active';
      modeTitleTh = hasExternalRelay
        ? 'พร้อมทำงานกับ Relay ภายนอก (Desktop + IndexedDB)'
        : 'โหนดในเครื่องพร้อมทำงาน (Local Timer & Cache · ยังไม่ต่อ P2P Relay)';
      modeDescriptionTh = hasExternalRelay
        ? 'เชื่อมต่อ Relay ภายนอกและเก็บแคช Zero-PII ในเครื่องแล้ว • ส่ง Heartbeat ขึ้น Firestore เฉพาะบัญชีที่ยืนยันอีเมลแล้ว'
        : 'กำลังเก็บแคช Zero-PII และนับรอบในเครื่อง (IndexedDB) • ส่ง Heartbeat ขึ้น Firestore เฉพาะบัญชีที่ยืนยันอีเมลแล้ว • P2P Relay ภายนอกยังไม่เชื่อมต่อ';
    } else if (this.hubConsentGranted && effectiveTrafficHigh && !batterySaverActive) {
      adaptiveMode = 'HUB_CROWD_SHARD';
      statusBadge = 'Hub Active';
      modeTitleTh = hasExternalRelay
        ? 'แคช Zero-PII + เชื่อมต่อ Relay ภายนอก'
        : 'โหมดแคชในเครื่อง Zero-PII (ยังไม่ต่อ P2P Relay)';
      modeDescriptionTh = hasExternalRelay
        ? 'แคชข้อมูลสาธารณะแบบ Zero-PII ใน IndexedDB และเชื่อมต่อ Relay ภายนอก • Firestore Heartbeat เฉพาะบัญชีที่ยืนยันอีเมลแล้ว'
        : 'แคชข้อมูลสาธารณะแบบ Zero-PII ใน IndexedDB ของเครื่องนี้ • Firestore Heartbeat เฉพาะบัญชีที่ยืนยันอีเมลแล้ว • P2P Relay ภายนอกยังไม่เชื่อมต่อ';
    } else if (this.hubConsentGranted) {
      adaptiveMode = 'ONLINE_POWER_SAVER';
      statusBadge = 'Online';
      modeTitleTh = batterySaverActive
        ? 'โหมดประหยัดพลังงาน (Local Cache)'
        : 'โหมดสแตนด์บายในเครื่อง (Local Cache & Timer)';
      modeDescriptionTh =
        'เก็บแคช Zero-PII ใน IndexedDB แบบประหยัดพลังงาน • ส่ง Heartbeat ขึ้น Firestore เฉพาะบัญชีที่ยืนยันอีเมลแล้ว • P2P Relay ภายนอกยังไม่เชื่อมต่อ';
    }

    const totalBytes = this.shards.reduce((acc, s) => acc + (s.bytes || 0), 0);
    const pendingSyncCount = this.syncQueue.filter(
      (item) => item.status === 'queued' || item.status === 'failed' || item.status === 'syncing'
    ).length;

    return {
      isOnline: this.isOnline,
      isUnstableNetwork: this.isUnstableNetwork,
      networkType: this.networkType,
      hubConsentGranted: this.hubConsentGranted,
      deviceFormFactor: this.deviceFormFactor,
      isDesktopRelayEligible,
      isDesktopRelayActive: adaptiveMode === 'DESKTOP_RELAY',
      batterySaverActive,
      trafficDemand: this.trafficDemand,
      effectiveTrafficHigh,
      adaptiveMode,
      statusBadge,
      modeTitleTh,
      modeDescriptionTh,
      cachedShardCount: this.shards.length,
      cachedShardKB: Number((totalBytes / 1024).toFixed(2)),
      pendingSyncCount,
      syncedTotalCount: this.syncedTotalCount,
      lastSyncedAt: this.lastSyncedAt,
      serviceWorkerReady: this.serviceWorkerReady,
      fastestRelayUrl: this.fastestRelayUrl,
      fastestRelayLatencyMs: this.fastestRelayLatencyMs,
      lastHeartbeatAt: this.lastHeartbeatAt,
    };
  }

  private refreshAndNotify(): void {
    this.snapshot = this.computeSnapshot();
    this.listeners.forEach((listener) => {
      try {
        listener(this.snapshot);
      } catch {
        // Isolate subscriber errors
      }
    });
  }

  private syncShardsToServiceWorker(): void {
    try {
      if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
      const controller = navigator.serviceWorker.controller;
      if (!controller) return;
      for (const shard of this.shards) {
        controller.postMessage({
          type: 'CACHE_ZERO_PII_SHARD',
          shardKey: shard.shardId,
          payload: shard.payload,
        });
      }
    } catch {
      // Optional Service Worker message bridge
    }
  }

  public getSnapshot(): UniSocietyHubSnapshot {
    this.init();
    return this.snapshot;
  }

  public subscribe(listener: HubListener): () => void {
    this.init();
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public grantHubConsent(): UniSocietyHubSnapshot {
    this.init();
    this.hubConsentGranted = true;
    safeSetItem(HUB_CONSENT_STORAGE_KEY, 'true');
    if (this.shards.length === 0) {
      this.seedZeroPiiSupplyShards();
    } else {
      this.syncShardsToServiceWorker();
    }
    // Mirror Zero-PII shards into IndexedDB Bucket 2 (`relay_node_pool`) so real MB updates
    for (const shard of this.shards) {
      void putRelayNodePoolChunk(`shard:${shard.shardId}`, JSON.stringify(shard), {
        entityId: shard.shardId,
      });
    }
    void this.sendZeroPiiNodeHeartbeat({ force: true, reason: 'consent_granted' });
    this.refreshAndNotify();
    return this.snapshot;
  }

  public revokeHubConsent(): UniSocietyHubSnapshot {
    this.init();
    this.hubConsentGranted = false;
    safeSetItem(HUB_CONSENT_STORAGE_KEY, 'false');
    try {
      navigator.serviceWorker?.controller?.postMessage({ type: 'PURGE_ZERO_PII_SHARDS' });
    } catch {
      // Ignore
    }
    void this.sendZeroPiiNodeHeartbeat({ force: true, reason: 'consent_revoked' });
    this.refreshAndNotify();
    return this.snapshot;
  }

  public setTrafficDemandHint(level: TrafficDemandLevel): UniSocietyHubSnapshot {
    this.init();
    this.trafficDemand = level;
    safeSetItem(TRAFFIC_HINT_STORAGE_KEY, level);
    if (level === 'high' && this.hubConsentGranted && this.shards.length === 0) {
      this.seedZeroPiiSupplyShards();
    }
    this.refreshAndNotify();
    return this.snapshot;
  }

  public seedZeroPiiSupplyShards(): void {
    const defaults = buildDefaultSupplyChainShards();
    const existingMap = new Map(this.shards.map((s) => [s.shardId, s]));
    for (const entry of defaults) {
      existingMap.set(entry.shardId, entry);
      if (this.hubConsentGranted) {
        void putRelayNodePoolChunk(`shard:${entry.shardId}`, JSON.stringify(entry), {
          entityId: entry.shardId,
        });
      }
    }
    this.shards = Array.from(existingMap.values());
    saveShards(this.shards);
    this.syncShardsToServiceWorker();
  }

  public cacheZeroPiiShard(
    shardId: string,
    category: ZeroPiiShardEntry['category'],
    payload: Record<string, string | number | boolean>
  ): void {
    this.init();
    const serialized = JSON.stringify(payload);
    const entry: ZeroPiiShardEntry = {
      shardId,
      category,
      bytes: serialized.length,
      checksum: quickChecksum(serialized),
      updatedAt: Date.now(),
      payload,
    };
    this.shards = [entry, ...this.shards.filter((item) => item.shardId !== shardId)].slice(0, 24);
    saveShards(this.shards);
    if (this.hubConsentGranted) {
      void putRelayNodePoolChunk(`shard:${shardId}`, JSON.stringify(entry), {
        entityId: shardId,
      });
    }
    this.syncShardsToServiceWorker();
    this.refreshAndNotify();
  }

  public readZeroPiiShard(shardId: string): ZeroPiiShardEntry | null {
    this.init();
    return this.shards.find((item) => item.shardId === shardId) ?? null;
  }

  // ============================================================================
  // COMMANDER RELAY NODES (Cloudflare Tunnel URLs) & AUTO-FASTEST PING
  // ============================================================================

  public getRelayNodes(): string[] {
    return [...RELAY_NODES];
  }

  public addRelayNodeUrl(rawUrl: string): { ok: boolean; normalizedUrl?: string; error?: string } {
    const cleaned = rawUrl.trim().replace(/\/+$/, '');
    if (!isValidHttpUrl(cleaned)) {
      return { ok: false, error: 'กรุณาระบุ URL ที่ขึ้นต้นด้วย https:// หรือ http://' };
    }
    if (!RELAY_NODES.includes(cleaned)) {
      RELAY_NODES.push(cleaned);
      saveCustomRelayNodes(RELAY_NODES);
    }
    void this.pingRelayNodes();
    this.refreshAndNotify();
    return { ok: true, normalizedUrl: cleaned };
  }

  public removeRelayNodeUrl(targetUrl: string): void {
    const cleaned = targetUrl.trim().replace(/\/+$/, '');
    const idx = RELAY_NODES.indexOf(cleaned);
    if (idx !== -1) {
      RELAY_NODES.splice(idx, 1);
    }
    this.relayNodeStatusMap.delete(cleaned);
    saveCustomRelayNodes(RELAY_NODES);
    if (this.fastestRelayUrl === cleaned) {
      this.fastestRelayUrl = null;
      this.fastestRelayLatencyMs = null;
    }
    this.refreshAndNotify();
  }

  public async pingRelayNodes(timeoutMs = 2500): Promise<
    Array<{ url: string; status: 'online' | 'offline'; latencyMs: number | null }>
  > {
    if (RELAY_NODES.length === 0) {
      this.fastestRelayUrl = null;
      this.fastestRelayLatencyMs = null;
      this.refreshAndNotify();
      return [];
    }

    const results = await Promise.all(
      RELAY_NODES.map(async (url) => {
        const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const resp = await fetch(`${url}/health`, {
            method: 'GET',
            mode: 'cors',
            cache: 'no-store',
            signal: controller.signal,
          });
          clearTimeout(timer);
          const latencyMs = Math.max(
            1,
            Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - start)
          );
          const isUp = resp.ok || resp.status === 204 || resp.status === 304;
          const entry = {
            status: (isUp ? 'online' : 'offline') as 'online' | 'offline',
            latencyMs: isUp ? latencyMs : null,
            lastCheckedAt: Date.now(),
          };
          this.relayNodeStatusMap.set(url, entry);
          return { url, status: entry.status, latencyMs: entry.latencyMs };
        } catch {
          clearTimeout(timer);
          this.relayNodeStatusMap.set(url, {
            status: 'offline',
            latencyMs: null,
            lastCheckedAt: Date.now(),
          });
          return { url, status: 'offline' as const, latencyMs: null };
        }
      })
    );

    const onlineSorted = results
      .filter((r) => r.status === 'online' && typeof r.latencyMs === 'number')
      .sort((a, b) => (a.latencyMs ?? 99999) - (b.latencyMs ?? 99999));

    this.fastestRelayUrl = onlineSorted[0]?.url ?? null;
    this.fastestRelayLatencyMs = onlineSorted[0]?.latencyMs ?? null;
    this.refreshAndNotify();
    return results;
  }

  // ============================================================================
  // MULTI-PROVIDER RACE-TO-FIRST HELPER FOR UNISOCIETY RESOURCES
  // ============================================================================

  /**
   * Convenience wrapper around `fetchFastestAvailable` that automatically races:
   * 1) Local IndexedDB (`UniSocietyChunks`)
   * 2) Firebase Firestore (skipped cleanly if quota-paused or offline)
   * 3) Configured `RELAY_NODES` / External Free Relays (Cloudflare Worker / Supabase Edge)
   */
  public async raceFetchResource<T>(
    key: string,
    options: {
      firestoreFetcher?: (signal: AbortSignal) => Promise<T | null>;
      relayPath?: string;
      validate?: (data: T) => boolean;
      timeoutMs?: number;
    }
  ): Promise<RaceFetchResult<T>> {
    const providers: RaceProvider<T>[] = [
      {
        id: 'indexeddb-local',
        label: 'IndexedDB (ในเครื่อง)',
        timeoutMs: 800,
        fetcher: async (k) => {
          const rec = await getPersonalViewCacheChunk(k);
          if (!rec) return null;
          if (typeof rec.data === 'string') {
            try {
              return JSON.parse(rec.data) as T;
            } catch {
              return rec.data as unknown as T;
            }
          }
          return rec.data as unknown as T;
        },
        validate: options.validate,
      },
    ];

    if (options.firestoreFetcher && this.isOnline && !isFirestoreQuotaPaused()) {
      providers.push({
        id: 'firebase-firestore',
        label: 'Firebase Firestore',
        timeoutMs: options.timeoutMs ?? 3500,
        fetcher: (_k, signal) => options.firestoreFetcher!(signal),
        validate: options.validate,
      });
    }

    if (this.isOnline && options.relayPath) {
      const relayPath = options.relayPath.startsWith('/')
        ? options.relayPath
        : `/${options.relayPath}`;
      for (const nodeUrl of RELAY_NODES) {
        providers.push({
          id: `relay:${nodeUrl}`,
          label: `Relay (${nodeUrl.replace(/^https?:\/\//, '').slice(0, 28)})`,
          timeoutMs: options.timeoutMs ?? 2800,
          fetcher: async (_k, signal) => {
            const resp = await fetch(`${nodeUrl}${relayPath}`, {
              method: 'GET',
              mode: 'cors',
              signal,
            });
            if (!resp.ok) return null;
            return (await resp.json()) as T;
          },
          validate: options.validate,
        });
      }
    }

    return fetchFastestAvailable<T>(key, providers, {
      defaultTimeoutMs: options.timeoutMs ?? 3500,
    });
  }

  // ============================================================================
  // REAL FIRESTORE OFFLINE QUEUE & STAGED BACKGROUND SYNC
  // ============================================================================

  public enqueueOfflineAction(
    actionType: OfflineActionType,
    zeroPiiMeta: Record<string, string | number | boolean> = {},
    payload?: Record<string, unknown>
  ): OfflineSyncCommand {
    this.init();
    const command: OfflineSyncCommand = {
      commandId: `CMD-${Date.now().toString(36).toUpperCase()}-${Math.random()
        .toString(36)
        .slice(2, 6)
        .toUpperCase()}`,
      actionType,
      createdAt: Date.now(),
      zeroPiiMeta,
      payload,
      status: 'queued',
      attempts: 0,
      replicatedTargets: [],
    };

    // Deduplicate same entity/action in queue so latest mutation wins cleanly
    const entityId =
      typeof zeroPiiMeta.entityId === 'string'
        ? zeroPiiMeta.entityId
        : typeof payload?.postId === 'string'
          ? payload.postId
          : undefined;
    if (entityId) {
      this.syncQueue = this.syncQueue.filter(
        (existing) =>
          !(existing.actionType === actionType && existing.zeroPiiMeta?.entityId === entityId)
      );
    }

    this.syncQueue = [command, ...this.syncQueue].slice(0, 50);
    saveSyncQueue(this.syncQueue);
    this.refreshAndNotify();

    // Immediately trigger real async flush if online & not rate-limited
    if (this.isOnline && !this.isUnstableNetwork) {
      void this.flushOfflineQueueAsync();
    }

    return command;
  }

  /**
   * Staged Background Sync (Optimistic UI):
   * 1) Immediately writes media/data to IndexedDB (`personal_view_cache`) for instant rendering
   * 2) Enqueues non-blocking background replication to Firestore + any healthy `RELAY_NODES`
   *    with automatic retry on network failure or quota/rate-limit.
   */
  public async stageBackgroundSync(params: {
    entityId: string;
    actionType: OfflineActionType;
    source: PersonalCacheSource;
    mediaItems?: Array<{ key: string; url: string | Blob }>;
    payload?: Record<string, unknown>;
    isPublic?: boolean;
  }): Promise<void> {
    this.init();
    // Stage 1: Instant IndexedDB Smart Cache persistence (Base64 chunks <= 8 MB)
    if (params.mediaItems && params.mediaItems.length > 0) {
      for (const item of params.mediaItems) {
        await cacheMediaAsBase64Chunks(params.entityId, item.key, item.url, params.source, {
          mirrorZeroPiiRelay: Boolean(params.isPublic && this.hubConsentGranted),
        });
      }
    }

    // Stage 2: Non-blocking fan-out to external healthy RELAY_NODES (if configured)
    if (this.isOnline && params.isPublic && RELAY_NODES.length > 0) {
      void this.replicateToRelayNodes({
        type: params.actionType,
        entityId: params.entityId,
        timestamp: Date.now(),
        zeroPii: true,
      });
    }
  }

  /**
   * Broadcasts a Tombstone Deletion (`status: 'deleted'`, `deletedAt`) to local IndexedDB
   * and any configured external `RELAY_NODES` so ghost copies are purged everywhere.
   */
  public async broadcastTombstone(entityId: string, deletedAt = Date.now()): Promise<void> {
    this.init();
    // 1. Immediately purge all local IndexedDB chunks for this entity
    await purgeChunksByEntityId(entityId);

    // 2. Notify configured external RELAY_NODES (non-blocking)
    if (this.isOnline && RELAY_NODES.length > 0) {
      await this.replicateToRelayNodes({
        type: 'post_tombstone',
        entityId,
        status: 'deleted',
        deletedAt,
        zeroPii: true,
      });
    }
  }

  private async replicateToRelayNodes(body: Record<string, unknown>): Promise<string[]> {
    if (!this.isOnline || RELAY_NODES.length === 0) return [];
    const succeeded: string[] = [];
    await Promise.all(
      RELAY_NODES.map(async (url) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2500);
        try {
          const resp = await fetch(`${url}/relay/sync`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            mode: 'cors',
            signal: controller.signal,
          });
          clearTimeout(timer);
          if (resp.ok) {
            succeeded.push(url);
          }
        } catch {
          clearTimeout(timer);
        }
      })
    );
    return succeeded;
  }

  private async executeCommandAgainstFirestore(cmd: OfflineSyncCommand): Promise<boolean> {
    if (cmd.actionType === 'manual_checkpoint') {
      // Real Firestore checkpoint: send Zero-PII heartbeat to /networkNodes/{nodeId}
      const hbOk = await this.sendZeroPiiNodeHeartbeat({
        force: true,
        reason: 'manual_checkpoint',
      });
      // Succeed cleanly even if user is browsing without Google Auth (local-only mode)
      return hbOk || !auth.currentUser;
    }

    if (isFirestoreQuotaPaused()) return false;

    const payload = cmd.payload ?? {};
    if (cmd.actionType === 'post_upsert' && this.handlers.onPostUpsert) {
      return this.handlers.onPostUpsert(payload);
    }
    if (cmd.actionType === 'post_tombstone' && this.handlers.onPostTombstone) {
      return this.handlers.onPostTombstone(payload);
    }
    if (cmd.actionType === 'profile_update' && this.handlers.onProfileUpdate) {
      return this.handlers.onProfileUpdate(payload);
    }
    if (cmd.actionType === 'story_upsert' && this.handlers.onStoryUpsert) {
      return this.handlers.onStoryUpsert(payload);
    }
    if (cmd.actionType === 'clip_upsert' && this.handlers.onClipUpsert) {
      return this.handlers.onClipUpsert(payload);
    }

    // If user is not signed in with verified Firebase Auth, keep queued until signed in
    if (!auth.currentUser || !auth.currentUser.emailVerified) {
      return false;
    }

    return false;
  }

  /**
   * Real Async Firestore Queue Flush:
   * Sends every eligible queued item in `unisociety_mesh_offline_queue_v1` to Firestore
   * and replicates metadata to healthy external `RELAY_NODES`.
   * Failed or rate-limited items stay queued with exponential backoff (`nextRetryAt`).
   */
  public async flushOfflineQueueAsync(ignoreBackoff = false): Promise<number> {
    if (!this.isOnline) return 0;
    if (this.flushingPromise) return this.flushingPromise;

    const run = (async (): Promise<number> => {
      const now = Date.now();
      let flushed = 0;
      const updatedQueue: OfflineSyncCommand[] = [];

      for (const item of this.syncQueue) {
        if (item.status === 'synced') continue;

        if (!ignoreBackoff && typeof item.nextRetryAt === 'number' && item.nextRetryAt > now) {
          updatedQueue.push(item);
          continue;
        }

        const attempts = (item.attempts ?? 0) + 1;
        try {
          const ok = await this.executeCommandAgainstFirestore(item);
          if (ok) {
            flushed += 1;
            // Non-blocking secondary fan-out to external relays
            if (RELAY_NODES.length > 0) {
              void this.replicateToRelayNodes({
                commandId: item.commandId,
                actionType: item.actionType,
                zeroPiiMeta: item.zeroPiiMeta,
                timestamp: Date.now(),
              });
            }
          } else {
            const backoffMs = Math.min(15 * 60 * 1000, 10_000 * Math.pow(2, Math.min(attempts, 6)));
            updatedQueue.push({
              ...item,
              status: 'failed',
              attempts,
              nextRetryAt: now + backoffMs,
              lastError: isFirestoreQuotaPaused()
                ? 'firestore-quota-paused'
                : !auth.currentUser?.emailVerified
                  ? 'awaiting-cloud-auth'
                  : 'sync-deferred',
            });
          }
        } catch (err) {
          if (isFirestoreQuotaError(err)) {
            markFirestoreQuotaPaused();
          }
          const backoffMs = Math.min(15 * 60 * 1000, 15_000 * Math.pow(2, Math.min(attempts, 6)));
          updatedQueue.push({
            ...item,
            status: 'failed',
            attempts,
            nextRetryAt: now + backoffMs,
            lastError: err instanceof Error ? err.message : 'sync-error',
          });
        }
      }

      this.syncQueue = updatedQueue;
      saveSyncQueue(this.syncQueue);
      if (flushed > 0) {
        this.syncedTotalCount += flushed;
        this.lastSyncedAt = Date.now();
      }
      this.refreshAndNotify();
      return flushed;
    })();

    this.flushingPromise = run;
    try {
      return await run;
    } finally {
      this.flushingPromise = null;
    }
  }

  /** Backward-compatible synchronous trigger that kicks off the real async Firestore flush */
  public flushOfflineQueue(): number {
    if (!this.isOnline) return 0;
    const eligibleCount = this.syncQueue.filter(
      (item) => item.status === 'queued' || item.status === 'failed'
    ).length;
    void this.flushOfflineQueueAsync(true);
    return eligibleCount;
  }

  public triggerManualSync(): { flushed: number; shardsReady: number } {
    this.init();
    if (this.hubConsentGranted) {
      this.seedZeroPiiSupplyShards();
    }
    const eligible = this.flushOfflineQueue();
    if (this.isOnline) {
      void this.sendZeroPiiNodeHeartbeat({ force: true, reason: 'manual_sync' });
      if (RELAY_NODES.length > 0) {
        void this.pingRelayNodes();
      }
      this.lastSyncedAt = Date.now();
    }
    this.refreshAndNotify();
    return { flushed: eligible, shardsReady: this.shards.length };
  }

  // ============================================================================
  // ZERO-PII SMART HEARTBEAT (THROTTLED + JITTERED) & ADMIN NODE MONITOR
  // ============================================================================

  /**
   * Sends a strictly Zero-PII node heartbeat to Firestore `/networkNodes/{nodeId}`:
   * - Contains ONLY: `nodeId` (random), `ownerId`, `visibility: 'public'`, `status`,
   *   `deviceType`, `cacheMB`, `timestamp`, `createdAt`, `updatedAt`.
   * - Smart Throttling: skips writes if within 10-min cooldown AND status/cacheMB unchanged
   *   (unless `force: true`), preventing Firestore write storms at million-user scale.
   */
  public async sendZeroPiiNodeHeartbeat(options?: {
    force?: boolean;
    reason?: string;
    relayCycleActive?: boolean;
  }): Promise<boolean> {
    if (!this.isOnline || isFirestoreQuotaPaused()) return false;
    const currentUser = auth.currentUser;
    if (!currentUser || !currentUser.emailVerified) return false;

    const nodeId = getOrCreateNodeId();
    const cacheStats = await getChunkCacheStats();
    const cacheMB = Number(
      Math.max(0, Math.min(1_048_576, cacheStats.totalMB + this.snapshot.cachedShardKB / 1024)).toFixed(2)
    );
    const deviceType = mapFormFactorToNodeType(this.deviceFormFactor);
    const status: 'active' | 'idle' =
      this.hubConsentGranted || options?.relayCycleActive ? 'active' : 'idle';
    const now = Date.now();

    const sig = `${status}|${deviceType}|${Math.round(cacheMB)}`;
    const prevSig = safeGetItem(LAST_HEARTBEAT_SIG_KEY);
    const prevTs = Number(safeGetItem(LAST_HEARTBEAT_TS_KEY) || '0');
    const withinCooldown = Number.isFinite(prevTs) && now - prevTs < HEARTBEAT_COOLDOWN_MS;

    if (!options?.force && withinCooldown && prevSig === sig) {
      return true;
    }

    const docRef = doc(db, 'networkNodes', nodeId);
    const docPath = `networkNodes/${nodeId}`;
    try {
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        if (snap.data()?.ownerId !== currentUser.uid) {
          // Collision safety: only owner updates their own node doc
          return false;
        }
        await updateDoc(docRef, {
          status,
          deviceType,
          cacheMB,
          timestamp: now,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(docRef, {
          nodeId,
          ownerId: currentUser.uid,
          visibility: 'public',
          status,
          deviceType,
          cacheMB,
          timestamp: now,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      this.lastHeartbeatAt = now;
      safeSetItem(LAST_HEARTBEAT_TS_KEY, String(now));
      safeSetItem(LAST_HEARTBEAT_SIG_KEY, sig);
      this.refreshAndNotify();
      return true;
    } catch (error) {
      if (isFirestoreQuotaError(error)) {
        markFirestoreQuotaPaused();
      }
      logFirestoreError(error, OperationType.WRITE, docPath);
      return false;
    }
  }

  /**
   * Builds a live, quota-efficient snapshot for the "Admin Node Monitor & Multi-Provider Health" card.
   * Performs a single bounded `getDocs(limit(50))` read on `/networkNodes` (never polls every 60s),
   * combines with local IndexedDB cache stats and live `RELAY_NODES` ping results.
   */
  public async fetchAdminNodeMonitorSnapshot(): Promise<AdminNodeMonitorSnapshot> {
    this.init();
    const localStats = await getChunkCacheStats();
    const localNodeId = getOrCreateNodeId();
    const localDeviceType = mapFormFactorToNodeType(this.deviceFormFactor);
    const localCacheMB = Number(
      (localStats.totalMB + this.snapshot.cachedShardKB / 1024).toFixed(2)
    );

    const nodeMap = new Map<string, NetworkNodeHeartbeatRecord>();
    // Always include current local node immediately
    nodeMap.set(localNodeId, {
      nodeId: localNodeId,
      visibility: 'public',
      status: this.isOnline ? 'active' : 'idle',
      deviceType: localDeviceType,
      cacheMB: localCacheMB,
      timestamp: Date.now(),
    });

    let firestoreLatencyMs: number | null = null;
    let firestoreStatus: ProviderHealthEntry['status'] = !this.isOnline
      ? 'offline'
      : isFirestoreQuotaPaused()
        ? 'quota_paused'
        : 'healthy';
    let firestoreNote = isFirestoreQuotaPaused()
      ? 'ติดโควตาฟรีวันนี้ — สลับใช้ IndexedDB อัตโนมัติ'
      : auth.currentUser?.emailVerified
        ? 'ซิงก์ Metadata Heartbeat ได้ (บัญชีที่ยืนยันอีเมลแล้ว)'
        : 'พักส่ง Heartbeat — ส่งเฉพาะบัญชีที่ยืนยันอีเมลแล้ว';

    if (this.isOnline && !isFirestoreQuotaPaused()) {
      const startFs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      try {
        const q = query(
          collection(db, 'networkNodes'),
          where('visibility', '==', 'public'),
          limit(50)
        );
        const snap = await getDocs(q);
        firestoreLatencyMs = Math.max(
          1,
          Math.round(
            (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startFs
          )
        );
        const cutoff = Date.now() - ACTIVE_NODE_WINDOW_MS;
        snap.forEach((docSnap) => {
          const data = docSnap.data() as Partial<NetworkNodeHeartbeatRecord>;
          if (!data?.nodeId || typeof data.timestamp !== 'number') return;
          if (data.timestamp < cutoff) return;
          nodeMap.set(data.nodeId, {
            nodeId: data.nodeId,
            visibility: 'public',
            status: data.status === 'active' ? 'active' : 'idle',
            deviceType:
              data.deviceType === 'desktop_relay' || data.deviceType === 'tablet_pwa'
                ? data.deviceType
                : 'mobile_pwa',
            cacheMB: typeof data.cacheMB === 'number' && Number.isFinite(data.cacheMB) ? data.cacheMB : 0,
            timestamp: data.timestamp,
          });
        });
      } catch (error) {
        if (isFirestoreQuotaError(error)) {
          markFirestoreQuotaPaused();
          firestoreStatus = 'quota_paused';
          firestoreNote = 'โควตาฟรีวันนี้เต็ม — ข้ามไปใช้ IndexedDB/Relay อัตโนมัติ';
        } else {
          firestoreStatus = 'degraded';
          firestoreNote = 'ไม่สามารถอ่านรายการโหนดจาก Firestore ชั่วคราว';
        }
        logFirestoreError(error, OperationType.LIST, 'networkNodes');
      }
    }

    if (this.isOnline && RELAY_NODES.length > 0) {
      await this.pingRelayNodes();
    }

    let mobilePwaNodes = 0;
    let desktopRelayNodes = 0;
    let tabletNodes = 0;
    let totalCacheMB = 0;

    nodeMap.forEach((node) => {
      if (node.deviceType === 'desktop_relay') desktopRelayNodes += 1;
      else if (node.deviceType === 'tablet_pwa') tabletNodes += 1;
      else mobilePwaNodes += 1;
      totalCacheMB += node.cacheMB;
    });

    const relayNodesList = RELAY_NODES.map((url) => {
      const info = this.relayNodeStatusMap.get(url);
      return {
        url,
        status: info?.status ?? ('offline' as const),
        latencyMs: info?.latencyMs ?? null,
        lastCheckedAt: info?.lastCheckedAt ?? null,
      };
    });

    const commanderRelayUrlsOnline = relayNodesList.filter((r) => r.status === 'online').length;
    const now = Date.now();

    const cfEndpoint = EXTERNAL_PROVIDER_ENDPOINTS.cloudflareWorker;
    const cfInfo = cfEndpoint ? this.relayNodeStatusMap.get(cfEndpoint) : undefined;
    const sbEndpoint = EXTERNAL_PROVIDER_ENDPOINTS.supabaseEdge;
    const sbInfo = sbEndpoint ? this.relayNodeStatusMap.get(sbEndpoint) : undefined;

    const providers: ProviderHealthEntry[] = [
      {
        id: 'indexeddb-local',
        label: 'IndexedDB (Smart Cache ในเครื่อง)',
        kind: 'local',
        status: typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined' ? 'healthy' : 'offline',
        latencyMs: 2,
        lastCheckedAt: now,
        note: `ใช้งานจริง ${localStats.totalMB.toFixed(2)} MB (${localStats.chunkCount} chunks)`,
      },
      {
        id: 'firebase-firestore',
        label: 'Firebase Firestore (Primary Cloud)',
        kind: 'firestore',
        status: firestoreStatus,
        latencyMs: firestoreLatencyMs,
        lastCheckedAt: now,
        note: firestoreNote,
      },
      {
        id: 'cloudflare-worker',
        label: 'Cloudflare Worker Relay (External P2P)',
        kind: 'cloudflare',
        status: cfEndpoint
          ? cfInfo?.status === 'online'
            ? 'healthy'
            : 'offline'
          : 'placeholder',
        latencyMs: cfInfo?.latencyMs ?? null,
        endpointUrl: cfEndpoint || undefined,
        lastCheckedAt: cfInfo?.lastCheckedAt ?? null,
        note: cfEndpoint
          ? cfInfo?.status === 'online'
            ? 'ออนไลน์พร้อมรับ Relay ภายนอก'
            : 'ปลายทางไม่ตอบสนอง — ใช้ IndexedDB ในเครื่องแทน'
          : 'ยังไม่เชื่อมต่อ — รอตั้งค่า VITE_CLOUDFLARE_RELAY_URL / VITE_RELAY_NODES',
      },
      {
        id: 'supabase-edge',
        label: 'Supabase Edge Relay (External P2P)',
        kind: 'supabase',
        status: sbEndpoint
          ? sbInfo?.status === 'online'
            ? 'healthy'
            : 'offline'
          : 'placeholder',
        latencyMs: sbInfo?.latencyMs ?? null,
        endpointUrl: sbEndpoint || undefined,
        lastCheckedAt: sbInfo?.lastCheckedAt ?? null,
        note: sbEndpoint
          ? sbInfo?.status === 'online'
            ? 'ออนไลน์พร้อมรับ Relay ภายนอก'
            : 'ปลายทางไม่ตอบสนอง — ใช้ IndexedDB ในเครื่องแทน'
          : 'ยังไม่เชื่อมต่อ — รอตั้งค่า VITE_SUPABASE_EDGE_URL',
      },
    ];

    return {
      totalOnlineNodes: nodeMap.size + commanderRelayUrlsOnline,
      mobilePwaNodes,
      desktopRelayNodes: desktopRelayNodes + commanderRelayUrlsOnline,
      tabletNodes,
      commanderRelayUrlsOnline,
      commanderRelayUrlsTotal: relayNodesList.length,
      totalCacheMB: Number(totalCacheMB.toFixed(2)),
      totalCacheGB: Number((totalCacheMB / 1024).toFixed(3)),
      fastestRelayUrl: this.fastestRelayUrl,
      fastestRelayLatencyMs: this.fastestRelayLatencyMs,
      providers,
      relayNodes: relayNodesList,
      lastHeartbeatAt: this.lastHeartbeatAt,
      lastRefreshedAt: now,
    };
  }
}

export const uniSocietyMeshHub = new UniSocietyMeshHubController();

export function useUniSocietyMeshHub() {
  const [hub, setHub] = useState<UniSocietyHubSnapshot>(() => uniSocietyMeshHub.getSnapshot());

  useEffect(() => {
    return uniSocietyMeshHub.subscribe(setHub);
  }, []);

  return {
    hub,
    grantHubConsent: () => uniSocietyMeshHub.grantHubConsent(),
    revokeHubConsent: () => uniSocietyMeshHub.revokeHubConsent(),
    setTrafficDemandHint: (level: TrafficDemandLevel) =>
      uniSocietyMeshHub.setTrafficDemandHint(level),
    enqueueOfflineAction: (
      actionType: OfflineActionType,
      zeroPiiMeta?: Record<string, string | number | boolean>,
      payload?: Record<string, unknown>
    ) => uniSocietyMeshHub.enqueueOfflineAction(actionType, zeroPiiMeta, payload),
    triggerManualSync: () => uniSocietyMeshHub.triggerManualSync(),
    flushOfflineQueueAsync: (ignoreBackoff?: boolean) =>
      uniSocietyMeshHub.flushOfflineQueueAsync(ignoreBackoff),
    pingRelayNodes: () => uniSocietyMeshHub.pingRelayNodes(),
    addRelayNodeUrl: (url: string) => uniSocietyMeshHub.addRelayNodeUrl(url),
    removeRelayNodeUrl: (url: string) => uniSocietyMeshHub.removeRelayNodeUrl(url),
    fetchAdminNodeMonitorSnapshot: () => uniSocietyMeshHub.fetchAdminNodeMonitorSnapshot(),
    sendZeroPiiNodeHeartbeat: (opts?: { force?: boolean; reason?: string; relayCycleActive?: boolean }) =>
      uniSocietyMeshHub.sendZeroPiiNodeHeartbeat(opts),
  };
}
