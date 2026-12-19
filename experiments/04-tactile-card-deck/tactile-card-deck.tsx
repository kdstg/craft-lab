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
export type DeckSurfaceId = "alabaster" | "obsidian";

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
  imageSrc: string;
  fallbackGradient: string;
}

const INITIAL_CARDS: readonly CardMeta[] = [
  {
    id: "streetwear",
    indexLabel: "01 / 04",
    title: "STREETWEAR",
    imageSrc: "/images/04-deck/01.jpg",
    fallbackGradient:
      "radial-gradient(circle at 75% 20%, #0D9488 0%, transparent 55%), linear-gradient(155deg, #0F172A 0%, #134E4A 100%)",
  },
  {
    id: "athlete",
    indexLabel: "02 / 04",
    title: "ATHLETE",
    imageSrc: "/images/04-deck/02.jpg",
    fallbackGradient:
      "radial-gradient(circle at 25% 20%, #475569 0%, transparent 55%), linear-gradient(155deg, #18181B 0%, #334155 100%)",
  },
  {
    id: "culinary",
    indexLabel: "03 / 04",
    title: "CULINARY",
    imageSrc: "/images/04-deck/03.jpg",
    fallbackGradient:
      "radial-gradient(circle at 75% 25%, #9A3412 0%, transparent 55%), linear-gradient(155deg, #1C1917 0%, #431407 100%)",
  },
  {
    id: "editorial",
    indexLabel: "04 / 04",
    title: "EDITORIAL",
    imageSrc: "/images/04-deck/04.jpg",
    fallbackGradient:
      "radial-gradient(circle at 70% 25%, #3730A3 0%, transparent 55%), linear-gradient(165deg, #141933 0%, #252C5A 100%)",
  },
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

function CardArtwork({ card }: { card: CardMeta }) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className="relative h-full w-full overflow-hidden rounded-[23px]"
      style={{ background: card.fallbackGradient }}
    >
      {!imgFailed && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={card.imageSrc}
          alt={card.title}
          draggable={false}
          onError={() => setImgFailed(true)}
          className="h-full w-full select-none object-cover"
        />
      )}

      {/* Refined dark bottom gradient scrim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"
      />

      {/* Crisp 1px inner edge rim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[23px]"
        style={{ boxShadow: "inset 0 0 0 1px rgba(255, 255, 255, 0.22)" }}
      />

      {/* Minimal editorial bottom corner typography */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between px-5 pb-4 font-mono text-[11px] font-medium tracking-[0.08em] text-white">
        <span className="tabular-nums text-white/90">{card.indexLabel}</span>
        <span>{card.title}</span>
      </div>
    </div>
  );
}

interface DeckCardItemProps {
  card: CardMeta;
  depth: number;
  total: number;
  layoutMode: DeckLayoutId;
  surface: DeckSurfaceId;
  springTransition: Transition;
  dragX: MotionValue<number>;
  dragY: MotionValue<number>;
  dragRotate: MotionValue<number>;
  dragProgress: MotionValue<number>;
  isFlinging: boolean;
  onDragEnd: (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo,
  ) => void;
}

function DeckCardItem({
  card,
  depth,
  total,
  layoutMode,
  surface,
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

  const cardShadow = isTop
    ? "0 24px 48px -16px rgba(15, 23, 42, 0.28), 0 6px 14px -4px rgba(15, 23, 42, 0.12)"
    : "0 14px 28px -14px rgba(15, 23, 42, 0.18)";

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
          border:
            surface === "obsidian"
              ? "1px solid rgba(255, 255, 255, 0.22)"
              : "1px solid rgba(15, 23, 42, 0.14)",
          boxShadow: cardShadow,
        }}
        initial={false}
        animate={{
          scale: 1,
          opacity: isFlinging ? 0.85 : 1,
        }}
        transition={springTransition}
      >
        <CardArtwork card={card} />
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
        border:
          surface === "obsidian"
            ? "1px solid rgba(255, 255, 255, 0.18)"
            : "1px solid rgba(15, 23, 42, 0.14)",
        boxShadow: cardShadow,
      }}
      initial={false}
      animate={{
        opacity: 1 - depth * 0.04,
      }}
      transition={springTransition}
    >
      <CardArtwork card={card} />
    </motion.div>
  );
}

export interface TactileCardDeckProps {
  layoutMode?: DeckLayoutId;
  spring?: DeckSpringId;
  surface?: DeckSurfaceId;
  resetSignal?: number;
  compact?: boolean;
}

export function TactileCardDeck({
  layoutMode = "cascade",
  spring = "bouncy",
  surface = "alabaster",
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
    (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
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
                  surface={surface}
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
          className={`mt-7 flex items-center gap-2.5 rounded-full px-2.5 py-1.5 backdrop-blur-md ${
            surface === "obsidian"
              ? "border border-white/18"
              : "border border-black/[0.12]"
          }`}
          style={{
            backgroundColor:
              surface === "obsidian"
                ? "rgba(20, 22, 29, 0.94)"
                : "rgba(255, 255, 255, 0.96)",
            boxShadow:
              surface === "obsidian"
                ? "inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 12px 26px -10px rgba(0, 0, 0, 0.45)"
                : "inset 0 1px 0 rgba(255, 255, 255, 0.95), 0 8px 20px -8px rgba(15, 23, 42, 0.16), 0 1px 3px rgba(15, 23, 42, 0.08)",
          }}
        >
          <button
            type="button"
            data-exp-deck-prev
            aria-label="Previous card"
            onClick={pullBottomToTop}
            className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-colors ${
              surface === "obsidian"
                ? "text-white/85 hover:bg-white/[0.12] hover:text-white"
                : "text-neutral-700 hover:bg-black/[0.06] hover:text-neutral-950"
            }`}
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

          <span
            className={`min-w-[46px] text-center font-mono text-[11.5px] font-medium tabular-nums ${
              surface === "obsidian" ? "text-white" : "text-neutral-900"
            }`}
          >
            {String(activeIndexNum).padStart(2, "0")} / 04
          </span>

          <button
            type="button"
            data-exp-deck-next
            aria-label="Next card"
            onClick={() => flingTopToBack(1)}
            className={`flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-colors ${
              surface === "obsidian"
                ? "text-white/85 hover:bg-white/[0.12] hover:text-white"
                : "text-neutral-700 hover:bg-black/[0.06] hover:text-neutral-950"
            }`}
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
