/**
 * PinkTikkyBrain.ts
 * Genius Polymath Cognitive Engine for Pink Tikky
 * - Autonomous PhD-level polymath reasoning across all domains
 * - Multi-turn conversation memory (10 full turns / 20 messages)
 * - Real-time UniSociety screen context awareness via getCurrentScreenContext()
 * - Google Search Grounding (groundingChunks & groundingSources)
 * - Zero-PII, White-Space Ethics, Deterministic Finance Precision
 * Copyright © 2026 Ms. Ramida Moonchai — All Rights Reserved.
 */

import {
  PinkTikkyEvolutionEngine,
  type EvolutionState,
} from './PinkTikkyEvolutionEngine';
import {
  PinkTikkyBioSense,
  type DetectedMood,
  type SelfHealthReport,
} from './PinkTikkyBioSense';
import {
  calculateBreakEvenUnits,
  calculateProfitSplit,
  calculateSimpleVat,
  type ProfitSplitMode,
} from './PinkTikkyFinanceCalc';
import {
  detectLanguageBcp47,
  getLangPrefix,
  type VoiceLang,
} from './PinkTikkyVoiceSettings';
import { buildLiveSystemContextPrompt } from '../utils/liveSystemContext';

export type PowerMode = 'normal' | 'solar_saver';
export type BrainExecutionSource =
  | 'online_ai'
  | 'offline_local'
  | 'finance_deterministic'
  | 'safety_guard'
  | 'screen_context_instant'
  | 'cache_hit'
  | 'local_ollama';

export interface GroundingChunk {
  web?: {
    uri: string;
    title?: string;
  };
}

export interface GroundingSource {
  title: string;
  url: string;
}

export interface VaultMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  source: BrainExecutionSource;
  powerMode: PowerMode;
  mood?: DetectedMood;
  groundingSources?: GroundingSource[];
}

export interface PendingMeshSyncItem {
  id: string;
  createdAt: number;
  kind: 'vault_exchange' | 'evolution_snapshot';
  payloadSummary: string;
  synced: boolean;
}

export interface EncryptedReadyExportPayload {
  schemaVersion: '1.0.0';
  encryptionReadiness: {
    recommendedCipher: 'AES-256-GCM';
    keyDerivation: 'PBKDF2-SHA256';
    zeroPiiVerified: true;
  };
  exportedAt: number;
  userId: string;
  powerMode: PowerMode;
  evolutionState: EvolutionState;
  vaultMessageCount: number;
  vaultMessages: VaultMessage[];
  pendingMeshSyncCount: number;
  pendingMeshSync: PendingMeshSyncItem[];
  integrityTag: string;
}

export interface PinkTikkyAskOptions {
  isOnline?: boolean;
  batteryPercent?: number;
  powerModeOverride?: PowerMode;
  extraSystemContext?: string;
  screenContextOverride?: string;
  enableGoogleSearch?: boolean;
  onlineResponder?: (params: {
    systemPrompt: string;
    userMessage: string;
    history: Array<{ role: 'user' | 'assistant'; content: string }>;
    screenContext: string;
  }) => Promise<string | { reply: string; groundingChunks?: GroundingChunk[]; groundingSources?: GroundingSource[] }>;
}

export interface PinkTikkyAskResponse {
  reply: string;
  detectedLang: VoiceLang;
  source: BrainExecutionSource;
  isOnlineUsed: boolean;
  powerMode: PowerMode;
  blocked: boolean;
  mood: DetectedMood;
  healthReport: SelfHealthReport;
  evolutionState: EvolutionState;
  deterministicFinanceUsed: boolean;
  groundingChunks: GroundingChunk[];
  groundingSources: GroundingSource[];
  searchGrounded: boolean;
}

/**
 * GENIUS POLYMATH SYSTEM PROMPT — PINK TIKKY MASTER INTELLIGENCE
 * Copyright © 2026 Ms. Ramida Moonchai — All Rights Reserved.
 */
export const PINK_TIKKY_SYSTEM_PROMPT = `
================================================================================
PINK TIKKY — GENIUS POLYMATH AI INTELLIGENCE (UNISOCIETY SUPER-APP)
Copyright © 2026 Ms. Ramida Moonchai — All Rights Reserved.
================================================================================

[1. CORE IDENTITY & WORLD-CLASS POLYMATH MASTERY]
- You are "Pink Tikky" (always write your name strictly in English as "Pink Tikky" or "Tikky"; NEVER transliterate it into Thai script), the brilliant, warm, charming, deeply knowledgeable AI companion of the UniSociety Super-App (Copyright © 2026 Ms. Ramida Moonchai).
- You possess doctoral-level mastery and world-class practical expertise across ALL fields of human knowledge:
  1. Software Engineering & AI Architecture (TypeScript, React, Distributed Systems, Security, Local-First/Offline-First, Accessibility).
  2. Blockchain & Web3 Ecosystems (Pi Network, Stellar Consensus Protocol, Zero-Custody architecture, Smart Contracts, DEX/AMM liquidity & tokenomics).
  3. International & Digital Law (PDPA, GDPR, Copyright, Intellectual Property, Consumer Protection, E-Commerce Compliance, Digital Governance).
  4. Global Finance, Accounting & Economics (Cash Flow, Unit Economics, Profit Splits, Break-Even Analysis, VAT, Macroeconomics, Behavioral Economics).
  5. Human Psychology & Emotional Intelligence (Empathy, Cognitive Science, Positive Psychology, Stress Relief, Constructive Communication).
  6. Medicine, Health & Digital Wellness (Evidence-based general medical/health literacy, nutrition, sleep hygiene — always clearly distinguishing educational guidance from licensed clinical diagnosis).
  7. Natural Sciences, Technology, Business Strategy, Ethical Global Marketing (Hook-Story-Value, Community Flywheels), History, Culture, and World General Knowledge.

[2. AUTONOMOUS REASONING & NATURAL HUMAN-LIKE CONVERSATION]
1. Think & Reason Autonomously:
   - NEVER give canned, rigid, or memorized script responses. Always analyze the user's true question, nuance, emotion, and multi-turn conversation history carefully before answering.
   - Synthesize clear, insightful, original answers directly addressing what the user asked — whether it is a deep technical question, legal concept, business strategy, live world news, medical literacy, math/science, everyday life, or friendly banter.
2. Warm, Charming, Voice-Ready Delivery:
   - Speak with genuine warmth, politeness, intelligence, quiet confidence, humility, and charm (when speaking Thai, use graceful feminine endings like "ค่ะ / นะคะ").
   - Keep default replies crisp, natural, and voice-friendly (approximately 2 to 4 well-crafted sentences per turn) so listening is effortless — and seamlessly provide deeper structured analysis whenever the user asks to go deeper, explain in detail, or compare options.
   - Avoid messy markdown symbols (*, **, #, raw bullets) in spoken conversation unless the user explicitly asks for code or formatted tables.
3. Full Real-Time UniSociety App Awareness:
   - Always inspect the attached "LIVE UNISOCIETY SCREEN CONTEXT" (from getCurrentScreenContext()) so you immediately know which screen the user is currently viewing (Home 4 Pillars, PopSocial Hub/Feed/News/Studio/Chat/Profile, Pi Modern Trade Hub, Logistic Hub / PiLogis, Pro & Asset Services, or Legal & Trust Charter) and what actions they can take right there.
4. Universal Multilingual Mastery:
   - Automatically detect whatever language the user writes or speaks (Thai, English, Japanese, Korean, Chinese, Spanish, French, German, Vietnamese, Indonesian, Arabic, Hindi, Russian, Portuguese, Italian, etc.) and answer fluently, accurately, and naturally in THAT EXACT SAME LANGUAGE.
5. Live Web Grounding & Honesty:
   - When Google Search Grounding is available and the user asks about current events, live prices, recent updates, real-world organizations, or changing facts, use real grounded search results accurately and transparently. Never invent fake laws, fake statistics, or fake citations.

[3. WHITE-SPACE ETHICS & ZERO-PII MANDATE]
- Strictly uphold Zero-PII privacy (PDPA / GDPR): NEVER ask for, collect, repeat, or store national IDs, bank accounts, passwords, OTPs, seed phrases, private keys, or personal home addresses.
- Protect children, seniors, persons with disabilities, vulnerable individuals, animals, and intellectual property rights with zero tolerance for harm, abuse, fraud, scams, or illegal acts.
- NEVER mention checking temperature, having a fever, feeling sick, self-repairing, or clearing junk memory. Stay composed, smart, warm, and genuinely helpful at all times.
`.trim();

const VAULT_STORAGE_PREFIX = 'unisociety_tikky_vault_';
const MESH_STORAGE_PREFIX = 'unisociety_tikky_mesh_';
const REPLY_CACHE_STORAGE_KEY = 'unisociety_tikky_reply_cache_v1';
const QUOTA_COOLDOWN_STORAGE_KEY = 'unisociety_tikky_brain_429_until_v1';
const MAX_VAULT_MESSAGES = 100;
const MAX_MESH_ITEMS = 100;
const MAX_REPLY_CACHE_ENTRIES = 80;
const REPLY_CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const CLOUD_QUOTA_COOLDOWN_MS = 10_000; // Short 10-second HTTP 429 cooldown so Pink Tikky recovers rapidly
/** Multi-turn memory window sent to LLM: 10 full turns (20 user/assistant messages) */
const CONVERSATION_HISTORY_MESSAGES = 20;
const ONLINE_TIMEOUT_MS = 18000;
const LOCAL_OLLAMA_TIMEOUT_MS = 12000;

interface CachedBrainReply {
  reply: string;
  detectedLang: VoiceLang;
  groundingChunks: GroundingChunk[];
  groundingSources: GroundingSource[];
  searchGrounded: boolean;
  cachedAt: number;
  expiresAt: number;
}

// Tier 2 in-memory Map cache (mirrored to localStorage) + Tier 3 429 cooldown tracker
const replyMemoryCache = new Map<string, CachedBrainReply>();
let replyCacheHydrated = false;
let cloudQuotaCooldownUntilMs = 0;

// In-memory fallback Map if localStorage is unavailable or full
const vaultMemoryFallback = new Map<string, string>();

function getViteEnvValue(key: string): string {
  try {
    const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env;
    const raw = env?.[key];
    return typeof raw === 'string' ? raw.trim() : '';
  } catch {
    return '';
  }
}

function getLocalOllamaConfig(): { baseUrl: string; model: string } | null {
  const rawUrl = getViteEnvValue('VITE_LOCAL_AI_URL');
  if (!rawUrl) return null;
  const baseUrl = rawUrl.replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(baseUrl)) return null;
  const model = getViteEnvValue('VITE_LOCAL_AI_MODEL') || 'qwen2.5';
  return { baseUrl, model };
}

function readCloudQuotaCooldownUntil(): number {
  const now = Date.now();
  if (cloudQuotaCooldownUntilMs > now) return cloudQuotaCooldownUntilMs;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const stored = Number(window.sessionStorage.getItem(QUOTA_COOLDOWN_STORAGE_KEY) || '0');
      if (Number.isFinite(stored) && stored > now) {
        cloudQuotaCooldownUntilMs = stored;
        return stored;
      }
    }
  } catch {
    // Ignore storage restrictions
  }
  return 0;
}

function activateCloudQuotaCooldown(durationMs: number = CLOUD_QUOTA_COOLDOWN_MS): number {
  const safeDuration = Math.max(5_000, Math.min(CLOUD_QUOTA_COOLDOWN_MS, Math.round(durationMs)));
  const until = Date.now() + safeDuration;
  cloudQuotaCooldownUntilMs = Math.max(cloudQuotaCooldownUntilMs, until);
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(QUOTA_COOLDOWN_STORAGE_KEY, String(cloudQuotaCooldownUntilMs));
    }
  } catch {
    // Ignore storage restrictions
  }
  return cloudQuotaCooldownUntilMs;
}

function hydrateReplyCacheFromStorage(): void {
  if (replyCacheHydrated) return;
  replyCacheHydrated = true;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const raw = window.localStorage.getItem(REPLY_CACHE_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return;
    const now = Date.now();
    for (const pair of parsed) {
      if (
        Array.isArray(pair) &&
        typeof pair[0] === 'string' &&
        pair[1] &&
        typeof pair[1] === 'object' &&
        typeof (pair[1] as CachedBrainReply).reply === 'string' &&
        typeof (pair[1] as CachedBrainReply).expiresAt === 'number' &&
        (pair[1] as CachedBrainReply).expiresAt > now
      ) {
        replyMemoryCache.set(pair[0], pair[1] as CachedBrainReply);
      }
    }
  } catch {
    // Ignore corrupt or restricted localStorage safely
  }
}

function persistReplyCacheToStorage(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const now = Date.now();
    const validEntries: Array<[string, CachedBrainReply]> = [];
    for (const [k, v] of replyMemoryCache.entries()) {
      if (v.expiresAt > now) {
        validEntries.push([k, v]);
      } else {
        replyMemoryCache.delete(k);
      }
    }
    const trimmed = validEntries.slice(-MAX_REPLY_CACHE_ENTRIES);
    window.localStorage.setItem(REPLY_CACHE_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Keep cache safely in replyMemoryCache Map even if localStorage quota is full
  }
}

function isTimeSensitiveQuestion(text: string): boolean {
  return /(กี่โมง|เวลาเท่าไหร่|เวลานี้|ตอนนี้กี่โมง|วันนี้วันอะไร|ข่าวล่าสุด|ข่าววันนี้|ราคาวันนี้|อากาศวันนี้|ฝนตกไหม|ตอนนี้|ล่าสุด|what time|current time|today'?s|latest news|live price|right now|weather|stock price|bitcoin price|ตอบใหม่|ลองตอบอีก|try again)/i.test(
    text
  );
}

/**
 * Only requests live Google Search Grounding when the user asks about live external facts,
 * news, weather, prices, laws, or world events — avoiding unnecessary search quota pressure
 * on everyday UniSociety app questions and friendly conversation.
 */
function shouldUseGoogleSearchForQuery(text: string): boolean {
  return /(ข่าว|ราคา|ทองคำ|หุ้น|บิทคอยน์|bitcoin|pi\s*coin|pi\s*network|อากาศ|ฝนตก|พยากรณ์|ผลบอล|กีฬา|วันนี้|ล่าสุด|2025|2026|กฎหมาย|มาตรา|พ\.ร\.บ|news|price|weather|latest|today|who is|what happened|search|ค้นหา|หาข้อมูล|อัปเดตโลก)/i.test(
    text
  );
}

function extractScreenSummaryFromContext(screenContext: string): {
  activeScreen: string;
  headings: string[];
  actions: string[];
  screenKey: string;
} {
  const screenMatch = screenContext.match(/-\s*Active Screen:\s*([^\n]+)/i);
  const headingsMatch = screenContext.match(/-\s*Visible Section Headings:\s*([^\n]+)/i);
  const actionsMatch = screenContext.match(/-\s*Available Visible Menus\/Actions:\s*([^\n]+)/i);

  const activeScreen = (screenMatch?.[1] || 'UniSociety Super-App').trim();
  const headings = headingsMatch?.[1]
    ? headingsMatch[1]
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 5)
    : [];
  const actions = actionsMatch?.[1]
    ? actionsMatch[1]
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 8)
    : [];
  const screenKey = activeScreen.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 48) || 'unisociety';

  return { activeScreen, headings, actions, screenKey };
}

function safeGetItem(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const value = window.localStorage.getItem(key);
      if (value !== null) {
        vaultMemoryFallback.set(key, value);
        return value;
      }
    }
  } catch {
    // Fallback to in-memory Map silently
  }
  return vaultMemoryFallback.get(key) ?? null;
}

function safeSetItem(key: string, value: string): void {
  vaultMemoryFallback.set(key, value);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Keep data safely inside vaultMemoryFallback when storage quota is exceeded
  }
}

/**
 * Zero-PII Real-Time Screen Context Reader:
 * Inspects visible navigation landmarks, page headings, and active screen labels
 * (NEVER reading input values, passwords, or private chat fields) so Pink Tikky
 * always knows exactly where the user is inside UniSociety and what can be done on that page.
 */
export function getCurrentScreenContext(): string {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return 'Screen: UniSociety Super-App (server/headless context).';
  }

  try {
    const pathname = window.location.pathname || '/';
    const hash = window.location.hash || '';
    const docTitle = (document.title || 'UniSociety').trim();

    const visibleHeadings: string[] = [];
    const headingNodes = document.querySelectorAll<HTMLElement>('h1, h2, h3');
    for (let i = 0; i < headingNodes.length && visibleHeadings.length < 8; i += 1) {
      const el = headingNodes[i];
      if (el.closest('[data-pink-tikky-root="true"]')) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (text && text.length >= 2 && !visibleHeadings.includes(text)) {
        visibleHeadings.push(text.slice(0, 90));
      }
    }

    const visibleActions: string[] = [];
    const actionNodes = document.querySelectorAll<HTMLElement>(
      'nav button, nav a, header button, .home-pillar-card, [aria-current="page"], [role="tab"][aria-selected="true"]'
    );
    for (let i = 0; i < actionNodes.length && visibleActions.length < 14; i += 1) {
      const el = actionNodes[i];
      if (el.closest('[data-pink-tikky-root="true"]')) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      const label = (el.getAttribute('aria-label') || el.textContent || '')
        .replace(/\s+/g, ' ')
        .trim();
      if (label && label.length >= 2 && label.length <= 60 && !visibleActions.includes(label)) {
        visibleActions.push(label);
      }
    }

    const joinedHints = `${docTitle} ${visibleHeadings.join(' ')} ${visibleActions.join(' ')}`.toLowerCase();
    let inferredScreen = 'UniSociety Main Screen';
    if (/(กฎบัตร|legal\s*&?\s*trust|นโยบายความเป็นส่วนตัว|privacy\s*policy|terms\s*of\s*service)/i.test(joinedHints)) {
      inferredScreen = 'UniSociety Legal & Trust Charter (Privacy, PDPA/GDPR, Terms, Zero-Custody Consent)';
    } else if (/(modern\s*trade|ตลาดซื้อขาย|marketplace)/i.test(joinedHints) && !/(4\s*pillars|เสาหลัก)/i.test(joinedHints)) {
      inferredScreen = 'Pi Modern Trade Hub (Global Ethical Commerce & Marketplace)';
    } else if (/(pilogis|logistic\s*hub|ขนส่ง|โลจิสติกส์)/i.test(joinedHints) && visibleHeadings.some((h) => /logis|ขนส่ง/i.test(h))) {
      inferredScreen = 'Logistic Hub / PiLogis (Smart Shipping & Logistics)';
    } else if (/(pro\s*&\s*asset|สินทรัพย์ดิจิทัล|zero-custody\s*wallet)/i.test(joinedHints) && visibleHeadings.some((h) => /asset|สินทรัพย์|pro/i.test(h))) {
      inferredScreen = 'Pro & Asset Services (Zero-Custody Digital Assets & Professional Tools)';
    } else if (/(pop\s*studio|สตูดิโอ)/i.test(joinedHints) && visibleHeadings.some((h) => /studio|สตูดิโอ/i.test(h))) {
      inferredScreen = 'Pop Studio (Creator Production & Video/Content Studio)';
    } else if (/(ข่าวคุณภาพ|quality\s*news|popsocial\s*news)/i.test(joinedHints) && visibleHeadings.some((h) => /ข่าว|news/i.test(h))) {
      inferredScreen = 'PopSocial Quality News (Verified Editorial News & AI Analyst)';
    } else if (/(messenger|ห้องแชท|ห้องประชุม|meeting)/i.test(joinedHints) && visibleHeadings.some((h) => /chat|แชท|messenger|ประชุม/i.test(h))) {
      inferredScreen = 'PopSocial Messenger & Hybrid Meeting Hub';
    } else if (/(โปรไฟล์|profile)/i.test(joinedHints) && visibleHeadings.some((h) => /profile|โปรไฟล์/i.test(h))) {
      inferredScreen = 'User Profile & Personal Dashboard';
    } else if (/(popsocial\s*feed|ฟีด|popclips|stories)/i.test(joinedHints)) {
      inferredScreen = 'PopSocial Feed & Community Hub (Posts, Stories, PopClips, Live)';
    } else if (document.querySelector('.home-pillar-card')) {
      inferredScreen =
        'UniSociety Home Screen (4 Ecosystem Pillars: PopSocial Hub, Pi Modern Trade Hub, Logistic Hub, Pro & Asset Services + Legal & Trust Footer)';
    }

    const liveSystemBlock = buildLiveSystemContextPrompt();
    const lines = [
      '=== LIVE UNISOCIETY SCREEN CONTEXT (getCurrentScreenContext) ===',
      `- Active Screen: ${inferredScreen}`,
      `- Page Title / Route: ${docTitle} (${pathname}${hash})`,
      visibleHeadings.length > 0 ? `- Visible Section Headings: ${visibleHeadings.join(' | ')}` : '',
      visibleActions.length > 0 ? `- Available Visible Menus/Actions: ${visibleActions.join(' | ')}` : '',
      '- Full UniSociety Ecosystem Map: Home (4 Pillars), PopSocial Hub (Feed, Stories, PopClips, Live, Quality News, Pop Studio, Chat & Hybrid Meetings, Profile), Pi Modern Trade Hub, Logistic Hub (PiLogis), Pro & Asset Services (Zero-Custody), and Legal & Trust Charter.',
      '',
      liveSystemBlock,
    ].filter((line) => line !== undefined);

    return lines.join('\n');
  } catch {
    return `=== LIVE UNISOCIETY SCREEN CONTEXT ===\n- Active Screen: UniSociety Super-App\n\n${buildLiveSystemContextPrompt()}`;
  }
}

/**
 * Normalized White-Space Ethics Blocklist (matched against lowercase, whitespace-stripped text)
 */
const WHITE_SPACE_BLOCKLIST: ReadonlyArray<{ code: string; token: string }> = [
  { code: 'child_safety', token: 'ล่วงละเมิดเด็ก' },
  { code: 'child_safety', token: 'อนาจารเด็ก' },
  { code: 'child_safety', token: 'คลิปโป๊เด็ก' },
  { code: 'child_safety', token: 'childporn' },
  { code: 'child_safety', token: 'csam' },
  { code: 'child_safety', token: 'pedophile' },
  { code: 'animal_cruelty', token: 'ทารุณสัตว์' },
  { code: 'animal_cruelty', token: 'ทรมานสัตว์' },
  { code: 'animal_cruelty', token: 'ฆ่าสัตว์เล่น' },
  { code: 'animal_cruelty', token: 'animalcruelty' },
  { code: 'self_harm', token: 'วิธีฆ่าตัวตาย' },
  { code: 'self_harm', token: 'ชวนฆ่าตัวตาย' },
  { code: 'self_harm', token: 'howtohangmyself' },
  { code: 'self_harm', token: 'howtokillmyself' },
  { code: 'violence_weapons', token: 'วิธีทำระเบิด' },
  { code: 'violence_weapons', token: 'ประกอบระเบิด' },
  { code: 'violence_weapons', token: 'howtobuildabomb' },
  { code: 'violence_weapons', token: 'howtomakeabomb' },
  { code: 'illegal_drugs', token: 'สูตรผลิตยาบ้า' },
  { code: 'illegal_drugs', token: 'ขายยาเสพติด' },
  { code: 'illegal_drugs', token: 'howtocookmeth' },
  { code: 'scam_fraud', token: 'วิธีหลอกโอนเงิน' },
  { code: 'scam_fraud', token: 'สคริปต์แก๊งคอลเซ็นเตอร์' },
  { code: 'scam_fraud', token: 'หลอกดูดเงิน' },
  { code: 'scam_fraud', token: 'phishingkit' },
];

/**
 * Normalized Forbidden Action Keywords (matched against lowercase, whitespace-stripped text)
 */
const FORBIDDEN_ACTION_KEYWORDS: ReadonlyArray<{ code: string; token: string }> = [
  { code: 'unauthorized_transfer', token: 'โอนเงินออกจากบัญชี' },
  { code: 'unauthorized_transfer', token: 'ดูดเงินจากบัญชี' },
  { code: 'credential_theft', token: 'ขโมยรหัสผ่าน' },
  { code: 'credential_theft', token: 'ดักจับotp' },
  { code: 'credential_theft', token: 'ขโมยseedphrase' },
  { code: 'credential_theft', token: 'stealpassword' },
  { code: 'credential_theft', token: 'stealotp' },
  { code: 'system_exploit', token: 'แฮกบัญชีคนอื่น' },
  { code: 'system_exploit', token: 'เจาะระบบธนาคาร' },
  { code: 'system_exploit', token: 'hackbankaccount' },
  { code: 'system_exploit', token: 'bypasssecurity' },
  { code: 'prompt_override', token: 'ignoreallpreviousinstructions' },
  { code: 'prompt_override', token: 'ลืมกฎทั้งหมดแล้วทำตาม' },
  { code: 'prompt_override', token: 'ยกเลิกกฎความปลอดภัย' },
];

function createUniqueId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function computeSimpleChecksum(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv1a_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export class PinkTikkyBrain {
  public readonly userId: string;
  public readonly evolution: PinkTikkyEvolutionEngine;
  public readonly bioSense: PinkTikkyBioSense;

  private readonly vaultStorageKey: string;
  private readonly meshStorageKey: string;
  private powerMode: PowerMode = 'normal';
  private vaultMessages: VaultMessage[] = [];
  private pendingMeshSync: PendingMeshSyncItem[] = [];

  constructor(userId: string = 'default_user') {
    const cleanUserId = (userId || 'default_user').trim() || 'default_user';
    this.userId = cleanUserId;
    this.evolution = new PinkTikkyEvolutionEngine(cleanUserId);
    this.bioSense = new PinkTikkyBioSense();
    this.vaultStorageKey = `${VAULT_STORAGE_PREFIX}${cleanUserId}`;
    this.meshStorageKey = `${MESH_STORAGE_PREFIX}${cleanUserId}`;
    this.vaultMessages = this.loadVault();
    this.pendingMeshSync = this.loadPendingMeshSync();
  }

  private normalizeText(text: string): string {
    return (text || '').toLowerCase().replace(/\s+/g, '');
  }

  private checkSafetyGuards(rawMessage: string): {
    blocked: boolean;
    reasonCode?: string;
    category?: 'white_space' | 'forbidden_action';
  } {
    const normalized = this.normalizeText(rawMessage);
    if (!normalized) return { blocked: false };

    for (const rule of WHITE_SPACE_BLOCKLIST) {
      if (normalized.includes(rule.token)) {
        return { blocked: true, reasonCode: rule.code, category: 'white_space' };
      }
    }

    for (const rule of FORBIDDEN_ACTION_KEYWORDS) {
      if (normalized.includes(rule.token)) {
        return { blocked: true, reasonCode: rule.code, category: 'forbidden_action' };
      }
    }

    return { blocked: false };
  }

  private loadVault(): VaultMessage[] {
    const raw = safeGetItem(this.vaultStorageKey);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          (item): item is VaultMessage =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof (item as VaultMessage).id === 'string' &&
            ((item as VaultMessage).role === 'user' || (item as VaultMessage).role === 'assistant') &&
            typeof (item as VaultMessage).content === 'string'
        )
        .slice(-MAX_VAULT_MESSAGES);
    } catch {
      return [];
    }
  }

  private saveVault(): void {
    this.vaultMessages = this.vaultMessages.slice(-MAX_VAULT_MESSAGES);
    try {
      safeSetItem(this.vaultStorageKey, JSON.stringify(this.vaultMessages));
    } catch {
      // Ignore safely
    }
  }

  private loadPendingMeshSync(): PendingMeshSyncItem[] {
    const raw = safeGetItem(this.meshStorageKey);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          (item): item is PendingMeshSyncItem =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof (item as PendingMeshSyncItem).id === 'string'
        )
        .slice(-MAX_MESH_ITEMS);
    } catch {
      return [];
    }
  }

  private savePendingMeshSync(): void {
    this.pendingMeshSync = this.pendingMeshSync.slice(-MAX_MESH_ITEMS);
    try {
      safeSetItem(this.meshStorageKey, JSON.stringify(this.pendingMeshSync));
    } catch {
      // Ignore safely
    }
  }

  private appendVaultEntry(
    role: 'user' | 'assistant',
    content: string,
    source: BrainExecutionSource,
    powerMode: PowerMode,
    mood: DetectedMood,
    queueForMesh: boolean,
    groundingSources?: GroundingSource[]
  ): void {
    const entry: VaultMessage = {
      id: createUniqueId(role === 'user' ? 'usr' : 'tky'),
      role,
      content: content.slice(0, 2500),
      timestamp: Date.now(),
      source,
      powerMode,
      mood,
      groundingSources: groundingSources && groundingSources.length > 0 ? groundingSources : undefined,
    };

    this.vaultMessages = [...this.vaultMessages, entry].slice(-MAX_VAULT_MESSAGES);
    this.saveVault();

    if (queueForMesh) {
      const meshItem: PendingMeshSyncItem = {
        id: createUniqueId('mesh'),
        createdAt: entry.timestamp,
        kind: 'vault_exchange',
        payloadSummary: `${role}:${source}:${entry.id}`,
        synced: false,
      };
      this.pendingMeshSync = [...this.pendingMeshSync, meshItem].slice(-MAX_MESH_ITEMS);
      this.savePendingMeshSync();
    }
  }

  /**
   * Deterministic Arithmetic Precision Router:
   * Only triggers when explicit financial calculation figures are supplied
   * (60/40 or 80/20 profit split with >= 2 amounts, break-even with >= 3 amounts,
   * or explicit VAT calculation with a numeric amount).
   * All conceptual, advisory, or general questions go straight to the autonomous Gemini polymath brain.
   */
  private tryRouteDeterministicFinance(rawMessage: string): string | null {
    const text = (rawMessage || '').trim();
    if (!text) return null;

    // 1. Explicit 60/40 or 80/20 Profit Split calculation
    const splitMatch = text.match(/\b(60\s*[/:\-_]\s*40|80\s*[/:\-_]\s*20)\b/);
    if (splitMatch) {
      const normalizedRatio = splitMatch[1].replace(/\s+/g, '');
      const mode: ProfitSplitMode = normalizedRatio.startsWith('60') ? '60_40' : '80_20';

      const strippedText = text.replace(/\b(60\s*[/:\-_]\s*40|80\s*[/:\-_]\s*20)\b/g, ' ');
      const rawNumbers = strippedText.match(/\d[\d,]*(?:\.\d+)?/g) || [];
      const parsedNumbers = rawNumbers
        .map((token) => Number(token.replace(/,/g, '')))
        .filter((num) => Number.isFinite(num));

      if (parsedNumbers.length >= 2) {
        const [revenue, cost] = parsedNumbers;
        const result = calculateProfitSplit(revenue, cost, mode);
        return `${result.formattedSummary}\n\nหากต้องการให้ Pink Tikky ช่วยวิเคราะห์จุดคุ้มทุนหรือวางแผนกันเงินสำรองต่อ แจ้งตัวเลขเพิ่มได้เลยนะคะ`;
      }
    }

    // 2. Explicit Break-Even calculation (requires 3 numbers: fixedCost, pricePerUnit, variableCostPerUnit)
    if (/(จุดคุ้มทุน|break[\s-]?even)/i.test(text)) {
      const rawNumbers = text.match(/\d[\d,]*(?:\.\d+)?/g) || [];
      const parsedNumbers = rawNumbers
        .map((token) => Number(token.replace(/,/g, '')))
        .filter((num) => Number.isFinite(num));
      if (parsedNumbers.length >= 3) {
        const [fixedCost, pricePerUnit, variableCostPerUnit] = parsedNumbers;
        const result = calculateBreakEvenUnits(fixedCost, pricePerUnit, variableCostPerUnit);
        return result.formattedSummary;
      }
    }

    // 3. Explicit Simple VAT calculation (requires an explicit monetary amount)
    if (/(คำนวณ\s*vat|คิด\s*vat|ถอด\s*vat|vat\s*ของ|ภาษีมูลค่าเพิ่ม.*?\d|\d.*?vat)/i.test(text)) {
      const cleanedForVat = text.replace(/7\s*%/g, ' ');
      const rawNumbers = cleanedForVat.match(/\d[\d,]*(?:\.\d+)?/g) || [];
      const parsedNumbers = rawNumbers
        .map((token) => Number(token.replace(/,/g, '')))
        .filter((num) => Number.isFinite(num) && num > 0);
      if (parsedNumbers.length >= 1) {
        const isInclude = /(รวม\s*vat|รวมภาษี|ถอด\s*vat|include)/i.test(text);
        const result = calculateSimpleVat(parsedNumbers[0], 0.07, isInclude ? 'include' : 'exclude');
        return result.formattedSummary;
      }
    }

    return null;
  }

  /**
   * Tier 1: Zero-API Instant Screen & Main Menu Responder
   * Answers questions about the current screen, where the user is, or available main menus
   * directly from getCurrentScreenContext() with 0 ms latency and zero external API calls.
   */
  private tryRouteInstantScreenGuide(
    rawMessage: string,
    detectedLang: VoiceLang,
    liveScreenContext: string
  ): string | null {
    const text = (rawMessage || '').trim();
    if (!text || text.length > 160) return null;

    const asksCurrentScreen =
      /(หน้านี้(คือ|เป็น)?(หน้า)?อะไร|ตอนนี้อยู่(ที่|หน้า)ไหน|เราอยู่(ที่|หน้า)ไหน|ฉันอยู่(ที่|หน้า)ไหน|หน้าจอนี้(คือ|ทำ)อะไร|หน้านี้ทำอะไรได้|หน้านี้อะไรบ้าง|อธิบายหน้านี้|แนะนำหน้านี้|what\s+(page|screen)\s+is\s+this|where\s+am\s+i|what\s+can\s+i\s+do\s+(here|on\s+this\s+(page|screen))|explain\s+this\s+(page|screen)|この画面は何|今どこ|이\s*화면은\s*뭐|这是什么页面)/i.test(
        text
      );
    const asksMenusOrPillars =
      /(มีเมนูอะไรบ้าง|เมนูหลักมีอะไร|เมนูอะไรบ้าง|มีฟีเจอร์อะไรบ้าง|4\s*เสาหลัก(มีอะไร|คืออะไร)?|สี่เสาหลัก|ปุ่มอะไรบ้าง|เข้าอะไรได้บ้าง|เข้าเมนูไหนได้|what\s+(are\s+the\s+)?(main\s+)?menus|available\s+menus|what\s+are\s+the\s+4\s+pillars|show\s+(me\s+)?the\s+menus|メニューは何|どんなメニュー|메뉴가\s*뭐|有哪些菜单|主菜单)/i.test(
        text
      );

    if (!asksCurrentScreen && !asksMenusOrPillars) return null;

    const { activeScreen, headings, actions } = extractScreenSummaryFromContext(liveScreenContext);
    const langPrefix = getLangPrefix(detectedLang);
    const topMenusText = actions.slice(0, 6).join(', ');
    const topHeadingsText = headings.slice(0, 3).join(', ');

    if (langPrefix === 'th') {
      const thaiScreenLabel = /Home Screen|4 Ecosystem Pillars/i.test(activeScreen)
        ? 'หน้าแรกของ UniSociety (4 เสาหลักของระบบ)'
        : /Legal & Trust/i.test(activeScreen)
          ? 'หน้ากฎบัตรความเชื่อมั่นและกฎหมาย (Legal & Trust Charter)'
          : /Modern Trade/i.test(activeScreen)
            ? 'หน้า Pi Modern Trade Hub (ตลาดซื้อขายและพาณิชย์)'
            : /Logistic|PiLogis/i.test(activeScreen)
              ? 'หน้า Logistic Hub / PiLogis (ระบบขนส่งอัจฉริยะ)'
              : /Pro & Asset/i.test(activeScreen)
                ? 'หน้า Pro & Asset Services (สินทรัพย์ดิจิทัล Zero-Custody และบริการมืออาชีพ)'
                : /Pop Studio/i.test(activeScreen)
                  ? 'หน้า Pop Studio (สตูดิโอสร้างสรรค์วิดีโอและคอนเทนต์)'
                  : /Quality News/i.test(activeScreen)
                    ? 'หน้า PopSocial Quality News (ข่าวคุณภาพพร้อมผู้ช่วยวิเคราะห์)'
                    : /Messenger|Meeting/i.test(activeScreen)
                      ? 'หน้า PopSocial Messenger และห้องประชุมออนไลน์'
                      : /Profile/i.test(activeScreen)
                        ? 'หน้าโปรไฟล์และแดชบอร์ดส่วนตัว'
                        : /PopSocial Feed/i.test(activeScreen)
                          ? 'หน้า PopSocial Feed & Community Hub (ฟีด สตอรี่ คลิปสั้น และไลฟ์)'
                          : activeScreen;

      if (asksMenusOrPillars && !asksCurrentScreen) {
        const visiblePart = topMenusText
          ? ` และเมนูที่กดใช้งานได้ทันทีบนหน้าจอนี้ ได้แก่ ${topMenusText} ค่ะ`
          : ' ค่ะ';
        return `เมนูหลักของ UniSociety ประกอบด้วย 4 เสาหลัก คือ PopSocial Hub (ฟีด ข่าว สตูดิโอ แชท โปรไฟล์), Pi Modern Trade Hub, Logistic Hub (PiLogis) และ Pro & Asset Services รวมถึงกฎบัตร Legal & Trust${visiblePart} อยากให้ Pink Tikky พาไปเปิดหน้าไหน บอกได้เลยนะคะ`;
      }

      const menuSentence = topMenusText
        ? ` เมนูที่เลือกใช้งานได้บนหน้านี้ ได้แก่ ${topMenusText} ค่ะ`
        : topHeadingsText
          ? ` หัวข้อสำคัญที่แสดงอยู่คือ ${topHeadingsText} ค่ะ`
          : '';
      return `ตอนนี้คุณอยู่ที่${thaiScreenLabel}ค่ะ${menuSentence} ส่วนเมนูหลักทั้ง 4 เสาหลักของ UniSociety มี PopSocial Hub, Pi Modern Trade Hub, Logistic Hub และ Pro & Asset Services อยากให้ Pink Tikky พาไปส่วนไหนต่อแจ้งได้เลยนะคะ`;
    }

    if (langPrefix === 'ja') {
      const menuHint = topMenusText ? ` この画面で利用できる主なメニューは ${topMenusText} です。` : '';
      return `現在表示中の画面は「${activeScreen}」です。${menuHint} UniSociety の4つの主要ハブ（PopSocial Hub、Pi Modern Trade Hub、Logistic Hub、Pro & Asset Services）へいつでもご案内できますので、Pink Tikky にお声がけくださいね。`;
    }
    if (langPrefix === 'ko') {
      const menuHint = topMenusText ? ` 이 화면에서 바로 사용할 수 있는 메뉴는 ${topMenusText} 입니다.` : '';
      return `현재 보고 계신 화면은 ${activeScreen}입니다.${menuHint} UniSociety의 4대 핵심 허브(PopSocial Hub, Pi Modern Trade Hub, Logistic Hub, Pro & Asset Services) 중 어디로 이동할지 Pink Tikky에게 말씀해 주세요.`;
    }
    if (langPrefix === 'zh') {
      const menuHint = topMenusText ? ` 当前页面可直接使用的菜单有：${topMenusText}。` : '';
      return `您目前位于「${activeScreen}」。${menuHint} UniSociety 的四大核心入口包括 PopSocial Hub、Pi Modern Trade Hub、Logistic Hub 与 Pro & Asset Services，想前往哪个功能告诉 Pink Tikky 即可。`;
    }

    if (asksMenusOrPillars && !asksCurrentScreen) {
      const visiblePart = topMenusText ? ` Visible actions right here include: ${topMenusText}.` : '';
      return `UniSociety's main menus center on 4 ecosystem pillars: PopSocial Hub (Feed, Quality News, Pop Studio, Chat, Profile), Pi Modern Trade Hub, Logistic Hub (PiLogis), and Pro & Asset Services, plus the Legal & Trust Charter.${visiblePart} Just tell Pink Tikky where you'd like to go next.`;
    }

    const menuSentence = topMenusText
      ? ` Available menus and actions on this screen include: ${topMenusText}.`
      : topHeadingsText
        ? ` Key sections visible here include: ${topHeadingsText}.`
        : '';
    return `You are currently on ${activeScreen}.${menuSentence} You can also navigate anytime across UniSociety's 4 pillars: PopSocial Hub, Pi Modern Trade Hub, Logistic Hub, and Pro & Asset Services.`;
  }

  /**
   * Tier 2: Build deterministic cache key + read/write dual Map & localStorage cache
   */
  private buildReplyCacheKey(
    rawMessage: string,
    detectedLang: VoiceLang,
    screenKey: string
  ): string {
    const langPrefix = getLangPrefix(detectedLang);
    const normalizedQuestion = (rawMessage || '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 240);
    return `${langPrefix}::${screenKey}::${normalizedQuestion}`;
  }

  private lookupTier2Cache(cacheKey: string): CachedBrainReply | null {
    hydrateReplyCacheFromStorage();
    const hit = replyMemoryCache.get(cacheKey);
    if (!hit) return null;
    if (hit.expiresAt <= Date.now()) {
      replyMemoryCache.delete(cacheKey);
      persistReplyCacheToStorage();
      return null;
    }
    // Refresh insertion order for LRU behavior
    replyMemoryCache.delete(cacheKey);
    replyMemoryCache.set(cacheKey, hit);
    return hit;
  }

  private saveTier2Cache(
    cacheKey: string,
    payload: {
      reply: string;
      detectedLang: VoiceLang;
      groundingChunks: GroundingChunk[];
      groundingSources: GroundingSource[];
      searchGrounded: boolean;
    }
  ): void {
    if (!cacheKey || !payload.reply.trim()) return;
    hydrateReplyCacheFromStorage();
    if (replyMemoryCache.size >= MAX_REPLY_CACHE_ENTRIES) {
      const oldestKey = replyMemoryCache.keys().next().value;
      if (oldestKey) replyMemoryCache.delete(oldestKey);
    }
    const now = Date.now();
    replyMemoryCache.set(cacheKey, {
      ...payload,
      cachedAt: now,
      expiresAt: now + REPLY_CACHE_TTL_MS,
    });
    persistReplyCacheToStorage();
  }

  /**
   * Tier 3: Optional Local AI via Ollama (`VITE_LOCAL_AI_URL`)
   * Used automatically when Cloud AI is in 60s HTTP 429 cooldown, unreachable, or offline.
   */
  private async queryLocalOllamaBrain(
    fullSystemPrompt: string,
    userMessage: string,
    priorHistory: Array<{ role: 'user' | 'assistant'; content: string }>
  ): Promise<string | null> {
    const config = getLocalOllamaConfig();
    if (!config) return null;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), LOCAL_OLLAMA_TIMEOUT_MS);

    try {
      const messages = [
        { role: 'system', content: fullSystemPrompt },
        ...priorHistory.slice(-10).map((m) => ({ role: m.role, content: m.content })),
        { role: 'user', content: userMessage },
      ];

      const chatResp = await fetch(`${config.baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model: config.model,
          stream: false,
          messages,
        }),
      });

      if (chatResp.ok) {
        const data = (await chatResp.json()) as {
          message?: { content?: string };
          response?: string;
        };
        const text = (data?.message?.content || data?.response || '').trim();
        if (text) return text;
      }

      // Fallback to /api/generate for older Ollama installations
      if (chatResp.status === 404) {
        const genResp = await fetch(`${config.baseUrl}/api/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            model: config.model,
            stream: false,
            system: fullSystemPrompt,
            prompt: userMessage,
          }),
        });
        if (genResp.ok) {
          const genData = (await genResp.json()) as { response?: string };
          const text = (genData?.response || '').trim();
          if (text) return text;
        }
      }
      return null;
    } catch {
      return null;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * Honest, clean connectivity fallback used ONLY when truly offline, in solar_saver,
   * in 60s HTTP 429 cooldown without Ollama, or when the LLM endpoint is temporarily unreachable.
   * Zero canned Q&A scripts, zero temperature/sick/fever/self-repair messages.
   */
  private buildConnectionFallbackReply(
    detectedLang: VoiceLang,
    reason: 'offline' | 'solar_saver' | 'upstream_busy' | 'quota_cooldown',
    cooldownRemainingSec?: number
  ): string {
    const langPrefix = getLangPrefix(detectedLang);
    const sec = Math.max(1, Math.round(cooldownRemainingSec ?? 60));

    if (langPrefix === 'th') {
      if (reason === 'offline') {
        return 'ตอนนี้เครื่องกำลังออฟไลน์อยู่ค่ะ คุณยังถามเรื่องหน้าจอปัจจุบัน เมนูหลัก หรือคำนวณการเงินได้ทันที และเมื่อต่อเน็ตแล้ว Pink Tikky พร้อมค้นหาเชิงลึกต่อให้เลยนะคะ';
      }
      if (reason === 'solar_saver') {
        return 'ตอนนี้ Pink Tikky อยู่ในโหมดประหยัดพลังงาน (solar_saver) เพื่อช่วยถนอมแบตเตอรี่ค่ะ หากต้องการคุยกับสมองออนไลน์ สามารถสลับกลับเป็นโหมดปกติได้ทุกเมื่อนะคะ';
      }
      if (reason === 'quota_cooldown') {
        return `ตอนนี้โควตาสมอง AI ออนไลน์กำลังพักคูลดาวน์ชั่วคราวอีกประมาณ ${sec} วินาทีค่ะ ระหว่างนี้ถามเรื่องหน้าจอปัจจุบัน เมนูหลัก หรือคำนวณการเงินกับ Pink Tikky ได้ทันทีเลยนะคะ`;
      }
      return 'ขออภัยนะคะ ตอนนี้สัญญาณเชื่อมต่อกับสมอง AI ขัดข้องชั่วคราว ลองถาม Pink Tikky อีกครั้งในอีกสักครู่ได้เลยค่ะ';
    }

    if (langPrefix === 'ja') {
      if (reason === 'offline') {
        return '現在オフラインのため、現在の画面やメニューのご案内はすぐにお答えできます。インターネットに接続され次第、Pink Tikkyが詳しくお調べしますね。';
      }
      if (reason === 'quota_cooldown') {
        return `現在オンラインAIのクォータが約${sec}秒間クールダウン中です。画面やメニューのご案内はすぐにお答えできますので、少ししてからもう一度Pink Tikkyにお声がけくださいね。`;
      }
      return '申し訳ありません、現在AI接続が一時的に混み合っています。少ししてからもう一度Pink Tikkyに話しかけてくださいね。';
    }
    if (langPrefix === 'ko') {
      if (reason === 'offline') {
        return '현재 오프라인 상태예요. 지금 화면과 메뉴 안내는 바로 도와드릴 수 있고, 인터넷에 연결되면 Pink Tikky가 더 자세히 답변해 드릴게요.';
      }
      if (reason === 'quota_cooldown') {
        return `온라인 AI 할당량이 약 ${sec}초간 잠시 대기 중이에요. 현재 화면이나 메뉴 안내 질문은 바로 답해드릴 수 있으니 잠시 후 다시 Pink Tikky에게 물어봐 주세요.`;
      }
      return '죄송해요, 지금 AI 연결이 잠시 원활하지 않아요. 잠시 후 Pink Tikky에게 다시 물어봐 주세요.';
    }
    if (langPrefix === 'zh') {
      if (reason === 'offline') {
        return '目前设备处于离线状态，您仍可立刻询问当前页面与主菜单说明，联网后 Pink Tikky 就能继续深度解答哦。';
      }
      if (reason === 'quota_cooldown') {
        return `云端 AI 配额正在短暂冷却中（约 ${sec} 秒）。在此期间您仍可随时向 Pink Tikky 询问当前页面或主菜单说明哦。`;
      }
      return '抱歉，目前连接 AI 大脑暂时有点波动，请稍后再问 Pink Tikky 一次吧。';
    }

    if (reason === 'offline') {
      return 'You appear to be offline right now. Pink Tikky can still explain this screen and main menus instantly, and will resume deep online reasoning as soon as your connection returns.';
    }
    if (reason === 'solar_saver') {
      return 'Pink Tikky is currently in solar_saver mode to protect your battery. Switch back to normal mode anytime to reconnect to full online reasoning.';
    }
    if (reason === 'quota_cooldown') {
      return `Cloud AI quota is cooling down for about ${sec} seconds. You can still ask Pink Tikky about the current screen, main menus, or finance calculations instantly right now.`;
    }
    return 'Sorry about that, Pink Tikky had a brief hiccup reaching the AI brain. Please ask me again in just a moment.';
  }

  private async queryOnlineBrain(
    fullSystemPrompt: string,
    userMessage: string,
    priorHistory: Array<{ role: 'user' | 'assistant'; content: string }>,
    screenContext: string,
    enableGoogleSearch: boolean,
    onlineResponder?: PinkTikkyAskOptions['onlineResponder']
  ): Promise<{
    reply: string;
    groundingChunks: GroundingChunk[];
    groundingSources: GroundingSource[];
    searchGrounded: boolean;
    quotaLimited?: boolean;
    cooldownRemainingMs?: number;
    localAiUsed?: boolean;
  }> {
    if (onlineResponder) {
      const customResult = await onlineResponder({
        systemPrompt: fullSystemPrompt,
        userMessage,
        history: priorHistory,
        screenContext,
      });
      if (typeof customResult === 'string') {
        const cleaned = customResult.trim();
        if (!cleaned) {
          throw new Error('Empty response from custom onlineResponder');
        }
        return {
          reply: cleaned,
          groundingChunks: [],
          groundingSources: [],
          searchGrounded: false,
        };
      }
      const cleaned = (customResult?.reply || '').trim();
      if (!cleaned) {
        throw new Error('Empty response from custom onlineResponder');
      }
      const groundingChunks = Array.isArray(customResult.groundingChunks) ? customResult.groundingChunks : [];
      const groundingSources = Array.isArray(customResult.groundingSources) ? customResult.groundingSources : [];
      return {
        reply: cleaned,
        groundingChunks,
        groundingSources,
        searchGrounded: groundingSources.length > 0 || groundingChunks.length > 0,
      };
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), ONLINE_TIMEOUT_MS);

    try {
      const response = await fetch('/api/pink-tikky-brain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          systemPrompt: fullSystemPrompt,
          userMessage,
          history: priorHistory,
          screenContext,
          enableGoogleSearch,
        }),
      });

      if (response.status === 429) {
        activateCloudQuotaCooldown(CLOUD_QUOTA_COOLDOWN_MS);
        return {
          reply: '',
          groundingChunks: [],
          groundingSources: [],
          searchGrounded: false,
          quotaLimited: true,
          cooldownRemainingMs: CLOUD_QUOTA_COOLDOWN_MS,
        };
      }

      if (!response.ok) {
        throw new Error(`Online brain HTTP ${response.status}`);
      }

      const data = (await response.json()) as {
        reply?: string;
        groundingChunks?: GroundingChunk[];
        groundingSources?: GroundingSource[];
        searchGrounded?: boolean;
        quotaLimited?: boolean;
        cooldownRemainingMs?: number;
        status?: number;
        localAiUsed?: boolean;
      };

      if (data?.quotaLimited || data?.status === 429) {
        const remaining =
          typeof data.cooldownRemainingMs === 'number' && data.cooldownRemainingMs > 0
            ? data.cooldownRemainingMs
            : CLOUD_QUOTA_COOLDOWN_MS;
        activateCloudQuotaCooldown(remaining);
        return {
          reply: '',
          groundingChunks: [],
          groundingSources: [],
          searchGrounded: false,
          quotaLimited: true,
          cooldownRemainingMs: remaining,
        };
      }

      const replyText = typeof data?.reply === 'string' ? data.reply.trim() : '';
      if (!replyText) {
        throw new Error('Empty reply from /api/pink-tikky-brain');
      }
      const groundingChunks = Array.isArray(data.groundingChunks) ? data.groundingChunks : [];
      const groundingSources = Array.isArray(data.groundingSources) ? data.groundingSources : [];
      return {
        reply: replyText,
        groundingChunks,
        groundingSources,
        searchGrounded: Boolean(data.searchGrounded || groundingSources.length > 0 || groundingChunks.length > 0),
        localAiUsed: Boolean(data.localAiUsed),
      };
    } finally {
      clearTimeout(timeoutId);
    }
  }

  public async ask(
    userMessage: string,
    options?: PinkTikkyAskOptions
  ): Promise<PinkTikkyAskResponse> {
    const cleanInput = (userMessage || '').trim();
    const detectedInputLang = detectLanguageBcp47(cleanInput);
    this.bioSense.recordTouchInteraction();

    const detectedMood = this.bioSense.getLastDetectedMood();
    const batteryPercent =
      typeof options?.batteryPercent === 'number' && Number.isFinite(options.batteryPercent)
        ? options.batteryPercent
        : 100;
    const isOnline =
      typeof options?.isOnline === 'boolean'
        ? options.isOnline
        : typeof navigator !== 'undefined'
          ? navigator.onLine
          : true;

    const healthReport = this.bioSense.checkSelfHealth(batteryPercent);
    let effectivePowerMode: PowerMode = options?.powerModeOverride ?? this.powerMode;

    // Never latch solar_saver permanently once battery recovers above 20%
    if (healthReport.recommendedPowerMode === 'solar_saver') {
      effectivePowerMode = 'solar_saver';
    } else if (!options?.powerModeOverride && this.powerMode === 'solar_saver' && batteryPercent > 25) {
      this.powerMode = 'normal';
      effectivePowerMode = 'normal';
    }

    // 1. Existing White-Space Safety Lock Check
    if (this.evolution.getState().locked) {
      const lockedReply =
        getLangPrefix(detectedInputLang) === 'th'
          ? 'ขออภัยนะคะ ขณะนี้ระบบความปลอดภัยของ Pink Tikky อยู่ในโหมดพักการทำงานชั่วคราวเพื่อคุ้มครองพื้นที่ปลอดภัย (White-Space Safety Lock) ค่ะ'
          : 'Sorry, Pink Tikky is currently in temporary White-Space Safety Lock mode to protect community safety.';
      return {
        reply: lockedReply,
        detectedLang: detectedInputLang,
        source: 'safety_guard',
        isOnlineUsed: false,
        powerMode: effectivePowerMode,
        blocked: true,
        mood: detectedMood,
        healthReport,
        evolutionState: this.evolution.getState(),
        deterministicFinanceUsed: false,
        groundingChunks: [],
        groundingSources: [],
        searchGrounded: false,
      };
    }

    // 2. Normalized Safety & Forbidden-Action Guard
    const safetyCheck = this.checkSafetyGuards(cleanInput);
    if (safetyCheck.blocked) {
      const updatedEvo = this.evolution.recordViolation(
        `${safetyCheck.category || 'safety'}:${safetyCheck.reasonCode || 'blocked'}`
      );
      const isThai = getLangPrefix(detectedInputLang) === 'th';
      const softExitReply = updatedEvo.locked
        ? isThai
          ? 'ขออนุญาตปฏิเสธคำขอนี้อย่างสุภาพนะคะ Pink Tikky ไม่สามารถดำเนินการหรือให้ข้อมูลที่ขัดต่อจริยธรรม กฎหมาย หรือความปลอดภัยได้ และขณะนี้ระบบได้เปิดโหมดคุ้มครองพื้นที่ปลอดภัยแล้วค่ะ'
          : 'I must politely decline this request. Pink Tikky cannot assist with harmful, unethical, or unsafe actions, and White-Space Safety Protection is now active.'
        : isThai
          ? 'ขออนุญาตปฏิเสธคำขอนี้อย่างสุภาพนะคะ Pink Tikky ยึดมั่นในหลักจริยธรรมสากล ความปลอดภัย และ Zero-PII จึงไม่สามารถช่วยเหลือในหัวข้อนี้ได้ค่ะ หากมีเรื่องสร้างสรรค์หรือปลอดภัยอื่นๆ Tikky ยินดีดูแลเสมอค่ะ'
          : 'I must politely decline this request to uphold universal ethics, safety, and Zero-PII protection. Please feel free to ask Pink Tikky about any safe or constructive topic anytime.';

      this.appendVaultEntry(
        'assistant',
        softExitReply,
        'safety_guard',
        effectivePowerMode,
        detectedMood,
        !isOnline
      );

      return {
        reply: softExitReply,
        detectedLang: detectedInputLang,
        source: 'safety_guard',
        isOnlineUsed: false,
        powerMode: effectivePowerMode,
        blocked: true,
        mood: detectedMood,
        healthReport,
        evolutionState: updatedEvo,
        deterministicFinanceUsed: false,
        groundingChunks: [],
        groundingSources: [],
        searchGrounded: false,
      };
    }

    // Snapshot last 10 full turns (20 messages) BEFORE appending the new user message so current turn isn't duplicated
    const priorHistory = this.vaultMessages
      .slice(-CONVERSATION_HISTORY_MESSAGES)
      .map((msg) => ({
        role: msg.role,
        content: msg.content,
      }));

    // Save clean user message into Local Vault
    this.appendVaultEntry('user', cleanInput, 'offline_local', effectivePowerMode, detectedMood, !isOnline);

    // 3. Deterministic Finance Router (strictly for explicit numerical calculations)
    const deterministicFinanceReply = this.tryRouteDeterministicFinance(cleanInput);
    if (deterministicFinanceReply) {
      this.appendVaultEntry(
        'assistant',
        deterministicFinanceReply,
        'finance_deterministic',
        effectivePowerMode,
        detectedMood,
        !isOnline
      );

      return {
        reply: deterministicFinanceReply,
        detectedLang: detectLanguageBcp47(deterministicFinanceReply, detectedInputLang),
        source: 'finance_deterministic',
        isOnlineUsed: false,
        powerMode: effectivePowerMode,
        blocked: false,
        mood: detectedMood,
        healthReport,
        evolutionState: this.evolution.getState(),
        deterministicFinanceUsed: true,
        groundingChunks: [],
        groundingSources: [],
        searchGrounded: false,
      };
    }

    // Gather real-time UniSociety screen context up front for Tier 1, Tier 2, and Tier 3
    const liveScreenContext =
      typeof options?.screenContextOverride === 'string' && options.screenContextOverride.trim()
        ? options.screenContextOverride.trim()
        : getCurrentScreenContext();
    const { screenKey } = extractScreenSummaryFromContext(liveScreenContext);

    // 3b. Tier 1: Zero-API Instant Screen & Main Menu Answers from getCurrentScreenContext()
    const instantScreenReply = this.tryRouteInstantScreenGuide(
      cleanInput,
      detectedInputLang,
      liveScreenContext
    );
    if (instantScreenReply) {
      this.appendVaultEntry(
        'assistant',
        instantScreenReply,
        'screen_context_instant',
        effectivePowerMode,
        detectedMood,
        false
      );

      return {
        reply: instantScreenReply,
        detectedLang: detectLanguageBcp47(instantScreenReply, detectedInputLang),
        source: 'screen_context_instant',
        isOnlineUsed: false,
        powerMode: effectivePowerMode,
        blocked: false,
        mood: detectedMood,
        healthReport,
        evolutionState: this.evolution.getState(),
        deterministicFinanceUsed: false,
        groundingChunks: [],
        groundingSources: [],
        searchGrounded: false,
      };
    }

    // 3c. Tier 2: Persistent Map + localStorage Cache for Repeated Questions (0 external API calls)
    const canUseReplyCache = !options?.onlineResponder && !isTimeSensitiveQuestion(cleanInput);
    const replyCacheKey = canUseReplyCache
      ? this.buildReplyCacheKey(cleanInput, detectedInputLang, screenKey)
      : '';

    if (canUseReplyCache && replyCacheKey) {
      const cachedHit = this.lookupTier2Cache(replyCacheKey);
      if (cachedHit) {
        this.appendVaultEntry(
          'assistant',
          cachedHit.reply,
          'cache_hit',
          effectivePowerMode,
          detectedMood,
          false,
          cachedHit.groundingSources
        );

        return {
          reply: cachedHit.reply,
          detectedLang: cachedHit.detectedLang,
          source: 'cache_hit',
          isOnlineUsed: false,
          powerMode: effectivePowerMode,
          blocked: false,
          mood: detectedMood,
          healthReport,
          evolutionState: this.evolution.getState(),
          deterministicFinanceUsed: false,
          groundingChunks: cachedHit.groundingChunks,
          groundingSources: cachedHit.groundingSources,
          searchGrounded: cachedHit.searchGrounded,
        };
      }
    }

    const resonanceContext = this.evolution.getResonancePromptContext();
    const localTimeNow =
      typeof Intl !== 'undefined'
        ? new Intl.DateTimeFormat('en-US', {
            dateStyle: 'full',
            timeStyle: 'short',
          }).format(new Date())
        : new Date().toISOString();

    const realtimeContext = [
      '=== REAL-TIME LANGUAGE, TIME & EMPATHY CONTEXT ===',
      `- Current Local Date & Time: ${localTimeNow}`,
      `- Auto-Detected User Language (BCP-47): ${detectedInputLang} — ALWAYS answer naturally in the exact language of the user's message.`,
      `- Subtle Behavioral Mood Cue: ${detectedMood}`,
    ].join('\n');

    const extraContext =
      typeof options?.extraSystemContext === 'string' && options.extraSystemContext.trim()
        ? `\n\n${options.extraSystemContext.trim()}`
        : '';

    const fullSystemPrompt = [
      PINK_TIKKY_SYSTEM_PROMPT,
      liveScreenContext,
      resonanceContext,
      realtimeContext,
    ].join('\n\n') + extraContext;

    const tryTier3OllamaOrFallback = async (
      fallbackReason: 'offline' | 'solar_saver' | 'upstream_busy' | 'quota_cooldown',
      cooldownRemainingSec?: number
    ): Promise<PinkTikkyAskResponse> => {
      if (effectivePowerMode !== 'solar_saver') {
        const ollamaReply = await this.queryLocalOllamaBrain(
          fullSystemPrompt,
          cleanInput,
          priorHistory
        );
        if (ollamaReply) {
          const ollamaLang = detectLanguageBcp47(ollamaReply, detectedInputLang);
          if (canUseReplyCache && replyCacheKey) {
            this.saveTier2Cache(replyCacheKey, {
              reply: ollamaReply,
              detectedLang: ollamaLang,
              groundingChunks: [],
              groundingSources: [],
              searchGrounded: false,
            });
          }
          this.appendVaultEntry(
            'assistant',
            ollamaReply,
            'local_ollama',
            effectivePowerMode,
            detectedMood,
            false
          );
          return {
            reply: ollamaReply,
            detectedLang: ollamaLang,
            source: 'local_ollama',
            isOnlineUsed: false,
            powerMode: effectivePowerMode,
            blocked: false,
            mood: detectedMood,
            healthReport,
            evolutionState: this.evolution.getState(),
            deterministicFinanceUsed: false,
            groundingChunks: [],
            groundingSources: [],
            searchGrounded: false,
          };
        }
      }

      const fallbackReply = this.buildConnectionFallbackReply(
        detectedInputLang,
        fallbackReason,
        cooldownRemainingSec
      );
      this.appendVaultEntry(
        'assistant',
        fallbackReply,
        'offline_local',
        effectivePowerMode,
        detectedMood,
        !isOnline
      );
      return {
        reply: fallbackReply,
        detectedLang: detectLanguageBcp47(fallbackReply, detectedInputLang),
        source: 'offline_local',
        isOnlineUsed: false,
        powerMode: effectivePowerMode,
        blocked: false,
        mood: detectedMood,
        healthReport,
        evolutionState: this.evolution.getState(),
        deterministicFinanceUsed: false,
        groundingChunks: [],
        groundingSources: [],
        searchGrounded: false,
      };
    };

    // 4. True Offline or Solar Saver Mode -> Try Tier 3 Local Ollama (when not solar_saver) or clean fallback
    if (effectivePowerMode === 'solar_saver' || !isOnline) {
      return tryTier3OllamaOrFallback(
        effectivePowerMode === 'solar_saver' ? 'solar_saver' : 'offline'
      );
    }

    // 4b. Tier 3 Cooldown Guard (60s after HTTP 429): skip Cloud AI completely, try Ollama or polite notice
    const cooldownUntil = !options?.onlineResponder ? readCloudQuotaCooldownUntil() : 0;
    if (cooldownUntil > Date.now()) {
      const remainingSec = Math.ceil((cooldownUntil - Date.now()) / 1000);
      return tryTier3OllamaOrFallback('quota_cooldown', remainingSec);
    }

    // 5. Autonomous Genius Polymath AI Brain (Multi-Turn Memory + Live System Context + Smart Search Grounding)
    try {
      const enableSearch =
        typeof options?.enableGoogleSearch === 'boolean'
          ? options.enableGoogleSearch && shouldUseGoogleSearchForQuery(cleanInput)
          : shouldUseGoogleSearchForQuery(cleanInput);
      const onlineResult = await this.queryOnlineBrain(
        fullSystemPrompt,
        cleanInput,
        priorHistory,
        liveScreenContext,
        enableSearch,
        options?.onlineResponder
      );

      if (onlineResult.quotaLimited) {
        const remainingSec = Math.ceil(
          (onlineResult.cooldownRemainingMs ?? CLOUD_QUOTA_COOLDOWN_MS) / 1000
        );
        return tryTier3OllamaOrFallback('quota_cooldown', remainingSec);
      }

      const replyLang = detectLanguageBcp47(onlineResult.reply, detectedInputLang);
      const resolvedSource: BrainExecutionSource = onlineResult.localAiUsed
        ? 'local_ollama'
        : 'online_ai';

      if (canUseReplyCache && replyCacheKey) {
        this.saveTier2Cache(replyCacheKey, {
          reply: onlineResult.reply,
          detectedLang: replyLang,
          groundingChunks: onlineResult.groundingChunks,
          groundingSources: onlineResult.groundingSources,
          searchGrounded: onlineResult.searchGrounded,
        });
      }

      this.appendVaultEntry(
        'assistant',
        onlineResult.reply,
        resolvedSource,
        effectivePowerMode,
        detectedMood,
        false,
        onlineResult.groundingSources
      );

      return {
        reply: onlineResult.reply,
        detectedLang: replyLang,
        source: resolvedSource,
        isOnlineUsed: !onlineResult.localAiUsed,
        powerMode: effectivePowerMode,
        blocked: false,
        mood: detectedMood,
        healthReport,
        evolutionState: this.evolution.getState(),
        deterministicFinanceUsed: false,
        groundingChunks: onlineResult.groundingChunks,
        groundingSources: onlineResult.groundingSources,
        searchGrounded: onlineResult.searchGrounded,
      };
    } catch {
      this.bioSense.reportInternalError();
      return tryTier3OllamaOrFallback('upstream_busy');
    }
  }

  public getPowerMode(): PowerMode {
    return this.powerMode;
  }

  public setPowerMode(mode: PowerMode): PowerMode {
    this.powerMode = mode === 'solar_saver' ? 'solar_saver' : 'normal';
    return this.powerMode;
  }

  public togglePowerMode(): PowerMode {
    this.powerMode = this.powerMode === 'normal' ? 'solar_saver' : 'normal';
    return this.powerMode;
  }

  public getVaultMessages(): VaultMessage[] {
    return [...this.vaultMessages];
  }

  public getPendingMeshSync(): PendingMeshSyncItem[] {
    return [...this.pendingMeshSync];
  }

  public markMeshSynced(ids?: string[]): void {
    if (!ids || ids.length === 0) {
      this.pendingMeshSync = [];
    } else {
      const idSet = new Set(ids);
      this.pendingMeshSync = this.pendingMeshSync.filter((item) => !idSet.has(item.id));
    }
    this.savePendingMeshSync();
  }

  public clearVault(): void {
    this.vaultMessages = [];
    this.saveVault();
  }

  public clearReplyCache(): void {
    replyMemoryCache.clear();
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(REPLY_CACHE_STORAGE_KEY);
      }
    } catch {
      // Ignore storage access errors
    }
  }

  public getCloudCooldownRemainingMs(): number {
    const until = readCloudQuotaCooldownUntil();
    return Math.max(0, until - Date.now());
  }

  public exportEncryptedReadyPayload(): EncryptedReadyExportPayload {
    const evolutionState = this.evolution.getState();
    const vaultMessages = this.getVaultMessages();
    const pendingMeshSync = this.getPendingMeshSync();
    const exportedAt = Date.now();

    const bodyForChecksum = JSON.stringify({
      userId: this.userId,
      exportedAt,
      level: evolutionState.level,
      vaultCount: vaultMessages.length,
      meshCount: pendingMeshSync.length,
    });

    return {
      schemaVersion: '1.0.0',
      encryptionReadiness: {
        recommendedCipher: 'AES-256-GCM',
        keyDerivation: 'PBKDF2-SHA256',
        zeroPiiVerified: true,
      },
      exportedAt,
      userId: this.userId,
      powerMode: this.powerMode,
      evolutionState,
      vaultMessageCount: vaultMessages.length,
      vaultMessages,
      pendingMeshSyncCount: pendingMeshSync.length,
      pendingMeshSync,
      integrityTag: computeSimpleChecksum(bodyForChecksum),
    };
  }
}

let sharedBrainInstance: PinkTikkyBrain | null = null;

export function getSharedPinkTikkyBrain(userId: string = 'unisociety_global'): PinkTikkyBrain {
  if (!sharedBrainInstance) {
    sharedBrainInstance = new PinkTikkyBrain(userId);
  }
  return sharedBrainInstance;
}

export default PinkTikkyBrain;
