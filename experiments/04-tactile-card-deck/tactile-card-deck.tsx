"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  animate,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  type MotionValue,
  type PanInfo,
  type Transition,
} from "motion/react";

export type DeckLayoutId = "cascade" | "fanned";
export type DeckSpringId = "bouncy" | "snappy";

export const DECK_SPRINGS: Record<
  DeckSpringId,
  {
    label: string;
    meta: string;
    transition: Transition;
  }
> = {
  bouncy: {
    label: "Bouncy",
    meta: "420 / 24",
    transition: { type: "spring", stiffness: 420, damping: 24, mass: 0.85 },
  },
  snappy: {
    label: "Snappy",
    meta: "560 / 34",
    transition: { type: "spring", stiffness: 560, damping: 34, mass: 0.85 },
  },
};

interface CardMeta {
  id: string;
  indexLabel: string;
  title: string;
  dark: boolean;
}

const INITIAL_CARDS: readonly CardMeta[] = [
  { id: "polarity", indexLabel: "01 / 04", title: "POLARITY", dark: false },
  { id: "kinetic", indexLabel: "02 / 04", title: "420 · 22", dark: true },
  { id: "daylight", indexLabel: "03 / 04", title: "DAYLIGHT", dark: false },
  { id: "horizon", indexLabel: "04 / 04", title: "HORIZON", dark: true },
];

const CASCADE_ROTATIONS = [0, -2.5, 2.5, -1.5] as const;

function getSlotPose(depth: number, layoutMode: DeckLayoutId) {
  if (layoutMode === "fanned") {
    return {
      x: depth * 18,
      y: depth * 6,
      scale: 1 - depth * 0.045,
      rotate: depth * 4.5,
    };
  }
  return {
    x: 0,
    y: depth * 14,
    scale: 1 - depth * 0.055,
    rotate: CASCADE_ROTATIONS[depth] ?? 0,
  };
}

function CardArtwork({ id }: { id: string }) {
  if (id === "polarity") {
    return (
      <div
        className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[23px] p-6"
        style={{
          background:
            "radial-gradient(circle at 80% 18%, #FAD2E1 0%, transparent 52%), radial-gradient(circle at 18% 82%, #FFE0D2 0%, transparent 58%), linear-gradient(145deg, #FFF1EB 0%, #FFE0D2 52%, #FAD2E1 100%)",
        }}
      >
        <div className="flex items-center justify-between text-[11px] font-medium tracking-[0.04em] text-rose-950/60">
          <span>ORBITAL STUDY</span>
          <span className="h-2 w-2 rounded-full bg-rose-500/70" />
        </div>

        <div className="flex items-center justify-center py-4">
          <svg
            width={168}
            height={168}
            viewBox="0 0 168 168"
            fill="none"
            aria-hidden="true"
          >
            <circle
              cx="84"
              cy="84"
              r="70"
              stroke="rgba(136, 19, 55, 0.14)"
              strokeWidth="1.2"
            />
            <circle
              cx="84"
              cy="84"
              r="50"
              stroke="rgba(136, 19, 55, 0.22)"
              strokeWidth="1.2"
              strokeDasharray="3 4"
            />
            <circle
              cx="84"
              cy="84"
              r="30"
              stroke="rgba(136, 19, 55, 0.34)"
              strokeWidth="1.5"
            />
            <circle cx="84" cy="84" r="10" fill="#FB7185" fillOpacity="0.85" />
            <circle cx="134" cy="84" r="5" fill="#F97316" fillOpacity="0.8" />
            <circle cx="49" cy="49" r="4" fill="#A855F7" fillOpacity="0.65" />
          </svg>
        </div>

        <div className="flex items-center justify-between font-mono text-[11px] font-medium tracking-[0.06em] text-rose-950/65">
          <span>01 / 04</span>
          <span>POLARITY</span>
        </div>
      </div>
    );
  }

  if (id === "kinetic") {
    return (
      <div
        className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[23px] p-6"
        style={{ backgroundColor: "#121216" }}
      >
        <div className="flex items-center justify-between text-[11px] font-medium tracking-[0.04em] text-white/50">
          <span>DAMPED SPRING</span>
          <span className="h-2 w-2 rounded-full bg-[#38BDF8]" />
        </div>

        <div className="flex items-center justify-center py-4">
          <svg
            width={220}
            height={140}
            viewBox="0 0 220 140"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M12 70 H208 M12 30 H208 M12 110 H208 M64 16 V124 M116 16 V124 M168 16 V124"
              stroke="rgba(255,255,255,0.06)"
              strokeWidth="1"
            />
            <path
              d="M12 70 H208"
              stroke="rgba(56, 189, 248, 0.2)"
              strokeWidth="1"
              strokeDasharray="3 4"
            />
            <path
              d="M16 112 C34 112, 42 20, 62 20 C80 20, 88 94, 108 94 C126 94, 134 56, 152 56 C168 56, 178 75, 194 71 L208 70"
              stroke="#38BDF8"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <circle cx="62" cy="20" r="3.5" fill="#121216" stroke="#38BDF8" strokeWidth="1.8" />
            <circle cx="108" cy="94" r="3.5" fill="#121216" stroke="#38BDF8" strokeWidth="1.8" />
            <circle cx="208" cy="70" r="3" fill="#E0F2FE" />
          </svg>
        </div>

        <div className="flex items-center justify-between font-mono text-[11px] font-medium tracking-[0.06em] text-white/55">
          <span>02 / 04</span>
          <span>420 · 22</span>
        </div>
      </div>
    );
  }

  if (id === "daylight") {
    return (
      <div
        className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[23px] p-6"
        style={{
          background: "linear-gradient(160deg, #F7FCF9 0%, #DCFCE7 100%)",
        }}
      >
        <div className="flex items-center justify-between text-[11px] font-medium tracking-[0.04em] text-emerald-950/55">
          <span>PALETTE TOKENS</span>
          <span className="h-2 w-2 rounded-full bg-emerald-500/75" />
        </div>

        <div className="flex items-center justify-center py-4">
          <div className="relative flex h-[132px] w-[176px] items-center justify-center">
            <span
              className="absolute left-2 top-3 h-20 w-20 rounded-full border border-black/[0.06] shadow-xs"
              style={{ backgroundColor: "#BEDFFF" }}
            />
            <span
              className="absolute right-3 top-2 h-20 w-20 rounded-full border border-black/[0.06] shadow-xs"
              style={{ backgroundColor: "#FFE3AF" }}
            />
            <span
              className="absolute bottom-2 left-1/2 h-20 w-20 -translate-x-1/2 rounded-full border border-black/[0.06] shadow-xs"
              style={{ backgroundColor: "#FFB4F4" }}
            />
          </div>
        </div>

        <div className="flex items-center justify-between font-mono text-[11px] font-medium tracking-[0.06em] text-emerald-950/60">
          <span>03 / 04</span>
          <span>DAYLIGHT</span>
        </div>
      </div>
    );
  }

  // Card 4: Horizon
  return (
    <div
      className="relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[23px] p-6"
      style={{
        background: "linear-gradient(165deg, #141933 0%, #252C5A 100%)",
      }}
    >
      <div className="flex items-center justify-between text-[11px] font-medium tracking-[0.04em] text-indigo-200/55">
        <span>ZENITH ARC</span>
        <span className="h-2 w-2 rounded-full bg-indigo-300/80" />
      </div>

      <div className="flex items-center justify-center py-4">
        <svg
          width={216}
          height={136}
          viewBox="0 0 216 136"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M16 108 A 92 92 0 0 1 200 108"
            stroke="rgba(165, 180, 252, 0.25)"
            strokeWidth="1.2"
          />
          <path
            d="M36 108 A 72 72 0 0 1 180 108"
            stroke="#A5B4FC"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <line
            x1="12"
            y1="108"
            x2="204"
            y2="108"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <circle cx="108" cy="36" r="5.5" fill="#E0E7FF" />
          <circle cx="108" cy="36" r="13" fill="rgba(165, 180, 252, 0.2)" />
        </svg>
      </div>

      <div className="flex items-center justify-between font-mono text-[11px] font-medium tracking-[0.06em] text-indigo-100/65">
        <span>04 / 04</span>
        <span>HORIZON</span>
      </div>
    </div>
  );
}

interface DeckCardItemProps {
  card: CardMeta;
  depth: number;
  total: number;
  layoutMode: DeckLayoutId;
  springTransition: Transition;
  dragX: MotionValue<number>;
  dragY: MotionValue<number>;
  dragRotate: MotionValue<number>;
  dragProgress: MotionValue<number>;
  isFlinging: boolean;
  onDragEnd: (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => void;
}

function DeckCardItem({
  card,
  depth,
  total,
  layoutMode,
  springTransition,
  dragX,
  dragY,
  dragRotate,
  dragProgress,
  isFlinging,
  onDragEnd,
}: DeckCardItemProps) {
  const isTop = depth === 0;
  const pose = getSlotPose(depth, layoutMode);
  const prevPose = getSlotPose(Math.max(0, depth - 1), layoutMode);

  // Underlying cards rise and scale forward in real time as the top card peels away
  const liveX = useTransform(dragProgress, [0, 1], [pose.x, prevPose.x]);
  const liveY = useTransform(dragProgress, [0, 1], [pose.y, prevPose.y]);
  const liveScale = useTransform(
    dragProgress,
    [0, 1],
    [pose.scale, prevPose.scale],
  );
  const liveRotate = useTransform(
    dragProgress,
    [0, 1],
    [pose.rotate, prevPose.rotate],
  );

  // Subtle resting 3D pointer tilt on the top card
  const tiltXRaw = useMotionValue(0);
  const tiltYRaw = useMotionValue(0);
  const tiltX = useSpring(tiltXRaw, { stiffness: 280, damping: 24 });
  const tiltY = useSpring(tiltYRaw, { stiffness: 280, damping: 24 });

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!isTop || isFlinging || e.pointerType === "touch") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    tiltYRaw.set(nx * 4.5);
    tiltXRaw.set(-ny * 4.5);
  };

  const resetTilt = () => {
    tiltXRaw.set(0);
    tiltYRaw.set(0);
  };

  const borderColor = card.dark
    ? "rgba(255, 255, 255, 0.12)"
    : "rgba(15, 23, 42, 0.08)";
  const topHighlight = card.dark
    ? "inset 0 1px 0 rgba(255,255,255,0.14)"
    : "inset 0 1px 0 rgba(255,255,255,0.85)";
  const cardShadow = isTop
    ? `${topHighlight}, 0 24px 48px -16px rgba(15, 23, 42, 0.20), 0 6px 14px -4px rgba(15, 23, 42, 0.08)`
    : `${topHighlight}, 0 14px 28px -14px rgba(15, 23, 42, 0.14)`;

  if (isTop) {
    return (
      <motion.div
        data-exp-deck-card={card.id}
        drag={!isFlinging}
        dragElastic={0.42}
        dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
        onDragStart={resetTilt}
        onDragEnd={onDragEnd}
        onPointerMove={handlePointerMove}
        onPointerLeave={resetTilt}
        className="absolute left-0 top-0 h-[344px] w-[276px] touch-none cursor-grab rounded-[24px] select-none active:cursor-grabbing"
        style={{
          zIndex: total - depth,
          x: dragX,
          y: dragY,
          rotate: dragRotate,
          rotateX: tiltX,
          rotateY: tiltY,
          transformStyle: "preserve-3d",
          border: `1px solid ${borderColor}`,
          boxShadow: cardShadow,
        }}
        initial={false}
        animate={{
          scale: 1,
          opacity: isFlinging ? 0.85 : 1,
        }}
        transition={springTransition}
      >
        <CardArtwork id={card.id} />
      </motion.div>
    );
  }

  return (
    <motion.div
      data-exp-deck-card={card.id}
      className="pointer-events-none absolute left-0 top-0 h-[344px] w-[276px] rounded-[24px] select-none"
      style={{
        zIndex: total - depth,
        x: liveX,
        y: liveY,
        scale: liveScale,
        rotate: liveRotate,
        border: `1px solid ${borderColor}`,
        boxShadow: cardShadow,
      }}
      initial={false}
      animate={{
        opacity: 1 - depth * 0.04,
      }}
      transition={springTransition}
    >
      <CardArtwork id={card.id} />
    </motion.div>
  );
}

export interface TactileCardDeckProps {
  layoutMode?: DeckLayoutId;
  spring?: DeckSpringId;
  resetSignal?: number;
  compact?: boolean;
}

export function TactileCardDeck({
  layoutMode = "cascade",
  spring = "bouncy",
  resetSignal = 0,
  compact = false,
}: TactileCardDeckProps) {
  const [deck, setDeck] = useState<CardMeta[]>(() => [...INITIAL_CARDS]);
  const [isFlinging, setIsFlinging] = useState(false);

  const dragX = useMotionValue(0);
  const dragY = useMotionValue(0);
  const dragRotate = useTransform(dragX, [-220, 0, 220], [-14, 0, 14]);
  const dragProgress = useTransform(dragX, (v) =>
    Math.min(1, Math.abs(v) / 140),
  );

  const flingTimerRef = useRef<number | null>(null);
  const lastResetRef = useRef(resetSignal);

  const springTransition = DECK_SPRINGS[spring].transition;

  useEffect(() => {
    return () => {
      if (flingTimerRef.current) window.clearTimeout(flingTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (lastResetRef.current === resetSignal) return;
    lastResetRef.current = resetSignal;
    if (flingTimerRef.current) window.clearTimeout(flingTimerRef.current);
    const raf = window.requestAnimationFrame(() => {
      setIsFlinging(false);
      dragX.set(0);
      dragY.set(0);
      setDeck([...INITIAL_CARDS]);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [resetSignal, dragX, dragY]);

  const flingTopToBack = useCallback(
    (direction: 1 | -1) => {
      if (isFlinging) return;
      setIsFlinging(true);

      animate(dragX, direction * 320, {
        duration: 0.16,
        ease: [0.22, 1, 0.36, 1],
      });
      animate(dragY, 16, { duration: 0.16 });

      if (flingTimerRef.current) window.clearTimeout(flingTimerRef.current);
      flingTimerRef.current = window.setTimeout(() => {
        setDeck((prev) => {
          const [first, ...rest] = prev;
          return [...rest, first];
        });
        dragX.set(0);
        dragY.set(0);
        setIsFlinging(false);
      }, 165);
    },
    [isFlinging, dragX, dragY],
  );

  const pullBottomToTop = useCallback(() => {
    if (isFlinging) return;
    setIsFlinging(true);
    dragX.set(-220);
    dragY.set(12);
    setDeck((prev) => {
      const last = prev[prev.length - 1];
      return [last, ...prev.slice(0, -1)];
    });
    animate(dragX, 0, springTransition);
    animate(dragY, 0, springTransition);
    if (flingTimerRef.current) window.clearTimeout(flingTimerRef.current);
    flingTimerRef.current = window.setTimeout(() => {
      setIsFlinging(false);
    }, 220);
  }, [isFlinging, dragX, dragY, springTransition]);

  const handleDragEnd = useCallback(
    (
      _event: MouseEvent | TouchEvent | PointerEvent,
      info: PanInfo,
    ) => {
      if (Math.abs(info.offset.x) > 105 || Math.abs(info.velocity.x) > 480) {
        const dir: 1 | -1 =
          (info.offset.x !== 0 ? info.offset.x : info.velocity.x) >= 0 ? 1 : -1;
        flingTopToBack(dir);
        return;
      }

      animate(dragX, 0, springTransition);
      animate(dragY, 0, springTransition);
    },
    [flingTopToBack, dragX, dragY, springTransition],
  );

  const activeIndexNum = Number(deck[0].indexLabel.slice(0, 2));

  return (
    <div className="relative flex h-full w-full items-center justify-center select-none">
      <div
        className={`flex flex-col items-center ${
          compact ? "origin-center scale-[0.58] sm:scale-[0.68]" : ""
        }`}
      >
        {/* Deck Stack (276px x 344px, perspective: 1100px) */}
        <div
          data-exp-deck="stack"
          className="relative h-[344px] w-[276px]"
          style={{ perspective: 1100 }}
        >
          {deck
            .slice()
            .reverse()
            .map((card) => {
              const depth = deck.findIndex((c) => c.id === card.id);
              return (
                <DeckCardItem
                  key={card.id}
                  card={card}
                  depth={depth}
                  total={deck.length}
                  layoutMode={layoutMode}
                  springTransition={springTransition}
                  dragX={dragX}
                  dragY={dragY}
                  dragRotate={dragRotate}
                  dragProgress={dragProgress}
                  isFlinging={isFlinging}
                  onDragEnd={handleDragEnd}
                />
              );
            })}
        </div>

        {/* Compact Navigation Pill Below Stack */}
        <div
          className="mt-7 flex items-center gap-2.5 rounded-full border border-black/[0.06] px-2.5 py-1.5 backdrop-blur-md"
          style={{
            backgroundColor: "rgba(255, 255, 255, 0.88)",
            boxShadow:
              "0 8px 20px -8px rgba(15, 23, 42, 0.14), 0 1px 3px rgba(15, 23, 42, 0.05)",
          }}
        >
          <button
            type="button"
            data-exp-deck-prev
            aria-label="Previous card"
            onClick={pullBottomToTop}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-neutral-600 transition-colors hover:bg-black/[0.05] hover:text-neutral-950"
          >
            <svg
              width={14}
              height={14}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M15 18l-6-6 6-6" />
            </svg>
          </button>

          <span className="min-w-[46px] text-center font-mono text-[11.5px] font-medium tabular-nums text-neutral-700">
            {String(activeIndexNum).padStart(2, "0")} / 04
          </span>

          <button
            type="button"
            data-exp-deck-next
            aria-label="Next card"
            onClick={() => flingTopToBack(1)}
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-neutral-600 transition-colors hover:bg-black/[0.05] hover:text-neutral-950"
          >
            <svg
              width={14}
              height={14}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M9 18l6-6-6-6" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
