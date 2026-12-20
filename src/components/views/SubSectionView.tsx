import React, { useState } from 'react';
import { ArrowLeft, X } from 'lucide-react';
import { ECOSYSTEM_PILLARS, HUB_NAVIGATION_CARDS } from '../../config/popsocialData';
import type { EcosystemPillarId, HubCardRouteId, PopSocialRouteId } from '../../types/popsocial';
import { useAppLanguage } from '../../context/AppLanguageContext';
import {
  ChatHubEmblem,
  FeedHubEmblem,
  ProfileHubEmblem,
  StudioHubEmblem,
} from '../icons/PopSocialEmblems';
import {
  ModernTradePillarIcon,
  PiLogisPillarIcon,
  PiProAssetPillarIcon,
} from '../home/HomeEmblems';
import AutoBeautyProfileEngine from '../AutoBeautyProfileEngine';
import PopStudioUltraEngine from '../PopStudioUltraEngine';
import PopStudioEditor from '../PopStudioEditor';
import { PopChatMeetHub } from '../popchat/PopChatMeetHub';
import { PopLiveArena } from '../live/PopLiveArena';
import { useAccountSync } from '../../context/AccountSyncContext';
import { getStoredPiSession } from '../../utils/piIntegration';
import { openLoginModal } from '../EntryChoiceModal';

interface SubSectionViewProps {
  activePillar: EcosystemPillarId;
  activeRoute: PopSocialRouteId;
  toolContext?: string;
  currentUserName?: string;
  onReturnToHub: () => void;
  onBackToHome: () => void;
}

const renderBranchEmblem = (route: HubCardRouteId) => {
  switch (route) {
    case 'feed':
      return <FeedHubEmblem className="w-14 h-14" />;
    case 'profile':
      return <ProfileHubEmblem className="w-14 h-14" />;
    case 'studio':
      return <StudioHubEmblem className="w-14 h-14" />;
    case 'chat':
      return <ChatHubEmblem className="w-14 h-14" />;
  }
};

const renderOtherPillarEmblem = (id: EcosystemPillarId) => {
  switch (id) {
    case 'modern-trade':
      return <ModernTradePillarIcon className="w-20 h-20" />;
    case 'logistics':
      return <PiLogisPillarIcon className="w-20 h-20" />;
    case 'pro-assets':
      return <PiProAssetPillarIcon className="w-20 h-20" />;
    default:
      return null;
  }
};

export const SubSectionView: React.FC<SubSectionViewProps> = ({
  activePillar,
  activeRoute,
  toolContext,
  currentUserName,
  onReturnToHub,
  onBackToHome,
}) => {
  const { t } = useAppLanguage();
  const { isCloudSynced } = useAccountSync();
  const [beautyEngineOpen, setBeautyEngineOpen] = useState(false);
  const [tradeActionNotice, setTradeActionNotice] = useState<string | null>(null);
  const [studioTab, setStudioTab] = useState<'editor' | 'ultra' | 'poplive'>(
    toolContext === 'live' ? 'poplive' : 'editor'
  );

  const isSignedInForAction = () => {
    const pi = getStoredPiSession();
    return Boolean(isCloudSynced || (pi?.verified && !pi.isFallback));
  };

  const handleTradeAction = (actionLabel: string) => {
    if (!isSignedInForAction()) {
      openLoginModal(`กรุณาเข้าสู่ระบบด้วย Pi Network หรือบัญชี Google เพื่อ${actionLabel}`);
      return;
    }
    setTradeActionNotice(`ยืนยันสิทธิ์บัญชีเรียบร้อยแล้ว — พร้อม${actionLabel}บน UniSociety Modern Trade Hub`);
  };

  // Other Ecosystem Pillar shell view (Pi Modern Trade Hub, PiLogis Hub, Pi Pro & Asset Services)
  if (activePillar !== 'popsocial') {
    const pillar = ECOSYSTEM_PILLARS.find((p) => p.id === activePillar);
    const localized = pillar ? t.pillars[pillar.id] : null;

    return (
      <section className="home-pillar-card rounded-[26px] p-6 sm:p-8 lg:p-10 text-center max-w-3xl mx-auto text-white">
        <div className="flex justify-center mb-4">{renderOtherPillarEmblem(activePillar)}</div>
        <p className="text-xs font-bold tracking-wide text-[#F0D27D]">
          UniSociety · {localized?.statusNote ?? pillar?.statusNote}
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold text-white mt-2">{pillar?.name}</h1>
        <p className="text-sm sm:text-base font-medium text-[#E8F3EE] mt-1">
          {localized?.subtitle ?? pillar?.subtitle} · {localized?.shortLabel ?? pillar?.thaiLabel}
        </p>
        <p className="text-sm sm:text-base text-[#E2EFE8]/90 mt-4 max-w-xl mx-auto leading-relaxed">
          {localized?.description ?? pillar?.description}
        </p>

        {activePillar === 'modern-trade' && (
          <div className="mt-6 space-y-3">
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => handleTradeAction('สั่งซื้อสินค้า')}
                className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#FDF2F4] hover:bg-white text-[#1B4332] border-2 border-[#D4AF37] text-sm font-extrabold cursor-pointer transition-colors"
              >
                🛍️ สั่งซื้อสินค้า
              </button>
              <button
                type="button"
                onClick={() => handleTradeAction('ลงขายสินค้า')}
                className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#0F3124] hover:bg-[#163F2F] text-[#F7E3A3] border-2 border-[#D4AF37]/80 text-sm font-extrabold cursor-pointer transition-colors"
              >
                🏪 ลงขายสินค้า
              </button>
            </div>
            {tradeActionNotice && (
              <p className="text-xs font-bold text-[#F7E3A3] bg-white/10 border border-[#D4AF37]/50 rounded-xl px-4 py-2 inline-block">
                ✓ {tradeActionNotice}
              </p>
            )}
          </div>
        )}

        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={onBackToHome}
            className="min-h-[48px] px-6 py-2.5 rounded-2xl btn-gold-foil text-sm sm:text-base font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-4.5 h-4.5" />
            <span>{t.backToHome}</span>
          </button>
          <button
            type="button"
            onClick={onReturnToHub}
            className="min-h-[48px] px-5 py-2.5 rounded-2xl bg-white/12 hover:bg-white/20 border border-[#D4AF37]/60 text-sm sm:text-base font-semibold text-[#F6DE95] cursor-pointer"
          >
            {t.enterPopSocialHub}
          </button>
        </div>
      </section>
    );
  }

  // PopChat & PopMeet Hub (Connected via Hub Card #4 & BottomNav 'chat' route)
  if (activeRoute === 'chat') {
    return (
      <PopChatMeetHub
        currentUserName={currentUserName}
        initialLaunchMeeting={toolContext === 'schedule-meeting'}
        onReturnToHub={onReturnToHub}
      />
    );
  }

  // PopSocial Branch Shell View (Feed / Profile / Studio / Chat)
  const branch = HUB_NAVIGATION_CARDS.find((c) => c.id === activeRoute);
  if (!branch) return null;

  const loc = t.hubCards[branch.id];
  const isStudio = branch.id === 'studio';

  return (
    <section
      className={`rounded-[26px] p-5 sm:p-7 lg:p-8 ${
        isStudio ? 'hub-card-emerald text-white' : 'glass-pearl text-[#163125]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-[#D4AF37]/30">
        <button
          type="button"
          onClick={onReturnToHub}
          className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
            isStudio
              ? 'bg-white/12 hover:bg-white/20 text-[#F5DC8E] border border-[#D4AF37]/50'
              : 'btn-champagne-soft text-[#0E4D34]'
          }`}
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t.backToHub}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {isStudio && (
            <button
              type="button"
              onClick={() => setBeautyEngineOpen(true)}
              className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#f6d87e] to-[#d4af37] hover:brightness-105 text-[#134632] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md transition cursor-pointer"
            >
              <span>✨ ฟิลเตอร์อัตโนมัติ (Auto-Match)</span>
            </button>
          )}
          <span
            className={`text-xs font-semibold px-3 py-1.5 rounded-full ${
              isStudio
                ? 'bg-white/12 text-[#F5DC8E] border border-[#D4AF37]/45'
                : 'bg-white/75 text-[#6D5320] border border-[#D4AF37]/45'
            }`}
          >
            {loc.badgeText}
          </span>
        </div>
      </div>

      {isStudio ? (
        <div className="pt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex flex-wrap bg-white/10 p-1 rounded-xl border border-[#D4AF37]/45 gap-1">
              <button
                type="button"
                onClick={() => setStudioTab('editor')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                  studioTab === 'editor'
                    ? 'bg-[#FFFFFF] text-[#0D472E] shadow-sm'
                    : 'text-[#F5DC8E] hover:text-white'
                }`}
              >
                Pop Studio Editor (ตัดต่อ & ส่งออก 4K)
              </button>
              <button
                type="button"
                onClick={() => setStudioTab('ultra')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                  studioTab === 'ultra'
                    ? 'bg-[#f6d87e] text-[#0D472E] shadow-sm'
                    : 'text-[#F5DC8E] hover:text-white'
                }`}
              >
                Ultra 3D Beauty & ไลฟ์สด
              </button>
              <button
                type="button"
                onClick={() => setStudioTab('poplive')}
                className={`px-3.5 py-2 rounded-lg text-xs font-extrabold transition cursor-pointer whitespace-nowrap ${
                  studioTab === 'poplive'
                    ? 'bg-gradient-to-r from-[#FF85CE] to-[#D4AF37] text-white shadow-sm'
                    : 'text-[#F5DC8E] hover:text-white'
                }`}
              >
                🔴 PopLive สด (TikTok · คู่/กลุ่ม/PK)
              </button>
            </div>
          </div>

          {studioTab === 'editor' ? (
            <PopStudioEditor />
          ) : studioTab === 'poplive' ? (
            <PopLiveArena hostName={currentUserName} />
          ) : (
            <div className="rounded-2xl overflow-hidden border border-[#f6d87e]/35 shadow-2xl">
              <PopStudioUltraEngine initialMode={toolContext === 'live' ? 'live' : 'video'} />
            </div>
          )}
        </div>
      ) : (
        <div className="py-8 sm:py-10 flex flex-col items-center text-center max-w-2xl mx-auto">
          <div className="mb-4">{renderBranchEmblem(branch.id)}</div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0E4D34]">
            {loc.title}
          </h1>
          <p className="text-sm sm:text-base font-semibold mt-1 text-[#6A5323]">
            {loc.subtitle}
          </p>
          <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#2D443A]">
            {loc.description}
          </p>

          {toolContext && (
            <p className="mt-4 text-xs font-medium px-3.5 py-1.5 rounded-full bg-[#0E4D34]/10 text-[#0E4D34]">
              {t.openedViaQuickTool}
            </p>
          )}

          <div className="mt-7 w-full grid grid-cols-1 sm:grid-cols-3 gap-3 text-left">
            <div className="p-4 rounded-2xl border bg-white/75 border-[#D4AF37]/35">
              <p className="text-xs font-bold text-[#0E4D34]">{t.subCard1Title}</p>
              <p className="text-xs mt-1 leading-relaxed text-[#3B5248]">{t.subCard1Desc}</p>
            </div>
            <div className="p-4 rounded-2xl border bg-white/75 border-[#D4AF37]/35">
              <p className="text-xs font-bold text-[#0E4D34]">{t.subCard2Title}</p>
              <p className="text-xs mt-1 leading-relaxed text-[#3B5248]">{t.subCard2Desc}</p>
            </div>
            <div className="p-4 rounded-2xl border bg-white/75 border-[#D4AF37]/35">
              <p className="text-xs font-bold text-[#0E4D34]">{t.subCard3Title}</p>
              <p className="text-xs mt-1 leading-relaxed text-[#3B5248]">{t.subCard3Desc}</p>
            </div>
          </div>
        </div>
      )}

      {isStudio && beautyEngineOpen && (
        <div
          className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-xs overflow-y-auto flex items-start sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="ฟิลเตอร์อัตโนมัติ (Auto-Match)"
          onClick={() => setBeautyEngineOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md mx-auto sm:rounded-3xl overflow-hidden shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setBeautyEngineOpen(false)}
              aria-label="ปิดหน้าต่างฟิลเตอร์อัตโนมัติ"
              className="fixed sm:absolute top-3 right-3 z-30 w-9 h-9 rounded-full bg-black/65 hover:bg-black/85 text-[#f6d87e] border border-[#f6d87e]/50 flex items-center justify-center shadow-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <AutoBeautyProfileEngine />
          </div>
        </div>
      )}
    </section>
  );
};
