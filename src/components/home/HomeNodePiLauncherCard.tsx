import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Bell,
  BellRing,
  Cpu,
  RotateCw,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { useAppLanguage } from '../../context/AppLanguageContext';
import { useAccessibility } from '../../context/AccessibilityContext';

const RELAY_CYCLE_KEY = 'unisociety_relay_cycle_24h_v2';
const NODE_ALERT_KEY = 'unisociety_node_alert_before_end_v1';
const CYCLE_DURATION_MS = 24 * 60 * 60 * 1000;

interface HomeNodePiLauncherCardProps {
  onOpenNodeDashboard?: () => void;
}

interface StoredRelayCycle {
  isActive: boolean;
  cycleStartTime: number;
  uptimeSeconds: number;
  relayedCount: number;
  currentScore: number;
  totalEarned: number;
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(key);
      if (raw) return JSON.parse(raw) as T;
    }
  } catch {
    // Ignore storage access errors in private browsing / restricted environments
  }
  return fallback;
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, JSON.stringify(value));
    }
  } catch {
    // Ignore quota overflow safely
  }
}

function loadInitialCycle(): StoredRelayCycle {
  const defaultState: StoredRelayCycle = {
    isActive: true,
    cycleStartTime: Date.now(),
    uptimeSeconds: 0,
    relayedCount: 0,
    currentScore: 0,
    totalEarned: 0,
  };
  const stored = safeReadJson<Partial<StoredRelayCycle> | null>(RELAY_CYCLE_KEY, null);
  if (!stored || typeof stored !== 'object') {
    safeWriteJson(RELAY_CYCLE_KEY, defaultState);
    return defaultState;
  }
  const cycleStartTime =
    typeof stored.cycleStartTime === 'number' && stored.cycleStartTime > 0
      ? stored.cycleStartTime
      : Date.now();
  const expired = Date.now() - cycleStartTime >= CYCLE_DURATION_MS;
  return {
    isActive: Boolean(stored.isActive) && !expired,
    cycleStartTime,
    uptimeSeconds: typeof stored.uptimeSeconds === 'number' ? stored.uptimeSeconds : 0,
    relayedCount: typeof stored.relayedCount === 'number' ? stored.relayedCount : 0,
    currentScore: typeof stored.currentScore === 'number' ? stored.currentScore : 0,
    totalEarned: typeof stored.totalEarned === 'number' ? stored.totalEarned : 0,
  };
}

function formatCountdown(startTime: number, isActive: boolean): string {
  if (!isActive || startTime <= 0) return '00:00:00';
  const remainingMs = Math.max(0, CYCLE_DURATION_MS - (Date.now() - startTime));
  const totalSec = Math.floor(remainingMs / 1000);
  const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export const HomeNodePiLauncherCard: React.FC<HomeNodePiLauncherCardProps> = ({
  onOpenNodeDashboard,
}) => {
  const { appLang } = useAppLanguage();
  const { announce } = useAccessibility();
  const isThai = appLang === 'th';

  const [cycle, setCycle] = useState<StoredRelayCycle>(() => loadInitialCycle());
  const [countdown, setCountdown] = useState<string>(() =>
    formatCountdown(cycle.cycleStartTime, cycle.isActive)
  );
  const [alertEnabled, setAlertEnabled] = useState<boolean>(() =>
    Boolean(safeReadJson<boolean>(NODE_ALERT_KEY, false))
  );
  const [toastMsg, setToastMsg] = useState<string>('');
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToastMsg('');
      toastTimerRef.current = null;
    }, 3200);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!cycle.isActive) {
      setCountdown('00:00:00');
      return;
    }

    const updateTick = () => {
      const elapsed = Date.now() - cycle.cycleStartTime;
      if (elapsed >= CYCLE_DURATION_MS) {
        setCycle((prev) => {
          const next: StoredRelayCycle = {
            ...prev,
            isActive: false,
            totalEarned: Number((prev.totalEarned + prev.currentScore).toFixed(4)),
            currentScore: 0,
            uptimeSeconds: 0,
          };
          safeWriteJson(RELAY_CYCLE_KEY, next);
          return next;
        });
        setCountdown('00:00:00');
        return;
      }
      setCountdown(formatCountdown(cycle.cycleStartTime, true));
    };

    updateTick();
    const timer = setInterval(updateTick, 1000);
    return () => clearInterval(timer);
  }, [cycle.isActive, cycle.cycleStartTime]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === RELAY_CYCLE_KEY) {
        setCycle(loadInitialCycle());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const handleRestartNodeMining = () => {
    const next: StoredRelayCycle = {
      ...cycle,
      isActive: true,
      cycleStartTime: Date.now(),
      uptimeSeconds: 0,
      currentScore: 0,
    };
    setCycle(next);
    safeWriteJson(RELAY_CYCLE_KEY, next);
    setCountdown('24:00:00');
    const msg = isThai
      ? 'เริ่มรอบขุดโหนด 24 ชม. ใหม่เรียบร้อยแล้วค่ะ'
      : 'Started a fresh 24h Node Mining cycle.';
    showToast(msg);
    announce(msg);
  };

  const handleToggleAlertBeforeEnd = () => {
    const nextEnabled = !alertEnabled;
    setAlertEnabled(nextEnabled);
    safeWriteJson(NODE_ALERT_KEY, nextEnabled);

    if (
      nextEnabled &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'default'
    ) {
      void Notification.requestPermission().catch(() => {
        // Ignore permission prompt failures cleanly
      });
    }

    const msg = nextEnabled
      ? isThai
        ? 'เปิดแจ้งเตือนก่อนหมดรอบ 24 ชม. แล้วค่ะ'
        : 'Cycle reminder enabled before 24h ends.'
      : isThai
        ? 'ปิดการแจ้งเตือนก่อนหมดรอบแล้วค่ะ'
        : 'Cycle reminder turned off.';
    showToast(msg);
    announce(msg);
  };

  return (
    <section
      aria-label={isThai ? 'ศูนย์ควบคุมโหนดและทางลัด Pi ทางการ' : 'UniSociety Node Mining & Official Pi Hub'}
      className="relative rounded-[20px] sm:rounded-[24px] border-[2.5px] border-[#C49E48] bg-gradient-to-br from-[#144230] via-[#0E3325] to-[#081F16] shadow-[0_14px_30px_-14px_rgba(32,26,12,0.45)] p-3 sm:p-4 text-white overflow-hidden"
    >
      {/* Subtle gold inner top highlight matching emerald-gold pillar cards */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#F6DE92]/60 to-transparent"
      />

      <div className="relative z-10 flex flex-col gap-2.5 sm:gap-3">
        {/* 1. UniSociety Node Mining Alert — Compact Status + 50/50 Buttons + Bell */}
        <div className="rounded-2xl bg-[#0A261B]/80 border border-[#D4AF37]/45 px-3 py-2.5 sm:px-3.5 sm:py-2.5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-gradient-to-br from-[#D4AF37]/25 to-[#0E4D34] border border-[#DFBA56]/60 flex items-center justify-center shrink-0">
                <Cpu className="w-4 h-4 text-[#F6DE92]" />
              </span>
              <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    cycle.isActive
                      ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)] animate-pulse'
                      : 'bg-amber-400'
                  }`}
                />
                <span className="text-xs sm:text-[13px] font-bold text-[#F6DE92] leading-tight">
                  {cycle.isActive
                    ? isThai
                      ? 'โหนด Online (รอบ 24 ชม.)'
                      : 'Node Online (24h Cycle)'
                    : isThai
                      ? 'รอบโหนดครบแล้ว · กดเริ่มใหม่'
                      : 'Cycle Ended · Restart'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-[#D5E8DE] shrink-0">
              <span className="hidden xs:inline">{isThai ? 'เหลือเวลา' : 'Left'}:</span>
              <span className="font-mono font-bold text-white tabular-nums tracking-wider">
                {countdown}
              </span>
            </div>
          </div>

          {/* Compact 50% / 50% Button Pair + Bell Alert Button */}
          <div className="flex items-center gap-2">
            <div className="grid grid-cols-2 gap-2 flex-1 min-w-0">
              {/* Left 50% (Metallic Gold): Restart Node Mining */}
              <button
                type="button"
                onClick={handleRestartNodeMining}
                className="min-h-[34px] sm:min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl btn-gold-foil text-[#102F24] text-[11.5px] sm:text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm hover:brightness-105 active:scale-[0.985] transition-all cursor-pointer truncate"
              >
                <RotateCw className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {isThai ? 'กดเริ่มขุดโหนดใหม่' : 'Restart Mining'}
                </span>
              </button>

              {/* Right 50% (Deep Emerald + Gold Border): Open Our Node Dashboard */}
              <button
                type="button"
                onClick={() => {
                  announce(isThai ? 'เปิดแผงควบคุมโหนดของเรา' : 'Opening Our Node Dashboard');
                  onOpenNodeDashboard?.();
                }}
                className="min-h-[34px] sm:min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#0E4D34] hover:bg-[#136143] border border-[#D4AF37]/80 hover:border-[#F6DE92] text-[#F6DE92] text-[11.5px] sm:text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.985] transition-all cursor-pointer truncate"
              >
                <Server className="w-3.5 h-3.5 text-[#F6DE92] shrink-0" />
                <span className="truncate">{isThai ? 'โหนดของเรา' : 'Our Node'}</span>
              </button>
            </div>

            {/* Bell Notification Toggle neatly beside the pair */}
            <button
              type="button"
              onClick={handleToggleAlertBeforeEnd}
              aria-pressed={alertEnabled}
              aria-label={isThai ? 'ตั้งแจ้งเตือนก่อนหมดรอบ' : 'Toggle cycle reminder'}
              title={isThai ? 'ตั้งแจ้งเตือนก่อนหมดรอบ' : 'Remind before cycle ends'}
              className={`w-[34px] h-[34px] sm:w-[36px] sm:h-[36px] rounded-xl border inline-flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                alertEnabled
                  ? 'bg-[#D4AF37]/25 border-[#F6DE92]/85 text-[#F6DE92]'
                  : 'bg-white/[0.07] hover:bg-white/[0.14] border-[#D4AF37]/45 text-[#DFBA56]'
              }`}
            >
              {alertEnabled ? (
                <BellRing className="w-4 h-4 text-[#F6DE92]" />
              ) : (
                <Bell className="w-4 h-4 text-[#DFBA56]" />
              )}
            </button>
          </div>

          {toastMsg && (
            <p className="text-[11px] text-emerald-300 font-medium leading-tight">
              ✓ {toastMsg}
            </p>
          )}
        </div>

        {/* 2 & 3. Official Pi Network App & Official Pi Browser Shortcuts (User-Attached Logo Images) */}
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
          {/* 2. Pi Network App (Official) */}
          <a
            href="https://minepi.com/"
            target="_blank"
            rel="noopener noreferrer"
            aria-label={
              isThai
                ? 'เปิด Pi Network App (Official) เว็บไซต์ทางการ minepi.com'
                : 'Open Official Pi Network App (minepi.com)'
            }
            className="group rounded-2xl bg-white/[0.07] hover:bg-white/[0.13] active:scale-[0.985] border border-[#D4AF37]/45 hover:border-[#F6DE92]/85 px-2.5 py-2 sm:px-3.5 sm:py-2.5 flex items-center justify-between gap-2 transition-all"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white border border-[#DFBA56]/75 shadow-[0_3px_8px_rgba(0,0,0,0.28)] overflow-hidden flex items-center justify-center shrink-0">
                <img
                  src="/assets/aistudio/pi-network-official.png"
                  alt="Pi Network Official Logo"
                  className="w-full h-full object-contain"
                />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs sm:text-sm font-bold text-white group-hover:text-[#F6DE92] leading-tight truncate transition-colors">
                    Pi Network App
                  </span>
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/50 text-[9.5px] sm:text-[10px] font-bold text-emerald-200 leading-none shrink-0">
                    <ShieldCheck className="w-2.5 h-2.5 text-emerald-300 shrink-0" />
                    Official
                  </span>
                </div>
                <p className="text-[10.5px] sm:text-xs text-[#CFE4D9]/90 truncate mt-0.5">
                  {isThai ? 'แอปขุด Pi ทางการ · minepi.com' : 'Official Pi Mining · minepi.com'}
                </p>
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-[#DFBA56] group-hover:text-[#F6DE92] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
          </a>

          {/* 3. Pi Browser (Official) */}
          <a
            href="https://minepi.com/pi-browser"
            target="_blank"
            rel="noopener noreferrer"
            aria-label={
              isThai
                ? 'เปิด Pi Browser (Official) ลิงก์ทางการ minepi.com/pi-browser'
                : 'Open Official Pi Browser (minepi.com/pi-browser)'
            }
            className="group rounded-2xl bg-white/[0.07] hover:bg-white/[0.13] active:scale-[0.985] border border-[#D4AF37]/45 hover:border-[#F6DE92]/85 px-2.5 py-2 sm:px-3.5 sm:py-2.5 flex items-center justify-between gap-2 transition-all"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#4A2272] border border-[#DFBA56]/75 shadow-[0_3px_8px_rgba(0,0,0,0.28)] overflow-hidden flex items-center justify-center shrink-0">
                <img
                  src="/assets/aistudio/pi-browser-official.png"
                  alt="Pi Browser Official Logo"
                  className="w-full h-full object-cover scale-[1.04]"
                />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs sm:text-sm font-bold text-white group-hover:text-[#F6DE92] leading-tight truncate transition-colors">
                    Pi Browser
                  </span>
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/50 text-[9.5px] sm:text-[10px] font-bold text-emerald-200 leading-none shrink-0">
                    <ShieldCheck className="w-2.5 h-2.5 text-emerald-300 shrink-0" />
                    Official
                  </span>
                </div>
                <p className="text-[10.5px] sm:text-xs text-[#CFE4D9]/90 truncate mt-0.5">
                  {isThai ? 'เบราว์เซอร์ Pi ทางการ · minepi.com' : 'Official Pi Browser · minepi.com'}
                </p>
              </div>
            </div>
            <ArrowUpRight className="w-4 h-4 text-[#DFBA56] group-hover:text-[#F6DE92] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
          </a>
        </div>
      </div>
    </section>
  );
};

