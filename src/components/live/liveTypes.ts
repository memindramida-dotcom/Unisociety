import type { PinkTikkyPose } from '../messenger/PinkTikkySticker';

export type LiveCategoryId = 'chat' | 'music' | 'singing';

export interface LiveCategoryOption {
  id: LiveCategoryId;
  icon: string;
  label: string;
  subtitle: string;
}

export const LIVE_CATEGORIES: LiveCategoryOption[] = [
  { id: 'chat', icon: '💬', label: 'คุยเล่น', subtitle: 'เม้าท์มอยสบายๆ อบอุ่นเป็นกันเอง' },
  { id: 'music', icon: '🎸', label: 'เล่นดนตรี', subtitle: 'แจมดนตรีสด อะคูสติก & บีทมันส์ๆ' },
  { id: 'singing', icon: '🎤', label: 'ร้องเพลง/บันเทิง', subtitle: 'ร้องสด ขอเพลงได้ สนุกทั้งห้อง' },
];

export type LiveBeautyFilterId = 'natural' | 'pearlPink' | 'champagneGold' | 'studioCrisp';

export interface LiveBeautyFilter {
  id: LiveBeautyFilterId;
  label: string;
  cssFilter: string;
}

export const LIVE_BEAUTY_FILTERS: LiveBeautyFilter[] = [
  { id: 'natural', label: 'ธรรมชาติ', cssFilter: 'brightness(1.03) contrast(1.02)' },
  {
    id: 'pearlPink',
    label: 'มุกชมพู',
    cssFilter: 'brightness(1.08) saturate(1.12) hue-rotate(-6deg)',
  },
  {
    id: 'champagneGold',
    label: 'ทองแชมเปญ',
    cssFilter: 'brightness(1.06) sepia(0.14) saturate(1.18)',
  },
  {
    id: 'studioCrisp',
    label: 'สตูดิโอ 4K',
    cssFilter: 'brightness(1.05) contrast(1.09) saturate(1.14)',
  },
];

export type GiftTier = 'mini' | 'mid' | 'mega';

export interface LiveGiftItem {
  id: string;
  name: string;
  icon: string;
  coins: number;
  tier: GiftTier;
  accentGradient: string;
  tagline: string;
  usePinkTikky?: PinkTikkyPose;
}

export const LIVE_GIFT_CATALOG: LiveGiftItem[] = [
  {
    id: 'rose',
    name: 'กุหลาบ',
    icon: '🌹',
    coins: 1,
    tier: 'mini',
    accentGradient: 'from-rose-400 to-pink-500',
    tagline: 'ส่งกำลังใจหอมๆ หน้าเวที',
  },
  {
    id: 'pearl_heart',
    name: 'หัวใจมุกชมพู',
    icon: '💖',
    coins: 5,
    tier: 'mini',
    accentGradient: 'from-[#FF85CE] to-rose-500',
    tagline: 'ชอบไลฟ์นี้มากเลย!',
  },
  {
    id: 'gold_mic',
    name: 'ไมค์ทองคำ',
    icon: '🎤',
    coins: 10,
    tier: 'mid',
    accentGradient: 'from-[#F6D87E] to-[#D4AF37]',
    tagline: 'เสียงเพราะติดเทรนด์สุดๆ!',
  },
  {
    id: 'gold_keyboard',
    name: 'คีย์บอร์ดทองคำ',
    icon: '🎹',
    coins: 25,
    tier: 'mid',
    accentGradient: 'from-emerald-400 to-[#0E4D34]',
    tagline: 'จังหวะดี แจมดนตรีสดกัน!',
  },
  {
    id: 'diamond_guitar',
    name: 'กีตาร์เพชร',
    icon: '🎸',
    coins: 50,
    tier: 'mid',
    accentGradient: 'from-sky-400 via-cyan-400 to-emerald-500',
    tagline: 'โซโล่กีตาร์สุดมันส์สะเทือนเวที!',
  },
  {
    id: 'stage_spotlight',
    name: 'สปอตไลท์เวที',
    icon: '🪩',
    coins: 70,
    tier: 'mid',
    accentGradient: 'from-fuchsia-400 via-[#FF85CE] to-[#D4AF37]',
    tagline: 'เปิดไฟปาร์ตี้ให้ทั้งห้องไลฟ์!',
  },
  {
    id: 'tikky_dance',
    name: 'น้อง Pink Tikky เต้นเชียร์',
    icon: '🐯',
    coins: 139,
    tier: 'mega',
    accentGradient: 'from-[#FF85CE] via-[#F6D87E] to-[#D4AF37]',
    tagline: 'น้อง Pink Tikky 3D โชว์สเต็ปเชียร์เต็มจอ!',
    usePinkTikky: 'dance',
  },
  {
    id: 'concert_crown',
    name: 'มงกุฎซุปเปอร์สตาร์',
    icon: '👑',
    coins: 299,
    tier: 'mega',
    accentGradient: 'from-[#F6D87E] via-[#D4AF37] to-amber-600',
    tagline: 'เอฟเฟกต์มงกุฎทองอลังการเต็มเวที!',
  },
];

export interface CoinTopUpPackage {
  coins: number;
  priceThb: number;
  badge?: string;
}

export const COIN_TOPUP_PACKAGES: CoinTopUpPackage[] = [
  { coins: 5, priceThb: 5 },
  { coins: 10, priceThb: 9 },
  { coins: 20, priceThb: 18 },
  { coins: 30, priceThb: 25 },
  { coins: 40, priceThb: 35 },
  { coins: 50, priceThb: 42, badge: 'ยอดนิยม' },
  { coins: 70, priceThb: 59 },
  { coins: 139, priceThb: 109, badge: 'คุ้มสุด ✨' },
];

export interface LiveGuestSeat {
  id: string;
  name: string;
  initials: string;
  avatarGradient: string;
  badge: string;
  instrumentOrVibe: string;
  isAI?: boolean;
  isSpeaking: boolean;
  isMuted: boolean;
  likes: number;
}

export const INITIAL_COHOST_CANDIDATES: LiveGuestSeat[] = [
  {
    id: 'guest_khaohom',
    name: 'น้องข้าวหอม',
    initials: 'ขห',
    avatarGradient: 'from-[#FF85CE] to-[#E05288]',
    badge: '🎤 เสียงใสสายร้อง',
    instrumentOrVibe: 'ร้องเพลงอะคูสติก & คุยเล่น',
    isSpeaking: true,
    isMuted: false,
    likes: 1840,
  },
  {
    id: 'guest_mark',
    name: 'พี่มาร์ค',
    initials: 'มค',
    avatarGradient: 'from-[#0E4D34] to-[#237A57]',
    badge: '🎸 มือกีตาร์โปร่ง',
    instrumentOrVibe: 'แจมกีตาร์สด & บีทชิลล์',
    isSpeaking: false,
    isMuted: false,
    likes: 1420,
  },
  {
    id: 'guest_nene',
    name: 'เนเน่',
    initials: 'นน',
    avatarGradient: 'from-[#F6D87E] to-[#D4AF37]',
    badge: '🎹 คีย์บอร์ด & เอนเตอร์เทน',
    instrumentOrVibe: 'เล่นเปียโน & รับคำขอเพลง',
    isSpeaking: false,
    isMuted: false,
    likes: 1650,
  },
  {
    id: 'guest_nicha',
    name: 'ณิชา วัฒนากูล',
    initials: 'ณช',
    avatarGradient: 'from-[#FF85CE] to-[#B82D65]',
    badge: '✨ Top Creator',
    instrumentOrVibe: 'คุยเล่นแฟชั่น & ไลฟ์สไตล์',
    isSpeaking: false,
    isMuted: false,
    likes: 1290,
  },
  {
    id: 'guest_ton',
    name: 'ต้น ธีรภัทร',
    initials: 'ตภ',
    avatarGradient: 'from-[#185D40] to-[#0B2E20]',
    badge: '🎧 DJ & Talk Host',
    instrumentOrVibe: 'เปิดเพลงชิลล์ & เล่าเรื่องสนุก',
    isSpeaking: false,
    isMuted: false,
    likes: 980,
  },
  {
    id: 'guest_tikky',
    name: 'น้องพิงค์ ทิกกี้ 3D',
    initials: 'PT',
    avatarGradient: 'from-[#FF85CE] to-[#D4AF37]',
    badge: '🐯 Mascot 3D',
    instrumentOrVibe: 'เต้นเชียร์ & สร้างสีสันทั้งไลฟ์',
    isAI: true,
    isSpeaking: false,
    isMuted: false,
    likes: 3420,
  },
];

export interface LiveChatComment {
  id: string;
  user: string;
  badge?: string;
  text?: string;
  stickerPose?: PinkTikkyPose;
  stickerLabel?: string;
  isGift?: boolean;
  isSystem?: boolean;
}

export interface TopGifterEntry {
  name: string;
  initials: string;
  coins: number;
  role: string;
}

export interface LiveViewerItem {
  id: string;
  name: string;
  initials: string;
  avatarGradient: string;
  badge: string;
  status: string;
  giftedCoins: number;
}

export const INITIAL_LIVE_VIEWERS: LiveViewerItem[] = [
  {
    id: 'v_1',
    name: 'น้องข้าวหอม',
    initials: 'ขห',
    avatarGradient: 'from-[#FF85CE] to-[#E05288]',
    badge: 'VIP',
    status: 'กำลังส่งกำลังใจหน้าเวที',
    giftedCoins: 189,
  },
  {
    id: 'v_2',
    name: 'พี่มาร์ค',
    initials: 'มค',
    avatarGradient: 'from-[#0E4D34] to-[#237A57]',
    badge: '🎸 Fan',
    status: 'รอขึ้นแจมกีตาร์สด',
    giftedCoins: 110,
  },
  {
    id: 'v_3',
    name: 'เนเน่',
    initials: 'นน',
    avatarGradient: 'from-[#F6D87E] to-[#D4AF37]',
    badge: 'Lv.24',
    status: 'ขอเพลงรักเบาๆ 1 เพลงค่ะ',
    giftedCoins: 65,
  },
  {
    id: 'v_4',
    name: 'มายด์ ชมพูนุช',
    initials: 'มช',
    avatarGradient: 'from-rose-400 to-pink-500',
    badge: 'Lv.18',
    status: 'กดหัวใจรัวๆ ให้อยู่จ้า',
    giftedCoins: 25,
  },
  {
    id: 'v_5',
    name: 'ฟ้าใส ครีเอเตอร์',
    initials: 'ฟส',
    avatarGradient: 'from-emerald-500 to-teal-700',
    badge: 'Lv.15',
    status: 'ฟังเพลินมากเลย',
    giftedCoins: 10,
  },
  {
    id: 'v_6',
    name: 'กัปตัน อาร์ต',
    initials: 'กอ',
    avatarGradient: 'from-amber-400 to-yellow-600',
    badge: 'Lv.12',
    status: 'เพิ่งเข้ามาทักทายในไลฟ์',
    giftedCoins: 0,
  },
];

export interface LiveScheduleItem {
  id: string;
  dayLabel: string;
  time: string;
  title: string;
  category: LiveCategoryId;
  coHosts: string;
}

export const INITIAL_LIVE_SCHEDULE: LiveScheduleItem[] = [
  {
    id: 'sch_1',
    dayLabel: 'คืนนี้',
    time: '20:30 น.',
    title: 'อะคูสติกยามค่ำ ร้องสดตามคำขอ 🎸',
    category: 'music',
    coHosts: 'ร่วมแจมกับ พี่มาร์ค & น้องข้าวหอม',
  },
  {
    id: 'sch_2',
    dayLabel: 'พรุ่งนี้',
    time: '19:00 น.',
    title: 'เม้าท์มอยอัปเดตชีวิต + เฉลยเพลงลับ 💬',
    category: 'chat',
    coHosts: 'คุยชิลล์ 4 จอร่วมกับ เนเน่ & ณิชา',
  },
  {
    id: 'sch_3',
    dayLabel: 'วันเสาร์',
    time: '21:00 น.',
    title: 'Mini Concert PopLive & Pink Tikky Show 🎤',
    category: 'singing',
    coHosts: 'พิเศษ! แขกรับเชิญ น้อง Pink Tikky 3D',
  },
];

export const POPLIVE_STORAGE_KEY = 'popsocial_poplive_wallet_v2';
export const POPLIVE_REMINDERS_KEY = 'popsocial_poplive_schedule_reminders_v1';

export interface PopLivePersistedWallet {
  coins: number;
  diamonds: number;
}

export const DEFAULT_POPLIVE_WALLET: PopLivePersistedWallet = {
  coins: 30,
  diamonds: 680,
};

export function loadPopLiveWallet(): PopLivePersistedWallet {
  try {
    const raw = localStorage.getItem(POPLIVE_STORAGE_KEY);
    if (!raw) return DEFAULT_POPLIVE_WALLET;
    const parsed = JSON.parse(raw) as Partial<PopLivePersistedWallet>;
    return {
      coins: typeof parsed.coins === 'number' ? parsed.coins : DEFAULT_POPLIVE_WALLET.coins,
      diamonds:
        typeof parsed.diamonds === 'number'
          ? parsed.diamonds
          : DEFAULT_POPLIVE_WALLET.diamonds,
    };
  } catch {
    return DEFAULT_POPLIVE_WALLET;
  }
}

export function loadScheduleReminders(): string[] {
  try {
    const raw = localStorage.getItem(POPLIVE_REMINDERS_KEY);
    if (!raw) return ['sch_1'];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : ['sch_1'];
  } catch {
    return ['sch_1'];
  }
}

export const AUTO_VIEWER_COMMENTS = [
  { user: 'มายด์ ชมพูนุช', badge: 'Lv.18', text: 'ภาพชัดมากกก น้อง Pink Tikky น่ารักสุดๆ 💗' },
  { user: 'พี่มาร์ค', badge: '🎸 Fan', text: 'เสียงกีตาร์กับเสียงร้องเข้ากันมากครับ ชวนขึ้นแจมได้เลย!' },
  { user: 'ฟ้าใส ครีเอเตอร์', badge: 'Lv.24', text: 'กดใจรัวๆ ให้แล้วจ้า บรรยากาศอบอุ่นมาก ✨' },
  { user: 'เนเน่', badge: 'VIP', text: 'ขอเพลงอะคูสติกฟังสบายๆ สัก 1 เพลงได้ไหมคะ 🎶' },
  { user: 'น้องข้าวหอม', badge: 'Lv.20', text: 'ขอขึ้นไลฟ์ร่วมคุยเล่นด้วยคนได้ไหมคะ 🙋‍♀️' },
  { user: 'กัปตัน อาร์ต', badge: 'Lv.15', text: 'เอฟเฟกต์เสียงปรบมือกับพลุฉลองสนุกมากเลย 👏🎉' },
];
