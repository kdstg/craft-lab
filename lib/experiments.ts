import type { ComponentType } from "react";
import RadialOrbitalFabExperiment, {
  type ExperimentStageProps,
} from "@/experiments/01-radial-orbital-fab";

export interface ExperimentMeta {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  date: string;
  tags: string[];
  stageBg: string; // e.g. "#F4F5F9"
}

export interface ExperimentRegistryEntry extends ExperimentMeta {
  component: ComponentType<ExperimentStageProps>;
}

export const EXPERIMENTS: ExperimentRegistryEntry[] = [
  {
    id: "01",
    slug: "radial-orbital-fab",
    title: "Radial Orbital FAB",
    subtitle:
      "Polar spring burst, orbital arc repulsion, and tactile confirmation choreography.",
    date: "Dec 2026",
    tags: ["Polar Math", "Spring Physics", "Micro-Interaction"],
    stageBg: "#F4F5F9",
    component: RadialOrbitalFabExperiment,
  },
];

export const EXPERIMENT_METAS: ExperimentMeta[] = EXPERIMENTS.map(
  ({ id, slug, title, subtitle, date, tags, stageBg }) => ({
    id,
    slug,
    title,
    subtitle,
    date,
    tags,
    stageBg,
  }),
);

export function getExperimentMeta(slug: string): ExperimentMeta | undefined {
  return EXPERIMENT_METAS.find((exp) => exp.slug === slug);
}

export function getExperimentComponent(
  slug: string,
): ComponentType<ExperimentStageProps> | undefined {
  return EXPERIMENTS.find((exp) => exp.slug === slug)?.component;
}
