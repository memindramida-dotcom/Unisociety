import type { PinkTikkyPose } from '../messenger/PinkTikkySticker';

export type MemberRank = 'commander' | 'moderator' | 'verified';

export const MEMBER_RANK_META: Record<
  MemberRank,
  { icon: string; label: string; pillClass: string }
> = {
  commander: {
    icon: '👑',
    label: 'แม่ทัพสูงสุด',
    pillClass: 'bg-[#0E4D34] text-[#F6D87E] border border-[#D4AF37]',
  },
  moderator: {
    icon: '🛡️',
    label: 'ผู้ดูแล',
    pillClass: 'bg-[#FFFBE6] text-[#8F6510] border border-[#D4AF37]/80',
  },
  verified: {
    icon: '✨',
    label: 'สมาชิกยืนยันตัวตน',
    pillClass: 'bg-[#FFE4EC] text-[#B82D65] border border-[#FF85CE]/65',
  },
};

export interface PopChatTeam {
  id: string;
  name: string;
  shortCode: string;
  description: string;
  memberCount: number;
  onlineCount: number;
  accentGradient: string;
}

export type PopChatChannelKind = 'announcement' | 'text' | 'voice' | 'meeting';

export interface PopChatChannel {
  id: string;
  teamId: string;
  name: string;
  description: string;
  kind: PopChatChannelKind;
  unreadCount?: number;
}

export interface PopChatAttachment {
  id: string;
  name: string;
  kind: 'image' | 'document' | 'link';
  url: string;
  sizeLabel?: string;
  uploadedBy: string;
  uploadedAt: string;
  channelId: string;
}

export interface PopChatPollOption {
  id: string;
  label: string;
  votes: number;
  votedByMe?: boolean;
}

export interface PopChatPoll {
  id: string;
  teamId: string;
  channelId: string;
  question: string;
  createdBy: string;
  createdAt: string;
  options: PopChatPollOption[];
  closed?: boolean;
}

export interface PopChatMessage {
  id: string;
  channelId: string;
  authorName: string;
  authorInitials: string;
  authorAvatarGradient: string;
  authorAvatarImageUrl?: string;
  authorAvatarSymbol?: string;
  authorUsePinkTikky?: boolean;
  authorIsSubProfile?: boolean;
  authorRank: MemberRank;
  isAI?: boolean;
  isPinned?: boolean;
  kind: 'text' | 'sticker' | 'image' | 'file' | 'poll';
  text?: string;
  stickerPose?: PinkTikkyPose;
  stickerLabel?: string;
  attachment?: PopChatAttachment;
  pollId?: string;
  timestamp: string;
  reactions?: Record<string, number>;
}

export interface PopChatTeamNote {
  id: string;
  teamId: string;
  title: string;
  content: string;
  authorName: string;
  authorRank: MemberRank;
  createdAt: string;
  pinned: boolean;
}

export interface PopChatAlbumPhoto {
  id: string;
  url: string;
  caption: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface PopChatAlbum {
  id: string;
  teamId: string;
  title: string;
  description: string;
  createdBy: string;
  createdAt: string;
  photos: PopChatAlbumPhoto[];
}

export type SubProfileAvatarType = 'image' | 'pink_tikky' | 'symbol';

export interface MeetingSubProfile {
  id: string;
  displayName: string;
  roleLabel: string;
  avatarType: SubProfileAvatarType;
  avatarImageUrl?: string;
  avatarSymbol?: string;
  avatarGradient: string;
  createdAt: string;
}

export interface PopMeetParticipant {
  id: string;
  name: string;
  initials: string;
  avatarGradient: string;
  avatarImageUrl?: string;
  avatarSymbol?: string;
  usePinkTikkyAvatar?: boolean;
  isSubProfile?: boolean;
  rank: MemberRank;
  roleTitle: string;
  isSpeaking: boolean;
  isMuted: boolean;
  cameraOn: boolean;
  handRaised: boolean;
  isSelf?: boolean;
  isAI?: boolean;
}

export const POPCHAT_STORAGE_KEYS = {
  messages: 'popsocial_popchat_messages_v1',
  notes: 'popsocial_popchat_notes_v1',
  polls: 'popsocial_popchat_polls_v1',
  vault: 'popsocial_popchat_vault_v1',
  albums: 'popsocial_popchat_albums_v1',
  subProfiles: 'popsocial_popmeet_sub_profiles_v1',
  roomProfileMap: 'popsocial_popmeet_room_profile_map_v1',
} as const;

export const INITIAL_MEETING_SUB_PROFILES: MeetingSubProfile[] = [
  {
    id: 'sub_exec_formal',
    displayName: 'รมิดา · Executive Host',
    roleLabel: 'โปรไฟล์งานทางการ',
    avatarType: 'symbol',
    avatarSymbol: '💼',
    avatarGradient: 'from-[#0E4D34] to-[#D4AF37]',
    createdAt: 'ตั้งค่าเริ่มต้น',
  },
  {
    id: 'sub_dev_team',
    displayName: 'Mind · Product Architect',
    roleLabel: 'โปรไฟล์ทีมพัฒนา',
    avatarType: 'symbol',
    avatarSymbol: '💻',
    avatarGradient: 'from-[#14532D] to-[#10B981]',
    createdAt: 'ตั้งค่าเริ่มต้น',
  },
  {
    id: 'sub_privacy_tikky',
    displayName: 'Pink Tikky Host (โหมดส่วนตัว)',
    roleLabel: 'โปรไฟล์ไม่เปิดเผยใบหน้า',
    avatarType: 'pink_tikky',
    avatarGradient: 'from-[#FF85CE] to-[#D4AF37]',
    createdAt: 'ตั้งค่าเริ่มต้น',
  },
];

export const INITIAL_POPCHAT_TEAMS: PopChatTeam[] = [
  {
    id: 'team_unisociety',
    name: 'ทีมพัฒนา UniSociety',
    shortCode: 'US',
    description: 'ศูนย์บัญชาการออกแบบ พัฒนา และเปิดตัวฟีเจอร์หลักของ UniSociety & PopSocial',
    memberCount: 128,
    onlineCount: 18,
    accentGradient: 'from-[#0E4D34] to-[#1A6B4A]',
  },
  {
    id: 'team_pioneer_th',
    name: 'ศูนย์ประสานงาน Pioneer ไทย',
    shortCode: 'PI',
    description: 'ชุมชนแกนนำ พาร์ตเนอร์ร้านค้า Pi Modern Trade และผู้ประสานงานทั่วประเทศไทย',
    memberCount: 342,
    onlineCount: 34,
    accentGradient: 'from-[#8F6510] to-[#D4AF37]',
  },
];

export const INITIAL_POPCHAT_CHANNELS: PopChatChannel[] = [
  // Team 1: UniSociety Dev Team
  {
    id: 'us_announcements',
    teamId: 'team_unisociety',
    name: 'ประกาศจากแม่ทัพ',
    description: 'ประกาศสำคัญ นโยบายหลัก และกำหนดการเปิดตัวเวอร์ชันใหม่ (ปักหมุดถาวร)',
    kind: 'announcement',
    unreadCount: 1,
  },
  {
    id: 'us_planning',
    teamId: 'team_unisociety',
    name: 'ห้องประชุมวางแผน',
    description: 'วางแผนสปรินต์ โหวตมติทีม แนบสเปกงาน และส่งสติกเกอร์น้อง Pink Tikky',
    kind: 'text',
    unreadCount: 3,
  },
  {
    id: 'us_delivery',
    teamId: 'team_unisociety',
    name: 'ส่งงานและพูดคุยทีม',
    description: 'อัปเดตงานรายวัน ส่งไฟล์ออกแบบ 4K และประสานงานระหว่างทีม',
    kind: 'text',
  },
  {
    id: 'us_voice_lounge',
    teamId: 'team_unisociety',
    name: 'ห้องเสียงทีมงาน (Drop-in Voice)',
    description: 'แตะเพื่อเข้าคุยเสียงทันทีแบบไม่ต้องโทรจิก',
    kind: 'voice',
  },
  {
    id: 'us_popmeet_main',
    teamId: 'team_unisociety',
    name: 'ห้องประชุมใหญ่ (PopMeet Conference)',
    description: 'ประชุมวิดีโอ แชร์หน้าจอ คำบรรยายสด ไทย/อังกฤษ และสรุปประชุม AI',
    kind: 'meeting',
  },

  // Team 2: Pioneer Thailand
  {
    id: 'pi_announcements',
    teamId: 'team_pioneer_th',
    name: 'ประกาศจากแม่ทัพ',
    description: 'ข่าวสารอย่างเป็นทางการสำหรับเครือข่าย Pioneer ประเทศไทย',
    kind: 'announcement',
    unreadCount: 2,
  },
  {
    id: 'pi_planning',
    teamId: 'team_pioneer_th',
    name: 'ห้องประชุมวางแผน',
    description: 'ประสานงานกิจกรรมระดับภูมิภาคและเวิร์กชอปพาร์ตเนอร์',
    kind: 'text',
  },
  {
    id: 'pi_delivery',
    teamId: 'team_pioneer_th',
    name: 'ส่งงานและพูดคุยทีม',
    description: 'แลกเปลี่ยนสื่อประชาสัมพันธ์และรายงานความคืบหน้าชุมชน',
    kind: 'text',
  },
  {
    id: 'pi_voice_lounge',
    teamId: 'team_pioneer_th',
    name: 'ห้องเสียงทีมงาน (Drop-in Voice)',
    description: 'คุยเสียงประสานงานด่วนได้ตลอด 24 ชั่วโมง',
    kind: 'voice',
  },
  {
    id: 'pi_popmeet_main',
    teamId: 'team_pioneer_th',
    name: 'ห้องประชุมใหญ่ (PopMeet Conference)',
    description: 'ประชุมรวมผู้นำชุมชนทั่วไทยพร้อมระบบคำบรรยายสด',
    kind: 'meeting',
  },
];

export const INITIAL_POPCHAT_POLLS: PopChatPoll[] = [
  {
    id: 'poll_release_day',
    teamId: 'team_unisociety',
    channelId: 'us_planning',
    question: 'ลงมติวันเปิดตัวแคมเปญ PopChat & PopMeet เวอร์ชันใหม่ของทีม',
    createdBy: 'รมิดา มูลชัย',
    createdAt: 'วันนี้ 09:30',
    options: [
      { id: 'opt_1', label: 'วันศุกร์นี้ 19:00 น. (พร้อมประชุมเปิดบ้าน)', votes: 14, votedByMe: true },
      { id: 'opt_2', label: 'วันเสาร์ 14:00 น. (ช่วงบ่ายคนสะดวกเยอะ)', votes: 9 },
      { id: 'opt_3', label: 'วันอาทิตย์ 20:00 น. (ช่วงไพรม์ไทม์)', votes: 5 },
    ],
  },
  {
    id: 'poll_pioneer_city',
    teamId: 'team_pioneer_th',
    channelId: 'pi_planning',
    question: 'จังหวัดจัดเวิร์กชอป Pioneer ไทย รอบถัดไป',
    createdBy: 'บอส กิตติพงศ์',
    createdAt: 'เมื่อวาน 18:10',
    options: [
      { id: 'p_opt_1', label: 'กรุงเทพมหานคร (โซนรัชดา-อโศก)', votes: 22 },
      { id: 'p_opt_2', label: 'เชียงใหม่ (โซนนิมมาน)', votes: 17 },
      { id: 'p_opt_3', label: 'ขอนแก่น & ออนไลน์พร้อมกันทาง PopMeet', votes: 19 },
    ],
  },
];

export const INITIAL_POPCHAT_VAULT: Record<string, PopChatAttachment[]> = {
  team_unisociety: [
    {
      id: 'vault_1',
      name: 'UniSociety_Master_Roadmap_Q4.pdf',
      kind: 'document',
      url: '#vault-roadmap-q4',
      sizeLabel: '2.4 MB · ถาวร',
      uploadedBy: 'รมิดา มูลชัย',
      uploadedAt: 'วันนี้ 09:10',
      channelId: 'us_announcements',
    },
    {
      id: 'vault_2',
      name: 'Pink_Tikky_3D_Brand_Sheet.jpg',
      kind: 'image',
      url: '/assets/pink-tikky/front_0.png',
      sizeLabel: '420 KB · ถาวร',
      uploadedBy: 'พลอยไพลิน สุขใจ',
      uploadedAt: 'วันนี้ 09:40',
      channelId: 'us_delivery',
    },
    {
      id: 'vault_3',
      name: 'PopStudio_4K_Color_Guidelines.pdf',
      kind: 'document',
      url: '#vault-color-guide',
      sizeLabel: '1.8 MB · ถาวร',
      uploadedBy: 'ต้น ธีรภัทร',
      uploadedAt: 'เมื่อวาน 17:25',
      channelId: 'us_planning',
    },
    {
      id: 'vault_4',
      name: 'https://unisociety.app/design-tokens-luxury',
      kind: 'link',
      url: 'https://unisociety.app/design-tokens-luxury',
      sizeLabel: 'ลิงก์อ้างอิงถาวร',
      uploadedBy: 'ณิชา วัฒนากูล',
      uploadedAt: 'เมื่อวาน 15:02',
      channelId: 'us_planning',
    },
  ],
  team_pioneer_th: [
    {
      id: 'vault_pi_1',
      name: 'คู่มือร้านค้า_Pi_Modern_Trade_2026.pdf',
      kind: 'document',
      url: '#vault-pi-guide',
      sizeLabel: '3.1 MB · ถาวร',
      uploadedBy: 'บอส กิตติพงศ์',
      uploadedAt: 'วันนี้ 08:30',
      channelId: 'pi_announcements',
    },
    {
      id: 'vault_pi_2',
      name: 'Pink_Tikky_Event_Mascot.png',
      kind: 'image',
      url: '/assets/pink-tikky/front_right_45.png',
      sizeLabel: '380 KB · ถาวร',
      uploadedBy: 'รมิดา มูลชัย',
      uploadedAt: 'เมื่อวาน 14:20',
      channelId: 'pi_delivery',
    },
  ],
};

export const INITIAL_POPCHAT_ALBUMS: Record<string, PopChatAlbum[]> = {
  team_unisociety: [
    {
      id: 'alb_mascot',
      teamId: 'team_unisociety',
      title: 'คอลเลกชันมาสคอตน้อง Pink Tikky 3D',
      description: 'ภาพต้นฉบับมุมมอง 360° สำหรับงานแคมเปญและสติกเกอร์ทีม',
      createdBy: 'พลอยไพลิน สุขใจ',
      createdAt: 'วันนี้ 09:45',
      photos: [
        {
          id: 'ph_1',
          url: '/assets/pink-tikky/front_0.png',
          caption: 'มุมหน้าตรง 0° FRONT',
          uploadedBy: 'พลอยไพลิน สุขใจ',
          uploadedAt: 'วันนี้ 09:45',
        },
        {
          id: 'ph_2',
          url: '/assets/pink-tikky/front_right_45.png',
          caption: 'มุมเอียงขวา 45° FRONT-RIGHT',
          uploadedBy: 'พลอยไพลิน สุขใจ',
          uploadedAt: 'วันนี้ 09:46',
        },
        {
          id: 'ph_3',
          url: '/assets/pink-tikky/front_left_315.png',
          caption: 'มุมเอียงซ้าย 315° FRONT-LEFT',
          uploadedBy: 'พลอยไพลิน สุขใจ',
          uploadedAt: 'วันนี้ 09:47',
        },
      ],
    },
    {
      id: 'alb_brand',
      teamId: 'team_unisociety',
      title: 'ภาพโปรไฟล์ & มุมข้างงานพรีเซนต์',
      description: 'อัลบั้มเก็บรูปสำหรับพรีเซนต์ในห้องประชุม PopMeet',
      createdBy: 'ต้น ธีรภัทร',
      createdAt: 'เมื่อวาน 16:30',
      photos: [
        {
          id: 'ph_4',
          url: '/assets/pink-tikky/right_90.png',
          caption: 'มุมข้างขวา 90° RIGHT',
          uploadedBy: 'ต้น ธีรภัทร',
          uploadedAt: 'เมื่อวาน 16:30',
        },
        {
          id: 'ph_5',
          url: '/assets/pink-tikky/left_270.png',
          caption: 'มุมข้างซ้าย 270° LEFT',
          uploadedBy: 'ต้น ธีรภัทร',
          uploadedAt: 'เมื่อวาน 16:32',
        },
      ],
    },
  ],
  team_pioneer_th: [
    {
      id: 'alb_pi_1',
      teamId: 'team_pioneer_th',
      title: 'สื่อประชาสัมพันธ์ Pioneer ไทย',
      description: 'ชุดภาพมาสคอตและป้ายงานสำหรับพาร์ตเนอร์ทุกจังหวัด',
      createdBy: 'บอส กิตติพงศ์',
      createdAt: 'เมื่อวาน 19:00',
      photos: [
        {
          id: 'ph_pi_1',
          url: '/assets/pink-tikky/avatar_front.png',
          caption: 'อวาตาร์ทางการน้อง Pink Tikky',
          uploadedBy: 'บอส กิตติพงศ์',
          uploadedAt: 'เมื่อวาน 19:00',
        },
      ],
    },
  ],
};

export const INITIAL_POPCHAT_NOTES: Record<string, PopChatTeamNote[]> = {
  team_unisociety: [
    {
      id: 'tn_1',
      teamId: 'team_unisociety',
      title: 'เช็กลิสต์เตรียมเปิดระบบ PopChat & PopMeet',
      content:
        '1. ทดสอบคลังไฟล์ถาวรไม่มีวันหมดอายุ\n2. ตรวจความแม่นยำคำบรรยายสด (ไทย/อังกฤษ) ในห้อง PopMeet\n3. อัปเดตสติกเกอร์น้อง Pink Tikky 3D ครบ 12 ท่า',
      authorName: 'รมิดา มูลชัย',
      authorRank: 'commander',
      createdAt: 'วันนี้ 09:15',
      pinned: true,
    },
    {
      id: 'tn_2',
      teamId: 'team_unisociety',
      title: 'วาระประชุมประจำสัปดาห์ (พฤหัสบดี 14:00 น.)',
      content:
        'สรุปผลโหวตวันเปิดตัว และรีวิวไฟล์สีทองแชมเปญ + เขียวมรกตของหน้า PopMeet Conference',
      authorName: 'ต้น ธีรภัทร',
      authorRank: 'moderator',
      createdAt: 'เมื่อวาน 18:40',
      pinned: false,
    },
  ],
  team_pioneer_th: [
    {
      id: 'tn_pi_1',
      teamId: 'team_pioneer_th',
      title: 'แนวทางการลงทะเบียนร้านค้า Pi Modern Trade',
      content:
        'พาร์ตเนอร์ทุกจังหวัดสามารถอัปโหลดเอกสารเข้าระบบคลังไฟล์ถาวรได้ทันที ไฟล์จะไม่หมดอายุและตรวจสอบย้อนหลังได้ตลอดเวลา',
      authorName: 'บอส กิตติพงศ์',
      authorRank: 'commander',
      createdAt: 'วันนี้ 08:45',
      pinned: true,
    },
  ],
};

export const INITIAL_POPCHAT_MESSAGES: Record<string, PopChatMessage[]> = {
  us_announcements: [
    {
      id: 'pc_ann_1',
      channelId: 'us_announcements',
      authorName: 'รมิดา มูลชัย',
      authorInitials: 'รม',
      authorAvatarGradient: 'from-[#0E4D34] to-[#D4AF37]',
      authorRank: 'commander',
      isPinned: true,
      kind: 'text',
      text: '📢 ประกาศอย่างเป็นทางการ: ตั้งแต่วันนี้ทีมพัฒนา UniSociety ย้ายมาประสานงานใน PopChat & PopMeet อย่างเต็มรูปแบบ ทุกไฟล์และรูปภาพในกลุ่มจะถูกเก็บไว้ใน "คลังไฟล์ถาวร" ไม่มีวันหมดอายุค่ะ 👑✨',
      timestamp: '09:05',
      reactions: { '❤️': 18, '👏': 12, '🔥': 9 },
    },
    {
      id: 'pc_ann_2',
      channelId: 'us_announcements',
      authorName: 'รมิดา มูลชัย',
      authorInitials: 'รม',
      authorAvatarGradient: 'from-[#0E4D34] to-[#D4AF37]',
      authorRank: 'commander',
      kind: 'file',
      text: 'แนบแผนงานหลัก Q4 เก็บเข้าคลังไฟล์ถาวรเรียบร้อยแล้วค่ะ',
      attachment: INITIAL_POPCHAT_VAULT.team_unisociety[0],
      timestamp: '09:10',
      reactions: { '👍': 14 },
    },
  ],
  us_planning: [
    {
      id: 'pc_pl_1',
      channelId: 'us_planning',
      authorName: 'ต้น ธีรภัทร',
      authorInitials: 'ตภ',
      authorAvatarGradient: 'from-[#1B4332] to-[#D4AF37]',
      authorRank: 'moderator',
      kind: 'text',
      text: 'อัปเดตห้องประชุม PopMeet พร้อมระบบคำบรรยายสด ไทย/อังกฤษ และวงแหวนไฟสีทองรอบผู้พูดเรียบร้อยแล้วครับทุกคน!',
      timestamp: '09:22',
      reactions: { '🔥': 7, '👏': 5 },
    },
    {
      id: 'pc_pl_2',
      channelId: 'us_planning',
      authorName: 'น้องพิงค์ ทิกกี้ AI',
      authorInitials: 'PT',
      authorAvatarGradient: 'from-[#FF85CE] to-[#D4AF37]',
      authorRank: 'verified',
      isAI: true,
      kind: 'sticker',
      stickerPose: 'cheer',
      stickerLabel: 'สู้ๆ นะ',
      timestamp: '09:24',
      reactions: { '💗': 11 },
    },
    {
      id: 'pc_pl_3',
      channelId: 'us_planning',
      authorName: 'รมิดา มูลชัย',
      authorInitials: 'รม',
      authorAvatarGradient: 'from-[#0E4D34] to-[#D4AF37]',
      authorRank: 'commander',
      kind: 'poll',
      pollId: 'poll_release_day',
      timestamp: '09:30',
    },
  ],
  us_delivery: [
    {
      id: 'pc_del_1',
      channelId: 'us_delivery',
      authorName: 'พลอยไพลิน สุขใจ',
      authorInitials: 'พพ',
      authorAvatarGradient: 'from-[#D4AF37] to-[#FF85CE]',
      authorRank: 'verified',
      kind: 'image',
      text: 'ส่งภาพต้นฉบับน้อง Pink Tikky 3D เก็บเข้าคลังไฟล์ถาวรและอัลบั้มงานแล้วนะคะ 🌸',
      attachment: INITIAL_POPCHAT_VAULT.team_unisociety[1],
      timestamp: '09:40',
      reactions: { '❤️': 10, '✨': 6 },
    },
  ],
  pi_announcements: [
    {
      id: 'pc_pi_ann_1',
      channelId: 'pi_announcements',
      authorName: 'บอส กิตติพงศ์',
      authorInitials: 'บก',
      authorAvatarGradient: 'from-[#8F6510] to-[#D4AF37]',
      authorRank: 'commander',
      isPinned: true,
      kind: 'text',
      text: '👑 ยินดีต้อนรับแกนนำ Pioneer ไทยทุกจังหวัดสู่ศูนย์ประสานงาน PopChat & PopMeet ครับ สามารถเข้าห้องประชุมใหญ่หรือดาวน์โหลดคู่มือจากคลังไฟล์ถาวรได้ทันที',
      timestamp: '08:30',
      reactions: { '🙏': 21, '🔥': 15 },
    },
  ],
  pi_planning: [
    {
      id: 'pc_pi_pl_1',
      channelId: 'pi_planning',
      authorName: 'บอส กิตติพงศ์',
      authorInitials: 'บก',
      authorAvatarGradient: 'from-[#8F6510] to-[#D4AF37]',
      authorRank: 'commander',
      kind: 'poll',
      pollId: 'poll_pioneer_city',
      timestamp: 'เมื่อวาน 18:10',
    },
  ],
  pi_delivery: [
    {
      id: 'pc_pi_del_1',
      channelId: 'pi_delivery',
      authorName: 'ณิชา วัฒนากูล',
      authorInitials: 'ณช',
      authorAvatarGradient: 'from-[#0E4D34] to-[#237A57]',
      authorRank: 'verified',
      kind: 'text',
      text: 'ทีมเชียงใหม่พร้อมเชื่อมต่อห้องประชุม PopMeet รอบบ่ายนี้แล้วค่ะ 🌿✨',
      timestamp: '09:12',
      reactions: { '❤️': 8 },
    },
  ],
};

export const INITIAL_MEET_PARTICIPANTS: PopMeetParticipant[] = [
  {
    id: 'p_self',
    name: 'คุณ (เจ้าภาพห้องประชุม)',
    initials: 'คุณ',
    avatarGradient: 'from-[#0E4D34] to-[#D4AF37]',
    rank: 'commander',
    roleTitle: 'แม่ทัพสูงสุด · Host',
    isSpeaking: true,
    isMuted: false,
    cameraOn: true,
    handRaised: false,
    isSelf: true,
  },
  {
    id: 'p_ton',
    name: 'ต้น ธีรภัทร',
    initials: 'ตภ',
    avatarGradient: 'from-[#1B4332] to-[#237A57]',
    rank: 'moderator',
    roleTitle: 'Lead Architect',
    isSpeaking: false,
    isMuted: false,
    cameraOn: true,
    handRaised: false,
  },
  {
    id: 'p_nicha',
    name: 'ณิชา วัฒนากูล',
    initials: 'ณช',
    avatarGradient: 'from-[#0E4D34] to-[#FF85CE]',
    rank: 'verified',
    roleTitle: 'Community Host',
    isSpeaking: false,
    isMuted: true,
    cameraOn: true,
    handRaised: true,
  },
  {
    id: 'p_tikky_ai',
    name: 'น้องพิงค์ ทิกกี้ AI',
    initials: 'PT',
    avatarGradient: 'from-[#FF85CE] to-[#D4AF37]',
    rank: 'verified',
    roleTitle: 'ผู้ช่วยจดสรุปประชุม AI',
    isSpeaking: false,
    isMuted: false,
    cameraOn: true,
    handRaised: false,
    isAI: true,
  },
  {
    id: 'p_ploy',
    name: 'พลอยไพลิน สุขใจ',
    initials: 'พพ',
    avatarGradient: 'from-[#D4AF37] to-[#FF85CE]',
    rank: 'verified',
    roleTitle: 'Creative Designer',
    isSpeaking: false,
    isMuted: true,
    cameraOn: false,
    handRaised: false,
  },
  {
    id: 'p_boss',
    name: 'บอส กิตติพงศ์',
    initials: 'บก',
    avatarGradient: 'from-[#8F6510] to-[#0E4D34]',
    rank: 'moderator',
    roleTitle: 'Pioneer Coordinator',
    isSpeaking: false,
    isMuted: false,
    cameraOn: true,
    handRaised: false,
  },
];

export interface LiveCaptionLine {
  speaker: string;
  th: string;
  en: string;
}

export const LIVE_CAPTION_SCRIPT: LiveCaptionLine[] = [
  {
    speaker: 'คุณ (เจ้าภาพห้องประชุม)',
    th: 'สวัสดีทีมงานทุกท่านค่ะ วันนี้เราจะสรุปแผนเปิดตัว PopChat & PopMeet และเช็กคลังไฟล์ถาวรร่วมกัน',
    en: 'Hello everyone! Today we will finalize the PopChat & PopMeet launch plan and review the Zero-Expiration Vault.',
  },
  {
    speaker: 'ต้น ธีรภัทร',
    th: 'ระบบแยกห้องแชทงานกับห้องเสียง Drop-in Voice พร้อมใช้งานเต็ม 100% แล้วครับ ไม่มีแชทไหลปนกันแน่นอน',
    en: 'The separated text channels and Drop-in Voice lounge are 100% ready—no more cluttered group threads.',
  },
  {
    speaker: 'ณิชา วัฒนากูล',
    th: 'ขอเสริมเรื่องคำบรรยายสดสองภาษาค่ะ ผู้พิการทางการได้ยินสามารถอ่านไทยและอังกฤษไปพร้อมกันได้ชัดเจนมากเลยค่ะ',
    en: 'Adding on bilingual live captions: deaf and hard-of-hearing members can follow both Thai and English smoothly in real time.',
  },
  {
    speaker: 'บอส กิตติพงศ์',
    th: 'ฝั่ง Pioneer ไทยทุกจังหวัดชอบฟีเจอร์โพลโหวตและคลังไฟล์ถาวรมากครับ เพราะเอกสารร้านค้าจะไม่หมดอายุอีกต่อไป',
    en: 'Pioneer Thailand coordinators love Team Polls and the Zero-Expiration Vault—merchant documents will never expire again.',
  },
  {
    speaker: 'น้องพิงค์ ทิกกี้ AI',
    th: 'น้องพิงค์ ทิกกี้จดประเด็นสำคัญและรายการ Action Items ให้ครบแล้วค่ะ กดปุ่ม "สรุปการประชุม AI" เพื่อบันทึกเป็นโน้ตกลุ่มได้เลยนะคะ ✨',
    en: 'Pink Tikky AI has captured all key decisions and action items—tap "AI Summary" anytime to pin them to team notes.',
  },
];

export const formatPopChatTime = (): string => {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
};

export function loadPopChatStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}
