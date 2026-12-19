import type { CSSProperties } from "react";

export type EmbedStageId =
  | "light"
  | "dark"
  | "ios-daylight"
  | "macos-daylight"
  | "macos-mist";

export function parseEmbedStage(raw: string | null): EmbedStageId | null {
  if (
    raw === "light" ||
    raw === "dark" ||
    raw === "ios-daylight" ||
    raw === "macos-daylight" ||
    raw === "macos-mist"
  ) {
    return raw;
  }
  return null;
}

export function getEmbedStageStyle(
  stage: EmbedStageId | null,
): CSSProperties | undefined {
  if (!stage) return undefined;

  if (stage === "light") {
    return {
      backgroundColor: "#F3F5F8",
      backgroundImage:
        "radial-gradient(ellipse 80% 60% at 50% 35%, #FFFFFF 0%, #ECEFF4 100%)",
    };
  }

  if (stage === "dark") {
    return {
      backgroundColor: "#0A0B0F",
      backgroundImage:
        "radial-gradient(ellipse 75% 55% at 50% 42%, #1B1E27 0%, #0A0B0F 100%)",
    };
  }

  if (stage === "ios-daylight") {
    return {
      backgroundColor: "#F8FAFF",
      backgroundImage: [
        "radial-gradient(ellipse 68% 54% at 50% 42%, rgba(248, 250, 255, 0.96) 0%, rgba(248, 250, 255, 0) 70%)",
        "radial-gradient(ellipse 64% 58% at 20% 24%, rgba(200, 226, 255, 0.92) 0%, rgba(200, 226, 255, 0) 68%)",
        "radial-gradient(ellipse 64% 56% at 82% 28%, rgba(220, 227, 255, 0.88) 0%, rgba(220, 227, 255, 0) 68%)",
        "radial-gradient(ellipse 82% 40% at 50% 96%, rgba(253, 232, 216, 0.92) 0%, rgba(253, 232, 216, 0) 72%)",
        "linear-gradient(165deg, #EEF4FF 0%, #F8FAFF 48%, #FDF2EA 100%)",
      ].join(", "),
    };
  }

  if (stage === "macos-daylight") {
    return {
      backgroundColor: "#E8F1FC",
      backgroundImage: [
        "radial-gradient(ellipse 86% 42% at 50% 92%, rgba(249, 222, 201, 0.94) 0%, rgba(249, 222, 201, 0.3) 56%, transparent 78%)",
        "radial-gradient(ellipse 72% 52% at 24% 34%, rgba(185, 217, 250, 0.92) 0%, transparent 68%)",
        "radial-gradient(ellipse 68% 52% at 78% 42%, rgba(213, 220, 244, 0.88) 0%, transparent 66%)",
        "radial-gradient(ellipse 56% 42% at 50% 54%, rgba(232, 241, 252, 0.95) 0%, transparent 68%)",
        "linear-gradient(180deg, #B9D9FA 0%, #E8F1FC 44%, #D5DCF4 72%, #F9DEC9 100%)",
      ].join(", "),
    };
  }

  // macos-mist
  return {
    backgroundColor: "#E2E8F0",
    backgroundImage: [
      "radial-gradient(ellipse 68% 58% at 50% 34%, #FFFFFF 0%, rgba(255, 255, 255, 0) 72%)",
      "linear-gradient(180deg, #F1F4F8 0%, #E2E8F0 100%)",
    ].join(", "),
  };
}
