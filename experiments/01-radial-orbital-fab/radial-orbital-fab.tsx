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
import { AnimatePresence, motion, type Transition } from "motion/react";

export type ArcPresetId = "90" | "180" | "360";
export type SpringPresetId = "bouncy" | "snappy" | "floaty";
export type TriggerMode = "click" | "hover";

export const ARC_PRESETS: Record<
  ArcPresetId,
  {
    label: string;
    angles: readonly [number, number, number];
    offset: { x: number; y: number };
  }
> = {
  "90": {
    label: "90° Corner",
    angles: [180, 135, 90],
    offset: { x: 24, y: 24 },
  },
  "180": {
    label: "180° Top Fan",
    angles: [165, 90, 15],
    offset: { x: 0, y: 28 },
  },
  "360": {
    label: "360° Orbit",
    angles: [210, 90, 330],
    offset: { x: 0, y: 0 },
  },
};

export const SPRING_PRESETS: Record<
  SpringPresetId,
  {
    label: string;
    meta: string;
    transition: Transition;
  }
> = {
  bouncy: {
    label: "Bouncy",
    meta: "420 / 22",
    transition: { type: "spring", stiffness: 420, damping: 22, mass: 0.85 },
  },
  snappy: {
    label: "Snappy",
    meta: "560 / 34",
    transition: { type: "spring", stiffness: 560, damping: 34, mass: 0.85 },
  },
  floaty: {
    label: "Floaty",
    meta: "260 / 18",
    transition: { type: "spring", stiffness: 260, damping: 18, mass: 0.85 },
  },
};

const SATELLITES = [
  {
    id: "cloud",
    label: "Cloud",
    ariaLabel: "Cloud Import",
    toast: "Cloud import ready",
    iconSrc: "/icons/01-radial-orbital-fab/cloud.svg",
    fill: "#FFB4F4",
    hoverFill: "#FFA0F0",
    stroke: "#6B1261",
  },
  {
    id: "images",
    label: "Images",
    ariaLabel: "Media Library",
    toast: "Media picker opened",
    iconSrc: "/icons/01-radial-orbital-fab/images.svg",
    fill: "#FFE3AF",
    hoverFill: "#FFD894",
    stroke: "#5C3B09",
  },
  {
    id: "files",
    label: "Files",
    ariaLabel: "Documents",
    toast: "Document browser opened",
    iconSrc: "/icons/01-radial-orbital-fab/files.svg",
    fill: "#BEDFFF",
    hoverFill: "#AED4FF",
    stroke: "#0F3566",
  },
] as const;

const HOVER_LIFT_SHADOW = "0 6px 14px -6px rgba(15, 23, 42, 0.14)";

interface RippleItem {
  id: number;
  color: string;
}

interface ToastItem {
  id: number;
  message: string;
  dotColor: string;
}

export type FabSurfaceId = "alabaster" | "obsidian";

export interface RadialOrbitalFABProps {
  arcPreset?: ArcPresetId;
  springPreset?: SpringPresetId;
  triggerMode?: TriggerMode;
  radius?: number;
  compactToast?: boolean;
  surface?: FabSurfaceId;
  centerInFrame?: boolean;
}

function CheckMorphIcon() {
  return (
    <svg
      width={30}
      height={30}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <motion.path
        d="M5.5 12.75L9.75 17L18.5 7.5"
        initial={{ pathLength: 0, opacity: 0.4 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      />
    </svg>
  );
}

function polarToCartesian(angleDeg: number, r: number) {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: Math.cos(rad) * r,
    y: -Math.sin(rad) * r,
  };
}

function getShortestSignedDelta(fromDeg: number, toDeg: number) {
  return ((toDeg - fromDeg + 540) % 360) - 180;
}

function getRepelledAngle(
  angles: readonly number[],
  index: number,
  activeIndex: number | null,
) {
  if (activeIndex === null || activeIndex === index) {
    return angles[index];
  }
  const delta = getShortestSignedDelta(angles[activeIndex], angles[index]);
  if (Math.abs(delta) < 0.01 || Math.abs(delta) > 179.9) {
    return angles[index];
  }
  return angles[index] + (delta > 0 ? 8 : -8);
}

export function RadialOrbitalFAB({
  arcPreset = "90",
  springPreset = "bouncy",
  triggerMode = "click",
  radius = 90,
  compactToast = false,
  surface = "alabaster",
  centerInFrame = false,
}: RadialOrbitalFABProps) {
  const [open, setOpen] = useState(false);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const [hasBurstSettled, setHasBurstSettled] = useState(false);
  const [confirmedIndex, setConfirmedIndex] = useState<number | null>(null);
  const [ripples, setRipples] = useState<RippleItem[]>([]);
  const [toast, setToast] = useState<ToastItem | null>(null);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const fabRef = useRef<HTMLButtonElement | null>(null);
  const satRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const hoverCloseTimerRef = useRef<number | null>(null);
  const confirmTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const preset = ARC_PRESETS[arcPreset];
  const isObsidian = surface === "obsidian";
  const effectiveOffset =
    centerInFrame && arcPreset === "90"
      ? { x: Math.round(radius / 2), y: Math.round(radius / 2) }
      : preset.offset;
  const spring = SPRING_PRESETS[springPreset].transition;
  const angles = preset.angles;

  const activeIndex = hoveredIndex ?? focusedIndex;

  const cancelHoverClose = useCallback(() => {
    if (hoverCloseTimerRef.current) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  }, []);

  const openMenu = useCallback(() => {
    cancelHoverClose();
    setConfirmedIndex(null);
    setOpen(true);
  }, [cancelHoverClose]);

  const closeMenu = useCallback(() => {
    cancelHoverClose();
    setOpen(false);
    setHasBurstSettled(false);
    setHoveredIndex(null);
    setFocusedIndex(null);
  }, [cancelHoverClose]);

  const scheduleHoverClose = useCallback(() => {
    if (triggerMode !== "hover") return;
    cancelHoverClose();
    hoverCloseTimerRef.current = window.setTimeout(() => {
      closeMenu();
    }, 120);
  }, [triggerMode, cancelHoverClose, closeMenu]);

  useEffect(() => {
    return () => {
      if (hoverCloseTimerRef.current) {
        window.clearTimeout(hoverCloseTimerRef.current);
      }
      if (confirmTimerRef.current) window.clearTimeout(confirmTimerRef.current);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => setHasBurstSettled(true), 120);
    return () => window.clearTimeout(timer);
  }, [open]);

  // Close cleanly on click outside
  useEffect(() => {
    if (!open) return;
    const handlePointerDownOutside = (event: PointerEvent) => {
      if (
        rootRef.current &&
        !rootRef.current.contains(event.target as Node)
      ) {
        closeMenu();
      }
    };
    document.addEventListener("pointerdown", handlePointerDownOutside);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDownOutside);
    };
  }, [open, closeMenu]);

  const confirmSatellite = useCallback(
    (index: number) => {
      const sat = SATELLITES[index];
      if (!sat) return;

      closeMenu();

      const id = Date.now() + Math.random();
      setRipples((prev) => [...prev.slice(-3), { id, color: sat.fill }]);

      if (confirmTimerRef.current) window.clearTimeout(confirmTimerRef.current);
      setConfirmedIndex(index);
      confirmTimerRef.current = window.setTimeout(() => {
        setConfirmedIndex(null);
      }, 1050);

      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      const toastColor = isObsidian ? sat.fill : sat.stroke;
      setToast({
        id,
        message: sat.toast,
        dotColor: toastColor,
      });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 1800);
    },
    [closeMenu, isObsidian],
  );

  const handleFabClick = () => {
    if (open) {
      closeMenu();
    } else {
      openMenu();
    }
  };

  const handleFabPointerEnter = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (triggerMode !== "hover" || e.pointerType === "touch") return;
    openMenu();
  };

  const handleClusterPointerEnter = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (triggerMode !== "hover" || e.pointerType === "touch") return;
    if (open) cancelHoverClose();
  };

  const handleClusterPointerLeave = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (triggerMode !== "hover" || e.pointerType === "touch") return;
    if (open) scheduleHoverClose();
  };

  const handleKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!open) return;

    if (e.key === "Escape") {
      e.preventDefault();
      closeMenu();
      fabRef.current?.focus();
      return;
    }

    if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      const current = focusedIndex ?? -1;
      const next = (current + 1) % SATELLITES.length;
      setFocusedIndex(next);
      satRefs.current[next]?.focus();
      return;
    }

    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      const current = focusedIndex ?? 0;
      const next = (current - 1 + SATELLITES.length) % SATELLITES.length;
      setFocusedIndex(next);
      satRefs.current[next]?.focus();
    }
  };

  const activeLabelData = useMemo(() => {
    if (!open || activeIndex === null) return null;
    const sat = SATELLITES[activeIndex];
    const pos = polarToCartesian(angles[activeIndex], radius + 40);
    return {
      id: sat.id,
      label: sat.label,
      x: pos.x,
      y: pos.y,
    };
  }, [open, activeIndex, angles, radius]);

  const confirmedSat =
    confirmedIndex !== null ? SATELLITES[confirmedIndex] : null;
  const safeZoneDiameter = (radius + 34) * 2;

  return (
    <div className="relative flex h-full w-full items-center justify-center select-none">
      <div
        ref={rootRef}
        onKeyDown={handleKeyDown}
        onPointerEnter={handleClusterPointerEnter}
        onPointerLeave={handleClusterPointerLeave}
        className="relative flex items-center justify-center"
      >
        <motion.div
          animate={{ x: effectiveOffset.x, y: effectiveOffset.y }}
          transition={spring}
          className="relative flex items-center justify-center"
        >
          {/* Invisible orbital safe zone in Hover mode so crossing between FAB and satellites never flickers */}
          {triggerMode === "hover" && open && (
            <div
              aria-hidden="true"
              className="absolute left-1/2 top-1/2 z-0 rounded-full"
              style={{
                width: safeZoneDiameter,
                height: safeZoneDiameter,
                marginLeft: -safeZoneDiameter / 2,
                marginTop: -safeZoneDiameter / 2,
              }}
            />
          )}

          {/* Expanding pastel confirmation halo ripples */}
          {ripples.map((ripple) => (
            <motion.span
              key={ripple.id}
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 z-0 rounded-full"
              style={{
                width: 88,
                height: 88,
                marginLeft: -44,
                marginTop: -44,
                backgroundColor: ripple.color,
              }}
              initial={{ scale: 1, opacity: 0.65 }}
              animate={{ scale: 1.85, opacity: 0 }}
              transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
              onAnimationComplete={() => {
                setRipples((prev) => prev.filter((r) => r.id !== ripple.id));
              }}
            />
          ))}

          {/* 3 Pastel Orbital Satellites (46px x 46px, z-index: 1 behind center FAB) */}
          <AnimatePresence>
            {open &&
              SATELLITES.map((sat, idx) => {
                const effectiveAngle = getRepelledAngle(
                  angles,
                  idx,
                  activeIndex,
                );
                const { x, y } = polarToCartesian(effectiveAngle, radius);
                const isActive = activeIndex === idx;
                const isDimmed = activeIndex !== null && !isActive;
                const satScale = isActive ? 1.16 : isDimmed ? 0.94 : 1;

                return (
                  <motion.button
                    key={sat.id}
                    ref={(el) => {
                      satRefs.current[idx] = el;
                    }}
                    type="button"
                    data-fab-item={sat.id}
                    aria-label={sat.ariaLabel}
                    onClick={() => confirmSatellite(idx)}
                    onPointerEnter={() => {
                      cancelHoverClose();
                      setHoveredIndex(idx);
                    }}
                    onPointerLeave={() =>
                      setHoveredIndex((prev) => (prev === idx ? null : prev))
                    }
                    onFocus={() => setFocusedIndex(idx)}
                    onBlur={() =>
                      setFocusedIndex((prev) => (prev === idx ? null : prev))
                    }
                    className="absolute left-1/2 top-1/2 z-[1] flex h-[46px] w-[46px] cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-neutral-900/30"
                    style={{
                      marginLeft: -23,
                      marginTop: -23,
                      backgroundColor: isActive ? sat.hoverFill : sat.fill,
                      boxShadow: isActive ? HOVER_LIFT_SHADOW : "none",
                    }}
                    initial={{
                      x: 0,
                      y: 0,
                      scale: 0.35,
                      opacity: 0,
                    }}
                    animate={{
                      x,
                      y,
                      scale: satScale,
                      opacity: 1,
                      transition: {
                        ...spring,
                        delay:
                          hasBurstSettled || activeIndex !== null
                            ? 0
                            : idx * 0.038,
                      },
                    }}
                    exit={{
                      x: 0,
                      y: 0,
                      scale: 0.35,
                      opacity: 0,
                      transition: {
                        duration: 0.2,
                        ease: [0.4, 0, 0.2, 1],
                        delay: (SATELLITES.length - 1 - idx) * 0.025,
                      },
                    }}
                    whileTap={{ scale: 0.92 }}
                  >
                    <motion.span
                      className="flex items-center justify-center"
                      initial={{ rotate: -18 }}
                      animate={{
                        rotate: 0,
                        transition: {
                          ...spring,
                          delay:
                            hasBurstSettled || activeIndex !== null
                              ? 0
                              : idx * 0.038,
                        },
                      }}
                      exit={{
                        rotate: -18,
                        transition: {
                          duration: 0.16,
                          delay: (SATELLITES.length - 1 - idx) * 0.025,
                        },
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={sat.iconSrc}
                        alt=""
                        width={22}
                        height={22}
                        draggable={false}
                        className="pointer-events-none h-[22px] w-[22px] select-none"
                      />
                    </motion.span>
                  </motion.button>
                );
              })}
          </AnimatePresence>

          {/* Floating radial pill label */}
          <AnimatePresence>
            {activeLabelData && (
              <motion.div
                key={activeLabelData.id}
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-1/2 z-30"
                initial={{
                  x: activeLabelData.x,
                  y: activeLabelData.y,
                  scale: 0.88,
                  opacity: 0,
                }}
                animate={{
                  x: activeLabelData.x,
                  y: activeLabelData.y,
                  scale: 1,
                  opacity: 1,
                }}
                exit={{
                  scale: 0.88,
                  opacity: 0,
                }}
                transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
              >
                <span
                  className={`block -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-medium tracking-[-0.01em] backdrop-blur-sm ${
                    isObsidian ? "text-neutral-100" : "text-neutral-900"
                  }`}
                  style={
                    isObsidian
                      ? {
                          backgroundColor: "rgba(20, 22, 28, 0.94)",
                          boxShadow:
                            "inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 8px 20px -6px rgba(15, 23, 42, 0.28)",
                          border: "1px solid rgba(255, 255, 255, 0.18)",
                        }
                      : {
                          backgroundColor: "rgba(255, 255, 255, 0.96)",
                          boxShadow:
                            "0 8px 20px -6px rgba(15, 23, 42, 0.18), 0 1px 3px rgba(15, 23, 42, 0.08)",
                          border: "1px solid rgba(15, 23, 42, 0.12)",
                        }
                  }
                >
                  {activeLabelData.label}
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Center FAB Trigger (88px x 88px, z-index: 20) */}
          <motion.button
            ref={fabRef}
            type="button"
            data-fab="trigger"
            aria-label={open ? "Close quick actions" : "Open quick actions"}
            aria-expanded={open}
            onClick={handleFabClick}
            onPointerEnter={handleFabPointerEnter}
            className={`relative z-20 flex h-[88px] w-[88px] cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-2 ${
              isObsidian
                ? "bg-[#111114] focus-visible:ring-white/35"
                : "bg-white focus-visible:ring-neutral-900/25"
            }`}
            style={
              isObsidian
                ? {
                    boxShadow:
                      "inset 0 1px 0 rgba(255, 255, 255, 0.18), 0 16px 36px -10px rgba(15, 23, 42, 0.28), 0 4px 12px -2px rgba(15, 23, 42, 0.14)",
                    border: "1px solid rgba(255, 255, 255, 0.16)",
                  }
                : {
                    boxShadow:
                      "inset 0 1px 0 rgba(255, 255, 255, 0.95), 0 14px 34px -10px rgba(15, 23, 42, 0.18), 0 3px 10px -2px rgba(15, 23, 42, 0.08)",
                    border: "1px solid rgba(15, 23, 42, 0.10)",
                  }
            }
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.91 }}
            transition={{
              type: "spring",
              stiffness: 500,
              damping: 26,
              mass: 0.7,
            }}
          >
            <AnimatePresence mode="wait" initial={false}>
              {confirmedSat ? (
                <motion.span
                  key={`check-${confirmedSat.id}`}
                  className="flex items-center justify-center"
                  style={{
                    color: isObsidian ? confirmedSat.fill : confirmedSat.stroke,
                  }}
                  initial={{ scale: 0.65, opacity: 0, rotate: -14 }}
                  animate={{ scale: 1, opacity: 1, rotate: 0 }}
                  exit={{ scale: 0.7, opacity: 0, rotate: 12 }}
                  transition={{
                    type: "spring",
                    stiffness: 460,
                    damping: 24,
                  }}
                >
                  <CheckMorphIcon />
                </motion.span>
              ) : (
                <motion.div
                  key="plus-icon"
                  className="flex items-center justify-center"
                  initial={{ scale: 0.75, opacity: 0 }}
                  animate={{
                    scale: 1,
                    opacity: 1,
                    rotate: open ? 45 : 0,
                  }}
                  exit={{ scale: 0.75, opacity: 0 }}
                  transition={{
                    type: "spring",
                    stiffness: 460,
                    damping: 24,
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/icons/01-radial-orbital-fab/add.svg"
                    alt=""
                    width={30}
                    height={30}
                    draggable={false}
                    style={
                      isObsidian
                        ? { filter: "invert(1) brightness(1.06)" }
                        : undefined
                    }
                    className="pointer-events-none h-[30px] w-[30px] select-none"
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </motion.button>
        </motion.div>
      </div>

      {/* Quiet floating confirmation pill anchored near bottom of stage */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            role="status"
            aria-live="polite"
            className={`pointer-events-none absolute left-1/2 z-30 -translate-x-1/2 ${
              compactToast ? "bottom-4" : "bottom-7"
            }`}
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            <div
              className={`flex items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12px] font-medium tracking-[-0.01em] backdrop-blur-md ${
                isObsidian ? "text-neutral-100" : "text-neutral-900"
              }`}
              style={
                isObsidian
                  ? {
                      backgroundColor: "rgba(20, 22, 28, 0.94)",
                      boxShadow:
                        "inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 10px 24px -6px rgba(15, 23, 42, 0.28)",
                      border: "1px solid rgba(255, 255, 255, 0.16)",
                    }
                  : {
                      backgroundColor: "rgba(255, 255, 255, 0.94)",
                      boxShadow:
                        "0 8px 20px -6px rgba(15, 23, 42, 0.14), 0 1px 3px rgba(15, 23, 42, 0.06)",
                      border: "1px solid rgba(15, 23, 42, 0.12)",
                    }
              }
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: toast.dotColor }}
              />
              <span>{toast.message}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
