import type {
  NewsAnalystMessage,
  NewsArticle,
  NewsCategoryId,
  NewsUserPreferences,
  NewsVoicePersonaId,
} from '../types/news';

export type PinkTikkyEmotion = 'happy' | 'excited' | 'thoughtful' | 'warm';

export type PinkTikkyLiveSettingAction =
  | 'none'
  | 'resize_bigger'
  | 'resize_smaller'
  | 'resize_reset'
  | 'walk_left'
  | 'walk_right'
  | 'walk_up'
  | 'walk_down'
  | 'walk_away'
  | 'reset_position'
  | 'free_roam_on'
  | 'free_roam_off'
  | 'sign_language_on'
  | 'sign_language_off'
  | 'hide_tikky'
  | 'show_tikky'
  | 'mute_sound'
  | 'unmute_sound'
  | 'voice_persona_formal'
  | 'voice_persona_friendly'
  | 'voice_persona_executive'
  | 'speech_faster'
  | 'speech_slower'
  | 'speech_normal'
  | 'read_news'
  | 'pause_news'
  | 'next_news'
  | 'prev_news'
  | 'nav_home'
  | 'nav_hub'
  | 'nav_feed'
  | 'nav_news'
  | 'nav_studio'
  | 'nav_chat'
  | 'nav_profile'
  | 'nav_legal'
  | 'guide_screen'
  | 'scroll_down'
  | 'scroll_up'
  | 'close_modal';

export interface AskNewsAnalystParams {
  article?: NewsArticle | null;
  allHeadlines?: string[];
  question: string;
  history: NewsAnalystMessage[];
  userPreferences: NewsUserPreferences;
  locale?: 'th' | 'en';
  responseLang?: string;
  mode?: 'editorial-analyst' | 'pink-tikky-companion';
  tikkyState?: {
    scalePercent?: number;
    freeRoam?: boolean;
    signLanguage?: boolean;
    voicePersona?: string;
    speechRate?: number;
  };
}

export interface AskNewsAnalystResult {
  ok: boolean;
  reply?: string;
  speechLocale?: string;
  emotion?: PinkTikkyEmotion;
  settingAction?: PinkTikkyLiveSettingAction;
  error?: string;
}

/**
 * Queries the server-side Gemini AI News Analyst & Pink Tikky Live Voice Companion endpoint (/api/news-analyst).
 * Propagates real server/API errors honestly without masking with fake text.
 */
export async function askNewsAnalyst(params: AskNewsAnalystParams): Promise<AskNewsAnalystResult> {
  const locale = params.locale === 'en' ? 'en' : 'th';
  const now = new Date();
  let clientTimezone = 'local';
  try {
    clientTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'local';
  } catch {
    clientTimezone = 'local';
  }
  const clientLocalTime = now.toLocaleTimeString(locale === 'en' ? 'en-US' : 'th-TH', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const clientDateLabel = now.toLocaleDateString(locale === 'en' ? 'en-US' : 'th-TH', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  try {
    const response = await fetch('/api/news-analyst', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        locale,
        responseLang: params.responseLang ?? locale,
        mode: params.mode ?? 'editorial-analyst',
        clientLocalTime,
        clientDateLabel,
        clientTimezone,
        tikkyState: params.tikkyState,
        article: params.article
          ? {
              headline: params.article.headline,
              deck: params.article.deck,
              summary: params.article.summary,
              fullBody: params.article.fullBody,
              category: params.article.category,
              authorName: params.article.authorName,
              publishedAt: params.article.publishedAt,
              sources: params.article.sources.map((s) => ({
                title: s.title,
                publisher: s.publisher,
                url: s.url,
              })),
              contextNotes: params.article.contextNotes.map((c) => ({
                authorName: c.authorName,
                note: c.note,
              })),
              revisionHistory: params.article.revisionHistory.map((r) => ({
                reason: r.reason,
                editedAt: r.editedAt,
              })),
            }
          : undefined,
        allHeadlines: params.allHeadlines,
        question: params.question,
        history: params.history.slice(-8).map((m) => ({
          role: m.role,
          content: m.content,
        })),
        userPreferences: {
          preferredFocusAngle: params.userPreferences.preferredFocusAngle,
          prefersConcise: params.userPreferences.prefersConcise,
        },
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      reply?: string;
      speechLocale?: string;
      emotion?: PinkTikkyEmotion;
      settingAction?: PinkTikkyLiveSettingAction;
      error?: string;
    };

    if (!response.ok || !data.reply) {
      return {
        ok: false,
        error:
          data.error ||
          (locale === 'en'
            ? 'Unable to reach Pink Tikky AI right now. Please try again.'
            : 'ไม่สามารถเชื่อมต่อระบบ AI พิ้งค์ ทิกกี้ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง'),
      };
    }

    return {
      ok: true,
      reply: data.reply,
      speechLocale: data.speechLocale,
      emotion: data.emotion ?? 'warm',
      settingAction: data.settingAction ?? 'none',
    };
  } catch {
    return {
      ok: false,
      error:
        locale === 'en'
          ? 'Network connection failed. Please check your internet connection and try again.'
          : 'การเชื่อมต่อเครือข่ายขัดข้อง กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่อีกครั้ง',
    };
  }
}

export interface StreamPinkTikkyLiveParams {
  question: string;
  responseLang: string;
  activeScreen?: string;
  activeRoute?: string;
  availableMenus?: string[];
  userBehaviorSummary?: string;
  history: NewsAnalystMessage[];
  articleHeadline?: string;
  allHeadlines?: string[];
  signal?: AbortSignal;
  onSentence: (sentence: string) => void;
  onPartialText?: (fullTextSoFar: string) => void;
}

export interface StreamPinkTikkyLiveResult {
  ok: boolean;
  fullText: string;
  aborted?: boolean;
  error?: string;
}

/**
 * Streams Pink Tikky's 4-pillar live companion response from POST /api/pink-tikky-live
 * and emits natural spoken sentences immediately as they arrive so Web Speech starts
 * speaking Sentence 1 in real time with zero quota delay.
 */
export async function streamPinkTikkyLive(
  params: StreamPinkTikkyLiveParams
): Promise<StreamPinkTikkyLiveResult> {
  const isThai = params.responseLang.toLowerCase().startsWith('th');
  const now = new Date();
  let clientTimezone = 'local';
  try {
    clientTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'local';
  } catch {
    clientTimezone = 'local';
  }
  const localeForClock = isThai ? 'th-TH' : params.responseLang || 'en-US';
  const clientLocalTime = now.toLocaleTimeString(localeForClock, {
    hour: '2-digit',
    minute: '2-digit',
  });
  const clientDateLabel = now.toLocaleDateString(localeForClock, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  try {
    const { buildLiveSystemContextPrompt } = await import('./liveSystemContext');
    const liveSystemContext = buildLiveSystemContextPrompt();
    const response = await fetch('/api/pink-tikky-live', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: params.signal,
      body: JSON.stringify({
        question: params.question,
        responseLang: params.responseLang,
        activeScreen: params.activeScreen,
        activeRoute: params.activeRoute,
        availableMenus: params.availableMenus,
        userBehaviorSummary: params.userBehaviorSummary,
        liveSystemContext,
        clientLocalTime,
        clientDateLabel,
        clientTimezone,
        articleHeadline: params.articleHeadline,
        allHeadlines: params.allHeadlines,
        history: params.history.slice(-8).map((m) => ({
          role: m.role,
          content: m.content,
        })),
      }),
    });

    if (!response.ok || !response.body) {
      return {
        ok: false,
        fullText: '',
        error: isThai
          ? 'ขอโทษนะคะ พิ้งค์ทิกกี้เชื่อมต่อไม่ทัน ลองพูดหรือพิมพ์ใหม่อีกครั้งได้เลยค่ะ'
          : 'Sorry, Pink Tikky could not connect right now. Please try again!',
      };
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let fullText = '';
    let buffer = '';

    const flushSentences = (forceAll: boolean) => {
      const sentenceBoundary = /(?<=[.!?。！？\n]|ค่ะ|นะคะ|ค่า|ครับ)\s*/;
      const parts = buffer.split(sentenceBoundary);
      if (forceAll) {
        for (const p of parts) {
          const clean = p.replace(/\s+/g, ' ').trim();
          if (clean) params.onSentence(clean);
        }
        buffer = '';
        return;
      }

      if (parts.length > 1) {
        const ready = parts.slice(0, -1);
        buffer = parts[parts.length - 1] || '';
        for (const p of ready) {
          const clean = p.replace(/\s+/g, ' ').trim();
          if (clean.length >= 2) {
            params.onSentence(clean);
          }
        }
      } else if (buffer.length >= 135) {
        const softSplitIdx = Math.max(buffer.lastIndexOf(' '), buffer.lastIndexOf('、'), buffer.lastIndexOf(','));
        if (softSplitIdx > 55) {
          const head = buffer.slice(0, softSplitIdx).replace(/\s+/g, ' ').trim();
          buffer = buffer.slice(softSplitIdx).trimStart();
          if (head) params.onSentence(head);
        }
      }
    };

    try {
      while (true) {
        if (params.signal?.aborted) {
          await reader.cancel().catch(() => {});
          return { ok: false, fullText, aborted: true };
        }
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;

        const chunkText = decoder.decode(value, { stream: true });
        if (!chunkText) continue;

        fullText += chunkText;
        buffer += chunkText;
        params.onPartialText?.(fullText.replace(/\s+/g, ' ').trim());
        flushSentences(false);
      }

      const trailing = decoder.decode();
      if (trailing) {
        fullText += trailing;
        buffer += trailing;
      }
      flushSentences(true);
    } finally {
      reader.releaseLock();
    }

    const normalizedFull = fullText.replace(/\s+/g, ' ').trim();
    params.onPartialText?.(normalizedFull);
    return { ok: normalizedFull.length > 0, fullText: normalizedFull };
  } catch (err: unknown) {
    if (params.signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
      return { ok: false, fullText: '', aborted: true };
    }
    return {
      ok: false,
      fullText: '',
      error: isThai
        ? 'การเชื่อมต่อขัดข้องชั่วคราว ลองคุยกับพิ้งค์ทิกกี้อีกครั้งนะคะ'
        : 'Connection hiccuped temporarily. Please try talking with Pink Tikky again!',
    };
  }
}

export interface ParsedNewsVoiceCommand {
  matchedArticles: NewsArticle[];
  requestedPersona?: NewsVoicePersonaId;
  feedbackLabel: string;
}

/**
 * Deterministic Thai & English News Command Parser for the AI Voice Anchor bar.
 * Handles commands such as:
 * - "อ่านข่าวเศรษฐกิจวันนี้ให้ฟังหน่อย"
 * - "อ่านฉบับประจำวันทั้งหมด"
 * - "อ่านข่าวเทคโนโลยีแบบสรุปกระชับ"
 */
export function parseNewsVoiceCommand(
  rawCommand: string,
  allArticles: NewsArticle[]
): ParsedNewsVoiceCommand {
  const command = rawCommand.trim();
  const lower = command.toLowerCase();

  let requestedPersona: NewsVoicePersonaId | undefined;
  if (/(กระชับ|เร่งรีบ|สั้น|executive|สรุปไว)/i.test(lower)) {
    requestedPersona = 'executive-summary';
  } else if (/(เป็นกันเอง|เพื่อนเล่า|ง่ายๆ|สบายๆ|friendly)/i.test(lower)) {
    requestedPersona = 'friendly-brief';
  } else if (/(ทางการ|สุขุม|ผู้ประกาศหลัก|formal)/i.test(lower)) {
    requestedPersona = 'formal-anchor';
  }

  let targetCategory: NewsCategoryId | null = null;
  if (/(เศรษฐกิจ|การเงิน|หนี้|ธุรกิจ|เกษตร|economy|finance)/i.test(lower)) {
    targetCategory = 'economy';
  } else if (/(เทคโนโลยี|นวัตกรรม|ชิป|เซมิคอนดักเตอร์|ไอที|tech|ai)/i.test(lower)) {
    targetCategory = 'technology';
  } else if (/(สังคม|คุณภาพชีวิต|ผังเมือง|รถไฟฟ้า|สิ่งแวดล้อม|society|health)/i.test(lower)) {
    targetCategory = 'society';
  } else if (/(พาดหัว|ข่าวเด่น|สำคัญ|พลังงาน|pdpa|headline)/i.test(lower)) {
    targetCategory = 'top-headlines';
  }

  if (/(ฉบับประจำวัน|ทั้งหมด|ทุกข่าว|วันนี้ทั้งหมด|daily edition|all)/i.test(lower) && !targetCategory) {
    const daily = allArticles.filter((a) => a.isDailyEdition).slice(0, 8);
    return {
      matchedArticles: daily.length > 0 ? daily : allArticles.slice(0, 6),
      requestedPersona,
      feedbackLabel: `กำลังเริ่มอ่านข่าวคัดสรรฉบับประจำวันทั้งหมด (${daily.length} ฉบับ)`,
    };
  }

  if (targetCategory) {
    const byCat = allArticles.filter((a) => a.category === targetCategory);
    const catNames: Record<NewsCategoryId, string> = {
      'top-headlines': 'พาดหัวข่าวสำคัญ',
      economy: 'เศรษฐกิจและการเงิน',
      technology: 'เทคโนโลยีและนวัตกรรม',
      society: 'สังคมและคุณภาพชีวิต',
    };
    return {
      matchedArticles: byCat,
      requestedPersona,
      feedbackLabel:
        byCat.length > 0
          ? `กำลังเริ่มอ่านข่าวหมวด${catNames[targetCategory]} (${byCat.length} ฉบับ)`
          : `ไม่พบข่าวในหมวด${catNames[targetCategory]}`,
    };
  }

  // Keyword match against article headlines/summaries
  const tokens = lower
    .replace(/(อ่านข่าว|ให้ฟังหน่อย|ให้ฟัง|หน่อย|ครับ|ค่ะ|ช่วยอ่าน|เรื่อง)/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2);

  if (tokens.length > 0) {
    const matched = allArticles.filter((article) => {
      const hay = `${article.headline} ${article.deck} ${article.summary}`.toLowerCase();
      return tokens.some((tok) => hay.includes(tok));
    });
    if (matched.length > 0) {
      return {
        matchedArticles: matched,
        requestedPersona,
        feedbackLabel: `พบข่าวที่เกี่ยวข้องกับคำสั่งของคุณ ${matched.length} ฉบับ กำลังเริ่มอ่าน`,
      };
    }
  }

  // Fallback: play Daily Edition so every valid "อ่านข่าวให้ฟัง" command works seamlessly
  const daily = allArticles.filter((a) => a.isDailyEdition).slice(0, 8);
  return {
    matchedArticles: daily.length > 0 ? daily : allArticles.slice(0, 6),
    requestedPersona,
    feedbackLabel: `กำลังเริ่มอ่านข่าวคัดสรรฉบับประจำวัน (${daily.length} ฉบับ)`,
  };
}
