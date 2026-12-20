/**
 * PinkTikkyEvolutionEngine.ts
 * Local-First, Zero-PII Self-Evolution & Resonance Memory Engine for Pink Tikky
 * Copyright © 2026 Ms. Ramida Moonchai — All Rights Reserved.
 */

export interface EvolutionLesson {
  id: string;
  timestamp: number;
  summary: string;
  type: 'success' | 'soft_correction' | 'violation';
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
}

const EVOLUTION_STORAGE_PREFIX = 'unisociety_tikky_evolution_';
const MAX_SUCCESS_PATTERNS = 50;
const MAX_CORRECTION_LESSONS = 30;
const VIOLATION_LOCK_THRESHOLD = 3;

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
    this.state.resonanceScore += 15;
    this.state.totalSuccesses += 1;

    const lesson: EvolutionLesson = {
      id: createLessonId('suc'),
      timestamp: Date.now(),
      summary: sanitizeSummary(patternSummary),
      type: 'success',
    };

    this.state.successPatterns = [...this.state.successPatterns, lesson].slice(-MAX_SUCCESS_PATTERNS);
    this.recalculateLevel();
    this.saveState();
    return this.getState();
  }

  public recordSoftCorrection(reason: string): EvolutionState {
    this.state.resonanceScore = Math.max(0, this.state.resonanceScore - 10);
    this.state.totalCorrections += 1;

    const lesson: EvolutionLesson = {
      id: createLessonId('cor'),
      timestamp: Date.now(),
      summary: sanitizeSummary(reason),
      type: 'soft_correction',
    };

    this.state.correctionLessons = [...this.state.correctionLessons, lesson].slice(
      -MAX_CORRECTION_LESSONS
    );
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
    };
  }

  public getResonancePromptContext(): string {
    const recentSuccesses = this.state.successPatterns
      .slice(-5)
      .map((item, idx) => `  ${idx + 1}. ${item.summary}`)
      .join('\n');

    const recentCorrections = this.state.correctionLessons
      .slice(-3)
      .map((item, idx) => `  ${idx + 1}. ${item.summary}`)
      .join('\n');

    const lines: string[] = [
      '=== PINK TIKKY EVOLUTION & RESONANCE CONTEXT (LOCAL ZERO-PII) ===',
      `- Current Level: Lv.${this.state.level} (Total Successes: ${this.state.totalSuccesses})`,
      `- Resonance Score: ${this.state.resonanceScore}`,
      `- Soft Corrections Learned: ${this.state.totalCorrections}`,
      `- Safety Violations Count: ${this.state.violations} (Locked: ${this.state.locked ? 'YES' : 'NO'})`,
    ];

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

  public resetSafeMemory(): void {
    // Clears only soft correction lessons while preserving level, totalSuccesses, and violations
    this.state.correctionLessons = [];
    this.saveState();
  }
}

export default PinkTikkyEvolutionEngine;
