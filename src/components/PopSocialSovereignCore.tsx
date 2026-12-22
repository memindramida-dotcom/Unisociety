import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  NodeRoleTier,
  NODE_TIER_SPECS,
  detectNodeRoleByStorage,
  calculateNodeReward,
  loadNodeMetrics,
  saveNodeMetrics,
} from '../services/LocalMeshRewardEngine';
import {
  useUniSocietyMeshHub,
  type AdminNodeMonitorSnapshot,
} from '../services/UniSocietyMeshHub';
import {
  clearPersonalViewCache,
  exportUserDataJSON,
  getChunkCacheStats,
  isSmartCacheEnabled,
  loadLocalStore,
  setSmartCacheEnabled,
  subscribeChunkCacheStats,
  type ChunkCacheStats,
} from '../utils/chunkedMedia';
import {
  decryptPayloadAesGcm,
  encryptPayloadAesGcm,
  isAesGcmEnvelope,
  isWebCryptoAesGcmAvailable,
} from '../utils/sovereignCrypto';
import { useAccountSync } from '../context/AccountSyncContext';
import {
  getPiUsername,
  initPiSDK,
  sendPiPayment,
  subscribePiSession,
} from '../utils/piIntegration';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { markPwaPromptDismissed } from './pwa/PWAInstallHubBanner';

export type PopModuleId = 'feed' | 'profile' | 'studio' | 'messenger';

export interface ModuleSecurityConfig {
  moduleId: PopModuleId;
  isLocked: boolean;
  pinHash: string;
  salt: string;
  updatedAt: number;
  nodeProofHash?: string;
}

export interface AutoStorageProfile {
  tier: NodeRoleTier;
  tierLabel: string;
  estimatedFreeMB: number;
  allocatedQuotaMB: number;
  usedMB: number;
  autoStatusText: string;
  recommendedKit: string;
  estimatedCostBaht: string;
  rewardMultiplier: number;
}

export interface OfflineMeshPacket {
  packetId: string;
  senderDeviceId: string;
  targetDeviceId: string;
  encryptedPayload: string;
  sizeBytes: number;
  timestamp: number;
  status: 'queued_offline' | 'synced_p2p' | 'anchored_node';
}

export interface QrPaymentVoucher {
  voucherId: string;
  payerDeviceId: string;
  merchantId: string;
  amountPi: number;
  memo: string;
  timestamp: number;
  signatureHash: string;
  status: 'pending_pi_settlement' | 'settled_on_pi';
}

export interface RelayCycleState {
  isActive: boolean;
  cycleStartTime: number;
  uptimeSeconds: number;
  relayedCount: number;
  currentScore: number;
  totalEarned: number;
}

interface PiSdkPaymentCallbacks {
  onReadyForServerApproval: () => void;
  onReadyForServerCompletion: () => void;
  onCancel: () => void;
  onError: () => void;
}

interface PiSdkLike {
  createPayment: (
    payment: {
      amount: number;
      memo: string;
      metadata: Record<string, unknown>;
    },
    callbacks: PiSdkPaymentCallbacks
  ) => Promise<unknown>;
}

interface PopSocialSovereignCoreProps {
  enableNodeWitness?: boolean;
  onSyncHashToNode?: (proofHash: string) => Promise<string>;
  piSdkInstance?: PiSdkLike;
  onNavigateModule?: (moduleId: PopModuleId) => void;
  renderModuleContent?: (activeModule: PopModuleId) => React.ReactNode;
}

const VAULT_STORAGE_KEY = 'unisociety_sovereign_vault_v3';
const MESH_QUEUE_KEY = 'unisociety_offline_mesh_queue_v3';
const DEVICE_ID_KEY = 'unisociety_local_device_id_v3';
const QR_VOUCHER_KEY = 'unisociety_qr_vouchers_v3';
const RELAY_CYCLE_KEY = 'unisociety_relay_cycle_24h_v2';
const CYCLE_DURATION_MS = 24 * 60 * 60 * 1000;

const MODULE_CARDS: ReadonlyArray<{
  id: PopModuleId;
  title: string;
  subtitle: string;
  badge: string;
}> = [
  {
    id: 'feed',
    title: 'หน้าฟีดหลัก',
    subtitle: 'โพสต์ สตอรี่ คลิปสั้น และชุมชน',
    badge: 'Feed',
  },
  {
    id: 'profile',
    title: 'โปรไฟล์ของฉัน',
    subtitle: 'อัลบั้ม ข้อมูลส่วนตัว และสถิติ',
    badge: 'Profile',
  },
  {
    id: 'studio',
    title: 'Pop Studio',
    subtitle: 'สร้างและตัดต่อคอนเทนต์ครีเอเตอร์',
    badge: 'Studio',
  },
  {
    id: 'messenger',
    title: 'ห้องแชท & ประชุม',
    subtitle: 'Messenger และ Hybrid Meeting',
    badge: 'Chat',
  },
];

// Production Guard: Safe localStorage helpers (prevent crashes in Incognito or QuotaExceededError)
const memoryStorageFallback = new Map<string, string>();

function safeStorageGet(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const value = window.localStorage.getItem(key);
      if (value !== null) {
        memoryStorageFallback.set(key, value);
        return value;
      }
    }
  } catch {
    // Fallback to in-memory Map
  }
  return memoryStorageFallback.get(key) ?? null;
}

function safeStorageSet(key: string, value: string): void {
  memoryStorageFallback.set(key, value);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Keep safely in memory fallback when quota exceeded or private mode blocks storage
  }
}

function getRandomBytes(length: number): Uint8Array {
  const arr = new Uint8Array(length);
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(arr);
      return arr;
    }
  } catch {
    // Fallback below
  }
  for (let i = 0; i < length; i += 1) {
    arr[i] = Math.floor(Math.random() * 256);
  }
  return arr;
}

// Pure-JS deterministic SHA-256 fallback when crypto.subtle is unavailable (e.g. non-HTTPS HTTP origin)
function pureJsSha256Hex(rawText: string): string {
  const bytes = new TextEncoder().encode(rawText);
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
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      W[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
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

  return Array.from(H, (n) => n.toString(16).padStart(8, '0')).join('');
}

async function computeSha256(rawText: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
      const data = new TextEncoder().encode(rawText);
      const hashBuffer = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fall back to deterministic pure-JS SHA-256 below
  }
  return pureJsSha256Hex(rawText);
}

function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decodeBase64Utf8(base64: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

async function probeDeviceStorageAutomatically(currentUsedBytes: number): Promise<AutoStorageProfile> {
  let freeBytes = 1024 * 1024 * 1024;
  try {
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
      const estimate = await navigator.storage.estimate();
      if (estimate.quota && estimate.usage !== undefined) {
        freeBytes = Math.max(0, estimate.quota - estimate.usage);
      }
    }
  } catch {
    /* fallback */
  }
  const estimatedFreeMB = Math.round(freeBytes / (1024 * 1024));
  const usedMB = Number((currentUsedBytes / (1024 * 1024)).toFixed(2));
  const detected = detectNodeRoleByStorage(estimatedFreeMB);
  return {
    tier: detected.role,
    tierLabel: detected.roleLabel,
    estimatedFreeMB,
    allocatedQuotaMB: detected.allocatedStorageMB,
    usedMB,
    autoStatusText: `จัดสรรพื้นที่ว่าง ${detected.allocatedStorageMB} MB (ตัวคูณ ${detected.rewardMultiplier}x)`,
    recommendedKit: detected.recommendedKit,
    estimatedCostBaht: detected.estimatedCostBaht,
    rewardMultiplier: detected.rewardMultiplier,
  };
}

function getOrCreateLocalDeviceId(): string {
  let devId = safeStorageGet(DEVICE_ID_KEY);
  if (!devId) {
    const rand = getRandomBytes(6);
    devId = 'UNI-' + Array.from(rand, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    safeStorageSet(DEVICE_ID_KEY, devId);
  }
  return devId;
}

function generateCryptoSalt(): string {
  const arr = getRandomBytes(16);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function hashModulePin(pin: string, salt: string): Promise<string> {
  return computeSha256(`${salt}::${pin}::UNISOCIETY_ZERO_PII_V3`);
}

function loadVaultConfigs(): Record<PopModuleId, ModuleSecurityConfig | null> {
  try {
    const raw = safeStorageGet(VAULT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Record<PopModuleId, ModuleSecurityConfig | null>>;
      return {
        feed: parsed.feed ?? null,
        profile: parsed.profile ?? null,
        studio: parsed.studio ?? null,
        messenger: parsed.messenger ?? null,
      };
    }
  } catch {
    // ignore corrupt JSON
  }
  return { feed: null, profile: null, studio: null, messenger: null };
}

function saveVaultConfigs(configs: Record<PopModuleId, ModuleSecurityConfig | null>): void {
  safeStorageSet(VAULT_STORAGE_KEY, JSON.stringify(configs));
}

function loadMeshQueue(): OfflineMeshPacket[] {
  try {
    const raw = safeStorageGet(MESH_QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as OfflineMeshPacket[]) : [];
  } catch {
    return [];
  }
}

function saveMeshQueueWithAutoEviction(queue: OfflineMeshPacket[], maxQuotaMB: number): OfflineMeshPacket[] {
  const maxBytes = maxQuotaMB * 1024 * 1024;
  let totalBytes = 0;
  const trimmed: OfflineMeshPacket[] = [];
  for (const pkt of queue) {
    const pktSize = pkt.sizeBytes || pkt.encryptedPayload.length;
    if (totalBytes + pktSize <= maxBytes) {
      trimmed.push(pkt);
      totalBytes += pktSize;
    } else {
      break;
    }
  }
  safeStorageSet(MESH_QUEUE_KEY, JSON.stringify(trimmed));
  return trimmed;
}

function loadQrVouchers(): QrPaymentVoucher[] {
  try {
    const raw = safeStorageGet(QR_VOUCHER_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as QrPaymentVoucher[]) : [];
  } catch {
    return [];
  }
}

function saveQrVouchers(list: QrPaymentVoucher[]): void {
  safeStorageSet(QR_VOUCHER_KEY, JSON.stringify(list));
}

function loadRelayCycle(): RelayCycleState {
  try {
    const raw = safeStorageGet(RELAY_CYCLE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<RelayCycleState>;
      return {
        isActive: Boolean(parsed.isActive),
        cycleStartTime: typeof parsed.cycleStartTime === 'number' ? parsed.cycleStartTime : 0,
        uptimeSeconds: typeof parsed.uptimeSeconds === 'number' ? parsed.uptimeSeconds : 0,
        relayedCount: typeof parsed.relayedCount === 'number' ? parsed.relayedCount : 0,
        currentScore: typeof parsed.currentScore === 'number' ? parsed.currentScore : 0,
        totalEarned: typeof parsed.totalEarned === 'number' ? parsed.totalEarned : 0,
      };
    }
  } catch {
    /* ignore */
  }
  return { isActive: false, cycleStartTime: 0, uptimeSeconds: 0, relayedCount: 0, currentScore: 0, totalEarned: 0 };
}

function saveRelayCycle(state: RelayCycleState): void {
  safeStorageSet(RELAY_CYCLE_KEY, JSON.stringify(state));
}

function formatRemainingTime(startTime: number): string {
  const remainingMs = Math.max(0, CYCLE_DURATION_MS - (Date.now() - startTime));
  const totalSec = Math.floor(remainingMs / 1000);
  const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export const PopSocialSovereignCore: React.FC<PopSocialSovereignCoreProps> = ({
  enableNodeWitness = false,
  onSyncHashToNode,
  piSdkInstance,
  onNavigateModule,
  renderModuleContent,
}) => {
  const [deviceId] = useState<string>(() => getOrCreateLocalDeviceId());
  const [configs, setConfigs] = useState<Record<PopModuleId, ModuleSecurityConfig | null>>(() =>
    loadVaultConfigs()
  );
  const [unlockedSession, setUnlockedSession] = useState<Record<PopModuleId, boolean>>({
    feed: false,
    profile: false,
    studio: false,
    messenger: false,
  });
  const [storageProfile, setStorageProfile] = useState<AutoStorageProfile | null>(null);
  const [meshQueue, setMeshQueue] = useState<OfflineMeshPacket[]>(() => loadMeshQueue());
  const [vouchers, setVouchers] = useState<QrPaymentVoucher[]>(() => loadQrVouchers());
  const [relayCycle, setRelayCycle] = useState<RelayCycleState>(() => loadRelayCycle());
  const [countdownText, setCountdownText] = useState<string>(() =>
    relayCycle.isActive && relayCycle.cycleStartTime > 0
      ? formatRemainingTime(relayCycle.cycleStartTime)
      : '24:00:00'
  );
  const [externalDriveName, setExternalDriveName] = useState<string | null>(null);

  const [activeModule, setActiveModule] = useState<PopModuleId | null>(null);
  const [modalMode, setModalMode] = useState<'setup_lock' | 'unlock_prompt' | 'offline_backup' | 'qr_pay' | null>(null);
  const [targetModule, setTargetModule] = useState<PopModuleId | null>(null);
  const [pinInput, setPinInput] = useState<string>('');
  const [errorText, setErrorText] = useState<string>('');
  const [statusNotice, setStatusNotice] = useState<string>('');
  const [backupSnapshotCode, setBackupSnapshotCode] = useState<string>('');
  const [backupPinInput, setBackupPinInput] = useState<string>('');
  const [restorePinInput, setRestorePinInput] = useState<string>('');
  const [restoreInputCode, setRestoreInputCode] = useState<string>('');
  const [isCryptoWorking, setIsCryptoWorking] = useState<boolean>(false);
  const [qrTab, setQrTab] = useState<'pay' | 'receive'>('pay');
  const [merchantTarget, setMerchantTarget] = useState<string>('');
  const [payAmountPi, setPayAmountPi] = useState<string>('');
  const [payMemo, setPayMemo] = useState<string>('');
  const [generatedSlipCode, setGeneratedSlipCode] = useState<string>('');
  const [incomingSlipInput, setIncomingSlipInput] = useState<string>('');
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const {
    currentUserId,
    effectiveUser,
    isCloudSynced,
    posts,
    archivedPosts,
    stories,
    archivedStories,
    clips,
    galleryStore,
    globalPostsCount,
  } = useAccountSync();

  const {
    hub: meshHub,
    grantHubConsent,
    revokeHubConsent,
    enqueueOfflineAction,
    triggerManualSync,
    flushOfflineQueueAsync,
    pingRelayNodes,
    addRelayNodeUrl,
    removeRelayNodeUrl,
    fetchAdminNodeMonitorSnapshot,
    sendZeroPiiNodeHeartbeat,
  } = useUniSocietyMeshHub();

  const [smartCacheEnabled, setSmartCacheEnabledState] = useState<boolean>(() =>
    isSmartCacheEnabled()
  );
  const [chunkStats, setChunkStats] = useState<ChunkCacheStats>({
    chunkCount: 0,
    totalBytes: 0,
    totalMB: 0,
    personalViewCache: { chunkCount: 0, totalBytes: 0, totalMB: 0 },
    relayNodePool: { chunkCount: 0, totalBytes: 0, totalMB: 0 },
  });
  const [clearingChunkCache, setClearingChunkCache] = useState<boolean>(false);
  const [nodeMonitor, setNodeMonitor] = useState<AdminNodeMonitorSnapshot | null>(null);
  const [nodeMonitorExpanded, setNodeMonitorExpanded] = useState<boolean>(false);
  const [nodeMonitorLoading, setNodeMonitorLoading] = useState<boolean>(false);
  const [newRelayUrlInput, setNewRelayUrlInput] = useState<string>('');

  const refreshChunkStats = useCallback(async () => {
    const stats = await getChunkCacheStats();
    setChunkStats(stats);
  }, []);

  const refreshNodeMonitor = useCallback(async () => {
    setNodeMonitorLoading(true);
    try {
      const snap = await fetchAdminNodeMonitorSnapshot();
      setNodeMonitor(snap);
    } finally {
      setNodeMonitorLoading(false);
    }
  }, [fetchAdminNodeMonitorSnapshot]);

  // Real-time IndexedDB Smart Cache subscription (auto-updates MB whenever posts/media cache changes)
  useEffect(() => {
    return subscribeChunkCacheStats((stats) => {
      setChunkStats(stats);
    });
  }, []);

  // Load initial Admin Node Monitor snapshot once cleanly (quota-safe)
  useEffect(() => {
    void refreshNodeMonitor();
  }, [refreshNodeMonitor]);

  // Production Guard: Managed notice timer ref (cleared on consecutive calls & unmount)
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showNotice = useCallback((msg: string) => {
    setStatusNotice(msg);
    if (noticeTimerRef.current) {
      clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = setTimeout(() => {
      setStatusNotice('');
      noticeTimerRef.current = null;
    }, 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) {
        clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = null;
      }
    };
  }, []);

  const handleToggleSmartCache = () => {
    const next = !smartCacheEnabled;
    setSmartCacheEnabled(next);
    setSmartCacheEnabledState(next);
    showNotice(
      next
        ? 'เปิด Smart Cache แล้วค่ะ ระบบจะแคชสื่ออย่างชาญฉลาดในเครื่องของคุณเท่านั้น'
        : 'ปิด Smart Cache แล้วค่ะ ระบบจะไม่เก็บแคชสื่อเพิ่มเติมลงเครื่อง'
    );
  };

  const { isInstallable: isPwaInstallable, isInstalled: isPwaInstalled, install: triggerPwaInstall } =
    usePWAInstall();

  const handleManualInstallPwa = async () => {
    if (isPwaInstalled) {
      showNotice('ติดตั้งแอป UniSociety ลงเครื่องเรียบร้อยแล้วค่ะ');
      return;
    }
    if (!isPwaInstallable) {
      showNotice(
        'เบราว์เซอร์นี้ไม่รองรับการติดตั้งอัตโนมัติ (หรือกำลังเปิดในหน้าพรีวิว) สามารถเปิดผ่าน Chrome/Safari แล้วเลือก "เพิ่มไปยังหน้าจอโฮม" ได้ค่ะ'
      );
      return;
    }
    const outcome = await triggerPwaInstall();
    markPwaPromptDismissed();
    if (outcome === 'accepted') {
      showNotice('กำลังติดตั้งแอป UniSociety ลงเครื่องเรียบร้อยค่ะ');
    } else {
      showNotice('ยกเลิกการติดตั้งชั่วคราวแล้วค่ะ สามารถกดติดตั้งใหม่ได้จากปุ่มนี้ทุกเมื่อ');
    }
  };

  const handleClearPersonalViewCache = async () => {
    if (clearingChunkCache) return;
    setClearingChunkCache(true);
    try {
      await clearPersonalViewCache();
      await refreshChunkStats();
      showNotice(
        'ล้างแคชส่วนตัวของฉันเรียบร้อยแล้วค่ะ (พื้นที่โหนดส่วนรวม Zero-PII, โพสต์ที่บันทึก, อัลบั้ม และข้อมูลบัญชี/โหนดยังอยู่ครบ 100%)'
      );
    } finally {
      setClearingChunkCache(false);
    }
  };

  const relayPoolDisplayMB = Number(
    ((chunkStats.relayNodePool.totalBytes + meshHub.cachedShardKB * 1024) / (1024 * 1024)).toFixed(
      2
    )
  );

  const [piUsername, setPiUsername] = useState<string | null>(() => getPiUsername());

  useEffect(() => {
    initPiSDK(true);
    return subscribePiSession((session) => {
      setPiUsername(session?.username ?? null);
    });
  }, []);

  const handleExportMyDataJson = () => {
    const activePiUsername = piUsername || getPiUsername();
    const resolvedUsername =
      activePiUsername || effectiveUser.displayName?.trim() || deviceId;

    // Pull real live data from AccountSyncContext (localStorage + Firestore) via loadLocalStore()
    const localStoreSnapshot = loadLocalStore(currentUserId);

    const sovereignSnapshot = {
      sovereignty: '100% User-Owned · Zero-PII',
      piUsername: activePiUsername ? `@${activePiUsername}` : undefined,
      accountId: currentUserId,
      isCloudSynced,
      profile: {
        displayName: effectiveUser.displayName,
        roleTitle: effectiveUser.roleTitle,
        followerSummary: effectiveUser.followerSummary,
        kycStatus: effectiveUser.kycStatus,
        hasAvatar: Boolean(effectiveUser.avatarUrl),
        intro: localStoreSnapshot.profileIntro ?? null,
      },
      socialDataSummary: {
        postsCount: posts.length,
        archivedPostsCount: archivedPosts.length,
        storiesCount: stories.length,
        archivedStoriesCount: archivedStories.length,
        clipsCount: clips.length,
        globalCommunityPostsCount: globalPostsCount,
        profilePhotosCount: galleryStore.profilePhotos.length,
        coverPhotosCount: galleryStore.coverPhotos.length,
        customAlbumsCount: galleryStore.customAlbums.length,
      },
      posts: posts.map((p) => ({
        id: p.id,
        authorName: p.authorName,
        content: p.content,
        privacy: p.privacy,
        createdAt: p.createdAt,
        likesCount: p.likesCount,
        commentsCount: p.comments?.length ?? 0,
        mediaCount: p.media?.length ?? 0,
      })),
      archivedPostsCount: archivedPosts.length,
      storiesCount: stories.length,
      clipsCount: clips.length,
      localStoreKeys: Object.keys(localStoreSnapshot).filter(
        (k) => localStoreSnapshot[k] !== null && localStoreSnapshot[k] !== undefined
      ),
      deviceId,
      smartCacheEnabled,
      chunkCacheStats: chunkStats,
      hubStatus: {
        mode: meshHub.adaptiveMode,
        statusBadge: meshHub.statusBadge,
        hubConsentGranted: meshHub.hubConsentGranted,
        cachedShardCount: meshHub.cachedShardCount,
        cachedShardKB: meshHub.cachedShardKB,
        pendingSyncCount: meshHub.pendingSyncCount,
        syncedTotalCount: meshHub.syncedTotalCount,
        fastestRelayUrl: meshHub.fastestRelayUrl,
      },
      storageProfile,
      relayCycle,
      moduleLocks: Object.fromEntries(
        Object.entries(configs).map(([modId, cfg]) => [
          modId,
          cfg ? { isLocked: cfg.isLocked, updatedAt: cfg.updatedAt } : { isLocked: false },
        ])
      ),
      vouchers,
      meshQueueCount: meshQueue.length,
    };

    const ok = exportUserDataJSON(resolvedUsername, sovereignSnapshot);
    if (ok) {
      showNotice(
        activePiUsername
          ? `ส่งออกไฟล์ข้อมูลส่วนตัวของ @${activePiUsername} (.json) เรียบร้อยแล้วค่ะ`
          : `ส่งออกไฟล์ข้อมูลจริงของ ${resolvedUsername} (.json) ลงเครื่องเรียบร้อยแล้วค่ะ`
      );
    } else {
      showNotice('ไม่สามารถส่งออกไฟล์ .json ได้ในขณะนี้ กรุณาลองอีกครั้งค่ะ');
    }
  };

  const handleConnectExternalStorage = async () => {
    try {
      const win = window as Window & {
        showDirectoryPicker?: (opts: { mode: 'read' | 'readwrite' }) => Promise<{ name?: string }>;
      };
      if (typeof win.showDirectoryPicker === 'function') {
        const dirHandle = await win.showDirectoryPicker({ mode: 'readwrite' });
        setExternalDriveName(dirHandle.name || 'External Storage');
        showNotice(`เชื่อมต่อหน่วยความจำภายนอก "${dirHandle.name || 'External Storage'}" สำเร็จค่ะ`);
      } else {
        showNotice(
          'อุปกรณ์นี้ยังไม่รองรับ File System Access โดยตรง ระบบจะใช้หน่วยความจำในเครื่อง (Local Storage / IndexedDB) แทนให้อัตโนมัติค่ะ'
        );
      }
    } catch {
      /* user cancelled picker */
    }
  };

  useEffect(() => {
    if (!relayCycle.isActive) return;
    let tickCount = 0;
    const timer = setInterval(() => {
      tickCount += 1;
      if (Date.now() - relayCycle.cycleStartTime >= CYCLE_DURATION_MS) {
        setRelayCycle((prev) => {
          const next: RelayCycleState = {
            isActive: false,
            cycleStartTime: 0,
            uptimeSeconds: 0,
            relayedCount: 0,
            currentScore: 0,
            totalEarned: Number((prev.totalEarned + prev.currentScore).toFixed(4)),
          };
          saveRelayCycle(next);
          return next;
        });
        setCountdownText('24:00:00');
        showNotice('ครบรอบ 24 ชั่วโมงแล้วค่ะ! คะแนนถูกโอนเข้ายอดสะสมเรียบร้อย');
        return;
      }
      setCountdownText(formatRemainingTime(relayCycle.cycleStartTime));
      setRelayCycle((prev) => {
        const nextUptime = prev.uptimeSeconds + 1;
        const metrics = {
          nodeId: deviceId,
          role: (storageProfile?.tier || 'LITE_CLIENT') as NodeRoleTier,
          allocatedStorageMB: storageProfile?.allocatedQuotaMB || 50,
          verifiedUptimeSeconds: nextUptime,
          relayedPacketsCount: prev.relayedCount,
          doubleSpendChecksPassed: 0,
          lastUpdatedAt: Date.now(),
        };
        const breakdown = calculateNodeReward(metrics);
        const next: RelayCycleState = {
          ...prev,
          uptimeSeconds: nextUptime,
          currentScore: breakdown.totalScore,
        };
        if (tickCount % 15 === 0) {
          saveRelayCycle(next);
          saveNodeMetrics(metrics);
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [relayCycle.isActive, relayCycle.cycleStartTime, storageProfile, deviceId, showNotice]);

  const handleToggleRelayCycle = () => {
    if (relayCycle.isActive) {
      const next: RelayCycleState = {
        ...relayCycle,
        isActive: false,
        totalEarned: Number((relayCycle.totalEarned + relayCycle.currentScore).toFixed(4)),
        currentScore: 0,
        uptimeSeconds: 0,
      };
      setRelayCycle(next);
      saveRelayCycle(next);
      setCountdownText('24:00:00');
      void sendZeroPiiNodeHeartbeat({ force: true, reason: 'relay_stopped', relayCycleActive: false });
      showNotice('หยุดตัวนับรอบ 24 ชม. ในเครื่องแล้ว และบันทึกคะแนนสะสมเข้ายอดรวมเรียบร้อยค่ะ');
    } else {
      const existing = loadNodeMetrics(deviceId);
      saveNodeMetrics({ ...existing, role: storageProfile?.tier || existing.role });
      const next: RelayCycleState = {
        ...relayCycle,
        isActive: true,
        cycleStartTime: Date.now(),
        uptimeSeconds: 0,
        currentScore: 0,
      };
      setRelayCycle(next);
      saveRelayCycle(next);
      void sendZeroPiiNodeHeartbeat({ force: true, reason: 'relay_started', relayCycleActive: true });
      showNotice(
        'เริ่มตัวนับรอบ 24 ชม. ในเครื่อง (Local Timer & IndexedDB) แล้ว • ส่ง Firestore Heartbeat เฉพาะบัญชีที่ยืนยันอีเมลแล้ว • P2P Relay ภายนอกยังไม่เชื่อมต่อ'
      );
    }
  };

  useEffect(() => {
    let cancelled = false;
    const currentBytes =
      JSON.stringify(meshQueue).length +
      JSON.stringify(configs).length +
      JSON.stringify(vouchers).length;
    void probeDeviceStorageAutomatically(currentBytes).then((profile) => {
      if (cancelled) return;
      setStorageProfile(profile);
      const cleaned = saveMeshQueueWithAutoEviction(meshQueue, profile.allocatedQuotaMB);
      if (cleaned.length !== meshQueue.length) setMeshQueue(cleaned);
    });
    return () => {
      cancelled = true;
    };
  }, [configs, meshQueue.length, vouchers.length]);

  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const getModuleLabel = (id: PopModuleId): string => {
    if (id === 'feed') return 'หน้าฟีดหลัก';
    if (id === 'profile') return 'โปรไฟล์ของฉัน';
    if (id === 'studio') return 'Pop Studio';
    return 'ห้องแชท & ประชุม (Messenger)';
  };

  const openTargetModule = useCallback(
    (modId: PopModuleId) => {
      setActiveModule(modId);
      if (onNavigateModule) {
        onNavigateModule(modId);
      }
    },
    [onNavigateModule]
  );

  const handleCardEnter = (modId: PopModuleId) => {
    if (configs[modId]?.isLocked && !unlockedSession[modId]) {
      setTargetModule(modId);
      setPinInput('');
      setErrorText('');
      setModalMode('unlock_prompt');
      return;
    }
    openTargetModule(modId);
  };

  const handleToggleLockButton = (e: React.MouseEvent, modId: PopModuleId) => {
    e.stopPropagation();
    if (configs[modId]?.isLocked) {
      if (unlockedSession[modId]) {
        const updated = { ...configs, [modId]: null };
        setConfigs(updated);
        saveVaultConfigs(updated);
        showNotice(`ปิดรหัสล็อกสำหรับ ${getModuleLabel(modId)} แล้วค่ะ`);
      } else {
        setTargetModule(modId);
        setPinInput('');
        setErrorText('กรุณากรอกรหัสเดิมเพื่อปลดล็อกก่อนค่ะ');
        setModalMode('unlock_prompt');
      }
    } else {
      setTargetModule(modId);
      setPinInput('');
      setErrorText('');
      setModalMode('setup_lock');
    }
  };

  const handleConfirmSetupPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetModule) return;
    if (pinInput.length < 4 || pinInput.length > 6 || !/^\d+$/.test(pinInput)) {
      setErrorText('กรุณาตั้งรหัสตัวเลข 4-6 หลักค่ะ');
      return;
    }
    const salt = generateCryptoSalt();
    const pinHash = await hashModulePin(pinInput, salt);
    let nodeProofHash: string | undefined;
    if (enableNodeWitness && onSyncHashToNode) {
      try {
        nodeProofHash = await onSyncHashToNode(
          await computeSha256(`${deviceId}:${targetModule}:${pinHash}`)
        );
      } catch {
        /* offline */
      }
    }
    const updated = {
      ...configs,
      [targetModule]: {
        moduleId: targetModule,
        isLocked: true,
        pinHash,
        salt,
        updatedAt: Date.now(),
        nodeProofHash,
      },
    };
    setConfigs(updated);
    saveVaultConfigs(updated);
    setUnlockedSession((prev) => ({ ...prev, [targetModule]: true }));
    setModalMode(null);
    setPinInput('');
    setErrorText('');
    showNotice(`ตั้งรหัสล็อกโซน ${getModuleLabel(targetModule)} เรียบร้อยแล้วค่ะ`);
  };

  const handleConfirmUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetModule || !configs[targetModule]) return;
    const modConfig = configs[targetModule]!;
    if ((await hashModulePin(pinInput, modConfig.salt)) === modConfig.pinHash) {
      setUnlockedSession((prev) => ({ ...prev, [targetModule]: true }));
      setModalMode(null);
      setPinInput('');
      setErrorText('');
      openTargetModule(targetModule);
      showNotice(`ปลดล็อก ${getModuleLabel(targetModule)} เรียบร้อยแล้วค่ะ`);
    } else {
      setErrorText('รหัสส่วนตัวไม่ถูกต้อง กรุณาลองใหม่อีกครั้งค่ะ');
    }
  };

  const generateOfflineBackupSnapshot = useCallback(
    async (pinToUse?: string) => {
      const activePin = (pinToUse ?? backupPinInput).trim();
      if (activePin.length < 4) {
        setErrorText('กรุณากำหนดรหัส PIN อย่างน้อย 4 หลัก เพื่อเข้ารหัสข้อมูลด้วย AES-256-GCM ค่ะ');
        return;
      }
      if (!isWebCryptoAesGcmAvailable()) {
        setErrorText('อุปกรณ์/โปรโตคอลนี้ไม่รองรับ Web Crypto AES-GCM กรุณาเปิดผ่าน HTTPS ค่ะ');
        return;
      }
      setIsCryptoWorking(true);
      setErrorText('');
      try {
        const plainPayload = JSON.stringify({
          v: 4,
          sourceDevice: deviceId,
          exportedAt: Date.now(),
          profile: {
            displayName: effectiveUser.displayName,
            roleTitle: effectiveUser.roleTitle,
          },
          vault: configs,
          meshQueue,
          vouchers,
        });
        const encryptedEnvelope = await encryptPayloadAesGcm(plainPayload, activePin);
        setBackupSnapshotCode(encryptedEnvelope);
        const checksum = await computeSha256(encryptedEnvelope);
        const newPacket: OfflineMeshPacket = {
          packetId: `PKT-${checksum.slice(0, 8).toUpperCase()}`,
          senderDeviceId: deviceId,
          targetDeviceId: 'BACKUP-VAULT',
          encryptedPayload: encryptedEnvelope,
          sizeBytes: encryptedEnvelope.length,
          timestamp: Date.now(),
          status: 'queued_offline',
        };
        setMeshQueue(
          saveMeshQueueWithAutoEviction(
            [newPacket, ...meshQueue],
            storageProfile?.allocatedQuotaMB || 50
          )
        );
        if (relayCycle.isActive) {
          setRelayCycle((prev) => {
            const next = { ...prev, relayedCount: prev.relayedCount + 1 };
            saveRelayCycle(next);
            return next;
          });
        }
        showNotice('เข้ารหัสข้อมูลสำรองด้วย Web Crypto AES-256-GCM (PBKDF2) สำเร็จค่ะ');
      } catch (err) {
        setErrorText(
          err instanceof Error ? err.message : 'ไม่สามารถเข้ารหัส AES-256-GCM ได้ในขณะนี้ค่ะ'
        );
      } finally {
        setIsCryptoWorking(false);
      }
    },
    [
      backupPinInput,
      deviceId,
      effectiveUser.displayName,
      effectiveUser.roleTitle,
      configs,
      meshQueue,
      vouchers,
      storageProfile,
      relayCycle.isActive,
      showNotice,
    ]
  );

  const handleRestoreFromBackupCode = async () => {
    const rawCode = restoreInputCode.trim();
    if (!rawCode) {
      setErrorText('กรุณาวางรหัสสำรองข้อมูลก่อนกดกู้คืนค่ะ');
      return;
    }
    setIsCryptoWorking(true);
    setErrorText('');
    try {
      let jsonText = '';
      if (isAesGcmEnvelope(rawCode)) {
        const cleanPin = restorePinInput.trim();
        if (cleanPin.length < 4) {
          setErrorText('รหัสนี้ถูกเข้ารหัส AES-256-GCM กรุณากรอก PIN ที่ใช้เข้ารหัสเพื่อถอดรหัสค่ะ');
          return;
        }
        jsonText = await decryptPayloadAesGcm(rawCode, cleanPin);
      } else {
        // Legacy v3 Base64 backup compatibility
        jsonText = decodeBase64Utf8(rawCode);
      }

      const parsed = JSON.parse(jsonText) as {
        vault?: Record<PopModuleId, ModuleSecurityConfig | null>;
        meshQueue?: OfflineMeshPacket[];
        vouchers?: QrPaymentVoucher[];
      };
      if (parsed?.vault) {
        const normalizedVault: Record<PopModuleId, ModuleSecurityConfig | null> = {
          feed: parsed.vault.feed ?? null,
          profile: parsed.vault.profile ?? null,
          studio: parsed.vault.studio ?? null,
          messenger: parsed.vault.messenger ?? null,
        };
        setConfigs(normalizedVault);
        saveVaultConfigs(normalizedVault);
        if (Array.isArray(parsed.meshQueue)) {
          setMeshQueue(
            saveMeshQueueWithAutoEviction(
              parsed.meshQueue,
              storageProfile?.allocatedQuotaMB || 50
            )
          );
        }
        if (Array.isArray(parsed.vouchers)) {
          setVouchers(parsed.vouchers);
          saveQrVouchers(parsed.vouchers);
        }
        setRestoreInputCode('');
        setRestorePinInput('');
        setErrorText('');
        setModalMode(null);
        showNotice('ถอดรหัส AES-256-GCM และกู้คืนข้อมูลสำเร็จแบบออฟไลน์ค่ะ');
      } else {
        setErrorText('รูปแบบรหัสสำรองข้อมูลไม่ถูกต้องค่ะ');
      }
    } catch (err) {
      setErrorText(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถถอดรหัสข้อมูลสำรองได้ กรุณาตรวจสอบรหัสและ PIN อีกครั้งค่ะ'
      );
    } finally {
      setIsCryptoWorking(false);
    }
  };

  const handleCreateQrPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(payAmountPi);
    if (!merchantTarget.trim() || Number.isNaN(amount) || amount <= 0) {
      setErrorText('กรุณาระบุรหัสร้านค้าและจำนวน Pi ที่ถูกต้องค่ะ');
      return;
    }
    const now = Date.now();
    const voucherId = 'VCH-' + Math.random().toString(36).substring(2, 8).toUpperCase();
    const signatureHash = await computeSha256(
      `${voucherId}|${deviceId}|${merchantTarget.trim()}|${amount}|${now}`
    );
    const newVoucher: QrPaymentVoucher = {
      voucherId,
      payerDeviceId: deviceId,
      merchantId: merchantTarget.trim(),
      amountPi: amount,
      memo: payMemo.trim() || 'ชำระค่าสินค้า/บริการผ่าน UniSociety QR',
      timestamp: now,
      signatureHash,
      status: 'pending_pi_settlement',
    };
    let piMessage = '';
    if (isOnline) {
      const piRes = await sendPiPayment(amount, newVoucher.memo, {
        app: 'UniSociety',
        voucherId,
        merchantId: newVoucher.merchantId,
        signatureHash,
      });
      if (piRes.ok) {
        newVoucher.status = 'settled_on_pi';
      } else {
        newVoucher.status = 'pending_pi_settlement';
        piMessage = piRes.error ? ` (${piRes.error})` : '';
      }
    }
    const updated = [newVoucher, ...vouchers];
    setVouchers(updated);
    saveQrVouchers(updated);
    setGeneratedSlipCode(encodeBase64Utf8(JSON.stringify(newVoucher)));
    setErrorText('');
    showNotice(
      newVoucher.status === 'settled_on_pi'
        ? `✅ โอนชำระ ${amount} Pi และยืนยันบนเซิร์ฟเวอร์เรียบร้อยค่ะ`
        : `สร้างสลิปรอชำระ ${amount} Pi สำเร็จ${piMessage}`
    );
  };

  const handleMerchantVerifySlip = async () => {
    try {
      if (!incomingSlipInput.trim()) {
        setErrorText('กรุณาวางรหัสสลิปเพื่อตรวจสอบค่ะ');
        return;
      }
      const parsed = JSON.parse(decodeBase64Utf8(incomingSlipInput.trim())) as QrPaymentVoucher;
      const expected = await computeSha256(
        `${parsed.voucherId}|${parsed.payerDeviceId}|${parsed.merchantId}|${parsed.amountPi}|${parsed.timestamp}`
      );
      if (expected !== parsed.signatureHash) {
        setErrorText('ลายเซ็นดิจิทัลของสลิปไม่ถูกต้องค่ะ');
        return;
      }
      if (vouchers.some((v) => v.voucherId === parsed.voucherId)) {
        setErrorText('สลิปใบนี้ถูกรับยอดไปแล้วค่ะ');
        return;
      }
      const updated = [parsed, ...vouchers];
      setVouchers(updated);
      saveQrVouchers(updated);
      setIncomingSlipInput('');
      setErrorText('');
      showNotice(`ตรวจรับยอด ${parsed.amountPi} Pi จาก ${parsed.payerDeviceId} สำเร็จ`);
    } catch {
      setErrorText('ไม่สามารถอ่านรหัสสลิปได้ กรุณาตรวจสอบอีกครั้งค่ะ');
    }
  };

  const handleCopyText = async (value: string, label: string) => {
    if (!value) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        showNotice(`คัดลอก${label}เรียบร้อยแล้วค่ะ`);
      }
    } catch {
      showNotice(`กรุณาแตะค้างเพื่อคัดลอก${label}ด้วยตนเองค่ะ`);
    }
  };

  return (
    <section
      id="unisociety-node-dashboard"
      aria-label="PopSocial Sovereign Core"
      className="scroll-mt-20 rounded-2xl bg-neutral-950 text-white p-4 md:p-6 border border-[#D4AF37]/35 shadow-lg"
    >
      <div className="space-y-4">
        {/* 24-Hour Off-Grid Relay Cycle Bar */}
        <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-950/60 via-neutral-900 to-amber-950/40 border border-emerald-400/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  relayCycle.isActive ? 'bg-emerald-400 animate-pulse' : 'bg-neutral-500'
                }`}
              />
              <span className="text-xs font-bold text-emerald-300">
                {relayCycle.isActive
                  ? `ตัวนับรอบ 24 ชม. ในเครื่อง (เหลือ ${countdownText})`
                  : 'ตัวนับรอบ 24 ชม. ในเครื่องยังไม่เปิด'}
              </span>
              <span
                className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${
                  meshHub.statusBadge === 'Hub Active'
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                    : meshHub.statusBadge === 'Offline Local'
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                      : 'bg-white/5 border-white/15 text-neutral-200'
                }`}
              >
                {meshHub.statusBadge}
              </span>
            </div>
            <p className="text-[11px] text-neutral-300">
              คะแนนรอบนี้ (ในเครื่อง): <strong className="text-amber-300">{relayCycle.currentScore}</strong> • สะสม:{' '}
              <strong className="text-emerald-300">{relayCycle.totalEarned}</strong> • คิวในเครื่อง:{' '}
              {relayCycle.relayedCount}
            </p>
            <p className="text-[10.5px] text-neutral-400 leading-relaxed">
              Local Timer / IndexedDB Cache • Firestore Heartbeat: เฉพาะบัญชีที่ยืนยันอีเมลแล้ว • P2P Relay ภายนอก:{' '}
              <span className={meshHub.fastestRelayUrl ? 'text-emerald-300 font-semibold' : 'text-amber-300 font-semibold'}>
                {meshHub.fastestRelayUrl ? 'เชื่อมต่อแล้ว' : 'ยังไม่เชื่อมต่อ'}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={handleToggleRelayCycle}
            className={`px-4 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer transition-colors ${
              relayCycle.isActive
                ? 'bg-neutral-800 hover:bg-neutral-700 text-pink-300 border border-pink-400/40'
                : 'bg-emerald-400 hover:bg-emerald-300 text-neutral-950'
            }`}
          >
            {relayCycle.isActive ? '⏸ หยุดรอบชั่วคราว' : '⚡ กดเปิดรอบ 24 ชม.'}
          </button>
        </div>

        {/* Adaptive Mesh / Offline-First Hub Live Status Strip + 100% Data Sovereignty Controls */}
        <div className="p-4 rounded-2xl bg-neutral-900/90 border border-[#D4AF37]/35 space-y-3">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`w-2 h-2 rounded-full ${
                    meshHub.statusBadge === 'Hub Active'
                      ? 'bg-emerald-400 animate-pulse'
                      : meshHub.statusBadge === 'Offline Local'
                        ? 'bg-amber-400 animate-pulse'
                        : 'bg-sky-400'
                  }`}
                />
                <span className="text-xs font-bold text-[#F6DE92]">{meshHub.modeTitleTh}</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/50 text-emerald-200">
                  🔐 ข้อมูลเป็นของคุณ 100% · Zero-PII
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-neutral-300">
                  {meshHub.fastestRelayUrl
                    ? 'External Relay Connected'
                    : meshHub.isDesktopRelayActive
                      ? 'Local Desktop Cache Active'
                      : meshHub.isDesktopRelayEligible
                        ? 'Local Desktop Ready'
                        : 'Local Mobile Cache'}
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/35 text-amber-200">
                  {meshHub.fastestRelayUrl ? 'P2P Relay: Connected' : 'P2P Relay: ยังไม่เชื่อมต่อ'}
                </span>
                {meshHub.serviceWorkerReady && (
                  <span className="text-[10px] px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/30 text-emerald-300">
                    Offline App Shell พร้อม
                  </span>
                )}
              </div>
              <p className="text-[11px] text-neutral-300 leading-relaxed">
                {meshHub.modeDescriptionTh}
              </p>
              <div className="space-y-0.5 text-[10.5px] text-neutral-300 leading-relaxed">
                <p>
                  • แคชส่วนตัว (ลบได้):{' '}
                  <strong className="text-amber-300 tabular-nums">
                    {chunkStats.personalViewCache.totalMB.toFixed(2)} MB
                  </strong>
                </p>
                <p>
                  • พื้นที่โหนดส่วนรวม (ฝาก Zero-PII):{' '}
                  <strong className="text-emerald-300 tabular-nums">
                    {relayPoolDisplayMB.toFixed(2)} MB
                  </strong>
                </p>
              </div>
              <p className="text-[10px] text-neutral-400 leading-relaxed">
                ชุด Zero-PII: <strong className="text-neutral-200">{meshHub.cachedShardCount} ชุด</strong> •
                คิวรอซิงก์: <strong className="text-amber-300">{meshHub.pendingSyncCount}</strong> •
                ซิงก์สำเร็จ: <strong className="text-emerald-300">{meshHub.syncedTotalCount}</strong>
              </p>
            </div>

            {/* Smart Cache Toggle Switch */}
            <div className="flex items-center gap-2.5 self-start px-3 py-1.5 rounded-xl bg-neutral-950/80 border border-white/10 shrink-0">
              <div className="text-left">
                <p className="text-[11px] font-bold text-neutral-100 leading-tight">Smart Cache</p>
                <p className="text-[9.5px] text-neutral-400 leading-tight">
                  {smartCacheEnabled ? 'เปิดแคชในเครื่อง' : 'ปิดการแคชสื่อ'}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={smartCacheEnabled}
                aria-label="เปิดหรือปิด Smart Cache"
                onClick={handleToggleSmartCache}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                  smartCacheEnabled
                    ? 'bg-emerald-500 border-emerald-300'
                    : 'bg-neutral-700 border-neutral-500'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                    smartCacheEnabled ? 'translate-x-5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={() => {
                if (meshHub.hubConsentGranted) {
                  revokeHubConsent();
                  showNotice('ปิดโหมด Hub แคช Zero-PII แล้วค่ะ (ยังคงใช้แคชออฟไลน์ในเครื่องได้)');
                } else {
                  grantHubConsent();
                  showNotice(
                    'เปิดโหมดแคชในเครื่อง (IndexedDB Zero-PII) แล้ว • P2P Relay ภายนอกยังไม่เชื่อมต่อจนกว่าจะตั้งค่า Relay URL'
                  );
                }
              }}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer transition-colors ${
                meshHub.hubConsentGranted
                  ? 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-400/50 text-emerald-200'
                  : 'bg-amber-400 hover:bg-amber-300 border-amber-300 text-neutral-950'
              }`}
            >
              {meshHub.hubConsentGranted ? '✓ Hub ยินยอมแล้ว' : 'เปิดโหมด Hub (Zero-PII)'}
            </button>
            <button
              type="button"
              onClick={async () => {
                if (!meshHub.isOnline) {
                  enqueueOfflineAction('manual_checkpoint', { zeroPii: true });
                  showNotice('ขณะนี้ออฟไลน์ บันทึกคำสั่งลงคิวรอซิงก์อัตโนมัติเรียบร้อยค่ะ');
                  return;
                }
                const res = triggerManualSync();
                const flushedReal = await flushOfflineQueueAsync(true);
                await refreshChunkStats();
                await refreshNodeMonitor();
                showNotice(
                  `ซิงก์สถานะในเครื่องสำเร็จ (IndexedDB Zero-PII ${res.shardsReady} ชุด, คิว Firestore ที่ส่งได้ ${flushedReal} รายการ)`
                );
              }}
              className="px-3 py-1.5 rounded-xl text-[11px] font-semibold bg-neutral-800 hover:bg-neutral-700 border border-white/15 text-neutral-200 cursor-pointer transition-colors"
            >
              ซิงก์แคชตอนนี้
            </button>
            <button
              type="button"
              onClick={() => {
                setErrorText('');
                setModalMode('offline_backup');
              }}
              className="px-3 py-1.5 rounded-xl text-[11px] font-semibold bg-neutral-800 hover:bg-neutral-700 border border-emerald-400/35 text-emerald-200 cursor-pointer transition-colors"
            >
              🔐 สำรอง AES-GCM
            </button>
            {!isPwaInstalled && (
              <button
                type="button"
                onClick={() => void handleManualInstallPwa()}
                className="px-3 py-1.5 rounded-xl text-[11px] font-semibold bg-neutral-800 hover:bg-neutral-700 border border-[#D4AF37]/45 text-[#F6DE92] cursor-pointer transition-colors"
              >
                📲 ติดตั้งแอป (PWA)
              </button>
            )}
            <button
              type="button"
              disabled={clearingChunkCache}
              onClick={() => void handleClearPersonalViewCache()}
              className="px-3 py-1.5 rounded-xl text-[11px] font-semibold bg-rose-950/70 hover:bg-rose-900/70 disabled:opacity-50 border border-rose-400/40 text-rose-200 cursor-pointer transition-colors"
            >
              {clearingChunkCache ? 'กำลังล้างแคชส่วนตัว...' : '🧹 ล้างแคชส่วนตัวของฉัน'}
            </button>
            <button
              type="button"
              onClick={handleExportMyDataJson}
              className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-[#0E4D34] hover:bg-[#146445] border border-[#D4AF37]/70 text-[#F6DE92] cursor-pointer transition-colors"
            >
              📦 ส่งออกข้อมูลของฉัน (.json)
            </button>
          </div>
        </div>

        {/* Admin Node Monitor & Multi-Provider Health Card */}
        <div className="p-4 rounded-2xl bg-neutral-900/90 border border-[#D4AF37]/30 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <h3 className="text-xs sm:text-sm font-bold text-[#F6DE92]">
                ภาพรวมเครือข่ายโหนด (Admin Node Monitor &amp; Multi-Provider Health)
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={nodeMonitorLoading}
                onClick={() => {
                  void sendZeroPiiNodeHeartbeat({
                    force: true,
                    reason: 'admin_refresh',
                    relayCycleActive: relayCycle.isActive,
                  }).then(() => refreshNodeMonitor());
                }}
                className="px-2.5 py-1 rounded-lg text-[10.5px] font-semibold bg-neutral-800 hover:bg-neutral-700 disabled:opacity-50 border border-white/15 text-neutral-200 cursor-pointer"
              >
                {nodeMonitorLoading ? 'กำลังตรวจเช็ก...' : '↻ อัปเดตโหนด/Ping'}
              </button>
              <button
                type="button"
                onClick={() => setNodeMonitorExpanded((prev) => !prev)}
                className="px-2.5 py-1 rounded-lg text-[10.5px] font-semibold bg-neutral-800 hover:bg-neutral-700 border border-[#D4AF37]/40 text-amber-200 cursor-pointer"
              >
                {nodeMonitorExpanded ? 'ซ่อนรายละเอียด ▲' : 'ดูปลายทาง & Relay ▼'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            <div className="p-2.5 rounded-xl bg-neutral-950/80 border border-white/10">
              <p className="text-[10px] text-neutral-400">โหนดออนไลน์รวม</p>
              <p className="text-sm font-bold text-emerald-300 tabular-nums mt-0.5">
                {nodeMonitor?.totalOnlineNodes ?? 1} โหนด
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-neutral-950/80 border border-white/10">
              <p className="text-[10px] text-neutral-400">มือถือ PWA / แท็บเล็ต</p>
              <p className="text-sm font-bold text-sky-300 tabular-nums mt-0.5">
                {(nodeMonitor?.mobilePwaNodes ?? 0) + (nodeMonitor?.tabletNodes ?? 0)} เครื่อง
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-neutral-950/80 border border-white/10">
              <p className="text-[10px] text-neutral-400">คอมพิวเตอร์ Relay Node</p>
              <p className="text-sm font-bold text-amber-300 tabular-nums mt-0.5">
                {nodeMonitor?.desktopRelayNodes ?? 0} เครื่อง
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-neutral-950/80 border border-white/10">
              <p className="text-[10px] text-neutral-400">พื้นที่แคชเครือข่ายรวม</p>
              <p className="text-sm font-bold text-[#F6DE92] tabular-nums mt-0.5">
                {nodeMonitor
                  ? nodeMonitor.totalCacheMB >= 1024
                    ? `${nodeMonitor.totalCacheGB.toFixed(2)} GB`
                    : `${nodeMonitor.totalCacheMB.toFixed(2)} MB`
                  : `${(chunkStats.totalMB + meshHub.cachedShardKB / 1024).toFixed(2)} MB`}
              </p>
            </div>
          </div>

          {nodeMonitorExpanded && (
            <div className="space-y-3 pt-2 border-t border-white/10">
              {/* Multi-Provider Health List */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold text-neutral-300">
                  สถานะปลายทาง Multi-Provider (Race-to-First):
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(nodeMonitor?.providers ?? []).map((prov) => (
                    <div
                      key={prov.id}
                      className="px-3 py-2 rounded-xl bg-neutral-950/90 border border-white/10 flex items-start justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-white truncate">{prov.label}</p>
                        {prov.note && (
                          <p className="text-[10px] text-neutral-400 mt-0.5">{prov.note}</p>
                        )}
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 border ${
                          prov.status === 'healthy'
                            ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                            : prov.status === 'placeholder'
                              ? 'bg-neutral-800 border-white/15 text-neutral-300'
                              : prov.status === 'quota_paused' || prov.status === 'degraded'
                                ? 'bg-amber-500/20 border-amber-400/40 text-amber-200'
                                : 'bg-rose-500/20 border-rose-400/40 text-rose-200'
                        }`}
                      >
                        {prov.status === 'healthy'
                          ? prov.latencyMs !== null
                            ? `พร้อม (${prov.latencyMs}ms)`
                            : 'พร้อม'
                          : prov.status === 'placeholder'
                            ? 'Placeholder'
                            : prov.status === 'quota_paused'
                              ? 'พักโควตา'
                              : prov.status === 'degraded'
                                ? 'ช้า/ขัดข้อง'
                                : 'ออฟไลน์'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Dynamic Commander RELAY_NODES (Cloudflare Tunnel URLs) */}
              <div className="space-y-2 pt-2 border-t border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold text-neutral-300">
                    เครื่องคอมพิวเตอร์ขุนพล (RELAY_NODES / Cloudflare Tunnel):
                  </p>
                  {nodeMonitor?.fastestRelayUrl && (
                    <span className="text-[10px] text-emerald-300 font-semibold">
                      ⚡ ไวสุด: {nodeMonitor.fastestRelayUrl} ({nodeMonitor.fastestRelayLatencyMs}ms)
                    </span>
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    type="url"
                    value={newRelayUrlInput}
                    onChange={(e) => setNewRelayUrlInput(e.target.value)}
                    placeholder="https://commander-node.trycloudflare.com"
                    className="flex-1 px-3 py-1.5 rounded-xl bg-neutral-950 border border-white/15 focus:border-[#D4AF37] outline-none text-xs text-white placeholder:text-neutral-500"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const res = addRelayNodeUrl(newRelayUrlInput);
                      if (!res.ok) {
                        showNotice(res.error || 'URL ไม่ถูกต้องค่ะ');
                        return;
                      }
                      setNewRelayUrlInput('');
                      void pingRelayNodes().then(() => refreshNodeMonitor());
                      showNotice(`เพิ่มลิงก์ขุนพล ${res.normalizedUrl} และเริ่ม Ping ทดสอบแล้วค่ะ`);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold shrink-0 cursor-pointer"
                  >
                    + เพิ่มโหนด
                  </button>
                </div>

                {nodeMonitor && nodeMonitor.relayNodes.length > 0 ? (
                  <div className="space-y-1">
                    {nodeMonitor.relayNodes.map((rn) => (
                      <div
                        key={rn.url}
                        className="px-3 py-1.5 rounded-lg bg-neutral-950 border border-white/10 flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="truncate font-mono text-neutral-200">{rn.url}</span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`text-[10px] font-bold ${
                              rn.status === 'online' ? 'text-emerald-300' : 'text-rose-300'
                            }`}
                          >
                            {rn.status === 'online'
                              ? `ออนไลน์ (${rn.latencyMs ?? 0}ms)`
                              : 'ไม่ตอบสนอง'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              removeRelayNodeUrl(rn.url);
                              void refreshNodeMonitor();
                            }}
                            className="text-neutral-400 hover:text-rose-300 text-xs cursor-pointer"
                            title="ลบ URL โหนดนี้"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[10.5px] text-neutral-400">
                    ยังไม่ได้เพิ่มลิงก์ Cloudflare Tunnel ขุนพล (ระบบใช้ IndexedDB + Firestore อัตโนมัติ)
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Sovereign Device Identity & Action Bar */}
        <div className="p-5 rounded-2xl bg-neutral-900 border border-amber-400/40 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/40">
                {storageProfile?.tierLabel || 'กำลังสำรวจพื้นที่...'}
              </span>
              <h2 className="text-xl sm:text-2xl font-bold text-amber-300 mt-1">
                PopSocial Sovereign Core{' '}
                <span className="text-xs font-mono text-neutral-400">({deviceId})</span>
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleConnectExternalStorage}
                className="px-3 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 border border-emerald-400/40 text-emerald-300 text-xs font-semibold cursor-pointer"
              >
                💾 {externalDriveName || 'เชื่อม SD Card / OTG'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setErrorText('');
                  setGeneratedSlipCode('');
                  setQrTab('pay');
                  setModalMode('qr_pay');
                }}
                className="px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold cursor-pointer"
              >
                📲 สแกนจ่าย QR
              </button>
            </div>
          </div>
          {storageProfile && (
            <p className="text-[11px] text-neutral-300 pt-2 border-t border-white/10">
              ✨ {storageProfile.autoStatusText} • ชุดแนะนำ:{' '}
              <strong className="text-pink-200">{storageProfile.recommendedKit}</strong> (
              {storageProfile.estimatedCostBaht})
            </p>
          )}
        </div>

        {/* 4 Protected PopSocial Module Cards (Zero-PII Per-Module PIN Lock + Real Route Navigation) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {MODULE_CARDS.map((mod) => {
            const isLocked = Boolean(configs[mod.id]?.isLocked);
            const isUnlockedNow = Boolean(unlockedSession[mod.id]);
            return (
              <div
                key={mod.id}
                role="button"
                tabIndex={0}
                onClick={() => handleCardEnter(mod.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleCardEnter(mod.id);
                  }
                }}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2.5 ${
                  activeModule === mod.id
                    ? 'bg-emerald-950/60 border-emerald-400/60'
                    : 'bg-neutral-900/80 hover:bg-neutral-900 border-white/10 hover:border-amber-400/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-300/90">
                      {mod.badge}
                    </span>
                    <p className="text-sm font-bold text-white mt-0.5">{mod.title}</p>
                    <p className="text-[11px] text-neutral-400 mt-0.5">{mod.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => handleToggleLockButton(e, mod.id)}
                    title={isLocked ? 'จัดการรหัสล็อกโซนนี้' : 'ตั้งรหัสล็อกโซนนี้'}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold shrink-0 border cursor-pointer transition-colors ${
                      isLocked
                        ? isUnlockedNow
                          ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40 hover:bg-emerald-500/30'
                          : 'bg-pink-500/20 text-pink-200 border-pink-400/40 hover:bg-pink-500/30'
                        : 'bg-neutral-800 text-neutral-300 border-white/10 hover:border-amber-400/40'
                    }`}
                  >
                    {isLocked ? (isUnlockedNow ? '🔓 ปิดล็อก' : '🔒 ล็อกอยู่') : '🔑 ตั้งล็อก'}
                  </button>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-white/10 text-[11px]">
                  <span className={isLocked && !isUnlockedNow ? 'text-pink-300' : 'text-emerald-300'}>
                    {isLocked
                      ? isUnlockedNow
                        ? 'ปลดล็อกรอบนี้แล้ว'
                        : 'ต้องใส่ PIN ก่อนเข้า'
                      : 'เปิดเข้าใช้งานได้ทันที'}
                  </span>
                  <span className="text-amber-300 font-semibold">เปิด →</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Optional Custom Module Slot when renderModuleContent is provided */}
        {activeModule && renderModuleContent && (
          <div className="p-4 rounded-2xl bg-neutral-900 border border-emerald-400/30">
            {renderModuleContent(activeModule)}
          </div>
        )}

        {/* 3 Node Hardware Tier Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          {Object.values(NODE_TIER_SPECS).map((spec) => (
            <div
              key={spec.role}
              className={`p-3 rounded-xl border ${
                storageProfile?.tier === spec.role
                  ? 'bg-amber-400/10 border-amber-400/50'
                  : 'bg-neutral-900/70 border-neutral-800'
              }`}
            >
              <div className="flex justify-between">
                <span className="font-bold text-amber-300">{spec.rewardMultiplier}x</span>
                <span className="text-[10px] text-neutral-400">{spec.estimatedCostBaht}</span>
              </div>
              <p className="font-semibold text-white mt-1">{spec.roleLabel}</p>
              <p className="text-[10px] text-neutral-400 mt-0.5">{spec.recommendedKit}</p>
            </div>
          ))}
        </div>

        {statusNotice && (
          <div className="px-4 py-3 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 text-xs">
            ✓ {statusNotice}
          </div>
        )}
      </div>

      {/* Interactive Modals for all 4 Modes (setup_lock, unlock_prompt, offline_backup, qr_pay) */}
      {modalMode && (
        <div
          className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            setModalMode(null);
            setErrorText('');
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-neutral-900 border border-amber-400/40 p-5 text-white shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mode 1: Setup Per-Module PIN Lock */}
            {modalMode === 'setup_lock' && targetModule && (
              <form onSubmit={handleConfirmSetupPin} className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-amber-300">
                    ตั้งรหัสล็อกโซน {getModuleLabel(targetModule)}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setModalMode(null)}
                    className="text-neutral-400 hover:text-white text-sm px-2 py-1 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
                <p className="text-xs text-neutral-300 leading-relaxed">
                  รหัสจะถูกแฮชด้วย SHA-256 + Salt แบบ Zero-PII เก็บเฉพาะในเครื่องของคุณเท่านั้น
                </p>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                    setErrorText('');
                  }}
                  placeholder="กรอกรหัสตัวเลข 4-6 หลัก"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-950 border border-white/15 focus:border-amber-400 outline-none text-sm tracking-widest text-center"
                  autoFocus
                />
                {errorText && <p className="text-xs text-pink-300">{errorText}</p>}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setModalMode(null)}
                    className="px-4 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-xs font-semibold cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold cursor-pointer"
                  >
                    ยืนยันตั้งรหัสล็อก
                  </button>
                </div>
              </form>
            )}

            {/* Mode 2: Unlock Module PIN Prompt */}
            {modalMode === 'unlock_prompt' && targetModule && (
              <form onSubmit={handleConfirmUnlock} className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-pink-300">
                    ปลดล็อกโซน {getModuleLabel(targetModule)}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setModalMode(null)}
                    className="text-neutral-400 hover:text-white text-sm px-2 py-1 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
                <p className="text-xs text-neutral-300">
                  กรุณากรอกรหัสส่วนตัว (4-6 หลัก) เพื่อเปิดเข้าใช้งาน {getModuleLabel(targetModule)}
                </p>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pinInput}
                  onChange={(e) => {
                    setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                    setErrorText('');
                  }}
                  placeholder="กรอกรหัส PIN"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-neutral-950 border border-white/15 focus:border-pink-400 outline-none text-sm tracking-widest text-center"
                  autoFocus
                />
                {errorText && <p className="text-xs text-pink-300">{errorText}</p>}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setModalMode(null)}
                    className="px-4 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-xs font-semibold cursor-pointer"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-neutral-950 text-xs font-bold cursor-pointer"
                  >
                    ปลดล็อกและเข้าใช้งาน
                  </button>
                </div>
              </form>
            )}

            {/* Mode 3: Offline Backup & Restore Snapshot (Real Web Crypto AES-256-GCM + PBKDF2) */}
            {modalMode === 'offline_backup' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-pink-200">
                    🔐 สำรองและกู้คืนข้อมูล (AES-256-GCM)
                  </h3>
                  <button
                    type="button"
                    onClick={() => setModalMode(null)}
                    className="text-neutral-400 hover:text-white text-sm px-2 py-1 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>

                <div className="space-y-2">
                  <p className="text-[11px] text-neutral-300 leading-relaxed">
                    เข้ารหัสด้วย Web Crypto API (PBKDF2-SHA256 → AES-GCM 256-bit) โหนดอื่นไม่สามารถเปิดอ่านข้อมูลดิบได้หากไม่มี PIN ของคุณ
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={backupPinInput}
                      onChange={(e) => {
                        setBackupPinInput(e.target.value);
                        setErrorText('');
                      }}
                      placeholder="ตั้ง PIN เข้ารหัส (อย่างน้อย 4 หลัก)"
                      className="flex-1 px-3 py-2 rounded-xl bg-neutral-950 border border-white/15 focus:border-emerald-400 outline-none text-xs text-white"
                    />
                    <button
                      type="button"
                      disabled={isCryptoWorking}
                      onClick={() => void generateOfflineBackupSnapshot()}
                      className="px-3.5 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 text-neutral-950 text-xs font-bold shrink-0 cursor-pointer"
                    >
                      {isCryptoWorking ? 'กำลังเข้ารหัส...' : 'สร้างรหัสเข้ารหัส'}
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="text-neutral-300 font-semibold">
                      Ciphertext AES-GCM (คิว Mesh: {meshQueue.length} แพ็กเก็ต)
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyText(backupSnapshotCode, 'รหัสสำรอง AES-GCM')}
                      className="text-amber-300 hover:text-amber-200 font-semibold cursor-pointer"
                    >
                      คัดลอกรหัส
                    </button>
                  </div>
                  <textarea
                    readOnly
                    rows={3}
                    value={backupSnapshotCode}
                    placeholder="กรอก PIN แล้วกด 'สร้างรหัสเข้ารหัส' เพื่อสร้าง UNIAES1:... ciphertext"
                    className="w-full p-2.5 rounded-xl bg-neutral-950 border border-white/15 text-[11px] font-mono text-emerald-200 resize-none"
                  />
                </div>

                <div className="space-y-2 pt-2 border-t border-white/10">
                  <label className="block text-xs text-neutral-300 font-semibold">
                    ถอดรหัสและกู้คืนข้อมูลจากเครื่องอื่น
                  </label>
                  <input
                    type="password"
                    value={restorePinInput}
                    onChange={(e) => {
                      setRestorePinInput(e.target.value);
                      setErrorText('');
                    }}
                    placeholder="กรอก PIN ที่ใช้เข้ารหัสเพื่อถอดรหัส AES-GCM"
                    className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-white/15 focus:border-pink-400 outline-none text-xs text-white"
                  />
                  <textarea
                    rows={3}
                    value={restoreInputCode}
                    onChange={(e) => {
                      setRestoreInputCode(e.target.value);
                      setErrorText('');
                    }}
                    placeholder="วางรหัสสำรอง UNIAES1:... ที่นี่"
                    className="w-full p-2.5 rounded-xl bg-neutral-950 border border-white/15 focus:border-pink-400 outline-none text-[11px] font-mono text-white resize-none"
                  />
                  {errorText && <p className="text-xs text-pink-300">{errorText}</p>}
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setModalMode(null)}
                      className="px-4 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-xs font-semibold cursor-pointer"
                    >
                      ปิด
                    </button>
                    <button
                      type="button"
                      disabled={isCryptoWorking}
                      onClick={() => void handleRestoreFromBackupCode()}
                      className="px-4 py-2 rounded-xl bg-pink-400 hover:bg-pink-300 disabled:opacity-50 text-neutral-950 text-xs font-bold cursor-pointer"
                    >
                      {isCryptoWorking ? 'กำลังถอดรหัส...' : 'ถอดรหัสและกู้คืนข้อมูล'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Mode 4: Offline/Online Pi QR Payment Voucher & Merchant Verification */}
            {modalMode === 'qr_pay' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-amber-300">
                    📲 สแกนจ่าย &amp; ตรวจรับสลิป Pi QR
                  </h3>
                  <button
                    type="button"
                    onClick={() => setModalMode(null)}
                    className="text-neutral-400 hover:text-white text-sm px-2 py-1 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setQrTab('pay');
                      setErrorText('');
                    }}
                    className={`py-2 rounded-xl text-xs font-bold cursor-pointer ${
                      qrTab === 'pay'
                        ? 'bg-amber-400 text-neutral-950'
                        : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
                    }`}
                  >
                    สร้างสลิปจ่าย (ผู้ซื้อ)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQrTab('receive');
                      setErrorText('');
                    }}
                    className={`py-2 rounded-xl text-xs font-bold cursor-pointer ${
                      qrTab === 'receive'
                        ? 'bg-emerald-400 text-neutral-950'
                        : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
                    }`}
                  >
                    ตรวจรับยอด (ร้านค้า)
                  </button>
                </div>

                {qrTab === 'pay' ? (
                  <form onSubmit={handleCreateQrPayment} className="space-y-3">
                    <input
                      type="text"
                      value={merchantTarget}
                      onChange={(e) => {
                        setMerchantTarget(e.target.value);
                        setErrorText('');
                      }}
                      placeholder="รหัสร้านค้า / Merchant ID (เช่น SHOP-001)"
                      className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-white/15 focus:border-amber-400 outline-none text-xs"
                    />
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={payAmountPi}
                      onChange={(e) => {
                        setPayAmountPi(e.target.value);
                        setErrorText('');
                      }}
                      placeholder="จำนวน Pi (เช่น 1.5)"
                      className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-white/15 focus:border-amber-400 outline-none text-xs"
                    />
                    <input
                      type="text"
                      value={payMemo}
                      onChange={(e) => setPayMemo(e.target.value)}
                      placeholder="บันทึกช่วยจำ (ไม่บังคับ)"
                      className="w-full px-3 py-2 rounded-xl bg-neutral-950 border border-white/15 focus:border-amber-400 outline-none text-xs"
                    />
                    {errorText && <p className="text-xs text-pink-300">{errorText}</p>}
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-neutral-950 text-xs font-bold cursor-pointer"
                    >
                      สร้างสลิปชำระเงินลายเซ็นดิจิทัล
                    </button>

                    {generatedSlipCode && (
                      <div className="space-y-1.5 pt-2 border-t border-white/10">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-emerald-300 font-semibold">รหัสสลิปที่สร้างสำเร็จ</span>
                          <button
                            type="button"
                            onClick={() => void handleCopyText(generatedSlipCode, 'รหัสสลิป')}
                            className="text-amber-300 hover:text-amber-200 font-semibold cursor-pointer"
                          >
                            คัดลอกสลิป
                          </button>
                        </div>
                        <textarea
                          readOnly
                          rows={3}
                          value={generatedSlipCode}
                          className="w-full p-2 rounded-xl bg-neutral-950 border border-emerald-400/30 text-[10px] font-mono text-emerald-200 resize-none"
                        />
                      </div>
                    )}
                  </form>
                ) : (
                  <div className="space-y-3">
                    <textarea
                      rows={3}
                      value={incomingSlipInput}
                      onChange={(e) => {
                        setIncomingSlipInput(e.target.value);
                        setErrorText('');
                      }}
                      placeholder="วางรหัสสลิปจากลูกค้าเพื่อตรวจสอบลายเซ็น SHA-256..."
                      className="w-full p-2.5 rounded-xl bg-neutral-950 border border-white/15 focus:border-emerald-400 outline-none text-[11px] font-mono resize-none"
                    />
                    {errorText && <p className="text-xs text-pink-300">{errorText}</p>}
                    <button
                      type="button"
                      onClick={() => void handleMerchantVerifySlip()}
                      className="w-full py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-neutral-950 text-xs font-bold cursor-pointer"
                    >
                      ตรวจลายเซ็นและรับยอด
                    </button>
                  </div>
                )}

                {vouchers.length > 0 && (
                  <div className="pt-2 border-t border-white/10 space-y-1.5">
                    <p className="text-[11px] font-semibold text-neutral-400">
                      ประวัติสลิปล่าสุด ({vouchers.length} รายการ)
                    </p>
                    <div className="max-h-28 overflow-y-auto space-y-1">
                      {vouchers.slice(0, 5).map((v) => (
                        <div
                          key={v.voucherId}
                          className="px-2.5 py-1.5 rounded-lg bg-neutral-950 border border-white/10 flex items-center justify-between text-[11px]"
                        >
                          <span className="truncate text-neutral-200">
                            {v.voucherId} • {v.merchantId}
                          </span>
                          <span className="font-bold text-amber-300 shrink-0 ml-2">
                            {v.amountPi} Pi
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};

export default PopSocialSovereignCore;
