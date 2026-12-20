import type { PinkTikkyPose } from './PinkTikkySticker';

export type NoteCategory = 'todo' | 'money' | 'appointment' | 'important';

export interface MessengerNoteItem {
  id: string;
  text: string;
  category: NoteCategory;
  authorName: string;
  createdAt: string;
  done: boolean;
}

export interface SharedFeedPostCard {
  postId: string;
  authorName: string;
  excerpt: string;
  imageUrl?: string;
}

export interface MessengerMessage {
  id: string;
  sender: 'me' | 'them';
  senderName?: string;
  kind: 'text' | 'sticker' | 'emoji' | 'image' | 'shared_post' | 'note_alert';
  text?: string;
  stickerPose?: PinkTikkyPose;
  stickerLabel?: string;
  emoji?: string;
  imageUrl?: string;
  sharedPost?: SharedFeedPostCard;
  timestamp: string;
  reaction?: string;
}

export type GroupAvatarPreset = 'pink_tikky' | 'emerald_gold' | 'family_rose' | 'team_mint';

export interface MessengerContact {
  id: string;
  name: string;
  role: string;
  avatarColor: string;
  initials: string;
  online: boolean;
  activeNote?: string;
  unreadCount: number;
  archived?: boolean;
  hidden?: boolean;
  isAI?: boolean;
  isFriend: boolean;
  isGroup?: boolean;
  groupMembers?: string[];
  groupAvatarPreset?: GroupAvatarPreset;
}

export interface MessengerFriendRequest {
  id: string;
  name: string;
  mutualText: string;
  initials: string;
  avatarColor: string;
}

export interface MessengerMessageRequest {
  id: string;
  name: string;
  preview: string;
  initials: string;
  avatarColor: string;
  time: string;
}

export type ReportCategoryId =
  | 'harassment'
  | 'scam'
  | 'nsfw'
  | 'child_safety'
  | 'animal_cruelty'
  | 'impersonation';

export interface ReportCategoryOption {
  id: ReportCategoryId;
  icon: string;
  label: string;
}

export const REPORT_CATEGORIES: ReportCategoryOption[] = [
  { id: 'harassment', icon: '🚫', label: 'คุกคามหรือกลั่นแกล้ง (Harassment / Bullying)' },
  { id: 'scam', icon: '⚠️', label: 'สแปมหรือหลอกลวง / ฟิชชิ่ง (Scam / Fraud)' },
  { id: 'nsfw', icon: '🔞', label: 'เนื้อหาไม่เหมาะสมหรือลามกอนาจาร (Inappropriate / NSFW)' },
  { id: 'child_safety', icon: '🧸', label: 'ละเมิดความปลอดภัยเด็กและเยาวชน (Child Safety Violation)' },
  { id: 'animal_cruelty', icon: '🐾', label: 'ทารุณกรรมสัตว์หรือความรุนแรง (Animal Cruelty / Violence)' },
  { id: 'impersonation', icon: '🎭', label: 'แอบอ้างเป็นบุคคลอื่น (Impersonation)' },
];

export interface SafetyReportRecord {
  id: string;
  targetChatId: string;
  targetName: string;
  messageId?: string;
  messageExcerpt?: string;
  category: ReportCategoryId;
  details?: string;
  createdAt: string;
}

export interface UnblockRequestItem {
  id: string;
  senderId: string;
  senderName: string;
  senderInitials: string;
  senderAvatarColor: string;
  message: string;
  sentAt: string;
}

export const MESSAGE_REACTION_OPTIONS = ['❤️', '😂', '😮', '😢', '😡', '👍'] as const;

export const NOTE_CATEGORY_META: Record<
  NoteCategory,
  { icon: string; label: string; badgeBg: string }
> = {
  todo: { icon: '✅', label: 'ต้องทำ', badgeBg: 'bg-emerald-100 text-[#0E4D34]' },
  money: { icon: '💰', label: 'เงิน', badgeBg: 'bg-amber-100 text-[#8F6510]' },
  appointment: { icon: '📅', label: 'นัดหมาย', badgeBg: 'bg-sky-100 text-sky-900' },
  important: { icon: '⭐', label: 'สำคัญ', badgeBg: 'bg-[#FFE4EC] text-[#B82D65]' },
};

export const MESSENGER_MESSAGES_KEY = 'popsocial_messenger_all_messages_v1';
export const MESSENGER_NOTES_KEY = 'popsocial_messenger_notes_by_chat_v1';
export const MESSENGER_GROUPS_KEY = 'popsocial_messenger_group_chats_v1';
export const MESSENGER_BLOCKED_KEY = 'popsocial_messenger_blocked_users_v1';
export const MESSENGER_PERMANENT_BLOCKED_KEY = 'popsocial_messenger_perm_blocked_v1';
export const MESSENGER_UNBLOCK_REQUESTS_KEY = 'popsocial_messenger_unblock_requests_v1';
export const MESSENGER_FRIENDS_KEY = 'popsocial_messenger_friends_list_v1';
export const MESSENGER_REPORTS_KEY = 'popsocial_messenger_safety_reports_v1';

export const INITIAL_MESSENGER_CONTACTS: MessengerContact[] = [
  {
    id: 'chat_ai_tikky',
    name: 'น้องพิงค์ ทิกกี้ & จินนี่ AI',
    role: 'ผู้ช่วยอัจฉริยะ UniSociety',
    avatarColor: 'from-[#FF85CE] to-[#D4AF37]',
    initials: '🐯',
    online: true,
    activeNote: 'เรียกคุยได้ 24 ชม. ✨',
    unreadCount: 1,
    isAI: true,
    isFriend: true,
  },
  {
    id: 'chat_khaohom',
    name: 'น้องข้าวหอม',
    role: 'เพื่อนสนิทสายทำขนม · PopSocial',
    avatarColor: 'from-[#FF85CE] to-[#E05288]',
    initials: 'ขห',
    online: true,
    activeNote: 'อบครัวซองต์หอมๆ 🥐',
    unreadCount: 1,
    isFriend: true,
  },
  {
    id: 'chat_mark',
    name: 'พี่มาร์ค',
    role: 'พี่ชายสายถ่ายภาพ · UniSociety',
    avatarColor: 'from-[#0E4D34] to-[#1D6F4E]',
    initials: 'พม',
    online: true,
    activeNote: 'ออกทริปถ่ายรูปอยู่ 📸',
    unreadCount: 0,
    isFriend: true,
  },
  {
    id: 'chat_somsai',
    name: 'ส้มใส',
    role: 'ครีเอเตอร์สายบิวตี้ · PopClips',
    avatarColor: 'from-[#F59E0B] to-[#D4AF37]',
    initials: 'สส',
    online: true,
    activeNote: 'รีวิวลิปโทนชมพูมุก 💄',
    unreadCount: 0,
    isFriend: true,
  },
  {
    id: 'chat_nene',
    name: 'เนเน่',
    role: 'สายท่องเที่ยวและคาเฟ่',
    avatarColor: 'from-[#EC4899] to-[#FF85CE]',
    initials: 'นน',
    online: true,
    activeNote: 'อยู่ทะเลหัวหิน 🌊',
    unreadCount: 0,
    isFriend: true,
  },
  {
    id: 'chat_songkhun',
    name: 'ซองคุณ',
    role: 'เพื่อนสายดนตรีและไลฟ์สด',
    avatarColor: 'from-[#166534] to-[#D4AF37]',
    initials: 'ซค',
    online: false,
    activeNote: 'ซ้อมกีตาร์เย็นนี้ 🎸',
    unreadCount: 0,
    isFriend: true,
  },
  {
    id: 'chat_milin',
    name: 'มิลิน',
    role: 'ดีไซเนอร์เครื่องประดับ',
    avatarColor: 'from-[#D4AF37] to-[#B08322]',
    initials: 'มล',
    online: true,
    activeNote: 'ออกแบบคอลใหม่ ✨',
    unreadCount: 0,
    isFriend: true,
  },
  {
    id: 'chat_tonnam',
    name: 'ต้นน้ำ',
    role: 'เพื่อนสายสุขภาพและวิ่งมาราธอน',
    avatarColor: 'from-[#0F766E] to-[#10B981]',
    initials: 'ตน',
    online: true,
    activeNote: 'วิ่งสวนลุม 10 กม. 🏃',
    unreadCount: 0,
    isFriend: true,
  },
  {
    id: 'chat_nicha',
    name: 'ณิชา วัฒนากูล',
    role: 'ครีเอเตอร์สายคาเฟ่ · PopSocial',
    avatarColor: 'from-[#0E4D34] to-[#237A57]',
    initials: 'ณช',
    online: true,
    activeNote: 'จิบกาแฟอยู่เชียงใหม่ ☕',
    unreadCount: 2,
    isFriend: true,
  },
  {
    id: 'chat_ton',
    name: 'ต้น ธีรภัทร',
    role: 'ทีมพัฒนา UniSociety',
    avatarColor: 'from-[#1B4332] to-[#D4AF37]',
    initials: 'ตภ',
    online: true,
    activeNote: 'กำลังตัดต่อคลิป 4K 🎬',
    unreadCount: 1,
    isFriend: true,
  },
  {
    id: 'chat_ploy',
    name: 'พลอยไพลิน สุขใจ',
    role: 'ดีไซเนอร์แฟชั่นชุดไทย',
    avatarColor: 'from-[#D4AF37] to-[#FF85CE]',
    initials: 'พพ',
    online: true,
    activeNote: 'ชุดใหม่พร้อมส่ง 🌸',
    unreadCount: 0,
    isFriend: true,
  },
  {
    id: 'chat_boss',
    name: 'บอส กิตติพงศ์',
    role: 'พาร์ตเนอร์ธุรกิจ Pi Modern Trade',
    avatarColor: 'from-[#164A37] to-[#0B2D20]',
    initials: 'บก',
    online: false,
    activeNote: 'ประชุมถึงบ่าย 3',
    unreadCount: 0,
    isFriend: true,
  },
  {
    id: 'chat_baibua',
    name: 'ใบบัว พัชรินทร์',
    role: 'เพื่อนสายจัดดอกไม้และงานคราฟต์',
    avatarColor: 'from-[#15803D] to-[#FF85CE]',
    initials: 'บบ',
    online: true,
    activeNote: 'จัดช่อกุหลาบชมพู 🌷',
    unreadCount: 0,
    isFriend: true,
  },
  {
    id: 'chat_peem',
    name: 'ภีม ภานุวัฒน์',
    role: 'ครีเอเตอร์สายไอทีและแกดเจ็ต',
    avatarColor: 'from-[#0E4D34] to-[#0F766E]',
    initials: 'ภภ',
    online: true,
    activeNote: 'เทสไมค์ไลฟ์สดใหม่ 🎙️',
    unreadCount: 0,
    isFriend: true,
  },
  {
    id: 'chat_nammon',
    name: 'น้ำมนต์ ชลธิชา',
    role: 'เพื่อนสายโยคะและดูแลผิว',
    avatarColor: 'from-[#F472B6] to-[#D4AF37]',
    initials: 'นม',
    online: false,
    activeNote: 'คลาสพิลาทิสเย็นนี้ 🧘‍♀️',
    unreadCount: 0,
    isFriend: true,
  },
  {
    id: 'chat_gun',
    name: 'กันต์ ธนกฤต',
    role: 'นักวางแผนการตลาดดิจิทัล',
    avatarColor: 'from-[#14532D] to-[#B08322]',
    initials: 'กธ',
    online: true,
    activeNote: 'วางแคมเปญ PopSocial 📊',
    unreadCount: 0,
    isFriend: true,
  },
  {
    id: 'chat_praewa',
    name: 'แพรวา วรัญญา',
    role: 'นักวาดภาพประกอบดิจิทัล',
    avatarColor: 'from-[#DB2777] to-[#FF85CE]',
    initials: 'พว',
    online: true,
    activeNote: 'วาดสติกเกอร์ชุดใหม่ 🎨',
    unreadCount: 0,
    isFriend: true,
  },
  {
    id: 'chat_win',
    name: 'วิน วัชรพล',
    role: 'บาริสต้าและเจ้าของร้านกาแฟ',
    avatarColor: 'from-[#78350F] to-[#D4AF37]',
    initials: 'วว',
    online: false,
    activeNote: 'คั่วเมล็ดกาแฟรอบเช้า ☕',
    unreadCount: 0,
    isFriend: true,
  },
  {
    id: 'chat_lookpeach',
    name: 'ลูกพีช พิชญา',
    role: 'เพื่อนสายแฟชั่นและรีวิวอาหาร',
    avatarColor: 'from-[#FB7185] to-[#F59E0B]',
    initials: 'ลพ',
    online: true,
    activeNote: 'ตามล่าชาไทยร้านเด็ด 🧋',
    unreadCount: 0,
    isFriend: true,
  },
  {
    id: 'chat_ken',
    name: 'เคน ภาคิน',
    role: 'โปรดิวเซอร์วิดีโอและอีเวนต์',
    avatarColor: 'from-[#064E3B] to-[#D4AF37]',
    initials: 'คภ',
    online: true,
    activeNote: 'เตรียมงานอีเวนต์สุดสัปดาห์ 🎥',
    unreadCount: 0,
    isFriend: true,
  },
  {
    id: 'chat_stranger_sara',
    name: 'สราญรัตน์ (ยังไม่ได้เป็นเพื่อน)',
    role: 'ผู้ใช้ทั่วไป · ยังไม่ได้ยืนยันเป็นเพื่อน',
    avatarColor: 'from-[#6E7D75] to-[#42524A]',
    initials: 'สร',
    online: true,
    unreadCount: 1,
    isFriend: false,
  },
  {
    id: 'chat_blocked_kitti',
    name: 'กิตติศักดิ์ วรโชติ',
    role: 'ผู้ใช้ที่ถูกบล็อก',
    avatarColor: 'from-[#5A5A66] to-[#2F2F38]',
    initials: 'กศ',
    online: false,
    unreadCount: 0,
    isFriend: false,
  },
];

export const INITIAL_FRIENDS_IDS: string[] = INITIAL_MESSENGER_CONTACTS.filter(
  (c) => c.isFriend
).map((c) => c.id);

export const INITIAL_BLOCKED_IDS: string[] = ['chat_blocked_kitti'];

export const INITIAL_UNBLOCK_REQUESTS: UnblockRequestItem[] = [
  {
    id: 'ubr_init_1',
    senderId: 'chat_blocked_kitti',
    senderName: 'กิตติศักดิ์ วรโชติ',
    senderInitials: 'กศ',
    senderAvatarColor: 'from-[#5A5A66] to-[#2F2F38]',
    message:
      'ขอโทษจริงๆ นะครับที่วันก่อนส่งข้อความรบกวนบ่อยเกินไป ผมเข้าใจแล้วและจะเคารพความเป็นส่วนตัวครับ หากสะดวกขอโอกาสกลับมาคุยงานกันใหม่นะครับ',
    sentAt: 'เมื่อวาน 21:14',
  },
];

export const INITIAL_MESSAGES_BY_CHAT: Record<string, MessengerMessage[]> = {
  chat_ai_tikky: [
    {
      id: 'm_ai_1',
      sender: 'them',
      kind: 'sticker',
      stickerPose: 'hi',
      stickerLabel: 'สวัสดีจ้า',
      timestamp: '09:15',
    },
    {
      id: 'm_ai_2',
      sender: 'them',
      kind: 'text',
      text: 'สวัสดีค่ะ! น้องพิงค์ ทิกกี้กับจินนี่พร้อมช่วยจดโน้ตและคุยเป็นเพื่อนเสมอ ส่งสติกเกอร์มาทักทายกันได้เลยนะคะ 💖',
      timestamp: '09:15',
    },
  ],
  chat_khaohom: [
    {
      id: 'm_kh_1',
      sender: 'them',
      kind: 'text',
      text: 'เพิ่งอบครัวซองต์เนยสดเสร็จใหม่ๆ เลยค่ะ เดี๋ยวเก็บไว้ให้นะคะ 🥐✨',
      timestamp: '10:12',
    },
  ],
  chat_mark: [
    {
      id: 'm_mk_1',
      sender: 'them',
      kind: 'text',
      text: 'รูปเซตงานวันก่อนแต่งสีเสร็จแล้วนะครับ เดี๋ยวอัปเข้ากลุ่มให้เลย 📸',
      timestamp: '09:50',
    },
  ],
  chat_somsai: [
    {
      id: 'm_ss_1',
      sender: 'them',
      kind: 'text',
      text: 'ลิปสีชมพูมุกอันใหม่สวยมาก เดี๋ยวถ่ายคลิป PopClips รีวิวคู่กันนะ 💄',
      timestamp: '09:35',
    },
  ],
  chat_nene: [
    {
      id: 'm_nn_1',
      sender: 'them',
      kind: 'text',
      text: 'ทะเลหัวหินอากาศดีมากก รอบหน้าชวนตั้งกลุ่มไปเที่ยวด้วยกันนะ 🌊',
      timestamp: '09:20',
    },
  ],
  chat_songkhun: [
    {
      id: 'm_sk_1',
      sender: 'them',
      kind: 'text',
      text: 'คืนนี้มีไลฟ์อะคูสติกตอนสองทุ่ม แวะมาฟังกันได้นะครับ 🎸',
      timestamp: 'เมื่อวาน',
    },
  ],
  chat_milin: [
    {
      id: 'm_ml_1',
      sender: 'them',
      kind: 'text',
      text: 'ส่งแบบต่างหูทองคำพาสเทลให้ช่วยเลือกหน่อยนะคะ ✨',
      timestamp: 'เมื่อวาน',
    },
  ],
  chat_tonnam: [
    {
      id: 'm_tn_1',
      sender: 'them',
      kind: 'text',
      text: 'เช้าวันอาทิตย์ไปวิ่งสวนลุมกันไหม อากาศกำลังสบายเลย 🏃‍♂️',
      timestamp: 'เมื่อวาน',
    },
  ],
  chat_nicha: [
    {
      id: 'm_n_1',
      sender: 'them',
      kind: 'text',
      text: 'มายด์ พรุ่งนี้เรานัดถ่ายคอนเทนต์คาเฟ่กันกี่โมงดีคะ?',
      timestamp: '10:02',
    },
    {
      id: 'm_n_2',
      sender: 'me',
      kind: 'text',
      text: 'เจอกัน 10 โมงเช้าได้เลยจ้า เดี๋ยวโน้ตไว้ในห้องนี้กันลืมนะ ✨',
      timestamp: '10:04',
    },
    {
      id: 'm_n_3',
      sender: 'them',
      kind: 'sticker',
      stickerPose: 'ok',
      stickerLabel: 'โอเคเลย',
      timestamp: '10:05',
    },
  ],
  chat_ton: [
    {
      id: 'm_t_1',
      sender: 'them',
      kind: 'text',
      text: 'ส่งคลิปตัวอย่าง Pop Studio 4K ให้ตรวจแล้วนะครับ ฝากเช็กสีทองขอบเฟรมให้หน่อย',
      timestamp: '09:42',
    },
  ],
  chat_ploy: [
    {
      id: 'm_p_1',
      sender: 'them',
      kind: 'text',
      text: 'ลายผ้าไหมชมพูมุกเสร็จแล้วนะคะ เดี๋ยวส่งรูปให้ดูเย็นนี้เลยค่ะ 🌸',
      timestamp: 'เมื่อวาน',
    },
  ],
  chat_boss: [
    {
      id: 'm_b_1',
      sender: 'them',
      kind: 'text',
      text: 'ขอบคุณสำหรับสรุปยอดสัปดาห์นี้ครับ ทุกอย่างเรียบร้อยดีมาก',
      timestamp: 'เมื่อวาน',
    },
  ],
  chat_baibua: [
    {
      id: 'm_bb_1',
      sender: 'them',
      kind: 'text',
      text: 'จัดช่อกุหลาบชมพูเสร็จแล้วค่ะ น่ารักละมุนมาก 🌷',
      timestamp: 'เมื่อวาน',
    },
  ],
  chat_peem: [
    {
      id: 'm_pm_1',
      sender: 'them',
      kind: 'text',
      text: 'ไมค์รุ่นใหม่เสียงใสมากครับ เดี๋ยวแชร์รีวิวให้ในห้องกลุ่มนะ 🎙️',
      timestamp: 'เมื่อวาน',
    },
  ],
  chat_nammon: [
    {
      id: 'm_nm_1',
      sender: 'them',
      kind: 'text',
      text: 'เย็นนี้ไปคลาสพิลาทิสด้วยกันไหมคะ เผื่อจองเสื่อไว้ให้ 🧘‍♀️',
      timestamp: '2 วันที่แล้ว',
    },
  ],
  chat_gun: [
    {
      id: 'm_gn_1',
      sender: 'them',
      kind: 'text',
      text: 'แผนโปรโมตแคมเปญเดือนหน้าพร้อมพรีเซนต์แล้วครับ 📊',
      timestamp: '2 วันที่แล้ว',
    },
  ],
  chat_praewa: [
    {
      id: 'm_pw_1',
      sender: 'them',
      kind: 'text',
      text: 'วาดภาพประกอบโทนมรกต-ทองเสร็จแล้ว เดี๋ยวส่งไฟล์ให้ดูนะคะ 🎨',
      timestamp: '2 วันที่แล้ว',
    },
  ],
  chat_win: [
    {
      id: 'm_wn_1',
      sender: 'them',
      kind: 'text',
      text: 'มีเมล็ดกาแฟคั่วอ่อนล็อตใหม่เข้ามาร้าน แวะมาชิมได้นะครับ ☕',
      timestamp: '3 วันที่แล้ว',
    },
  ],
  chat_lookpeach: [
    {
      id: 'm_lp_1',
      sender: 'them',
      kind: 'text',
      text: 'เจอร้านชาไทยเข้มข้นเปิดใหม่ ต้องรวมแก๊งไปชิมให้ได้นะ 🧋',
      timestamp: '3 วันที่แล้ว',
    },
  ],
  chat_ken: [
    {
      id: 'm_kn_1',
      sender: 'them',
      kind: 'text',
      text: 'คิวถ่ายทำอีเวนต์สุดสัปดาห์คอนเฟิร์มครบหมดแล้วครับ 🎥',
      timestamp: '3 วันที่แล้ว',
    },
  ],
  chat_stranger_sara: [
    {
      id: 'm_s_1',
      sender: 'them',
      kind: 'text',
      text: 'สวัสดีค่ะ เห็นโพสต์ใน PopSocial น่าสนใจมาก อยากสอบถามรายละเอียดเพิ่มเติมค่ะ',
      timestamp: '10:18',
    },
  ],
  chat_blocked_kitti: [
    {
      id: 'm_bk_1',
      sender: 'them',
      kind: 'text',
      text: 'ข้อความก่อนหน้านี้ถูกจำกัดการมองเห็นเนื่องจากบัญชีนี้ถูกบล็อก',
      timestamp: '2 วันที่แล้ว',
    },
  ],
};

export const INITIAL_NOTES_BY_CHAT: Record<string, MessengerNoteItem[]> = {
  chat_nicha: [
    {
      id: 'note_n_1',
      text: 'นัดถ่ายคลิปคาเฟ่ริมแม่น้ำ 10:00 น. เตรียมชุดโทนขาว-ทอง',
      category: 'appointment',
      authorName: 'รมิดา มูลชัย',
      createdAt: '10:04',
      done: false,
    },
    {
      id: 'note_n_2',
      text: 'แบ่งค่ากาแฟและค่าสถานที่ 450 บาท',
      category: 'money',
      authorName: 'ณิชา วัฒนากูล',
      createdAt: '10:06',
      done: false,
    },
  ],
  chat_ton: [
    {
      id: 'note_t_1',
      text: 'เช็กไฟล์ส่งออก Pop Studio 4K 60fps ก่อนโพสต์ลงหน้าฟีด',
      category: 'todo',
      authorName: 'ต้น ธีรภัทร',
      createdAt: '09:45',
      done: false,
    },
  ],
  chat_ai_tikky: [
    {
      id: 'note_ai_1',
      text: 'ลองส่งสติกเกอร์น้องพิงค์ ทิกกี้ทั้ง 12 ท่าให้เพื่อนดู',
      category: 'important',
      authorName: 'น้องพิงค์ ทิกกี้',
      createdAt: '09:16',
      done: false,
    },
  ],
};

export const INITIAL_FRIEND_REQUESTS: MessengerFriendRequest[] = [
  {
    id: 'fr_1',
    name: 'เมษา อินทรโชติ',
    mutualText: 'มีเพื่อนร่วมกัน 14 คน ใน UniSociety',
    initials: 'มอ',
    avatarColor: 'from-[#FF85CE] to-[#E05288]',
  },
  {
    id: 'fr_2',
    name: 'ธนกร ศรีสุข',
    mutualText: 'มีเพื่อนร่วมกัน 8 คน · ครีเอเตอร์ PopClips',
    initials: 'ธศ',
    avatarColor: 'from-[#0E4D34] to-[#D4AF37]',
  },
];

export const INITIAL_MESSAGE_REQUESTS: MessengerMessageRequest[] = [
  {
    id: 'mr_1',
    name: 'ร้านขนมไทยแม่มะลิ',
    preview: 'สวัสดีค่ะ สนใจร่วมรีวิวชุดของขวัญพรีเมียมใน PopSocial ค่ะ',
    initials: 'มล',
    avatarColor: 'from-[#D4AF37] to-[#B08322]',
    time: '18 นาทีที่แล้ว',
  },
];

export const formatNowTime = (): string => {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
};

export function loadStoredMessages(): Record<string, MessengerMessage[]> {
  try {
    const raw = localStorage.getItem(MESSENGER_MESSAGES_KEY);
    if (!raw) return INITIAL_MESSAGES_BY_CHAT;
    const parsed = JSON.parse(raw) as Record<string, MessengerMessage[]>;
    if (!parsed || typeof parsed !== 'object') return INITIAL_MESSAGES_BY_CHAT;
    return { ...INITIAL_MESSAGES_BY_CHAT, ...parsed };
  } catch {
    return INITIAL_MESSAGES_BY_CHAT;
  }
}

export function loadStoredNotes(): Record<string, MessengerNoteItem[]> {
  try {
    const raw = localStorage.getItem(MESSENGER_NOTES_KEY);
    if (!raw) return INITIAL_NOTES_BY_CHAT;
    const parsed = JSON.parse(raw) as Record<string, MessengerNoteItem[]>;
    if (!parsed || typeof parsed !== 'object') return INITIAL_NOTES_BY_CHAT;
    return { ...INITIAL_NOTES_BY_CHAT, ...parsed };
  } catch {
    return INITIAL_NOTES_BY_CHAT;
  }
}

export function loadStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}
