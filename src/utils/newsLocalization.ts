import type {
  NewsArticle,
  NewsCategoryId,
  NewsFilterTabId,
  NewsSourceDocumentType,
} from '../types/news';
import type { ContentLanguageCode } from './contentTranslation';

export type NewsLocale = 'th' | 'en';

export function resolveNewsLocale(appLang: ContentLanguageCode | string): NewsLocale {
  return appLang === 'th' ? 'th' : 'en';
}

export type SignGesturePhase =
  | 'greeting'
  | 'storytelling'
  | 'economy'
  | 'technology'
  | 'society'
  | 'law-document'
  | 'farewell';

export interface NewsLocaleStrings {
  locale: NewsLocale;
  speechLocale: 'th-TH' | 'en-US';
  // Top bar & masthead
  backToHub: string;
  utilityTagline: string;
  mastheadEyebrow: string;
  mastheadSubtitle: string;
  submitNewsBtn: string;
  dailyEditionCount: (count: number) => string;
  dailyProgressPrefix: string;
  dailyProgressOf: string;
  dailyProgressSuffix: string;
  dailyCompleteBadge: string;
  dailyProgressAria: string;
  categoryNavAria: string;
  filterTabs: Record<NewsFilterTabId, string>;
  categories: Record<NewsCategoryId, { label: string; shortLabel: string; description: string }>;
  sourceDocTypes: Record<NewsSourceDocumentType, string>;
  // Cards & Front Page
  emptyCategoryTitle: string;
  emptyCategoryDesc: string;
  leadStoryAria: string;
  secondaryStoriesAria: string;
  watchRealClipWithDuration: (duration: string) => string;
  watchFieldVisual: string;
  watchClipShort: (duration: string) => string;
  viewPhotoShort: string;
  pinkTikkyNarratingNow: string;
  narratingShort: string;
  watchedBadge: string;
  sourcesVerifiedCount: (count: number) => string;
  sourcesCountShort: (count: number) => string;
  officialDocsCount: (count: number) => string;
  askPinkTikkyNarrate: string;
  narratingThisStory: string;
  narrateShort: string;
  realNewsClipBtn: string;
  legalDocsBtn: string;
  markWatched: string;
  markReadShort: string;
  markedShort: string;
  // Sponsored & Closure & Footer
  sponsoredAria: string;
  sponsoredTitle: string;
  sponsoredStandard: string;
  sponsoredBody: string;
  dailyStatusAria: string;
  closureCompleteEyebrow: string;
  closureCompleteTitle: string;
  closureCompleteBody: (count: number) => string;
  resetDailyProgressBtn: string;
  closurePendingEyebrow: string;
  closurePendingTitle: (read: number, total: number) => string;
  closurePendingBody: (remaining: number) => string;
  footerTitle: string;
  // Pink Tikky Anchor Dock
  anchorAria: string;
  anchorDisplayName: string;
  anchorCompactName: string;
  anchorCompactSpeaking: string;
  anchorCompactIdle: string;
  anchorDefaultGreeting: string;
  moveCornerTitle: string;
  minimizeTitle: string;
  expandAria: string;
  voiceCommandBtn: string;
  stopListeningBtn: string;
  listeningLiveCue: string;
  listeningPromptCue: string;
  micNotSupportedCue: string;
  micDeniedCue: string;
  micUnclearCue: string;
  micErrorCue: string;
  readNewsBtn: string;
  pauseBtn: string;
  resumeBtn: string;
  nextStoryTitle: string;
  prevStoryLabel: string;
  signLanguageOnBtn: string;
  signLanguageOffBtn: string;
  signStageTitle: string;
  signStageLive: string;
  signStageReady: string;
  signSubtitleEmpty: string;
  signPhases: Record<SignGesturePhase, { gloss: string; motionHint: string }>;
  quickCommandsLabel: string;
  quickCmdRead: { label: string; utterance: string };
  quickCmdScroll: { label: string; utterance: string };
  quickCmdClip: { label: string; utterance: string };
  quickCmdLegal: { label: string; utterance: string };
  demoWalkBtn: string;
  demoWaveBtn: string;
  // Audio Engine & Voice Command Feedback
  storyFinishedCue: string;
  ttsUnsupportedErr: string;
  ttsPlaybackErr: string;
  ttsGenericErr: string;
  cmdPaused: string;
  cmdSignOn: string;
  cmdSignOff: string;
  cmdNoNext: string;
  cmdScrolledNext: (headline: string) => string;
  cmdAtFirst: string;
  cmdScrolledPrev: (headline: string) => string;
  cmdNoVideoTarget: string;
  cmdOpenedVideo: (headline: string) => string;
  cmdNoEvidenceTarget: string;
  cmdOpenedEvidence: string;
  cmdNoCategoryMatch: string;
  cmdSummonedStory: (headline: string) => string;
  // Evidence & Legal Sheet
  sheetAria: string;
  sheetCloseAria: string;
  sheetEyebrow: string;
  sheetPublishedPrefix: string;
  sheetTabSources: (count: number) => string;
  sheetTabContext: (count: number) => string;
  sheetTabErrata: (count: number) => string;
  sheetLawTitle: string;
  sheetLawChip1Label: string;
  sheetLawChip1Query: string;
  sheetLawChip2Label: string;
  sheetLawChip2Query: string;
  sheetLawPlaceholder: string;
  sheetLawSubmitBtn: string;
  sheetLawLoading: string;
  sheetLawErrorFallback: string;
  sheetSpeakLawBtn: string;
  sheetVerifiedHeading: string;
  sheetInAppBadge: string;
  sheetPreviewBtn: string;
  sheetCopyLinkBtn: string;
  sheetCopiedLinkBtn: string;
  sheetPreviewLoading: string;
  sheetPreviewError: string;
  sheetPreviewNetworkError: string;
  sheetContextTitle: string;
  sheetContextPlaceholder: string;
  sheetContextUrlPlaceholder: string;
  sheetContextSubmitBtn: string;
  sheetContextEmpty: string;
  sheetContextRole: string;
  sheetContextErrorFallback: string;
  sheetErrataHint: string;
  sheetErrataOpenBtn: string;
  sheetErrataCloseBtn: string;
  sheetErrataReasonPlaceholder: string;
  sheetErrataSubmitBtn: string;
  sheetErrataEmpty: (dateStr: string) => string;
  sheetErrataReasonLabel: string;
  sheetErrataBeforeLabel: string;
  sheetErrataAfterLabel: string;
  sheetErrataErrorFallback: string;
  sheetReturnBtn: string;
  // Field Video Modal
  videoModalAria: (headline: string) => string;
  videoModalEyebrow: string;
  videoModalCloseAria: string;
  videoDurationPrefix: string;
  videoStopNarrationBtn: string;
  videoPlayNarrationBtn: string;
  videoOpenEvidenceBtn: string;
  videoCloseBtn: string;
  videoNarrationFieldPrefix: string;
  videoNarrationImagePrefix: string;
  // Composer Modal
  composerAria: string;
  composerEyebrow: string;
  composerTitle: string;
  composerCloseAria: string;
  composerCategoryLabel: string;
  composerBadgeLabel: string;
  composerBadgeVerified: string;
  composerBadgeDesk: string;
  composerAuthorNameLabel: string;
  composerAuthorTitleLabel: string;
  composerDefaultAuthorTitle: string;
  composerHeadlineLabel: string;
  composerHeadlinePlaceholder: string;
  composerDeckLabel: string;
  composerDeckPlaceholder: string;
  composerSummaryLabel: string;
  composerSummaryPlaceholder: string;
  composerBodyLabel: string;
  composerBodyPlaceholder: string;
  composerQuoteLabel: string;
  composerQuotePlaceholder: string;
  composerDailyCheckbox: string;
  composerSourcesTitle: string;
  composerSourcesHint: string;
  composerAddSourceBtn: string;
  composerSourceItemLabel: (idx: number) => string;
  composerRemoveSourceBtn: string;
  composerSourceTitlePlaceholder: string;
  composerSourceUrlPlaceholder: string;
  composerSourcePublisherPlaceholder: string;
  composerComplianceTitle: string;
  composerCompliancePass: string;
  composerComplianceWarn: string;
  composerComplianceBlock: string;
  composerPublishNote: string;
  composerCancelBtn: string;
  composerSubmitBtn: string;
  composerBlockedError: string;
  // Language switcher accessibility
  switchToThaiAria: string;
  switchToEnglishAria: string;
  languageSwitchedAnnouncement: string;
}

const TH_STRINGS: NewsLocaleStrings = {
  locale: 'th',
  speechLocale: 'th-TH',
  backToHub: 'PopSocial Hub',
  utilityTagline: 'สั่งงานด้วยเสียงกับเสือน้อยพิ้งค์ ทิกกี้ · แหล่งอ้างอิงตรวจสอบได้ทุกข่าว',
  mastheadEyebrow: 'UNISOCIETY INDEPENDENT JOURNALISM · VISUAL & VOICE EDITION',
  mastheadSubtitle:
    'พาดหัวหน้าหนึ่งคัดสรรพร้อมคลิปเหตุการณ์จริง เอกสารอ้างอิงตรวจสอบได้ และผู้ประกาศแอนิเมชันเล่าข่าวให้ฟังสบายตา',
  submitNewsBtn: 'ส่งข่าว (สำหรับนักข่าว)',
  dailyEditionCount: (count) => `ฉบับประจำวัน (${count} ข่าวคัดสรร)`,
  dailyProgressPrefix: 'รับชมและฟังแล้ว',
  dailyProgressOf: 'จาก',
  dailyProgressSuffix: 'ข่าวสำคัญวันนี้',
  dailyCompleteBadge: 'ครบถ้วนแล้ววันนี้',
  dailyProgressAria: 'ความคืบหน้าข่าวประจำวัน',
  categoryNavAria: 'หมวดหมู่ข่าว PopSocial News',
  filterTabs: {
    'daily-edition': 'ฉบับประจำวัน',
    'top-headlines': 'พาดหัวสำคัญ',
    economy: 'เศรษฐกิจและการเงิน',
    technology: 'เทคโนโลยีและนวัตกรรม',
    society: 'สังคมและคุณภาพชีวิต',
  },
  categories: {
    'top-headlines': {
      label: 'พาดหัวข่าวสำคัญประจำวัน',
      shortLabel: 'พาดหัวสำคัญ',
      description: 'ประเด็นสาธารณะและนโยบายสำคัญที่ผ่านการตรวจสอบข้อเท็จจริงและเอกสารต้นทาง',
    },
    economy: {
      label: 'เศรษฐกิจและการเงิน',
      shortLabel: 'เศรษฐกิจและการเงิน',
      description: 'การวิเคราะห์โครงสร้างเศรษฐกิจ การเงินครัวเรือน การค้า และเสถียรภาพระยะยาว',
    },
    technology: {
      label: 'เทคโนโลยีและนวัตกรรม',
      shortLabel: 'เทคโนโลยี',
      description: 'โครงสร้างพื้นฐานดิจิทัล พลังงานสะอาด วิศวกรรม และนวัตกรรมที่ส่งผลต่อสังคม',
    },
    society: {
      label: 'สังคมและคุณภาพชีวิต',
      shortLabel: 'สังคมและคุณภาพชีวิต',
      description: 'ผังเมือง การเดินทาง สาธารณสุข การศึกษา และความเป็นอยู่ที่ดีอย่างยั่งยืน',
    },
  },
  sourceDocTypes: {
    OFFICIAL_REPORT: 'รายงานหน่วยงานทางการ',
    ACADEMIC_PAPER: 'งานวิจัย / เอกสารวิชาการ',
    PUBLIC_FILING: 'เอกสารเปิดเผยสาธารณะ',
    PRIMARY_INTERVIEW: 'บทสัมภาษณ์ปฐมภูมิ',
    FIELD_DOCUMENT: 'บันทึกภาคสนามที่ตรวจสอบแล้ว',
  },
  emptyCategoryTitle: 'ยังไม่มีรายงานข่าวในหมวดหมู่นี้',
  emptyCategoryDesc:
    'นักข่าวที่ยืนยันตัวตนแล้วสามารถส่งข่าวพร้อมแหล่งอ้างอิงที่ตรวจสอบได้เข้าสู่คลังข่าว',
  leadStoryAria: 'พาดหัวข่าวเอกประจำฉบับ',
  secondaryStoriesAria: 'พาดหัวข่าวสำคัญประจำวัน',
  watchRealClipWithDuration: (duration) => `ดูคลิปข่าวจริง (${duration})`,
  watchFieldVisual: 'ดูภาพข่าวภาคสนาม',
  watchClipShort: (duration) => `คลิปจริง · ${duration}`,
  viewPhotoShort: 'ดูภาพข่าว',
  pinkTikkyNarratingNow: 'พิ้งค์ ทิกกี้ กำลังเล่าข่าวนี้',
  narratingShort: 'กำลังเล่า',
  watchedBadge: 'รับชมแล้ว',
  sourcesVerifiedCount: (count) => `อ้างอิง ${count} แหล่งทางการ`,
  sourcesCountShort: (count) => `${count} แหล่งอ้างอิง`,
  officialDocsCount: (count) => `เอกสารทางการ ${count} ฉบับ`,
  askPinkTikkyNarrate: 'ให้พิ้งค์ ทิกกี้ เล่าข่าวนี้',
  narratingThisStory: 'กำลังเล่าข่าวนี้...',
  narrateShort: 'เล่าข่าวนี้',
  realNewsClipBtn: 'คลิปข่าวจริง',
  legalDocsBtn: 'เอกสารและกฎหมาย',
  markWatched: 'ทำเครื่องหมายรับชมแล้ว',
  markReadShort: 'อ่านแล้ว',
  markedShort: '✓ แล้ว',
  sponsoredAria: 'พื้นที่โฆษณา / Sponsored',
  sponsoredTitle: 'พื้นที่โฆษณา / SPONSORED · แยกขาดจากเนื้อหากองบรรณาธิการ',
  sponsoredStandard: 'มาตรฐานความโปร่งใส PopSocial News',
  sponsoredBody:
    'พื้นที่ผู้สนับสนุนแยกขาดจากกองบรรณาธิการอย่างชัดเจน ไม่มีป้ายกะพริบ ไม่มีข่าวแฝง และไม่มีสิทธิ์แทรกแซงการรายงานข้อเท็จจริง',
  dailyStatusAria: 'สถานะการรับชมข่าวประจำวัน',
  closureCompleteEyebrow: 'END OF DAILY EDITION · FINITE READING CLOSURE',
  closureCompleteTitle: 'คุณอัปเดตข่าวสำคัญของวันนี้ครบถ้วนแล้ว',
  closureCompleteBody: (count) =>
    `คุณได้รับฟังและตรวจสอบข่าวคัดสรรครบทั้ง ${count} ฉบับของวันนี้แล้ว พักสายตาได้อย่างสบายใจโดยไม่ต้องไถฟีดไม่รู้จบ`,
  resetDailyProgressBtn: 'รีเซ็ตสถานะข่าววันนี้',
  closurePendingEyebrow: 'FINITE DAILY EDITION · NO INFINITE SCROLL',
  closurePendingTitle: (read, total) => `ข่าวสำคัญประจำวันนี้ (${read}/${total} ข่าว)`,
  closurePendingBody: (remaining) =>
    `เรียกเสือน้อยพิ้งค์ ทิกกี้ ด้วยเสียงหรือแตะปุ่ม “เล่าข่าวนี้” เพื่อฟังสรุปเรื่องราวและดูคลิปภาคสนามที่เหลืออีก ${remaining} ฉบับ`,
  footerTitle: 'PopSocial News · UniSociety Independent Journalism',
  anchorAria: 'ผู้ประกาศข่าวแอนิเมชัน เสือน้อยพิ้งค์ ทิกกี้ (Pink Tikky)',
  anchorDisplayName: 'เสือน้อยพิ้งค์ ทิกกี้ (Pink Tikky)',
  anchorCompactName: 'พิ้งค์ ทิกกี้ AI',
  anchorCompactSpeaking: 'กำลังเล่าข่าว...',
  anchorCompactIdle: 'แตะเพื่อเรียกเล่าข่าว',
  anchorDefaultGreeting:
    'สวัสดีค่ะ พิ้งค์ ทิกกี้ พร้อมเล่าข่าวให้ฟังแล้วนะคะ แตะไมค์แล้วพูดว่า “จินนี่ มาอ่านข่าวให้ฟังหน่อย” ได้เลยค่ะ',
  moveCornerTitle: 'ให้พิ้งค์ ทิกกี้ เดินย้ายมุมจอ',
  minimizeTitle: 'ย่อตัวละครลงมุมจอ',
  expandAria: 'เปิดผู้ประกาศข่าวเสือน้อยพิ้งค์ ทิกกี้',
  voiceCommandBtn: 'สั่งด้วยเสียง',
  stopListeningBtn: 'หยุดฟัง',
  listeningLiveCue: 'กำลังฟังคำสั่งเสียงภาษาไทยของคุณ...',
  listeningPromptCue:
    'กำลังฟังอยู่ค่ะ พูดได้เลย เช่น “จินนี่ มาอ่านข่าวให้ฟังหน่อย”, “เลื่อนลง”, “เอาคลิปวิดีโอข่าวจริงนี้มาหน่อยซิ” หรือ “กฎหมายตัวนี้เกี่ยวข้องกับประกาศอันไหน”',
  micNotSupportedCue:
    'เบราว์เซอร์นี้ไม่รองรับไมโครโฟนโดยตรง สามารถกดปุ่ม “เล่าข่าว” ด้านล่างเพื่อให้พิ้งค์ ทิกกี้ เล่าข่าวได้ทันทีค่ะ',
  micDeniedCue:
    'กรุณาอนุญาตการใช้ไมโครโฟน หรือแตะปุ่มเล่าข่าวด้านล่างให้พิ้งค์ ทิกกี้ เริ่มเล่าได้เลยค่ะ',
  micUnclearCue:
    'ยังไม่ได้ยินคำสั่งชัดเจน ลองพูดใหม่อีกครั้ง เช่น “จินนี่ มาอ่านข่าวให้ฟังหน่อย” หรือ “เลื่อนลง” นะคะ',
  micErrorCue: 'ไม่สามารถเปิดไมโครโฟนได้ในขณะนี้ กรุณาลองใหม่อีกครั้งค่ะ',
  readNewsBtn: 'เล่าข่าว',
  pauseBtn: 'พัก',
  resumeBtn: 'เล่าต่อ',
  nextStoryTitle: 'เลื่อนไปข่าวถัดไป',
  prevStoryLabel: '“ข่าวก่อนหน้า”',
  signLanguageOnBtn: 'ภาษามือ: เปิด',
  signLanguageOffBtn: 'โหมดภาษามือ',
  signStageTitle: 'โหมดภาษามือสด · เสือน้อยพิ้งค์ ทิกกี้',
  signStageLive: 'กำลังทำท่าภาษามือสด',
  signStageReady: 'พร้อมทำท่าภาษามือ',
  signSubtitleEmpty:
    'แตะปุ่มไมโครโฟนหรือเลือกข่าวเพื่อให้เสือน้อยพิ้งค์ ทิกกี้ ทำท่าภาษามือพร้อมเล่าข่าวค่ะ',
  signPhases: {
    greeting: {
      gloss: 'ทักทาย · สวัสดีค่ะ พิ้งค์ ทิกกี้ พร้อมเล่าข่าว',
      motionHint: 'ยกแขนขวาและอุ้งมือโบกทักทายระดับใบหน้าอย่างอบอุ่น',
    },
    storytelling: {
      gloss: 'เล่าเรื่องราวและสาระสำคัญของข่าว',
      motionHint: 'ขยับแขนทั้งสองข้างและข้อศอกสลับอย่างนุ่มนวลตามจังหวะประโยค',
    },
    economy: {
      gloss: 'ประเด็นเศรษฐกิจ การเงิน และค่าครองชีพ',
      motionHint: 'ยกแขนทั้งสองข้างทรงตัวสมดุลสื่อถึงเสถียรภาพเศรษฐกิจ',
    },
    technology: {
      gloss: 'เทคโนโลยี พลังงานสะอาด และนวัตกรรม',
      motionHint: 'เชื่อมจังหวะอุ้งมือทั้งสองข้างสื่อถึงโครงข่ายดิจิทัล',
    },
    society: {
      gloss: 'สังคม เมือง และคุณภาพชีวิตผู้คน',
      motionHint: 'ผายแขนโอบกว้างด้วยสองมือสื่อถึงชุมชนและผู้คน',
    },
    'law-document': {
      gloss: 'กฎหมาย ประกาศ และเอกสารอ้างอิงที่ตรวจสอบแล้ว',
      motionHint: 'กางอุ้งมือซ้ายแทนเอกสารทางการแล้วชี้เน้นด้วยมือขวา',
    },
    farewell: {
      gloss: 'จบข่าว · ขอบคุณและชวนถามต่อได้นะคะ',
      motionHint: 'ประสานมือระดับอกแล้วผายมือออกอย่างสุภาพ',
    },
  },
  quickCommandsLabel: 'คำสั่งด่วน:',
  quickCmdRead: { label: '“จินนี่ เล่าข่าว”', utterance: 'จินนี่ มาอ่านข่าวให้ฟังหน่อย' },
  quickCmdScroll: { label: '“เลื่อนลง”', utterance: 'เลื่อนลง' },
  quickCmdClip: { label: '“เปิดคลิปจริง”', utterance: 'เอาคลิปวิดีโอข่าวจริงนี้มาหน่อยซิ' },
  quickCmdLegal: { label: '“ดูกฎหมาย/ประกาศ”', utterance: 'กฎหมายตัวนี้เกี่ยวข้องกับประกาศอันไหน' },
  demoWalkBtn: 'เดินย้ายมุม',
  demoWaveBtn: 'โบกมือทักทาย',
  storyFinishedCue:
    'เล่าข่าวนี้จบแล้วค่ะ พูดว่า “เลื่อนลง” เพื่อฟังข่าวต่อไป หรือ “เอาคลิปวิดีโอข่าวจริงนี้มาหน่อยซิ” ได้เลยนะคะ',
  ttsUnsupportedErr: 'เบราว์เซอร์นี้ไม่รองรับระบบเสียงอ่านข่าว (Web Speech API)',
  ttsPlaybackErr:
    'ไม่สามารถเล่นเสียงอ่านข่าวได้ในขณะนี้ กรุณาแตะปุ่มเล่นอีกครั้ง หรือตรวจสอบระดับเสียงอุปกรณ์',
  ttsGenericErr: 'เกิดข้อผิดพลาดระหว่างการอ่านออกเสียง กรุณาลองใหม่อีกครั้ง',
  cmdPaused: 'พักเสียงเล่าข่าวให้แล้วค่ะ ถ้าอยากฟังต่อเมื่อไหร่เรียกพิ้งค์ ทิกกี้ ได้เลยนะคะ',
  cmdSignOn: 'เปิดโหมดภาษามือให้แล้วค่ะ พิ้งค์ ทิกกี้ กำลังขยับแขนทำท่าภาษามือประกอบให้เลยนะคะ',
  cmdSignOff: 'ปิดโหมดภาษามือเรียบร้อยแล้วค่ะ',
  cmdNoNext: 'ไม่มีข่าวถัดไปในรายการนี้แล้วค่ะ',
  cmdScrolledNext: (headline) => `เลื่อนลงมาข่าวถัดไปแล้วค่ะ กำลังเล่าเรื่อง “${headline}”`,
  cmdAtFirst: 'อยู่ที่ข่าวแรกสุดแล้วค่ะ',
  cmdScrolledPrev: (headline) => `เลื่อนกลับไปข่าวก่อนหน้าแล้วค่ะ กำลังเล่าเรื่อง “${headline}”`,
  cmdNoVideoTarget: 'ยังไม่พบข่าวที่เลือกเพื่อเปิดคลิปวิดีโอค่ะ',
  cmdOpenedVideo: (headline) => `เปิดคลิปเหตุการณ์จริงของข่าว “${headline}” ให้แล้วค่ะ`,
  cmdNoEvidenceTarget: 'ยังไม่พบข่าวที่เลือกเพื่อตรวจสอบเอกสารค่ะ',
  cmdOpenedEvidence:
    'เปิดแผ่นเอกสารอ้างอิงและประกาศกฎหมายของข่าวนี้ให้แล้วค่ะ กด X เพื่อกลับมาหน้าข่าวเดิมได้ทันที',
  cmdNoCategoryMatch: 'ยังไม่มีข่าวในหมวดที่ต้องการค่ะ',
  cmdSummonedStory: (headline) =>
    `สวัสดีค่ะ พิ้งค์ ทิกกี้ มาแล้ว! กำลังเล่าเรื่อง “${headline}” ให้ฟังนะคะ`,
  sheetAria: 'แผ่นเอกสารอ้างอิง กฎหมาย และหน่วยงานที่เกี่ยวข้อง',
  sheetCloseAria: 'ปิดแผ่นเอกสารอ้างอิงและกลับสู่ข่าวเดิม',
  sheetEyebrow: 'แผ่นเอกสารอ้างอิงและประกาศกฎหมาย (อยู่ในหน้าข่าวเดิม)',
  sheetPublishedPrefix: 'เผยแพร่ถาวร',
  sheetTabSources: (count) => `เอกสาร & กฎหมาย (${count})`,
  sheetTabContext: (count) => `บริบทเพิ่มเติม (${count})`,
  sheetTabErrata: (count) => `ประวัติแก้ไข (${count})`,
  sheetLawTitle: 'ค้นหาความเชื่อมโยงกฎหมาย ประกาศ และหน่วยงานกระทรวงของข่าวนี้',
  sheetLawChip1Label: 'เกี่ยวข้องกับประกาศกฎหมายใด?',
  sheetLawChip1Query: 'กฎหมายตัวนี้เกี่ยวข้องกับประกาศอันไหน และหน่วยงานกระทรวงใดรับผิดชอบ?',
  sheetLawChip2Label: 'หน่วยงานกระทรวงที่เกี่ยวข้อง',
  sheetLawChip2Query: 'สรุปสิทธิของประชาชนและหน่วยงานที่ติดต่อตรวจสอบได้จากเอกสารอ้างอิง',
  sheetLawPlaceholder: 'ถามเพิ่มเติม เช่น ประกาศกระทรวงใดที่เกี่ยวข้อง...',
  sheetLawSubmitBtn: 'ค้นหาสรุป',
  sheetLawLoading: 'กำลังตรวจสอบความเชื่อมโยงกฎหมายและเอกสารหน่วยงาน...',
  sheetLawErrorFallback: 'ไม่สามารถดึงข้อมูลสรุปกฎหมาย/ประกาศได้ในขณะนี้',
  sheetSpeakLawBtn: 'ให้พิ้งค์ ทิกกี้ อ่านสรุปข้อกฎหมายนี้',
  sheetVerifiedHeading: 'เอกสารและหน่วยงานอ้างอิงที่ตรวจสอบแล้ว',
  sheetInAppBadge: 'ไม่เด้งออกจากหน้าข่าว',
  sheetPreviewBtn: 'ดูข้อมูลหน่วยงานในแผ่นนี้',
  sheetCopyLinkBtn: 'คัดลอกลิงก์',
  sheetCopiedLinkBtn: 'คัดลอกลิงก์แล้ว',
  sheetPreviewLoading: 'กำลังดึงข้อมูลสรุปจากหน้าเอกสารต้นทาง...',
  sheetPreviewError: 'ไม่สามารถดึงตัวอย่างหน้าเอกสารหน่วยงานนี้ได้',
  sheetPreviewNetworkError: 'เครือข่ายขัดข้อง ไม่สามารถดึงตัวอย่างเอกสารในหน้านี้ได้',
  sheetContextTitle: 'เพิ่มบันทึกบริบทเพิ่มเติม (Community Context Note)',
  sheetContextPlaceholder: 'ระบุข้อมูลข้อเท็จจริงหรือเงื่อนไขเพิ่มเติมจากเอกสารทางการ...',
  sheetContextUrlPlaceholder: 'ลิงก์อ้างอิงประกอบ (ไม่บังคับ) เช่น https://...',
  sheetContextSubmitBtn: 'บันทึกบริบท',
  sheetContextEmpty: 'ยังไม่มีบันทึกบริบทเพิ่มเติมสำหรับข่าวนี้',
  sheetContextRole: 'ผู้อ่านร่วมตรวจสอบข้อเท็จจริง',
  sheetContextErrorFallback: 'ไม่สามารถเพิ่มบันทึกบริบทได้',
  sheetErrataHint: 'บันทึกการแก้ไขโปร่งใส (ไม่ทับเวลาเผยแพร่เดิม)',
  sheetErrataOpenBtn: 'บันทึก Errata',
  sheetErrataCloseBtn: 'ปิดฟอร์ม',
  sheetErrataReasonPlaceholder: 'เหตุผลการแก้ไขที่แสดงต่อสาธารณะ *',
  sheetErrataSubmitBtn: 'บันทึกการแก้ไขลง Errata Log',
  sheetErrataEmpty: (dateStr) =>
    `ข่าวนี้ยังไม่มีประวัติการแก้ไขภายหลังการเผยแพร่ครั้งแรก (${dateStr})`,
  sheetErrataReasonLabel: 'เหตุผล:',
  sheetErrataBeforeLabel: 'ก่อนแก้ไข:',
  sheetErrataAfterLabel: 'หลังแก้ไข:',
  sheetErrataErrorFallback: 'ไม่สามารถบันทึกการแก้ไขข่าวได้',
  sheetReturnBtn: 'ปิดและกลับไปที่ข่าวเดิม',
  videoModalAria: (headline) => `คลิปข่าวภาคสนาม: ${headline}`,
  videoModalEyebrow: 'คลิปเหตุการณ์จริงจากนักข่าวภาคสนาม',
  videoModalCloseAria: 'ปิดหน้าต่างวิดีโอข่าว',
  videoDurationPrefix: 'ความยาว',
  videoStopNarrationBtn: 'หยุดเสียงบรรยายภาพ',
  videoPlayNarrationBtn: 'ฟังเสียงบรรยายเหตุการณ์ภาคสนาม',
  videoOpenEvidenceBtn: 'เปิดแผ่นเอกสารและกฎหมาย',
  videoCloseBtn: 'ปิด',
  videoNarrationFieldPrefix: 'รายงานภาพภาคสนาม:',
  videoNarrationImagePrefix: 'ภาพข่าวภาคสนามประกอบรายงานเรื่อง',
  composerAria: 'ส่งและเผยแพร่ข่าวคุณภาพ (สำหรับนักข่าว)',
  composerEyebrow: 'POPSOCIAL NEWSROOM · EDITORIAL DESK',
  composerTitle: 'ส่งและเผยแพร่ข่าวคุณภาพ',
  composerCloseAria: 'ปิดหน้าต่าง',
  composerCategoryLabel: 'หมวดหมู่ข่าว *',
  composerBadgeLabel: 'สถานะการรับรองผู้เขียนข่าว *',
  composerBadgeVerified: 'ผู้สื่อข่าวที่ผ่านการยืนยันตัวตน (VERIFIED_JOURNALIST)',
  composerBadgeDesk: 'กองบรรณาธิการโต๊ะข่าว (EDITORIAL_DESK)',
  composerAuthorNameLabel: 'ชื่อผู้สื่อข่าว / โต๊ะข่าว',
  composerAuthorTitleLabel: 'ตำแหน่ง / สายข่าว',
  composerDefaultAuthorTitle: 'ผู้สื่อข่าวประจำกองบรรณาธิการ PopSocial News',
  composerHeadlineLabel: 'พาดหัวข่าว (Headline — ตรงไปตรงมา ไม่คลิกเบต) *',
  composerHeadlinePlaceholder: 'ระบุพาดหัวข่าวที่ชัดเจนและอิงข้อเท็จจริง (อย่างน้อย 12 ตัวอักษร)',
  composerDeckLabel: 'พาดหัวรอง / ขยายความ (Editorial Deck)',
  composerDeckPlaceholder: 'ประโยคขยายบริบทสำคัญใต้พาดหัวข่าว',
  composerSummaryLabel: 'บทสรุปสาระสำคัญ (Summary) *',
  composerSummaryPlaceholder: 'สรุปสาระสำคัญของข่าวใน 2–3 บรรทัด (อย่างน้อย 24 ตัวอักษร)',
  composerBodyLabel: 'เนื้อหาข่าวฉบับเต็ม (เว้นบรรทัดเพื่อแยกย่อหน้า) *',
  composerBodyPlaceholder:
    'เขียนรายงานข่าวอย่างรอบด้าน โดยหลีกเลี่ยงการเปิดเผยข้อมูลส่วนบุคคล (PDPA) (อย่างน้อย 80 ตัวอักษร)',
  composerQuoteLabel: 'ประโยคสำคัญประกอบบทความ (Pull Quote — ไม่บังคับ)',
  composerQuotePlaceholder: 'ข้อความสำคัญที่อ้างอิงจากเอกสารหรือบทสัมภาษณ์',
  composerDailyCheckbox: 'บรรจุในชุดข่าวคัดสรร “ฉบับประจำวัน” (Daily Edition)',
  composerSourcesTitle: 'แหล่งข้อมูลและเอกสารอ้างอิง (บังคับอย่างน้อย 1 แหล่ง) *',
  composerSourcesHint:
    'ระบบจะไม่อนุญาตให้กดเผยแพร่ข่าวหากไม่มีชื่อเอกสารและลิงก์อ้างอิงต้นทางที่ตรวจสอบได้',
  composerAddSourceBtn: 'เพิ่มแหล่งอ้างอิง',
  composerSourceItemLabel: (idx) => `แหล่งอ้างอิงที่ ${idx}`,
  composerRemoveSourceBtn: 'ลบ',
  composerSourceTitlePlaceholder: 'ชื่อเอกสาร / รายงานทางการ / ชื่อบทสัมภาษณ์ *',
  composerSourceUrlPlaceholder: 'ลิงก์ต้นทาง เช่น https://www.bot.or.th/... *',
  composerSourcePublisherPlaceholder: 'หน่วยงานเจ้าของเอกสาร (ไม่บังคับ)',
  composerComplianceTitle: 'ระบบตรวจสอบกฎหมาย จริยธรรมสื่อ และ PDPA ก่อนเผยแพร่',
  composerCompliancePass: 'ผ่านเกณฑ์พร้อมเผยแพร่',
  composerComplianceWarn: 'พร้อมเผยแพร่ (มีข้อควรระวัง)',
  composerComplianceBlock: 'ยังไม่ผ่านเกณฑ์เผยแพร่',
  composerPublishNote:
    'เวลาเผยแพร่ (publishedAt) จะถูกบันทึกถาวร และทุกการแก้ไขในภายหลังจะถูกบันทึกใน Errata Log',
  composerCancelBtn: 'ยกเลิก',
  composerSubmitBtn: 'ยืนยันและเผยแพร่ลงคลังข่าว',
  composerBlockedError:
    'ยังไม่สามารถเผยแพร่ข่าวได้ กรุณาแก้ไขรายการที่มีเครื่องหมายสีแดงในส่วนตรวจสอบกฎหมายและแหล่งอ้างอิงด้านล่าง',
  switchToThaiAria: 'สลับเป็นภาษาไทย',
  switchToEnglishAria: 'Switch to English',
  languageSwitchedAnnouncement: 'เปลี่ยนภาษาหน้า PopSocial News เป็นภาษาไทยแล้ว',
};

const EN_STRINGS: NewsLocaleStrings = {
  locale: 'en',
  speechLocale: 'en-US',
  backToHub: 'PopSocial Hub',
  utilityTagline: 'Voice-Guided by Pink Tikky · Verified Primary Sources on Every Story',
  mastheadEyebrow: 'UNISOCIETY INDEPENDENT JOURNALISM · VISUAL & VOICE EDITION',
  mastheadSubtitle:
    'Curated front-page headlines with real field video clips, verified primary documents, and an animated voice news anchor.',
  submitNewsBtn: 'Submit Story (Journalists)',
  dailyEditionCount: (count) => `Daily Edition (${count} Curated Stories)`,
  dailyProgressPrefix: 'Reviewed',
  dailyProgressOf: 'of',
  dailyProgressSuffix: "today's essential stories",
  dailyCompleteBadge: 'All caught up today',
  dailyProgressAria: 'Daily edition reading progress',
  categoryNavAria: 'PopSocial News Categories',
  filterTabs: {
    'daily-edition': 'Daily Edition',
    'top-headlines': 'Top Headlines',
    economy: 'Economy & Finance',
    technology: 'Tech & Innovation',
    society: 'Society & Living',
  },
  categories: {
    'top-headlines': {
      label: 'Top Headlines',
      shortLabel: 'Top Headlines',
      description: 'Public interest reporting and policy briefings backed by verifiable records.',
    },
    economy: {
      label: 'Economy & Finance',
      shortLabel: 'Economy & Finance',
      description: 'Structural economic analysis, household finance, trade, and long-term stability.',
    },
    technology: {
      label: 'Technology & Innovation',
      shortLabel: 'Technology',
      description: 'Digital infrastructure, clean energy, engineering, and practical innovation.',
    },
    society: {
      label: 'Society & Quality of Life',
      shortLabel: 'Society & Living',
      description: 'Urban mobility, public health, education, and sustainable community life.',
    },
  },
  sourceDocTypes: {
    OFFICIAL_REPORT: 'Official Agency Report',
    ACADEMIC_PAPER: 'Research / Academic Paper',
    PUBLIC_FILING: 'Public Filing',
    PRIMARY_INTERVIEW: 'Primary Interview',
    FIELD_DOCUMENT: 'Verified Field Record',
  },
  emptyCategoryTitle: 'No stories published in this section yet',
  emptyCategoryDesc:
    'Verified journalists can publish fact-checked reports with primary source links directly into the archive.',
  leadStoryAria: 'Lead Front-Page Story',
  secondaryStoriesAria: 'Essential Daily Headlines',
  watchRealClipWithDuration: (duration) => `Watch Real Clip (${duration})`,
  watchFieldVisual: 'View Field Report Visual',
  watchClipShort: (duration) => `Real Clip · ${duration}`,
  viewPhotoShort: 'Field Visual',
  pinkTikkyNarratingNow: 'Pink Tikky is narrating this story',
  narratingShort: 'Narrating',
  watchedBadge: 'Reviewed',
  sourcesVerifiedCount: (count) => `${count} Verified Official Sources`,
  sourcesCountShort: (count) => `${count} Verified Sources`,
  officialDocsCount: (count) => `${count} Official Documents`,
  askPinkTikkyNarrate: 'Read News with Pink Tikky',
  narratingThisStory: 'Narrating Story...',
  narrateShort: 'Read News',
  realNewsClipBtn: 'Real News Clip',
  legalDocsBtn: 'Legal & Docs',
  markWatched: 'Mark as reviewed',
  markReadShort: 'Mark read',
  markedShort: '✓ Read',
  sponsoredAria: 'Sponsored Notice',
  sponsoredTitle: 'SPONSORED · STRICTLY SEPARATED FROM EDITORIAL REPORTING',
  sponsoredStandard: 'PopSocial News Transparency Standard',
  sponsoredBody:
    'Sponsor placements remain strictly separate from newsroom journalism—no flashing ads, no disguised advertorials, and zero sponsor influence over editorial facts.',
  dailyStatusAria: 'Daily Edition Completion Status',
  closureCompleteEyebrow: 'END OF DAILY EDITION · FINITE READING CLOSURE',
  closureCompleteTitle: "You're completely caught up with today's essential news",
  closureCompleteBody: (count) =>
    `You have reviewed all ${count} curated stories in today's edition. Rest your eyes and enjoy your day with zero endless doomscrolling.`,
  resetDailyProgressBtn: "Reset Today's Progress",
  closurePendingEyebrow: 'FINITE DAILY EDITION · NO INFINITE SCROLL',
  closurePendingTitle: (read, total) => `Today's Curated Edition (${read}/${total} Stories)`,
  closurePendingBody: (remaining) =>
    `Use Voice Command with Pink Tikky or tap "Read News" to listen to the remaining ${remaining} verified stories and watch field reports.`,
  footerTitle: 'PopSocial News · UniSociety Independent Journalism',
  anchorAria: 'Animated AI News Anchor — Pink Tikky',
  anchorDisplayName: 'Pink Tikky — News Anchor',
  anchorCompactName: 'Pink Tikky AI',
  anchorCompactSpeaking: 'Narrating story...',
  anchorCompactIdle: 'Tap to listen',
  anchorDefaultGreeting:
    'Hi there! Pink Tikky is ready to tell today’s stories. Tap Voice Command and say "Read the news" to begin!',
  moveCornerTitle: 'Walk Pink Tikky to another corner',
  minimizeTitle: 'Minimize anchor to corner',
  expandAria: 'Open Pink Tikky News Anchor',
  voiceCommandBtn: 'Voice Command',
  stopListeningBtn: 'Stop Listening',
  listeningLiveCue: 'Listening for your English voice command...',
  listeningPromptCue:
    'Listening! Try saying "Read the news", "Scroll down", "Open real clip", "Show legal docs", or "Turn on sign language".',
  micNotSupportedCue:
    'Microphone input is not supported in this browser. Tap "Read News" or any quick command below to begin!',
  micDeniedCue:
    'Please allow microphone access, or tap "Read News" below so Pink Tikky can narrate right away.',
  micUnclearCue:
    'I did not catch that clearly. Please try again with "Read the news" or "Scroll down".',
  micErrorCue: 'Unable to activate microphone right now. Please try again.',
  readNewsBtn: 'Read News',
  pauseBtn: 'Pause',
  resumeBtn: 'Resume',
  nextStoryTitle: 'Scroll to next story',
  prevStoryLabel: '"Previous story"',
  signLanguageOnBtn: 'Sign Language: ON',
  signLanguageOffBtn: 'Sign Language: OFF',
  signStageTitle: 'Live Sign Language · Pink Tikky',
  signStageLive: 'Signing Live',
  signStageReady: 'Sign Mode Ready',
  signSubtitleEmpty:
    'Tap Voice Command or choose a story to watch Pink Tikky sign and narrate live.',
  signPhases: {
    greeting: {
      gloss: 'Greeting · Hello from Pink Tikky',
      motionHint: 'Warm right-arm greeting wave at cheek height',
    },
    storytelling: {
      gloss: 'Storytelling · Key Facts & Context',
      motionHint: 'Smooth alternating two-hand narrative signing',
    },
    economy: {
      gloss: 'Economy · Finance & Household Impact',
      motionHint: 'Balanced dual-arm scale gesture for economic stability',
    },
    technology: {
      gloss: 'Technology · Clean Energy & Innovation',
      motionHint: 'Interlocking paw arcs representing connected grids',
    },
    society: {
      gloss: 'Society · Urban Mobility & Community',
      motionHint: 'Wide inclusive two-arm embrace gesture for community',
    },
    'law-document': {
      gloss: 'Law & Policy · Official Verified Records',
      motionHint: 'Left palm open as official statute with right hand emphasis',
    },
    farewell: {
      gloss: 'Closing · Thank You & Ask Anytime',
      motionHint: 'Polite heart-level clasp opening gracefully outward',
    },
  },
  quickCommandsLabel: 'Quick Voice:',
  quickCmdRead: { label: '"Read the news"', utterance: 'Read the news' },
  quickCmdScroll: { label: '"Scroll down"', utterance: 'Scroll down' },
  quickCmdClip: { label: '"Open real clip"', utterance: 'Open real clip' },
  quickCmdLegal: { label: '"Show legal docs"', utterance: 'Show legal docs' },
  demoWalkBtn: 'Walk Corner',
  demoWaveBtn: 'Wave & Smile',
  storyFinishedCue:
    'That wraps up this story! Say "Scroll down" for the next report, or "Open real clip" to watch field footage.',
  ttsUnsupportedErr: 'Voice narration (Web Speech API) is not supported on this browser.',
  ttsPlaybackErr: 'Unable to play voice narration right now. Please tap Read News again or check volume.',
  ttsGenericErr: 'Speech narration encountered an error. Please try again.',
  cmdPaused: 'Narration paused. Call Pink Tikky whenever you want to continue!',
  cmdSignOn: 'Sign Language Mode is now ON! Pink Tikky is signing along live.',
  cmdSignOff: 'Sign Language Mode is now OFF.',
  cmdNoNext: 'You have reached the last story in this edition.',
  cmdScrolledNext: (headline) => `Scrolled to the next story! Now telling: "${headline}"`,
  cmdAtFirst: 'You are already at the very first story.',
  cmdScrolledPrev: (headline) => `Scrolled back to the previous story: "${headline}"`,
  cmdNoVideoTarget: 'No story selected for field video playback.',
  cmdOpenedVideo: (headline) => `Opening the real field news clip for "${headline}".`,
  cmdNoEvidenceTarget: 'No story selected to inspect legal documents.',
  cmdOpenedEvidence:
    'Opened the in-app Legal & Official Evidence Sheet. Tap X anytime to return to your exact place.',
  cmdNoCategoryMatch: 'No stories matched that category yet.',
  cmdSummonedStory: (headline) => `Hello! Pink Tikky is here! Telling you about: "${headline}"`,
  sheetAria: 'In-App Legal & Official Evidence Sheet',
  sheetCloseAria: 'Close Evidence Sheet and return to story',
  sheetEyebrow: 'OFFICIAL EVIDENCE & LEGAL SHEET (IN-APP OVERLAY)',
  sheetPublishedPrefix: 'Immutable Publication',
  sheetTabSources: (count) => `Docs & Law (${count})`,
  sheetTabContext: (count) => `Context Notes (${count})`,
  sheetTabErrata: (count) => `Errata Log (${count})`,
  sheetLawTitle: 'Check related laws, official announcements, and responsible agencies',
  sheetLawChip1Label: 'Which law or notice applies?',
  sheetLawChip1Query:
    'Which official law, regulatory notice, and government ministry apply to this report?',
  sheetLawChip2Label: 'Responsible agencies & public rights',
  sheetLawChip2Query:
    'Summarize citizen rights and which verified public agencies can be contacted from these sources.',
  sheetLawPlaceholder: 'Ask about related regulations, ministries, or rights...',
  sheetLawSubmitBtn: 'Ask Analyst',
  sheetLawLoading: 'Checking verified regulations and official agency records...',
  sheetLawErrorFallback: 'Unable to fetch the legal summary right now.',
  sheetSpeakLawBtn: 'Have Pink Tikky read this legal summary',
  sheetVerifiedHeading: 'Verified Agencies & Primary Documents',
  sheetInAppBadge: 'Stays on News Page',
  sheetPreviewBtn: 'Preview Agency Info Here',
  sheetCopyLinkBtn: 'Copy Link',
  sheetCopiedLinkBtn: 'Link Copied',
  sheetPreviewLoading: 'Fetching official source summary in-app...',
  sheetPreviewError: 'Unable to load an in-app preview for this agency page.',
  sheetPreviewNetworkError: 'Network error while fetching the in-app document preview.',
  sheetContextTitle: 'Add Community Context Note',
  sheetContextPlaceholder: 'Add verified context or policy clarifications from official records...',
  sheetContextUrlPlaceholder: 'Optional supporting link (https://...)',
  sheetContextSubmitBtn: 'Save Context Note',
  sheetContextEmpty: 'No community context notes have been added to this story yet.',
  sheetContextRole: 'Community Fact-Check Contributor',
  sheetContextErrorFallback: 'Unable to save context note.',
  sheetErrataHint: 'Transparent revision log (original timestamp is never overwritten)',
  sheetErrataOpenBtn: 'Log Errata',
  sheetErrataCloseBtn: 'Close Form',
  sheetErrataReasonPlaceholder: 'Public explanation for this editorial correction *',
  sheetErrataSubmitBtn: 'Append to Errata Log',
  sheetErrataEmpty: (dateStr) =>
    `No post-publication corrections have been logged since first publication (${dateStr}).`,
  sheetErrataReasonLabel: 'Reason:',
  sheetErrataBeforeLabel: 'Before:',
  sheetErrataAfterLabel: 'After:',
  sheetErrataErrorFallback: 'Unable to log editorial correction.',
  sheetReturnBtn: 'Close & Return to Story',
  videoModalAria: (headline) => `Real Field News Clip: ${headline}`,
  videoModalEyebrow: 'VERIFIED FIELD NEWS FOOTAGE',
  videoModalCloseAria: 'Close field video modal',
  videoDurationPrefix: 'Duration',
  videoStopNarrationBtn: 'Stop Field Narration',
  videoPlayNarrationBtn: 'Listen to Field Briefing',
  videoOpenEvidenceBtn: 'Open Legal & Docs Sheet',
  videoCloseBtn: 'Close',
  videoNarrationFieldPrefix: 'Field report:',
  videoNarrationImagePrefix: 'Field documentary report for',
  composerAria: 'Submit & Publish Verified News Story (Journalists)',
  composerEyebrow: 'POPSOCIAL NEWSROOM · EDITORIAL DESK',
  composerTitle: 'Submit & Publish Verified Report',
  composerCloseAria: 'Close window',
  composerCategoryLabel: 'News Category *',
  composerBadgeLabel: 'Author Verification Badge *',
  composerBadgeVerified: 'Verified Journalist (VERIFIED_JOURNALIST)',
  composerBadgeDesk: 'Editorial Desk (EDITORIAL_DESK)',
  composerAuthorNameLabel: 'Journalist / Desk Name',
  composerAuthorTitleLabel: 'Role / Beat',
  composerDefaultAuthorTitle: 'Staff Journalist, PopSocial News',
  composerHeadlineLabel: 'Headline (Clear, Factual, Zero Click-Bait) *',
  composerHeadlinePlaceholder: 'Enter a clear, factual headline (minimum 12 characters)',
  composerDeckLabel: 'Sub-Headline (Editorial Deck)',
  composerDeckPlaceholder: 'Concise supporting line beneath the main headline',
  composerSummaryLabel: 'Executive Summary *',
  composerSummaryPlaceholder: 'Summarize the core facts in 2–3 lines (minimum 24 characters)',
  composerBodyLabel: 'Full Report Body (Blank lines separate paragraphs) *',
  composerBodyPlaceholder:
    'Write a balanced report without exposing sensitive personal data under PDPA (minimum 80 characters)',
  composerQuoteLabel: 'Key Pull Quote (Optional)',
  composerQuotePlaceholder: 'Key statement directly attributed to an official record or interview',
  composerDailyCheckbox: 'Include in today’s curated Daily Edition',
  composerSourcesTitle: 'Primary Sources & Citations (At least 1 required) *',
  composerSourcesHint:
    'Publishing is blocked until at least one valid document title and verifiable URL are attached.',
  composerAddSourceBtn: 'Add Source',
  composerSourceItemLabel: (idx) => `Source #${idx}`,
  composerRemoveSourceBtn: 'Remove',
  composerSourceTitlePlaceholder: 'Document title / Official report / Interview *',
  composerSourceUrlPlaceholder: 'Source URL e.g. https://www.bot.or.th/... *',
  composerSourcePublisherPlaceholder: 'Publishing Agency (Optional)',
  composerComplianceTitle: 'Automated Legal, Media Ethics & PDPA Pre-Publish Check',
  composerCompliancePass: 'Ready to Publish',
  composerComplianceWarn: 'Ready (Review Warnings)',
  composerComplianceBlock: 'Blocked — Resolve Red Items',
  composerPublishNote:
    'Original publication timestamp (publishedAt) is immutable; later edits are logged publicly in the Errata Log.',
  composerCancelBtn: 'Cancel',
  composerSubmitBtn: 'Confirm & Publish to Archive',
  composerBlockedError:
    'Unable to publish yet. Please resolve the blocked legal/source items highlighted in red below.',
  switchToThaiAria: 'Switch to Thai',
  switchToEnglishAria: 'Switch to English',
  languageSwitchedAnnouncement: 'Switched PopSocial News language to English',
};

export function getNewsStrings(locale: NewsLocale): NewsLocaleStrings {
  return locale === 'en' ? EN_STRINGS : TH_STRINGS;
}

export function formatNewsEditorialDate(
  isoString: string,
  locale: NewsLocale,
  includeTime = true
): string {
  try {
    const date = new Date(isoString);
    if (locale === 'en') {
      const datePart = new Intl.DateTimeFormat('en-US', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(date);
      if (!includeTime) return datePart;
      const timePart = new Intl.DateTimeFormat('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(date);
      return `${datePart} at ${timePart}`;
    }
    const datePart = new Intl.DateTimeFormat('th-TH', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
    if (!includeTime) return datePart;
    const timePart = new Intl.DateTimeFormat('th-TH', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
    return `${datePart} เวลา ${timePart} น.`;
  } catch {
    return isoString;
  }
}

export function formatTodayHeaderDate(locale: NewsLocale): string {
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'th-TH', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
}

/**
 * Complete English editorial translations for all 6 curated seed stories so switching
 * PopSocial News to English produces a 100% English experience with zero mixed Thai text.
 */
interface ArticleEnglishOverride {
  authorName: string;
  authorTitle: string;
  headline: string;
  deck: string;
  summary: string;
  fullBody: string[];
  pullQuote?: string;
  coverImageCaption?: string;
  coverImageCredit?: string;
  sources: Record<string, { title: string; publisher?: string }>;
  relatedVideoClip?: {
    title: string;
    locationLabel?: string;
    caption?: string;
  };
  contextNotes?: Record<string, { authorName: string; authorRole: string; note: string }>;
  revisionHistory?: Record<
    string,
    { previousText: string; updatedText: string; reason: string; editorName: string }
  >;
}

const ENGLISH_ARTICLE_OVERRIDES: Record<string, ArticleEnglishOverride> = {
  '9a8b4f12-2d4e-4b31-a81c-7e51d0b2c101': {
    authorName: 'Nattapong Woramethakul',
    authorTitle: 'Senior Energy & Infrastructure Correspondent',
    headline:
      'Chao Phraya Smart Grid Modernization: A Turning Point for Household Energy Costs Over the Next Decade',
    deck: 'An in-depth review of the updated power development blueprint shows community battery storage and smart transmission lines can curb long-term utility volatility.',
    summary:
      'Energy regulators have opened public consultations on a 10-year Smart Grid investment framework designed to integrate household solar power into the main grid transparently with open cost auditing.',
    fullBody: [
      'A joint energy infrastructure task force has released its summary framework for modernizing the Chao Phraya basin smart grid, focusing on reducing transmission losses and giving households and mid-sized businesses fair access to connect rooftop solar panels paired with battery storage.',
      'According to the public consultation filing, managing peak electricity demand with digital smart meters and localized weather forecasting will reduce reliance on high-cost peaking plants that have driven variable fuel tariff fluctuations in recent years.',
      'Energy economists participating in the public hearings emphasized that long-term success depends not only on capital investment, but also on transparent grid-wheeling formulas and quarterly public disclosure of reserve margin data.',
      'PopSocial News editors verified the full public consultation record and confirmed that revised household net-billing buyback rules will enter formal review next quarter, with public feedback open through official channels.',
    ],
    pullQuote:
      'Energy security over the next decade is not measured by excessive idle reserves, but by grid flexibility and cost transparency citizens can verify.',
    coverImageCaption:
      'Field photograph: Smart grid substation and solar array along the Chao Phraya river basin before morning peak demand.',
    coverImageCredit: 'Photo by PopSocial News Photo Desk',
    sources: {
      'src-101-a': {
        title: '10-Year Smart Grid Modernization Public Consultation Blueprint (EPPO)',
        publisher: 'Energy Policy and Planning Office (EPPO)',
      },
      'src-101-b': {
        title: 'Energy Storage Cost & Open Grid Transmission Study (ERC Filing)',
        publisher: 'Energy Regulatory Commission of Thailand (ERC)',
      },
    },
    relatedVideoClip: {
      title: 'Field Clip: Inside the Smart Substation Voltage Control Room (02:15)',
      locationLabel: 'Bang Phlat District, Bangkok',
      caption:
        'Verified field report featuring technical commentary from on-site grid engineers.',
    },
    contextNotes: {
      'ctx-101-1': {
        authorName: 'Assoc. Prof. Dr. Pramote Chiewchan (Energy Peer Reviewer)',
        authorRole: 'Independent Electrical Engineering Scholar',
        note: 'Additional context: Current two-way net-billing installations still depend on local community transformer capacity and should be read alongside MEA and PEA transformer upgrade schedules.',
      },
    },
    revisionHistory: {
      'rev-101-1': {
        previousText:
          'Energy regulators have already approved the 10-year smart grid investment plan and will immediately revise electricity formulas next month.',
        updatedText:
          'Energy regulators have opened public consultations on a 10-year Smart Grid investment framework designed to integrate household solar power into the main grid transparently with open cost auditing.',
        reason:
          'Clarified official regulatory status: the framework is currently in public consultation rather than final approval.',
        editorName: 'Supawadee Siriwat (Managing Desk Editor)',
      },
    },
  },
  '4c2d8a35-9f61-4d8e-9b14-1a38e9c7f202': {
    authorName: 'Economy & Finance Desk',
    authorTitle: 'PopSocial News Editorial Desk',
    headline:
      'Understanding Thailand’s Household Debt Structure: Why Income Recovery Matters as Much as Interest Rates',
    deck: 'Latest quarterly financial stability statistics highlight slower new lending alongside persistent repayment pressure among independent workers.',
    summary:
      'Financial stability reports indicate that while household debt-to-GDP has begun stabilizing, liquidity pressure among lower- and middle-income earners still calls for long-term restructuring paired with skills and income growth.',
    fullBody: [
      'Recent financial stability and social outlook reports agree that Thailand’s household debt-to-GDP ratio is moderating under responsible lending guidelines, though loan quality in hire-purchase and personal credit segments still requires close monitoring.',
      'Economists point out that policy interest rate debates alone cannot resolve structural debt strain because many households experience slower income growth than living costs, particularly freelancers and micro-enterprises lacking formal collateral.',
      'Multiple agencies are now advancing transparent Open Data for Lending frameworks so disciplined borrowers with verified utility and digital payment histories can access fairer formal credit instead of informal lenders.',
    ],
    coverImageCaption:
      'Sathorn financial district in Bangkok during morning business hours amid ongoing household financial stability reviews.',
    coverImageCredit: 'Photo by PopSocial News Economy Desk',
    sources: {
      'src-202-a': {
        title: 'Financial Stability Report & Household Debt Statistics (Bank of Thailand)',
        publisher: 'Bank of Thailand (BOT)',
      },
      'src-202-b': {
        title: 'Thailand Social Outlook & Household Income Report (NESDC)',
        publisher: 'National Economic and Social Development Council (NESDC)',
      },
    },
    contextNotes: {
      'ctx-202-1': {
        authorName: 'Pimchanok Rattanakorn (Economic Fact-Check Editor)',
        authorRole: 'PopSocial News Data Verification Desk',
        note: 'Statistical note: Formal household debt figures reported by the Bank of Thailand exclude informal debt, which should be evaluated alongside National Statistical Office household surveys.',
      },
    },
  },
  '7e5f2c90-18ab-4e21-8c65-5f24b8a1d303': {
    authorName: 'Kannika Ekasit',
    authorTitle: 'Science & Industrial Technology Correspondent',
    headline:
      'Semiconductor Testing Labs & Green Data Centers: Building Thailand’s Next Generation of Engineers',
    deck: 'University-industry partnerships are expanding low-power chip testing facilities, yet a specialist shortage in circuit engineering persists.',
    summary:
      'Engineering universities and private manufacturers have launched joint semiconductor OSAT packaging-test curricula and energy-efficient data center standards to serve Southeast Asia’s electronics supply chain.',
    fullBody: [
      'Rapid growth in regional data centers and power electronics is encouraging Thailand to move up the value chain from basic assembly toward high-precision wafer testing and chip power-management engineering.',
      'Workforce projections indicate tens of thousands of specialists in cleanroom quality control, wafer testing, and green data center energy management will be needed over the next five years, outpacing current annual graduate supply.',
      'A new hands-on model piloted this year embeds university laboratories directly inside active testing facilities so third-year students practice signal analysis and green energy standards before graduation, cutting onboarding time nearly in half.',
    ],
    coverImageCaption:
      'Engineers inspecting silicon wafers and power-control boards inside an industrial-grade testing laboratory.',
    coverImageCredit: 'Photo by Kannika Ekasit / PopSocial News',
    sources: {
      'src-303-a': {
        title: 'Advanced Electronics & Semiconductor Investment Outlook (BOI)',
        publisher: 'Thailand Board of Investment (BOI)',
      },
      'src-303-b': {
        title: 'High-Technology Workforce Development Plan (MHESI)',
        publisher: 'Ministry of Higher Education, Science, Research and Innovation',
      },
    },
    revisionHistory: {
      'rev-303-1': {
        previousText:
          'The initiative aims to fabricate 3-nanometer advanced processors domestically within five years.',
        updatedText:
          'Engineering universities and private manufacturers have launched joint semiconductor OSAT packaging-test curricula and energy-efficient data center standards to serve Southeast Asia’s electronics supply chain.',
        reason:
          'Refined technical scope to accurately reflect domestic OSAT testing and power electronics specialization rather than 3nm wafer foundry fabrication.',
        editorName: 'Kannika Ekasit',
      },
    },
  },
  '2f9c7e41-5b13-4a92-b077-8d43c6e9a404': {
    authorName: 'Arisa Charoenpong',
    authorTitle: 'Urban Planning, Environment & Living Correspondent',
    headline:
      'Green Walkways Connected to Rail Transit: Urban Design Lessons Cutting Street Heat and Commute Costs',
    deck: 'Public space surveys around mass-transit stations show tree-shaded, wheelchair-accessible walkways significantly boost daily walking.',
    summary:
      'Urban health research demonstrates that shaded pedestrian corridors and planted skywalks around rail stations cut short-hop feeder fares while reducing dense urban street heat by an average of 2–3°C.',
    fullBody: [
      'Over the past year, urban links connecting rail stations to residential neighborhoods and parks have evolved beyond bare concrete overpasses into shaded green corridors with wheelchair ramps and resting benches for older adults.',
      'Field data from urban design researchers shows that when the 400–800 meter walk radius around a station offers level surfaces, safe lighting, and canopy shade, commuters consistently choose walking over short motorbike or shuttle rides, saving hundreds of baht monthly.',
      'Community medicine specialists emphasize that safe, low-heat daily walking is one of the most cost-effective preventive public health investments for an aging society.',
    ],
    coverImageCaption:
      'Planted elevated walkway linking a mass-transit rail station and city park in the morning, designed for all ages and mobility needs.',
    coverImageCredit: 'Photo by Arisa Charoenpong / PopSocial News',
    sources: {
      'src-404-a': {
        title: 'Urban Walkability Index & Green Corridor Report (UddC)',
        publisher: 'Urban Design and Development Center (UddC)',
      },
      'src-404-b': {
        title: 'Healthy Cities & Urban Heat Island Mitigation Guidelines (WHO)',
        publisher: 'World Health Organization (WHO)',
      },
    },
  },
  '5d1a6b78-3c09-4f54-9e22-3b71a4d0e505': {
    authorName: 'Public Policy & Digital Law Desk',
    authorTitle: 'PopSocial News Editorial Desk',
    headline:
      'Raising Personal Data Protection (PDPA) Standards in Digital Services: Core Rights Every User Should Know',
    deck: 'Updated transparency guidelines emphasize plain-language consent, mandatory 72-hour breach alerts, and the right to delete unnecessary records.',
    summary:
      'The Personal Data Protection Committee has published updated transparency guidelines for digital platforms so citizens clearly understand why data is collected and can prevent excessive tracking.',
    fullBody: [
      'As public services and everyday finance shift almost entirely into mobile apps, data protection regulators are reinforcing Data Minimization—requiring platforms to explain collection purposes in plain language rather than burying terms in dense legal walls.',
      'A key safeguard highlighted in the guidelines is the mandatory 72-hour personal data breach notification window, enabling citizens to lock financial accounts quickly, alongside the right to inspect or withdraw consent without losing essential access.',
      'Technology law experts note that lasting digital trust comes from Privacy by Design architecture rather than collecting maximum user data.',
    ],
    sources: {
      'src-505-a': {
        title: 'Personal Data Protection Act B.E. 2562 Compliance Guidelines (PDPC)',
        publisher: 'Office of the Personal Data Protection Committee (PDPC)',
      },
      'src-505-b': {
        title: 'Electronic Transaction Trust & Security Standards (ETDA)',
        publisher: 'Electronic Transactions Development Agency (ETDA)',
      },
    },
  },
  '8b3e9d24-6a42-4c18-a903-9c12f5e7b606': {
    authorName: 'Somchai Wattanakul',
    authorTitle: 'Agriculture & Regional Economy Correspondent',
    headline:
      'Regional Cold-Chain Logistics & Precision Farming: How Thai Farmers Are Adapting to Shifting Seasons',
    deck: 'Pilot agricultural cooperatives cut post-harvest produce losses by over 25% using solar-powered cold rooms and direct market data.',
    summary:
      'Community cold-chain infrastructure paired with hyper-local weather forecasts helps farmers preserve fresh produce quality and secure steadier export pricing despite temperature swings.',
    fullBody: [
      'Post-harvest spoilage has long been a hidden cost weighing down farm incomes, especially for temperature-sensitive fresh fruits and vegetables. Recent evaluations across northern and eastern cooperatives show mid-sized solar cold rooms near collection points extend shelf life and sharply cut transit damage.',
      'Alongside cooling infrastructure, connecting direct buyer demand data and farm-to-table traceability lets growers schedule harvests accurately and avoid seasonal market gluts.',
      'Agricultural economists agree that sustained green credit for community-level cold storage can help rural producers move from volatile raw commodities into higher-value, reliable food supply chains.',
    ],
    sources: {
      'src-606-a': {
        title: 'Agricultural Economy Outlook & Post-Harvest Management Report (OAE)',
        publisher: 'Office of Agricultural Economics (OAE)',
      },
      'src-606-b': {
        title: 'Food Security & Post-Harvest Loss Reduction in Asia (FAO)',
        publisher: 'Food and Agriculture Organization (FAO)',
      },
    },
    contextNotes: {
      'ctx-606-1': {
        authorName: 'Wichai Pongpanich (Cooperative Representative)',
        authorRole: 'Field Stakeholder Contributor',
        note: 'Field note: A major ongoing cost for solar cold rooms is battery bank replacement after year five, so cooperatives should establish a shared maintenance reserve from year one.',
      },
    },
  },
};

/**
 * Returns an article localized cleanly for the active NewsLocale ('th' | 'en').
 * Guarantees 100% English content for all seed stories in English mode with zero Thai leakage.
 */
export function getLocalizedNewsArticle(article: NewsArticle, locale: NewsLocale): NewsArticle {
  if (locale === 'th') return article;
  const en = ENGLISH_ARTICLE_OVERRIDES[article.id];
  if (!en) return article;

  return {
    ...article,
    authorName: en.authorName,
    authorTitle: en.authorTitle,
    headline: en.headline,
    deck: en.deck,
    summary: en.summary,
    fullBody: en.fullBody,
    pullQuote: en.pullQuote ?? article.pullQuote,
    coverImageCaption: en.coverImageCaption ?? article.coverImageCaption,
    coverImageCredit: en.coverImageCredit ?? article.coverImageCredit,
    sources: article.sources.map((src) => {
      const override = en.sources[src.id];
      return override
        ? { ...src, title: override.title, publisher: override.publisher ?? src.publisher }
        : src;
    }),
    relatedVideoClip: article.relatedVideoClip
      ? {
          ...article.relatedVideoClip,
          title: en.relatedVideoClip?.title ?? article.relatedVideoClip.title,
          locationLabel:
            en.relatedVideoClip?.locationLabel ?? article.relatedVideoClip.locationLabel,
          caption: en.relatedVideoClip?.caption ?? article.relatedVideoClip.caption,
        }
      : undefined,
    contextNotes: article.contextNotes.map((ctx) => {
      const override = en.contextNotes?.[ctx.id];
      return override
        ? {
            ...ctx,
            authorName: override.authorName,
            authorRole: override.authorRole,
            note: override.note,
          }
        : ctx;
    }),
    revisionHistory: article.revisionHistory.map((rev) => {
      const override = en.revisionHistory?.[rev.id];
      return override
        ? {
            ...rev,
            previousText: override.previousText,
            updatedText: override.updatedText,
            reason: override.reason,
            editorName: override.editorName,
          }
        : rev;
    }),
  };
}
