import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { useNewsAudio } from '../../context/NewsAudioContext';
import type {
  JournalistBadgeType,
  NewsArticle,
  NewsCategoryId,
  NewsSourceDocumentType,
  PublishNewsArticleInput,
} from '../../types/news';
import type { UserIdentity } from '../../types/popsocial';
import { runLegalComplianceCheck } from '../../utils/newsCompliance';
import { getNewsStrings } from '../../utils/newsLocalization';

interface NewsComposerModalProps {
  user: UserIdentity;
  onClose: () => void;
  onPublish: (input: PublishNewsArticleInput) => {
    ok: boolean;
    article?: NewsArticle;
    error?: string;
  };
}

interface SourceDraftRow {
  localId: string;
  title: string;
  url: string;
  documentType: NewsSourceDocumentType;
  publisher: string;
}

const CATEGORY_ORDER: NewsCategoryId[] = ['top-headlines', 'economy', 'technology', 'society'];
const DOC_TYPES: NewsSourceDocumentType[] = [
  'OFFICIAL_REPORT',
  'ACADEMIC_PAPER',
  'PUBLIC_FILING',
  'PRIMARY_INTERVIEW',
  'FIELD_DOCUMENT',
];

export const NewsComposerModal: React.FC<NewsComposerModalProps> = ({
  user,
  onClose,
  onPublish,
}) => {
  const { newsLocale } = useNewsAudio();
  const strings = getNewsStrings(newsLocale);
  const isEn = newsLocale === 'en';

  const [category, setCategory] = useState<NewsCategoryId>('top-headlines');
  const [journalistBadge, setJournalistBadge] = useState<JournalistBadgeType>('VERIFIED_JOURNALIST');
  const [authorName, setAuthorName] = useState(user.displayName);
  const [authorTitle, setAuthorTitle] = useState(() => strings.composerDefaultAuthorTitle);
  const [headline, setHeadline] = useState('');
  const [deck, setDeck] = useState('');
  const [summary, setSummary] = useState('');
  const [fullBodyText, setFullBodyText] = useState('');
  const [pullQuote, setPullQuote] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [coverImageCaption, setCoverImageCaption] = useState('');
  const [coverImageCredit, setCoverImageCredit] = useState('');
  const [includeInDailyEdition, setIncludeInDailyEdition] = useState(true);

  // Optional Field Video Clip metadata
  const [showFieldVideo, setShowFieldVideo] = useState(false);
  const [videoTitle, setVideoTitle] = useState('');
  const [videoLocation, setVideoLocation] = useState('');
  const [videoDuration, setVideoDuration] = useState('');
  const [videoCaption, setVideoCaption] = useState('');

  // Mandatory Sources Builder (starts with 1 empty row)
  const [sources, setSources] = useState<SourceDraftRow[]>([
    {
      localId: 'src-row-1',
      title: '',
      url: '',
      documentType: 'OFFICIAL_REPORT',
      publisher: '',
    },
  ]);

  const [submitError, setSubmitError] = useState<string | null>(null);

  const compliance = useMemo(
    () =>
      runLegalComplianceCheck(
        {
          headline,
          deck,
          summary,
          fullBodyText,
          coverImageUrl,
          coverImageCredit,
          sources,
        },
        newsLocale
      ),
    [headline, deck, summary, fullBodyText, coverImageUrl, coverImageCredit, sources, newsLocale]
  );

  const handleAddSourceRow = () => {
    setSources((prev) => [
      ...prev,
      {
        localId: `src-row-${Date.now()}-${prev.length + 1}`,
        title: '',
        url: '',
        documentType: 'OFFICIAL_REPORT',
        publisher: '',
      },
    ]);
  };

  const handleRemoveSourceRow = (localId: string) => {
    setSources((prev) => (prev.length <= 1 ? prev : prev.filter((row) => row.localId !== localId)));
  };

  const handleUpdateSource = <K extends keyof SourceDraftRow>(
    localId: string,
    field: K,
    value: SourceDraftRow[K]
  ) => {
    setSources((prev) =>
      prev.map((row) => (row.localId === localId ? { ...row, [field]: value } : row))
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!compliance.passed) {
      setSubmitError(strings.composerBlockedError);
      return;
    }

    const result = onPublish({
      authorId: `author-${user.displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      authorName: authorName.trim() || user.displayName,
      authorTitle: authorTitle.trim() || strings.composerDefaultAuthorTitle,
      journalistBadge,
      category,
      headline,
      deck,
      summary,
      fullBodyText,
      pullQuote: pullQuote.trim() || undefined,
      coverImageUrl: coverImageUrl.trim() || undefined,
      coverImageCaption: coverImageCaption.trim() || undefined,
      coverImageCredit: coverImageCredit.trim() || undefined,
      includeInDailyEdition,
      sources: sources.map(({ title, url, documentType, publisher }) => ({
        title,
        url,
        documentType,
        publisher: publisher.trim() || undefined,
      })),
      relatedVideoClip:
        showFieldVideo && videoTitle.trim()
          ? {
              title: videoTitle.trim(),
              locationLabel: videoLocation.trim() || undefined,
              durationLabel: videoDuration.trim() || undefined,
              caption: videoCaption.trim() || undefined,
            }
          : undefined,
    });

    if (!result.ok) {
      setSubmitError(
        isEn
          ? 'Unable to save and publish this story. Please review all required fields.'
          : result.error ?? 'ไม่สามารถบันทึกและเผยแพร่ข่าวได้'
      );
      return;
    }

    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={strings.composerAria}
      className="fixed inset-0 z-50 bg-[#1C1917]/65 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-5 overflow-y-auto"
    >
      <div className="w-full max-w-3xl max-h-[92dvh] bg-[#FBF9F5] text-[#1C1917] border border-[#D8D0C2] shadow-2xl flex flex-col overflow-hidden">
        {/* Top Masthead Bar */}
        <div className="px-5 sm:px-7 py-4 border-b border-[#DFD8CA] bg-[#F4F0E8] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#6B645A]">
              {strings.composerEyebrow}
            </p>
            <h2 className="font-[var(--font-editorial)] text-xl sm:text-2xl font-bold text-[#1C1917] mt-0.5">
              {strings.composerTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={strings.composerCloseAria}
            className="w-10 h-10 border border-[#D4CCB9] bg-[#FBF9F5] hover:bg-[#EDE7DA] text-[#1C1917] flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Editorial Form */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 sm:px-7 py-6 space-y-6">
          {/* Row 1: Category & Journalist Identity */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-5 border-b border-[#E6DFD2]">
            <div>
              <label className="block text-xs font-semibold tracking-wide text-[#4A453E] mb-1.5">
                {strings.composerCategoryLabel}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as NewsCategoryId)}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-[#D5CEC0] text-sm text-[#1C1917] focus:outline-none focus:border-[#14532D]"
              >
                {CATEGORY_ORDER.map((catId) => (
                  <option key={catId} value={catId}>
                    {strings.categories[catId].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold tracking-wide text-[#4A453E] mb-1.5">
                {strings.composerBadgeLabel}
              </label>
              <select
                value={journalistBadge}
                onChange={(e) => setJournalistBadge(e.target.value as JournalistBadgeType)}
                className="w-full min-h-[44px] px-3 py-2 bg-white border border-[#D5CEC0] text-sm text-[#1C1917] focus:outline-none focus:border-[#14532D]"
              >
                <option value="VERIFIED_JOURNALIST">{strings.composerBadgeVerified}</option>
                <option value="EDITORIAL_DESK">{strings.composerBadgeDesk}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold tracking-wide text-[#4A453E] mb-1.5">
                {strings.composerAuthorNameLabel}
              </label>
              <input
                type="text"
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D5CEC0] text-sm text-[#1C1917] focus:outline-none focus:border-[#14532D]"
                placeholder={isEn ? 'e.g., Nattapong Woramethakul' : 'เช่น ณัฐพงศ์ วรเมธากุล'}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold tracking-wide text-[#4A453E] mb-1.5">
                {strings.composerAuthorTitleLabel}
              </label>
              <input
                type="text"
                value={authorTitle}
                onChange={(e) => setAuthorTitle(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D5CEC0] text-sm text-[#1C1917] focus:outline-none focus:border-[#14532D]"
                placeholder={
                  isEn
                    ? 'e.g., Economy & Public Policy Correspondent'
                    : 'เช่น ผู้สื่อข่าวสายเศรษฐกิจและนโยบายสาธารณะ'
                }
              />
            </div>
          </div>

          {/* Row 2: Headline, Deck, Summary & Full Body */}
          <div className="space-y-4 pb-5 border-b border-[#E6DFD2]">
            <div>
              <label className="block text-xs font-semibold tracking-wide text-[#4A453E] mb-1.5">
                {strings.composerHeadlineLabel}
              </label>
              <input
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder={strings.composerHeadlinePlaceholder}
                className="w-full min-h-[46px] px-3.5 py-2.5 bg-white border border-[#D5CEC0] font-[var(--font-editorial)] text-base sm:text-lg font-semibold text-[#1C1917] focus:outline-none focus:border-[#14532D]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold tracking-wide text-[#4A453E] mb-1.5">
                {strings.composerDeckLabel}
              </label>
              <input
                type="text"
                value={deck}
                onChange={(e) => setDeck(e.target.value)}
                placeholder={strings.composerDeckPlaceholder}
                className="w-full min-h-[42px] px-3.5 py-2 bg-white border border-[#D5CEC0] text-sm text-[#1C1917] focus:outline-none focus:border-[#14532D]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold tracking-wide text-[#4A453E] mb-1.5">
                {strings.composerSummaryLabel}
              </label>
              <textarea
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder={strings.composerSummaryPlaceholder}
                className="w-full px-3.5 py-2.5 bg-white border border-[#D5CEC0] text-sm leading-relaxed text-[#1C1917] focus:outline-none focus:border-[#14532D]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold tracking-wide text-[#4A453E] mb-1.5">
                {strings.composerBodyLabel}
              </label>
              <textarea
                rows={6}
                value={fullBodyText}
                onChange={(e) => setFullBodyText(e.target.value)}
                placeholder={strings.composerBodyPlaceholder}
                className="w-full px-3.5 py-2.5 bg-white border border-[#D5CEC0] text-sm leading-relaxed text-[#1C1917] focus:outline-none focus:border-[#14532D]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold tracking-wide text-[#4A453E] mb-1.5">
                  {strings.composerQuoteLabel}
                </label>
                <input
                  type="text"
                  value={pullQuote}
                  onChange={(e) => setPullQuote(e.target.value)}
                  placeholder={strings.composerQuotePlaceholder}
                  className="w-full min-h-[42px] px-3 py-2 bg-white border border-[#D5CEC0] text-sm text-[#1C1917] focus:outline-none focus:border-[#14532D]"
                />
              </div>
              <div className="flex items-end pb-1">
                <label className="inline-flex items-center gap-2.5 text-sm text-[#292524] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeInDailyEdition}
                    onChange={(e) => setIncludeInDailyEdition(e.target.checked)}
                    className="w-4 h-4 accent-[#14532D]"
                  />
                  <span>{strings.composerDailyCheckbox}</span>
                </label>
              </div>
            </div>
          </div>

          {/* Row 3: Mandatory Sources Builder */}
          <div className="space-y-3 pb-5 border-b border-[#E6DFD2]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#1C1917] flex items-center gap-2">
                  <FileCheck2 className="w-4 h-4 text-[#14532D]" />
                  <span>{strings.composerSourcesTitle}</span>
                </h3>
                <p className="text-xs text-[#6B645A] mt-0.5">{strings.composerSourcesHint}</p>
              </div>
              <button
                type="button"
                onClick={handleAddSourceRow}
                className="min-h-[38px] px-3 py-1.5 border border-[#14532D] text-[#14532D] hover:bg-[#14532D] hover:text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{strings.composerAddSourceBtn}</span>
              </button>
            </div>

            <div className="space-y-3">
              {sources.map((src, index) => (
                <div
                  key={src.localId}
                  className="p-3.5 bg-[#F4F0E8] border border-[#DDD5C7] space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#57534E]">
                      {strings.composerSourceItemLabel(index + 1)}
                    </span>
                    {sources.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveSourceRow(src.localId)}
                        className="text-xs text-[#9A3412] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{strings.composerRemoveSourceBtn}</span>
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={src.title}
                      onChange={(e) => handleUpdateSource(src.localId, 'title', e.target.value)}
                      placeholder={strings.composerSourceTitlePlaceholder}
                      className="w-full min-h-[40px] px-3 py-1.5 bg-white border border-[#D5CEC0] text-sm text-[#1C1917] focus:outline-none focus:border-[#14532D]"
                    />
                    <input
                      type="url"
                      value={src.url}
                      onChange={(e) => handleUpdateSource(src.localId, 'url', e.target.value)}
                      placeholder={strings.composerSourceUrlPlaceholder}
                      className="w-full min-h-[40px] px-3 py-1.5 bg-white border border-[#D5CEC0] text-sm text-[#1C1917] focus:outline-none focus:border-[#14532D]"
                    />
                    <select
                      value={src.documentType}
                      onChange={(e) =>
                        handleUpdateSource(
                          src.localId,
                          'documentType',
                          e.target.value as NewsSourceDocumentType
                        )
                      }
                      className="w-full min-h-[40px] px-3 py-1.5 bg-white border border-[#D5CEC0] text-xs text-[#1C1917] focus:outline-none focus:border-[#14532D]"
                    >
                      {DOC_TYPES.map((dt) => (
                        <option key={dt} value={dt}>
                          {strings.sourceDocTypes[dt]}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={src.publisher}
                      onChange={(e) => handleUpdateSource(src.localId, 'publisher', e.target.value)}
                      placeholder={strings.composerSourcePublisherPlaceholder}
                      className="w-full min-h-[40px] px-3 py-1.5 bg-white border border-[#D5CEC0] text-xs text-[#1C1917] focus:outline-none focus:border-[#14532D]"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Row 4: Optional Cover Photo & Optional Field Video Clip Metadata */}
          <div className="space-y-4 pb-5 border-b border-[#E6DFD2]">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#57534E] mb-1">
                  {isEn ? 'Cover Photo URL (Optional)' : 'URL ภาพประกอบ (ไม่บังคับ)'}
                </label>
                <input
                  type="url"
                  value={coverImageUrl}
                  onChange={(e) => setCoverImageUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full min-h-[40px] px-3 py-1.5 bg-white border border-[#D5CEC0] text-xs text-[#1C1917]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#57534E] mb-1">
                  {isEn ? 'Photo Caption' : 'คำบรรยายภาพ (Caption)'}
                </label>
                <input
                  type="text"
                  value={coverImageCaption}
                  onChange={(e) => setCoverImageCaption(e.target.value)}
                  placeholder={
                    isEn ? 'Describe photo context and location' : 'อธิบายบริบทและสถานที่ของภาพ'
                  }
                  className="w-full min-h-[40px] px-3 py-1.5 bg-white border border-[#D5CEC0] text-xs text-[#1C1917]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#57534E] mb-1">
                  {isEn ? 'Copyright Credit' : 'เครดิตเจ้าของภาพ (Copyright Credit)'}
                </label>
                <input
                  type="text"
                  value={coverImageCredit}
                  onChange={(e) => setCoverImageCredit(e.target.value)}
                  placeholder={
                    isEn
                      ? 'Photographer or copyright holder name'
                      : 'ชื่อช่างภาพหรือหน่วยงานเจ้าของลิขสิทธิ์'
                  }
                  className="w-full min-h-[40px] px-3 py-1.5 bg-white border border-[#D5CEC0] text-xs text-[#1C1917]"
                />
              </div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowFieldVideo((prev) => !prev)}
                className="text-xs font-semibold text-[#14532D] hover:underline inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Video className="w-3.5 h-3.5" />
                <span>
                  {showFieldVideo
                    ? isEn
                      ? 'Hide field video clip metadata'
                      : 'ซ่อนข้อมูลคลิปวิดีโอภาคสนาม'
                    : isEn
                      ? '+ Attach Field Video Clip Metadata (Optional — in-app playback ready)'
                      : '+ แนบข้อมูลคลิปวิดีโอภาคสนาม (Optional — รองรับการเล่นเสียงข่าวในแอป)'}
                </span>
              </button>

              {showFieldVideo && (
                <div className="mt-2.5 p-3.5 bg-[#F4F0E8] border border-[#DDD5C7] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={videoTitle}
                    onChange={(e) => setVideoTitle(e.target.value)}
                    placeholder={
                      isEn
                        ? 'Field clip title (e.g., Public Hearing Overview)'
                        : 'หัวข้อคลิปภาคสนาม เช่น บรรยากาศการรับฟังความคิดเห็น'
                    }
                    className="w-full min-h-[38px] px-3 py-1.5 bg-white border border-[#D5CEC0] text-xs text-[#1C1917]"
                  />
                  <input
                    type="text"
                    value={videoLocation}
                    onChange={(e) => setVideoLocation(e.target.value)}
                    placeholder={isEn ? 'Recording location' : 'สถานที่บันทึกภาพ'}
                    className="w-full min-h-[38px] px-3 py-1.5 bg-white border border-[#D5CEC0] text-xs text-[#1C1917]"
                  />
                  <input
                    type="text"
                    value={videoDuration}
                    onChange={(e) => setVideoDuration(e.target.value)}
                    placeholder={isEn ? 'Duration (e.g., 01:45)' : 'ความยาว เช่น 01:45'}
                    className="w-full min-h-[38px] px-3 py-1.5 bg-white border border-[#D5CEC0] text-xs text-[#1C1917]"
                  />
                  <input
                    type="text"
                    value={videoCaption}
                    onChange={(e) => setVideoCaption(e.target.value)}
                    placeholder={isEn ? 'Field clip description' : 'คำอธิบายคลิปภาคสนาม'}
                    className="w-full min-h-[38px] px-3 py-1.5 bg-white border border-[#D5CEC0] text-xs text-[#1C1917]"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Row 5: Live Automated Legal & Editorial Compliance Verification Panel */}
          <div className="bg-[#F4F0E8] border border-[#D8D0C2] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#DDD5C7]">
              <div className="flex items-center gap-2">
                {compliance.passed ? (
                  <ShieldCheck className="w-5 h-5 text-[#14532D]" />
                ) : (
                  <ShieldAlert className="w-5 h-5 text-[#9A3412]" />
                )}
                <h3 className="text-sm font-bold text-[#1C1917]">
                  {strings.composerComplianceTitle}
                </h3>
              </div>
              <span
                className={`text-xs font-bold ${
                  compliance.passed ? 'text-[#14532D]' : 'text-[#9A3412]'
                }`}
              >
                {compliance.passed
                  ? compliance.hasWarnings
                    ? strings.composerComplianceWarn
                    : strings.composerCompliancePass
                  : strings.composerComplianceBlock}
              </span>
            </div>

            <ul className="space-y-2">
              {compliance.checks.map((item) => (
                <li key={item.code} className="flex items-start gap-2.5 text-xs leading-relaxed">
                  {item.severity === 'pass' ? (
                    <CheckCircle2 className="w-4 h-4 text-[#14532D] shrink-0 mt-0.5" />
                  ) : item.severity === 'warning' ? (
                    <AlertTriangle className="w-4 h-4 text-[#92400E] shrink-0 mt-0.5" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-[#9A3412] shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p
                      className={`font-semibold ${
                        item.severity === 'block'
                          ? 'text-[#9A3412]'
                          : item.severity === 'warning'
                            ? 'text-[#78350F]'
                            : 'text-[#1C1917]'
                      }`}
                    >
                      {item.title}
                    </p>
                    <p className="text-[#57534E]">{item.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {submitError && (
            <p className="text-xs font-semibold text-[#9A3412] bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5">
              {submitError}
            </p>
          )}

          {/* Footer Submit Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <p className="text-[11px] text-[#6B645A]">{strings.composerPublishNote}</p>
            <div className="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 border border-[#D4CCB9] bg-white hover:bg-[#F3EFE7] text-sm font-semibold text-[#44403C] cursor-pointer"
              >
                {strings.composerCancelBtn}
              </button>
              <button
                type="submit"
                disabled={!compliance.passed}
                className={`min-h-[44px] px-5 py-2 text-sm font-bold transition-colors ${
                  compliance.passed
                    ? 'bg-[#1C1917] hover:bg-[#14532D] text-[#FBF9F5] cursor-pointer'
                    : 'bg-[#D6CFC3] text-[#78716C] cursor-not-allowed'
                }`}
              >
                {strings.composerSubmitBtn}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
