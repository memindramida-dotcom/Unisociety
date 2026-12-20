import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ThumbsUp } from 'lucide-react';
import type { CanonicalReactionKind, ReactionKind } from '../../types/feed';

export interface AnimatedReactionMeta {
  kind: CanonicalReactionKind;
  emoji: string;
  label: string;
  textColor: string;
  badgeBg: string;
}

export const ANIMATED_REACTIONS: AnimatedReactionMeta[] = [
  {
    kind: 'like',
    emoji: '👍',
    label: 'ถูกใจ',
    textColor: 'text-[#B5861D]',
    badgeBg: 'bg-[#FFF3CC]',
  },
  {
    kind: 'love',
    emoji: '❤️',
    label: 'รักเลย',
    textColor: 'text-[#D93848]',
    badgeBg: 'bg-[#FFE4E8]',
  },
  {
    kind: 'care',
    emoji: '🤗',
    label: 'ห่วงใย',
    textColor: 'text-[#C67C19]',
    badgeBg: 'bg-[#FFF0D4]',
  },
  {
    kind: 'haha',
    emoji: '😆',
    label: 'ฮ่าๆ',
    textColor: 'text-[#C68612]',
    badgeBg: 'bg-[#FFF5D1]',
  },
  {
    kind: 'wow',
    emoji: '😮',
    label: 'ว้าว',
    textColor: 'text-[#B67E15]',
    badgeBg: 'bg-[#FEF3CE]',
  },
  {
    kind: 'sad',
    emoji: '😢',
    label: 'เศร้า',
    textColor: 'text-[#2D6A8E]',
    badgeBg: 'bg-[#E2F1FA]',
  },
  {
    kind: 'angry',
    emoji: '😡',
    label: 'โกรธ',
    textColor: 'text-[#C93B2B]',
    badgeBg: 'bg-[#FFE5E0]',
  },
];

export const normalizeReaction = (
  kind?: ReactionKind
): CanonicalReactionKind | undefined => {
  if (!kind) return undefined;
  switch (kind) {
    case 'heart':
      return 'love';
    case 'sparkle':
      return 'wow';
    case 'clap':
      return 'like';
    default:
      return kind;
  }
};

export const getReactionMeta = (
  kind?: ReactionKind
): AnimatedReactionMeta | undefined => {
  const canonical = normalizeReaction(kind);
  if (!canonical) return undefined;
  return ANIMATED_REACTIONS.find((r) => r.kind === canonical);
};

const getEmojiAnimation = (kind: CanonicalReactionKind) => {
  switch (kind) {
    case 'like':
      return {
        animate: { rotate: [0, -14, 6, 0], y: [0, -3, 0] },
        transition: { duration: 1.5, repeat: Infinity, ease: 'easeInOut' as const },
      };
    case 'love':
      return {
        animate: { scale: [1, 1.22, 1, 1.16, 1] },
        transition: { duration: 1.35, repeat: Infinity, ease: 'easeInOut' as const },
      };
    case 'care':
      return {
        animate: { rotate: [-6, 6, -6], scale: [1, 1.08, 1] },
        transition: { duration: 1.8, repeat: Infinity, ease: 'easeInOut' as const },
      };
    case 'haha':
      return {
        animate: { y: [0, -4, 0, -2, 0], rotate: [-5, 5, -5, 0] },
        transition: { duration: 1.15, repeat: Infinity, ease: 'easeInOut' as const },
      };
    case 'wow':
      return {
        animate: { scale: [1, 1.2, 0.96, 1.12, 1] },
        transition: { duration: 1.6, repeat: Infinity, ease: 'easeInOut' as const },
      };
    case 'sad':
      return {
        animate: { y: [0, 2.5, 0], rotate: [-4, 4, -4] },
        transition: { duration: 2.0, repeat: Infinity, ease: 'easeInOut' as const },
      };
    case 'angry':
      return {
        animate: { x: [-1.5, 1.5, -1.5, 1.5, 0], scale: [1, 1.09, 1] },
        transition: { duration: 0.95, repeat: Infinity, ease: 'easeInOut' as const },
      };
  }
};

export const AnimatedReactionEmoji: React.FC<{
  kind: CanonicalReactionKind;
  sizeClass?: string;
}> = ({ kind, sizeClass = 'text-2xl' }) => {
  const meta = ANIMATED_REACTIONS.find((r) => r.kind === kind) ?? ANIMATED_REACTIONS[0];
  const anim = getEmojiAnimation(kind);

  return (
    <motion.span
      animate={anim.animate}
      transition={anim.transition}
      className={`inline-block select-none leading-none pointer-events-none ${sizeClass}`}
      aria-hidden="true"
    >
      {meta.emoji}
    </motion.span>
  );
};

interface AnimatedReactionTrayProps {
  activeReaction?: ReactionKind;
  hoveredReaction?: CanonicalReactionKind | null;
  onHoverReaction?: (kind: CanonicalReactionKind | null) => void;
  onSelect: (kind: CanonicalReactionKind) => void;
  compact?: boolean;
}

export const AnimatedReactionTray: React.FC<AnimatedReactionTrayProps> = ({
  activeReaction,
  hoveredReaction,
  onHoverReaction,
  onSelect,
  compact = false,
}) => {
  const canonicalActive = normalizeReaction(activeReaction);
  const lastSelectAtRef = useRef(0);
  const tapOriginRef = useRef<{ x: number; y: number } | null>(null);

  const commitSelection = (kind: CanonicalReactionKind) => {
    const now = Date.now();
    if (now - lastSelectAtRef.current < 220) return;
    lastSelectAtRef.current = now;
    onSelect(kind);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.92 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.94 }}
      transition={{ type: 'spring', stiffness: 440, damping: 28 }}
      role="menu"
      aria-label="เลือกแสดงความรู้สึก"
      onMouseDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchEnd={(e) => e.stopPropagation()}
      className={`flex items-center max-w-[calc(100vw-24px)] ${
        compact
          ? 'gap-0.5 sm:gap-1 px-1.5 sm:px-2 py-1.5'
          : 'gap-0.5 sm:gap-1.5 px-1.5 sm:px-2.5 py-1.5 sm:py-2'
      } rounded-full bg-white/98 border-2 border-[#D4AF37]/80 shadow-[0_14px_34px_-10px_rgba(27,67,50,0.35)] backdrop-blur-md select-none touch-manipulation`}
    >
      {ANIMATED_REACTIONS.map((item, idx) => {
        const isHovered = hoveredReaction === item.kind;
        const isSelected = canonicalActive === item.kind;

        return (
          <motion.button
            key={item.kind}
            type="button"
            data-reaction-kind={item.kind}
            initial={{ opacity: 0, y: 8, scale: 0.75 }}
            animate={{
              opacity: 1,
              y: isHovered ? -8 : 0,
              scale: isHovered ? 1.32 : 1,
            }}
            transition={{
              delay: idx * 0.02,
              type: 'spring',
              stiffness: 460,
              damping: 24,
            }}
            whileTap={{ scale: 1.12 }}
            onPointerEnter={(e) => {
              if (e.pointerType === 'mouse') {
                onHoverReaction?.(item.kind);
              }
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === 'mouse') {
                onHoverReaction?.(null);
              }
            }}
            onMouseDown={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            onPointerDown={(e) => {
              e.stopPropagation();
            }}
            onTouchStart={(e) => {
              e.stopPropagation();
              const t = e.touches[0];
              tapOriginRef.current = t ? { x: t.clientX, y: t.clientY } : null;
            }}
            onTouchEnd={(e) => {
              e.stopPropagation();
              const t = e.changedTouches[0];
              const origin = tapOriginRef.current;
              tapOriginRef.current = null;
              if (t && origin) {
                const moved = Math.hypot(t.clientX - origin.x, t.clientY - origin.y);
                if (moved > 18) return;
              }
              if (e.cancelable) e.preventDefault();
              commitSelection(item.kind);
            }}
            onClick={(e) => {
              e.stopPropagation();
              commitSelection(item.kind);
            }}
            aria-label={item.label}
            title={item.label}
            className={`relative shrink-0 ${
              compact
                ? 'min-w-[36px] min-h-[36px] w-9 h-9 sm:min-w-[40px] sm:min-h-[40px] sm:w-10 sm:h-10'
                : 'min-w-[38px] min-h-[38px] w-9.5 h-9.5 sm:min-w-[44px] sm:min-h-[44px] sm:w-11 sm:h-11'
            } rounded-full flex items-center justify-center cursor-pointer select-none touch-manipulation transition-colors ${
              isSelected ? 'bg-[#FDF2F4] ring-2 ring-[#D4AF37]' : 'hover:bg-[#FDF2F4]/80 active:bg-[#FDF2F4]'
            }`}
          >
            {/* Floating Thai Label Tooltip on Desktop Hover or Touch Slide */}
            {isHovered && (
              <span className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-[#1B4332] text-[#F5DC8E] text-[10px] font-bold whitespace-nowrap shadow-md border border-[#D4AF37]/60">
                {item.label}
              </span>
            )}
            <AnimatedReactionEmoji
              kind={item.kind}
              sizeClass={compact ? 'text-[20px] sm:text-[22px]' : 'text-[22px] sm:text-[27px]'}
            />
          </motion.button>
        );
      })}
    </motion.div>
  );
};

interface ReactionTriggerButtonProps {
  likedByMe: boolean;
  myReaction?: ReactionKind;
  likesCount?: number;
  showCount?: boolean;
  variant?: 'post' | 'comment';
  onQuickToggle: () => void;
  onSelectReaction: (kind: CanonicalReactionKind) => void;
}

/**
 * Interactive "ถูกใจ" button supporting:
 * - Short tap/click -> quick toggle Like
 * - Mobile long-press (press & hold) -> opens 7-emoji tray & stays open on release for easy 1-tap,
 *   OR drag-slide finger across the 7 animated reactions and release on the desired emoji
 * - Desktop hover reveal with smooth spring animations
 */
export const ReactionTriggerButton: React.FC<ReactionTriggerButtonProps> = ({
  likedByMe,
  myReaction,
  likesCount = 0,
  showCount = false,
  variant = 'post',
  onQuickToggle,
  onSelectReaction,
}) => {
  const [trayOpen, setTrayOpen] = useState(false);
  const [hoveredKind, setHoveredKind] = useState<CanonicalReactionKind | null>(null);
  const [isSliding, setIsSliding] = useState(false);

  const holdTimerRef = useRef<number | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);
  const hoverOpenTimerRef = useRef<number | null>(null);
  const suppressClickUntilRef = useRef<number>(0);
  const lastTouchAtRef = useRef<number>(0);
  const pressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const isSlidingRef = useRef(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const activeMeta = likedByMe ? getReactionMeta(myReaction ?? 'like') : undefined;

  const clearTimers = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (hoverOpenTimerRef.current !== null) {
      window.clearTimeout(hoverOpenTimerRef.current);
      hoverOpenTimerRef.current = null;
    }
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearTimers();
  }, []);

  // Close tray when tapping or clicking outside container
  useEffect(() => {
    if (!trayOpen) return;
    const handleOutside = (e: Event) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setTrayOpen(false);
        setHoveredKind(null);
        isSlidingRef.current = false;
        setIsSliding(false);
      }
    };
    document.addEventListener('pointerdown', handleOutside, true);
    document.addEventListener('touchstart', handleOutside, { passive: true, capture: true });
    return () => {
      document.removeEventListener('pointerdown', handleOutside, true);
      document.removeEventListener('touchstart', handleOutside, true);
    };
  }, [trayOpen]);

  // Global slide-to-select handling on both touch (iOS/Android) and pointer while holding after long-press
  useEffect(() => {
    if (!trayOpen || !isSliding) return;

    const findKindAtPoint = (clientX: number, clientY: number): CanonicalReactionKind | undefined => {
      const target = document.elementFromPoint(clientX, clientY);
      const reactionEl = target?.closest?.('[data-reaction-kind]') as HTMLElement | null;
      return reactionEl?.dataset?.reactionKind as CanonicalReactionKind | undefined;
    };

    const finishSlideAt = (clientX?: number, clientY?: number) => {
      if (!isSlidingRef.current) return;
      isSlidingRef.current = false;
      setIsSliding(false);
      suppressClickUntilRef.current = Date.now() + 450;

      if (typeof clientX === 'number' && typeof clientY === 'number') {
        const kind = findKindAtPoint(clientX, clientY);
        if (kind) {
          onSelectReaction(kind);
          setTrayOpen(false);
          setHoveredKind(null);
          return;
        }
      }
      // User lifted finger without hovering a specific emoji:
      // Keep the tray OPEN so they can tap any emoji comfortably!
      setHoveredKind(null);
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!isSlidingRef.current) return;
      const touch = e.touches[0];
      if (!touch) return;
      // Prevent vertical page scroll from hijacking horizontal finger-slide across reactions
      if (e.cancelable) e.preventDefault();
      setHoveredKind(findKindAtPoint(touch.clientX, touch.clientY) ?? null);
    };

    const handleTouchEnd = (e: TouchEvent) => {
      const touch = e.changedTouches[0];
      finishSlideAt(touch?.clientX, touch?.clientY);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!isSlidingRef.current || e.pointerType === 'touch') return;
      setHoveredKind(findKindAtPoint(e.clientX, e.clientY) ?? null);
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      finishSlideAt(e.clientX, e.clientY);
    };

    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handleTouchEnd, { passive: true });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchEnd);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [trayOpen, isSliding, onSelectReaction]);

  const startLongPressTimer = (clientX: number, clientY: number) => {
    clearTimers();
    pressOriginRef.current = { x: clientX, y: clientY };
    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null;
      isSlidingRef.current = true;
      suppressClickUntilRef.current = Date.now() + 900;
      setIsSliding(true);
      setTrayOpen(true);
    }, 240);
  };

  const cancelPendingHoldIfMoved = (clientX: number, clientY: number) => {
    if (!pressOriginRef.current || holdTimerRef.current === null) return;
    const dx = Math.abs(clientX - pressOriginRef.current.x);
    const dy = Math.abs(clientY - pressOriginRef.current.y);
    if (dx > 12 || dy > 12) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const clearPendingHold = () => {
    pressOriginRef.current = null;
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    lastTouchAtRef.current = Date.now();
    const t = e.touches[0];
    if (t) {
      startLongPressTimer(t.clientX, t.clientY);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (isSlidingRef.current) return;
    const t = e.touches[0];
    if (t) {
      cancelPendingHoldIfMoved(t.clientX, t.clientY);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    lastTouchAtRef.current = Date.now();
    clearPendingHold();
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch') return; // Handled natively by touch events above
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    startLongPressTimer(e.clientX, e.clientY);
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch') return;
    clearPendingHold();
  };

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    // Ignore the synthetic click fired right after a long-press opened the tray
    if (isSlidingRef.current || Date.now() < suppressClickUntilRef.current) {
      return;
    }
    clearTimers();
    setTrayOpen(false);
    setHoveredKind(null);
    onQuickToggle();
  };

  const handleMouseEnter = () => {
    // Ignore synthetic mouseenter generated by mobile touch taps
    if (Date.now() - lastTouchAtRef.current < 900) return;
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
    if (!trayOpen) {
      hoverOpenTimerRef.current = window.setTimeout(() => {
        setTrayOpen(true);
      }, 360);
    }
  };

  const handleMouseLeave = () => {
    if (Date.now() - lastTouchAtRef.current < 900) return;
    if (hoverOpenTimerRef.current !== null) {
      window.clearTimeout(hoverOpenTimerRef.current);
      hoverOpenTimerRef.current = null;
    }
    hoverCloseTimerRef.current = window.setTimeout(() => {
      if (!isSlidingRef.current) {
        setTrayOpen(false);
        setHoveredKind(null);
      }
    }, 260);
  };

  const isComment = variant === 'comment';

  return (
    <div
      ref={containerRef}
      className="relative inline-flex items-center"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <button
        type="button"
        onMouseDown={(e) => {
          if (Date.now() - lastTouchAtRef.current >= 900) {
            e.preventDefault();
          }
          e.stopPropagation();
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          suppressClickUntilRef.current = Date.now() + 600;
          setTrayOpen(true);
        }}
        onClick={handleClick}
        aria-label={
          activeMeta
            ? `${activeMeta.label} (กดค้างเพื่อเลือกความรู้สึกอื่น)`
            : 'ถูกใจ (กดค้างเพื่อเลือกความรู้สึก)'
        }
        className={
          isComment
            ? `min-h-[38px] px-2.5 py-1.5 rounded-xl inline-flex items-center gap-1.5 text-[12px] font-bold transition-colors select-none touch-manipulation cursor-pointer ${
                activeMeta
                  ? `${activeMeta.textColor} bg-[#FDF2F4]`
                  : 'text-[#446354] hover:text-[#1B4332] hover:bg-[#FDF2F4]'
              }`
            : `min-h-[42px] px-3 py-1.5 rounded-xl inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold transition-colors select-none touch-manipulation cursor-pointer ${
                activeMeta
                  ? `${activeMeta.textColor} bg-[#FDF2F4]`
                  : 'text-[#1B4332] hover:bg-[#FDF2F4]'
              }`
        }
      >
        {activeMeta ? (
          <motion.span
            key={activeMeta.kind}
            initial={{ scale: 0.6 }}
            animate={{ scale: [1.3, 1] }}
            transition={{ duration: 0.25 }}
            className={isComment ? 'text-[15px] leading-none' : 'text-[18px] leading-none'}
          >
            {activeMeta.emoji}
          </motion.span>
        ) : !isComment ? (
          <ThumbsUp className="w-4.5 h-4.5 text-[#C49B33]" />
        ) : null}

        <span className="tabular-nums">
          {showCount && likesCount > 0
            ? `${likesCount} ${activeMeta?.label ?? 'ถูกใจ'}`
            : activeMeta?.label ?? 'ถูกใจ'}
        </span>
      </button>

      {/* Floating Animated 7-Reaction Popup Tray */}
      <AnimatePresence>
        {trayOpen && (
          <div className="absolute bottom-full left-0 mb-2.5 z-50">
            <AnimatedReactionTray
              activeReaction={likedByMe ? myReaction ?? 'like' : undefined}
              hoveredReaction={hoveredKind}
              onHoverReaction={setHoveredKind}
              compact={isComment}
              onSelect={(kind) => {
                onSelectReaction(kind);
                setTrayOpen(false);
                setHoveredKind(null);
                isSlidingRef.current = false;
                setIsSliding(false);
              }}
            />
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

interface ReactionSummaryPillProps {
  count: number;
  myReaction?: ReactionKind;
  likedByMe?: boolean;
  size?: 'post' | 'comment';
}

/**
 * Displays active reaction emoji stack + count clearly under posts and comments.
 */
export const ReactionSummaryPill: React.FC<ReactionSummaryPillProps> = ({
  count,
  myReaction,
  likedByMe = false,
  size = 'post',
}) => {
  if (count <= 0) return null;

  const userCanonical = likedByMe ? normalizeReaction(myReaction ?? 'like') : undefined;
  const emojis: string[] = [];

  if (userCanonical) {
    const meta = getReactionMeta(userCanonical);
    if (meta) emojis.push(meta.emoji);
  }

  if (count >= 2 && emojis.length < 3) {
    if (!emojis.includes('👍')) emojis.push('👍');
  }
  if (count >= 5 && emojis.length < 3) {
    if (!emojis.includes('❤️')) emojis.push('❤️');
  }
  if (count >= 40 && emojis.length < 3) {
    if (!emojis.includes('😆')) emojis.push('😆');
  }
  if (emojis.length === 0) {
    emojis.push('👍');
  }

  if (size === 'comment') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white border border-[#EED8DC] shadow-xs text-[11px] font-bold text-[#1B4332] tabular-nums">
        <span className="flex items-center -space-x-1">
          {emojis.slice(0, 2).map((em, i) => (
            <span key={`${em}-${i}`} className="text-[11px] leading-none">
              {em}
            </span>
          ))}
        </span>
        <span>{count}</span>
      </span>
    );
  }

  return (
    <div className="inline-flex items-center gap-1.5 text-xs text-[#355A49] font-semibold">
      <span className="flex items-center -space-x-1">
        {emojis.map((em, i) => (
          <span
            key={`${em}-${i}`}
            className="w-5 h-5 rounded-full bg-[#FDF2F4] border border-white shadow-xs flex items-center justify-center text-[11px] leading-none"
          >
            {em}
          </span>
        ))}
      </span>
      <span className="tabular-nums">{count} คนแสดงความรู้สึก</span>
    </div>
  );
};
