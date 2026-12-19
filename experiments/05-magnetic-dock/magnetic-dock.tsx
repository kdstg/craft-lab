"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
  topBg: string;
  baseBg: string;
  bottomBg: string;
  bounceTint: string;
  darkTile?: boolean;
}

const TOOL_TILES: readonly DockTileSpec[] = [
  {
    id: "canvas",
    label: "Canvas",
    topBg: "#D6EAFF",
    baseBg: "#BEDFFF",
    bottomBg: "#A4D0FE",
    bounceTint: "59, 130, 246",
  },
  {
    id: "components",
    label: "Components",
    topBg: "#EAE5FF",
    baseBg: "#DDD6FE",
    bottomBg: "#C9BEFD",
    bounceTint: "99, 102, 241",
  },
  {
    id: "motion",
    label: "Motion",
    topBg: "#FFF0D1",
    baseBg: "#FFE3AF",
    bottomBg: "#FCD48B",
    bounceTint: "217, 119, 6",
  },
  {
    id: "tokens",
    label: "Tokens",
    topBg: "#FFD4F9",
    baseBg: "#FFB4F4",
    bottomBg: "#FC97EE",
    bounceTint: "192, 38, 211",
  },
  {
    id: "preview",
    label: "Preview",
    topBg: "#D9FCE5",
    baseBg: "#BBF7D0",
    bottomBg: "#9AF0B9",
    bounceTint: "22, 163, 74",
  },
  {
    id: "terminal",
    label: "Terminal",
    topBg: "#27272C",
    baseBg: "#18181B",
    bottomBg: "#101013",
    bounceTint: "15, 23, 42",
    darkTile: true,
  },
];

const UTILITY_TILE: DockTileSpec = {
  id: "archive",
  label: "Archive",
  topBg: "#F3F2F1",
  baseBg: "#E7E5E4",
  bottomBg: "#D8D5D2",
  bounceTint: "87, 83, 78",
};

const BASE_SIZE = 46;

interface DockItemProps {
  tile: DockTileSpec;
  mouseX: MotionValue<number>;
  magScale: number;
  springConfig: { mass: number; stiffness: number; damping: number };
  isActive: boolean;
  isObsidian: boolean;
  onSelect: (id: string) => void;
  registerItemEl: (id: string, el: HTMLButtonElement | null) => void;
  getCachedCenterX: (id: string) => number | null;
}

function DockItem({
  tile,
  mouseX,
  magScale,
  springConfig,
  isActive,
  isObsidian,
  onSelect,
  registerItemEl,
  getCachedCenterX,
}: DockItemProps) {
  const itemRef = useRef<HTMLButtonElement | null>(null);
  const [hovered, setHovered] = useState(false);

  const proximity = useTransform(mouseX, (val) => {
    if (!Number.isFinite(val)) return 0;
    const center = getCachedCenterX(tile.id);
    if (center === null) return 0;
    const dist = val - center;
    if (Math.abs(dist) > 150) return 0;
    const sigma = 56;
    return Math.exp(-(dist * dist) / (2 * sigma * sigma));
  });

  const elevation = useSpring(proximity, springConfig);
  const size = useTransform(
    elevation,
    (e) => BASE_SIZE + e * (BASE_SIZE * magScale - BASE_SIZE),
  );
  const liftY = useTransform(elevation, (e) => -12 * e);

  // GPU-composited elevation opacity & scale for the dedicated shadow layer
  const elevatedShadowOpacity = useTransform(elevation, [0, 1], [0, 1]);
  const elevatedShadowScale = useTransform(elevation, [0, 1], [0.92, 1.04]);

  const topHighlight = tile.darkTile
    ? "inset 0 1px 0.75px rgba(255, 255, 255, 0.22)"
    : "inset 0 1px 0.75px rgba(255, 255, 255, 0.72)";
  const bottomLip = "inset 0 -2px 3px rgba(15, 23, 42, 0.10)";
  const restingContactShadow = `${topHighlight}, ${bottomLip}, 0 2px 4px -1px rgba(15, 23, 42, 0.12), 0 1px 2px rgba(15, 23, 42, 0.06)`;
  const elevatedDropShadow = `0 18px 28px -8px rgba(15, 23, 42, 0.24), 0 6px 12px -4px rgba(15, 23, 42, 0.12), 0 14px 24px -6px rgba(${tile.bounceTint}, ${tile.darkTile ? "0.18" : "0.22"})`;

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
    ? "rgba(255, 255, 255, 0.96)"
    : "rgba(15, 23, 42, 0.92)";

  return (
    <div className="relative flex flex-col items-center">
      {/* Floating glass tooltip above magnified icon */}
      <AnimatePresence>
        {hovered && (
          <motion.div
            key={`tip-${tile.id}`}
            aria-hidden="true"
            style={{ y: liftY }}
            className="pointer-events-none absolute -top-11 left-1/2 z-30 -translate-x-1/2"
          >
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.92 }}
              transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
              className={`relative whitespace-nowrap rounded-full border px-2.5 py-1 text-[11.5px] font-medium tracking-[-0.01em] backdrop-blur-md ${
                isObsidian
                  ? "border-white/20 bg-[#181820]/96 text-white shadow-[0_10px_24px_-6px_rgba(0,0,0,0.55)]"
                  : "border-black/[0.14] bg-white/98 text-neutral-900 shadow-[0_10px_24px_-6px_rgba(15,23,42,0.2)]"
              }`}
            >
              <span>{tile.label}</span>
              <span
                className={`absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 border-b border-r ${
                  isObsidian
                    ? "border-white/20 bg-[#181820]/96"
                    : "border-black/[0.14] bg-white/98"
                }`}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Magnifying squircle tile */}
      <motion.button
        ref={(el) => {
          itemRef.current = el;
          registerItemEl(tile.id, el);
        }}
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
          willChange: "transform, width, height",
        }}
        className="relative flex shrink-0 cursor-pointer items-center justify-center rounded-[14px] outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50"
      >
        {/* GPU-composited elevated shadow layer (opacity + scale only, zero paint thrash) */}
        <motion.span
          aria-hidden="true"
          style={{
            y: bounceY,
            opacity: elevatedShadowOpacity,
            scale: elevatedShadowScale,
            boxShadow: elevatedDropShadow,
            willChange: "transform, opacity",
          }}
          className="pointer-events-none absolute inset-0 rounded-[14px]"
        />

        {/* Tile face with static contact shadow & micro-bevels */}
        <motion.span
          style={{
            y: bounceY,
            background: `linear-gradient(180deg, ${tile.topBg} 0%, ${tile.baseBg} 52%, ${tile.bottomBg} 100%)`,
            boxShadow: restingContactShadow,
            border: tile.darkTile
              ? "1px solid rgba(255, 255, 255, 0.14)"
              : "1px solid rgba(15, 23, 42, 0.08)",
            willChange: "transform",
          }}
          className="relative z-10 flex h-full w-full items-center justify-center rounded-[14px]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/icons/05-magnetic-dock/${tile.id}.svg`}
            alt=""
            draggable={false}
            className="pointer-events-none h-[48%] w-[48%] select-none"
          />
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
  const barRef = useRef<HTMLDivElement | null>(null);
  const itemElsRef = useRef<Record<string, HTMLButtonElement | null>>({});
  const cachedCentersRef = useRef<Record<string, number>>({});

  const refreshItemCenters = useCallback(() => {
    const next: Record<string, number> = {};
    for (const [id, el] of Object.entries(itemElsRef.current)) {
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      next[id] = rect.left + rect.width / 2;
    }
    cachedCentersRef.current = next;
  }, []);

  useEffect(() => {
    refreshItemCenters();
    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            if (!Number.isFinite(mouseX.get())) {
              refreshItemCenters();
            }
          })
        : null;
    if (observer && barRef.current) {
      observer.observe(barRef.current);
    }
    window.addEventListener("resize", refreshItemCenters);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", refreshItemCenters);
    };
  }, [mouseX, refreshItemCenters]);

  const registerItemEl = useCallback(
    (id: string, el: HTMLButtonElement | null) => {
      itemElsRef.current[id] = el;
    },
    [],
  );

  const getCachedCenterX = useCallback(
    (id: string) => cachedCentersRef.current[id] ?? null,
    [],
  );

  const magScale = DOCK_MAGNIFICATIONS[magnification].scale;
  const springConfig = DOCK_SPRINGS[spring].config;
  const isObsidian = surface === "obsidian";

  const trayStyle = isObsidian
    ? {
        background:
          "linear-gradient(180deg, rgba(28, 28, 34, 0.94) 0%, rgba(18, 18, 22, 0.96) 100%)",
        border: "1px solid rgba(255, 255, 255, 0.18)",
        boxShadow:
          "inset 0 1px 0 rgba(255, 255, 255, 0.18), inset 0 -1px 0 rgba(0, 0, 0, 0.35), 0 24px 52px -12px rgba(15, 23, 42, 0.38), 0 6px 16px -4px rgba(15, 23, 42, 0.22)",
        transform: "translateZ(0)",
      }
    : {
        background:
          "linear-gradient(180deg, rgba(255, 255, 255, 0.94) 0%, rgba(248, 250, 252, 0.90) 100%)",
        border: "1px solid rgba(15, 23, 42, 0.14)",
        boxShadow:
          "inset 0 1px 0 rgba(255, 255, 255, 0.98), inset 0 -1px 0 rgba(15, 23, 42, 0.06), 0 24px 52px -14px rgba(15, 23, 42, 0.2), 0 6px 16px -4px rgba(15, 23, 42, 0.09)",
        transform: "translateZ(0)",
      };

  const dividerColor = isObsidian
    ? "rgba(255, 255, 255, 0.22)"
    : "rgba(15, 23, 42, 0.18)";

  return (
    <div className="relative flex h-full w-full items-center justify-center select-none">
      <div
        className={`flex items-end justify-center pt-12 ${
          compact ? "origin-center scale-[0.72] sm:scale-[0.86]" : ""
        }`}
      >
        <div
          ref={barRef}
          data-exp-dock="bar"
          onPointerEnter={() => {
            if (!Number.isFinite(mouseX.get())) {
              refreshItemCenters();
            }
          }}
          onPointerMove={(e) => {
            if (e.pointerType === "touch") return;
            if (Object.keys(cachedCentersRef.current).length === 0) {
              refreshItemCenters();
            }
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
              registerItemEl={registerItemEl}
              getCachedCenterX={getCachedCenterX}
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
            registerItemEl={registerItemEl}
            getCachedCenterX={getCachedCenterX}
          />
        </div>
      </div>
    </div>
  );
}
