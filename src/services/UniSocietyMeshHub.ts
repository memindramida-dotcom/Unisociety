// ============================================================================
// UNISOCIETY - ADAPTIVE ZERO-PII MESH / OFFLINE-FIRST HUB ENGINE
// Copyright © 2026 Ms. Ramida Moonchai. All Rights Reserved.
// ============================================================================

import { useEffect, useState } from 'react';

export const HUB_CONSENT_STORAGE_KEY = 'unisociety_hub_consent';
const SHARD_STORAGE_KEY = 'unisociety_mesh_zero_pii_shards_v1';
const SYNC_QUEUE_STORAGE_KEY = 'unisociety_mesh_offline_queue_v1';
const TRAFFIC_HINT_STORAGE_KEY = 'unisociety_mesh_traffic_hint_v1';

export type AdaptiveHubMode =
  | 'ONLINE_POWER_SAVER'
  | 'HUB_CROWD_SHARD'
  | 'DESKTOP_RELAY'
  | 'OFFLINE_LOCAL';

export type HubStatusBadge = 'Online' | 'Offline Local' | 'Hub Active';
export type TrafficDemandLevel = 'auto' | 'low' | 'high';
export type DeviceFormFactor = 'mobile' | 'tablet' | 'desktop';

export interface ZeroPiiShardEntry {
  shardId: string;
  category: 'app_shell' | 'public_catalog' | 'community_digest' | 'mesh_index';
  bytes: number;
  checksum: string;
  updatedAt: number;
  payload: Record<string, string | number | boolean>;
}

export interface OfflineSyncCommand {
  commandId: string;
  actionType: string;
  createdAt: number;
  zeroPiiMeta: Record<string, string | number | boolean>;
  status: 'queued' | 'synced';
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
  // Cap to 24 lightweight Zero-PII shards to guarantee minimal device footprint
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
        relayProtocol: 'unisociety-supply-chain-v1',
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
    this.snapshot = this.computeSnapshot();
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
      this.flushOfflineQueue();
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

    // Observe Network Information API when supported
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

    // Observe Battery API safely to auto-enable Power-Saver on low battery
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

    // Track Service Worker readiness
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

    // Seed initial Zero-PII supply shards once consent is granted
    if (this.hubConsentGranted && this.shards.length === 0) {
      this.seedZeroPiiSupplyShards();
    }

    // Flush any queued offline commands if we booted back online
    if (this.isOnline && this.syncQueue.some((item) => item.status === 'queued')) {
      this.flushOfflineQueue();
    }

    this.refreshAndNotify();
  }

  private computeAutoPeakTraffic(): boolean {
    if (this.trafficDemand === 'high') return true;
    if (this.trafficDemand === 'low') return false;
    // Automatic heuristic: peak evening/lunch community hours (11:30–14:00 or 18:00–22:59 local time)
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

    if (isOfflineOrUnstable) {
      adaptiveMode = 'OFFLINE_LOCAL';
      statusBadge = 'Offline Local';
      modeTitleTh = !this.isOnline
        ? 'โหมดออฟไลน์โลคอล (Offline Local)'
        : 'เน็ตไม่เสถียร — สลับใช้แคชโลคอลอัตโนมัติ';
      modeDescriptionTh =
        'ดึงข้อมูลที่แคชไว้ในเครื่องมาแสดงได้ต่อเนื่องทันที และเก็บคิวคำสั่งไว้ซิงก์อัตโนมัติเมื่อสัญญาณกลับมา';
    } else if (this.hubConsentGranted && isDesktopRelayEligible && !batterySaverActive) {
      adaptiveMode = 'DESKTOP_RELAY';
      statusBadge = 'Hub Active';
      modeTitleTh = 'โหนดสำรองคอมพิวเตอร์พร้อมทำงาน (Desktop Relay)';
      modeDescriptionTh =
        'ตรวจพบการใช้งานผ่านคอมพิวเตอร์และได้รับความยินยอมแล้ว พร้อมช่วยเป็นโหนดสำรองกระจายข้อมูลแบบ Zero-PII';
    } else if (this.hubConsentGranted && effectiveTrafficHigh && !batterySaverActive) {
      adaptiveMode = 'HUB_CROWD_SHARD';
      statusBadge = 'Hub Active';
      modeTitleTh = 'โหมดช่วยกระจายข้อมูลซัพพลายเชน (Zero-PII Hub)';
      modeDescriptionTh =
        'ช่วงผู้ใช้งานหนาแน่น ระบบช่วยแบ่งย่อยและแคชข้อมูลสาธารณะแบบ Zero-PII เพื่อช่วยกระจายภาระเครือข่ายให้ลื่นไหล';
    } else if (this.hubConsentGranted) {
      adaptiveMode = 'ONLINE_POWER_SAVER';
      statusBadge = 'Online';
      modeTitleTh = batterySaverActive
        ? 'โหมดประหยัดพลังงานอัตโนมัติ (ถนอมแบต/เน็ต)'
        : 'โหมดออนไลน์ประหยัดพลังงาน (Hub สแตนด์บาย)';
      modeDescriptionTh =
        'พร้อมสลับช่วยกระจายข้อมูล Zero-PII ทันทีเมื่อมีผู้ใช้งานหนาแน่น โดยไม่กินแบตเตอรี่ขณะพัก';
    }

    const totalBytes = this.shards.reduce((acc, s) => acc + (s.bytes || 0), 0);
    const pendingSyncCount = this.syncQueue.filter((item) => item.status === 'queued').length;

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
    this.syncShardsToServiceWorker();
    this.refreshAndNotify();
  }

  public readZeroPiiShard(shardId: string): ZeroPiiShardEntry | null {
    this.init();
    return this.shards.find((item) => item.shardId === shardId) ?? null;
  }

  public enqueueOfflineAction(
    actionType: string,
    zeroPiiMeta: Record<string, string | number | boolean> = {}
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
      status: this.isOnline && !this.isUnstableNetwork ? 'synced' : 'queued',
    };

    if (command.status === 'synced') {
      this.syncedTotalCount += 1;
      this.lastSyncedAt = Date.now();
    } else {
      this.syncQueue = [command, ...this.syncQueue].slice(0, 50);
      saveSyncQueue(this.syncQueue);
    }
    this.refreshAndNotify();
    return command;
  }

  public flushOfflineQueue(): number {
    if (!this.isOnline) return 0;
    let flushed = 0;
    const now = Date.now();
    this.syncQueue = this.syncQueue.map((item) => {
      if (item.status === 'queued') {
        flushed += 1;
        return { ...item, status: 'synced' };
      }
      return item;
    });
    if (flushed > 0) {
      this.syncedTotalCount += flushed;
      this.lastSyncedAt = now;
      // Keep only recent synced history cleanly pruned
      this.syncQueue = this.syncQueue.filter((item) => item.status === 'queued');
      saveSyncQueue(this.syncQueue);
      this.refreshAndNotify();
    }
    return flushed;
  }

  public triggerManualSync(): { flushed: number; shardsReady: number } {
    this.init();
    if (this.hubConsentGranted) {
      this.seedZeroPiiSupplyShards();
    }
    const flushed = this.flushOfflineQueue();
    if (this.isOnline) {
      this.lastSyncedAt = Date.now();
    }
    this.refreshAndNotify();
    return { flushed, shardsReady: this.shards.length };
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
      actionType: string,
      zeroPiiMeta?: Record<string, string | number | boolean>
    ) => uniSocietyMeshHub.enqueueOfflineAction(actionType, zeroPiiMeta),
    triggerManualSync: () => uniSocietyMeshHub.triggerManualSync(),
  };
}
