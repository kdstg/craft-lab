import { Suspense, createElement } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LabShell } from "@/components/lab-shell";
import {
  EXPERIMENT_METAS,
  EXPERIMENTS,
  getExperimentComponent,
  getExperimentMeta,
} from "@/lib/experiments";

export function generateStaticParams() {
  return EXPERIMENTS.map((exp) => ({ slug: exp.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const meta = getExperimentMeta(slug);
  if (!meta) return { title: "Experiment Not Found — Craft Lab" };
  return {
    title: `${meta.id} · ${meta.title} — Craft Lab`,
    description: meta.subtitle,
  };
}

async function LabExperimentContent({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const meta = getExperimentMeta(slug);
  const experimentComponent = getExperimentComponent(slug);

  if (!meta || !experimentComponent) {
    notFound();
  }

  return (
    <main
      className="relative flex min-h-screen w-full items-center justify-center overflow-hidden"
      style={{ backgroundColor: meta.stageBg }}
    >
      <LabShell experiment={meta} experiments={EXPERIMENT_METAS} />
      <div className="relative flex h-screen w-full items-center justify-center">
        {createElement(experimentComponent, { mode: "lab" })}
      </div>
    </main>
  );
}

export default function LabExperimentPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<main className="min-h-screen w-full bg-[#F4F5F9]" />}>
      <LabExperimentContent params={params} />
    </Suspense>
  );
}
