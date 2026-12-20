import type {
  NewsArticle,
  NewsFocusAngle,
  NewsUserPreferences,
  NewsVoicePersonaId,
} from '../types/news';

const USER_PREFS_STORAGE_KEY = 'popsocial_news_ai_prefs_v1';

export const NEWS_FOCUS_ANGLE_META: Record<
  NewsFocusAngle,
  { label: string; shortLabel: string; description: string }
> = {
  balanced: {
    label: 'วิเคราะห์รอบด้าน (สมดุล)',
    shortLabel: 'รอบด้าน',
    description: 'มองภาพรวมทั้งผลกระทบทางเศรษฐกิจ สังคม และข้อกฎหมายอย่างสมดุล',
  },
  'business-economy': {
    label: 'เน้นมุมมองธุรกิจและเศรษฐกิจ',
    shortLabel: 'มุมมองธุรกิจ',
    description: 'เจาะลึกต้นทุน โอกาสทางธุรกิจ เสถียรภาพการเงิน และผลกระทบต่อครัวเรือน',
  },
  'society-impact': {
    label: 'เน้นมุมมองสังคมและคุณภาพชีวิต',
    shortLabel: 'มุมมองสังคม',
    description: 'วิเคราะห์ผลกระทบต่อประชาชน ชุมชน สิ่งแวดล้อม และชีวิตประจำวัน',
  },
  'legal-ethics': {
    label: 'เน้นข้อกฎหมาย สิทธิ และจริยธรรม',
    shortLabel: 'กฎหมาย & จริยธรรม',
    description: 'พิจารณาหลักธรรมาภิบาล PDPA สิทธิผู้บริโภค และกรอบกำกับดูแล',
  },
  'concise-executive': {
    label: 'สรุปกระชับแบบผู้บริหาร',
    shortLabel: 'กระชับตรงประเด็น',
    description: 'เน้นประเด็นสำคัญ ตัวเลขหลัก และข้อสรุปที่นำไปตัดสินใจต่อได้ทันที',
  },
};

export const DEFAULT_NEWS_USER_PREFERENCES: NewsUserPreferences = {
  preferredVoicePersona: 'formal-anchor',
  preferredFocusAngle: 'balanced',
  prefersConcise: false,
  interactionCount: 0,
  recentTopics: [],
  updatedAt: new Date(0).toISOString(),
};

export function loadNewsUserPreferences(): NewsUserPreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_NEWS_USER_PREFERENCES };
  try {
    const raw = window.localStorage.getItem(USER_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_NEWS_USER_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<NewsUserPreferences>;
    const validVoice: NewsVoicePersonaId =
      parsed.preferredVoicePersona === 'formal-anchor' ||
      parsed.preferredVoicePersona === 'friendly-brief' ||
      parsed.preferredVoicePersona === 'executive-summary'
        ? parsed.preferredVoicePersona
        : 'formal-anchor';

    const validAngle: NewsFocusAngle =
      parsed.preferredFocusAngle && parsed.preferredFocusAngle in NEWS_FOCUS_ANGLE_META
        ? parsed.preferredFocusAngle
        : 'balanced';

    return {
      preferredVoicePersona: validVoice,
      preferredFocusAngle: validAngle,
      prefersConcise: Boolean(parsed.prefersConcise),
      interactionCount:
        typeof parsed.interactionCount === 'number' && Number.isFinite(parsed.interactionCount)
          ? parsed.interactionCount
          : 0,
      recentTopics: Array.isArray(parsed.recentTopics)
        ? parsed.recentTopics.filter((item): item is string => typeof item === 'string').slice(0, 6)
        : [],
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return { ...DEFAULT_NEWS_USER_PREFERENCES };
  }
}

export function saveNewsUserPreferences(prefs: NewsUserPreferences): NewsUserPreferences {
  const next: NewsUserPreferences = {
    ...prefs,
    recentTopics: prefs.recentTopics.slice(0, 6),
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(USER_PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }
  return next;
}

/**
 * Learns subtle user preferences from their follow-up questions so subsequent
 * Post-News opening prompts adapt naturally to what the reader cares about most.
 */
export function learnPreferencesFromQuestion(
  current: NewsUserPreferences,
  question: string,
  articleCategory: NewsArticle['category']
): NewsUserPreferences {
  const lower = question.toLowerCase();
  let nextAngle = current.preferredFocusAngle;
  let nextConcise = current.prefersConcise;

  if (/(สรุป|สั้น|กระชับ|ประเด็นหลัก|key takeaway|brief|short)/i.test(lower)) {
    nextConcise = true;
    nextAngle = 'concise-executive';
  } else if (/(เศรษฐกิจ|ธุรกิจ|ต้นทุน|ดอกเบี้ย|การเงิน|ลงทุน|ตลาด|ส่งออก|gdp|หนี้)/i.test(lower)) {
    nextAngle = 'business-economy';
  } else if (/(กฎหมาย|pdpa|สิทธิ|จริยธรรม|กำกับดูแล|โปร่งใส|ฟ้อง|กฎระเบียบ|legal|ethics)/i.test(lower)) {
    nextAngle = 'legal-ethics';
  } else if (/(สังคม|ประชาชน|ชุมชน|คุณภาพชีวิต|สุขภาพ|สิ่งแวดล้อม|เดินทาง|ผู้สูงอายุ)/i.test(lower)) {
    nextAngle = 'society-impact';
  }

  const nextTopics = [
    articleCategory,
    ...current.recentTopics.filter((topic) => topic !== articleCategory),
  ].slice(0, 6);

  return saveNewsUserPreferences({
    ...current,
    preferredFocusAngle: nextAngle,
    prefersConcise: nextConcise,
    interactionCount: current.interactionCount + 1,
    recentTopics: nextTopics,
  });
}

/**
 * Generates an editorial companion opening tailored to the finished article
 * and the reader's learned preferences.
 */
export function buildAdaptiveOpeningPrompt(
  article: NewsArticle,
  prefs: NewsUserPreferences
): string {
  const shortTitle =
    article.headline.length > 68 ? `${article.headline.slice(0, 66)}…` : article.headline;

  if (prefs.prefersConcise || prefs.preferredFocusAngle === 'concise-executive') {
    return `ฟังเรื่อง “${shortTitle}” จบแล้วค่ะ จากสไตล์ที่คุณชอบความกระชับ อยากให้สรุปประเด็นชี้ขาด 3 ข้อ พร้อมผลกระทบสำคัญที่ต้องจับตาในระยะถัดไปเลยไหมคะ หรือมีจุดไหนที่อยากเจาะลึกเพิ่มเติม?`;
  }

  if (prefs.preferredFocusAngle === 'business-economy') {
    return `ข่าว “${shortTitle}” มีนัยสำคัญต่อต้นทุน โครงสร้างธุรกิจ และการวางแผนการเงินระยะยาวพอสมควรเลยค่ะ คุณมองเรื่องนี้อย่างไรบ้าง หรืออยากให้ช่วยวิเคราะห์ผลกระทบเชิงเศรษฐกิจและโอกาสทางธุรกิจให้ฟังต่อไหมคะ?`;
  }

  if (prefs.preferredFocusAngle === 'legal-ethics') {
    return `ข่าว “${shortTitle}” เกี่ยวข้องกับหลักธรรมาภิบาล ความโปร่งใส และสิทธิของประชาชนโดยตรงเลยค่ะ คุณมองประเด็นนี้อย่างไรบ้าง หรืออยากให้ช่วยไล่เรียงกรอบกฎหมาย จริยธรรม และจุดที่ต้องตรวจสอบเพิ่มเติมให้ฟังไหมคะ?`;
  }

  if (prefs.preferredFocusAngle === 'society-impact') {
    return `ข่าว “${shortTitle}” ส่งผลต่อคุณภาพชีวิตและวิถีชีวิตประจำวันของผู้คนพอสมควรเลยค่ะ คุณมองเรื่องนี้ยังไงบ้างคะ หรืออยากชวนคุยต่อว่าในระยะยาวชุมชนและครัวเรือนควรปรับตัวอย่างไร?`;
  }

  return `ข่าว “${shortTitle}” ส่งผลกระทบต่อบริบทสังคมและชีวิตประจำวันพอสมควรเลยค่ะ คุณมองเรื่องนี้ยังไงบ้างคะ หรืออยากให้ช่วยวิเคราะห์ผลกระทบระยะยาว ข้อกฎหมาย และจริยธรรมที่เกี่ยวข้องให้ฟังต่อไหมคะ?`;
}
