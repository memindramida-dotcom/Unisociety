import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  Check,
  Copy,
  FileCheck2,
  FileEdit,
  Globe,
  History,
  Loader2,
  MessageSquarePlus,
  Scale,
  ShieldCheck,
  Volume2,
  X,
} from 'lucide-react';
import { useNewsAudio } from '../../context/NewsAudioContext';
import type {
  AddContextNoteInput,
  AppendRevisionInput,
  NewsArticle,
} from '../../types/news';
import type { UserIdentity } from '../../types/popsocial';
import { askNewsAnalyst } from '../../utils/newsAnalystClient';
import {
  formatNewsEditorialDate,
  getLocalizedNewsArticle,
  getNewsStrings,
} from '../../utils/newsLocalization';

interface InAppLinkPreviewData {
  url: string;
  domain: string;
  title?: string;
  description?: string;
  siteName?: string;
}

interface NewsEvidenceSheetProps {
  article: NewsArticle;
  user: UserIdentity;
  initialQuestion?: string;
  onAppendRevision: (input: AppendRevisionInput) => {
    ok: boolean;
    article?: NewsArticle;
    error?: string;
  };
  onAddContextNote: (input: AddContextNoteInput) => {
    ok: boolean;
    article?: NewsArticle;
    error?: string;
  };
  onClose: () => void;
}

type SheetTabId = 'sources-law' | 'context' | 'errata';

/**
 * Non-Disruptive In-App Evidence, Law & Ministry Reference Sheet (Bottom Sheet / Slide-Over Drawer).
 * Fully localized in Thai (TH) and English (EN) with zero external tab disruption.
 */
export const NewsEvidenceSheet: React.FC<NewsEvidenceSheetProps> = ({
  article: rawArticle,
  user,
  initialQuestion,
  onAppendRevision,
  onAddContextNote,
  onClose,
}) => {
  const { newsLocale, userPreferences, speakCompanionReply } = useNewsAudio();
  const strings = useMemo(() => getNewsStrings(newsLocale), [newsLocale]);
  const article = useMemo(
    () => getLocalizedNewsArticle(rawArticle, newsLocale),
    [rawArticle, newsLocale]
  );

  const [activeTab, setActiveTab] = useState<SheetTabId>('sources-law');

  // Legal / Ministry Q&A right inside the Sheet
  const [lawQuestion, setLawQuestion] = useState(initialQuestion ?? '');
  const [lawAnswer, setLawAnswer] = useState<string | null>(null);
  const [lawError, setLawError] = useState<string | null>(null);
  const [isQueryingLaw, setIsQueryingLaw] = useState(false);

  // In-App Official Document Preview (fetched via /api/link-preview — zero external tab jump)
  const [previewBySourceId, setPreviewBySourceId] = useState<
    Record<string, { loading: boolean; data?: InAppLinkPreviewData; error?: string }>
  >({});
  const [copiedSourceId, setCopiedSourceId] = useState<string | null>(null);

  // Context Note form
  const [contextText, setContextText] = useState('');
  const [contextSourceUrl, setContextSourceUrl] = useState('');
  const [contextError, setContextError] = useState<string | null>(null);

  // Errata Revision form
  const [showErrataForm, setShowErrataForm] = useState(false);
  const [editHeadline, setEditHeadline] = useState(article.headline);
  const [editBodyText, setEditBodyText] = useState(article.fullBody.join('\n\n'));
  const [editReason, setEditReason] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  const runLegalQuery = async (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed || isQueryingLaw) return;
    setIsQueryingLaw(true);
    setLawError(null);
    const res = await askNewsAnalyst({
      article,
      question: trimmed,
      history: [],
      locale: newsLocale,
      userPreferences: {
        ...userPreferences,
        preferredFocusAngle: 'legal-ethics',
        prefersConcise: true,
      },
    });
    setIsQueryingLaw(false);
    if (!res.ok || !res.reply) {
      setLawError(res.error || strings.sheetLawErrorFallback);
      return;
    }
    setLawAnswer(res.reply);
  };

  useEffect(() => {
    if (initialQuestion && initialQuestion.trim().length > 0) {
      setLawQuestion(initialQuestion);
      void runLegalQuery(initialQuestion);
    }
  }, [article.id, initialQuestion]);

  const handleLoadInAppPreview = async (sourceId: string, url: string) => {
    setPreviewBySourceId((prev) => ({
      ...prev,
      [sourceId]: { loading: true },
    }));
    try {
      const resp = await fetch(`/api/link-preview?url=${encodeURIComponent(url)}`);
      const data = (await resp.json()) as InAppLinkPreviewData & { error?: string };
      if (!resp.ok || data.error) {
        setPreviewBySourceId((prev) => ({
          ...prev,
          [sourceId]: {
            loading: false,
            error: data.error || strings.sheetPreviewError,
          },
        }));
        return;
      }
      setPreviewBySourceId((prev) => ({
        ...prev,
        [sourceId]: { loading: false, data },
      }));
    } catch {
      setPreviewBySourceId((prev) => ({
        ...prev,
        [sourceId]: {
          loading: false,
          error: strings.sheetPreviewNetworkError,
        },
      }));
    }
  };

  const handleCopySourceUrl = async (sourceId: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSourceId(sourceId);
      window.setTimeout(() => setCopiedSourceId(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleAddContext = (e: React.FormEvent) => {
    e.preventDefault();
    setContextError(null);
    const res = onAddContextNote({
      articleId: article.id,
      authorName: user.displayName,
      authorRole: strings.sheetContextRole,
      note: contextText,
      sourceUrl: contextSourceUrl.trim() || undefined,
    });
    if (!res.ok) {
      setContextError(res.error ?? strings.sheetContextErrorFallback);
      return;
    }
    setContextText('');
    setContextSourceUrl('');
  };

  const handleAddErrata = (e: React.FormEvent) => {
    e.preventDefault();
    setEditError(null);
    const res = onAppendRevision({
      articleId: article.id,
      updatedHeadline: editHeadline,
      updatedBodyText: editBodyText,
      reason: editReason,
      editorName: user.displayName,
      editorBadge: 'EDITORIAL_DESK',
    });
    if (!res.ok) {
      setEditError(res.error ?? strings.sheetErrataErrorFallback);
      return;
    }
    setEditReason('');
    setShowErrataForm(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={strings.sheetAria}
      className="fixed inset-0 z-50 bg-[#1C1917]/60 backdrop-blur-[2px] flex items-end lg:items-stretch lg:justify-end"
    >
      <button
        type="button"
        aria-label={strings.sheetCloseAria}
        onClick={onClose}
        className="absolute inset-0 cursor-default"
      />

      <motion.div
        initial={{ y: 36, opacity: 0.85 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className="relative z-10 w-full lg:w-[520px] max-h-[88dvh] lg:max-h-[100dvh] lg:h-[100dvh] bg-[#FBF9F5] text-[#1C1917] border-t lg:border-t-0 lg:border-l border-[#D8D0C2] shadow-2xl flex flex-col overflow-hidden"
      >
        <header className="px-5 py-4 bg-[#F4F0E8] border-b border-[#DFD8CA] flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.13em] text-[#14532D] flex items-center gap-1.5">
              <Scale className="w-3.5 h-3.5 shrink-0" />
              <span>{strings.sheetEyebrow}</span>
            </p>
            <h2 className="font-[var(--font-editorial)] text-base sm:text-lg font-bold text-[#1C1917] leading-snug mt-1">
              {article.headline}
            </h2>
            <p className="text-[11px] text-[#6B645A] mt-1">
              {strings.categories[article.category].label} · {article.authorName} ·{' '}
              {strings.sheetPublishedPrefix}{' '}
              {formatNewsEditorialDate(article.publishedAt, newsLocale, false)}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={strings.sheetCloseAria}
            className="w-10 h-10 bg-[#1C1917] hover:bg-[#14532D] text-[#FBF9F5] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="px-5 bg-[#FBF9F5] border-b border-[#E4DDD0] flex items-center gap-5 shrink-0 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('sources-law')}
            className={`py-3 border-b-2 font-semibold whitespace-nowrap cursor-pointer ${
              activeTab === 'sources-law'
                ? 'border-[#1C1917] text-[#1C1917]'
                : 'border-transparent text-[#6B645A]'
            }`}
          >
            {strings.sheetTabSources(article.sources.length)}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('context')}
            className={`py-3 border-b-2 font-semibold whitespace-nowrap cursor-pointer ${
              activeTab === 'context'
                ? 'border-[#1C1917] text-[#1C1917]'
                : 'border-transparent text-[#6B645A]'
            }`}
          >
            {strings.sheetTabContext(article.contextNotes.length)}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('errata')}
            className={`py-3 border-b-2 font-semibold whitespace-nowrap cursor-pointer ${
              activeTab === 'errata'
                ? 'border-[#1C1917] text-[#1C1917]'
                : 'border-transparent text-[#6B645A]'
            }`}
          >
            {strings.sheetTabErrata(article.revisionHistory.length)}
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          {activeTab === 'sources-law' && (
            <>
              <section className="p-4 bg-[#F4F0E8] border border-[#DDD5C7] space-y-3">
                <p className="text-xs font-bold text-[#1C1917]">{strings.sheetLawTitle}</p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setLawQuestion(strings.sheetLawChip1Query);
                      void runLegalQuery(strings.sheetLawChip1Query);
                    }}
                    className="px-2.5 py-1 bg-white border border-[#CFC7B8] hover:border-[#14532D] text-[11px] font-medium text-[#292524] cursor-pointer"
                  >
                    {strings.sheetLawChip1Label}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLawQuestion(strings.sheetLawChip2Query);
                      void runLegalQuery(strings.sheetLawChip2Query);
                    }}
                    className="px-2.5 py-1 bg-white border border-[#CFC7B8] hover:border-[#14532D] text-[11px] font-medium text-[#292524] cursor-pointer"
                  >
                    {strings.sheetLawChip2Label}
                  </button>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runLegalQuery(lawQuestion);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={lawQuestion}
                    onChange={(e) => setLawQuestion(e.target.value)}
                    placeholder={strings.sheetLawPlaceholder}
                    className="flex-1 min-h-[38px] px-3 py-1.5 bg-white border border-[#CFC7B8] text-xs text-[#1C1917]"
                  />
                  <button
                    type="submit"
                    disabled={isQueryingLaw || !lawQuestion.trim()}
                    className="min-h-[38px] px-3.5 py-1.5 bg-[#14532D] hover:bg-[#0E3F22] disabled:bg-[#C7C0B4] text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
                  >
                    {strings.sheetLawSubmitBtn}
                  </button>
                </form>

                {isQueryingLaw && (
                  <p className="text-xs text-[#57534E] flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#14532D]" />
                    <span>{strings.sheetLawLoading}</span>
                  </p>
                )}

                {lawError && (
                  <p className="text-xs text-[#9A3412] flex items-start gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{lawError}</span>
                  </p>
                )}

                {lawAnswer && (
                  <div className="p-3.5 bg-white border border-[#D8D0C2] space-y-2">
                    <p className="text-xs leading-[1.8] text-[#1C1917] whitespace-pre-line">
                      {lawAnswer}
                    </p>
                    <button
                      type="button"
                      onClick={() => speakCompanionReply(lawAnswer)}
                      className="text-[11px] font-semibold text-[#9D174D] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>{strings.sheetSpeakLawBtn}</span>
                    </button>
                  </div>
                )}
              </section>

              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#57534E] flex items-center gap-1.5">
                    <FileCheck2 className="w-4 h-4 text-[#14532D]" />
                    <span>{strings.sheetVerifiedHeading}</span>
                  </h3>
                  <span className="text-[11px] text-[#14532D] font-semibold whitespace-nowrap">
                    {strings.sheetInAppBadge}
                  </span>
                </div>

                {article.sources.map((src, idx) => {
                  const preview = previewBySourceId[src.id];
                  return (
                    <div
                      key={src.id}
                      className="p-4 bg-white border border-[#E2DACB] space-y-2.5"
                    >
                      <div>
                        <p className="text-sm font-bold text-[#1C1917]">
                          [{idx + 1}] {src.title}
                        </p>
                        <p className="text-xs text-[#57534E] mt-1">
                          {strings.sourceDocTypes[src.documentType]}
                          {src.publisher ? ` · ${src.publisher}` : ''}
                        </p>
                        <p className="text-[11px] text-[#78716C] break-all mt-0.5">{src.url}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void handleLoadInAppPreview(src.id, src.url)}
                          className="min-h-[34px] px-3 py-1 bg-[#1C1917] hover:bg-[#14532D] text-[#FBF9F5] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                        >
                          <Globe className="w-3.5 h-3.5" />
                          <span>{strings.sheetPreviewBtn}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleCopySourceUrl(src.id, src.url)}
                          className="min-h-[34px] px-3 py-1 border border-[#CFC7B8] bg-[#FBF9F5] hover:bg-[#F3EFE7] text-[#292524] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          {copiedSourceId === src.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#14532D]" />
                              <span>{strings.sheetCopiedLinkBtn}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>{strings.sheetCopyLinkBtn}</span>
                            </>
                          )}
                        </button>
                      </div>

                      {preview?.loading && (
                        <p className="text-xs text-[#57534E] flex items-center gap-1.5 pt-1">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#14532D]" />
                          <span>{strings.sheetPreviewLoading}</span>
                        </p>
                      )}
                      {preview?.error && (
                        <p className="text-xs text-[#9A3412] pt-1">{preview.error}</p>
                      )}
                      {preview?.data && (
                        <div className="mt-2 p-3 bg-[#F6F3EC] border border-[#DFD8CA] text-xs space-y-1">
                          <p className="font-bold text-[#14532D]">
                            {preview.data.siteName || preview.data.domain}
                          </p>
                          {preview.data.title && (
                            <p className="font-semibold text-[#1C1917]">{preview.data.title}</p>
                          )}
                          {preview.data.description && (
                            <p className="text-[#44403C] leading-relaxed">
                              {preview.data.description}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            </>
          )}

          {activeTab === 'context' && (
            <section className="space-y-4">
              <form
                onSubmit={handleAddContext}
                className="p-4 bg-[#F4F0E8] border border-[#DDD5C7] space-y-2.5"
              >
                <p className="text-xs font-bold text-[#1C1917] flex items-center gap-1.5">
                  <MessageSquarePlus className="w-4 h-4 text-[#14532D]" />
                  <span>{strings.sheetContextTitle}</span>
                </p>
                <textarea
                  rows={3}
                  value={contextText}
                  onChange={(e) => setContextText(e.target.value)}
                  placeholder={strings.sheetContextPlaceholder}
                  className="w-full px-3 py-2 bg-white border border-[#CFC7B8] text-xs text-[#1C1917]"
                />
                <input
                  type="url"
                  value={contextSourceUrl}
                  onChange={(e) => setContextSourceUrl(e.target.value)}
                  placeholder={strings.sheetContextUrlPlaceholder}
                  className="w-full min-h-[36px] px-3 py-1.5 bg-white border border-[#CFC7B8] text-xs text-[#1C1917]"
                />
                {contextError && <p className="text-xs text-[#9A3412]">{contextError}</p>}
                <button
                  type="submit"
                  className="min-h-[36px] px-4 py-1.5 bg-[#14532D] hover:bg-[#0E3F22] text-white text-xs font-bold cursor-pointer"
                >
                  {strings.sheetContextSubmitBtn}
                </button>
              </form>

              {article.contextNotes.length === 0 ? (
                <p className="text-xs text-[#78716C]">{strings.sheetContextEmpty}</p>
              ) : (
                article.contextNotes.map((ctx) => (
                  <div key={ctx.id} className="p-3.5 bg-white border border-[#E2DACB] space-y-1.5">
                    <p className="text-xs leading-relaxed text-[#1C1917]">{ctx.note}</p>
                    <p className="text-[11px] text-[#6B645A]">
                      <strong>{ctx.authorName}</strong> ·{' '}
                      {formatNewsEditorialDate(ctx.addedAt, newsLocale)}
                    </p>
                  </div>
                ))
              )}
            </section>
          )}

          {activeTab === 'errata' && (
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-[#57534E] flex items-center gap-1.5">
                  <History className="w-4 h-4 text-[#78350F]" />
                  <span>{strings.sheetErrataHint}</span>
                </p>
                <button
                  type="button"
                  onClick={() => setShowErrataForm((prev) => !prev)}
                  className="min-h-[34px] px-3 py-1 border border-[#78350F] text-[#78350F] hover:bg-[#78350F] hover:text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                  <FileEdit className="w-3.5 h-3.5" />
                  <span>{showErrataForm ? strings.sheetErrataCloseBtn : strings.sheetErrataOpenBtn}</span>
                </button>
              </div>

              {showErrataForm && (
                <form
                  onSubmit={handleAddErrata}
                  className="p-4 bg-[#F4F0E8] border border-[#D4C7B4] space-y-2.5"
                >
                  <input
                    type="text"
                    value={editHeadline}
                    onChange={(e) => setEditHeadline(e.target.value)}
                    className="w-full min-h-[38px] px-3 py-1.5 bg-white border border-[#CFC7B8] text-xs font-semibold"
                  />
                  <textarea
                    rows={4}
                    value={editBodyText}
                    onChange={(e) => setEditBodyText(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-[#CFC7B8] text-xs"
                  />
                  <input
                    type="text"
                    value={editReason}
                    onChange={(e) => setEditReason(e.target.value)}
                    placeholder={strings.sheetErrataReasonPlaceholder}
                    className="w-full min-h-[38px] px-3 py-1.5 bg-white border border-[#CFC7B8] text-xs"
                  />
                  {editError && <p className="text-xs text-[#9A3412]">{editError}</p>}
                  <button
                    type="submit"
                    className="min-h-[36px] px-4 py-1.5 bg-[#78350F] text-white text-xs font-bold cursor-pointer"
                  >
                    {strings.sheetErrataSubmitBtn}
                  </button>
                </form>
              )}

              {article.revisionHistory.length === 0 ? (
                <p className="text-xs text-[#78716C]">
                  {strings.sheetErrataEmpty(formatNewsEditorialDate(article.publishedAt, newsLocale))}
                </p>
              ) : (
                article.revisionHistory.map((rev, idx) => (
                  <div
                    key={rev.id}
                    className="p-3.5 bg-white border border-[#E2DACB] space-y-2 text-xs"
                  >
                    <p className="font-bold text-[#78350F]">
                      Errata #{article.revisionHistory.length - idx} ·{' '}
                      {formatNewsEditorialDate(rev.editedAt, newsLocale)}
                    </p>
                    <p className="text-[#292524]">
                      <strong>{strings.sheetErrataReasonLabel}</strong> {rev.reason}
                    </p>
                    <div className="p-2.5 bg-[#FEF2F2] border border-[#FECACA] text-[#7F1D1D]">
                      <strong>{strings.sheetErrataBeforeLabel}</strong> {rev.previousText}
                    </div>
                    <div className="p-2.5 bg-[#ECFDF5] border border-[#BBF7D0] text-[#14532D]">
                      <strong>{strings.sheetErrataAfterLabel}</strong> {rev.updatedText}
                    </div>
                  </div>
                ))
              )}
            </section>
          )}
        </div>

        <footer className="px-5 py-3 bg-[#F4F0E8] border-t border-[#DFD8CA] flex items-center justify-between text-xs shrink-0">
          <span className="text-[#57534E] inline-flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#14532D]" />
            <span>{article.editionCode}</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] px-4 py-1.5 bg-[#1C1917] hover:bg-[#14532D] text-[#FBF9F5] font-semibold whitespace-nowrap cursor-pointer"
          >
            {strings.sheetReturnBtn}
          </button>
        </footer>
      </motion.div>
    </div>
  );
};
