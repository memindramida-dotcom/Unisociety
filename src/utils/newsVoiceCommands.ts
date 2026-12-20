import type { NewsArticle, NewsCategoryId } from '../types/news';
import type { EcosystemPillarId, PopSocialRouteId } from '../types/popsocial';

export type DetectedVoiceLang =
  | 'th'
  | 'en'
  | 'zh'
  | 'ja'
  | 'ko'
  | 'fr'
  | 'es'
  | 'de'
  | 'vi'
  | 'id'
  | 'ar'
  | 'hi'
  | 'ru'
  | 'pt'
  | 'it';

export const VOICE_LANG_TO_SPEECH_LOCALE: Record<DetectedVoiceLang, string> = {
  th: 'th-TH',
  en: 'en-US',
  zh: 'zh-CN',
  ja: 'ja-JP',
  ko: 'ko-KR',
  fr: 'fr-FR',
  es: 'es-ES',
  de: 'de-DE',
  vi: 'vi-VN',
  id: 'id-ID',
  ar: 'ar-SA',
  hi: 'hi-IN',
  ru: 'ru-RU',
  pt: 'pt-BR',
  it: 'it-IT',
};

/**
 * Automatically detects the user's spoken language from a voice/text transcript across world scripts.
 */
export function detectSpokenLanguage(rawTranscript: string): DetectedVoiceLang | null {
  const text = rawTranscript.trim();
  if (!text) return null;
  if (/[\u0E00-\u0E7F]/.test(text)) return 'th';
  if (/[\u3040-\u30FF]/.test(text)) return 'ja';
  if (/[\uAC00-\uD7AF\u1100-\u11FF]/.test(text)) return 'ko';
  if (/[\u4E00-\u9FFF]/.test(text)) return 'zh';
  if (/[\u0600-\u06FF]/.test(text)) return 'ar';
  if (/[\u0900-\u097F]/.test(text)) return 'hi';
  if (/[\u0400-\u04FF]/.test(text)) return 'ru';
  if (/[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(text)) {
    return 'vi';
  }
  if (/[a-zA-Z]{2,}/.test(text)) return 'en';
  return null;
}

export type HandsFreeIntentType =
  | 'SWITCH_LANGUAGE_TH'
  | 'SWITCH_LANGUAGE_EN'
  | 'SWITCH_LANGUAGE_ZH'
  | 'SWITCH_LANGUAGE_JA'
  | 'SWITCH_LANGUAGE_KO'
  | 'SWITCH_LANGUAGE_ANY'
  | 'ASK_TIME'
  | 'SET_SPEECH_RATE'
  | 'SET_VOICE_PERSONA'
  | 'RESET_POSITION'
  | 'NAV_HOME'
  | 'NAV_ROUTE'
  | 'NAV_PILLAR'
  | 'NAV_LEGAL'
  | 'NAV_BACK'
  | 'CLOSE_MODAL'
  | 'MUTE_SOUND'
  | 'UNMUTE_SOUND'
  | 'HIDE_TIKKY'
  | 'STANDBY_TIKKY'
  | 'SHOW_TIKKY'
  | 'WALK_DIRECTION'
  | 'TOGGLE_FREE_ROAM'
  | 'RESIZE_TIKKY'
  | 'TOGGLE_CONTINUOUS_ON'
  | 'TOGGLE_CONTINUOUS_OFF'
  | 'GUIDE_SCREEN'
  | 'SUMMON_STORY'
  | 'READ_CURRENT_STORY'
  | 'SCROLL_NEXT'
  | 'SCROLL_PREV'
  | 'OPEN_FIELD_VIDEO'
  | 'OPEN_EVIDENCE_SHEET'
  | 'TOGGLE_SIGN_ON'
  | 'TOGGLE_SIGN_OFF'
  | 'PAUSE_STOP'
  | 'GREET_OR_PLAYFUL'
  | 'CONVERSE_ASK';

export type PinkTikkyWalkDirection = 'left' | 'right' | 'up' | 'down' | 'away';
export type PinkTikkyResizeAction = 'bigger' | 'smaller' | 'reset';
export type PinkTikkySpeechSpeedAction = 'faster' | 'slower' | 'normal';

export type PinkTikkyPlayfulAction =
  | 'walk'
  | 'jump'
  | 'clap'
  | 'wave'
  | 'raise_hand'
  | 'run'
  | 'laugh'
  | 'pout'
  | 'cross_arms'
  | 'hands_on_hips'
  | 'blow_kiss'
  | 'mini_heart'
  | 'idle'
  | 'wave-laugh'
  | 'dance'
  | 'spin'
  | 'turn-back';

export interface HandsFreeIntentResult {
  intent: HandsFreeIntentType;
  targetRoute?: PopSocialRouteId;
  targetPillar?: EcosystemPillarId;
  targetLegalTab?: 'privacy' | 'terms';
  targetSpeechLocale?: string;
  categoryFilter?: NewsCategoryId;
  searchKeywords?: string[];
  questionForSheet?: string;
  playfulAction?: PinkTikkyPlayfulAction;
  walkDirection?: PinkTikkyWalkDirection;
  freeRoamEnabled?: boolean;
  resizeAction?: PinkTikkyResizeAction;
  speechSpeedAction?: PinkTikkySpeechSpeedAction;
  voicePersonaId?: 'formal-anchor' | 'friendly-brief' | 'executive-summary';
  rawTranscript: string;
}

const STOP_WORDS = new Set([
  'อ่าน',
  'อ่านข่าว',
  'เล่าข่าว',
  'ให้ฟัง',
  'ให้ฟังหน่อย',
  'หน่อย',
  'ครับ',
  'ค่ะ',
  'นะคะ',
  'นะ',
  'เรื่อง',
  'ข่าว',
  'ช่วย',
  'เปิด',
  'ดู',
  'read',
  'tell',
  'me',
  'about',
  'the',
  'news',
  'story',
  'article',
  'please',
  'this',
  'one',
  'pink',
  'tikky',
  'พิ้งค์',
  'ทิกกี้',
  'เสือน้อย',
]);

function extractTopicKeywords(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replace(/[?"'!.,()]/g, ' ')
    .replace(
      /(อ่านข่าว|เล่าข่าว|ให้ฟังหน่อย|ให้ฟัง|หน่อย|ครับ|ค่ะ|นะคะ|ช่วยอ่าน|ช่วยเล่า|พิ้งค์ ทิกกี้|พิ้งค์ทิกกี้|เสือน้อย)/gi,
      ' '
    );
  return cleaned
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

/**
 * Natural Multilingual Global Hands-Free Voice Navigator & Interactive AI Dialogue Classifier.
 * Covers the entire UniSociety & PopSocial ecosystem:
 * 1. Instant Multilingual Language Switching (TH / EN / ZH / JA / KO)
 * 2. Hide / Show Pink Tikky & Continuous Hands-Free Listening Mode
 * 3. Sound Mute / Unmute & Close Active Window / Modal
 * 4. Full App Navigation (Home, Hub, Feed, News, Pop Studio, Chat & Meeting, Profile)
 * 5. Guided Screen Tour & Element Pointing
 * 6. News Playback, Scrolling, Legal Evidence, Real Field Video, Sign Language
 * 7. Playful Greetings (7-day unique) & Intelligent AI Q&A
 */
export function classifyHandsFreeVoiceCommand(rawTranscript: string): HandsFreeIntentResult {
  const cleaned = rawTranscript.trim();
  const lower = cleaned.toLowerCase();

  // 0. Explicit Hands-Free Voice Language Switching (Highest Priority!)
  const wantsChinese =
    /(พูดภาษาจีน|พูดจีน|เปลี่ยนเป็นภาษาจีน|เปลี่ยนเป็นจีน|สลับเป็นภาษาจีน|ใช้ภาษาจีน|คุยภาษาจีน|ตอบเป็นภาษาจีน|speak chinese|switch to chinese|change to chinese|in chinese|说中文|讲中文|切换中文|用中文)/i.test(
      lower
    );
  if (wantsChinese) {
    return { intent: 'SWITCH_LANGUAGE_ZH', rawTranscript: cleaned };
  }

  const wantsJapanese =
    /(พูดภาษาญี่ปุ่น|พูดญี่ปุ่น|เปลี่ยนเป็นภาษาญี่ปุ่น|เปลี่ยนเป็นญี่ปุ่น|สลับเป็นภาษาญี่ปุ่น|ใช้ภาษาญี่ปุ่น|คุยภาษาญี่ปุ่น|ตอบเป็นภาษาญี่ปุ่น|speak japanese|switch to japanese|change to japanese|in japanese|日本語で話|日本語に切り替え|日本語で)/i.test(
      lower
    );
  if (wantsJapanese) {
    return { intent: 'SWITCH_LANGUAGE_JA', rawTranscript: cleaned };
  }

  const wantsKorean =
    /(พูดภาษาเกาหลี|พูดเกาหลี|เปลี่ยนเป็นภาษาเกาหลี|เปลี่ยนเป็นเกาหลี|สลับเป็นภาษาเกาหลี|ใช้ภาษาเกาหลี|คุยภาษาเกาหลี|ตอบเป็นภาษาเกาหลี|speak korean|switch to korean|change to korean|in korean|한국어로 말해|한국어로 바꿔|한국어로)/i.test(
      lower
    );
  if (wantsKorean) {
    return { intent: 'SWITCH_LANGUAGE_KO', rawTranscript: cleaned };
  }

  const wantsThai =
    /(ไม่พูดภาษาอังกฤษ|ไม่เอาภาษาอังกฤษ|ไม่ต้องพูดอังกฤษ|พูดภาษาไทย|พูดไทย|เปลี่ยนเป็นภาษาไทย|เปลี่ยนเป็นไทย|เปลี่ยนภาษาไทย|สลับเป็นภาษาไทย|สลับเป็นไทย|ใช้ภาษาไทย|คุยภาษาไทย|อ่านเป็นภาษาไทย|ตอบเป็นภาษาไทย|ภาษาไทยหน่อย|speak thai|switch to thai|change to thai|talk in thai|reply in thai|in thai please|thai language|no english)/i.test(
      lower
    );
  const wantsEnglish =
    /(ไม่พูดภาษาไทย|ไม่เอาภาษาไทย|ไม่ต้องพูดไทย|พูดภาษาอังกฤษ|พูดอังกฤษ|เปลี่ยนเป็นภาษาอังกฤษ|เปลี่ยนเป็นอังกฤษ|เปลี่ยนภาษาอังกฤษ|สลับเป็นภาษาอังกฤษ|สลับเป็นอังกฤษ|ใช้ภาษาอังกฤษ|คุยภาษาอังกฤษ|อ่านเป็นภาษาอังกฤษ|ตอบเป็นภาษาอังกฤษ|ภาษาอังกฤษหน่อย|speak english|switch to english|change to english|talk in english|reply in english|in english please|english language|no thai)/i.test(
      lower
    );

  if (wantsThai && (!wantsEnglish || /(ให้พูดไทย|พูดไทย|ภาษาไทย|speak thai|switch to thai)/i.test(lower))) {
    return { intent: 'SWITCH_LANGUAGE_TH', rawTranscript: cleaned };
  }
  if (wantsEnglish) {
    return { intent: 'SWITCH_LANGUAGE_EN', rawTranscript: cleaned };
  }

  // 0B. Additional Global Language Switching (French, Spanish, German, Vietnamese, Indonesian, Arabic, Hindi, Russian, Portuguese, Italian)
  const extraLangMatchers: Array<[RegExp, string]> = [
    [/(ภาษาฝรั่งเศส|พูดฝรั่งเศส|speak french|switch to french|parle français|en français)/i, 'fr-FR'],
    [/(ภาษาสเปน|พูดสเปน|speak spanish|switch to spanish|habla español|en español)/i, 'es-ES'],
    [/(ภาษาเยอรมัน|พูดเยอรมัน|speak german|switch to german|sprich deutsch|auf deutsch)/i, 'de-DE'],
    [/(ภาษาเวียดนาม|พูดเวียดนาม|speak vietnamese|switch to vietnamese|nói tiếng việt)/i, 'vi-VN'],
    [/(ภาษาอินโดนีเซีย|speak indonesian|bahasa indonesia)/i, 'id-ID'],
    [/(ภาษาอาหรับ|speak arabic|بالعربية|تحدث العربية)/i, 'ar-SA'],
    [/(ภาษาฮินดี|speak hindi|हिंदी में)/i, 'hi-IN'],
    [/(ภาษารัสเซีย|speak russian|по-русски)/i, 'ru-RU'],
    [/(ภาษาโปรตุเกส|speak portuguese|em português)/i, 'pt-BR'],
    [/(ภาษาอิตาลี|speak italian|in italiano)/i, 'it-IT'],
  ];
  for (const [pattern, targetSpeechLocale] of extraLangMatchers) {
    if (pattern.test(lower)) {
      return { intent: 'SWITCH_LANGUAGE_ANY', targetSpeechLocale, rawTranscript: cleaned };
    }
  }

  // 1A. Standby / Quiet Pause Mode ("พักแป๊บนะ" / "หยุดพูด" / "เงียบก่อน") — stays calmly on screen hiding control bars until woken by name!
  if (
    /(พักแป๊บนะ|พักแป๊บ|พักก่อนนะ|หยุดพูด|เงียบก่อน|เงียบแป๊บ|เงียบหน่อย|ขอเงียบ|ไม่ต้องพูดแล้ว|พอแล้วนะ|standby|stand by|take a break|be quiet|quiet please|stop talking|hush)/i.test(
      lower
    )
  ) {
    return { intent: 'STANDBY_TIKKY', rawTranscript: cleaned };
  }

  // 1B. Full Hide Pink Tikky (completely dismisses mascot until woken by name)
  if (
    /(ปิดระบบเสือน้อย|ปิดระบบน้องเสือ|ปิดระบบพิ้งค์ทิกกี้|ปิดระบบพิงค์ทิกกี้|ปิดระบบพิ้งค์|ปิดระบบพิงค์|ซ่อนเสือน้อย|ซ่อนน้องเสือ|ซ่อนพิ้งค์ทิกกี้|ซ่อนพิงค์ทิกกี้|ซ่อนพิ้งค์|ซ่อนพิงค์|ซ่อนตัวก่อน|ซ่อนตัว|ปิดน้องเสือ|ปิดเสือน้อย|ปิดพิ้งค์ทิกกี้|ปิดพิงค์ทิกกี้|ปิดพิ้งค์|ปิดพิงค์|ปิดผู้ช่วย|ปิดตัวช่วย|ไม่เรียกใช้|เก็บน้องเสือ|เก็บเสือน้อย|ไปนอนก่อน|พักหน้าจอก่อน|hide yourself|hide pink tikky|hide tiger|close pink tikky|turn off pink tikky|disable pink tikky|dismiss pink tikky|sleep mode|go to sleep|hide away|tuck away|go hide)/i.test(
      lower
    )
  ) {
    return { intent: 'HIDE_TIKKY', rawTranscript: cleaned };
  }
  if (
    /(เปิดระบบเสือน้อย|เปิดระบบน้องเสือ|เปิดระบบพิ้งค์ทิกกี้|เปิดระบบพิงค์ทิกกี้|เปิดระบบพิ้งค์|เปิดระบบพิงค์|เรียกเสือน้อย|เรียกน้องเสือ|เรียกพิ้งค์ทิกกี้|เรียกพิงค์ทิกกี้|เรียกพิ้งค์|เรียกพิงค์|เสือน้อยออกมา|น้องเสือออกมา|ออกมาหาหน่อย|ออกมาหน่อย|ออกมาได้แล้ว|เปิดเสือน้อย|เปิดน้องเสือ|เปิดพิ้งค์ทิกกี้|เปิดพิงค์ทิกกี้|เปิดพิ้งค์|เปิดพิงค์|กลับมาหน่อย|กลับมาได้แล้ว|ตื่นได้แล้ว|เสือน้อยตื่น|น้องเสือตื่น|come out|show pink tikky|show yourself|open pink tikky|turn on pink tikky|appear|wake up pink|wake up tiger|hey pink tikky|hi pink tikky)/i.test(
      lower
    ) ||
    /^(เสือน้อย|น้องเสือ|พิ้งค์ทิกกี้|พิ้งค์\s*ทิกกี้|พิงค์ทิกกี้|พิงค์\s*ทิกกี้|pink\s*tikky)[\s!.,?ค่ะครับนะคะค่า]*$/i.test(
      lower
    )
  ) {
    return { intent: 'SHOW_TIKKY', rawTranscript: cleaned };
  }

  // 1A. Live Local Time & Date Query (Instant natural response like AI Live Voice Chat)
  if (
    /(ตอนนี้กี่โมง|กี่โมงแล้ว|เวลาเท่าไหร่|เวลากี่โมง|วันนี้วันอะไร|วันนี้วันที่เท่าไหร่|what time is it|what's the time|tell me the time|current time|what day is today|what's today's date)/i.test(
      lower
    )
  ) {
    return { intent: 'ASK_TIME', rawTranscript: cleaned };
  }

  // 1B. Voice-Driven Settings: Speech Speed & Voice Persona
  if (/(พูดเร็วขึ้น|เร่งเสียง|เสียงเร็วขึ้น|speak faster|talk faster|faster voice|speed up)/i.test(lower)) {
    return { intent: 'SET_SPEECH_RATE', speechSpeedAction: 'faster', rawTranscript: cleaned };
  }
  if (/(พูดช้าลง|ช้าลงหน่อย|เสียงช้าลง|speak slower|talk slower|slower voice|slow down)/i.test(lower)) {
    return { intent: 'SET_SPEECH_RATE', speechSpeedAction: 'slower', rawTranscript: cleaned };
  }
  if (/(ความเร็วปกติ|พูดความเร็วปกติ|normal speed|reset speed)/i.test(lower)) {
    return { intent: 'SET_SPEECH_RATE', speechSpeedAction: 'normal', rawTranscript: cleaned };
  }
  if (/(เสียงทางการ|โทนทางการ|ผู้ประกาศทางการ|formal voice|formal anchor|news anchor tone)/i.test(lower)) {
    return { intent: 'SET_VOICE_PERSONA', voicePersonaId: 'formal-anchor', rawTranscript: cleaned };
  }
  if (/(เสียงเป็นกันเอง|เสียงน่ารัก|โทนสดใสเป็นกันเอง|friendly voice|cute tone)/i.test(lower)) {
    return { intent: 'SET_VOICE_PERSONA', voicePersonaId: 'friendly-brief', rawTranscript: cleaned };
  }
  if (/(เสียงกระชับ|โทนกระชับ|สรุปกระชับ|executive tone|brief voice|concise voice)/i.test(lower)) {
    return { intent: 'SET_VOICE_PERSONA', voicePersonaId: 'executive-summary', rawTranscript: cleaned };
  }
  if (/(กลับมุมเดิม|กลับที่เดิม|รีเซ็ตตำแหน่ง|reset position|go back to corner|default corner)/i.test(lower)) {
    return { intent: 'RESET_POSITION', rawTranscript: cleaned };
  }

  // 1C. Resize Pink Tikky (bigger / smaller / reset)
  if (
    /(ขยายตัวขึ้น|ขยายตัว|ตัวใหญ่ขึ้น|ขยายน้องเสือ|ขยายพิ้งค์|ขยายพิงค์|ตัวใหญ่หน่อย|ใหญ่ขึ้นหน่อย|zoom in|make bigger|bigger please|enlarge pink|grow bigger|scale up)/i.test(
      lower
    )
  ) {
    return { intent: 'RESIZE_TIKKY', resizeAction: 'bigger', rawTranscript: cleaned };
  }
  if (
    /(ย่อตัวลง|ย่อตัว|ตัวเล็กลง|ย่อน้องเสือ|ย่อพิ้งค์|ย่อพิงค์|ตัวเล็กหน่อย|เล็กลงหน่อย|ตัวจิ๋ว|zoom out|make smaller|smaller please|shrink pink|scale down|mini size)/i.test(
      lower
    )
  ) {
    return { intent: 'RESIZE_TIKKY', resizeAction: 'smaller', rawTranscript: cleaned };
  }
  if (/(ขนาดปกติ|ขนาดเดิม|รีเซ็ตขนาด|normal size|reset size|default size)/i.test(lower)) {
    return { intent: 'RESIZE_TIKKY', resizeAction: 'reset', rawTranscript: cleaned };
  }

  // 1D. Directional Human-Like Walking & Free-Roam Stroll
  if (/(หยุดเดิน|ไม่ต้องเดิน|อยู่เฉยๆ|อยู่กับที่|stop walking|stay still|stop roaming|stop strolling)/i.test(lower)) {
    return { intent: 'TOGGLE_FREE_ROAM', freeRoamEnabled: false, rawTranscript: cleaned };
  }
  if (/(เดินอิสระ|เดินไปเรื่อย|เดินเอง|free roam|roam freely)/i.test(lower)) {
    return { intent: 'TOGGLE_FREE_ROAM', freeRoamEnabled: true, rawTranscript: cleaned };
  }
  if (/(เดินหลบ|หลบหน่อย|หลบไปหน่อย|หลบไป|เดินไปที่อื่น|เดินไปมุมอื่น|อย่าบัง|บังจอ|บังหน้าจอ|move away|walk away|move out of the way|step aside|get out of the way)/i.test(lower)) {
    return { intent: 'WALK_DIRECTION', walkDirection: 'away', rawTranscript: cleaned };
  }
  if (/(เดินไปซ้าย|เดินซ้าย|เดินไปทางซ้าย|ไปทางซ้าย|ย้ายไปซ้าย|walk left|move left|go left)/i.test(lower)) {
    return { intent: 'WALK_DIRECTION', walkDirection: 'left', rawTranscript: cleaned };
  }
  if (/(เดินไปขวา|เดินขวา|เดินไปทางขวา|ไปทางขวา|ย้ายไปขวา|walk right|move right|go right)/i.test(lower)) {
    return { intent: 'WALK_DIRECTION', walkDirection: 'right', rawTranscript: cleaned };
  }
  if (/(เดินขึ้นบน|เดินไปข้างบน|เดินขึ้นข้างบน|ย้ายไปข้างบน|walk up|move up|go up)/i.test(lower)) {
    return { intent: 'WALK_DIRECTION', walkDirection: 'up', rawTranscript: cleaned };
  }
  if (/(เดินลงล่าง|เดินไปข้างล่าง|เดินลงข้างล่าง|ย้ายไปข้างล่าง|walk down|move down|go down)/i.test(lower)) {
    return { intent: 'WALK_DIRECTION', walkDirection: 'down', rawTranscript: cleaned };
  }

  // 2. Continuous Hands-Free Listening Toggle
  if (
    /(ปิดโหมดฟังต่อเนื่อง|หยุดฟังต่อเนื่อง|ปิดฟังต่อเนื่อง|ปิดแฮนด์ฟรี|stop continuous|disable continuous|turn off continuous|turn off hands free)/i.test(
      lower
    )
  ) {
    return { intent: 'TOGGLE_CONTINUOUS_OFF', rawTranscript: cleaned };
  }
  if (
    /(เปิดโหมดฟังต่อเนื่อง|โหมดฟังต่อเนื่อง|ฟังต่อเนื่อง|เปิดแฮนด์ฟรี|แฮนด์ฟรีต่อเนื่อง|continuous listening|enable continuous|turn on continuous|hands free mode|keep listening)/i.test(
      lower
    )
  ) {
    return { intent: 'TOGGLE_CONTINUOUS_ON', rawTranscript: cleaned };
  }

  // 3. Close Current Modal / Window / Pop-up
  if (
    /(ปิดหน้าต่างนี้|ปิดหน้าต่าง|ปิดป๊อปอัป|ปิดป๊อปอัพ|ปิดหน้านี้|ปิดกล่องนี้|close this window|close window|close modal|close popup|close dialog|dismiss modal)/i.test(
      lower
    )
  ) {
    return { intent: 'CLOSE_MODAL', rawTranscript: cleaned };
  }

  // 4. Mute / Unmute Audio
  if (
    /(ปิดเสียง|เงียบเสียง|ปิดลำโพง|mute sound|mute audio|turn off sound|sound off|mute volume|\bmute\b|静音|ミュート|음소거)/i.test(
      lower
    )
  ) {
    return { intent: 'MUTE_SOUND', rawTranscript: cleaned };
  }
  if (
    /(เปิดเสียง|เอาเสียงขึ้น|เปิดลำโพง|unmute|turn on sound|sound on|volume on|取消静音|ミュート解除)/i.test(lower)
  ) {
    return { intent: 'UNMUTE_SOUND', rawTranscript: cleaned };
  }

  // 5. Guided Page Tour / Pointing Out Important Elements
  if (
    /(แนะนำหน้านี้|พาดูหน้านี้|พาเที่ยวหน้านี้|ชี้จุดสำคัญ|หน้านี้มีอะไร|แนะนำการใช้งาน|guide me|show me around|tour this page|point out|walk me through)/i.test(
      lower
    )
  ) {
    return { intent: 'GUIDE_SCREEN', rawTranscript: cleaned };
  }

  // 6. Full App Navigation across UniSociety & PopSocial
  if (
    /(ย้อนกลับ|กลับหน้าก่อน|กลับไปหน้าก่อน|กลับไปก่อนหน้า|go back|back page|previous page)/i.test(
      lower
    )
  ) {
    return { intent: 'NAV_BACK', rawTranscript: cleaned };
  }

  const isNavVerb =
    /(ไปหน้า|ไปที่|ไปดู|เปิดหน้า|เปิดดู|เปิด|กลับ|พาไป|เข้าหน้า|เข้า|อยากดู|ขอดู|go to|open|navigate|take me|show me|back to|switch to|打开|去|開いて|이동|열어)/i.test(
      lower
    ) || lower.length <= 24;

  if (isNavVerb) {
    if (
      /(นโยบายความเป็นส่วนตัว|privacy policy|zero-pii|pdpa|gdpr)/i.test(lower)
    ) {
      return { intent: 'NAV_LEGAL', targetLegalTab: 'privacy', rawTranscript: cleaned };
    }
    if (
      /(ข้อกำหนดการให้บริการ|ข้อกำหนดและเงื่อนไข|กฎบัตรทางกฎหมาย|เอกสารทางกฎหมาย|terms of service|legal charter|trust charter|legal & trust)/i.test(
        lower
      )
    ) {
      return { intent: 'NAV_LEGAL', targetLegalTab: 'terms', rawTranscript: cleaned };
    }
    if (
      /(หน้าตลาด|ตลาดซื้อขาย|ซื้อขายสินค้า|modern trade|trade hub|marketplace)/i.test(lower)
    ) {
      return { intent: 'NAV_PILLAR', targetPillar: 'modern-trade', rawTranscript: cleaned };
    }
    if (
      /(หน้าขนส่ง|ขนส่ง|โลจิสติกส์|logistic hub|logistics|pilogis)/i.test(lower)
    ) {
      return { intent: 'NAV_PILLAR', targetPillar: 'logistics', rawTranscript: cleaned };
    }
    if (
      /(สินทรัพย์ดิจิทัล|กระเป๋าเงิน|กระเป๋าตังค์|pro & asset|pro assets|pi pro|digital assets|wallet)/i.test(
        lower
      )
    ) {
      return { intent: 'NAV_PILLAR', targetPillar: 'pro-assets', rawTranscript: cleaned };
    }
    if (/(หน้าข่าวคุณภาพ|ข่าวคุณภาพ|หน้าข่าว|ป๊อปโซเชียลนิวส์|popsocial news|quality news|news page|\bopen news\b|\bgo to news\b|打开新闻|新闻页|ニュース|뉴스)/i.test(lower)) {
      return { intent: 'NAV_ROUTE', targetRoute: 'news', rawTranscript: cleaned };
    }
    if (/(หน้าฟีด|ฟีดป๊อปโซเชียล|\bฟีด\b|social feed|news feed|feed page|\bopen feed\b|\bgo to feed\b|动态|フィード|피드)/i.test(lower)) {
      return { intent: 'NAV_ROUTE', targetRoute: 'feed', rawTranscript: cleaned };
    }
    if (/(pop studio|ป๊อปสตูดิโอ|ป๊อป สตูดิโอ|สตูดิโอ|studio|สร้างคลิป|スタジオ|스튜디오)/i.test(lower)) {
      return { intent: 'NAV_ROUTE', targetRoute: 'studio', rawTranscript: cleaned };
    }
    if (/(หน้าแชท|เปิดแชท|ห้องแชท|\bแชท\b|ประชุม|ห้องประชุม|open chat|go to chat|chat page|meeting room|聊天|チャット|채팅)/i.test(lower)) {
      return { intent: 'NAV_ROUTE', targetRoute: 'chat', rawTranscript: cleaned };
    }
    if (/(หน้าโปรไฟล์|โปรไฟล์|บัญชีของฉัน|ข้อมูลส่วนตัว|open profile|go to profile|my profile|\bprofile\b|个人资料|プロフィール|프로필)/i.test(lower)) {
      return { intent: 'NAV_ROUTE', targetRoute: 'profile', rawTranscript: cleaned };
    }
    if (/(หน้าฮับ|ป๊อปโซเชียลฮับ|popsocial hub|open hub|go to hub|\bhub\b)/i.test(lower)) {
      return { intent: 'NAV_ROUTE', targetRoute: 'hub', rawTranscript: cleaned };
    }
    if (/(หน้าหลัก|หน้าแรก|ยูนิโซไซตี้|unisociety|go home|home page|main home|back home|\bhome\b|首页|ホーム|홈)/i.test(lower)) {
      return { intent: 'NAV_HOME', rawTranscript: cleaned };
    }
  }

  // 7. Full 12-Expression Playful Animation & Greeting Commands (Thai + English)
  if (/(ส่งจูบ|จุ๊บหน่อย|จุ๊บๆ|ส่งจุ๊บ|blow a kiss|blow kiss|kiss me|mwah)/i.test(lower)) {
    return { intent: 'GREET_OR_PLAYFUL', playfulAction: 'blow_kiss', rawTranscript: cleaned };
  }
  if (/(มินิฮาร์ท|ทำหัวใจ|ส่งหัวใจ|หัวใจหน่อย|mini heart|finger heart|make a heart)/i.test(lower)) {
    return { intent: 'GREET_OR_PLAYFUL', playfulAction: 'mini_heart', rawTranscript: cleaned };
  }
  if (/(ปรบมือ|ตบมือ|เก่งมาก|เยี่ยมมาก|clap your hands|clap for me|\bclap\b|applaud|bravo)/i.test(lower)) {
    return { intent: 'GREET_OR_PLAYFUL', playfulAction: 'clap', rawTranscript: cleaned };
  }
  if (/(หัวเราะ|ขำหน่อย|ขำจัง|ฮ่าๆ|ฮ่าฮ่า|laugh for me|giggle|\blaugh\b|haha)/i.test(lower)) {
    return { intent: 'GREET_OR_PLAYFUL', playfulAction: 'laugh', rawTranscript: cleaned };
  }
  if (/(งอนแล้วนะ|งอนหน่อย|งอนจัง|ทำหน้างอน|งอน|pout for me|\bpout\b|sulk)/i.test(lower)) {
    return { intent: 'GREET_OR_PLAYFUL', playfulAction: 'pout', rawTranscript: cleaned };
  }
  if (/(กอดแขน|กอดอก|cross your arms|cross arms|fold arms)/i.test(lower)) {
    return { intent: 'GREET_OR_PLAYFUL', playfulAction: 'cross_arms', rawTranscript: cleaned };
  }
  if (/(เท้าสะเอว|แอ็คท่า|แอคท่า|โพสท่า|hands on hips|hand on hip|strike a pose)/i.test(lower)) {
    return { intent: 'GREET_OR_PLAYFUL', playfulAction: 'hands_on_hips', rawTranscript: cleaned };
  }
  if (/(กระโดดหน่อย|กระโดดให้ดู|กระโดดเลย|กระโดด|ดีใจจัง|ดีใจหน่อย|ดีใจ|jump for me|jump up|\bjump\b|happy jump)/i.test(lower)) {
    return { intent: 'GREET_OR_PLAYFUL', playfulAction: 'jump', rawTranscript: cleaned };
  }
  if (/(ยกแขน|ยกมือ|โบกมือ|ทักทาย|wave to me|wave hand|raise hand|raise your hand|\bwave\b)/i.test(lower)) {
    return { intent: 'GREET_OR_PLAYFUL', playfulAction: 'wave', rawTranscript: cleaned };
  }
  if (/(วิ่งเล่น|วิ่งหน่อย|วิ่งเลย|วิ่ง|run around|run for me|\brun\b)/i.test(lower)) {
    return { intent: 'GREET_OR_PLAYFUL', playfulAction: 'run', rawTranscript: cleaned };
  }
  if (/(เดินเล่น|เดินหน่อย|เดินโชว์|เดินเลย|เดิน|walk for me|walk around|\bwalk\b)/i.test(lower)) {
    return { intent: 'GREET_OR_PLAYFUL', playfulAction: 'walk', rawTranscript: cleaned };
  }
  if (/(เต้นหน่อย|เต้นให้ดู|โชว์เต้น|เต้นเลย|เต้น|dance for me|do a dance|\bdance\b)/i.test(lower)) {
    return { intent: 'GREET_OR_PLAYFUL', playfulAction: 'dance', rawTranscript: cleaned };
  }
  if (/(หมุนตัวหน่อย|หมุนตัวให้ดู|หมุนตัว|หมุนรอบตัว|spin around|do a spin|twirl|\bspin\b)/i.test(lower)) {
    return { intent: 'GREET_OR_PLAYFUL', playfulAction: 'spin', rawTranscript: cleaned };
  }
  if (/(หันหลังหน่อย|หันหลังให้ดู|หันหลัง|ดูด้านหลัง|โชว์ด้านหลัง|ขอดูด้านหลัง|ดูหาง|โชว์หาง|หันก้น|ดูก้น|turn around|show your back|show your tail|back view)/i.test(lower)) {
    return { intent: 'GREET_OR_PLAYFUL', playfulAction: 'turn-back', rawTranscript: cleaned };
  }
  if (
    /^(สวัสดี|หวัดดี|ดีจ้า|ฮัลโหล|เฮลโล|คิดถึง|hello|hi|hey|good morning|good afternoon|good evening)[\s!.,?ค่ะครับนะคะค่า]*$/i.test(
      lower
    ) ||
    (/^(สวัสดี|หวัดดี|ฮัลโหล|hello|hi|hey)\s+(พิ้งค์|พิงค์|ทิกกี้|น้อง|เสือน้อย|pink\s*tikky)/i.test(
      lower
    ) &&
      lower.length <= 40)
  ) {
    return {
      intent: 'GREET_OR_PLAYFUL',
      playfulAction: 'wave',
      rawTranscript: cleaned,
    };
  }
  if (/(ยิ้มหน่อย|น่ารักจัง|smile for me)/i.test(lower)) {
    return {
      intent: 'GREET_OR_PLAYFUL',
      playfulAction: 'wave',
      rawTranscript: cleaned,
    };
  }
  if (/(ย้ายมุม|move corner)/i.test(lower)) {
    return {
      intent: 'GREET_OR_PLAYFUL',
      playfulAction: 'run',
      rawTranscript: cleaned,
    };
  }

  // 8. Open In-App Evidence / Legal / Ministry Reference Sheet
  if (
    /(เปิดเอกสาร|ดูเอกสาร|ดูหลักฐาน|เปิดหลักฐาน|แหล่งอ้างอิง|แหล่งที่มา|ดูข้อกฎหมาย|ดูกฎหมาย|show legal|open legal|show docs|open docs|show sources|open evidence|official notice|legal docs)/i.test(
      lower
    )
  ) {
    return {
      intent: 'OPEN_EVIDENCE_SHEET',
      questionForSheet: cleaned,
      rawTranscript: cleaned,
    };
  }

  // 9. Open Real Field News Video Clip (News context only; short social clips/PopClips are handled by dynamic social navigator)
  if (
    /(คลิปข่าวจริง|วิดีโอข่าวจริง|เหตุการณ์จริง|วิดีโอจริง|real clip|real video|field video|news clip|footage)/i.test(
      lower
    )
  ) {
    return {
      intent: 'OPEN_FIELD_VIDEO',
      rawTranscript: cleaned,
    };
  }

  // 10. Sign Language Toggle
  if (/(ปิดภาษามือ|หยุดภาษามือ|turn off sign|disable sign|stop sign|hide sign|sign off)/i.test(lower)) {
    return { intent: 'TOGGLE_SIGN_OFF', rawTranscript: cleaned };
  }
  if (/(เปิดภาษามือ|ภาษามือ|sign language|turn on sign|enable sign|show sign|sign on)/i.test(lower)) {
    return { intent: 'TOGGLE_SIGN_ON', rawTranscript: cleaned };
  }

  // 11. Pause / Stop
  if (
    /^(หยุด|พอแล้ว|พักก่อน|เงียบ|stop|pause|quiet|hold on)/i.test(lower) ||
    /(หยุดอ่าน|หยุดเล่า|หยุดพูด|พอแค่นี้|stop reading|pause news|stop talking)/i.test(lower)
  ) {
    return { intent: 'PAUSE_STOP', rawTranscript: cleaned };
  }

  // 12. Scroll Down / Next Story
  if (
    /(เลื่อนฟีดลง|เลื่อนฟีด|เลื่อนลง|เลื่อนหน้าจอลง|ข่าวต่อไป|ข่าวถัดไป|เรื่องต่อไป|เรื่องถัดไป|อ่านข่าวถัดไป|next story|next news|next article|scroll feed|scroll down|page down|\bnext\b)/i.test(
      lower
    )
  ) {
    return { intent: 'SCROLL_NEXT', rawTranscript: cleaned };
  }

  // 13. Scroll Up / Previous Story
  if (
    /(เลื่อนฟีดขึ้น|เลื่อนขึ้น|เลื่อนหน้าจอขึ้น|ขึ้นด้านบน|ข่าวก่อนหน้า|เรื่องก่อนหน้า|previous story|previous news|scroll up|page up|\bprevious\b)/i.test(
      lower
    )
  ) {
    return { intent: 'SCROLL_PREV', rawTranscript: cleaned };
  }

  // 14. "Read THIS story"
  if (
    /(อ่านข่าวนี้|เล่าข่าวนี้|อ่านเรื่องนี้|เล่าเรื่องนี้|อ่านฉบับเต็ม|เล่าให้จบ|read this|read this story|read this news|read this article|read the full story)/i.test(
      lower
    )
  ) {
    return {
      intent: 'READ_CURRENT_STORY',
      rawTranscript: cleaned,
    };
  }

  // 15. Explicit "Read / Tell / Play a News Story" command
  const isExplicitReadNewsCommand =
    /(อ่านข่าว|เล่าข่าว|เปิดข่าว|ฟังข่าว|ฉบับประจำวัน|read the news|read news|read me|play the news|daily edition|tell me the news|tell me the story)/i.test(
      lower
    ) &&
    !/(ทำไม|อย่างไร|ยังไง|คืออะไร|หมายความว่า|คิดเห็น|ช่วยอธิบาย|why|how does|what does|explain|opinion|advice)/i.test(
      lower
    );

  if (isExplicitReadNewsCommand) {
    let categoryFilter: NewsCategoryId | undefined;
    if (/(เศรษฐกิจ|การเงิน|หนี้|ธุรกิจ|เกษตร|ดอกเบี้ย|แบงก์ชาติ|economy|finance|debt|business|farm|bank)/i.test(lower)) {
      categoryFilter = 'economy';
    } else if (/(เทคโนโลยี|นวัตกรรม|ชิป|เซมิคอนดักเตอร์|tech|technology|chip|semiconductor|innovation)/i.test(lower)) {
      categoryFilter = 'technology';
    } else if (/(สังคม|คุณภาพชีวิต|ผังเมือง|รถไฟฟ้า|สิ่งแวดล้อม|ทางเดิน|society|living|urban|transit|walkway|health|park)/i.test(lower)) {
      categoryFilter = 'society';
    } else if (/(พาดหัว|ข่าวเด่น|สำคัญ|พลังงาน|ไฟฟ้า|สมาร์ทกริด|headline|top|energy|smart grid|power)/i.test(lower)) {
      categoryFilter = 'top-headlines';
    }

    const searchKeywords = extractTopicKeywords(cleaned);

    return {
      intent: 'SUMMON_STORY',
      categoryFilter,
      searchKeywords: searchKeywords.length > 0 ? searchKeywords : undefined,
      rawTranscript: cleaned,
    };
  }

  // 16. Intelligent Interactive AI Dialogue & General Knowledge Q&A
  return {
    intent: 'CONVERSE_ASK',
    rawTranscript: cleaned,
  };
}

export function selectArticlesForVoiceIntent(
  allArticles: NewsArticle[],
  categoryFilter?: NewsCategoryId,
  searchKeywords?: string[]
): NewsArticle[] {
  if (searchKeywords && searchKeywords.length > 0) {
    const scored = allArticles
      .map((article) => {
        const haystack = `${article.headline} ${article.deck} ${article.summary}`.toLowerCase();
        const hits = searchKeywords.reduce((acc, kw) => (haystack.includes(kw) ? acc + 1 : acc), 0);
        return { article, hits };
      })
      .filter((item) => item.hits > 0)
      .sort((a, b) => b.hits - a.hits);

    if (scored.length > 0) {
      const topIds = new Set(scored.map((s) => s.article.id));
      const rest = allArticles.filter((a) => !topIds.has(a.id));
      return [...scored.map((s) => s.article), ...rest];
    }
  }

  if (categoryFilter) {
    const filtered = allArticles.filter((a) => a.category === categoryFilter);
    if (filtered.length > 0) return filtered;
  }

  const daily = allArticles.filter((a) => a.isDailyEdition).slice(0, 8);
  return daily.length > 0 ? daily : allArticles;
}

/**
 * Detects whether a spoken phrase is intentionally summoning/waking Pink Tikky
 * while she is in Standby or hidden mode.
 * Recognizes BOTH Thai spellings ("พิงค์ ทิกกี้" and "พิ้งค์ ทิกกี้"), "น้องเสือ", "ตื่นได้แล้ว", and English equivalents.
 */
export function isPinkTikkyWakePhrase(rawTranscript: string): boolean {
  const lower = rawTranscript.trim().toLowerCase();
  if (!lower) return false;
  // Never treat a hide or standby command as a wake command
  if (
    /(ปิดระบบเสือน้อย|ปิดระบบน้องเสือ|ปิดระบบพิ้งค์|ปิดระบบพิงค์|ซ่อนเสือน้อย|ซ่อนน้องเสือ|ซ่อนพิ้งค์|ซ่อนพิงค์|ปิดเสือน้อย|ปิดน้องเสือ|พักแป๊บ|หยุดพูด|เงียบก่อน|hide pink tikky|turn off pink tikky|close pink tikky|standby)/i.test(
      lower
    )
  ) {
    return false;
  }
  return /(เสือน้อย|น้องเสือ|พิ้งค์ทิกกี้|พิ้งค์\s*ทิกกี้|พิงค์ทิกกี้|พิงค์\s*ทิกกี้|เรียกพิ้งค์|เรียกพิงค์|เปิดระบบเสือน้อย|เปิดระบบน้องเสือ|เปิดระบบพิ้งค์|เปิดระบบพิงค์|ออกมาหาหน่อย|ออกมาหน่อย|ออกมาได้แล้ว|กลับมาหน่อย|ตื่นได้แล้ว|ตื่นเถอะ|ตื่นเร็ว|pink\s*tikky|wake up|come out|show pink tikky|open pink tikky|turn on pink tikky|hey tiger|hello pink|hey pink)/i.test(
    lower
  );
}
