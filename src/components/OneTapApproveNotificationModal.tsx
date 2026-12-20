import React, { useEffect, useMemo, useState } from 'react';
import { BadgeCheck, BellRing, CheckCircle2, Laptop, RefreshCw, ShieldCheck, X, XCircle } from 'lucide-react';
import { useAccountSync } from '../context/AccountSyncContext';
import { getStoredPiSession } from '../utils/piIntegration';
import { compressImageDataUrlForCloud } from '../utils/mediaPosterAndFit';
import {
  ensurePermanentVerifiedAccount,
  respondOneTapDeviceApproval,
  subscribeTrustedDeviceIncomingApprovals,
  type DeviceApprovalIncomingPayload,
  type SyncedAccountProfile,
} from '../utils/mobileVerifyClient';

/**
 * Global Facebook-Style One-Tap Approve Notification Listener & Banner.
 * Mounted automatically on any already-logged-in verified device.
 * When the user signs in from a new device (computer, tablet, or second phone),
 * this notification pops up in real time — 1 tap on "อนุมัติ (One-Tap Approve)"
 * logs the new device in immediately without QR codes, 6-digit codes, or cameras.
 */
export const OneTapApproveNotificationModal: React.FC = () => {
  const { currentUserId, effectiveUser, verifiedAccount } = useAccountSync();
  const piSession = useMemo(() => getStoredPiSession(), []);
  const isRealPiVerified = Boolean(
    piSession?.username && piSession.verified && !piSession.isFallback
  );

  const [incomingQueue, setIncomingQueue] = useState<DeviceApprovalIncomingPayload[]>([]);
  const [submitting, setSubmitting] = useState<'approve' | 'deny' | null>(null);
  const [statusFeedback, setStatusFeedback] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  const accountKeys = useMemo(() => {
    const keys = [
      currentUserId !== 'local-owner' ? currentUserId : '',
      effectiveUser.displayName,
      verifiedAccount?.accountId || '',
      verifiedAccount?.displayName || '',
      verifiedAccount?.piUsername || '',
      isRealPiVerified ? piSession?.username || '' : '',
    ]
      .map((s) => (s || '').trim())
      .filter((s) => s.length >= 2);
    return Array.from(new Set(keys));
  }, [
    currentUserId,
    effectiveUser.displayName,
    isRealPiVerified,
    piSession?.username,
    verifiedAccount?.accountId,
    verifiedAccount?.displayName,
    verifiedAccount?.piUsername,
  ]);

  const verificationToken = useMemo(() => {
    if (verifiedAccount?.verificationToken && verifiedAccount.verificationToken.length >= 12) {
      return verifiedAccount.verificationToken;
    }
    if (isRealPiVerified && piSession?.uid) {
      return `pi_verified_${piSession.uid}`;
    }
    return `verified_trusted_${currentUserId || 'member'}`;
  }, [currentUserId, isRealPiVerified, piSession?.uid, verifiedAccount?.verificationToken]);

  const accountKeysSignature = accountKeys.join('|');

  useEffect(() => {
    if (!accountKeysSignature || verificationToken.length < 12) return;
    const unsubscribe = subscribeTrustedDeviceIncomingApprovals({
      accountKeys: accountKeysSignature.split('|'),
      verificationToken,
      onIncoming: (request) => {
        setIncomingQueue((prev) => {
          if (prev.some((item) => item.requestId === request.requestId)) return prev;
          return [...prev, request];
        });
      },
      onCancelled: (cancelledId) => {
        setIncomingQueue((prev) => prev.filter((item) => item.requestId !== cancelledId));
      },
    });
    return unsubscribe;
  }, [accountKeysSignature, verificationToken]);

  const activeRequest = incomingQueue[0] || null;

  const dismissActiveRequest = (requestId: string) => {
    setIncomingQueue((prev) => prev.filter((item) => item.requestId !== requestId));
    setErrorMsg('');
    setSubmitting(null);
  };

  const handleDecision = async (decision: 'approve' | 'deny') => {
    if (!activeRequest || submitting) return;
    setSubmitting(decision);
    setErrorMsg('');

    try {
      let profilePayload: SyncedAccountProfile | undefined;

      if (decision === 'approve') {
        const rawAvatar = effectiveUser.avatarUrl || verifiedAccount?.avatarUrl || '';
        let compactAvatar: string | undefined;
        if (rawAvatar) {
          if (/^https?:\/\//i.test(rawAvatar)) {
            compactAvatar = rawAvatar;
          } else if (rawAvatar.startsWith('data:image/') || rawAvatar.startsWith('blob:')) {
            const compressed = await compressImageDataUrlForCloud(rawAvatar, 45_000);
            if (compressed && compressed.length <= 50_000) {
              compactAvatar = compressed;
            }
          }
        }

        const ensuredAccount = ensurePermanentVerifiedAccount({
          accountId: currentUserId,
          displayName: effectiveUser.displayName,
          roleTitle: effectiveUser.roleTitle,
          followerSummary: effectiveUser.followerSummary,
          avatarUrl: compactAvatar || effectiveUser.avatarUrl,
          piUsername: isRealPiVerified ? piSession?.username : verifiedAccount?.piUsername,
          piVerified: isRealPiVerified || verifiedAccount?.kycBadge === 'verify',
        });

        profilePayload = {
          accountId: ensuredAccount.accountId,
          displayName: effectiveUser.displayName || ensuredAccount.displayName,
          roleTitle: effectiveUser.roleTitle || ensuredAccount.roleTitle,
          followerSummary: effectiveUser.followerSummary || ensuredAccount.followerSummary,
          avatarUrl: compactAvatar,
          kycBadge: ensuredAccount.kycBadge,
          piUsername: ensuredAccount.piUsername,
          verifiedMethod: ensuredAccount.verifiedMethod,
          verifiedAt: ensuredAccount.verifiedAt,
        };
      }

      const res = await respondOneTapDeviceApproval({
        requestId: activeRequest.requestId,
        decision,
        verificationToken,
        profile: profilePayload,
      });

      if (!res.ok) {
        setErrorMsg(res.error);
        setSubmitting(null);
        return;
      }

      const approvedLabel = activeRequest.deviceLabel;
      dismissActiveRequest(activeRequest.requestId);
      setStatusFeedback(
        decision === 'approve'
          ? `อนุมัติการเข้าสู่ระบบบน ${approvedLabel} เรียบร้อยแล้ว`
          : `ปฏิเสธคำขอเข้าสู่ระบบจาก ${approvedLabel} แล้ว`
      );
      window.setTimeout(() => {
        setStatusFeedback('');
      }, 3600);
    } catch {
      setErrorMsg('เกิดข้อผิดพลาดชั่วคราว กรุณาลองกดอีกครั้งค่ะ');
      setSubmitting(null);
    }
  };

  if (!activeRequest && !statusFeedback) {
    return null;
  }

  if (!activeRequest && statusFeedback) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed top-4 right-4 z-[10030] max-w-sm rounded-2xl bg-[#1B4332] text-[#F7E3A3] border-2 border-[#D4AF37] px-4 py-3 shadow-2xl flex items-center gap-2.5 text-xs font-extrabold"
      >
        <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
        <span>{statusFeedback}</span>
      </div>
    );
  }

  if (!activeRequest) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="one-tap-approve-title"
      className="fixed inset-0 z-[10030] flex items-center justify-center p-4 bg-[#1B4332]/75 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-[26px] bg-[#FDF2F4] border-2 border-[#D4AF37] shadow-[0_24px_60px_-15px_rgba(12,35,25,0.55)] overflow-hidden text-[#1B4332]">
        {/* Header */}
        <div className="bg-[#1B4332] text-[#FDF2F4] px-5 py-4 border-b border-[#D4AF37]/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5 text-[#D4AF37] animate-pulse" />
            </span>
            <div className="min-w-0">
              <h2
                id="one-tap-approve-title"
                className="text-sm sm:text-base font-extrabold text-[#F7E3A3] leading-tight"
              >
                มีการเข้าสู่ระบบจากอุปกรณ์ใหม่
              </h2>
              <p className="text-[11px] text-[#FDF2F4]/80 font-medium">
                กดอนุมัติปุ่มเดียว (One-Tap Approve) ไม่ต้องสแกนใบหน้าซ้ำ
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting !== null}
            onClick={() => dismissActiveRequest(activeRequest.requestId)}
            aria-label="ปิดการแจ้งเตือน"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-[#FDF2F4] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {/* Requesting Device Card */}
          <div className="rounded-2xl bg-white border-2 border-[#D4AF37]/80 p-4 flex items-center gap-3 shadow-2xs">
            <span className="w-11 h-11 rounded-2xl bg-[#1B4332] border border-[#D4AF37] flex items-center justify-center shrink-0">
              <Laptop className="w-5 h-5 text-[#D4AF37]" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold text-[#4C6B5D]">อุปกรณ์ที่ขอเข้าสู่ระบบตอนนี้</p>
              <p className="text-sm font-extrabold text-[#1B4332] truncate">
                {activeRequest.deviceLabel}
              </p>
              <p className="text-[11px] text-[#4C6B5D] mt-0.5 truncate">
                บัญชี: <strong className="text-[#1B4332]">{effectiveUser.displayName}</strong>
              </p>
            </div>
          </div>

          {/* Permanent Verified Status Assurance */}
          <div className="rounded-xl bg-[#E9F5EE] border border-[#D4AF37]/70 px-3.5 py-2.5 flex items-center gap-2 text-xs font-bold text-[#1B4332]">
            <ShieldCheck className="w-4 h-4 text-[#1B4332] shrink-0" />
            <span>
              หากนี่คือคุณ กดอนุมัติปุ่มเดียวเพื่อเข้าสู่ระบบทันทีโดยไม่ต้องเปิดกล้องหรือสแกนใดๆ เพิ่มเติมค่ะ
            </span>
          </div>

          {errorMsg && (
            <div className="rounded-xl bg-rose-50 border border-rose-300 px-3.5 py-2 text-xs font-bold text-rose-800">
              ⚠️ {errorMsg}
            </div>
          )}

          {/* One-Tap Approve / Deny Buttons */}
          <div className="space-y-2.5">
            <button
              type="button"
              disabled={submitting !== null}
              onClick={() => void handleDecision('approve')}
              className="w-full min-h-[48px] px-4 rounded-2xl bg-[#1B4332] hover:bg-[#133325] disabled:opacity-65 text-[#F7E3A3] border-2 border-[#D4AF37] text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
            >
              {submitting === 'approve' ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>กำลังอนุมัติการเข้าสู่ระบบ...</span>
                </>
              ) : (
                <>
                  <BadgeCheck className="w-5 h-5 text-[#D4AF37]" />
                  <span>อนุมัติการเข้าสู่ระบบ (One-Tap Approve)</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={submitting !== null}
              onClick={() => void handleDecision('deny')}
              className="w-full min-h-[42px] px-4 rounded-xl bg-white hover:bg-rose-50 disabled:opacity-65 text-rose-800 border border-rose-200 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <XCircle className="w-4 h-4" />
              <span>{submitting === 'deny' ? 'กำลังปฏิเสธ...' : 'ไม่ใช่ฉัน (ปฏิเสธคำขอนี้)'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
