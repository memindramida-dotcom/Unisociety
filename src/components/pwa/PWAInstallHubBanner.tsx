import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  MonitorSmartphone,
  ShieldCheck,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { useUniSocietyMeshHub } from '../../services/UniSocietyMeshHub';

export const PWA_DISMISSED_STORAGE_KEY = 'unisociety_pwa_dismissed';

export function isPwaPromptDismissed(): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(PWA_DISMISSED_STORAGE_KEY) === 'true';
    }
  } catch {
    // Ignore storage access errors safely
  }
  return false;
}

export function markPwaPromptDismissed(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(PWA_DISMISSED_STORAGE_KEY, 'true');
    }
  } catch {
    // Ignore storage access errors safely
  }
}

function isEmbeddedOrInAppBrowser(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    // Suppress auto-popup inside iframes (such as Google AI Studio Preview)
    if (window.self !== window.top) {
      return true;
    }
  } catch {
    return true;
  }

  const ua = (typeof navigator !== 'undefined' ? navigator.userAgent : '') || '';
  if (
    /FBAN|FBAV|Instagram|Line\/|MicroMessenger|WeChat|TikTok|BytedanceWebview|PiBrowser|Snapchat|Twitter|wv\)|; wv\b/i.test(
      ua
    )
  ) {
    return true;
  }

  return false;
}

export const PWAInstallHubBanner: React.FC = () => {
  const { isInstallable, isInstalled, isMobileDevice, install } = usePWAInstall();
  const { hub, grantHubConsent } = useUniSocietyMeshHub();

  const [dismissed, setDismissed] = useState<boolean>(() => isPwaPromptDismissed());
  const [suppressedEnv] = useState<boolean>(() => isEmbeddedOrInAppBrowser());
  const [confirmToast, setConfirmToast] = useState<string | null>(null);
  const [installing, setInstalling] = useState(false);

  // If the app is already installed in standalone mode, persist dismissed flag so popup never returns
  useEffect(() => {
    if (isInstalled && !dismissed) {
      setDismissed(true);
      markPwaPromptDismissed();
    }
  }, [dismissed, isInstalled]);

  const showToast = (text: string) => {
    setConfirmToast(text);
    window.setTimeout(() => {
      setConfirmToast((current) => (current === text ? null : current));
    }, 4500);
  };

  const handleDismissPermanently = () => {
    setDismissed(true);
    markPwaPromptDismissed();
  };

  const handleDownloadAndInstall = async () => {
    if (installing || !isInstallable) return;
    setInstalling(true);
    try {
      grantHubConsent();
      const outcome = await install();
      // Record dismissed/installed permanently in localStorage so popup never nags again
      setDismissed(true);
      markPwaPromptDismissed();

      if (outcome === 'accepted') {
        showToast('กำลังติดตั้งแอป UniSociety ลงหน้าจอเรียบร้อยค่ะ');
      } else {
        showToast('บันทึกค่าเรียบร้อยค่ะ สามารถกดติดตั้งแอปเองได้ทุกเมื่อในการ์ด Hub สแตนด์บาย');
      }
    } finally {
      setInstalling(false);
    }
  };

  // STRICT GATE:
  // Show popup ONLY when browser natively supports beforeinstallprompt (isInstallable === true),
  // NOT already in standalone mode, NOT dismissed before, and NOT inside AI Studio preview / In-App Browser.
  const canShowInstallPrompt =
    isInstallable && !isInstalled && !dismissed && !suppressedEnv;

  const showMobileInstallModal = canShowInstallPrompt && isMobileDevice;
  const showDesktopRelayCard = canShowInstallPrompt && !isMobileDevice;

  return (
    <>
      {/* Non-intrusive Offline Local status toast (visible only when offline) */}
      {!hub.isOnline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-[88] flex items-center gap-2 rounded-full border border-[#D4AF37]/60 bg-[#0B211A]/95 px-3.5 py-1.5 text-[11px] font-semibold text-[#F6DE92] shadow-lg backdrop-blur-md"
        >
          <WifiOff className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span>โหมดออฟไลน์ — กำลังใช้ข้อมูลแคชในเครื่อง</span>
          {hub.pendingSyncCount > 0 && (
            <span className="rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[10px] text-amber-200">
              รอซิงก์ {hub.pendingSyncCount}
            </span>
          )}
        </div>
      )}

      {/* Confirmation feedback toast */}
      {confirmToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[86px] lg:bottom-5 left-3 right-3 sm:left-4 sm:right-auto sm:max-w-[380px] z-[86] flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-[#0B211A]/95 px-3.5 py-2.5 text-xs font-medium text-emerald-100 shadow-xl backdrop-blur-md"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="leading-snug">{confirmToast}</span>
        </div>
      )}

      {/* Mobile App Install Modal (ONLY when beforeinstallprompt is active & not standalone/preview/dismissed) */}
      {showMobileInstallModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="unisociety-install-modal-title"
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/72 p-4 backdrop-blur-sm"
          onClick={handleDismissPermanently}
        >
          <div
            className="relative w-full max-w-[372px] overflow-hidden rounded-3xl border border-[#D4AF37]/70 bg-gradient-to-b from-[#115037] via-[#0C3525] to-[#081C15] text-[#F8F3E1] shadow-[0_24px_64px_rgba(0,0,0,0.65)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#A67E23] via-[#FFF0B8] to-[#A67E23]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-16 left-1/2 h-40 w-64 -translate-x-1/2 rounded-full bg-[#D4AF37]/20 blur-3xl"
            />

            <button
              type="button"
              onClick={handleDismissPermanently}
              aria-label="ปิดหน้าต่างติดตั้งแอป"
              className="absolute right-3.5 top-3.5 z-10 rounded-full p-1.5 text-[#CBE0D4] hover:bg-white/10 hover:text-white transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="relative px-6 pt-7 pb-5">
              <div className="flex flex-col items-center text-center">
                <div className="relative">
                  <div
                    aria-hidden="true"
                    className="absolute -inset-1.5 rounded-[22px] bg-gradient-to-tr from-[#A67E23]/60 via-[#FFF0B8]/70 to-[#D4AF37]/60 blur-xs"
                  />
                  <img
                    src="/pwa-512x512.png"
                    alt="โลโก้ UniSociety"
                    className="relative h-20 w-20 rounded-2xl border border-[#F6DE92]/75 object-cover shadow-xl"
                  />
                </div>

                <div className="mt-3.5 inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/40 bg-[#081C15]/60 px-3 py-0.5 text-[10px] font-semibold tracking-wide text-[#F6DE92]">
                  <Sparkles className="w-3 h-3 text-[#F6DE92]" />
                  <span>UNISOCIETY STANDALONE APP</span>
                </div>

                <h2
                  id="unisociety-install-modal-title"
                  className="mt-2.5 font-serif text-xl font-bold tracking-wide text-[#FFF4CC]"
                >
                  ยินดีต้อนรับสู่ UniSociety
                </h2>
              </div>

              <div className="mt-3 text-center">
                <p className="text-[13.5px] leading-relaxed text-[#E6F1EB]">
                  ดาวน์โหลดแอป UniSociety ลงหน้าจอมือถือ เพื่อใช้งานได้ลื่นไหลทั้งออนไลน์และออฟไลน์
                </p>

                <button
                  type="button"
                  disabled={installing}
                  onClick={() => void handleDownloadAndInstall()}
                  className="mt-5 w-full min-h-[50px] inline-flex items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#FFF0B8] via-[#DFBA52] to-[#C69527] px-5 py-3.5 text-[15px] font-bold text-[#0B211A] shadow-[0_10px_28px_rgba(212,175,55,0.38)] hover:brightness-105 active:scale-[0.985] transition cursor-pointer disabled:opacity-65"
                >
                  <Download className="w-5 h-5 shrink-0 stroke-[2.4]" />
                  <span>ดาวน์โหลดและติดตั้งทันที</span>
                </button>

                <p className="mt-2.5 flex items-center justify-center gap-1.5 text-[11px] text-emerald-200/85">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                  <span>ติดตั้งตรงลงหน้าจอ ไม่ต้องผ่านสโตร์ • ปลอดภัยแบบ Zero-PII</span>
                </p>
              </div>

              <div className="mt-4 flex justify-end border-t border-white/10 pt-3">
                <button
                  type="button"
                  onClick={handleDismissPermanently}
                  className="text-[11.5px] font-medium text-[#B8D1C4] hover:text-[#FFF0B8] underline-offset-4 hover:underline transition cursor-pointer"
                >
                  ข้าม / ไม่แสดงอีก
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Compact Desktop Install Card (ONLY when beforeinstallprompt is active & not standalone/preview/dismissed) */}
      {showDesktopRelayCard && (
        <aside
          aria-label="ติดตั้งแอป UniSociety บนคอมพิวเตอร์และเปิดโหนดสำรอง"
          className="fixed bottom-5 left-4 w-[364px] z-[84] rounded-2xl border border-[#D4AF37]/60 bg-gradient-to-br from-[#0E3F2C]/97 via-[#0B2A1F]/97 to-[#081A14]/97 p-3.5 text-[#F8F3E1] shadow-[0_14px_36px_rgba(0,0,0,0.45)] backdrop-blur-md"
        >
          <div className="flex items-start gap-2.5">
            <img
              src="/pwa-192x192.png"
              alt="UniSociety"
              className="w-10 h-10 rounded-xl border border-[#D4AF37]/50 shadow-sm shrink-0 object-cover"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#F6DE92] truncate">
                  UniSociety Desktop &amp; Offline Hub
                </span>
                <button
                  type="button"
                  onClick={handleDismissPermanently}
                  aria-label="ปิดแถบแนะนำ"
                  className="p-1 -mr-1 -mt-1 rounded-lg text-[#C9D8CF] hover:text-white hover:bg-white/10 transition cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[#D8E5DD]">
                ติดตั้ง UniSociety ลงเครื่องเพื่อใช้งานลื่นไหลทั้งออนไลน์และออฟไลน์ พร้อมเปิดสถานะโหนดสำรองแบบ Zero-PII
              </p>
              <p className="mt-1 flex items-center gap-1 text-[10px] text-emerald-300/90">
                <MonitorSmartphone className="w-3 h-3 shrink-0" />
                <span>รองรับโหนดคอมพิวเตอร์สำรอง (Desktop Relay)</span>
              </p>
            </div>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={installing}
              onClick={() => void handleDownloadAndInstall()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FFF0B8] via-[#DFBA52] to-[#C69527] px-3 py-2 text-[11px] font-bold text-[#0B211A] shadow-md hover:brightness-105 transition cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>ดาวน์โหลดและติดตั้งทันที</span>
            </button>
            <button
              type="button"
              onClick={handleDismissPermanently}
              className="rounded-xl border border-white/15 bg-white/5 px-2.5 py-2 text-[10.5px] font-medium text-[#D2DFD7] hover:bg-white/10 transition cursor-pointer shrink-0"
            >
              ไม่แสดงอีก
            </button>
          </div>
        </aside>
      )}
    </>
  );
};
