import type { AppScreenId, EcosystemPillarId, PopSocialRouteId } from '../types/popsocial';

export interface VisibleAppMenu {
  element: HTMLElement;
  label: string;
  normalized: string;
}

export interface HumanSocialNavHooks {
  activeScreen?: AppScreenId;
  activeRoute?: PopSocialRouteId;
  onNavigateHome?: () => void;
  onNavigateRoute?: (route: PopSocialRouteId) => void;
  onOpenPillar?: (pillar: EcosystemPillarId) => void;
  onNavigateLegal?: (tab?: 'privacy' | 'terms') => void;
}

export interface HumanSocialNavResult {
  handled: boolean;
  action?: 'walk' | 'run' | 'wave-laugh' | 'pointing';
  navigated?: boolean;
  replyTh?: string;
  replyEn?: string;
  matchedLabel?: string;
}

function normalizeLabel(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isElementInteractableAndVisible(el: HTMLElement): boolean {
  if (!el || !el.isConnected) return false;
  if (el.closest('[data-pink-tikky-root="true"]')) return false;
  if (el.getAttribute('aria-hidden') === 'true') return false;
  if ((el as HTMLButtonElement).disabled) return false;
  if (el.getAttribute('aria-disabled') === 'true') return false;

  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
    return false;
  }

  const rect = el.getBoundingClientRect();
  return rect.width >= 16 && rect.height >= 16;
}

/**
 * Dynamically scans all currently visible, clickable interactive menus, buttons, tabs, and links
 * across the entire UniSociety & PopSocial DOM — strictly excluding Pink Tikky's own UI.
 */
export function scanVisibleAppMenus(): VisibleAppMenu[] {
  if (typeof document === 'undefined' || typeof window === 'undefined') return [];

  const selector = [
    'a[href]',
    'button',
    '[role="button"]',
    '[role="tab"]',
    '[role="menuitem"]',
    '[data-nav]',
    '[data-route]',
  ].join(', ');

  const nodes = document.querySelectorAll<HTMLElement>(selector);
  const results: VisibleAppMenu[] = [];
  const seen = new Set<HTMLElement>();

  for (const el of nodes) {
    if (seen.has(el) || !isElementInteractableAndVisible(el)) continue;
    seen.add(el);

    const rawText = (
      el.getAttribute('aria-label') ||
      el.getAttribute('title') ||
      el.textContent ||
      ''
    )
      .replace(/\s+/g, ' ')
      .trim();

    if (!rawText || rawText.length < 2 || rawText.length > 90) continue;
    const normalized = normalizeLabel(rawText);
    if (!normalized || normalized.length < 2) continue;

    results.push({
      element: el,
      label: rawText,
      normalized,
    });
  }

  return results;
}

/**
 * Returns deduplicated, Zero-PII visible menu labels on the current screen so Pink Tikky's AI brain
 * knows exactly what menus are real and available right now.
 */
export function getVisibleMenuLabels(limit = 36): string[] {
  const menus = scanVisibleAppMenus();
  const unique = new Set<string>();
  const labels: string[] = [];

  for (const menu of menus) {
    const clean = menu.label.trim();
    const key = clean.toLowerCase();
    if (!clean || unique.has(key)) continue;
    unique.add(key);
    labels.push(clean);
    if (labels.length >= limit) break;
  }

  return labels;
}

function clickElementSmoothly(el: HTMLElement): void {
  try {
    el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
  } catch {
    // Ignore scrollIntoView errors
  }
  try {
    el.click();
  } catch {
    // Ignore synthetic click errors
  }
}

function findBestVisibleDomMenu(query: string): VisibleAppMenu | null {
  const cleanedQuery = normalizeLabel(
    query
      .replace(
        /(พาไปดู|พาไปหน้า|พาไปที่|พาไป|ไปดูหน้า|ไปดู|ไปที่หน้า|ไปที่|ไปหน้า|เปิดหน้า|เปิดดู|เปิด|เข้าหน้า|เข้าดู|เข้า|กดปุ่ม|กดเข้า|กด|อยากดู|อยากเข้า|ขอดู|ให้ดูหน่อย|หน่อยซิ|หน่อยสิ|หน่อยนะ|หน่อยค่ะ|หน่อยครับ|หน่อย|ได้ไหม|ด้วยค่ะ|ด้วยครับ|ค่ะ|ครับ|นะคะ|ค่า|ซิ|สิ|พิ้งค์ทิกกี้|พิ้งค์\s*ทิกกี้|เสือน้อย|pink\s*tikky)/gi,
        ' '
      )
      .replace(
        /\b(take me to|show me|go to|open|navigate to|click|tap|press|let me see|i want to watch|i want to see|please|the|page|tab|menu|section|hub)\b/gi,
        ' '
      )
  );

  if (!cleanedQuery || cleanedQuery.length < 2) return null;
  const queryTokens = cleanedQuery.split(' ').filter((t) => t.length >= 2);
  if (queryTokens.length === 0) return null;

  const menus = scanVisibleAppMenus();
  let bestMenu: VisibleAppMenu | null = null;
  let bestScore = 0;

  for (const menu of menus) {
    const norm = menu.normalized;
    let score = 0;

    if (norm === cleanedQuery) {
      score = 100;
    } else if (norm.startsWith(cleanedQuery) || cleanedQuery.startsWith(norm)) {
      score = 82;
    } else if (norm.includes(cleanedQuery)) {
      score = 72;
    } else if (cleanedQuery.length >= 4 && cleanedQuery.includes(norm) && norm.length >= 3) {
      score = 64;
    } else {
      const matchedTokens = queryTokens.filter((tok) => norm.includes(tok));
      if (matchedTokens.length > 0) {
        const ratio = matchedTokens.length / queryTokens.length;
        if (ratio >= 0.6) {
          score = Math.round(45 + ratio * 25);
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestMenu = menu;
    }
  }

  return bestScore >= 60 ? bestMenu : null;
}

function tryClickPopClipsTab(): boolean {
  const menus = scanVisibleAppMenus();
  const popClipMenu = menus.find((m) =>
    /(popclips|pop clips|ป๊อปคลิป|คลิปสั้น|reels|shorts)/i.test(m.label)
  );
  if (popClipMenu) {
    clickElementSmoothly(popClipMenu.element);
    return true;
  }
  return false;
}

/**
 * Human-Like Social & Ecosystem Navigator:
 * Understands natural Thai/English navigation requests across UniSociety pillars, PopSocial routes,
 * PopClips short videos, and any real visible button/tab on screen.
 */
export function tryHumanSocialNavigation(
  rawCommand: string,
  hooks: HumanSocialNavHooks
): HumanSocialNavResult {
  const cleaned = rawCommand.trim();
  const lower = cleaned.toLowerCase();
  if (!cleaned) return { handled: false };

  // Never hijack pure informational questions like "Modern Trade คืออะไร" or "ฟีดทำอะไรได้บ้าง"
  const isPureQuestion =
    /(คืออะไร|หมายถึงอะไร|ทำอะไรได้บ้าง|อธิบาย|เล่าให้ฟังเกี่ยวกับ|แตกต่างกันยังไง|what is|explain|tell me about|how does|why is)/i.test(
      lower
    ) &&
    !/(พาไป|เปิด|ไปหน้า|เข้าหน้า|กด|อยากดู|go to|open|take me|show me)/i.test(lower);
  if (isPureQuestion) {
    return { handled: false };
  }

  // 1. PopClips / Short Video Social Experience
  if (
    /(คลิปสั้น|ป๊อปคลิป|popclips|pop clips|short video|short clips|watch clips|ดูคลิปสนุก)/i.test(
      lower
    ) &&
    !/(คลิปข่าวจริง|ข่าวจริง|field video)/i.test(lower)
  ) {
    const clickedDirectly = tryClickPopClipsTab();
    if (!clickedDirectly) {
      hooks.onNavigateRoute?.('feed');
      if (typeof window !== 'undefined') {
        window.setTimeout(() => {
          tryClickPopClipsTab();
        }, 420);
      }
    }
    return {
      handled: true,
      action: 'run',
      navigated: true,
      matchedLabel: 'PopClips',
      replyTh:
        'ได้เลยค่า! พิ้งค์ทิกกี้พามาดู PopClips คลิปสั้นสนุกๆ บนหน้าฟีดแล้วนะคะ เลื่อนดูเพลินๆ หรืออยากให้ช่วยเลื่อนฟีดบอกน้องได้ตลอดเลยค่ะ!',
      replyEn:
        'Yay! Taking you right to PopClips short videos on the Feed! Enjoy watching, and just tell me anytime if you want me to scroll for you!',
    };
  }

  // 2. Direct UniSociety Ecosystem Pillars
  if (
    /(หน้าตลาด|ตลาดซื้อขาย|ซื้อขายสินค้า|สินค้า|ช้อปปิ้ง|modern trade|trade hub|marketplace|shop)/i.test(
      lower
    ) &&
    /(พาไป|ไป|เปิด|เข้า|อยากดู|ดู|go|open|take|show|visit)/i.test(lower)
  ) {
    hooks.onOpenPillar?.('modern-trade');
    return {
      handled: true,
      action: 'run',
      navigated: true,
      matchedLabel: 'Modern Trade Hub',
      replyTh:
        'พามาที่หน้าตลาด Modern Trade Hub ศูนย์การค้าระดับโลกของ UniSociety แล้วนะคะ! อยากดูโซนไหนหรืออยากให้พิ้งค์ทิกกี้ช่วยแนะนำสินค้า บอกได้เลยค่ะ',
      replyEn:
        'Here we are at the Modern Trade Hub on UniSociety! Let me know what you would like to explore next!',
    };
  }

  if (
    /(หน้าขนส่ง|ขนส่ง|โลจิสติกส์|ส่งของ|logistic|logistics|pilogis|shipping|delivery)/i.test(
      lower
    ) &&
    /(พาไป|ไป|เปิด|เข้า|อยากดู|ดู|go|open|take|show|visit)/i.test(lower)
  ) {
    hooks.onOpenPillar?.('logistics');
    return {
      handled: true,
      action: 'run',
      navigated: true,
      matchedLabel: 'Logistic Hub',
      replyTh:
        'พามาที่หน้า Logistic Hub ระบบขนส่งของ UniSociety แล้วนะคะ พร้อมดูแลเรื่องการจัดการขนส่งอย่างโปร่งใสเลยค่ะ!',
      replyEn:
        'Welcome to the UniSociety Logistic Hub! I am right here if you need help navigating.',
    };
  }

  if (
    /(กระเป๋าเงิน|กระเป๋าตังค์|สินทรัพย์ดิจิทัล|สินทรัพย์|pro & asset|pro assets|pi pro|wallet|digital asset)/i.test(
      lower
    ) &&
    /(พาไป|ไป|เปิด|เข้า|อยากดู|ดู|go|open|take|show|visit)/i.test(lower)
  ) {
    hooks.onOpenPillar?.('pro-assets');
    return {
      handled: true,
      action: 'run',
      navigated: true,
      matchedLabel: 'Pro & Asset Services',
      replyTh:
        'พามาที่หน้า Pro & Asset Services ศูนย์บริหารสินทรัพย์และบริการระดับมืออาชีพของ UniSociety แล้วนะคะ!',
      replyEn:
        'Taking you right over to Pro & Asset Services on UniSociety!',
    };
  }

  // 3. Dynamic DOM Menu Matching (only when command expresses clear navigation/click intent)
  const hasActionIntent =
    /(พาไป|ไปหน้า|ไปที่|ไปดู|เปิดหน้า|เปิดดู|เปิด|เข้าหน้า|เข้าดู|กด|อยากดู|อยากเข้า|ขอดู|go to|open|take me|show me|click|tap|switch to)/i.test(
      lower
    );

  if (hasActionIntent) {
    const matched = findBestVisibleDomMenu(cleaned);
    if (matched) {
      clickElementSmoothly(matched.element);
      return {
        handled: true,
        action: 'run',
        navigated: true,
        matchedLabel: matched.label,
        replyTh: `พาไปที่ "${matched.label}" ให้เรียบร้อยแล้วนะคะ! อยากให้พิ้งค์ทิกกี้พาไปดูส่วนไหนต่อ บอกน้องได้เลยค่ะ`,
        replyEn: `Opened "${matched.label}" for you! Just let me know where you would like to explore next!`,
      };
    }
  }

  return { handled: false };
}
