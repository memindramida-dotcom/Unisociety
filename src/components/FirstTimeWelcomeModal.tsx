import React, { useEffect, useRef, useState } from 'react';
import { Check, ShieldCheck, Sparkles, Volume2 } from 'lucide-react';
import {
  clearJustAcceptedFlag,
  markLegalConsentAccepted,
} from '../services/PinkTikkyCompanionLifecycle';
import {
  cancelActiveSpeechSynthesis,
  speakWithPinkTikkyVoice,
  unlockMobileSpeechAutoplay,
} from '../services/PinkTikkyVoiceSettings';
import { UniSocietyLogoMark } from './home/HomeEmblems';
import type { LegalTabId } from '../config/legalCharterData';

export interface FirstTimeWelcomeModalProps {
  onAccepted: () => void;
  onOpenLegal?: (tab: LegalTabId) => void;
}

const WELCOME_SPEECH_TEXT =
  'สวัสดีค่ะ Pink Tikky ยินดีต้อนรับสู่ UniSociety พื้นที่สีขาวปลอดภัยสำหรับทุกคนนะคะ สามารถติ๊กยอมรับกฎบัตรพื้นที่สีขาว แล้วกดปุ่มเริ่มใช้งานเพื่อเข้าดูหน้าแรกและเมนูต่างๆ ได้ทันทีเลยค่ะ';

export const FirstTimeWelcomeModal: React.FC<FirstTimeWelcomeModalProps> = ({
  onAccepted,
  onOpenLegal,
}) => {
  const [checked, setChecked] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const hasAttemptedAutoSpeakRef = useRef(false);

  const playWelcomeVoice = () => {
    unlockMobileSpeechAutoplay();
    void speakWithPinkTikkyVoice(WELCOME_SPEECH_TEXT, {
      langOverride: 'th-TH',
      ignoreMute: false,
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
      onError: () => setIsSpeaking(false),
    });
  };

  useEffect(() => {
    if (hasAttemptedAutoSpeakRef.current) return;
    hasAttemptedAutoSpeakRef.current = true;

    const timer = window.setTimeout(() => {
      void speakWithPinkTikkyVoice(WELCOME_SPEECH_TEXT, {
        langOverride: 'th-TH',
        ignoreMute: false,
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
        onError: () => setIsSpeaking(false),
      });
    }, 350);

    return () => {
      window.clearTimeout(timer);
      cancelActiveSpeechSynthesis();
    };
  }, []);

  const handleStartUsing = () => {
    if (!checked) return;
    unlockMobileSpeechAutoplay();
    cancelActiveSpeechSynthesis();
    markLegalConsentAccepted();
    clearJustAcceptedFlag();
    onAccepted();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="unisociety-first-welcome-title"
      className="fixed inset-0 z-[9400] flex items-center justify-center p-4 bg-[#0E291F]/70 backdrop-blur-xs overflow-y-auto"
    >
      <div className="relative w-full max-w-md rounded-[28px] bg-[#FDF2F4] border-2 border-[#D4AF37] shadow-[0_28px_70px_-15px_rgba(12,35,25,0.55)] overflow-hidden text-[#1B4332] my-auto">
        {/* Top Emerald & Gold Header */}
        <div className="bg-gradient-to-br from-[#1B4332] via-[#15392A] to-[#0F2C20] text-[#FDF2F4] px-6 py-5 border-b border-[#D4AF37]/70">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#0B231A] border border-[#D4AF37] flex items-center justify-center shrink-0 p-1.5 shadow-md">
              <UniSocietyLogoMark className="w-full h-full" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-[#F7E3A3]">
                <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Pink Tikky ยินดีต้อนรับ</span>
              </div>
              <h2
                id="unisociety-first-welcome-title"
                className="text-lg sm:text-xl font-extrabold text-white leading-tight mt-0.5"
              >
                ยินดีต้อนรับสู่ UniSociety
              </h2>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {/* Pink Tikky Greeting Bubble */}
          <div className="rounded-2xl bg-white border border-[#EED0D6] p-4 shadow-2xs space-y-3">
            <p className="text-sm text-[#1B4332] leading-relaxed font-medium">
              สวัสดีค่ะ <strong className="text-[#9C761C]">น้อง Pink Tikky</strong> ยินดีต้อนรับสู่{' '}
              <strong>UniSociety</strong> พื้นที่สีขาวปลอดภัย ไม่เก็บข้อมูลส่วนบุคคลดิบ (Zero-PII)
              พร้อมเปิดให้คุณเข้าชม PopSocial, Modern Trade Hub และเมนูต่างๆ ได้ทันทีแบบไม่ต้องล็อกอินก่อนค่ะ
            </p>

            <button
              type="button"
              onClick={playWelcomeVoice}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#FDF2F4] hover:bg-[#FCE4EA] border border-[#D4AF37]/70 text-xs font-bold text-[#1B4332] transition-colors cursor-pointer"
            >
              <Volume2
                className={`w-4 h-4 text-[#C49B33] shrink-0 ${isSpeaking ? 'animate-pulse' : ''}`}
              />
              <span>{isSpeaking ? 'น้อง Pink Tikky กำลังพูด...' : 'ฟังเสียงต้อนรับจากน้อง Pink Tikky'}</span>
            </button>
          </div>

          {/* Single Required Consent Checkbox */}
          <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/90 border border-[#D4AF37]/60 hover:border-[#D4AF37] transition-colors cursor-pointer select-none">
            <span className="relative flex items-center justify-center mt-0.5 shrink-0">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => {
                  unlockMobileSpeechAutoplay();
                  setChecked(e.target.checked);
                }}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-colors ${
                  checked
                    ? 'bg-[#1B4332] border-[#1B4332] text-[#F7E3A3]'
                    : 'bg-white border-[#B9974B]'
                }`}
              >
                {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
              </span>
            </span>
            <span className="text-xs sm:text-[13px] font-bold text-[#1B4332] leading-snug">
              ยอมรับกฎบัตรพื้นที่สีขาวและเงื่อนไขการใช้งาน UniSociety
              {onOpenLegal && (
                <>
                  {' '}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onOpenLegal('privacy');
                    }}
                    className="text-[#9C761C] underline underline-offset-2 font-extrabold hover:text-[#1B4332] cursor-pointer"
                  >
                    (อ่านรายละเอียด)
                  </button>
                </>
              )}
            </span>
          </label>

          {/* Single Primary CTA Button */}
          <button
            type="button"
            disabled={!checked}
            onClick={handleStartUsing}
            className={`w-full min-h-[54px] px-5 py-3.5 rounded-2xl text-base font-extrabold flex items-center justify-center gap-2 transition-all ${
              checked
                ? 'bg-[#1B4332] hover:bg-[#133325] text-[#F7E3A3] border-2 border-[#D4AF37] shadow-md active:scale-[0.99] cursor-pointer'
                : 'bg-[#E5D4D8] text-[#7A6B70] border-2 border-[#D4C0C5] cursor-not-allowed'
            }`}
          >
            <ShieldCheck className="w-5 h-5 shrink-0" />
            <span>เริ่มใช้งาน</span>
          </button>

          <p className="text-center text-[11px] text-[#4C6B5D] font-medium">
            แสดงครั้งแรกครั้งเดียวเท่านั้น · เข้าใช้งานได้ทันทีแบบ Guest Mode
          </p>
        </div>
      </div>
    </div>
  );
};
