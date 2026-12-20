import type {
  EcosystemPillar,
  HubNavigationCardItem,
  NotificationItem,
  PopSocialMenuItem,
  PortalSlide,
  QuickToolItem,
  UserIdentity,
} from '../types/popsocial';

/**
 * Default creator profile for Step 1 UI layout.
 * Step 2 will bind this slot to live Pi SDK Auth + KYC verification state.
 */
export const DEFAULT_USER_IDENTITY: UserIdentity = {
  displayName: 'Ramida MoonChai',
  roleTitle: 'ครีเอเตอร์ดิจิทัล',
  followerSummary: 'ผู้ติดตาม 6.7 พัน คน',
  kycStatus: 'unverified',
};

/**
 * Official 4 Core Ecosystem Pillars of UniSociety matching HOME.jpg 100%.
 */
export const ECOSYSTEM_PILLARS: EcosystemPillar[] = [
  {
    id: 'popsocial',
    name: 'PopSocial',
    subtitle: '(Human-First Social & Live)',
    thaiLabel: 'โซเชียล & ไลฟ์คอมมูนิตี้',
    description: 'พื้นที่สร้างสรรค์คอนเทนต์ PopClips, สตูดิโอ, ห้องแชท และประชุมออนไลน์',
    statusNote: 'Pillar 1 · Human-First Social & Live',
  },
  {
    id: 'modern-trade',
    name: 'Pi Modern Trade Hub',
    subtitle: '(Global Mall)',
    thaiLabel: 'ศูนย์การค้าสมัยใหม่ระดับโลก',
    description: 'ศูนย์รวมร้านค้า สินค้าคุณภาพ และห้างสรรพสินค้าดิจิทัลบนเครือข่าย Pi',
    statusNote: 'Pillar 2 · Global Mall',
  },
  {
    id: 'logistics',
    name: 'PiLogis Hub',
    subtitle: '(Global Logistics)',
    thaiLabel: 'ระบบขนส่งและโลจิสติกส์ระดับโลก',
    description: 'เครือข่ายจัดส่งสินค้าทางอากาศและภาคพื้นดิน ติดตามสถานะพัสดุแบบเรียลไทม์',
    statusNote: 'Pillar 3 · Global Logistics',
  },
  {
    id: 'pro-assets',
    name: 'Pi Pro & Asset Services',
    subtitle: '(Pro Services & High-Value Assets)',
    thaiLabel: 'บริการมืออาชีพและสินทรัพย์มูลค่าสูง',
    description: 'ศูนย์บริการผู้เชี่ยวชาญ อสังหาริมทรัพย์ และการดูแลสินทรัพย์มูลค่าสูงอย่างปลอดภัย',
    statusNote: 'Pillar 4 · Pro Services & High-Value Assets',
  },
];

/**
 * 5 Interactive Slides for the 360° Immersive Portal Banner on UniSociety Home.
 */
export const PORTAL_360_SLIDES: PortalSlide[] = [
  {
    id: 'slide-plaza',
    title: 'UniSociety Eco-City Plaza',
    subtitle: 'พื้นที่จำลองเมืองอัจฉริยะ 360 องศา เชื่อมต่อทั้ง 4 เสาหลัก',
    targetScreen: 'home',
    skyTop: '#2D4B73',
    skyBottom: '#8CB6DA',
    accentColor: '#E8C975',
    leftLabel: 'Executive Lounge',
    centerLabel: 'Central Eco-Plaza',
    rightLabel: 'Sky Pavilion',
  },
  {
    id: 'slide-popsocial',
    title: 'PopSocial Immersive Stage',
    subtitle: 'สตูดิโอไลฟ์สตรีมและคอมมูนิตี้ครีเอเตอร์ 360°',
    targetScreen: 'popsocial',
    skyTop: '#0E4D34',
    skyBottom: '#2B8A67',
    accentColor: '#F3D687',
    leftLabel: 'PopClips Studio',
    centerLabel: 'Live Creator Dome',
    rightLabel: 'PopMeet Lounge',
  },
  {
    id: 'slide-mall',
    title: 'Pi Modern Trade Global Mall',
    subtitle: 'เดินชมโชว์รูมสินค้าและห้างสรรพสินค้าเสมือนจริง 360°',
    targetScreen: 'modern-trade',
    skyTop: '#314459',
    skyBottom: '#7CA3BE',
    accentColor: '#E5BF64',
    leftLabel: 'Flagship Store',
    centerLabel: 'Grand Atrium',
    rightLabel: 'Global Brands',
  },
  {
    id: 'slide-logis',
    title: 'PiLogis Smart Cargo Hub',
    subtitle: 'ศูนย์กระจายสินค้าอัจฉริยะเชื่อมต่อเส้นทางทั่วโลก',
    targetScreen: 'logistics',
    skyTop: '#1D3E4A',
    skyBottom: '#5FA0A8',
    accentColor: '#ECD083',
    leftLabel: 'Air Freight',
    centerLabel: 'Smart Port 360°',
    rightLabel: 'Fleet Tracking',
  },
  {
    id: 'slide-assets',
    title: 'Pi Pro & Asset Gallery',
    subtitle: 'ห้องรับรองบริการมืออาชีพและแกลเลอรีสินทรัพย์มูลค่าสูง',
    targetScreen: 'pro-assets',
    skyTop: '#263832',
    skyBottom: '#6D8C7D',
    accentColor: '#DFBA5F',
    leftLabel: 'Private Advisory',
    centerLabel: 'Asset Pavilion',
    rightLabel: 'Verified Estates',
  },
];

/**
 * Exact 5 menu items shared across PopSocial Hub navigation.
 */
export const POPSOCIAL_MENU_ITEMS: PopSocialMenuItem[] = [
  {
    id: 'hub',
    label: 'หน้าหลัก',
    subtitle: 'PopSocial Hub',
  },
  {
    id: 'feed',
    label: 'หน้าฟีด',
    subtitle: 'PopClips & Stories',
  },
  {
    id: 'news',
    label: 'ข่าวคุณภาพ',
    subtitle: 'PopSocial News',
  },
  {
    id: 'studio',
    label: 'Pop Studio',
    subtitle: 'หน้าแต่งคลิป',
  },
  {
    id: 'chat',
    label: 'แชท & ประชุม',
    subtitle: 'PopChat & PopMeet',
  },
  {
    id: 'profile',
    label: 'โปรไฟล์',
    subtitle: 'My Profile',
  },
];

/**
 * Exact 4 main navigation cards on the PopSocial Hub entry screen.
 */
export const HUB_NAVIGATION_CARDS: HubNavigationCardItem[] = [
  {
    id: 'feed',
    title: 'หน้าฟีดหลัก',
    subtitle: 'PopClips & Stories',
    description: 'ดูโพสต์, สตอรี่, คลิปสั้น PopClips และอัปเดตเรื่องราวจากเพื่อนๆ',
    badgeText: '🔊 รองรับเสียงอ่าน',
    buttonText: 'เข้าสู่หน้าฟีด →',
    theme: 'mint',
    voicePromptHint: 'เปิดหน้าฟีดหลัก',
  },
  {
    id: 'profile',
    title: 'โปรไฟล์ของฉัน',
    subtitle: 'My Profile',
    description: 'จัดการโพสต์, สถิติแดชบอร์ด, รายละเอียดส่วนตัว และลิงก์แชร์',
    badgeText: '🔊 รองรับเสียงอ่าน',
    buttonText: 'ดูโปรไฟล์ →',
    theme: 'blush',
    voicePromptHint: 'เปิดโปรไฟล์ของฉัน',
  },
  {
    id: 'studio',
    title: 'Pop Studio',
    subtitle: 'หน้าแต่งคลิป',
    description: 'ตัดต่อวิดีโอ, ใช้ AI ช่วยแต่งคลิป, ปรับผิว/ฟิลเตอร์ และอัปโหลดคลิป',
    badgeText: '🎙️ สั่งตัดต่อด้วยเสียง',
    buttonText: 'เข้าสู่สตูดิโอ →',
    theme: 'emerald',
    isFeatured: true,
    voicePromptHint: 'เข้าสู่ Pop Studio',
  },
  {
    id: 'chat',
    title: 'ห้องแชท & ประชุม',
    subtitle: 'PopChat & PopMeet',
    description: 'ห้องแชทกลุ่ม, โทรกลุ่ม, ประชุมทีม และแปลภาษาอัตโนมัติ',
    badgeText: '🤟 คำบรรยายสด & ล่าม AI',
    buttonText: 'เข้าสู่แชท →',
    theme: 'ivory',
    voicePromptHint: 'เปิดห้องแชทและประชุม',
  },
];

/**
 * Exact Quick Tools ("เครื่องมือด่วน & บริการช่วยเหลือ").
 */
export const QUICK_TOOLS: QuickToolItem[] = [
  {
    id: 'new-clip',
    label: '▶️ สร้างคลิปใหม่',
    targetRoute: 'studio',
    actionType: 'navigate',
    description: 'เริ่มโปรเจกต์ตัดต่อ PopClips พร้อมคำสั่งเสียง',
  },
  {
    id: 'schedule-meeting',
    label: '📅 นัดหมายประชุม',
    targetRoute: 'chat',
    actionType: 'navigate',
    description: 'สร้างห้อง PopMeet พร้อมคำบรรยายสดและแปลภาษา',
  },
  {
    id: 'latest-stats',
    label: '📈 สถิติล่าสุด',
    targetRoute: 'profile',
    actionType: 'navigate',
    description: 'ตรวจสอบยอดการเข้าถึงและสถิติครีเอเตอร์ล่าสุด',
  },
  {
    id: 'accessibility-settings',
    label: '♿ ตั้งค่าการเข้าถึง',
    actionType: 'accessibility',
    description: 'ปรับขนาดตัวอักษร เสียงอ่าน คำบรรยายสด และล่ามภาษามือ AI',
  },
];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-1',
    title: 'คลิป PopClips ของคุณกำลังมาแรง',
    detail: 'มีผู้รับชมเพิ่มขึ้นจากชุมชน UniSociety ในช่วงชั่วโมงที่ผ่านมา',
    timeAgo: '5 นาทีที่แล้ว',
    unread: true,
    route: 'feed',
  },
  {
    id: 'notif-2',
    title: 'ห้องประชุมทีมครีเอเตอร์ PopMeet',
    detail: 'เปิดใช้งานคำบรรยายสดและแปลภาษาอัตโนมัติพร้อมแล้ว',
    timeAgo: '24 นาทีที่แล้ว',
    unread: true,
    route: 'chat',
  },
  {
    id: 'notif-3',
    title: 'สรุปสถิติโปรไฟล์รายสัปดาห์',
    detail: 'ดูภาพรวมผู้ติดตาม 6.7 พัน คน และการมีส่วนร่วมล่าสุด',
    timeAgo: '2 ชั่วโมงที่แล้ว',
    unread: false,
    route: 'profile',
  },
];
