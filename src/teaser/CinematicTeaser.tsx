import React from "react";
import {
  AbsoluteFill,
  Audio,
  Img,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
} from "remotion";
import { fonts } from "../fonts";

// Cinematic teaser — CR-006. Vertical 1080x1920 horror Short rendered
// from the same inputs as the ffmpeg teaser (beat window, scene images,
// whisper captions) but with actual cinema language instead of a static
// frame:
//   - nothing on screen is ever motionless (anti-PPT discipline from
//     the video-shotcraft research: constant ultra-slow parallax drift)
//   - ONE crash-zoom punch per teaser, on the window's tension beat
//     (restraint: <=1 use of a motion language per film)
//   - karaoke word reveal driven by committed whisper timings
//   - horror grade: cold desaturation, vignette, grain, sparse flicker,
//     pull-back-darken ending (shotcraft's pull-back-isolation, lite)
//   - horror-drone bed under the narration (long-form already does
//     this; the ffmpeg teasers never had it)

export type TeaserWord = { w: string; start: number; end: number };
export type TeaserBeatSpec = {
  index: number;
  startFrame: number; // absolute, in the teaser timeline
  durationFrames: number;
  durationSec: number;
  image: string; // staticFile-relative path
  words: TeaserWord[]; // beat-relative seconds
  punch: boolean;
};
export type TeaserSpan = {
  image: string;
  startFrame: number;
  endFrame: number;
  seed: number;
};
export type CinematicTeaserProps = {
  slug: string;
  spans: TeaserSpan[];
  beats: TeaserBeatSpec[];
  audioPath: string; // pre-concat mp3, staticFile-relative
  totalFrames: number;
};

const FPS = 30;
const XFADE = 10; // scene crossfade frames

// Deterministic seeded pseudo-random — zero true randomness anywhere,
// renders must be frame-identical across retries.
const seeded = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// ---------- atmosphere layers ----------

const Grain: React.FC = () => {
  const frame = useCurrentFrame();
  // Tile-shift a turbulence SVG by a seeded offset per frame — reads as
  // film grain without any video noise asset. Keep opacity low: grain
  // should be felt, not seen.
  const ox = Math.floor(seeded(frame) * 120);
  const oy = Math.floor(seeded(frame + 999) * 120);
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>`;
  const url = `data:image/svg+xml;base64,${btoa(svg)}`;
  return (
    <AbsoluteFill
      style={{
        backgroundImage: `url("${url}")`,
        backgroundPosition: `${ox}px ${oy}px`,
        opacity: 0.055,
        mixBlendMode: "overlay",
      }}
    />
  );
};

const Vignette: React.FC = () => (
  <AbsoluteFill
    style={{
      background:
        "radial-gradient(ellipse 72% 62% at 50% 44%, transparent 52%, rgba(0,0,0,0.55) 100%)",
    }}
  />
);

// Sparse brightness flicker — a struggling-lamp feel. Long quiet
// stretches, occasional 2-5 frame dips of a few percent. Seeded per
// frame so every render is identical.
const Flicker: React.FC = () => {
  const frame = useCurrentFrame();
  const cell = Math.floor(frame / 3);
  const r = seeded(cell * 7);
  const dip = r > 0.985 ? 0.10 : r > 0.955 ? 0.05 : 0;
  return (
    <AbsoluteFill style={{ backgroundColor: "black", opacity: dip }} />
  );
};

// ---------- scene span with parallax + punch ----------

const SceneSpan: React.FC<{ span: TeaserSpan; punchLocalFrame: number | null }> = ({
  span,
  punchLocalFrame,
}) => {
  // useCurrentFrame() inside the parent <Sequence> is already
  // span-local — do NOT subtract startFrame again.
  const frame = useCurrentFrame();
  const len = Math.max(1, span.endFrame - span.startFrame);
  const local = frame;

  // Ultra-slow constant drift — direction seeded per span so consecutive
  // spans never share a motion vector. Scale range stays inside the
  // overscan crop so edges never show.
  const dir = seeded(span.seed) > 0.5 ? 1 : -1;
  const driftX = (seeded(span.seed + 1) - 0.5) * 26;
  const driftY = (seeded(span.seed + 2) - 0.5) * 34;
  const scale = interpolate(local, [0, len], [1.06, 1.13], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const x = interpolate(local, [0, len], [0, driftX], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const y = interpolate(local, [0, len], [0, driftY * dir], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  // Crash-zoom punch: +10% scale jolt over 6 frames, release over 14.
  // Once per teaser — the tension beat's first frames.
  let punchScale = 0;
  if (punchLocalFrame != null) {
    const d = frame - punchLocalFrame;
    if (d >= 0 && d < 6) punchScale = interpolate(d, [0, 6], [0, 0.1]);
    else if (d >= 6 && d < 20)
      punchScale = interpolate(d, [6, 20], [0.1, 0.03]);
    else if (d >= 20) punchScale = 0.03;
  }

  // Crossfade in at span start (the first span of the teaser hard-cuts
  // in — a fade-from-black costs the first second of retention).
  const fadeIn =
    span.startFrame < 2
      ? 1
      : interpolate(local, [0, XFADE], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });

  return (
    <AbsoluteFill style={{ opacity: fadeIn }}>
      <Img
        src={staticFile(span.image)}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          transform: `scale(${scale + punchScale}) translate(${x}px, ${y}px)`,
          filter: "saturate(0.72) brightness(0.88) contrast(1.06)",
        }}
      />
    </AbsoluteFill>
  );
};

// ---------- karaoke captions ----------

// Group words into readable lines of <=maxChars, keep whisper timing.
function linesFromWords(words: TeaserWord[], maxChars = 24) {
  const lines: { words: TeaserWord[]; start: number; end: number }[] = [];
  let cur: TeaserWord[] = [];
  let len = 0;
  for (const w of words) {
    if (len + w.w.length > maxChars && cur.length) {
      lines.push({ words: cur, start: cur[0].start, end: cur[cur.length - 1].end });
      cur = [];
      len = 0;
    }
    cur.push(w);
    len += w.w.length + 1;
  }
  if (cur.length)
    lines.push({ words: cur, start: cur[0].start, end: cur[cur.length - 1].end });
  return lines;
}

const BeatCaptions: React.FC<{ beat: TeaserBeatSpec }> = ({ beat }) => {
  // Frame inside the parent <Sequence> is already beat-local.
  const frame = useCurrentFrame();
  const t = frame / FPS; // beat-relative seconds
  const lines = linesFromWords(beat.words);
  const active = lines.find((l) => t >= l.start - 0.15 && t <= l.end + 0.35);
  if (!active) return null;

  const lineIn = Math.max(0, Math.floor((active.start - 0.15) * FPS));
  const rise = interpolate(frame, [lineIn, lineIn + 5], [10, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const opacity = interpolate(frame, [lineIn, lineIn + 4], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div
      style={{
        position: "absolute",
        left: 60,
        right: 60,
        bottom: 300,
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        gap: "0 14px",
        transform: `translateY(${rise}px)`,
        opacity,
      }}
    >
      {active.words.map((w, i) => {
        const spoken = t >= w.start - 0.05;
        const current = t >= w.start - 0.05 && t < w.end + 0.08;
        return (
          <span
            key={i}
            style={{
              fontFamily: fonts.sans,
              fontWeight: 800,
              fontSize: 54,
              color: current ? "#ffd9a0" : "#f2ede4",
              opacity: spoken ? 1 : 0.28,
              textShadow:
                "0 2px 14px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,0.9)",
              transform: current ? "scale(1.09)" : "scale(1)",
              transition: "none",
            }}
          >
            {w.w}
          </span>
        );
      })}
    </div>
  );
};

// ---------- main composition ----------

export const CinematicTeaser: React.FC<CinematicTeaserProps> = ({
  spans,
  beats,
  audioPath,
  totalFrames,
}) => {
  const frame = useCurrentFrame();

  const punchBeat = beats.find((b) => b.punch);
  const punchFrame = punchBeat ? punchBeat.startFrame + 2 : null;

  // Pull-back-isolation ending: final 45 frames drift back and the world
  // darkens — the story's last image hangs alone in the dark.
  const ENDING = 45;
  const endStart = totalFrames - ENDING;
  const pullback = interpolate(frame, [endStart, totalFrames], [1, 0.93], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const endDarken = interpolate(frame, [endStart, totalFrames], [0, 0.45], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill style={{ backgroundColor: "#050607", overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          transform: `scale(${pullback})`,
          transformOrigin: "50% 46%",
        }}
      >
        {spans.map((span, i) => (
          <Sequence
            key={i}
            from={span.startFrame}
            // Outgoing spans linger XFADE frames past their end so the
            // incoming span's fade-in happens OVER the previous image —
            // a real crossfade, not a fade-from-black.
            durationInFrames={Math.max(1, span.endFrame - span.startFrame) + (i < spans.length - 1 ? XFADE : 0)}
          >
            <SceneSpan
              span={span}
              punchLocalFrame={
                punchFrame != null && punchFrame >= span.startFrame && punchFrame < span.endFrame
                  ? punchFrame - span.startFrame
                  : null
              }
            />
          </Sequence>
        ))}
        <Vignette />
        <Flicker />
        {beats.map((beat) => (
          <Sequence
            key={beat.index}
            from={beat.startFrame}
            durationInFrames={beat.durationFrames}
          >
            <BeatCaptions beat={beat} />
          </Sequence>
        ))}
      </AbsoluteFill>
      <Grain />
      <AbsoluteFill style={{ backgroundColor: "black", opacity: endDarken }} />
      <Audio src={staticFile(audioPath)} />
      <Audio loop src={staticFile("audio/bgm/horror-drone.mp3")} volume={0.09} />
    </AbsoluteFill>
  );
};
