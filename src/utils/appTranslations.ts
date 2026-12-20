import type {
  EcosystemPillarId,
  HubCardRouteId,
  PopSocialRouteId,
  QuickToolId,
} from '../types/popsocial';
import type { ContentLanguageCode } from './contentTranslation';

export interface AppUITranslation {
  // Top-level & Shared Chrome
  accessibility: string;
  accessibilityFull: string;
  home: string;
  ideas: string;
  aiConcierge: string;
  notifications: string;
  profile: string;
  backToHome: string;
  backToHub: string;
  search: string;
  markAllRead: string;
  recentNotifications: string;
  close: string;
  selectAppLanguage: string;
  languageSwitchedPrefix: string;
  superEcosystemHub: string;
  corePillarsLabel: string;
  popSocialMenuLabel: string;
  fourPillarsCount: string;
  updatedFromFourPillars: string;

  // 360 Portal
  portalTitle: string;
  portalSlides: Array<{ title: string; subtitle: string }>;

  // 4 Ecosystem Pillars (Full localization — zero mixed untranslated subtitles)
  pillars: Record<
    EcosystemPillarId,
    {
      subtitle: string;
      shortLabel: string;
      description: string;
      statusNote: string;
    }
  >;

  // Home Modals
  conciergeSubtitle: string;
  conciergePrimaryServices: string;
  conciergeShortcuts: string;
  conciergeOpenStudioTitle: string;
  conciergeOpenStudioDesc: string;
  conciergeOpenAccessibilityBtn: string;
  ideasModalTitle: string;
  ideasModalSubtitle: string;
  ideasCardFeedTitle: string;
  ideasCardFeedDesc: string;
  ideasCardStudioTitle: string;
  ideasCardStudioDesc: string;

  // PopSocial Hub
  welcomeToPopSocial: string;
  chooseDestination: string;
  voiceCommandLabel: string;
  voiceCommandShort: string;
  accessibilityAssistTitle: string;
  disabilityModeLabel: string;
  disabilityModeDesc: string;
  textScaleBtn: string;
  liveCaptionsBtn: string;
  signLanguageBtn: string;
  quickToolsHeading: string;

  // PopSocial 5 Menu Items
  menuItems: Record<PopSocialRouteId, { label: string; subtitle: string }>;

  // PopSocial 4 Hub Cards
  hubCards: Record<
    HubCardRouteId,
    {
      title: string;
      subtitle: string;
      description: string;
      badgeText: string;
      buttonText: string;
      voicePromptHint: string;
    }
  >;

  // Quick Tools
  quickTools: Record<QuickToolId, { label: string; description: string }>;

  // Notifications seed translations
  notificationsSeed: Record<string, { title: string; detail: string; timeAgo: string }>;

  // Accessibility Overlays & Voice
  liveCaptionsHeader: string;
  readAloudLabel: string;
  signLanguageHeader: string;
  signLanguageModelName: string;
  signLanguageTranslatingPrefix: string;
  voiceModalTitle: string;
  voiceModalSubtitle: string;
  voiceListening: string;
  voiceTapToSpeak: string;
  voicePopularHeading: string;
  voiceNotSupported: string;
  voiceListeningHint: string;
  voiceErrorHint: string;
  voicePermissionHint: string;
  settingsTitle: string;
  settingsSubtitle: string;
  textSizeHeading: string;
  textSizeNormal: string;
  textSizeLarge: string;
  textSizeXLarge: string;
  statusOn: string;
  statusOff: string;
  testScreenReaderBtn: string;
  testScreenReaderSample: string;
  searchPlaceholder: string;
  searchNoResultsPrefix: string;

  // Accessibility Announcements & Captions
  welcomeCaption: string;
  disabilityOnCaption: string;
  disabilityOffCaption: string;
  scaleNormalCaption: string;
  scaleLargeCaption: string;
  scaleXLargeCaption: string;
  captionsOnCaption: string;
  captionsOffCaption: string;
  signOnCaption: string;
  signOffCaption: string;

  // SubSectionView
  enterPopSocialHub: string;
  openedViaQuickTool: string;
  subCard1Title: string;
  subCard1Desc: string;
  subCard2Title: string;
  subCard2Desc: string;
  subCard3Title: string;
  subCard3Desc: string;

  // Feed Translation & Link Preview UI labels
  translateToPrefix: string;
  translatingToPrefix: string;
  viewOriginal: string;
  originalShort: string;
  translatedToLabel: string;
  chooseTextLangHeading: string;
  chooseAudioLangHeading: string;
  listenTranslatedAudioHint: string;
  originalAudioOption: string;
  originalAudioShort: string;
  audioShortPrefix: string;
  musicTextOnlyNotice: string;
  translateMusicLyricsBtn: string;
  translateImageCaptionBtn: string;
  imageDescriptionLabel: string;
  linkPreviewLoading: string;
  linkPreviewOpenExternal: string;
  linkPreviewRemove: string;
  linkPreviewDetectedBadge: string;
  feedCreatePostPlaceholder: string;
  feedPublishBtn: string;
}

const TH: AppUITranslation = {
  accessibility: 'การเข้าถึง',
  accessibilityFull: '♿ การเข้าถึง',
  home: 'หน้าแรก',
  ideas: 'ไอเดียเสริม',
  aiConcierge: 'ผู้ช่วย AI',
  notifications: 'แจ้งเตือน',
  profile: 'โปรไฟล์',
  backToHome: 'กลับหน้าแรก UniSociety',
  backToHub: 'กลับสู่ PopSocial Hub',
  search: 'ค้นหา',
  markAllRead: 'อ่านทั้งหมด',
  recentNotifications: 'การแจ้งเตือนล่าสุด',
  close: 'ปิด',
  selectAppLanguage: 'เลือกภาษาทั้งแอป',
  languageSwitchedPrefix: 'เปลี่ยนภาษาแอปเป็น',
  superEcosystemHub: 'ศูนย์รวมระบบนิเวศอัจฉริยะ',
  corePillarsLabel: '4 เสาหลักระบบนิเวศ',
  popSocialMenuLabel: 'เมนู PopSocial',
  fourPillarsCount: '4 เสาหลัก',
  updatedFromFourPillars: 'อัปเดตล่าสุดจากทั้ง 4 เสาหลัก',

  portalTitle: 'พอร์ทัลเสมือนจริง 360°',
  portalSlides: [
    { title: 'ลานเมืองอัจฉริยะ UniSociety', subtitle: 'พื้นที่จำลองเมืองอัจฉริยะ 360 องศา เชื่อมต่อทั้ง 4 เสาหลัก' },
    { title: 'เวที PopSocial 360°', subtitle: 'สตูดิโอไลฟ์สตรีมและคอมมูนิตี้ครีเอเตอร์ 360°' },
    { title: 'ศูนย์การค้า Pi Modern Trade', subtitle: 'เดินชมโชว์รูมสินค้าและห้างสรรพสินค้าเสมือนจริง 360°' },
    { title: 'ศูนย์โลจิสติกส์ PiLogis 360°', subtitle: 'ศูนย์กระจายสินค้าอัจฉริยะเชื่อมต่อเส้นทางทั่วโลก' },
    { title: 'แกลเลอรี Pi Pro & Asset', subtitle: 'ห้องรับรองบริการมืออาชีพและแกลเลอรีสินทรัพย์มูลค่าสูง' },
  ],

  pillars: {
    popsocial: {
      subtitle: '(โซเชียลและไลฟ์เพื่อผู้คน)',
      shortLabel: 'โซเชียล & ไลฟ์คอมมูนิตี้',
      description: 'พื้นที่สร้างสรรค์คอนเทนต์ PopClips, สตูดิโอ, ห้องแชท และประชุมออนไลน์',
      statusNote: 'เสาหลักที่ 1 · โซเชียลและไลฟ์เพื่อผู้คน',
    },
    'modern-trade': {
      subtitle: '(ศูนย์การค้าระดับโลก)',
      shortLabel: 'ศูนย์การค้าสมัยใหม่ระดับโลก',
      description: 'ศูนย์รวมร้านค้า สินค้าคุณภาพ และห้างสรรพสินค้าดิจิทัลบนเครือข่าย Pi',
      statusNote: 'เสาหลักที่ 2 · ศูนย์การค้าระดับโลก',
    },
    logistics: {
      subtitle: '(โลจิสติกส์ระดับโลก)',
      shortLabel: 'ระบบขนส่งและโลจิสติกส์ระดับโลก',
      description: 'เครือข่ายจัดส่งสินค้าทางอากาศและภาคพื้นดิน ติดตามสถานะพัสดุแบบเรียลไทม์',
      statusNote: 'เสาหลักที่ 3 · โลจิสติกส์ระดับโลก',
    },
    'pro-assets': {
      subtitle: '(บริการมืออาชีพและสินทรัพย์มูลค่าสูง)',
      shortLabel: 'บริการมืออาชีพและสินทรัพย์มูลค่าสูง',
      description: 'ศูนย์บริการผู้เชี่ยวชาญ อสังหาริมทรัพย์ และการดูแลสินทรัพย์มูลค่าสูงอย่างปลอดภัย',
      statusNote: 'เสาหลักที่ 4 · บริการมืออาชีพและสินทรัพย์มูลค่าสูง',
    },
  },

  conciergeSubtitle: 'ผู้ช่วยนำทางอัจฉริยะ UniSociety',
  conciergePrimaryServices: 'บริการหลักของระบบนิเวศ (เข้าถึงทันที)',
  conciergeShortcuts: 'ทางลัดสร้างสรรค์และการเข้าถึง',
  conciergeOpenStudioTitle: 'เข้าสู่ Pop Studio ทันที',
  conciergeOpenStudioDesc: 'ตัดต่อวิดีโอ ปรับฟิลเตอร์ และสร้างคอนเทนต์ AI',
  conciergeOpenAccessibilityBtn: 'ตั้งค่าการเข้าถึง & เสียงอ่าน',
  ideasModalTitle: 'ไอเดียเสริม & ไฮไลต์ไลฟ์สตรีม',
  ideasModalSubtitle: 'แรงบันดาลใจคอนเทนต์และกิจกรรมสดจากชุมชน UniSociety',
  ideasCardFeedTitle: 'PopClips & ไลฟ์สตรีมยอดนิยม',
  ideasCardFeedDesc: 'เข้าชมฟีดคลิปสั้น สตอรี่ และห้องไลฟ์ใน PopSocial',
  ideasCardStudioTitle: 'สร้างคลิปด้วย AI ใน Pop Studio',
  ideasCardStudioDesc: 'เริ่มตัดต่อวิดีโอ ปรับฟิลเตอร์ และสั่งตัดต่อด้วยเสียง',

  welcomeToPopSocial: 'ยินดีต้อนรับสู่ PopSocial',
  chooseDestination: 'เลือกหน้าต่างที่คุณต้องการเข้าถึง:',
  voiceCommandLabel: 'สั่งงานด้วยเสียง',
  voiceCommandShort: '🎙️ สั่งด้วยเสียง',
  accessibilityAssistTitle: 'โหมดช่วยเหลือและการเข้าถึง',
  disabilityModeLabel: 'เปิดโหมดผู้พิการ',
  disabilityModeDesc: 'เพิ่มขนาดปุ่มกด เปิดคำบรรยายสด และอ่านข้อความเมื่อนำทาง',
  textScaleBtn: '🔤 ขยายตัวอักษร',
  liveCaptionsBtn: '💬 คำบรรยายสด',
  signLanguageBtn: '🤟 ล่ามภาษามือ / AI',
  quickToolsHeading: 'เครื่องมือด่วน & บริการช่วยเหลือ',

  menuItems: {
    hub: { label: 'หน้าหลัก', subtitle: 'ศูนย์กลาง PopSocial' },
    feed: { label: 'หน้าฟีด', subtitle: 'คลิปสั้นและสตอรี่' },
    news: { label: 'ข่าวคุณภาพ', subtitle: 'PopSocial News' },
    studio: { label: 'Pop Studio', subtitle: 'หน้าแต่งคลิป' },
    chat: { label: 'แชท & ประชุม', subtitle: 'ห้องแชทและประชุม' },
    profile: { label: 'โปรไฟล์', subtitle: 'โปรไฟล์ของฉัน' },
  },

  hubCards: {
    feed: {
      title: 'หน้าฟีดหลัก',
      subtitle: 'คลิปสั้นและสตอรี่',
      description: 'ดูโพสต์, สตอรี่, คลิปสั้น PopClips และอัปเดตเรื่องราวจากเพื่อนๆ',
      badgeText: '🔊 รองรับเสียงอ่าน',
      buttonText: 'เข้าสู่หน้าฟีด →',
      voicePromptHint: 'เปิดหน้าฟีดหลัก',
    },
    profile: {
      title: 'โปรไฟล์ของฉัน',
      subtitle: 'จัดการข้อมูลและสถิติ',
      description: 'จัดการโพสต์, สถิติแดชบอร์ด, รายละเอียดส่วนตัว และลิงก์แชร์',
      badgeText: '🔊 รองรับเสียงอ่าน',
      buttonText: 'ดูโปรไฟล์ →',
      voicePromptHint: 'เปิดโปรไฟล์ของฉัน',
    },
    studio: {
      title: 'Pop Studio',
      subtitle: 'หน้าแต่งคลิป',
      description: 'ตัดต่อวิดีโอ, ใช้ AI ช่วยแต่งคลิป, ปรับผิว/ฟิลเตอร์ และอัปโหลดคลิป',
      badgeText: '🎙️ สั่งตัดต่อด้วยเสียง',
      buttonText: 'เข้าสู่สตูดิโอ →',
      voicePromptHint: 'เข้าสู่ Pop Studio',
    },
    chat: {
      title: 'ห้องแชท & ประชุม',
      subtitle: 'PopChat & PopMeet',
      description: 'ห้องแชทกลุ่ม, โทรกลุ่ม, ประชุมทีม และแปลภาษาอัตโนมัติ',
      badgeText: '🤟 คำบรรยายสด & ล่าม AI',
      buttonText: 'เข้าสู่แชท →',
      voicePromptHint: 'เปิดห้องแชทและประชุม',
    },
  },

  quickTools: {
    'new-clip': { label: '▶️ สร้างคลิปใหม่', description: 'เริ่มโปรเจกต์ตัดต่อ PopClips พร้อมคำสั่งเสียง' },
    'schedule-meeting': { label: '📅 นัดหมายประชุม', description: 'สร้างห้อง PopMeet พร้อมคำบรรยายสดและแปลภาษา' },
    'latest-stats': { label: '📈 สถิติล่าสุด', description: 'ตรวจสอบยอดการเข้าถึงและสถิติครีเอเตอร์ล่าสุด' },
    'accessibility-settings': { label: '♿ ตั้งค่าการเข้าถึง', description: 'ปรับขนาดตัวอักษร เสียงอ่าน คำบรรยายสด และล่ามภาษามือ AI' },
  },

  notificationsSeed: {
    'notif-1': {
      title: 'คลิป PopClips ของคุณกำลังมาแรง',
      detail: 'มีผู้รับชมเพิ่มขึ้นจากชุมชน UniSociety ในช่วงชั่วโมงที่ผ่านมา',
      timeAgo: '5 นาทีที่แล้ว',
    },
    'notif-2': {
      title: 'ห้องประชุมทีมครีเอเตอร์ PopMeet',
      detail: 'เปิดใช้งานคำบรรยายสดและแปลภาษาอัตโนมัติพร้อมแล้ว',
      timeAgo: '24 นาทีที่แล้ว',
    },
    'notif-3': {
      title: 'สรุปสถิติโปรไฟล์รายสัปดาห์',
      detail: 'ดูภาพรวมผู้ติดตาม 6.7 พัน คน และการมีส่วนร่วมล่าสุด',
      timeAgo: '2 ชั่วโมงที่แล้ว',
    },
  },

  liveCaptionsHeader: '💬 คำบรรยายสด (Live Captions)',
  readAloudLabel: 'อ่านคำบรรยายออกเสียง',
  signLanguageHeader: '🤟 ล่ามภาษามือ / AI',
  signLanguageModelName: 'ล่ามภาษามือ AI (ภาษาไทย)',
  signLanguageTranslatingPrefix: 'กำลังแปลข้อความปัจจุบัน:',
  voiceModalTitle: '🎙️ สั่งงานด้วยเสียง',
  voiceModalSubtitle: 'พูดคำสั่งในภาษาที่เลือก หรือแตะคำสั่งลัดเพื่อนำทางใน PopSocial',
  voiceListening: 'กำลังฟังเสียงของคุณ...',
  voiceTapToSpeak: 'แตะปุ่มไมโครโฟนเพื่อเริ่มพูด',
  voicePopularHeading: 'คำสั่งเสียงยอดนิยม (แตะเพื่อทดสอบทันที)',
  voiceNotSupported: 'เบราว์เซอร์นี้ไม่รองรับไมโครโฟนโดยตรง กรุณาแตะคำสั่งด่วนด้านล่าง',
  voiceListeningHint: 'กำลังฟังคำสั่งเสียงของคุณ...',
  voiceErrorHint: 'ไม่สามารถรับเสียงได้ในขณะนี้ สามารถแตะเลือกคำสั่งด่วนด้านล่างแทนได้',
  voicePermissionHint: 'กรุณาอนุญาตการใช้ไมโครโฟน หรือแตะเลือกคำสั่งด่วนด้านล่าง',
  settingsTitle: '♿ ตั้งค่าการเข้าถึง',
  settingsSubtitle: 'ปรับแต่งประสบการณ์ใช้งานให้เหมาะกับอุปกรณ์และการรับรู้ของคุณ',
  textSizeHeading: '🔤 ขนาดตัวอักษร',
  textSizeNormal: 'ปกติ (100%)',
  textSizeLarge: 'ใหญ่ (112%)',
  textSizeXLarge: 'ใหญ่พิเศษ (125%)',
  statusOn: 'เปิด',
  statusOff: 'ปิด',
  testScreenReaderBtn: '🔊 ทดสอบเสียงอ่านหน้าจอ',
  testScreenReaderSample: 'ยินดีต้อนรับสู่ PopSocial สำหรับผู้ใช้งานทุกคน รองรับเสียงอ่าน คำสั่งเสียง คำบรรยายสด และล่ามภาษามือ เอไอ',
  searchPlaceholder: 'ค้นหา หน้าฟีด, Pop Studio, ห้องแชท, โปรไฟล์ หรือเครื่องมือ...',
  searchNoResultsPrefix: 'ไม่พบรายการที่ตรงกับ',

  welcomeCaption: 'ยินดีต้อนรับสู่ UniSociety และ PopSocial — เลือกหน้าต่างที่คุณต้องการเข้าถึง',
  disabilityOnCaption: 'เปิดโหมดช่วยเหลือและการเข้าถึงแล้ว พร้อมเสียงอ่านและคำบรรยายสด',
  disabilityOffCaption: 'ปิดโหมดผู้พิการแล้ว กลับสู่การแสดงผลมาตรฐาน',
  scaleNormalCaption: 'ขนาดตัวอักษรปกติ (100%)',
  scaleLargeCaption: 'ขยายตัวอักษรระดับกลาง (112%)',
  scaleXLargeCaption: 'ขยายตัวอักษรระดับใหญ่พิเศษ (125%)',
  captionsOnCaption: 'เปิดใช้งานคำบรรยายสดแล้ว',
  captionsOffCaption: 'ปิดคำบรรยายสดแล้ว',
  signOnCaption: 'เปิดใช้งานล่ามภาษามือ AI พร้อมแสดงคำอธิบายท่าทางแล้ว',
  signOffCaption: 'ปิดล่ามภาษามือ AI แล้ว',

  enterPopSocialHub: 'เข้าสู่ PopSocial Hub',
  openedViaQuickTool: 'เปิดผ่านเครื่องมือด่วนพร้อมใช้งาน',
  subCard1Title: 'โครงสร้างพร้อมเชื่อมต่อ',
  subCard1Desc: 'รองรับการขยายหน้าจอเต็มรูปแบบทั้งมือถือ แท็บเล็ต เดสก์ท็อป และ Smart TV',
  subCard2Title: 'รองรับการเข้าถึงทุกโหมด',
  subCard2Desc: 'เชื่อมต่อคำสั่งเสียง ขยายตัวอักษร คำบรรยายสด และล่ามภาษามือ AI ต่อเนื่อง',
  subCard3Title: 'พร้อมเชื่อมต่อบริการครบวงจร',
  subCard3Desc: 'รองรับการผูกสิทธิ์ Pi Authentication และสถานะยืนยันตัวตนอย่างปลอดภัย',

  translateToPrefix: 'แปลเป็น',
  translatingToPrefix: 'กำลังแปลเป็น',
  viewOriginal: 'ดูต้นฉบับ',
  originalShort: 'ต้นฉบับ',
  translatedToLabel: 'แปลเป็น',
  chooseTextLangHeading: 'แปลข้อความเป็นภาษา',
  chooseAudioLangHeading: 'ภาษาเสียงวิดีโอ (เลือกอิสระ)',
  listenTranslatedAudioHint: 'ฟังเสียงแปลในภาษาที่ต้องการ',
  originalAudioOption: 'เสียงต้นฉบับ (Original)',
  originalAudioShort: 'เสียงต้นฉบับ',
  audioShortPrefix: 'เสียง',
  musicTextOnlyNotice: 'เพลงต้นฉบับเล่นต่อเนื่อง • แสดงคำแปลเฉพาะข้อความ/เนื้อเพลง',
  translateMusicLyricsBtn: 'แปลเนื้อเพลง/ข้อความ',
  translateImageCaptionBtn: 'แปลข้อความรูปภาพ',
  imageDescriptionLabel: 'คำอธิบายภาพ',
  linkPreviewLoading: 'กำลังดึงตัวอย่างลิงก์และสื่อ...',
  linkPreviewOpenExternal: 'เปิดลิงก์ต้นทาง',
  linkPreviewRemove: 'ลบตัวอย่างลิงก์',
  linkPreviewDetectedBadge: 'พบลิงก์อัตโนมัติ',
  feedCreatePostPlaceholder: 'คุณกำลังคิดอะไรอยู่ หรือวางลิงก์วิดีโอ/เว็บไซต์ได้เลย...',
  feedPublishBtn: 'โพสต์',
};

const EN: AppUITranslation = {
  accessibility: 'Access',
  accessibilityFull: '♿ Accessibility',
  home: 'Home',
  ideas: 'Ideas',
  aiConcierge: 'AI Concierge',
  notifications: 'Alerts',
  profile: 'Profile',
  backToHome: 'Back to UniSociety Home',
  backToHub: 'Back to PopSocial Hub',
  search: 'Search',
  markAllRead: 'Mark all read',
  recentNotifications: 'Recent Notifications',
  close: 'Close',
  selectAppLanguage: 'App Language',
  languageSwitchedPrefix: 'App language switched to',
  superEcosystemHub: 'Super-Ecosystem Hub',
  corePillarsLabel: '4 Core Ecosystem Pillars',
  popSocialMenuLabel: 'PopSocial Menu',
  fourPillarsCount: '4 Pillars',
  updatedFromFourPillars: 'Latest updates across all 4 pillars',

  portalTitle: '360° Immersive Portal',
  portalSlides: [
    { title: 'UniSociety Eco-City Plaza', subtitle: '360° smart eco-city connecting all 4 ecosystem pillars' },
    { title: 'PopSocial Immersive Stage', subtitle: '360° livestream studio and creator community' },
    { title: 'Pi Modern Trade Global Mall', subtitle: 'Explore 360° virtual showrooms and global flagship stores' },
    { title: 'PiLogis Smart Cargo Hub', subtitle: 'Intelligent logistics hub linking global routes' },
    { title: 'Pi Pro & Asset Gallery', subtitle: 'Private advisory lounge and high-value asset gallery' },
  ],

  pillars: {
    popsocial: {
      subtitle: '(Human-First Social & Live)',
      shortLabel: 'Social & Live Community',
      description: 'Creative hub for PopClips, Studio, group chat, and live meetings',
      statusNote: 'Pillar 1 · Human-First Social & Live',
    },
    'modern-trade': {
      subtitle: '(Global Mall)',
      shortLabel: 'Global Modern Trade',
      description: 'Curated stores, quality products, and digital global mall on Pi Network',
      statusNote: 'Pillar 2 · Global Mall',
    },
    logistics: {
      subtitle: '(Global Logistics)',
      shortLabel: 'Global Delivery & Logistics',
      description: 'Air & ground shipping network with real-time parcel tracking',
      statusNote: 'Pillar 3 · Global Logistics',
    },
    'pro-assets': {
      subtitle: '(Pro Services & High-Value Assets)',
      shortLabel: 'Pro Services & Assets',
      description: 'Verified specialists, real estate, and secure high-value asset services',
      statusNote: 'Pillar 4 · Pro Services & High-Value Assets',
    },
  },

  conciergeSubtitle: 'UniSociety Smart Navigation Assistant',
  conciergePrimaryServices: 'Core Ecosystem Services (Instant Access)',
  conciergeShortcuts: 'Creative & Accessibility Shortcuts',
  conciergeOpenStudioTitle: 'Open Pop Studio Now',
  conciergeOpenStudioDesc: 'Edit videos, apply filters, and create AI content',
  conciergeOpenAccessibilityBtn: 'Accessibility & Voice Reader Settings',
  ideasModalTitle: 'Extra Ideas & Live Highlights',
  ideasModalSubtitle: 'Content inspiration and live community activities on UniSociety',
  ideasCardFeedTitle: 'Trending PopClips & Livestreams',
  ideasCardFeedDesc: 'Explore short videos, stories, and live rooms on PopSocial',
  ideasCardStudioTitle: 'Create AI Clips in Pop Studio',
  ideasCardStudioDesc: 'Edit clips, apply filters, and use voice commands',

  welcomeToPopSocial: 'Welcome to PopSocial',
  chooseDestination: 'Choose where you would like to go:',
  voiceCommandLabel: 'Voice Command',
  voiceCommandShort: '🎙️ Voice Command',
  accessibilityAssistTitle: 'Accessibility Assist',
  disabilityModeLabel: 'Assistive Mode',
  disabilityModeDesc: 'Enlarge controls, enable live captions, and speak navigation cues',
  textScaleBtn: '🔤 Larger Text',
  liveCaptionsBtn: '💬 Live Captions',
  signLanguageBtn: '🤟 Sign Language AI',
  quickToolsHeading: 'Quick Tools & Assist Services',

  menuItems: {
    hub: { label: 'Home', subtitle: 'PopSocial Hub' },
    feed: { label: 'Feed', subtitle: 'PopClips & Stories' },
    news: { label: 'News', subtitle: 'PopSocial News' },
    studio: { label: 'Pop Studio', subtitle: 'Video Creator' },
    chat: { label: 'Chat & Meet', subtitle: 'PopChat & PopMeet' },
    profile: { label: 'Profile', subtitle: 'My Profile' },
  },

  hubCards: {
    feed: {
      title: 'Main Feed',
      subtitle: 'PopClips & Stories',
      description: 'Browse posts, stories, PopClips short videos, and updates from friends',
      badgeText: '🔊 Voice Reader Ready',
      buttonText: 'Open Feed →',
      voicePromptHint: 'Open Main Feed',
    },
    profile: {
      title: 'My Profile',
      subtitle: 'Profile & Insights',
      description: 'Manage posts, creator dashboard stats, personal bio, and share links',
      badgeText: '🔊 Voice Reader Ready',
      buttonText: 'View Profile →',
      voicePromptHint: 'Open My Profile',
    },
    studio: {
      title: 'Pop Studio',
      subtitle: 'Video Editor',
      description: 'Edit videos, enhance with AI, apply beauty filters, and publish clips',
      badgeText: '🎙️ Voice-Assisted Edit',
      buttonText: 'Open Studio →',
      voicePromptHint: 'Open Pop Studio',
    },
    chat: {
      title: 'Chat & Meetings',
      subtitle: 'PopChat & PopMeet',
      description: 'Group chats, group calls, team meetings, and real-time translation',
      badgeText: '🤟 Live Captions & AI Sign',
      buttonText: 'Open Chat →',
      voicePromptHint: 'Open Chat and Meetings',
    },
  },

  quickTools: {
    'new-clip': { label: '▶️ New Clip', description: 'Start a PopClips project with voice controls' },
    'schedule-meeting': { label: '📅 Schedule Meet', description: 'Create a PopMeet room with live captions & translation' },
    'latest-stats': { label: '📈 Latest Stats', description: 'Check recent creator reach and engagement metrics' },
    'accessibility-settings': { label: '♿ Accessibility', description: 'Adjust text scale, screen voice, live captions, and AI sign' },
  },

  notificationsSeed: {
    'notif-1': {
      title: 'Your PopClip is trending',
      detail: 'Views increased across the UniSociety community over the past hour',
      timeAgo: '5m ago',
    },
    'notif-2': {
      title: 'PopMeet Creator Room Ready',
      detail: 'Live captions and real-time translation are active',
      timeAgo: '24m ago',
    },
    'notif-3': {
      title: 'Weekly Profile Summary',
      detail: 'Review your 6.7K followers and recent engagement highlights',
      timeAgo: '2h ago',
    },
  },

  liveCaptionsHeader: '💬 Live Captions',
  readAloudLabel: 'Read caption aloud',
  signLanguageHeader: '🤟 Sign Language AI',
  signLanguageModelName: 'AI Sign Interpreter (English)',
  signLanguageTranslatingPrefix: 'Translating live:',
  voiceModalTitle: '🎙️ Voice Command',
  voiceModalSubtitle: 'Speak a command in your selected language or tap a shortcut below',
  voiceListening: 'Listening to your voice...',
  voiceTapToSpeak: 'Tap the microphone to start speaking',
  voicePopularHeading: 'Popular Voice Commands (Tap to try)',
  voiceNotSupported: 'Direct microphone is not supported in this browser. Tap a shortcut below.',
  voiceListeningHint: 'Listening for your voice command...',
  voiceErrorHint: 'Could not capture audio right now. Please tap a quick command below.',
  voicePermissionHint: 'Please allow microphone access or tap a quick command below.',
  settingsTitle: '♿ Accessibility Settings',
  settingsSubtitle: 'Customize your viewing, audio, and assistive experience',
  textSizeHeading: '🔤 Text Size',
  textSizeNormal: 'Normal (100%)',
  textSizeLarge: 'Large (112%)',
  textSizeXLarge: 'Extra Large (125%)',
  statusOn: 'On',
  statusOff: 'Off',
  testScreenReaderBtn: '🔊 Test Screen Reader Voice',
  testScreenReaderSample: 'Welcome to PopSocial for everyone. Supporting voice guidance, voice commands, live captions, and AI sign language.',
  searchPlaceholder: 'Search Feed, Pop Studio, Chat, Profile, or tools...',
  searchNoResultsPrefix: 'No results found for',

  welcomeCaption: 'Welcome to UniSociety and PopSocial — choose where you would like to go',
  disabilityOnCaption: 'Assistive mode enabled with voice guidance and live captions',
  disabilityOffCaption: 'Assistive mode turned off, returned to standard view',
  scaleNormalCaption: 'Standard text size (100%)',
  scaleLargeCaption: 'Large text size (112%)',
  scaleXLargeCaption: 'Extra large text size (125%)',
  captionsOnCaption: 'Live Captions enabled',
  captionsOffCaption: 'Live Captions disabled',
  signOnCaption: 'AI Sign Language interpreter enabled',
  signOffCaption: 'AI Sign Language interpreter disabled',

  enterPopSocialHub: 'Enter PopSocial Hub',
  openedViaQuickTool: 'Opened via Quick Tool',
  subCard1Title: 'Adaptive Multi-Device Layout',
  subCard1Desc: 'Seamlessly scales across mobile, tablet, desktop, and Smart TV displays',
  subCard2Title: 'Full Accessibility Support',
  subCard2Desc: 'Continuous voice commands, text scaling, live captions, and AI sign language',
  subCard3Title: 'Ecosystem Ready',
  subCard3Desc: 'Ready for Pi Authentication and verified identity integration',

  translateToPrefix: 'Translate to',
  translatingToPrefix: 'Translating to',
  viewOriginal: 'See original',
  originalShort: 'Original',
  translatedToLabel: 'Translated to',
  chooseTextLangHeading: 'Translate text to',
  chooseAudioLangHeading: 'Video audio language',
  listenTranslatedAudioHint: 'Listen to translated voice',
  originalAudioOption: 'Original Audio',
  originalAudioShort: 'Original',
  audioShortPrefix: 'Audio',
  musicTextOnlyNotice: 'Original music plays untouched • Text/lyrics translated only',
  translateMusicLyricsBtn: 'Translate lyrics/text',
  translateImageCaptionBtn: 'Translate photo text',
  imageDescriptionLabel: 'Image description',
  linkPreviewLoading: 'Loading link preview & media...',
  linkPreviewOpenExternal: 'Open original link',
  linkPreviewRemove: 'Remove link preview',
  linkPreviewDetectedBadge: 'Link detected',
  feedCreatePostPlaceholder: "What's on your mind? Paste any video or website link...",
  feedPublishBtn: 'Post',
};

// Build concise, accurate native translations for the other 8 languages by extending EN
const makeLang = (overrides: Partial<AppUITranslation>): AppUITranslation => ({
  ...EN,
  ...overrides,
  pillars: { ...EN.pillars, ...(overrides.pillars ?? {}) },
  menuItems: { ...EN.menuItems, ...(overrides.menuItems ?? {}) },
  hubCards: { ...EN.hubCards, ...(overrides.hubCards ?? {}) },
  quickTools: { ...EN.quickTools, ...(overrides.quickTools ?? {}) },
  notificationsSeed: { ...EN.notificationsSeed, ...(overrides.notificationsSeed ?? {}) },
});

const JA = makeLang({
  accessibility: 'アクセシビリティ',
  accessibilityFull: '♿ アクセシビリティ',
  home: 'ホーム',
  ideas: 'アイデア',
  aiConcierge: 'AIコンシェルジュ',
  notifications: '通知',
  profile: 'プロフィール',
  backToHome: 'UniSocietyホームへ戻る',
  backToHub: 'PopSocialハブへ戻る',
  search: '検索',
  markAllRead: 'すべて既読',
  recentNotifications: '最新の通知',
  close: '閉じる',
  selectAppLanguage: 'アプリ言語を選択',
  languageSwitchedPrefix: 'アプリ言語を変更しました：',
  superEcosystemHub: 'スーパーエコシステムハブ',
  corePillarsLabel: '4つの主要エコシステム',
  popSocialMenuLabel: 'PopSocialメニュー',
  fourPillarsCount: '4つの柱',
  updatedFromFourPillars: '4つの柱からの最新アップデート',
  portalTitle: '360°イマーシブポータル',
  portalSlides: [
    { title: 'UniSociety エコシティ広場', subtitle: '4つの柱をつなぐ360°スマートシティ体験' },
    { title: 'PopSocial 360°ステージ', subtitle: 'ライブ配信スタジオとクリエイターコミュニティ' },
    { title: 'Pi Modern Trade モール', subtitle: '360°バーチャルショールームと世界のブランド' },
    { title: 'PiLogis スマート物流ハブ', subtitle: '世界中の配送ルートを結ぶ次世代物流' },
    { title: 'Pi Pro & 資産ギャラリー', subtitle: '専門家サービスと高付加価値資産ギャラリー' },
  ],
  pillars: {
    popsocial: {
      subtitle: '（人間中心のソーシャル＆ライブ）',
      shortLabel: 'ソーシャル＆ライブ',
      description: 'PopClips、スタジオ、グループチャット、オンライン会議の拠点',
      statusNote: '柱1・ソーシャル＆ライブ',
    },
    'modern-trade': {
      subtitle: '（グローバルモール）',
      shortLabel: 'グローバルモール',
      description: 'Piネットワーク上の高品質ストアとデジタル百貨店',
      statusNote: '柱2・グローバルモール',
    },
    logistics: {
      subtitle: '（グローバル物流）',
      shortLabel: '世界配送＆物流',
      description: '航空・陸上配送ネットワークとリアルタイム荷物追跡',
      statusNote: '柱3・グローバル物流',
    },
    'pro-assets': {
      subtitle: '（専門サービス＆高価値資産）',
      shortLabel: '専門サービス＆資産',
      description: '専門家相談、不動産、高価値資産の安全な管理',
      statusNote: '柱4・専門サービス＆資産',
    },
  },
  conciergeSubtitle: 'UniSociety スマート案内アシスタント',
  conciergePrimaryServices: '主要エコシステムサービス（即時アクセス）',
  conciergeShortcuts: 'クリエイティブ＆アクセシビリティ',
  conciergeOpenStudioTitle: 'Pop Studioを今すぐ開く',
  conciergeOpenStudioDesc: '動画編集、フィルター調整、AIコンテンツ作成',
  conciergeOpenAccessibilityBtn: 'アクセシビリティ＆音声読み上げ設定',
  ideasModalTitle: 'アイデア＆ライブハイライト',
  ideasModalSubtitle: 'UniSocietyコミュニティの創作ヒントとライブ活動',
  ideasCardFeedTitle: '人気のPopClips＆ライブ配信',
  ideasCardFeedDesc: 'ショート動画、ストーリー、ライブルームを見る',
  ideasCardStudioTitle: 'Pop StudioでAIクリップ作成',
  ideasCardStudioDesc: '動画編集、フィルター、音声コマンドで素早く制作',
  welcomeToPopSocial: 'PopSocialへようこそ',
  chooseDestination: 'アクセスしたい画面を選択してください：',
  voiceCommandLabel: '音声コマンド',
  voiceCommandShort: '🎙️ 音声操作',
  accessibilityAssistTitle: 'アクセシビリティ支援',
  disabilityModeLabel: '支援モードをオン',
  disabilityModeDesc: 'ボタン拡大、ライブ字幕、音声ナビゲーションを有効化',
  textScaleBtn: '🔤 文字拡大',
  liveCaptionsBtn: '💬 ライブ字幕',
  signLanguageBtn: '🤟 手話AI通訳',
  quickToolsHeading: 'クイックツール＆支援機能',
  menuItems: {
    hub: { label: 'ホーム', subtitle: 'PopSocialハブ' },
    feed: { label: 'フィード', subtitle: '動画＆ストーリー' },
    news: { label: 'ニュース', subtitle: 'PopSocial News' },
    studio: { label: 'Pop Studio', subtitle: '動画編集' },
    chat: { label: 'チャット＆会議', subtitle: 'PopChat＆PopMeet' },
    profile: { label: 'プロフィール', subtitle: 'マイページ' },
  },
  hubCards: {
    feed: {
      title: 'メインフィード',
      subtitle: 'PopClips＆ストーリー',
      description: '投稿、ストーリー、ショート動画や仲間の最新情報をチェック',
      badgeText: '🔊 音声読み上げ対応',
      buttonText: 'フィードを開く →',
      voicePromptHint: 'メインフィードを開く',
    },
    profile: {
      title: 'マイプロフィール',
      subtitle: '統計とプロフィール',
      description: '投稿管理、クリエイター統計、自己紹介、共有リンクを管理',
      badgeText: '🔊 音声読み上げ対応',
      buttonText: 'プロフィールを見る →',
      voicePromptHint: 'プロフィールを開く',
    },
    studio: {
      title: 'Pop Studio',
      subtitle: '動画クリエイター',
      description: '動画編集、AIサポート、美肌フィルター、クリップ公開',
      badgeText: '🎙️ 音声編集対応',
      buttonText: 'スタジオを開く →',
      voicePromptHint: 'Pop Studioを開く',
    },
    chat: {
      title: 'チャット＆会議',
      subtitle: 'PopChat＆PopMeet',
      description: 'グループチャット、通話、オンライン会議、自動翻訳',
      badgeText: '🤟 ライブ字幕＆手話AI',
      buttonText: 'チャットを開く →',
      voicePromptHint: 'チャットと会議を開く',
    },
  },
  quickTools: {
    'new-clip': { label: '▶️ 新規クリップ', description: '音声操作対応で動画制作を開始' },
    'schedule-meeting': { label: '📅 会議予約', description: 'ライブ字幕と翻訳付きの会議室を作成' },
    'latest-stats': { label: '📈 最新統計', description: '最新の再生数とエンゲージメントを確認' },
    'accessibility-settings': { label: '♿ アクセシビリティ', description: '文字サイズ、音声読み上げ、字幕、手話AIを調整' },
  },
  liveCaptionsHeader: '💬 ライブ字幕 (Live Captions)',
  signLanguageHeader: '🤟 手話AI通訳',
  signLanguageModelName: 'AI手話通訳（日本語）',
  signLanguageTranslatingPrefix: 'リアルタイム翻訳中：',
  voiceModalTitle: '🎙️ 音声コマンド',
  voiceModalSubtitle: '選択した言語で話すか、下のショートカットをタップしてください',
  voiceListening: '音声を聞いています...',
  voiceTapToSpeak: 'マイクをタップして話してください',
  voicePopularHeading: 'よく使う音声コマンド（タップで実行）',
  settingsTitle: '♿ アクセシビリティ設定',
  settingsSubtitle: '見やすさ・聞きやすさを好みに合わせて調整できます',
  textSizeHeading: '🔤 文字サイズ',
  textSizeNormal: '標準 (100%)',
  textSizeLarge: '大 (112%)',
  textSizeXLarge: '特大 (125%)',
  statusOn: 'オン',
  statusOff: 'オフ',
  testScreenReaderBtn: '🔊 画面読み上げ音声をテスト',
  testScreenReaderSample: 'PopSocialへようこそ。音声ガイド、音声コマンド、ライブ字幕、AI手話通訳に対応しています。',
  searchPlaceholder: 'フィード、Pop Studio、チャット、プロフィールを検索...',
  welcomeCaption: 'UniSociety と PopSocial へようこそ — 画面を選んでください',
  disabilityOnCaption: '支援モードをオンにしました。音声案内とライブ字幕が有効です。',
  disabilityOffCaption: '支援モードをオフにし、標準表示に戻りました。',
  captionsOnCaption: 'ライブ字幕をオンにしました',
  captionsOffCaption: 'ライブ字幕をオフにしました',
  signOnCaption: 'AI手話通訳をオンにしました',
  signOffCaption: 'AI手話通訳をオフにしました',
  translateToPrefix: '翻訳：',
  translatingToPrefix: '翻訳中：',
  viewOriginal: '原文を見る',
  originalShort: '原文',
  translatedToLabel: '翻訳先：',
  chooseTextLangHeading: 'テキスト翻訳先の言語',
  chooseAudioLangHeading: '動画の音声言語',
  listenTranslatedAudioHint: '翻訳音声で聴く',
  originalAudioOption: 'オリジナル音声',
  originalAudioShort: 'オリジナル',
  audioShortPrefix: '音声',
  musicTextOnlyNotice: '原曲をそのまま再生中・歌詞とテキストのみ翻訳表示',
  translateMusicLyricsBtn: '歌詞・テキストを翻訳',
  translateImageCaptionBtn: '画像のテキストを翻訳',
  imageDescriptionLabel: '画像の説明',
  linkPreviewLoading: 'リンクプレビューを取得中...',
  linkPreviewOpenExternal: 'リンクを開く',
  linkPreviewRemove: 'プレビューを削除',
  linkPreviewDetectedBadge: 'リンクを自動検出',
  feedCreatePostPlaceholder: 'いまどうしてる？動画やサイトのURLを貼ると自動プレビューされます...',
  feedPublishBtn: '投稿',
});

const KO = makeLang({
  accessibility: '접근성',
  accessibilityFull: '♿ 접근성',
  home: '홈',
  ideas: '아이디어',
  aiConcierge: 'AI 컨시어지',
  notifications: '알림',
  profile: '프로필',
  backToHome: 'UniSociety 홈으로',
  backToHub: 'PopSocial 허브로',
  search: '검색',
  markAllRead: '모두 읽음',
  recentNotifications: '최근 알림',
  close: '닫기',
  selectAppLanguage: '앱 언어 선택',
  languageSwitchedPrefix: '앱 언어가 변경되었습니다:',
  superEcosystemHub: '슈퍼 에코시스템 허브',
  corePillarsLabel: '4대 핵심 생태계',
  popSocialMenuLabel: 'PopSocial 메뉴',
  fourPillarsCount: '4개 영역',
  updatedFromFourPillars: '4개 핵심 영역의 최신 소식',
  portalTitle: '360° 이머시브 포털',
  pillars: {
    popsocial: {
      subtitle: '(사람 중심 소셜 & 라이브)',
      shortLabel: '소셜 & 라이브 커뮤니티',
      description: 'PopClips, 스튜디오, 그룹 채팅 및 온라인 미팅 공간',
      statusNote: '영역 1 · 소셜 & 라이브',
    },
    'modern-trade': {
      subtitle: '(글로벌 몰)',
      shortLabel: '글로벌 쇼핑몰',
      description: 'Pi 네트워크의 엄선된 스토어와 디지털 글로벌 몰',
      statusNote: '영역 2 · 글로벌 몰',
    },
    logistics: {
      subtitle: '(글로벌 물류)',
      shortLabel: '글로벌 배송 & 물류',
      description: '항공·육상 배송 네트워크 및 실시간 화물 추적',
      statusNote: '영역 3 · 글로벌 물류',
    },
    'pro-assets': {
      subtitle: '(전문 서비스 & 고가치 자산)',
      shortLabel: '전문 서비스 & 자산',
      description: '전문가 컨설팅, 부동산 및 고가치 자산 안전 관리',
      statusNote: '영역 4 · 전문 서비스 & 자산',
    },
  },
  conciergeSubtitle: 'UniSociety 스마트 안내 도우미',
  conciergePrimaryServices: '핵심 생태계 서비스 (바로가기)',
  conciergeShortcuts: '크리에이티브 & 접근성 바로가기',
  conciergeOpenStudioTitle: 'Pop Studio 바로 열기',
  conciergeOpenStudioDesc: '영상 편집, 필터 조정 및 AI 콘텐츠 제작',
  conciergeOpenAccessibilityBtn: '접근성 & 음성 안내 설정',
  ideasModalTitle: '아이디어 & 라이브 하이라이트',
  ideasModalSubtitle: 'UniSociety 커뮤니티의 콘텐츠 영감과 라이브 활동',
  welcomeToPopSocial: 'PopSocial에 오신 것을 환영합니다',
  chooseDestination: '이동할 화면을 선택하세요:',
  voiceCommandLabel: '음성 명령',
  voiceCommandShort: '🎙️ 음성 명령',
  accessibilityAssistTitle: '접근성 지원 모드',
  disabilityModeLabel: '접근성 보조 켜기',
  disabilityModeDesc: '버튼 확대, 실시간 자막 및 음성 안내 활성화',
  textScaleBtn: '🔤 글자 크기',
  liveCaptionsBtn: '💬 실시간 자막',
  signLanguageBtn: '🤟 수어 AI 통역',
  quickToolsHeading: '빠른 도구 & 지원 서비스',
  menuItems: {
    hub: { label: '홈', subtitle: 'PopSocial 허브' },
    feed: { label: '피드', subtitle: '클립 & 스토리' },
    news: { label: '뉴스', subtitle: 'PopSocial News' },
    studio: { label: 'Pop Studio', subtitle: '영상 편집' },
    chat: { label: '채팅 & 미팅', subtitle: 'PopChat & PopMeet' },
    profile: { label: '프로필', subtitle: '내 프로필' },
  },
  hubCards: {
    feed: {
      title: '메인 피드',
      subtitle: 'PopClips & 스토리',
      description: '게시물, 스토리, 숏폼 영상 및 친구들의 소식을 확인하세요',
      badgeText: '🔊 음성 읽기 지원',
      buttonText: '피드 열기 →',
      voicePromptHint: '메인 피드 열기',
    },
    profile: {
      title: '내 프로필',
      subtitle: '프로필 & 통계',
      description: '게시물, 크리에이터 통계, 소개 및 공유 링크 관리',
      badgeText: '🔊 음성 읽기 지원',
      buttonText: '프로필 보기 →',
      voicePromptHint: '내 프로필 열기',
    },
    studio: {
      title: 'Pop Studio',
      subtitle: '영상 스튜디오',
      description: '영상 편집, AI 보정, 필터 적용 및 클립 업로드',
      badgeText: '🎙️ 음성 편집 지원',
      buttonText: '스튜디오 열기 →',
      voicePromptHint: 'Pop Studio 열기',
    },
    chat: {
      title: '채팅 & 미팅',
      subtitle: 'PopChat & PopMeet',
      description: '그룹 채팅, 그룹 통화, 팀 회의 및 실시간 자동 번역',
      badgeText: '🤟 실시간 자막 & AI 수어',
      buttonText: '채팅 열기 →',
      voicePromptHint: '채팅과 미팅 열기',
    },
  },
  liveCaptionsHeader: '💬 실시간 자막 (Live Captions)',
  signLanguageHeader: '🤟 AI 수어 통역',
  signLanguageModelName: 'AI 수어 통역 (한국어)',
  signLanguageTranslatingPrefix: '실시간 번역 중:',
  voiceModalTitle: '🎙️ 음성 명령',
  voiceModalSubtitle: '선택한 언어로 말하거나 아래 단축 명령을 탭하세요',
  voiceListening: '음성을 듣고 있습니다...',
  voiceTapToSpeak: '마이크를 눌러 말하기 시작',
  voicePopularHeading: '인기 음성 명령 (눌러서 실행)',
  settingsTitle: '♿ 접근성 설정',
  settingsSubtitle: '기기와 환경에 맞게 보기 및 음성 지원을 맞춤 설정하세요',
  textSizeHeading: '🔤 글자 크기',
  textSizeNormal: '보통 (100%)',
  textSizeLarge: '크게 (112%)',
  textSizeXLarge: '아주 크게 (125%)',
  statusOn: '켜짐',
  statusOff: '꺼짐',
  testScreenReaderBtn: '🔊 화면 음성 읽기 테스트',
  testScreenReaderSample: '모두를 위한 PopSocial에 오신 것을 환영합니다. 음성 안내, 음성 명령, 실시간 자막 및 AI 수어를 지원합니다.',
  welcomeCaption: 'UniSociety 및 PopSocial에 오신 것을 환영합니다 — 원하는 메뉴를 선택하세요',
  disabilityOnCaption: '접근성 지원 모드가 켜졌습니다. 음성 안내와 실시간 자막이 활성화됩니다.',
  disabilityOffCaption: '접근성 지원 모드가 꺼졌습니다.',
  captionsOnCaption: '실시간 자막이 켜졌습니다',
  captionsOffCaption: '실시간 자막이 꺼졌습니다',
  signOnCaption: 'AI 수어 통역이 켜졌습니다',
  signOffCaption: 'AI 수어 통역이 꺼졌습니다',
  translateToPrefix: '번역:',
  translatingToPrefix: '번역 중:',
  viewOriginal: '원문 보기',
  originalShort: '원문',
  translatedToLabel: '번역됨:',
  chooseTextLangHeading: '텍스트 번역 언어',
  chooseAudioLangHeading: '동영상 오디오 언어',
  listenTranslatedAudioHint: '번역 음성으로 듣기',
  originalAudioOption: '원본 오디오',
  originalAudioShort: '원본 오디오',
  audioShortPrefix: '오디오',
  musicTextOnlyNotice: '원곡 음악 유지 • 가사/텍스트만 번역 표시',
  translateMusicLyricsBtn: '가사/텍스트 번역',
  translateImageCaptionBtn: '이미지 텍스트 번역',
  imageDescriptionLabel: '이미지 설명',
  linkPreviewLoading: '링크 미리보기를 불러오는 중...',
  linkPreviewOpenExternal: '원본 링크 열기',
  linkPreviewRemove: '미리보기 제거',
  linkPreviewDetectedBadge: '링크 자동 감지',
  feedCreatePostPlaceholder: '무슨 생각을 하고 계신가요? 영상이나 웹사이트 링크를 붙여넣어 보세요...',
  feedPublishBtn: '게시',
});

const ZH = makeLang({
  accessibility: '无障碍',
  accessibilityFull: '♿ 无障碍辅助',
  home: '首页',
  ideas: '灵感',
  aiConcierge: 'AI 助手',
  notifications: '通知',
  profile: '个人',
  backToHome: '返回 UniSociety 首页',
  backToHub: '返回 PopSocial 中心',
  search: '搜索',
  markAllRead: '全部已读',
  recentNotifications: '最新通知',
  close: '关闭',
  selectAppLanguage: '选择应用语言',
  languageSwitchedPrefix: '应用语言已切换为',
  superEcosystemHub: '超级生态中心',
  corePillarsLabel: '四大核心生态',
  popSocialMenuLabel: 'PopSocial 菜单',
  fourPillarsCount: '四大支柱',
  updatedFromFourPillars: '来自四大生态支柱的最新动态',
  portalTitle: '360° 沉浸式门户',
  pillars: {
    popsocial: {
      subtitle: '（以人为本的社交与直播）',
      shortLabel: '社交与直播社区',
      description: 'PopClips 短视频、创作工作室、群聊与在线会议空间',
      statusNote: '支柱 1 · 社交与直播',
    },
    'modern-trade': {
      subtitle: '（全球购物中心）',
      shortLabel: '全球现代商城',
      description: 'Pi 网络上的精选商铺、品质好物与全球数字商城',
      statusNote: '支柱 2 · 全球商城',
    },
    logistics: {
      subtitle: '（全球智慧物流）',
      shortLabel: '全球物流配送',
      description: '航空与陆运全球配送网络，实时追踪包裹状态',
      statusNote: '支柱 3 · 全球物流',
    },
    'pro-assets': {
      subtitle: '（专业服务与高价值资产）',
      shortLabel: '专业服务与资产',
      description: '认证专家服务、不动产与高价值资产安全托管',
      statusNote: '支柱 4 · 专业服务与资产',
    },
  },
  conciergeSubtitle: 'UniSociety 智能导航助手',
  conciergePrimaryServices: '核心生态服务（一键直达）',
  conciergeShortcuts: '创作与无障碍快捷方式',
  conciergeOpenStudioTitle: '立即进入 Pop Studio',
  conciergeOpenStudioDesc: '剪辑视频、滤镜美颜与 AI 内容创作',
  conciergeOpenAccessibilityBtn: '无障碍与语音朗读设置',
  welcomeToPopSocial: '欢迎来到 PopSocial',
  chooseDestination: '请选择您要进入的页面：',
  voiceCommandLabel: '语音指令',
  voiceCommandShort: '🎙️ 语音控制',
  accessibilityAssistTitle: '无障碍辅助模式',
  disabilityModeLabel: '开启辅助模式',
  disabilityModeDesc: '放大按钮、开启实时字幕与导航语音播报',
  textScaleBtn: '🔤 放大字体',
  liveCaptionsBtn: '💬 实时字幕',
  signLanguageBtn: '🤟 AI 手语翻译',
  quickToolsHeading: '快捷工具与辅助服务',
  menuItems: {
    hub: { label: '首页', subtitle: 'PopSocial 中心' },
    feed: { label: '动态', subtitle: '短视频与故事' },
    news: { label: '品质新闻', subtitle: 'PopSocial News' },
    studio: { label: 'Pop Studio', subtitle: '视频创作' },
    chat: { label: '聊天与会议', subtitle: 'PopChat & PopMeet' },
    profile: { label: '我的', subtitle: '个人主页' },
  },
  hubCards: {
    feed: {
      title: '主动态流',
      subtitle: 'PopClips 与故事',
      description: '浏览帖子、故事、PopClips 短视频与好友最新分享',
      badgeText: '🔊 支持语音朗读',
      buttonText: '进入动态 →',
      voicePromptHint: '打开主动态流',
    },
    profile: {
      title: '我的主页',
      subtitle: '资料与数据',
      description: '管理帖子、创作者数据统计、个人简介与分享链接',
      badgeText: '🔊 支持语音朗读',
      buttonText: '查看主页 →',
      voicePromptHint: '打开我的主页',
    },
    studio: {
      title: 'Pop Studio',
      subtitle: '视频剪辑室',
      description: '视频剪辑、AI 辅助创作、美颜滤镜与一键发布',
      badgeText: '🎙️ 支持语音剪辑',
      buttonText: '进入工作室 →',
      voicePromptHint: '打开 Pop Studio',
    },
    chat: {
      title: '聊天与会议',
      subtitle: 'PopChat & PopMeet',
      description: '群聊、群组通话、团队会议与实时自动翻译',
      badgeText: '🤟 实时字幕与 AI 手语',
      buttonText: '进入聊天 →',
      voicePromptHint: '打开聊天与会议',
    },
  },
  liveCaptionsHeader: '💬 实时字幕 (Live Captions)',
  signLanguageHeader: '🤟 AI 手语翻译',
  signLanguageModelName: 'AI 手语翻译（中文）',
  signLanguageTranslatingPrefix: '正在实时翻译：',
  voiceModalTitle: '🎙️ 语音指令',
  voiceModalSubtitle: '用所选语言说出指令，或点击下方快捷按钮',
  voiceListening: '正在聆听您的声音...',
  voiceTapToSpeak: '点击麦克风开始说话',
  voicePopularHeading: '常用语音指令（点击体验）',
  settingsTitle: '♿ 无障碍设置',
  settingsSubtitle: '根据您的设备与使用习惯自定义视觉与语音辅助',
  textSizeHeading: '🔤 字体大小',
  textSizeNormal: '标准 (100%)',
  textSizeLarge: '较大 (112%)',
  textSizeXLarge: '超大 (125%)',
  statusOn: '已开启',
  statusOff: '已关闭',
  testScreenReaderBtn: '🔊 测试屏幕语音朗读',
  testScreenReaderSample: '欢迎使用面向所有人的 PopSocial，支持语音朗读、语音指令、实时字幕与 AI 手语翻译。',
  welcomeCaption: '欢迎来到 UniSociety 与 PopSocial — 请选择您要访问的板块',
  disabilityOnCaption: '已开启无障碍辅助模式，启用语音朗读与实时字幕',
  disabilityOffCaption: '已关闭无障碍辅助模式，恢复标准视图',
  captionsOnCaption: '已开启实时字幕',
  captionsOffCaption: '已关闭实时字幕',
  signOnCaption: '已开启 AI 手语翻译',
  signOffCaption: '已关闭 AI 手语翻译',
  translateToPrefix: '翻译为',
  translatingToPrefix: '正在翻译为',
  viewOriginal: '查看原文',
  originalShort: '原文',
  translatedToLabel: '已翻译为',
  chooseTextLangHeading: '选择文本翻译语言',
  chooseAudioLangHeading: '选择视频语音语言',
  listenTranslatedAudioHint: '收听翻译配音',
  originalAudioOption: '原始音频',
  originalAudioShort: '原声',
  audioShortPrefix: '语音',
  musicTextOnlyNotice: '保留原曲音乐播放 • 仅翻译歌词与文字',
  translateMusicLyricsBtn: '翻译歌词/文案',
  translateImageCaptionBtn: '翻译图片文字',
  imageDescriptionLabel: '图片说明',
  linkPreviewLoading: '正在加载链接预览与媒体...',
  linkPreviewOpenExternal: '打开原链接',
  linkPreviewRemove: '移除链接预览',
  linkPreviewDetectedBadge: '已自动识别链接',
  feedCreatePostPlaceholder: '分享你的想法，或直接粘贴任意视频/网页链接...',
  feedPublishBtn: '发布',
});

const ES = makeLang({
  accessibility: 'Acceso',
  accessibilityFull: '♿ Accesibilidad',
  home: 'Inicio',
  ideas: 'Ideas',
  aiConcierge: 'Asistente IA',
  notifications: 'Alertas',
  profile: 'Perfil',
  backToHome: 'Volver a UniSociety',
  backToHub: 'Volver a PopSocial Hub',
  search: 'Buscar',
  markAllRead: 'Marcar todo leído',
  recentNotifications: 'Notificaciones recientes',
  close: 'Cerrar',
  selectAppLanguage: 'Idioma de la app',
  languageSwitchedPrefix: 'Idioma cambiado a',
  portalTitle: 'Portal Inmersivo 360°',
  pillars: {
    popsocial: {
      subtitle: '(Red Social y Vivo Humano)',
      shortLabel: 'Social y Vivo',
      description: 'Espacio creativo para PopClips, Studio, chat y reuniones en vivo',
      statusNote: 'Pilar 1 · Social y Vivo',
    },
    'modern-trade': {
      subtitle: '(Centro Comercial Global)',
      shortLabel: 'Comercio Global',
      description: 'Tiendas seleccionadas, productos de calidad y centro comercial digital en Pi',
      statusNote: 'Pilar 2 · Centro Comercial Global',
    },
    logistics: {
      subtitle: '(Logística Global)',
      shortLabel: 'Envíos Globales',
      description: 'Red aérea y terrestre con seguimiento de envíos en tiempo real',
      statusNote: 'Pilar 3 · Logística Global',
    },
    'pro-assets': {
      subtitle: '(Servicios Pro y Activos de Alto Valor)',
      shortLabel: 'Servicios y Activos',
      description: 'Especialistas verificados, bienes raíces y gestión segura de activos',
      statusNote: 'Pilar 4 · Servicios Pro y Activos',
    },
  },
  welcomeToPopSocial: 'Bienvenido a PopSocial',
  chooseDestination: 'Elige a dónde quieres ir:',
  voiceCommandLabel: 'Comando de Voz',
  voiceCommandShort: '🎙️ Voz',
  accessibilityAssistTitle: 'Asistencia de Accesibilidad',
  disabilityModeLabel: 'Modo Asistivo',
  disabilityModeDesc: 'Amplía botones, activa subtítulos en vivo y guía por voz',
  textScaleBtn: '🔤 Texto Grande',
  liveCaptionsBtn: '💬 Subtítulos',
  signLanguageBtn: '🤟 Lengua de Señas IA',
  quickToolsHeading: 'Herramientas Rápidas y Ayuda',
  liveCaptionsHeader: '💬 Subtítulos en Vivo',
  signLanguageHeader: '🤟 Intérprete de Señas IA',
  signLanguageModelName: 'Intérprete de Señas IA (Español)',
  signLanguageTranslatingPrefix: 'Traduciendo en vivo:',
  voiceModalTitle: '🎙️ Comando de Voz',
  settingsTitle: '♿ Ajustes de Accesibilidad',
  testScreenReaderBtn: '🔊 Probar Lectura en Voz Alta',
  testScreenReaderSample: 'Bienvenido a PopSocial para todos. Compatible con guía por voz, comandos de voz, subtítulos en vivo e intérprete de señas con IA.',
  welcomeCaption: 'Bienvenido a UniSociety y PopSocial — elige una sección',
  translateToPrefix: 'Traducir a',
  translatingToPrefix: 'Traduciendo a',
  viewOriginal: 'Ver original',
  originalShort: 'Original',
  translatedToLabel: 'Traducido a',
  chooseTextLangHeading: 'Traducir texto a',
  chooseAudioLangHeading: 'Idioma de audio del video',
  originalAudioOption: 'Audio original',
  originalAudioShort: 'Original',
  musicTextOnlyNotice: 'Música original intacta • Solo traducción de texto/letra',
  translateMusicLyricsBtn: 'Traducir letra/texto',
  translateImageCaptionBtn: 'Traducir texto de imagen',
  linkPreviewOpenExternal: 'Abrir enlace',
  feedPublishBtn: 'Publicar',
});

const FR = makeLang({
  accessibility: 'Accès',
  accessibilityFull: '♿ Accessibilité',
  home: 'Accueil',
  ideas: 'Idées',
  aiConcierge: 'Concierge IA',
  notifications: 'Alertes',
  profile: 'Profil',
  backToHome: 'Retour à UniSociety',
  backToHub: 'Retour à PopSocial Hub',
  search: 'Rechercher',
  markAllRead: 'Tout lire',
  recentNotifications: 'Notifications récentes',
  close: 'Fermer',
  selectAppLanguage: "Langue de l'application",
  languageSwitchedPrefix: 'Langue changée en',
  portalTitle: 'Portail Immersif 360°',
  pillars: {
    popsocial: {
      subtitle: '(Social & Live Humain)',
      shortLabel: 'Social & Live',
      description: 'Espace créatif pour PopClips, Studio, chat et réunions en direct',
      statusNote: 'Pilier 1 · Social & Live',
    },
    'modern-trade': {
      subtitle: '(Galerie Marchande Mondiale)',
      shortLabel: 'Commerce Mondial',
      description: 'Boutiques vérifiées et centre commercial numérique sur Pi',
      statusNote: 'Pilier 2 · Galerie Mondiale',
    },
    logistics: {
      subtitle: '(Logistique Mondiale)',
      shortLabel: 'Logistique Globale',
      description: 'Réseau de livraison aérien et terrestre avec suivi en temps réel',
      statusNote: 'Pilier 3 · Logistique Mondiale',
    },
    'pro-assets': {
      subtitle: '(Services Pro & Actifs de Valeur)',
      shortLabel: 'Services & Actifs',
      description: 'Experts certifiés, immobilier et gestion sécurisée d’actifs',
      statusNote: 'Pilier 4 · Services & Actifs',
    },
  },
  welcomeToPopSocial: 'Bienvenue sur PopSocial',
  chooseDestination: 'Choisissez votre destination :',
  accessibilityAssistTitle: "Aide à l'Accessibilité",
  disabilityModeLabel: 'Mode Assistif',
  textScaleBtn: '🔤 Grand Texte',
  liveCaptionsBtn: '💬 Sous-titres',
  signLanguageBtn: '🤟 Langue des Signes IA',
  liveCaptionsHeader: '💬 Sous-titres en Direct',
  signLanguageHeader: '🤟 Interprète Signes IA',
  signLanguageModelName: 'Interprète IA (Français)',
  testScreenReaderBtn: '🔊 Tester la Lecture Vocale',
  testScreenReaderSample: 'Bienvenue sur PopSocial pour tous, avec lecture vocale, commandes vocales, sous-titres en direct et langue des signes IA.',
  welcomeCaption: 'Bienvenue sur UniSociety et PopSocial — choisissez une section',
  translateToPrefix: 'Traduire en',
  translatingToPrefix: 'Traduction en',
  viewOriginal: "Voir l'original",
  originalShort: 'Original',
  translatedToLabel: 'Traduit en',
  musicTextOnlyNotice: 'Musique originale préservée • Traduction texte/paroles uniquement',
  translateMusicLyricsBtn: 'Traduire paroles/texte',
  translateImageCaptionBtn: "Traduire le texte de l'image",
  linkPreviewOpenExternal: 'Ouvrir le lien',
  feedPublishBtn: 'Publier',
});

const DE = makeLang({
  accessibility: 'Barrierefrei',
  accessibilityFull: '♿ Barrierefreiheit',
  home: 'Start',
  ideas: 'Ideen',
  aiConcierge: 'KI-Assistent',
  notifications: 'Hinweise',
  profile: 'Profil',
  backToHome: 'Zurück zu UniSociety',
  backToHub: 'Zurück zu PopSocial Hub',
  search: 'Suchen',
  markAllRead: 'Alle gelesen',
  selectAppLanguage: 'App-Sprache',
  languageSwitchedPrefix: 'Sprache geändert auf',
  portalTitle: '360° Immersives Portal',
  pillars: {
    popsocial: {
      subtitle: '(Menschliches Social & Live)',
      shortLabel: 'Social & Live',
      description: 'Kreativraum für PopClips, Studio, Gruppenchat und Live-Meetings',
      statusNote: 'Säule 1 · Social & Live',
    },
    'modern-trade': {
      subtitle: '(Globale Einkaufswelt)',
      shortLabel: 'Globaler Handel',
      description: 'Qualitätsshops und digitales Einkaufszentrum im Pi-Netzwerk',
      statusNote: 'Säule 2 · Globale Mall',
    },
    logistics: {
      subtitle: '(Globale Logistik)',
      shortLabel: 'Weltweiter Versand',
      description: 'Luft- und Landlogistik mit Echtzeit-Sendungsverfolgung',
      statusNote: 'Säule 3 · Globale Logistik',
    },
    'pro-assets': {
      subtitle: '(Profi-Dienste & Hochwertige Assets)',
      shortLabel: 'Profi & Assets',
      description: 'Geprüfte Experten, Immobilien und sichere Vermögensverwaltung',
      statusNote: 'Säule 4 · Profi & Assets',
    },
  },
  welcomeToPopSocial: 'Willkommen bei PopSocial',
  accessibilityAssistTitle: 'Barrierefreiheits-Assistent',
  disabilityModeLabel: 'Assistenzmodus',
  liveCaptionsHeader: '💬 Live-Untertitel',
  signLanguageHeader: '🤟 KI-Gebärdensprache',
  signLanguageModelName: 'KI-Gebärdendolmetscher (Deutsch)',
  testScreenReaderBtn: '🔊 Sprachausgabe testen',
  testScreenReaderSample: 'Willkommen bei PopSocial für alle. Mit Sprachausgabe, Sprachbefehlen, Live-Untertiteln und KI-Gebärdensprache.',
  welcomeCaption: 'Willkommen bei UniSociety und PopSocial — wähle einen Bereich',
  translateToPrefix: 'Übersetzen:',
  translatingToPrefix: 'Übersetze in',
  viewOriginal: 'Original anzeigen',
  originalShort: 'Original',
  musicTextOnlyNotice: 'Originalmusik bleibt unverändert • Nur Text/Songtext übersetzt',
  translateMusicLyricsBtn: 'Songtext/Text übersetzen',
  translateImageCaptionBtn: 'Bildtext übersetzen',
  linkPreviewOpenExternal: 'Link öffnen',
  feedPublishBtn: 'Posten',
});

const VI = makeLang({
  accessibility: 'Trợ năng',
  accessibilityFull: '♿ Trợ năng',
  home: 'Trang chủ',
  ideas: 'Ý tưởng',
  aiConcierge: 'Trợ lý AI',
  notifications: 'Thông báo',
  profile: 'Hồ sơ',
  backToHome: 'Về trang chủ UniSociety',
  backToHub: 'Về PopSocial Hub',
  search: 'Tìm kiếm',
  markAllRead: 'Đọc tất cả',
  selectAppLanguage: 'Ngôn ngữ ứng dụng',
  languageSwitchedPrefix: 'Đã chuyển ngôn ngữ sang',
  portalTitle: 'Cổng Trải Nghiệm 360°',
  pillars: {
    popsocial: {
      subtitle: '(Mạng Xã Hội & Live Vì Con Người)',
      shortLabel: 'Xã hội & Livestream',
      description: 'Không gian sáng tạo PopClips, Studio, trò chuyện và họp trực tuyến',
      statusNote: 'Trụ cột 1 · Xã hội & Live',
    },
    'modern-trade': {
      subtitle: '(Trung Tâm Thương Mại Toàn Cầu)',
      shortLabel: 'Thương mại toàn cầu',
      description: 'Cửa hàng chất lượng và trung tâm mua sắm số trên mạng lưới Pi',
      statusNote: 'Trụ cột 2 · TTTM Toàn Cầu',
    },
    logistics: {
      subtitle: '(Logistics Toàn Cầu)',
      shortLabel: 'Vận chuyển toàn cầu',
      description: 'Mạng lưới vận chuyển đường hàng không và đường bộ theo thời gian thực',
      statusNote: 'Trụ cột 3 · Logistics Toàn Cầu',
    },
    'pro-assets': {
      subtitle: '(Dịch Vụ Chuyên Nghiệp & Tài Sản Giá Trị Cao)',
      shortLabel: 'Dịch vụ & Tài sản',
      description: 'Chuyên gia uy tín, bất động sản và quản lý tài sản giá trị cao an toàn',
      statusNote: 'Trụ cột 4 · Dịch vụ & Tài sản',
    },
  },
  welcomeToPopSocial: 'Chào mừng đến với PopSocial',
  accessibilityAssistTitle: 'Chế độ Hỗ trợ & Trợ năng',
  disabilityModeLabel: 'Bật chế độ trợ năng',
  liveCaptionsHeader: '💬 Phụ đề trực tiếp',
  signLanguageHeader: '🤟 Phiên dịch Ngôn ngữ Ký hiệu AI',
  signLanguageModelName: 'Phiên dịch ký hiệu AI (Tiếng Việt)',
  testScreenReaderBtn: '🔊 Thử giọng đọc màn hình',
  testScreenReaderSample: 'Chào mừng đến với PopSocial dành cho mọi người, hỗ trợ đọc giọng nói, lệnh thoại, phụ đề trực tiếp và ngôn ngữ ký hiệu AI.',
  welcomeCaption: 'Chào mừng đến với UniSociety và PopSocial — hãy chọn mục bạn muốn mở',
  translateToPrefix: 'Dịch sang',
  translatingToPrefix: 'Đang dịch sang',
  viewOriginal: 'Xem bản gốc',
  originalShort: 'Bản gốc',
  musicTextOnlyNotice: 'Giữ nguyên âm thanh bài hát gốc • Chỉ dịch lời/nội dung chữ',
  translateMusicLyricsBtn: 'Dịch lời bài hát/văn bản',
  translateImageCaptionBtn: 'Dịch chữ bài ảnh',
  linkPreviewOpenExternal: 'Mở liên kết gốc',
  feedPublishBtn: 'Đăng',
});

const ID = makeLang({
  accessibility: 'Aksesibilitas',
  accessibilityFull: '♿ Aksesibilitas',
  home: 'Beranda',
  ideas: 'Ide',
  aiConcierge: 'Asisten AI',
  notifications: 'Notifikasi',
  profile: 'Profil',
  backToHome: 'Kembali ke UniSociety',
  backToHub: 'Kembali ke PopSocial Hub',
  search: 'Cari',
  markAllRead: 'Tandai dibaca',
  selectAppLanguage: 'Bahasa Aplikasi',
  languageSwitchedPrefix: 'Bahasa aplikasi diubah ke',
  portalTitle: 'Portal Imersif 360°',
  pillars: {
    popsocial: {
      subtitle: '(Sosial & Live Ramah Manusia)',
      shortLabel: 'Sosial & Live',
      description: 'Ruang kreatif untuk PopClips, Studio, obrolan grup, dan rapat langsung',
      statusNote: 'Pilar 1 · Sosial & Live',
    },
    'modern-trade': {
      subtitle: '(Mal Global)',
      shortLabel: 'Perdagangan Global',
      description: 'Toko terkurasi, produk berkualitas, dan mal digital global di jaringan Pi',
      statusNote: 'Pilar 2 · Mal Global',
    },
    logistics: {
      subtitle: '(Logistik Global)',
      shortLabel: 'Pengiriman Global',
      description: 'Jaringan pengiriman udara dan darat dengan pelacakan paket real-time',
      statusNote: 'Pilar 3 · Logistik Global',
    },
    'pro-assets': {
      subtitle: '(Layanan Pro & Aset Bernilai Tinggi)',
      shortLabel: 'Layanan Pro & Aset',
      description: 'Pakar terverifikasi, properti, dan pengelolaan aset bernilai tinggi',
      statusNote: 'Pilar 4 · Layanan Pro & Aset',
    },
  },
  welcomeToPopSocial: 'Selamat datang di PopSocial',
  accessibilityAssistTitle: 'Bantuan Aksesibilitas',
  disabilityModeLabel: 'Mode Bantu',
  liveCaptionsHeader: '💬 Teks Langsung (Live Captions)',
  signLanguageHeader: '🤟 Bahasa Isyarat AI',
  signLanguageModelName: 'Penerjemah Isyarat AI (Indonesia)',
  testScreenReaderBtn: '🔊 Uji Suara Pembaca Layar',
  testScreenReaderSample: 'Selamat datang di PopSocial untuk semua orang. Mendukung panduan suara, perintah suara, teks langsung, dan bahasa isyarat AI.',
  welcomeCaption: 'Selamat datang di UniSociety dan PopSocial — pilih menu yang ingin dibuka',
  translateToPrefix: 'Terjemahkan ke',
  translatingToPrefix: 'Menerjemahkan ke',
  viewOriginal: 'Lihat asli',
  originalShort: 'Asli',
  musicTextOnlyNotice: 'Musik asli tetap diputar • Hanya teks/lirik yang diterjemahkan',
  translateMusicLyricsBtn: 'Terjemahkan lirik/teks',
  translateImageCaptionBtn: 'Terjemahkan teks foto',
  linkPreviewOpenExternal: 'Buka tautan asli',
  feedPublishBtn: 'Posting',
});

export const APP_TRANSLATIONS: Record<ContentLanguageCode, AppUITranslation> = {
  th: TH,
  en: EN,
  ja: JA,
  ko: KO,
  zh: ZH,
  es: ES,
  fr: FR,
  de: DE,
  vi: VI,
  id: ID,
};

export const getAppTranslation = (lang: ContentLanguageCode): AppUITranslation =>
  APP_TRANSLATIONS[lang] ?? TH;
