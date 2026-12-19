"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  useVelocity,
} from "motion/react";

export type FilmstripSurfaceId = "obsidian" | "porcelain";
export type FilmstripFeelId = "weighted" | "snappy";

export interface FilmstripFeelPreset {
  label: string;
  meta: string;
  config: { stiffness: number; damping: number; mass: number };
}

export const FILMSTRIP_SPRINGS: Record<FilmstripFeelId, FilmstripFeelPreset> = {
  weighted: {
    label: "Weighted",
    meta: "220 / 28",
    config: { stiffness: 220, damping: 28, mass: 0.9 },
  },
  snappy: {
    label: "Snappy",
    meta: "420 / 34",
    config: { stiffness: 420, damping: 34, mass: 0.75 },
  },
};

export interface CollectionEntry {
  id: string;
  num: string;
  title: string;
  tag: string;
  count: string;
  description: string;
  image: string;
  fallbackGradient: string;
}

const COLLECTIONS: CollectionEntry[] = [
  {
    id: "heavyweight-outerwear",
    num: "01",
    title: "Heavyweight Outerwear",
    tag: "AW26",
    count: "24 pcs",
    description: "480 GSM fleece & weatherproof shells",
    image: "/images/08-index/01.jpg",
    fallbackGradient:
      "linear-gradient(145deg, #2B2428 0%, #4E3B42 52%, #19181D 100%)",
  },
  {
    id: "sculptural-lighting",
    num: "02",
    title: "Sculptural Lighting",
    tag: "OBJECTS",
    count: "11 pcs",
    description: "Brushed aluminum & diffused warm glass",
    image: "/images/08-index/02.jpg",
    fallbackGradient:
      "linear-gradient(145deg, #1E242E 0%, #3E4D5E 52%, #13161B 100%)",
  },
  {
    id: "editorial-knitwear",
    num: "03",
    title: "Editorial Knitwear",
    tag: "AW26",
    count: "16 pcs",
    description: "Computerized jacquard & brushed mohair",
    image: "/images/08-index/03.jpg",
    fallbackGradient:
      "linear-gradient(145deg, #2D2620 0%, #5B4837 52%, #181512 100%)",
  },
  {
    id: "monolith-seating",
    num: "04",
    title: "Monolith Seating",
    tag: "FURNITURE",
    count: "08 pcs",
    description: "Low-slung lounge forms & blackened oak",
    image: "/images/08-index/04.jpg",
    fallbackGradient:
      "linear-gradient(145deg, #1E212B 0%, #353B54 52%, #11131A 100%)",
  },
  {
    id: "architectural-ceramics",
    num: "05",
    title: "Architectural Ceramics",
    tag: "OBJECTS",
    count: "19 pcs",
    description: "Raw stoneware vessels & matte glazes",
    image: "/images/08-index/05.jpg",
    fallbackGradient:
      "linear-gradient(145deg, #2B2724 0%, #584D45 52%, #171514 100%)",
  },
  {
    id: "technical-headwear",
    num: "06",
    title: "Technical Headwear",
    tag: "CAPSULE",
    count: "14 pcs",
    description: "Structured six-panels & matte nylon",
    image: "/images/08-index/06.jpg",
    fallbackGradient:
      "linear-gradient(145deg, #1C2327 0%, #2F414B 52%, #121518 100%)",
  },
  {
    id: "acoustic-hardware",
    num: "07",
    title: "Acoustic Hardware",
    tag: "LIMITED",
    count: "06 pcs",
    description: "Anodized audio totems & tactile dials",
    image: "/images/08-index/07.jpg",
    fallbackGradient:
      "linear-gradient(145deg, #27231C 0%, #594A2F 52%, #161411 100%)",
  },
  {
    id: "printed-monographs",
    num: "08",
    title: "Printed Monographs",
    tag: "ARCHIVE",
    count: "12 pcs",
    description: "Thread-sewn lookbooks & studio editions",
    image: "/images/08-index/08.jpg",
    fallbackGradient:
      "linear-gradient(145deg, #252229 0%, #4A4259 52%, #151418 100%)",
  },
];

const VIEWPORT_HEIGHT = 430;
const FRAME_HEIGHT = 356;
const FRAME_GAP = 16;
const FRAME_STRIDE = FRAME_HEIGHT + FRAME_GAP;
const CENTER_OFFSET = (VIEWPORT_HEIGHT - FRAME_HEIGHT) / 2; // 37px -> ~21px top/bottom frame peek
const RAIL_HEIGHT = 244;
const RAIL_THUMB_HEIGHT = 18;

function CollectionPhoto({
  item,
  className = "",
}: {
  item: CollectionEntry;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`relative overflow-hidden ${className}`}
      style={{ background: item.fallbackGradient }}
    >
      {!failed && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={item.image}
          alt={item.title}
          draggable={false}
          onError={() => setFailed(true)}
          className="h-full w-full select-none object-cover"
        />
      )}
    </div>
  );
}

export interface KineticCollectionIndexProps {
  surface?: FilmstripSurfaceId;
  feel?: FilmstripFeelId;
  compact?: boolean;
  respectQueryTheme?: boolean;
}

export function KineticCollectionIndex({
  surface = "obsidian",
  feel = "weighted",
  compact = false,
  respectQueryTheme = false,
}: KineticCollectionIndexProps) {
  const items = useMemo(
    () => (compact ? COLLECTIONS.slice(0, 6) : COLLECTIONS),
    [compact],
  );
  const maxReelY = CENTER_OFFSET;
  const minReelY = CENTER_OFFSET - (items.length - 1) * FRAME_STRIDE;

  const [activeIndex, setActiveIndex] = useState(0);
  const [lockedIndex, setLockedIndex] = useState<number | null>(null);
  const [querySurface, setQuerySurface] = useState<FilmstripSurfaceId | null>(
    null,
  );
  const [exploreToast, setExploreToast] = useState<string | null>(null);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const wheelAccumRef = useRef(0);
  const wheelResetTimerRef = useRef<number | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startY: number;
    startTargetY: number;
    moved: boolean;
  } | null>(null);
  const suppressNextFrameClickRef = useRef(false);

  const effectiveSurface = querySurface ?? surface;
  const isPorcelain = effectiveSurface === "porcelain";
  const springConfig = FILMSTRIP_SPRINGS[feel].config;

  // Continuous 35mm filmstrip reel physics
  const targetY = useMotionValue(CENTER_OFFSET);
  const reelY = useSpring(targetY, springConfig);
  const reelVelocity = useVelocity(reelY);

  // Subtle physical velocity stretch & counter-pinch during high-speed whips
  const rawScaleY = useTransform(
    reelVelocity,
    [-2400, 0, 2400],
    [1.055, 1, 1.055],
  );
  const rawScaleX = useTransform(
    reelVelocity,
    [-2400, 0, 2400],
    [0.97, 1, 0.97],
  );
  const stretchScaleY = useSpring(rawScaleY, {
    stiffness: 340,
    damping: 26,
    mass: 0.5,
  });
  const stretchScaleX = useSpring(rawScaleX, {
    stiffness: 340,
    damping: 26,
    mass: 0.5,
  });

  // Side film-track progress indicator synced 1:1 with reelY
  const railThumbY = useTransform(
    reelY,
    [maxReelY, minReelY],
    [0, RAIL_HEIGHT - RAIL_THUMB_HEIGHT],
  );

  // Static-safe ?theme=light|dark and ?surface=obsidian|porcelain|alabaster on /embed/
  useEffect(() => {
    if (!respectQueryTheme || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const themeParam = params.get("theme");
    const surfaceParam = params.get("surface");
    const resolved =
      themeParam === "light" ||
      surfaceParam === "porcelain" ||
      surfaceParam === "alabaster"
        ? "porcelain"
        : themeParam === "dark" || surfaceParam === "obsidian"
          ? "obsidian"
          : null;
    if (resolved) {
      const raf = window.requestAnimationFrame(() => setQuerySurface(resolved));
      return () => window.cancelAnimationFrame(raf);
    }
  }, [respectQueryTheme]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (wheelResetTimerRef.current)
        window.clearTimeout(wheelResetTimerRef.current);
    };
  }, []);

  const selectIndex = useCallback(
    (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(items.length - 1, nextIdx));
      setActiveIndex(clamped);
      targetY.set(CENTER_OFFSET - clamped * FRAME_STRIDE);
    },
    [items.length, targetY],
  );

  // Sync reel position if item list / active index changes
  useEffect(() => {
    const clamped = Math.max(0, Math.min(items.length - 1, activeIndex));
    targetY.set(CENTER_OFFSET - clamped * FRAME_STRIDE);
  }, [activeIndex, items.length, targetY]);

  // Outside click & document Escape unlock when lookbook card is locked
  useEffect(() => {
    if (lockedIndex === null) return;
    const handleOutside = (e: PointerEvent) => {
      const target = e.target as Node;
      if (rootRef.current && !rootRef.current.contains(target)) {
        setLockedIndex(null);
      }
    };
    const handleDocKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setLockedIndex(null);
      }
    };
    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("keydown", handleDocKey);
    return () => {
      document.removeEventListener("pointerdown", handleOutside);
      document.removeEventListener("keydown", handleDocKey);
    };
  }, [lockedIndex]);

  // Mouse wheel / trackpad scrubbing directly over the filmstrip viewport
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || compact) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (lockedIndex !== null) return;

      wheelAccumRef.current += e.deltaY;
      if (wheelResetTimerRef.current)
        window.clearTimeout(wheelResetTimerRef.current);
      wheelResetTimerRef.current = window.setTimeout(() => {
        wheelAccumRef.current = 0;
      }, 90);

      const threshold = 42;
      if (Math.abs(wheelAccumRef.current) >= threshold) {
        const step = wheelAccumRef.current > 0 ? 1 : -1;
        wheelAccumRef.current = 0;
        setActiveIndex((prev) => {
          const next = Math.max(0, Math.min(items.length - 1, prev + step));
          targetY.set(CENTER_OFFSET - next * FRAME_STRIDE);
          return next;
        });
      }
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [compact, lockedIndex, items.length, targetY]);

  // Direct vertical pointer drag scrubbing on the filmstrip viewport
  const handleViewportPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (compact || lockedIndex !== null) return;
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startY: e.clientY,
      startTargetY: targetY.get(),
      moved: false,
    };
  };

  const handleViewportPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const deltaY = e.clientY - drag.startY;
    if (Math.abs(deltaY) > 6) drag.moved = true;

    const unclamped = drag.startTargetY + deltaY;
    let nextY = unclamped;
    if (unclamped > maxReelY) {
      nextY = maxReelY + (unclamped - maxReelY) * 0.25;
    } else if (unclamped < minReelY) {
      nextY = minReelY + (unclamped - minReelY) * 0.25;
    }
    targetY.set(nextY);

    const previewIdx = Math.max(
      0,
      Math.min(
        items.length - 1,
        Math.round((CENTER_OFFSET - nextY) / FRAME_STRIDE),
      ),
    );
    if (previewIdx !== activeIndex) {
      setActiveIndex(previewIdx);
    }
  };

  const finishViewportDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragStateRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (drag.moved) {
      suppressNextFrameClickRef.current = true;
      window.setTimeout(() => {
        suppressNextFrameClickRef.current = false;
      }, 60);
      const currentY = targetY.get();
      const vel = reelVelocity.get();
      const projectedY = currentY + vel * 0.06;
      const snappedIdx = Math.max(
        0,
        Math.min(
          items.length - 1,
          Math.round((CENTER_OFFSET - projectedY) / FRAME_STRIDE),
        ),
      );
      selectIndex(snappedIdx);
    }
  };

  const handleRowHover = (idx: number) => {
    if (lockedIndex !== null) return;
    selectIndex(idx);
  };

  const handleRowClick = (idx: number) => {
    if (compact) {
      selectIndex(idx);
      return;
    }
    if (lockedIndex === idx) {
      setLockedIndex(null);
    } else {
      selectIndex(idx);
      setLockedIndex(idx);
    }
  };

  const handleFrameClick = (idx: number) => {
    if (suppressNextFrameClickRef.current) return;
    if (compact) {
      selectIndex(idx);
      return;
    }
    if (idx !== activeIndex) {
      selectIndex(idx);
      return;
    }
    setLockedIndex((prev) => (prev === idx ? null : idx));
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      if (lockedIndex !== null) {
        e.preventDefault();
        setLockedIndex(null);
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (lockedIndex !== null) setLockedIndex(null);
      selectIndex(activeIndex + 1);
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (lockedIndex !== null) setLockedIndex(null);
      selectIndex(activeIndex - 1);
      return;
    }
    if (e.key === "Enter" && !compact) {
      e.preventDefault();
      setLockedIndex((prev) => (prev === activeIndex ? null : activeIndex));
    }
  };

  const handleExploreCollection = () => {
    const item = items[lockedIndex ?? activeIndex];
    setExploreToast(`Opening ${item.title}...`);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(
      () => setExploreToast(null),
      1900,
    );
  };

  const activeItem = items[lockedIndex ?? activeIndex];
  const barLayoutId = compact
    ? "filmstrip-active-bar-preview"
    : "filmstrip-active-bar";

  const stageBg = isPorcelain ? "#F5F6F8" : "#0D0E12";
  const activeText = isPorcelain ? "#111114" : "#FAFAFA";
  const inactiveText = isPorcelain
    ? "rgba(17, 17, 20, 0.56)"
    : "rgba(255, 255, 255, 0.56)";
  const mutedText = isPorcelain
    ? "rgba(17, 17, 20, 0.74)"
    : "rgba(255, 255, 255, 0.74)";

  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden transition-colors duration-300 select-none"
      style={{ backgroundColor: stageBg }}
    >
      {/* Subtle overhead radial studio glow in Obsidian mode */}
      {!isPorcelain && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at 50% 14%, rgba(255, 255, 255, 0.035) 0%, transparent 58%)",
          }}
        />
      )}

      {/* Two-Zone Editorial Split Container */}
      <div
        ref={rootRef}
        data-exp-reel="root"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        className={`relative z-10 grid items-center outline-none ${
          compact
            ? "w-[820px] shrink-0 origin-center scale-[0.41] grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] gap-10 px-6 sm:scale-[0.5]"
            : "w-full max-w-[960px] grid-cols-1 gap-10 px-6 md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] md:gap-14"
        }`}
      >
        {/* LEFT ZONE — Oversized Editorial Index */}
        <div className="flex flex-col">
          {/* Stacked Category Typography */}
          <div className="flex flex-col">
            {items.map((item, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-exp-reel-row={item.id}
                  aria-current={isActive ? "true" : undefined}
                  onPointerEnter={(e) => {
                    if (e.pointerType === "touch") return;
                    handleRowHover(idx);
                  }}
                  onClick={() => handleRowClick(idx)}
                  className="group relative flex w-full cursor-pointer items-center justify-between gap-3 py-2.5 text-left outline-none"
                >
                  {/* Crisp 2px x 20px vertical accent hairline */}
                  {isActive && (
                    <motion.span
                      layoutId={barLayoutId}
                      transition={{
                        type: "spring",
                        stiffness: 460,
                        damping: 34,
                      }}
                      aria-hidden="true"
                      className="absolute left-0 top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-full"
                      style={{ backgroundColor: activeText }}
                    />
                  )}

                  {/* Index + Title (+12px indent on active) */}
                  <motion.div
                    className="flex min-w-0 items-baseline gap-3.5"
                    animate={{ x: isActive ? 12 : 0 }}
                    transition={{
                      type: "spring",
                      stiffness: 420,
                      damping: 30,
                    }}
                  >
                    <span
                      className="shrink-0 font-mono text-[11.5px] font-medium tabular-nums transition-colors duration-200"
                      style={{ color: isActive ? activeText : inactiveText }}
                    >
                      {item.num}
                    </span>
                    <span
                      className={`truncate font-medium tracking-[-0.025em] leading-[1.2] transition-colors duration-200 ${
                        compact ? "text-[22px]" : "text-[22px] md:text-[26px]"
                      }`}
                      style={{ color: isActive ? activeText : inactiveText }}
                    >
                      {item.title}
                    </span>
                  </motion.div>

                  {/* Right Inline Tag Pill + Arrow (revealed on active row) */}
                  <AnimatePresence initial={false}>
                    {isActive && (
                      <motion.div
                        key={`meta-${item.id}`}
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -4 }}
                        transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                        className="flex shrink-0 items-center gap-3 pl-2"
                      >
                        <span
                          data-exp-reel-tag={item.tag}
                          className={`shrink-0 rounded-full px-2.5 py-1 font-mono text-[10.5px] font-medium leading-none tracking-[0.04em] uppercase ${
                            isPorcelain
                              ? "bg-black/[0.08] text-neutral-800"
                              : "bg-white/[0.14] text-white"
                          }`}
                        >
                          {item.tag}
                        </span>
                        <span
                          aria-hidden="true"
                          className="text-[13px] font-medium"
                          style={{ color: activeText }}
                        >
                          ↗
                        </span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </button>
              );
            })}
          </div>

          {/* Bottom Editorial Spec Strip */}
          <div
            className="mt-6 border-t pt-5"
            style={{
              borderColor: isPorcelain
                ? "rgba(15, 23, 42, 0.08)"
                : "rgba(255, 255, 255, 0.09)",
            }}
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={activeItem.id}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="flex items-center justify-between gap-4"
              >
                <p
                  className="truncate text-[13px] font-medium tracking-[-0.01em]"
                  style={{ color: mutedText }}
                >
                  {activeItem.description}
                </p>
                <span
                  className="shrink-0 font-mono text-[12px] font-medium tabular-nums"
                  style={{ color: activeText }}
                >
                  {activeItem.count}
                </span>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* RIGHT ZONE — Frameless Continuous Vertical Filmstrip + Progress Rail */}
        <div className="mx-auto flex w-full max-w-[392px] items-center gap-3.5">
          {/* Unboxed Aperture Container (holds masked strip + unmasked Lookbook Drawer) */}
          <div
            className="relative flex-1"
            style={{ height: VIEWPORT_HEIGHT }}
          >
            {/* Frameless Transparent Viewport with Vertical Fade Mask */}
            <div
              ref={viewportRef}
              data-exp-reel-viewport
              onPointerDown={handleViewportPointerDown}
              onPointerMove={handleViewportPointerMove}
              onPointerUp={finishViewportDrag}
              onPointerCancel={finishViewportDrag}
              style={{
                height: VIEWPORT_HEIGHT,
                maskImage:
                  "linear-gradient(to bottom, transparent 0%, black 14%, black 86%, transparent 100%)",
                WebkitMaskImage:
                  "linear-gradient(to bottom, transparent 0%, black 14%, black 86%, transparent 100%)",
              }}
              className={`relative w-full overflow-hidden touch-none ${
                compact
                  ? "pointer-events-none"
                  : "cursor-grab active:cursor-grabbing"
              }`}
            >
              {/* Continuous Vertical Reel (All frames stacked physically) */}
              <motion.div
                data-exp-reel-strip
                style={{ y: reelY, gap: FRAME_GAP }}
                className="flex w-full flex-col px-5"
              >
                {items.map((item, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <motion.div
                      key={item.id}
                      style={{
                        height: FRAME_HEIGHT,
                        scaleY: stretchScaleY,
                        scaleX: stretchScaleX,
                      }}
                      className="w-full shrink-0"
                    >
                      <motion.button
                        type="button"
                        onClick={() => handleFrameClick(idx)}
                        animate={{
                          scale: isActive ? 1 : 0.94,
                          opacity: isActive ? 1 : 0.52,
                        }}
                        transition={{
                          type: "spring",
                          stiffness: 360,
                          damping: 30,
                        }}
                        className="relative h-full w-full cursor-pointer overflow-hidden rounded-[18px] outline-none"
                        style={{
                          boxShadow: isPorcelain
                            ? isActive
                              ? "0 20px 44px -14px rgba(15, 23, 42, 0.22), 0 4px 12px -4px rgba(15, 23, 42, 0.08)"
                              : "0 10px 24px -12px rgba(15, 23, 42, 0.14)"
                            : isActive
                              ? "0 24px 52px -14px rgba(0, 0, 0, 0.72), 0 6px 16px -4px rgba(0, 0, 0, 0.4)"
                              : "0 14px 30px -12px rgba(0, 0, 0, 0.5)",
                        }}
                      >
                        <CollectionPhoto item={item} className="h-full w-full" />
                      </motion.button>
                    </motion.div>
                  );
                })}
              </motion.div>
            </div>

            {/* Lookbook Inspection Overlay Drawer (sibling above alpha mask so edges stay crisp) */}
            <AnimatePresence>
              {lockedIndex !== null && !compact && (
                <motion.div
                  key={`lookbook-${activeItem.id}`}
                  initial={{ opacity: 0, y: 18, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{
                    opacity: 0,
                    y: 12,
                    scale: 0.98,
                    transition: { duration: 0.16, ease: [0.22, 1, 0.36, 1] },
                  }}
                  transition={{
                    type: "spring",
                    stiffness: 380,
                    damping: 30,
                  }}
                  onPointerDown={(e) => e.stopPropagation()}
                  className={`absolute inset-x-3 bottom-4 z-30 rounded-[18px] border p-5 backdrop-blur-xl ${
                    isPorcelain
                      ? "border-black/[0.08] bg-white/94 text-[#111114] shadow-[0_20px_48px_-12px_rgba(15,23,42,0.22)]"
                      : "border-white/14 bg-[#11131A]/92 text-white shadow-[0_24px_54px_-12px_rgba(0,0,0,0.8)]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 font-mono text-[10.5px] font-medium uppercase leading-none tracking-[0.04em] ${
                            isPorcelain
                              ? "bg-black/[0.06] text-neutral-700"
                              : "bg-white/[0.12] text-white/85"
                          }`}
                        >
                          {activeItem.tag}
                        </span>
                        <span
                          className={`font-mono text-[11px] tabular-nums ${
                            isPorcelain ? "text-neutral-600" : "text-white/75"
                          }`}
                        >
                          {activeItem.count}
                        </span>
                      </div>
                      <h3 className="mt-2 truncate text-[16px] font-medium tracking-[-0.02em]">
                        {activeItem.title}
                      </h3>
                      <p
                        className={`mt-1 text-[12.5px] leading-snug ${
                          isPorcelain ? "text-neutral-700" : "text-white/80"
                        }`}
                      >
                        {activeItem.description}
                      </p>
                    </div>

                    <button
                      type="button"
                      aria-label="Unlock lookbook"
                      onClick={(e) => {
                        e.stopPropagation();
                        setLockedIndex(null);
                      }}
                      className={`flex shrink-0 cursor-pointer items-center justify-center rounded-full p-2 text-[14px] leading-none transition-colors ${
                        isPorcelain
                          ? "bg-black/[0.05] text-neutral-600 hover:bg-black/[0.1] hover:text-neutral-900"
                          : "bg-white/[0.09] text-white/70 hover:bg-white/[0.18] hover:text-white"
                      }`}
                    >
                      ×
                    </button>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      data-exp-reel-explore
                      onClick={handleExploreCollection}
                      className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2.5 text-[12px] font-medium leading-none tracking-[-0.01em] transition-colors ${
                        isPorcelain
                          ? "bg-[#111114] text-white hover:bg-neutral-800"
                          : "bg-white text-[#111114] hover:bg-neutral-200"
                      }`}
                    >
                      <span>Explore Collection</span>
                      <span aria-hidden="true">→</span>
                    </button>

                    <span
                      className={`whitespace-nowrap font-mono text-[10px] ${
                        isPorcelain ? "text-neutral-600" : "text-white/75"
                      }`}
                    >
                      ESC TO UNLOCK
                    </span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Side Film-Track Progress Rail */}
          <div
            aria-hidden="true"
            className="relative flex w-3 shrink-0 items-center justify-center"
            style={{ height: RAIL_HEIGHT }}
          >
            {/* Thin 2px vertical track */}
            <div
              className="h-full w-[2px] rounded-full"
              style={{
                backgroundColor: isPorcelain
                  ? "rgba(15, 23, 42, 0.20)"
                  : "rgba(255, 255, 255, 0.22)",
              }}
            />

            {/* 8 evenly spaced detent ticks */}
            {items.map((item, idx) => {
              const top =
                items.length > 1
                  ? (idx / (items.length - 1)) * (RAIL_HEIGHT - 6) + 3
                  : RAIL_HEIGHT / 2;
              return (
                <span
                  key={`tick-${item.id}`}
                  className="absolute left-1/2 h-[1px] w-2 -translate-x-1/2"
                  style={{
                    top,
                    backgroundColor: isPorcelain
                      ? "rgba(15, 23, 42, 0.34)"
                      : "rgba(255, 255, 255, 0.38)",
                  }}
                />
              );
            })}

            {/* Gliding active thumb synced 1:1 with reelY */}
            <motion.div
              style={{
                y: railThumbY,
                height: RAIL_THUMB_HEIGHT,
                backgroundColor: activeText,
              }}
              className="absolute top-0 left-1/2 w-[4px] -translate-x-1/2 rounded-full"
            />
          </div>
        </div>
      </div>

      {/* Inline confirmation toast when clicking Explore Collection */}
      <AnimatePresence>
        {exploreToast && (
          <motion.div
            key={exploreToast}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            transition={{ duration: 0.18 }}
            className={`pointer-events-none fixed bottom-14 left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[12px] font-medium backdrop-blur-md ${
              isPorcelain
                ? "border-black/[0.08] bg-white/92 text-neutral-800 shadow-[0_8px_20px_-6px_rgba(15,23,42,0.14)]"
                : "border-white/12 bg-[#1B1D26]/92 text-white/90 shadow-[0_10px_28px_-6px_rgba(0,0,0,0.6)]"
            }`}
          >
            {exploreToast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
