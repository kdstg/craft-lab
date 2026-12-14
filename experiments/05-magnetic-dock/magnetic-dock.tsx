"use client";

import { useRef, useState } from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react";

export type DockMagId = "subtle" | "playful" | "dramatic";
export type DockSurfaceId = "porcelain" | "obsidian";
export type DockSpringId = "bouncy" | "smooth";

export const DOCK_MAGNIFICATIONS: Record<
  DockMagId,
  { label: string; scale: number; meta: string }
> = {
  subtle: { label: "Subtle", scale: 1.35, meta: "1.35×" },
  playful: { label: "Playful", scale: 1.65, meta: "1.65×" },
  dramatic: { label: "Dramatic", scale: 1.9, meta: "1.9×" },
};

export const DOCK_SPRINGS: Record<
  DockSpringId,
  {
    label: string;
    meta: string;
    config: { mass: number; stiffness: number; damping: number };
  }
> = {
  bouncy: {
    label: "Bouncy",
    meta: "260 / 15",
    config: { mass: 0.12, stiffness: 260, damping: 15 },
  },
  smooth: {
    label: "Smooth",
    meta: "220 / 22",
    config: { mass: 0.12, stiffness: 220, damping: 22 },
  },
};

interface DockTileSpec {
  id: string;
  label: string;
  bg: string;
  fg: string;
  darkTile?: boolean;
}

const TOOL_TILES: readonly DockTileSpec[] = [
  { id: "canvas", label: "Canvas", bg: "#BEDFFF", fg: "#0F3566" },
  { id: "components", label: "Components", bg: "#DDD6FE", fg: "#4338CA" },
  { id: "motion", label: "Motion", bg: "#FFE3AF", fg: "#78350F" },
  { id: "tokens", label: "Tokens", bg: "#FFB4F4", fg: "#701A75" },
  { id: "preview", label: "Preview", bg: "#BBF7D0", fg: "#14532D" },
  {
    id: "terminal",
    label: "Terminal",
    bg: "#18181B",
    fg: "#FAFAFA",
    darkTile: true,
  },
];

const UTILITY_TILE: DockTileSpec = {
  id: "archive",
  label: "Archive",
  bg: "#E7E5E4",
  fg: "#44403C",
};

function DockIconGlyph({ id }: { id: string }) {
  switch (id) {
    case "canvas":
      return (
        <svg
          width={22}
          height={22}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 3 3.5 7.5 12 12l8.5-4.5L12 3Z" />
          <path d="M3.5 12 12 16.5l8.5-4.5" />
          <path d="M3.5 16.5 12 21l8.5-4.5" />
        </svg>
      );
    case "components":
      return (
        <svg
          width={21}
          height={21}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="4" y="4" width="6.5" height="6.5" rx="1.8" />
          <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8" />
          <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8" />
          <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8" />
        </svg>
      );
    case "motion":
      return (
        <svg
          width={22}
          height={22}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 18C9 18 9 6 14 6c2.8 0 3.8 4 6 4" />
          <circle cx="14" cy="6" r="1.5" fill="currentColor" />
          <circle cx="4" cy="18" r="1.5" fill="currentColor" />
        </svg>
      );
    case "tokens":
      return (
        <svg
          width={21}
          height={21}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="8.5" />
          <circle cx="9.5" cy="9.5" r="1.2" fill="currentColor" />
          <circle cx="14.5" cy="9.5" r="1.2" fill="currentColor" />
          <circle cx="9.5" cy="14.5" r="1.2" fill="currentColor" />
          <circle cx="14.5" cy="14.5" r="1.2" fill="currentColor" />
        </svg>
      );
    case "preview":
      return (
        <svg
          width={21}
          height={21}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M7.5 5.8v12.4a1 1 0 0 0 1.54.84l9.6-6.2a1 1 0 0 0 0-1.68l-9.6-6.2a1 1 0 0 0-1.54.84Z" />
        </svg>
      );
    case "terminal":
      return (
        <svg
          width={21}
          height={21}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m6.5 8.5 4 3.5-4 3.5" />
          <path d="M12.5 15.5h5" />
        </svg>
      );
    case "archive":
    default:
      return (
        <svg
          width={21}
          height={21}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="3.5" y="4.5" width="17" height="4" rx="1.4" />
          <path d="M5.5 8.5V17.5a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8.5" />
          <path d="M10 13h4" />
        </svg>
      );
  }
}

const BASE_SIZE = 46;

interface DockItemProps {
  tile: DockTileSpec;
  mouseX: MotionValue<number>;
  magScale: number;
  springConfig: { mass: number; stiffness: number; damping: number };
  isActive: boolean;
  isObsidian: boolean;
  onSelect: (id: string) => void;
}

function DockItem({
  tile,
  mouseX,
  magScale,
  springConfig,
  isActive,
  isObsidian,
  onSelect,
}: DockItemProps) {
  const itemRef = useRef<HTMLButtonElement | null>(null);
  const [hovered, setHovered] = useState(false);

  const proximity = useTransform(mouseX, (val) => {
    if (!Number.isFinite(val) || !itemRef.current) return 0;
    const rect = itemRef.current.getBoundingClientRect();
    const center = rect.left + rect.width / 2;
    const dist = val - center;
    if (Math.abs(dist) > 150) return 0;
    const sigma = 56;
    return Math.exp(-(dist * dist) / (2 * sigma * sigma));
  });

  const rawSize = useTransform(
    proximity,
    (f) => BASE_SIZE + f * (BASE_SIZE * magScale - BASE_SIZE),
  );
  const rawLiftY = useTransform(proximity, (f) => -8 * f);

  const size = useSpring(rawSize, springConfig);
  const liftY = useSpring(rawLiftY, springConfig);
  const glyphScale = useTransform(size, [BASE_SIZE, BASE_SIZE * magScale], [1, 1.32]);

  const bounceY = useMotionValue(0);

  const handleClick = () => {
    onSelect(tile.id);
    animate(bounceY, [0, -16, 0], {
      duration: 0.38,
      times: [0, 0.42, 1],
      ease: ["easeOut", "easeInOut"],
    });
  };

  const dotColor = isObsidian
    ? "rgba(255, 255, 255, 0.85)"
    : "rgba(15, 23, 42, 0.78)";

  return (
    <div className="relative flex flex-col items-center">
      {/* Floating glass tooltip 12px above magnified icon */}
      <AnimatePresence>
        {hovered && (
          <motion.div
            key={`tip-${tile.id}`}
            aria-hidden="true"
            style={{ y: liftY }}
            className="pointer-events-none absolute -top-10 left-1/2 z-30 -translate-x-1/2"
          >
            <motion.span
              initial={{ opacity: 0, y: 6, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.92 }}
              transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
              className={`block whitespace-nowrap rounded-full border px-2.5 py-1 text-[11.5px] font-medium tracking-[-0.01em] backdrop-blur-md ${
                isObsidian
                  ? "border-white/10 bg-[#1A1A20]/90 text-white/95 shadow-[0_8px_20px_-6px_rgba(0,0,0,0.45)]"
                  : "border-black/[0.06] bg-white/92 text-neutral-800 shadow-[0_8px_20px_-6px_rgba(15,23,42,0.16)]"
              }`}
            >
              {tile.label}
            </motion.span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Magnifying squircle tile */}
      <motion.button
        ref={itemRef}
        type="button"
        data-exp-dock-item={tile.id}
        aria-label={tile.label}
        aria-pressed={isActive}
        onClick={handleClick}
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
        style={{
          width: size,
          height: size,
          y: liftY,
        }}
        className="relative flex shrink-0 cursor-pointer items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50 rounded-[14px]"
      >
        <motion.span
          style={{
            y: bounceY,
            backgroundColor: tile.bg,
            color: tile.fg,
            boxShadow: tile.darkTile
              ? "inset 0 1px 0 rgba(255,255,255,0.16), 0 4px 10px -4px rgba(15, 23, 42, 0.30)"
              : "inset 0 1px 0 rgba(255,255,255,0.65), 0 4px 10px -4px rgba(15, 23, 42, 0.10)",
            border: tile.darkTile
              ? "1px solid rgba(255, 255, 255, 0.14)"
              : "1px solid rgba(15, 23, 42, 0.06)",
          }}
          className="flex h-full w-full items-center justify-center rounded-[14px]"
        >
          <motion.span
            style={{ scale: glyphScale }}
            className="flex items-center justify-center"
          >
            <DockIconGlyph id={tile.id} />
          </motion.span>
        </motion.span>
      </motion.button>

      {/* Shared active indicator dot */}
      {isActive && (
        <motion.span
          layoutId="magnetic-dock-active-dot"
          transition={{ type: "spring", stiffness: 460, damping: 32 }}
          className="pointer-events-none absolute -bottom-[7px] h-[4px] w-[5px] rounded-full"
          style={{ backgroundColor: dotColor }}
        />
      )}
    </div>
  );
}

export interface MagneticDockProps {
  magnification?: DockMagId;
  surface?: DockSurfaceId;
  spring?: DockSpringId;
  compact?: boolean;
}

export function MagneticDock({
  magnification = "playful",
  surface = "porcelain",
  spring = "bouncy",
  compact = false,
}: MagneticDockProps) {
  const [activeId, setActiveId] = useState<string>("canvas");
  const mouseX = useMotionValue(Infinity);

  const magScale = DOCK_MAGNIFICATIONS[magnification].scale;
  const springConfig = DOCK_SPRINGS[spring].config;
  const isObsidian = surface === "obsidian";

  const trayStyle = isObsidian
    ? {
        backgroundColor: "rgba(20, 20, 24, 0.86)",
        border: "1px solid rgba(255, 255, 255, 0.1)",
        boxShadow:
          "inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 20px 44px -12px rgba(15, 23, 42, 0.30), 0 4px 12px -2px rgba(15, 23, 42, 0.16)",
      }
    : {
        backgroundColor: "rgba(255, 255, 255, 0.82)",
        border: "1px solid rgba(15, 23, 42, 0.08)",
        boxShadow:
          "inset 0 1px 0 rgba(255, 255, 255, 0.9), 0 18px 40px -12px rgba(15, 23, 42, 0.14), 0 4px 12px -2px rgba(15, 23, 42, 0.06)",
      };

  const dividerColor = isObsidian
    ? "rgba(255, 255, 255, 0.12)"
    : "rgba(15, 23, 42, 0.10)";

  return (
    <div className="relative flex h-full w-full items-center justify-center select-none">
      <div
        className={`flex items-end justify-center pt-12 ${
          compact ? "origin-center scale-[0.72] sm:scale-[0.86]" : ""
        }`}
      >
        <div
          data-exp-dock="bar"
          onPointerMove={(e) => {
            if (e.pointerType === "touch") return;
            mouseX.set(e.clientX);
          }}
          onPointerLeave={() => {
            mouseX.set(Infinity);
          }}
          className="relative flex h-[68px] items-end gap-2 rounded-[24px] px-3 py-2.5 backdrop-blur-xl"
          style={trayStyle}
        >
          {TOOL_TILES.map((tile) => (
            <DockItem
              key={tile.id}
              tile={tile}
              mouseX={mouseX}
              magScale={magScale}
              springConfig={springConfig}
              isActive={activeId === tile.id}
              isObsidian={isObsidian}
              onSelect={setActiveId}
            />
          ))}

          {/* Hairline vertical divider */}
          <span
            aria-hidden="true"
            className="mx-0.5 mb-1.5 h-[32px] w-px shrink-0"
            style={{ backgroundColor: dividerColor }}
          />

          <DockItem
            tile={UTILITY_TILE}
            mouseX={mouseX}
            magScale={magScale}
            springConfig={springConfig}
            isActive={activeId === UTILITY_TILE.id}
            isObsidian={isObsidian}
            onSelect={setActiveId}
          />
        </div>
      </div>
    </div>
  );
}
