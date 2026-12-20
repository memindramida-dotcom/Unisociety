/**
 * pinkTikkySmartDodge.ts
 * Detects when Pink Tikky overlaps important readable text, chat boxes,
 * primary buttons, form inputs, or legal footer links using getBoundingClientRect(),
 * and computes the nearest clear safe landing spot so Pink Tikky can hop gracefully out of the way.
 */

export interface RectBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

interface ProtectedObstacle {
  rect: RectBox;
  weight: number;
}

const OBSTACLE_SELECTOR = [
  'button',
  'a[href]',
  'input',
  'textarea',
  '[role="button"]',
  '[role="dialog"]',
  '[role="textbox"]',
  '[data-legal-link]',
  '.home-pillar-card',
  'footer',
  'h1',
  'h2',
  'h3',
  'p',
  'article',
].join(', ');

function intersectionArea(a: RectBox, b: RectBox): number {
  const xOverlap = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
  if (xOverlap <= 0) return 0;
  const yOverlap = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  return xOverlap * yOverlap;
}

function makeBox(x: number, y: number, width: number, height: number): RectBox {
  return {
    left: x,
    top: y,
    right: x + width,
    bottom: y + height,
    width,
    height,
  };
}

function isElementVisible(el: HTMLElement, rect: DOMRect, vw: number, vh: number): boolean {
  if (rect.width < 16 || rect.height < 12) return false;
  if (rect.right <= 0 || rect.left >= vw || rect.bottom <= 0 || rect.top >= vh) return false;
  // Ignore huge page-level layout containers (canvas/main wrappers)
  if (rect.width > vw * 0.86 && rect.height > vh * 0.62) return false;

  const style = window.getComputedStyle(el);
  if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) < 0.1) {
    return false;
  }
  return true;
}

function collectProtectedObstacles(vw: number, vh: number): ProtectedObstacle[] {
  if (typeof document === 'undefined') return [];

  const nodes = document.querySelectorAll<HTMLElement>(OBSTACLE_SELECTOR);
  const obstacles: ProtectedObstacle[] = [];
  const activeEl = document.activeElement;

  for (let i = 0; i < nodes.length; i += 1) {
    const el = nodes[i];
    if (el.closest('[data-pink-tikky-root="true"]')) continue;

    const rect = el.getBoundingClientRect();
    if (!isElementVisible(el, rect, vw, vh)) continue;

    const tag = el.tagName.toLowerCase();
    // Skip empty text containers
    if ((tag === 'p' || tag === 'h1' || tag === 'h2' || tag === 'h3') && !el.textContent?.trim()) {
      continue;
    }

    let weight = 1.0;
    if (el === activeEl || el.contains(activeEl)) {
      weight = 3.2; // Actively focused input / button / legal checkbox
    } else if (tag === 'input' || tag === 'textarea' || el.getAttribute('role') === 'dialog') {
      weight = 2.4;
    } else if (tag === 'button' || tag === 'a' || el.matches('footer, [data-legal-link], .home-pillar-card')) {
      weight = 2.0;
    } else if (tag === 'h1' || tag === 'h2' || tag === 'h3') {
      weight = 1.6;
    }

    obstacles.push({
      rect: {
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
      },
      weight,
    });
  }

  return obstacles;
}

function scorePositionOverlap(
  x: number,
  y: number,
  width: number,
  height: number,
  obstacles: ProtectedObstacle[]
): { weightedOverlap: number; maxElementCoverage: number; selfOverlapRatio: number } {
  const mascotBox = makeBox(x, y, width, height);
  const selfArea = Math.max(1, width * height);
  let weightedOverlap = 0;
  let totalRawOverlap = 0;
  let maxElementCoverage = 0;

  for (let i = 0; i < obstacles.length; i += 1) {
    const obs = obstacles[i];
    const area = intersectionArea(mascotBox, obs.rect);
    if (area <= 0) continue;

    totalRawOverlap += area;
    weightedOverlap += area * obs.weight;

    const obsArea = Math.max(1, obs.rect.width * obs.rect.height);
    const coverage = area / obsArea;
    if (coverage > maxElementCoverage) {
      maxElementCoverage = coverage;
    }
  }

  return {
    weightedOverlap,
    maxElementCoverage,
    selfOverlapRatio: Math.min(1, totalRawOverlap / selfArea),
  };
}

export interface SmartDodgeDecision {
  shouldDodge: boolean;
  targetX: number;
  targetY: number;
}

export function clampPinkTikkyPosition(
  x: number,
  y: number,
  mascotWidth: number,
  mascotHeight: number,
  vw: number,
  vh: number
): { x: number; y: number } {
  const marginX = 8;
  const topSafe = 56;
  const bottomSafe = 14;
  const maxX = Math.max(marginX, vw - mascotWidth - marginX);
  const maxY = Math.max(topSafe, vh - mascotHeight - bottomSafe);
  return {
    x: Math.round(Math.min(maxX, Math.max(marginX, x))),
    y: Math.round(Math.min(maxY, Math.max(topSafe, y))),
  };
}

/**
 * Evaluates whether Pink Tikky's current bounding box covers important text,
 * interactive buttons, chat inputs, or legal links, and finds the cleanest nearby
 * open area for her to hop into.
 */
export function evaluateSmartDodge(
  currentX: number,
  currentY: number,
  mascotWidth: number,
  mascotHeight: number,
  options?: { priorityPoint?: { x: number; y: number } | null }
): SmartDodgeDecision {
  if (typeof window === 'undefined') {
    return { shouldDodge: false, targetX: currentX, targetY: currentY };
  }

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const obstacles = collectProtectedObstacles(vw, vh);

  // If the user is explicitly hovering/focusing/tapping a specific point inside Pink Tikky's rect, add a high-priority guard box
  if (options?.priorityPoint) {
    const p = options.priorityPoint;
    obstacles.push({
      rect: makeBox(p.x - 44, p.y - 28, 88, 56),
      weight: 4.5,
    });
  }

  if (obstacles.length === 0) {
    return { shouldDodge: false, targetX: currentX, targetY: currentY };
  }

  const currentScore = scorePositionOverlap(currentX, currentY, mascotWidth, mascotHeight, obstacles);

  // Trigger dodge only when meaningfully obstructing content or a button/link/input
  const isBlocking =
    currentScore.maxElementCoverage >= 0.24 ||
    currentScore.selfOverlapRatio >= 0.28 ||
    currentScore.weightedOverlap >= mascotWidth * mascotHeight * 0.38;

  if (!isBlocking) {
    return { shouldDodge: false, targetX: currentX, targetY: currentY };
  }

  const leftEdge = 12;
  const rightEdge = Math.max(12, vw - mascotWidth - 12);
  const topY = 66;
  const upperMidY = Math.max(topY, Math.round(vh * 0.22));
  const midY = Math.max(topY, Math.round(vh * 0.44 - mascotHeight * 0.5));
  const lowerY = Math.max(topY, vh - mascotHeight - 108);
  const bottomCornerY = Math.max(topY, vh - mascotHeight - 24);
  const shiftStepX = Math.min(220, Math.max(mascotWidth * 0.95, 110));
  const shiftStepY = Math.min(180, Math.max(mascotHeight * 0.85, 95));

  const rawCandidates: Array<{ x: number; y: number }> = [
    // Nearby hops (prefer short graceful hops first)
    { x: currentX, y: currentY - shiftStepY },
    { x: currentX - shiftStepX, y: currentY },
    { x: currentX + shiftStepX, y: currentY },
    { x: currentX - shiftStepX * 0.8, y: currentY - shiftStepY * 0.7 },
    { x: currentX + shiftStepX * 0.8, y: currentY - shiftStepY * 0.7 },
    { x: currentX, y: currentY + shiftStepY },
    // Perimeter & safe corners (top / sides / lower corners)
    { x: rightEdge, y: topY },
    { x: leftEdge, y: topY },
    { x: rightEdge, y: upperMidY },
    { x: leftEdge, y: upperMidY },
    { x: rightEdge, y: midY },
    { x: leftEdge, y: midY },
    { x: rightEdge, y: lowerY },
    { x: leftEdge, y: lowerY },
    { x: rightEdge, y: bottomCornerY },
    { x: leftEdge, y: bottomCornerY },
  ];

  let bestCandidate = { x: currentX, y: currentY };
  let bestCost = Number.POSITIVE_INFINITY;
  let bestWeightedOverlap = currentScore.weightedOverlap;

  for (const raw of rawCandidates) {
    const clamped = clampPinkTikkyPosition(raw.x, raw.y, mascotWidth, mascotHeight, vw, vh);
    const dist = Math.hypot(clamped.x - currentX, clamped.y - currentY);
    if (dist < 28) continue;

    const candidateScore = scorePositionOverlap(
      clamped.x,
      clamped.y,
      mascotWidth,
      mascotHeight,
      obstacles
    );

    // Combine overlap penalty with gentle distance preference so she hops to the closest clear spot
    const distancePenalty = dist * 8.5;
    const totalCost = candidateScore.weightedOverlap + distancePenalty;

    if (totalCost < bestCost) {
      bestCost = totalCost;
      bestCandidate = clamped;
      bestWeightedOverlap = candidateScore.weightedOverlap;
    }
  }

  // Only hop if the destination reduces overlap noticeably (>= 32% improvement)
  const improvedEnough = bestWeightedOverlap < currentScore.weightedOverlap * 0.68;
  if (!improvedEnough) {
    return { shouldDodge: false, targetX: currentX, targetY: currentY };
  }

  return {
    shouldDodge: true,
    targetX: bestCandidate.x,
    targetY: bestCandidate.y,
  };
}
