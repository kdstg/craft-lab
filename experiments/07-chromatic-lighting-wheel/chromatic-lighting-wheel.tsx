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
  type MotionValue,
} from "motion/react";

export type WheelSurfaceId = "light" | "darkroom";
export type WheelDetentId = "machined" | "silky";

export const WHEEL_DETENTS: Record<
  WheelDetentId,
  {
    label: string;
    meta: string;
    spring: { stiffness: number; damping: number; mass: number };
  }
> = {
  machined: {
    label: "Machined",
    meta: "460 / 32",
    spring: { stiffness: 460, damping: 32, mass: 0.8 },
  },
  silky: {
    label: "Silky",
    meta: "240 / 24",
    spring: { stiffness: 240, damping: 24, mass: 0.85 },
  },
};

export interface LightingPreset {
  id: string;
  label: string;
  spec: string;
  mood: string;
  accent: string;
  darkAccent: string;
  lightWash: string;
  darkWash: string;
}

export const LIGHTING_PRESETS: readonly LightingPreset[] = [
  {
    id: "daylight",
    label: "Daylight",
    spec: "5600K",
    mood: "Crisp Studio",
    accent: "#2563EB",
    darkAccent: "#60A5FA",
    lightWash: "rgba(59, 130, 246, 0.14)",
    darkWash: "rgba(59, 130, 246, 0.24)",
  },
  {
    id: "golden-hour",
    label: "Golden Hour",
    spec: "3400K",
    mood: "Warm Sun",
    accent: "#D97706",
    darkAccent: "#FBBF24",
    lightWash: "rgba(245, 158, 11, 0.17)",
    darkWash: "rgba(245, 158, 11, 0.26)",
  },
  {
    id: "tungsten",
    label: "Tungsten",
    spec: "2700K",
    mood: "Amber Film",
    accent: "#EA580C",
    darkAccent: "#FB923C",
    lightWash: "rgba(234, 88, 12, 0.16)",
    darkWash: "rgba(234, 88, 12, 0.25)",
  },
  {
    id: "cobalt-night",
    label: "Cobalt Night",
    spec: "9000K",
    mood: "Deep Blue",
    accent: "#4338CA",
    darkAccent: "#818CF8",
    lightWash: "rgba(67, 56, 202, 0.15)",
    darkWash: "rgba(99, 102, 241, 0.28)",
  },
  {
    id: "ultraviolet",
    label: "Ultraviolet",
    spec: "405nm",
    mood: "Neon Haze",
    accent: "#9333EA",
    darkAccent: "#C084FC",
    lightWash: "rgba(147, 51, 234, 0.15)",
    darkWash: "rgba(168, 85, 247, 0.26)",
  },
  {
    id: "darkroom",
    label: "Darkroom",
    spec: "660nm",
    mood: "Crimson Safe",
    accent: "#DC2626",
    darkAccent: "#F87171",
    lightWash: "rgba(220, 38, 38, 0.15)",
    darkWash: "rgba(239, 68, 68, 0.26)",
  },
  {
    id: "emerald-gel",
    label: "Emerald Gel",
    spec: "530nm",
    mood: "Cinema Tint",
    accent: "#059669",
    darkAccent: "#34D399",
    lightWash: "rgba(16, 185, 129, 0.15)",
    darkWash: "rgba(16, 185, 129, 0.25)",
  },
];

const ROW_PITCH = 48;
const WHEEL_HEIGHT = 240;
const CENTER_TOP = (WHEEL_HEIGHT - ROW_PITCH) / 2; // 96px
const MIN_Y = -(LIGHTING_PRESETS.length - 1) * ROW_PITCH;
const MAX_Y = 0;

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function applyRubberBand(y: number) {
  if (y > MAX_Y) return MAX_Y + (y - MAX_Y) * 0.32;
  if (y < MIN_Y) return MIN_Y + (y - MIN_Y) * 0.32;
  return y;
}

interface WheelRowProps {
  preset: LightingPreset;
  index: number;
  wheelY: MotionValue<number>;
  isActive: boolean;
  isDark: boolean;
  labelRef: (el: HTMLSpanElement | null) => void;
  onSelect: () => void;
}

function WheelRow({
  preset,
  index,
  wheelY,
  isActive,
  isDark,
  labelRef,
  onSelect,
}: WheelRowProps) {
  const rowOffset = useTransform(wheelY, (y) => y + index * ROW_PITCH);
  const scale = useTransform(rowOffset, (off) => {
    const absNorm = Math.min(2.4, Math.abs(off) / ROW_PITCH);
    return 1.12 - absNorm * 0.14;
  });
  const opacity = useTransform(rowOffset, (off) => {
    const absNorm = Math.min(2.4, Math.abs(off) / ROW_PITCH);
    return Math.max(0.42, 1 - absNorm * 0.28);
  });
  const rotateX = useTransform(rowOffset, (off) => {
    const norm = off / ROW_PITCH;
    return clamp(norm * -14, -26, 26);
  });
  const filter = useTransform(rowOffset, (off) => {
    const absNorm = Math.min(2, Math.abs(off) / ROW_PITCH);
    return `blur(${(absNorm * 0.65).toFixed(2)}px)`;
  });

  const activeColor = isDark ? preset.darkAccent : preset.accent;
  const mutedColor = isDark ? "rgba(248, 250, 252, 0.82)" : "rgba(15, 23, 42, 0.80)";

  return (
    <motion.button
      type="button"
      data-exp-wheel-option={preset.id}
      aria-pressed={isActive}
      onClick={onSelect}
      style={{
        top: CENTER_TOP,
        height: ROW_PITCH,
        y: rowOffset,
        scale,
        opacity,
        rotateX,
        filter,
        transformPerspective: 650,
      }}
      className="absolute inset-x-0 flex cursor-pointer items-center justify-center outline-none"
    >
      <span
        ref={labelRef}
        className="whitespace-nowrap text-[22px] font-medium tracking-[-0.025em] transition-colors duration-200"
        style={{
          color: isActive ? activeColor : mutedColor,
        }}
      >
        {preset.label}
      </span>
    </motion.button>
  );
}

export interface ChromaticLightingWheelProps {
  surface?: WheelSurfaceId;
  detent?: WheelDetentId;
  compact?: boolean;
}

export function ChromaticLightingWheel({
  surface = "light",
  detent = "machined",
  compact = false,
}: ChromaticLightingWheelProps) {
  const initialIndex = 1; // Golden Hour centered with presets visible above & below
  const [activeIndex, setActiveIndex] = useState<number>(initialIndex);

  const springConfig = WHEEL_DETENTS[detent].spring;
  const rawY = useMotionValue(-initialIndex * ROW_PITCH);
  const wheelY = useSpring(rawY, springConfig);

  const bracketHalfGapRaw = useMotionValue(78);
  const bracketHalfGap = useSpring(bracketHalfGapRaw, {
    stiffness: 420,
    damping: 30,
    mass: 0.7,
  });
  const leftBracketX = useTransform(bracketHalfGap, (g) => -g);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const labelRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const scrollSnapTimerRef = useRef<number | null>(null);
  const dragRef = useRef({
    active: false,
    moved: false,
    startY: 0,
    startRawY: 0,
    lastY: 0,
    lastTime: 0,
    velocityY: 0,
  });

  const isDark = surface === "darkroom";
  const activePreset = LIGHTING_PRESETS[activeIndex];
  const activeAccent = isDark ? activePreset.darkAccent : activePreset.accent;
  const activeWash = isDark ? activePreset.darkWash : activePreset.lightWash;

  // Sync activeIndex cleanly as wheelY rolls across detents
  useEffect(() => {
    const unsubscribe = wheelY.on("change", (latest) => {
      const idx = clamp(
        Math.round(-latest / ROW_PITCH),
        0,
        LIGHTING_PRESETS.length - 1,
      );
      setActiveIndex((prev) => (prev === idx ? prev : idx));
    });
    return () => unsubscribe();
  }, [wheelY]);

  // Measure active label width so hugging brackets tighten/expand organically
  useEffect(() => {
    const el = labelRefs.current[activeIndex];
    if (!el) return;
    const visualHalf = (el.offsetWidth * 1.12) / 2 + 14;
    bracketHalfGapRaw.set(visualHalf);
  }, [activeIndex, bracketHalfGapRaw]);

  useEffect(() => {
    return () => {
      if (scrollSnapTimerRef.current) {
        window.clearTimeout(scrollSnapTimerRef.current);
      }
    };
  }, []);

  const snapToIndex = useCallback(
    (index: number) => {
      const clamped = clamp(index, 0, LIGHTING_PRESETS.length - 1);
      rawY.set(-clamped * ROW_PITCH);
    },
    [rawY],
  );

  // Non-passive wheel listener for smooth scrubbing without page scroll
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const next = applyRubberBand(rawY.get() - e.deltaY * 0.65);
      rawY.set(next);

      if (scrollSnapTimerRef.current) {
        window.clearTimeout(scrollSnapTimerRef.current);
      }
      scrollSnapTimerRef.current = window.setTimeout(() => {
        const nearest = clamp(
          Math.round(-rawY.get() / ROW_PITCH),
          0,
          LIGHTING_PRESETS.length - 1,
        );
        snapToIndex(nearest);
      }, 90);
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [rawY, snapToIndex]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const now = performance.now();
    dragRef.current = {
      active: true,
      moved: false,
      startY: e.clientY,
      startRawY: rawY.get(),
      lastY: e.clientY,
      lastTime: now,
      velocityY: 0,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active) return;

    const totalDy = e.clientY - d.startY;
    if (Math.abs(totalDy) > 4) {
      if (!d.moved) {
        d.moved = true;
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if synthetic event cannot capture
        }
      }
    }

    const now = performance.now();
    const dt = Math.max(1, now - d.lastTime);
    const instVel = (e.clientY - d.lastY) / dt;
    d.velocityY = d.velocityY * 0.55 + instVel * 0.45;
    d.lastY = e.clientY;
    d.lastTime = now;

    rawY.set(applyRubberBand(d.startRawY + totalDy));
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active) return;
    d.active = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }

    if (d.moved) {
      const velBoost = clamp(d.velocityY * 70, -ROW_PITCH * 2, ROW_PITCH * 2);
      const projected = rawY.get() + velBoost;
      const targetIndex = clamp(
        Math.round(-projected / ROW_PITCH),
        0,
        LIGHTING_PRESETS.length - 1,
      );
      snapToIndex(targetIndex);
    }
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowUp") {
      e.preventDefault();
      snapToIndex(activeIndex - 1);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      snapToIndex(activeIndex + 1);
    }
  };

  // Precompute ruler ticks (major tick every 48px + 3 minor ticks per 48px pitch)
  const rulerTicks = useMemo(() => {
    const ticks: { offset: number; major: boolean }[] = [];
    const totalSteps = (LIGHTING_PRESETS.length - 1) * 4;
    for (let step = 0; step <= totalSteps; step++) {
      ticks.push({
        offset: step * (ROW_PITCH / 4),
        major: step % 4 === 0,
      });
    }
    return ticks;
  }, []);

  return (
    <div
      data-exp-wheel="stage"
      className="relative flex h-full w-full items-center justify-center overflow-hidden transition-colors duration-300 select-none"
      style={{
        backgroundColor: isDark ? "#0D0E12" : "#F7F8FA",
      }}
    >
      {/* Full-Stage Ambient Studio Light Wash */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        animate={{
          background: `radial-gradient(circle at 50% 48%, ${activeWash} 0%, transparent 62%)`,
        }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      />

      {/* Wheel Assembly */}
      <div
        className={`relative z-10 flex flex-col items-center ${
          compact ? "origin-center scale-[0.74] sm:scale-[0.82]" : ""
        }`}
      >
        {/* Top Live Optical Telemetry Pill */}
        <div
          className={`mb-5 flex h-9 items-center gap-2.5 rounded-full border px-3.5 backdrop-blur-md transition-colors duration-300 ${
            isDark
              ? "border-white/10 bg-[#16181F]/85 text-white/90 shadow-[0_10px_28px_-8px_rgba(0,0,0,0.5)]"
              : "border-black/[0.07] bg-white/88 text-neutral-800 shadow-[0_10px_26px_-10px_rgba(15,23,42,0.12)]"
          }`}
        >
          <span
            className="h-2 w-2 rounded-full transition-colors duration-300"
            style={{
              backgroundColor: activeAccent,
              boxShadow: `0 0 10px ${activeAccent}`,
            }}
          />

          <div className="relative flex items-center gap-2.5 overflow-hidden">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activePreset.id}
                initial={{ opacity: 0, y: 5, filter: "blur(2px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: -5, filter: "blur(2px)" }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="flex items-center gap-2.5 whitespace-nowrap"
              >
                <span className="font-mono text-[12px] font-medium tabular-nums">
                  {activePreset.spec}
                </span>
                <span
                  className={`h-3 w-px ${
                    isDark ? "bg-white/15" : "bg-black/10"
                  }`}
                />
                <span
                  className={`text-[12.5px] font-medium tracking-[-0.01em] ${
                    isDark ? "text-white/75" : "text-neutral-600"
                  }`}
                >
                  {activePreset.mood}
                </span>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Center Wheel + Machined Side Optical Ruler */}
        <div className="relative flex items-center justify-center">
          {/* Precision Vertical Wheel Viewport */}
          <div
            ref={viewportRef}
            data-exp-wheel-track
            tabIndex={0}
            role="listbox"
            aria-label="Studio lighting preset wheel"
            onKeyDown={handleKeyDown}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative w-[220px] touch-none cursor-grab overflow-hidden outline-none active:cursor-grabbing"
            style={{
              height: WHEEL_HEIGHT,
              maskImage:
                "linear-gradient(to bottom, transparent 0%, black 26%, black 74%, transparent 100%)",
              WebkitMaskImage:
                "linear-gradient(to bottom, transparent 0%, black 26%, black 74%, transparent 100%)",
            }}
          >
            {LIGHTING_PRESETS.map((preset, idx) => (
              <WheelRow
                key={preset.id}
                preset={preset}
                index={idx}
                wheelY={wheelY}
                isActive={idx === activeIndex}
                isDark={isDark}
                labelRef={(el) => {
                  labelRefs.current[idx] = el;
                }}
                onSelect={() => {
                  if (!dragRef.current.moved) {
                    snapToIndex(idx);
                  }
                }}
              />
            ))}
          </div>

          {/* Dynamic Hugging Center Brackets (| ... |) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
          >
            <motion.span
              className="absolute -top-[11px] -left-[1px] block h-[22px] w-[2px] rounded-full transition-colors duration-200"
              style={{
                x: leftBracketX,
                backgroundColor: activeAccent,
              }}
            />
            <motion.span
              className="absolute -top-[11px] -left-[1px] block h-[22px] w-[2px] rounded-full transition-colors duration-200"
              style={{
                x: bracketHalfGap,
                backgroundColor: activeAccent,
              }}
            />
          </div>

          {/* Machined Side Optical Ruler (36px to the right of the wheel) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-full ml-6 flex items-center"
            style={{ height: WHEEL_HEIGHT }}
          >
            {/* Fixed center pointer dot/triangle */}
            <span
              className="mr-2 h-1.5 w-1.5 rounded-full transition-colors duration-200"
              style={{
                backgroundColor: activeAccent,
                boxShadow: `0 0 8px ${activeAccent}`,
              }}
            />

            <div
              className="relative w-4 overflow-hidden"
              style={{
                height: WHEEL_HEIGHT,
                maskImage:
                  "linear-gradient(to bottom, transparent 0%, black 22%, black 78%, transparent 100%)",
                WebkitMaskImage:
                  "linear-gradient(to bottom, transparent 0%, black 22%, black 78%, transparent 100%)",
              }}
            >
              <motion.div
                style={{ y: wheelY }}
                className="relative w-full"
              >
                {rulerTicks.map((tick, i) => (
                  <span
                    key={i}
                    className="absolute left-0 block h-px rounded-full"
                    style={{
                      top: WHEEL_HEIGHT / 2 + tick.offset,
                      width: tick.major ? 14 : 7,
                      backgroundColor: tick.major
                        ? isDark
                          ? "rgba(255, 255, 255, 0.62)"
                          : "rgba(15, 23, 42, 0.56)"
                        : isDark
                          ? "rgba(255, 255, 255, 0.30)"
                          : "rgba(15, 23, 42, 0.28)",
                    }}
                  />
                ))}
              </motion.div>
            </div>
          </div>
        </div>

        {/* Quiet Bottom Gesture Cue */}
        {!compact && (
          <div
            className={`mt-4 flex items-center gap-1.5 text-[11.5px] font-medium tracking-[-0.01em] ${
              isDark ? "text-white/70" : "text-neutral-600"
            }`}
          >
            <svg
              width={12}
              height={12}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="m7 15 5 5 5-5" />
              <path d="m7 9 5-5 5 5" />
            </svg>
            <span>Drag or scroll to tune light</span>
          </div>
        )}
      </div>
    </div>
  );
}
