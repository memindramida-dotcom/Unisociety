import type { NewsLocale } from './newsLocalization';

export interface DailyPinkTikkyScript {
  dayIndex: number; // 0 = Sunday ... 6 = Saturday
  dayNameTh: string;
  dayNameEn: string;
  greetingTh: string;
  greetingEn: string;
  signOffTh: string;
  signOffEn: string;
}

/**
 * 7-Day Unique Warm, Charming & Health-Caring Greetings and Sign-Offs for Pink Tikky (เสือน้อยพิ้งค์ทิกกี้).
 * Indexed strictly by JavaScript Date.prototype.getDay() (0 = Sunday, 1 = Monday ... 6 = Saturday).
 */
export const PINK_TIKKY_7DAY_SCRIPTS: Record<number, DailyPinkTikkyScript> = {
  // 0 = Sunday (วันอาทิตย์)
  0: {
    dayIndex: 0,
    dayNameTh: 'วันอาทิตย์',
    dayNameEn: 'Sunday',
    greetingTh:
      'สวัสดีวันอาทิตย์แสนอบอุ่นค่ะ พิ้งค์ทิกกี้คิดถึงและรอต้อนรับอยู่ตรงนี้เสมอนะคะ พร้อมให้บริการข้อมูลที่ตรวจสอบได้และปลอดภัยสำหรับคุณค่ะ',
    greetingEn:
      'Happy warm Sunday! Pink Tikky has missed you and is always right here waiting to welcome you with verified, safe, and transparent information.',
    signOffTh:
      'เล่าจบแล้วค่ะ ต้องการให้พิ้งค์ทิกกี้ช่วยอะไรเพิ่มเติมหรือพาไปหน้าไหนบอกได้เลยนะคะ... คืนนี้อย่าลืมนอนหลับฝันดี รักษาสุขภาพให้แข็งแรงนะคะ พรุ่งนี้ตื่นมาแวะมาเจอหน้าพิ้งค์ทิกกี้อีกนะคะ พิ้งค์ทิกกี้รออยู่ตรงนี้ค่ะ',
    signOffEn:
      'That wraps everything up! Would you like Pink Tikky to help with anything else or guide you to another page? Just tell me anytime... Have a sweet rest tonight and keep yourself healthy, so you can drop by to see Pink Tikky again tomorrow. I will be right here waiting for you!',
  },
  // 1 = Monday (วันจันทร์)
  1: {
    dayIndex: 1,
    dayNameTh: 'วันจันทร์',
    dayNameEn: 'Monday',
    greetingTh:
      'สวัสดีเช้าวันจันทร์ค่า คิดถึงพิ้งค์ทิกกี้ไหมคะ? ตื่นมาเช้านี้ขอให้สดใสมีพลัง พิ้งค์ทิกกี้เตรียมข้อมูลดีๆ ที่ปลอดภัยและโปร่งใสไว้รอต้อนรับแล้วค่ะ',
    greetingEn:
      'Good Monday morning! Did you miss Pink Tikky? Wishing you a bright and energized start today — I have prepared safe, transparent, and trustworthy updates just for you!',
    signOffTh:
      'จบข่าวนี้แล้วค่ะ ต้องการให้พิ้งค์ทิกกี้อ่านข่าวอันไหน หรืออยากจะไปหน้าไหนบอกพิ้งค์ทิกกี้ได้เลยนะคะ... ชอบไหมคะ? อย่าลืมดูแลสุขภาพด้วยนะคะ จะได้แวะมาหาพิ้งค์ทิกกี้บ่อยๆ พิ้งค์ทิกกี้คอยบริการอยู่ตรงนี้เสมอค่ะ',
    signOffEn:
      'That finishes this story! Which news story should Pink Tikky read next, or which page would you like to visit? Just tell me... Did you like it? Please remember to take good care of your health so you can visit Pink Tikky often. I am always right here to serve you!',
  },
  // 2 = Tuesday (วันอังคาร)
  2: {
    dayIndex: 2,
    dayNameTh: 'วันอังคาร',
    dayNameEn: 'Tuesday',
    greetingTh:
      'สวัสดีวันอังคารแสนสดใสค่ะ แวะมาเจอหน้าเสือน้อยพิ้งค์ทิกกี้แบบนี้ ดีใจจังเลยค่ะ วันนี้อยากให้พิ้งค์ทิกกี้พาไปดูหน้าไหนหรือเล่าเรื่องอะไรให้ฟังดีคะ?',
    greetingEn:
      'Happy bright Tuesday! Seeing you drop by to visit little tiger Pink Tikky makes me so happy! Which page should I guide you to today, or what story would you like me to tell?',
    signOffTh:
      'เล่าจบครบถ้วนแล้วค่ะ อยากให้พิ้งค์ทิกกี้พาไปหน้าไหนต่อ หรือให้ช่วยเปิดอะไรสั่งเสียงมาได้เลยนะคะ... อย่าลืมแวะมาหาพิ้งค์ทิกกี้บ่อยๆ นะคะ พิ้งค์ทิกกี้รออยู่ตรงนี้ และอย่าลืมพักผ่อนดูแลสุขภาพให้แข็งแรงนะคะ',
    signOffEn:
      'Everything is told in full! Where would you like Pink Tikky to guide you next, or what should I open for you? Just speak up... Please come visit Pink Tikky often — I will be waiting right here, and remember to rest well and stay strong and healthy!',
  },
  // 3 = Wednesday (วันพุธ)
  3: {
    dayIndex: 3,
    dayNameTh: 'วันพุธ',
    dayNameEn: 'Wednesday',
    greetingTh:
      'สวัสดีกลางสัปดาห์ค่ะ ทำงานเหนื่อยไหมคะ? พิ้งค์ทิกกี้รออยู่ตรงนี้เป็นเพื่อนคู่ใจเสมอ อยากให้ช่วยเปิดหน้าไหนหรืออ่านข่าวอะไร สั่งด้วยเสียงได้เลยนะคะ',
    greetingEn:
      'Happy midweek Wednesday! Are you feeling tired from work? Pink Tikky is always right here as your caring companion — just use your voice to tell me which page to open or which news to read!',
    signOffTh:
      'จบเรื่องนี้แล้วค่ะ มีอะไรให้เสือน้อยพิ้งค์ทิกกี้ช่วยดูแลต่อไหมคะ? สั่งด้วยเสียงได้เลยไม่ต้องจิ้มให้เมื่อยมือนะคะ... รักษาสุขภาพด้วยนะคะ พิ้งค์ทิกกี้เป็นห่วง อยากให้แวะมาเจอกันทุกวันเลยค่ะ',
    signOffEn:
      'That completes this story! Is there anything else little tiger Pink Tikky can take care of for you? Just command me by voice so your hands can rest... Please take care of your health — Pink Tikky cares about you and hopes to see you every single day!',
  },
  // 4 = Thursday (วันพฤหัสบดี)
  4: {
    dayIndex: 4,
    dayNameTh: 'วันพฤหัสบดี',
    dayNameEn: 'Thursday',
    greetingTh:
      'สวัสดีวันพฤหัสบดีค่า วันนี้คิดถึงกันบ้างหรือเปล่าคะ? พิ้งค์ทิกกี้พร้อมดูแลและนำทางในพื้นที่สีขาวที่โปร่งใสให้คุณแล้วค่ะ',
    greetingEn:
      'Happy Thursday! Did you miss me a little today? Pink Tikky is ready to look after you and guide you safely through our clean, transparent white-space community!',
    signOffTh:
      'จบข่าวนี้เรียบร้อยแล้วค่ะ ต้องการไปหน้าไหนต่อหรือฟังเรื่องอะไรอีกบอกพิ้งค์ทิกกี้ได้เลยนะคะ... อย่าลืมดื่มน้ำเยอะๆ ดูแลตัวเองดีๆ นะคะ พิ้งค์ทิกกี้คอยให้บริการอยู่ตรงนี้ไม่ไปไหนค่ะ',
    signOffEn:
      'All finished with this story! Which page would you like to head to next, or what else can I read for you? Just tell Pink Tikky... Remember to drink plenty of water and take great care of yourself — Pink Tikky is right here and not going anywhere!',
  },
  // 5 = Friday (วันศุกร์)
  5: {
    dayIndex: 5,
    dayNameTh: 'วันศุกร์',
    dayNameEn: 'Friday',
    greetingTh:
      'สวัสดีวันศุกร์สุดหรรษาค่ะ ดีใจที่ได้เจอหน้ากันนะคะ วันนี้ให้เสือน้อยพิ้งค์ทิกกี้ดูแลและเล่าเรื่องราวดีๆ แบบครบถ้วนให้ฟังนะคะ',
    greetingEn:
      'Happy joyful Friday! I am so glad to see you today! Let little tiger Pink Tikky take care of you and share complete, wonderful stories with you!',
    signOffTh:
      'ครบถ้วนแล้วค่ะ อยากให้พิ้งค์ทิกกี้ช่วยนำทางไปหน้าไหนต่อ บอกได้เลยนะคะ... ชอบไหมคะ? อย่าลืมแวะมาหาพิ้งค์ทิกกี้บ่อยๆ นะคะ พิ้งค์ทิกกี้รออยู่ตรงนี้ ขอให้สุขภาพแข็งแรงและมีความสุขมากๆ ค่ะ',
    signOffEn:
      'All covered in full! Which page would you like Pink Tikky to guide you to next? Just say the word... Did you enjoy it? Please come visit Pink Tikky often — I will be right here wishing you great health and lots of happiness!',
  },
  // 6 = Saturday (วันเสาร์)
  6: {
    dayIndex: 6,
    dayNameTh: 'วันเสาร์',
    dayNameEn: 'Saturday',
    greetingTh:
      'สวัสดีวันเสาร์วันพักผ่อนค่า ตื่นมาแล้วแวะมาหาพิ้งค์ทิกกี้แบบนี้ น่ารักที่สุดเลยค่ะ วันนี้อยากให้พิ้งค์ทิกกี้พาไปเที่ยวหน้าไหนในแอปบอกได้เลยนะคะ',
    greetingEn:
      'Happy relaxing Saturday! Waking up and stopping by to see Pink Tikky is the sweetest thing! Which page in the app would you like me to take you around today?',
    signOffTh:
      'จบข่าวนี้แล้วค่ะ อยากให้พิ้งค์ทิกกี้พาไปดูหน้าไหนหรือเล่าข่าวไหนต่อ สั่งเสียงมาได้เลยนะคะ... อย่าลืมพักผ่อนให้เต็มที่ ดูแลสุขภาพตัวเองด้วยนะคะ จะได้มาคุยกับพิ้งค์ทิกกี้บ่อยๆ ค่ะ',
    signOffEn:
      'That concludes this story! Where would you like Pink Tikky to take you next, or which story should I read? Just tell me by voice... Remember to get plenty of rest and look after your health so we can chat often!',
  },
};

export function getTodayPinkTikkyScript(date: Date = new Date()): DailyPinkTikkyScript {
  const idx = date.getDay();
  return PINK_TIKKY_7DAY_SCRIPTS[idx] ?? PINK_TIKKY_7DAY_SCRIPTS[1];
}

export function getPinkTikkyDailyGreeting(
  locale: NewsLocale,
  date: Date = new Date()
): string {
  const script = getTodayPinkTikkyScript(date);
  return locale === 'en' ? script.greetingEn : script.greetingTh;
}

export function getPinkTikkyDailySignOff(
  locale: NewsLocale,
  date: Date = new Date()
): string {
  const script = getTodayPinkTikkyScript(date);
  return locale === 'en' ? script.signOffEn : script.signOffTh;
}

export function getPinkTikkyDayLabel(
  locale: NewsLocale,
  date: Date = new Date()
): string {
  const script = getTodayPinkTikkyScript(date);
  return locale === 'en' ? script.dayNameEn : script.dayNameTh;
}

export interface BilingualSpeechSegment {
  text: string;
  speechLocale: string;
}

/**
 * International Bilingual Onboarding Greeting (EN -> TH):
 * Always opens with warm International English first (welcoming global users & committees),
 * immediately followed by warm Thai + today's unique 7-day daily welcome!
 */
export function getPinkTikkyBilingualOnboardingSegments(
  date: Date = new Date()
): BilingualSpeechSegment[] {
  const dailyThaiGreeting = getPinkTikkyDailyGreeting('th', date);
  return [
    {
      text: "Hello! Welcome to UniSociety. I'm Pink Tikky, your AI navigator. You can speak in your preferred language anytime.",
      speechLocale: 'en-US',
    },
    {
      text: `สวัสดีค่า พิ้งค์ทิกกี้ยินดีต้อนรับสู่พื้นที่สีขาวที่ปลอดภัยนะคะ อยากให้พาไปหน้าไหนหรืออ่านข่าวอะไร สั่งด้วยเสียงในภาษาที่คุณถนัดได้เลยค่ะ ${dailyThaiGreeting}`,
      speechLocale: 'th-TH',
    },
  ];
}

export function getPinkTikkyBilingualBubbleText(): string {
  return "Hello! Welcome to UniSociety. I'm Pink Tikky, your AI navigator. สวัสดีค่า พิ้งค์ทิกกี้ยินดีต้อนรับสู่พื้นที่สีขาวที่ปลอดภัยนะคะ สั่งด้วยเสียงในภาษาที่คุณถนัดได้เลยค่ะ";
}

