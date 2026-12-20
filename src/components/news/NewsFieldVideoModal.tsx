import React, { useEffect, useMemo, useState } from 'react';
import {
  FileSearch,
  MapPin,
  Pause,
  Play,
  ShieldCheck,
  Video,
  X,
} from 'lucide-react';
import { useNewsAudio } from '../../context/NewsAudioContext';
import type { NewsArticle } from '../../types/news';
import {
  formatNewsEditorialDate,
  getLocalizedNewsArticle,
  getNewsStrings,
} from '../../utils/newsLocalization';

interface NewsFieldVideoModalProps {
  article: NewsArticle;
  onOpenEvidenceSheet: (article: NewsArticle) => void;
  onClose: () => void;
}

/**
 * In-App Real Field Video & Documentary Report Player (Voice & Tap Triggered).
 * 100% bilingual TH / EN UI and field narration audio.
 */
export const NewsFieldVideoModal: React.FC<NewsFieldVideoModalProps> = ({
  article: rawArticle,
  onOpenEvidenceSheet,
  onClose,
}) => {
  const { newsLocale, speakCompanionReply, pauseNews } = useNewsAudio();
  const strings = useMemo(() => getNewsStrings(newsLocale), [newsLocale]);
  const article = useMemo(
    () => getLocalizedNewsArticle(rawArticle, newsLocale),
    [rawArticle, newsLocale]
  );

  const [isBriefPlaying, setIsBriefPlaying] = useState(false);

  const clip = article.relatedVideoClip;
  const hasDirectMp4 = Boolean(
    clip?.clipUrl && /\.(mp4|webm|ogg)(\?.*)?$/i.test(clip.clipUrl)
  );

  useEffect(() => {
    pauseNews();
  }, [pauseNews]);

  const handlePlayDocumentaryAudio = () => {
    if (isBriefPlaying) {
      pauseNews();
      setIsBriefPlaying(false);
      return;
    }
    const narration = clip
      ? `${strings.videoNarrationFieldPrefix} ${clip.title}. ${clip.caption || article.summary}`
      : `${strings.videoNarrationImagePrefix} ${article.headline}. ${article.summary}`;
    speakCompanionReply(narration);
    setIsBriefPlaying(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={strings.videoModalAria(article.headline)}
      className="fixed inset-0 z-50 bg-[#1C1917]/80 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-5"
    >
      <div className="w-full max-w-3xl bg-[#161412] text-[#FBF9F5] border border-[#3F3A36] shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]">
        <header className="px-4 sm:px-5 py-3.5 bg-[#1F1C19] border-b border-[#332F2B] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#E3C587] flex items-center gap-1.5">
              <Video className="w-3.5 h-3.5 shrink-0" />
              <span>
                {strings.videoModalEyebrow} · {strings.categories[article.category].shortLabel}
              </span>
            </p>
            <h2 className="font-[var(--font-editorial)] text-sm sm:text-base font-bold text-[#FBF9F5] truncate mt-0.5">
              {clip?.title || article.headline}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => {
              pauseNews();
              onClose();
            }}
            aria-label={strings.videoModalCloseAria}
            className="w-9 h-9 border border-[#4B453F] bg-[#292524] hover:bg-[#3A3532] text-[#FBF9F5] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </header>

        <div className="bg-black relative">
          {hasDirectMp4 && clip?.clipUrl ? (
            <video
              src={clip.clipUrl}
              controls
              autoPlay
              playsInline
              className="w-full max-h-[56dvh] bg-black"
            />
          ) : (
            <div className="relative aspect-[16/9] max-h-[54dvh] w-full overflow-hidden bg-[#0E0D0C]">
              {article.coverImageUrl ? (
                <img
                  src={article.coverImageUrl}
                  alt={clip?.title || article.headline}
                  referrerPolicy="no-referrer"
                  className={`w-full h-full object-cover transition-transform duration-[8000ms] ease-out ${
                    isBriefPlaying ? 'scale-105' : 'scale-100'
                  }`}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-sm text-[#A8A29E] px-6 text-center">
                  {article.headline}
                </div>
              )}

              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent flex flex-col justify-end p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1 max-w-xl">
                    <p className="text-[11px] text-[#E3C587] font-semibold flex flex-wrap items-center gap-2">
                      {clip?.locationLabel && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" />
                          {clip.locationLabel}
                        </span>
                      )}
                      {clip?.durationLabel && (
                        <span>
                          · {strings.videoDurationPrefix} {clip.durationLabel}
                        </span>
                      )}
                      <span>
                        · {formatNewsEditorialDate(clip?.recordedAt || article.publishedAt, newsLocale, false)}
                      </span>
                    </p>
                    <p className="text-xs sm:text-sm text-[#F5F5F4] leading-relaxed">
                      {clip?.caption || article.coverImageCaption || article.summary}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handlePlayDocumentaryAudio}
                    className="min-h-[42px] px-4 py-2 bg-[#9D174D] hover:bg-[#831843] text-white text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer shrink-0 transition-colors"
                  >
                    {isBriefPlaying ? (
                      <>
                        <Pause className="w-4 h-4" />
                        <span>{strings.videoStopNarrationBtn}</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" />
                        <span>{strings.videoPlayNarrationBtn}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <footer className="px-4 sm:px-5 py-3.5 bg-[#1F1C19] border-t border-[#332F2B] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-[#D6D3D1]">
            <ShieldCheck className="w-4 h-4 text-[#4ADE80] shrink-0" />
            <span>
              {article.authorName} · {strings.sourcesVerifiedCount(article.sources.length)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                pauseNews();
                onOpenEvidenceSheet(article);
              }}
              className="min-h-[36px] px-3.5 py-1.5 bg-[#14532D] hover:bg-[#1B6E3C] text-white font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <FileSearch className="w-3.5 h-3.5" />
              <span>{strings.videoOpenEvidenceBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                pauseNews();
                onClose();
              }}
              className="min-h-[36px] px-3 py-1.5 border border-[#4B453F] text-[#E7E5E4] hover:bg-[#292524] font-semibold whitespace-nowrap cursor-pointer"
            >
              {strings.videoCloseBtn}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
