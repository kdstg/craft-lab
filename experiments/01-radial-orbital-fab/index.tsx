"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  getEmbedStageStyle,
  parseEmbedStage,
  type EmbedStageId,
} from "@/lib/embed-stage";
import {
  ARC_PRESETS,
  RadialOrbitalFAB,
  SPRING_PRESETS,
  type ArcPresetId,
  type FabSurfaceId,
  type SpringPresetId,
  type TriggerMode,
} from "./radial-orbital-fab";

export interface ExperimentStageProps {
  mode?: "lab" | "embed" | "preview";
}

const ARC_KEYS: ArcPresetId[] = ["90", "180", "360"];
const SPRING_KEYS: SpringPresetId[] = ["bouncy", "snappy", "floaty"];
const TRIGGER_MODES: { id: TriggerMode; label: string }[] = [
  { id: "click", label: "Click" },
  { id: "hover", label: "Hover" },
];

export default function RadialOrbitalFabExperiment({
  mode = "lab",
}: ExperimentStageProps) {
  const [arcPreset, setArcPreset] = useState<ArcPresetId>("90");
  const [springPreset, setSpringPreset] = useState<SpringPresetId>("bouncy");
  const [triggerMode, setTriggerMode] = useState<TriggerMode>("click");
  const [radius, setRadius] = useState<number>(90);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [embedSurface, setEmbedSurface] = useState<FabSurfaceId>("alabaster");
  const [embedStage, setEmbedStage] = useState<EmbedStageId | null>(null);
  const [embedCenter, setEmbedCenter] = useState(false);

  const isLab = mode === "lab";
  const isEmbed = mode === "embed";
  const isPreview = mode === "preview";

  useEffect(() => {
    if (!isEmbed || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const surf = params.get("surface");
    const stg = parseEmbedStage(params.get("stage"));
    const ctr = params.get("center") === "1" || params.get("center") === "true";

    const raf = window.requestAnimationFrame(() => {
      if (surf === "obsidian" || surf === "alabaster") setEmbedSurface(surf);
      if (stg) setEmbedStage(stg);
      if (ctr) setEmbedCenter(true);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isEmbed]);

  return (
    <div
      className="relative flex h-full w-full items-center justify-center"
      style={isEmbed ? getEmbedStageStyle(embedStage) : undefined}
    >
      <RadialOrbitalFAB
        arcPreset={isLab ? arcPreset : "90"}
        springPreset={isLab ? springPreset : "bouncy"}
        triggerMode={isLab ? triggerMode : "click"}
        radius={isLab ? radius : 90}
        compactToast={isPreview}
        surface={isEmbed ? embedSurface : "alabaster"}
        centerInFrame={isEmbed ? embedCenter : false}
      />

      {isLab && (
        <>
          {/* Quiet micro-hint bottom-left */}
          <p className="pointer-events-none fixed bottom-5 left-5 z-30 hidden text-[12px] font-medium tracking-[-0.01em] text-neutral-500/80 sm:block">
            {triggerMode === "hover"
              ? "Hover the button to explore"
              : "Click the button to explore"}
          </p>

          {/* Collapsible Lab Controls bottom-right */}
          <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2.5">
            <AnimatePresence>
              {controlsOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="w-[272px] rounded-2xl border border-black/[0.06] p-4 shadow-[0_18px_40px_-14px_rgba(15,23,42,0.16)] backdrop-blur-md"
                  style={{ backgroundColor: "rgba(255, 255, 255, 0.88)" }}
                >
                  <div className="space-y-4">
                    {/* Trigger */}
                    <div>
                      <div className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">
                        Trigger
                      </div>
                      <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/[0.04] p-1">
                        {TRIGGER_MODES.map((item) => {
                          const active = triggerMode === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setTriggerMode(item.id)}
                              className={`cursor-pointer rounded-lg px-2 py-1.5 text-[11.5px] font-medium transition-colors ${
                                active
                                  ? "bg-white text-neutral-900 shadow-xs"
                                  : "text-neutral-600 hover:text-neutral-900"
                              }`}
                            >
                              {item.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Arc Preset */}
                    <div>
                      <div className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">
                        Arc Preset
                      </div>
                      <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/[0.04] p-1">
                        {ARC_KEYS.map((key) => {
                          const active = arcPreset === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setArcPreset(key)}
                              className={`cursor-pointer rounded-lg px-2 py-1.5 text-[11.5px] font-medium transition-colors ${
                                active
                                  ? "bg-white text-neutral-900 shadow-xs"
                                  : "text-neutral-600 hover:text-neutral-900"
                              }`}
                            >
                              {key}°
                            </button>
                          );
                        })}
                      </div>
                      <div className="mt-1 text-[11px] text-neutral-500">
                        {ARC_PRESETS[arcPreset].label}
                      </div>
                    </div>

                    {/* Spring Feel */}
                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">
                          Spring Feel
                        </span>
                        <span className="font-mono text-[11px] tabular-nums text-neutral-500">
                          {SPRING_PRESETS[springPreset].meta}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/[0.04] p-1">
                        {SPRING_KEYS.map((key) => {
                          const active = springPreset === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setSpringPreset(key)}
                              className={`cursor-pointer rounded-lg px-2 py-1.5 text-[11.5px] font-medium transition-colors ${
                                active
                                  ? "bg-white text-neutral-900 shadow-xs"
                                  : "text-neutral-600 hover:text-neutral-900"
                              }`}
                            >
                              {SPRING_PRESETS[key].label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Orbit Radius */}
                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <label
                          htmlFor="orbit-radius-slider"
                          className="text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500"
                        >
                          Orbit Radius
                        </label>
                        <span className="font-mono text-[11px] tabular-nums text-neutral-700">
                          {radius}px
                        </span>
                      </div>
                      <input
                        id="orbit-radius-slider"
                        type="range"
                        min={76}
                        max={124}
                        step={1}
                        value={radius}
                        onChange={(e) => setRadius(Number(e.target.value))}
                        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-black/[0.08] accent-neutral-900"
                      />
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <button
              type="button"
              onClick={() => setControlsOpen((prev) => !prev)}
              aria-expanded={controlsOpen}
              className="flex cursor-pointer items-center gap-2 rounded-full border border-black/[0.06] px-3.5 py-2 text-[12.5px] font-medium tracking-[-0.01em] text-neutral-800 shadow-[0_8px_20px_-8px_rgba(15,23,42,0.14)] backdrop-blur-md transition-colors hover:bg-white"
              style={{ backgroundColor: "rgba(255, 255, 255, 0.88)" }}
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
                <line x1="4" y1="7" x2="20" y2="7" />
                <circle cx="9" cy="7" r="2.2" fill="white" />
                <line x1="4" y1="17" x2="20" y2="17" />
                <circle cx="15" cy="17" r="2.2" fill="white" />
              </svg>
              <span>Controls</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}
