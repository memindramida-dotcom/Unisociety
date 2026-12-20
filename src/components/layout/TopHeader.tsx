import React, { useRef, useState } from 'react';
import { ArrowLeft, Bell, Check, Globe, Search, X } from 'lucide-react';
import { ECOSYSTEM_PILLARS } from '../../config/popsocialData';
import type {
  EcosystemPillarId,
  NotificationItem,
  PopSocialRouteId,
} from '../../types/popsocial';
import { GoldSparkleMark } from '../icons/PopSocialEmblems';
import { useAccessibility } from '../../context/AccessibilityContext';
import { useAppLanguage } from '../../context/AppLanguageContext';
import { SUPPORTED_CONTENT_LANGUAGES } from '../../utils/contentTranslation';
import { ViewportPopoverMenu } from '../common/ViewportPopoverMenu';
import { AccountSyncControl } from '../common/AccountSyncControl';

interface TopHeaderProps {
  activePillar: EcosystemPillarId;
  onBackToHome: () => void;
  onSelectPillar: (pillar: EcosystemPillarId) => void;
  onNavigate: (route: PopSocialRouteId) => void;
  onOpenSearch: () => void;
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  onSelectNotification: (item: NotificationItem) => void;
}

export const TopHeader: React.FC<TopHeaderProps> = ({
  activePillar,
  onBackToHome,
  onSelectPillar,
  onNavigate,
  onOpenSearch,
  notifications,
  onMarkAllRead,
  onSelectNotification,
}) => {
  const { setSettingsModalOpen, disabilityMode, announce } = useAccessibility();
  const { appLang, setAppLang, langMeta, t } = useAppLanguage();
  const [notifOpen, setNotifOpen] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const langBtnRef = useRef<HTMLButtonElement | null>(null);
  const [pillarSheetOpen, setPillarSheetOpen] = useState(false);

  const unreadCount = notifications.filter((n) => n.unread).length;

  return (
    <header className="sticky top-0 z-30 pt-safe bg-[#FFF5F6]/88 backdrop-blur-md border-b border-[#D4AF37]/30">
      <div className="max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-8 h-15 sm:h-16 flex items-center justify-between gap-2 sm:gap-3">
        {/* Left: Back to UniSociety Home + Brand Title ("PopSocial ✨") */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              announce(t.backToHome);
              onBackToHome();
            }}
            className="min-w-[40px] min-h-[40px] px-2 sm:px-3 rounded-xl btn-champagne-soft flex items-center justify-center gap-1.5 text-[#0E4D34] text-xs font-bold cursor-pointer shrink-0"
            aria-label={t.backToHome}
            title={t.backToHome}
          >
            <ArrowLeft className="w-4.5 h-4.5 shrink-0" />
            <span className="hidden sm:inline whitespace-nowrap">{t.home}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectPillar('popsocial');
              onNavigate('hub');
            }}
            className="inline-flex items-center gap-1.5 text-left cursor-pointer group shrink-0"
            aria-label={`PopSocial ${t.home}`}
          >
            <span className="font-[var(--font-display)] text-[22px] sm:text-[28px] lg:text-[30px] font-bold tracking-tight text-[#0E4D34] leading-none whitespace-nowrap">
              PopSocial
            </span>
            <span className="inline-flex items-center" aria-hidden="true">
              <GoldSparkleMark className="w-5 h-5 sm:w-6 sm:h-6 -mt-1" />
            </span>
            <span className="sr-only">✨</span>
          </button>
        </div>

        {/* Right: Account Sync, Language, Accessibility, Search, Notification bell */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <AccountSyncControl compact />

          {/* Compact Global Language Switcher */}
          <button
            ref={langBtnRef}
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              setLangMenuOpen((prev) => !prev);
            }}
            aria-expanded={langMenuOpen}
            aria-label={t.selectAppLanguage}
            title={t.selectAppLanguage}
            className="min-h-[38px] px-2.5 sm:px-3 rounded-full btn-champagne-soft text-[#0E4D34] text-[11px] sm:text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 uppercase"
          >
            <Globe className="w-3.5 h-3.5 text-[#8C6D2E] shrink-0" />
            <span>{langMeta.code}</span>
          </button>

          <ViewportPopoverMenu
            open={langMenuOpen}
            anchorRef={langBtnRef}
            onClose={() => setLangMenuOpen(false)}
            preferredAlign="right"
            preferredDirection="down"
            widthPx={232}
            maxHeightPx={320}
            ariaLabel={t.selectAppLanguage}
            className="bg-[#FFFDFB] border border-[#D4AF37]/75 text-[#0E4D34]"
          >
            <div className="px-2 pt-1 pb-2 mb-1 border-b border-[#EED8DC] space-y-1.5">
              <p className="text-[11px] font-bold text-[#8C6A1B]">{t.selectAppLanguage}</p>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setAppLang('th');
                    setLangMenuOpen(false);
                  }}
                  className={`py-1.5 px-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    appLang === 'th'
                      ? 'bg-[#0E4D34] text-white'
                      : 'bg-[#FDF2F4] text-[#0E4D34] hover:bg-[#FCE4EC]'
                  }`}
                >
                  🇹🇭 ไทย (TH)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAppLang('en');
                    setLangMenuOpen(false);
                  }}
                  className={`py-1.5 px-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                    appLang === 'en'
                      ? 'bg-[#0E4D34] text-white'
                      : 'bg-[#FDF2F4] text-[#0E4D34] hover:bg-[#FCE4EC]'
                  }`}
                >
                  🇬🇧 English (EN)
                </button>
              </div>
            </div>
            {SUPPORTED_CONTENT_LANGUAGES.map((item) => {
              const isSelected = appLang === item.code;
              const flagMap: Record<string, string> = {
                th: '🇹🇭',
                en: '🇬🇧',
                ja: '🇯🇵',
                ko: '🇰🇷',
                zh: '🇨🇳',
                es: '🇪🇸',
                fr: '🇫🇷',
                de: '🇩🇪',
                vi: '🇻🇳',
                id: '🇮🇩',
              };
              return (
                <button
                  key={item.code}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isSelected}
                  onClick={() => {
                    setAppLang(item.code);
                    setLangMenuOpen(false);
                  }}
                  className={`w-full min-h-[36px] px-2.5 py-1.5 rounded-xl text-left text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#FDF2F4] text-[#0E4D34] font-bold'
                      : 'text-[#2B463A] hover:bg-[#FDF6F8]'
                  }`}
                >
                  <span className="truncate flex items-center gap-1.5">
                    <span>{flagMap[item.code] ?? '🌐'}</span>
                    <span>{item.nativeName}</span>
                    <span className="text-[10.5px] font-normal text-[#6B8277] uppercase">
                      ({item.code})
                    </span>
                  </span>
                  {isSelected && <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />}
                </button>
              );
            })}
          </ViewportPopoverMenu>

          <button
            type="button"
            onClick={() => {
              announce(t.settingsTitle);
              setSettingsModalOpen(true);
            }}
            className={`min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              disabilityMode
                ? 'btn-champagne-active'
                : 'btn-champagne-soft text-[#5A4010]'
            }`}
            aria-label={t.accessibility}
          >
            <span>{t.accessibilityFull}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              announce(t.search);
              onOpenSearch();
            }}
            className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#755A22] hover:bg-white/80 hover:text-[#0E4D34] border border-transparent hover:border-[#D4AF37]/45 transition-colors cursor-pointer shrink-0"
            aria-label={t.search}
            title={t.search}
          >
            <Search className="w-5 h-5 stroke-[2]" />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              className="relative min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#755A22] hover:bg-white/80 hover:text-[#0E4D34] border border-transparent hover:border-[#D4AF37]/45 transition-colors cursor-pointer shrink-0"
              aria-label={t.notifications}
              aria-expanded={notifOpen}
              title={t.notifications}
            >
              <Bell className="w-5 h-5 stroke-[2]" />
              {unreadCount > 0 && (
                <span className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-[#B98D26] ring-2 ring-[#FFF5F6]" />
              )}
            </button>

            {/* Notifications Popover */}
            {notifOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setNotifOpen(false)}
                  aria-hidden="true"
                />
                <div
                  role="dialog"
                  aria-label={t.recentNotifications}
                  className="absolute right-0 mt-2 w-[310px] sm:w-[350px] glass-pearl rounded-2xl p-4 z-50 shadow-xl"
                >
                  <div className="flex items-center justify-between pb-2.5 border-b border-[#D4AF37]/25">
                    <h3 className="text-sm font-bold text-[#0E4D34]">{t.recentNotifications}</h3>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={onMarkAllRead}
                        className="text-xs font-semibold text-[#8C6D2E] hover:text-[#0E4D34] cursor-pointer"
                      >
                        {t.markAllRead}
                      </button>
                    )}
                  </div>

                  <div className="mt-2.5 space-y-2 max-h-[300px] overflow-y-auto">
                    {notifications.map((item) => {
                      const localized = t.notificationsSeed[item.id];
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            onSelectNotification(item);
                            setNotifOpen(false);
                          }}
                          className={`w-full text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
                            item.unread
                              ? 'bg-white/90 border-[#D4AF37]/45'
                              : 'bg-white/45 border-transparent hover:bg-white/75'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs sm:text-[13px] font-bold text-[#0E4D34] leading-snug">
                              {localized?.title ?? item.title}
                            </p>
                            <span className="text-[11px] text-[#7D6124] whitespace-nowrap shrink-0">
                              {localized?.timeAgo ?? item.timeAgo}
                            </span>
                          </div>
                          <p className="text-xs text-[#314A3F] mt-1 leading-relaxed">
                            {localized?.detail ?? item.detail}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Mobile & Tablet Portrait Ecosystem Pillar Switcher Sheet */}
      {pillarSheetOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-xs p-3"
          role="dialog"
          aria-modal="true"
          aria-label="เลือกเสาหลักระบบนิเวศ UniSociety"
        >
          <div className="w-full max-w-md glass-pearl rounded-3xl p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#D4AF37]/30">
              <div>
                <h2 className="text-base font-bold text-[#0E4D34]">UniSociety Ecosystem</h2>
                <p className="text-xs text-[#755A22]">เลือก 1 ใน 4 เสาหลักบริการ</p>
              </div>
              <button
                type="button"
                onClick={() => setPillarSheetOpen(false)}
                className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#5C4311] hover:bg-white/80 cursor-pointer"
                aria-label="ปิดหน้าต่าง"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 mt-4">
              {ECOSYSTEM_PILLARS.map((pillar) => {
                const isActive = activePillar === pillar.id;
                return (
                  <button
                    key={pillar.id}
                    type="button"
                    onClick={() => {
                      onSelectPillar(pillar.id);
                      setPillarSheetOpen(false);
                    }}
                    className={`w-full min-h-[56px] px-4 py-3 rounded-2xl text-left transition-all cursor-pointer border ${
                      isActive
                        ? 'bg-[#0E4D34] text-white border-[#D4AF37]'
                        : 'bg-white/80 text-[#183A2C] border-[#D4AF37]/40 hover:bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm">{pillar.name}</span>
                      <span
                        className={`text-xs ${
                          isActive ? 'text-[#F2D787]' : 'text-[#7D6124]'
                        }`}
                      >
                        {pillar.thaiLabel}
                      </span>
                    </div>
                    <p
                      className={`text-xs mt-1 ${
                        isActive ? 'text-[#E7F2EC]' : 'text-[#3B5349]'
                      }`}
                    >
                      {pillar.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
