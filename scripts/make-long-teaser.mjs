// Builds a ~50s vertical teaser (1080x1920) for a long-form episode:
// the episode's hook image as a blurred-fill background + the first
// beats of committed narration audio, faded out. Pure ffmpeg — no
// Remotion, no TTS, so it runs fine on CI where Edge TTS is blocked.
//
// Variant 2 ("climax cut") builds a second, different Short from the
// mid-episode beats (~55% in) with that beat's scene image.
// Variant 3 ("hồi kết" / final-act cut) opens at ~85% — the reckoning
// window — tripling the Shorts inventory per episode.
// Variant 1 got a cold open (2026-12-02): the ~75% "punch" beat + its
// scene still lead the Short for its duration before the normal
// beats-0 cut — the first 3s decide the swipe, and 6/9 uploads sat
// under 15% avg viewed because beat-0 opens with a slower setup line.
// 75% keeps the open distinct from v2's 55% and v3's 85% windows so the
// three Shorts from one episode never share a first frame.
//
// Usage: node scripts/make-long-teaser.mjs <slug> [variant=1]
// Output: out/teaser-<slug>.mp4 / out/teaserN-<slug>.mp4
//         → uploaded by upload-long-teaser.mjs

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { findFfmpeg } from "./lib/ffmpeg.mjs";
import { probeDurationSeconds } from "./lib/audio-probe.mjs";

const slug = process.argv[2];
const variant = Math.max(1, Number(process.argv[3] || 1));
if (!slug) {
  console.error("Usage: node scripts/make-long-teaser.mjs <episode-slug> [variant=1]");
  process.exit(1);
}

const TARGET_SEC = 50;
const repoRoot = path.join(import.meta.dirname, "..");

const episodeFile = path.join(repoRoot, "src", "suckhoe", "long-form", `${slug}.json`);
const episode = (await import(pathToFileURL(episodeFile), { with: { type: "json" } })).default;
if (!episode.beats.every((b) => b.speaker === "narrator")) {
  console.error(`"${slug}" is not a narrator story episode — teasers are story-only.`);
  process.exit(1);
}

// Window per variant: v2 ~55% (climax), v3 ~85% (final act) — arcs
// escalate toward the end, keep >=4-5 beats for a usable tail.
const startBeat =
  variant === 3
    ? Math.min(Math.floor(episode.beats.length * 0.85), Math.max(0, episode.beats.length - 4))
    : variant > 1
      ? Math.min(Math.floor(episode.beats.length * 0.55), Math.max(0, episode.beats.length - 5))
      : 0;

const imgDir = path.join(repoRoot, "public", "images", "suckhoe-long", slug);
const sceneMap = episode.sceneImages || episode.images || {};
// CR-004 lever 4 ("punch" opening visual): lead with the punch beat's
// scene still instead of hook.jpg — visual novelty in the feed without
// the context-free audio rewind that made cold-open fail distribution.
let punchImg = null;
try {
  const expCfg = JSON.parse(readFileSync(path.join(repoRoot, "experiment-config.json"), "utf8"));
  if (variant === 1 && expCfg.openingVisual === "punch") {
    const pb = Math.min(Math.floor(episode.beats.length * 0.75), episode.beats.length - 1);
    const ref = sceneMap[episode.beats[pb]?.scene];
    if (ref) punchImg = path.join(repoRoot, "public", ref);
  }
} catch {}
const imgCandidates = [
  // Climax cut leads with the window beats' own scene images so the
  // second Short looks different from the first (same hook.jpg twice
  // reads as a repost in the feed).
  ...(variant > 1
    ? episode.beats
        .slice(startBeat)
        .map((b) => sceneMap[b.scene])
        .filter(Boolean)
        .map((p) => path.join(repoRoot, "public", p))
    : []),
  ...(punchImg ? [punchImg] : []),
  path.join(imgDir, "hook.jpg"),
  path.join(imgDir, "thumb.jpg"),
  ...Object.values(sceneMap).map((p) =>
    path.join(repoRoot, "public", p)),
];
const hookPath = imgCandidates.find((f) => existsSync(f));
if (!hookPath) {
  console.error(`Missing hero image for ${slug} (tried ${imgCandidates.length} paths)`);
  process.exit(1);
}

const audioDir = path.join(repoRoot, "public", "audio", "suckhoe-long", slug);
const beats = [];
let total = 0;
for (let i = startBeat; i < episode.beats.length; i++) {
  const f = path.join(audioDir, `beat-${i}.mp3`);
  if (!existsSync(f)) break;
  const d = probeDurationSeconds(f) ?? 0;
  beats.push({ file: f, sec: d });
  total += d;
  // Take one extra beat past the target so the fade doesn't land
  // mid-word right at the cap — atrim cuts it anyway.
  if (total >= TARGET_SEC) break;
}
if (!beats.length) {
  console.error(`No committed beat audio under ${audioDir}`);
  process.exit(1);
}
console.log(`Teaser audio: ${beats.length} beats, ~${total.toFixed(1)}s -> capped at ${TARGET_SEC}s`);

// Cold open (variant 1): the ~75% punch beat's own scene still + mp3
// play before the normal beats-0 cut. DISABLED 2026-12-05 — the
// cold-open cohort (dan-oc-den teasers, Dec 3-4) coincided exactly
// with a distribution collapse: new uploads got 1-9 impressions vs
// thousands before, because an 18s context-free climax line reads as
// noise in the first 2s and the swipe-away kills the test batch. Gate
// behind COLD_OPEN=1 so the lever can be re-tested deliberately.
let coldSeg = null;
if (variant === 1 && process.env.COLD_OPEN === "1") {
  const pb = Math.min(
    Math.floor(episode.beats.length * 0.75),
    episode.beats.length - 1,
  );
  const mp3 = path.join(audioDir, `beat-${pb}.mp3`);
  const sceneRef = episode.sceneImages?.[episode.beats[pb]?.scene];
  const img = sceneRef ? path.join(repoRoot, "public", sceneRef) : null;
  if (existsSync(mp3) && img && existsSync(img)) {
    coldSeg = { img, mp3, sec: probeDurationSeconds(mp3) ?? 0 };
  }
  if (coldSeg?.sec) {
    console.log(`Cold open: beat ${pb} (${coldSeg.sec.toFixed(1)}s) -> ${path.basename(img)}`);
  }
}

const outDir = path.join(repoRoot, "out");
await mkdir(outDir, { recursive: true });
const outPath = path.join(
  outDir,
  `teaser${variant > 1 ? variant : ""}-${slug}.mp4`,
);

const ffmpeg = findFfmpeg();
if (!ffmpeg) {
  console.error("No runnable ffmpeg found (FFMPEG_BIN / PATH / remotion bundle).");
  process.exit(1);
}

const sceneFilter = (src, tag) =>
  `${src}scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=16:3[bg${tag}];` +
  `${src}scale=1080:-2:force_original_aspect_ratio=decrease[fg${tag}];` +
  `[bg${tag}][fg${tag}]overlay=(W-w)/2:(H-h)/2[ov${tag}]`;

const fadeStart = TARGET_SEC - 3;
let inputs, filter;
if (coldSeg) {
  // Inputs: 0 = punch image, 1 = hook image, 2 = punch mp3, 3..N = beats.
  inputs = ["-loop", "1", "-i", coldSeg.img, "-loop", "1", "-i", hookPath, "-i", coldSeg.mp3];
  for (const b of beats) inputs.push("-i", b.file);
  const audioIns = beats.map((_, i) => `[${i + 3}:a]`).join("");
  filter = [
    `[2:a]${audioIns}concat=n=${beats.length + 1}:v=0:a=1[ca]`,
    `[ca]atrim=0:${TARGET_SEC},afade=t=out:st=${fadeStart}:d=3[aout]`,
    sceneFilter("[0:v]", "C"),
    // concat() rejects inputs with mismatched pix_fmt/fps/timebase —
    // the two stills decode differently (yuvj444p vs yuv420p), which
    // killed every cold-open build on CI (-22 Invalid argument).
    `[ovC]trim=0:${coldSeg.sec},setpts=PTS-STARTPTS,format=yuv420p,fps=30,settb=AVTB,setsar=1[v1]`,
    sceneFilter("[1:v]", "H"),
    `[ovH]setpts=PTS-STARTPTS,format=yuv420p,fps=30,settb=AVTB,setsar=1[v2]`,
    `[v1][v2]concat=n=2:v=1[v]`,
  ].join(";");
} else {
  // Inputs: 0 = hook image (looped), 1..N = beat mp3s.
  inputs = ["-loop", "1", "-i", hookPath];
  for (const b of beats) inputs.push("-i", b.file);
  const audioIns = beats.map((_, i) => `[${i + 1}:a]`).join("");
  filter = [
    `${audioIns}concat=n=${beats.length}:v=0:a=1[ca]`,
    `[ca]atrim=0:${TARGET_SEC},afade=t=out:st=${fadeStart}:d=3[aout]`,
    sceneFilter("[0:v]", "H"),
    `[ovH]setpts=PTS-STARTPTS[v]`,
  ].join(";");
}

execFileSync(
  ffmpeg,
  [
    "-y",
    ...inputs,
    "-filter_complex", filter,
    "-map", "[v]",
    "-map", "[aout]",
    "-t", String(TARGET_SEC),
    "-c:v", "libx264",
    "-preset", "veryfast",
    "-crf", "21",
    "-pix_fmt", "yuv420p",
    "-r", "30",
    "-c:a", "aac",
    "-b:a", "192k",
    "-movflags", "+faststart",
    outPath,
  ],
  { stdio: "inherit" }
);

console.log(`Teaser written: ${outPath}`);
