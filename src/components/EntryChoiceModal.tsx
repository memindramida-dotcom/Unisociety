import React, { useState } from 'react';
import { BadgeCheck, Camera, ShieldCheck, Sparkles, X } from 'lucide-react';
import { loginWithPi, type PiUserSession } from '../utils/piIntegration';
import {
  clearJustAcceptedFlag,
  markLegalConsentAccepted,
} from '../services/PinkTikkyCompanionLifecycle';

export interface EntryChoiceModalProps {
  /** Called immediately after Pi Login succeeds (skips face scan) */
  onPiLoginSuccess: (session: PiUserSession) => void;
  /** Called when a general user chooses Human-First face verification */
  onSelectHumanFirst: () => void;
  /** Allows viewing the UniSociety Home screen & preview freely before entering */
  onDismiss: () => void;
}

/**
 * Clean 2-Option Entry Choice Modal for UniSociety:
 * 1. Pi Network Login (skips face scan and enters immediately)
 * 2. Human-First Face Liveness Verification (for general users without Pi)
 *
 * Strictly Zero-PII — zero Facebook, Google, or Gmail login buttons.
 */
export const EntryChoiceModal: React.FC<EntryChoiceModalProps> = ({
  onPiLoginSuccess,
  onSelectHumanFirst,
  onDismiss,
}) => {
  const [piLoading, setPiLoading] = useState(false);
  const [piNotice, setPiNotice] = useState<string>('');

  const handlePiLogin = async () => {
    if (piLoading) return;
    setPiLoading(true);
    setPiNotice('');
    try {
      const result = await loginWithPi();
      if (result.user.isFallback || !result.user.verified) {
        // Strict Security: NEVER allow simulated fallback outside Pi Browser to bypass Face Liveness
        setPiNotice(
          'ตรวจพบว่าเปิดอยู่นอกแอป Pi Browser จึงยังไม่สามารถยืนยันบัญชี Pi จริงได้ กรุณากด "สแกนใบหน้ายืนยันความเป็นมนุษย์ (3 มิติ)" ด้านล่าง หรือเปิดลิงก์นี้ผ่าน Pi Browser ค่ะ'
        );
        return;
      }
      markLegalConsentAccepted();
      clearJustAcceptedFlag();
      onPiLoginSuccess(result.user);
    } finally {
      setPiLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="unisociety-entry-choice-title"
      onClick={onDismiss}
      className="fixed inset-0 z-[9500] flex items-center justify-center p-4 bg-[#1B4332]/55 backdrop-blur-xs overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-[26px] bg-[#FDF2F4] border-2 border-[#D4AF37] shadow-[0_24px_60px_-15px_rgba(12,35,25,0.5)] overflow-hidden text-[#1B4332] my-auto"
      >
        {/* Top Header */}
        <div className="bg-[#1B4332] text-[#FDF2F4] px-5 py-4 border-b border-[#D4AF37]/60 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#D4AF37]" />
            </span>
            <div className="min-w-0">
              <h2
                id="unisociety-entry-choice-title"
                className="text-sm sm:text-base font-extrabold text-[#F7E3A3] leading-tight"
              >
                เลือกทางเข้าสู่พื้นที่ปลอดภัย UniSociety
              </h2>
              <p className="text-[11px] text-[#FDF2F4]/80 font-medium">
                Zero-PII · ข้อมูลเป็นของคุณ 100%
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="ปิดหน้าต่างเลือกทางเข้าเพื่อดูหน้าแรกก่อน"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-[#FDF2F4] flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body with STRICTLY 2 Clear Choices */}
        <div className="p-5 sm:p-6 space-y-4">
          <p className="text-xs sm:text-[13px] text-[#1B4332]/90 leading-relaxed text-center font-medium">
            เลือกวิธีเข้าใช้งานที่สะดวกสำหรับคุณ — หากมีบัญชี Pi Network สามารถเข้าใช้งานได้ทันทีโดยไม่ต้องสแกนใบหน้า หรือเลือกยืนยันความเป็นมนุษย์เฉพาะในเครื่องสำหรับผู้ใช้งานทั่วไป
          </p>

          <div className="space-y-3">
            {/* Option 1: Pi Network Login (skips face scan) */}
            <button
              type="button"
              disabled={piLoading}
              onClick={() => void handlePiLogin()}
              className="w-full min-h-[60px] px-4 py-3.5 rounded-2xl bg-[#1B4332] hover:bg-[#133325] text-[#F7E3A3] border-2 border-[#D4AF37] shadow-md flex items-center gap-3.5 text-left transition-all active:scale-[0.99] cursor-pointer disabled:opacity-65"
            >
              <span className="w-10 h-10 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center shrink-0">
                <BadgeCheck className="w-5 h-5 text-[#D4AF37]" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm sm:text-[15px] font-extrabold text-[#F7E3A3] leading-snug">
                  {piLoading ? 'กำลังเชื่อมต่อ Pi Network...' : 'เข้าสู่ระบบด้วย Pi (Pi Network)'}
                </p>
                <p className="text-[11px] text-[#FDF2F4]/80 font-medium mt-0.5">
                  เข้าใช้งานได้ทันทีเมื่อเปิดผ่าน Pi Browser (Pi KYC จริง)
                </p>
              </div>
            </button>

            {piNotice && (
              <div className="rounded-xl bg-[#FFF7DF] border border-[#D4AF37] px-3.5 py-2.5 text-[11.5px] font-semibold text-[#1B4332] leading-relaxed">
                🛡️ {piNotice}
              </div>
            )}

            {/* Option 2: Human-First Face Verification (General Users) */}
            <button
              type="button"
              disabled={piLoading}
              onClick={onSelectHumanFirst}
              className="w-full min-h-[60px] px-4 py-3.5 rounded-2xl bg-white hover:bg-[#FFF8F9] text-[#1B4332] border-2 border-[#D4AF37]/75 hover:border-[#D4AF37] shadow-xs flex items-center gap-3.5 text-left transition-all active:scale-[0.99] cursor-pointer disabled:opacity-65"
            >
              <span className="w-10 h-10 rounded-xl bg-[#FDF2F4] border border-[#D4AF37]/70 flex items-center justify-center shrink-0">
                <Camera className="w-5 h-5 text-[#1B4332]" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm sm:text-[15px] font-extrabold text-[#1B4332] leading-snug">
                  สแกนใบหน้ายืนยันความเป็นมนุษย์ (Human-First)
                </p>
                <p className="text-[11px] text-[#4C6B5D] font-medium mt-0.5">
                  สำหรับผู้ใช้งานทั่วไป • ตรวจสอบเฉพาะในเครื่อง ไม่บันทึกภาพ
                </p>
              </div>
            </button>
          </div>

          <div className="pt-2 border-t border-[#EED0D6] flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#4C6B5D]">
              <Sparkles className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
              <span>พื้นที่สีขาวปลอดภัย ไร้บอท</span>
            </span>
            <button
              type="button"
              onClick={onDismiss}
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
