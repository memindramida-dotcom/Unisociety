import React, { useState } from 'react';
import { Check, Cloud, Loader2, LogIn, LogOut, Smartphone, X } from 'lucide-react';
import { useAccountSync } from '../../context/AccountSyncContext';
import { useAccessibility } from '../../context/AccessibilityContext';

interface AccountSyncControlProps {
  compact?: boolean;
  placement?: 'down' | 'up';
  fullWidth?: boolean;
}

export const AccountSyncControl: React.FC<AccountSyncControlProps> = (props) => {
  // Keep top headers completely unobstructed (Accessibility & Language controls stay clear);
  // cross-device cloud sync runs 100% automatically in the background via AccountSyncProvider.
  if (props.compact) {
    return null;
  }
  return <AccountSyncControlInner {...props} />;
};

const AccountSyncControlInner: React.FC<AccountSyncControlProps> = ({
  compact = false,
  placement = 'down',
  fullWidth = false,
}) => {
  const {
    authReady,
    authUser,
    isCloudSynced,
    isSigningIn,
    syncError,
    clearSyncError,
    signInWithGoogle,
    signOutAccount,
    effectiveUser,
  } = useAccountSync();
  const { announce } = useAccessibility();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleSignIn = async () => {
    announce('กำลังเปิดหน้าต่างเข้าสู่ระบบเพื่อซิงก์บัญชีข้ามอุปกรณ์');
    const ok = await signInWithGoogle();
    if (ok) {
      announce('เชื่อมต่อบัญชีข้ามอุปกรณ์สำเร็จแล้ว');
      setMenuOpen(false);
    }
  };

  const handleSignOut = async () => {
    await signOutAccount();
    setMenuOpen(false);
    announce('ออกจากระบบบัญชีคลาวด์แล้ว');
  };

  if (!authReady) {
    return (
      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/80 border border-[#D4AF37]/45 text-[11px] font-bold text-[#1B4332]">
        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#B98D26]" />
        {!compact && <span>กำลังเชื่อมบัญชี...</span>}
      </span>
    );
  }

  if (!isCloudSynced) {
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => void handleSignIn()}
          disabled={isSigningIn}
          aria-label="เข้าสู่ระบบด้วย Google เพื่อซิงก์คอมและมือถือให้ตรงกัน"
          title="เข้าสู่ระบบด้วย Google เพื่อซิงก์โพสต์ สตอรี่ และโปรไฟล์ตรงกันทุกอุปกรณ์"
          className={`${fullWidth ? 'w-full justify-center' : ''} min-h-[38px] sm:min-h-[40px] ${
            compact ? 'px-2.5 sm:px-3' : 'px-3 sm:px-3.5'
          } py-1.5 rounded-full bg-[#1B4332] hover:bg-[#143326] text-[#F6DE92] border border-[#D4AF37]/80 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0`}
        >
          {isSigningIn ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          ) : (
            <LogIn className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{compact ? 'ซิงก์บัญชี' : 'ซิงก์บัญชีข้ามอุปกรณ์'}</span>
        </button>

        {syncError && (
          <div
            className={`absolute ${
              placement === 'up' ? 'bottom-full mb-2 left-0' : 'right-0 mt-2'
            } w-64 p-3 rounded-2xl bg-white border border-rose-200 shadow-xl z-50 text-xs text-rose-800 flex items-start justify-between gap-2`}
          >
            <span>{syncError}</span>
            <button
              type="button"
              onClick={clearSyncError}
              aria-label="ปิดข้อความแจ้งเตือน"
              className="p-0.5 rounded-full hover:bg-rose-50 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setMenuOpen((prev) => !prev)}
        aria-expanded={menuOpen}
        aria-label={`บัญชีที่ซิงก์อยู่: ${effectiveUser.displayName}`}
        className={`${fullWidth ? 'w-full justify-between' : ''} min-h-[38px] sm:min-h-[40px] pl-1.5 pr-2.5 sm:pr-3 py-1 rounded-full bg-white/95 hover:bg-[#FFF9FA] border border-[#D4AF37]/75 text-[#1B4332] inline-flex items-center gap-2 shadow-xs cursor-pointer transition-colors shrink-0`}
      >
        {effectiveUser.avatarUrl ? (
          <img
            src={effectiveUser.avatarUrl}
            alt={effectiveUser.displayName}
            className="w-7 h-7 rounded-full object-cover object-top border border-[#D4AF37]/70 shrink-0"
          />
        ) : (
          <span className="w-7 h-7 rounded-full bg-[#1B4332] text-[#F6DE92] text-xs font-extrabold flex items-center justify-center shrink-0">
            {effectiveUser.displayName.slice(0, 1)}
          </span>
        )}
        <span className="hidden sm:inline text-xs font-extrabold max-w-[110px] truncate">
          {effectiveUser.displayName}
        </span>
        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-extrabold shrink-0">
          <Cloud className="w-3 h-3 shrink-0" />
          <span className={compact ? 'hidden md:inline' : ''}>ซิงก์แล้ว</span>
        </span>
      </button>

      {menuOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setMenuOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-label="ข้อมูลบัญชีที่ซิงก์ข้ามอุปกรณ์"
            className={`absolute ${
              placement === 'up' ? 'bottom-full mb-2 left-0' : 'right-0 mt-2'
            } w-72 rounded-2xl bg-[#FFFDFD] border-2 border-[#D4AF37]/75 shadow-2xl p-4 z-50 space-y-3`}
          >
            <div className="flex items-center gap-3 pb-3 border-b border-[#F0DCE1]">
              {effectiveUser.avatarUrl ? (
                <img
                  src={effectiveUser.avatarUrl}
                  alt={effectiveUser.displayName}
                  className="w-11 h-11 rounded-full object-cover object-top border-2 border-[#D4AF37] shrink-0"
                />
              ) : (
                <span className="w-11 h-11 rounded-full bg-[#1B4332] text-[#F6DE92] font-extrabold flex items-center justify-center shrink-0">
                  {effectiveUser.displayName.slice(0, 1)}
                </span>
              )}
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-[#1B4332] truncate">
                  {effectiveUser.displayName}
                </p>
                {authUser?.email && (
                  <p className="text-[11px] text-[#5A7569] truncate">{authUser.email}</p>
                )}
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-[#FDF2F4] border border-[#EED5DC] space-y-1 text-[11.5px] text-[#1B4332]">
              <p className="font-extrabold inline-flex items-center gap-1.5 text-[#1B4332]">
                <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>ซิงก์ข้อมูลตรงกัน 100% ทุกอุปกรณ์</span>
              </p>
              <p className="text-[11px] text-[#4C6B5D] leading-relaxed inline-flex items-start gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-[#B98D26] shrink-0 mt-0.5" />
                <span>
                  เข้าสู่ระบบบัญชีเดียวกันบนคอมพิวเตอร์และมือถือ โพสต์ สตอรี่ คลังสตอรี่ รูปโปรไฟล์ และการตั้งค่าเสียงจะอัปเดตตรงกันทันที
                </span>
              </p>
            </div>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-xs font-extrabold text-rose-800 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>ออกจากระบบบัญชีนี้</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
};
