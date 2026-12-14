"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { AnimatePresence, motion, type Transition } from "motion/react";

export type IslandState = "idle" | "confirm" | "syncing" | "success" | "error";
export type IslandSurfaceId = "obsidian" | "porcelain";
export type IslandSpringId = "bouncy" | "crisp";

export const ISLAND_SPRINGS: Record<
  IslandSpringId,
  {
    label: string;
    meta: string;
    transition: Transition;
  }
> = {
  bouncy: {
    label: "Bouncy",
    meta: "420 / 26",
    transition: { type: "spring", stiffness: 420, damping: 26, mass: 0.9 },
  },
  crisp: {
    label: "Crisp",
    meta: "540 / 36",
    transition: { type: "spring", stiffness: 540, damping: 36, mass: 0.9 },
  },
};

const CONTENT_TRANSITION: Transition = {
  duration: 0.2,
  ease: [0.22, 1, 0.36, 1],
};

const CONTENT_VARIANTS = {
  initial: { opacity: 0, filter: "blur(4px)", scale: 0.96 },
  animate: { opacity: 1, filter: "blur(0px)", scale: 1 },
  exit: { opacity: 0, filter: "blur(4px)", scale: 0.96 },
};

const EQUALIZER_BARS = [
  { delay: 0, minH: 4, maxH: 13 },
  { delay: 0.14, minH: 6, maxH: 15 },
  { delay: 0.28, minH: 4, maxH: 12 },
  { delay: 0.1, minH: 5, maxH: 14 },
];

export interface FluidMorphingIslandProps {
  surface?: IslandSurfaceId;
  spring?: IslandSpringId;
  simulateError?: boolean;
  stateOverride?: { id: number; state: IslandState } | null;
  onStateChange?: (state: IslandState) => void;
  compact?: boolean;
}

export function FluidMorphingIsland({
  surface = "obsidian",
  spring = "bouncy",
  simulateError = false,
  stateOverride = null,
  onStateChange,
  compact = false,
}: FluidMorphingIslandProps) {
  const [state, setState] = useState<IslandState>("idle");
  const [progress, setProgress] = useState(0);
  const [haloId, setHaloId] = useState<number | null>(null);
  const [shakeKey, setShakeKey] = useState(0);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const forceSuccessRef = useRef(false);
  const simulateErrorRef = useRef(simulateError);
  const lastOverrideIdRef = useRef<number | null>(null);

  useEffect(() => {
    simulateErrorRef.current = simulateError;
  }, [simulateError]);

  const springTransition = ISLAND_SPRINGS[spring].transition;
  const isPorcelain = surface === "porcelain";

  const transitionTo = useCallback(
    (next: IslandState) => {
      if (next === "syncing") {
        setProgress(0);
      }
      if (next === "success") {
        setHaloId((prev) => (prev ?? 0) + 1);
      }
      if (next === "error") {
        setShakeKey((prev) => prev + 1);
      }
      setState(next);
      onStateChange?.(next);
    },
    [onStateChange],
  );

  // Allow Lab Controls "Jump to State" pills to drive transitions cleanly
  useEffect(() => {
    if (!stateOverride) return;
    if (lastOverrideIdRef.current === stateOverride.id) return;
    lastOverrideIdRef.current = stateOverride.id;
    const raf = window.requestAnimationFrame(() => {
      if (stateOverride.state === "syncing") {
        forceSuccessRef.current = false;
      }
      transitionTo(stateOverride.state);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [stateOverride, transitionTo]);

  // Live telemetry rAF progress while syncing (~1.7s)
  useEffect(() => {
    if (state !== "syncing") return;
    const duration = 1700;
    const start = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // Smooth ease-out curve for realistic deploy progress
      const eased = 1 - Math.pow(1 - t, 2.1);
      setProgress(Math.round(eased * 100));

      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        const shouldFail =
          simulateErrorRef.current && !forceSuccessRef.current;
        forceSuccessRef.current = false;
        transitionTo(shouldFail ? "error" : "success");
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [state, transitionTo]);

  // Auto-return from success to idle after 2.2s
  useEffect(() => {
    if (state !== "success") return;
    const timer = window.setTimeout(() => {
      transitionTo("idle");
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [state, transitionTo]);

  // Click outside when in confirm returns smoothly to idle
  useEffect(() => {
    if (state !== "confirm") return;
    const handleOutside = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        transitionTo("idle");
      }
    };
    document.addEventListener("pointerdown", handleOutside);
    return () => document.removeEventListener("pointerdown", handleOutside);
  }, [state, transitionTo]);

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape" && (state === "confirm" || state === "error")) {
      e.preventDefault();
      transitionTo("idle");
    }
  };

  const shellDimensions = (() => {
    switch (state) {
      case "confirm":
        return {
          width: compact ? 286 : 320,
          borderRadius: 24,
        };
      case "syncing":
        return {
          width: 244,
          borderRadius: 24,
        };
      case "success":
        return {
          width: 204,
          borderRadius: 24,
        };
      case "error":
        return {
          width: 262,
          borderRadius: 24,
        };
      case "idle":
      default:
        return {
          width: 204,
          borderRadius: 24,
        };
    }
  })();

  const shellStyle = isPorcelain
    ? {
        backgroundColor: "#FFFFFF",
        color: "#111114",
        border: "1px solid rgba(15, 23, 42, 0.08)",
        boxShadow:
          "inset 0 1px 0 rgba(255,255,255,0.9), 0 20px 44px -12px rgba(15, 23, 42, 0.14), 0 4px 12px -2px rgba(15, 23, 42, 0.06)",
      }
    : {
        backgroundColor: "#111114",
        color: "#FFFFFF",
        border: "1px solid rgba(255,255,255,0.08)",
        boxShadow:
          "inset 0 1px 0 rgba(255,255,255,0.14), 0 20px 44px -12px rgba(15, 23, 42, 0.28), 0 4px 12px -2px rgba(15, 23, 42, 0.14)",
      };

  const isInteractiveRoot = state === "idle" || state === "success";

  return (
    <div
      className="relative flex h-full w-full items-center justify-center select-none"
      onKeyDown={handleKeyDown}
    >
      <div
        ref={rootRef}
        className="relative flex items-center justify-center"
      >
        {/* Celebratory emerald outer halo ring on success */}
        <AnimatePresence>
          {state === "success" && haloId !== null && (
            <motion.span
              key={`halo-${haloId}`}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-[24px] border border-emerald-500/45"
              initial={{ scale: 1, opacity: 0.5 }}
              animate={{ scale: 1.35, opacity: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
            />
          )}
        </AnimatePresence>

        {/* Continuous Morphing Island Shell */}
        <motion.div
          layout
          key={`shell-shake-${shakeKey}`}
          data-exp-island="root"
          role={isInteractiveRoot ? "button" : undefined}
          tabIndex={isInteractiveRoot ? 0 : undefined}
          aria-label={
            state === "idle"
              ? "Deploy v2.4"
              : state === "success"
                ? "Deployment live on edge, return to idle"
                : undefined
          }
          onClick={() => {
            if (state === "idle") {
              forceSuccessRef.current = false;
              transitionTo("confirm");
            } else if (state === "success") {
              transitionTo("idle");
            }
          }}
          onKeyDown={(e) => {
            if (!isInteractiveRoot) return;
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              if (state === "idle") {
                forceSuccessRef.current = false;
                transitionTo("confirm");
              } else if (state === "success") {
                transitionTo("idle");
              }
            }
          }}
          className={`relative overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-sky-400/50 ${
            isInteractiveRoot ? "cursor-pointer" : "cursor-default"
          }`}
          style={shellStyle}
          animate={{
            width: shellDimensions.width,
            borderRadius: shellDimensions.borderRadius,
            x: state === "error" ? [0, -6, 6, -4, 4, 0] : 0,
          }}
          whileHover={state === "idle" ? { scale: 1.025 } : undefined}
          whileTap={state === "idle" ? { scale: 0.96 } : undefined}
          transition={{
            layout: springTransition,
            width: springTransition,
            borderRadius: springTransition,
            scale: { type: "spring", stiffness: 500, damping: 28 },
            x:
              state === "error"
                ? { duration: 0.36, ease: "easeInOut" }
                : { duration: 0.2 },
          }}
        >
          {/* Subtle state-tinted inner radial wash */}
          {state === "success" && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(circle at 25% 50%, rgba(34, 197, 94, 0.14), transparent 72%)",
              }}
            />
          )}
          {state === "error" && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "radial-gradient(circle at 25% 50%, rgba(244, 63, 94, 0.14), transparent 72%)",
              }}
            />
          )}

          <AnimatePresence mode="popLayout" initial={false}>
            {state === "idle" && (
              <motion.div
                key="state-idle"
                variants={CONTENT_VARIANTS}
                initial="initial"
                animate="animate"
                exit="exit"
                transition={CONTENT_TRANSITION}
                className="flex h-[48px] items-center justify-between gap-2.5 px-4"
              >
                <div className="flex items-center gap-2">
                  <span className="relative flex h-2 w-2 items-center justify-center">
                    <motion.span
                      className="absolute inline-flex h-full w-full rounded-full bg-[#38BDF8]"
                      animate={{ scale: [1, 1.9, 1], opacity: [0.75, 0, 0.75] }}
                      transition={{
                        duration: 2.2,
                        repeat: Infinity,
                        ease: "easeInOut",
                      }}
                    />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#38BDF8]" />
                  </span>
                  <svg
                    width={14}
                    height={14}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#38BDF8"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 16V4m0 0-4 4m4-4 4 4" />
                    <path d="M4 17v1a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1" />
                  </svg>
                  <span className="whitespace-nowrap text-[13.5px] font-medium tracking-[-0.015em]">
                    Deploy v2.4
                  </span>
                </div>

                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-medium ${
                    isPorcelain
                      ? "bg-black/[0.06] text-neutral-600"
                      : "bg-white/[0.08] text-white/75"
                  }`}
                >
                  main
                </span>
              </motion.div>
            )}

            {state === "confirm" && (
              <motion.div
                key="state-confirm"
                variants={CONTENT_VARIANTS}
                initial="initial"
                animate="animate"
                exit="exit"
                transition={CONTENT_TRANSITION}
                className="flex flex-col gap-3.5 p-4"
              >
                <div className="space-y-0.5 px-0.5">
                  <div className="text-[14px] font-medium tracking-[-0.015em]">
                    Ship to production?
                  </div>
                  <div
                    className={`text-[12px] ${
                      isPorcelain ? "text-neutral-500" : "text-white/55"
                    }`}
                  >
                    3 bundles · 4 edge regions
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-exp-island-cancel
                    onClick={(e) => {
                      e.stopPropagation();
                      transitionTo("idle");
                    }}
                    className={`cursor-pointer rounded-xl px-3 py-2 text-[12.5px] font-medium transition-colors ${
                      isPorcelain
                        ? "bg-black/[0.05] text-neutral-700 hover:bg-black/[0.08]"
                        : "bg-white/[0.08] text-white/80 hover:bg-white/[0.13]"
                    }`}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    data-exp-island-confirm
                    onClick={(e) => {
                      e.stopPropagation();
                      forceSuccessRef.current = false;
                      transitionTo("syncing");
                    }}
                    className={`cursor-pointer rounded-xl px-3 py-2 text-[12.5px] font-medium transition-transform active:scale-[0.97] ${
                      isPorcelain
                        ? "bg-[#111114] text-white hover:bg-neutral-800"
                        : "bg-white text-[#111114] hover:bg-neutral-100"
                    }`}
                  >
                    Confirm Deploy
                  </button>
                </div>
              </motion.div>
            )}

            {state === "syncing" && (
              <motion.div
                key="state-syncing"
                variants={CONTENT_VARIANTS}
                initial="initial"
                animate="animate"
                exit="exit"
                transition={CONTENT_TRANSITION}
                className="relative flex h-[48px] items-center justify-between gap-3 px-4"
              >
                <div className="flex items-center gap-2.5">
                  {/* Live 4-bar equalizer waveform */}
                  <div
                    className="flex h-4 items-center gap-[2.5px]"
                    aria-hidden="true"
                  >
                    {EQUALIZER_BARS.map((bar, i) => (
                      <motion.span
                        key={i}
                        className="w-[2.5px] rounded-full bg-[#38BDF8]"
                        animate={{
                          height: [bar.minH, bar.maxH, bar.minH],
                        }}
                        transition={{
                          duration: 0.72,
                          delay: bar.delay,
                          repeat: Infinity,
                          ease: "easeInOut",
                        }}
                      />
                    ))}
                  </div>
                  <span className="whitespace-nowrap text-[13.5px] font-medium tracking-[-0.015em]">
                    Deploying...
                  </span>
                </div>

                <span
                  className={`font-mono text-[12px] font-medium tabular-nums ${
                    isPorcelain ? "text-neutral-500" : "text-white/70"
                  }`}
                >
                  {progress}%
                </span>

                {/* Razor-thin 2px bottom progress hairline */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-sky-400/15"
                >
                  <div
                    className="h-full bg-[#38BDF8]"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </motion.div>
            )}

            {state === "success" && (
              <motion.div
                key="state-success"
                variants={CONTENT_VARIANTS}
                initial="initial"
                animate="animate"
                exit="exit"
                transition={CONTENT_TRANSITION}
                className="relative flex h-[48px] items-center justify-center gap-2.5 px-4"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#22C55E]">
                  <svg
                    width={12}
                    height={12}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth={3}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <motion.path
                      d="M5 13l4 4L19 7"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    />
                  </svg>
                </span>
                <span
                  className={`whitespace-nowrap text-[13.5px] font-medium tracking-[-0.015em] ${
                    isPorcelain ? "text-emerald-700" : "text-[#86EFAC]"
                  }`}
                >
                  Live on edge
                </span>
              </motion.div>
            )}

            {state === "error" && (
              <motion.div
                key="state-error"
                variants={CONTENT_VARIANTS}
                initial="initial"
                animate="animate"
                exit="exit"
                transition={CONTENT_TRANSITION}
                className="relative flex h-[48px] items-center justify-between gap-2.5 px-4"
              >
                <div className="flex items-center gap-2">
                  <svg
                    width={15}
                    height={15}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#F43F5E"
                    strokeWidth={2.2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 8v5" />
                    <path d="M12 16.5h.01" />
                  </svg>
                  <span
                    className={`whitespace-nowrap text-[13.5px] font-medium tracking-[-0.015em] ${
                      isPorcelain ? "text-rose-600" : "text-rose-300"
                    }`}
                  >
                    Build failed
                  </span>
                </div>

                <button
                  type="button"
                  data-exp-island-retry
                  onClick={(e) => {
                    e.stopPropagation();
                    forceSuccessRef.current = true;
                    transitionTo("syncing");
                  }}
                  className={`cursor-pointer rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                    isPorcelain
                      ? "bg-rose-50 text-rose-700 hover:bg-rose-100"
                      : "bg-white/[0.12] text-white hover:bg-white/[0.18]"
                  }`}
                >
                  Retry
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    </div>
  );
}
