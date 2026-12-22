/**
 * piIntegration.ts
 * Pi Network SDK v2.0 & Zero-Custody Peer-to-Peer Integration for UniSociety.
 *
 * Security & Resilience Design:
 * - Zero-Custody: No private keys, wallet passphrases, or server API keys in client code.
 * - Access tokens from Pi.authenticate stay strictly in runtime memory (never persisted to localStorage).
 * - Only non-sensitive display metadata (uid, sanitized username, verification state) is cached locally.
 * - Safe automatic fallback outside Pi Browser so standard browsers & preview environments never crash.
 */

export const PI_IDENTITY_STORAGE_KEY = 'unisociety_pi_identity_v1';

export const PI_API_ENDPOINTS = {
  status: '/api/pi/status',
  verify: '/api/pi/verify',
  approvePayment: '/api/pi/payments/approve',
  completePayment: '/api/pi/payments/complete',
} as const;

export type PiAuthScope = 'username' | 'payments' | 'wallet_address';

export interface PiPaymentDTO {
  identifier: string;
  user_uid?: string;
  amount: number;
  memo: string;
  metadata: Record<string, unknown>;
  from_address?: string;
  to_address?: string;
  direction?: 'user_to_app' | 'app_to_user';
  created_at?: string;
  network?: string;
  status?: {
    developer_approved?: boolean;
    transaction_verified?: boolean;
    developer_completed?: boolean;
    cancelled?: boolean;
    user_cancelled?: boolean;
  };
  transaction?: {
    txid?: string;
    verified?: boolean;
    _link?: string;
  } | null;
}

export interface PiAuthResultRaw {
  accessToken?: string;
  user?: {
    uid?: string;
    username?: string;
  };
}

export interface PiPaymentCallbacks {
  onReadyForServerApproval: (paymentId: string) => void | Promise<void>;
  onReadyForServerCompletion: (paymentId: string, txid: string) => void | Promise<void>;
  onCancel: (paymentId: string) => void;
  onError: (error: Error, payment?: PiPaymentDTO) => void;
}

export interface PiPaymentData {
  amount: number;
  memo: string;
  metadata: Record<string, unknown>;
}

export interface PiSDKGlobal {
  init: (config: { version: '2.0'; sandbox?: boolean }) => void;
  authenticate: (
    scopes: PiAuthScope[],
    onIncompletePaymentFound?: (payment: PiPaymentDTO) => void
  ) => Promise<PiAuthResultRaw>;
  createPayment: (
    paymentData: PiPaymentData,
    callbacks: PiPaymentCallbacks
  ) => Promise<PiPaymentDTO | void>;
}

declare global {
  interface Window {
    Pi?: PiSDKGlobal;
  }
}

export type PiLoginErrorCode =
  | 'NOT_PI_BROWSER'
  | 'SDK_UNAVAILABLE'
  | 'USER_CANCELLED'
  | 'TIMEOUT'
  | 'TOKEN_REJECTED'
  | 'INVALID_PAYLOAD'
  | 'SDK_ERROR';

export interface PiUserSession {
  uid: string;
  username: string;
  /** True strictly when verified by server or explicit verified session; never faked on Static Assets. */
  verified: boolean;
  /** True strictly when verified against server-side /api/pi/verify (api.minepi.com/v2/me). */
  serverVerified?: boolean;
  isFallback: boolean;
  connectedAt: string;
}

export interface PiLoginResponse {
  ok: boolean;
  user: PiUserSession | null;
  incompletePayment: PiPaymentDTO | null;
  errorCode?: PiLoginErrorCode;
  errorMessage?: string;
}

export interface PiPaymentResult {
  ok: boolean;
  mode: 'pi-sdk' | 'fallback-preview';
  paymentId?: string;
  error?: string;
}

const envMeta =
  typeof import.meta !== 'undefined' && (import.meta as { env?: Record<string, string> }).env
    ? (import.meta as { env: Record<string, string> }).env
    : {};

/**
 * Returns default Pi SDK sandbox mode:
 * - Mainnet (`false`) by default in production and builds.
 * - Testnet (`true`) ONLY when `VITE_PI_SANDBOX=true` is explicitly configured.
 */
export function getDefaultPiSandboxMode(): boolean {
  return String(envMeta.VITE_PI_SANDBOX || '').trim().toLowerCase() === 'true';
}

/**
 * True ONLY when a real server API for `/api/pi/*` is configured (never fires 404 fetches on Static Assets).
 */
export function isPiServerApiEnabled(): boolean {
  return (
    String(envMeta.VITE_ENABLE_SERVER_API || '').trim().toLowerCase() === 'true' ||
    Boolean(String(envMeta.VITE_PI_API_BASE_URL || '').trim())
  );
}

function resolvePiApiUrl(path: string): string {
  const base = String(envMeta.VITE_PI_API_BASE_URL || '').trim().replace(/\/+$/, '');
  return base ? `${base}${path}` : path;
}

/**
 * True when session represents a real Pi SDK-authenticated Pioneer (even on Static Assets without backend verify).
 * Use `isServerVerifiedPiSession` strictly before elevating KYC/Verified badges.
 */
export function isAuthenticatedPiSession(session?: PiUserSession | null): session is PiUserSession {
  if (!session || session.isFallback) return false;
  const cleanUser = sanitizePiUsername(session.username);
  const cleanUid = typeof session.uid === 'string' ? session.uid.trim() : '';
  return Boolean(cleanUser && cleanUid && cleanUid !== 'pi-preview-pioneer-001');
}

/**
 * True strictly when the Pi session has been verified server-side.
 */
export function isServerVerifiedPiSession(session?: PiUserSession | null): boolean {
  return Boolean(isAuthenticatedPiSession(session) && session.serverVerified === true && session.verified === true);
}

// Keep Pi access tokens strictly in volatile memory (never written to localStorage/sessionStorage)
let inMemoryPiAccessToken: string | null = null;
let piSdkInitialized = false;
let piSdkSandboxMode = getDefaultPiSandboxMode();

type PiSessionListener = (session: PiUserSession | null) => void;
const sessionListeners = new Set<PiSessionListener>();

const DEFAULT_FALLBACK_USERNAME = 'pioneer_unisociety';

/**
 * Sanitizes a Pi username to safe characters (no leading @, no HTML/control characters).
 */
export function sanitizePiUsername(raw: string | undefined | null): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, 40);
}

/**
 * Detects whether the current runtime is likely inside Pi Browser.
 */
export function isPiBrowserEnvironment(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /PiBrowser|Pi\s?Network/i.test(ua);
}

function notifySessionListeners(session: PiUserSession | null): void {
  sessionListeners.forEach((listener) => {
    try {
      listener(session);
    } catch {
      // Ignore individual subscriber errors cleanly
    }
  });
}

/**
 * Reads cached non-sensitive Pi identity (uid + sanitized username) from localStorage.
 */
export function getStoredPiSession(): PiUserSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PI_IDENTITY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PiUserSession>;
    const cleanUsername = sanitizePiUsername(parsed?.username);
    if (!cleanUsername || typeof parsed?.uid !== 'string' || !parsed.uid.trim()) {
      return null;
    }
    const serverVerified = parsed.serverVerified === true;
    return {
      uid: parsed.uid.trim().slice(0, 80),
      username: cleanUsername,
      verified: Boolean(parsed.verified && serverVerified),
      serverVerified,
      isFallback: Boolean(parsed.isFallback),
      connectedAt:
        typeof parsed.connectedAt === 'string' && parsed.connectedAt
          ? parsed.connectedAt
          : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function persistPiSession(session: PiUserSession): void {
  if (typeof window === 'undefined') return;
  try {
    // Store only public display fields — NEVER store accessToken
    const serverVerified = session.serverVerified === true;
    const safeRecord: PiUserSession = {
      uid: session.uid.trim().slice(0, 80),
      username: sanitizePiUsername(session.username) || DEFAULT_FALLBACK_USERNAME,
      verified: Boolean(session.verified && serverVerified),
      serverVerified,
      isFallback: Boolean(session.isFallback),
      connectedAt: session.connectedAt,
    };
    window.localStorage.setItem(PI_IDENTITY_STORAGE_KEY, JSON.stringify(safeRecord));
  } catch {
    // Ignore storage quota or private-mode restrictions safely
  }
  notifySessionListeners(session);
}

/**
 * Returns the active Pi username (without leading @) if connected, or null.
 */
export function getPiUsername(): string | null {
  return getStoredPiSession()?.username ?? null;
}

/**
 * Returns the volatile in-memory Pi access token (only available in current session, never persisted).
 */
export function getInMemoryPiAccessToken(): string | null {
  return inMemoryPiAccessToken;
}

/**
 * Subscribes to Pi session updates across components (Profile, Hub Export, etc.).
 */
export function subscribePiSession(listener: PiSessionListener): () => void {
  sessionListeners.add(listener);
  return () => {
    sessionListeners.delete(listener);
  };
}

/**
 * Clears Pi identity state from memory and localStorage.
 */
export function clearPiSession(): void {
  inMemoryPiAccessToken = null;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(PI_IDENTITY_STORAGE_KEY);
    } catch {
      // Ignore storage errors safely
    }
  }
  notifySessionListeners(null);
}

/**
 * Waits briefly for `window.Pi` loaded by `https://sdk.minepi.com/pi-sdk.js`.
 */
export async function waitForPiSdk(timeoutMs = 3500): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (window.Pi && typeof window.Pi.init === 'function') return true;
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    await new Promise((resolve) => window.setTimeout(resolve, 120));
    if (window.Pi && typeof window.Pi.init === 'function') return true;
  }
  return Boolean(window.Pi && typeof window.Pi.init === 'function');
}

/**
 * Initializes the official Pi SDK v2.0 safely.
 * Defaults to `getDefaultPiSandboxMode()` (Mainnet unless `VITE_PI_SANDBOX=true`).
 */
export function initPiSDK(sandbox?: boolean): boolean {
  if (typeof window === 'undefined') return false;
  if (!window.Pi || typeof window.Pi.init !== 'function') {
    return false;
  }
  const effectiveSandbox = typeof sandbox === 'boolean' ? sandbox : getDefaultPiSandboxMode();

  if (piSdkInitialized && piSdkSandboxMode === effectiveSandbox) {
    return true;
  }

  try {
    window.Pi.init({ version: '2.0', sandbox: effectiveSandbox });
    piSdkInitialized = true;
    piSdkSandboxMode = effectiveSandbox;
    return true;
  } catch {
    return false;
  }
}

function classifyPiAuthError(err: unknown): { code: PiLoginErrorCode; message: string } {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : err && typeof err === 'object' && 'message' in err
          ? String((err as { message?: unknown }).message ?? '')
          : '';
  // Strip any accidental bearer/token strings from error message before displaying
  const sanitized = raw
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, '[redacted]')
    .replace(/accessToken["']?\s*[:=]\s*["']?[A-Za-z0-9._-]+/gi, 'accessToken=[redacted]')
    .trim()
    .slice(0, 180);

  if (sanitized === 'PI_AUTH_TIMEOUT') {
    return {
      code: 'TIMEOUT',
      message: 'หมดเวลารอการตอบกลับจาก Pi Network กรุณาลองกดเข้าสู่ระบบใหม่อีกครั้งค่ะ',
    };
  }
  if (sanitized === 'PI_TOKEN_REJECTED') {
    return {
      code: 'TOKEN_REJECTED',
      message: 'เซิร์ฟเวอร์ตรวจสอบโทเค็น Pi ไม่ผ่าน กรุณาเข้าสู่ระบบใหม่อีกครั้งค่ะ',
    };
  }
  if (sanitized === 'PI_AUTH_INVALID_PAYLOAD') {
    return {
      code: 'INVALID_PAYLOAD',
      message: 'Pi SDK ไม่ส่งข้อมูลบัญชี (uid / username) กลับมาครบถ้วน กรุณาลองใหม่อีกครั้งค่ะ',
    };
  }
  if (/cancel|dismiss|closed|denied|abort/i.test(sanitized)) {
    return {
      code: 'USER_CANCELLED',
      message: 'คุณยกเลิกการเข้าสู่ระบบด้วย Pi Network แล้วค่ะ',
    };
  }
  return {
    code: 'SDK_ERROR',
    message: sanitized
      ? `Pi SDK แจ้งข้อผิดพลาด: ${sanitized}`
      : 'ไม่สามารถยืนยันตัวตนกับ Pi Network ได้ในขณะนี้ กรุณาลองใหม่อีกครั้งค่ะ',
  };
}

/**
 * Handles any unfinished payment returned by Pi.authenticate's `onIncompletePaymentFound` callback
 * by forwarding completion (when txid exists) or approval to our isolated backend Pi routes.
 */
export async function recoverIncompletePiPayment(payment: PiPaymentDTO): Promise<PiServerResponse> {
  const paymentId = typeof payment?.identifier === 'string' ? payment.identifier.trim() : '';
  if (!paymentId) {
    return { ok: false, code: 'INVALID_PAYMENT_ID', error: 'Missing incomplete payment identifier' };
  }
  const txid = typeof payment?.transaction?.txid === 'string' ? payment.transaction.txid.trim() : '';
  if (txid && !payment.status?.developer_completed) {
    return completePiPaymentOnServer(paymentId, txid);
  }
  if (!payment.status?.developer_approved && !payment.status?.cancelled && !payment.status?.user_cancelled) {
    return approvePiPaymentOnServer(paymentId);
  }
  return { ok: true, paymentId, txid: txid || undefined };
}

/**
 * Authenticates the user via `Pi.authenticate(['username', 'payments'], onIncompletePaymentFound)`.
 * - Reads real `user.username` & `user.uid` directly from Pi SDK (no fake fallback session).
 * - Only calls `/api/pi/verify` when a server API is explicitly enabled (`isPiServerApiEnabled()`).
 * - On Static Assets without backend verification, sets `isFallback: false`, `serverVerified: false`,
 *   and `verified: false` truthfully so KYC/Verified badges are never falsely elevated.
 */
export async function loginWithPi(
  onIncompletePaymentFound?: (payment: PiPaymentDTO) => void,
  options?: { sandbox?: boolean }
): Promise<PiLoginResponse> {
  const sandbox = typeof options?.sandbox === 'boolean' ? options.sandbox : getDefaultPiSandboxMode();
  let capturedIncompletePayment: PiPaymentDTO | null = null;

  const handleIncompletePayment = (payment: PiPaymentDTO) => {
    capturedIncompletePayment = payment;
    if (isPiServerApiEnabled()) {
      void recoverIncompletePiPayment(payment).catch(() => {});
    }
    if (typeof onIncompletePaymentFound === 'function') {
      try {
        onIncompletePaymentFound(payment);
      } catch {
        // Guard external callback errors cleanly
      }
    }
  };

  if (!isPiBrowserEnvironment()) {
    return {
      ok: false,
      user: null,
      incompletePayment: null,
      errorCode: 'NOT_PI_BROWSER',
      errorMessage:
        'กรุณาเปิดเว็บนี้ผ่านแอป Pi Browser เพื่อเข้าสู่ระบบด้วยบัญชี Pi Network จริง หรือเลือกเข้าสู่ระบบด้วย Google ด้านล่างค่ะ',
    };
  }

  const sdkLoaded = await waitForPiSdk(3500);
  const sdkReady = sdkLoaded && initPiSDK(sandbox);
  if (!sdkReady || !window.Pi || typeof window.Pi.authenticate !== 'function') {
    return {
      ok: false,
      user: null,
      incompletePayment: null,
      errorCode: 'SDK_UNAVAILABLE',
      errorMessage:
        'ไม่สามารถโหลด Pi SDK ได้ในขณะนี้ (sdk.minepi.com/pi-sdk.js) กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่อีกครั้งค่ะ',
    };
  }

  try {
    const authResult = await Promise.race<PiAuthResultRaw>([
      window.Pi.authenticate(['username', 'payments'], handleIncompletePayment),
      new Promise<never>((_, reject) => {
        window.setTimeout(() => reject(new Error('PI_AUTH_TIMEOUT')), 15000);
      }),
    ]);

    let cleanUsername = sanitizePiUsername(authResult?.user?.username);
    let cleanUid =
      typeof authResult?.user?.uid === 'string' && authResult.user.uid.trim()
        ? authResult.user.uid.trim().slice(0, 80)
        : '';

    const accessToken =
      typeof authResult?.accessToken === 'string' && authResult.accessToken.trim()
        ? authResult.accessToken.trim()
        : null;

    let serverVerified = false;
    if (accessToken && isPiServerApiEnabled()) {
      const verification = await verifyPiAccessTokenOnServer(accessToken);
      if (verification.ok && verification.user) {
        serverVerified = true;
        cleanUid = verification.user.uid;
        cleanUsername = sanitizePiUsername(verification.user.username) || cleanUsername;
      } else if (verification.code === 'PI_VERIFY_FAILED') {
        throw new Error('PI_TOKEN_REJECTED');
      }
    }

    if (!cleanUsername || !cleanUid) {
      throw new Error('PI_AUTH_INVALID_PAYLOAD');
    }

    inMemoryPiAccessToken = accessToken;

    const realSession: PiUserSession = {
      uid: cleanUid,
      username: cleanUsername,
      verified: serverVerified,
      serverVerified,
      isFallback: false,
      connectedAt: new Date().toISOString(),
    };

    persistPiSession(realSession);
    return {
      ok: true,
      user: realSession,
      incompletePayment: capturedIncompletePayment,
    };
  } catch (err: unknown) {
    inMemoryPiAccessToken = null;
    const classified = classifyPiAuthError(err);
    return {
      ok: false,
      user: null,
      incompletePayment: capturedIncompletePayment,
      errorCode: classified.code,
      errorMessage: classified.message,
    };
  }
}

export function getPiSession(): {
  authenticated: boolean;
  uid: string | null;
  username: string | null;
  verified: boolean;
  isFallback: boolean;
} {
  const stored = getStoredPiSession();
  if (!stored) {
    return {
      authenticated: false,
      uid: null,
      username: null,
      verified: false,
      isFallback: false,
    };
  }
  return {
    authenticated: true,
    uid: stored.uid,
    username: stored.username,
    verified: stored.verified,
    isFallback: stored.isFallback,
  };
}

export interface PiServerResponse {
  ok: boolean;
  code?: string;
  paymentId?: string;
  txid?: string;
  error?: string;
}

export interface PiVerifyResponse {
  ok: boolean;
  verified?: boolean;
  user?: {
    uid: string;
    username: string;
  };
  code?: string;
  error?: string;
}

export async function verifyPiAccessTokenOnServer(accessToken: string): Promise<PiVerifyResponse> {
  if (!isPiServerApiEnabled()) {
    return {
      ok: false,
      code: 'SERVER_API_DISABLED',
      error: 'ยังไม่มี Server API สำหรับตรวจสอบ Pi accessToken (Static Assets Mode)',
    };
  }
  try {
    const resp = await fetch(resolvePiApiUrl(PI_API_ENDPOINTS.verify), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ accessToken }),
    });
    const data = (await resp.json().catch(() => ({}))) as PiVerifyResponse;
    if (!resp.ok || !data.ok || !data.user) {
      return {
        ok: false,
        code: data.code || `HTTP_${resp.status}`,
        error: data.error || 'การยืนยันตัวตน Pi accessToken ฝั่งเซิร์ฟเวอร์ไม่สำเร็จ',
      };
    }
    return {
      ok: true,
      verified: true,
      user: data.user,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      error: err instanceof Error ? err.message : 'เชื่อมต่อเซิร์ฟเวอร์ตรวจสอบ Pi ไม่สำเร็จ',
    };
  }
}

export async function checkPiBackendConfigured(): Promise<boolean> {
  if (!isPiServerApiEnabled()) return false;
  try {
    const resp = await fetch(resolvePiApiUrl(PI_API_ENDPOINTS.status));
    if (!resp.ok) return false;
    const data = (await resp.json()) as { configured?: boolean };
    return Boolean(data.configured);
  } catch {
    return false;
  }
}

export async function approvePiPaymentOnServer(paymentId: string): Promise<PiServerResponse> {
  try {
    const resp = await fetch(PI_API_ENDPOINTS.approvePayment, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paymentId }),
    });
    const data = (await resp.json().catch(() => ({}))) as PiServerResponse;
    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        code: data.code || `HTTP_${resp.status}`,
        error: data.error || 'การอนุมัติธุรกรรม Pi ฝั่งเซิร์ฟเวอร์ไม่สำเร็จ',
      };
    }
    return { ok: true, paymentId: data.paymentId || paymentId };
  } catch (err: unknown) {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      error: err instanceof Error ? err.message : 'เชื่อมต่อเซิร์ฟเวอร์อนุมัติ Pi ไม่สำเร็จ',
    };
  }
}

export async function completePiPaymentOnServer(
  paymentId: string,
  txid: string
): Promise<PiServerResponse> {
  try {
    const resp = await fetch(PI_API_ENDPOINTS.completePayment, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paymentId, txid }),
    });
    const data = (await resp.json().catch(() => ({}))) as PiServerResponse;
    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        code: data.code || `HTTP_${resp.status}`,
        error: data.error || 'การยืนยันธุรกรรม Pi ฝั่งเซิร์ฟเวอร์ไม่สำเร็จ',
      };
    }
    return { ok: true, paymentId: data.paymentId || paymentId, txid: data.txid || txid };
  } catch (err: unknown) {
    return {
      ok: false,
      code: 'NETWORK_ERROR',
      error: err instanceof Error ? err.message : 'เชื่อมต่อเซิร์ฟเวอร์ยืนยัน Pi ไม่สำเร็จ',
    };
  }
}

/**
 * Initiates a Zero-Custody Peer-to-Peer Pi payment via Pi.createPayment()
 * backed by real server-side `/api/pi/payments/approve` & `/api/pi/payments/complete`.
 * NEVER fakes settled payments outside Pi Browser or when `PI_API_KEY` is not configured.
 */
export async function sendPiPayment(
  amount: number,
  memo: string,
  metadata: Record<string, unknown>,
  callbacks?: Partial<PiPaymentCallbacks>
): Promise<PiPaymentResult & { txid?: string; code?: string }> {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
    const err = new Error('จำนวน Pi ต้องมากกว่า 0');
    callbacks?.onError?.(err);
    return { ok: false, mode: 'fallback-preview', code: 'INVALID_AMOUNT', error: err.message };
  }

  const cleanMemo =
    typeof memo === 'string' && memo.trim()
      ? memo.trim().slice(0, 200)
      : 'UniSociety Zero-Custody P2P Payment';

  const safeMetadata: Record<string, unknown> =
    metadata && typeof metadata === 'object' && !Array.isArray(metadata)
      ? { ...metadata, protocol: 'zero-custody-p2p', app: 'UniSociety' }
      : { protocol: 'zero-custody-p2p', app: 'UniSociety' };

  const sdkReady = initPiSDK(piSdkSandboxMode);

  if (!sdkReady || !window.Pi || typeof window.Pi.createPayment !== 'function' || !isPiBrowserEnvironment()) {
    const err = new Error(
      'การโอนและส่งของขวัญด้วย Pi จริงต้องเปิดผ่าน Pi Browser (พร้อมตั้งค่า PI_API_KEY บนเซิร์ฟเวอร์) — ระบบไม่สร้างเหรียญจำลอง'
    );
    callbacks?.onError?.(err);
    return {
      ok: false,
      mode: 'fallback-preview',
      code: 'REQUIRES_PI_BROWSER',
      error: err.message,
    };
  }

  // Pre-verify server PI_API_KEY configuration before prompting user's Pi Wallet
  const backendReady = await checkPiBackendConfigured();
  if (!backendReady) {
    const err = new Error(
      'เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า PI_API_KEY ใน Secrets / .env จึงยังไม่สามารถอนุมัติธุรกรรม Pi จริงได้'
    );
    callbacks?.onError?.(err);
    return {
      ok: false,
      mode: 'pi-sdk',
      code: 'MISSING_PI_API_KEY',
      error: err.message,
    };
  }

  let settledPaymentId: string | undefined;
  let settledTxid: string | undefined;

  return new Promise<PiPaymentResult & { txid?: string; code?: string }>((resolve) => {
    let resolved = false;
    const finish = (result: PiPaymentResult & { txid?: string; code?: string }) => {
      if (resolved) return;
      resolved = true;
      resolve(result);
    };

    try {
      void window.Pi!.createPayment(
        {
          amount,
          memo: cleanMemo,
          metadata: safeMetadata,
        },
        {
          onReadyForServerApproval: async (paymentId: string) => {
            settledPaymentId = paymentId;
            const approved = await approvePiPaymentOnServer(paymentId);
            if (!approved.ok) {
              const err = new Error(approved.error || 'Server approval failed');
              callbacks?.onError?.(err);
              finish({ ok: false, mode: 'pi-sdk', paymentId, code: approved.code, error: err.message });
              throw err;
            }
            await callbacks?.onReadyForServerApproval?.(paymentId);
          },
          onReadyForServerCompletion: async (paymentId: string, txid: string) => {
            settledPaymentId = paymentId;
            settledTxid = txid;
            const completed = await completePiPaymentOnServer(paymentId, txid);
            if (!completed.ok) {
              const err = new Error(completed.error || 'Server completion failed');
              callbacks?.onError?.(err);
              finish({ ok: false, mode: 'pi-sdk', paymentId, txid, code: completed.code, error: err.message });
              throw err;
            }
            await callbacks?.onReadyForServerCompletion?.(paymentId, txid);
            finish({ ok: true, mode: 'pi-sdk', paymentId, txid });
          },
          onCancel: (paymentId: string) => {
            callbacks?.onCancel?.(paymentId);
            finish({
              ok: false,
              mode: 'pi-sdk',
              paymentId: paymentId || settledPaymentId,
              code: 'USER_CANCELLED',
              error: 'ผู้ใช้ยกเลิกรายการชำระเงิน Pi',
            });
          },
          onError: (error: Error, failedPayment?: PiPaymentDTO) => {
            callbacks?.onError?.(error, failedPayment);
            finish({
              ok: false,
              mode: 'pi-sdk',
              paymentId: failedPayment?.identifier || settledPaymentId,
              txid: settledTxid,
              code: 'PI_SDK_ERROR',
              error: error?.message || 'การสร้างรายการชำระเงิน Pi ล้มเหลว',
            });
          },
        }
      ).catch((err: unknown) => {
        const normalizedError = err instanceof Error ? err : new Error('การสร้างรายการชำระเงิน Pi ล้มเหลว');
        callbacks?.onError?.(normalizedError);
        finish({ ok: false, mode: 'pi-sdk', code: 'PI_SDK_ERROR', error: normalizedError.message });
      });
    } catch (err: unknown) {
      const normalizedError = err instanceof Error ? err : new Error('การสร้างรายการชำระเงิน Pi ล้มเหลว');
      callbacks?.onError?.(normalizedError);
      finish({ ok: false, mode: 'pi-sdk', code: 'PI_SDK_ERROR', error: normalizedError.message });
    }
  });
}
