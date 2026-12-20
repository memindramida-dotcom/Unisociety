import React from 'react';
import { BookOpenText, Clapperboard, Home, MessageCircle, Newspaper, User } from 'lucide-react';
import { POPSOCIAL_MENU_ITEMS } from '../../config/popsocialData';
import type { PopSocialRouteId } from '../../types/popsocial';
import { useAccessibility } from '../../context/AccessibilityContext';
import { useAppLanguage } from '../../context/AppLanguageContext';

interface BottomNavProps {
  activeRoute: PopSocialRouteId;
  onSelectRoute: (route: PopSocialRouteId) => void;
}

const renderIcon = (id: PopSocialRouteId, isActive: boolean, isFeedMode: boolean) => {
  const cls = isFeedMode
    ? `w-[22px] h-[22px] transition-transform duration-150 ${
        isActive ? 'text-[#B5891E] scale-105 stroke-[2.2]' : 'text-[#C89D32] stroke-[1.9]'
      }`
    : `w-5 h-5 transition-transform duration-150 ${
        isActive ? 'text-[#0E4D34] scale-105 stroke-[2.3]' : 'text-[#7A5E27] stroke-[1.8]'
      }`;

  const activeFill = isFeedMode ? '#D4AF37' : '#0E4D34';
  const feedIdleFill = isFeedMode ? '#D4AF37' : 'none';

  switch (id) {
    case 'hub':
      return <Home className={cls} fill={isActive ? activeFill : feedIdleFill} />;
    case 'feed':
      return <Newspaper className={cls} fill={isFeedMode ? (isActive ? '#D4AF37' : '#E7C86E') : 'none'} />;
    case 'news':
      return <BookOpenText className={cls} fill="none" />;
    case 'studio':
      return <Clapperboard className={cls} fill={isFeedMode ? (isActive ? '#D4AF37' : '#E7C86E') : 'none'} />;
    case 'chat':
      return <MessageCircle className={cls} fill={isFeedMode ? (isActive ? '#D4AF37' : '#E7C86E') : 'none'} />;
    case 'profile':
      return <User className={cls} fill={isFeedMode ? (isActive ? '#D4AF37' : '#E7C86E') : 'none'} />;
  }
};

export const BottomNav: React.FC<BottomNavProps> = ({ activeRoute, onSelectRoute }) => {
  const { announce } = useAccessibility();
  const { t } = useAppLanguage();
  const isFeedMode = activeRoute === 'feed';
  const isNewsMode = activeRoute === 'news';

  return (
    <nav
      aria-label={t.popSocialMenuLabel}
      className={`lg:hidden fixed bottom-0 left-0 right-0 z-40 backdrop-blur-md pb-safe transition-colors ${
        isNewsMode
          ? 'bg-[#FBF9F5]/96 border-t border-[#D8D0C2] shadow-[0_-6px_18px_-10px_rgba(28,25,23,0.14)]'
          : isFeedMode
            ? 'bg-[#FCE8EC]/96 border-t border-[#D4AF37]/30 shadow-[0_-8px_24px_-12px_rgba(27,67,50,0.16)]'
            : 'bg-[#FFF8F6]/94 border-t border-[#D4AF37]/45 shadow-[0_-8px_24px_-12px_rgba(92,67,17,0.18)]'
      }`}
    >
      <div className="max-w-2xl mx-auto grid grid-cols-6 items-stretch">
        {POPSOCIAL_MENU_ITEMS.map((item) => {
          const isActive = activeRoute === item.id;
          const loc = t.menuItems[item.id];

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                announce(loc.label);
                onSelectRoute(item.id);
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`relative min-h-[60px] px-1 pt-2 pb-1.5 flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                isFeedMode
                  ? isActive
                    ? 'bg-[#F8DCE2]/75'
                    : 'hover:bg-[#FDF2F4]/70'
                  : isActive
                    ? 'bg-[#F7E9C8]/55'
                    : 'hover:bg-white/60'
              }`}
            >
              {/* Gold top highlight bar for active tab */}
              {isActive && (
                <span
                  className="absolute top-0 left-2.5 right-2.5 h-[3px] rounded-b-full bg-gradient-to-r from-[#E8CB78] via-[#D4AF37] to-[#B48720]"
                  aria-hidden="true"
                />
              )}
              {renderIcon(item.id, isActive, isFeedMode)}
              <span
                className={`text-[10px] sm:text-xs leading-tight whitespace-nowrap truncate max-w-full ${
                  isNewsMode
                    ? isActive
                      ? 'font-bold text-[#14532D]'
                      : 'font-medium text-[#57534E]'
                    : isFeedMode
                      ? isActive
                        ? 'font-bold text-[#1B4332]'
                        : 'font-semibold text-[#1B4332]/85'
                      : isActive
                        ? 'font-bold text-[#0E4D34]'
                        : 'font-medium text-[#6C5425]'
                }`}
              >
                {loc.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
