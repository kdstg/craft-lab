"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { AnimatePresence, motion, type Transition } from "motion/react";

export type FolderFinishId =
  | "sky"
  | "graphite"
  | "apricot"
  | "sage"
  | "alabaster";
export type FolderSpringId = "bouncy" | "snappy";

export const FOLDER_FINISHES: Record<
  FolderFinishId,
  {
    label: string;
    swatch: string;
    backplate: string;
    flapTop: string;
    flapBottom: string;
    rim: string;
    border: string;
    labelColor: string;
    sublabelColor: string;
  }
> = {
  sky: {
    label: "Sky",
    swatch: "#7CC4FA",
    backplate: "#55A8F2",
    flapTop: "#89CCFD",
    flapBottom: "#55A8F2",
    rim: "rgba(255, 255, 255, 0.56)",
    border: "rgba(15, 23, 42, 0.10)",
    labelColor: "#082442",
    sublabelColor: "#0D345C",
  },
  graphite: {
    label: "Graphite",
    swatch: "#27272A",
    backplate: "#18181B",
    flapTop: "#323238",
    flapBottom: "#18181B",
    rim: "rgba(255, 255, 255, 0.24)",
    border: "rgba(255, 255, 255, 0.16)",
    labelColor: "#FAFAFA",
    sublabelColor: "#B4B6C2",
  },
  apricot: {
    label: "Apricot",
    swatch: "#FDBA74",
    backplate: "#F59E0B",
    flapTop: "#FCD09B",
    flapBottom: "#F59E0B",
    rim: "rgba(255, 255, 255, 0.52)",
    border: "rgba(120, 53, 15, 0.14)",
    labelColor: "#451A03",
    sublabelColor: "#632908",
  },
  sage: {
    label: "Sage",
    swatch: "#86EFAC",
    backplate: "#34D399",
    flapTop: "#9CF3BE",
    flapBottom: "#34D399",
    rim: "rgba(255, 255, 255, 0.52)",
    border: "rgba(6, 78, 59, 0.14)",
    labelColor: "#052E16",
    sublabelColor: "#0A4624",
  },
  alabaster: {
    label: "Alabaster",
    swatch: "#F8FAFC",
    backplate: "#CBD5E1",
    flapTop: "#FFFFFF",
    flapBottom: "#E2E8F0",
    rim: "rgba(255, 255, 255, 0.96)",
    border: "rgba(15, 23, 42, 0.14)",
    labelColor: "#0F172A",
    sublabelColor: "#334155",
  },
};

export const FOLDER_SPRINGS: Record<
  FolderSpringId,
  {
    label: string;
    meta: string;
    transition: Transition;
  }
> = {
  bouncy: {
    label: "Bouncy",
    meta: "380 / 20",
    transition: { type: "spring", stiffness: 380, damping: 20, mass: 0.85 },
  },
  snappy: {
    label: "Snappy",
    meta: "520 / 32",
    transition: { type: "spring", stiffness: 520, damping: 32, mass: 0.85 },
  },
};

const FLAP_OPEN_SPRING: Transition = {
  type: "spring",
  stiffness: 340,
  damping: 24,
  mass: 0.9,
};

// Critically damped return prevents any positive rotateX overshoot on close
const FLAP_CLOSE_SPRING: Transition = {
  type: "spring",
  stiffness: 420,
  damping: 34,
};

interface CardSpec {
  id: string;
  filename: string;
  tag: string;
  imageSrc: string;
  fallbackGradient: string;
  restRotate: number;
  peekPos: { x: number; y: number; rotate: number };
  fanPos: { x: number; y: number; rotate: number };
}

const CARDS: readonly CardSpec[] = [
  {
    id: "lookbook",
    filename: "LOOKBOOK.JPG",
    tag: "Streetwear Editorial",
    imageSrc: "/images/02-folder/01.jpg",
    fallbackGradient: "linear-gradient(155deg, #27272A 0%, #52525B 100%)",
    restRotate: -3,
    peekPos: { x: -24, y: -36, rotate: -11 },
    fanPos: { x: -68, y: -76, rotate: -14 },
  },
  {
    id: "training",
    filename: "TRAINING.JPG",
    tag: "Athletic Studio",
    imageSrc: "/images/02-folder/02.jpg",
    fallbackGradient: "linear-gradient(155deg, #1E293B 0%, #334155 100%)",
    restRotate: 0,
    peekPos: { x: 0, y: -46, rotate: 0 },
    fanPos: { x: 0, y: -92, rotate: 0 },
  },
  {
    id: "espresso",
    filename: "ESPRESSO.JPG",
    tag: "Moody Roast",
    imageSrc: "/images/02-folder/03.jpg",
    fallbackGradient: "linear-gradient(155deg, #1C1917 0%, #44403C 100%)",
    restRotate: 3,
    peekPos: { x: 24, y: -32, rotate: 11 },
    fanPos: { x: 68, y: -74, rotate: 14 },
  },
];

function EditorialCardPhoto({
  card,
  showCaption = true,
}: {
  card: CardSpec;
  showCaption?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className="relative h-full w-full overflow-hidden rounded-[9px]"
      style={{ background: card.fallbackGradient }}
    >
      {!imgFailed && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={card.imageSrc}
          alt={card.filename}
          draggable={false}
          onError={() => setImgFailed(true)}
          className="h-full w-full select-none object-cover"
        />
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent"
      />
      {showCaption && (
        <span className="pointer-events-none absolute bottom-1.5 left-2 font-mono text-[8px] font-medium tracking-[0.06em] text-white/90">
          {card.filename}
        </span>
      )}
    </div>
  );
}

export interface InteractiveFolderPeekProps {
  finish?: FolderFinishId;
  spring?: FolderSpringId;
  compact?: boolean;
}

export function InteractiveFolderPeek({
  finish = "sky",
  spring = "bouncy",
  compact = false,
}: InteractiveFolderPeekProps) {
  const [isHovered, setIsHovered] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [hoveredCard, setHoveredCard] = useState<number | null>(null);
  const [selectedCard, setSelectedCard] = useState<number | null>(null);

  const rootRef = useRef<HTMLDivElement | null>(null);

  const palette = FOLDER_FINISHES[finish];
  const cardSpring = FOLDER_SPRINGS[spring].transition;

  const collapseAll = useCallback(() => {
    setSelectedCard(null);
    setHoveredCard(null);
    setIsOpen(false);
    setIsHovered(false);
  }, []);

  useEffect(() => {
    if (!isOpen && selectedCard === null) return;
    const handlePointerDownOutside = (event: PointerEvent) => {
      if (
        rootRef.current &&
        !rootRef.current.contains(event.target as Node)
      ) {
        collapseAll();
      }
    };
    document.addEventListener("pointerdown", handlePointerDownOutside);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDownOutside);
    };
  }, [isOpen, selectedCard, collapseAll]);

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      if (selectedCard !== null) {
        setSelectedCard(null);
      } else if (isOpen) {
        collapseAll();
      }
    }
  };

  const handleFolderBaseClick = () => {
    if (selectedCard !== null) {
      setSelectedCard(null);
      return;
    }
    setHoveredCard(null);
    setIsOpen((prev) => !prev);
  };

  const flapRotateX = isOpen ? -44 : isHovered ? -26 : 0;
  const isFlapReturning = !isOpen && !isHovered;

  return (
    <div
      className="relative flex h-full w-full items-center justify-center select-none"
      onKeyDown={handleKeyDown}
    >
      {/* Dimmed backdrop when inspecting a selected card */}
      <AnimatePresence>
        {selectedCard !== null && (
          <motion.div
            key="inspect-backdrop"
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={() => setSelectedCard(null)}
            className={`absolute inset-0 z-40 backdrop-blur-[2px] ${
              finish === "alabaster" ? "bg-[#0C0D12]/60" : "bg-[#F3F4F7]/55"
            }`}
          />
        )}
      </AnimatePresence>

      {/* Main Folder Assembly (flat 2D stacking contexts: z-10 backplate, z-20 cards, z-30 flap) */}
      <div
        ref={rootRef}
        className="relative"
        style={{
          width: 188,
          height: 142,
          transform: "translateY(22px)",
        }}
        onPointerEnter={(e) => {
          if (e.pointerType === "touch") return;
          setIsHovered(true);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "touch") return;
          setIsHovered(false);
          setHoveredCard(null);
        }}
      >
        {/* Soft grounding drop shadow underneath folder base */}
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-2.5 left-1/2 z-0 h-5 w-[166px] -translate-x-1/2 rounded-full blur-md"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.18)" }}
          animate={{
            scaleX: isOpen ? 1.06 : 1,
            opacity: selectedCard !== null ? 0.45 : isOpen ? 0.85 : 0.65,
          }}
          transition={isFlapReturning ? FLAP_CLOSE_SPRING : FLAP_OPEN_SPRING}
        />

        {/* 1. Backplate (z-10) with seamless SVG top-left tab (74px x 18px) */}
        <svg
          width={188}
          height={142}
          viewBox="0 0 188 142"
          className="pointer-events-none absolute inset-0 z-10"
          aria-hidden="true"
        >
          <path
            d="M0 16 C0 7.163 7.163 0 16 0 H58 C64.2 0 68.4 3.4 71.8 8.8 L75.2 14.2 C77.1 17.1 80.2 18 84 18 H172 C180.837 18 188 25.163 188 34 V124 C188 133.941 179.941 142 170 142 H18 C8.059 142 0 133.941 0 124 V16 Z"
            fill={palette.backplate}
          />
        </svg>

        {/* 2. Cards Wrapper (z-20 — strictly behind the z-30 front flap) */}
        <div className="pointer-events-none absolute inset-0 z-20">
          {CARDS.map((card, idx) => {
            const isCardHovered = isOpen && hoveredCard === idx;
            const isAnyHovered = isOpen && hoveredCard !== null;
            const isSelected = selectedCard === idx;

            let targetX = 0;
            let targetY = 0;
            let targetRotate = card.restRotate;
            let targetScale = 0.92;
            let cardStackZ = 10 + idx;

            if (isOpen) {
              targetX = card.fanPos.x;
              targetY = card.fanPos.y;
              targetRotate = card.fanPos.rotate;
              targetScale = 1.04;

              if (isAnyHovered) {
                if (isCardHovered) {
                  targetY = card.fanPos.y - 22;
                  targetRotate = card.fanPos.rotate * 0.4;
                  targetScale = 1.14;
                  cardStackZ = 30;
                } else {
                  const dir = idx < hoveredCard ? -1 : 1;
                  targetX = card.fanPos.x + dir * 14;
                  targetRotate = card.fanPos.rotate + dir * 3;
                }
              }
            } else if (isHovered) {
              targetX = card.peekPos.x;
              targetY = card.peekPos.y;
              targetRotate = card.peekPos.rotate;
              targetScale = 0.98;
            }

            const staggerDelay = isOpen
              ? isAnyHovered
                ? 0
                : idx * 0.025
              : isHovered
                ? idx * 0.025
                : (CARDS.length - 1 - idx) * 0.02;

            return (
              <motion.button
                key={card.id}
                type="button"
                data-exp-card={String(idx)}
                aria-label={`Inspect ${card.filename}`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isOpen) {
                    setIsOpen(true);
                    return;
                  }
                  setSelectedCard(idx);
                }}
                onPointerEnter={(e) => {
                  if (!isOpen || e.pointerType === "touch") return;
                  setHoveredCard(idx);
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === "touch") return;
                  setHoveredCard((prev) => (prev === idx ? null : prev));
                }}
                className="absolute left-1/2 cursor-pointer rounded-[12px] border-[3px] border-white bg-white outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/25"
                style={{
                  top: 13,
                  width: 112,
                  height: 84,
                  marginLeft: -56,
                  zIndex: cardStackZ,
                  pointerEvents: isSelected ? "none" : "auto",
                  boxShadow: isCardHovered
                    ? "0 18px 34px -10px rgba(15, 23, 42, 0.24), 0 4px 10px -2px rgba(15, 23, 42, 0.10)"
                    : "0 8px 20px -8px rgba(15, 23, 42, 0.16), 0 2px 6px -2px rgba(15, 23, 42, 0.08)",
                }}
                animate={{
                  x: targetX,
                  y: targetY,
                  rotate: targetRotate,
                  scale: targetScale,
                  opacity: isSelected ? 0 : 1,
                }}
                transition={{
                  ...cardSpring,
                  delay: staggerDelay,
                }}
              >
                <EditorialCardPhoto card={card} />

                {/* Floating filename pill above hovered card */}
                <AnimatePresence>
                  {isCardHovered && !isSelected && (
                    <motion.span
                      key={`label-${card.id}`}
                      initial={{ opacity: 0, y: 4, scale: 0.9 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.9 }}
                      transition={{ duration: 0.14 }}
                      className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-black/[0.12] bg-white/96 px-2.5 py-0.5 font-mono text-[10px] font-medium tracking-[0.02em] text-neutral-900 shadow-[0_6px_14px_-4px_rgba(15,23,42,0.18)]"
                    >
                      {card.filename}
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>
            );
          })}
        </div>

        {/* 3. Front Flap Perspective Wrapper (z-30, isolated local perspective: 950px) */}
        <div
          className="pointer-events-none absolute inset-0 z-30"
          style={{ perspective: 950 }}
        >
          <motion.button
            type="button"
            data-exp-folder="base"
            aria-label={
              isOpen ? "Close Craft Assets folder" : "Open Craft Assets folder"
            }
            aria-expanded={isOpen}
            onClick={handleFolderBaseClick}
            className="pointer-events-auto absolute bottom-0 left-0 flex h-[114px] w-[188px] cursor-pointer flex-col justify-end rounded-t-[14px] rounded-b-[18px] px-4 py-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/25"
            style={{
              transformOrigin: "bottom center",
              backfaceVisibility: "hidden",
              background: `linear-gradient(180deg, ${palette.flapTop} 0%, ${palette.flapBottom} 100%)`,
              border: `1px solid ${palette.border}`,
              boxShadow: `inset 0 1px 0 ${palette.rim}, 0 14px 28px -12px rgba(15, 23, 42, 0.24)`,
            }}
            animate={{
              rotateX: flapRotateX,
            }}
            transition={isFlapReturning ? FLAP_CLOSE_SPRING : FLAP_OPEN_SPRING}
          >
            <span
              className="text-[11px] font-medium leading-tight tracking-[-0.01em]"
              style={{ color: palette.labelColor }}
            >
              Craft Assets
            </span>
            <span
              className="mt-0.5 font-mono text-[10px] leading-tight tabular-nums"
              style={{ color: palette.sublabelColor }}
            >
              3 items
            </span>
          </motion.button>
        </div>
      </div>

      {/* Elevated Floating Card Inspection Modal (z-50, sibling above z-40 backdrop) */}
      <AnimatePresence>
        {selectedCard !== null && (
          <motion.div
            key={`inspect-${CARDS[selectedCard].id}`}
            initial={{ opacity: 0, scale: 0.72, y: -44 }}
            animate={{
              opacity: 1,
              scale: 1,
              y: compact ? -14 : -20,
            }}
            exit={{ opacity: 0, scale: 0.72, y: -54 }}
            transition={cardSpring}
            onClick={(e) => e.stopPropagation()}
            className="absolute left-1/2 top-1/2 z-50 -translate-x-1/2 -translate-y-1/2"
          >
            <div
              className={`overflow-hidden rounded-2xl border border-black/[0.12] bg-white p-2 shadow-[0_28px_60px_-14px_rgba(15,23,42,0.34)] ${
                compact ? "w-[186px]" : "w-[236px]"
              }`}
            >
              <div className="aspect-[4/3] w-full overflow-hidden rounded-xl border border-black/[0.06]">
                <EditorialCardPhoto
                  card={CARDS[selectedCard]}
                  showCaption={false}
                />
              </div>
              <div className="flex items-center justify-between px-1.5 pb-1 pt-2.5">
                <div>
                  <div className="font-mono text-[11.5px] font-medium tracking-[0.02em] text-neutral-900">
                    {CARDS[selectedCard].filename}
                  </div>
                  <div className="text-[11px] text-neutral-600">
                    {CARDS[selectedCard].tag}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCard(null)}
                  className="flex cursor-pointer items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-medium text-emerald-800 transition-colors hover:bg-emerald-100"
                >
                  <svg
                    width={10}
                    height={10}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2.6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M5 13l4 4L19 7" />
                  </svg>
                  <span>Selected</span>
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
