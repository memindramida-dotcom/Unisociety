import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Headphones,
  Image as ImageIcon,
  Languages,
  Loader2,
  Music2,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react';
import {
  SUPPORTED_CONTENT_LANGUAGES,
  getContentLanguageOption,
  getTranslationPreferences,
  setAudioTargetLanguage,
  setTextTargetLanguage,
  subscribeTranslationPreferences,
  translateContentText,
  type ContentLanguageCode,
  type TranslationPreferencesState,
  type VideoDubSnapshot,
} from '../../utils/contentTranslation';
import { useAppLanguage } from '../../context/AppLanguageContext';
import { useAiFeaturesEnabled } from '../../utils/aiPreferenceStore';
import { ViewportPopoverMenu } from '../common/ViewportPopoverMenu';

export const useTranslationPreferences = (): TranslationPreferencesState => {
  const [prefs, setPrefs] = useState<TranslationPreferencesState>(() =>
    getTranslationPreferences()
  );

  useEffect(() => {
    setPrefs(getTranslationPreferences());
    return subscribeTranslationPreferences(setPrefs);
  }, []);

  return prefs;
};

// ============================================================================
// 1. Independent Text / Image / Music Lyrics Translation Block (Viewport-Safe)
// ============================================================================

export type TranslationContentKind = 'text' | 'image' | 'music';

interface PostTextTranslationBlockProps {
  sourceText: string;
  contentKind?: TranslationContentKind;
  variant?: 'feed' | 'overlay';
  customTriggerLabel?: string;
  className?: string;
}

export const PostTextTranslationBlock: React.FC<PostTextTranslationBlockProps> = ({
  sourceText,
  contentKind = 'text',
  variant = 'feed',
  customTriggerLabel,
  className = '',
}) => {
  const { textTargetLang } = useTranslationPreferences();
  const { t, appLang } = useAppLanguage();
  const [aiEnabled] = useAiFeaturesEnabled();
  const [showTranslated, setShowTranslated] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [translatedText, setTranslatedText] = useState<string | null>(null);
  const [translatedForLang, setTranslatedForLang] = useState<ContentLanguageCode | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerBtnRef = useRef<HTMLButtonElement | null>(null);
  const requestIdRef = useRef(0);

  const trimmedSource = sourceText.trim();
  const targetMeta = getContentLanguageOption(textTargetLang);
  const targetDisplayName = appLang === 'th' ? targetMeta.thaiName : targetMeta.nativeName;

  const runTranslate = async (lang: ContentLanguageCode) => {
    if (!trimmedSource || !aiEnabled) return;
    const reqId = ++requestIdRef.current;
    setIsLoading(true);
    setStatusNotice(null);
    const res = await translateContentText(trimmedSource, lang);
    if (reqId !== requestIdRef.current) return;
    setIsLoading(false);

    if (res.unavailable) {
      setTranslatedText(null);
      setTranslatedForLang(lang);
      setStatusNotice(res.fallbackMessage ?? 'Unable to translate right now — showing original.');
      return;
    }

    if (res.isSameLanguage) {
      const langMeta = getContentLanguageOption(lang);
      setTranslatedText(null);
      setTranslatedForLang(lang);
      setStatusNotice(
        appLang === 'th'
          ? `ข้อความต้นฉบับเป็น${langMeta.thaiName}อยู่แล้ว — เลือกภาษาอื่นด้านขวาเพื่อแปลได้ทันที`
          : `Already in ${langMeta.nativeName} — choose another language on the right to translate immediately.`
      );
      return;
    }

    setTranslatedText(res.translatedText);
    setTranslatedForLang(lang);
    setStatusNotice(null);
  };

  // Automatically re-translate immediately whenever the user switches target language while open
  useEffect(() => {
    if (!aiEnabled || !showTranslated || !trimmedSource) return;
    if (translatedForLang === textTargetLang) return;
    void runTranslate(textTargetLang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiEnabled, textTargetLang, showTranslated, trimmedSource]);

  // Immediately clear any open AI translation when the user turns off AI features
  useEffect(() => {
    if (!aiEnabled) {
      requestIdRef.current += 1;
      setShowTranslated(false);
      setPickerOpen(false);
      setIsLoading(false);
      setStatusNotice(null);
    }
  }, [aiEnabled]);

  // Reset cached state if post content itself changes (e.g. edited or switched slide/clip)
  useEffect(() => {
    setShowTranslated(false);
    setTranslatedText(null);
    setTranslatedForLang(null);
    setStatusNotice(null);
    setIsLoading(false);
  }, [trimmedSource]);

  if (!trimmedSource || !aiEnabled) return null;

  const isOverlay = variant === 'overlay';
  const isMusic = contentKind === 'music';
  const isImage = contentKind === 'image';

  const handleToggleTranslate = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (showTranslated) {
      setShowTranslated(false);
      setStatusNotice(null);
      return;
    }
    setShowTranslated(true);
    if (translatedForLang !== textTargetLang || (!translatedText && !statusNotice)) {
      void runTranslate(textTargetLang);
    }
  };

  const handleChooseLanguage = (e: React.MouseEvent, code: ContentLanguageCode) => {
    e.stopPropagation();
    setTextTargetLanguage(code);
    setPickerOpen(false);
    setShowTranslated(true);
    // Trigger immediate translation right away (zero silent/idle delay)
    void runTranslate(code);
  };

  const idleButtonLabel =
    customTriggerLabel ??
    (isMusic
      ? `${t.translateMusicLyricsBtn} (${targetMeta.nativeName})`
      : isImage
        ? `${t.translateImageCaptionBtn} (${targetMeta.nativeName})`
        : `${t.translateToPrefix} ${targetDisplayName}`);

  return (
    <div
      data-no-stage-swipe="true"
      onClick={(e) => e.stopPropagation()}
      className={`mt-1.5 space-y-1.5 ${className}`}
    >
      {/* Compact Trigger Row: Translate/Original Toggle + Viewport-Clamped Language Picker */}
      <div className="flex items-center flex-wrap gap-1.5">
        <button
          type="button"
          onClick={handleToggleTranslate}
          className={`inline-flex items-center gap-1 text-[12px] font-semibold transition-colors cursor-pointer touch-manipulation ${
            isOverlay
              ? 'px-2.5 py-1 rounded-full bg-black/55 hover:bg-black/75 border border-white/25 text-[#F5DC8E]'
              : 'py-0.5 text-[#2D6A4F] hover:text-[#1B4332]'
          }`}
        >
          {isLoading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          ) : showTranslated ? (
            <RotateCcw className="w-3 h-3 shrink-0" />
          ) : isMusic ? (
            <Music2 className="w-3.5 h-3.5 shrink-0" />
          ) : isImage ? (
            <ImageIcon className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <Languages className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>
            {isLoading
              ? `${t.translatingToPrefix} ${targetDisplayName}...`
              : showTranslated
                ? t.viewOriginal
                : idleButtonLabel}
          </span>
        </button>

        {/* Independent Text Target Language Selector (Portaled & Viewport-Clamped) */}
        <button
          ref={pickerBtnRef}
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setPickerOpen((prev) => !prev);
          }}
          aria-label={t.chooseTextLangHeading}
          aria-expanded={pickerOpen}
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold transition-colors cursor-pointer touch-manipulation ${
            isOverlay
              ? 'bg-black/55 hover:bg-black/75 border border-white/25 text-white/95'
              : 'bg-[#FDF2F4] hover:bg-[#F7DFE5] border border-[#E6C9D0] text-[#1B4332]'
          }`}
        >
          <span>{targetMeta.nativeName}</span>
          <ChevronDown className="w-3 h-3 opacity-80" />
        </button>

        <ViewportPopoverMenu
          open={pickerOpen}
          anchorRef={pickerBtnRef}
          onClose={() => setPickerOpen(false)}
          preferredAlign="left"
          preferredDirection={isOverlay ? 'up' : 'down'}
          widthPx={224}
          maxHeightPx={276}
          ariaLabel={t.chooseTextLangHeading}
          className={
            isOverlay
              ? 'bg-[#10291F]/98 border border-[#D4AF37]/75 text-white backdrop-blur-md'
              : 'bg-[#FFFDFD] border border-[#D4AF37]/70 text-[#1B4332]'
          }
        >
          <p
            className={`px-2.5 py-1 text-[10.5px] font-bold ${
              isOverlay ? 'text-[#F5DC8E]' : 'text-[#8C6A1B]'
            }`}
          >
            {t.chooseTextLangHeading}
          </p>
          {isMusic && (
            <p
              className={`px-2.5 pb-1.5 text-[10px] leading-snug ${
                isOverlay ? 'text-white/75' : 'text-[#557466]'
              }`}
            >
              🎵 {t.musicTextOnlyNotice}
            </p>
          )}
          {SUPPORTED_CONTENT_LANGUAGES.map((lang) => {
            const selected = lang.code === textTargetLang;
            return (
              <button
                key={lang.code}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                onClick={(e) => handleChooseLanguage(e, lang.code)}
                className={`w-full px-2.5 py-1.5 rounded-xl text-left text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  selected
                    ? isOverlay
                      ? 'bg-[#D4AF37]/25 text-[#F6DE92]'
                      : 'bg-[#FDF2F4] text-[#1B4332] font-bold'
                    : isOverlay
                      ? 'text-white/90 hover:bg-white/10'
                      : 'text-[#2C4A3E] hover:bg-[#FDF6F8]'
                }`}
              >
                <span className="truncate">
                  {lang.nativeName}{' '}
                  <span className={isOverlay ? 'text-white/60 font-normal' : 'text-[#6A8377] font-normal'}>
                    ({appLang === 'th' ? lang.thaiName : lang.code.toUpperCase()})
                  </span>
                </span>
                {selected && <Check className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />}
              </button>
            );
          })}
        </ViewportPopoverMenu>
      </div>

      {/* Translated Text Output Box */}
      {showTranslated && translatedText && (
        <div
          className={`rounded-xl px-3 py-2 text-[13.5px] sm:text-[14.5px] leading-relaxed whitespace-pre-line ${
            isOverlay
              ? 'bg-black/68 border border-[#D4AF37]/50 text-white backdrop-blur-xs'
              : 'bg-[#FDF8F9] border border-[#EED8DC] text-[#1B4332]'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
            <span
              className={`inline-flex items-center gap-1.5 text-[10.5px] font-bold ${
                isOverlay ? 'text-[#F5DC8E]' : 'text-[#8C6A1B]'
              }`}
            >
              <span>
                {isMusic ? '🎵 ' : isImage ? '🖼️ ' : ''}
                {t.translatedToLabel} {targetMeta.nativeName}
              </span>
              <span
                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9.5px] font-bold ${
                  isOverlay
                    ? 'bg-[#D4AF37]/20 text-[#F6DE92] border border-[#D4AF37]/45'
                    : 'bg-[#1B4332]/8 text-[#1B4332] border border-[#D4AF37]/45'
                }`}
              >
                <Sparkles className="w-2.5 h-2.5 shrink-0" />
                <span>{appLang === 'th' ? 'AI ช่วยแปลภาษา' : 'AI Translated'}</span>
              </span>
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowTranslated(false);
              }}
              className={`text-[10.5px] font-bold underline cursor-pointer ${
                isOverlay ? 'text-white/80 hover:text-white' : 'text-[#355A49] hover:text-[#1B4332]'
              }`}
            >
              {t.originalShort}
            </button>
          </div>
          {isMusic && (
            <p
              className={`mb-1 text-[10.5px] font-medium ${
                isOverlay ? 'text-emerald-200/90' : 'text-[#2D6A4F]'
              }`}
            >
              {t.musicTextOnlyNotice}
            </p>
          )}
          <p>{translatedText}</p>
        </div>
      )}

      {/* Safe Fallback / Same-Language Notice */}
      {showTranslated && statusNotice && !translatedText && !isLoading && (
        <p
          className={`text-[11.5px] px-2.5 py-1.5 rounded-xl ${
            isOverlay
              ? 'bg-black/60 border border-white/20 text-white/90'
              : 'bg-[#FDF5F7] border border-[#EED8DC] text-[#577366]'
          }`}
        >
          {statusNotice}
        </p>
      )}
    </div>
  );
};

// ============================================================================
// 2. Independent Video Audio Language Selector (Portaled & Viewport-Clamped)
// ============================================================================

interface VideoAudioLanguageControlProps {
  mode: 'original' | 'translated';
  audioTargetLang: ContentLanguageCode;
  dubState?: VideoDubSnapshot['state'];
  onSelectOriginal: () => void;
  onSelectTranslatedLanguage: (lang: ContentLanguageCode) => void;
  variant?: 'inline' | 'viewer';
  menuAlign?: 'left' | 'right';
  menuDirection?: 'up' | 'down';
  /**
   * When true (music-only track), preserves original music audio untouched
   * and signals text-only translation instead of synthesizing voice over music.
   */
  isMusicOnly?: boolean;
}

export const VideoAudioLanguageControl: React.FC<VideoAudioLanguageControlProps> = ({
  mode,
  audioTargetLang,
  dubState,
  onSelectOriginal,
  onSelectTranslatedLanguage,
  variant = 'viewer',
  menuAlign = 'right',
  menuDirection = 'down',
  isMusicOnly = false,
}) => {
  const { t, appLang } = useAppLanguage();
  const [aiEnabled] = useAiFeaturesEnabled();
  const [open, setOpen] = useState(false);
  const triggerBtnRef = useRef<HTMLButtonElement | null>(null);
  const langMeta = getContentLanguageOption(audioTargetLang);
  const isTranslatedActive = mode === 'translated';
  const isLoading = isTranslatedActive && dubState === 'loading';

  // Restore original human audio immediately if user turns AI features OFF
  useEffect(() => {
    if (!aiEnabled) {
      setOpen(false);
      if (mode === 'translated') {
        onSelectOriginal();
      }
    }
  }, [aiEnabled, mode, onSelectOriginal]);

  // For music-only clips or when AI features are disabled by the user, keep original human audio untouched
  if (isMusicOnly || !aiEnabled) {
    return (
      <span
        data-no-stage-swipe="true"
        onClick={(e) => e.stopPropagation()}
        title={isMusicOnly ? t.musicTextOnlyNotice : t.originalAudioOption}
        className={`inline-flex items-center gap-1 rounded-full font-bold bg-black/55 text-[#F6DE92] border border-[#D4AF37]/45 ${
          variant === 'inline'
            ? 'min-h-[34px] px-2.5 py-1 text-[11px]'
            : 'min-h-[38px] px-3 py-1.5 text-[11.5px]'
        }`}
      >
        {isMusicOnly ? (
          <Music2 className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Volume2 className="w-3.5 h-3.5 shrink-0" />
        )}
        <span className="max-w-[92px] truncate">{t.originalAudioShort}</span>
      </span>
    );
  }

  return (
    <div
      data-no-stage-swipe="true"
      onClick={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      className="relative"
    >
      <button
        ref={triggerBtnRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        aria-label={t.chooseAudioLangHeading}
        aria-expanded={open}
        title={
          isTranslatedActive
            ? `${t.audioShortPrefix}: ${langMeta.nativeName}`
            : t.originalAudioOption
        }
        className={`inline-flex items-center gap-1 rounded-full font-bold transition-all cursor-pointer touch-manipulation ${
          variant === 'inline'
            ? 'min-h-[34px] px-2.5 py-1 text-[11px] shadow-md'
            : 'min-h-[38px] px-2.5 sm:px-3 py-1.5 text-[11.5px]'
        } ${
          isTranslatedActive
            ? 'bg-[#D4AF37] text-[#143326] border border-[#F8E7B5]'
            : 'bg-black/55 hover:bg-black/75 text-white border border-white/25'
        }`}
      >
        {isLoading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
        ) : (
          <Headphones className="w-3.5 h-3.5 shrink-0" />
        )}
        <span className="max-w-[78px] truncate">
          {isTranslatedActive
            ? `${t.audioShortPrefix} ${langMeta.shortLabel}`
            : t.originalAudioShort}
        </span>
        <ChevronDown className="w-3 h-3 shrink-0 opacity-85" />
      </button>

      <ViewportPopoverMenu
        open={open}
        anchorRef={triggerBtnRef}
        onClose={() => setOpen(false)}
        preferredAlign={menuAlign}
        preferredDirection={menuDirection}
        widthPx={232}
        maxHeightPx={290}
        ariaLabel={t.chooseAudioLangHeading}
        className="bg-[#10291F]/98 backdrop-blur-md border border-[#D4AF37]/80 text-white"
      >
        <p className="px-2.5 py-1 text-[10.5px] font-bold text-[#F5DC8E]">
          {t.chooseAudioLangHeading}
        </p>

        {/* Option 0: Original Audio */}
        <button
          type="button"
          role="menuitemradio"
          aria-checked={mode === 'original'}
          onClick={(e) => {
            e.stopPropagation();
            setOpen(false);
            onSelectOriginal();
          }}
          className={`w-full px-2.5 py-2 rounded-xl text-left text-xs font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
            mode === 'original'
              ? 'bg-[#D4AF37]/25 text-[#F6DE92]'
              : 'text-white/90 hover:bg-white/10'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            <Volume2 className="w-3.5 h-3.5 text-[#F5DC8E]" />
            <span>{t.originalAudioOption}</span>
          </span>
          {mode === 'original' && <Check className="w-3.5 h-3.5 text-[#F6DE92] shrink-0" />}
        </button>

        <div className="my-1 border-t border-white/15" />

        <p className="px-2.5 py-0.5 text-[10px] font-semibold text-white/65">
          {t.listenTranslatedAudioHint}
        </p>

        {SUPPORTED_CONTENT_LANGUAGES.map((lang) => {
          const isSelected = mode === 'translated' && audioTargetLang === lang.code;
          return (
            <button
              key={lang.code}
              type="button"
              role="menuitemradio"
              aria-checked={isSelected}
              onClick={(e) => {
                e.stopPropagation();
                setAudioTargetLanguage(lang.code);
                setOpen(false);
                onSelectTranslatedLanguage(lang.code);
              }}
              className={`w-full px-2.5 py-1.5 rounded-xl text-left text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#D4AF37]/25 text-[#F6DE92]'
                  : 'text-white/90 hover:bg-white/10'
              }`}
            >
              <span className="truncate">
                {lang.nativeName}{' '}
                <span className="text-white/60 font-normal">
                  ({appLang === 'th' ? lang.thaiName : lang.code.toUpperCase()})
                </span>
              </span>
              {isSelected && <Check className="w-3.5 h-3.5 text-[#F6DE92] shrink-0" />}
            </button>
          );
        })}
      </ViewportPopoverMenu>
    </div>
  );
};

// ============================================================================
// 3. Translated Subtitle / Safe Fallback Overlay Strip for Videos & Clips
// ============================================================================

interface VideoTranslatedSubtitleBarProps {
  mode: 'original' | 'translated';
  dubSnapshot: VideoDubSnapshot;
  ownerId: string;
  audioTargetLang: ContentLanguageCode;
  isMuted: boolean;
  onRestoreOriginal: () => void;
  compact?: boolean;
}

export const VideoTranslatedSubtitleBar: React.FC<VideoTranslatedSubtitleBarProps> = ({
  mode,
  dubSnapshot,
  ownerId,
  audioTargetLang,
  isMuted,
  onRestoreOriginal,
  compact = false,
}) => {
  const { t, appLang } = useAppLanguage();
  const [aiEnabled] = useAiFeaturesEnabled();
  if (mode !== 'translated' || !aiEnabled) return null;

  const isOwnerMatch = dubSnapshot.ownerId === ownerId;
  const langMeta = getContentLanguageOption(audioTargetLang);
  const isFallback =
    isOwnerMatch &&
    (dubSnapshot.state === 'fallback-no-voice' ||
      dubSnapshot.state === 'fallback-no-translation');
  const isLoading = isOwnerMatch && dubSnapshot.state === 'loading';
  const spokenText = isOwnerMatch ? dubSnapshot.spokenText : '';

  if (!isOwnerMatch && !isMuted) return null;

  const statusLabel = isLoading
    ? appLang === 'th'
      ? `กำลังเตรียมเสียงแปล (${langMeta.nativeName})...`
      : `Preparing ${langMeta.nativeName} audio...`
    : isMuted
      ? appLang === 'th'
        ? `AI ช่วยแปลเสียง ${langMeta.nativeName} (ปิดเสียงอยู่)`
        : `AI ${langMeta.nativeName} audio (Muted)`
      : isFallback
        ? appLang === 'th'
          ? `เสียงต้นฉบับ + AI ช่วยแปลคำบรรยาย (${langMeta.nativeName})`
          : `Original audio + AI ${langMeta.nativeName} captions`
        : appLang === 'th'
          ? `AI ช่วยแปลเสียง (${langMeta.nativeName})`
          : `AI translated audio (${langMeta.nativeName})`;

  return (
    <div
      data-no-stage-swipe="true"
      onClick={(e) => e.stopPropagation()}
      className={`pointer-events-auto rounded-2xl bg-black/75 backdrop-blur-md border text-white shadow-lg ${
        isFallback ? 'border-amber-300/60' : 'border-[#D4AF37]/65'
      } ${compact ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-bold text-[#F5DC8E] min-w-0 truncate">
          {isLoading ? (
            <Loader2 className="w-3 h-3 animate-spin shrink-0" />
          ) : (
            <Headphones className="w-3 h-3 shrink-0" />
          )}
          <span className="truncate">{statusLabel}</span>
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRestoreOriginal();
          }}
          className="text-[10.5px] font-bold text-white/85 hover:text-[#F5DC8E] underline shrink-0 cursor-pointer"
        >
          {t.originalShort}
        </button>
      </div>

      {isFallback && dubSnapshot.notice && (
        <p className="mt-1 text-[10.5px] text-amber-200/95 leading-snug">{dubSnapshot.notice}</p>
      )}

      {spokenText && (
        <p className="mt-1 text-white/95 leading-snug line-clamp-2">{spokenText}</p>
      )}
    </div>
  );
};
