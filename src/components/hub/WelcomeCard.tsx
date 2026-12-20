import React from 'react';
import { AudioLines, Award } from 'lucide-react';
import type { UserIdentity } from '../../types/popsocial';
import { CreatorAvatar, VerifiedKycBadge } from '../icons/PopSocialEmblems';
import { useAccessibility } from '../../context/AccessibilityContext';
import { useAppLanguage } from '../../context/AppLanguageContext';

interface WelcomeCardProps {
  user: UserIdentity;
}

export const WelcomeCard: React.FC<WelcomeCardProps> = ({ user }) => {
  const { setVoiceModalOpen, announce } = useAccessibility();
  const { t } = useAppLanguage();

  const handleOpenVoice = () => {
    announce(t.voiceModalSubtitle, true);
    setVoiceModalOpen(true);
  };

  return (
    <section
      aria-label={t.welcomeToPopSocial}
      className="glass-pearl rounded-[24px] p-4 sm:p-5 lg:p-6 transition-shadow duration-200"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 lg:gap-6">
        {/* Left: Avatar + Creator Identity */}
        <div className="flex items-center gap-3.5 sm:gap-4 lg:gap-5 min-w-0">
          <CreatorAvatar displayName={user.displayName} avatarUrl={user.avatarUrl} size="lg" />

          <div className="min-w-0 flex-1">
            <p className="text-xs sm:text-sm font-medium text-[#8C6D2E] tracking-wide">
              {t.welcomeToPopSocial}
            </p>

            <div className="flex items-center gap-1.5 sm:gap-2 mt-0.5 flex-wrap">
              <h1 className="text-xl sm:text-2xl lg:text-[26px] font-bold text-[#0E4D34] leading-tight tracking-tight">
                {user.displayName}
              </h1>
              <VerifiedKycBadge status={user.kycStatus} className="w-5 h-5 sm:w-5.5 sm:h-5.5" />
            </div>

            <div className="flex items-center gap-1.5 mt-1 text-xs sm:text-sm text-[#2C463A] font-medium">
              <Award className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#9A7A32] shrink-0" aria-hidden="true" />
              <span className="tabular-nums">
                {user.roleTitle} • {user.followerSummary}
              </span>
            </div>

            <p className="mt-1.5 text-xs sm:text-sm text-[#1E3B2E]/90 font-medium">
              {t.chooseDestination}
            </p>
          </div>
        </div>

        {/* Right: Voice Command Trigger */}
        <div className="shrink-0 sm:self-center">
          <button
            type="button"
            onClick={handleOpenVoice}
            className="w-full sm:w-auto min-h-[48px] px-4 py-2.5 sm:px-4.5 sm:py-3 rounded-2xl btn-champagne-soft flex sm:flex-col items-center justify-center gap-2 sm:gap-1.5 text-center transition-all duration-150 hover:shadow-md active:scale-[0.98] cursor-pointer"
            aria-label={t.voiceCommandLabel}
          >
            <span
              className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-gradient-to-b from-[#F4DF9B] to-[#C89C2E] text-[#103827] flex items-center justify-center shadow-sm shrink-0"
              aria-hidden="true"
            >
              <AudioLines className="w-4.5 h-4.5 sm:w-5 sm:h-5 stroke-[2.2]" />
            </span>
            <span className="text-xs sm:text-[13px] font-semibold text-[#5C4311] leading-snug">
              🎙️ {t.voiceCommandLabel}
            </span>
          </button>
        </div>
      </div>
    </section>
  );
};
