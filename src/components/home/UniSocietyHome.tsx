import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Accessibility,
  ArrowUpRight,
  Building2,
  Check,
  ChevronDown,
  Clapperboard,
  Globe,
  MessageSquareHeart,
  Scale,
  Sparkles,
  Store,
  Truck,
  X,
} from 'lucide-react';
import { ECOSYSTEM_PILLARS } from '../../config/popsocialData';
import type {
  EcosystemPillarId,
  HomeTabId,
  LanguageCode,
  NotificationItem,
  PopSocialRouteId,
} from '../../types/popsocial';
import { useAccessibility } from '../../context/AccessibilityContext';
import { useAppLanguage } from '../../context/AppLanguageContext';
import { SUPPORTED_CONTENT_LANGUAGES } from '../../utils/contentTranslation';
import { ViewportPopoverMenu } from '../common/ViewportPopoverMenu';
import {
  HomeAccessibilityIcon,
  ModernTradePillarIcon,
  PiLogisPillarIcon,
  PiProAssetPillarIcon,
  PopSocialPillarIcon,
  TapHandGoldIcon,
  UniSocietyLogoMark,
} from './HomeEmblems';
import { HomeNodePiLauncherCard } from './HomeNodePiLauncherCard';
import { HomeBottomNav } from './HomeBottomNav';
import { AccountSyncControl } from '../common/AccountSyncControl';

interface UniSocietyHomeProps {
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  onOpenPillar: (pillar: EcosystemPillarId) => void;
  onOpenPopSocialRoute: (route: PopSocialRouteId) => void;
  onOpenNodeDashboard?: () => void;
  onOpenLegal?: (tab?: 'privacy' | 'terms') => void;
}

const renderPillarIcon = (id: EcosystemPillarId) => {
  switch (id) {
    case 'popsocial':
      return <PopSocialPillarIcon />;
    case 'modern-trade':
      return <ModernTradePillarIcon />;
    case 'logistics':
      return <PiLogisPillarIcon />;
    case 'pro-assets':
      return <PiProAssetPillarIcon />;
  }
};

const renderConciergePillarGlyph = (id: EcosystemPillarId) => {
  switch (id) {
    case 'popsocial':
      return <MessageSquareHeart className="w-5 h-5 text-[#F6DE92]" />;
    case 'modern-trade':
      return <Store className="w-5 h-5 text-[#F6DE92]" />;
    case 'logistics':
      return <Truck className="w-5 h-5 text-[#F6DE92]" />;
    case 'pro-assets':
      return <Building2 className="w-5 h-5 text-[#F6DE92]" />;
  }
};

export const UniSocietyHome: React.FC<UniSocietyHomeProps> = ({
  language,
  onChangeLanguage,
  notifications,
  onMarkAllRead,
  onOpenPillar,
  onOpenPopSocialRoute,
  onOpenNodeDashboard,
  onOpenLegal,
}) => {
  const { setSettingsModalOpen, announce } = useAccessibility();
  const { t, langMeta } = useAppLanguage();
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const langBtnRef = useRef<HTMLButtonElement | null>(null);
  const [activeBottomTab, setActiveBottomTab] = useState<HomeTabId>('home');
  const [conciergeOpen, setConciergeOpen] = useState(false);
  const [ideasOpen, setIdeasOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const unreadCount = notifications.filter((n) => n.unread).length;

  const closeConcierge = useCallback(() => {
    setConciergeOpen(false);
    setActiveBottomTab('home');
  }, []);

  useEffect(() => {
    if (!conciergeOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeConcierge();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [conciergeOpen, closeConcierge]);

  const stopActiveSpeech = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  const handleConciergeOpenPillar = (pillarId: EcosystemPillarId) => {
    stopActiveSpeech();
    setConciergeOpen(false);
    setActiveBottomTab('home');
    onOpenPillar(pillarId);
  };

  const handleConciergeOpenStudio = () => {
    stopActiveSpeech();
    setConciergeOpen(false);
    setActiveBottomTab('home');
    onOpenPopSocialRoute('studio');
  };

  const handleConciergeOpenAccessibility = () => {
    setConciergeOpen(false);
    setActiveBottomTab('home');
    setSettingsModalOpen(true);
  };

  const handleBottomTab = (tab: HomeTabId) => {
    if (tab === 'home') {
      setActiveBottomTab('home');
      setConciergeOpen(false);
      setIdeasOpen(false);
      setNotificationsOpen(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      announce(`UniSociety ${t.home}`);
      return;
    }

    if (tab === 'ideas') {
      setActiveBottomTab('ideas');
      setIdeasOpen(true);
      setConciergeOpen(false);
      setNotificationsOpen(false);
      announce(t.ideasModalTitle);
      return;
    }

    if (tab === 'concierge') {
      setActiveBottomTab('concierge');
      setConciergeOpen(true);
      setIdeasOpen(false);
      setNotificationsOpen(false);
      announce(`${t.aiConcierge} — ${t.conciergeSubtitle}`);
      return;
    }

    if (tab === 'notifications') {
      setActiveBottomTab('notifications');
      setNotificationsOpen(true);
      setConciergeOpen(false);
      setIdeasOpen(false);
      announce(t.recentNotifications);
      return;
    }

    if (tab === 'profile') {
      setActiveBottomTab('profile');
      announce(t.profile);
      onOpenPopSocialRoute('profile');
    }
  };

  return (
    <div className="min-h-[100dvh] unisociety-home-canvas flex flex-col">
      {/* 1. Header Strip with Floating Emerald-Gold Capsule Bar */}
      <header className="sticky top-0 z-30 pt-safe bg-white/80 backdrop-blur-md border-b border-[#E7D8BE]/60">
        <div className="max-w-5xl 2xl:max-w-6xl mx-auto px-3 sm:px-5 py-2.5 sm:py-3">
          <div className="home-header-pill rounded-full px-3 sm:px-5 h-13 sm:h-15 flex items-center justify-between gap-2">
            {/* Left: Accessibility button */}
            <button
              type="button"
              onClick={() => {
                announce(t.settingsTitle);
                setSettingsModalOpen(true);
              }}
              className="min-h-[42px] px-1.5 sm:px-2.5 rounded-full inline-flex items-center gap-1.5 sm:gap-2 text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              aria-label={t.accessibility}
            >
              <HomeAccessibilityIcon className="w-7 h-7 sm:w-8 sm:h-8 shrink-0" />
              <span className="text-xs sm:text-sm font-semibold tracking-tight whitespace-nowrap">
                {t.accessibility}
              </span>
            </button>

            {/* Center: UniSociety Brand Logo */}
            <button
              type="button"
              onClick={() => handleBottomTab('home')}
              className="inline-flex items-center gap-1.5 sm:gap-2 cursor-pointer shrink-0"
              aria-label={`UniSociety ${t.home}`}
            >
              <UniSocietyLogoMark className="w-9 h-9 sm:w-11 sm:h-11 shrink-0" />
              <span className="text-lg sm:text-2xl font-bold tracking-tight text-white leading-none whitespace-nowrap">
                UniSociety
              </span>
            </button>

            {/* Right: Cross-Device Account Sync + Multi-Language Switcher (10 languages, viewport-clamped) */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <AccountSyncControl compact />
              <div className="relative shrink-0">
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
                  className="min-h-[42px] px-2.5 sm:px-3 rounded-full inline-flex items-center gap-1.5 text-[#E8C973] hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <Globe className="w-5 h-5 sm:w-6 sm:h-6 text-[#DFBA56] stroke-[1.6]" />
                  <span className="text-xs sm:text-sm font-bold tracking-wide uppercase">
                    {langMeta.code}
                  </span>
                  <ChevronDown className="w-4 h-4 text-[#DFBA56]" />
                </button>

                <ViewportPopoverMenu
                  open={langMenuOpen}
                  anchorRef={langBtnRef}
                  onClose={() => setLangMenuOpen(false)}
                  preferredAlign="right"
                  preferredDirection="down"
                  widthPx={236}
                  maxHeightPx={320}
                  ariaLabel={t.selectAppLanguage}
                  className="bg-[#102E22]/98 backdrop-blur-md border border-[#C9A54D] text-white"
                >
                  <div className="px-2 pt-1 pb-2 mb-1 border-b border-white/10 space-y-1.5">
                    <p className="text-[11px] font-bold text-[#F5DC8E]">{t.selectAppLanguage}</p>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onChangeLanguage('th');
                          setLangMenuOpen(false);
                        }}
                        className={`py-1.5 px-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                          language === 'th'
                            ? 'bg-[#D4AF37] text-[#102E22]'
                            : 'bg-white/10 text-white hover:bg-white/20'
                        }`}
                      >
                        🇹🇭 ไทย (TH)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onChangeLanguage('en');
                          setLangMenuOpen(false);
                        }}
                        className={`py-1.5 px-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                          language === 'en'
                            ? 'bg-[#D4AF37] text-[#102E22]'
                            : 'bg-white/10 text-white hover:bg-white/20'
                        }`}
                      >
                        🇬🇧 English (EN)
                      </button>
                    </div>
                  </div>
                  {SUPPORTED_CONTENT_LANGUAGES.map((item) => {
                    const isSelected = language === item.code;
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
                          onChangeLanguage(item.code);
                          setLangMenuOpen(false);
                        }}
                        className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-xl text-left text-xs sm:text-sm font-semibold flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#D4AF37]/28 text-[#F6DE95]'
                            : 'text-white/90 hover:bg-white/10'
                        }`}
                      >
                        <span className="truncate flex items-center gap-1.5">
                          <span>{flagMap[item.code] ?? '🌐'}</span>
                          <span>{item.nativeName}</span>
                          <span className="text-[11px] font-normal text-white/60 uppercase">
                            ({item.code})
                          </span>
                        </span>
                        {isSelected && <Check className="w-4 h-4 text-[#F6DE95] shrink-0" />}
                      </button>
                    );
                  })}
                </ViewportPopoverMenu>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Centered Content Area */}
      <main className="flex-1 w-full max-w-5xl 2xl:max-w-6xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 pb-[106px] sm:pb-[116px] flex flex-col justify-between gap-5 sm:gap-6">
        <div className="space-y-4 sm:space-y-5 lg:space-y-6">
          {/* 2. Top Compact Card: UniSociety Node Mining Alert + Official Pi Network & Pi Browser */}
          <HomeNodePiLauncherCard onOpenNodeDashboard={onOpenNodeDashboard} />

          {/* 3. 4 Pillars Grid (2x2 matching HOME.jpg; expands to 4-col on ultra-wide Smart TV 2xl+) */}
          <section aria-label={t.corePillarsLabel}>
            <div className="grid grid-cols-2 2xl:grid-cols-4 gap-3.5 sm:gap-5">
              {ECOSYSTEM_PILLARS.map((pillar) => {
                const localizedPillar = t.pillars[pillar.id];
                return (
                  <button
                    key={pillar.id}
                    type="button"
                    onClick={() => {
                      announce(`${pillar.name} ${localizedPillar.subtitle}`);
                      onOpenPillar(pillar.id);
                    }}
                    className="home-pillar-card relative rounded-[22px] sm:rounded-[26px] px-3 py-5 sm:px-5 sm:py-7 flex flex-col items-center justify-center text-center transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.985] cursor-pointer min-h-[208px] sm:min-h-[246px] lg:min-h-[264px]"
                  >
                    {/* Top-Right Signature Gold Tap Hand */}
                    <span className="absolute top-2.5 right-2.5 sm:top-3.5 sm:right-3.5 pointer-events-none">
                      <TapHandGoldIcon />
                    </span>

                    {/* Center Metallic Gold Pillar Icon */}
                    <div className="mb-3 sm:mb-4 flex items-center justify-center">
                      {renderPillarIcon(pillar.id)}
                    </div>

                    {/* Exact Pillar Title & Fully Localized Subtitle */}
                    <h2 className="text-[16px] sm:text-xl lg:text-[22px] font-bold text-white leading-tight tracking-tight text-balance">
                      {pillar.name}
                    </h2>
                    <p className="mt-1 text-[12.5px] sm:text-[15px] text-[#EAF3EE]/95 font-normal leading-snug text-balance">
                      {localizedPillar.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Exact Copyright Footer Line + Clean Legal & Trust Charter Links */}
        <footer className="pt-1 pb-1 text-center space-y-1.5">
          {onOpenLegal && (
            <nav
              aria-label={language === 'en' ? 'Legal & Trust Charter' : 'กฎบัตรทางกฎหมายและความเชื่อมั่น'}
              className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs sm:text-[13px] font-semibold text-[#0E4D34]"
            >
              <button
                type="button"
                onClick={() => onOpenLegal('privacy')}
                className="hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
              >
                {language === 'en' ? 'Legal & Trust Charter' : 'กฎบัตรทางกฎหมายและความเชื่อมั่น'}
              </button>
              <span aria-hidden="true" className="text-[#B98D26]">
                ·
              </span>
              <button
                type="button"
                onClick={() => onOpenLegal('privacy')}
                className="hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
              >
                {language === 'en' ? 'Privacy Policy' : 'นโยบายความเป็นส่วนตัว'}
              </button>
              <span aria-hidden="true" className="text-[#B98D26]">
                ·
              </span>
              <button
                type="button"
                onClick={() => onOpenLegal('terms')}
                className="hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
              >
                {language === 'en' ? 'Terms of Service' : 'ข้อกำหนดการให้บริการ'}
              </button>
            </nav>
          )}
          <p className="text-xs sm:text-sm font-medium text-[#1E2A25] tracking-tight">
            Copyright © 2026 Ms. Ramida Moonchai. All Rights Reserved.
          </p>
        </footer>
      </main>

      {/* 4. Bottom Navigation Bar (หน้าแรก, ไอเดียเสริม, AI Concierge, แจ้งเตือน, โปรไฟล์) */}
      <HomeBottomNav
        activeTab={activeBottomTab}
        unreadCount={unreadCount}
        onSelectTab={handleBottomTab}
      />

      {/* Interactive Modal: AI Concierge */}
      {conciergeOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[#061710]/65 backdrop-blur-sm px-3.5 pt-4 pb-[106px] sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={t.aiConcierge}
          onClick={closeConcierge}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-full flex flex-col rounded-[28px] bg-gradient-to-b from-[#133A2B] via-[#0F2F23] to-[#0A2018] border-2 border-[#D4AF37]/90 text-white shadow-[0_24px_60px_-16px_rgba(4,16,11,0.85)] overflow-hidden"
          >
            {/* Modal Header */}
            <div className="shrink-0 px-5 py-4 bg-[#143D2D]/85 border-b border-[#D4AF37]/30 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-full home-concierge-medallion flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5 text-[#102F24]" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-extrabold text-[#F6DE92] leading-tight">
                    {t.aiConcierge}
                  </h3>
                  <p className="text-xs text-[#D5E8DE] truncate mt-0.5">{t.conciergeSubtitle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeConcierge}
                className="min-w-[40px] min-h-[40px] rounded-full bg-white/8 hover:bg-white/16 border border-[#D4AF37]/35 flex items-center justify-center text-[#F6DE92] transition-colors cursor-pointer shrink-0"
                aria-label={t.close}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-4">
              {/* Section 1: 4 Ecosystem Pillars */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <p className="text-xs font-bold tracking-wide text-[#F3D88B]">
                    {t.conciergePrimaryServices}
                  </p>
                  <span className="text-[11px] font-medium text-[#C5DDD1]">
                    {t.fourPillarsCount}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {ECOSYSTEM_PILLARS.map((p) => {
                    const localized = t.pillars[p.id];
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleConciergeOpenPillar(p.id)}
                        className="group min-h-[68px] p-3 rounded-2xl bg-white/[0.08] hover:bg-white/[0.15] active:scale-[0.985] border border-[#D4AF37]/40 hover:border-[#F3D88B]/80 text-left flex items-center gap-3 transition-all cursor-pointer"
                      >
                        <span className="w-10 h-10 rounded-xl bg-[#0C261C] border border-[#D4AF37]/50 flex items-center justify-center shrink-0">
                          {renderConciergePillarGlyph(p.id)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-white group-hover:text-[#F6DE92] leading-snug truncate transition-colors">
                            {p.name}
                          </p>
                          <p className="text-[11.5px] text-[#CFE4D9] mt-0.5 leading-snug line-clamp-1">
                            {localized.subtitle}
                          </p>
                        </div>
                        <ArrowUpRight className="w-4 h-4 text-[#D4AF37] group-hover:text-[#F6DE92] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Section 2: Quick Creative & Accessibility Shortcuts */}
              <div className="pt-3.5 border-t border-[#D4AF37]/25 space-y-2.5">
                <p className="text-xs font-bold tracking-wide text-[#F3D88B] px-1">
                  {t.conciergeShortcuts}
                </p>

                <button
                  type="button"
                  onClick={handleConciergeOpenStudio}
                  className="group w-full min-h-[56px] px-4 py-3 rounded-2xl bg-white/[0.1] hover:bg-white/[0.18] active:scale-[0.99] border border-[#D4AF37]/55 text-left flex items-center justify-between gap-3 transition-all cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-10 h-10 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/60 flex items-center justify-center shrink-0">
                      <Clapperboard className="w-5 h-5 text-[#F6DE92]" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white leading-tight">
                        {t.conciergeOpenStudioTitle}
                      </p>
                      <p className="text-[11.5px] text-[#D4E7DD] mt-0.5 truncate">
                        {t.conciergeOpenStudioDesc}
                      </p>
                    </div>
                  </div>
                  <ArrowUpRight className="w-4.5 h-4.5 text-[#F6DE92] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
                </button>

                {onOpenLegal && (
                  <button
                    type="button"
                    onClick={() => {
                      stopActiveSpeech();
                      setConciergeOpen(false);
                      setActiveBottomTab('home');
                      onOpenLegal('privacy');
                    }}
                    className="group w-full min-h-[54px] px-4 py-3 rounded-2xl bg-white/[0.08] hover:bg-white/[0.15] border border-[#D4AF37]/45 text-left flex items-center justify-between gap-3 transition-all cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-10 h-10 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/60 flex items-center justify-center shrink-0">
                        <Scale className="w-5 h-5 text-[#F6DE92]" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white leading-tight truncate">
                          {language === 'en'
                            ? 'Legal & Trust Charter'
                            : 'กฎบัตรทางกฎหมายและความเชื่อมั่น'}
                        </p>
                        <p className="text-[11.5px] text-[#D4E7DD] mt-0.5 truncate">
                          {language === 'en'
                            ? 'Privacy Policy (8) · Terms of Service (10) · Pink Tikky Voice'
                            : 'นโยบายความเป็นส่วนตัว 8 หมวด · ข้อกำหนด 10 หมวด'}
                        </p>
                      </div>
                    </div>
                    <ArrowUpRight className="w-4.5 h-4.5 text-[#F6DE92] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleConciergeOpenAccessibility}
                  className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl btn-gold-foil text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-md cursor-pointer"
                >
                  <Accessibility className="w-4.5 h-4.5 shrink-0" />
                  <span>{t.conciergeOpenAccessibilityBtn}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Modal: Ideas */}
      {ideasOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t.ideasModalTitle}
        >
          <div className="w-full max-w-lg glass-pearl rounded-3xl p-5 sm:p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#D4AF37]/30">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-[#0E4D34]">
                  {t.ideasModalTitle}
                </h3>
                <p className="text-xs text-[#755A22]">{t.ideasModalSubtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIdeasOpen(false);
                  setActiveBottomTab('home');
                }}
                className="min-w-[40px] min-h-[40px] rounded-full hover:bg-white/80 flex items-center justify-center text-[#5C4311] cursor-pointer"
                aria-label={t.close}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setIdeasOpen(false);
                  onOpenPopSocialRoute('feed');
                }}
                className="w-full p-3.5 rounded-2xl bg-white/85 hover:bg-white border border-[#D4AF37]/40 text-left cursor-pointer"
              >
                <p className="text-sm font-bold text-[#0E4D34]">{t.ideasCardFeedTitle}</p>
                <p className="text-xs text-[#3C554A] mt-0.5">{t.ideasCardFeedDesc}</p>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIdeasOpen(false);
                  onOpenPopSocialRoute('studio');
                }}
                className="w-full p-3.5 rounded-2xl bg-white/85 hover:bg-white border border-[#D4AF37]/40 text-left cursor-pointer"
              >
                <p className="text-sm font-bold text-[#0E4D34]">{t.ideasCardStudioTitle}</p>
                <p className="text-xs text-[#3C554A] mt-0.5">{t.ideasCardStudioDesc}</p>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Modal: Notifications */}
      {notificationsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t.recentNotifications}
        >
          <div className="w-full max-w-lg glass-pearl rounded-3xl p-5 sm:p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#D4AF37]/30">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-[#0E4D34]">
                  {t.notifications}
                </h3>
                <p className="text-xs text-[#755A22]">{t.updatedFromFourPillars}</p>
              </div>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="text-xs font-semibold text-[#8C6D2E] hover:text-[#0E4D34] cursor-pointer"
                  >
                    {t.markAllRead}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setNotificationsOpen(false);
                    setActiveBottomTab('home');
                  }}
                  className="min-w-[40px] min-h-[40px] rounded-full hover:bg-white/80 flex items-center justify-center text-[#5C4311] cursor-pointer"
                  aria-label={t.close}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="mt-3.5 space-y-2.5 max-h-[55vh] overflow-y-auto">
              {notifications.map((item) => {
                const localizedNotif = t.notificationsSeed[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setNotificationsOpen(false);
                      onOpenPopSocialRoute(item.route);
                    }}
                    className={`w-full p-3.5 rounded-2xl text-left border transition-colors cursor-pointer ${
                      item.unread
                        ? 'bg-white/95 border-[#D4AF37]/55'
                        : 'bg-white/60 border-[#D4AF37]/25 hover:bg-white/90'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold text-[#0E4D34]">
                        {localizedNotif?.title ?? item.title}
                      </p>
                      <span className="text-[11px] text-[#7A6128] shrink-0">
                        {localizedNotif?.timeAgo ?? item.timeAgo}
                      </span>
                    </div>
                    <p className="text-xs text-[#375145] mt-1 leading-relaxed">
                      {localizedNotif?.detail ?? item.detail}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
