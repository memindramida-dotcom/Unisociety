import type { CanonicalReactionKind, FeedComment, FeedPost } from '../../types/feed';
import type { UserIdentity } from '../../types/popsocial';

export type PageCategoryId =
  | 'ครีเอเตอร์ดิจิทัล'
  | 'แบรนด์สินค้า'
  | 'ชุมชนความรู้'
  | 'องค์กรการกุศล';

export const PAGE_CATEGORIES: PageCategoryId[] = [
  'ครีเอเตอร์ดิจิทัล',
  'แบรนด์สินค้า',
  'ชุมชนความรู้',
  'องค์กรการกุศล',
];

export interface CommunityComment {
  id: string;
  authorName: string;
  authorInitials: string;
  text: string;
  createdAt: string;
}

export interface CreatorPagePost {
  id: string;
  content: string;
  imageUrl?: string;
  videoLabel?: string;
  createdAt: string;
  likes: number;
  likedByMe?: boolean;
  myReaction?: CanonicalReactionKind;
  sharesCount?: number;
  comments: FeedComment[];
}

export interface PageSocialSignals {
  likedByFriends: string[];
  friendsOfFriendsCount: number;
  trendingScore: number;
  interestTags: string[];
}

export interface CreatorPageItem {
  id: string;
  name: string;
  handle: string;
  category: PageCategoryId;
  description: string;
  aboutLocation: string;
  aboutWebsite: string;
  avatarUrl?: string;
  avatarInitials: string;
  avatarGradient: string;
  coverUrl?: string;
  coverGradient: string;
  followersCount: number;
  likesCount: number;
  verifiedWhiteZone: boolean;
  isOwnedByMe?: boolean;
  createdAt: string;
  socialSignals?: PageSocialSignals;
  posts: CreatorPagePost[];
}

export type OrganicReasonType = 'friend_liked' | 'fof_trending' | 'interest_match';

export interface OrganicPageRecommendation {
  page: CreatorPageItem;
  reasonType: OrganicReasonType;
  contextLabel: string;
  contextDetail: string;
  score: number;
}

export type GroupPrivacyType = 'public' | 'private';
export type GroupMembershipStatus = 'none' | 'pending' | 'joined';

export interface GroupMemberPreview {
  id: string;
  name: string;
  initials: string;
  role: 'แอดมินกลุ่ม' | 'ผู้ดูแลระบบ' | 'สมาชิกดีเด่น' | 'สมาชิก';
  avatarGradient: string;
  joinedAgo: string;
}

export interface GroupSharedFile {
  id: string;
  title: string;
  fileType: 'PDF' | 'GUIDE' | 'TEMPLATE';
  sizeLabel: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface CommunityGroupItem {
  id: string;
  name: string;
  description: string;
  privacy: GroupPrivacyType;
  memberCount: number;
  dailyPostsCount: number;
  coverUrl?: string;
  coverGradient: string;
  iconEmoji: string;
  membershipStatus: GroupMembershipStatus;
  isAdmin?: boolean;
  rules: string[];
  featuredMembers: GroupMemberPreview[];
  sharedFiles: GroupSharedFile[];
  createdAt: string;
}

export type GroupPostTag = 'discussion' | 'qa' | 'announcement';

export interface CommunityGroupPost {
  id: string;
  groupId: string;
  authorName: string;
  authorInitials: string;
  authorRole?: string;
  tag: GroupPostTag;
  content: string;
  imageUrl?: string;
  isPinned?: boolean;
  likes: number;
  likedByMe?: boolean;
  createdAt: string;
  comments: CommunityComment[];
}

// Exact localStorage keys + live cross-view sync event
export const STORAGE_KEY_PAGES_LIST = 'pagesList';
export const STORAGE_KEY_FOLLOWED_PAGES = 'followedPages';
export const STORAGE_KEY_COMMUNITY_GROUPS = 'communityGroups';
export const STORAGE_KEY_GROUP_POSTS = 'groupPosts';
export const POPSOCIAL_PAGES_SYNC_EVENT = 'popsocial:pages-data-updated';

export function emitPagesSyncEvent(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(POPSOCIAL_PAGES_SYNC_EVENT));
  }
}

export function formatThaiLargeNumber(num: number): string {
  if (num >= 1_000_000) {
    const m = (num / 1_000_000).toFixed(1).replace(/\.0$/, '');
    return `${m}M`;
  }
  return num.toLocaleString('th-TH');
}

export function formatNowThaiTimestamp(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `เมื่อสักครู่ · ${hh}:${mm} น.`;
}

export const INITIAL_PAGES_LIST: CreatorPageItem[] = [
  {
    id: 'page_pink_tikky_official',
    name: 'น้องพิงค์ ทิกกี้ Official (Pink Tikky Studio)',
    handle: '@pinktikky.official',
    category: 'ครีเอเตอร์ดิจิทัล',
    description:
      'เพจอย่างเป็นทางการของน้องพิงค์ ทิกกี้ 3D อัปเดตสติกเกอร์ชุดใหม่ เบื้องหลังการปั้นโมเดล 360° และกิจกรรมไลฟ์สดแจกของรางวัลทุกสัปดาห์ 💗✨',
    aboutLocation: 'กรุงเทพมหานคร · UniSociety Creative Hub',
    aboutWebsite: 'unisociety.app/pinktikky',
    avatarUrl: '/assets/pink-tikky/avatar_front.png',
    avatarInitials: 'PT',
    avatarGradient: 'from-[#FF85CE] to-[#D4AF37]',
    coverGradient: 'from-[#0E4D34] via-[#1B5E43] to-[#FF85CE]',
    followersCount: 1_248_500,
    likesCount: 982_400,
    verifiedWhiteZone: true,
    createdAt: 'เปิดตัวเมื่อ 2024',
    socialSignals: {
      likedByFriends: ['น้องข้าวหอม', 'พี่มาร์ค', 'เนเน่', 'ณิชา วัฒนากูล'],
      friendsOfFriendsCount: 540,
      trendingScore: 98,
      interestTags: ['3D', 'สติกเกอร์', 'ไลฟ์สด', 'ครีเอเตอร์'],
    },
    posts: [
      {
        id: 'pp_1',
        content:
          'ขอบคุณผู้ติดตามครบ 1.2M คนแล้วนะคะ!! 🎉💗 สัปดาห์นี้น้องพิงค์ ทิกกี้ เตรียมไลฟ์สดร้องเพลงอะคูสติกพร้อมแจกชุดสติกเกอร์ 3D ใหม่ให้ทุกคนใน PopSocial ฝากกดติดตามและกดแจ้งเตือนไว้ด้วยน้า ✨',
        imageUrl: '/assets/pink-tikky/front_0.png',
        createdAt: '2 ชั่วโมงที่แล้ว',
        likes: 18420,
        comments: [
          {
            id: 'ppc_1',
            author: 'น้องข้าวหอม',
            authorAvatar: 'khaohom',
            text: 'ยินดีด้วยค่าาา น้องพิงค์ ทิกกี้ น่ารักที่สุดเลย รอชมไลฟ์สดนะคะ 💖',
            timeAgo: '1 ชม. ที่แล้ว',
            createdAt: Date.now() - 60 * 60 * 1000,
            likesCount: 24,
            replies: [
              {
                id: 'ppc_1_r1',
                author: 'น้องพิงค์ ทิกกี้ Official',
                authorAvatarUrl: '/assets/pink-tikky/avatar_front.png',
                text: 'ขอบคุณมากเลยนะคะน้องข้าวหอม เจอกันในไลฟ์สดคืนนี้พร้อมของรางวัลพิเศษน้า 💗✨',
                timeAgo: '48 นาทีที่แล้ว',
                createdAt: Date.now() - 48 * 60 * 1000,
                likesCount: 12,
              },
            ],
          },
          {
            id: 'ppc_2',
            author: 'พี่มาร์ค',
            authorAvatar: 'pmark',
            text: 'ติดตามมาตั้งแต่หมื่นคนแรก ปังทะลุล้านแล้วครับ! 🎸✨',
            timeAgo: '42 นาทีที่แล้ว',
            createdAt: Date.now() - 42 * 60 * 1000,
            likesCount: 15,
            replies: [],
          },
        ],
      },
      {
        id: 'pp_2',
        content:
          'เบื้องหลังมุมกล้อง 360° ของน้องพิงค์ ทิกกี้ วันนี้ลองจัดแสงโทนมุกชมพูตัดทองแชมเปญ ทุกคนชอบท่าไหนมากที่สุดระหว่าง ท่าเต้นเชียร์ หรือ ท่าสวัสดีจ้า? 🐯🎀',
        videoLabel: 'PopClips เบื้องหลัง 3D · 01:24',
        createdAt: 'เมื่อวานนี้',
        likes: 9640,
        comments: [
          {
            id: 'ppc_3',
            author: 'เนเน่',
            authorAvatar: 'nene',
            text: 'ชอบท่าเต้นเชียร์มากกก ส่งใน PopLive แล้วน่ารักสุดๆ ค่ะ!',
            timeAgo: '18 ชม. ที่แล้ว',
            createdAt: Date.now() - 18 * 60 * 60 * 1000,
            likesCount: 9,
            replies: [],
          },
        ],
      },
    ],
  },
  {
    id: 'page_maemali_bakery',
    name: 'ครัวขนมไทย & คาเฟ่แม่มะลิ',
    handle: '@maemali.craft',
    category: 'แบรนด์สินค้า',
    description:
      'ขนมไทยร่วมสมัยสูตรต้นตำรับ วัตถุดิบออร์แกนิกจากเกษตรกรไทย ส่งตรงความหอมละมุนทุกกล่องทั่วประเทศ 🥐🌸',
    aboutLocation: 'เชียงใหม่ & กรุงเทพฯ',
    aboutWebsite: 'maemalicraft.th',
    avatarInitials: 'มล',
    avatarGradient: 'from-[#F6D87E] to-[#B68923]',
    coverGradient: 'from-[#1B4332] via-[#2D6A4F] to-[#D4AF37]',
    followersCount: 245_800,
    likesCount: 198_200,
    verifiedWhiteZone: true,
    createdAt: 'เปิดตัวเมื่อ 2023',
    socialSignals: {
      likedByFriends: ['น้องข้าวหอม', 'ณิชา วัฒนากูล', 'เนเน่'],
      friendsOfFriendsCount: 175,
      trendingScore: 91,
      interestTags: ['ขนมไทย', 'คาเฟ่', 'อาหาร', 'แบรนด์ไทย'],
    },
    posts: [
      {
        id: 'pp_3',
        content:
          'เปิดสูตรลับการอบขนมกลีบลำดวนควันเทียนให้หอมฟุ้งละลายในปาก พร้อมเซ็ตของขวัญกล่องสีเขียวมรกต-ทองประจำฤดูกาลนี้ค่ะ 🌿✨',
        createdAt: '4 ชั่วโมงที่แล้ว',
        likes: 4320,
        comments: [
          {
            id: 'ppc_4',
            author: 'ณิชา วัฒนากูล',
            authorAvatar: 'milin',
            text: 'น่าทานมากเลยค่ะ แพ็กเกจจิ้งสีเขียวมรกตทองสวยหรูมาก!',
            timeAgo: '2 ชม. ที่แล้ว',
            createdAt: Date.now() - 2 * 60 * 60 * 1000,
            likesCount: 11,
            replies: [],
          },
        ],
      },
    ],
  },
  {
    id: 'page_acoustic_indie_th',
    name: 'อะคูสติกชิลล์ & ดนตรีอินดี้ไทย',
    handle: '@acoustic.chill.th',
    category: 'ครีเอเตอร์ดิจิทัล',
    description:
      'รวมคลิปเล่นกีตาร์สด เพลงเพราะฟังสบายยามค่ำคืน และเปิดรับคำขอเพลงสดบน PopLive ทุกคืนวันศุกร์-อาทิตย์ 🎸🎶',
    aboutLocation: 'กรุงเทพมหานคร · Music Studio',
    aboutWebsite: 'acousticchill.th',
    avatarInitials: '🎸',
    avatarGradient: 'from-[#0E4D34] to-[#FF85CE]',
    coverGradient: 'from-[#0B3524] via-[#1B5E43] to-[#F6D87E]',
    followersCount: 364_200,
    likesCount: 312_900,
    verifiedWhiteZone: true,
    createdAt: 'เปิดตัวเมื่อ 2024',
    socialSignals: {
      likedByFriends: [],
      friendsOfFriendsCount: 284,
      trendingScore: 94,
      interestTags: ['ดนตรี', 'กีตาร์', 'ร้องเพลง', 'ครีเอเตอร์'],
    },
    posts: [
      {
        id: 'pp_6',
        content:
          '🎸 คืนนี้ 20:30 น. เจอกันในไลฟ์อะคูสติกชิลล์ๆ คอมเมนต์ขอเพลงรักฟังสบายใต้โพสต์นี้ไว้ก่อนได้เลย เดี๋ยวเตรียมคอร์ดไว้เล่นให้ฟังสดๆ ครับ ✨🎶',
        videoLabel: 'Live Acoustic Preview · 02:15',
        createdAt: '3 ชั่วโมงที่แล้ว',
        likes: 6180,
        comments: [
          {
            id: 'ppc_5',
            author: 'พี่มาร์ค',
            authorAvatar: 'pmark',
            text: 'ขอเพลงชิลล์ๆ ฟังตอนขับรถกลับบ้านสัก 1 เพลงครับ! 🎸',
            timeAgo: '1 ชม. ที่แล้ว',
            createdAt: Date.now() - 60 * 60 * 1000,
            likesCount: 8,
            replies: [],
          },
        ],
      },
    ],
  },
  {
    id: 'page_ai_finance_th',
    name: 'คลังความรู้ AI & การเงินยุคใหม่ Thailand',
    handle: '@aifinance.th',
    category: 'ชุมชนความรู้',
    description:
      'สรุปเทรนด์เทคโนโลยี AI การสร้างรายได้ดิจิทัล และการวางแผนการเงินอย่างเข้าใจง่าย ย่อยให้จบใน 3 นาทีทุกเช้า 💡📚',
    aboutLocation: 'ออนไลน์ · ประเทศไทย',
    aboutWebsite: 'aifinanceth.org',
    avatarInitials: 'AI',
    avatarGradient: 'from-[#0E4D34] to-[#1F7A54]',
    coverGradient: 'from-[#0A2E20] via-[#134E37] to-[#237A57]',
    followersCount: 518_400,
    likesCount: 472_900,
    verifiedWhiteZone: true,
    createdAt: 'เปิดตัวเมื่อ 2024',
    socialSignals: {
      likedByFriends: ['ต้น ธีรภัทร'],
      friendsOfFriendsCount: 312,
      trendingScore: 92,
      interestTags: ['AI', 'การเงิน', 'ความรู้', 'เทคโนโลยี'],
    },
    posts: [
      {
        id: 'pp_4',
        content:
          '📌 5 เทคนิคใช้เครื่องมือครีเอเตอร์และ AI ช่วยวางแผนคอนเทนต์รายเดือนให้ประหยัดเวลาลง 70% อ่านสรุปแบบ Step-by-Step ในโพสต์นี้ได้เลยครับ!',
        createdAt: '6 ชั่วโมงที่แล้ว',
        likes: 7850,
        comments: [],
      },
    ],
  },
  {
    id: 'page_green_home_garden',
    name: 'บ้านสวนสีเขียว & แต่งบ้านมินิมอล',
    handle: '@greenhome.minimal',
    category: 'ชุมชนความรู้',
    description:
      'ไอเดียจัดสวนระเบียง ปลูกผักอินทรีย์ในเมือง และแต่งบ้านโทนขาว-เขียวอบอุ่นสบายตา ทำตามได้ง่ายงบไม่บานปลาย 🌿🏡',
    aboutLocation: 'นนทบุรี · ประเทศไทย',
    aboutWebsite: 'greenhomeminimal.th',
    avatarInitials: '🌿',
    avatarGradient: 'from-emerald-600 to-[#D4AF37]',
    coverGradient: 'from-[#144D36] via-[#2A7B59] to-[#E9D08B]',
    followersCount: 412_900,
    likesCount: 388_100,
    verifiedWhiteZone: true,
    createdAt: 'เปิดตัวเมื่อ 2023',
    socialSignals: {
      likedByFriends: [],
      friendsOfFriendsCount: 164,
      trendingScore: 86,
      interestTags: ['แต่งบ้าน', 'ต้นไม้', 'ไลฟ์สไตล์', 'สีเขียว'],
    },
    posts: [
      {
        id: 'pp_7',
        content:
          '🌿 แชร์ 6 ต้นไม้ฟอกอากาศเลี้ยงง่ายในห้องแอร์ ช่วยให้บ้านดูสดชื่นสบายตา แถมรดน้ำแค่อาทิตย์ละ 2 ครั้งเท่านั้นค่ะ!',
        createdAt: '5 ชั่วโมงที่แล้ว',
        likes: 5490,
        comments: [],
      },
    ],
  },
  {
    id: 'page_whitezone_charity',
    name: 'มูลนิธิหัวใจสีเขียวเพื่อเด็กและสัตว์ (White-Zone)',
    handle: '@greenheart.charity',
    category: 'องค์กรการกุศล',
    description:
      'พื้นที่สีขาวเพื่อการแบ่งปัน โปร่งใส ตรวจสอบได้ 100% สนับสนุนทุนการศึกษา อาหารกลางวันเด็ก และช่วยเหลือสัตว์จรจัดทั่วไทย 💚🐾',
    aboutLocation: 'กรุงเทพมหานคร · โครงการ White-Zone',
    aboutWebsite: 'greenheart-whitezone.or.th',
    avatarInitials: '💚',
    avatarGradient: 'from-emerald-500 to-[#0E4D34]',
    coverGradient: 'from-[#134632] via-[#1E6B4B] to-[#F6D87E]',
    followersCount: 892_100,
    likesCount: 845_000,
    verifiedWhiteZone: true,
    createdAt: 'เปิดตัวเมื่อ 2022',
    socialSignals: {
      likedByFriends: ['น้องข้าวหอม', 'ณิชา วัฒนากูล'],
      friendsOfFriendsCount: 420,
      trendingScore: 95,
      interestTags: ['การกุศล', 'White-Zone', 'สังคม'],
    },
    posts: [
      {
        id: 'pp_5',
        content:
          'อัปเดตภารกิจส่งมอบห้องสมุดและอุปกรณ์การเรียนให้โรงเรียนในพื้นที่ห่างไกลครบ 12 แห่งเรียบร้อยแล้ว ขอขอบคุณพลังน้ำใจจากผู้ติดตามกว่า 890,000 ท่านครับ 🙏💚',
        createdAt: '1 วันที่แล้ว',
        likes: 21500,
        comments: [],
      },
    ],
  },
];

export const INITIAL_FOLLOWED_PAGES: string[] = [
  'page_pink_tikky_official',
  'page_whitezone_charity',
];

/**
 * Organic Social Graph & Interest Recommendation Algorithm.
 * Ranks unfollowed public pages using:
 * 1) Friends' likes / engagement (1st-degree social graph)
 * 2) Friends-of-friends momentum (2nd-degree viral discovery)
 * 3) Category & behavioral interest alignment
 */
export function computeOrganicPageRecommendations(
  pagesList: CreatorPageItem[],
  followedPages: string[]
): OrganicPageRecommendation[] {
  const followedSet = new Set(followedPages);
  const followedCategories = new Set<PageCategoryId>();

  for (const page of pagesList) {
    if (followedSet.has(page.id) || page.posts.some((p) => p.likedByMe)) {
      followedCategories.add(page.category);
    }
  }

  const candidates = pagesList.filter(
    (page) => !followedSet.has(page.id) && !page.isOwnedByMe
  );

  const scored: OrganicPageRecommendation[] = candidates.map((page) => {
    const signals = page.socialSignals ?? {
      likedByFriends: [],
      friendsOfFriendsCount: 65,
      trendingScore: 76,
      interestTags: [],
    };

    const friendCount = signals.likedByFriends.length;
    const hasCategoryMatch = followedCategories.has(page.category);
    const fofCount = signals.friendsOfFriendsCount;

    let score = signals.trendingScore * 0.45;
    if (friendCount > 0) score += 45 + friendCount * 10;
    if (fofCount >= 120) score += 26;
    if (hasCategoryMatch) score += 32;

    let reasonType: OrganicReasonType;
    let contextLabel: string;
    let contextDetail: string;

    if (friendCount > 0) {
      reasonType = 'friend_liked';
      contextLabel = 'เพื่อนของคุณถูกใจเพจนี้';
      contextDetail =
        friendCount === 1
          ? `${signals.likedByFriends[0]} กดติดตามเพจนี้`
          : `${signals.likedByFriends[0]} และเพื่อนอีก ${friendCount - 1} คน`;
    } else if (hasCategoryMatch) {
      reasonType = 'interest_match';
      contextLabel = 'แนะนำสำหรับคุณ';
      contextDetail = `ตรงกับความสนใจหมวด ${page.category}`;
    } else if (fofCount >= 100) {
      reasonType = 'fof_trending';
      contextLabel = 'เพื่อนของเพื่อนกำลังสนใจ';
      contextDetail = `กำลังเป็นกระแส · เพื่อนของเพื่อน ${fofCount} คนถูกใจ`;
    } else {
      reasonType = 'interest_match';
      contextLabel = 'แนะนำสำหรับคุณ';
      contextDetail = `เพจสาธารณะยอดนิยมใน ${page.category}`;
    }

    return {
      page,
      reasonType,
      contextLabel,
      contextDetail,
      score,
    };
  });

  return scored.sort((a, b) => b.score - a.score);
}

export const INITIAL_COMMUNITY_GROUPS: CommunityGroupItem[] = [
  {
    id: 'grp_food_cafe_th',
    name: 'ชุมชนคนรักการทำอาหารและคาเฟ่ทั่วไทย 🥐☕',
    description:
      'เว็บบอร์ดแลกเปลี่ยนสูตรอาหาร ขนมเบเกอรี่ รีวิวคาเฟ่ลับทั่วทุกจังหวัด พูดคุยอย่างสุภาพ อบอุ่น แชร์ภาพอาหารจานโปรดกันได้ทุกวัน',
    privacy: 'public',
    memberCount: 142_500,
    dailyPostsCount: 380,
    coverGradient: 'from-[#0E4D34] via-[#1F6A4A] to-[#D4AF37]',
    iconEmoji: '🥐',
    membershipStatus: 'joined',
    isAdmin: true,
    rules: [
      'แชร์สูตรอาหารและพิกัดร้านอย่างจริงใจ ไม่สแปมลิงก์หลอกลวง',
      'ให้เกียรติเพื่อนสมาชิกทุกคนตามมาตรฐานพื้นที่สีขาว (White-Zone)',
      'หากตั้งคำถามขอสูตรอาหาร แนะนำติดแท็ก "ถาม-ตอบ" เพื่อให้สมาชิกช่วยตอบได้เร็วขึ้น',
    ],
    featuredMembers: [
      {
        id: 'gm_1',
        name: 'เชฟมะลิ ครัวไทย',
        initials: 'มล',
        role: 'แอดมินกลุ่ม',
        avatarGradient: 'from-[#D4AF37] to-[#8F6510]',
        joinedAgo: 'ผู้ก่อตั้งกลุ่ม · 3 ปีที่แล้ว',
      },
      {
        id: 'gm_2',
        name: 'น้องข้าวหอม',
        initials: 'ขห',
        role: 'ผู้ดูแลระบบ',
        avatarGradient: 'from-[#FF85CE] to-[#E05288]',
        joinedAgo: '2 ปีที่แล้ว',
      },
      {
        id: 'gm_3',
        name: 'บาริสต้าต้น',
        initials: 'ตภ',
        role: 'สมาชิกดีเด่น',
        avatarGradient: 'from-[#0E4D34] to-[#237A57]',
        joinedAgo: '1 ปีที่แล้ว',
      },
      {
        id: 'gm_4',
        name: 'เนเน่ สายหวาน',
        initials: 'นน',
        role: 'สมาชิกดีเด่น',
        avatarGradient: 'from-[#F6D87E] to-[#FF85CE]',
        joinedAgo: '8 เดือนที่แล้ว',
      },
    ],
    sharedFiles: [
      {
        id: 'gf_1',
        title: 'คู่มือตารางตวงแป้ง-น้ำตาล เบเกอรี่มือใหม่.pdf',
        fileType: 'PDF',
        sizeLabel: '2.4 MB',
        uploadedBy: 'เชฟมะลิ ครัวไทย',
        uploadedAt: '3 วันที่แล้ว',
      },
      {
        id: 'gf_2',
        title: 'รวมพิกัด 50 คาเฟ่บรรยากาศดี ทั่วไทย 2026.pdf',
        fileType: 'GUIDE',
        sizeLabel: '4.1 MB',
        uploadedBy: 'น้องข้าวหอม',
        uploadedAt: '1 สัปดาห์ที่แล้ว',
      },
    ],
    createdAt: 'สร้างเมื่อ ม.ค. 2023',
  },
  {
    id: 'grp_private_vip_creator',
    name: 'กลุ่มปิดนักสร้างคอนเทนต์ & แผนธุรกิจ White-Zone VIP 🔒',
    description:
      'กลุ่มส่วนตัวสำหรับครีเอเตอร์และผู้ประกอบการตัวจริง แลกเปลี่ยนกรณีศึกษาเชิงลึก ตัวเลขรายได้จริง และคำปรึกษาแบบปิดเฉพาะสมาชิกที่ได้รับอนุมัติเท่านั้น',
    privacy: 'private',
    memberCount: 85_200,
    dailyPostsCount: 145,
    coverGradient: 'from-[#102E21] via-[#1B4332] to-[#B82D65]',
    iconEmoji: '🔒',
    membershipStatus: 'none',
    rules: [
      'ห้ามแคปหน้าจอหรือนำข้อมูลกรณีศึกษาภายในกลุ่มออกไปเผยแพร่ภายนอกเด็ดขาด',
      'สมาชิกใหม่ต้องกดขอเข้าร่วมกลุ่มและรอการอนุมัติจากแอดมินก่อนเข้าดูเนื้อหา',
      'รักษาจรรยาบรรณ White-Zone ไม่โฆษณาชวนเชื่อหรือชักชวนลงทุนผิดกฎหมาย',
    ],
    featuredMembers: [
      {
        id: 'gm_5',
        name: 'บอส กิตติพงศ์',
        initials: 'บก',
        role: 'แอดมินกลุ่ม',
        avatarGradient: 'from-[#D4AF37] to-[#0E4D34]',
        joinedAgo: 'ผู้ก่อตั้งกลุ่ม · 2 ปีที่แล้ว',
      },
      {
        id: 'gm_6',
        name: 'ณิชา วัฒนากูล',
        initials: 'ณช',
        role: 'ผู้ดูแลระบบ',
        avatarGradient: 'from-[#FF85CE] to-[#B82D65]',
        joinedAgo: '2 ปีที่แล้ว',
      },
    ],
    sharedFiles: [
      {
        id: 'gf_3',
        title: 'Playbook ปั้นเพจแตะ 1 แสนผู้ติดตามอย่างยั่งยืน.pdf',
        fileType: 'PDF',
        sizeLabel: '5.8 MB',
        uploadedBy: 'บอส กิตติพงศ์',
        uploadedAt: '5 วันที่แล้ว',
      },
    ],
    createdAt: 'สร้างเมื่อ มิ.ย. 2024',
  },
  {
    id: 'grp_popclips_photo_th',
    name: 'ชมรมถ่ายภาพ & ตัดต่อ PopClips มือถือเครื่องเดียวก็โปรได้ 📸',
    description:
      'คอมมูนิตี้เปิดสาธารณะสำหรับสายถ่ายภาพ แต่งโทนสี และตัดต่อคลิปสั้น แจกพรีเซ็ต แนะนำมุมกล้อง และช่วยกันติชมผลงานอย่างสร้างสรรค์',
    privacy: 'public',
    memberCount: 218_900,
    dailyPostsCount: 620,
    coverGradient: 'from-[#184E37] via-[#2B7A57] to-[#FF85CE]',
    iconEmoji: '📸',
    membershipStatus: 'none',
    rules: [
      'ให้เครดิตเจ้าของภาพและเพลงประกอบเสมอ',
      'วิจารณ์งานอย่างสุภาพเพื่อให้กำลังใจและพัฒนาฝีมือไปด้วยกัน',
    ],
    featuredMembers: [
      {
        id: 'gm_7',
        name: 'กัปตัน อาร์ต',
        initials: 'กอ',
        role: 'แอดมินกลุ่ม',
        avatarGradient: 'from-[#0E4D34] to-[#D4AF37]',
        joinedAgo: '3 ปีที่แล้ว',
      },
      {
        id: 'gm_8',
        name: 'ฟ้าใส ครีเอเตอร์',
        initials: 'ฟส',
        role: 'สมาชิกดีเด่น',
        avatarGradient: 'from-[#FF85CE] to-[#F6D87E]',
        joinedAgo: '1 ปีที่แล้ว',
      },
    ],
    sharedFiles: [
      {
        id: 'gf_4',
        title: 'ตารางตั้งค่าแสงสตูดิโอ 4K โทนฟิล์มละมุน.pdf',
        fileType: 'TEMPLATE',
        sizeLabel: '1.9 MB',
        uploadedBy: 'กัปตัน อาร์ต',
        uploadedAt: '2 วันที่แล้ว',
      },
    ],
    createdAt: 'สร้างเมื่อ พ.ค. 2023',
  },
  {
    id: 'grp_private_wellness_family',
    name: 'กลุ่มปิดปรึกษาสุขภาพ & ดูแลครอบครัวอย่างอบอุ่น 💚',
    description:
      'พื้นที่ส่วนตัวปลอดภัยสำหรับการปรึกษาปัญหาสุขภาพ อาหารผู้สูงอายุ และการดูแลใจของคนในครอบครัว ปกป้องความเป็นส่วนตัวของทุกกระทู้',
    privacy: 'private',
    memberCount: 116_400,
    dailyPostsCount: 210,
    coverGradient: 'from-[#0E4D34] via-[#175B3E] to-[#98D8B8]',
    iconEmoji: '💚',
    membershipStatus: 'none',
    rules: [
      'เคารพความเป็นส่วนตัวของสมาชิก ไม่นำเรื่องราวส่วนตัวไปพูดต่อภายนอก',
      'ข้อมูลทางการแพทย์เป็นเพียงคำแนะนำเบื้องต้น ควรปรึกษาแพทย์ผู้เชี่ยวชาญร่วมด้วย',
    ],
    featuredMembers: [
      {
        id: 'gm_9',
        name: 'คุณหมอปริม',
        initials: 'ปม',
        role: 'แอดมินกลุ่ม',
        avatarGradient: 'from-emerald-500 to-[#0E4D34]',
        joinedAgo: '2 ปีที่แล้ว',
      },
    ],
    sharedFiles: [
      {
        id: 'gf_5',
        title: 'เมนูอาหารอ่อนย่อยง่าย 30 วันสำหรับผู้สูงอายุ.pdf',
        fileType: 'GUIDE',
        sizeLabel: '3.2 MB',
        uploadedBy: 'คุณหมอปริม',
        uploadedAt: '4 วันที่แล้ว',
      },
    ],
    createdAt: 'สร้างเมื่อ ก.ย. 2023',
  },
];

export const INITIAL_GROUP_POSTS: CommunityGroupPost[] = [
  {
    id: 'gp_1',
    groupId: 'grp_food_cafe_th',
    authorName: 'เชฟมะลิ ครัวไทย',
    authorInitials: 'มล',
    authorRole: 'แอดมินกลุ่ม',
    tag: 'announcement',
    content:
      '📌 ประกาศต้อนรับสมาชิกทะลุ 142,500 คน! สัปดาห์นี้เรามีกิจกรรม "อวดเมนูจานโปรดประจำบ้าน" โพสต์ภาพพร้อมสูตรสั้นๆ ได้เลย โพสต์ไหนได้ยอดใจสูงสุดรับชุดเครื่องครัวทองคำจากทีมแอดมินค่ะ 🎉🥐',
    isPinned: true,
    likes: 1245,
    createdAt: 'ปักหมุด · 1 วันที่แล้ว',
    comments: [
      {
        id: 'gpc_1',
        authorName: 'น้องข้าวหอม',
        authorInitials: 'ขห',
        text: 'เย้! เตรียมถ่ายรูปครัวซองต์เนยสดมาอวดเพื่อนๆ ในกลุ่มเลยค่ะ 🥐💗',
        createdAt: '20 ชม. ที่แล้ว',
      },
    ],
  },
  {
    id: 'gp_2',
    groupId: 'grp_food_cafe_th',
    authorName: 'น้องข้าวหอม',
    authorInitials: 'ขห',
    authorRole: 'ผู้ดูแลระบบ',
    tag: 'qa',
    content:
      '❓ ขอถามเพื่อนๆ สายเบเกอรี่หน่อยค่ะ อบชิฟฟ่อนมะพร้าวอ่อนยังไงให้หน้าขนมไม่ยุบเวลาเอาออกจากเตา? ลองลดไฟล่างแล้วแต่ยังมีรอยย่นนิดหน่อยค่ะ 🙏🥥',
    likes: 342,
    createdAt: '3 ชั่วโมงที่แล้ว',
    comments: [
      {
        id: 'gpc_2',
        authorName: 'บาริสต้าต้น',
        authorInitials: 'ตภ',
        text: 'แนะนำตีไข่ขาวตั้งยอดอ่อน-กลางอย่าให้แข็งเกินไป และกระแทกพิมพ์เบาๆ 1 ครั้งทันทีที่ออกจากเตาครับ ฟูนุ่มสวยแน่นอน!',
        createdAt: '2 ชม. ที่แล้ว',
      },
      {
        id: 'gpc_3',
        authorName: 'เนเน่ สายหวาน',
        authorInitials: 'นน',
        text: 'เช็กอุณหภูมิเตาด้วยเทอร์โมมิเตอร์แยกอีกทีช่วยได้เยอะเลยค่ะ เตาบางรุ่นไฟแรงกว่าหน้าปัด 15 องศาค่ะ ✨',
        createdAt: '1 ชม. ที่แล้ว',
      },
    ],
  },
  {
    id: 'gp_3',
    groupId: 'grp_private_vip_creator',
    authorName: 'บอส กิตติพงศ์',
    authorInitials: 'บก',
    authorRole: 'แอดมินกลุ่ม',
    tag: 'announcement',
    content:
      '🔒 [เฉพาะสมาชิกกลุ่มปิด VIP] สรุป Case Study การปั้นเพจและกลุ่มคอมมูนิตี้จาก 0 ถึง 100,000 คนภายใน 90 วันแบบ Organic 100% สามารถโหลดไฟล์ Playbook ในแท็บ "สื่อ/ไฟล์" ได้เลยครับ 👑',
    isPinned: true,
    likes: 2890,
    createdAt: 'ปักหมุด · 2 วันที่แล้ว',
    comments: [
      {
        id: 'gpc_4',
        authorName: 'ณิชา วัฒนากูล',
        authorInitials: 'ณช',
        text: 'เนื้อหาละเอียดมากค่ะ ลองเอาโครงสร้างการวางโพสต์ไปใช้ ยอดผู้ติดตามขึ้นเท่าตัวเลย!',
        createdAt: '1 วันที่แล้ว',
      },
    ],
  },
  {
    id: 'gp_4',
    groupId: 'grp_private_vip_creator',
    authorName: 'ณิชา วัฒนากูล',
    authorInitials: 'ณช',
    authorRole: 'ผู้ดูแลระบบ',
    tag: 'discussion',
    content:
      'แชร์ตารางเวลาไลฟ์สดและลงโพสต์เพจที่ได้ Engagement สูงสุดในเดือนนี้: ช่วง 19:30–21:00 น. คนเข้าดูไลฟ์ดนตรีและพูดคุยเยอะกว่าช่วงกลางวันถึง 2.4 เท่าค่ะ เพื่อนๆ ในกลุ่มเป็นเหมือนกันไหมคะ?',
    likes: 764,
    createdAt: '5 ชั่วโมงที่แล้ว',
    comments: [],
  },
  {
    id: 'gp_5',
    groupId: 'grp_popclips_photo_th',
    authorName: 'กัปตัน อาร์ต',
    authorInitials: 'กอ',
    authorRole: 'แอดมินกลุ่ม',
    tag: 'announcement',
    content:
      '📌 แจกฟรีสูตรปรับแสงโทน "มุกชมพู & ทองแชมเปญ" สำหรับถ่ายคลิป PopClips แนวตั้ง 9:16 ใครเอาไปลองใช้แล้วเอามาแชร์ใต้โพสต์นี้ได้เลยครับ 📸✨',
    isPinned: true,
    likes: 3410,
    createdAt: 'ปักหมุด · 1 วันที่แล้ว',
    comments: [],
  },
  {
    id: 'gp_6',
    groupId: 'grp_private_wellness_family',
    authorName: 'คุณหมอปริม',
    authorInitials: 'ปม',
    authorRole: 'แอดมินกลุ่ม',
    tag: 'announcement',
    content:
      '💚 ยินดีต้อนรับสมาชิกใหม่ทุกท่านเข้าสู่พื้นที่ปลอดภัยในการดูแลสุขภาพครอบครัว สามารถตั้งกระทู้ปรึกษาอาการเบื้องต้นหรือแชร์กำลังใจให้กันได้เลยนะคะ',
    isPinned: true,
    likes: 1580,
    createdAt: 'ปักหมุด · 3 วันที่แล้ว',
    comments: [],
  },
];

function normalizeToFeedComments(rawComments: unknown): FeedComment[] {
  if (!Array.isArray(rawComments)) return [];
  return rawComments
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const author =
        typeof item.author === 'string' && item.author.trim()
          ? item.author
          : typeof item.authorName === 'string' && item.authorName.trim()
            ? item.authorName
            : 'ผู้ใช้ PopSocial';
      const timeAgo =
        typeof item.timeAgo === 'string' && item.timeAgo.trim()
          ? item.timeAgo
          : typeof item.createdAt === 'string' && item.createdAt.trim()
            ? item.createdAt
            : 'เมื่อสักครู่';
      const createdAt = typeof item.createdAt === 'number' ? item.createdAt : undefined;
      return {
        id: typeof item.id === 'string' && item.id ? item.id : `ppc_migrated_${idx}_${Date.now()}`,
        authorId: typeof item.authorId === 'string' ? item.authorId : undefined,
        author,
        authorAvatar: item.authorAvatar as FeedComment['authorAvatar'],
        authorAvatarUrl:
          typeof item.authorAvatarUrl === 'string' ? item.authorAvatarUrl : undefined,
        text: typeof item.text === 'string' ? item.text : '',
        imageUrl: typeof item.imageUrl === 'string' ? item.imageUrl : undefined,
        timeAgo,
        createdAt,
        isPinned: Boolean(item.isPinned),
        isEdited: Boolean(item.isEdited),
        likesCount: typeof item.likesCount === 'number' ? item.likesCount : 0,
        likedByMe: Boolean(item.likedByMe),
        myReaction: item.myReaction as FeedComment['myReaction'],
        replies: normalizeToFeedComments(item.replies),
      };
    });
}

export function adaptPagePostToFeedPost(
  page: CreatorPageItem,
  post: CreatorPagePost,
  currentUserId?: string
): FeedPost {
  return {
    id: post.id,
    authorId: page.isOwnedByMe && currentUserId ? currentUserId : page.id,
    authorName: page.name,
    authorAvatar: 'khaohom',
    authorAvatarUrl: page.avatarUrl,
    timeAgo: post.createdAt,
    location: page.aboutLocation,
    isFollowing: true,
    content: post.content,
    hashtags: [],
    likesCount: post.likes,
    likedByMe: Boolean(post.likedByMe),
    myReaction: post.myReaction,
    sharesCount: post.sharesCount ?? 0,
    comments: post.comments,
  };
}

function applyFeedCommentReactionUpdate(
  comment: FeedComment,
  chosenReaction?: CanonicalReactionKind
): FeedComment {
  const currentLikes = comment.likesCount ?? 0;
  if (chosenReaction) {
    const alreadyLiked = Boolean(comment.likedByMe);
    return {
      ...comment,
      likedByMe: true,
      myReaction: chosenReaction,
      likesCount: alreadyLiked ? currentLikes : currentLikes + 1,
    };
  }
  const nextLiked = !comment.likedByMe;
  return {
    ...comment,
    likedByMe: nextLiked,
    myReaction: nextLiked ? 'like' : undefined,
    likesCount: nextLiked ? currentLikes + 1 : Math.max(0, currentLikes - 1),
  };
}

export function addPagePostFeedComment(
  pages: CreatorPageItem[],
  pageId: string,
  postId: string,
  payload: { text: string; imageUrl?: string; parentCommentId?: string },
  user: UserIdentity,
  currentUserId?: string
): CreatorPageItem[] {
  const newComment: FeedComment = {
    id: `ppc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    authorId: currentUserId,
    author: user.displayName,
    authorAvatar: 'ramida',
    authorAvatarUrl: user.avatarUrl,
    text: payload.text,
    imageUrl: payload.imageUrl,
    timeAgo: 'เมื่อสักครู่',
    createdAt: Date.now(),
    likesCount: 0,
    likedByMe: false,
    replies: [],
  };

  return pages.map((page) => {
    if (page.id !== pageId) return page;
    return {
      ...page,
      posts: page.posts.map((post) => {
        if (post.id !== postId) return post;
        if (payload.parentCommentId) {
          return {
            ...post,
            comments: post.comments.map((c) =>
              c.id === payload.parentCommentId
                ? { ...c, replies: [...(c.replies ?? []), newComment] }
                : c
            ),
          };
        }
        return {
          ...post,
          comments: [...post.comments, newComment],
        };
      }),
    };
  });
}

export function reactPagePostFeedComment(
  pages: CreatorPageItem[],
  pageId: string,
  postId: string,
  commentId: string,
  parentCommentId: string | undefined,
  chosenReaction?: CanonicalReactionKind
): CreatorPageItem[] {
  return pages.map((page) => {
    if (page.id !== pageId) return page;
    return {
      ...page,
      posts: page.posts.map((post) => {
        if (post.id !== postId) return post;
        return {
          ...post,
          comments: post.comments.map((c) => {
            if (parentCommentId && c.id === parentCommentId) {
              return {
                ...c,
                replies: (c.replies ?? []).map((r) =>
                  r.id === commentId ? applyFeedCommentReactionUpdate(r, chosenReaction) : r
                ),
              };
            }
            if (!parentCommentId && c.id === commentId) {
              return applyFeedCommentReactionUpdate(c, chosenReaction);
            }
            return c;
          }),
        };
      }),
    };
  });
}

export function pinPagePostFeedComment(
  pages: CreatorPageItem[],
  pageId: string,
  postId: string,
  commentId: string,
  parentCommentId?: string
): { nextPages: CreatorPageItem[]; willPin: boolean } {
  const targetPost = pages.find((p) => p.id === pageId)?.posts.find((pt) => pt.id === postId);
  const targetComment = parentCommentId
    ? targetPost?.comments
        .find((c) => c.id === parentCommentId)
        ?.replies?.find((r) => r.id === commentId)
    : targetPost?.comments.find((c) => c.id === commentId);
  const willPin = !targetComment?.isPinned;

  const nextPages = pages.map((page) => {
    if (page.id !== pageId) return page;
    return {
      ...page,
      posts: page.posts.map((post) => {
        if (post.id !== postId) return post;
        if (parentCommentId) {
          return {
            ...post,
            comments: post.comments.map((c) =>
              c.id === parentCommentId
                ? {
                    ...c,
                    replies: (c.replies ?? []).map((r) =>
                      r.id === commentId ? { ...r, isPinned: willPin } : r
                    ),
                  }
                : c
            ),
          };
        }
        return {
          ...post,
          comments: post.comments.map((c) =>
            c.id === commentId ? { ...c, isPinned: willPin } : c
          ),
        };
      }),
    };
  });

  return { nextPages, willPin };
}

export function deletePagePostFeedComment(
  pages: CreatorPageItem[],
  pageId: string,
  postId: string,
  commentId: string,
  parentCommentId?: string
): CreatorPageItem[] {
  return pages.map((page) => {
    if (page.id !== pageId) return page;
    return {
      ...page,
      posts: page.posts.map((post) => {
        if (post.id !== postId) return post;
        if (parentCommentId) {
          return {
            ...post,
            comments: post.comments.map((c) =>
              c.id === parentCommentId
                ? { ...c, replies: (c.replies ?? []).filter((r) => r.id !== commentId) }
                : c
            ),
          };
        }
        return {
          ...post,
          comments: post.comments.filter((c) => c.id !== commentId),
        };
      }),
    };
  });
}

export function editPagePostFeedComment(
  pages: CreatorPageItem[],
  pageId: string,
  postId: string,
  commentId: string,
  parentCommentId: string | undefined,
  nextText: string
): CreatorPageItem[] {
  return pages.map((page) => {
    if (page.id !== pageId) return page;
    return {
      ...page,
      posts: page.posts.map((post) => {
        if (post.id !== postId) return post;
        if (parentCommentId) {
          return {
            ...post,
            comments: post.comments.map((c) =>
              c.id === parentCommentId
                ? {
                    ...c,
                    replies: (c.replies ?? []).map((r) =>
                      r.id === commentId ? { ...r, text: nextText, isEdited: true } : r
                    ),
                  }
                : c
            ),
          };
        }
        return {
          ...post,
          comments: post.comments.map((c) =>
            c.id === commentId ? { ...c, text: nextText, isEdited: true } : c
          ),
        };
      }),
    };
  });
}

export function loadPagesList(): CreatorPageItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PAGES_LIST);
    if (!raw) return INITIAL_PAGES_LIST;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return INITIAL_PAGES_LIST;

    // Hydrate socialSignals & normalize legacy page comments to unified FeedComment[]
    const seedById = new Map(INITIAL_PAGES_LIST.map((p) => [p.id, p]));
    const hydrated = (parsed as CreatorPageItem[]).map((p) => {
      const seed = seedById.get(p.id);
      return {
        ...p,
        socialSignals: p.socialSignals ?? seed?.socialSignals,
        posts: Array.isArray(p.posts)
          ? p.posts.map((post) => ({
              ...post,
              comments: normalizeToFeedComments(post.comments),
            }))
          : [],
      };
    });
    const existingIds = new Set(hydrated.map((p) => p.id));
    const missingSeeds = INITIAL_PAGES_LIST.filter((s) => !existingIds.has(s.id));
    return [...hydrated, ...missingSeeds];
  } catch {
    return INITIAL_PAGES_LIST;
  }
}

export function loadFollowedPages(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_FOLLOWED_PAGES);
    if (!raw) return INITIAL_FOLLOWED_PAGES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as string[]) : INITIAL_FOLLOWED_PAGES;
  } catch {
    return INITIAL_FOLLOWED_PAGES;
  }
}

export function loadCommunityGroups(): CommunityGroupItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_COMMUNITY_GROUPS);
    if (!raw) return INITIAL_COMMUNITY_GROUPS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed as CommunityGroupItem[];
    return INITIAL_COMMUNITY_GROUPS;
  } catch {
    return INITIAL_COMMUNITY_GROUPS;
  }
}

export function loadGroupPosts(): CommunityGroupPost[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_GROUP_POSTS);
    if (!raw) return INITIAL_GROUP_POSTS;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed as CommunityGroupPost[];
    return INITIAL_GROUP_POSTS;
  } catch {
    return INITIAL_GROUP_POSTS;
  }
}
