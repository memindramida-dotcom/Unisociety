/**
 * PinkTikkyCompanionLifecycle.ts
 * 3-Stage Voice-First Onboarding & Mandatory Explicit Legal Consent,
 * Timezone-Aware Daily Greeting, Voice GPS Co-Pilot Deep Link Parser,
 * and Healthy Sleep Curfew (22:00–06:00) with Emergency / Night-Shift Override.
 *
 * Strictly Local-First / Zero-PII. Always uses "Pink Tikky" in English.
 * Copyright © 2026 Ms. Ramida Moonchai — All Rights Reserved.
 */

import type { EcosystemPillarId } from '../types/popsocial';

export const ONBOARDING_STORAGE_KEY = 'unisociety_pink_tikky_onboarded';
export const LEGAL_ACCEPTED_STORAGE_KEY = 'unisociety_legal_accepted';
export const JUST_ACCEPTED_STORAGE_KEY = 'unisociety_just_accepted';
export const NIGHT_OVERRIDE_SESSION_KEY = 'unisociety_pink_tikky_night_override_v1';
export const GREETING_SHOWN_SESSION_KEY = 'unisociety_pink_tikky_greeting_shown_v1';
export const CURFEW_NOTIFIED_SESSION_KEY = 'unisociety_pink_tikky_curfew_notified_v1';

export const NIGHT_OVERRIDE_EVENT = 'unisociety-pink-tikky-night-override-changed';
export const OPEN_GPS_COPILOT_EVENT = 'unisociety-pink-tikky-open-gps-copilot';
export const LEGAL_GATE_TRIGGERED_EVENT = 'unisociety-pink-tikky-legal-gate-triggered';

export const SLEEP_CURFEW_START_HOUR = 22;
export const SLEEP_CURFEW_END_HOUR = 6;

export interface LegalSummaryPoint {
  id: string;
  icon: string;
  title: string;
  detail: string;
}

export interface HomePillarTourStep {
  id: EcosystemPillarId;
  stepNumber: number;
  icon: string;
  title: string;
  subtitle: string;
  summary: string;
}

export type TimeOfDayPeriod = 'morning' | 'midday' | 'afternoon' | 'evening' | 'night';

export interface TimezoneGreetingInfo {
  locale: string;
  timeZone: string;
  localHour: number;
  weekdayName: string;
  dateLabel: string;
  timeLabel: string;
  period: TimeOfDayPeriod;
  periodLabel: string;
  greetingText: string;
}

export interface VoiceGpsCommandResult {
  matched: boolean;
  destination: string;
  googleMapsUrl: string;
  spokenConfirmation: string;
  cardSummary: string;
}

export type SleepCurfewMode = 'awake' | 'sleep_mode' | 'night_override';

export interface SleepCurfewStatus {
  isCurfewWindow: boolean;
  mode: SleepCurfewMode;
  localHour: number;
  localTimeLabel: string;
  timeZone: string;
  curfewMessage: string;
}

// Safe storage guard with in-memory fallback Map
const memoryFallback = new Map<string, string>();

function safeLocalGet(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const value = window.localStorage.getItem(key);
      if (value !== null) {
        memoryFallback.set(key, value);
        return value;
      }
    }
  } catch {
    // Fall back silently
  }
  return memoryFallback.get(key) ?? null;
}

function safeLocalSet(key: string, value: string): void {
  memoryFallback.set(key, value);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Keep in memoryFallback if storage is full or blocked
  }
}

function safeLocalRemove(key: string): void {
  memoryFallback.delete(key);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage removal errors safely
  }
}

function safeSessionGet(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage.getItem(key);
    }
  } catch {
    // Ignore sessionStorage restrictions
  }
  return memoryFallback.get(`session:${key}`) ?? null;
}

function safeSessionSet(key: string, value: string): void {
  memoryFallback.set(`session:${key}`, value);
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(key, value);
    }
  } catch {
    // Ignore sessionStorage restrictions
  }
}

/**
 * Stage 1 (Not Yet Accepted) — Voice Onboarding & Legal Summary Script
 */
export const STAGE1_CONSENT_WELCOME_SPEECH =
  "สวัสดีค่ะ Pink Tikky ยินดีต้อนรับสู่ UniSociety ค่ะ เพื่อความปลอดภัยและคุ้มครองสิทธิ์ของคุณ ขอแจ้งสั้นๆ ว่า UniSociety ไม่เก็บข้อมูลส่วนบุคคลดิบ และ Pink Tikky เป็นเพียงผู้ช่วยแนะนำ ไม่สามารถโอนเงินแทนคุณได้นะคะ เพื่อให้เริ่มใช้งานได้อย่างสมบูรณ์ รบกวนกดเข้าไปอ่านกฎบัตรทางกฎหมาย นโยบายความเป็นส่วนตัว และข้อกำหนดการให้บริการฉบับเต็มด้านล่าง แล้วกดติ๊กยอมรับให้เรียบร้อยนะคะ หรือจะพูดว่า 'พาไปอ่าน' เพื่อให้ Pink Tikky พาไปได้เลยค่ะ";

/**
 * Stage 1 (Gatekeeping Warning) — Spoken when user attempts to open a main pillar before accepting
 */
export const STAGE1_LEGAL_GATEKEEPING_SPEECH =
  'ขออภัยนะคะ เพื่อความปลอดภัยตามกฎหมาย รบกวนกดอ่านและติ๊กยอมรับข้อกำหนดด้านล่างให้เรียบร้อยก่อนเริ่มใช้งานนะคะ ให้ Pink Tikky พาไปตอนนี้เลยไหมคะ';

/**
 * Stage 2 (Post-Consent Immediate Greeting) — Spoken immediately upon returning to Home after accepting
 */
export const STAGE2_POST_CONSENT_SPEECH =
  'ขอบคุณที่กดยอมรับข้อกำหนดเรียบร้อยแล้วนะคะ ยินดีต้อนรับเข้าสู่พื้นที่สีขาว UniSociety อย่างเป็นทางการค่ะ ตอนนี้มีอะไรให้ Pink Tikky รับใช้ต่อไหมคะ ให้ Pink Tikky พาไปดูหน้าไหนบ้าง หรืออยากให้แนะนำเมนูไหนเพิ่มเติมบอกได้เลยนะคะ';

export const FIRST_TIME_WELCOME_MESSAGE = STAGE1_CONSENT_WELCOME_SPEECH;

export const LEGAL_SUMMARY_POINTS: ReadonlyArray<LegalSummaryPoint> = [
  {
    id: 'zero_pii',
    icon: '🔒',
    title: 'ไม่เก็บข้อมูลดิบส่วนบุคคล (Zero-PII)',
    detail:
      'Pink Tikky ทำงานแบบ Local-First และไม่เก็บข้อมูลส่วนบุคคลอ่อนไหว เช่น เลขบัตรประชาชน รหัสผ่าน หรือเลขบัญชีของคุณค่ะ',
  },
  {
    id: 'advisory_only',
    icon: '🤝',
    title: 'Pink Tikky เป็นเลขาแนะนำเท่านั้น ไม่โอนเงินแทน',
    detail:
      'ช่วยสรุปข้อมูล คำนวณ และนำทางอย่างแม่นยำ แต่จะไม่ทำธุรกรรมทางการเงินหรือโอนเงินแทนผู้ใช้โดยพลการค่ะ',
  },
  {
    id: 'white_space',
    icon: '🕊️',
    title: 'ใช้พื้นที่สีขาวอย่างสุภาพและปลอดภัย',
    detail:
      'ร่วมกันดูแลพื้นที่สร้างสรรค์ ปกป้องเด็ก ผู้สูงอายุ ผู้พิการ และสัตว์ รวมถึงเคารพทรัพย์สินทางปัญญาของทุกคนค่ะ',
  },
];

export const HOME_FOUR_PILLARS_TOUR: ReadonlyArray<HomePillarTourStep> = [
  {
    id: 'popsocial',
    stepNumber: 1,
    icon: '🌸',
    title: 'PopSocial',
    subtitle: 'พื้นที่สังคมคุณภาพ & คอมมูนิตี้สีขาว',
    summary:
      'ฟีดข่าวสารคุณภาพ สตอรี่ คลิปสั้น PopClips เพจ & คอมมูนิตี้ ห้องแชท/ประชุม PopChat & PopMeet และไลฟ์สดสร้างสรรค์ค่ะ',
  },
  {
    id: 'modern-trade',
    stepNumber: 2,
    icon: '🛍️',
    title: 'Pi Modern Trade Hub',
    subtitle: 'ศูนย์กลางการค้ายุคใหม่โปร่งใส',
    summary:
      'ช้อปปิ้งและเชื่อมต่อร้านค้าครีเอเตอร์-ผู้ประกอบการอย่างเป็นธรรม ตรวจสอบได้ และปลอดภัยสำหรับทุกวัยค่ะ',
  },
  {
    id: 'logistics',
    stepNumber: 3,
    icon: '🚚',
    title: 'PiLogis Hub',
    subtitle: 'เครือข่ายขนส่งและโลจิสติกส์อัจฉริยะ',
    summary:
      'ติดตามพัสดุ จัดการการจัดส่ง และเชื่อมโยงบริการขนส่งอย่างรวดเร็ว โปร่งใส และเป็นมิตรกับชุมชนค่ะ',
  },
  {
    id: 'pro-assets',
    stepNumber: 4,
    icon: '💎',
    title: 'Pi Pro & Asset Services',
    subtitle: 'บริการมืออาชีพและจัดการสินทรัพย์อย่างปลอดภัย',
    summary:
      'ศูนย์รวมเครื่องมือสำหรับผู้เชี่ยวชาญ บริการตรวจสอบสิทธิ์ และข้อมูลการจัดการสินทรัพย์อย่างมีมาตรฐานค่ะ',
  },
];

/**
 * Mandatory Explicit Legal Consent State Helpers
 */
export function isLegalConsentAccepted(): boolean {
  return safeLocalGet(LEGAL_ACCEPTED_STORAGE_KEY) === 'true';
}

export function markLegalConsentAccepted(): void {
  safeLocalSet(LEGAL_ACCEPTED_STORAGE_KEY, 'true');
  safeLocalSet(JUST_ACCEPTED_STORAGE_KEY, 'true');
  safeLocalSet(ONBOARDING_STORAGE_KEY, 'true');
}

export function clearLegalConsentAccepted(): void {
  safeLocalSet(LEGAL_ACCEPTED_STORAGE_KEY, 'false');
  safeLocalRemove(JUST_ACCEPTED_STORAGE_KEY);
}

export function isJustAcceptedPending(): boolean {
  return safeLocalGet(JUST_ACCEPTED_STORAGE_KEY) === 'true';
}

export function clearJustAcceptedFlag(): void {
  safeLocalRemove(JUST_ACCEPTED_STORAGE_KEY);
}

export function isPinkTikkyOnboarded(): boolean {
  return safeLocalGet(ONBOARDING_STORAGE_KEY) === 'true' || isLegalConsentAccepted();
}

export function markPinkTikkyOnboarded(): void {
  safeLocalSet(ONBOARDING_STORAGE_KEY, 'true');
}

export function hasShownDailyGreetingThisSession(): boolean {
  return safeSessionGet(GREETING_SHOWN_SESSION_KEY) === 'true';
}

export function markDailyGreetingShownThisSession(): void {
  safeSessionSet(GREETING_SHOWN_SESSION_KEY, 'true');
}

export function hasShownSleepCurfewThisSession(): boolean {
  return safeSessionGet(CURFEW_NOTIFIED_SESSION_KEY) === 'true';
}

export function markSleepCurfewShownThisSession(): void {
  safeSessionSet(CURFEW_NOTIFIED_SESSION_KEY, 'true');
}

export function isNightShiftOverrideActive(): boolean {
  return safeSessionGet(NIGHT_OVERRIDE_SESSION_KEY) === 'true';
}

export function activateNightShiftOverride(): void {
  safeSessionSet(NIGHT_OVERRIDE_SESSION_KEY, 'true');
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(NIGHT_OVERRIDE_EVENT, { detail: { active: true } }));
  }
}

export function clearNightShiftOverride(): void {
  safeSessionSet(NIGHT_OVERRIDE_SESSION_KEY, 'false');
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(NIGHT_OVERRIDE_EVENT, { detail: { active: false } }));
  }
}

export function dispatchLegalGateWarning(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(LEGAL_GATE_TRIGGERED_EVENT));
}

/**
 * Detects spoken consent navigation commands such as "พาไปอ่าน", "ได้เลย", "โอเค"
 */
export function isGoToLegalVoiceCommand(rawText: string): boolean {
  const normalized = (rawText || '').toLowerCase().replace(/\s+/g, '');
  if (!normalized) return false;
  const triggers = [
    'พาไปอ่าน',
    'ไปอ่าน',
    'อ่านข้อกำหนด',
    'อ่านกฎบัตร',
    'ได้เลย',
    'โอเค',
    'ok',
    'okay',
    'ตกลง',
    'ไปเลย',
    'เอาเลย',
    'พาไป',
    'yes',
  ];
  return triggers.some((phrase) => normalized.includes(phrase));
}

export function getUserDeviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Bangkok';
  } catch {
    return 'Asia/Bangkok';
  }
}

export function getLocalHourInTimeZone(date: Date, timeZone: string): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      hourCycle: 'h23',
      timeZone,
    }).formatToParts(date);
    const hourPart = parts.find((p) => p.type === 'hour')?.value;
    const parsed = hourPart ? Number.parseInt(hourPart, 10) : date.getHours();
    return Number.isFinite(parsed) ? parsed % 24 : date.getHours();
  } catch {
    return date.getHours();
  }
}

/**
 * Stage 3 (Returning Users):
 * Builds a timezone-aware daily greeting directly from the user's real device clock
 * via Intl.DateTimeFormat, strictly using "Pink Tikky" in English.
 */
export function buildTimezoneAwareGreeting(
  langCode: string = 'th',
  now: Date = new Date()
): TimezoneGreetingInfo {
  const timeZone = getUserDeviceTimeZone();
  const isEnglish = (langCode || 'th').toLowerCase().startsWith('en');
  const locale = isEnglish ? 'en-US' : 'th-TH';
  const localHour = getLocalHourInTimeZone(now, timeZone);

  let period: TimeOfDayPeriod = 'morning';
  let periodLabel = isEnglish ? 'Good morning' : 'สวัสดีตอนเช้าค่ะ';

  if (localHour >= 5 && localHour < 11) {
    period = 'morning';
    periodLabel = isEnglish ? 'Good morning' : 'สวัสดีตอนเช้าค่ะ';
  } else if (localHour >= 11 && localHour < 13) {
    period = 'midday';
    periodLabel = isEnglish ? 'Good midday' : 'สวัสดีตอนกลางวันค่ะ';
  } else if (localHour >= 13 && localHour < 17) {
    period = 'afternoon';
    periodLabel = isEnglish ? 'Good afternoon' : 'สวัสดีตอนบ่ายค่ะ';
  } else if (localHour >= 17 && localHour < 20) {
    period = 'evening';
    periodLabel = isEnglish ? 'Good evening' : 'สวัสดีตอนเย็นค่ะ';
  } else {
    period = 'night';
    periodLabel = isEnglish ? 'Good evening' : 'สวัสดีตอนค่ำค่ะ';
  }

  let weekdayName = '';
  let dateLabel = '';
  let timeLabel = '';

  try {
    weekdayName = new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      timeZone,
    }).format(now);

    dateLabel = new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone,
    }).format(now);

    timeLabel = new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
      timeZone,
    }).format(now);
  } catch {
    weekdayName = now.toDateString();
    dateLabel = now.toLocaleDateString();
    timeLabel = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  }

  const cleanThaiWeekday = weekdayName.replace(/^วัน/, '').trim();

  const greetingText = isEnglish
    ? `${periodLabel}! Today is ${weekdayName}, ${dateLabel} (${timeLabel}). How can Pink Tikky help you today? Tell me which menu you want to visit, anything you need help with, or feel free to just chat!`
    : `${periodLabel} วันนี้วัน${cleanThaiWeekday}ที่ ${dateLabel} เวลา ${timeLabel} น. มีอะไรให้ Pink Tikky ช่วยไหมคะ จะไปดูเมนูไหน หรือจะให้ช่วยอะไรบอกได้หมดเลยนะคะ หรือจะชวนคุยเล่นก็ได้ค่ะ`;

  return {
    locale,
    timeZone,
    localHour,
    weekdayName,
    dateLabel,
    timeLabel,
    period,
    periodLabel,
    greetingText,
  };
}

/**
 * Evaluates WHO / Sleep Hygiene Curfew (22:00 to 06:00 user local time).
 * Never hard-locks the user: supports Emergency / Night-Shift Override.
 */
export function evaluateSleepCurfew(
  now: Date = new Date(),
  overrideActive: boolean = isNightShiftOverrideActive()
): SleepCurfewStatus {
  const timeZone = getUserDeviceTimeZone();
  const localHour = getLocalHourInTimeZone(now, timeZone);

  let localTimeLabel = '';
  try {
    localTimeLabel = new Intl.DateTimeFormat('th-TH', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone,
    }).format(now);
  } catch {
    localTimeLabel = `${String(localHour).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  }

  const isCurfewWindow =
    localHour >= SLEEP_CURFEW_START_HOUR || localHour < SLEEP_CURFEW_END_HOUR;

  let mode: SleepCurfewMode = 'awake';
  if (isCurfewWindow) {
    mode = overrideActive ? 'night_override' : 'sleep_mode';
  }

  const timePhrase =
    localHour === 22
      ? 'ตอนนี้ 4 ทุ่มแล้ว'
      : `ตอนนี้เวลา ${localTimeLabel} น. แล้ว`;

  const curfewMessage = `ดึกแล้วนะคะ ${timePhrase} เพื่อสุขภาพที่ดี Pink Tikky ขอชวนพักผ่อนนะคะ เดี๋ยว Pink Tikky ขอตัวไปพักชาร์จพลังก่อนนะ ฝันดีค่ะ`;

  return {
    isCurfewWindow,
    mode,
    localHour,
    localTimeLabel,
    timeZone,
    curfewMessage,
  };
}

/**
 * Voice GPS Co-Pilot Command Parser:
 * Detects Thai & English navigation requests (e.g. "พาไป [สถานที่]",
 * "เปิดแผนที่ไป [สถานที่]", "นำทางไป [สถานที่]") and generates a clean
 * Google Maps Deep Link + concise Hands-Busy voice confirmation.
 */
export function parseVoiceNavigationCommand(rawText: string): VoiceGpsCommandResult | null {
  const cleaned = (rawText || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;

  const patterns: ReadonlyArray<RegExp> = [
    /(?:ช่วย)?(?:เปิดแผนที่ไป(?:ที่)?|นำทางไป(?:ที่)?|พาไป(?:ที่)?|เปิด\s*gps\s*ไป(?:ที่)?|ขอเส้นทางไป(?:ที่)?)\s*(.+)$/i,
    /(?:navigate\s+to|directions\s+to|open\s+maps?\s+(?:to|for)|take\s+me\s+to|drive\s+to)\s+(.+)$/i,
  ];

  let rawDestination = '';
  for (const regex of patterns) {
    const match = cleaned.match(regex);
    if (match && match[1]) {
      rawDestination = match[1].trim();
      break;
    }
  }

  if (!rawDestination) return null;

  const destination = rawDestination
    .replace(/\s*(?:หน่อย|ที|ด้วย|นะคะ|นะค่ะ|นะ|ค่ะ|ครับ|จ้า|please|now)\s*$/gi, '')
    .replace(/[.!?]+$/g, '')
    .trim();

  if (!destination || destination.length < 2) return null;

  const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    destination
  )}&travelmode=driving`;

  const spokenConfirmation = `รับทราบค่ะ Pink Tikky เตรียมเส้นทางนำทางไป ${destination} ให้แล้วค่ะ แตะเปิดแผนที่ได้เลยนะคะ ขับขี่ปลอดภัยค่ะ`;
  const cardSummary = `🧭 Pink Tikky GPS Co-Pilot พร้อมนำทางไป "${destination}" แล้วค่ะ แตะปุ่มด้านล่างเพื่อเปิด Google Maps ได้เลยนะคะ ขับขี่ปลอดภัยค่ะ`;

  return {
    matched: true,
    destination,
    googleMapsUrl,
    spokenConfirmation,
    cardSummary,
  };
}

export function dispatchOpenGpsCopilot(route: VoiceGpsCommandResult): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(OPEN_GPS_COPILOT_EVENT, { detail: route }));
}
