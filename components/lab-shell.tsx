"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { ExperimentMeta } from "@/lib/experiments";

interface LabShellProps {
  experiment: ExperimentMeta;
  experiments: ExperimentMeta[];
}

export function LabShell({ experiment, experiments }: LabShellProps) {
  const [copied, setCopied] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const timerRef = useRef<number | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", handleOutside);
    return () => document.removeEventListener("pointerdown", handleOutside);
  }, [menuOpen]);

  const handleCopyEmbed = async () => {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const snippet = `<iframe src="${origin}/embed/${experiment.slug}" width="100%" height="480" style="border:0;border-radius:16px;overflow:hidden;" loading="lazy"></iframe>`;

    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback if clipboard API is unavailable
      const textarea = document.createElement("textarea");
      textarea.value = snippet;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(true);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-40 flex items-center justify-between px-4 py-4 sm:px-6 sm:py-5">
      {/* Left: Back pill + Experiment selector / title */}
      <div className="pointer-events-auto flex items-center gap-2">
        <Link
          href="/"
          className="flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white/94 px-3.5 py-2 text-[13px] font-medium tracking-[-0.01em] text-neutral-700 shadow-[0_8px_24px_-6px_rgba(15,23,42,0.22),0_0_0_1px_rgba(255,255,255,0.2)] backdrop-blur-md transition-colors hover:bg-white hover:text-neutral-900"
        >
          <span aria-hidden="true">←</span>
          <span>Lab</span>
        </Link>

        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => {
              if (experiments.length > 1) setMenuOpen((prev) => !prev);
            }}
            className={`flex items-center gap-2 rounded-full border border-black/[0.08] bg-white/94 px-3.5 py-2 text-[13px] font-medium tracking-[-0.01em] text-neutral-900 shadow-[0_8px_24px_-6px_rgba(15,23,42,0.22),0_0_0_1px_rgba(255,255,255,0.2)] backdrop-blur-md ${
              experiments.length > 1
                ? "cursor-pointer hover:bg-white"
                : "cursor-default"
            }`}
          >
            <span className="font-mono text-[12px] tabular-nums text-neutral-400">
              #{experiment.id}
            </span>
            <span>{experiment.title}</span>
            {experiments.length > 1 && (
              <svg
                width={12}
                height={12}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-neutral-400"
                aria-hidden="true"
              >
                <path d="M6 9l6 6 6-6" />
              </svg>
            )}
          </button>

          <AnimatePresence>
            {menuOpen && experiments.length > 1 && (
              <motion.div
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 6, scale: 0.97 }}
                transition={{ duration: 0.15 }}
                className="absolute left-0 top-full mt-2 w-60 rounded-2xl border border-black/[0.06] bg-white/92 p-1.5 shadow-[0_16px_36px_-12px_rgba(15,23,42,0.16)] backdrop-blur-md"
              >
                {experiments.map((item) => {
                  const isCurrent = item.slug === experiment.slug;
                  return (
                    <Link
                      key={item.slug}
                      href={`/lab/${item.slug}`}
                      onClick={() => setMenuOpen(false)}
                      className={`flex items-center gap-2 rounded-xl px-3 py-2 text-[13px] font-medium transition-colors ${
                        isCurrent
                          ? "bg-neutral-900/5 text-neutral-900"
                          : "text-neutral-600 hover:bg-neutral-900/[0.04] hover:text-neutral-900"
                      }`}
                    >
                      <span className="font-mono text-[11.5px] tabular-nums text-neutral-400">
                        {item.id}
                      </span>
                      <span className="truncate">{item.title}</span>
                    </Link>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Right: Copy Embed button */}
      <div className="pointer-events-auto flex items-center gap-2">
        <button
          type="button"
          onClick={handleCopyEmbed}
          className="flex cursor-pointer items-center gap-1.5 rounded-full border border-black/[0.08] bg-white/94 px-3.5 py-2 text-[13px] font-medium tracking-[-0.01em] text-neutral-800 shadow-[0_8px_24px_-6px_rgba(15,23,42,0.22),0_0_0_1px_rgba(255,255,255,0.2)] backdrop-blur-md transition-colors hover:bg-white hover:text-neutral-950"
        >
          <AnimatePresence mode="wait" initial={false}>
            {copied ? (
              <motion.span
                key="copied"
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.85 }}
                transition={{ duration: 0.14 }}
                className="flex items-center gap-1.5 text-emerald-700"
              >
                <svg
                  width={13}
                  height={13}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.4}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 13l4 4L19 7" />
                </svg>
                <span>Copied</span>
              </motion.span>
            ) : (
              <motion.span
                key="copy"
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.85 }}
                transition={{ duration: 0.14 }}
                className="flex items-center gap-1.5"
              >
                <svg
                  width={13}
                  height={13}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M9 17H7A5 5 0 0 1 7 7h2" />
                  <path d="M15 7h2a5 5 0 0 1 0 10h-2" />
                  <path d="M8 12h8" />
                </svg>
                <span>Copy Embed</span>
              </motion.span>
            )}
          </AnimatePresence>
        </button>
      </div>
    </header>
  );
}
