/**
 * PinkTikkyKnowledgePack.ts
 * Zone B — Curated Read-Only Knowledge Pack for UniSociety Super-App
 *
 * Covers every page, feature, 4 Ecosystem Pillars, troubleshooting steps, WIP status notices,
 * and Out-of-Scope routing rules toward PopSocial Messenger.
 * Completely immutable at runtime (Object.freeze) and strictly Zero-PII / Advisory-Only.
 *
 * Copyright © 2026 Ms. Ramida Moonchai — All Rights Reserved.
 */

import { PINK_TIKKY_CONSTITUTION } from './PinkTikkyConstitution';

export type KnowledgeEntryId =
  | 'home'
  | 'hub'
  | 'feed'
  | 'news'
  | 'studio'
  | 'chat'
  | 'profile'
  | 'legal'
  | 'modern_trade'
  | 'pilogis'
  | 'pro_asset'
  | 'accessibility_voice'
  | 'power_dtn';

export interface KnowledgeEntry {
  readonly id: KnowledgeEntryId;
  readonly labelTh: string;
  readonly labelEn: string;
  readonly screenMatcher: RegExp;
  readonly keywords: readonly string[];
  readonly summaryTh: string;
  readonly summaryEn: string;
  readonly howToTh: string;
  readonly howToEn: string;
  readonly troubleshootTh: string;
  readonly troubleshootEn: string;
}

export const UNISOCIETY_KNOWLEDGE_PACK: readonly KnowledgeEntry[] = Object.freeze([
  Object.freeze({
    id: 'home',
    labelTh: 'หน้าหลัก UniSociety (4 เสาหลัก)',
    labelEn: 'UniSociety Home (4 Ecosystem Pillars)',
    screenMatcher: /home\s*screen|4\s*ecosystem\s*pillars|หน้าหลัก/i,
    keywords: ['หน้าหลัก', 'หน้าแรก', 'โฮม', '4 เสาหลัก', 'สี่เสาหลัก', 'เสาหลัก', 'home', 'pillars', 'unisociety', 'เริ่มต้น'],
    summaryTh: 'ศูนย์กลางเชื่อมทั้ง 4 เสาหลักของ UniSociety ได้แก่ PopSocial, Pi Modern Trade Hub, PiLogis Logistics และ Pro & Asset Services ภายใต้หลัก Zero-PII และ Zero-Custody ค่ะ',
    summaryEn: 'The main gateway connecting UniSociety’s 4 pillars: PopSocial, Pi Modern Trade Hub, PiLogis Logistics, and Pro & Asset Services under Zero-PII and Zero-Custody.',
    howToTh: 'แตะเลือกการ์ดเสาหลักที่ต้องการ หรือสั่งด้วยเสียงว่า "ไปหน้าฟีด" "เปิดข่าว" "เปิดแชท" หรือ "เปิดกฎบัตร" ได้เลยค่ะ',
    howToEn: 'Tap any pillar card or use voice commands like "open feed", "open news", "open chat", or "open legal charter".',
    troubleshootTh: 'หากหน้าจอไม่ตอบสนอง ลองปิดหน้าต่างป๊อปอัปที่เปิดค้างอยู่ กดรีเฟรชเบาๆ หรือแตะปุ่ม "กลับหน้าหลัก" ค่ะ',
    troubleshootEn: 'If a screen feels stuck, close any open overlay modal, gently refresh, or tap Home.',
  }),
  Object.freeze({
    id: 'hub',
    labelTh: 'PopSocial Hub',
    labelEn: 'PopSocial Hub',
    screenMatcher: /popsocial\s*hub|hub/i,
    keywords: ['hub', 'ฮับ', 'popsocial', 'ป๊อปโซเชียล', 'เมนูรวม', 'โซเชียล'],
    summaryTh: 'จุดรวมทางเข้าทั้งหมดของฝั่งโซเชียล ได้แก่ ฟีด, ข่าวคุณภาพ, Pop Studio, แชท & ประชุม และโปรไฟล์ค่ะ',
    summaryEn: 'The central directory for PopSocial: Feed, Quality News, Pop Studio, Chat & Meetings, and Profile.',
    howToTh: 'เลือกการ์ดฟีเจอร์ที่อยากใช้งานจากหน้านี้ หรือเปิดแถบเมนูด้านล่างเพื่อสลับหน้าได้ทันทีค่ะ',
    howToEn: 'Pick any feature card here or use the bottom navigation bar to jump between sections instantly.',
    troubleshootTh: 'หากสลับหน้าแล้วโหลดช้า ลองตรวจสัญญาณเน็ตหรือเปิดโหมดประหยัดพลังงานชั่วคราวค่ะ',
    troubleshootEn: 'If switching tabs feels slow, check your connection or temporarily toggle power saver.',
  }),
  Object.freeze({
    id: 'feed',
    labelTh: 'PopSocial Feed (ฟีดชุมชน)',
    labelEn: 'PopSocial Feed',
    screenMatcher: /popsocial\s*feed|\bfeed\b|ฟีด/i,
    keywords: ['ฟีด', 'โพสต์', 'สตอรี่', 'story', 'stories', 'คลิป', 'popclip', 'youtube', 'ยูทูป', 'เพลง', 'feed', 'post', 'like', 'ไลก์', 'คอมเมนต์', 'แชร์'],
    summaryTh: 'หน้าฟีดสำหรับอ่านและแบ่งปันโพสต์ สตอรี่ 24 ชั่วโมง PopClips และแนบลิงก์ YouTube แบบเล่นต่อเนื่องในหน้าต่างลอยค่ะ',
    summaryEn: 'Community feed for sharing posts, 24-hour Stories, PopClips, and floating in-app YouTube playback.',
    howToTh: 'กดช่องสร้างโพสต์เพื่อพิมพ์ข้อความหรือแนบลิงก์ YouTube แตะปุ่มย่อ/ขยายบนตัวเล่นเพลงเพื่อดูฟีดต่อพร้อมฟังเพลงได้ค่ะ',
    howToEn: 'Use the composer to post updates or paste a YouTube link; minimize/expand the floating player while scrolling.',
    troubleshootTh: 'หากคลิป YouTube ไม่เล่นให้ลองกดปุ่มเปิดในแอป YouTube หรือตรวจการเชื่อมต่อเน็ต หากโพสต์เพื่อนยังไม่ขึ้นข้ามเครื่องบางส่วน ระบบกำลังพัฒนา อีกไม่นาน รอน้องอัปเดตเรื่อยๆ นะคะ',
    troubleshootEn: 'If a YouTube embed does not play in-app, try opening it externally or check connectivity. Expanded cross-device sync is still being refined and coming soon.',
  }),
  Object.freeze({
    id: 'news',
    labelTh: 'ข่าวคุณภาพ (Quality News)',
    labelEn: 'Quality News',
    screenMatcher: /quality\s*news|\bnews\b|ข่าว/i,
    keywords: ['ข่าว', 'news', 'ผู้ประกาศ', 'อ่านข่าว', 'ฟังข่าว', 'ตรวจสอบข่าว', 'fact check', 'anchor'],
    summaryTh: 'พื้นที่สรุปข่าวคุณภาพที่เน้นความถูกต้อง พร้อมน้อง Pink Tikky ช่วยอ่านออกเสียงด้วยเสียงระบบในเครื่องค่ะ',
    summaryEn: 'Curated quality news room with Pink Tikky voice reading via your device’s built-in speech synthesis.',
    howToTh: 'แตะเลือกหัวข้อข่าวเพื่ออ่านหรือกดปุ่มฟังข่าว แล้วแตะตัวน้องเพื่อหยุดหรือสั่งนำทางไปหน้าอื่นได้ทันทีค่ะ',
    howToEn: 'Select a news card to read or listen aloud, and tap Pink Tikky anytime to pause or navigate away.',
    troubleshootTh: 'หากบน Pi Browser หรือมือถือเสียงอ่านเงียบ ให้แตะหน้าจอหนึ่งครั้งเพื่อปลดล็อกเสียงและตรวจว่าไม่ได้เปิดปิดเสียงหรือลดระดับเสียงสื่อไว้ค่ะ',
    troubleshootEn: 'If audio is silent on Pi Browser/mobile, tap once on screen to unlock autoplay and check media volume and mute state.',
  }),
  Object.freeze({
    id: 'studio',
    labelTh: 'Pop Studio & PopLive',
    labelEn: 'Pop Studio & PopLive',
    screenMatcher: /pop\s*studio|\bstudio\b|poplive|สตูดิโอ/i,
    keywords: ['studio', 'สตูดิโอ', 'poplive', 'ไลฟ์', 'live', 'สตรีม', 'webrtc', 'กล้อง', 'ไมค์', 'ตัดต่อ', 'human-origin', 'ai toggle'],
    summaryTh: 'ห้องสร้างคอนเทนต์ แต่งคลิป และเปิดห้องไลฟ์สด PopLive พร้อมระบุต้นกำเนิดชิ้นงาน (Human-Origin / AI-assisted) ค่ะ',
    summaryEn: 'Creator studio for clip crafting and PopLive WebRTC broadcasting with Human-Origin / AI-assisted labeling.',
    howToTh: 'อนุญาตสิทธิ์กล้อง/ไมโครโฟนเฉพาะตอนกดเริ่มไลฟ์จริง (On-Demand) และเลือกป้ายกำกับก่อนเผยแพร่ค่ะ',
    howToEn: 'Grant camera/mic permission only when you start streaming (On-Demand) and set the origin label before publishing.',
    troubleshootTh: 'หากกล้องหรือไมค์ไม่เปิดใน Pi Browser ให้เช็กการอนุญาตสิทธิ์ของเบราว์เซอร์และตรวจว่าไม่มีแอปอื่นใช้ไมค์ค้างอยู่ค่ะ',
    troubleshootEn: 'If camera/mic fails in Pi Browser, verify site permissions and make sure no other app is holding the microphone.',
  }),
  Object.freeze({
    id: 'chat',
    labelTh: 'แชท & ประชุม (PopChat / PopMeet / Messenger)',
    labelEn: 'Chat & Meetings (PopChat / PopMeet / Messenger)',
    screenMatcher: /chat|meet|messenger|แชท|ประชุม/i,
    keywords: ['แชท', 'ข้อความ', 'messenger', 'popchat', 'popmeet', 'ประชุม', 'โทร', 'วิดีโอคอล', 'กลุ่ม', 'ห้องแชท', 'คุยกับน้อง'],
    summaryTh: 'พื้นที่สนทนา ส่งข้อความ ห้องประชุม โทรเสียง/วิดีโอ และช่องคุยกับน้อง Pink Tikky โดยตรงใน Messenger ค่ะ',
    summaryEn: 'Direct messaging, group meetings, voice/video calls, and the dedicated Pink Tikky Messenger thread.',
    howToTh: 'เลือกห้องแชททางซ้ายหรือแตะห้อง Pink Tikky เพื่อถามคำถามยาวๆ ดูความจำ 5 ชั้น และสลับโหมด normal / solar_saver ได้ค่ะ',
    howToEn: 'Open any chat room or pick the Pink Tikky thread for deeper Q&A, local memory, and power mode switching.',
    troubleshootTh: 'หากส่งข้อความแล้วอีกฝั่งไม่เห็นทันที ลองดูสถานะออนไลน์ หากอยู่ในโหมดประหยัดพลังงานหรือออฟไลน์ ข้อความจะพักรอส่งในเครื่องก่อนค่ะ',
    troubleshootEn: 'If messages delay, check online status; offline or solar_saver mode queues local items safely until reconnected.',
  }),
  Object.freeze({
    id: 'profile',
    labelTh: 'โปรไฟล์และการตั้งค่า',
    labelEn: 'Profile & Settings',
    screenMatcher: /profile|โปรไฟล์|บัญชี/i,
    keywords: ['โปรไฟล์', 'profile', 'บัญชี', 'ตั้งค่า', 'pi network', 'login', 'เข้าสู่ระบบ', 'kyc', 'liveness', 'ยืนยันตัวตน', 'face', 'สแกนหน้า', 'guest', 'โหมดผู้เยี่ยมชม'],
    summaryTh: 'หน้าจัดการตัวตนสาธารณะ สถานะ Guest Mode การเชื่อม Pi Network การยืนยัน Human-First Face Liveness และสวิตช์เปิด/ปิดฟีเจอร์ AI ค่ะ',
    summaryEn: 'Manage public profile details, Guest Mode, Pi Network session, Human-First Face Liveness, and AI feature toggles.',
    howToTh: 'สามารถใช้งานต่อแบบ Guest Mode ได้โดยไม่บังคับกรอกข้อมูลส่วนตัว หรือเชื่อม Pi Network และตั้งค่าความเป็นส่วนตัวตามต้องการค่ะ',
    howToEn: 'Continue in Guest Mode without forced personal data, or link Pi Network and customize privacy settings.',
    troubleshootTh: 'หากเชื่อม Pi Network ไม่สำเร็จบนเบราว์เซอร์ทั่วไป ให้ลองเปิดผ่าน Pi Browser เพื่อใช้ SDK โดยตรงค่ะ',
    troubleshootEn: 'If Pi Network sign-in fails in a standard browser, open the app inside Pi Browser.',
  }),
  Object.freeze({
    id: 'legal',
    labelTh: 'กฎบัตรและความปลอดภัย (Legal & Trust Charter)',
    labelEn: 'Legal & Trust Charter',
    screenMatcher: /legal|charter|trust|กฎบัตร|pdpa|gdpr/i,
    keywords: ['กฎบัตร', 'กฎหมาย', 'legal', 'charter', 'pdpa', 'gdpr', 'privacy', 'ความเป็นส่วนตัว', 'zero-pii', 'zero-custody', 'advisory', 'ลิขสิทธิ์', 'copyright', 'ความปลอดภัย'],
    summaryTh: 'เอกสารข้อกำหนดด้านกฎหมาย PDPA/GDPR หลัก Zero-PII, Zero-Custody, Advisory-Only และลิขสิทธิ์ของ UniSociety ค่ะ',
    summaryEn: 'UniSociety’s PDPA/GDPR compliance charter covering Zero-PII, Zero-Custody, Advisory-Only boundaries, and copyright.',
    howToTh: 'อ่านรายละเอียดแต่ละแท็บและกดยอมรับกฎบัตรเพื่อให้เปิดใช้งานฟีเจอร์ครบทุกส่วนภายใต้พื้นที่สีขาวปลอดภัยค่ะ',
    howToEn: 'Review each charter tab and confirm consent to access the full White-Space safe ecosystem.',
    troubleshootTh: 'หากต้องการทบทวนสิทธิ์หรือยกเลิกการอนุญาต สามารถกลับมาเปิดหน้านี้และจัดการข้อมูลในเครื่องได้ทุกเมื่อค่ะ',
    troubleshootEn: 'Revisit this charter anytime to review policies or manage local-only data.',
  }),
  Object.freeze({
    id: 'modern_trade',
    labelTh: 'Pi Modern Trade Hub',
    labelEn: 'Pi Modern Trade Hub',
    screenMatcher: /modern\s*trade|trade\s*hub|ตลาด/i,
    keywords: ['modern trade', 'ตลาด', 'ร้านค้า', 'ซื้อขาย', 'สินค้า', 'ขายของ', 'order', 'ออเดอร์', 'ต้นทุน', 'กำไร', 'vat'],
    summaryTh: 'เสาหลักด้านการค้าและร้านค้าชุมชนในระบบนิเวศ UniSociety โดยใช้หลัก Zero-Custody ไม่ถือครองเงินผู้ใช้บนเซิร์ฟเวอร์กลางค่ะ',
    summaryEn: 'Community commerce pillar operating under Zero-Custody without holding user funds centrally.',
    howToTh: 'ใช้งานมุมมองแคตตาล็อกและให้ Pink Tikky ช่วยคำนวณกำไร 60/40, 80/20 จุดคุ้มทุน หรือ VAT แบบแม่นยำในเครื่องได้เลยค่ะ',
    howToEn: 'Browse commerce tools and ask Pink Tikky for deterministic 60/40, 80/20, break-even, or VAT calculations locally.',
    troubleshootTh: 'ระบบเชื่อมต่อคำสั่งซื้อและชำระเงินจริงครบวงจร กำลังพัฒนา อีกไม่นาน รอน้องอัปเดตเรื่อยๆ นะคะ',
    troubleshootEn: 'Full live checkout and merchant sync are currently in development and coming soon.',
  }),
  Object.freeze({
    id: 'pilogis',
    labelTh: 'PiLogis Logistics',
    labelEn: 'PiLogis Logistics',
    screenMatcher: /pilogis|logistics|ขนส่ง/i,
    keywords: ['pilogis', 'logistics', 'ขนส่ง', 'พัสดุ', 'ส่งของ', 'จัดส่ง', 'ติดตามพัสดุ', 'gps'],
    summaryTh: 'เสาหลักด้านโลจิสติกส์ การวางแผนเส้นทาง และการประสานงานขนส่งของ UniSociety ค่ะ',
    summaryEn: 'UniSociety’s logistics, route coordination, and delivery pillar.',
    howToTh: 'ลองสั่งงานนำทางด้วยเสียงในฟีเจอร์ Voice GPS Co-Pilot หรือเปิดหน้านี้จากหน้าหลักทั้ง 4 เสาหลักค่ะ',
    howToEn: 'Try Voice GPS Co-Pilot or open PiLogis from the 4-pillar home hub.',
    troubleshootTh: 'ระบบติดตามพัสดุและเชื่อมผู้ขนส่งภายนอกแบบเรียลไทม์ กำลังพัฒนา อีกไม่นาน รอน้องอัปเดตเรื่อยๆ นะคะ',
    troubleshootEn: 'Live external carrier tracking integration is currently in development and coming soon.',
  }),
  Object.freeze({
    id: 'pro_asset',
    labelTh: 'Pro & Asset Services',
    labelEn: 'Pro & Asset Services',
    screenMatcher: /pro\s*&?\s*asset|asset|อสังหา/i,
    keywords: ['pro & asset', 'pro asset', 'asset', 'อสังหา', 'สินทรัพย์', 'ผู้เชี่ยวชาญ', 'บริการมืออาชีพ', 'เช่า', 'ที่ดิน', 'บ้าน'],
    summaryTh: 'เสาหลักด้านสินทรัพย์ อสังหาริมทรัพย์ และการเชื่อมต่อผู้เชี่ยวชาญเฉพาะทางค่ะ',
    summaryEn: 'Ecosystem pillar for property, assets, and professional service connections.',
    howToTh: 'เปิดดูหมวดหมู่บริการและใช้หลัก Advisory-Only ตรวจสอบข้อมูลสิทธิ์/สัญญากับผู้เชี่ยวชาญที่ได้รับใบอนุญาตทุกครั้งค่ะ',
    howToEn: 'Explore service categories and always verify legal/contract matters with licensed professionals (Advisory-Only).',
    troubleshootTh: 'ฟีเจอร์นัดหมายและตรวจสอบรายการสินทรัพย์อัตโนมัติ กำลังพัฒนา อีกไม่นาน รอน้องอัปเดตเรื่อยๆ นะคะ',
    troubleshootEn: 'Automated scheduling and asset verification workflows are currently in development and coming soon.',
  }),
  Object.freeze({
    id: 'accessibility_voice',
    labelTh: 'ระบบช่วยเหลือ เสียง และโหมดผู้พิการ',
    labelEn: 'Accessibility & Voice Controls',
    screenMatcher: /accessibility|assist|disability|ช่วยเหลือ/i,
    keywords: ['เสียง', 'ไมค์', 'พูด', 'ผู้พิการ', 'ภาษามือ', 'อ่านปาก', 'ซับไตเติล', 'คำบรรยาย', 'ย่อ', 'ขยาย', 'ตัวหนังสือใหญ่', 'เดินเล่น', 'accessibility'],
    summaryTh: 'รวมคำสั่งเสียงนำทาง การย่อ/ขยายตัวน้อง คำบรรยายสด โหมดผู้พิการ และตัวหนังสือใหญ่ โดยใช้เสียงของระบบเครื่องฟรีเป็นค่าเริ่มต้นค่ะ',
    summaryEn: 'Voice navigation, mascot resizing, live captions, disability mode, and large text using free built-in OS speech by default.',
    howToTh: 'แตะตัวน้องเพื่อเปิด/หยุดไมค์ หรือสั่ง "ย่อ/ขยาย" "ไปหน้าฟีด" "เปิดคำบรรยาย" "ตัวหนังสือใหญ่" หรือ "หยุดคุย" ได้เลยค่ะ',
    howToEn: 'Tap Pink Tikky to toggle listening, or say "bigger/smaller", "open feed", "captions", "larger text", or "stop".',
    troubleshootTh: 'หากเสียงไม่ดังบน Pi Browser ให้แตะหน้าจอหนึ่งครั้งเพื่อปลดล็อก autoplay และตรวจว่าระดับเสียงสื่อเปิดอยู่ค่ะ',
    troubleshootEn: 'If speech is muted on Pi Browser, tap once to unlock autoplay and check media volume.',
  }),
  Object.freeze({
    id: 'power_dtn',
    labelTh: 'โหมดพลังงาน (solar_saver) & DTN Black Box',
    labelEn: 'Solar Saver & DTN Black Box',
    screenMatcher: /solar|dtn|relay/i,
    keywords: ['solar', 'solar_saver', 'ประหยัดพลังงาน', 'แบต', 'ออฟไลน์', 'offline', 'dtn', 'black box', 'relay', 'export', 'import', 'backup', 'สำรองความจำ'],
    summaryTh: 'โหมดประหยัดพลังงานและคิวพักข้อมูลในเครื่องแบบ Local-First พร้อมระบบสำรอง/นำเข้าไฟล์ความจำ JSON ขนาดเล็กแบบ Opt-in และกรอง PII ค่ะ',
    summaryEn: 'Power-saving Local-First queuing plus opt-in, PII-scrubbed JSON backup/import for local memory.',
    howToTh: 'สลับโหมด normal / solar_saver ได้จากหน้า Messenger เพื่อจำกัดการใช้เน็ตและรักษาแบตเตอรี่ค่ะ',
    howToEn: 'Toggle normal / solar_saver from Messenger to conserve battery and keep everything strictly local.',
    troubleshootTh: 'การซิงค์โหนดเสริมและระบบสำรองข้อมูลข้ามเครื่องอัตโนมัติ (Phase 3) กำลังพัฒนา อีกไม่นาน รอน้องอัปเดตเรื่อยๆ นะคะ',
    troubleshootEn: 'Optional cloud relay/gateway and automatic cross-device memory sync (Phase 3) are currently in development and coming soon.',
  }),
]);

/**
 * Queries asking about unfinished, live-sync, or upcoming Phase 3 features
 * MUST reply with the owner's mandated WIP message.
 */
const WIP_FEATURE_PATTERN =
  /(ซิงค์ข้ามเครื่อง|ซิงค์อัตโนมัติ|realtime\s*sync|cross[\s-]?device\s*sync|worker\s*ai|byok|openrouter|groq|โคลนเสียง|voice\s*clone|makham|kokoro|neural\s*tts|ai\s*ข้างนอก|เชื่อม\s*search|ค้นหาเว็บอัตโนมัติ|ระบบชำระเงินจริง|checkout\s*จริง|pi\s*mainnet\s*payment|ติดตามพัสดุจริง|carrier\s*tracking|เมื่อไรจะเสร็จ|อัปเดตเมื่อไหร่|ยังไม่เสร็จ|กำลังพัฒนาไหม|cloud\s*sync)/i;

/**
 * Queries about external world info, live news, weather, prices, coding outside app, or general web search.
 */
const EXTERNAL_WORLD_PATTERN =
  /(ราคาทอง|ราคาหุ้น|ราคาบิทคอยน์|bitcoin|ราคาเหรียญ|pi\s*coin\s*ราคา|พยากรณ์อากาศ|อากาศวันนี้|ฝนตกไหม|ผลบอล|หวย|ข่าวโลก|ข่าวด่วน|วันนี้เกิดอะไร|wikipedia|google|กูเกิล|กลูเกิ้ล|กูเกิ้ล|หาเว็บ|หาข้อมูล|ค้นหา|เช็กข้อมูล|ตรวจสอบข้อมูล|สมัคร\s*pi|pi\s*network|ขอลิงก์|ส่งลิงก์|แนะนำร้าน|สูตรอาหาร|การบ้าน|แปลเอกสาร|เขียนโค้ด\s*(?:python|java|rust|c\+\+|php|sql)|latest\s+news|live\s+price|weather\s+today|stock\s+price|find\s+link|search\s+the\s+web|send\s+me\s+a\s+link|how\s+to\s+(?:sign\s*up|register|join))/i;

const APP_SCOPED_INTENT_PATTERN =
  /(วิธีใช้|ใช้ยังไง|กดตรงไหน|อยู่ที่ไหน|ตั้งค่ายังไง|เปิดหน้า|ไปหน้า|พาไป|เข้าเมนู|มีเมนู|ฟีเจอร์|ในแอป|unisociety|popsocial|pilogis|modern\s*trade|pro\s*&\s*asset|solar_saver|กฎบัตร|legal\s*charter|how\s+to\s+use|open\s+page|go\s+to)/i;

const TROUBLESHOOT_PATTERN =
  /(ไม่ทำงาน|พัง|ค้าง|ไม่เล่น|ไม่ดัง|ไม่มีเสียง|เปิดไม่ได้|ขึ้นไม่ครบ|ไม่ซิงค์|หายไป|กดไม่ได้|แก้ยังไง|แก้ไข|ปัญหา|error|bug|broken|not\s+working|no\s+sound|silent|stuck|fix|troubleshoot|help)/i;

const HOWTO_PATTERN =
  /(วิธีใช้|ใช้ยังไง|ทำยังไง|กดตรงไหน|เริ่มยังไง|เปิดยังไง|ตั้งค่ายังไง|สร้างยังไง|how\s+to|how\s+do\s+i|guide|tutorial|step)/i;

export interface KnowledgeGuidanceResult {
  matched: boolean;
  kind: 'wip' | 'in_scope' | 'out_of_scope_other_page' | 'out_of_scope_external' | 'none';
  entry?: KnowledgeEntry;
  reply?: string;
  recommendedAction?: 'open_messenger' | 'explore_local';
}

function detectCurrentEntry(screenContext: string): KnowledgeEntry | undefined {
  const screenMatch = (screenContext || '').match(/-\s*Active Screen:\s*([^\n]+)/i);
  const rawScreen = (screenMatch?.[1] || screenContext || '').trim();
  if (!rawScreen) return undefined;
  return UNISOCIETY_KNOWLEDGE_PACK.find((entry) => entry.screenMatcher.test(rawScreen));
}

function scoreEntryMatch(entry: KnowledgeEntry, queryLower: string): number {
  let score = 0;
  for (const kw of entry.keywords) {
    const kwLower = kw.toLowerCase();
    if (queryLower.includes(kwLower)) {
      score += kwLower.length >= 5 ? 3 : 2;
    }
  }
  return score;
}

/**
 * Finds the best Zone B curated knowledge entry and enforces:
 * - Mandated WIP response for unfinished / Phase 3 features
 * - In-scope step-by-step usage & troubleshooting for current screen
 * - Out-of-scope routing advising users to ask Pink Tikky in PopSocial Messenger
 *   (external web info stays strictly in ephemeral Zone D, never pinned)
 */
export function resolveKnowledgeGuidance(
  rawQuery: string,
  screenContext: string,
  isThai: boolean,
  callerContext: 'messenger' | 'overlay' = 'overlay'
): KnowledgeGuidanceResult {
  const clean = (rawQuery || '').trim();
  if (!clean) return { matched: false, kind: 'none' };
  const lower = clean.toLowerCase();

  const currentEntry = detectCurrentEntry(screenContext);
  const isMessengerScreen = callerContext === 'messenger' || currentEntry?.id === 'chat';

  // 1. Mandated WIP / Coming-Soon response
  if (WIP_FEATURE_PATTERN.test(clean)) {
    const wipReply = isThai
      ? `${PINK_TIKKY_CONSTITUTION.wipMessageTh} ระหว่างนี้สามารถใช้งานส่วนในเครื่อง ความจำ 5 ชั้น และคำสั่งนำทางที่มีอยู่ได้ตามปกติค่ะ`
      : PINK_TIKKY_CONSTITUTION.wipMessageEn;
    return {
      matched: true,
      kind: 'wip',
      entry: currentEntry,
      reply: wipReply,
      recommendedAction: 'explore_local',
    };
  }

  // 2. Match against every curated Zone B page/pillar entry
  let bestEntry: KnowledgeEntry | undefined;
  let bestScore = 0;
  for (const entry of UNISOCIETY_KNOWLEDGE_PACK) {
    const score = scoreEntryMatch(entry, lower);
    if (score > bestScore) {
      bestScore = score;
      bestEntry = entry;
    }
  }

  const wantsTroubleshoot = TROUBLESHOOT_PATTERN.test(clean);
  const wantsHowTo = HOWTO_PATTERN.test(clean);
  const hasAppScopedIntent = APP_SCOPED_INTENT_PATTERN.test(clean);

  // 3. External world / web search / general info-seeking questions bypass static page cards
  if (EXTERNAL_WORLD_PATTERN.test(clean) && !hasAppScopedIntent && !wantsTroubleshoot) {
    return {
      matched: false,
      kind: 'out_of_scope_external',
      entry: currentEntry,
      recommendedAction: isMessengerScreen ? undefined : 'open_messenger',
    };
  }

  // 4. Matched a specific UniSociety page/feature ONLY when user asks about the app/page/troubleshooting/how-to
  if (bestEntry && bestScore >= 2 && (hasAppScopedIntent || wantsTroubleshoot || wantsHowTo)) {
    const askingDifferentPage =
      Boolean(currentEntry) &&
      bestEntry.id !== currentEntry!.id &&
      currentEntry!.id !== 'home' &&
      currentEntry!.id !== 'hub' &&
      !isMessengerScreen &&
      !/(พาไป|ไปหน้า|เปิดหน้า|open\s+|go\s+to)/i.test(clean);

    const detailBody = isThai
      ? wantsTroubleshoot
        ? `${bestEntry.labelTh}: ${bestEntry.troubleshootTh}`
        : wantsHowTo
          ? `${bestEntry.labelTh}: ${bestEntry.summaryTh} ${bestEntry.howToTh}`
          : `${bestEntry.labelTh}: ${bestEntry.summaryTh} ${bestEntry.howToTh}`
      : wantsTroubleshoot
        ? `${bestEntry.labelEn}: ${bestEntry.troubleshootEn}`
        : `${bestEntry.labelEn}: ${bestEntry.summaryEn} ${bestEntry.howToEn}`;

    if (askingDifferentPage && bestScore >= 2) {
      return {
        matched: true,
        kind: 'out_of_scope_other_page',
        entry: bestEntry,
        recommendedAction: 'open_messenger',
        reply: isThai
          ? `${detailBody} หากอยากถามเจาะลึกข้ามหลายหน้า แนะนำไปคุยกับ Pink Tikky ในช่อง Messenger ได้เลยนะคะ`
          : `${detailBody} For deeper cross-page help, you can also chat with Pink Tikky inside Messenger.`,
      };
    }

    return {
      matched: true,
      kind: 'in_scope',
      entry: bestEntry,
      reply: detailBody,
      recommendedAction: 'explore_local',
    };
  }

  // 5. Generic troubleshooting on the currently active page
  if (wantsTroubleshoot && currentEntry) {
    return {
      matched: true,
      kind: 'in_scope',
      entry: currentEntry,
      recommendedAction: 'explore_local',
      reply: isThai
        ? `สำหรับหน้า ${currentEntry.labelTh}: ${currentEntry.troubleshootTh}`
        : `For ${currentEntry.labelEn}: ${currentEntry.troubleshootEn}`,
    };
  }

  // 6. Generic how-to on the currently active page
  if (wantsHowTo && currentEntry) {
    return {
      matched: true,
      kind: 'in_scope',
      entry: currentEntry,
      recommendedAction: 'explore_local',
      reply: isThai
        ? `วิธีใช้งาน ${currentEntry.labelTh}: ${currentEntry.summaryTh} ${currentEntry.howToTh}`
        : `How to use ${currentEntry.labelEn}: ${currentEntry.summaryEn} ${currentEntry.howToEn}`,
    };
  }

  return { matched: false, kind: 'none', entry: currentEntry };
}

/**
 * Compact Zone B retrieval string for prompt enrichment when an opt-in gateway is explicitly enabled.
 */
export function buildKnowledgePackPromptContext(rawQuery: string, screenContext: string): string {
  const lower = (rawQuery || '').toLowerCase();
  const currentEntry = detectCurrentEntry(screenContext);
  const scored = UNISOCIETY_KNOWLEDGE_PACK.map((entry) => ({
    entry,
    score: scoreEntryMatch(entry, lower) + (currentEntry?.id === entry.id ? 2 : 0),
  }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  const selected = scored.length > 0 ? scored.map((s) => s.entry) : currentEntry ? [currentEntry] : [];
  if (selected.length === 0) return '';

  return [
    '=== ZONE B CURATED UNISOCIETY KNOWLEDGE PACK (READ-ONLY) ===',
    ...selected.map((e) => `- ${e.labelTh} (${e.labelEn}): ${e.summaryTh} วิธีใช้: ${e.howToTh}`),
    `- หากถามถึงฟีเจอร์หรือการซิงค์ที่ยังไม่เสร็จ ให้ตอบว่า "${PINK_TIKKY_CONSTITUTION.wipMessageTh}"`,
  ].join('\n');
}
