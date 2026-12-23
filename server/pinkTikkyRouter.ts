/**
 * server/pinkTikkyRouter.ts
 * Modular Zero-Cost Multi-Provider AI Router for Pink Tikky
 *
 * Architecture goals:
 * - Zero-cost launch / Hackathon friendly: Flash-first Gemini (auto-retry without search on 429)
 *   + automatic failover to Cloudflare Workers AI, Groq, OpenRouter Free, or local Ollama.
 * - Future-proof Self-Hosted / SoloHost / Private GPU migration:
 *   set TIKKY_CUSTOM_AI_URL (OpenAI-compatible /v1/chat/completions) and/or TIKKY_PROVIDER_ORDER
 *   without rewriting application logic.
 * - Defense-in-depth Zero-PII scrubbing before any external provider dispatch.
 * - Per-provider circuit breaker, short-TTL popular query cache, and in-flight deduplication.
 *
 * Technical errors are logged strictly via console.warn and never leaked to end-user chat text.
 */

import type { GoogleGenAI } from '@google/genai';
import { ThinkingLevel } from '@google/genai';

export type ProviderId =
  | 'custom'
  | 'gemini'
  | 'cloudflare'
  | 'groq'
  | 'openrouter'
  | 'ollama';

export interface GroundingChunkItem {
  web?: { uri: string; title?: string };
}

export interface GroundingSourceItem {
  title: string;
  url: string;
}

export interface RouterMessage {
  role: 'user' | 'model';
  content: string;
}

export interface RouterRequest {
  systemPrompt: string;
  userMessage: string;
  screenContext: string;
  history: RouterMessage[];
  enableGoogleSearch: boolean;
}

export interface RouterSuccessResult {
  ok: true;
  reply: string;
  provider: ProviderId;
  model: string;
  groundingChunks: GroundingChunkItem[];
  groundingSources: GroundingSourceItem[];
  searchGrounded: boolean;
  cached?: boolean;
  deduped?: boolean;
  localAiUsed?: boolean;
}

export interface RouterFailureResult {
  ok: false;
  quotaLimited: boolean;
  unavailable: boolean;
  cooldownRemainingMs?: number;
  retryAfterSec?: number;
  reasonCode: string;
}

export type RouterResult = RouterSuccessResult | RouterFailureResult;

interface CacheEntry {
  expiresAt: number;
  reply: string;
  provider: ProviderId;
  model: string;
  groundingChunks: GroundingChunkItem[];
  groundingSources: GroundingSourceItem[];
  searchGrounded: boolean;
  localAiUsed?: boolean;
}

interface ProviderCooldownState {
  untilMs: number;
  consecutiveFailures: number;
}

const DEFAULT_PROVIDER_ORDER: readonly ProviderId[] = [
  'custom',
  'gemini',
  'cloudflare',
  'groq',
  'openrouter',
  'ollama',
];

const CACHE_TTL_MS = 5 * 60 * 1000; // 5-minute short cache for popular repeated questions
const CACHE_MAX_ENTRIES = 200;
const RATE_LIMIT_COOLDOWN_MS = 30_000;
const TRANSIENT_COOLDOWN_MS = 15_000;
const EXTERNAL_TIMEOUT_MS = 12_000;

const responseCache = new Map<string, CacheEntry>();
const inFlightMap = new Map<string, Promise<RouterResult>>();
const cooldownMap = new Map<ProviderId, ProviderCooldownState>();

/**
 * Defense-in-depth server-side Zero-PII scrubber before sending text to ANY provider.
 */
export function scrubPiiServerSide(input: string, maxLen = 2500): string {
  if (!input) return '';
  let text = input.slice(0, maxLen);
  // Email addresses
  text = text.replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[redacted-email]');
  // Potential API keys / bearer tokens
  text = text.replace(/\b(?:sk|gsk|cfat|or|AIza)[-_a-zA-Z0-9]{16,}\b/g, '[redacted-key]');
  text = text.replace(/bearer\s+[a-zA-Z0-9._\-]{16,}/gi, 'Bearer [redacted-token]');
  // Thai 13-digit national ID pattern
  text = text.replace(/\b\d{1}-?\d{4}-?\d{5}-?\d{2}-?\d{1}\b/g, '[redacted-id]');
  // Card-like 13-19 digit sequences
  text = text.replace(/\b(?:\d[ -]?){13,19}\b/g, '[redacted-number]');
  // Phone numbers (Thai & intl)
  text = text.replace(/(?:\+?\d{1,3}[-.\s]?)?(?:\(?0\d{1,2}\)?[-.\s]?)\d{3}[-.\s]?\d{3,4}\b/g, '[redacted-phone]');
  return text.trim();
}

export function isTimeSensitiveQuery(msg: string): boolean {
  return /(กี่โมง|เวลาเท่าไหร่|เวลานี้|ตอนนี้กี่โมง|วันนี้วันอะไร|ข่าวล่าสุด|ข่าววันนี้|ราคาวันนี้|อากาศวันนี้|ฝนตกไหม|ตอนนี้|ล่าสุด|what time|current time|today'?s|latest news|live price|right now|weather|ตอบใหม่|ลองตอบอีก|try again)/i.test(
    msg
  );
}

function normalizeCacheKey(msg: string, screenCtx: string, enableSearch: boolean): string {
  const cleanMsg = msg
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);
  const screenMatch = screenCtx.match(/-\s*Active Screen:\s*([^\n]+)/i);
  const screenTag = (screenMatch?.[1] || 'global').toLowerCase().trim().slice(0, 60);
  return `${enableSearch ? 's' : 'n'}::${screenTag}::${cleanMsg}`;
}

function parseProviderOrder(): ProviderId[] {
  const raw = (process.env.TIKKY_PROVIDER_ORDER || '').trim();
  if (!raw) return [...DEFAULT_PROVIDER_ORDER];
  const valid = new Set<ProviderId>(DEFAULT_PROVIDER_ORDER);
  const parsed = raw
    .split(',')
    .map((s) => s.trim().toLowerCase() as ProviderId)
    .filter((id) => valid.has(id));
  return parsed.length > 0 ? Array.from(new Set(parsed)) : [...DEFAULT_PROVIDER_ORDER];
}

function isProviderCoolingDown(id: ProviderId): boolean {
  const state = cooldownMap.get(id);
  if (!state) return false;
  if (state.untilMs <= Date.now()) {
    return false;
  }
  return true;
}

function markProviderRateLimited(id: ProviderId, detail: string): void {
  const prev = cooldownMap.get(id);
  cooldownMap.set(id, {
    untilMs: Date.now() + RATE_LIMIT_COOLDOWN_MS,
    consecutiveFailures: (prev?.consecutiveFailures || 0) + 1,
  });
  console.warn(`[PinkTikkyRouter:${id}] Rate limited; cooldown ${RATE_LIMIT_COOLDOWN_MS / 1000}s.`, detail);
}

function markProviderTransientFailure(id: ProviderId, detail: string): void {
  const prev = cooldownMap.get(id);
  const count = (prev?.consecutiveFailures || 0) + 1;
  const durationMs = count >= 2 ? TRANSIENT_COOLDOWN_MS : 5_000;
  cooldownMap.set(id, {
    untilMs: Date.now() + durationMs,
    consecutiveFailures: count,
  });
  console.warn(`[PinkTikkyRouter:${id}] Transient error (fail #${count}); cooldown ${durationMs / 1000}s.`, detail);
}

function clearProviderCooldown(id: ProviderId): void {
  cooldownMap.delete(id);
}

function isRateLimitError(msg: string, status?: number): boolean {
  return status === 429 || /429|resource_exhausted|rate[_\s-]?limit|too many requests/i.test(msg);
}

function storeCache(key: string, entry: Omit<CacheEntry, 'expiresAt'>): void {
  if (!key || !entry.reply) return;
  if (responseCache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey) responseCache.delete(oldestKey);
  }
  responseCache.set(key, {
    ...entry,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
}

function extractInteractionSources(interaction: unknown): {
  groundingChunks: GroundingChunkItem[];
  groundingSources: GroundingSourceItem[];
} {
  const seen = new Set<string>();
  const groundingChunks: GroundingChunkItem[] = [];
  const groundingSources: GroundingSourceItem[] = [];
  const steps = (interaction as { steps?: Array<Record<string, unknown>> })?.steps;
  if (!Array.isArray(steps)) return { groundingChunks, groundingSources };

  const pushUrl = (url: string, title?: string) => {
    const cleanUrl = (url || '').trim();
    if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl) || seen.has(cleanUrl)) return;
    seen.add(cleanUrl);
    const cleanTitle = (title || cleanUrl).trim();
    groundingChunks.push({ web: { uri: cleanUrl, title: cleanTitle } });
    groundingSources.push({ title: cleanTitle, url: cleanUrl });
  };

  for (const step of steps) {
    if (step?.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content as Array<Record<string, unknown>>) {
        if (block?.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations as Array<Record<string, unknown>>) {
            if (ann?.type === 'url_citation' && typeof ann.url === 'string') {
              pushUrl(ann.url, typeof ann.title === 'string' ? ann.title : undefined);
            }
          }
        }
      }
    } else if (step?.type === 'google_search_result' && Array.isArray(step.result)) {
      for (const item of step.result as Array<Record<string, unknown>>) {
        if (typeof item?.url === 'string') {
          pushUrl(item.url, typeof item.title === 'string' ? item.title : undefined);
        }
      }
    }
  }

  return { groundingChunks, groundingSources };
}

/**
 * Shared OpenAI-compatible chat completions adapter used by:
 * - Self-Hosted / SoloHost / Private GPU / LiteLLM (TIKKY_CUSTOM_AI_URL)
 * - Groq (api.groq.com)
 * - OpenRouter Free (openrouter.ai)
 */
async function callOpenAiCompatibleProvider(params: {
  id: ProviderId;
  endpointUrl: string;
  apiKey?: string;
  model: string;
  systemPrompt: string;
  userMessage: string;
  history: RouterMessage[];
  extraHeaders?: Record<string, string>;
}): Promise<{ ok: true; reply: string; model: string } | { ok: false; rateLimited: boolean; detail: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), EXTERNAL_TIMEOUT_MS);

  try {
    const messages = [
      { role: 'system', content: params.systemPrompt },
      ...params.history.slice(-10).map((item) => ({
        role: item.role === 'model' ? 'assistant' : 'user',
        content: item.content,
      })),
      { role: 'user', content: params.userMessage },
    ];

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(params.extraHeaders || {}),
    };
    if (params.apiKey) {
      headers.Authorization = `Bearer ${params.apiKey}`;
    }

    const resp = await fetch(params.endpointUrl, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: params.model,
        messages,
        stream: false,
      }),
    });

    if (!resp.ok) {
      const errBody = await resp.text().catch(() => '');
      return {
        ok: false,
        rateLimited: isRateLimitError(errBody, resp.status),
        detail: `HTTP ${resp.status}`,
      };
    }

    const data = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      model?: string;
    };
    const reply = (data?.choices?.[0]?.message?.content || '').trim();
    if (!reply) {
      return { ok: false, rateLimited: false, detail: 'Empty completion content' };
    }
    return { ok: true, reply, model: data.model || params.model };
  } catch (err: unknown) {
    const detail = err instanceof Error ? err.message : String(err);
    return { ok: false, rateLimited: isRateLimitError(detail), detail };
  } finally {
    clearTimeout(timer);
  }
}

async function callCloudflareWorkersAiProvider(params: {
  accountId: string;
  apiToken: string;
  model: string;
  systemPrompt: string;
  userMessage: string;
  history: RouterMessage[];
}): Promise<{ ok: true; reply: string; model: string } | { ok: false; rateLimited: boolean; detail: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), EXTERNAL_TIMEOUT_MS);
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(params.accountId)}/ai/run/${params.model}`;

  try {
    const messages = [
      { role: 'system', content: params.systemPrompt },
      ...params.history.slice(-10).map((item) => ({
        role: item.role === 'model' ? 'assistant' : 'user',
        content: item.content,
      })),
      { role: 'user', content: params.userMessage },
    ];

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.apiToken}`,
      },
      signal: controller.signal,
      body: JSON.stringify({ messages }),
    });

    if (!resp.ok) {
      const errBody = await resp.text().catch(() => '');
      return {
        ok: false,
        rateLimited: isRateLimitError(errBody, resp.status),
        detail: `HTTP ${resp.status}`,
      };
    }

    const data = (await resp.json()) as {
      result?: { response?: string };
      success?: boolean;
    };
    const reply = (data?.result?.response || '').trim();
    if (!reply) {
      return { ok: false, rateLimited: false, detail: 'Empty Cloudflare AI response' };
    }
    return { ok: true, reply, model: params.model };
  } catch (err: unknown) {
    const detail = err instanceof Error ? err.message : String(err);
    return { ok: false, rateLimited: isRateLimitError(detail), detail };
  } finally {
    clearTimeout(timer);
  }
}

async function callOllamaProvider(params: {
  baseUrl: string;
  model: string;
  systemPrompt: string;
  userMessage: string;
  history: RouterMessage[];
}): Promise<{ ok: true; reply: string; model: string } | { ok: false; rateLimited: boolean; detail: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);

  try {
    const messages = [
      { role: 'system', content: params.systemPrompt },
      ...params.history.slice(-10).map((item) => ({
        role: item.role === 'model' ? 'assistant' : 'user',
        content: item.content,
      })),
      { role: 'user', content: params.userMessage },
    ];

    const resp = await fetch(`${params.baseUrl.replace(/\/+$/, '')}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({ model: params.model, stream: false, messages }),
    });

    if (!resp.ok) {
      return { ok: false, rateLimited: resp.status === 429, detail: `HTTP ${resp.status}` };
    }

    const data = (await resp.json()) as {
      message?: { content?: string };
      response?: string;
    };
    const reply = (data?.message?.content || data?.response || '').trim();
    if (!reply) {
      return { ok: false, rateLimited: false, detail: 'Empty Ollama reply' };
    }
    return { ok: true, reply, model: `ollama:${params.model}` };
  } catch (err: unknown) {
    return {
      ok: false,
      rateLimited: false,
      detail: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiProvider(
  ai: GoogleGenAI,
  req: RouterRequest
): Promise<
  | {
      ok: true;
      reply: string;
      model: string;
      groundingChunks: GroundingChunkItem[];
      groundingSources: GroundingSourceItem[];
      searchGrounded: boolean;
    }
  | { ok: false; rateLimited: boolean; detail: string }
> {
  const historyTranscript = req.history
    .map((item) => `${item.role === 'model' ? 'Pink Tikky' : 'User'}: ${item.content}`)
    .join('\n');
  const composedPrompt = [
    historyTranscript ? `=== MULTI-TURN CONVERSATION MEMORY (MOST RECENT TURNS) ===\n${historyTranscript}` : '',
    `=== CURRENT USER MESSAGE ===\n${req.userMessage}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  // Flash-first ordering: start with fastest, highest-quota Flash Lite model
  // Auto-Retry immediately without Search Grounding if Search call hits 429 or fails
  const interactionCandidates: Array<{
    model: string;
    thinkingLevel: 'minimal' | 'low';
    useSearch: boolean;
  }> = req.enableGoogleSearch
    ? [
        { model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal', useSearch: true },
        { model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal', useSearch: false },
        { model: 'gemini-helium', thinkingLevel: 'minimal', useSearch: false },
        { model: 'gemini-4-hydrogen', thinkingLevel: 'low', useSearch: false },
      ]
    : [
        { model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal', useSearch: false },
        { model: 'gemini-helium', thinkingLevel: 'minimal', useSearch: false },
        { model: 'gemini-4-hydrogen', thinkingLevel: 'low', useSearch: false },
      ];

  let lastDetail = '';
  let rateLimitHits = 0;

  for (const candidate of interactionCandidates) {
    try {
      const interaction = await ai.interactions.create({
        model: candidate.model,
        input: composedPrompt,
        system_instruction: req.systemPrompt,
        generation_config: {
          thinking_level: candidate.thinkingLevel,
        },
        ...(candidate.useSearch ? { tools: [{ type: 'google_search' as const }] } : {}),
        store: false,
      });

      const replyText = (interaction.output_text ?? '').trim();
      if (replyText) {
        const { groundingChunks, groundingSources } = extractInteractionSources(interaction);
        return {
          ok: true,
          reply: replyText,
          model: candidate.model,
          groundingChunks,
          groundingSources,
          searchGrounded: groundingSources.length > 0,
        };
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err ?? '');
      lastDetail = `${candidate.model}(search=${candidate.useSearch}): ${msg}`;
      if (isRateLimitError(msg)) {
        rateLimitHits += 1;
        console.warn(`[PinkTikkyRouter:gemini] ${candidate.model} (search=${candidate.useSearch}) rate-limited; auto-retrying fallback.`);
      } else {
        console.warn(`[PinkTikkyRouter:gemini] ${candidate.model} (search=${candidate.useSearch}) failed:`, msg.slice(0, 180));
      }
    }
  }

  // Secondary non-search generateContent failover only if not fully rate-limited
  if (rateLimitHits < interactionCandidates.length) {
    try {
      const contents = [
        ...req.history.map((item) => ({
          role: item.role,
          parts: [{ text: item.content }],
        })),
        {
          role: 'user' as const,
          parts: [{ text: req.userMessage }],
        },
      ];
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash-lite',
        contents,
        config: {
          systemInstruction: req.systemPrompt,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        },
      });
      const replyText = (response.text ?? '').trim();
      if (replyText) {
        return {
          ok: true,
          reply: replyText,
          model: 'gemini-3.5-flash-lite',
          groundingChunks: [],
          groundingSources: [],
          searchGrounded: false,
        };
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err ?? '');
      lastDetail = `generateContent failover: ${msg}`;
      if (isRateLimitError(msg)) rateLimitHits += 1;
    }
  }

  return {
    ok: false,
    rateLimited: rateLimitHits > 0 && rateLimitHits >= interactionCandidates.length,
    detail: lastDetail || 'All Gemini candidates unavailable',
  };
}

/**
 * Executes a Pink Tikky brain query through the modular zero-cost provider chain.
 * Supports:
 * - Short-TTL popular query response caching
 * - In-flight duplicate query coalescing (protects free quotas under traffic spikes)
 * - Per-provider circuit breaker (failover without blocking other providers)
 * - Server-side Zero-PII scrubbing before external dispatch
 */
export async function routePinkTikkyBrainQuery(
  rawReq: RouterRequest,
  getGeminiClient: () => GoogleGenAI | null
): Promise<RouterResult> {
  // Defense-in-depth Zero-PII scrub
  const scrubbedReq: RouterRequest = {
    ...rawReq,
    userMessage: scrubPiiServerSide(rawReq.userMessage, 2500),
    systemPrompt: scrubPiiServerSide(rawReq.systemPrompt, 16000),
    history: rawReq.history.map((item) => ({
      role: item.role,
      content: scrubPiiServerSide(item.content, 800),
    })),
  };

  // Cache only non-time-sensitive queries without deep conflicting multi-turn history
  const cacheAllowed =
    !isTimeSensitiveQuery(scrubbedReq.userMessage) && scrubbedReq.history.length <= 2;
  const cacheKey = cacheAllowed
    ? normalizeCacheKey(
        scrubbedReq.userMessage,
        scrubbedReq.screenContext,
        scrubbedReq.enableGoogleSearch
      )
    : '';

  if (cacheAllowed && cacheKey) {
    const cached = responseCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      // Refresh LRU order
      responseCache.delete(cacheKey);
      responseCache.set(cacheKey, cached);
      return {
        ok: true,
        reply: cached.reply,
        provider: cached.provider,
        model: cached.model,
        groundingChunks: cached.groundingChunks,
        groundingSources: cached.groundingSources,
        searchGrounded: cached.searchGrounded,
        localAiUsed: cached.localAiUsed,
        cached: true,
      };
    }
    if (cached) responseCache.delete(cacheKey);

    const existingInFlight = inFlightMap.get(cacheKey);
    if (existingInFlight) {
      const shared = await existingInFlight;
      return shared.ok ? { ...shared, deduped: true } : shared;
    }
  }

  const executeChain = async (): Promise<RouterResult> => {
    const order = parseProviderOrder();
    let anyConfigured = false;
    let sawRateLimit = false;
    let shortestCooldownMs = RATE_LIMIT_COOLDOWN_MS;

    for (const providerId of order) {
      if (providerId === 'custom') {
        const rawUrl = (process.env.TIKKY_CUSTOM_AI_URL || '').trim();
        if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) continue;
        anyConfigured = true;
        if (isProviderCoolingDown('custom')) {
          sawRateLimit = true;
          continue;
        }
        const endpointUrl = rawUrl.replace(/\/+$/, '').endsWith('/chat/completions')
          ? rawUrl.replace(/\/+$/, '')
          : `${rawUrl.replace(/\/+$/, '')}/v1/chat/completions`;
        const res = await callOpenAiCompatibleProvider({
          id: 'custom',
          endpointUrl,
          apiKey: (process.env.TIKKY_CUSTOM_AI_KEY || '').trim() || undefined,
          model: (process.env.TIKKY_CUSTOM_AI_MODEL || 'default').trim(),
          systemPrompt: scrubbedReq.systemPrompt,
          userMessage: scrubbedReq.userMessage,
          history: scrubbedReq.history,
        });
        if (res.ok) {
          clearProviderCooldown('custom');
          return {
            ok: true,
            reply: res.reply,
            provider: 'custom',
            model: res.model,
            groundingChunks: [],
            groundingSources: [],
            searchGrounded: false,
            localAiUsed: true,
          };
        }
        if (res.rateLimited) {
          sawRateLimit = true;
          markProviderRateLimited('custom', res.detail);
        } else {
          markProviderTransientFailure('custom', res.detail);
        }
        continue;
      }

      if (providerId === 'gemini') {
        const ai = getGeminiClient();
        if (!ai) continue;
        anyConfigured = true;
        if (isProviderCoolingDown('gemini')) {
          sawRateLimit = true;
          const remain = (cooldownMap.get('gemini')?.untilMs || 0) - Date.now();
          if (remain > 0) shortestCooldownMs = Math.min(shortestCooldownMs, remain);
          continue;
        }
        const res = await callGeminiProvider(ai, scrubbedReq);
        if (res.ok) {
          clearProviderCooldown('gemini');
          return {
            ok: true,
            reply: res.reply,
            provider: 'gemini',
            model: res.model,
            groundingChunks: res.groundingChunks,
            groundingSources: res.groundingSources,
            searchGrounded: res.searchGrounded,
          };
        }
        if (res.rateLimited) {
          sawRateLimit = true;
          markProviderRateLimited('gemini', res.detail);
        } else {
          markProviderTransientFailure('gemini', res.detail);
        }
        continue;
      }

      if (providerId === 'cloudflare') {
        const accountId = (process.env.CF_ACCOUNT_ID || '').trim();
        const apiToken = (process.env.CF_API_TOKEN || '').trim();
        if (!accountId || !apiToken) continue;
        anyConfigured = true;
        if (isProviderCoolingDown('cloudflare')) {
          sawRateLimit = true;
          continue;
        }
        const res = await callCloudflareWorkersAiProvider({
          accountId,
          apiToken,
          model: (process.env.CF_AI_MODEL || '@cf/meta/llama-3.3-70b-instruct-fp8-fast').trim(),
          systemPrompt: scrubbedReq.systemPrompt,
          userMessage: scrubbedReq.userMessage,
          history: scrubbedReq.history,
        });
        if (res.ok) {
          clearProviderCooldown('cloudflare');
          return {
            ok: true,
            reply: res.reply,
            provider: 'cloudflare',
            model: res.model,
            groundingChunks: [],
            groundingSources: [],
            searchGrounded: false,
          };
        }
        if (res.rateLimited) {
          sawRateLimit = true;
          markProviderRateLimited('cloudflare', res.detail);
        } else {
          markProviderTransientFailure('cloudflare', res.detail);
        }
        continue;
      }

      if (providerId === 'groq') {
        const apiKey = (process.env.GROQ_API_KEY || '').trim();
        if (!apiKey) continue;
        anyConfigured = true;
        if (isProviderCoolingDown('groq')) {
          sawRateLimit = true;
          continue;
        }
        const res = await callOpenAiCompatibleProvider({
          id: 'groq',
          endpointUrl: 'https://api.groq.com/openai/v1/chat/completions',
          apiKey,
          model: (process.env.GROQ_MODEL || 'openai/gpt-oss-120b').trim(),
          systemPrompt: scrubbedReq.systemPrompt,
          userMessage: scrubbedReq.userMessage,
          history: scrubbedReq.history,
        });
        if (res.ok) {
          clearProviderCooldown('groq');
          return {
            ok: true,
            reply: res.reply,
            provider: 'groq',
            model: res.model,
            groundingChunks: [],
            groundingSources: [],
            searchGrounded: false,
          };
        }
        if (res.rateLimited) {
          sawRateLimit = true;
          markProviderRateLimited('groq', res.detail);
        } else {
          markProviderTransientFailure('groq', res.detail);
        }
        continue;
      }

      if (providerId === 'openrouter') {
        const apiKey = (process.env.OPENROUTER_API_KEY || '').trim();
        if (!apiKey) continue;
        anyConfigured = true;
        if (isProviderCoolingDown('openrouter')) {
          sawRateLimit = true;
          continue;
        }
        const res = await callOpenAiCompatibleProvider({
          id: 'openrouter',
          endpointUrl: 'https://openrouter.ai/api/v1/chat/completions',
          apiKey,
          model: (process.env.OPENROUTER_MODEL || 'openrouter/free').trim(),
          systemPrompt: scrubbedReq.systemPrompt,
          userMessage: scrubbedReq.userMessage,
          history: scrubbedReq.history,
          extraHeaders: {
            'X-Title': 'UniSociety Pink Tikky',
          },
        });
        if (res.ok) {
          clearProviderCooldown('openrouter');
          return {
            ok: true,
            reply: res.reply,
            provider: 'openrouter',
            model: res.model,
            groundingChunks: [],
            groundingSources: [],
            searchGrounded: false,
          };
        }
        if (res.rateLimited) {
          sawRateLimit = true;
          markProviderRateLimited('openrouter', res.detail);
        } else {
          markProviderTransientFailure('openrouter', res.detail);
        }
        continue;
      }

      if (providerId === 'ollama') {
        const rawUrl = (process.env.LOCAL_AI_URL || process.env.VITE_LOCAL_AI_URL || '').trim();
        if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) continue;
        anyConfigured = true;
        if (isProviderCoolingDown('ollama')) continue;
        const res = await callOllamaProvider({
          baseUrl: rawUrl,
          model: (process.env.LOCAL_AI_MODEL || process.env.VITE_LOCAL_AI_MODEL || 'qwen2.5').trim(),
          systemPrompt: scrubbedReq.systemPrompt,
          userMessage: scrubbedReq.userMessage,
          history: scrubbedReq.history,
        });
        if (res.ok) {
          clearProviderCooldown('ollama');
          return {
            ok: true,
            reply: res.reply,
            provider: 'ollama',
            model: res.model,
            groundingChunks: [],
            groundingSources: [],
            searchGrounded: false,
            localAiUsed: true,
          };
        }
        markProviderTransientFailure('ollama', res.detail);
      }
    }

    if (!anyConfigured) {
      return {
        ok: false,
        quotaLimited: false,
        unavailable: true,
        reasonCode: 'MISSING_PROVIDER',
      };
    }

    if (sawRateLimit) {
      const safeCooldownMs = Math.max(1000, Math.min(RATE_LIMIT_COOLDOWN_MS, shortestCooldownMs));
      return {
        ok: false,
        quotaLimited: true,
        unavailable: false,
        cooldownRemainingMs: safeCooldownMs,
        retryAfterSec: Math.ceil(safeCooldownMs / 1000),
        reasonCode: 'RATE_LIMITED',
      };
    }

    return {
      ok: false,
      quotaLimited: false,
      unavailable: true,
      reasonCode: 'UPSTREAM_UNAVAILABLE',
    };
  };

  const promise = executeChain();
  if (cacheAllowed && cacheKey) {
    inFlightMap.set(cacheKey, promise);
  }

  try {
    const result = await promise;
    if (result.ok && cacheAllowed && cacheKey) {
      storeCache(cacheKey, {
        reply: result.reply,
        provider: result.provider,
        model: result.model,
        groundingChunks: result.groundingChunks,
        groundingSources: result.groundingSources,
        searchGrounded: result.searchGrounded,
        localAiUsed: result.localAiUsed,
      });
    }
    return result;
  } finally {
    if (cacheAllowed && cacheKey) {
      inFlightMap.delete(cacheKey);
    }
  }
}

export function getPinkTikkyProviderStatusSummary(): Array<{
  id: ProviderId;
  configured: boolean;
  coolingDown: boolean;
}> {
  const order = parseProviderOrder();
  return order.map((id) => {
    let configured = false;
    if (id === 'custom') configured = Boolean(process.env.TIKKY_CUSTOM_AI_URL?.trim());
    if (id === 'gemini') configured = Boolean(process.env.GEMINI_API_KEY?.trim());
    if (id === 'cloudflare') {
      configured = Boolean(process.env.CF_ACCOUNT_ID?.trim() && process.env.CF_API_TOKEN?.trim());
    }
    if (id === 'groq') configured = Boolean(process.env.GROQ_API_KEY?.trim());
    if (id === 'openrouter') configured = Boolean(process.env.OPENROUTER_API_KEY?.trim());
    if (id === 'ollama') {
      configured = Boolean((process.env.LOCAL_AI_URL || process.env.VITE_LOCAL_AI_URL)?.trim());
    }
    return {
      id,
      configured,
      coolingDown: isProviderCoolingDown(id),
    };
  });
}
