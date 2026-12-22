import React, { useState } from 'react';
import { BadgeCheck, Loader2, Sparkles, X } from 'lucide-react';
import { loginWithPi, type PiUserSession } from '../utils/piIntegration';
import {
  clearJustAcceptedFlag,
  markLegalConsentAccepted,
} from '../services/PinkTikkyCompanionLifecycle';
import { savePermanentVerifiedAccount } from '../utils/mobileVerifyClient';
import { useAccountSync } from '../context/AccountSyncContext';
import { UniSocietyLogoMark } from './home/HomeEmblems';

export const OPEN_LOGIN_MODAL_EVENT = 'unisociety-open-login-modal';

export function openLoginModal(reason?: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<{ reason?: string }>(OPEN_LOGIN_MODAL_EVENT, {
      detail: { reason },
    })
  );
}

export interface EntryChoiceModalProps {
  /** Called immediately after Pi Login succeeds */
  onPiLoginSuccess: (session: PiUserSession) => void;
  /** Called immediately after Google Sign-In succeeds */
  onGoogleLoginSuccess: () => void;
  /** Allows closing the login modal cleanly */
  onDismiss: () => void;
  /** Optional contextual message when prompted by an identity-required action */
  reason?: string;
}

const GoogleGIcon: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.51 5.51 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.57-5.15 3.57-8.65Z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.1A12 12 0 0 0 12 24Z"
    />
    <path
      fill="#FBBC05"
      d="M5.29 14.29A7.2 7.2 0 0 1 4.91 12c0-.79.14-1.56.38-2.29V6.61H1.29A12 12 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l4-3.1Z"
    />
    <path
      fill="#EA4335"
      d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76Z"
    />
  </svg>
);

/**
 * Simplified 2-Button Login Modal for UniSociety:
 * 1. Pi Network Sign-In (Pi Authentication SDK for Pi Browser users)
 * 2. Google Account Sign-In (1-Click OAuth Popup with email selector)
 */
export const EntryChoiceModal: React.FC<EntryChoiceModalProps> = ({
  onPiLoginSuccess,
  onGoogleLoginSuccess,
  onDismiss,
  reason,
}) => {
  const { signInWithGoogle, isSigningIn, syncError, clearSyncError } = useAccountSync();
  const [piLoading, setPiLoading] = useState(false);
  const [piNotice, setPiNotice] = useState<string>('');

  const handlePiLogin = async () => {
    if (piLoading || isSigningIn) return;
    setPiLoading(true);
    setPiNotice('');
    clearSyncError();
    try {
      const result = await loginWithPi();
      if (!result.ok || !result.user || result.user.isFallback) {
        setPiNotice(
          result.errorMessage ||
            'กำลังใช้งานนอกแอป Pi Browser — สามารถเลือก "เข้าสู่ระบบด้วยบัญชี Google" ด้านล่าง หรือเปิดผ่านแอป Pi Browser ได้ค่ะ'
        );
        return;
      }
      const isServerVerified = result.user.serverVerified === true && result.user.verified === true;
      if (isServerVerified) {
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
      }
      markLegalConsentAccepted();
      clearJustAcceptedFlag();
      onPiLoginSuccess(result.user);
    } finally {
      setPiLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (isSigningIn || piLoading) return;
    setPiNotice('');
    clearSyncError();
    const ok = await signInWithGoogle();
    if (ok) {
      markLegalConsentAccepted();
      clearJustAcceptedFlag();
      onGoogleLoginSuccess();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="unisociety-entry-choice-title"
      onClick={onDismiss}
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
                เลือกวิธีเข้าสู่ระบบที่สะดวกได้ทันทีในคลิกเดียว
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="ปิดหน้าต่างเข้าสู่ระบบ"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-[#FDF2F4] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body — 2 Clean Sign-In Buttons Only */}
        <div className="p-5 sm:p-6 space-y-3.5">
          {reason && (
            <div className="rounded-xl bg-[#FFF7DF] border border-[#D4AF37]/80 px-3.5 py-2.5 text-xs font-bold text-[#1B4332] leading-relaxed">
              ✨ {reason}
            </div>
          )}

          {/* Button 1: Pi Network Login */}
          <button
            type="button"
            disabled={piLoading || isSigningIn}
            onClick={() => void handlePiLogin()}
            className="w-full min-h-[60px] px-4 py-3.5 rounded-2xl bg-[#1B4332] hover:bg-[#133325] text-[#F7E3A3] border-2 border-[#D4AF37] shadow-sm flex items-center gap-3.5 text-left transition-all active:scale-[0.99] cursor-pointer disabled:opacity-65"
          >
            <span className="w-10 h-10 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center shrink-0">
              {piLoading ? (
                <Loader2 className="w-5 h-5 text-[#D4AF37] animate-spin" />
              ) : (
                <BadgeCheck className="w-5 h-5 text-[#D4AF37]" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm sm:text-[15px] font-extrabold text-[#F7E3A3] leading-snug">
                {piLoading ? 'กำลังเชื่อมต่อ Pi Network...' : 'เข้าสู่ระบบด้วย Pi Network'}
              </p>
              <p className="text-[11px] text-[#FDF2F4]/80 font-medium mt-0.5">
                สำหรับผู้ใช้งานบนแอป Pi Browser (เชื่อมต่อ Pi SDK อัตโนมัติ)
              </p>
            </div>
          </button>

          {piNotice && (
            <div className="rounded-xl bg-[#FFF7DF] border border-[#D4AF37] px-3.5 py-2.5 text-[11.5px] font-semibold text-[#1B4332] leading-relaxed">
              🛡️ {piNotice}
            </div>
          )}

          {/* Button 2: Google Account Login (1-Click OAuth Popup) */}
          <button
            type="button"
            disabled={isSigningIn || piLoading}
            onClick={() => void handleGoogleLogin()}
            className="w-full min-h-[60px] px-4 py-3.5 rounded-2xl bg-white hover:bg-[#FFF9FA] text-[#1B4332] border-2 border-[#D4AF37]/80 hover:border-[#D4AF37] shadow-2xs flex items-center gap-3.5 text-left transition-all active:scale-[0.99] cursor-pointer disabled:opacity-65"
          >
            <span className="w-10 h-10 rounded-xl bg-[#FDF2F4] border border-[#EED0D6] flex items-center justify-center shrink-0">
              {isSigningIn ? (
                <Loader2 className="w-5 h-5 text-[#1B4332] animate-spin" />
              ) : (
                <GoogleGIcon className="w-5 h-5" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm sm:text-[15px] font-extrabold text-[#1B4332] leading-snug">
                {isSigningIn ? 'กำลังเปิดหน้าต่างเลือกบัญชี Google...' : 'เข้าสู่ระบบด้วยบัญชี Google'}
              </p>
              <p className="text-[11px] text-[#4C6B5D] font-medium mt-0.5">
                เลือกอีเมลที่มีอยู่ในเครื่องได้ทันทีในคลิกเดียว ไม่ต้องพิมพ์
              </p>
            </div>
          </button>

          {syncError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-[11.5px] font-semibold text-rose-800 leading-relaxed">
              {syncError}
            </div>
          )}

          {/* Footer */}
          <div className="pt-2.5 border-t border-[#EED0D6] flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#4C6B5D]">
              <Sparkles className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
              <span>พื้นที่สีขาวปลอดภัย Zero-PII</span>
            </span>
            <button
              type="button"
              onClick={onDismiss}
              className="text-xs font-bold text-[#1B4332] hover:text-[#9C761C] underline underline-offset-4 cursor-pointer"
            >
              ใช้งานต่อโดยยังไม่เข้าสู่ระบบ
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
