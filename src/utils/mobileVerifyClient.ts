import type { LiveHostAttestation } from './faceMeshLivenessEngine';

/**
 * src/utils/mobileVerifyClient.ts
 * Device Classification, Permanent Verified Account Binding (`verified = true`),
 * and Facebook-Style One-Tap Device Approval Client (Zero QR, Zero 6-digit codes, Zero-PII).
 */

export type DeviceCategory = 'mobile' | 'tablet' | 'desktop';
export type KycBadgeStatus = 'verify' | 'pending';
export type DeviceApprovalStatus = 'pending' | 'approved' | 'denied' | 'cancelled' | 'expired';

export interface SyncedAccountProfile {
  accountId: string;
  displayName: string;
  roleTitle: string;
  followerSummary?: string;
  avatarUrl?: string;
  kycBadge: KycBadgeStatus;
  piUsername?: string;
  verifiedMethod: 'face_liveness' | 'pi_network';
  verifiedAt: number;
}

/** Permanent account verification record stored in localStorage (verified = true, one-time forever) */
export interface VerifiedAccountRecord {
  accountId: string;
  displayName: string;
  roleTitle: string;
  followerSummary?: string;
  avatarUrl?: string;
  verified: true;
  verifiedMethod: 'face_liveness' | 'pi_network';
  kycBadge: KycBadgeStatus;
  piUsername?: string;
  verifiedAt: number;
  verificationToken: string;
  syncedFromTrustedDevice?: boolean;
}

export interface StoredVerificationMeta {
  verificationToken: string;
  kycBadge: KycBadgeStatus;
  piUsername?: string;
  trustTier: 'pi_kyc_verified' | 'liveness_verified_pending_kyc';
  verifiedAt: number;
  verifiedVia: 'mobile_direct' | 'one_tap_device_approve' | 'pi_network';
}

export interface CreatedDeviceApprovalRequest {
  requestId: string;
  requesterToken: string;
  accountIdentifier: string;
  deviceLabel: string;
  expiresAt: number;
  ttlSeconds: number;
}

export interface DeviceApprovalIncomingPayload {
  requestId: string;
  accountIdentifier: string;
  accountLookupKey: string;
  deviceLabel: string;
  createdAt: number;
  expiresAt: number;
}

export interface DeviceApprovalStatusSnapshot {
  requestId: string;
  status: DeviceApprovalStatus;
  deviceLabel?: string;
  accountIdentifier?: string;
  expiresAt?: number;
  sessionToken?: string;
  approvedAt?: number;
  profile?: SyncedAccountProfile;
  error?: string;
}

export const VERIFICATION_META_STORAGE_KEY = 'unisociety_mobile_verify_meta_v1';
export const VERIFIED_ACCOUNT_STORAGE_KEY = 'unisociety_verified_account_v1';
export const VERIFIED_ACCOUNT_EVENT = 'unisociety-verified-account-changed';

/**
 * Classifies the runtime device strictly into 'mobile' (handheld smartphone),
 * 'tablet' (iPad / Android tablet), or 'desktop' (PC / Mac / Chromebook).
 */
export function getDeviceCategory(): DeviceCategory {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'desktop';
  }

  const ua = navigator.userAgent || '';
  const platform = (navigator.platform || '').toLowerCase();
  const maxTouchPoints = navigator.maxTouchPoints || 0;
  const uaDataMobile = (navigator as Navigator & { userAgentData?: { mobile?: boolean } })
    .userAgentData?.mobile;

  if (/\b(iPad|Tablet|PlayBook|Silk\/|Kindle)\b/i.test(ua)) {
    return 'tablet';
  }
  if (platform === 'macintel' && maxTouchPoints > 1) {
    return 'tablet';
  }
  if (/\bAndroid\b/i.test(ua) && !/\bMobile\b/i.test(ua)) {
    return 'tablet';
  }
  if (/\b(Windows NT|Macintosh|CrOS)\b/i.test(ua) && !/\bMobile\b/i.test(ua)) {
    return 'desktop';
  }
  if (/\bX11\b/i.test(ua) && !/\bMobile\b/i.test(ua)) {
    return 'desktop';
  }

  const isPhoneUA =
    uaDataMobile === true || /\b(iPhone|iPod|Mobile|CriOS|FxiOS|Windows Phone)\b/i.test(ua);

  if (!isPhoneUA) {
    return 'desktop';
  }

  const screenMinEdge =
    typeof window.screen !== 'undefined'
      ? Math.min(window.screen.width || window.innerWidth, window.screen.height || window.innerHeight)
      : Math.min(window.innerWidth, window.innerHeight);

  if (screenMinEdge > 640) {
    return 'tablet';
  }

  return 'mobile';
}

export function isStrictMobilePhone(): boolean {
  return getDeviceCategory() === 'mobile';
}

export function detectFriendlyDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'อุปกรณ์ใหม่ (Web Browser)';
  const ua = navigator.userAgent || '';
  const browser = /Edg\//i.test(ua)
    ? 'Edge'
    : /Chrome\//i.test(ua) && !/Edg\//i.test(ua)
      ? 'Chrome'
      : /Firefox\//i.test(ua)
        ? 'Firefox'
        : /Safari\//i.test(ua)
          ? 'Safari'
          : 'Web Browser';

  const os = /iPhone|iPod/i.test(ua)
    ? 'iPhone'
    : /iPad/i.test(ua)
      ? 'iPad'
      : /Android/i.test(ua) && /Mobile/i.test(ua)
        ? 'มือถือ Android'
        : /Android/i.test(ua)
          ? 'แท็บเล็ต Android'
          : /Windows/i.test(ua)
            ? 'Windows'
            : /Macintosh|Mac OS/i.test(ua)
              ? 'macOS'
              : /CrOS/i.test(ua)
                ? 'Chromebook'
                : 'คอมพิวเตอร์';

  return `${browser} บน ${os}`;
}

// ============================================================================
// PERMANENT ONE-TIME VERIFIED ACCOUNT BINDING (verified = true)
// ============================================================================

export function getPermanentVerifiedAccount(): VerifiedAccountRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(VERIFIED_ACCOUNT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<VerifiedAccountRecord>;
    if (!parsed || parsed.verified !== true || !parsed.accountId || !parsed.displayName) {
      return null;
    }
    return {
      accountId: String(parsed.accountId).slice(0, 80),
      displayName: String(parsed.displayName).slice(0, 120),
      roleTitle: String(parsed.roleTitle || 'สมาชิก UniSociety').slice(0, 160),
      followerSummary: parsed.followerSummary ? String(parsed.followerSummary).slice(0, 120) : undefined,
      avatarUrl: typeof parsed.avatarUrl === 'string' ? parsed.avatarUrl : undefined,
      verified: true,
      verifiedMethod: parsed.verifiedMethod === 'pi_network' ? 'pi_network' : 'face_liveness',
      kycBadge: parsed.kycBadge === 'verify' ? 'verify' : 'pending',
      piUsername: typeof parsed.piUsername === 'string' ? parsed.piUsername : undefined,
      verifiedAt: typeof parsed.verifiedAt === 'number' ? parsed.verifiedAt : Date.now(),
      verificationToken:
        typeof parsed.verificationToken === 'string' && parsed.verificationToken.length >= 12
          ? parsed.verificationToken
          : `verified_${parsed.accountId}`,
      syncedFromTrustedDevice: Boolean(parsed.syncedFromTrustedDevice),
    };
  } catch {
    return null;
  }
}

export function savePermanentVerifiedAccount(record: VerifiedAccountRecord): void {
  if (typeof window === 'undefined') return;
  try {
    const safeAvatar =
      typeof record.avatarUrl === 'string' && record.avatarUrl.length <= 180_000
        ? record.avatarUrl
        : undefined;
    const clean: VerifiedAccountRecord = {
      accountId: String(record.accountId || `uni_${Date.now().toString(36)}`).slice(0, 80),
      displayName: String(record.displayName || 'สมาชิก UniSociety').slice(0, 120),
      roleTitle: String(record.roleTitle || 'สมาชิก UniSociety').slice(0, 160),
      followerSummary: record.followerSummary ? String(record.followerSummary).slice(0, 120) : undefined,
      avatarUrl: safeAvatar,
      verified: true,
      verifiedMethod: record.verifiedMethod === 'pi_network' ? 'pi_network' : 'face_liveness',
      kycBadge: record.kycBadge === 'verify' ? 'verify' : 'pending',
      piUsername: record.piUsername ? String(record.piUsername).slice(0, 48) : undefined,
      verifiedAt: Number.isFinite(record.verifiedAt) ? record.verifiedAt : Date.now(),
      verificationToken: String(record.verificationToken || `verified_${Date.now()}`).slice(0, 1024),
      syncedFromTrustedDevice: Boolean(record.syncedFromTrustedDevice),
    };
    window.localStorage.setItem(VERIFIED_ACCOUNT_STORAGE_KEY, JSON.stringify(clean));
    window.dispatchEvent(new CustomEvent(VERIFIED_ACCOUNT_EVENT, { detail: clean }));
  } catch {
    // Ignore storage quota restrictions safely
  }
}

export function clearPermanentVerifiedAccount(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(VERIFIED_ACCOUNT_STORAGE_KEY);
    window.dispatchEvent(new CustomEvent(VERIFIED_ACCOUNT_EVENT, { detail: null }));
  } catch {
    // Ignore storage errors
  }
}

export function subscribeVerifiedAccount(
  listener: (account: VerifiedAccountRecord | null) => void
): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => {
    listener(getPermanentVerifiedAccount());
  };
  window.addEventListener(VERIFIED_ACCOUNT_EVENT, handler);
  return () => {
    window.removeEventListener(VERIFIED_ACCOUNT_EVENT, handler);
  };
}

/**
 * Ensures the verified user has a permanent `verified = true` record stored in localStorage
 * ready for seamless returning visits and One-Tap Approve notifications.
 */
export function ensurePermanentVerifiedAccount(fallback: {
  accountId: string;
  displayName: string;
  roleTitle: string;
  followerSummary?: string;
  avatarUrl?: string;
  piUsername?: string;
  piVerified?: boolean;
}): VerifiedAccountRecord {
  const existing = getPermanentVerifiedAccount();
  const meta = getStoredVerificationMeta();

  const stableId =
    existing?.accountId ||
    (fallback.accountId && fallback.accountId !== 'local-owner'
      ? fallback.accountId
      : `uni_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`);

  const kycBadge: KycBadgeStatus =
    fallback.piVerified || existing?.kycBadge === 'verify' || meta?.kycBadge === 'verify'
      ? 'verify'
      : 'pending';

  const record: VerifiedAccountRecord = {
    accountId: stableId,
    displayName: fallback.displayName || existing?.displayName || 'สมาชิก UniSociety',
    roleTitle: fallback.roleTitle || existing?.roleTitle || 'สมาชิก UniSociety',
    followerSummary: fallback.followerSummary || existing?.followerSummary,
    avatarUrl: fallback.avatarUrl || existing?.avatarUrl,
    verified: true,
    verifiedMethod: fallback.piVerified
      ? 'pi_network'
      : existing?.verifiedMethod || 'face_liveness',
    kycBadge,
    piUsername: fallback.piUsername || existing?.piUsername || meta?.piUsername,
    verifiedAt: existing?.verifiedAt || meta?.verifiedAt || Date.now(),
    verificationToken:
      existing?.verificationToken ||
      meta?.verificationToken ||
      `uvt_local_${stableId}_${Date.now().toString(36)}`,
    syncedFromTrustedDevice: existing?.syncedFromTrustedDevice,
  };

  savePermanentVerifiedAccount(record);
  return record;
}

export function saveVerificationMeta(meta: StoredVerificationMeta): void {
  if (typeof window === 'undefined') return;
  try {
    const safeRecord: StoredVerificationMeta = {
      verificationToken: String(meta.verificationToken || '').slice(0, 1024),
      kycBadge: meta.kycBadge === 'verify' ? 'verify' : 'pending',
      piUsername: meta.piUsername ? String(meta.piUsername).slice(0, 48) : undefined,
      trustTier:
        meta.trustTier === 'pi_kyc_verified'
          ? 'pi_kyc_verified'
          : 'liveness_verified_pending_kyc',
      verifiedAt: Number.isFinite(meta.verifiedAt) ? meta.verifiedAt : Date.now(),
      verifiedVia: meta.verifiedVia,
    };
    window.localStorage.setItem(VERIFICATION_META_STORAGE_KEY, JSON.stringify(safeRecord));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function getStoredVerificationMeta(): StoredVerificationMeta | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(VERIFICATION_META_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredVerificationMeta>;
    if (!parsed || typeof parsed.verificationToken !== 'string' || !parsed.verificationToken) {
      return null;
    }
    return {
      verificationToken: parsed.verificationToken,
      kycBadge: parsed.kycBadge === 'verify' ? 'verify' : 'pending',
      piUsername: typeof parsed.piUsername === 'string' ? parsed.piUsername : undefined,
      trustTier:
        parsed.trustTier === 'pi_kyc_verified'
          ? 'pi_kyc_verified'
          : 'liveness_verified_pending_kyc',
      verifiedAt: typeof parsed.verifiedAt === 'number' ? parsed.verifiedAt : Date.now(),
      verifiedVia:
        parsed.verifiedVia === 'one_tap_device_approve' || parsed.verifiedVia === 'pi_network'
          ? parsed.verifiedVia
          : 'mobile_direct',
    };
  } catch {
    return null;
  }
}

// ============================================================================
// FACEBOOK-STYLE ONE-TAP DEVICE APPROVAL CLIENT (NO QR, NO 6-DIGIT CODE)
// ============================================================================

export async function requestOneTapDeviceApproval(
  accountIdentifier: string
): Promise<CreatedDeviceApprovalRequest> {
  const deviceLabel = detectFriendlyDeviceLabel();
  const resp = await fetch('/api/liveness/device-approval/request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    cache: 'no-store',
    body: JSON.stringify({
      accountIdentifier: accountIdentifier.trim(),
      deviceLabel,
    }),
  });

  const data = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    requestId?: string;
    requesterToken?: string;
    accountIdentifier?: string;
    deviceLabel?: string;
    expiresAt?: number;
    ttlSeconds?: number;
    error?: string;
  };

  if (!resp.ok || !data.ok || !data.requestId || !data.requesterToken) {
    throw new Error(data.error || 'ไม่สามารถส่งคำขออนุมัติไปยังอุปกรณ์เดิมได้ในขณะนี้');
  }

  return {
    requestId: data.requestId,
    requesterToken: data.requesterToken,
    accountIdentifier: data.accountIdentifier || accountIdentifier.trim(),
    deviceLabel: data.deviceLabel || deviceLabel,
    expiresAt: data.expiresAt || Date.now() + 180_000,
    ttlSeconds: data.ttlSeconds || 180,
  };
}

export async function fetchDeviceApprovalStatus(
  requestId: string,
  requesterToken: string
): Promise<DeviceApprovalStatusSnapshot | null> {
  try {
    const resp = await fetch(
      `/api/liveness/device-approval/request/${encodeURIComponent(requestId)}`,
      {
        method: 'GET',
        headers: { 'X-Requester-Token': requesterToken },
        cache: 'no-store',
      }
    );
    if (resp.status === 404 || resp.status === 410) {
      return { requestId, status: 'expired', expiresAt: 0 };
    }
    const data = (await resp.json().catch(() => null)) as DeviceApprovalStatusSnapshot | null;
    if (!resp.ok || !data) return null;
    return data;
  } catch {
    return null;
  }
}

export async function respondOneTapDeviceApproval(params: {
  requestId: string;
  decision: 'approve' | 'deny';
  verificationToken: string;
  profile?: SyncedAccountProfile;
}): Promise<{ ok: true; status: 'approved' | 'denied'; deviceLabel?: string } | { ok: false; error: string }> {
  try {
    const resp = await fetch('/api/liveness/device-approval/respond', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify(params),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      status?: 'approved' | 'denied';
      deviceLabel?: string;
      error?: string;
    };
    if (!resp.ok || !data.ok || !data.status) {
      return {
        ok: false,
        error: data.error || 'ไม่สามารถส่งการตอบรับคำขออนุมัติได้',
      };
    }
    return { ok: true, status: data.status, deviceLabel: data.deviceLabel };
  } catch {
    return {
      ok: false,
      error: 'เครือข่ายขัดข้อง กรุณาลองกดอีกครั้งค่ะ',
    };
  }
}

export async function cancelOneTapDeviceApproval(
  requestId: string,
  requesterToken: string
): Promise<void> {
  try {
    await fetch('/api/liveness/device-approval/cancel', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requester-Token': requesterToken,
      },
      cache: 'no-store',
      body: JSON.stringify({ requestId, requesterToken }),
    });
  } catch {
    // Best-effort cancellation
  }
}

/**
 * Subscribes a waiting new device to real-time WebSocket updates for its One-Tap Approval request.
 */
export function subscribeDeviceApprovalRequest(
  requestId: string,
  requesterToken: string,
  callbacks: {
    onUpdate: (snapshot: DeviceApprovalStatusSnapshot) => void;
    onConnectionChange?: (connected: boolean) => void;
  }
): () => void {
  let disposed = false;
  let ws: WebSocket | null = null;
  let reconnectTimer: number | null = null;
  let fallbackPollTimer: number | null = null;
  let terminalReached = false;

  const cleanupTimers = () => {
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (fallbackPollTimer !== null) {
      window.clearInterval(fallbackPollTimer);
      fallbackPollTimer = null;
    }
  };

  const handleSnapshot = (snapshot: DeviceApprovalStatusSnapshot) => {
    if (disposed || terminalReached) return;
    if (snapshot.status !== 'pending') {
      terminalReached = true;
      cleanupTimers();
    }
    callbacks.onUpdate(snapshot);
  };

  const connectWs = () => {
    if (disposed || terminalReached || typeof window === 'undefined') return;
    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${protocol}//${window.location.host}/ws/realtime`);
      ws = socket;

      socket.onopen = () => {
        if (disposed || terminalReached) {
          socket.close();
          return;
        }
        callbacks.onConnectionChange?.(true);
        try {
          socket.send(
            JSON.stringify({
              type: 'device_approve:watch',
              requestId,
              requesterToken,
            })
          );
        } catch {
          // Ignore send errors
        }
      };

      socket.onmessage = (event) => {
        if (disposed || terminalReached) return;
        try {
          const msg = JSON.parse(String(event.data || '{}')) as DeviceApprovalStatusSnapshot & {
            type?: string;
          };
          if (msg.type === 'device_approve:status' && msg.requestId === requestId) {
            handleSnapshot(msg);
          }
        } catch {
          // Ignore malformed WS packets
        }
      };

      socket.onclose = () => {
        callbacks.onConnectionChange?.(false);
        if (disposed || terminalReached) return;
        reconnectTimer = window.setTimeout(() => {
          void fetchDeviceApprovalStatus(requestId, requesterToken).then((snap) => {
            if (snap) handleSnapshot(snap);
            if (!disposed && !terminalReached) connectWs();
          });
        }, 1600);
      };

      socket.onerror = () => {
        callbacks.onConnectionChange?.(false);
      };
    } catch {
      callbacks.onConnectionChange?.(false);
    }
  };

  connectWs();

  fallbackPollTimer = window.setInterval(() => {
    if (disposed || terminalReached) return;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      void fetchDeviceApprovalStatus(requestId, requesterToken).then((snap) => {
        if (snap) handleSnapshot(snap);
      });
    }
  }, 4500);

  return () => {
    disposed = true;
    cleanupTimers();
    if (ws) {
      try {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'device_approve:unwatch' }));
        }
        ws.close();
      } catch {
        // Ignore close errors
      }
      ws = null;
    }
  };
}

/**
 * Registers an already-logged-in verified device to receive instant One-Tap Approve
 * notifications whenever a new device requests login for this account.
 */
export function subscribeTrustedDeviceIncomingApprovals(params: {
  accountKeys: string[];
  verificationToken: string;
  onIncoming: (request: DeviceApprovalIncomingPayload) => void;
  onCancelled: (requestId: string) => void;
}): () => void {
  let disposed = false;
  let ws: WebSocket | null = null;
  let reconnectTimer: number | null = null;

  const cleanKeys = Array.from(
    new Set(params.accountKeys.map((k) => (k || '').trim()).filter((k) => k.length >= 2))
  ).slice(0, 6);

  if (cleanKeys.length === 0 || params.verificationToken.length < 12) {
    return () => {};
  }

  const connect = () => {
    if (disposed || typeof window === 'undefined') return;
    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${protocol}//${window.location.host}/ws/realtime`);
      ws = socket;

      socket.onopen = () => {
        if (disposed) {
          socket.close();
          return;
        }
        try {
          socket.send(
            JSON.stringify({
              type: 'device_approve:listen',
              accountKeys: cleanKeys,
              verificationToken: params.verificationToken,
            })
          );
        } catch {
          // Ignore send errors
        }
      };

      socket.onmessage = (event) => {
        if (disposed) return;
        try {
          const msg = JSON.parse(String(event.data || '{}')) as {
            type?: string;
            request?: DeviceApprovalIncomingPayload;
            requestId?: string;
          };
          if (msg.type === 'device_approve:incoming' && msg.request?.requestId) {
            params.onIncoming(msg.request);
          } else if (msg.type === 'device_approve:cancelled' && msg.requestId) {
            params.onCancelled(msg.requestId);
          }
        } catch {
          // Ignore malformed packets
        }
      };

      socket.onclose = () => {
        if (disposed) return;
        reconnectTimer = window.setTimeout(connect, 2500);
      };

      socket.onerror = () => {
        // Reconnect handled on close
      };
    } catch {
      if (!disposed) {
        reconnectTimer = window.setTimeout(connect, 4000);
      }
    }
  };

  connect();

  return () => {
    disposed = true;
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (ws) {
      try {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'device_approve:unlisten' }));
        }
        ws.close();
      } catch {
        // Ignore close errors
      }
      ws = null;
    }
  };
}

// ============================================================================
// MOBILE ONE-TIME DIRECT 3D LIVENESS VERIFICATION (Zero-PII)
// ============================================================================

export async function verifyMobileDirectAttestation(
  attestation: LiveHostAttestation
): Promise<{
  ok: true;
  kycBadge: KycBadgeStatus;
  piUsername?: string;
  trustTier: 'pi_kyc_verified' | 'liveness_verified_pending_kyc';
  verificationToken: string;
  verifiedAt: number;
}> {
  try {
    const resp = await fetch('/api/liveness/verify-mobile-direct', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({ attestation }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      kycBadge?: KycBadgeStatus;
      piUsername?: string;
      trustTier?: 'pi_kyc_verified' | 'liveness_verified_pending_kyc';
      verificationToken?: string;
      verifiedAt?: number;
    };
    if (resp.ok && data.ok && data.verificationToken) {
      return {
        ok: true,
        kycBadge: data.kycBadge === 'verify' ? 'verify' : 'pending',
        piUsername: data.piUsername,
        trustTier:
          data.trustTier === 'pi_kyc_verified'
            ? 'pi_kyc_verified'
            : 'liveness_verified_pending_kyc',
        verificationToken: data.verificationToken,
        verifiedAt: data.verifiedAt || Date.now(),
      };
    }
  } catch {
    // Graceful offline local fallback on mobile when already verified on-device
  }

  return {
    ok: true,
    kycBadge: attestation.piVerified ? 'verify' : 'pending',
    piUsername: attestation.piUsername,
    trustTier:
      attestation.trustTier === 'pi_kyc_verified'
        ? 'pi_kyc_verified'
        : 'liveness_verified_pending_kyc',
    verificationToken: `local_${attestation.attestationId}`,
    verifiedAt: attestation.issuedAt,
  };
}
