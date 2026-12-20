import type { FeedPost, LiveStreamer } from '../types/feed';

export const LIVE_STREAMERS: LiveStreamer[] = [
  {
    id: 'live-1',
    name: 'ซองคุณ',
    title: 'แชร์เทคนิคแต่งคลิป PopClips ให้ดูละมุนสไตล์ฟิล์ม ✨',
    viewers: 428,
    category: 'Creator Talk',
    avatarVariant: 'songkhun',
    initialChat: [
      { id: 'lc-1', author: 'น้องข้าวหอม', text: 'โทนสีสวยมากเลยค่ะพี่ซองคุณ 💛' },
      { id: 'lc-2', author: 'บอส', text: 'รอชมสูตรปรับแสงใน Pop Studio เลยครับ' },
    ],
  },
  {
    id: 'live-2',
    name: 'เนเน่',
    title: 'ชวนคุยเรื่องการท่องเที่ยวเชิงวัฒนธรรมและไลฟ์สไตล์ 🌿',
    viewers: 315,
    category: 'Lifestyle Live',
    avatarVariant: 'nene',
    initialChat: [
      { id: 'lc-3', author: 'ส้มใส', text: 'เสียงชัดมาก ฟังเพลินสุดๆ เลยค่ะ' },
    ],
  },
  {
    id: 'live-3',
    name: 'พี่มาร์ค',
    title: 'พาทัวร์บรรยากาศยามเช้าเชียงใหม่แบบเรียลไทม์ 🏔️',
    viewers: 612,
    category: 'Outdoor Live',
    avatarVariant: 'pmark',
    initialChat: [
      { id: 'lc-4', author: 'ซองคุณ', text: 'วิวสวยมากครับพี่มาร์ค อากาศน่าจะเย็นสบาย' },
    ],
  },
  {
    id: 'live-4',
    name: 'ส้มใส',
    title: 'สาธิตงานศิลปะและแรงบันดาลใจสีชมพู-ทองแชมเปญ 🎨',
    viewers: 279,
    category: 'Art & Design',
    avatarVariant: 'somsai',
    initialChat: [
      { id: 'lc-5', author: 'มิลิน', text: 'ชอบคู่สีเขียวเข้มกับทองมากเลยค่ะ ✨' },
    ],
  },
  {
    id: 'live-5',
    name: 'บอส',
    title: 'Q&A ถาม-ตอบการสร้างคอมมูนิตี้คุณภาพบน PopSocial',
    viewers: 194,
    category: 'Community',
    avatarVariant: 'boss',
    initialChat: [
      { id: 'lc-6', author: 'ต้นน้ำ', text: 'ขอบคุณไอเดียดีๆ ครับพี่บอส' },
    ],
  },
  {
    id: 'live-6',
    name: 'มิลิน',
    title: 'ดนตรีอะคูสติกเบาๆ ยามบ่าย ฟังสบายผ่อนคลาย 🎸',
    viewers: 163,
    category: 'Music Live',
    avatarVariant: 'milin',
    initialChat: [
      { id: 'lc-7', author: 'เนเน่', text: 'เพราะมากกก ขออีกเพลงนะคะ 🎶' },
    ],
  },
  {
    id: 'live-7',
    name: 'ต้นน้ำ',
    title: 'รีวิวมุมถ่ายรูปสวยๆ รอบกรุงเทพฯ สำหรับสายคอนเทนต์ 📸',
    viewers: 142,
    category: 'Photography',
    avatarVariant: 'tonnam',
    initialChat: [
      { id: 'lc-8', author: 'น้องข้าวหอม', text: 'จดพิกัดไว้หมดแล้วค่า' },
    ],
  },
];

const SEED_BASE_NOW = Date.now();
const MIN = 60 * 1000;
const HOUR = 60 * MIN;

export const INITIAL_FEED_POSTS: FeedPost[] = [
  {
    id: 'post-ari-cafe',
    authorName: 'น้องข้าวหอม',
    authorAvatar: 'khaohom',
    timeAgo: '1 ชั่วโมงที่แล้ว',
    createdAt: SEED_BASE_NOW - 1 * HOUR,
    location: 'กรุงเทพฯ',
    isFollowing: false,
    content: 'กาแฟใหม่ย่านอารีย์อร่อยมากกก ✨ ลาเต้หอมมาก\nบรรยากาศชิลสุด ๆ ใครมาแนะนำเลยค่า',
    hashtags: ['#คาเฟ่กรุงเทพ'],
    mediaType: 'image',
    mediaScene: 'ari-cafe',
    isAiGenerated: false,
    likesCount: 120,
    likedByMe: false,
    sharesCount: 3,
    comments: [
      {
        id: 'c-101',
        author: 'ส้มใส',
        text: 'ร้านน่ารักมากเลยค่า ครัวซองต์น่าทานสุดๆ 🥐✨',
        timeAgo: '42 นาทีที่แล้ว',
        createdAt: SEED_BASE_NOW - 42 * MIN,
      },
      {
        id: 'c-102',
        author: 'พี่มาร์ค',
        text: 'โทนร้านชมพูละมุนเข้ากับแสงบ่ายมาก ต้องแวะไปลองแล้วครับ',
        timeAgo: '25 นาทีที่แล้ว',
        createdAt: SEED_BASE_NOW - 25 * MIN,
      },
      {
        id: 'c-103',
        author: 'เนเน่',
        text: 'เสาร์นี้ไปเจอกันไหมคะข้าวหอม ☕🌸',
        timeAgo: '11 นาทีที่แล้ว',
        createdAt: SEED_BASE_NOW - 11 * MIN,
      },
    ],
  },
  {
    id: 'post-doi-suthep-video',
    authorName: 'พี่มาร์ค',
    authorAvatar: 'pmark',
    timeAgo: '2 ชั่วโมงที่แล้ว',
    createdAt: SEED_BASE_NOW - 2 * HOUR,
    location: 'เชียงใหม่',
    isFollowing: true,
    content:
      'พามาเดินรับลมหนาวและชมหมอกยามเช้าที่เชียงใหม่ครับ 🌿 ลองตัดต่อและใส่คำบรรยายใน Pop Studio ลื่นมาก เปิดเสียงฟังเสียงธรรมชาติได้เลย',
    hashtags: ['#PopClips', '#เชียงใหม่', '#เที่ยวไทย'],
    mediaType: 'video',
    mediaScene: 'doi-suthep-clip',
    videoDuration: '0:24',
    isAiGenerated: false,
    likesCount: 248,
    likedByMe: true,
    myReaction: 'heart',
    sharesCount: 19,
    comments: [
      {
        id: 'c-201',
        author: 'ซองคุณ',
        text: 'ภาพคมชัดมากครับพี่มาร์ค เสียงลมพัดสบายหูจริงๆ',
        timeAgo: '1 ชั่วโมงที่แล้ว',
        createdAt: SEED_BASE_NOW - 1 * HOUR,
      },
      {
        id: 'c-202',
        author: 'บอส',
        text: 'อยากวาร์ปไปเชียงใหม่ตอนนี้เลยครับ 🏔️',
        timeAgo: '48 นาทีที่แล้ว',
        createdAt: SEED_BASE_NOW - 48 * MIN,
      },
    ],
  },
  {
    id: 'post-ai-pavilion',
    authorName: 'ส้มใส',
    authorAvatar: 'somsai',
    timeAgo: '3 ชั่วโมงที่แล้ว',
    createdAt: SEED_BASE_NOW - 3 * HOUR,
    location: 'ภูเก็ต',
    isFollowing: false,
    content:
      'ทดลองสร้างภาพแนวคิดเรือนกระจกพฤกษศาสตร์โทนเขียวเข้ม-ทองแชมเปญท่ามกลางสวนกุหลาบพาสเทล เป็นไอเดียฉากไลฟ์สตรีมใหม่ค่ะ ✨',
    hashtags: ['#AIArt', '#PopStudio', '#DesignInspiration'],
    mediaType: 'ai-image',
    mediaScene: 'thai-ai-pavilion',
    isAiGenerated: true,
    likesCount: 184,
    likedByMe: false,
    sharesCount: 11,
    comments: [
      {
        id: 'c-301',
        author: 'น้องข้าวหอม',
        text: 'สวยหรูดูแพงมากค่ะ ชอบป้ายแจ้งว่าเป็นภาพ AI ชัดเจนดีมาก 👏',
        timeAgo: '2 ชั่วโมงที่แล้ว',
        createdAt: SEED_BASE_NOW - 2 * HOUR,
      },
    ],
  },
  {
    id: 'post-community-sunset',
    authorName: 'เนเน่',
    authorAvatar: 'nene',
    timeAgo: '5 ชั่วโมงที่แล้ว',
    createdAt: SEED_BASE_NOW - 5 * HOUR,
    location: 'ขอนแก่น',
    isFollowing: true,
    content:
      'ขอบคุณเพื่อนๆ ในห้อง PopMeet วันนี้ที่มาร่วมแชร์เรื่องราวดีๆ กันนะคะ พื้นที่โซเชียลที่อบอุ่นและเข้าถึงได้สำหรับทุกคนมีความหมายมากจริงๆ 💛',
    hashtags: ['#PopSocial', '#HumanFirst', '#ชุมชนสร้างสรรค์'],
    mediaType: 'image',
    mediaScene: 'community-sunset',
    isAiGenerated: false,
    likesCount: 96,
    likedByMe: false,
    sharesCount: 7,
    comments: [
      {
        id: 'c-401',
        author: 'บอส',
        text: 'ดีใจที่ได้ร่วมคุยกันครับ ไว้จัดรอบหน้าอีกนะครับ!',
        timeAgo: '4 ชั่วโมงที่แล้ว',
        createdAt: SEED_BASE_NOW - 4 * HOUR,
      },
    ],
  },
];

export const TRENDING_HASHTAGS = [
  '#คาเฟ่กรุงเทพ',
  '#PopClips',
  '#AIArt',
  '#PopSocial',
  '#HumanFirst',
];
