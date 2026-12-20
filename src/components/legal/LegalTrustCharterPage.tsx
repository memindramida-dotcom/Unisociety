import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Accessibility,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Globe,
  Printer,
  RotateCcw,
  Scale,
  Search,
  ShieldCheck,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { UniSocietyLogoMark } from '../home/HomeEmblems';
import {
  computeCharterContentHash,
  getPinkTikkyCharterSummaryScript,
  GOVERNANCE_RESPONSE_SLAS,
  isConsentCurrent,
  LEGAL_BETA_FLEXIBILITY_NOTE,
  LEGAL_CHARTER_VERSION,
  LEGAL_COPYRIGHT_LINE,
  LEGAL_EDITION_LABEL,
  LEGAL_EFFECTIVE_DATE,
  LEGAL_SUMMARY_PRECEDENCE_NOTE,
  loadLegalConsentRecord,
  PRIVACY_POLICY_SECTIONS,
  TERMS_OF_SERVICE_SECTIONS,
  TRUST_ARCHITECTURE_PILLARS,
  type LegalConsentRecord,
  type LegalSectionItem,
  type LegalTabId,
} from '../../config/legalCharterData';
import {
  buildConsentCertificateText,
  loadLatestLegalConsentRecord,
  recordLegalConsentWithAuditTrail,
} from '../../utils/legalConsentSync';
import {
  clearLegalConsentAccepted,
  markLegalConsentAccepted,
} from '../../services/PinkTikkyCompanionLifecycle';
import { useAccessibility } from '../../context/AccessibilityContext';
import { useAppLanguage } from '../../context/AppLanguageContext';
import { useNewsAudio } from '../../context/NewsAudioContext';
import type { TextScaleLevel, UserIdentity } from '../../types/popsocial';
import { resolveNewsLocale } from '../../utils/newsLocalization';
import { newsAnchorSpeechEngine } from '../../utils/newsAudioEngine';
import { PinkTikkyRiggedCharacter } from '../news/PinkTikkyRiggedCharacter';

export interface LegalTrustCharterPageProps {
  user: UserIdentity;
  initialTab?: LegalTabId;
  onBackToHome: () => void;
  onConsentUpdated?: (record: LegalConsentRecord) => void;
}

function formatReadableTimestamp(iso: string, isEn: boolean): string {
  try {
    const dt = new Date(iso);
    return new Intl.DateTimeFormat(isEn ? 'en-US' : 'th-TH', {
      dateStyle: 'long',
      timeStyle: 'medium',
    }).format(dt);
  } catch {
    return iso;
  }
}

function filterCharterSections(sections: LegalSectionItem[], query: string): LegalSectionItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return sections;
  return sections.filter((sec) => {
    const haystack = [
      sec.number,
      sec.title.th,
      sec.title.en,
      sec.frameworkRef,
      sec.plainSummary.th,
      sec.plainSummary.en,
      ...sec.clauses.th,
      ...sec.clauses.en,
      ...sec.keyHighlights.th,
      ...sec.keyHighlights.en,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export const LegalTrustCharterPage: React.FC<LegalTrustCharterPageProps> = ({
  user,
  initialTab = 'privacy',
  onBackToHome,
  onConsentUpdated,
}) => {
  const { appLang, setAppLang } = useAppLanguage();
  const locale = resolveNewsLocale(appLang);
  const isEn = locale === 'en';

  const {
    textScale,
    setTextScale,
    disabilityMode,
    toggleDisabilityMode,
    announce,
  } = useAccessibility();

  const {
    isPlaying,
    activeViseme,
    speakCompanionReply,
    pauseNews,
  } = useNewsAudio();

  const [activeTab, setActiveTab] = useState<LegalTabId>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSpokenId, setActiveSpokenId] = useState<string | null>(null);
  const [readingProgress, setReadingProgress] = useState(0);
  const [charterHash, setCharterHash] = useState<string>('');
  const [activeSectionId, setActiveSectionId] = useState<string>(
    initialTab === 'privacy' ? PRIVACY_POLICY_SECTIONS[0].id : TERMS_OF_SERVICE_SECTIONS[0].id
  );

  // Version-aware, zero-pre-ticked consent state (GDPR Art. 4(11) & Art. 7(3) compliant)
  const initialLocalRecord = useMemo(() => loadLegalConsentRecord(), []);
  const [consentRecord, setConsentRecord] = useState<LegalConsentRecord | null>(initialLocalRecord);
  const [checkedPrivacy, setCheckedPrivacy] = useState<boolean>(() =>
    isConsentCurrent(initialLocalRecord)
  );
  const [checkedTerms, setCheckedTerms] = useState<boolean>(() =>
    isConsentCurrent(initialLocalRecord)
  );
  const [isSavingConsent, setIsSavingConsent] = useState(false);
  const [consentNotice, setConsentNotice] = useState<string | null>(null);
  const [copiedReceipt, setCopiedReceipt] = useState(false);

  const consentSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Compute canonical SHA-256 digest of the Charter text & hydrate latest Firestore audit record
  useEffect(() => {
    let active = true;
    void computeCharterContentHash().then((hash) => {
      if (active) setCharterHash(hash);
    });
    void loadLatestLegalConsentRecord().then((latest) => {
      if (!active || !latest) return;
      setConsentRecord(latest);
      const current = isConsentCurrent(latest);
      setCheckedPrivacy(current);
      setCheckedTerms(current);
    });
    return () => {
      active = false;
    };
  }, [user.displayName]);

  // Stop charter speech cleanly if user navigates away
  useEffect(() => {
    return () => {
      if (activeSpokenId) {
        pauseNews();
      }
    };
  }, [activeSpokenId, pauseNews]);

  // Clear active spoken highlight when Pink Tikky finishes speaking
  useEffect(() => {
    if (!isPlaying && activeSpokenId) {
      setActiveSpokenId(null);
    }
  }, [isPlaying, activeSpokenId]);

  const rawSections = activeTab === 'privacy' ? PRIVACY_POLICY_SECTIONS : TERMS_OF_SERVICE_SECTIONS;

  const privacyMatches = useMemo(
    () => filterCharterSections(PRIVACY_POLICY_SECTIONS, searchQuery),
    [searchQuery]
  );
  const termsMatches = useMemo(
    () => filterCharterSections(TERMS_OF_SERVICE_SECTIONS, searchQuery),
    [searchQuery]
  );
  const filteredSections = activeTab === 'privacy' ? privacyMatches : termsMatches;
  const otherTabMatchesCount =
    activeTab === 'privacy' ? termsMatches.length : privacyMatches.length;

  // Track subtle reading progress bar & active chapter index on scroll
  useEffect(() => {
    const handleScroll = () => {
      const docHeight =
        document.documentElement.scrollHeight - document.documentElement.clientHeight;
      if (docHeight > 0) {
        setReadingProgress(Math.min(100, Math.max(0, Math.round((window.scrollY / docHeight) * 100))));
      }
      for (const sec of rawSections) {
        const el = document.getElementById(sec.id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top >= 60 && rect.top <= 260) {
          setActiveSectionId(sec.id);
          break;
        }
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [rawSections]);

  const handleSwitchTab = (nextTab: LegalTabId, preserveSearch = false) => {
    setActiveTab(nextTab);
    if (!preserveSearch) setSearchQuery('');
    const firstId =
      nextTab === 'privacy' ? PRIVACY_POLICY_SECTIONS[0].id : TERMS_OF_SERVICE_SECTIONS[0].id;
    setActiveSectionId(firstId);
    announce(
      nextTab === 'privacy'
        ? isEn
          ? 'Privacy Policy, 8 sections'
          : 'นโยบายความเป็นส่วนตัว 8 หมวด'
        : isEn
          ? 'Terms of Service, 10 sections'
          : 'ข้อกำหนดการให้บริการ 10 หมวด'
    );
  };

  const handleJumpToSection = (sectionId: string) => {
    setActiveSectionId(sectionId);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleToggleLanguage = () => {
    if (isPlaying && activeSpokenId) {
      pauseNews();
      setActiveSpokenId(null);
    }
    setAppLang(isEn ? 'th' : 'en');
  };

  const handlePinkTikkySummary = () => {
    newsAnchorSpeechEngine.unlockMobileAudio();
    const summaryId = `summary-${activeTab}`;
    if (isPlaying && activeSpokenId === summaryId) {
      pauseNews();
      setActiveSpokenId(null);
      return;
    }
    const script = getPinkTikkyCharterSummaryScript(activeTab, locale);
    setActiveSpokenId(summaryId);
    speakCompanionReply(script, locale, isEn ? 'en-US' : 'th-TH');
  };

  const handleSpeakSection = (section: LegalSectionItem) => {
    newsAnchorSpeechEngine.unlockMobileAudio();
    if (isPlaying && activeSpokenId === section.id) {
      pauseNews();
      setActiveSpokenId(null);
      return;
    }
    setActiveSpokenId(section.id);
    const title = isEn ? section.title.en : section.title.th;
    const summary = isEn ? section.plainSummary.en : section.plainSummary.th;
    const clauses = isEn ? section.clauses.en : section.clauses.th;
    const fullDetailedScript = isEn
      ? [
          `Section ${section.number}: ${title}.`,
          `Plain-language summary: ${summary}`,
          ...clauses.map((c, idx) => `Clause ${idx + 1}: ${c}`),
          `That completes Section ${section.number}.`,
        ].join('\n')
      : [
          `หมวดที่ ${section.number} เรื่อง ${title} ค่ะ`,
          `สรุปเข้าใจง่ายนะคะ ${summary}`,
          ...clauses.map((c, idx) => `รายละเอียดข้อที่ ${idx + 1} ค่ะ ${c}`),
          `จบเนื้อหาหมวดที่ ${section.number} ครบถ้วนแล้วนะคะ`,
        ].join('\n');
    speakCompanionReply(fullDetailedScript, locale, isEn ? 'en-US' : 'th-TH');
  };

  const handleAcceptCharter = async () => {
    if (isSavingConsent) return;
    newsAnchorSpeechEngine.unlockMobileAudio();
    setIsSavingConsent(true);
    try {
      const saved = await recordLegalConsentWithAuditTrail(
        user.displayName,
        appLang,
        'accepted'
      );
      setConsentRecord(saved);
      setCheckedPrivacy(true);
      setCheckedTerms(true);
      markLegalConsentAccepted();
      onConsentUpdated?.(saved);

      setConsentNotice(
        isEn
          ? `Safe-space acknowledgment recorded on ${formatReadableTimestamp(saved.acceptedAtIso, true)}`
          : `บันทึกการรับทราบและเข้าร่วมพื้นที่ปลอดภัยพร้อมรหัสตรวจสอบเรียบร้อยเมื่อ ${formatReadableTimestamp(saved.acceptedAtIso, false)}`
      );
      pauseNews();
      setActiveSpokenId(null);
      onBackToHome();
    } finally {
      setIsSavingConsent(false);
    }
  };

  const handleWithdrawConsent = async () => {
    if (isSavingConsent) return;
    newsAnchorSpeechEngine.unlockMobileAudio();
    setIsSavingConsent(true);
    try {
      const withdrawn = await recordLegalConsentWithAuditTrail(
        user.displayName,
        appLang,
        'withdrawn'
      );
      setConsentRecord(withdrawn);
      setCheckedPrivacy(false);
      setCheckedTerms(false);
      clearLegalConsentAccepted();
      onConsentUpdated?.(withdrawn);

      const withdrawMsg = isEn
        ? `Your consent withdrawal has been recorded on ${formatReadableTimestamp(withdrawn.acceptedAtIso, true)}. You may review and re-confirm anytime.`
        : `บันทึกการถอนความยินยอมเรียบร้อยเมื่อ ${formatReadableTimestamp(withdrawn.acceptedAtIso, false)} คุณสามารถกลับมาทบทวนและยืนยันใหม่ได้ทุกเมื่อ`;
      setConsentNotice(withdrawMsg);
      setActiveSpokenId('consent-withdrawn');
      speakCompanionReply(
        isEn
          ? 'Your consent withdrawal has been respectfully recorded with a verified timestamp. You remain in complete control of your data.'
          : 'Pink Tikky บันทึกการถอนความยินยอมพร้อมประทับเวลาให้เรียบร้อยแล้วค่ะ คุณสามารถควบคุมสิทธิข้อมูลของตัวเองได้ทุกเมื่อนะคะ',
        locale,
        isEn ? 'en-US' : 'th-TH'
      );
    } finally {
      setIsSavingConsent(false);
    }
  };

  const handleCopyReceipt = async () => {
    if (!consentRecord) return;
    const receiptText = buildConsentCertificateText(consentRecord);
    try {
      await navigator.clipboard.writeText(receiptText);
      setCopiedReceipt(true);
      window.setTimeout(() => setCopiedReceipt(false), 2400);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleDownloadCertificate = () => {
    if (!consentRecord) return;
    const text = buildConsentCertificateText(consentRecord);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${consentRecord.receiptId}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePrintCharter = () => {
    if (typeof window !== 'undefined' && typeof window.print === 'function') {
      window.print();
    }
  };

  const textScaleOptions: Array<{ id: TextScaleLevel; label: string; aria: string }> = [
    { id: 'normal', label: 'A-', aria: isEn ? 'Normal text size' : 'ตัวอักษรปกติ' },
    { id: 'large', label: 'A', aria: isEn ? 'Large text size' : 'ตัวอักษรใหญ่' },
    { id: 'xlarge', label: 'A+', aria: isEn ? 'Extra large text size' : 'ตัวอักษรใหญ่พิเศษ' },
  ];

  const isSummaryPlaying = isPlaying && activeSpokenId === `summary-${activeTab}`;
  const isCurrentVersionAccepted = isConsentCurrent(consentRecord);
  const isOutdatedVersionConsent =
    consentRecord !== null &&
    consentRecord.action === 'accepted' &&
    consentRecord.charterVersion !== LEGAL_CHARTER_VERSION;
  const isWithdrawnConsent = consentRecord !== null && consentRecord.action === 'withdrawn';
  const canConfirmConsent = checkedPrivacy && checkedTerms && !isSavingConsent;

  return (
    <div className="min-h-[100dvh] bg-[#FFFDFB] text-[#172C24] flex flex-col">
      {/* Subtle Top Reading Progress Hairline */}
      <div className="fixed top-0 left-0 right-0 h-[3px] bg-[#F3EAE0] z-50 pointer-events-none print:hidden">
        <div
          className="h-full bg-gradient-to-r from-[#0E4D34] via-[#D4AF37] to-[#D97A9E] transition-all duration-150"
          style={{ width: `${readingProgress}%` }}
        />
      </div>

      {/* Clean 3-Zone Institutional Top Bar */}
      <header className="sticky top-0 z-40 pt-safe bg-[#FFFDFB]/95 backdrop-blur-md border-b border-[#E8DCC7] print:hidden">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single-line Brand & Return */}
          <button
            type="button"
            onClick={onBackToHome}
            className="min-h-[42px] inline-flex items-center gap-2.5 text-[#0E4D34] hover:text-[#145F42] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4.5 h-4.5 text-[#B98D26]" aria-hidden="true" />
            <span className="w-7 h-7 rounded-lg bg-[#0E4D34] border border-[#D4AF37]/70 flex items-center justify-center p-0.5 shrink-0">
              <UniSocietyLogoMark className="w-full h-full" />
            </span>
            <span className="font-[var(--font-display)] text-base sm:text-lg font-bold tracking-wide">
              UniSociety
            </span>
          </button>

          {/* Zone 2: Clean Single-Line Navigation Links */}
          <nav
            aria-label={isEn ? 'Charter sections' : 'หมวดเอกสารทางกฎหมาย'}
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#3C5148]"
          >
            <button
              type="button"
              onClick={() => handleSwitchTab('privacy')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'privacy'
                  ? 'border-[#0E4D34] text-[#0E4D34] font-semibold'
                  : 'border-transparent hover:text-[#0E4D34]'
              }`}
            >
              {isEn ? 'Privacy Policy (8)' : 'นโยบายความเป็นส่วนตัว (8)'}
            </button>
            <button
              type="button"
              onClick={() => handleSwitchTab('terms')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'terms'
                  ? 'border-[#0E4D34] text-[#0E4D34] font-semibold'
                  : 'border-transparent hover:text-[#0E4D34]'
              }`}
            >
              {isEn ? 'Terms of Service (10)' : 'ข้อกำหนดการให้บริการ (10)'}
            </button>
            <button
              type="button"
              onClick={() =>
                consentSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
              }
              className="py-1.5 border-b-2 border-transparent hover:text-[#0E4D34] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isEn ? 'Join Safe Space' : 'เข้าร่วมพื้นที่ปลอดภัย'}
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action — Pink Tikky Voice Summary */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handlePinkTikkySummary}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isSummaryPlaying
                  ? 'bg-[#9D174D] hover:bg-[#831843] text-white'
                  : 'bg-[#0E4D34] hover:bg-[#145F42] text-[#FFFDFB]'
              }`}
            >
              {isSummaryPlaying ? (
                <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#F3D88B]" aria-hidden="true" />
              )}
              <span>
                {isSummaryPlaying
                  ? isEn
                    ? 'Stop Summary'
                    : 'หยุดเสียงสรุป'
                  : isEn
                    ? 'Pink Tikky Summary'
                    : 'ให้ Pink Tikky สรุปเสียง'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Institutional Reading Canvas */}
      <main className="flex-1 w-full max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-12 pb-28">
        {/* Institutional Hero Masthead */}
        <section className="pb-8 sm:pb-10 border-b border-[#E8DCC7]">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-[13px] font-medium text-[#7A6128]">
            <span>{isEn ? 'Legal & Trust Charter' : 'กฎบัตรทางกฎหมายและความเชื่อมั่น'}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums font-semibold text-[#0E4D34]">
              {isEn ? LEGAL_EDITION_LABEL.en : LEGAL_EDITION_LABEL.th}
            </span>
            <span aria-hidden="true">·</span>
            <span>{isEn ? '~5 min read' : 'อ่านประมาณ 5 นาที'}</span>
          </div>

          <h1 className="mt-3 font-[var(--font-editorial)] text-3xl sm:text-4xl lg:text-[46px] font-bold tracking-tight text-[#0E4D34] leading-[1.18] max-w-4xl text-balance">
            {isEn
              ? 'UniSociety Legal & Trust Charter'
              : 'กฎบัตรทางกฎหมายและความเชื่อมั่น UniSociety'}
          </h1>

          <p className="mt-4 text-base sm:text-lg text-[#354B42] leading-relaxed max-w-3xl">
            {isEn
              ? 'Our shared safe-space promise built on Zero-Raw-KYC-PII privacy, Zero-Custody transparency, Crypto-Agile security, and warm human-first care — paired with a friendly Plain-Language Summary at the top of every section so everyone, including elders, persons with disabilities, and global partners, feels welcome and protected.'
              : 'คำมั่นสัญญาแห่งการดูแลและพื้นที่ปลอดภัยร่วมกัน วางรากฐานบนหลักการ Zero-Raw-KYC-PII, ตัวกลาง Zero-Custody, ความปลอดภัยแบบ Crypto-Agile และการคุ้มครองอย่างอบอุ่นสำหรับทุกคน พร้อมแถบสรุปภาษาเรียบง่ายด้านบนสุดของทุกหมวด เพื่อให้คนทั่วไป ผู้สูงวัย ผู้พิการ และพาร์ทเนอร์ระดับโลกเข้าใจได้ทันทีอย่างสบายใจ'}
          </p>

          <p className="mt-3 text-xs sm:text-sm font-medium text-[#7E632A]">
            {LEGAL_COPYRIGHT_LINE}
          </p>

          {/* Pre-Launch & Beta Transparency & Developer Flexibility Notice */}
          <div className="mt-5 rounded-xl bg-[#FBF8F2] border border-[#E6D6B8] px-4 py-3.5 sm:px-5 sm:py-4 space-y-2">
            <p className="text-xs sm:text-[13px] font-bold text-[#0E4D34]">
              {isEn
                ? 'Pre-Launch & Beta Transparency Status'
                : 'สถานะการบังคับใช้และความโปร่งใสในช่วงทดสอบระบบ (Pre-Launch & Beta Readiness)'}
            </p>
            <p className="text-xs sm:text-sm text-[#243B32] leading-relaxed">
              {isEn ? LEGAL_EFFECTIVE_DATE.en : LEGAL_EFFECTIVE_DATE.th}
            </p>
            <p className="text-xs text-[#4C6057] leading-relaxed pt-2 border-t border-[#ECE1CC]">
              {isEn ? LEGAL_BETA_FLEXIBILITY_NOTE.en : LEGAL_BETA_FLEXIBILITY_NOTE.th}
            </p>
          </div>

          {/* 4-Pillar Trust Architecture At-a-Glance Strip (Institutional Hairline Grid) */}
          <div className="mt-6 pt-5 border-t border-[#EFE5D5] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {TRUST_ARCHITECTURE_PILLARS.map((pillar) => (
              <div
                key={pillar.code}
                className="rounded-xl bg-[#FBF8F3] border border-[#EAE0CE] px-4 py-3.5"
              >
                <p className="text-[11px] font-bold text-[#8A6D2E] tabular-nums">
                  {pillar.code} · {isEn ? pillar.title.en : pillar.title.th}
                </p>
                <p className="mt-1 text-xs text-[#344A41] leading-relaxed">
                  {isEn ? pillar.detail.en : pillar.detail.th}
                </p>
              </div>
            ))}
          </div>

          {/* Operational Accessibility & Reading Utility Ribbon */}
          <div className="mt-6 pt-5 border-t border-[#EFE5D5] flex flex-wrap items-center justify-between gap-3 print:hidden">
            {/* Font Zoom, Inclusive Mode, Language & Print */}
            <div className="flex flex-wrap items-center gap-2">
              <div
                className="inline-flex items-center p-1 rounded-xl bg-[#FBF7F0] border border-[#E6D8C0]"
                role="group"
                aria-label={isEn ? 'Adjust text size' : 'ปรับขนาดตัวอักษร'}
              >
                {textScaleOptions.map((opt) => {
                  const active = textScale === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setTextScale(opt.id);
                        announce(opt.aria);
                      }}
                      aria-label={opt.aria}
                      aria-pressed={active}
                      className={`min-w-[40px] min-h-[38px] px-3 rounded-lg text-xs sm:text-sm font-bold transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#0E4D34] text-white'
                          : 'text-[#3B5248] hover:text-[#0E4D34]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={toggleDisabilityMode}
                aria-pressed={disabilityMode}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                  disabilityMode
                    ? 'bg-[#0E4D34] border-[#0E4D34] text-white'
                    : 'bg-white border-[#E6D8C0] text-[#0E4D34] hover:border-[#B98D26]'
                }`}
              >
                <Accessibility className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {isEn
                    ? disabilityMode
                      ? 'Senior & Assist: ON'
                      : 'Senior & Assist'
                    : disabilityMode
                      ? 'โหมดผู้สูงวัย/ผู้พิการ: เปิด'
                      : 'โหมดผู้สูงวัย/ผู้พิการ'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleToggleLanguage}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E6D8C0] bg-white hover:border-[#B98D26] text-xs sm:text-sm font-semibold text-[#0E4D34] inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Globe className="w-4 h-4 text-[#B98D26] shrink-0" aria-hidden="true" />
                <span>{isEn ? 'ภาษาไทย (TH)' : 'English (EN)'}</span>
              </button>

              <button
                type="button"
                onClick={handlePrintCharter}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E6D8C0] bg-white hover:border-[#B98D26] text-xs sm:text-sm font-semibold text-[#0E4D34] inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Printer className="w-4 h-4 text-[#B98D26] shrink-0" aria-hidden="true" />
                <span>{isEn ? 'Print / PDF' : 'พิมพ์ / PDF'}</span>
              </button>
            </div>

            {/* Instant Cross-Tab Keyword Search */}
            <div className="relative w-full sm:w-[270px]">
              <Search
                className="w-4 h-4 text-[#8C7032] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isEn ? 'Search Zero-PII, Proof-of-Aid...' : 'ค้นหา Zero-PII, OUSD, Proof-of-Aid...'
                }
                aria-label={isEn ? 'Search legal charter clauses' : 'ค้นหาหมวดข้อกำหนด'}
                className="w-full min-h-[44px] pl-10 pr-9 py-2 rounded-xl bg-white border border-[#E6D8C0] text-sm text-[#172C24] placeholder:text-[#7E8E87] focus:border-[#0E4D34] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={isEn ? 'Clear search' : 'ล้างคำค้นหา'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg hover:bg-[#F5EFE6] flex items-center justify-center text-[#5C6E66] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Pink Tikky Animated Legal Secretary Voice Assistant Bar (Soft Pastel Pink + Gold Hairline) */}
        <section
          aria-label={isEn ? 'Pink Tikky Voice Legal Guide' : 'เลขาแอนิเมชัน Pink Tikky สรุปข้อกำหนดด้วยเสียง'}
          className="mt-7 rounded-2xl bg-[#FFF6F9] border border-[#EFCBD8] p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 print:hidden"
        >
          <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white border border-[#F0CFD9] flex items-center justify-center shrink-0 overflow-hidden">
              <PinkTikkyRiggedCharacter
                mode={isPlaying ? 'talking' : 'wave-laugh'}
                viseme={activeViseme}
                variant="bust"
                className="w-16 h-16 sm:w-20 sm:h-20"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#9D174D]">
                {isEn
                  ? 'Pink Tikky · Inclusive AI Companion & Voice Guide (Progressive Beta Rollout)'
                  : 'พิ้งค์ทิกกี้ (Pink Tikky) · ผู้ช่วยอัจฉริยะสรุปข้อกำหนดด้วยเสียง (ทยอยเปิดทดสอบฟีเจอร์)'}
              </p>
              <h2 className="mt-0.5 text-base sm:text-lg font-bold text-[#0E4D34] leading-snug">
                {isEn
                  ? 'Prefer listening comfortably instead of reading long text?'
                  : 'อยากฟังสรุปคำมั่นสัญญาแบบเข้าใจง่ายและสบายตากันไหมคะ?'}
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[#495B53] leading-relaxed">
                {isEn
                  ? 'Our Pink Tikky AI assistant and voice-command tools are progressively rolling out for testing to make accessing information easier for everyone. Tap once to hear a warm summary — or tap Listen on any section below.'
                  : 'ฟีเจอร์ผู้ช่วยอัจฉริยะพิ้งค์ทิกกี้และระบบสั่งการด้วยเสียงกำลังทยอยเปิดทดสอบและพัฒนาอย่างต่อเนื่อง เพื่อให้ทุกคนเข้าถึงข้อมูลได้ง่ายและสบายใจยิ่งขึ้น กดครั้งเดียวเพื่อฟังสรุปสำคัญ หรือกดปุ่ม "ฟังข้อนี้" ในแต่ละหมวดได้เลยค่ะ'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 w-full sm:w-auto shrink-0">
            <button
              type="button"
              onClick={handlePinkTikkySummary}
              className={`flex-1 sm:flex-initial min-h-[46px] px-5 py-2.5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                isSummaryPlaying
                  ? 'bg-[#9D174D] hover:bg-[#831843] text-white'
                  : 'bg-[#0E4D34] hover:bg-[#145F42] text-white'
              }`}
            >
              {isSummaryPlaying ? (
                <Square className="w-4 h-4 fill-current" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4.5 h-4.5 text-[#F3D88B]" aria-hidden="true" />
              )}
              <span>
                {isSummaryPlaying
                  ? isEn
                    ? 'Stop Voice Summary'
                    : 'หยุดเสียงสรุป'
                  : activeTab === 'privacy'
                    ? isEn
                      ? 'Listen to Privacy Summary'
                      : 'สรุปนโยบายความเป็นส่วนตัวด้วยเสียง'
                    : isEn
                      ? 'Listen to Terms Summary'
                      : 'สรุปข้อกำหนดการให้บริการด้วยเสียง'}
              </span>
            </button>
          </div>
        </section>

        {/* Primary 2-Tab Document Switcher */}
        <div
          role="tablist"
          aria-label={isEn ? 'Legal Charter Documents' : 'เอกสารทางกฎหมายหลัก'}
          className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-3 p-1.5 rounded-2xl bg-[#F9F4EB] border border-[#E7DAC2] print:hidden"
        >
          <button
            type="button"
            role="tab"
            id="tab-privacy"
            aria-selected={activeTab === 'privacy'}
            aria-controls="panel-charter"
            onClick={() => handleSwitchTab('privacy', Boolean(searchQuery))}
            className={`min-h-[58px] px-5 py-3.5 rounded-xl text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${
              activeTab === 'privacy'
                ? 'bg-[#0E4D34] text-white shadow-sm'
                : 'bg-transparent text-[#244034] hover:bg-white/80'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <ShieldCheck
                className={`w-5 h-5 shrink-0 ${
                  activeTab === 'privacy' ? 'text-[#F3D88B]' : 'text-[#0E4D34]'
                }`}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-sm sm:text-base font-bold leading-tight truncate">
                  {isEn ? 'Privacy Policy' : 'แท็บที่ 1: นโยบายความเป็นส่วนตัว'}
                </p>
                <p
                  className={`text-xs mt-0.5 truncate ${
                    activeTab === 'privacy' ? 'text-[#DCEBE3]' : 'text-[#5D7168]'
                  }`}
                >
                  {isEn
                    ? '8 Sections · Zero-Raw-KYC-PII, Ethical AI, COPPA/GDPR-K & 72h Notice'
                    : '8 หมวด · Zero-Raw-KYC-PII, จริยธรรม AI, คุ้มครองเด็ก และความปลอดภัยยุคควอนตัม'}
                </p>
              </div>
            </div>
            <span
              className={`text-xs font-bold tabular-nums shrink-0 ${
                activeTab === 'privacy' ? 'text-[#F3D88B]' : 'text-[#7D6124]'
              }`}
            >
              {searchQuery ? `${privacyMatches.length}/8` : '01–08'}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            id="tab-terms"
            aria-selected={activeTab === 'terms'}
            aria-controls="panel-charter"
            onClick={() => handleSwitchTab('terms', Boolean(searchQuery))}
            className={`min-h-[58px] px-5 py-3.5 rounded-xl text-left flex items-center justify-between gap-3 transition-all cursor-pointer ${
              activeTab === 'terms'
                ? 'bg-[#0E4D34] text-white shadow-sm'
                : 'bg-transparent text-[#244034] hover:bg-white/80'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <Scale
                className={`w-5 h-5 shrink-0 ${
                  activeTab === 'terms' ? 'text-[#F3D88B]' : 'text-[#0E4D34]'
                }`}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-sm sm:text-base font-bold leading-tight truncate">
                  {isEn ? 'Terms of Service' : 'แท็บที่ 2: ข้อกำหนดการให้บริการ'}
                </p>
                <p
                  className={`text-xs mt-0.5 truncate ${
                    activeTab === 'terms' ? 'text-[#DCEBE3]' : 'text-[#5D7168]'
                  }`}
                >
                  {isEn
                    ? '10 Sections · Zero-Custody, Uni-IP Vault, Proof-of-Aid & Indemnification'
                    : '10 หมวด · Zero-Custody, Uni-IP Vault, Proof-of-Aid และ OUSD/RWA'}
                </p>
              </div>
            </div>
            <span
              className={`text-xs font-bold tabular-nums shrink-0 ${
                activeTab === 'terms' ? 'text-[#F3D88B]' : 'text-[#7D6124]'
              }`}
            >
              {searchQuery ? `${termsMatches.length}/10` : '01–10'}
            </span>
          </button>
        </div>

        {/* Mobile Quick Chapter Jump Strip */}
        <div className="lg:hidden mt-4 flex items-center gap-2 overflow-x-auto touch-scroll-x pb-1 print:hidden">
          {rawSections.map((sec) => {
            const isCurrent = activeSectionId === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => handleJumpToSection(sec.id)}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isCurrent
                    ? 'bg-[#0E4D34] border-[#0E4D34] text-white'
                    : 'bg-white border-[#E6D8C0] text-[#2C473C]'
                }`}
              >
                <span className="tabular-nums mr-1">{sec.number}.</span>
                <span>{(isEn ? sec.title.en : sec.title.th).slice(0, 22)}…</span>
              </button>
            );
          })}
        </div>

        {/* Two-Column Asymmetric Institutional Reading Layout (70% Clauses / 30% Sticky Index) */}
        <div
          id="panel-charter"
          role="tabpanel"
          aria-labelledby={activeTab === 'privacy' ? 'tab-privacy' : 'tab-terms'}
          className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start"
        >
          {/* Main Legal Clauses Column */}
          <div className="lg:col-span-8 space-y-8">
            {filteredSections.length === 0 ? (
              <div className="rounded-2xl border border-[#E7DAC2] bg-[#FBF8F3] p-8 text-center">
                <FileText className="w-8 h-8 text-[#B98D26] mx-auto" aria-hidden="true" />
                <p className="mt-3 text-base font-bold text-[#0E4D34]">
                  {isEn
                    ? 'No matching clauses in this tab'
                    : 'ไม่พบหมวดข้อกำหนดที่ตรงกับคำค้นหาในแท็บนี้'}
                </p>
                <p className="mt-1 text-sm text-[#4F635B]">
                  {otherTabMatchesCount > 0
                    ? activeTab === 'privacy'
                      ? isEn
                        ? `Found ${otherTabMatchesCount} matching section(s) in Terms of Service.`
                        : `พบ ${otherTabMatchesCount} หมวดที่ตรงกันใน "แท็บที่ 2: ข้อกำหนดการให้บริการ"`
                      : isEn
                        ? `Found ${otherTabMatchesCount} matching section(s) in Privacy Policy.`
                        : `พบ ${otherTabMatchesCount} หมวดที่ตรงกันใน "แท็บที่ 1: นโยบายความเป็นส่วนตัว"`
                    : isEn
                      ? 'Try clearing your search or using another keyword.'
                      : 'ลองล้างคำค้นหา หรือใช้คำสำคัญอื่น เช่น Zero-PII, OUSD หรือ Proof-of-Aid'}
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                  {otherTabMatchesCount > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        handleSwitchTab(activeTab === 'privacy' ? 'terms' : 'privacy', true)
                      }
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0E4D34] hover:bg-[#145F42] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <span>
                        {activeTab === 'privacy'
                          ? isEn
                            ? `View ${otherTabMatchesCount} match(es) in Terms`
                            : `เปิดดู ${otherTabMatchesCount} หมวดในข้อกำหนดการให้บริการ`
                          : isEn
                            ? `View ${otherTabMatchesCount} match(es) in Privacy`
                            : `เปิดดู ${otherTabMatchesCount} หมวดในนโยบายความเป็นส่วนตัว`}
                      </span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="min-h-[42px] px-4 py-2 rounded-xl border border-[#D8C7A8] bg-white text-[#0E4D34] text-sm font-semibold cursor-pointer"
                  >
                    {isEn ? 'Show all sections' : 'แสดงทุกหมวด'}
                  </button>
                </div>
              </div>
            ) : (
              filteredSections.map((section) => {
                const isReadingThis = isPlaying && activeSpokenId === section.id;
                const title = isEn ? section.title.en : section.title.th;
                const plainSummary = isEn ? section.plainSummary.en : section.plainSummary.th;
                const clauses = isEn ? section.clauses.en : section.clauses.th;
                const highlights = isEn ? section.keyHighlights.en : section.keyHighlights.th;

                return (
                  <article
                    key={section.id}
                    id={section.id}
                    className="scroll-mt-24 rounded-2xl bg-white border border-[#E7DAC2] p-5 sm:p-7"
                  >
                    {/* Section Header Row */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-[#F1E8D9]">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-[#8A6D2E]">
                          <span className="tabular-nums">
                            {activeTab === 'privacy'
                              ? isEn
                                ? `Privacy Section ${section.number}`
                                : `นโยบายความเป็นส่วนตัว หมวดที่ ${section.number}`
                              : isEn
                                ? `Terms Section ${section.number}`
                                : `ข้อกำหนดการให้บริการ หมวดที่ ${section.number}`}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{section.frameworkRef}</span>
                        </div>
                        <h3 className="mt-1.5 font-[var(--font-editorial)] text-xl sm:text-2xl font-bold text-[#0E4D34] leading-snug text-balance">
                          {section.number}. {title}
                        </h3>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSpeakSection(section)}
                        aria-label={
                          isReadingThis
                            ? isEn
                              ? `Stop reading section ${section.number}`
                              : `หยุดอ่านหมวดที่ ${section.number}`
                            : isEn
                              ? `Listen to section ${section.number}`
                              : `ฟังเสียงอ่านหมวดที่ ${section.number}`
                        }
                        className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer print:hidden ${
                          isReadingThis
                            ? 'bg-[#9D174D] border-[#9D174D] text-white'
                            : 'bg-[#FFF7FA] border-[#ECCAD8] text-[#831843] hover:border-[#9D174D]'
                        }`}
                      >
                        {isReadingThis ? (
                          <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                        ) : (
                          <Volume2 className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>
                          {isReadingThis
                            ? isEn
                              ? 'Stop'
                              : 'หยุดฟัง'
                            : isEn
                              ? 'Listen'
                              : 'ฟังข้อนี้'}
                        </span>
                      </button>
                    </div>

                    {/* Plain-Language Summary Bar (Top of EVERY section — clean hairline) */}
                    <div className="mt-5 rounded-xl bg-[#FFF6F9] border border-[#EFCBD8] px-4 py-3.5 sm:px-5 sm:py-4">
                      <p className="text-xs font-bold text-[#9D174D]">
                        {isEn
                          ? 'Plain-Language Summary — Easy to Understand'
                          : 'สรุปภาษาเรียบง่าย (Plain-Language Summary)'}
                      </p>
                      <p className="mt-1.5 text-sm sm:text-[15.5px] font-medium text-[#2A2024] leading-relaxed">
                        {plainSummary}
                      </p>
                    </div>

                    {/* Full Formal Legal Clauses */}
                    <div className="mt-5 space-y-3.5 text-sm sm:text-[15.5px] text-[#22352E] leading-[1.8] max-w-prose">
                      {clauses.map((paragraph, idx) => (
                        <p key={idx}>{paragraph}</p>
                      ))}
                    </div>

                    {/* Structured Key Safeguards Footer within Article */}
                    <div className="mt-5 pt-4 border-t border-[#F2EAE0]">
                      <p className="text-xs font-bold text-[#7A6128] mb-2">
                        {isEn ? 'Key Guarantees in This Section' : 'สาระสำคัญและหลักประกันในหมวดนี้'}
                      </p>
                      <ul className="space-y-1.5">
                        {highlights.map((item, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2.5 text-xs sm:text-sm text-[#1E3B2E] leading-relaxed"
                          >
                            <Check
                              className="w-4 h-4 text-[#0E4D34] shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </article>
                );
              })
            )}

            {/* Guided Next-Tab Transition (Calm, anxiety-free reading flow) */}
            {activeTab === 'privacy' && !searchQuery && (
              <div className="rounded-2xl bg-[#F8FBF9] border border-[#D4E4DC] p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 print:hidden">
                <div>
                  <p className="text-xs font-bold text-[#0E4D34]">
                    {isEn ? 'Completed Part 1 of 2' : 'อ่านครบส่วนที่ 1 จาก 2 ส่วนแล้ว'}
                  </p>
                  <p className="mt-0.5 text-sm text-[#354E44]">
                    {isEn
                      ? 'Continue to Terms of Service (10 Sections) before confirming your acceptance.'
                      : 'อ่านต่อแท็บที่ 2: ข้อกำหนดการให้บริการ (10 หมวด) เพื่อดูรายละเอียด Zero-Custody, Uni-IP Vault และ Proof-of-Aid'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    handleSwitchTab('terms');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0E4D34] hover:bg-[#145F42] text-white text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{isEn ? 'Read Terms of Service (10)' : 'อ่านข้อกำหนดการให้บริการ (10 หมวด)'}</span>
                  <ArrowRight className="w-4 h-4 text-[#F3D88B]" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* Institutional Governance, DPO & Response SLA Desk */}
            <section
              aria-label={isEn ? 'Governance and Response Standards' : 'มาตรฐานธรรมาภิบาลและระยะเวลาตอบสนอง'}
              className="rounded-2xl bg-white border border-[#E7DAC2] p-5 sm:p-7"
            >
              <p className="text-xs font-bold text-[#8A6D2E]">
                {isEn
                  ? 'Institutional Governance · DPO & Trust Desk SLAs'
                  : 'มาตรฐานธรรมาภิบาล ศูนย์ DPO และระยะเวลาตอบสนองสากล'}
              </p>
              <h2 className="mt-1 font-[var(--font-editorial)] text-lg sm:text-xl font-bold text-[#0E4D34]">
                {isEn
                  ? 'Committed Response Timelines & Legal Interpretation'
                  : 'คำมั่นระยะเวลาดำเนินการและหลักการตีความเอกสาร'}
              </h2>

              <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {GOVERNANCE_RESPONSE_SLAS.map((sla, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl bg-[#FBF8F3] border border-[#EAE0CE] p-4"
                  >
                    <p className="text-base font-bold text-[#0E4D34] tabular-nums">
                      {isEn ? sla.metric.en : sla.metric.th}
                    </p>
                    <p className="mt-1 text-xs font-bold text-[#7A6128]">
                      {isEn ? sla.label.en : sla.label.th}
                    </p>
                    <p className="mt-1.5 text-xs text-[#3C5148] leading-relaxed">
                      {isEn ? sla.detail.en : sla.detail.th}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-4 pt-4 border-t border-[#F1E8D9] space-y-2.5 text-xs sm:text-[13px] text-[#4A5E56] leading-relaxed">
                <p className="text-[#1F3A30] font-medium">
                  {isEn
                    ? 'Contacting Our DPO & Trust Desk: Users, families, and partners may reach our Data Protection Officer (DPO) and Trust Desk anytime via the in-app Trust Desk menu or through the official contact channels published on UniSociety’s main website.'
                    : 'ช่องทางติดต่อเจ้าหน้าที่คุ้มครองข้อมูลส่วนบุคคล (DPO) และศูนย์ดูแลความเชื่อมั่น: ผู้ใช้งาน ครอบครัว และพาร์ทเนอร์สามารถติดต่อสอบถาม แจ้งเหตุ หรือใช้สิทธิข้อมูลได้ตลอดเวลาผ่านเมนู "ศูนย์ความเชื่อมั่น (Trust Desk)" ภายในแอปพลิเคชัน หรือผ่านช่องทางติดต่ออย่างเป็นทางการที่ประกาศไว้บนหน้าเว็บไซต์หลักของ UniSociety'}
                </p>
                <p>
                  {isEn ? LEGAL_SUMMARY_PRECEDENCE_NOTE.en : LEGAL_SUMMARY_PRECEDENCE_NOTE.th}
                </p>
              </div>
            </section>

            {/* Friendly & Safe Opt-In Consent Charter Box with Cryptographic SHA-256 & Immutable Cloud Audit Trail */}
            <section
              ref={consentSectionRef}
              id="legal-consent-acceptance"
              aria-label={
                isEn
                  ? 'Acknowledge and Join the UniSociety Safe Space'
                  : 'รับทราบและเข้าร่วมพื้นที่ปลอดภัย UniSociety'
              }
              className="rounded-2xl bg-[#FBF8F2] border border-[#D9C395] p-6 sm:p-8"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#E8DAC0]">
                <div>
                  <p className="text-xs font-bold text-[#8A6D2E]">
                    {isEn
                      ? `Safe-Space Opt-In Record · ${LEGAL_EDITION_LABEL.en}`
                      : `บันทึกความยินยอมอย่างสมัครใจพร้อมรหัส SHA-256 · ${LEGAL_EDITION_LABEL.th}`}
                  </p>
                  <h2 className="mt-1 font-[var(--font-editorial)] text-xl sm:text-2xl font-bold text-[#0E4D34]">
                    {isEn
                      ? 'Acknowledge & Join the UniSociety Safe Space'
                      : 'ร่วมรับทราบและเข้าร่วมพื้นที่ปลอดภัย UniSociety'}
                  </h2>
                </div>

                {isCurrentVersionAccepted && (
                  <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#0E4D34]">
                    <CheckCircle2 className="w-4.5 h-4.5 text-[#145F42]" aria-hidden="true" />
                    <span>
                      {isEn
                        ? `Joined Safe Space · v${LEGAL_CHARTER_VERSION}`
                        : `รับทราบฉบับที่ ${LEGAL_CHARTER_VERSION} แล้ว`}
                    </span>
                  </div>
                )}
              </div>

              {/* Calm Version-Update or Withdrawal Status Banner */}
              {isOutdatedVersionConsent && consentRecord && (
                <div className="mt-4 rounded-xl bg-[#FFF8EB] border border-[#E5C98D] px-4 py-3 text-xs sm:text-sm text-[#5A4314] leading-relaxed">
                  {isEn
                    ? `You previously acknowledged Charter v${consentRecord.charterVersion}. Edition v${LEGAL_CHARTER_VERSION} (Pre-Launch & Beta Readiness) adds warmer clarity, flexible Beta safeguards, 72h Breach Notice, Uni-IP Vault Notice-and-Takedown, and SHA-256 verification. Please review and check both boxes below whenever you are ready.`
                    : `ท่านเคยรับทราบกฎบัตรฉบับที่ ${consentRecord.charterVersion} ไว้แล้ว ฉบับที่ ${LEGAL_CHARTER_VERSION} (ฉบับเตรียมพร้อมสำหรับการทดสอบระบบ) ได้เพิ่มความโปร่งใสในช่วงทดสอบระบบ ความคุ้มครองสากล (แจ้งเหตุละเมิด 72 ชม., กลไก Uni-IP Vault, และรหัสตรวจสอบ SHA-256) เชิญทบทวนและติ๊กทั้ง 2 ช่องด้านล่างเมื่อพร้อมได้เลยค่ะ`}
                </div>
              )}

              {isWithdrawnConsent && consentRecord && (
                <div className="mt-4 rounded-xl bg-[#FFF6F9] border border-[#EFCBD8] px-4 py-3 text-xs sm:text-sm text-[#6E1D3F] leading-relaxed">
                  {isEn
                    ? `Consent was withdrawn on ${formatReadableTimestamp(consentRecord.acceptedAtIso, true)}. You remain in full control and may re-join anytime.`
                    : `ท่านได้บันทึกการถอนความยินยอมไว้เมื่อ ${formatReadableTimestamp(consentRecord.acceptedAtIso, false)} คุณควบคุมสิทธิของตัวเองได้เสมอและสามารถกลับมาเข้าร่วมใหม่ได้ทุกเมื่อ`}
                </div>
              )}

              <p className="mt-4 text-sm sm:text-[15px] text-[#30473E] leading-relaxed">
                {isEn
                  ? 'Your comfort and autonomy come first — nothing is ever pre-ticked. When you feel ready, checking both boxes below confirms that we share the same safe-space standards across the 8-section Privacy Policy and 10-section Terms of Service (Pre-Launch & Beta Edition), sealed with a SHA-256 receipt you can download or withdraw anytime.'
                  : 'ความสบายใจและสิทธิการตัดสินใจของคุณสำคัญที่สุด (ระบบไม่มีการติ๊กเลือกล่วงหน้า) เมื่อคุณพร้อม การติ๊กทั้ง 2 ช่องด้านล่างคือการร่วมรับทราบคำมั่นสัญญาแห่งพื้นที่ปลอดภัยทั้งนโยบายความเป็นส่วนตัว 8 หมวด และข้อกำหนดการให้บริการ 10 หมวด (ฉบับเตรียมพร้อมสำหรับการทดสอบระบบ) พร้อมออกใบรับรองรหัส SHA-256 ที่คุณดาวน์โหลดเก็บไว้หรือถอนความยินยอมได้ทุกเมื่อ'}
              </p>

              {/* Explicit Accessible Un-Pre-Ticked Consent Checkboxes */}
              <div className="mt-5 space-y-3">
                <label className="flex items-start gap-3 p-3.5 rounded-xl bg-white border border-[#E7DAC2] cursor-pointer hover:border-[#B98D26] transition-colors">
                  <input
                    type="checkbox"
                    checked={checkedPrivacy}
                    onChange={(e) => setCheckedPrivacy(e.target.checked)}
                    className="mt-0.5 w-5 h-5 accent-[#0E4D34] rounded shrink-0 cursor-pointer"
                  />
                  <span className="text-sm text-[#193228] leading-relaxed">
                    {isEn
                      ? `I have read and warmly acknowledge the Privacy Policy v${LEGAL_CHARTER_VERSION} (Sections 01–08 · Pre-Launch & Beta Edition), including Zero-Raw-KYC-PII privacy, ethical AI boundaries, Ethical Kids Zone, 72h breach notice, and my full data rights.`
                      : `ข้าพเจ้าได้รับทราบและเข้าใจ นโยบายความเป็นส่วนตัว ฉบับที่ ${LEGAL_CHARTER_VERSION} ครบทั้ง 8 หมวด (หลักการ Zero-Raw-KYC-PII, จริยธรรม AI, Ethical Kids Zone, การแจ้งเหตุละเมิด 72 ชม. และสิทธิการควบคุมข้อมูลของข้าพเจ้าอย่างเต็มที่)`}
                  </span>
                </label>

                <label className="flex items-start gap-3 p-3.5 rounded-xl bg-white border border-[#E7DAC2] cursor-pointer hover:border-[#B98D26] transition-colors">
                  <input
                    type="checkbox"
                    checked={checkedTerms}
                    onChange={(e) => setCheckedTerms(e.target.checked)}
                    className="mt-0.5 w-5 h-5 accent-[#0E4D34] rounded shrink-0 cursor-pointer"
                  />
                  <span className="text-sm text-[#193228] leading-relaxed">
                    {isEn
                      ? `I acknowledge the Terms of Service v${LEGAL_CHARTER_VERSION} (Sections 01–10 · Pre-Launch & Beta Edition) and join in caring for our shared safe space — including Beta transparency, Zero-Custody status, Uni-IP Vault, 4-Layer Anti-Counterfeit, White-Space & Animal Protection, Proof-of-Aid, OUSD/RWA disclosures, and Indemnification.`
                      : `ข้าพเจ้ารับทราบ ข้อกำหนดการให้บริการ ฉบับที่ ${LEGAL_CHARTER_VERSION} ครบทั้ง 10 หมวด และยินดีร่วมดูแลพื้นที่ปลอดภัยร่วมกัน (รวมถึงสถานะความโปร่งใสช่วงทดสอบระบบ, Zero-Custody, Uni-IP Vault, ตรวจสอบของแท้ 4 ชั้น, พื้นที่สีขาวพิทักษ์สัตว์, Proof-of-Aid, OUSD/RWA และการชดใช้ค่าเสียหาย)`}
                  </span>
                </label>
              </div>

              {/* Primary Acceptance Action Row */}
              <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 print:hidden">
                <button
                  type="button"
                  disabled={!canConfirmConsent}
                  onClick={() => void handleAcceptCharter()}
                  className={`min-h-[50px] px-6 py-3 rounded-xl text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                    canConfirmConsent
                      ? 'bg-[#0E4D34] hover:bg-[#145F42] text-white shadow-sm'
                      : 'bg-[#DDE4E0] text-[#6B7E76] cursor-not-allowed'
                  }`}
                >
                  <CheckCircle2 className="w-5 h-5 text-[#F3D88B] shrink-0" aria-hidden="true" />
                  <span>
                    {isSavingConsent
                      ? isEn
                        ? 'Recording Verified Timestamp...'
                        : 'กำลังบันทึกเวลาและรหัส SHA-256...'
                      : isCurrentVersionAccepted
                        ? isEn
                          ? 'Refresh Safe-Space Acknowledgment Timestamp'
                          : 'รับทราบและอัปเดตบันทึกเวลาพื้นที่ปลอดภัย UniSociety'
                        : isEn
                          ? 'Acknowledge & Join the UniSociety Safe Space'
                          : 'รับทราบและเข้าร่วมพื้นที่ปลอดภัย UniSociety'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handlePinkTikkySummary}
                  className="min-h-[50px] px-5 py-3 rounded-xl border border-[#ECCAD8] bg-[#FFF6F9] hover:border-[#9D174D] text-[#831843] text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Volume2 className="w-4.5 h-4.5 shrink-0" aria-hidden="true" />
                  <span>
                    {isEn ? 'Hear Pink Tikky Summary' : 'ฟัง Pink Tikky สรุปก่อนเข้าร่วม'}
                  </span>
                </button>
              </div>

              {consentNotice && (
                <p
                  role="status"
                  className="mt-4 text-sm font-semibold text-[#0E4D34] flex items-center gap-2"
                >
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{consentNotice}</span>
                </p>
              )}

              {/* Verified Cryptographic Timestamp Receipt Display */}
              {consentRecord && (
                <div className="mt-5 rounded-xl bg-white border border-[#D7E6DF] p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EDF3F0]">
                    <div>
                      <p className="text-xs font-bold text-[#0E4D34]">
                        {consentRecord.action === 'withdrawn'
                          ? isEn
                            ? 'Recorded Consent Withdrawal Receipt'
                            : 'หลักฐานบันทึกการถอนความยินยอม (Timestamped Withdrawal)'
                          : isEn
                            ? 'Verified Cryptographic Consent Receipt'
                            : 'หลักฐานบันทึกเวลาการยินยอมพร้อมแฮชตรวจสอบ (Verified Consent Receipt)'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#5B7067]">
                        {consentRecord.storageMode === 'cloud-firestore'
                          ? isEn
                            ? 'Stored in Immutable Cloud Audit Trail (Firestore Server Timestamp)'
                            : 'บันทึกในระบบตรวจสอบคลาวด์แบบแก้ไขไม่ได้ (Firestore Server Timestamp)'
                          : isEn
                            ? 'Stored on Local Device (Sign in with Google for immutable cloud sync)'
                            : 'บันทึกบนอุปกรณ์นี้ (เข้าสู่ระบบด้วย Google เพื่อซิงค์หลักฐานคลาวด์แบบแก้ไขไม่ได้)'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 print:hidden">
                      <button
                        type="button"
                        onClick={handleCopyReceipt}
                        className="min-h-[36px] px-3 py-1 rounded-lg border border-[#DCE5E0] hover:border-[#0E4D34] text-xs font-semibold text-[#0E4D34] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedReceipt ? (
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {copiedReceipt
                            ? isEn
                              ? 'Copied'
                              : 'คัดลอกแล้ว'
                            : isEn
                              ? 'Copy'
                              : 'คัดลอก'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={handleDownloadCertificate}
                        className="min-h-[36px] px-3 py-1 rounded-lg border border-[#DCE5E0] hover:border-[#0E4D34] text-xs font-semibold text-[#0E4D34] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isEn ? 'Download .TXT' : 'ดาวน์โหลดใบรับรอง'}</span>
                      </button>

                      {consentRecord.action === 'accepted' && (
                        <button
                          type="button"
                          disabled={isSavingConsent}
                          onClick={() => void handleWithdrawConsent()}
                          className="min-h-[36px] px-3 py-1 rounded-lg border border-[#EBCAD7] bg-[#FFF8FA] hover:border-[#9D174D] text-xs font-semibold text-[#831843] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{isEn ? 'Withdraw Consent' : 'ถอนความยินยอม'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <dl className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
                    <div>
                      <dt className="text-[#62756D]">{isEn ? 'Receipt ID' : 'รหัสอ้างอิง'}</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-[#0E4D34] tabular-nums">
                        {consentRecord.receiptId}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#62756D]">
                        {isEn ? 'Status & Edition' : 'สถานะและฉบับเอกสาร'}
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[#172C24]">
                        {consentRecord.action === 'accepted'
                          ? isEn
                            ? `Accepted · v${consentRecord.charterVersion}`
                            : `ยอมรับแล้ว · ฉบับที่ ${consentRecord.charterVersion}`
                          : isEn
                            ? `Withdrawn · v${consentRecord.charterVersion}`
                            : `ถอนความยินยอม · ฉบับที่ ${consentRecord.charterVersion}`}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#62756D]">
                        {isEn ? 'Local Timestamp' : 'วันและเวลาที่บันทึก'}
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[#172C24] tabular-nums">
                        {formatReadableTimestamp(consentRecord.acceptedAtIso, isEn)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#62756D]">ISO 8601 (UTC)</dt>
                      <dd className="mt-0.5 font-mono text-xs text-[#455B52] tabular-nums">
                        {consentRecord.acceptedAtIso}
                      </dd>
                    </div>
                    {(consentRecord.charterContentHash || charterHash) && (
                      <div className="sm:col-span-2">
                        <dt className="text-[#62756D]">
                          {isEn
                            ? 'SHA-256 Canonical Charter Fingerprint'
                            : 'รหัสลายนิ้วมือเอกสาร (SHA-256 Content Hash)'}
                        </dt>
                        <dd className="mt-0.5 font-mono text-[11px] text-[#3B5248] break-all">
                          {consentRecord.charterContentHash || charterHash}
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>
              )}
            </section>
          </div>

          {/* Right Sticky Institutional Chapter Index & Quick Status Column (Desktop) */}
          <aside className="hidden lg:block lg:col-span-4 sticky top-24 space-y-5 print:hidden">
            {/* Chapter Table of Contents */}
            <div className="rounded-2xl bg-white border border-[#E7DAC2] p-5">
              <div className="flex items-center justify-between pb-3 border-b border-[#F1E8D9]">
                <h2 className="text-sm font-bold text-[#0E4D34] flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#B98D26]" aria-hidden="true" />
                  <span>
                    {activeTab === 'privacy'
                      ? isEn
                        ? 'Privacy Policy Index (8)'
                        : 'สารบัญนโยบายความเป็นส่วนตัว (8)'
                      : isEn
                        ? 'Terms of Service Index (10)'
                        : 'สารบัญข้อกำหนดการให้บริการ (10)'}
                  </span>
                </h2>
                <span className="text-xs font-semibold text-[#7A6128] tabular-nums">
                  {readingProgress}%
                </span>
              </div>

              <nav aria-label={isEn ? 'Section index' : 'สารบัญหมวด'} className="mt-3 space-y-1">
                {rawSections.map((sec) => {
                  const isCurrent = activeSectionId === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => handleJumpToSection(sec.id)}
                      className={`w-full px-3 py-2 rounded-xl text-left text-xs leading-snug flex items-start gap-2.5 transition-colors cursor-pointer ${
                        isCurrent
                          ? 'bg-[#F3F8F5] text-[#0E4D34] font-bold'
                          : 'text-[#445950] hover:bg-[#FBF8F3] hover:text-[#0E4D34]'
                      }`}
                    >
                      <span
                        className={`tabular-nums shrink-0 font-bold ${
                          isCurrent ? 'text-[#B98D26]' : 'text-[#8C7A56]'
                        }`}
                      >
                        {sec.number}.
                      </span>
                      <span className="line-clamp-2">{isEn ? sec.title.en : sec.title.th}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Compact Consent Status & Core Charter Principles */}
            <div className="rounded-2xl bg-[#FBF8F2] border border-[#E7DAC2] p-5 space-y-3.5">
              <p className="text-xs font-bold text-[#8A6D2E]">
                {isEn ? 'Trust Status & Governance' : 'สถานะความยินยอมและหลักธรรมาภิบาล'}
              </p>

              {isCurrentVersionAccepted && consentRecord ? (
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[#0E4D34] flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#145F42]" aria-hidden="true" />
                    <span>
                      {isEn
                        ? `Charter v${LEGAL_CHARTER_VERSION} Accepted`
                        : `ยอมรับกฎบัตรฉบับ ${LEGAL_CHARTER_VERSION} แล้ว`}
                    </span>
                  </p>
                  <p className="text-xs text-[#4D6259] tabular-nums">
                    {formatReadableTimestamp(consentRecord.acceptedAtIso, isEn)}
                  </p>
                  <p className="text-[11px] font-mono text-[#7A6128] tabular-nums">
                    {consentRecord.receiptId}
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-sm font-semibold text-[#233A31]">
                    {isOutdatedVersionConsent
                      ? isEn
                        ? `Pre-Launch update available: v${LEGAL_CHARTER_VERSION}`
                        : `มีกฎบัตรอัปเดตฉบับที่ ${LEGAL_CHARTER_VERSION}`
                      : isEn
                        ? 'Ready when you are'
                        : 'พร้อมเข้าร่วมเมื่อคุณสะดวก'}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      consentSectionRef.current?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'center',
                      })
                    }
                    className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#0E4D34] hover:bg-[#145F42] text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    {isEn ? 'Jump to Safe-Space Opt-In' : 'ไปยังปุ่มเข้าร่วมพื้นที่ปลอดภัย'}
                  </button>
                </div>
              )}

              <div className="pt-3 border-t border-[#EAE0CF] space-y-1.5 text-xs text-[#3C5249]">
                <p>Zero-Raw-KYC-PII · Tokenized KYC/KYB</p>
                <p>Zero-Custody · Non-Custodial Wallets</p>
                <p>Uni-IP Vault · Proof-of-Aid · 72h Breach SLA</p>
                {charterHash && (
                  <p className="pt-1 font-mono text-[10px] text-[#6A7B74] truncate">
                    SHA-256: {charterHash.slice(0, 20)}…
                  </p>
                )}
                <p className="pt-1 text-[11px] text-[#7D6124]">{LEGAL_COPYRIGHT_LINE}</p>
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
};
