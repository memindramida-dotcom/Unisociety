import React from 'react';
import { Accessibility } from 'lucide-react';
import { useAccessibility } from '../../context/AccessibilityContext';
import { useAppLanguage } from '../../context/AppLanguageContext';

export const AccessibilityAssistBar: React.FC = () => {
  const {
    disabilityMode,
    toggleDisabilityMode,
    setVoiceModalOpen,
    textScale,
    cycleTextScale,
    liveCaptionsEnabled,
    toggleLiveCaptions,
    signLanguageEnabled,
    toggleSignLanguage,
    announce,
  } = useAccessibility();
  const { t } = useAppLanguage();

  const textScaleTag =
    textScale === 'large' ? ' (112%)' : textScale === 'xlarge' ? ' (125%)' : '';

  return (
    <section
      aria-label={t.accessibilityAssistTitle}
      className="glass-pearl rounded-[22px] p-3.5 sm:p-4 lg:px-5 lg:py-4"
    >
      {/* Top Row: Heading + Disability Mode Switch */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-[#D4AF37]/25">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-7 h-7 rounded-full bg-gradient-to-b from-[#EED58B] to-[#B98E28] text-[#103827] flex items-center justify-center shadow-xs shrink-0"
            aria-hidden="true"
          >
            <Accessibility className="w-4 h-4 stroke-[2.2]" />
          </span>
          <h2 className="text-[13px] sm:text-sm lg:text-[15px] font-bold text-[#143728] leading-snug">
            {t.accessibilityAssistTitle}
          </h2>
        </div>

        <label className="inline-flex items-center gap-2.5 cursor-pointer select-none min-h-[44px] -my-1.5 px-1">
          <span className="text-xs sm:text-[13px] font-semibold text-[#5C4311] whitespace-nowrap">
            {t.disabilityModeLabel}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={disabilityMode}
            aria-label={t.disabilityModeLabel}
            onClick={toggleDisabilityMode}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors duration-200 cursor-pointer ${
              disabilityMode
                ? 'bg-[#0E4D34] border-[#D4AF37]'
                : 'bg-[#E7D8B6] border-[#C9A64C]/80'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
                disabilityMode ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </label>
      </div>

      {/* Bottom Row: 4 Assistive Action Controls */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5 pt-3">
        <button
          type="button"
          onClick={() => {
            announce(t.voiceModalSubtitle, true);
            setVoiceModalOpen(true);
          }}
          className="min-h-[44px] px-2.5 py-2 rounded-xl btn-champagne-soft text-xs sm:text-[13px] font-semibold text-[#183B2C] flex items-center justify-center gap-1.5 transition-all duration-150 active:scale-[0.98] cursor-pointer whitespace-nowrap"
        >
          <span className="truncate">{t.voiceCommandShort}</span>
        </button>

        <button
          type="button"
          onClick={cycleTextScale}
          aria-pressed={textScale !== 'normal'}
          className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs sm:text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-all duration-150 active:scale-[0.98] cursor-pointer whitespace-nowrap ${
            textScale !== 'normal' ? 'btn-champagne-active' : 'btn-champagne-soft text-[#183B2C]'
          }`}
        >
          <span className="truncate">
            {t.textScaleBtn}
            {textScaleTag}
          </span>
        </button>

        <button
          type="button"
          onClick={toggleLiveCaptions}
          aria-pressed={liveCaptionsEnabled}
          className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs sm:text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-all duration-150 active:scale-[0.98] cursor-pointer whitespace-nowrap ${
            liveCaptionsEnabled ? 'btn-champagne-active' : 'btn-champagne-soft text-[#183B2C]'
          }`}
        >
          <span className="truncate">{t.liveCaptionsBtn}</span>
        </button>

        <button
          type="button"
          onClick={toggleSignLanguage}
          aria-pressed={signLanguageEnabled}
          className={`min-h-[44px] px-2.5 py-2 rounded-xl text-xs sm:text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-all duration-150 active:scale-[0.98] cursor-pointer whitespace-nowrap ${
            signLanguageEnabled ? 'btn-champagne-active' : 'btn-champagne-soft text-[#183B2C]'
          }`}
        >
          <span className="truncate">{t.signLanguageBtn}</span>
        </button>
      </div>
    </section>
  );
};
