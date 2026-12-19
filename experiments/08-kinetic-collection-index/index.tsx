"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  FILMSTRIP_SPRINGS,
  KineticCollectionIndex,
  type FilmstripFeelId,
  type FilmstripSurfaceId,
} from "./kinetic-collection-index";

export interface ExperimentStageProps {
  mode?: "lab" | "embed" | "preview";
}

const SURFACES: { id: FilmstripSurfaceId; label: string }[] = [
  { id: "obsidian", label: "Obsidian" },
  { id: "porcelain", label: "Porcelain" },
];

const FEEL_KEYS: FilmstripFeelId[] = ["weighted", "snappy"];

export default function KineticCollectionIndexExperiment({
  mode = "lab",
}: ExperimentStageProps) {
  const [surface, setSurface] = useState<FilmstripSurfaceId>("obsidian");
  const [feel, setFeel] = useState<FilmstripFeelId>("weighted");
  const [controlsOpen, setControlsOpen] = useState(false);

  const isLab = mode === "lab";
  const isEmbed = mode === "embed";
  const isPreview = mode === "preview";
  const isPorcelain = isLab && surface === "porcelain";

  return (
    <div className="relative flex h-full w-full items-center justify-center">
      <KineticCollectionIndex
        surface={isLab ? surface : "obsidian"}
        feel={isLab ? feel : "weighted"}
        compact={isPreview}
        respectQueryTheme={isEmbed}
      />

      {isLab && (
        <>
          <p
            className={`pointer-events-none fixed bottom-5 left-16 z-30 hidden text-[12px] font-medium tracking-[-0.01em] transition-colors sm:block ${
              isPorcelain ? "text-neutral-500/80" : "text-white/45"
            }`}
          >
            Hover titles or scroll reel · Click to lock lookbook
          </p>

          <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-2.5">
            <AnimatePresence>
              {controlsOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                  className="w-[276px] rounded-2xl border border-black/[0.08] p-4 shadow-[0_18px_40px_-14px_rgba(15,23,42,0.22)] backdrop-blur-md"
                  style={{ backgroundColor: "rgba(255, 255, 255, 0.94)" }}
                >
                  <div className="space-y-4">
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
                              className={`cursor-pointer rounded-lg px-3 py-1.5 text-[11.5px] font-medium transition-colors ${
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

                    {/* Reel Feel */}
                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">
                          Reel Feel
                        </span>
                        <span className="font-mono text-[11px] tabular-nums text-neutral-500">
                          {FILMSTRIP_SPRINGS[feel].meta}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/[0.04] p-1">
                        {FEEL_KEYS.map((key) => {
                          const active = feel === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setFeel(key)}
                              className={`cursor-pointer rounded-lg px-3 py-1.5 text-[11.5px] font-medium transition-colors ${
                                active
                                  ? "bg-white text-neutral-900 shadow-xs"
                                  : "text-neutral-600 hover:text-neutral-900"
                              }`}
                            >
                              {FILMSTRIP_SPRINGS[key].label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <button
              type="button"
              onClick={() => setControlsOpen((prev) => !prev)}
              aria-expanded={controlsOpen}
              className="flex cursor-pointer items-center gap-2 rounded-full border border-black/[0.08] px-3.5 py-2 text-[12.5px] font-medium tracking-[-0.01em] text-neutral-800 shadow-[0_8px_24px_-6px_rgba(15,23,42,0.22)] backdrop-blur-md transition-colors hover:bg-white"
              style={{ backgroundColor: "rgba(255, 255, 255, 0.94)" }}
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
