// CR-006: builds a cinematic teaser Short via Remotion and writes the
// SAME output contract as make-long-teaser.mjs
// (out/teaser[N]-<slug>.mp4) so upload/pin/ledger are untouched.
//
// Pipeline: episode JSON + committed beat mp3s + committed whisper
// caption JSONs -> beat window (identical formulas to the ffmpeg
// teaser) -> contiguous-image spans -> props JSON -> remotion render.
// Audio is pre-concatenated with the same concat/atrim/afade chain as
// the ffmpeg teaser so the sound contract is bit-comparable.
//
// FALLBACK: any failure before a verified output file triggers the
// ffmpeg builder — a teaser-ahead slot must never burn because the
// cinematic path crashed.
//
// Usage: node scripts/render-cinematic-teaser.mjs <slug> [variant=1]

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { findFfmpeg } from "./lib/ffmpeg.mjs";
import { probeDurationSeconds } from "./lib/audio-probe.mjs";

const slug = process.argv[2];
const variant = Math.max(1, Number(process.argv[3] || 1));
if (!slug) {
  console.error("Usage: node scripts/render-cinematic-teaser.mjs <episode-slug> [variant=1]");
  process.exit(1);
}

const TARGET_SEC = 50;
const FPS = 30;
const repoRoot = path.join(import.meta.dirname, "..");

const fallback = (reason) => {
  console.warn(`cinematic render unavailable (${reason}) — falling back to ffmpeg teaser`);
  const r = spawnSync(process.execPath, [path.join(repoRoot, "scripts", "make-long-teaser.mjs"), slug, String(variant)], { stdio: "inherit" });
  process.exit(r.status ?? 1);
};

// ---- beat window: identical formulas to make-long-teaser ------------
const episodeFile = path.join(repoRoot, "src", "suckhoe", "long-form", `${slug}.json`);
if (!existsSync(episodeFile)) fallback(`no episode ${slug}`);
const episode = JSON.parse(readFileSync(episodeFile, "utf8"));
if (!episode.beats?.every((b) => b.speaker === "narrator")) fallback("not a narrator episode");

const startBeat =
  variant === 3
    ? Math.min(Math.floor(episode.beats.length * 0.85), Math.max(0, episode.beats.length - 4))
    : variant > 1
      ? Math.min(Math.floor(episode.beats.length * 0.55), Math.max(0, episode.beats.length - 5))
      : 0;

const audioDir = path.join(repoRoot, "public", "audio", "suckhoe-long", slug);
const capsDir = path.join(repoRoot, "public", "captions", `suckhoe-long-${slug}`);
const beats = [];
let total = 0;
for (let i = startBeat; i < episode.beats.length; i++) {
  const mp3 = path.join(audioDir, `beat-${i}.mp3`);
  if (!existsSync(mp3)) break;
  const dur = probeDurationSeconds(mp3) ?? 0;
  if (!dur) break;
  beats.push({ index: i, file: mp3, sec: dur });
  total += dur;
  if (total >= TARGET_SEC) break;
}
if (beats.length < 2) fallback(`only ${beats.length} beats with audio`);

// ---- captions + images per beat --------------------------------------
const sceneMap = episode.sceneImages || episode.images || {};
const specBeats = [];
let cursorSec = 0;
for (const b of beats) {
  const capsFile = path.join(capsDir, `beat-${b.index}.json`);
  let words = [];
  if (existsSync(capsFile)) {
    try { words = JSON.parse(readFileSync(capsFile, "utf8")).words ?? []; } catch {}
  }
  if (!words.length) fallback(`beat ${b.index} missing whisper captions`);
  const rel = episode.beatImages?.[b.index] ?? sceneMap[episode.beats[b.index]?.scene];
  if (!rel) fallback(`beat ${b.index} resolves no image`);
  const abs = path.join(repoRoot, "public", rel);
  if (!existsSync(abs)) fallback(`image missing: ${rel}`);
  specBeats.push({
    index: b.index,
    startSec: cursorSec,
    durationSec: b.sec,
    image: rel.replace(/\\/g, "/"),
    words,
  });
  cursorSec += b.sec;
}

const cappedSec = Math.min(TARGET_SEC, cursorSec);
const totalFrames = Math.round(cappedSec * FPS);

// Punch beat: the window's ~75% position — same tension logic as the
// cold-open experiment, but expressed as a visual crash-zoom only.
const punchPos = Math.min(
  Math.floor(specBeats.length * 0.75),
  specBeats.length - 1,
);
specBeats.forEach((b, i) => { b.punch = i === punchPos; });

// Frame math per beat — cumulative, clipped at totalFrames.
let frameCursor = 0;
const finalBeats = [];
for (const b of specBeats) {
  const startFrame = Math.round(b.startSec * FPS);
  const durFrames = Math.round(b.durationSec * FPS);
  if (startFrame >= totalFrames) break;
  finalBeats.push({
    index: b.index,
    startFrame,
    durationFrames: Math.min(durFrames, totalFrames - startFrame),
    durationSec: b.durationSec,
    image: b.image,
    words: b.words,
    punch: b.punch,
  });
  frameCursor = startFrame + durFrames;
}
void frameCursor;

// Merge consecutive beats sharing one image into visual spans.
const spans = [];
for (const b of finalBeats) {
  const last = spans[spans.length - 1];
  const end = b.startFrame + b.durationFrames;
  if (last && last.image === b.image) {
    last.endFrame = end;
  } else {
    spans.push({ image: b.image, startFrame: b.startFrame, endFrame: end, seed: b.index * 31 + 7 });
  }
}
if (!spans.length) fallback("no visual spans");

// ---- audio pre-concat: same chain as the ffmpeg teaser ---------------
const ffmpeg = findFfmpeg();
if (!ffmpeg) fallback("no ffmpeg");
const buildAudioDir = path.join(repoRoot, "public", "audio", "teaser-build");
mkdirSync(buildAudioDir, { recursive: true });
const audioOut = path.join(buildAudioDir, `${slug}-v${variant}.mp3`);
const concatInputs = finalBeats.flatMap((b) => ["-i", path.join(audioDir, `beat-${b.index}.mp3`)]);
const filter =
  finalBeats.map((_, i) => `[${i}:a]`).join("") +
  `concat=n=${finalBeats.length}:v=0:a=1,atrim=0:${TARGET_SEC},afade=t=out:st=${TARGET_SEC - 1}:d=1[a]`;
try {
  execFileSync(ffmpeg, ["-y", ...concatInputs, "-filter_complex", filter, "-map", "[a]", "-q:a", "4", audioOut], { stdio: "pipe" });
} catch (e) {
  fallback(`audio concat failed: ${e.message.split("\n")[0]}`);
}
if (!existsSync(audioOut)) fallback("audio concat produced nothing");

// ---- props + render ----------------------------------------------------
const props = {
  slug,
  spans,
  beats: finalBeats,
  audioPath: `audio/teaser-build/${slug}-v${variant}.mp3`,
  totalFrames,
};
const propsFile = path.join(repoRoot, "out", `teaser-props-${slug}-v${variant}.json`);
await mkdir(path.join(repoRoot, "out"), { recursive: true });
writeFileSync(propsFile, JSON.stringify(props));

const outPath = path.join(repoRoot, "out", `teaser${variant > 1 ? variant : ""}-${slug}.mp4`);
const remotionCli = path.join(repoRoot, "node_modules", "@remotion", "cli", "remotion-cli.js");
if (!existsSync(remotionCli)) fallback("remotion cli missing");
const binFlag = process.env.REMOTION_BIN_DIR ? [`--binaries-directory=${process.env.REMOTION_BIN_DIR}`] : [];

console.log(`Rendering cinematic teaser: ${spans.length} spans, ${finalBeats.length} beats, ${totalFrames} frames`);
const result = spawnSync(
  process.execPath,
  [remotionCli, "render", "CinematicTeaser", outPath, `--props=${propsFile}`, ...binFlag],
  { stdio: "inherit", cwd: repoRoot },
);
if (result.status !== 0 || !existsSync(outPath)) {
  fallback(`remotion render exited ${result.status}`);
}
console.log(`Cinematic teaser written: ${outPath}`);
