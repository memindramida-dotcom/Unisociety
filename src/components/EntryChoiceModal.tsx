import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BadgeCheck,
  BellRing,
  Camera,
  CheckCircle2,
  Clock,
  Cloud,
  RefreshCw,
  Smartphone,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { loginWithPi, type PiUserSession } from '../utils/piIntegration';
import {
  clearJustAcceptedFlag,
  markLegalConsentAccepted,
} from '../services/PinkTikkyCompanionLifecycle';
import {
  cancelOneTapDeviceApproval,
  isStrictMobilePhone,
  requestOneTapDeviceApproval,
  savePermanentVerifiedAccount,
  subscribeDeviceApprovalRequest,
  type CreatedDeviceApprovalRequest,
  type DeviceApprovalStatus,
  type SyncedAccountProfile,
} from '../utils/mobileVerifyClient';
import { useAccountSync } from '../context/AccountSyncContext';
import { UniSocietyLogoMark } from './home/HomeEmblems';

export interface EntryChoiceModalProps {
  /** Called immediately after Pi Login succeeds (one-time permanent verification) */
  onPiLoginSuccess: (session: PiUserSession) => void;
  /** Called when a Mobile user chooses first-time 3D Face Scan verification */
  onSelectHumanFirst: () => void;
  /** Called immediately when the user's already-logged-in device approves via One-Tap Approve */
  onOneTapApproveSuccess: (profile: SyncedAccountProfile, sessionToken: string) => void;
  /** Allows viewing the UniSociety Home screen freely before entering */
  onDismiss: () => void;
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Facebook-Simple Entry & Verification Modal for UniSociety (ZERO QR Codes, ZERO 6-digit codes):
 * 1. First-Time One-Shot Verification: Verify ONCE via Pi Network or Mobile 3D Face Scan ->
 *    saves `verified = true` permanently to the user's account.
 * 2. New Device Sign-In (One-Tap Approve): Enter account name / @username -> sends a real-time
 *    push notification to the user's already-logged-in device -> 1 tap "อนุมัติ" unlocks immediately.
 */
export const EntryChoiceModal: React.FC<EntryChoiceModalProps> = ({
  onPiLoginSuccess,
  onSelectHumanFirst,
  onOneTapApproveSuccess,
  onDismiss,
}) => {
  const isMobilePhone = useMemo(() => isStrictMobilePhone(), []);
  const { signInWithGoogle, isSigningIn } = useAccountSync();

  const [piLoading, setPiLoading] = useState(false);
  const [piNotice, setPiNotice] = useState<string>('');

  // Facebook-style One-Tap Approve from an already-logged-in device
  const [oneTapExpanded, setOneTapExpanded] = useState<boolean>(() => !isMobilePhone);
  const [accountInput, setAccountInput] = useState<string>('');
  const [requestSending, setRequestSending] = useState<boolean>(false);
  const [requestError, setRequestError] = useState<string>('');
  const [activeRequest, setActiveRequest] = useState<CreatedDeviceApprovalRequest | null>(null);
  const [approvalStatus, setApprovalStatus] = useState<DeviceApprovalStatus>('pending');
  const [secondsLeft, setSecondsLeft] = useState<number>(180);
  const [approvedProfile, setApprovedProfile] = useState<SyncedAccountProfile | null>(null);

  const mountedRef = useRef<boolean>(true);
  const unsubRef = useRef<(() => void) | null>(null);
  const completedRef = useRef<boolean>(false);

  const cleanupWatch = useCallback(() => {
    if (unsubRef.current) {
      unsubRef.current();
      unsubRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cleanupWatch();
    };
  }, [cleanupWatch]);

  // Countdown timer while waiting for One-Tap Approve
  useEffect(() => {
    if (!activeRequest || approvalStatus !== 'pending') return;
    const timer = window.setInterval(() => {
      const rem = Math.max(0, Math.ceil((activeRequest.expiresAt - Date.now()) / 1000));
      setSecondsLeft(rem);
      if (rem <= 0) {
        setApprovalStatus('expired');
        cleanupWatch();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeRequest, approvalStatus, cleanupWatch]);

  const handlePiLogin = async () => {
    if (piLoading) return;
    setPiLoading(true);
    setPiNotice('');
    try {
      const result = await loginWithPi();
      if (result.user.isFallback || !result.user.verified) {
        setPiNotice(
          isMobilePhone
            ? 'ตรวจพบว่าเปิดอยู่นอกแอป Pi Browser กรุณากด "สแกนใบหน้ายืนยันตัวตน (ทำครั้งเดียวจบ)" ด้านล่าง หรือเปิดผ่าน Pi Browser ค่ะ'
            : 'การยืนยันผ่าน Pi จริงต้องเปิดในแอป Pi Browser บนมือถือ หากคุณยืนยันตัวตนไว้แล้วบนมือถือ สามารถกด "ขออนุมัติปุ่มเดียว (One-Tap Approve)" ด้านล่างเพื่อเข้าสู่ระบบทันทีค่ะ'
        );
        return;
      }
      savePermanentVerifiedAccount({
        accountId: result.user.uid,
        displayName: `@${result.user.username}`,
        roleTitle: 'Pioneer สมาชิก UniSociety (Pi KYC Verified)',
        verified: true,
        verifiedMethod: 'pi_network',
        kycBadge: 'verify',
        piUsername: result.user.username,
        verifiedAt: Date.now(),
        verificationToken: `pi_verified_${result.user.uid}`,
      });
      markLegalConsentAccepted();
      clearJustAcceptedFlag();
      onPiLoginSuccess(result.user);
    } finally {
      setPiLoading(false);
    }
  };

  const handleSendOneTapRequest = async (event: React.FormEvent) => {
    event.preventDefault();
    const cleaned = accountInput.trim();
    if (cleaned.length < 2) {
      setRequestError('กรุณากรอกชื่อบัญชีหรือ @username ที่ล็อกอินอยู่บนอุปกรณ์เดิมค่ะ');
      return;
    }

    cleanupWatch();
    completedRef.current = false;
    setRequestSending(true);
    setRequestError('');
    setApprovalStatus('pending');
    setApprovedProfile(null);

    try {
      const created = await requestOneTapDeviceApproval(cleaned);
      if (!mountedRef.current) return;

      setActiveRequest(created);
      setSecondsLeft(Math.max(1, Math.ceil((created.expiresAt - Date.now()) / 1000)));
      setRequestSending(false);

      unsubRef.current = subscribeDeviceApprovalRequest(created.requestId, created.requesterToken, {
        onUpdate: (snapshot) => {
          if (!mountedRef.current) return;
          setApprovalStatus(snapshot.status);

          if (
            snapshot.status === 'approved' &&
            snapshot.profile &&
            snapshot.sessionToken &&
            !completedRef.current
          ) {
            completedRef.current = true;
            setApprovedProfile(snapshot.profile);
            cleanupWatch();
            const synced = snapshot.profile;
            const token = snapshot.sessionToken;
            window.setTimeout(() => {
              if (!mountedRef.current) return;
              markLegalConsentAccepted();
              clearJustAcceptedFlag();
              onOneTapApproveSuccess(synced, token);
            }, 600);
          }
        },
      });
    } catch (err) {
      if (!mountedRef.current) return;
      setRequestSending(false);
      setRequestError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถส่งคำขออนุมัติไปยังอุปกรณ์เดิมได้ กรุณาลองใหม่อีกครั้งค่ะ'
      );
    }
  };

  const handleCancelWaitingRequest = async () => {
    cleanupWatch();
    if (activeRequest && approvalStatus === 'pending') {
      await cancelOneTapDeviceApproval(activeRequest.requestId, activeRequest.requesterToken);
    }
    setActiveRequest(null);
    setApprovalStatus('pending');
    setRequestError('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="unisociety-entry-choice-title"
      onClick={() => {
        void handleCancelWaitingRequest();
        onDismiss();
      }}
      className="fixed inset-0 z-[9500] flex items-center justify-center p-4 bg-[#1B4332]/65 backdrop-blur-xs overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-[26px] bg-[#FDF2F4] border-2 border-[#D4AF37] shadow-[0_24px_60px_-15px_rgba(12,35,25,0.5)] overflow-hidden text-[#1B4332] my-auto"
      >
        {/* Top Header */}
        <div className="bg-[#1B4332] text-[#FDF2F4] px-5 py-4 border-b border-[#D4AF37]/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-[#0F3124] border border-[#D4AF37]/75 flex items-center justify-center shrink-0 p-1 shadow-sm">
              <UniSocietyLogoMark className="w-full h-full" />
            </span>
            <div className="min-w-0">
              <h2
                id="unisociety-entry-choice-title"
                className="text-sm sm:text-base font-extrabold text-[#F7E3A3] leading-tight"
              >
                เข้าสู่ระบบ UniSociety
              </h2>
              <p className="text-[11px] text-[#FDF2F4]/80 font-medium">
                ยืนยันตัวตนครั้งเดียวจบ • เข้าใช้งานง่าย ไม่ต้องสแกนซ้ำ
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              void handleCancelWaitingRequest();
              onDismiss();
            }}
            aria-label="ปิดหน้าต่างเข้าสู่ระบบเพื่อดูหน้าแรกก่อน"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-[#FDF2F4] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-4">
          {/* Active Waiting State for One-Tap Approve */}
          {activeRequest ? (
            <div className="space-y-4">
              <div className="rounded-2xl bg-white border-2 border-[#D4AF37] p-5 text-center space-y-3 shadow-xs">
                {approvalStatus === 'approved' ? (
                  <>
                    {approvedProfile?.avatarUrl ? (
                      <img
                        src={approvedProfile.avatarUrl}
                        alt={approvedProfile.displayName}
                        className="w-16 h-16 rounded-full object-cover border-2 border-[#D4AF37] mx-auto shadow-md"
                      />
                    ) : (
                      <CheckCircle2 className="w-12 h-12 text-[#1B4332] mx-auto" />
                    )}
                    <h3 className="text-base font-extrabold text-[#1B4332]">
                      อนุมัติสำเร็จ! ยินดีต้อนรับ {approvedProfile?.displayName || 'สมาชิก UniSociety'}
                    </h3>
                    <p className="text-xs text-[#4C6B5D] font-semibold">
                      กำลังเข้าสู่ระบบและจดจำอุปกรณ์นี้ไว้ให้คุณอัตโนมัติ...
                    </p>
                  </>
                ) : approvalStatus === 'denied' ? (
                  <>
                    <XCircle className="w-11 h-11 text-rose-600 mx-auto" />
                    <h3 className="text-sm font-extrabold text-rose-800">
                      คำขอเข้าสู่ระบบถูกปฏิเสธจากอุปกรณ์เดิม
                    </h3>
                    <p className="text-xs text-[#4C6B5D]">
                      หากเป็นคุณที่ต้องการเข้าสู่ระบบ สามารถกดส่งคำขออนุมัติใหม่อีกครั้งได้เลยค่ะ
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleCancelWaitingRequest()}
                      className="min-h-[40px] px-4 rounded-xl bg-[#1B4332] text-[#F7E3A3] border border-[#D4AF37] text-xs font-extrabold cursor-pointer"
                    >
                      ลองส่งคำขออีกครั้ง
                    </button>
                  </>
                ) : approvalStatus === 'expired' ? (
                  <>
                    <Clock className="w-11 h-11 text-[#B88D1D] mx-auto" />
                    <h3 className="text-sm font-extrabold text-[#1B4332]">
                      คำขออนุมัติหมดเวลาแล้ว (ครบ 3 นาที)
                    </h3>
                    <button
                      type="button"
                      onClick={() => void handleCancelWaitingRequest()}
                      className="min-h-[40px] px-4 rounded-xl bg-[#1B4332] text-[#F7E3A3] border border-[#D4AF37] text-xs font-extrabold cursor-pointer"
                    >
                      ส่งคำขออนุมัติใหม่
                    </button>
                  </>
                ) : (
                  <>
                    <div className="mx-auto w-14 h-14 rounded-full bg-[#FDF2F4] border-2 border-[#D4AF37] flex items-center justify-center">
                      <BellRing className="w-7 h-7 text-[#1B4332] animate-pulse" />
                    </div>
                    <h3 className="text-sm sm:text-base font-extrabold text-[#1B4332]">
                      ตรวจสอบการแจ้งเตือนบนอุปกรณ์เดิมของคุณ
                    </h3>
                    <p className="text-xs text-[#1B4332]/85 leading-relaxed">
                      ส่งคำขอสำหรับบัญชี <strong>{activeRequest.accountIdentifier}</strong> ไปยังอุปกรณ์ที่ล็อกอินอยู่แล้ว เพียงกดปุ่ม{' '}
                      <strong>“อนุมัติ (One-Tap Approve)”</strong> ปุ่มเดียว หน้าจอนี้จะเข้าสู่ระบบทันทีโดยไม่ต้องเปิดกล้องหรือสแกนใดๆ ค่ะ
                    </p>
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FDF2F4] border border-[#D4AF37]/80 text-xs font-extrabold text-[#1B4332] tabular-nums">
                      <Clock className="w-3.5 h-3.5 text-[#9C761C]" />
                      <span>รอการกดอนุมัติ ({formatCountdown(secondsLeft)})</span>
                    </div>
                  </>
                )}
              </div>

              {approvalStatus === 'pending' && (
                <button
                  type="button"
                  onClick={() => void handleCancelWaitingRequest()}
                  className="w-full min-h-[42px] rounded-xl bg-white hover:bg-[#FCE4EC] text-[#1B4332] border border-[#EED0D6] text-xs font-extrabold cursor-pointer transition-colors"
                >
                  ยกเลิกและกลับไปเลือกวิธีอื่น
                </button>
              )}
            </div>
          ) : (
            <>
              <p className="text-xs sm:text-[13px] text-[#1B4332]/90 leading-relaxed text-center font-medium">
                {isMobilePhone
                  ? 'ยืนยันตัวตนครั้งแรกเพียงครั้งเดียวจบ — เมื่อผ่านแล้วระบบจะผูกสถานะกับบัญชีถาวร เข้าใช้งานครั้งต่อไปได้ทันทีไม่ต้องสแกนใบหน้าซ้ำค่ะ'
                  : 'เข้าสู่ระบบได้ทันทีเหมือน Facebook — หากเคยยืนยันตัวตนไว้บนมือถือแล้ว กดส่งคำขออนุมัติปุ่มเดียว (One-Tap Approve) โดยไม่ต้องเปิดกล้องหรือสแกนซ้ำค่ะ'}
              </p>

              {/* Facebook-Style One-Tap Approve from Already-Logged-In Device */}
              <div className="rounded-2xl bg-white border-2 border-[#D4AF37]/85 p-4 space-y-3 shadow-2xs">
                <button
                  type="button"
                  onClick={() => setOneTapExpanded((prev) => !prev)}
                  className="w-full flex items-center gap-3 text-left cursor-pointer"
                >
                  <span className="w-10 h-10 rounded-xl bg-[#1B4332] border border-[#D4AF37] flex items-center justify-center shrink-0">
                    <BellRing className="w-5 h-5 text-[#D4AF37]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-extrabold text-[#1B4332] leading-snug">
                      เข้าสู่ระบบจากอุปกรณ์ใหม่ (กดอนุมัติปุ่มเดียว)
                    </p>
                    <p className="text-[11px] text-[#4C6B5D] font-medium mt-0.5">
                      ส่งแจ้งเตือนไปที่เครื่องเดิมที่ล็อกอินอยู่ • One-Tap Approve ไม่ต้องเปิดกล้อง
                    </p>
                  </div>
                </button>

                {oneTapExpanded && (
                  <form onSubmit={(e) => void handleSendOneTapRequest(e)} className="space-y-2.5 pt-2 border-t border-[#F2DFE3]">
                    <label
                      htmlFor="one-tap-account-input"
                      className="block text-[11.5px] font-bold text-[#1B4332]"
                    >
                      ชื่อโปรไฟล์ หรือ @username ที่ล็อกอินอยู่บนอุปกรณ์เดิม
                    </label>
                    <input
                      id="one-tap-account-input"
                      type="text"
                      value={accountInput}
                      onChange={(e) => {
                        setRequestError('');
                        setAccountInput(e.target.value);
                      }}
                      placeholder="เช่น Ramida MoonChai หรือ @username"
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#FDF2F4] border border-[#D4AF37]/80 focus:border-[#1B4332] focus:outline-none text-xs sm:text-sm font-semibold text-[#1B4332]"
                    />
                    {requestError && (
                      <p className="text-[11.5px] font-bold text-rose-700">⚠️ {requestError}</p>
                    )}
                    <button
                      type="submit"
                      disabled={requestSending}
                      className="w-full min-h-[44px] px-4 rounded-xl bg-[#1B4332] hover:bg-[#133325] disabled:opacity-65 text-[#F7E3A3] border border-[#D4AF37] text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      {requestSending ? (
                        <>
                          <RefreshCw className="w-4 h-4 animate-spin" />
                          <span>กำลังส่งการแจ้งเตือน...</span>
                        </>
                      ) : (
                        <>
                          <BellRing className="w-4 h-4 text-[#D4AF37]" />
                          <span>ส่งคำขออนุมัติปุ่มเดียวไปยังอุปกรณ์เดิม</span>
                        </>
                      )}
                    </button>
                  </form>
                )}
              </div>

              {/* Divider */}
              <div className="flex items-center gap-2 text-[11px] font-bold text-[#6E5C49]">
                <span className="h-px flex-1 bg-[#EED0D6]" />
                <span>หรือยืนยันตัวตนครั้งแรก / เข้าสู่ระบบ</span>
                <span className="h-px flex-1 bg-[#EED0D6]" />
              </div>

              {/* One-Time Verification Options */}
              <div className="space-y-2.5">
                {/* Option A: Pi Network Login (One-Time Permanent) */}
                <button
                  type="button"
                  disabled={piLoading}
                  onClick={() => void handlePiLogin()}
                  className="w-full min-h-[56px] px-4 py-3 rounded-2xl bg-[#1B4332] hover:bg-[#133325] text-[#F7E3A3] border-2 border-[#D4AF37] shadow-sm flex items-center gap-3 text-left transition-all active:scale-[0.99] cursor-pointer disabled:opacity-65"
                >
                  <span className="w-9 h-9 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center shrink-0">
                    <BadgeCheck className="w-5 h-5 text-[#D4AF37]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-extrabold text-[#F7E3A3] leading-snug">
                      {piLoading ? 'กำลังเชื่อมต่อ Pi Network...' : 'เข้าสู่ระบบด้วย Pi Network'}
                    </p>
                    <p className="text-[11px] text-[#FDF2F4]/80 font-medium mt-0.5">
                      ยืนยันครั้งเดียวผ่าน Pi Browser • ไม่ต้องสแกนใบหน้า
                    </p>
                  </div>
                </button>

                {piNotice && (
                  <div className="rounded-xl bg-[#FFF7DF] border border-[#D4AF37] px-3.5 py-2.5 text-[11.5px] font-semibold text-[#1B4332] leading-relaxed">
                    🛡️ {piNotice}
                  </div>
                )}

                {/* Option B (Mobile Only): Direct Mobile 3D Face Scan (One-Time Forever) */}
                {isMobilePhone ? (
                  <button
                    type="button"
                    disabled={piLoading}
                    onClick={onSelectHumanFirst}
                    className="w-full min-h-[56px] px-4 py-3 rounded-2xl bg-white hover:bg-[#FFF8F9] text-[#1B4332] border-2 border-[#D4AF37]/75 hover:border-[#D4AF37] shadow-2xs flex items-center gap-3 text-left transition-all active:scale-[0.99] cursor-pointer disabled:opacity-65"
                  >
                    <span className="w-9 h-9 rounded-xl bg-[#FDF2F4] border border-[#D4AF37]/70 flex items-center justify-center shrink-0">
                      <Camera className="w-5 h-5 text-[#1B4332]" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-extrabold text-[#1B4332] leading-snug">
                        สแกนใบหน้าบนมือถือ (ทำครั้งเดียวจบ)
                      </p>
                      <p className="text-[11px] text-[#4C6B5D] font-medium mt-0.5">
                        Zero-PII ไม่บันทึกภาพ • ผูกบัญชีถาวร ไม่ต้องสแกนซ้ำอีก
                      </p>
                    </div>
                  </button>
                ) : (
                  <div className="rounded-xl bg-[#FFFDF9] border border-[#EED0D6] px-3.5 py-2.5 flex items-start gap-2 text-[11.5px] text-[#4C6B5D] leading-relaxed">
                    <Smartphone className="w-4 h-4 text-[#9C761C] shrink-0 mt-0.5" />
                    <span>
                      <strong>เพิ่งสมัครใช้งานครั้งแรก?</strong> เปิด UniSociety บนมือถือเพื่อสแกนใบหน้าหรือเชื่อม Pi Network ครั้งเดียวจบ จากนั้นกลับมาใช้คอมพิวเตอร์ด้วยการกดอนุมัติปุ่มเดียวได้ทันทีค่ะ
                    </span>
                  </div>
                )}

                {/* Option C: Cloud Account Sync (Google Sign-In for already verified cloud accounts) */}
                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={() => void signInWithGoogle()}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white/90 hover:bg-white text-[#1B4332] border border-[#EED0D6] hover:border-[#D4AF37] text-xs font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Cloud className="w-4 h-4 text-[#9C761C]" />
                  <span>
                    {isSigningIn
                      ? 'กำลังเชื่อมต่อบัญชี...'
                      : 'เข้าสู่ระบบด้วยบัญชี Google ที่ซิงก์ไว้ (Cloud Sync)'}
                  </span>
                </button>
              </div>
            </>
          )}

          {/* Footer */}
          <div className="pt-2 border-t border-[#EED0D6] flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#4C6B5D]">
              <Sparkles className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
              <span>พื้นที่สีขาวปลอดภัย Zero-PII</span>
            </span>
            <button
              type="button"
              onClick={() => {
                void handleCancelWaitingRequest();
                onDismiss();
              }}
              className="text-xs font-bold text-[#1B4332] hover:text-[#9C761C] underline underline-offset-4 cursor-pointer"
            >
              ดูหน้าแรกก่อน
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
