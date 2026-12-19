"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { AnimatePresence, motion, type Transition } from "motion/react";

export type CommandSpringId = "snappy" | "bouncy";
export type CommandSurfaceId = "alabaster" | "obsidian";

export const COMMAND_SPRINGS: Record<
  CommandSpringId,
  {
    label: string;
    meta: string;
    transition: Transition;
  }
> = {
  snappy: {
    label: "Snappy",
    meta: "400 / 30",
    transition: { type: "spring", stiffness: 400, damping: 30, mass: 0.9 },
  },
  bouncy: {
    label: "Bouncy",
    meta: "340 / 21",
    transition: { type: "spring", stiffness: 340, damping: 21, mass: 0.9 },
  },
};

const DECK_SPRING: Transition = {
  type: "spring",
  stiffness: 360,
  damping: 28,
  mass: 0.9,
};

interface CategoryTag {
  label: string;
  count: number;
}

interface CategorySpec {
  id: string;
  num: string;
  title: string;
  totalCount: number;
  description: string;
  imageSrc: string;
  fallbackGradient: string;
  tags: readonly CategoryTag[];
}

const CATEGORIES: readonly CategorySpec[] = [
  {
    id: "outerwear",
    num: "01",
    title: "Outerwear",
    totalCount: 24,
    description:
      "Heavyweight technical layers, weatherproof shells, and cropped studio silhouettes.",
    imageSrc: "/images/06-search/01.jpg",
    fallbackGradient: "linear-gradient(145deg, #18181B 0%, #3F3F46 100%)",
    tags: [
      { label: "Heavy Fleece", count: 9 },
      { label: "Shell Jackets", count: 8 },
      { label: "Cropped", count: 7 },
    ],
  },
  {
    id: "knitwear",
    num: "02",
    title: "Knitwear",
    totalCount: 16,
    description:
      "Open-gauge bouclé, brushed mohair blends, and structured jacquard essentials.",
    imageSrc: "/images/06-search/02.jpg",
    fallbackGradient: "linear-gradient(145deg, #44403C 0%, #78716C 100%)",
    tags: [
      { label: "Jacquard", count: 5 },
      { label: "Mohair", count: 6 },
      { label: "Crewnecks", count: 5 },
    ],
  },
  {
    id: "objects",
    num: "03",
    title: "Objects",
    totalCount: 12,
    description:
      "Matte anodized task lamps, raw stoneware vessels, and precision desk forms.",
    imageSrc: "/images/06-search/03.jpg",
    fallbackGradient: "linear-gradient(145deg, #334155 0%, #64748B 100%)",
    tags: [
      { label: "Sculptural Lamps", count: 4 },
      { label: "Ceramics", count: 5 },
      { label: "Aluminum", count: 3 },
    ],
  },
  {
    id: "furniture",
    num: "04",
    title: "Furniture",
    totalCount: 8,
    description:
      "Architectural lounge chairs, monolithic timber seating, and brushed chrome.",
    imageSrc: "/images/06-search/04.jpg",
    fallbackGradient: "linear-gradient(145deg, #78350F 0%, #D97706 100%)",
    tags: [
      { label: "Lounge Chairs", count: 3 },
      { label: "Monolith Timber", count: 3 },
      { label: "Chrome", count: 2 },
    ],
  },
];

function CategoryPhoto({
  src,
  alt,
  fallbackGradient,
  className = "",
}: {
  src: string;
  alt: string;
  fallbackGradient: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`relative overflow-hidden ${className}`}
      style={{ background: fallbackGradient }}
    >
      {!failed && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          src={src}
          alt={alt}
          draggable={false}
          onError={() => setFailed(true)}
          className="h-full w-full select-none object-cover"
        />
      )}
    </div>
  );
}

export interface CategoryCommandSearchProps {
  spring?: CommandSpringId;
  surface?: CommandSurfaceId;
  expandedOverride?: { id: number; expanded: boolean } | null;
  onExpandedChange?: (expanded: boolean) => void;
  compact?: boolean;
}

export function CategoryCommandSearch({
  spring = "snappy",
  surface = "alabaster",
  expandedOverride = null,
  onExpandedChange,
  compact = false,
}: CategoryCommandSearchProps) {
  const isObsidian = surface === "obsidian";
  const [expanded, setExpanded] = useState(true);
  const [activeCatIndex, setActiveCatIndex] = useState(0);
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [browseToast, setBrowseToast] = useState<string | null>(null);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastOverrideRef = useRef<number | null>(null);

  const layoutSpring = COMMAND_SPRINGS[spring].transition;
  const activeCat = CATEGORIES[activeCatIndex];

  const updateExpanded = useCallback(
    (next: boolean) => {
      setExpanded(next);
      onExpandedChange?.(next);
    },
    [onExpandedChange],
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!expandedOverride) return;
    if (lastOverrideRef.current === expandedOverride.id) return;
    lastOverrideRef.current = expandedOverride.id;
    const raf = window.requestAnimationFrame(() => {
      updateExpanded(expandedOverride.expanded);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [expandedOverride, updateExpanded]);

  // Global Cmd/Ctrl+K or "/" shortcut (disabled in gallery compact preview)
  useEffect(() => {
    if (compact) return;
    const handleGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        updateExpanded(true);
        window.requestAnimationFrame(() => inputRef.current?.focus());
        return;
      }
      if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        updateExpanded(true);
        window.requestAnimationFrame(() => inputRef.current?.focus());
      }
    };
    window.addEventListener("keydown", handleGlobalKey);
    return () => window.removeEventListener("keydown", handleGlobalKey);
  }, [compact, updateExpanded]);

  // Click outside collapses back into the search pill
  useEffect(() => {
    if (!expanded) return;
    const handleOutside = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        updateExpanded(false);
      }
    };
    document.addEventListener("pointerdown", handleOutside);
    return () => document.removeEventListener("pointerdown", handleOutside);
  }, [expanded, updateExpanded]);

  const handleSelectCategory = (index: number) => {
    setActiveCatIndex(index);
    setActiveTag(null);
    if (!expanded) updateExpanded(true);
  };

  const handleQueryChange = (nextValue: string) => {
    setQuery(nextValue);
    if (!expanded) updateExpanded(true);

    const normalized = nextValue.trim().toLowerCase();
    if (!normalized) {
      setActiveTag(null);
      return;
    }

    // Score each category for best live match across tags, title, and description
    let bestCatIdx: number | null = null;
    let bestTagLabel: string | null = null;
    let bestScore = 0;

    CATEGORIES.forEach((cat, idx) => {
      const matchedTag = cat.tags.find((t) =>
        t.label.toLowerCase().includes(normalized),
      );
      if (matchedTag && 3 > bestScore) {
        bestScore = 3;
        bestCatIdx = idx;
        bestTagLabel = matchedTag.label;
        return;
      }

      if (cat.title.toLowerCase().includes(normalized) && 2 > bestScore) {
        bestScore = 2;
        bestCatIdx = idx;
        bestTagLabel = null;
        return;
      }

      if (cat.description.toLowerCase().includes(normalized) && 1 > bestScore) {
        bestScore = 1;
        bestCatIdx = idx;
        bestTagLabel = null;
      }
    });

    if (bestCatIdx !== null) {
      setActiveCatIndex(bestCatIdx);
      setActiveTag(bestTagLabel);
    }
  };

  const handleRootKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape" && expanded) {
      e.preventDefault();
      inputRef.current?.blur();
      updateExpanded(false);
    }
  };

  const handleBrowseClick = () => {
    const label = activeTag
      ? `Showing ${activeTag}`
      : `Browsing ${activeCat.title}`;
    setBrowseToast(label);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setBrowseToast(null);
    }, 1800);
  };

  const railLayoutId = compact
    ? "cmd-search-active-cat-preview"
    : "cmd-search-active-cat";

  return (
    <div className="relative flex h-full w-full items-center justify-center px-4 select-none">
      <div
        ref={rootRef}
        onKeyDown={handleRootKeyDown}
        className={`relative flex w-full flex-col items-center ${
          compact
            ? "max-w-[680px] origin-center scale-[0.44] sm:scale-[0.61]"
            : "max-w-[680px]"
        }`}
      >
        {/* Top Floating Search Pill */}
        <motion.div
          layout
          transition={layoutSpring}
          onClick={() => {
            if (!expanded) {
              updateExpanded(true);
              window.requestAnimationFrame(() => inputRef.current?.focus());
            }
          }}
          className={`flex w-full items-center gap-3 rounded-full border px-4 py-3 ${
            isObsidian
              ? "border-white/18 bg-[#121319] text-white"
              : "border-black/[0.14] bg-white text-neutral-900"
          } ${
            expanded ? "max-w-[680px]" : "max-w-[340px] cursor-pointer"
          }`}
          style={{
            boxShadow: isObsidian
              ? "inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 14px 32px -10px rgba(0, 0, 0, 0.42), 0 2px 6px -1px rgba(0, 0, 0, 0.2)"
              : "inset 0 1px 0 rgba(255, 255, 255, 0.95), 0 12px 28px -10px rgba(15, 23, 42, 0.14), 0 2px 6px -1px rgba(15, 23, 42, 0.06)",
          }}
        >
          <svg
            width={16}
            height={16}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`shrink-0 ${
              isObsidian ? "text-neutral-300" : "text-neutral-600"
            }`}
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>

          <input
            ref={inputRef}
            type="text"
            data-exp-search="input"
            value={query}
            onFocus={() => {
              if (!expanded) updateExpanded(true);
            }}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder="Search outerwear, knits, lamps, chairs..."
            aria-label="Search categories"
            className={`min-w-0 flex-1 bg-transparent text-[13.5px] font-medium tracking-[-0.01em] outline-none placeholder:font-normal ${
              isObsidian
                ? "text-white placeholder:text-neutral-400"
                : "text-neutral-900 placeholder:text-neutral-600"
            }`}
          />

          {!expanded ? (
            <kbd
              className={`shrink-0 rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium ${
                isObsidian
                  ? "border-white/16 bg-white/10 text-neutral-200"
                  : "border-black/[0.12] bg-neutral-100 text-neutral-700"
              }`}
            >
              ⌘K
            </kbd>
          ) : (
            <div className="flex shrink-0 items-center gap-1.5">
              {query.length > 0 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleQueryChange("");
                    inputRef.current?.focus();
                  }}
                  className={`cursor-pointer rounded-full px-2 py-0.5 text-[11.5px] font-medium transition-colors ${
                    isObsidian
                      ? "text-neutral-300 hover:bg-white/10 hover:text-white"
                      : "text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950"
                  }`}
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                data-exp-search-toggle
                aria-label="Collapse search drawer"
                onClick={(e) => {
                  e.stopPropagation();
                  inputRef.current?.blur();
                  updateExpanded(false);
                }}
                className={`flex h-6 w-6 cursor-pointer items-center justify-center rounded-full transition-colors ${
                  isObsidian
                    ? "bg-white/12 text-neutral-200 hover:bg-white/20 hover:text-white"
                    : "bg-neutral-100 text-neutral-700 hover:bg-neutral-200/80 hover:text-neutral-950"
                }`}
              >
                <svg
                  width={12}
                  height={12}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.2}
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M18 6 6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
          )}
        </motion.div>

        {/* Expanded Category Showcase Drawer + Thumbnail Rail */}
        <AnimatePresence initial={false}>
          {expanded && (
            <motion.div
              key="search-drawer"
              initial={{ opacity: 0, y: -10, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.97 }}
              transition={layoutSpring}
              className="mt-3 w-full"
            >
              {/* Split Editorial Showcase Card */}
              <div
                className={`flex flex-col gap-6 rounded-[24px] border p-6 sm:flex-row sm:items-stretch ${
                  isObsidian
                    ? "border-white/16 bg-[#121319] text-white"
                    : "border-black/[0.12] bg-white text-neutral-900"
                }`}
                style={{
                  boxShadow: isObsidian
                    ? "inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 24px 52px -16px rgba(0, 0, 0, 0.48), 0 4px 12px -2px rgba(0, 0, 0, 0.24)"
                    : "inset 0 1px 0 rgba(255, 255, 255, 0.95), 0 22px 48px -16px rgba(15, 23, 42, 0.16), 0 4px 12px -2px rgba(15, 23, 42, 0.06)",
                }}
              >
                {/* Left Column (~48% width) */}
                <div className="flex w-full flex-col justify-between gap-4 sm:w-[48%]">
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeCat.id}
                      initial={{ opacity: 0, y: 6, filter: "blur(3px)" }}
                      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                      exit={{ opacity: 0, y: -4, filter: "blur(3px)" }}
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <h3
                        className={`text-[22px] font-semibold tracking-[-0.025em] ${
                          isObsidian ? "text-white" : "text-neutral-900"
                        }`}
                      >
                        {activeCat.title}
                      </h3>
                      <p
                        className={`mt-1.5 text-[13px] leading-relaxed ${
                          isObsidian ? "text-neutral-300" : "text-neutral-600"
                        }`}
                      >
                        {activeCat.description}
                      </p>
                    </motion.div>
                  </AnimatePresence>

                  {/* 3 Clickable Sub-Filter Pills */}
                  <div className="flex flex-wrap gap-1.5">
                    {activeCat.tags.map((tag) => {
                      const isTagActive = activeTag === tag.label;
                      return (
                        <button
                          key={tag.label}
                          type="button"
                          data-exp-search-tag={tag.label}
                          aria-pressed={isTagActive}
                          onClick={() =>
                            setActiveTag((prev) =>
                              prev === tag.label ? null : tag.label,
                            )
                          }
                          className={`cursor-pointer rounded-full border px-3 py-1.5 text-[12px] font-medium leading-none transition-colors ${
                            isTagActive
                              ? isObsidian
                                ? "border-white bg-white text-[#111114]"
                                : "border-[#111114] bg-[#111114] text-white"
                              : isObsidian
                                ? "border-white/16 bg-white/[0.08] text-neutral-200 hover:bg-white/[0.15]"
                                : "border-black/[0.12] bg-neutral-100 text-neutral-800 hover:bg-neutral-200/80"
                          }`}
                        >
                          {tag.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Browse Action Button */}
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={handleBrowseClick}
                      className={`group inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-[12.5px] font-medium tracking-[-0.01em] transition-colors ${
                        isObsidian
                          ? "bg-white text-[#111114] hover:bg-neutral-200"
                          : "bg-neutral-900 text-white hover:bg-neutral-800"
                      }`}
                    >
                      <span>Browse {activeCat.title}</span>
                      <span
                        aria-hidden="true"
                        className="transition-transform group-hover:translate-x-0.5"
                      >
                        →
                      </span>
                    </button>
                  </div>
                </div>

                {/* Right Column (~52% width) — Depth-Stacked Visual Deck */}
                <div className="flex w-full items-center justify-end pl-9 sm:w-[52%]">
                  <div className="relative aspect-[4/3] w-full">
                    {CATEGORIES.map((cat, idx) => {
                      // Compute deterministic stack depth relative to active category
                      const depth =
                        (idx - activeCatIndex + CATEGORIES.length) %
                        CATEGORIES.length;
                      const isActive = depth === 0;
                      const xOffset =
                        depth === 0
                          ? 0
                          : depth === 1
                            ? -14
                            : depth === 2
                              ? -26
                              : -36;
                      const scaleVal =
                        depth === 0
                          ? 1
                          : depth === 1
                            ? 0.93
                            : depth === 2
                              ? 0.86
                              : 0.8;
                      const zIdx = isActive ? 30 : 20 - depth * 4;
                      const opacityVal = isActive
                        ? 1
                        : depth === 1
                          ? 0.92
                          : depth === 2
                            ? 0.82
                            : 0.68;

                      return (
                        <motion.button
                          key={cat.id}
                          type="button"
                          aria-label={`View ${cat.title}`}
                          onClick={() => handleSelectCategory(idx)}
                          className={`absolute inset-0 overflow-hidden rounded-[18px] border outline-none ${
                            isObsidian
                              ? "border-white/18 focus-visible:ring-2 focus-visible:ring-white/30"
                              : "border-black/[0.12] focus-visible:ring-2 focus-visible:ring-neutral-900/25"
                          } ${
                            isActive ? "cursor-default" : "cursor-pointer"
                          }`}
                          style={{
                            transformOrigin: "left center",
                            zIndex: zIdx,
                            boxShadow: isActive
                              ? "0 18px 36px -12px rgba(15, 23, 42, 0.24), 0 2px 8px rgba(15, 23, 42, 0.08)"
                              : "0 10px 20px -10px rgba(15, 23, 42, 0.16)",
                          }}
                          animate={{
                            x: xOffset,
                            scale: scaleVal,
                            opacity: opacityVal,
                          }}
                          transition={DECK_SPRING}
                        >
                          <CategoryPhoto
                            src={cat.imageSrc}
                            alt={cat.title}
                            fallbackGradient={cat.fallbackGradient}
                            className="h-full w-full"
                          />
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 rounded-[18px]"
                            style={{
                              boxShadow:
                                "inset 0 0 0 1px rgba(255, 255, 255, 0.22)",
                            }}
                          />
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Bottom 4-Category Thumbnail Rail */}
              <div
                className={`mt-3 grid grid-cols-4 gap-1.5 rounded-[20px] border p-1.5 backdrop-blur-md ${
                  isObsidian
                    ? "border-white/16 bg-[#121319]/96"
                    : "border-black/[0.12] bg-[#F1F3F7]/96"
                }`}
                style={{
                  boxShadow: isObsidian
                    ? "inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 12px 28px -10px rgba(0, 0, 0, 0.40)"
                    : "inset 0 1px 0 rgba(255, 255, 255, 0.90), 0 10px 24px -10px rgba(15, 23, 42, 0.14)",
                }}
              >
                {CATEGORIES.map((cat, idx) => {
                  const isActive = idx === activeCatIndex;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      data-exp-search-cat={cat.id}
                      aria-pressed={isActive}
                      onClick={() => handleSelectCategory(idx)}
                      className={`relative flex cursor-pointer items-center gap-2.5 rounded-[14px] px-2.5 py-2 text-left outline-none ${
                        isObsidian
                          ? "focus-visible:ring-2 focus-visible:ring-white/25"
                          : "focus-visible:ring-2 focus-visible:ring-neutral-900/20"
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId={railLayoutId}
                          transition={layoutSpring}
                          className={`absolute inset-0 rounded-[14px] border ${
                            isObsidian
                              ? "border-white/20 bg-white/[0.11] shadow-[0_6px_16px_-6px_rgba(0,0,0,0.45)]"
                              : "border-black/[0.10] bg-white shadow-[0_4px_12px_-4px_rgba(15,23,42,0.12)]"
                          }`}
                        />
                      )}
                      <CategoryPhoto
                        src={cat.imageSrc}
                        alt=""
                        fallbackGradient={cat.fallbackGradient}
                        className={`relative z-10 h-[38px] w-[38px] shrink-0 rounded-xl border ${
                          isObsidian ? "border-white/14" : "border-black/[0.10]"
                        }`}
                      />
                      <div className="relative z-10 min-w-0">
                        <div
                          className={`truncate text-[12.5px] font-medium leading-tight tracking-[-0.01em] transition-colors ${
                            isObsidian
                              ? isActive
                                ? "text-white"
                                : "text-neutral-200"
                              : isActive
                                ? "text-neutral-950"
                                : "text-neutral-800"
                          }`}
                        >
                          {cat.title}
                        </div>
                        <div
                          className={`mt-0.5 font-mono text-[10.5px] leading-tight tabular-nums ${
                            isObsidian
                              ? isActive
                                ? "text-neutral-300"
                                : "text-neutral-400"
                              : "text-neutral-600"
                          }`}
                        >
                          {String(cat.totalCount).padStart(2, "0")} items
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Quiet inline confirmation toast */}
        <AnimatePresence>
          {browseToast && (
            <motion.div
              key={browseToast}
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.97 }}
              transition={{ duration: 0.18 }}
              className={`pointer-events-none absolute -bottom-11 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-[12px] font-medium backdrop-blur-md ${
                isObsidian
                  ? "border-white/18 bg-[#121319]/96 text-white shadow-[0_10px_24px_-6px_rgba(0,0,0,0.45)]"
                  : "border-black/[0.12] bg-white/96 text-neutral-900 shadow-[0_8px_20px_-6px_rgba(15,23,42,0.16)]"
              }`}
            >
              {browseToast}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
