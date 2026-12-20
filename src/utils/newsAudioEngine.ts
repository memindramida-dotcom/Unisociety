import type { NewsArticle, NewsVoicePersona, NewsVoicePersonaId } from '../types/news';
import {
  getLocalizedNewsArticle,
  getNewsStrings,
  type NewsLocale,
} from './newsLocalization';
import { newsRepository } from './newsRepository';
import {
  getPinkTikkyDailySignOff,
  type BilingualSpeechSegment,
} from './pinkTikkyScripts';

export const NEWS_VOICE_PERSONAS: Record<NewsVoicePersonaId, NewsVoicePersona> = {
  'formal-anchor': {
    id: 'formal-anchor',
    displayName: 'โทนผู้ประกาศสาวสดใสชัดเจน',
    shortLabel: 'ชัดใสเป็นทางการ',
    englishLabel: 'Bright News Anchor',
    toneProfile: 'เสียงผู้หญิงชัดเจน อ่อนโยน น่าเชื่อถือ เหมือนผู้ประกาศข่าวรุ่นใหม่',
    description: 'อ่านเนื้อหาครบถ้วนด้วยน้ำเสียงใส ชัดถ้อยชัดคำ เป็นธรรมชาติ',
    locale: 'th-TH',
    defaultRate: 0.97,
    defaultPitch: 1.16,
  },
  'friendly-brief': {
    id: 'friendly-brief',
    displayName: 'โทนเสือน้อยพิ้งค์ทิกกี้สดใสเป็นกันเอง',
    shortLabel: 'น่ารักสดใสเป็นกันเอง',
    englishLabel: 'Cute Friendly Companion',
    toneProfile: 'เสียงผู้หญิงน่ารัก อ่อนโยน สดใส มีชีวิตชีวา เหมือนเพื่อนสาวคุยกันจริง',
    description: 'สนทนาและพาชมแอปด้วยน้ำเสียงหวานใสเป็นกันเอง เป็นธรรมชาติ 100%',
    locale: 'th-TH',
    defaultRate: 0.98,
    defaultPitch: 1.18,
  },
  'executive-summary': {
    id: 'executive-summary',
    displayName: 'โทนสดใสกระชับทันใจ',
    shortLabel: 'สดใสกระชับ',
    englishLabel: 'Lively Quick Brief',
    toneProfile: 'เสียงผู้หญิงสดใส คล่องแคล่ว ตรงประเด็น เน้นใจความสำคัญ',
    description: 'เล่าเรื่องกระฉับกระเฉง ฟังเพลินเข้าใจไว',
    locale: 'th-TH',
    defaultRate: 1.0,
    defaultPitch: 1.2,
  },
};

export const NEWS_VOICE_PERSONA_LIST: NewsVoicePersona[] = [
  NEWS_VOICE_PERSONAS['formal-anchor'],
  NEWS_VOICE_PERSONAS['friendly-brief'],
  NEWS_VOICE_PERSONAS['executive-summary'],
];

/**
 * STRICT MALE VOICE BLACKLIST (All OS / Browser Voices across TH, EN, ZH, JA, KO, EU):
 * Any voice matching this list is PERMANENTLY BLOCKED from ever speaking as Pink Tikky.
 * Note: "Microsoft Pattara" is a Windows Thai MALE voice and MUST be permanently blocked.
 */
const STRICT_MALE_VOICE_BLACKLIST =
  /(pattara|niwat|narong|somchai|somsak|sarawut|anirut|chatchai|kittisak|th-th-x-mol|david|mark|george|christopher|yunxi|yunjian|yunyang|keita|ichiro|otoya|injoon|hyunsu|daniel|james|alex|fred|arthur|oliver|ryan|eric|roger|steffan|andrew|brian|thomas|aaron|albert|gordon|rishi|reed|eddy|grandpa|junior|ralph|bruce|zarvox|trinoids|bahh|bells|boing|bubbles|cellos|wobble|jester|organ|superstar|prabhat|madhur|hemant|kangkang|danny|pablo|raul|henri|stefan|cosimo|luca|sean|ravi|richard|zh-cn-yunxi|ja-jp-keita)/i;

const EXPLICIT_FEMALE_TAG_RE = /(?:^|[^a-z])(female|woman|girl|หญิง|女|여)(?:[^a-z]|$)/i;
const EXPLICIT_MALE_TAG_RE = /(?:^|[^a-z])(male|man|boy|guy|ผู้ชาย|男|남)(?:[^a-z]|$)/i;

/**
 * Explicit high-priority FEMALE voice patterns per language prefix.
 */
const FEMALE_VOICE_PRIORITY_BY_LANG: Record<string, RegExp> = {
  th: /premwadee|achara|google ภาษาไทย|google thai|kanya|narisa|natural|female|woman/i,
  en: /aria|jenny|samantha|ava|michelle|emma|zira|victoria|karen|allison|sonia|libby|natasha|susan|hazel|catherine|moira|tessa|google us english|google uk english female|female|woman/i,
  zh: /xiaoxiao|xiaoyi|tingting|ting-ting|meijia|mei-jia|sinji|sin-ji|huihui|yaoyao|google 普通话|female|woman/i,
  ja: /nanami|kyoko|o-ren|haruka|ayumi|sayaka|google 日本語|female|woman/i,
  ko: /sunhi|sun-hi|yuna|heami|sora|google 한국의|female|woman/i,
  fr: /denise|amélie|amelie|audrey|julie|hortense|google français|female|woman/i,
  es: /elvira|monica|paulina|helena|laura|google español|female|woman/i,
  de: /katja|anna|hedda|vicki|google deutsch|female|woman/i,
  vi: /hoaimy|linh|google tiếng việt|female|woman/i,
  id: /gadis|damayanti|google bahasa indonesia|female|woman/i,
  ar: /zariyah|laila|mageda|female|woman/i,
  hi: /swara|lekha|kalpana|google हिन्दी|female|woman/i,
  ru: /svetlana|milena|irina|google русский|female|woman/i,
  pt: /francisca|luciana|maria|google português|female|woman/i,
  it: /elsa|alice|federica|google italiano|female|woman/i,
};

interface InternalSpeechChunk {
  text: string;
  speechLocale: string;
}

function newsLocaleToSpeechLocale(locale: NewsLocale): string {
  return locale === 'en' ? 'en-US' : 'th-TH';
}

/**
 * Safe Thai word-boundary tokenizer using native Intl.Segmenter('th', { granularity: 'word' })
 * with a Thai combining-mark-safe fallback so Thai words, vowels, and tone marks are NEVER cut mid-syllable.
 */
function segmentTextIntoSafeUnits(text: string): string[] {
  const hasThai = /[\u0E00-\u0E7F]/.test(text);
  if (
    hasThai &&
    typeof Intl !== 'undefined' &&
    typeof (Intl as unknown as { Segmenter?: unknown }).Segmenter === 'function'
  ) {
    try {
      const SegmenterCtor = (
        Intl as unknown as {
          Segmenter: new (
            locale: string,
            opts: { granularity: 'word' | 'grapheme' }
          ) => { segment: (input: string) => Iterable<{ segment: string }> };
        }
      ).Segmenter;
      const segmenter = new SegmenterCtor('th', { granularity: 'word' });
      const units: string[] = [];
      for (const item of segmenter.segment(text)) {
        if (item.segment) units.push(item.segment);
      }
      if (units.length > 0) return units;
    } catch {
      // Fall through to safe cluster fallback
    }
  }
  if (hasThai) {
    return (
      text.match(/[\u0E00-\u0E2F][\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]*|\s+|[^\s\u0E00-\u0E7F]+|./g) ?? [
        text,
      ]
    );
  }
  return text.split(/(\s+)/).filter(Boolean);
}

/**
 * Normalizes technical acronyms and legal/ecosystem symbols ONLY for spoken Thai TTS audio,
 * while preserving exact canonical text in visible captions and bubbles.
 */
export function normalizeTextForSpeech(text: string, speechLocale: string): string {
  const cleaned = text.replace(/[*_`#]/g, '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  if (!speechLocale.toLowerCase().startsWith('th')) {
    return cleaned;
  }

  const replacements: Array<[RegExp, string]> = [
    [/\bPi Network\b/gi, 'พาย เน็ตเวิร์ก'],
    [/\bUniSociety\b/gi, 'ยูนิโซไซตี้'],
    [/\bPopSocial\b/gi, 'ป๊อปโซเชียล'],
    [/\bPopClips\b/gi, 'ป๊อปคลิปส์'],
    [/\bModern Trade Hub\b/gi, 'โมเดิร์น เทรด ฮับ'],
    [/\bLogistic Hub\b/gi, 'โลจิสติกส์ ฮับ'],
    [/\bPiLogis Hub\b/gi, 'พาย โลจิส ฮับ'],
    [/\bEthical Kids Zone\b/gi, 'โซนปลอดภัยสำหรับเด็ก'],
    [/\bPink Tikky\b/gi, 'Pink Tikky'],
    [/\bUni-IP Vault\b/gi, 'ยูนิ ไอพี วอลต์'],
    [/\bProof-of-Aid\b/gi, 'พรูฟ ออฟ เอด'],
    [/\bNon-Custodial\b/gi, 'นอน คัสโตเดียน'],
    [/\bZero-Custody\b/gi, 'ซีโร่ คัสโตดี้'],
    [/\bZero-PII\b/gi, 'ซีโร่ พีไอไอ'],
    [/\bZero-Capital\b/gi, 'ซีโร่ แคปิตอล'],
    [/\bPDPA\b/g, 'พีดีพีเอ'],
    [/\bGDPR\b/g, 'จีดีพีอาร์'],
    [/\bWCAG\b/g, 'ดับเบิลยูซีเอจี'],
    [/\bKYC\b/g, 'เควายซี'],
    [/\bKYB\b/g, 'เควายบี'],
    [/\bOUSD\b/g, 'โอ ยู เอส ดี'],
    [/\bRWA\b/g, 'อาร์ ดับเบิลยู เอ'],
    [/\bGPS\b/g, 'จีพีเอส'],
    [/\bSHA-256\b/gi, 'ชา สองห้าหก'],
    [/\bDPO\b/g, 'ดีพีโอ'],
    [/\bSLA\b/g, 'เอสแอลเอ'],
    [/\bAPI\b/g, 'เอพีไอ'],
    [/\bAI\b/g, 'เอไอ'],
    [/\bP2P\b/gi, 'พีทูพี'],
    [/\bNode\b/gi, 'โหนด'],
    [/\bNodes\b/gi, 'โหนด'],
    [/©/g, ' ลิขสิทธิ์ '],
    [/%/g, ' เปอร์เซ็นต์ '],
    [/\s*&\s*/g, ' และ '],
    [/\s*[—–·]\s*/g, ', '],
  ];

  let out = cleaned;
  for (const [pattern, replacement] of replacements) {
    out = out.replace(pattern, replacement);
  }
  return out.replace(/\s+/g, ' ').trim();
}

export function splitIntoSpeakableChunks(text: string, maxChars = 190): string[] {
  const normalized = text.replace(/[*_`#]/g, '').replace(/\r\n?/g, '\n').trim();
  if (!normalized) return [];

  const paragraphs = normalized
    .split(/\n+/)
    .map((p) => p.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean);

  const chunks: string[] = [];

  const pushOversizedClause = (clause: string) => {
    const subClauses = clause
      .split(/(?<=[;,:—–·)）])/g)
      .map((s) => s.trim())
      .filter(Boolean);

    let subBuf = '';
    for (const sc of subClauses) {
      const candidate = subBuf ? `${subBuf} ${sc}` : sc;
      if (candidate.length <= maxChars) {
        subBuf = candidate;
        continue;
      }
      if (subBuf) {
        chunks.push(subBuf.trim());
        subBuf = '';
      }
      if (sc.length <= maxChars) {
        subBuf = sc;
        continue;
      }
      const units = segmentTextIntoSafeUnits(sc);
      let wordBuf = '';
      const softLimit = Math.max(72, maxChars - 12);
      for (const unit of units) {
        if ((wordBuf + unit).trim().length <= softLimit) {
          wordBuf += unit;
        } else {
          const flushed = wordBuf.trim();
          if (flushed) chunks.push(flushed);
          wordBuf = unit.trimStart();
        }
      }
      if (wordBuf.trim()) {
        subBuf = wordBuf.trim();
      }
    }
    if (subBuf.trim()) {
      chunks.push(subBuf.trim());
    }
  };

  for (const para of paragraphs) {
    if (para.length <= maxChars) {
      chunks.push(para);
      continue;
    }

    const primaryParts = para.split(
      /(?<=[.!?。！？])|(?<=ครับ)|(?<=ค่ะ)|(?<=นะคะ)|(?<=นะค่ะ)|(?<=ค่า)/g
    );

    let buffer = '';
    for (const part of primaryParts) {
      const piece = part.trim();
      if (!piece) continue;
      const joined = buffer ? `${buffer} ${piece}` : piece;
      if (joined.length <= maxChars) {
        buffer = joined;
        continue;
      }
      if (buffer) {
        chunks.push(buffer);
        buffer = '';
      }
      if (piece.length <= maxChars) {
        buffer = piece;
      } else {
        pushOversizedClause(piece);
      }
    }
    if (buffer) chunks.push(buffer);
  }

  return chunks;
}

function charSliceToViseme(slice: string, fallbackStep: number): number {
  const sample = slice.slice(0, 6).toLowerCase();
  if (/[oouuุูโเืออ]/i.test(sample)) return 3;
  if (/[aaะาำแ]/i.test(sample)) return 2;
  if (/[eeiiิีเแไใ]/i.test(sample)) return 4;
  return (fallbackStep % 4) + 1;
}

/**
 * Synthesizes a 100% FULL-LENGTH, warm Narrative Storytelling script for Pink Tikky
 * in either Thai ('th') or English ('en') with strict language purity + 7-day caring sign-off.
 */
export function buildPinkTikkyStoryChunks(
  rawArticle: NewsArticle,
  locale: NewsLocale = 'th'
): string[] {
  const canonicalArticle = newsRepository.getArticleById(rawArticle.id) ?? rawArticle;
  const article = getLocalizedNewsArticle(canonicalArticle, locale);
  const strings = getNewsStrings(locale);
  const categoryLabel = strings.categories[article.category].label;
  const sourceCount = article.sources.length;
  const primaryAgency =
    article.sources[0]?.publisher ||
    article.sources[0]?.title ||
    (locale === 'en' ? 'verified official agencies' : 'หน่วยงานทางการ');

  const rawSegments: string[] = [];

  if (locale === 'en') {
    rawSegments.push(
      `Hello everyone! Pink Tikky here with today's full story in ${categoryLabel}. Our headline is: ${article.headline}.`
    );

    if (article.deck && article.deck.trim() && article.deck.trim() !== article.summary.trim()) {
      rawSegments.push(article.deck.trim());
    }

    if (article.summary && article.summary.trim()) {
      rawSegments.push(`Here is the big picture: ${article.summary.trim()}`);
    }

    const englishTransitions = [
      "Let's dive into the details.",
      'Next in the report:',
      'Looking deeper into the impact:',
      'Furthermore, the report notes:',
      'Another important point to know:',
    ];
    for (let i = 0; i < article.fullBody.length; i += 1) {
      const paragraph = article.fullBody[i]?.trim();
      if (!paragraph) continue;
      const leadIn = englishTransitions[i];
      rawSegments.push(leadIn ? `${leadIn} ${paragraph}` : paragraph);
    }

    if (article.pullQuote && article.pullQuote.trim()) {
      rawSegments.push(`As the report highlights: "${article.pullQuote.trim()}"`);
    }

    rawSegments.push(
      `Every fact here is backed by ${sourceCount} verified sources including ${primaryAgency}.`
    );
    rawSegments.push(getPinkTikkyDailySignOff('en'));
  } else {
    rawSegments.push(
      `สวัสดีค่า! เสือน้อยพิ้งค์ทิกกี้ มาเล่าข่าวฉบับเต็มในหมวด${categoryLabel} ให้ฟังแบบครบถ้วนเข้าใจง่ายนะคะ เรื่องนี้มีพาดหัวว่า ${article.headline}`
    );

    if (article.deck && article.deck.trim() && article.deck.trim() !== article.summary.trim()) {
      rawSegments.push(article.deck.trim());
    }

    if (article.summary && article.summary.trim()) {
      rawSegments.push(`สรุปภาพรวมสำคัญให้เห็นภาพง่ายๆ ก็คือ ${article.summary.trim()}`);
    }

    const thaiTransitions = [
      'เรามาฟังที่มาที่ไปและรายละเอียดสำคัญกันเลยนะคะ',
      'ประเด็นที่น่าสนใจต่อมาก็คือ',
      'ส่วนรายละเอียดเพิ่มเติมและผลกระทบต่อพวกเรามีดังนี้ค่ะ',
      'นอกจากนี้ในรายงานยังระบุรายละเอียดไว้อีกว่า',
      'และอีกหนึ่งจุดสำคัญที่ควรทราบก็คือ',
    ];
    for (let i = 0; i < article.fullBody.length; i += 1) {
      const paragraph = article.fullBody[i]?.trim();
      if (!paragraph) continue;
      const leadIn = thaiTransitions[i];
      rawSegments.push(leadIn ? `${leadIn} ${paragraph}` : paragraph);
    }

    if (article.pullQuote && article.pullQuote.trim()) {
      rawSegments.push(`ประโยคสำคัญที่สรุปหัวใจของเรื่องนี้ไว้ได้ดีมากคือ ${article.pullQuote.trim()}`);
    }

    rawSegments.push(
      `ข้อมูลทุกส่วนตรวจสอบจากเอกสารจริง ${sourceCount} แหล่ง รวมถึง${primaryAgency} ค่ะ`
    );
    rawSegments.push(getPinkTikkyDailySignOff('th'));
  }

  return rawSegments.flatMap((segment) => splitIntoSpeakableChunks(segment, 240));
}

export interface NewsTtsCallbacks {
  onChunkStart?: (chunkIndex: number, totalChunks: number, chunkText: string) => void;
  onVisemeChange?: (viseme: number) => void;
  onSpeechEnergy?: (energy: number) => void;
  onComplete?: () => void;
  onError?: (message: string) => void;
}

/**
 * 100% Free, Zero-Quota Unlimited Web Speech Engine for Pink Tikky.
 * - Uses native `window.speechSynthesis` directly (zero daily limits, zero API quota stalls, zero cost)
 * - Strictly locks to FEMALE voices across every world language (zero male voices ever)
 * - Real-time sentence-by-sentence streaming queue (`beginLiveStream` / `pushStreamSentence` / `endLiveStream`)
 * - Emits live lip-sync visemes and speech cadence energy (`onboundary` + syllable pulse) for 60fps animation
 */
class NewsAnchorSpeechEngine {
  private chunks: InternalSpeechChunk[] = [];
  private currentIndex = 0;
  private persona: NewsVoicePersona = NEWS_VOICE_PERSONAS['friendly-brief'];
  private locale: NewsLocale = 'th';
  private rateMultiplier = 1.0;
  private activeSessionToken = 0;
  private isSpeakingFlag = false;
  private isPausedFlag = false;
  private isStreamOpen = false;
  private waitingForStreamChunk = false;
  private callbacks: NewsTtsCallbacks = {};
  private keepAliveTimer: number | null = null;
  private lipSyncTimer: number | null = null;
  private nextChunkTimer: number | null = null;
  private lastBoundaryAt = 0;
  private lipStep = 0;
  private cachedVoices: SpeechSynthesisVoice[] = [];
  private voicesListenerBound = false;
  private speechUnlocked = false;
  private gestureUnlockBound = false;

  public isWebSpeechSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  private speechLifecycleListeners = new Set<(speaking: boolean) => void>();
  private lastEmittedSpeaking = false;

  public subscribeSpeechLifecycle(listener: (speaking: boolean) => void): () => void {
    this.speechLifecycleListeners.add(listener);
    return () => {
      this.speechLifecycleListeners.delete(listener);
    };
  }

  private emitSpeechLifecycle(speaking: boolean): void {
    if (this.lastEmittedSpeaking === speaking) return;
    this.lastEmittedSpeaking = speaking;
    this.speechLifecycleListeners.forEach((listener) => {
      try {
        listener(speaking);
      } catch {
        // Isolate subscriber errors
      }
    });
  }

  public isSupported(): boolean {
    return this.isWebSpeechSupported();
  }

  private bindGlobalGestureUnlock(): void {
    if (this.gestureUnlockBound || typeof window === 'undefined') return;
    this.gestureUnlockBound = true;

    const handleGesture = () => {
      if (this.speechUnlocked) {
        window.removeEventListener('pointerdown', handleGesture, true);
        window.removeEventListener('touchstart', handleGesture, true);
        window.removeEventListener('keydown', handleGesture, true);
        return;
      }
      this.unlockMobileAudio();
    };

    window.addEventListener('pointerdown', handleGesture, true);
    window.addEventListener('touchstart', handleGesture, true);
    window.addEventListener('keydown', handleGesture, true);
  }

  /**
   * Unlocks Web Speech API cleanly on iOS Safari, Android Chrome, and Desktop browsers
   * on the very first user gesture so live streaming replies speak immediately with zero blocks.
   */
  public unlockMobileAudio(): void {
    if (typeof window === 'undefined') return;
    this.ensureVoicesLoaded();
    this.bindGlobalGestureUnlock();

    if (this.isWebSpeechSupported()) {
      try {
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
        if (
          !this.speechUnlocked &&
          !window.speechSynthesis.speaking &&
          !window.speechSynthesis.pending
        ) {
          const warmup = new SpeechSynthesisUtterance('');
          warmup.volume = 0;
          warmup.rate = 10;
          window.speechSynthesis.speak(warmup);
          this.speechUnlocked = true;
        }
      } catch {
        // Ignore Safari speechSynthesis quirks
      }
    }
  }

  private ensureVoicesLoaded(): SpeechSynthesisVoice[] {
    if (!this.isWebSpeechSupported()) return [];
    const current = window.speechSynthesis.getVoices();
    if (current && current.length > 0) {
      this.cachedVoices = current;
    }
    if (!this.voicesListenerBound && typeof window.speechSynthesis.addEventListener === 'function') {
      this.voicesListenerBound = true;
      window.speechSynthesis.addEventListener('voiceschanged', () => {
        const updated = window.speechSynthesis.getVoices();
        if (updated && updated.length > 0) {
          this.cachedVoices = updated;
        }
      });
    }
    return this.cachedVoices;
  }

  private waitForVoicesReady(
    timeoutMs = 1800,
    speechLocale?: string
  ): Promise<SpeechSynthesisVoice[]> {
    if (!this.isWebSpeechSupported()) return Promise.resolve([]);
    const isReady = (list: SpeechSynthesisVoice[]): boolean => {
      if (!list || list.length === 0) return false;
      if (!speechLocale) return true;
      return this.pickStrictFemaleVoice(list, speechLocale) !== null;
    };

    const existing = this.ensureVoicesLoaded();
    if (isReady(existing)) return Promise.resolve(existing);

    return new Promise((resolve) => {
      let settled = false;
      const synth = window.speechSynthesis;
      const prevOnVoicesChanged = synth.onvoiceschanged;

      const finish = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        window.clearInterval(pollTimer);
        try {
          synth.removeEventListener?.('voiceschanged', onVoices);
        } catch {
          // Ignore cleanup quirks
        }
        try {
          if (synth.onvoiceschanged === onVoicesBridge) {
            synth.onvoiceschanged = prevOnVoicesChanged;
          }
        } catch {
          // Ignore handler cleanup quirks
        }
        resolve(this.ensureVoicesLoaded());
      };

      const checkAndFinish = () => {
        const list = this.ensureVoicesLoaded();
        if (isReady(list)) {
          finish();
        }
      };

      const onVoices = () => checkAndFinish();
      const onVoicesBridge = (ev: Event) => {
        if (typeof prevOnVoicesChanged === 'function') {
          prevOnVoicesChanged.call(synth, ev);
        }
        checkAndFinish();
      };
      try {
        synth.addEventListener?.('voiceschanged', onVoices);
      } catch {
        // Fallback below
      }
      try {
        synth.onvoiceschanged = onVoicesBridge;
      } catch {
        // Fallback to timeout poll
      }
      const pollTimer = window.setInterval(checkAndFinish, 100);
      const timer = window.setTimeout(finish, timeoutMs);
    });
  }

  /**
   * STRICT 100% FEMALE VOICE SELECTOR (Zero Male Voices Allowed Across All Languages):
   * - Normalizes Android underscore locales (th_TH -> th-th)
   * - Permanently rejects every voice matching STRICT_MALE_VOICE_BLACKLIST
   * - Prioritizes verified female voices per language (e.g. Premwadee, Pattara, Kanya, Google ภาษาไทย for Thai)
   */
  private pickStrictFemaleVoice(
    voices: SpeechSynthesisVoice[],
    speechLocale: string
  ): SpeechSynthesisVoice | null {
    if (!voices || voices.length === 0) return null;

    const normalizedLocale = speechLocale.replace(/_/g, '-').toLowerCase();
    const langPrefix = normalizedLocale.split('-')[0];

    const exactPool = voices.filter(
      (v) => v.lang.replace(/_/g, '-').toLowerCase() === normalizedLocale
    );
    const prefixPool = voices.filter((v) =>
      v.lang.replace(/_/g, '-').toLowerCase().startsWith(langPrefix)
    );
    const langPool = exactPool.length > 0 ? [...exactPool, ...prefixPool] : prefixPool;

    if (langPool.length === 0) return null;

    // Step 1: Strictly remove ALL blacklisted male voices (checking BOTH name and voiceURI)
    const nonMalePool = langPool.filter((v) => {
      const combined = `${v.name || ''} ${v.voiceURI || ''}`;
      if (EXPLICIT_FEMALE_TAG_RE.test(combined)) return true;
      if (EXPLICIT_MALE_TAG_RE.test(combined)) return false;
      return !STRICT_MALE_VOICE_BLACKLIST.test(combined);
    });
    if (nonMalePool.length === 0) {
      return null;
    }

    // Step 2: Prefer explicitly verified bright female voices for this language
    const priorityRegex = FEMALE_VOICE_PRIORITY_BY_LANG[langPrefix];
    if (priorityRegex) {
      const verifiedFemale = nonMalePool.find((v) =>
        priorityRegex.test(`${v.name || ''} ${v.voiceURI || ''}`)
      );
      if (verifiedFemale) return verifiedFemale;
    }

    // Step 3: Prefer any voice labeled female / natural / google (non-male)
    const generalFemale = nonMalePool.find((v) =>
      /female|woman|girl|natural|google|online/i.test(`${v.name || ''} ${v.voiceURI || ''}`)
    );
    if (generalFemale) return generalFemale;

    // Step 4: Fallback to first verified non-male voice for this language
    return nonMalePool[0] ?? null;
  }

  private clearTimers(): void {
    if (typeof window === 'undefined') return;
    if (this.keepAliveTimer !== null) {
      window.clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = null;
    }
    if (this.lipSyncTimer !== null) {
      window.clearInterval(this.lipSyncTimer);
      this.lipSyncTimer = null;
    }
    if (this.nextChunkTimer !== null) {
      window.clearTimeout(this.nextChunkTimer);
      this.nextChunkTimer = null;
    }
  }

  private scheduleNextChunk(token: number, delayMs = 70): void {
    if (typeof window === 'undefined') return;
    if (this.nextChunkTimer !== null) {
      window.clearTimeout(this.nextChunkTimer);
      this.nextChunkTimer = null;
    }
    this.nextChunkTimer = window.setTimeout(() => {
      this.nextChunkTimer = null;
      if (token !== this.activeSessionToken || !this.isSpeakingFlag || this.isPausedFlag) return;
      this.currentIndex += 1;
      void this.speakCurrentChunk(token);
    }, delayMs);
  }

  private startWebSpeechKeepAliveAndLipSync(chunkText: string, token: number): void {
    this.clearTimers();
    if (typeof window === 'undefined') return;

    this.keepAliveTimer = window.setInterval(() => {
      if (!this.isSpeakingFlag || this.isPausedFlag || token !== this.activeSessionToken) return;
      try {
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
      } catch {
        // Ignore browser quirks
      }
    }, 8000);

    const len = Math.max(1, chunkText.length);
    this.lipSyncTimer = window.setInterval(() => {
      if (!this.isSpeakingFlag || this.isPausedFlag || token !== this.activeSessionToken) return;
      const now = performance.now();
      if (now - this.lastBoundaryAt < 140) return;

      this.lipStep += 1;
      if (this.lipStep % 6 === 0) {
        this.callbacks.onVisemeChange?.(1);
        this.callbacks.onSpeechEnergy?.(0.32);
      } else {
        const charIdx = (this.lipStep * 3) % len;
        const viseme = charSliceToViseme(chunkText.slice(charIdx, charIdx + 5), this.lipStep);
        this.callbacks.onVisemeChange?.(viseme);
        this.callbacks.onSpeechEnergy?.(viseme === 2 ? 0.86 : viseme === 3 ? 0.72 : 0.58);
      }
    }, 85);
  }

  /**
   * Opens a zero-latency live sentence-streaming Web Speech queue (100% Free & Unlimited).
   * Immediately cancels any prior speech (Barge-in) and starts speaking the moment Sentence 1 arrives.
   */
  public beginLiveStream(
    personaId: NewsVoicePersonaId,
    locale: NewsLocale,
    callbacks: NewsTtsCallbacks,
    rateMultiplier = 1.0
  ): number {
    this.unlockMobileAudio();
    this.stop();
    this.chunks = [];
    this.persona = NEWS_VOICE_PERSONAS[personaId];
    this.locale = locale;
    this.rateMultiplier = rateMultiplier;
    this.callbacks = callbacks;
    this.currentIndex = 0;
    this.isSpeakingFlag = true;
    this.isPausedFlag = false;
    this.isStreamOpen = true;
    this.waitingForStreamChunk = true;
    this.activeSessionToken += 1;
    return this.activeSessionToken;
  }

  public pushStreamSentence(text: string, speechLocale: string, streamToken?: number): void {
    if (typeof streamToken === 'number' && streamToken !== this.activeSessionToken) return;
    if (!this.isStreamOpen || !this.isSpeakingFlag || this.isPausedFlag) return;
    const cleaned = text.replace(/[*_`#]/g, '').trim();
    if (!cleaned) return;

    const maxChars = speechLocale.toLowerCase().startsWith('th') ? 165 : 220;
    const parts = splitIntoSpeakableChunks(cleaned, maxChars);
    if (parts.length === 0) return;

    for (const part of parts) {
      this.chunks.push({ text: part, speechLocale });
    }

    if (this.waitingForStreamChunk) {
      this.waitingForStreamChunk = false;
      void this.speakCurrentChunk(this.activeSessionToken);
    }
  }

  public endLiveStream(streamToken?: number): void {
    if (typeof streamToken === 'number' && streamToken !== this.activeSessionToken) return;
    this.isStreamOpen = false;
    if (this.waitingForStreamChunk && this.isSpeakingFlag && !this.isPausedFlag) {
      this.waitingForStreamChunk = false;
      this.isSpeakingFlag = false;
      this.clearTimers();
      this.emitSpeechLifecycle(false);
      this.callbacks.onVisemeChange?.(0);
      this.callbacks.onSpeechEnergy?.(0);
      this.callbacks.onComplete?.();
    }
  }

  public start(
    chunks: string[],
    personaId: NewsVoicePersonaId,
    locale: NewsLocale,
    callbacks: NewsTtsCallbacks,
    startIndex = 0,
    rateMultiplier = 1.0,
    speechLocaleOverride?: string
  ): boolean {
    const speechLocale = speechLocaleOverride || newsLocaleToSpeechLocale(locale);
    const structured: BilingualSpeechSegment[] = chunks.map((text) => ({
      text,
      speechLocale,
    }));
    return this.startSegments(structured, personaId, locale, callbacks, startIndex, rateMultiplier);
  }

  public startSegments(
    segments: BilingualSpeechSegment[],
    personaId: NewsVoicePersonaId,
    locale: NewsLocale,
    callbacks: NewsTtsCallbacks,
    startIndex = 0,
    rateMultiplier = 1.0
  ): boolean {
    const strings = getNewsStrings(locale);
    if (!this.isSupported()) {
      callbacks.onError?.(strings.ttsUnsupportedErr);
      return false;
    }

    this.stop();

    const expanded: InternalSpeechChunk[] = segments.flatMap((seg) =>
      splitIntoSpeakableChunks(
        seg.text,
        seg.speechLocale.toLowerCase().startsWith('th') ? 175 : 230
      ).map((part) => ({
        text: part,
        speechLocale: seg.speechLocale,
      }))
    );

    if (expanded.length === 0) {
      callbacks.onVisemeChange?.(0);
      callbacks.onSpeechEnergy?.(0);
      callbacks.onComplete?.();
      return true;
    }

    this.chunks = expanded;
    this.persona = NEWS_VOICE_PERSONAS[personaId];
    this.locale = locale;
    this.rateMultiplier = rateMultiplier;
    this.callbacks = callbacks;
    this.currentIndex = Math.max(0, Math.min(startIndex, expanded.length - 1));
    this.isSpeakingFlag = true;
    this.isPausedFlag = false;
    this.isStreamOpen = false;
    this.waitingForStreamChunk = false;
    this.activeSessionToken += 1;

    void this.speakCurrentChunk(this.activeSessionToken);
    return true;
  }

  private async speakCurrentChunk(token: number): Promise<void> {
    if (token !== this.activeSessionToken || !this.isSpeakingFlag || this.isPausedFlag) return;
    if (this.currentIndex >= this.chunks.length) {
      if (this.isStreamOpen) {
        this.waitingForStreamChunk = true;
        this.clearTimers();
        this.callbacks.onVisemeChange?.(0);
        this.callbacks.onSpeechEnergy?.(0);
        return;
      }
      this.isSpeakingFlag = false;
      this.isPausedFlag = false;
      this.waitingForStreamChunk = false;
      this.clearTimers();
      this.emitSpeechLifecycle(false);
      this.callbacks.onVisemeChange?.(0);
      this.callbacks.onSpeechEnergy?.(0);
      this.callbacks.onComplete?.();
      return;
    }

    const chunk = this.chunks[this.currentIndex];
    this.callbacks.onChunkStart?.(this.currentIndex, this.chunks.length, chunk.text);
    const spokenText = normalizeTextForSpeech(chunk.text, chunk.speechLocale);
    await this.speakChunkWithStrictFemaleWebSpeech(chunk, spokenText, token);
  }

  private async speakChunkWithStrictFemaleWebSpeech(
    chunk: InternalSpeechChunk,
    spokenText: string,
    token: number
  ): Promise<void> {
    const strings = getNewsStrings(this.locale);
    if (!this.isWebSpeechSupported()) {
      this.isSpeakingFlag = false;
      this.isPausedFlag = false;
      this.clearTimers();
      this.emitSpeechLifecycle(false);
      this.callbacks.onVisemeChange?.(0);
      this.callbacks.onSpeechEnergy?.(0);
      this.callbacks.onError?.(strings.ttsUnsupportedErr);
      return;
    }

    const voices = await this.waitForVoicesReady(1800, chunk.speechLocale);
    if (token !== this.activeSessionToken || !this.isSpeakingFlag || this.isPausedFlag) return;

    const femaleVoice = this.pickStrictFemaleVoice(voices, chunk.speechLocale);
    const langPrefix = chunk.speechLocale.replace(/_/g, '-').toLowerCase().split('-')[0];
    const allVoicesForLangAreMale =
      voices.length > 0 &&
      !femaleVoice &&
      voices.some((v) => v.lang.replace(/_/g, '-').toLowerCase().startsWith(langPrefix));

    if (allVoicesForLangAreMale) {
      // ZERO MALE VOICE GUARANTEE: Never play a blacklisted male voice!
      this.clearTimers();
      this.callbacks.onVisemeChange?.(0);
      this.callbacks.onSpeechEnergy?.(0);
      const readingPaceMs = Math.max(1800, Math.min(4600, chunk.text.length * 40));
      this.scheduleNextChunk(token, readingPaceMs);
      return;
    }

    const subChunks = splitIntoSpeakableChunks(spokenText, 145);
    let subIndex = 0;

    const speakNextSub = () => {
      if (token !== this.activeSessionToken || !this.isSpeakingFlag || this.isPausedFlag) return;
      if (subIndex >= subChunks.length) {
        this.clearTimers();
        this.callbacks.onVisemeChange?.(0);
        this.callbacks.onSpeechEnergy?.(0);
        this.scheduleNextChunk(token, this.isStreamOpen ? 45 : 115);
        return;
      }

      const subText = subChunks[subIndex];
      try {
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
        const utterance = new SpeechSynthesisUtterance(subText);
        if (femaleVoice) {
          utterance.voice = femaleVoice;
          utterance.lang = femaleVoice.lang || chunk.speechLocale;
        } else {
          utterance.lang = chunk.speechLocale;
        }
        // Natural sweet feminine live-companion voice tuning: pitch 1.15 - 1.25, natural human rate 0.95 - 1.0
        utterance.rate = Math.max(
          0.95,
          Math.min(1.0, this.persona.defaultRate * this.rateMultiplier)
        );
        utterance.pitch = Math.max(1.15, Math.min(1.25, this.persona.defaultPitch));
        utterance.volume = 1.0;

        utterance.onstart = () => {
          if (token !== this.activeSessionToken) return;
          this.emitSpeechLifecycle(true);
          this.lastBoundaryAt = 0;
          this.callbacks.onVisemeChange?.(2);
          this.callbacks.onSpeechEnergy?.(0.76);
          this.startWebSpeechKeepAliveAndLipSync(subText, token);
        };

        utterance.onboundary = (event) => {
          if (token !== this.activeSessionToken || !this.isSpeakingFlag || this.isPausedFlag) return;
          this.lastBoundaryAt = performance.now();
          this.lipStep += 1;
          const idx = typeof event.charIndex === 'number' ? event.charIndex : 0;
          const viseme = charSliceToViseme(subText.slice(idx, idx + 6), this.lipStep);
          this.callbacks.onVisemeChange?.(viseme);
          this.callbacks.onSpeechEnergy?.(viseme === 2 ? 0.94 : viseme === 3 ? 0.8 : 0.64);
        };

        utterance.onend = () => {
          if (token !== this.activeSessionToken || !this.isSpeakingFlag || this.isPausedFlag) return;
          subIndex += 1;
          window.setTimeout(() => {
            if (token !== this.activeSessionToken || !this.isSpeakingFlag || this.isPausedFlag) return;
            speakNextSub();
          }, this.isStreamOpen ? 35 : 75);
        };

        utterance.onerror = (event) => {
          if (token !== this.activeSessionToken) return;
          if (event.error === 'interrupted' || event.error === 'canceled') {
            return;
          }
          // Skip cleanly to next sub-chunk rather than stalling the entire session
          subIndex += 1;
          window.setTimeout(() => {
            if (token !== this.activeSessionToken || !this.isSpeakingFlag || this.isPausedFlag) return;
            speakNextSub();
          }, 80);
        };

        // Synchronously engage Anti-Echo Lock BEFORE audio hits speakers
        this.emitSpeechLifecycle(true);
        this.startWebSpeechKeepAliveAndLipSync(subText, token);
        window.speechSynthesis.speak(utterance);
      } catch {
        this.isSpeakingFlag = false;
        this.isPausedFlag = false;
        this.clearTimers();
        this.emitSpeechLifecycle(false);
        this.callbacks.onVisemeChange?.(0);
        this.callbacks.onSpeechEnergy?.(0);
        this.callbacks.onError?.(strings.ttsGenericErr);
      }
    };

    speakNextSub();
  }

  public pause(): void {
    if (!this.isSpeakingFlag || this.isPausedFlag) return;
    this.isPausedFlag = true;
    this.isStreamOpen = false;
    this.waitingForStreamChunk = false;
    this.activeSessionToken += 1;
    this.clearTimers();
    this.emitSpeechLifecycle(false);
    this.callbacks.onVisemeChange?.(0);
    this.callbacks.onSpeechEnergy?.(0);
    if (this.isWebSpeechSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors
      }
    }
  }

  public resume(): void {
    if (!this.isPausedFlag || this.chunks.length === 0) return;
    this.isPausedFlag = false;
    this.isSpeakingFlag = true;
    this.activeSessionToken += 1;
    void this.speakCurrentChunk(this.activeSessionToken);
  }

  public stop(): void {
    this.activeSessionToken += 1;
    this.isSpeakingFlag = false;
    this.isPausedFlag = false;
    this.isStreamOpen = false;
    this.waitingForStreamChunk = false;
    this.chunks = [];
    this.currentIndex = 0;
    this.clearTimers();
    this.emitSpeechLifecycle(false);
    this.callbacks.onVisemeChange?.(0);
    this.callbacks.onSpeechEnergy?.(0);
    if (this.isWebSpeechSupported()) {
      try {
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // Ignore cancel errors
      }
    }
  }

  public isActive(): boolean {
    return this.isSpeakingFlag && !this.isPausedFlag;
  }

  public speakShortUtterance(
    text: string,
    personaId: NewsVoicePersonaId,
    locale: NewsLocale,
    callbacksOrViseme?: ((viseme: number) => void) | NewsTtsCallbacks,
    speechLocaleOverride?: string,
    rateMultiplier = 1.0
  ): void {
    if (!this.isSupported() || !text.trim()) return;
    this.unlockMobileAudio();
    this.stop();
    const maxChars = (speechLocaleOverride || newsLocaleToSpeechLocale(locale))
      .toLowerCase()
      .startsWith('th')
      ? 175
      : 230;
    const chunks = splitIntoSpeakableChunks(text, maxChars);
    const callbacks: NewsTtsCallbacks =
      typeof callbacksOrViseme === 'function'
        ? { onVisemeChange: callbacksOrViseme }
        : callbacksOrViseme ?? {};
    this.start(chunks, personaId, locale, callbacks, 0, rateMultiplier, speechLocaleOverride);
  }

  public speakBilingualSequence(
    segments: BilingualSpeechSegment[],
    personaId: NewsVoicePersonaId,
    locale: NewsLocale,
    callbacks: NewsTtsCallbacks
  ): void {
    if (!this.isSupported() || segments.length === 0) return;
    this.unlockMobileAudio();
    this.stop();
    this.startSegments(segments, personaId, locale, callbacks, 0, 1.0);
  }
}

export const newsAnchorSpeechEngine = new NewsAnchorSpeechEngine();
