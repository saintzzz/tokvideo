import React from "react";
import { CalculateMetadataFunction, Composition } from "remotion";
import { CinematicTeaser, CinematicTeaserProps } from "./CinematicTeaser";

// Single input-props-driven composition — the build script
// (scripts/render-cinematic-teaser.mjs) assembles the full beat/span
// spec and passes it via --props, so one composition serves every
// episode and variant.
const FPS = 30;

const calculateMetadata: CalculateMetadataFunction<CinematicTeaserProps> = async ({
  props,
}) => {
  return {
    durationInFrames: props.totalFrames,
    fps: FPS,
    width: 1080,
    height: 1920,
  };
};

export const CinematicTeaserComposition: React.FC = () => {
  return (
    <Composition
      id="CinematicTeaser"
      component={CinematicTeaser}
      durationInFrames={1500}
      fps={FPS}
      width={1080}
      height={1920}
      defaultProps={{
        slug: "preview",
        spans: [],
        beats: [],
        audioPath: "",
        totalFrames: 1500,
      }}
      calculateMetadata={calculateMetadata}
    />
  );
};
