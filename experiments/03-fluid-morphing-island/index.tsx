"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  getEmbedStageStyle,
  parseEmbedStage,
  type EmbedStageId,
} from "@/lib/embed-stage";
import {
  FluidMorphingIsland,
  ISLAND_SPRINGS,
  type IslandSpringId,
  type IslandState,
  type IslandSurfaceId,
} from "./fluid-morphing-island";

export interface ExperimentStageProps {
  mode?: "lab" | "embed" | "preview";
}

const STATE_TABS: { id: IslandState; label: string }[] = [
  { id: "idle", label: "Idle" },
  { id: "confirm", label: "Confirm" },
  { id: "syncing", label: "Syncing" },
  { id: "success", label: "Success" },
  { id: "error", label: "Error" },
];

const SURFACES: { id: IslandSurfaceId; label: string }[] = [
  { id: "obsidian", label: "Obsidian" },
  { id: "porcelain", label: "Porcelain" },
];

const SPRING_KEYS: IslandSpringId[] = ["bouncy", "crisp"];

export default function FluidMorphingIslandExperiment({
  mode = "lab",
}: ExperimentStageProps) {
  const [surface, setSurface] = useState<IslandSurfaceId>("obsidian");
  const [spring, setSpring] = useState<IslandSpringId>("bouncy");
  const [simulateError, setSimulateError] = useState(false);
  const [activeState, setActiveState] = useState<IslandState>("idle");
  const [stateOverride, setStateOverride] = useState<{
    id: number;
    state: IslandState;
  } | null>(null);
  const [controlsOpen, setControlsOpen] = useState(false);

  const [embedSurface, setEmbedSurface] = useState<IslandSurfaceId>("obsidian");
  const [embedSpring, setEmbedSpring] = useState<IslandSpringId>("bouncy");
  const [embedErrorCycle, setEmbedErrorCycle] = useState<number | null>(null);
  const [embedStage, setEmbedStage] = useState<EmbedStageId | null>(null);

  const isLab = mode === "lab";
  const isEmbed = mode === "embed";
  const isPreview = mode === "preview";

  useEffect(() => {
    if (!isEmbed || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const surfaceParam = params.get("surface");
    const springParam = params.get("spring");
    const stageParam = parseEmbedStage(params.get("stage"));
    const cycleParam = Number.parseInt(params.get("errorCycle") ?? "", 10);

    const raf = window.requestAnimationFrame(() => {
      if (surfaceParam === "obsidian" || surfaceParam === "porcelain") {
        setEmbedSurface(surfaceParam);
      } else if (surfaceParam === "alabaster") {
        setEmbedSurface("porcelain");
      }
      if (springParam === "bouncy" || springParam === "crisp") {
        setEmbedSpring(springParam);
      }
      if (stageParam) {
        setEmbedStage(stageParam);
      }
      if (Number.isFinite(cycleParam) && cycleParam > 0) {
        setEmbedErrorCycle(cycleParam);
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isEmbed]);

  const jumpToState = (next: IslandState) => {
    setStateOverride((prev) => ({ id: (prev?.id ?? 0) + 1, state: next }));
  };

  const isDarkStage =
    isEmbed && (embedStage === "dark" || embedSurface === "porcelain");

  return (
    <div
      data-dark-stage={isDarkStage ? "true" : undefined}
      className="relative flex h-full w-full items-center justify-center transition-colors duration-300"
      style={
        isEmbed
          ? (getEmbedStageStyle(embedStage) ??
            (embedSurface === "porcelain"
              ? getEmbedStageStyle("dark")
              : undefined))
          : undefined
      }
    >
      <FluidMorphingIsland
        surface={isLab ? surface : isEmbed ? embedSurface : "obsidian"}
        spring={isLab ? spring : isEmbed ? embedSpring : "bouncy"}
        simulateError={isLab ? simulateError : false}
        errorCycle={isEmbed ? embedErrorCycle : null}
        stateOverride={isLab ? stateOverride : null}
        onStateChange={isLab ? setActiveState : undefined}
        compact={isPreview}
      />

      {isLab && (
        <>
          <p className="pointer-events-none fixed bottom-5 left-16 z-30 hidden text-[12px] font-medium tracking-[-0.01em] text-neutral-500/80 sm:block">
            Click pill to deploy · Watch layout morph
          </p>

          <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2.5">
            <AnimatePresence>
              {controlsOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="w-[292px] rounded-2xl border border-black/[0.06] p-4 shadow-[0_18px_40px_-14px_rgba(15,23,42,0.16)] backdrop-blur-md"
                  style={{ backgroundColor: "rgba(255, 255, 255, 0.88)" }}
                >
                  <div className="space-y-4">
                    {/* Jump to State */}
                    <div>
                      <div className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">
                        Jump to State
                      </div>
                      <div className="flex flex-wrap gap-1 rounded-xl bg-black/[0.04] p-1">
                        {STATE_TABS.map((tab) => {
                          const active = activeState === tab.id;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => jumpToState(tab.id)}
                              className={`flex-1 cursor-pointer rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
                                active
                                  ? "bg-white text-neutral-900 shadow-xs"
                                  : "text-neutral-600 hover:text-neutral-900"
                              }`}
                            >
                              {tab.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Surface */}
                    <div>
                      <div className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">
                        Surface
                      </div>
                      <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/[0.04] p-1">
                        {SURFACES.map((item) => {
                          const active = surface === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setSurface(item.id)}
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

                    {/* Spring */}
                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">
                          Spring
                        </span>
                        <span className="font-mono text-[11px] tabular-nums text-neutral-500">
                          {ISLAND_SPRINGS[spring].meta}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/[0.04] p-1">
                        {SPRING_KEYS.map((key) => {
                          const active = spring === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setSpring(key)}
                              className={`cursor-pointer rounded-lg px-2 py-1.5 text-[11.5px] font-medium transition-colors ${
                                active
                                  ? "bg-white text-neutral-900 shadow-xs"
                                  : "text-neutral-600 hover:text-neutral-900"
                              }`}
                            >
                              {ISLAND_SPRINGS[key].label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Simulate Error */}
                    <div className="flex items-center justify-between pt-0.5">
                      <span className="text-[12px] font-medium text-neutral-700">
                        Simulate Error
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={simulateError}
                        onClick={() => setSimulateError((prev) => !prev)}
                        className={`relative h-5 w-9 cursor-pointer rounded-full transition-colors ${
                          simulateError ? "bg-rose-500" : "bg-black/[0.14]"
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white shadow-xs transition-transform ${
                            simulateError ? "translate-x-4" : "translate-x-0"
                          }`}
                        />
                      </button>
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
