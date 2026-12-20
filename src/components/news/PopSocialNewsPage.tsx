import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookCheck,
  CheckCircle2,
  FileCheck2,
  FileSearch,
  Globe,
  History,
  PenLine,
  Play,
  RotateCcw,
  ShieldCheck,
  Video,
  Volume2,
} from 'lucide-react';
import { PINK_TIKKY_COPYRIGHT_NOTICE } from '../../config/pinkTikkyConfig';
import { useAccessibility } from '../../context/AccessibilityContext';
import { useAppLanguage } from '../../context/AppLanguageContext';
import { NEWS_READ_UPDATED_EVENT, useNewsAudio } from '../../context/NewsAudioContext';
import { usePinkTikkyNavigator } from '../../context/PinkTikkyNavigatorContext';
import type {
  AddContextNoteInput,
  AppendRevisionInput,
  NewsArticle,
  NewsCategoryId,
  NewsFilterTabId,
  PublishNewsArticleInput,
} from '../../types/news';
import type { UserIdentity } from '../../types/popsocial';
import { newsAnchorSpeechEngine } from '../../utils/newsAudioEngine';
import {
  formatNewsEditorialDate,
  formatTodayHeaderDate,
  getLocalizedNewsArticle,
  getNewsStrings,
  resolveNewsLocale,
} from '../../utils/newsLocalization';
import { newsRepository } from '../../utils/newsRepository';
import { NewsComposerModal } from './NewsComposerModal';
import { NewsEvidenceSheet } from './NewsEvidenceSheet';
import { NewsFieldVideoModal } from './NewsFieldVideoModal';

interface PopSocialNewsPageProps {
  user: UserIdentity;
  onBackToHub: () => void;
}

const FILTER_TAB_IDS: NewsFilterTabId[] = [
  'daily-edition',
  'top-headlines',
  'economy',
  'technology',
  'society',
];

export const PopSocialNewsPage: React.FC<PopSocialNewsPageProps> = ({ user, onBackToHub }) => {
  const { appLang, setAppLang } = useAppLanguage();
  const { announce } = useAccessibility();
  const newsLocale = resolveNewsLocale(appLang);
  const strings = useMemo(() => getNewsStrings(newsLocale), [newsLocale]);

  const [articles, setArticles] = useState<NewsArticle[]>(() => newsRepository.listArticles());
  const [readIds, setReadIds] = useState<string[]>(() => newsRepository.getReadArticleIds());
  const [activeTab, setActiveTab] = useState<NewsFilterTabId>('daily-edition');
  const [composerOpen, setComposerOpen] = useState(false);

  // In-App Overlays (Zero External Tab Jump — keeps exact scroll position)
  const [evidenceSheetState, setEvidenceSheetState] = useState<{
    articleId: string;
    initialQuestion?: string;
  } | null>(null);
  const [fieldVideoArticleId, setFieldVideoArticleId] = useState<string | null>(null);

  const { activeArticle, isPlaying, playArticle } = useNewsAudio();
  const { registerNewsPageBridge, unregisterNewsPageBridge } = usePinkTikkyNavigator();

  // DOM ref registry for smooth hands-free auto-scrolling to any news card
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});

  // Sync Daily Edition progress automatically when Pink Tikky finishes narrating a story
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleAutoReadSync = () => {
      setReadIds(newsRepository.getReadArticleIds());
    };
    window.addEventListener(NEWS_READ_UPDATED_EVENT, handleAutoReadSync);
    return () => window.removeEventListener(NEWS_READ_UPDATED_EVENT, handleAutoReadSync);
  }, []);

  const readSet = useMemo(() => new Set(readIds), [readIds]);

  const localizedArticles = useMemo(
    () => articles.map((article) => getLocalizedNewsArticle(article, newsLocale)),
    [articles, newsLocale]
  );

  const dailyEditionArticles = useMemo(
    () => localizedArticles.filter((a) => a.isDailyEdition).slice(0, 8),
    [localizedArticles]
  );

  const dailyReadCount = useMemo(
    () => dailyEditionArticles.filter((a) => readSet.has(a.id)).length,
    [dailyEditionArticles, readSet]
  );

  const isDailyEditionComplete =
    dailyEditionArticles.length > 0 && dailyReadCount >= dailyEditionArticles.length;

  const progressPercent =
    dailyEditionArticles.length > 0
      ? Math.round((dailyReadCount / dailyEditionArticles.length) * 100)
      : 0;

  const visibleArticles = useMemo(() => {
    if (activeTab === 'daily-edition') return dailyEditionArticles;
    return localizedArticles.filter((a) => a.category === (activeTab as NewsCategoryId));
  }, [activeTab, localizedArticles, dailyEditionArticles]);

  const leadStory = useMemo(() => {
    if (visibleArticles.length === 0) return null;
    const explicitLead = visibleArticles.find((a) => a.isLeadStory);
    return explicitLead ?? visibleArticles[0];
  }, [visibleArticles]);

  const secondaryStories = useMemo(() => {
    if (!leadStory) return [];
    return visibleArticles.filter((a) => a.id !== leadStory.id);
  }, [visibleArticles, leadStory]);

  const evidenceSheetArticle = useMemo(
    () =>
      evidenceSheetState
        ? localizedArticles.find((a) => a.id === evidenceSheetState.articleId) ?? null
        : null,
    [localizedArticles, evidenceSheetState]
  );

  const fieldVideoArticle = useMemo(
    () =>
      fieldVideoArticleId
        ? localizedArticles.find((a) => a.id === fieldVideoArticleId) ?? null
        : null,
    [localizedArticles, fieldVideoArticleId]
  );

  const todayDisplayDate = useMemo(() => formatTodayHeaderDate(newsLocale), [newsLocale]);

  const handleSwitchNewsLocale = (target: 'th' | 'en') => {
    if (newsLocale === target) return;
    setAppLang(target);
  };

  const handleAutoScrollToArticle = useCallback(
    (articleId: string) => {
      const target = localizedArticles.find((a) => a.id === articleId);
      if (!target) return;

      const isCurrentlyVisible = visibleArticles.some((a) => a.id === articleId);
      if (!isCurrentlyVisible) {
        setActiveTab(target.isDailyEdition ? 'daily-edition' : target.category);
      }

      window.setTimeout(() => {
        const el = cardRefs.current[articleId];
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, isCurrentlyVisible ? 40 : 140);
    },
    [localizedArticles, visibleArticles]
  );

  const handleOpenEvidenceSheet = useCallback(
    (article: NewsArticle, initialQuestion?: string) => {
      setFieldVideoArticleId(null);
      setEvidenceSheetState({ articleId: article.id, initialQuestion });
      const updatedRead = newsRepository.markArticleRead(article.id);
      setReadIds(updatedRead);
      announce(`${strings.legalDocsBtn}: ${getLocalizedNewsArticle(article, newsLocale).headline}`);
    },
    [announce, newsLocale, strings.legalDocsBtn]
  );

  const handleOpenFieldVideo = useCallback(
    (article: NewsArticle) => {
      setEvidenceSheetState(null);
      setFieldVideoArticleId(article.id);
      const updatedRead = newsRepository.markArticleRead(article.id);
      setReadIds(updatedRead);
      announce(`${strings.realNewsClipBtn}: ${getLocalizedNewsArticle(article, newsLocale).headline}`);
    },
    [announce, newsLocale, strings.realNewsClipBtn]
  );

  const handleListenWithPinkTikky = useCallback(
    (article: NewsArticle) => {
      newsAnchorSpeechEngine.unlockMobileAudio();
      playArticle(article, visibleArticles);
      handleAutoScrollToArticle(article.id);
    },
    [playArticle, visibleArticles, handleAutoScrollToArticle]
  );

  const handleCloseActiveNewsModal = useCallback((): boolean => {
    let closed = false;
    if (evidenceSheetState) {
      setEvidenceSheetState(null);
      closed = true;
    }
    if (fieldVideoArticleId) {
      setFieldVideoArticleId(null);
      closed = true;
    }
    if (composerOpen) {
      setComposerOpen(false);
      closed = true;
    }
    return closed;
  }, [composerOpen, evidenceSheetState, fieldVideoArticleId]);

  // Register News page controls with the Global App-Wide Pink Tikky Navigator
  useEffect(() => {
    registerNewsPageBridge({
      allArticles: visibleArticles.length > 0 ? visibleArticles : localizedArticles,
      isModalOpen: Boolean(evidenceSheetArticle || fieldVideoArticle || composerOpen),
      onScrollToArticle: handleAutoScrollToArticle,
      onOpenFieldVideo: handleOpenFieldVideo,
      onOpenEvidenceSheet: handleOpenEvidenceSheet,
      onCloseActiveModal: handleCloseActiveNewsModal,
    });
  }, [
    composerOpen,
    evidenceSheetArticle,
    fieldVideoArticle,
    handleAutoScrollToArticle,
    handleCloseActiveNewsModal,
    handleOpenEvidenceSheet,
    handleOpenFieldVideo,
    localizedArticles,
    registerNewsPageBridge,
    visibleArticles,
  ]);

  useEffect(() => {
    return () => {
      unregisterNewsPageBridge();
    };
  }, [unregisterNewsPageBridge]);

  const handleToggleRead = (articleId: string) => {
    const next = readSet.has(articleId)
      ? newsRepository.unmarkArticleRead(articleId)
      : newsRepository.markArticleRead(articleId);
    setReadIds(next);
  };

  const handleResetDailyProgress = () => {
    const next = newsRepository.resetDailyReadProgress();
    setReadIds(next);
  };

  const handlePublishArticle = (input: PublishNewsArticleInput) => {
    const result = newsRepository.publishArticle(input);
    if (result.ok) {
      setArticles(newsRepository.listArticles());
      setActiveTab('daily-edition');
    }
    return result;
  };

  const handleAppendRevision = (input: AppendRevisionInput) => {
    const result = newsRepository.appendRevision(input);
    if (result.ok) {
      setArticles(newsRepository.listArticles());
    }
    return result;
  };

  const handleAddContextNote = (input: AddContextNoteInput) => {
    const result = newsRepository.addContextNote(input);
    if (result.ok) {
      setArticles(newsRepository.listArticles());
    }
    return result;
  };

  return (
    <div className="min-h-[100dvh] bg-[#FBF9F5] text-[#1C1917] overflow-x-clip pb-[170px] lg:pb-24">
      {/* Top Institutional Utility Bar with Clear, Non-Overlapping TH | EN Language Switcher */}
      <div className="border-b border-[#DFD8CA] bg-[#F4F0E8]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2.5 text-xs text-[#57534E]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                announce(strings.backToHub);
                onBackToHub();
              }}
              className="inline-flex items-center gap-1.5 font-semibold text-[#1C1917] hover:text-[#14532D] cursor-pointer shrink-0 whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{strings.backToHub}</span>
            </button>
            <span aria-hidden="true" className="text-[#C7BEB0]">|</span>
            <span className="truncate">{todayDisplayDate}</span>
          </div>

          <div className="flex items-center gap-3 shrink-0 ml-auto">
            <span className="hidden md:inline text-[11px] font-semibold text-[#14532D]">
              {strings.utilityTagline}
            </span>

            {/* Clean Segmented TH | EN Language Switcher (Easy Tap on Mobile & Desktop, Zero Overlap) */}
            <div
              role="group"
              aria-label="Language Switcher"
              className="inline-flex items-center bg-white border border-[#CFC7B8] p-0.5 shrink-0"
            >
              <Globe className="w-3.5 h-3.5 text-[#57534E] ml-1.5 mr-1 shrink-0" aria-hidden="true" />
              <button
                type="button"
                onClick={() => handleSwitchNewsLocale('th')}
                aria-pressed={newsLocale === 'th'}
                aria-label={strings.switchToThaiAria}
                className={`min-h-[30px] px-2.5 text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  newsLocale === 'th'
                    ? 'bg-[#1C1917] text-[#FBF9F5]'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                TH
              </button>
              <button
                type="button"
                onClick={() => handleSwitchNewsLocale('en')}
                aria-pressed={newsLocale === 'en'}
                aria-label={strings.switchToEnglishAria}
                className={`min-h-[30px] px-2.5 text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  newsLocale === 'en'
                    ? 'bg-[#1C1917] text-[#FBF9F5]'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                EN
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Classic Visual-First Broadsheet Masthead */}
      <header className="border-b-2 border-[#1C1917] bg-[#FBF9F5]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-5 sm:pt-7 sm:pb-5">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#6B645A]">
                {strings.mastheadEyebrow}
              </p>
              <h1 className="font-[var(--font-editorial)] text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight text-[#1C1917] leading-none mt-2">
                PopSocial News
              </h1>
              <p className="text-sm text-[#57534E] mt-2 max-w-xl">
                {strings.mastheadSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  announce(strings.submitNewsBtn);
                  setComposerOpen(true);
                }}
                className="min-h-[42px] px-4 py-2 bg-[#1C1917] hover:bg-[#14532D] text-[#FBF9F5] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
              >
                <PenLine className="w-4 h-4" />
                <span>{strings.submitNewsBtn}</span>
              </button>
            </div>
          </div>

          {/* Finite Daily Edition Progress Strip */}
          <div className="mt-5 pt-3.5 border-t border-[#E2DACB] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#44403C]">
              <span className="font-bold text-[#1C1917]">
                {strings.dailyEditionCount(dailyEditionArticles.length)}
              </span>
              <span aria-hidden="true" className="text-[#C7BEB0]">·</span>
              <span>
                {strings.dailyProgressPrefix}{' '}
                <strong className="text-[#14532D] tabular-nums">{dailyReadCount}</strong>{' '}
                {strings.dailyProgressOf}{' '}
                <strong className="tabular-nums">{dailyEditionArticles.length}</strong>{' '}
                {strings.dailyProgressSuffix}
              </span>
              {isDailyEditionComplete && (
                <>
                  <span aria-hidden="true" className="text-[#C7BEB0]">·</span>
                  <span className="font-semibold text-[#14532D]">{strings.dailyCompleteBadge}</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-3 w-full sm:w-56">
              <div
                aria-label={strings.dailyProgressAria}
                className="flex-1 h-1.5 bg-[#E6DFD2] overflow-hidden"
              >
                <div
                  className="h-full bg-[#14532D] transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <span className="text-[11px] font-semibold tabular-nums text-[#57534E] w-8 text-right">
                {progressPercent}%
              </span>
            </div>
          </div>
        </div>

        {/* Clean Underline Section Tabs */}
        <nav aria-label={strings.categoryNavAria} className="border-t border-[#E2DACB] bg-[#FBF9F5]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 overflow-x-auto touch-scroll-x">
            <div className="flex items-center gap-1 sm:gap-6 min-w-max">
              {FILTER_TAB_IDS.map((tabId) => {
                const isActive = activeTab === tabId;
                const label = strings.filterTabs[tabId];
                return (
                  <button
                    key={tabId}
                    type="button"
                    onClick={() => {
                      setActiveTab(tabId);
                      announce(label);
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={`min-h-[46px] px-2.5 sm:px-1 py-3 text-xs sm:text-sm whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                      isActive
                        ? 'border-[#1C1917] font-bold text-[#1C1917]'
                        : 'border-transparent font-medium text-[#6B645A] hover:text-[#1C1917]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </nav>
      </header>

      {/* Main Visual-First Front-Page Grid (Zero Wall-of-Text) */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-9">
        {activeTab !== 'daily-edition' && (
          <div className="pb-4 border-b border-[#E2DACB]">
            <h2 className="font-[var(--font-editorial)] text-2xl font-bold text-[#1C1917]">
              {strings.categories[activeTab].label}
            </h2>
            <p className="text-sm text-[#57534E] mt-1">
              {strings.categories[activeTab].description}
            </p>
          </div>
        )}

        {visibleArticles.length === 0 ? (
          <div className="py-16 text-center border-y border-[#E2DACB]">
            <p className="font-[var(--font-editorial)] text-xl font-bold text-[#1C1917]">
              {strings.emptyCategoryTitle}
            </p>
            <p className="text-sm text-[#57534E] mt-2">{strings.emptyCategoryDesc}</p>
          </div>
        ) : (
          <div className="space-y-10">
            {/* Tier 1: Lead Front-Page Visual Story */}
            {leadStory && (
              <section
                ref={(el) => {
                  cardRefs.current[leadStory.id] = el;
                }}
                aria-label={strings.leadStoryAria}
                className={`grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-9 pb-9 border-b border-[#D8D0C2] transition-all ${
                  activeArticle?.id === leadStory.id
                    ? 'p-4 sm:p-5 bg-[#FFFBFD] ring-2 ring-[#9D174D]/55 border-b-[#9D174D]/40'
                    : ''
                }`}
              >
                {/* Visual / Field Video Cover Stage */}
                <div className="lg:col-span-7">
                  <button
                    type="button"
                    onClick={() => handleOpenFieldVideo(leadStory)}
                    aria-label={`${strings.realNewsClipBtn}: ${leadStory.headline}`}
                    className="block w-full text-left group cursor-pointer"
                  >
                    <div className="relative aspect-[16/9] bg-[#1C1917] border border-[#DFD8CA] overflow-hidden">
                      {leadStory.coverImageUrl ? (
                        <img
                          src={leadStory.coverImageUrl}
                          alt={leadStory.coverImageCaption || leadStory.headline}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
                        />
                      ) : (
                        <div className="w-full h-full bg-[#EFECE4] p-8 flex flex-col justify-between">
                          <span className="text-xs font-bold uppercase tracking-[0.16em] text-[#14532D]">
                            {strings.categories[leadStory.category].shortLabel}
                          </span>
                          <p className="font-[var(--font-editorial)] text-2xl font-bold text-[#1C1917] leading-snug">
                            {leadStory.headline}
                          </p>
                        </div>
                      )}

                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-3.5 sm:p-4 flex items-end justify-between gap-3">
                        <span className="inline-flex items-center gap-2 bg-[#1C1917]/90 group-hover:bg-[#9D174D] text-[#FBF9F5] px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap">
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>
                            {leadStory.relatedVideoClip?.durationLabel
                              ? strings.watchRealClipWithDuration(
                                  leadStory.relatedVideoClip.durationLabel
                                )
                              : strings.watchFieldVisual}
                          </span>
                        </span>

                        {leadStory.relatedVideoClip?.locationLabel && (
                          <span className="text-[11px] font-medium text-[#F5F5F4] truncate max-w-[55%]">
                            {leadStory.relatedVideoClip.locationLabel}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                </div>

                {/* Concise Front-Page Headline + Verified Attribution + Voice Trigger */}
                <div className="lg:col-span-5 flex flex-col justify-between gap-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-[#14532D] tracking-wide">
                      <span>{strings.categories[leadStory.category].shortLabel}</span>
                      <span aria-hidden="true" className="text-[#B8AFA0]">·</span>
                      <span className="text-[#57534E] font-normal">{leadStory.editionCode}</span>
                      {activeArticle?.id === leadStory.id && isPlaying && (
                        <>
                          <span aria-hidden="true" className="text-[#B8AFA0]">·</span>
                          <span className="text-[#BE185D] font-bold">
                            {strings.pinkTikkyNarratingNow}
                          </span>
                        </>
                      )}
                      {readSet.has(leadStory.id) && (
                        <>
                          <span aria-hidden="true" className="text-[#B8AFA0]">·</span>
                          <span className="text-[#14532D]">{strings.watchedBadge}</span>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleListenWithPinkTikky(leadStory)}
                      className="text-left group cursor-pointer block mt-3"
                    >
                      <h2 className="font-[var(--font-editorial)] text-2xl sm:text-[31px] font-bold text-[#1C1917] leading-[1.28] group-hover:text-[#9D174D] transition-colors">
                        {leadStory.headline}
                      </h2>
                    </button>

                    <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-[#57534E]">
                      <span className="font-semibold text-[#1C1917] inline-flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#14532D]" />
                        {leadStory.authorName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => handleOpenEvidenceSheet(leadStory)}
                        className="inline-flex items-center gap-1 font-semibold text-[#14532D] hover:underline underline-offset-4 cursor-pointer"
                      >
                        <FileCheck2 className="w-3.5 h-3.5" />
                        <span>{strings.sourcesVerifiedCount(leadStory.sources.length)}</span>
                      </button>
                      {leadStory.revisionHistory.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() => handleOpenEvidenceSheet(leadStory)}
                            className="text-[#78350F] font-semibold inline-flex items-center gap-1 hover:underline cursor-pointer"
                          >
                            <History className="w-3 h-3" />
                            <span>Errata ({leadStory.revisionHistory.length})</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Clean Action Row */}
                  <div className="pt-4 border-t border-[#E6DFD2] space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleListenWithPinkTikky(leadStory)}
                        className={`min-h-[42px] px-4 py-2 text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer transition-colors ${
                          activeArticle?.id === leadStory.id && isPlaying
                            ? 'bg-[#BE185D] text-white'
                            : 'bg-[#9D174D] hover:bg-[#831843] text-white'
                        }`}
                      >
                        <Volume2 className="w-4 h-4" />
                        <span>
                          {activeArticle?.id === leadStory.id && isPlaying
                            ? strings.narratingThisStory
                            : strings.askPinkTikkyNarrate}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenFieldVideo(leadStory)}
                        className="min-h-[42px] px-3.5 py-2 border border-[#CFC7B8] bg-white hover:border-[#14532D] text-[#1C1917] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Video className="w-3.5 h-3.5 text-[#14532D]" />
                        <span>{strings.realNewsClipBtn}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenEvidenceSheet(leadStory)}
                        className="min-h-[42px] px-3.5 py-2 border border-[#CFC7B8] bg-white hover:border-[#14532D] text-[#1C1917] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <FileSearch className="w-3.5 h-3.5 text-[#14532D]" />
                        <span>{strings.legalDocsBtn}</span>
                      </button>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-[#6B645A]">
                      <span>{formatNewsEditorialDate(leadStory.publishedAt, newsLocale, false)}</span>
                      <button
                        type="button"
                        onClick={() => handleToggleRead(leadStory.id)}
                        className="hover:text-[#14532D] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <BookCheck className="w-3.5 h-3.5" />
                        <span>
                          {readSet.has(leadStory.id) ? strings.watchedBadge : strings.markWatched}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Tier 2: Visual-First Front-Page Headline Cards */}
            {secondaryStories.length > 0 && (
              <section aria-label={strings.secondaryStoriesAria}>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-7 gap-y-8">
                  {secondaryStories.map((article) => {
                    const isRead = readSet.has(article.id);
                    const isActiveStory = activeArticle?.id === article.id;

                    return (
                      <article
                        key={article.id}
                        ref={(el) => {
                          cardRefs.current[article.id] = el;
                        }}
                        className={`flex flex-col justify-between pb-6 border-b border-[#E2DACB] transition-all ${
                          isActiveStory
                            ? 'p-3.5 bg-[#FFFBFD] ring-2 ring-[#9D174D]/55 border-b-[#9D174D]/40'
                            : ''
                        }`}
                      >
                        <div>
                          <button
                            type="button"
                            onClick={() => handleOpenFieldVideo(article)}
                            aria-label={`${strings.realNewsClipBtn}: ${article.headline}`}
                            className="relative block w-full mb-3.5 bg-[#1C1917] border border-[#DFD8CA] overflow-hidden aspect-[16/10] group cursor-pointer text-left"
                          >
                            {article.coverImageUrl ? (
                              <img
                                src={article.coverImageUrl}
                                alt={article.coverImageCaption || article.headline}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                              />
                            ) : (
                              <div className="w-full h-full bg-[#EFECE4] p-4 flex flex-col justify-between">
                                <span className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#14532D]">
                                  {strings.categories[article.category].shortLabel}
                                </span>
                                <span className="text-xs font-semibold text-[#57534E]">
                                  {article.editionCode} ·{' '}
                                  {strings.officialDocsCount(article.sources.length)}
                                </span>
                              </div>
                            )}

                            <span className="absolute bottom-2 left-2 inline-flex items-center gap-1.5 bg-[#1C1917]/88 group-hover:bg-[#9D174D] text-[#FBF9F5] px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap">
                              <Play className="w-3 h-3 fill-current" />
                              <span>
                                {article.relatedVideoClip?.durationLabel
                                  ? strings.watchClipShort(article.relatedVideoClip.durationLabel)
                                  : strings.viewPhotoShort}
                              </span>
                            </span>
                          </button>

                          <p className="text-[11px] font-semibold tracking-wide text-[#14532D]">
                            {strings.categories[article.category].shortLabel}
                            <span className="mx-1.5 text-[#C2B9AA]">·</span>
                            <span className="text-[#6B645A] font-normal">
                              {formatNewsEditorialDate(article.publishedAt, newsLocale, false)}
                            </span>
                            {isActiveStory && isPlaying && (
                              <>
                                <span className="mx-1.5 text-[#C2B9AA]">·</span>
                                <span className="text-[#BE185D] font-bold">
                                  {strings.narratingShort}
                                </span>
                              </>
                            )}
                            {isRead && (
                              <>
                                <span className="mx-1.5 text-[#C2B9AA]">·</span>
                                <span className="text-[#14532D]">{strings.watchedBadge}</span>
                              </>
                            )}
                          </p>

                          <button
                            type="button"
                            onClick={() => handleListenWithPinkTikky(article)}
                            className="block text-left group cursor-pointer mt-2"
                          >
                            <h3 className="font-[var(--font-editorial)] text-lg sm:text-[19px] font-bold text-[#1C1917] leading-[1.36] group-hover:text-[#9D174D] transition-colors">
                              {article.headline}
                            </h3>
                          </button>
                        </div>

                        <div className="mt-4 pt-3 border-t border-[#ECE6DA] space-y-2.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#6B645A]">
                            <span className="font-semibold text-[#292524] inline-flex items-center gap-1">
                              <ShieldCheck className="w-3 h-3 text-[#14532D]" />
                              {article.authorName}
                            </span>
                            <span aria-hidden="true">·</span>
                            <button
                              type="button"
                              onClick={() => handleOpenEvidenceSheet(article)}
                              className="inline-flex items-center gap-1 text-[#14532D] font-semibold hover:underline cursor-pointer"
                            >
                              <FileCheck2 className="w-3 h-3" />
                              <span>{strings.sourcesCountShort(article.sources.length)}</span>
                            </button>
                            {article.revisionHistory.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEvidenceSheet(article)}
                                  className="text-[#78350F] font-semibold hover:underline cursor-pointer"
                                >
                                  Errata ({article.revisionHistory.length})
                                </button>
                              </>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => handleListenWithPinkTikky(article)}
                              className={`min-h-[34px] px-3 py-1 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                                isActiveStory && isPlaying
                                  ? 'bg-[#BE185D] text-white'
                                  : 'bg-[#9D174D] hover:bg-[#831843] text-white'
                              }`}
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                              <span>
                                {isActiveStory && isPlaying
                                  ? `${strings.narratingShort}...`
                                  : strings.narrateShort}
                              </span>
                            </button>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleOpenEvidenceSheet(article)}
                                className="min-h-[34px] px-2.5 py-1 border border-[#D4CCB9] bg-white hover:border-[#14532D] text-[#1C1917] text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                              >
                                <FileSearch className="w-3 h-3 text-[#14532D]" />
                                <span>{strings.legalDocsBtn}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => handleToggleRead(article.id)}
                                className="text-[11px] text-[#6B645A] hover:text-[#14532D] whitespace-nowrap cursor-pointer"
                              >
                                {isRead ? strings.markedShort : strings.markReadShort}
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Clear Editorial-Separated Sponsored Block */}
            <aside
              aria-label={strings.sponsoredAria}
              className="bg-[#EFECE4] border border-[#D8D0C2] p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#DDD5C7]">
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#6B645A]">
                  {strings.sponsoredTitle}
                </span>
                <span className="text-[11px] text-[#78716C]">{strings.sponsoredStandard}</span>
              </div>
              <p className="text-xs sm:text-sm text-[#44403C] mt-3 leading-relaxed">
                {strings.sponsoredBody}
              </p>
            </aside>

            {/* Finite Daily Edition Psychological Closure Card */}
            {activeTab === 'daily-edition' && (
              <section
                aria-label={strings.dailyStatusAria}
                className={`p-6 sm:p-8 border text-center transition-colors ${
                  isDailyEditionComplete
                    ? 'bg-[#F1F5F1] border-[#BFD4C5]'
                    : 'bg-[#F5F2EB] border-[#DFD8CA]'
                }`}
              >
                {isDailyEditionComplete ? (
                  <div className="max-w-xl mx-auto">
                    <CheckCircle2 className="w-8 h-8 text-[#14532D] mx-auto" />
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#14532D] mt-3">
                      {strings.closureCompleteEyebrow}
                    </p>
                    <h2 className="font-[var(--font-editorial)] text-2xl font-bold text-[#1C1917] mt-2">
                      {strings.closureCompleteTitle}
                    </h2>
                    <p className="text-sm text-[#44403C] leading-relaxed mt-2">
                      {strings.closureCompleteBody(dailyEditionArticles.length)}
                    </p>
                    <div className="mt-5 flex justify-center">
                      <button
                        type="button"
                        onClick={handleResetDailyProgress}
                        className="min-h-[40px] px-4 py-2 border border-[#14532D] text-[#14532D] hover:bg-[#14532D] hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{strings.resetDailyProgressBtn}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="max-w-xl mx-auto">
                    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#6B645A]">
                      {strings.closurePendingEyebrow}
                    </p>
                    <h2 className="font-[var(--font-editorial)] text-xl font-bold text-[#1C1917] mt-1.5">
                      {strings.closurePendingTitle(dailyReadCount, dailyEditionArticles.length)}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#57534E] leading-relaxed mt-2">
                      {strings.closurePendingBody(dailyEditionArticles.length - dailyReadCount)}
                    </p>
                  </div>
                )}
              </section>
            )}

            {/* PopSocial News Licensed Mascot Copyright Footer */}
            <footer className="pt-6 border-t border-[#DFD8CA] text-center space-y-1.5 text-xs text-[#6B645A]">
              <p className="font-semibold text-[#292524]">{strings.footerTitle}</p>
              <p className="text-[11px] font-medium text-[#57534E]">
                {PINK_TIKKY_COPYRIGHT_NOTICE}
              </p>
            </footer>
          </div>
        )}
      </main>

      {/* Non-Disruptive In-App Evidence, Law & Ministry Sheet */}
      {evidenceSheetArticle && (
        <NewsEvidenceSheet
          article={evidenceSheetArticle}
          user={user}
          initialQuestion={evidenceSheetState?.initialQuestion}
          onAppendRevision={handleAppendRevision}
          onAddContextNote={handleAddContextNote}
          onClose={() => setEvidenceSheetState(null)}
        />
      )}

      {/* In-App Real Field Video & Documentary Modal */}
      {fieldVideoArticle && (
        <NewsFieldVideoModal
          article={fieldVideoArticle}
          onOpenEvidenceSheet={(art) => handleOpenEvidenceSheet(art)}
          onClose={() => setFieldVideoArticleId(null)}
        />
      )}

      {/* Journalist News Composer Modal */}
      {composerOpen && (
        <NewsComposerModal
          user={user}
          onClose={() => setComposerOpen(false)}
          onPublish={handlePublishArticle}
        />
      )}
    </div>
  );
};
