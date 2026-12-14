"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { AnimatePresence, motion, type Transition } from "motion/react";

export type FolderFinishId = "sky" | "graphite" | "apricot" | "sage";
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
    rim: "rgba(255, 255, 255, 0.48)",
    labelColor: "rgba(12, 46, 82, 0.78)",
    sublabelColor: "rgba(12, 46, 82, 0.56)",
  },
  graphite: {
    label: "Graphite",
    swatch: "#27272A",
    backplate: "#18181B",
    flapTop: "#323238",
    flapBottom: "#18181B",
    rim: "rgba(255, 255, 255, 0.20)",
    labelColor: "rgba(255, 255, 255, 0.82)",
    sublabelColor: "rgba(255, 255, 255, 0.50)",
  },
  apricot: {
    label: "Apricot",
    swatch: "#FDBA74",
    backplate: "#F59E0B",
    flapTop: "#FCD09B",
    flapBottom: "#F59E0B",
    rim: "rgba(255, 255, 255, 0.46)",
    labelColor: "rgba(104, 52, 8, 0.82)",
    sublabelColor: "rgba(104, 52, 8, 0.56)",
  },
  sage: {
    label: "Sage",
    swatch: "#86EFAC",
    backplate: "#34D399",
    flapTop: "#9CF3BE",
    flapBottom: "#34D399",
    rim: "rgba(255, 255, 255, 0.46)",
    labelColor: "rgba(13, 68, 43, 0.82)",
    sublabelColor: "rgba(13, 68, 43, 0.56)",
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

const FLAP_SPRING: Transition = {
  type: "spring",
  stiffness: 340,
  damping: 24,
  mass: 0.9,
};

interface CardSpec {
  id: string;
  filename: string;
  tag: string;
  restRotate: number;
  peekPos: { x: number; y: number; rotate: number };
  fanPos: { x: number; y: number; rotate: number };
}

const CARDS: readonly CardSpec[] = [
  {
    id: "aurora",
    filename: "Aurora.png",
    tag: "Mesh Gradient",
    restRotate: -3,
    peekPos: { x: -24, y: -36, rotate: -11 },
    fanPos: { x: -68, y: -76, rotate: -14 },
  },
  {
    id: "tokens",
    filename: "Tokens.fig",
    tag: "Color System",
    restRotate: 0,
    peekPos: { x: 0, y: -46, rotate: 0 },
    fanPos: { x: 0, y: -92, rotate: 0 },
  },
  {
    id: "motion",
    filename: "Motion.tsx",
    tag: "Cubic Bezier",
    restRotate: 3,
    peekPos: { x: 24, y: -32, rotate: 11 },
    fanPos: { x: 68, y: -74, rotate: 14 },
  },
];

function CardArtwork({ index }: { index: number }) {
  if (index === 0) {
    // Card 1: Aurora.png — dreamy mesh-gradient landscape + minimal sun SVG
    return (
      <div
        className="relative h-full w-full overflow-hidden rounded-[9px]"
        style={{
          background:
            "radial-gradient(circle at 76% 24%, #FDBA74 0%, rgba(253, 186, 116, 0) 48%), radial-gradient(circle at 22% 28%, #C084FC 0%, rgba(192, 132, 252, 0) 56%), linear-gradient(155deg, #3B82F6 0%, #818CF8 52%, #FDBA74 100%)",
        }}
      >
        <svg
          viewBox="0 0 112 84"
          className="h-full w-full"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="80" cy="24" r="9.5" fill="rgba(255, 250, 240, 0.92)" />
          <path
            d="M0 60 C24 44, 44 50, 62 58 C78 65, 94 48, 112 56 L112 84 L0 84 Z"
            fill="rgba(30, 41, 92, 0.24)"
          />
          <path
            d="M0 68 C28 58, 52 70, 76 62 C92 57, 102 62, 112 66 L112 84 L0 84 Z"
            fill="rgba(15, 23, 42, 0.26)"
          />
        </svg>
      </div>
    );
  }

  if (index === 1) {
    // Card 2: Tokens.fig — clean design-system swatch card
    const swatches = ["#BEDFFF", "#FFE3AF", "#FFB4F4", "#18181B"];
    return (
      <div className="flex h-full w-full flex-col justify-between rounded-[9px] bg-[#FAFAFC] p-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[9px] font-semibold tracking-[-0.02em] text-neutral-900">
            Aa
          </span>
          <div className="flex flex-col items-end gap-1">
            <span className="h-[2.5px] w-7 rounded-full bg-neutral-900/15" />
            <span className="h-[2.5px] w-4 rounded-full bg-neutral-900/10" />
          </div>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {swatches.map((hex) => (
            <span
              key={hex}
              className="h-6 rounded-md border border-black/[0.06]"
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
        <div className="flex items-center justify-between">
          <span className="h-[2.5px] w-9 rounded-full bg-neutral-900/15" />
          <span className="h-[2.5px] w-5 rounded-full bg-neutral-900/10" />
        </div>
      </div>
    );
  }

  // Card 3: Motion.tsx — obsidian mini bezier curve card
  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-[9px] bg-[#141417] p-2">
      <svg
        viewBox="0 0 96 68"
        className="h-full w-full"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M12 56 H84 M12 12 V56"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1"
          strokeLinecap="round"
        />
        <line
          x1="16"
          y1="52"
          x2="38"
          y2="14"
          stroke="rgba(56, 189, 248, 0.42)"
          strokeWidth="1.2"
          strokeDasharray="2 2.5"
        />
        <line
          x1="80"
          y1="16"
          x2="58"
          y2="44"
          stroke="rgba(56, 189, 248, 0.42)"
          strokeWidth="1.2"
          strokeDasharray="2 2.5"
        />
        <path
          d="M16 52 C38 14, 58 44, 80 16"
          stroke="#38BDF8"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="38" cy="14" r="2.8" fill="#141417" stroke="#38BDF8" strokeWidth="1.5" />
        <circle cx="58" cy="44" r="2.8" fill="#141417" stroke="#38BDF8" strokeWidth="1.5" />
        <circle cx="16" cy="52" r="2.2" fill="#E0F2FE" />
        <circle cx="80" cy="16" r="2.2" fill="#E0F2FE" />
      </svg>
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
            className="absolute inset-0 z-30 bg-[#F3F4F7]/65 backdrop-blur-[2px]"
          />
        )}
      </AnimatePresence>

      {/* Main Folder Assembly (188px x 142px, optical translateY 22px) */}
      <div
        ref={rootRef}
        className="relative"
        style={{
          width: 188,
          height: 142,
          transform: "translateY(22px)",
          perspective: 950,
          transformStyle: "preserve-3d",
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
          transition={FLAP_SPRING}
        />

        {/* 1. Backplate (z-index: 1) with seamless SVG top-left tab (74px x 18px) */}
        <svg
          width={188}
          height={142}
          viewBox="0 0 188 142"
          className="pointer-events-none absolute inset-0 z-[1]"
          aria-hidden="true"
        >
          <path
            d="M0 16 C0 7.163 7.163 0 16 0 H58 C64.2 0 68.4 3.4 71.8 8.8 L75.2 14.2 C77.1 17.1 80.2 18 84 18 H172 C180.837 18 188 25.163 188 34 V124 C188 133.941 179.941 142 170 142 H18 C8.059 142 0 133.941 0 124 V16 Z"
            fill={palette.backplate}
          />
        </svg>

        {/* 2. 3 Crafted Preview Cards (z-index: 10 at rest, 30 on hover) */}
        {CARDS.map((card, idx) => {
          const isCardHovered = isOpen && hoveredCard === idx;
          const isAnyHovered = isOpen && hoveredCard !== null;
          const isSelected = selectedCard === idx;

          let targetX = 0;
          let targetY = 0;
          let targetRotate = card.restRotate;
          let targetScale = 0.92;
          let zIndex = 10 + idx;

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
                zIndex = 30;
              } else {
                const dir = idx < hoveredCard ? -1 : 1;
                targetX = card.fanPos.x + dir * 14;
                targetRotate = card.fanPos.rotate + dir * 3;
                zIndex = 10 + idx;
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
              className={`absolute left-1/2 rounded-xl border-[3px] border-white bg-white outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/25 ${
                isOpen ? "cursor-pointer" : "cursor-pointer"
              }`}
              style={{
                top: 11,
                width: 112,
                height: 84,
                marginLeft: -56,
                zIndex,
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
              <CardArtwork index={idx} />

              {/* Floating filename pill above hovered card */}
              <AnimatePresence>
                {isCardHovered && !isSelected && (
                  <motion.span
                    key={`label-${card.id}`}
                    initial={{ opacity: 0, y: 4, scale: 0.9 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.9 }}
                    transition={{ duration: 0.14 }}
                    className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-black/[0.06] bg-white/95 px-2.5 py-0.5 text-[10.5px] font-medium tracking-[-0.01em] text-neutral-800 shadow-[0_6px_14px_-4px_rgba(15,23,42,0.16)]"
                  >
                    {card.filename}
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          );
        })}

        {/* 3. Front Flap (z-index: 20, transformOrigin: "bottom center", 3D rotateX) */}
        <motion.button
          type="button"
          data-exp-folder="base"
          aria-label={isOpen ? "Close Craft Assets folder" : "Open Craft Assets folder"}
          aria-expanded={isOpen}
          onClick={handleFolderBaseClick}
          className="absolute bottom-0 left-0 z-20 flex h-[114px] w-[188px] cursor-pointer flex-col justify-end rounded-t-[14px] rounded-b-[18px] px-4 py-3.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/25"
          style={{
            transformOrigin: "bottom center",
            transformStyle: "preserve-3d",
            background: `linear-gradient(180deg, ${palette.flapTop} 0%, ${palette.flapBottom} 100%)`,
            boxShadow: `inset 0 1px 0 ${palette.rim}, 0 12px 26px -12px rgba(15, 23, 42, 0.22)`,
          }}
          animate={{
            rotateX: flapRotateX,
          }}
          transition={FLAP_SPRING}
        >
          <span
            className="text-[12.5px] font-medium tracking-[-0.015em]"
            style={{ color: palette.labelColor }}
          >
            Craft Assets
          </span>
          <span
            className="font-mono text-[10.5px] tabular-nums"
            style={{ color: palette.sublabelColor }}
          >
            3 items
          </span>
        </motion.button>

        {/* Elevated Floating Card Inspection Modal */}
        <AnimatePresence>
          {selectedCard !== null && (
            <motion.div
              key={`inspect-${CARDS[selectedCard].id}`}
              initial={{ opacity: 0, scale: 0.72, y: -64 }}
              animate={{
                opacity: 1,
                scale: 1,
                y: compact ? -34 : -42,
              }}
              exit={{ opacity: 0, scale: 0.72, y: -74 }}
              transition={cardSpring}
              onClick={(e) => e.stopPropagation()}
              className="absolute left-1/2 top-1/2 z-40 -translate-x-1/2 -translate-y-1/2"
            >
              <div
                className={`overflow-hidden rounded-2xl border border-black/[0.07] bg-white p-2 shadow-[0_28px_60px_-14px_rgba(15,23,42,0.32)] ${
                  compact ? "w-[186px]" : "w-[228px]"
                }`}
              >
                <div className="aspect-[4/3] w-full overflow-hidden rounded-xl border border-black/[0.04]">
                  <CardArtwork index={selectedCard} />
                </div>
                <div className="flex items-center justify-between px-1.5 pb-1 pt-2.5">
                  <div>
                    <div className="text-[12.5px] font-medium tracking-[-0.01em] text-neutral-900">
                      {CARDS[selectedCard].filename}
                    </div>
                    <div className="text-[11px] text-neutral-500">
                      {CARDS[selectedCard].tag}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedCard(null)}
                    className="flex cursor-pointer items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-medium text-emerald-700 transition-colors hover:bg-emerald-100"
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
    </div>
  );
}
