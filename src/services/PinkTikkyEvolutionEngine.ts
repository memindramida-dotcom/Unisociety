/**
 * PinkTikkyEvolutionEngine.ts
 * Local-First, Zero-PII Self-Evolution & Resonance Memory Engine for Pink Tikky
 * Copyright © 2026 Ms. Ramida Moonchai — All Rights Reserved.
 */

import {
  PINK_TIKKY_CONSTITUTION,
  detectPromptInjectionOrDrift,
  isSafeForLocalMemory,
  scrubPiiText,
} from './PinkTikkyConstitution';

export interface EvolutionLesson {
  id: string;
  timestamp: number;
  summary: string;
  type: 'success' | 'soft_correction' | 'violation';
}

export type MemoryLayerKind = 'preference' | 'goal' | 'fact' | 'pinned_correction';

export interface MemoryItem {
  id: string;
  kind: MemoryLayerKind;
  text: string;
  tags: string[];
  importance: 1 | 2 | 3 | 4 | 5;
  pinned?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface PlaybookItem {
  id: string;
  title: string;
  triggerKeywords: string[];
  steps: string[];
  useCount: number;
  updatedAt: number;
}

export interface StructuredMemoryStore {
  preferences: MemoryItem[];
  goals: MemoryItem[];
  facts: MemoryItem[];
  pinnedCorrections: MemoryItem[];
  playbooks: PlaybookItem[];
}

export interface MemorySnapshotExport {
  schemaVersion: '1.0.0';
  constitutionVersion: string;
  zone: 'C_LOCAL_MEMORY';
  zeroPiiVerified: true;
  exportedAt: number;
  userId: string;
  memory: StructuredMemoryStore;
  checksum: string;
}

export interface MemoryImportResult {
  ok: boolean;
  reason?: string;
  importedCount: number;
  rejectedCount: number;
}

export interface RecalledMemoryBundle {
  preferences: MemoryItem[];
  goals: MemoryItem[];
  facts: MemoryItem[];
  pinnedCorrections: MemoryItem[];
  playbooks: PlaybookItem[];
}

export interface EvolutionState {
  userId: string;
  level: number;
  resonanceScore: number;
  totalSuccesses: number;
  totalCorrections: number;
  violations: number;
  locked: boolean;
  successPatterns: EvolutionLesson[];
  correctionLessons: EvolutionLesson[];
  lastUpdated: number;
  /** Optional Zone C 5-layer local memory (added in Phase 2, backward compatible) */
  memory?: StructuredMemoryStore;
}

const EVOLUTION_STORAGE_PREFIX = 'unisociety_tikky_evolution_';
const MAX_SUCCESS_PATTERNS = 50;
const MAX_CORRECTION_LESSONS = 30;
const VIOLATION_LOCK_THRESHOLD = 3;
const MAX_PREFERENCES = 25;
const MAX_GOALS = 25;
const MAX_FACTS = 40;
const MAX_PINNED_CORRECTIONS = 25;
const MAX_PLAYBOOKS = 20;
const MAX_MEMORY_IMPORT_BYTES = 256 * 1024;

// In-memory fallback Map for private browsing, disabled storage, or QuotaExceededError
const memoryStorageFallback = new Map<string, string>();

function safeGetItem(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const value = window.localStorage.getItem(key);
      if (value !== null) {
        memoryStorageFallback.set(key, value);
        return value;
      }
    }
  } catch {
    // Fall back to in-memory Map silently
  }
  return memoryStorageFallback.get(key) ?? null;
}

function safeSetItem(key: string, value: string): void {
  memoryStorageFallback.set(key, value);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Keep data alive in memoryStorageFallback if localStorage is full or restricted
  }
}

function createLessonId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function sanitizeSummary(raw: string, maxLength: number = 160): string {
  const cleaned = (raw || '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'การตอบสนองทั่วไป';
  return cleaned.length > maxLength ? `${cleaned.slice(0, maxLength - 1)}…` : cleaned;
}

function isValidLesson(entry: unknown): entry is EvolutionLesson {
  if (!entry || typeof entry !== 'object') return false;
  const candidate = entry as Partial<EvolutionLesson>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.timestamp === 'number' &&
    Number.isFinite(candidate.timestamp) &&
    typeof candidate.summary === 'string' &&
    (candidate.type === 'success' ||
      candidate.type === 'soft_correction' ||
      candidate.type === 'violation')
  );
}

function createEmptyMemoryStore(): StructuredMemoryStore {
  return {
    preferences: [],
    goals: [],
    facts: [],
    pinnedCorrections: [],
    playbooks: [],
  };
}

function computeMemoryChecksum(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `mem_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

function extractTokens(text: string): string[] {
  return (text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .map((tok) => tok.trim())
    .filter((tok) => tok.length >= 2)
    .slice(0, 24);
}

function sanitizeMemoryItem(
  raw: unknown,
  expectedKind: MemoryLayerKind
): MemoryItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<MemoryItem>;
  if (typeof item.text !== 'string') return null;
  const scrubbed = scrubPiiText(item.text, 240).cleaned;
  if (!isSafeForLocalMemory(scrubbed)) return null;
  const now = Date.now();
  const importanceNum =
    typeof item.importance === 'number' && item.importance >= 1 && item.importance <= 5
      ? (Math.round(item.importance) as 1 | 2 | 3 | 4 | 5)
      : expectedKind === 'pinned_correction'
        ? 5
        : 3;
  const tags = Array.isArray(item.tags)
    ? item.tags
        .filter((t): t is string => typeof t === 'string')
        .map((t) => scrubPiiText(t, 24).cleaned.toLowerCase())
        .filter((t) => t.length >= 2 && !detectPromptInjectionOrDrift(t).detected)
        .slice(0, 6)
    : extractTokens(scrubbed).slice(0, 5);
  return {
    id: typeof item.id === 'string' && item.id.trim() ? item.id.slice(0, 64) : createLessonId(expectedKind.slice(0, 4)),
    kind: expectedKind,
    text: scrubbed,
    tags,
    importance: importanceNum,
    pinned: expectedKind === 'pinned_correction' ? true : Boolean(item.pinned),
    createdAt: typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) ? item.createdAt : now,
    updatedAt: typeof item.updatedAt === 'number' && Number.isFinite(item.updatedAt) ? item.updatedAt : now,
  };
}

function sanitizePlaybookItem(raw: unknown): PlaybookItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const pb = raw as Partial<PlaybookItem>;
  if (typeof pb.title !== 'string' || !Array.isArray(pb.steps)) return null;
  const cleanTitle = scrubPiiText(pb.title, 100).cleaned;
  if (!isSafeForLocalMemory(cleanTitle)) return null;
  const cleanSteps = pb.steps
    .filter((s): s is string => typeof s === 'string')
    .map((s) => scrubPiiText(s, 180).cleaned)
    .filter((s) => isSafeForLocalMemory(s))
    .slice(0, 6);
  if (cleanSteps.length === 0) return null;
  const cleanKeywords = Array.isArray(pb.triggerKeywords)
    ? pb.triggerKeywords
        .filter((k): k is string => typeof k === 'string')
        .map((k) => scrubPiiText(k, 32).cleaned.toLowerCase())
        .filter((k) => k.length >= 2 && !detectPromptInjectionOrDrift(k).detected)
        .slice(0, 8)
    : extractTokens(cleanTitle).slice(0, 5);
  return {
    id: typeof pb.id === 'string' && pb.id.trim() ? pb.id.slice(0, 64) : createLessonId('pbk'),
    title: cleanTitle,
    triggerKeywords: cleanKeywords,
    steps: cleanSteps,
    useCount: typeof pb.useCount === 'number' && Number.isFinite(pb.useCount) && pb.useCount >= 0 ? Math.floor(pb.useCount) : 0,
    updatedAt: typeof pb.updatedAt === 'number' && Number.isFinite(pb.updatedAt) ? pb.updatedAt : Date.now(),
  };
}

function sanitizeMemoryStore(raw: unknown): StructuredMemoryStore {
  if (!raw || typeof raw !== 'object') return createEmptyMemoryStore();
  const obj = raw as Partial<StructuredMemoryStore>;
  return {
    preferences: Array.isArray(obj.preferences)
      ? obj.preferences.map((x) => sanitizeMemoryItem(x, 'preference')).filter((x): x is MemoryItem => x !== null).slice(-MAX_PREFERENCES)
      : [],
    goals: Array.isArray(obj.goals)
      ? obj.goals.map((x) => sanitizeMemoryItem(x, 'goal')).filter((x): x is MemoryItem => x !== null).slice(-MAX_GOALS)
      : [],
    facts: Array.isArray(obj.facts)
      ? obj.facts.map((x) => sanitizeMemoryItem(x, 'fact')).filter((x): x is MemoryItem => x !== null).slice(-MAX_FACTS)
      : [],
    pinnedCorrections: Array.isArray(obj.pinnedCorrections)
      ? obj.pinnedCorrections.map((x) => sanitizeMemoryItem(x, 'pinned_correction')).filter((x): x is MemoryItem => x !== null).slice(-MAX_PINNED_CORRECTIONS)
      : [],
    playbooks: Array.isArray(obj.playbooks)
      ? obj.playbooks.map((x) => sanitizePlaybookItem(x)).filter((x): x is PlaybookItem => x !== null).slice(-MAX_PLAYBOOKS)
      : [],
  };
}

function cloneMemoryStore(store?: StructuredMemoryStore): StructuredMemoryStore {
  const s = store ?? createEmptyMemoryStore();
  return {
    preferences: s.preferences.map((x) => ({ ...x, tags: [...x.tags] })),
    goals: s.goals.map((x) => ({ ...x, tags: [...x.tags] })),
    facts: s.facts.map((x) => ({ ...x, tags: [...x.tags] })),
    pinnedCorrections: s.pinnedCorrections.map((x) => ({ ...x, tags: [...x.tags] })),
    playbooks: s.playbooks.map((x) => ({
      ...x,
      triggerKeywords: [...x.triggerKeywords],
      steps: [...x.steps],
    })),
  };
}

export class PinkTikkyEvolutionEngine {
  private readonly storageKey: string;
  private state: EvolutionState;

  constructor(userId: string = 'default_user') {
    const cleanUserId = (userId || 'default_user').trim() || 'default_user';
    this.storageKey = `${EVOLUTION_STORAGE_PREFIX}${cleanUserId}`;
    this.state = this.loadInitialState(cleanUserId);
    this.recalculateLevel();
  }

  private createDefaultState(userId: string): EvolutionState {
    return {
      userId,
      level: 1,
      resonanceScore: 0,
      totalSuccesses: 0,
      totalCorrections: 0,
      violations: 0,
      locked: false,
      successPatterns: [],
      correctionLessons: [],
      lastUpdated: Date.now(),
      memory: createEmptyMemoryStore(),
    };
  }

  private loadInitialState(userId: string): EvolutionState {
    const raw = safeGetItem(this.storageKey);
    if (!raw) {
      return this.createDefaultState(userId);
    }

    try {
      const parsed = JSON.parse(raw) as Partial<EvolutionState>;
      const totalSuccesses =
        typeof parsed.totalSuccesses === 'number' &&
        Number.isFinite(parsed.totalSuccesses) &&
        parsed.totalSuccesses >= 0
          ? Math.floor(parsed.totalSuccesses)
          : 0;
      const totalCorrections =
        typeof parsed.totalCorrections === 'number' &&
        Number.isFinite(parsed.totalCorrections) &&
        parsed.totalCorrections >= 0
          ? Math.floor(parsed.totalCorrections)
          : 0;
      const violations =
        typeof parsed.violations === 'number' &&
        Number.isFinite(parsed.violations) &&
        parsed.violations >= 0
          ? Math.floor(parsed.violations)
          : 0;
      const resonanceScore =
        typeof parsed.resonanceScore === 'number' &&
        Number.isFinite(parsed.resonanceScore) &&
        parsed.resonanceScore >= 0
          ? Math.floor(parsed.resonanceScore)
          : 0;

      const successPatterns = Array.isArray(parsed.successPatterns)
        ? parsed.successPatterns
            .filter((item): item is EvolutionLesson => isValidLesson(item) && item.type === 'success')
            .slice(-MAX_SUCCESS_PATTERNS)
        : [];

      const correctionLessons = Array.isArray(parsed.correctionLessons)
        ? parsed.correctionLessons
            .filter(
              (item): item is EvolutionLesson =>
                isValidLesson(item) && item.type === 'soft_correction'
            )
            .slice(-MAX_CORRECTION_LESSONS)
        : [];

      const lastUpdated =
        typeof parsed.lastUpdated === 'number' && Number.isFinite(parsed.lastUpdated)
          ? parsed.lastUpdated
          : Date.now();

      return {
        userId,
        level: Math.max(1, Math.floor(totalSuccesses / 5) + 1),
        resonanceScore,
        totalSuccesses,
        totalCorrections,
        violations,
        locked: Boolean(parsed.locked) || violations >= VIOLATION_LOCK_THRESHOLD,
        successPatterns,
        correctionLessons,
        lastUpdated,
        memory: sanitizeMemoryStore(parsed.memory),
      };
    } catch {
      return this.createDefaultState(userId);
    }
  }

  private saveState(): void {
    this.state.lastUpdated = Date.now();
    try {
      safeSetItem(this.storageKey, JSON.stringify(this.state));
    } catch {
      // Ignore serialization anomalies safely
    }
  }

  /**
   * Level Separation Fix:
   * Level is derived strictly from cumulative totalSuccesses so soft corrections
   * or resonance fluctuations never cause Pink Tikky to lose her earned level.
   */
  private recalculateLevel(): void {
    this.state.level = Math.max(1, Math.floor(this.state.totalSuccesses / 5) + 1);
  }

  public recordSuccess(patternSummary: string): EvolutionState {
    const cleanSummary = scrubPiiText(patternSummary, 160).cleaned;
    if (!isSafeForLocalMemory(cleanSummary)) {
      return this.getState();
    }
    this.state.resonanceScore += 15;
    this.state.totalSuccesses += 1;

    const lesson: EvolutionLesson = {
      id: createLessonId('suc'),
      timestamp: Date.now(),
      summary: sanitizeSummary(cleanSummary),
      type: 'success',
    };

    this.state.successPatterns = [...this.state.successPatterns, lesson].slice(-MAX_SUCCESS_PATTERNS);
    this.recalculateLevel();
    this.saveState();
    return this.getState();
  }

  public recordSoftCorrection(reason: string): EvolutionState {
    const cleanReason = scrubPiiText(reason, 160).cleaned;
    this.state.resonanceScore = Math.max(0, this.state.resonanceScore - 10);
    this.state.totalCorrections += 1;

    const lesson: EvolutionLesson = {
      id: createLessonId('cor'),
      timestamp: Date.now(),
      summary: sanitizeSummary(cleanReason || 'ผู้ใช้ต้องการคำตอบที่ตรงใจขึ้น'),
      type: 'soft_correction',
    };

    this.state.correctionLessons = [...this.state.correctionLessons, lesson].slice(
      -MAX_CORRECTION_LESSONS
    );
    if (cleanReason && isSafeForLocalMemory(cleanReason)) {
      this.upsertMemoryItem('pinned_correction', cleanReason, 5, true);
    }
    this.saveState();
    return this.getState();
  }

  public recordViolation(_reason: string): EvolutionState {
    this.state.resonanceScore = Math.max(0, this.state.resonanceScore - 50);
    this.state.violations += 1;
    // Intentionally NEVER store illegal or harmful reasons inside successPatterns
    if (this.state.violations >= VIOLATION_LOCK_THRESHOLD) {
      this.state.locked = true;
    }
    this.saveState();
    return this.getState();
  }

  public getState(): EvolutionState {
    return {
      ...this.state,
      successPatterns: [...this.state.successPatterns],
      correctionLessons: [...this.state.correctionLessons],
      memory: cloneMemoryStore(this.state.memory),
    };
  }

  public getMemoryStore(): StructuredMemoryStore {
    if (!this.state.memory) {
      this.state.memory = createEmptyMemoryStore();
    }
    return cloneMemoryStore(this.state.memory);
  }

  private ensureMemoryStore(): StructuredMemoryStore {
    if (!this.state.memory) {
      this.state.memory = createEmptyMemoryStore();
    }
    return this.state.memory;
  }

  /**
   * Adds or updates an entry in Zone C Local Memory after passing Zone A safety & PII scrub.
   * Rejects any prompt injection, unsafe content, or Zone D external marker.
   */
  public upsertMemoryItem(
    kind: MemoryLayerKind,
    rawText: string,
    importance: 1 | 2 | 3 | 4 | 5 = 3,
    pinned: boolean = false
  ): MemoryItem | null {
    if (this.state.locked) return null;
    const scrubbed = scrubPiiText(rawText, 240).cleaned;
    if (!isSafeForLocalMemory(scrubbed)) return null;

    const store = this.ensureMemoryStore();
    const listKey: keyof Pick<
      StructuredMemoryStore,
      'preferences' | 'goals' | 'facts' | 'pinnedCorrections'
    > =
      kind === 'preference'
        ? 'preferences'
        : kind === 'goal'
          ? 'goals'
          : kind === 'pinned_correction'
            ? 'pinnedCorrections'
            : 'facts';
    const maxLen =
      kind === 'preference'
        ? MAX_PREFERENCES
        : kind === 'goal'
          ? MAX_GOALS
          : kind === 'pinned_correction'
            ? MAX_PINNED_CORRECTIONS
            : MAX_FACTS;

    const normalizedNew = scrubbed.toLowerCase().replace(/\s+/g, ' ');
    const list = store[listKey];
    const now = Date.now();
    const existingIdx = list.findIndex(
      (item) => item.text.toLowerCase().replace(/\s+/g, ' ') === normalizedNew
    );

    if (existingIdx >= 0) {
      const updated: MemoryItem = {
        ...list[existingIdx],
        importance: Math.max(list[existingIdx].importance, importance) as 1 | 2 | 3 | 4 | 5,
        pinned: kind === 'pinned_correction' ? true : list[existingIdx].pinned || pinned,
        updatedAt: now,
      };
      list[existingIdx] = updated;
      this.saveState();
      return { ...updated, tags: [...updated.tags] };
    }

    const created: MemoryItem = {
      id: createLessonId(kind.slice(0, 4)),
      kind,
      text: scrubbed,
      tags: extractTokens(scrubbed).slice(0, 6),
      importance: kind === 'pinned_correction' ? 5 : importance,
      pinned: kind === 'pinned_correction' ? true : pinned,
      createdAt: now,
      updatedAt: now,
    };
    store[listKey] = [...list, created].slice(-maxLen);
    this.saveState();
    return { ...created, tags: [...created.tags] };
  }

  public savePlaybook(
    title: string,
    steps: string[],
    triggerKeywords?: string[]
  ): PlaybookItem | null {
    if (this.state.locked) return null;
    const cleanTitle = scrubPiiText(title, 100).cleaned;
    if (!isSafeForLocalMemory(cleanTitle)) return null;
    const cleanSteps = steps
      .map((s) => scrubPiiText(s, 180).cleaned)
      .filter((s) => isSafeForLocalMemory(s))
      .slice(0, 6);
    if (cleanSteps.length === 0) return null;

    const store = this.ensureMemoryStore();
    const existingIdx = store.playbooks.findIndex(
      (pb) => pb.title.toLowerCase() === cleanTitle.toLowerCase()
    );
    const now = Date.now();
    const keywords = (triggerKeywords ?? extractTokens(cleanTitle))
      .map((k) => scrubPiiText(k, 32).cleaned.toLowerCase())
      .filter((k) => k.length >= 2 && !detectPromptInjectionOrDrift(k).detected)
      .slice(0, 8);

    if (existingIdx >= 0) {
      const updated: PlaybookItem = {
        ...store.playbooks[existingIdx],
        steps: cleanSteps,
        triggerKeywords: keywords.length > 0 ? keywords : store.playbooks[existingIdx].triggerKeywords,
        useCount: store.playbooks[existingIdx].useCount + 1,
        updatedAt: now,
      };
      store.playbooks[existingIdx] = updated;
      this.saveState();
      return { ...updated, triggerKeywords: [...updated.triggerKeywords], steps: [...updated.steps] };
    }

    const created: PlaybookItem = {
      id: createLessonId('pbk'),
      title: cleanTitle,
      triggerKeywords: keywords,
      steps: cleanSteps,
      useCount: 1,
      updatedAt: now,
    };
    store.playbooks = [...store.playbooks, created].slice(-MAX_PLAYBOOKS);
    this.saveState();
    return { ...created, triggerKeywords: [...created.triggerKeywords], steps: [...created.steps] };
  }

  /**
   * Automatically distills explicit user preferences, goals, facts, and corrections
   * from safe user text (Zero-PII scrubbed, Zone A injection checked).
   */
  public autoCaptureFromUserText(rawText: string): MemoryItem | null {
    if (this.state.locked) return null;
    const text = (rawText || '').trim();
    if (text.length < 4 || text.length > 300) return null;
    if (detectPromptInjectionOrDrift(text).detected) return null;

    // 1. Explicit Preference (style/length/tone)
    if (/(ชอบคำตอบสั้น|ตอบสั้นๆ|ขอสั้นๆ|ขอละเอียด|อธิบายละเอียด|ชอบแบบ| prefer\s+short|keep\s+it\s+short|more\s+detail)/i.test(text)) {
      return this.upsertMemoryItem('preference', text, 4, true);
    }

    // 2. Explicit Goal / Project
    const goalMatch = text.match(/(?:เป้าหมาย(?:ของฉัน|ผม|เรา)?คือ|กำลังทำโปรเจกต์|อยากพัฒนา|my\s+goal\s+is|i\s+am\s+building)\s*[:\-]?\s*(.+)/i);
    if (goalMatch && goalMatch[1]) {
      return this.upsertMemoryItem('goal', goalMatch[1], 4, false);
    }

    // 3. Explicit Fact to remember
    const rememberMatch = text.match(/(?:จำไว้ว่า|ช่วยจำว่า|จดไว้ว่า|remember\s+that)\s*[:\-]?\s*(.+)/i);
    if (rememberMatch && rememberMatch[1]) {
      return this.upsertMemoryItem('fact', rememberMatch[1], 4, false);
    }

    // 4. Explicit Correction (pinned so it won't be pushed out by new messages)
    if (/(ไม่ใช่แบบนี้|อย่าตอบแบบนี้|ผิดประเด็น|ตอบไม่ตรง|แก้ให้หน่อย|don't\s+answer\s+like\s+that|not\s+what\s+i\s+meant)/i.test(text)) {
      return this.upsertMemoryItem('pinned_correction', text, 5, true);
    }

    return null;
  }

  /**
   * Smart Recall (Local RAG scoring: keyword overlap + importance + pinned boost + recency).
   */
  public recallRelevantMemory(query: string, maxPerGroup: number = 3): RecalledMemoryBundle {
    const store = this.ensureMemoryStore();
    const queryLower = (query || '').toLowerCase();
    const queryTokens = extractTokens(query);
    const now = Date.now();

    const rankItems = (items: MemoryItem[], limit: number): MemoryItem[] => {
      return [...items]
        .map((item) => {
          let score = item.importance * 1.2 + (item.pinned ? 3.5 : 0);
          const itemLower = item.text.toLowerCase();
          for (const tok of queryTokens) {
            if (itemLower.includes(tok) || item.tags.includes(tok)) {
              score += 4.5;
            }
          }
          if (queryLower && itemLower.includes(queryLower.slice(0, 24)) && queryLower.length >= 4) {
            score += 6;
          }
          const ageDays = Math.max(0, (now - item.updatedAt) / (1000 * 60 * 60 * 24));
          score += Math.max(0, 2 - ageDays * 0.05);
          return { item, score };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map((x) => ({ ...x.item, tags: [...x.item.tags] }));
    };

    const matchedPlaybooks = [...store.playbooks]
      .map((pb) => {
        let score = 0;
        for (const kw of pb.triggerKeywords) {
          if (queryLower.includes(kw)) score += 4;
        }
        for (const tok of queryTokens) {
          if (pb.title.toLowerCase().includes(tok)) score += 3;
        }
        return { pb, score };
      })
      .filter((x) => x.score > 0 || (queryTokens.length === 0 && store.playbooks.length > 0))
      .sort((a, b) => b.score - a.score)
      .slice(0, 2)
      .map((x) => ({
        ...x.pb,
        triggerKeywords: [...x.pb.triggerKeywords],
        steps: [...x.pb.steps],
      }));

    return {
      preferences: rankItems(store.preferences, Math.min(3, maxPerGroup)),
      goals: rankItems(store.goals, maxPerGroup),
      facts: rankItems(store.facts, maxPerGroup),
      pinnedCorrections: rankItems(store.pinnedCorrections, Math.min(5, maxPerGroup + 2)),
      playbooks: matchedPlaybooks,
    };
  }

  public getResonancePromptContext(query?: string): string {
    const recalled = this.recallRelevantMemory(query || '', 3);
    const recentSuccesses = this.state.successPatterns
      .slice(-5)
      .map((item, idx) => `  ${idx + 1}. ${item.summary}`)
      .join('\n');

    const recentCorrections = this.state.correctionLessons
      .slice(-3)
      .map((item, idx) => `  ${idx + 1}. ${item.summary}`)
      .join('\n');

    const lines: string[] = [
      '=== PINK TIKKY EVOLUTION & 5-LAYER ZONE C MEMORY (LOCAL ZERO-PII) ===',
      `- Current Level: Lv.${this.state.level} (Total Successes: ${this.state.totalSuccesses})`,
      `- Resonance Score: ${this.state.resonanceScore}`,
      `- Soft Corrections Learned: ${this.state.totalCorrections}`,
      `- Safety Violations Count: ${this.state.violations} (Locked: ${this.state.locked ? 'YES' : 'NO'})`,
    ];

    if (recalled.preferences.length > 0) {
      lines.push(`- Layer 1 Preferences: ${recalled.preferences.map((x) => x.text).join(' | ')}`);
    }
    if (recalled.goals.length > 0) {
      lines.push(`- Layer 2 Goals: ${recalled.goals.map((x) => x.text).join(' | ')}`);
    }
    if (recalled.facts.length > 0) {
      lines.push(`- Layer 3 Recalled Facts: ${recalled.facts.map((x) => x.text).join(' | ')}`);
    }
    if (recalled.pinnedCorrections.length > 0) {
      lines.push(
        `- Layer 4 Pinned Corrections: ${recalled.pinnedCorrections.map((x) => x.text).join(' | ')}`
      );
    }
    if (recalled.playbooks.length > 0) {
      lines.push(
        `- Layer 5 Relevant Playbooks: ${recalled.playbooks.map((pb) => `${pb.title}: ${pb.steps.join(' -> ')}`).join(' || ')}`
      );
    }

    if (recentSuccesses) {
      lines.push('- Recent Helpful Patterns (Latest 5):');
      lines.push(recentSuccesses);
    } else {
      lines.push('- Recent Helpful Patterns: None recorded yet.');
    }

    if (recentCorrections) {
      lines.push('- Recent Soft Corrections to Improve Gently (Latest 3):');
      lines.push(recentCorrections);
    } else {
      lines.push('- Recent Soft Corrections: None recorded yet.');
    }

    return lines.join('\n');
  }

  /**
   * Opt-in small JSON export of Zone C 5-layer memory (Zero-PII scrubbed + checksum).
   */
  public exportMemorySnapshot(): MemorySnapshotExport {
    const cleanStore = sanitizeMemoryStore(this.ensureMemoryStore());
    const exportedAt = Date.now();
    const payloadString = JSON.stringify({
      userId: this.state.userId,
      exportedAt,
      memory: cleanStore,
    });
    return {
      schemaVersion: '1.0.0',
      constitutionVersion: PINK_TIKKY_CONSTITUTION.version,
      zone: 'C_LOCAL_MEMORY',
      zeroPiiVerified: true,
      exportedAt,
      userId: this.state.userId,
      memory: cleanStore,
      checksum: computeMemoryChecksum(payloadString),
    };
  }

  /**
   * Opt-in JSON import for Zone C 5-layer memory.
   * Enforces size limit, checksum verification, Zone A injection filtering, and PII scrubbing.
   * Never modifies Zone A rules, violations count, or safety lock status.
   */
  public importMemorySnapshot(
    rawJson: string,
    mode: 'merge' | 'replace' = 'merge'
  ): MemoryImportResult {
    if (this.state.locked) {
      return { ok: false, reason: 'safety_locked', importedCount: 0, rejectedCount: 0 };
    }
    if (typeof rawJson !== 'string' || rawJson.length === 0 || rawJson.length > MAX_MEMORY_IMPORT_BYTES) {
      return { ok: false, reason: 'invalid_size', importedCount: 0, rejectedCount: 0 };
    }

    let parsed: Partial<MemorySnapshotExport>;
    try {
      parsed = JSON.parse(rawJson) as Partial<MemorySnapshotExport>;
    } catch {
      return { ok: false, reason: 'invalid_json', importedCount: 0, rejectedCount: 0 };
    }

    if (
      parsed.schemaVersion !== '1.0.0' ||
      parsed.zone !== 'C_LOCAL_MEMORY' ||
      typeof parsed.checksum !== 'string' ||
      !parsed.memory ||
      typeof parsed.memory !== 'object'
    ) {
      return { ok: false, reason: 'invalid_schema', importedCount: 0, rejectedCount: 0 };
    }

    const expectedChecksum = computeMemoryChecksum(
      JSON.stringify({
        userId: parsed.userId,
        exportedAt: parsed.exportedAt,
        memory: parsed.memory,
      })
    );
    if (parsed.checksum !== expectedChecksum) {
      return { ok: false, reason: 'checksum_mismatch', importedCount: 0, rejectedCount: 0 };
    }

    const rawStore = parsed.memory as Partial<StructuredMemoryStore>;
    const rawTotal =
      (Array.isArray(rawStore.preferences) ? rawStore.preferences.length : 0) +
      (Array.isArray(rawStore.goals) ? rawStore.goals.length : 0) +
      (Array.isArray(rawStore.facts) ? rawStore.facts.length : 0) +
      (Array.isArray(rawStore.pinnedCorrections) ? rawStore.pinnedCorrections.length : 0) +
      (Array.isArray(rawStore.playbooks) ? rawStore.playbooks.length : 0);

    const sanitized = sanitizeMemoryStore(rawStore);
    const cleanTotal =
      sanitized.preferences.length +
      sanitized.goals.length +
      sanitized.facts.length +
      sanitized.pinnedCorrections.length +
      sanitized.playbooks.length;

    if (mode === 'replace') {
      this.state.memory = sanitized;
    } else {
      const current = this.ensureMemoryStore();
      const mergeItems = (existing: MemoryItem[], incoming: MemoryItem[], maxLen: number) => {
        const map = new Map<string, MemoryItem>();
        for (const item of [...existing, ...incoming]) {
          map.set(item.text.toLowerCase().replace(/\s+/g, ' '), item);
        }
        return Array.from(map.values()).slice(-maxLen);
      };
      const pbMap = new Map<string, PlaybookItem>();
      for (const pb of [...current.playbooks, ...sanitized.playbooks]) {
        pbMap.set(pb.title.toLowerCase(), pb);
      }
      this.state.memory = {
        preferences: mergeItems(current.preferences, sanitized.preferences, MAX_PREFERENCES),
        goals: mergeItems(current.goals, sanitized.goals, MAX_GOALS),
        facts: mergeItems(current.facts, sanitized.facts, MAX_FACTS),
        pinnedCorrections: mergeItems(
          current.pinnedCorrections,
          sanitized.pinnedCorrections,
          MAX_PINNED_CORRECTIONS
        ),
        playbooks: Array.from(pbMap.values()).slice(-MAX_PLAYBOOKS),
      };
    }

    this.saveState();
    return {
      ok: true,
      importedCount: cleanTotal,
      rejectedCount: Math.max(0, rawTotal - cleanTotal),
    };
  }

  public resetSafeMemory(): void {
    // Clears only soft correction lessons while preserving level, totalSuccesses, violations, and locked state
    this.state.correctionLessons = [];
    if (this.state.memory) {
      this.state.memory.pinnedCorrections = [];
    }
    this.saveState();
  }
}

export default PinkTikkyEvolutionEngine;
