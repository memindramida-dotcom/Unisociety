/**
 * PopSocial News — 100-Year Editorial & AI Anchor System
 * Master Blueprint TypeScript Schemas
 *
 * Phase 1 (Active): Immutable Archive Schema, Editorial Verification, Errata Log,
 *                   Community Context Notes, Legal & Ethics Compliance Check, Finite Daily Edition.
 * Phase 2 (Schema-Ready): Dual AI Anchor TTS, Voice Personas, Article-Bound Analyst Threads.
 * Phase 3 (Schema-Ready): Press Pass Tiers, Zero-Click-Bait Royalty Ledger, Journalist Earnings.
 */

export type NewsCategoryId = 'top-headlines' | 'economy' | 'technology' | 'society';

export type NewsFilterTabId = 'daily-edition' | NewsCategoryId;

export type JournalistBadgeType = 'VERIFIED_JOURNALIST' | 'EDITORIAL_DESK';

export type FactCheckStatus = 'PENDING' | 'VERIFIED_SOURCE' | 'CONTEXT_ADDED';

export type NewsSourceDocumentType =
  | 'OFFICIAL_REPORT'
  | 'ACADEMIC_PAPER'
  | 'PUBLIC_FILING'
  | 'PRIMARY_INTERVIEW'
  | 'FIELD_DOCUMENT';

export interface NewsSource {
  id: string;
  title: string;
  url: string;
  documentType: NewsSourceDocumentType;
  publisher?: string;
  verifiedAt: string; // ISO timestamp
}

export interface NewsRevisionEntry {
  id: string;
  editedAt: string; // ISO timestamp
  previousHeadline?: string;
  updatedHeadline?: string;
  previousText: string;
  updatedText: string;
  reason: string;
  editorName: string;
  editorBadge: JournalistBadgeType;
}

export interface NewsContextNote {
  id: string;
  authorName: string;
  authorRole: string;
  note: string;
  sourceUrl?: string;
  addedAt: string; // ISO timestamp
}

export interface RelatedFieldVideoClip {
  title: string;
  clipUrl?: string;
  durationLabel?: string;
  locationLabel?: string;
  recordedAt?: string;
  caption?: string;
}

export type LegalComplianceCheckCode =
  | 'SOURCE_REQUIRED'
  | 'SOURCE_URL_INVALID'
  | 'CONTENT_COMPLETENESS'
  | 'PII_EXPOSURE'
  | 'DEFAMATION_RISK'
  | 'COPYRIGHT_ATTRIBUTION';

export type LegalComplianceSeverity = 'pass' | 'warning' | 'block';

export interface LegalComplianceItem {
  code: LegalComplianceCheckCode;
  severity: LegalComplianceSeverity;
  title: string;
  detail: string;
}

export interface LegalComplianceReport {
  checkedAt: string; // ISO timestamp
  passed: boolean; // true only if zero 'block' items exist
  hasWarnings: boolean;
  checks: LegalComplianceItem[];
}

export interface NewsArticle {
  /** Immutable UUID — never mutated after initial publication */
  id: string;
  /** Archival edition catalog number (e.g. PSN-2026-0418-01) */
  editionCode: string;
  authorId: string;
  authorName: string;
  authorTitle: string;
  journalistBadge: JournalistBadgeType;
  category: NewsCategoryId;
  /** Included in today's Finite Daily Edition (5–8 curated essential stories) */
  isDailyEdition: boolean;
  isLeadStory?: boolean;
  headline: string;
  /** Sub-headline / editorial deck */
  deck: string;
  summary: string;
  fullBody: string[];
  pullQuote?: string;
  coverImageUrl?: string;
  coverImageCaption?: string;
  coverImageCredit?: string;
  readTimeMinutes: number;
  /** Mandatory verified source array (>= 1 valid source required before publishing) */
  sources: NewsSource[];
  /** Optional field reporting video clip metadata (ready for Phase 2 playback integration) */
  relatedVideoClip?: RelatedFieldVideoClip;
  /** Immutable ISO timestamp set once at original publication; NEVER overwritten on edit */
  publishedAt: string;
  /** Timestamp of latest Errata entry if revised */
  lastRevisedAt?: string;
  /** Append-only Errata / Revision History log */
  revisionHistory: NewsRevisionEntry[];
  factCheckStatus: FactCheckStatus;
  contextNotes: NewsContextNote[];
  legalComplianceCheck: LegalComplianceReport;
}

export interface PublishNewsArticleInput {
  authorId: string;
  authorName: string;
  authorTitle: string;
  journalistBadge: JournalistBadgeType;
  category: NewsCategoryId;
  headline: string;
  deck: string;
  summary: string;
  fullBodyText: string;
  pullQuote?: string;
  coverImageUrl?: string;
  coverImageCaption?: string;
  coverImageCredit?: string;
  sources: Array<{
    title: string;
    url: string;
    documentType: NewsSourceDocumentType;
    publisher?: string;
  }>;
  relatedVideoClip?: RelatedFieldVideoClip;
  includeInDailyEdition?: boolean;
}

export interface AppendRevisionInput {
  articleId: string;
  updatedHeadline?: string;
  updatedBodyText: string;
  reason: string;
  editorName: string;
  editorBadge: JournalistBadgeType;
}

export interface AddContextNoteInput {
  articleId: string;
  authorName: string;
  authorRole: string;
  note: string;
  sourceUrl?: string;
}

export interface NewsRepository {
  listArticles(): NewsArticle[];
  getArticleById(articleId: string): NewsArticle | undefined;
  publishArticle(input: PublishNewsArticleInput): {
    ok: boolean;
    article?: NewsArticle;
    error?: string;
    compliance: LegalComplianceReport;
  };
  appendRevision(input: AppendRevisionInput): {
    ok: boolean;
    article?: NewsArticle;
    error?: string;
  };
  addContextNote(input: AddContextNoteInput): {
    ok: boolean;
    article?: NewsArticle;
    error?: string;
  };
  getReadArticleIds(): string[];
  markArticleRead(articleId: string): string[];
  unmarkArticleRead(articleId: string): string[];
  resetDailyReadProgress(): string[];
}

/* ============================================================================
 * PHASE 2 BLUEPRINT INTERFACES (Active in Phase 2 — AI News Anchor & Companion)
 * ============================================================================ */

export type NewsVoicePersonaId = 'formal-anchor' | 'friendly-brief' | 'executive-summary';

export type NewsFocusAngle =
  | 'balanced'
  | 'business-economy'
  | 'society-impact'
  | 'legal-ethics'
  | 'concise-executive';

export interface NewsVoicePersona {
  id: NewsVoicePersonaId;
  displayName: string;
  shortLabel: string;
  englishLabel: string;
  toneProfile: string;
  description: string;
  locale: string;
  defaultRate: number;
  defaultPitch: number;
}

export interface NewsUserPreferences {
  preferredVoicePersona: NewsVoicePersonaId;
  preferredFocusAngle: NewsFocusAngle;
  prefersConcise: boolean;
  interactionCount: number;
  recentTopics: string[];
  updatedAt: string;
}

export interface NewsAudioPlaylistItem {
  articleId: string;
  headline: string;
  category: NewsCategoryId;
  estimatedDurationSec: number;
  voicePersonaId: NewsVoicePersonaId;
}

export interface NewsAudioSessionState {
  isPlaying: boolean;
  isPaused: boolean;
  isMinimized: boolean;
  activeArticleId: string | null;
  activeVoicePersonaId: NewsVoicePersonaId;
  playbackRate: number;
  currentChunkIndex: number;
  totalChunks: number;
  queue: NewsAudioPlaylistItem[];
}

export interface NewsAnalystMessage {
  id: string;
  role: 'reader' | 'ai-analyst';
  content: string;
  citedSourceIds: string[];
  createdAt: string;
}

export interface NewsAnalystThread {
  id: string;
  articleId: string;
  messages: NewsAnalystMessage[];
  disclaimerAccepted: boolean;
  updatedAt: string;
}

/* ============================================================================
 * PHASE 3 BLUEPRINT INTERFACES (Schema-Ready — Active UI deferred to Phase 3)
 * ============================================================================ */

export type PressPassTierId = 'FREE_READER' | 'PRESS_PASS_STANDARD' | 'PRESS_PASS_PATRON';

export interface PressPassSubscription {
  userId: string;
  tierId: PressPassTierId;
  startedAt: string;
  renewsAt?: string;
  adFreeEnabled: boolean;
  fullArchiveAccess: boolean;
  aiAnchorEnabled: boolean;
}

export interface RoyaltyDistributionRule {
  /** Minimum attentive reading duration in seconds before counting toward royalty pool */
  minAttentiveReadSeconds: number;
  /** Minimum attentive audio completion ratio (0..1) */
  minAudioCompletionRatio: number;
  /** Share of Press Pass pool allocated directly to verified journalists (e.g. 0.70) */
  journalistPoolShare: number;
  /** Platform infrastructure & archive preservation share (e.g. 0.30) */
  platformArchiveShare: number;
}

export interface RoyaltyLedgerEntry {
  id: string;
  periodKey: string; // e.g. '2026-04'
  articleId: string;
  authorId: string;
  verifiedReadMinutes: number;
  verifiedAudioMinutes: number;
  peerContextBonusWeight: number;
  allocatedAmountTHB: number;
  status: 'ACCRUING' | 'AUDITED' | 'SETTLED';
  recordedAt: string;
}

export interface JournalistRoyaltySummary {
  authorId: string;
  authorName: string;
  periodKey: string;
  totalPublishedArticles: number;
  totalVerifiedReadMinutes: number;
  totalVerifiedAudioMinutes: number;
  estimatedPayoutTHB: number;
  auditHash: string;
}
