import React from 'react';
import { Bell, Home, PlaySquare, User } from 'lucide-react';
import type { HomeTabId } from '../../types/popsocial';
import { AiConciergeHeadsetIcon } from './HomeEmblems';
import { useAppLanguage } from '../../context/AppLanguageContext';

interface HomeBottomNavProps {
  activeTab: HomeTabId;
  unreadCount: number;
  onSelectTab: (tab: HomeTabId) => void;
}

export const HomeBottomNav: React.FC<HomeBottomNavProps> = ({
  activeTab,
  unreadCount,
  onSelectTab,
}) => {
  const { t } = useAppLanguage();

  return (
    <nav
      aria-label={`UniSociety ${t.home}`}
      className="fixed bottom-0 left-0 right-0 z-40 bg-gradient-to-b from-[#133528] to-[#0B2219] border-t-2 border-[#CFA94E] shadow-[0_-10px_28px_-10px_rgba(7,26,18,0.55)] pb-safe"
    >
      <div className="max-w-3xl mx-auto grid grid-cols-5 items-end px-1 sm:px-4 pt-1.5 pb-1">
        {/* 1. Home */}
        <button
          type="button"
          onClick={() => onSelectTab('home')}
          aria-current={activeTab === 'home' ? 'page' : undefined}
          className="min-h-[54px] flex flex-col items-center justify-center gap-1 text-center cursor-pointer group"
        >
          <Home
            className={`w-6 h-6 transition-transform duration-150 group-hover:scale-105 ${
              activeTab === 'home' ? 'text-[#F3D88B]' : 'text-[#D6B151]'
            }`}
            fill="currentColor"
          />
          <span
            className={`text-[11px] sm:text-xs leading-tight whitespace-nowrap truncate max-w-full ${
              activeTab === 'home' ? 'font-bold text-white' : 'font-medium text-[#E5E8E4]'
            }`}
          >
            {t.home}
          </span>
        </button>

        {/* 2. Ideas */}
        <button
          type="button"
          onClick={() => onSelectTab('ideas')}
          aria-current={activeTab === 'ideas' ? 'page' : undefined}
          className="min-h-[54px] flex flex-col items-center justify-center gap-1 text-center cursor-pointer group"
        >
          <span className="relative inline-flex">
            <PlaySquare
              className={`w-6 h-6 transition-transform duration-150 group-hover:scale-105 ${
                activeTab === 'ideas' ? 'text-[#F3D88B]' : 'text-[#D6B151]'
              }`}
              fill="currentColor"
              stroke="#102F24"
              strokeWidth={1.6}
            />
            <span
              className="absolute -top-1 -right-1.5 w-3 h-3 rounded-full bg-[#F19A91] ring-2 ring-[#102F24]"
              aria-hidden="true"
            />
          </span>
          <span
            className={`text-[11px] sm:text-xs leading-tight whitespace-nowrap truncate max-w-full ${
              activeTab === 'ideas' ? 'font-bold text-white' : 'font-medium text-[#E5E8E4]'
            }`}
          >
            {t.ideas}
          </span>
        </button>

        {/* 3. AI Concierge (Raised Circular Gold Medallion) */}
        <button
          type="button"
          onClick={() => onSelectTab('concierge')}
          aria-label={t.aiConcierge}
          className="min-h-[54px] flex flex-col items-center justify-end gap-1 text-center cursor-pointer group"
        >
          <span className="home-concierge-medallion -mt-8 sm:-mt-9 w-15 h-15 sm:w-16 sm:h-16 rounded-full flex items-center justify-center transition-transform duration-200 group-hover:scale-105 group-active:scale-95">
            <AiConciergeHeadsetIcon className="w-8 h-8 sm:w-9 sm:h-9" />
          </span>
          <span className="text-[11px] sm:text-xs font-bold text-white leading-tight whitespace-nowrap tracking-tight truncate max-w-full">
            {t.aiConcierge}
          </span>
        </button>

        {/* 4. Notifications */}
        <button
          type="button"
          onClick={() => onSelectTab('notifications')}
          aria-current={activeTab === 'notifications' ? 'page' : undefined}
          className="min-h-[54px] flex flex-col items-center justify-center gap-1 text-center cursor-pointer group"
        >
          <span className="relative inline-flex">
            <Bell
              className={`w-6 h-6 transition-transform duration-150 group-hover:scale-105 ${
                activeTab === 'notifications' ? 'text-[#F3D88B]' : 'text-[#D6B151]'
              }`}
              fill="currentColor"
            />
            {unreadCount > 0 && (
              <span
                className="absolute -top-0.5 -right-1 w-3 h-3 rounded-full bg-[#F19A91] ring-2 ring-[#102F24]"
                aria-hidden="true"
              />
            )}
          </span>
          <span
            className={`text-[11px] sm:text-xs leading-tight whitespace-nowrap truncate max-w-full ${
              activeTab === 'notifications' ? 'font-bold text-white' : 'font-medium text-[#E5E8E4]'
            }`}
          >
            {t.notifications}
          </span>
        </button>

        {/* 5. Profile */}
        <button
          type="button"
          onClick={() => onSelectTab('profile')}
          aria-current={activeTab === 'profile' ? 'page' : undefined}
          className="min-h-[54px] flex flex-col items-center justify-center gap-1 text-center cursor-pointer group"
        >
          <User
            className={`w-6 h-6 transition-transform duration-150 group-hover:scale-105 ${
              activeTab === 'profile' ? 'text-[#F3D88B]' : 'text-[#D6B151]'
            }`}
            fill="currentColor"
          />
          <span
            className={`text-[11px] sm:text-xs leading-tight whitespace-nowrap truncate max-w-full ${
              activeTab === 'profile' ? 'font-bold text-white' : 'font-medium text-[#E5E8E4]'
            }`}
          >
            {t.profile}
          </span>
        </button>
      </div>
    </nav>
  );
};
