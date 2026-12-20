import type { FeedAvatarVariant, FeedPost } from '../../types/feed';

export interface ProfileTargetDescriptor {
  isOwner: boolean;
  authorId?: string;
  authorName: string;
  authorAvatar?: FeedAvatarVariant;
  authorAvatarUrl?: string;
}

export interface ProfileIntroDetails {
  bio: string;
  work: string;
  education: string;
  currentCity: string;
  hometown: string;
  relationship: string;
  website: string;
  joinedDate: string;
  hobbies: string[];
}

export type FriendRelationStatus = 'friend' | 'requested' | 'none';

export interface ProfileCommunityPerson {
  id: string;
  name: string;
  avatarVariant: FeedAvatarVariant;
  roleTitle: string;
  mutualFriends: number;
  followersLabel: string;
  coverScene: NonNullable<FeedPost['mediaScene']>;
  defaultRelation: FriendRelationStatus;
  intro: ProfileIntroDetails;
}

const OWNER_INTRO_STORAGE_KEY = 'popsocial_profile_intro_v1';
const FRIEND_STATUS_STORAGE_KEY = 'popsocial_profile_friends_v1';

export const DEFAULT_OWNER_INTRO: ProfileIntroDetails = {
  bio: 'แชร์เรื่องราวดีๆ แรงบันดาลใจ และโมเมนต์อบอุ่นร่วมกับชุมชน PopSocial ✨',
  work: 'Creator & Community Host ที่ UniSociety · PopSocial',
  education: 'จบการศึกษาด้านนิเทศศาสตร์และสื่อดิจิทัล',
  currentCity: 'กรุงเทพมหานคร, ประเทศไทย',
  hometown: 'เชียงใหม่, ประเทศไทย',
  relationship: 'เปิดรับมิตรภาพและแรงบันดาลใจใหม่ๆ',
  website: 'unisociety.app/popsocial',
  joinedDate: 'เข้าร่วมเมื่อ มกราคม 2025',
  hobbies: ['ถ่ายภาพ', 'คาเฟ่ฮอปปิ้ง', 'ดนตรีอะคูสติก', 'ท่องเที่ยวเชิงวัฒนธรรม'],
};

export const COMMUNITY_PROFILE_DIRECTORY: ProfileCommunityPerson[] = [
  {
    id: 'creator-khaohom',
    name: 'น้องข้าวหอม',
    avatarVariant: 'khaohom',
    roleTitle: 'Cafe & Lifestyle Creator',
    mutualFriends: 18,
    followersLabel: '12.4K ผู้ติดตาม',
    coverScene: 'ari-cafe',
    defaultRelation: 'friend',
    intro: {
      bio: 'สายคาเฟ่ฮอปปิ้ง รีวิวลาเต้หอมๆ และมุมถ่ายรูปแสงสวยรอบกรุงเทพฯ ☕🌸',
      work: 'Lifestyle Blogger ที่ PopSocial Thailand',
      education: 'ศึกษาที่ มหาวิทยาลัยธรรมศาสตร์',
      currentCity: 'อารีย์, กรุงเทพมหานคร',
      hometown: 'กรุงเทพมหานคร',
      relationship: 'โสด',
      website: 'popsocial.app/@khaohom',
      joinedDate: 'เข้าร่วมเมื่อ กุมภาพันธ์ 2025',
      hobbies: ['คาเฟ่', 'ถ่ายภาพฟิล์ม', 'เบเกอรี่'],
    },
  },
  {
    id: 'creator-pmark',
    name: 'พี่มาร์ค',
    avatarVariant: 'pmark',
    roleTitle: 'Travel & PopClips Filmmaker',
    mutualFriends: 24,
    followersLabel: '28.9K ผู้ติดตาม',
    coverScene: 'doi-suthep-clip',
    defaultRelation: 'friend',
    intro: {
      bio: 'บันทึกธรรมชาติ เสียงลมหนาว และเรื่องราวการเดินทางทั่วไทยผ่าน PopClips 🏔️🎥',
      work: 'Video Director ที่ Northern Frame Studio',
      education: 'จบการศึกษาที่ มหาวิทยาลัยเชียงใหม่',
      currentCity: 'เชียงใหม่, ประเทศไทย',
      hometown: 'เชียงราย, ประเทศไทย',
      relationship: 'มีความสุขกับการเดินทาง',
      website: 'popsocial.app/@pmark',
      joinedDate: 'เข้าร่วมเมื่อ มกราคม 2025',
      hobbies: ['เดินป่า', 'ตัดต่อวิดีโอ', 'กาแฟดริป'],
    },
  },
  {
    id: 'creator-somsai',
    name: 'ส้มใส',
    avatarVariant: 'somsai',
    roleTitle: 'Visual Artist & AI Designer',
    mutualFriends: 15,
    followersLabel: '19.2K ผู้ติดตาม',
    coverScene: 'thai-ai-pavilion',
    defaultRelation: 'friend',
    intro: {
      bio: 'นักออกแบบงานภาพโทนเขียวเข้ม-ทองแชมเปญ และศิลปะสร้างสรรค์ร่วมสมัย 🎨✨',
      work: 'Art Director ที่ Pastel Atelier Phuket',
      education: 'จบการศึกษาที่ มหาวิทยาลัยศิลปากร',
      currentCity: 'ภูเก็ต, ประเทศไทย',
      hometown: 'ภูเก็ต, ประเทศไทย',
      relationship: 'โสด',
      website: 'popsocial.app/@somsai',
      joinedDate: 'เข้าร่วมเมื่อ มีนาคม 2025',
      hobbies: ['วาดภาพดิจิทัล', 'จัดดอกไม้', 'ดีไซน์ฉากไลฟ์'],
    },
  },
  {
    id: 'creator-nene',
    name: 'เนเน่',
    avatarVariant: 'nene',
    roleTitle: 'PopMeet Host & Storyteller',
    mutualFriends: 21,
    followersLabel: '16.8K ผู้ติดตาม',
    coverScene: 'community-sunset',
    defaultRelation: 'friend',
    intro: {
      bio: 'ชวนคุยเรื่องการท่องเที่ยวเชิงวัฒนธรรม และสร้างพื้นที่อบอุ่นสำหรับทุกคนบน PopMeet 🌿💛',
      work: 'Community Host ที่ PopSocial',
      education: 'จบการศึกษาที่ มหาวิทยาลัยขอนแก่น',
      currentCity: 'ขอนแก่น, ประเทศไทย',
      hometown: 'ขอนแก่น, ประเทศไทย',
      relationship: 'โสด',
      website: 'popsocial.app/@nene',
      joinedDate: 'เข้าร่วมเมื่อ กุมภาพันธ์ 2025',
      hobbies: ['พอดแคสต์', 'ท่องเที่ยวชุมชน', 'อ่านหนังสือ'],
    },
  },
  {
    id: 'creator-songkhun',
    name: 'ซองคุณ',
    avatarVariant: 'songkhun',
    roleTitle: 'Pop Studio Colorist',
    mutualFriends: 19,
    followersLabel: '22.1K ผู้ติดตาม',
    coverScene: 'thai-ai-pavilion',
    defaultRelation: 'friend',
    intro: {
      bio: 'แชร์เทคนิคแต่งคลิป PopClips และสูตรปรับแสงสไตล์ฟิล์มละมุน ✨🎞️',
      work: 'Senior Colorist ที่ Pop Studio',
      education: 'จบการศึกษาด้านภาพยนตร์และสื่อดิจิทัล',
      currentCity: 'กรุงเทพมหานคร, ประเทศไทย',
      hometown: 'นนทบุรี, ประเทศไทย',
      relationship: 'โสด',
      website: 'popsocial.app/@songkhun',
      joinedDate: 'เข้าร่วมเมื่อ มกราคม 2025',
      hobbies: ['กล้องฟิล์ม', 'แต่งสีวิดีโอ', 'ดนตรีแจ๊ส'],
    },
  },
  {
    id: 'creator-boss',
    name: 'บอส',
    avatarVariant: 'boss',
    roleTitle: 'Community Strategist',
    mutualFriends: 14,
    followersLabel: '11.3K ผู้ติดตาม',
    coverScene: 'community-sunset',
    defaultRelation: 'friend',
    intro: {
      bio: 'แบ่งปันแนวคิดการสร้างคอมมูนิตี้คุณภาพและมิตรภาพที่ยั่งยืนบน PopSocial 🤝',
      work: 'Community Lead ที่ UniSociety',
      education: 'จบการศึกษาที่ จุฬาลงกรณ์มหาวิทยาลัย',
      currentCity: 'กรุงเทพมหานคร, ประเทศไทย',
      hometown: 'ชลบุรี, ประเทศไทย',
      relationship: 'มีแฟนแล้ว',
      website: 'popsocial.app/@boss',
      joinedDate: 'เข้าร่วมเมื่อ มกราคม 2025',
      hobbies: ['วิ่งมาราธอน', 'เวิร์กชอป', 'ธุรกิจเพื่อสังคม'],
    },
  },
  {
    id: 'creator-milin',
    name: 'มิลิน',
    avatarVariant: 'milin',
    roleTitle: 'Acoustic Musician',
    mutualFriends: 12,
    followersLabel: '14.5K ผู้ติดตาม',
    coverScene: 'ari-cafe',
    defaultRelation: 'friend',
    intro: {
      bio: 'เล่นกีตาร์โปร่งและร้องเพลงอะคูสติกเบาๆ ให้ทุกคนผ่อนคลายทุกบ่ายวันหยุด 🎸🎶',
      work: 'นักดนตรีอิสระ & Live Performer',
      education: 'จบการศึกษาด้านดุริยางคศิลป์',
      currentCity: 'กรุงเทพมหานคร, ประเทศไทย',
      hometown: 'นครปฐม, ประเทศไทย',
      relationship: 'โสด',
      website: 'popsocial.app/@milin',
      joinedDate: 'เข้าร่วมเมื่อ เมษายน 2025',
      hobbies: ['กีตาร์อะคูสติก', 'แต่งเพลง', 'ชาเขียวมัทฉะ'],
    },
  },
  {
    id: 'creator-tonnam',
    name: 'ต้นน้ำ',
    avatarVariant: 'tonnam',
    roleTitle: 'Urban Photographer',
    mutualFriends: 16,
    followersLabel: '13.7K ผู้ติดตาม',
    coverScene: 'doi-suthep-clip',
    defaultRelation: 'friend',
    intro: {
      bio: 'ตามล่ามุมถ่ายรูปสวยๆ และแสงเย็นทั่วกรุงเทพฯ สำหรับสายคอนเทนต์ 📸🌇',
      work: 'ช่างภาพอิสระ ที่ Tonnam Visuals',
      education: 'จบการศึกษาที่ มหาวิทยาลัยเทคโนโลยีพระจอมเกล้าธนบุรี',
      currentCity: 'กรุงเทพมหานคร, ประเทศไทย',
      hometown: 'สุราษฎร์ธานี, ประเทศไทย',
      relationship: 'โสด',
      website: 'popsocial.app/@tonnam',
      joinedDate: 'เข้าร่วมเมื่อ มีนาคม 2025',
      hobbies: ['ถ่ายภาพสตรีท', 'ปั่นจักรยาน', 'ท่องเที่ยว'],
    },
  },
  {
    id: 'creator-ploy',
    name: 'พลอยใส',
    avatarVariant: 'khaohom',
    roleTitle: 'Wellness & Culinary Creator',
    mutualFriends: 9,
    followersLabel: '9.6K ผู้ติดตาม',
    coverScene: 'ari-cafe',
    defaultRelation: 'friend',
    intro: {
      bio: 'แชร์สูตรอาหารโฮมเมดน่ารักๆ และไลฟ์สไตล์ดูแลใจให้สดใสทุกวัน 🥐🌿',
      work: 'Food Stylist & Content Creator',
      education: 'จบการศึกษาด้านคหกรรมศาสตร์',
      currentCity: 'กรุงเทพมหานคร, ประเทศไทย',
      hometown: 'หัวหิน, ประจวบคีรีขันธ์',
      relationship: 'โสด',
      website: 'popsocial.app/@ploysai',
      joinedDate: 'เข้าร่วมเมื่อ พฤษภาคม 2025',
      hobbies: ['ทำขนม', 'โยคะยามเช้า', 'จัดโต๊ะอาหาร'],
    },
  },
];

export const loadOwnerProfileIntro = (userId: string): ProfileIntroDetails => {
  if (typeof window === 'undefined') return { ...DEFAULT_OWNER_INTRO };
  try {
    const raw = window.localStorage.getItem(`${OWNER_INTRO_STORAGE_KEY}:${userId}`);
    if (!raw) return { ...DEFAULT_OWNER_INTRO };
    const parsed = JSON.parse(raw) as Partial<ProfileIntroDetails>;
    return {
      ...DEFAULT_OWNER_INTRO,
      ...parsed,
      hobbies: Array.isArray(parsed.hobbies)
        ? parsed.hobbies.filter((h): h is string => typeof h === 'string')
        : DEFAULT_OWNER_INTRO.hobbies,
    };
  } catch {
    return { ...DEFAULT_OWNER_INTRO };
  }
};

export const saveOwnerProfileIntro = (userId: string, intro: ProfileIntroDetails): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${OWNER_INTRO_STORAGE_KEY}:${userId}`, JSON.stringify(intro));
  } catch {
    // Ignore storage quota restrictions cleanly
  }
};

export const loadFriendStatuses = (userId: string): Record<string, FriendRelationStatus> => {
  const defaults: Record<string, FriendRelationStatus> = {};
  for (const person of COMMUNITY_PROFILE_DIRECTORY) {
    defaults[person.name] = person.defaultRelation;
  }
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(`${FRIEND_STATUS_STORAGE_KEY}:${userId}`);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Record<string, FriendRelationStatus>;
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
};

export const saveFriendStatuses = (
  userId: string,
  statuses: Record<string, FriendRelationStatus>
): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${FRIEND_STATUS_STORAGE_KEY}:${userId}`, JSON.stringify(statuses));
  } catch {
    // Ignore storage restrictions cleanly
  }
};

export const findCommunityProfileByName = (
  authorName: string,
  fallbackAvatar?: FeedAvatarVariant
): ProfileCommunityPerson => {
  const matched = COMMUNITY_PROFILE_DIRECTORY.find((p) => p.name === authorName);
  if (matched) return matched;
  return {
    id: `creator-${authorName}`,
    name: authorName,
    avatarVariant: fallbackAvatar ?? 'nene',
    roleTitle: 'PopSocial Creator',
    mutualFriends: 8,
    followersLabel: '5.2K ผู้ติดตาม',
    coverScene: 'community-sunset',
    defaultRelation: 'none',
    intro: {
      bio: `สมาชิกชุมชน PopSocial · ยินดีที่ได้รู้จักทุกคนค่ะ ✨`,
      work: 'Creator บน PopSocial',
      education: 'ชุมชนการเรียนรู้ UniSociety',
      currentCity: 'ประเทศไทย',
      hometown: 'ประเทศไทย',
      relationship: 'เปิดรับมิตรภาพใหม่ๆ',
      website: 'unisociety.app/popsocial',
      joinedDate: 'เข้าร่วมเมื่อ 2025',
      hobbies: ['PopSocial', 'สร้างสรรค์คอนเทนต์'],
    },
  };
};
