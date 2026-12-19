import type { ComponentType } from "react";
import RadialOrbitalFabExperiment, {
  type ExperimentStageProps,
} from "@/experiments/01-radial-orbital-fab";
import InteractiveFolderPeekExperiment from "@/experiments/02-interactive-folder-peek";
import FluidMorphingIslandExperiment from "@/experiments/03-fluid-morphing-island";
import TactileCardDeckExperiment from "@/experiments/04-tactile-card-deck";
import MagneticDockExperiment from "@/experiments/05-magnetic-dock";
import CategoryCommandSearchExperiment from "@/experiments/06-category-command-search";
import ChromaticLightingWheelExperiment from "@/experiments/07-chromatic-lighting-wheel";
import KineticCollectionIndexExperiment from "@/experiments/08-kinetic-collection-index";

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
    title: "Radial Menu",
    subtitle: "Corner action button with orbital spring burst and hover repulsion.",
    date: "Dec 2026",
    tags: ["Polar Math", "Spring Physics", "Micro-Interaction"],
    stageBg: "#F4F5F9",
    component: RadialOrbitalFabExperiment,
  },
  {
    id: "02",
    slug: "interactive-folder-peek",
    title: "Folder Peek",
    subtitle:
      "Tilting folder flap with fanned photo cards and click-to-inspect preview.",
    date: "Dec 2026",
    tags: ["3D Perspective", "Spring Fan", "Hover Physics"],
    stageBg: "#F3F4F7",
    component: InteractiveFolderPeekExperiment,
  },
  {
    id: "03",
    slug: "fluid-morphing-island",
    title: "Status Pill",
    subtitle:
      "Dynamic pill morphing across confirm, live deploy, success, and retry states.",
    date: "Dec 2026",
    tags: ["Layout Physics", "State Machine", "Micro-UI"],
    stageBg: "#F5F6FA",
    component: FluidMorphingIslandExperiment,
  },
  {
    id: "04",
    slug: "tactile-card-deck",
    title: "Card Stack",
    subtitle:
      "Draggable photo deck with depth scaling and velocity fling-to-back.",
    date: "Dec 2026",
    tags: ["Drag Physics", "Depth Stack", "Velocity Fling"],
    stageBg: "#F3F4F8",
    component: TactileCardDeckExperiment,
  },
  {
    id: "05",
    slug: "magnetic-dock",
    title: "App Dock",
    subtitle:
      "Proximity magnification bar with dynamic elevation shadows and launch bounce.",
    date: "Dec 2026",
    tags: ["Proximity Math", "useMotionValue", "Spring Dock"],
    stageBg: "#F2F4F8",
    component: MagneticDockExperiment,
  },
  {
    id: "06",
    slug: "category-command-search",
    title: "Category Search",
    subtitle:
      "Expandable search bar with live category filtering and stacked photo deck.",
    date: "Dec 2026",
    tags: ["Command UI", "Stacked Deck", "Layout Physics"],
    stageBg: "#F4F5F8",
    component: CategoryCommandSearchExperiment,
  },
  {
    id: "07",
    slug: "chromatic-lighting-wheel",
    title: "Light Dial",
    subtitle:
      "Vertical detent wheel that shifts studio color temperature as you scroll.",
    date: "Dec 2026",
    tags: ["Gesture Dial", "Chromatic Shift", "Detent Physics"],
    stageBg: "#F7F8FA",
    component: ChromaticLightingWheelExperiment,
  },
  {
    id: "08",
    slug: "kinetic-collection-index",
    title: "Collection Reel",
    subtitle: "Editorial category list driving a continuous vertical filmstrip.",
    date: "Dec 2026",
    tags: ["Filmstrip Reel", "Velocity Stretch", "Dual Theme"],
    stageBg: "#0D0E12",
    component: KineticCollectionIndexExperiment,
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
