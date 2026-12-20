import React from 'react';
import { Crown } from 'lucide-react';
import { HUB_NAVIGATION_CARDS } from '../../config/popsocialData';
import type { HubNavigationCardItem, PopSocialRouteId } from '../../types/popsocial';
import {
  ChatHubEmblem,
  FeedHubEmblem,
  ProfileHubEmblem,
  StudioHubEmblem,
} from '../icons/PopSocialEmblems';
import { useAccessibility } from '../../context/AccessibilityContext';
import { useAppLanguage } from '../../context/AppLanguageContext';

interface HubNavigationGridProps {
  onNavigate: (route: PopSocialRouteId) => void;
}

const renderEmblem = (id: HubNavigationCardItem['id']) => {
  switch (id) {
    case 'feed':
      return <FeedHubEmblem />;
    case 'profile':
      return <ProfileHubEmblem />;
    case 'studio':
      return <StudioHubEmblem />;
    case 'chat':
      return <ChatHubEmblem />;
  }
};

const getCardSurfaceClass = (theme: HubNavigationCardItem['theme']) => {
  switch (theme) {
    case 'mint':
      return 'hub-card-mint';
    case 'blush':
      return 'hub-card-blush';
    case 'emerald':
      return 'hub-card-emerald';
    case 'ivory':
      return 'hub-card-ivory';
  }
};

export const HubNavigationGrid: React.FC<HubNavigationGridProps> = ({ onNavigate }) => {
  const { speakText, setVoiceModalOpen, toggleLiveCaptions, toggleSignLanguage, announce } =
    useAccessibility();
  const { t } = useAppLanguage();

  const handleBadgeAction = (e: React.MouseEvent, card: HubNavigationCardItem) => {
    e.stopPropagation();
    const loc = t.hubCards[card.id];
    if (card.id === 'studio') {
      announce(`${loc.title}: ${loc.description}`, true);
      setVoiceModalOpen(true);
    } else if (card.id === 'chat') {
      toggleLiveCaptions();
      toggleSignLanguage();
      announce(`${loc.title}: ${loc.badgeText}`, true);
    } else {
      speakText(`${loc.title} ${loc.subtitle} — ${loc.description}`, { force: true });
    }
  };

  return (
    <section aria-label={t.popSocialMenuLabel}>
      <div className="grid grid-cols-2 lg:grid-cols-2 2xl:grid-cols-4 gap-3 sm:gap-4 lg:gap-5">
        {HUB_NAVIGATION_CARDS.map((card) => {
          const isEmerald = card.theme === 'emerald';
          const loc = t.hubCards[card.id];

          return (
            <article
              key={card.id}
              className={`relative overflow-hidden rounded-[22px] sm:rounded-[26px] p-3.5 sm:p-5 lg:p-6 flex flex-col justify-between text-center transition-transform duration-200 hover:-translate-y-0.5 ${getCardSurfaceClass(
                card.theme
              )}`}
            >
              {/* Signature Gold Corner Crown Ribbon on Pop Studio (Card 3) */}
              {isEmerald && (
                <div
                  className="absolute top-0 right-0 w-16 h-16 overflow-hidden pointer-events-none"
                  aria-hidden="true"
                >
                  <div className="absolute -top-8 -right-8 w-16 h-16 rotate-45 bg-[#082D1E] border-b-2 border-[#E5C66B]/90" />
                  <Crown className="absolute top-2 right-2 w-4 h-4 text-[#F3DA8B] fill-[#D4AF37]" />
                </div>
              )}

              {/* Top Emblem + Copy */}
              <div className="flex flex-col items-center">
                <div className="mb-2.5 sm:mb-3.5 flex items-center justify-center">
                  {renderEmblem(card.id)}
                </div>

                <h3
                  className={`text-[16px] sm:text-xl lg:text-[22px] font-bold leading-snug tracking-tight ${
                    isEmerald ? 'text-[#F5DC8E]' : 'text-[#0E4D34]'
                  }`}
                >
                  {loc.title}
                </h3>

                <p
                  className={`text-xs sm:text-sm font-semibold mt-0.5 ${
                    isEmerald ? 'text-[#F1E8CE]' : 'text-[#2B4E3F]'
                  }`}
                >
                  {loc.subtitle}
                </p>

                <p
                  className={`mt-2 sm:mt-2.5 text-[11.5px] sm:text-[13.5px] lg:text-sm leading-relaxed max-w-[30ch] ${
                    isEmerald ? 'text-[#EBF5F0]/92' : 'text-[#2D443A]'
                  }`}
                >
                  {loc.description}
                </p>
              </div>

              {/* Bottom: Interactive Accessibility Feature Badge + Gold Foil CTA */}
              <div className="mt-3.5 sm:mt-5 flex flex-col items-center gap-2.5 sm:gap-3">
                <button
                  type="button"
                  onClick={(e) => handleBadgeAction(e, card)}
                  className={`inline-flex items-center justify-center min-h-[34px] px-2.5 sm:px-3.5 py-1 rounded-full text-[10.5px] sm:text-xs font-medium transition-colors cursor-pointer max-w-full ${
                    isEmerald
                      ? 'bg-[#FFF7E0]/14 text-[#F9E7B0] border border-[#E5C66B]/45 hover:bg-[#FFF7E0]/24'
                      : 'bg-white/75 text-[#5C4311] border border-[#D4AF37]/45 hover:bg-white'
                  }`}
                  title={loc.badgeText}
                >
                  <span className="truncate">{loc.badgeText}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    announce(`${loc.title} ${loc.subtitle}`);
                    onNavigate(card.id);
                  }}
                  className="w-full min-h-[44px] sm:min-h-[46px] px-3 sm:px-4 py-2 rounded-xl sm:rounded-2xl btn-gold-foil text-xs sm:text-sm lg:text-[15px] font-bold tracking-tight flex items-center justify-center whitespace-nowrap transition-all duration-150 cursor-pointer"
                >
                  {loc.buttonText}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};
