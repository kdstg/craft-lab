import Link from "next/link";
import { EXPERIMENTS } from "@/lib/experiments";

export default function HomePage() {
  const countLabel = `${String(EXPERIMENTS.length).padStart(2, "0")} ${
    EXPERIMENTS.length === 1 ? "experiment" : "experiments"
  }`;

  return (
    <main className="mx-auto w-full max-w-[1040px] px-6 py-16">
      <header className="mb-12 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-medium tracking-[-0.025em] text-neutral-900">
            Craft Lab
          </h1>
          <p className="text-[15px] leading-relaxed text-neutral-500">
            Interactive UI experiments, spring physics &amp; micro-interactions.
          </p>
        </div>

        <span className="inline-flex w-fit items-center rounded-full border border-black/[0.06] bg-white px-3 py-1 font-mono text-[12px] font-medium tabular-nums text-neutral-600 shadow-[0_2px_8px_-4px_rgba(15,23,42,0.08)]">
          {countLabel}
        </span>
      </header>

      <section
        aria-label="Experiments"
        className="grid grid-cols-1 gap-6 md:grid-cols-2"
      >
        {EXPERIMENTS.map((exp) => {
          const ExperimentComponent = exp.component;

          return (
            <article
              key={exp.slug}
              className="group flex flex-col rounded-[22px] border border-black/[0.06] bg-white p-3 shadow-[0_8px_30px_-14px_rgba(15,23,42,0.08)] transition-shadow hover:shadow-[0_14px_38px_-14px_rgba(15,23,42,0.12)]"
            >
              {/* Live interactive preview window */}
              <div
                className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-2xl border border-black/[0.04]"
                style={{ backgroundColor: exp.stageBg }}
              >
                <ExperimentComponent mode="preview" />
              </div>

              {/* Card footer bar */}
              <div className="flex flex-col gap-3.5 px-3 pb-3 pt-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-[15px] font-medium tracking-[-0.015em] text-neutral-900">
                      <span className="mr-1.5 font-mono text-[13px] tabular-nums text-neutral-400">
                        {exp.id} ·
                      </span>
                      {exp.title}
                    </h2>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-neutral-500">
                      {exp.subtitle}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-neutral-400">
                    {exp.date}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {exp.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-neutral-100 px-2.5 py-1 text-[11.5px] font-medium leading-none text-neutral-600"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>

                  <Link
                    href={`/lab/${exp.slug}`}
                    className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[12.5px] font-medium tracking-[-0.01em] text-neutral-700 transition-colors hover:bg-neutral-100 hover:text-neutral-950"
                  >
                    <span>Open Lab</span>
                    <span
                      aria-hidden="true"
                      className="transition-transform group-hover:translate-x-0.5"
                    >
                      →
                    </span>
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </section>
    </main>
  );
}
