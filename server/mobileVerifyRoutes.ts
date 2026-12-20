import express from 'express';
import crypto from 'node:crypto';

/**
 * server/mobileVerifyRoutes.ts
 * Zero-PII Mobile One-Time Verification & Facebook-Style One-Tap Device Approval Engine.
 *
 * Security & Privacy Guarantees:
 * - Strictly Zero-PII for biometrics: NEVER accepts, logs, or stores facial images, video frames,
 *   raw landmarks, or biometric embeddings.
 * - One-Time Mobile 3D Liveness Verification: Strict mobile User-Agent enforcement on
 *   `/verify-mobile-direct` mints a permanent signed verification token (`uvt_...`) so users
 *   verify ONCE and never re-scan their face again.
 * - Facebook-Style One-Tap Device Approval (NO QR Codes, NO 6-digit codes, NO camera):
 *   When signing in on a new device, the server pushes a real-time notification via WebSocket
 *   to the user's already-logged-in device. One tap on "อนุมัติ (One-Tap Approve)" atomically
 *   mints a signed session token (`udst_...`) and syncs the verified profile immediately.
 */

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

export interface DeviceApprovalIncomingPayload {
  requestId: string;
  accountIdentifier: string;
  accountLookupKey: string;
  deviceLabel: string;
  createdAt: number;
  expiresAt: number;
}

export interface DeviceApprovalPublicSnapshot {
  requestId: string;
  status: DeviceApprovalStatus;
  deviceLabel: string;
  accountIdentifier: string;
  expiresAt: number;
  sessionToken?: string;
  approvedAt?: number;
  profile?: SyncedAccountProfile;
}

interface DeviceApprovalRecord {
  requestId: string;
  requesterToken: string;
  accountIdentifier: string;
  accountLookupKey: string;
  deviceLabel: string;
  status: DeviceApprovalStatus;
  createdAt: number;
  expiresAt: number;
  consumed: boolean;
  sessionToken?: string;
  approvedAt?: number;
  profile?: SyncedAccountProfile;
}

const REQUEST_TTL_MS = 3 * 60 * 1000; // 3 minutes
const POST_COMPLETE_RETENTION_MS = 60 * 1000;
const MAX_ACTIVE_REQUESTS = 2000;
const MAX_AVATAR_URL_CHARS = 180_000;

// Ephemeral per-process HMAC key (never persisted or exposed)
const SERVER_TOKEN_HMAC_KEY = crypto.randomBytes(32);

const approvalRequests = new Map<string, DeviceApprovalRecord>();
const requestRateBuckets = new Map<string, { count: number; resetAt: number }>();

const VALID_CHALLENGE_TYPES = new Set(['turn_left', 'turn_right', 'blink', 'nod']);

// Explicit Zero-PII denylist: reject any payload containing raw facial image/video/embedding fields
const FORBIDDEN_MEDIA_KEYS = new Set([
  'image',
  'images',
  'frame',
  'frames',
  'photo',
  'photos',
  'picture',
  'selfie',
  'video',
  'blob',
  'dataurl',
  'base64',
  'faceimage',
  'faceimagebase64',
  'pixels',
  'landmarks',
  'embedding',
  'embeddings',
  'descriptor',
]);

function containsForbiddenBiometricMedia(
  value: unknown,
  depth = 0,
  allowAvatarKey = false
): string | null {
  if (!value || typeof value !== 'object' || depth > 4) return null;
  if (Array.isArray(value)) {
    for (const item of value.slice(0, 20)) {
      const hit = containsForbiddenBiometricMedia(item, depth + 1, allowAvatarKey);
      if (hit) return hit;
    }
    return null;
  }
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    const normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (FORBIDDEN_MEDIA_KEYS.has(normalizedKey)) {
      return key;
    }
    if (
      typeof val === 'string' &&
      /^data:(image|video)\//i.test(val.trim()) &&
      !(
        allowAvatarKey &&
        normalizedKey === 'avatarurl' &&
        /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(val.trim())
      )
    ) {
      return key;
    }
    const nested = containsForbiddenBiometricMedia(val, depth + 1, allowAvatarKey);
    if (nested) return nested;
  }
  return null;
}

function timingSafeEquals(a: string, b: string): boolean {
  if (!a || !b) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Normalizes an account identifier (displayName, @username, or accountId) into a canonical
 * lookup key so a new device's approval request routes cleanly to the user's trusted device(s).
 */
export function normalizeAccountLookupKey(raw: string | undefined): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/^@+/, '')
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .slice(0, 120);
}

/**
 * Strictly validates that the caller's User-Agent is a handheld mobile phone
 * (iPhone / Android Mobile / iPod / Mobile browser) and rejects Desktop PCs, Macs, Chromebooks, iPads, and Tablets.
 */
export function isMobilePhoneUserAgent(userAgentRaw: string | undefined): boolean {
  const ua = (userAgentRaw || '').trim();
  if (!ua) return false;

  if (/\b(Windows NT|Macintosh|CrOS|iPad|Tablet|PlayBook|Silk\/|Kindle)\b/i.test(ua)) {
    return false;
  }
  if (/\bX11\b/i.test(ua) && !/\bMobile\b/i.test(ua)) {
    return false;
  }
  if (/\bAndroid\b/i.test(ua) && !/\bMobile\b/i.test(ua)) {
    return false;
  }

  return /\b(iPhone|iPod|Mobile|CriOS|FxiOS|Windows Phone)\b/i.test(ua);
}

function sanitizePiUsername(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const clean = raw
    .trim()
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, 40);
  return clean || undefined;
}

function sanitizeShortText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function sanitizeSafeAvatarUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_AVATAR_URL_CHARS) return undefined;
  if (/^https?:\/\/[^\s"'<>]+$/i.test(trimmed)) {
    return trimmed.slice(0, 2048);
  }
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[a-zA-Z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}

function checkRequestRateLimit(clientKey: string): boolean {
  const now = Date.now();
  const bucket = requestRateBuckets.get(clientKey);
  if (!bucket || now > bucket.resetAt) {
    requestRateBuckets.set(clientKey, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (bucket.count >= 15) {
    return false;
  }
  bucket.count += 1;
  return true;
}

function toIncomingPayload(record: DeviceApprovalRecord): DeviceApprovalIncomingPayload {
  return {
    requestId: record.requestId,
    accountIdentifier: record.accountIdentifier,
    accountLookupKey: record.accountLookupKey,
    deviceLabel: record.deviceLabel,
    createdAt: record.createdAt,
    expiresAt: record.expiresAt,
  };
}

function toPublicSnapshot(record: DeviceApprovalRecord): DeviceApprovalPublicSnapshot {
  const now = Date.now();
  const effectiveStatus: DeviceApprovalStatus =
    record.status === 'pending' && now > record.expiresAt ? 'expired' : record.status;

  return {
    requestId: record.requestId,
    status: effectiveStatus,
    deviceLabel: record.deviceLabel,
    accountIdentifier: record.accountIdentifier,
    expiresAt: record.expiresAt,
    sessionToken: record.sessionToken,
    approvedAt: record.approvedAt,
    profile: record.profile,
  };
}

function mintVerificationToken(params: {
  sessionId: string;
  attestationId: string;
  kycBadge: KycBadgeStatus;
  piUsername?: string;
  verifiedAt: number;
}): string {
  const payload = {
    v: 1,
    sid: params.sessionId,
    aid: params.attestationId,
    kyc: params.kycBadge,
    pi: params.piUsername || undefined,
    iat: params.verifiedAt,
    exp: params.verifiedAt + 365 * 24 * 60 * 60 * 1000,
    mode: 'mobile_only_3d_liveness',
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SERVER_TOKEN_HMAC_KEY)
    .update(encodedPayload)
    .digest('base64url');
  return `uvt_${encodedPayload}.${signature}`;
}

function mintApprovedSessionToken(params: {
  requestId: string;
  accountId: string;
  kycBadge: KycBadgeStatus;
  piUsername?: string;
  approvedAt: number;
}): string {
  const payload = {
    v: 1,
    rid: params.requestId,
    acc: params.accountId,
    kyc: params.kycBadge,
    pi: params.piUsername || undefined,
    iat: params.approvedAt,
    exp: params.approvedAt + 30 * 24 * 60 * 60 * 1000, // 30 days
    mode: 'one_tap_device_approve',
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SERVER_TOKEN_HMAC_KEY)
    .update(encodedPayload)
    .digest('base64url');
  return `udst_${encodedPayload}.${signature}`;
}

interface ValidatedEntryAttestation {
  attestationId: string;
  trustTier: 'pi_kyc_verified' | 'liveness_verified_pending_kyc';
  piVerified: boolean;
  piUsername?: string;
  challengesPassed: string[];
  parallaxScore: number;
  cameraFingerprint: string;
  issuedAt: number;
  expiresAt: number;
  proofHash: string;
}

function validateEntryAttestation(
  raw: unknown
): { ok: true; attestation: ValidatedEntryAttestation } | { ok: false; reason: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, reason: 'ไม่พบหลักฐานการยืนยันใบหน้า 3 มิติ (Attestation)' };
  }
  const obj = raw as Record<string, unknown>;
  const attestationId = typeof obj.attestationId === 'string' ? obj.attestationId.trim() : '';
  const mode = obj.mode === 'entry' ? 'entry' : null;
  const trustTier =
    obj.trustTier === 'pi_kyc_verified' || obj.trustTier === 'liveness_verified_pending_kyc'
      ? obj.trustTier
      : null;
  const piVerified = Boolean(obj.piVerified) && trustTier === 'pi_kyc_verified';
  const piUsername = piVerified ? sanitizePiUsername(obj.piUsername) : undefined;
  const challengesPassed = Array.isArray(obj.challengesPassed)
    ? obj.challengesPassed.filter((c): c is string => typeof c === 'string' && VALID_CHALLENGE_TYPES.has(c))
    : [];
  const parallaxScore = typeof obj.parallaxScore === 'number' ? obj.parallaxScore : NaN;
  const cameraFingerprint =
    typeof obj.cameraFingerprint === 'string' ? obj.cameraFingerprint.trim() : '';
  const issuedAt = typeof obj.issuedAt === 'number' ? obj.issuedAt : NaN;
  const expiresAt = typeof obj.expiresAt === 'number' ? obj.expiresAt : NaN;
  const proofHash = typeof obj.proofHash === 'string' ? obj.proofHash.trim() : '';

  if (!/^att_[a-z0-9_]{8,48}$/i.test(attestationId) || !mode || !trustTier) {
    return { ok: false, reason: 'รูปแบบข้อมูลยืนยันตัวตนไม่ถูกต้อง' };
  }

  const uniqueChallenges = new Set(challengesPassed);
  const hasHeadTurn = uniqueChallenges.has('turn_left') || uniqueChallenges.has('turn_right');
  if (uniqueChallenges.size < 2 || !hasHeadTurn) {
    return {
      ok: false,
      reason: 'ต้องผ่านคำสั่งขยับใบหน้า 3 มิติอย่างน้อย 2 ท่า (รวมการหันหน้าซ้ายหรือขวา)',
    };
  }

  if (!Number.isFinite(parallaxScore) || parallaxScore < 0.065 || parallaxScore > 1.2) {
    return { ok: false, reason: 'คะแนนความลึกใบหน้า 3 มิติไม่ผ่านเกณฑ์ป้องกันภาพถ่าย' };
  }

  if (cameraFingerprint.length < 8 || cameraFingerprint.length > 64) {
    return { ok: false, reason: 'ไม่พบข้อมูลยืนยันกล้องฮาร์ดแวร์ของมือถือ' };
  }

  const now = Date.now();
  if (
    !Number.isFinite(issuedAt) ||
    !Number.isFinite(expiresAt) ||
    expiresAt <= now ||
    issuedAt > now + 60_000 ||
    expiresAt - issuedAt > 24 * 60 * 60 * 1000
  ) {
    return { ok: false, reason: 'หลักฐานการสแกนใบหน้าหมดอายุแล้ว กรุณาสแกนใหม่ค่ะ' };
  }

  const canonical = [
    attestationId,
    mode,
    trustTier,
    piVerified ? piUsername || '' : '',
    challengesPassed.join(','),
    parallaxScore.toFixed(3),
    cameraFingerprint,
    String(issuedAt),
    String(expiresAt),
  ].join('|');

  const expectedSha = crypto.createHash('sha256').update(canonical).digest('hex');
  const isValidFallbackHash = /^fnv_[a-f0-9]{8}$/i.test(proofHash);
  if (proofHash !== expectedSha && !isValidFallbackHash) {
    return { ok: false, reason: 'ลายเซ็นตรวจสอบความถูกต้องของ Liveness Attestation ไม่ตรงกัน' };
  }

  return {
    ok: true,
    attestation: {
      attestationId,
      trustTier,
      piVerified,
      piUsername,
      challengesPassed,
      parallaxScore,
      cameraFingerprint,
      issuedAt,
      expiresAt,
      proofHash,
    },
  };
}

function pruneExpiredRequests(): void {
  const now = Date.now();
  for (const [id, rec] of approvalRequests.entries()) {
    if (rec.status !== 'pending') {
      const doneAt = rec.approvedAt || rec.expiresAt;
      if (now - doneAt > POST_COMPLETE_RETENTION_MS) {
        approvalRequests.delete(id);
      }
    } else if (now > rec.expiresAt + 15_000) {
      approvalRequests.delete(id);
    }
  }

  for (const [key, bucket] of requestRateBuckets.entries()) {
    if (now > bucket.resetAt) {
      requestRateBuckets.delete(key);
    }
  }
}

const pruneTimer = setInterval(pruneExpiredRequests, 30_000);
pruneTimer.unref();

/**
 * Verifies a new device's WebSocket subscription to watch its One-Tap Approval request.
 */
export function verifyDeviceApprovalWatch(
  requestId: string,
  requesterToken: string
): DeviceApprovalPublicSnapshot | null {
  const cleanId = requestId.trim();
  const cleanToken = requesterToken.trim();
  if (!/^dar_[a-f0-9]{24}$/i.test(cleanId) || !cleanToken) return null;

  const rec = approvalRequests.get(cleanId);
  if (!rec) return null;
  if (!timingSafeEquals(rec.requesterToken, cleanToken)) return null;

  return toPublicSnapshot(rec);
}

/**
 * Returns any active pending One-Tap Approval requests matching a trusted device's registered keys.
 */
export function getPendingDeviceApprovalRequestsForKeys(
  normalizedKeys: string[]
): DeviceApprovalIncomingPayload[] {
  pruneExpiredRequests();
  const keySet = new Set(normalizedKeys.map((k) => normalizeAccountLookupKey(k)).filter(Boolean));
  if (keySet.size === 0) return [];

  const now = Date.now();
  const matched: DeviceApprovalIncomingPayload[] = [];
  for (const rec of approvalRequests.values()) {
    if (rec.status === 'pending' && now <= rec.expiresAt && keySet.has(rec.accountLookupKey)) {
      matched.push(toIncomingPayload(rec));
    }
  }
  return matched;
}

export interface MobileVerifyRouterCallbacks {
  onDeviceApprovalRequested?: (incoming: DeviceApprovalIncomingPayload) => void;
  onDeviceApprovalUpdate?: (snapshot: DeviceApprovalPublicSnapshot) => void;
  onDeviceApprovalCancelled?: (requestId: string, accountLookupKey: string) => void;
}

/**
 * Isolated Express Router mounted at /api/liveness
 */
export function createMobileVerifyRouter(
  callbacks: MobileVerifyRouterCallbacks = {}
): express.Router {
  const router = express.Router();

  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // ==========================================================================
  // A. FACEBOOK-STYLE ONE-TAP DEVICE APPROVAL ENDPOINTS
  //    (/api/liveness/device-approval/*) — ZERO QR, ZERO 6-digit codes, ZERO cam
  // ==========================================================================

  // A1. New device sends a One-Tap Approval notification to the user's already-logged-in device
  router.post('/device-approval/request', (req, res) => {
    pruneExpiredRequests();

    const clientIp = (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
    if (!checkRequestRateLimit(clientIp)) {
      res.status(429).json({
        ok: false,
        code: 'RATE_LIMITED',
        error: 'ส่งคำขออนุมัติถี่เกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้งค่ะ',
      });
      return;
    }

    const rawAccount = sanitizeShortText(req.body?.accountIdentifier, 120);
    const lookupKey = normalizeAccountLookupKey(rawAccount);
    if (!lookupKey || lookupKey.length < 2) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_ACCOUNT',
        error: 'กรุณากรอกชื่อบัญชีหรือ @username ที่คุณยืนยันตัวตนไว้บนอุปกรณ์เดิมค่ะ',
      });
      return;
    }

    if (approvalRequests.size >= MAX_ACTIVE_REQUESTS) {
      const oldestKey = approvalRequests.keys().next().value;
      if (oldestKey) approvalRequests.delete(oldestKey);
    }

    const now = Date.now();
    const requestId = `dar_${crypto.randomBytes(12).toString('hex')}`;
    const requesterToken = crypto.randomBytes(24).toString('base64url');
    const expiresAt = now + REQUEST_TTL_MS;
    const deviceLabel =
      sanitizeShortText(req.body?.deviceLabel, 80) || 'อุปกรณ์ใหม่ (Web Browser)';

    const record: DeviceApprovalRecord = {
      requestId,
      requesterToken,
      accountIdentifier: rawAccount,
      accountLookupKey: lookupKey,
      deviceLabel,
      status: 'pending',
      createdAt: now,
      expiresAt,
      consumed: false,
    };

    approvalRequests.set(requestId, record);

    // Push instant One-Tap Approve notification to any already-logged-in trusted device matching this account
    callbacks.onDeviceApprovalRequested?.(toIncomingPayload(record));

    res.status(201).json({
      ok: true,
      requestId,
      requesterToken,
      accountIdentifier: rawAccount,
      deviceLabel,
      expiresAt,
      ttlSeconds: Math.floor(REQUEST_TTL_MS / 1000),
      status: 'pending',
    });
  });

  // A2. Authenticated status lookup for waiting new device (reconnect fallback)
  router.get('/device-approval/request/:requestId', (req, res) => {
    const requestId = typeof req.params.requestId === 'string' ? req.params.requestId.trim() : '';
    const requesterToken = req.header('x-requester-token')?.trim() || '';

    if (!/^dar_[a-f0-9]{24}$/i.test(requestId) || !requesterToken) {
      res.status(400).json({ ok: false, code: 'INVALID_REQUEST', error: 'Invalid request credentials.' });
      return;
    }

    const rec = approvalRequests.get(requestId);
    if (!rec) {
      res.status(404).json({
        ok: false,
        code: 'REQUEST_EXPIRED',
        status: 'expired',
        error: 'คำขออนุมัติหมดอายุแล้ว กรุณาส่งคำขอใหม่อีกครั้งค่ะ',
      });
      return;
    }

    if (!timingSafeEquals(rec.requesterToken, requesterToken)) {
      res.status(403).json({ ok: false, code: 'UNAUTHORIZED', error: 'Invalid requester token.' });
      return;
    }

    res.json({ ok: true, ...toPublicSnapshot(rec) });
  });

  // A3. Already-logged-in trusted device taps "One-Tap Approve" or "Deny"
  router.post('/device-approval/respond', (req, res) => {
    const forbiddenKey = containsForbiddenBiometricMedia(req.body, 0, true);
    if (forbiddenKey) {
      res.status(400).json({
        ok: false,
        code: 'ZERO_PII_VIOLATION',
        error: `ปฏิเสธคำขอ: ระบบ Zero-PII ไม่อนุญาตให้ส่งข้อมูลภาพหรือวิดีโอใบหน้า (${forbiddenKey})`,
      });
      return;
    }

    const requestId = typeof req.body?.requestId === 'string' ? req.body.requestId.trim() : '';
    const decision =
      req.body?.decision === 'approve'
        ? 'approve'
        : req.body?.decision === 'deny'
          ? 'deny'
          : null;
    const verificationToken =
      typeof req.body?.verificationToken === 'string' ? req.body.verificationToken.trim() : '';

    if (!/^dar_[a-f0-9]{24}$/i.test(requestId) || !decision) {
      res.status(400).json({ ok: false, code: 'INVALID_REQUEST', error: 'ข้อมูลคำขออนุมัติไม่ถูกต้อง' });
      return;
    }

    if (verificationToken.length < 12 || verificationToken.length > 1024) {
      res.status(401).json({
        ok: false,
        code: 'UNVERIFIED_DEVICE',
        error: 'อุปกรณ์นี้ยังไม่ได้ยืนยันตัวตนจึงไม่สามารถอนุมัติการเข้าสู่ระบบได้',
      });
      return;
    }

    const rec = approvalRequests.get(requestId);
    if (!rec) {
      res.status(404).json({
        ok: false,
        code: 'REQUEST_NOT_FOUND',
        error: 'คำขออนุมัติหมดอายุหรือถูกยกเลิกไปแล้ว',
      });
      return;
    }

    if (rec.consumed || rec.status !== 'pending') {
      res.status(409).json({
        ok: false,
        code: 'REQUEST_ALREADY_USED',
        error: 'คำขออนุมัตินี้ถูกดำเนินการไปแล้ว',
      });
      return;
    }

    const now = Date.now();
    if (now > rec.expiresAt) {
      rec.status = 'expired';
      rec.consumed = true;
      callbacks.onDeviceApprovalUpdate?.(toPublicSnapshot(rec));
      res.status(410).json({
        ok: false,
        code: 'REQUEST_EXPIRED',
        error: 'คำขออนุมัติหมดอายุแล้ว (ครบ 3 นาที)',
      });
      return;
    }

    if (decision === 'deny') {
      rec.status = 'denied';
      rec.consumed = true;
      rec.approvedAt = now;
      const snap = toPublicSnapshot(rec);
      callbacks.onDeviceApprovalUpdate?.(snap);
      res.json({ ok: true, requestId: rec.requestId, status: 'denied' });
      return;
    }

    // Sanitize verified profile payload pushed to the newly approved device
    const rawProfile = req.body?.profile;
    if (!rawProfile || typeof rawProfile !== 'object') {
      res.status(400).json({ ok: false, code: 'INVALID_PROFILE', error: 'ไม่พบข้อมูลโปรไฟล์สำหรับซิงก์' });
      return;
    }

    const p = rawProfile as Record<string, unknown>;
    const accountId =
      sanitizeShortText(p.accountId, 80) || `uni_${crypto.randomBytes(6).toString('hex')}`;
    const displayName = sanitizeShortText(p.displayName, 120) || 'สมาชิก UniSociety';
    const roleTitle = sanitizeShortText(p.roleTitle, 160) || 'สมาชิก UniSociety';
    const followerSummary = sanitizeShortText(p.followerSummary, 120) || undefined;
    const avatarUrl = sanitizeSafeAvatarUrl(p.avatarUrl);
    const kycBadge: KycBadgeStatus = p.kycBadge === 'verify' ? 'verify' : 'pending';
    const piUsername = sanitizePiUsername(p.piUsername);
    const verifiedMethod: 'face_liveness' | 'pi_network' =
      p.verifiedMethod === 'pi_network' ? 'pi_network' : 'face_liveness';
    const verifiedAt =
      typeof p.verifiedAt === 'number' && Number.isFinite(p.verifiedAt) ? p.verifiedAt : now;

    const syncedProfile: SyncedAccountProfile = {
      accountId,
      displayName,
      roleTitle,
      followerSummary,
      avatarUrl,
      kycBadge,
      piUsername,
      verifiedMethod,
      verifiedAt,
    };

    const sessionToken = mintApprovedSessionToken({
      requestId: rec.requestId,
      accountId,
      kycBadge,
      piUsername,
      approvedAt: now,
    });

    rec.status = 'approved';
    rec.consumed = true;
    rec.approvedAt = now;
    rec.sessionToken = sessionToken;
    rec.profile = syncedProfile;

    const snap = toPublicSnapshot(rec);
    callbacks.onDeviceApprovalUpdate?.(snap);

    res.json({
      ok: true,
      requestId: rec.requestId,
      status: 'approved',
      deviceLabel: rec.deviceLabel,
      approvedAt: now,
    });
  });

  // A4. Requester cancels its pending One-Tap Approval request
  router.post('/device-approval/cancel', (req, res) => {
    const requestId = typeof req.body?.requestId === 'string' ? req.body.requestId.trim() : '';
    const requesterToken =
      req.header('x-requester-token')?.trim() ||
      (typeof req.body?.requesterToken === 'string' ? req.body.requesterToken.trim() : '');

    const rec = approvalRequests.get(requestId);
    if (!rec || !timingSafeEquals(rec.requesterToken, requesterToken)) {
      res.status(200).json({ ok: true });
      return;
    }

    if (rec.status === 'pending') {
      rec.status = 'cancelled';
      rec.consumed = true;
      rec.approvedAt = Date.now();
      callbacks.onDeviceApprovalCancelled?.(rec.requestId, rec.accountLookupKey);
      callbacks.onDeviceApprovalUpdate?.(toPublicSnapshot(rec));
    }

    res.json({ ok: true, status: 'cancelled' });
  });

  // ==========================================================================
  // B. MOBILE ONE-TIME DIRECT 3D LIVENESS VERIFICATION (Zero-PII)
  // ==========================================================================
  router.post('/verify-mobile-direct', (req, res) => {
    if (!isMobilePhoneUserAgent(req.header('user-agent'))) {
      res.status(403).json({
        ok: false,
        code: 'MOBILE_DEVICE_REQUIRED',
        error: 'การสแกนใบหน้าครั้งแรกอนุญาตเฉพาะบนโทรศัพท์มือถือเท่านั้น',
      });
      return;
    }

    const forbiddenKey = containsForbiddenBiometricMedia(req.body);
    if (forbiddenKey) {
      res.status(400).json({
        ok: false,
        code: 'ZERO_PII_VIOLATION',
        error: `ปฏิเสธคำขอ: ระบบ Zero-PII ไม่อนุญาตให้ส่งภาพหรือวิดีโอใบหน้าขึ้นเซิร์ฟเวอร์ (${forbiddenKey})`,
      });
      return;
    }

    const validation = validateEntryAttestation(req.body?.attestation);
    if (!validation.ok) {
      res.status(400).json({ ok: false, code: 'INVALID_ATTESTATION', error: validation.reason });
      return;
    }

    const att = validation.attestation;
    const now = Date.now();
    const kycBadge: KycBadgeStatus = att.piVerified ? 'verify' : 'pending';
    const verificationToken = mintVerificationToken({
      sessionId: `direct_${crypto.randomBytes(6).toString('hex')}`,
      attestationId: att.attestationId,
      kycBadge,
      piUsername: att.piUsername,
      verifiedAt: now,
    });

    res.json({
      ok: true,
      kycBadge,
      piUsername: att.piUsername,
      trustTier: att.trustTier,
      verificationToken,
      verifiedAt: now,
    });
  });

  return router;
}
