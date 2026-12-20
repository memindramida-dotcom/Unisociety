import type { AppScreenId, PopSocialRouteId } from '../types/popsocial';

const MEMORY_STORAGE_KEY = 'pink_tikky_bonding_memory_v1';

export type CompanionMoodVibe = 'warm' | 'playful' | 'curious' | 'focused' | 'needs-comfort';

export interface PinkTikkyBehaviorProfile {
  totalInteractions: number;
  visitCounts: Record<string, number>;
  topicScores: Record<string, number>;
  recentMood: CompanionMoodVibe;
  preferredStyle: 'concise' | 'storytelling';
  lastActiveAt: number;
}

const DEFAULT_PROFILE: PinkTikkyBehaviorProfile = {
  totalInteractions: 0,
  visitCounts: {},
  topicScores: {},
  recentMood: 'warm',
  preferredStyle: 'concise',
  lastActiveAt: 0,
};

function loadBehaviorProfile(): PinkTikkyBehaviorProfile {
  if (typeof window === 'undefined') return { ...DEFAULT_PROFILE };
  try {
    const raw = window.localStorage.getItem(MEMORY_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE };
    const parsed = JSON.parse(raw) as Partial<PinkTikkyBehaviorProfile>;
    return {
      totalInteractions:
        typeof parsed.totalInteractions === 'number' && Number.isFinite(parsed.totalInteractions)
          ? parsed.totalInteractions
          : 0,
      visitCounts:
        parsed.visitCounts && typeof parsed.visitCounts === 'object' ? parsed.visitCounts : {},
      topicScores:
        parsed.topicScores && typeof parsed.topicScores === 'object' ? parsed.topicScores : {},
      recentMood: parsed.recentMood || 'warm',
      preferredStyle: parsed.preferredStyle === 'storytelling' ? 'storytelling' : 'concise',
      lastActiveAt: typeof parsed.lastActiveAt === 'number' ? parsed.lastActiveAt : 0,
    };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

function saveBehaviorProfile(profile: PinkTikkyBehaviorProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota or private mode restrictions
  }
}

const ZONE_FRIENDLY_LABELS: Record<string, string> = {
  'popsocial:feed': 'PopSocial Feed & PopClips',
  'popsocial:news': 'PopSocial Quality News',
  'popsocial:studio': 'Pop Studio (Creator Tools)',
  'popsocial:chat': 'Hybrid Meeting & Chat Hub',
  'popsocial:profile': 'Personal Profile',
  'popsocial:hub': 'PopSocial Hub',
  'modern-trade:hub': 'Modern Trade Hub (Shopping & Commerce)',
  'logistics:hub': 'Logistic Hub (PiLogis)',
  'pro-assets:hub': 'Pro & Asset Services',
  'legal:hub': 'Legal & Trust Charter',
};

const TOPIC_PATTERNS: Array<{ id: string; label: string; pattern: RegExp }> = [
  {
    id: 'short-videos',
    label: 'PopClips & entertaining short videos',
    pattern: /(คลิปสั้น|ป๊อปคลิป|popclips|reels|shorts|ดูคลิป|วิดีโอสนุก)/i,
  },
  {
    id: 'social-feed',
    label: 'Social Feed & community stories',
    pattern: /(หน้าฟีด|ฟีด|โพสต์|เพื่อน|คอมเมนต์|social feed|community|post)/i,
  },
  {
    id: 'commerce-trade',
    label: 'Modern Trade Hub shopping & selling',
    pattern: /(ตลาด|ซื้อขาย|สินค้า|ร้านค้า|ขายของ|modern trade|marketplace|shop|ecommerce)/i,
  },
  {
    id: 'creator-marketing',
    label: 'Creator growth, hooks & ethical marketing',
    pattern: /(การตลาด|คอนเทนต์|ผู้ติดตาม|ยอดวิว|แบรนด์|ครีเอเตอร์|marketing|creator|viral|hook|audience)/i,
  },
  {
    id: 'news-economy',
    label: 'Verified news, economy & policy insights',
    pattern: /(ข่าว|เศรษฐกิจ|การเงิน|หุ้น|ดอกเบี้ย|กฎหมาย|news|economy|finance|policy)/i,
  },
  {
    id: 'tech-ai',
    label: 'Technology, AI & future innovation',
    pattern: /(เทคโนโลยี|เอไอ|นวัตกรรม|แอป|ซอฟต์แวร์|โมเดล|tech|ai|software|3d|model)/i,
  },
  {
    id: 'wellness-empathy',
    label: 'Emotional encouragement, relaxation & life balance',
    pattern: /(เหนื่อย|ท้อ|เครียด|เหงา|กำลังใจ|พักใจ|เศร้า|tired|stressed|lonely|comfort|relax)/i,
  },
  {
    id: 'playful-fun',
    label: 'Playful fun, dancing, games & lively interaction',
    pattern: /(เต้น|กระโดด|หมุนตัว|หัวเราะ|เล่นเกม|สนุก|น่ารัก|dance|jump|spin|laugh|game|fun)/i,
  },
  {
    id: 'logistics-assets',
    label: 'Logistics shipping & digital asset services',
    pattern: /(ขนส่ง|ส่งของ|โลจิสติกส์|สินทรัพย์|กระเป๋าเงิน|logistics|shipping|wallet|asset)/i,
  },
];

/**
 * Records anonymous Zero-PII screen navigation patterns so Pink Tikky learns which
 * UniSociety spaces the user visits most frequently.
 */
export function recordScreenVisit(screen: AppScreenId, route: PopSocialRouteId): void {
  if (screen === 'home') return;
  const key = screen === 'popsocial' ? `popsocial:${route}` : `${screen}:hub`;
  const profile = loadBehaviorProfile();
  profile.visitCounts[key] = (profile.visitCounts[key] || 0) + 1;
  profile.lastActiveAt = Date.now();
  saveBehaviorProfile(profile);
}

/**
 * Learns strictly anonymous Zero-PII topic affinities, mood cues, and communication style
 * from the user's natural voice/text interactions — NEVER storing personal names, emails, or raw PII.
 */
export function recordInteractionBehavior(rawText: string): void {
  const cleaned = rawText.trim();
  if (!cleaned) return;

  const profile = loadBehaviorProfile();
  profile.totalInteractions += 1;
  profile.lastActiveAt = Date.now();

  for (const topic of TOPIC_PATTERNS) {
    if (topic.pattern.test(cleaned)) {
      profile.topicScores[topic.id] = (profile.topicScores[topic.id] || 0) + 1;
    }
  }

  if (/(เหนื่อย|ท้อ|เครียด|เหงา|เศร้า|ไม่ไหว|tired|stressed|sad|lonely|overwhelmed)/i.test(cleaned)) {
    profile.recentMood = 'needs-comfort';
  } else if (/(เต้น|กระโดด|หมุนตัว|ฮ่า|สนุก|น่ารัก|เย้|dance|jump|spin|haha|fun|yay)/i.test(cleaned)) {
    profile.recentMood = 'playful';
  } else if (/(อธิบาย|ละเอียด|เจาะลึก|วิเคราะห์|ทำไม|อย่างไร|explain|detail|deep dive|why|how)/i.test(cleaned)) {
    profile.recentMood = 'curious';
    profile.preferredStyle = 'storytelling';
  } else if (/(สั้นๆ|กระชับ|สรุป|ไวๆ|short|brief|quick)/i.test(cleaned)) {
    profile.recentMood = 'focused';
    profile.preferredStyle = 'concise';
  } else {
    profile.recentMood = 'warm';
  }

  saveBehaviorProfile(profile);
}

/**
 * Builds a concise, 100% Zero-PII behavioral summary string for Pink Tikky's live AI brain
 * so she adapts naturally to the user's habits, favorite zones, and emotional tone.
 */
export function buildZeroPiiBehaviorSummary(): string {
  const profile = loadBehaviorProfile();
  const topZones = Object.entries(profile.visitCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([key, count]) => `${ZONE_FRIENDLY_LABELS[key] || key} (${count} visits)`);

  const topTopics = Object.entries(profile.topicScores)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([id]) => TOPIC_PATTERNS.find((t) => t.id === id)?.label || id);

  const hour = new Date().getHours();
  const dayPart =
    hour >= 5 && hour < 12
      ? 'morning'
      : hour >= 12 && hour < 17
        ? 'afternoon'
        : hour >= 17 && hour < 21
          ? 'evening'
          : 'late-night';

  const parts: string[] = [
    `Bonding Level: ${profile.totalInteractions} chats together (${profile.totalInteractions >= 5 ? 'returning close friend' : 'getting acquainted'})`,
    `Time of Day: ${dayPart}`,
    `Current Emotional Vibe: ${profile.recentMood}`,
    `Preferred Answer Style: ${profile.preferredStyle}`,
  ];

  if (topZones.length > 0) {
    parts.push(`Favorite UniSociety Zones: ${topZones.join(', ')}`);
  }
  if (topTopics.length > 0) {
    parts.push(`Learned Interests (Zero-PII): ${topTopics.join(', ')}`);
  }

  return parts.join(' | ');
}
