import type { ComponentType } from "react";
import RadialOrbitalFabExperiment, {
  type ExperimentStageProps,
} from "@/experiments/01-radial-orbital-fab";
import InteractiveFolderPeekExperiment from "@/experiments/02-interactive-folder-peek";
import FluidMorphingIslandExperiment from "@/experiments/03-fluid-morphing-island";
import TactileCardDeckExperiment from "@/experiments/04-tactile-card-deck";
import MagneticDockExperiment from "@/experiments/05-magnetic-dock";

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
  {
    id: "02",
    slug: "interactive-folder-peek",
    title: "Interactive Folder Peek",
    subtitle:
      "3D perspective folder flap with fanned card physics, neighbor repulsion, and tactile inspection.",
    date: "Dec 2026",
    tags: ["3D Perspective", "Spring Fan", "Hover Physics"],
    stageBg: "#F3F4F7",
    component: InteractiveFolderPeekExperiment,
  },
  {
    id: "03",
    slug: "fluid-morphing-island",
    title: "Fluid Morphing Island",
    subtitle:
      "Dynamic pill-to-card layout morphing across confirm, live telemetry, success, and error states.",
    date: "Dec 2026",
    tags: ["Layout Physics", "State Machine", "Micro-UI"],
    stageBg: "#F5F6FA",
    component: FluidMorphingIslandExperiment,
  },
  {
    id: "04",
    slug: "tactile-card-deck",
    title: "Tactile Card Deck",
    subtitle:
      "Spring-weighted card peel, real-time depth scaling, and velocity fling-to-back physics.",
    date: "Dec 2026",
    tags: ["Drag Physics", "Depth Stack", "Velocity Fling"],
    stageBg: "#F3F4F8",
    component: TactileCardDeckExperiment,
  },
  {
    id: "05",
    slug: "magnetic-dock",
    title: "Magnetic Dock",
    subtitle:
      "Zero-rerender Gaussian proximity magnification, spring launch bounce, and floating glass labels.",
    date: "Dec 2026",
    tags: ["Proximity Math", "useMotionValue", "Spring Dock"],
    stageBg: "#F2F4F8",
    component: MagneticDockExperiment,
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
