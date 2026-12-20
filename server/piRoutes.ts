/**
 * server/piRoutes.ts
 * Isolated Backend Module for Pi Network Platform API v2 (Zero-Custody).
 *
 * Mounted at `/api/pi` in `server.ts`:
 * - GET  /api/pi/status            — Reports whether server-side PI_API_KEY is configured
 * - POST /api/pi/verify            — Verifies Pi accessToken against https://api.minepi.com/v2/me
 * - POST /api/pi/payments/approve  — Approves a Pi payment via PI_API_KEY
 * - POST /api/pi/payments/complete — Completes a Pi payment with blockchain txid via PI_API_KEY
 *
 * Security:
 * - PI_API_KEY stays strictly in server-side process.env (never returned or logged).
 * - Fixed HTTPS allowlist (`https://api.minepi.com/v2`) with 10s AbortController timeout.
 * - Strict input validation on accessToken, paymentId, and txid.
 */

import express, { type Request, type Response, type Router } from 'express';

const PI_API_BASE = 'https://api.minepi.com/v2';
const PI_FETCH_TIMEOUT_MS = 10_000;
const PI_PAYMENT_ID_REGEX = /^[a-zA-Z0-9_-]{6,128}$/;
const PI_TXID_REGEX = /^[a-fA-F0-9]{16,128}$/;
const PI_ACCESS_TOKEN_REGEX = /^[A-Za-z0-9._~+/=-]{10,4096}$/;

function sanitizePiUsername(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, 40);
}

function readAccessToken(req: Request): string {
  const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization.trim() : '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    return authHeader.slice(7).trim();
  }
  return typeof req.body?.accessToken === 'string' ? req.body.accessToken.trim() : '';
}

async function handleVerify(req: Request, res: Response): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');

  const accessToken = readAccessToken(req);
  if (!accessToken || !PI_ACCESS_TOKEN_REGEX.test(accessToken)) {
    res.status(400).json({
      ok: false,
      code: 'INVALID_ACCESS_TOKEN',
      error: 'A valid Pi accessToken is required.',
    });
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PI_FETCH_TIMEOUT_MS);
  try {
    const piRes = await fetch(`${PI_API_BASE}/me`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    const data = (await piRes.json().catch(() => ({}))) as {
      uid?: unknown;
      username?: unknown;
      message?: string;
      error?: string;
    };

    if (!piRes.ok) {
      res.status(piRes.status >= 400 && piRes.status < 600 ? piRes.status : 401).json({
        ok: false,
        code: 'PI_VERIFY_FAILED',
        error: data.message || data.error || 'Pi Platform API rejected accessToken.',
      });
      return;
    }

    const uid = typeof data.uid === 'string' ? data.uid.trim().slice(0, 80) : '';
    const username = sanitizePiUsername(data.username);
    if (!uid || !username) {
      res.status(502).json({
        ok: false,
        code: 'PI_VERIFY_INVALID_RESPONSE',
        error: 'Unexpected profile response from Pi Platform API.',
      });
      return;
    }

    res.json({
      ok: true,
      verified: true,
      user: { uid, username },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Pi verification request failed';
    res.status(502).json({ ok: false, code: 'PI_NETWORK_ERROR', error: msg });
  } finally {
    clearTimeout(timer);
  }
}

async function handleApprovePayment(req: Request, res: Response): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');

  const paymentId = typeof req.body?.paymentId === 'string' ? req.body.paymentId.trim() : '';
  if (!PI_PAYMENT_ID_REGEX.test(paymentId)) {
    res.status(400).json({
      ok: false,
      code: 'INVALID_PAYMENT_ID',
      error: 'Invalid Pi paymentId format.',
    });
    return;
  }

  const piApiKey = process.env.PI_API_KEY?.trim();
  if (!piApiKey) {
    res.status(503).json({
      ok: false,
      code: 'MISSING_PI_API_KEY',
      error:
        'ยังไม่ได้ตั้งค่า PI_API_KEY ใน Secrets / .env ของเซิร์ฟเวอร์ (ต้องตั้งค่าเพื่ออนุมัติธุรกรรม Pi จริง)',
    });
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PI_FETCH_TIMEOUT_MS);
  try {
    const piRes = await fetch(`${PI_API_BASE}/payments/${encodeURIComponent(paymentId)}/approve`, {
      method: 'POST',
      headers: {
        Authorization: `Key ${piApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
      signal: controller.signal,
    });

    const data = (await piRes.json().catch(() => ({}))) as { message?: string; error?: string };
    if (!piRes.ok) {
      res.status(piRes.status >= 400 && piRes.status < 600 ? piRes.status : 502).json({
        ok: false,
        code: 'PI_APPROVE_FAILED',
        error: data.message || data.error || 'Pi Platform API rejected approval.',
        details: data,
      });
      return;
    }

    res.json({ ok: true, paymentId, status: 'approved', data });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Pi approval request failed';
    res.status(502).json({ ok: false, code: 'PI_NETWORK_ERROR', error: msg });
  } finally {
    clearTimeout(timer);
  }
}

async function handleCompletePayment(req: Request, res: Response): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');

  const paymentId = typeof req.body?.paymentId === 'string' ? req.body.paymentId.trim() : '';
  const txid = typeof req.body?.txid === 'string' ? req.body.txid.trim() : '';
  if (!PI_PAYMENT_ID_REGEX.test(paymentId)) {
    res.status(400).json({
      ok: false,
      code: 'INVALID_PAYMENT_ID',
      error: 'Invalid Pi paymentId format.',
    });
    return;
  }
  if (!PI_TXID_REGEX.test(txid)) {
    res.status(400).json({
      ok: false,
      code: 'INVALID_TXID',
      error: 'Invalid Pi blockchain txid format.',
    });
    return;
  }

  const piApiKey = process.env.PI_API_KEY?.trim();
  if (!piApiKey) {
    res.status(503).json({
      ok: false,
      code: 'MISSING_PI_API_KEY',
      error:
        'ยังไม่ได้ตั้งค่า PI_API_KEY ใน Secrets / .env ของเซิร์ฟเวอร์ (ต้องตั้งค่าเพื่อยืนยันธุรกรรม Pi จริง)',
    });
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PI_FETCH_TIMEOUT_MS);
  try {
    const piRes = await fetch(`${PI_API_BASE}/payments/${encodeURIComponent(paymentId)}/complete`, {
      method: 'POST',
      headers: {
        Authorization: `Key ${piApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ txid }),
      signal: controller.signal,
    });

    const data = (await piRes.json().catch(() => ({}))) as { message?: string; error?: string };
    if (!piRes.ok) {
      res.status(piRes.status >= 400 && piRes.status < 600 ? piRes.status : 502).json({
        ok: false,
        code: 'PI_COMPLETE_FAILED',
        error: data.message || data.error || 'Pi Platform API rejected completion.',
        details: data,
      });
      return;
    }

    res.json({ ok: true, paymentId, txid, status: 'completed', data });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Pi completion request failed';
    res.status(502).json({ ok: false, code: 'PI_NETWORK_ERROR', error: msg });
  } finally {
    clearTimeout(timer);
  }
}

export function createPiRouter(): Router {
  const router = express.Router();

  router.get('/status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const configured = Boolean(process.env.PI_API_KEY?.trim());
    res.json({ ok: true, configured });
  });

  // Official Pi Network verification & payment endpoints
  router.post('/verify', handleVerify);
  router.post('/payments/approve', handleApprovePayment);
  router.post('/payments/complete', handleCompletePayment);

  // Backwards-compatible aliases
  router.post('/approve', handleApprovePayment);
  router.post('/complete', handleCompletePayment);

  return router;
}
