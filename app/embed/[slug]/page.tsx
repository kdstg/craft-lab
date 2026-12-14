import { Suspense, createElement } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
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
  if (!meta) return { title: "Embed Not Found" };
  return {
    title: `${meta.title} — Craft Lab Embed`,
    description: meta.subtitle,
  };
}

async function EmbedExperimentContent({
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
      className="flex h-screen w-screen items-center justify-center overflow-hidden"
      style={{ backgroundColor: meta.stageBg }}
    >
      {createElement(experimentComponent, { mode: "embed" })}
    </main>
  );
}

export default function EmbedExperimentPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense fallback={<main className="h-screen w-screen bg-[#F4F5F9]" />}>
      <EmbedExperimentContent params={params} />
    </Suspense>
  );
}
