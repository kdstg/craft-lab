"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  getEmbedStageStyle,
  parseEmbedStage,
  type EmbedStageId,
} from "@/lib/embed-stage";
import {
  FOLDER_FINISHES,
  FOLDER_SPRINGS,
  InteractiveFolderPeek,
  type FolderFinishId,
  type FolderSpringId,
} from "./interactive-folder-peek";

export interface ExperimentStageProps {
  mode?: "lab" | "embed" | "preview";
}

const FINISH_KEYS: FolderFinishId[] = ["sky", "graphite", "apricot", "sage"];
const SPRING_KEYS: FolderSpringId[] = ["bouncy", "snappy"];

export default function InteractiveFolderPeekExperiment({
  mode = "lab",
}: ExperimentStageProps) {
  const [finish, setFinish] = useState<FolderFinishId>("sky");
  const [spring, setSpring] = useState<FolderSpringId>("bouncy");
  const [controlsOpen, setControlsOpen] = useState(false);
  const [embedFinish, setEmbedFinish] = useState<FolderFinishId>("sky");
  const [embedStage, setEmbedStage] = useState<EmbedStageId | null>(null);

  const isLab = mode === "lab";
  const isEmbed = mode === "embed";
  const isPreview = mode === "preview";

  useEffect(() => {
    if (!isEmbed || typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const finishParam = params.get("finish");
    const surfaceParam = params.get("surface");
    const stageParam = parseEmbedStage(params.get("stage"));

    const raf = window.requestAnimationFrame(() => {
      if (
        finishParam === "sky" ||
        finishParam === "graphite" ||
        finishParam === "apricot" ||
        finishParam === "sage" ||
        finishParam === "alabaster"
      ) {
        setEmbedFinish(finishParam);
      } else if (surfaceParam === "obsidian") {
        setEmbedFinish("graphite");
      } else if (surfaceParam === "alabaster" || surfaceParam === "porcelain") {
        setEmbedFinish("alabaster");
      }
      if (stageParam) setEmbedStage(stageParam);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isEmbed]);

  return (
    <div
      className="relative flex h-full w-full items-center justify-center"
      style={isEmbed ? getEmbedStageStyle(embedStage) : undefined}
    >
      <InteractiveFolderPeek
        finish={isLab ? finish : isEmbed ? embedFinish : "sky"}
        spring={isLab ? spring : "bouncy"}
        compact={isPreview}
      />

      {isLab && (
        <>
          <p className="pointer-events-none fixed bottom-5 left-16 z-30 hidden text-[12px] font-medium tracking-[-0.01em] text-neutral-500/80 sm:block">
            Hover to peek · Click folder to fan cards
          </p>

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
                    {/* Finish */}
                    <div>
                      <div className="mb-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-neutral-500">
                        Finish
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {FINISH_KEYS.map((key) => {
                          const item = FOLDER_FINISHES[key];
                          const active = finish === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setFinish(key)}
                              className={`flex cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-1.5 text-[11.5px] font-medium transition-colors ${
                                active
                                  ? "border-neutral-900/15 bg-white text-neutral-900 shadow-xs"
                                  : "border-transparent bg-black/[0.04] text-neutral-600 hover:text-neutral-900"
                              }`}
                            >
                              <span
                                className="h-3 w-3 shrink-0 rounded-full border border-black/10"
                                style={{ backgroundColor: item.swatch }}
                              />
                              <span>{item.label}</span>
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
                          {FOLDER_SPRINGS[spring].meta}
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
                              {FOLDER_SPRINGS[key].label}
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
