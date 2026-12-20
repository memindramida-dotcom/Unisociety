import React from 'react';
import {
  ArrowLeft,
  BookOpenText,
  Clapperboard,
  Home,
  MessageCircle,
  Newspaper,
  Scale,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  User,
} from 'lucide-react';
import { ECOSYSTEM_PILLARS, POPSOCIAL_MENU_ITEMS } from '../../config/popsocialData';
import type {
  EcosystemPillarId,
  PopSocialRouteId,
  UserIdentity,
} from '../../types/popsocial';
import { CreatorAvatar, VerifiedKycBadge } from '../icons/PopSocialEmblems';
import { UniSocietyLogoMark } from '../home/HomeEmblems';
import { useAccessibility } from '../../context/AccessibilityContext';
import { useAppLanguage } from '../../context/AppLanguageContext';
import { AccountSyncControl } from '../common/AccountSyncControl';

interface SidebarProps {
  activePillar: EcosystemPillarId;
  activeRoute: PopSocialRouteId;
  user: UserIdentity;
  onBackToHome: () => void;
  onSelectPillar: (pillar: EcosystemPillarId) => void;
  onSelectRoute: (route: PopSocialRouteId) => void;
  onOpenLegal?: (tab?: 'privacy' | 'terms') => void;
}

const getPillarIcon = (id: EcosystemPillarId) => {
  switch (id) {
    case 'popsocial':
      return Sparkles;
    case 'modern-trade':
      return ShoppingBag;
    case 'logistics':
      return Truck;
    case 'pro-assets':
      return ShieldCheck;
  }
};

const getMenuIcon = (id: PopSocialRouteId) => {
  switch (id) {
    case 'hub':
      return Home;
    case 'feed':
      return Newspaper;
    case 'news':
      return BookOpenText;
    case 'studio':
      return Clapperboard;
    case 'chat':
      return MessageCircle;
    case 'profile':
      return User;
  }
};

export const Sidebar: React.FC<SidebarProps> = ({
  activePillar,
  activeRoute,
  user,
  onBackToHome,
  onSelectPillar,
  onSelectRoute,
  onOpenLegal,
}) => {
  const { announce } = useAccessibility();
  const { appLang, t } = useAppLanguage();

  return (
    <aside
      aria-label={t.corePillarsLabel}
      className="hidden lg:flex lg:flex-col lg:w-[272px] xl:w-[292px] 2xl:w-[320px] shrink-0 sticky top-0 h-[100dvh] border-r border-[#D4AF37]/35 bg-gradient-to-b from-[#FFF9FA]/95 via-[#FFF4F6]/92 to-[#FDF2E8]/92 backdrop-blur-md z-30"
    >
      {/* Ecosystem Brand Lockup + Back to UniSociety Home */}
      <div className="px-5 pt-5 pb-4 border-b border-[#D4AF37]/25 space-y-3">
        <button
          type="button"
          onClick={() => {
            announce(t.backToHome);
            onBackToHome();
          }}
          className="flex items-center gap-2.5 text-left w-full group cursor-pointer"
        >
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#145F42] to-[#093523] border border-[#D4AF37]/75 flex items-center justify-center shadow-sm shrink-0 p-1">
            <UniSocietyLogoMark className="w-full h-full" />
          </div>
          <div className="min-w-0">
            <p className="font-[var(--font-display)] text-base font-bold tracking-wide text-[#0E4D34] leading-none group-hover:underline">
              UniSociety
            </p>
            <p className="text-[11px] font-medium text-[#7D6124] mt-1 truncate">
              {t.superEcosystemHub}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            announce(t.backToHome);
            onBackToHome();
          }}
          className="w-full min-h-[42px] px-3 py-2 rounded-xl btn-champagne-soft text-xs font-bold text-[#0E4D34] flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>{t.backToHome}</span>
        </button>
      </div>

      {/* Scrollable Navigation Sections */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-6">
        {/* Ecosystem Pillar Switcher (4 Core Pillars) */}
        <div>
          <p className="px-2.5 mb-2 text-[11px] font-bold tracking-wide text-[#8A6D2E]">
            {t.corePillarsLabel}
          </p>
          <nav aria-label={t.corePillarsLabel} className="space-y-1.5">
            {ECOSYSTEM_PILLARS.map((pillar) => {
              const Icon = getPillarIcon(pillar.id);
              const isActive = activePillar === pillar.id;
              const loc = t.pillars[pillar.id];

              return (
                <button
                  key={pillar.id}
                  type="button"
                  onClick={() => {
                    announce(`${pillar.name} ${loc.shortLabel}`);
                    onSelectPillar(pillar.id);
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full min-h-[46px] px-3 py-2 rounded-xl flex items-center gap-3 text-left transition-all duration-150 cursor-pointer ${
                    isActive
                      ? 'bg-gradient-to-r from-[#0E4D34] to-[#145F42] text-[#FFFDF8] border border-[#D4AF37]/80 shadow-sm'
                      : 'text-[#1E3B2E] hover:bg-white/75 border border-transparent hover:border-[#D4AF37]/35'
                  }`}
                >
                  <span
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      isActive
                        ? 'bg-[#D4AF37]/20 text-[#F4DC92]'
                        : 'bg-[#F5E7C8]/65 text-[#7A5D20]'
                    }`}
                    aria-hidden="true"
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold leading-tight truncate">{pillar.name}</p>
                    <p
                      className={`text-[11px] leading-tight mt-0.5 truncate ${
                        isActive ? 'text-[#EAE2CC]' : 'text-[#6A5A3A]'
                      }`}
                    >
                      {loc.shortLabel}
                    </p>
                  </div>
                </button>
              );
            })}
          </nav>
        </div>

        {/* PopSocial Menu Items (5 exact destinations) */}
        <div className="pt-2 border-t border-[#D4AF37]/25">
          <p className="px-2.5 mb-2 text-[11px] font-bold tracking-wide text-[#8A6D2E]">
            {t.popSocialMenuLabel}
          </p>
          <nav aria-label={t.popSocialMenuLabel} className="space-y-1">
            {POPSOCIAL_MENU_ITEMS.map((item) => {
              const Icon = getMenuIcon(item.id);
              const isSelected = activePillar === 'popsocial' && activeRoute === item.id;
              const loc = t.menuItems[item.id];

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    announce(loc.label);
                    onSelectRoute(item.id);
                  }}
                  aria-current={isSelected ? 'page' : undefined}
                  className={`w-full min-h-[46px] px-3 py-2 rounded-xl flex items-center gap-3 text-left transition-all duration-150 cursor-pointer ${
                    isSelected
                      ? 'bg-white/95 text-[#0E4D34] border border-[#D4AF37]/70 shadow-xs'
                      : 'text-[#2B4338] hover:bg-white/65 border border-transparent'
                  }`}
                >
                  <Icon
                    className={`w-4.5 h-4.5 shrink-0 ${
                      isSelected ? 'text-[#0E4D34] stroke-[2.3]' : 'text-[#8C6D2E]'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm leading-tight truncate ${
                        isSelected ? 'font-bold text-[#0E4D34]' : 'font-medium'
                      }`}
                    >
                      {loc.label}
                    </p>
                    <p className="text-[11px] text-[#6E5C39] truncate">{loc.subtitle}</p>
                  </div>
                  {isSelected && (
                    <span
                      className="w-1.5 h-6 rounded-full bg-gradient-to-b from-[#ECD282] to-[#B98D26] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Bottom Legal Charter Link, Account Sync & Profile Slot */}
      <div className="p-4 border-t border-[#D4AF37]/25 bg-white/45 space-y-2.5">
        {onOpenLegal && (
          <button
            type="button"
            onClick={() => onOpenLegal('privacy')}
            className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-white/75 hover:bg-white border border-[#D4AF37]/35 hover:border-[#0E4D34]/50 text-left flex items-center gap-2.5 text-xs font-semibold text-[#0E4D34] transition-colors cursor-pointer"
          >
            <Scale className="w-4 h-4 text-[#B98D26] shrink-0" aria-hidden="true" />
            <span className="truncate">
              {appLang === 'en' ? 'Legal & Trust Charter' : 'กฎบัตรทางกฎหมายและความเชื่อมั่น'}
            </span>
          </button>
        )}
        <AccountSyncControl placement="up" fullWidth />
        <button
          type="button"
          onClick={() => onSelectRoute('profile')}
          className="w-full min-h-[54px] p-2 rounded-2xl hover:bg-white/80 transition-colors flex items-center gap-3 text-left cursor-pointer border border-transparent hover:border-[#D4AF37]/40"
        >
          <CreatorAvatar displayName={user.displayName} avatarUrl={user.avatarUrl} size="sm" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <p className="text-sm font-bold text-[#0E4D34] truncate">{user.displayName}</p>
              <VerifiedKycBadge status={user.kycStatus} className="w-4 h-4" />
            </div>
            <p className="text-[11px] text-[#6B5A3A] truncate">{user.roleTitle}</p>
          </div>
        </button>
      </div>
    </aside>
  );
};
