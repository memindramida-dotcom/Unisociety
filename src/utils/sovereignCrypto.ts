/**
 * sovereignCrypto.ts
 * Real Web Crypto API (PBKDF2-SHA256 -> AES-GCM 256-bit) encryption & decryption
 * for UniSociety PopSocial Sovereign Core offline backup snapshots and Zero-PII peer payloads.
 *
 * Guarantees that relay nodes and third parties CANNOT read raw user payloads
 * without the user's secret PIN/passphrase.
 */

export const AES_ENVELOPE_PREFIX = 'UNIAES1:';
const PBKDF2_ITERATIONS = 120_000;
const SALT_BYTES = 16;
const IV_BYTES = 12;

export interface AesGcmEnvelope {
  v: 4;
  alg: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iter: number;
  salt: string;
  iv: string;
  ct: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function isWebCryptoAesGcmAvailable(): boolean {
  return (
    typeof crypto !== 'undefined' &&
    typeof crypto.getRandomValues === 'function' &&
    Boolean(crypto.subtle) &&
    typeof crypto.subtle.importKey === 'function' &&
    typeof crypto.subtle.deriveKey === 'function' &&
    typeof crypto.subtle.encrypt === 'function' &&
    typeof crypto.subtle.decrypt === 'function'
  );
}

async function deriveAesGcmKeyFromPin(
  pin: string,
  salt: Uint8Array,
  iterations = PBKDF2_ITERATIONS
): Promise<CryptoKey> {
  const cleanPin = pin.trim();
  if (cleanPin.length < 4) {
    throw new Error('กรุณาระบุรหัส PIN อย่างน้อย 4 หลักสำหรับการเข้ารหัส AES-256-GCM');
  }
  if (!isWebCryptoAesGcmAvailable()) {
    throw new Error('เบราว์เซอร์นี้ไม่รองรับ Web Crypto AES-GCM (ต้องเปิดผ่าน HTTPS หรือ localhost)');
  }

  const pinBytes = new TextEncoder().encode(cleanPin);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    pinBytes,
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  // Copy into a dedicated ArrayBuffer for strict DOM BufferSource typing
  const saltBuffer = new Uint8Array(salt.byteLength);
  saltBuffer.set(salt);

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBuffer,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    {
      name: 'AES-GCM',
      length: 256,
    },
    false,
    ['encrypt', 'decrypt']
  );
}

/**
 * Encrypts plaintext JSON/string using real PBKDF2 -> AES-256-GCM (Web Crypto API).
 * Returns a versioned `UNIAES1:<base64-envelope>` string with random 16B salt and 12B IV.
 */
export async function encryptPayloadAesGcm(plaintext: string, userPin: string): Promise<string> {
  const salt = new Uint8Array(SALT_BYTES);
  const iv = new Uint8Array(IV_BYTES);
  crypto.getRandomValues(salt);
  crypto.getRandomValues(iv);

  const aesKey = await deriveAesGcmKeyFromPin(userPin, salt, PBKDF2_ITERATIONS);
  const plainBytes = new TextEncoder().encode(plaintext);

  const ivBuffer = new Uint8Array(iv.byteLength);
  ivBuffer.set(iv);

  const cipherBuffer = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: ivBuffer,
    },
    aesKey,
    plainBytes
  );

  const envelope: AesGcmEnvelope = {
    v: 4,
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iter: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(cipherBuffer)),
  };

  const envelopeBytes = new TextEncoder().encode(JSON.stringify(envelope));
  return `${AES_ENVELOPE_PREFIX}${bytesToBase64(envelopeBytes)}`;
}

/**
 * Decrypts a `UNIAES1:<base64-envelope>` ciphertext using the user's PIN via PBKDF2 -> AES-256-GCM.
 * Automatically verifies GCM authentication tag and rejects wrong PINs or tampered payloads.
 */
export async function decryptPayloadAesGcm(
  encryptedEnvelope: string,
  userPin: string
): Promise<string> {
  const trimmed = encryptedEnvelope.trim();
  if (!trimmed.startsWith(AES_ENVELOPE_PREFIX)) {
    throw new Error('รูปแบบข้อมูลเข้ารหัสไม่ถูกต้อง (ต้องขึ้นต้นด้วย UNIAES1:)');
  }

  const encodedBody = trimmed.slice(AES_ENVELOPE_PREFIX.length);
  const jsonBytes = base64ToBytes(encodedBody);
  const envelope = JSON.parse(new TextDecoder().decode(jsonBytes)) as Partial<AesGcmEnvelope>;

  if (
    envelope.alg !== 'AES-256-GCM' ||
    envelope.kdf !== 'PBKDF2-SHA256' ||
    typeof envelope.salt !== 'string' ||
    typeof envelope.iv !== 'string' ||
    typeof envelope.ct !== 'string'
  ) {
    throw new Error('โครงสร้างซองเข้ารหัส AES-256-GCM ไม่สมบูรณ์');
  }

  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const ct = base64ToBytes(envelope.ct);
  const iterations =
    typeof envelope.iter === 'number' && envelope.iter >= 10_000 && envelope.iter <= 1_000_000
      ? envelope.iter
      : PBKDF2_ITERATIONS;

  const aesKey = await deriveAesGcmKeyFromPin(userPin, salt, iterations);

  const ivBuffer = new Uint8Array(iv.byteLength);
  ivBuffer.set(iv);
  const ctBuffer = new Uint8Array(ct.byteLength);
  ctBuffer.set(ct);

  try {
    const plainBuffer = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: ivBuffer,
      },
      aesKey,
      ctBuffer
    );
    return new TextDecoder().decode(plainBuffer);
  } catch {
    throw new Error('รหัส PIN ถอดรหัสไม่ถูกต้อง หรือข้อมูลถูกแก้ไขระหว่างทาง');
  }
}

export function isAesGcmEnvelope(value: string): boolean {
  return typeof value === 'string' && value.trim().startsWith(AES_ENVELOPE_PREFIX);
}
