// Generates a dedicated thumbnail still (thumb.jpg) for each long-form
// episode — deliberately scarier than the in-video hook scene, because
// the thumbnail's job is stopping the scroll, not matching the frame
// content. Owner feedback 2026-10-18: the moody scene stills "aren't
// scary" — the new prompts lead with blood/ghost/corpse faces.
//
// Output: public/images/suckhoe-long/<slug>/thumb.jpg (landscape)
// Usage:
//   node scripts/gen-thumb-visuals.mjs            # all missing thumbs
//   node scripts/gen-thumb-visuals.mjs <slug>...  # specific episodes
//   FORCE=1 ...                                    # regenerate existing
//   FORCE=1 SEED_OFFSET=7 ...                      # re-roll: nudge the
//                                                  # deterministic seed so a
//                                                  # weak thumb gets a new draw

import { existsSync } from "node:fs";
import { mkdir, writeFile, unlink, readdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { findFfmpeg } from "./lib/ffmpeg.mjs";
import { arcBase } from "./lib/long-metadata.mjs";

const root = path.resolve(import.meta.dirname, "..");
const longFormDir = path.join(root, "src", "suckhoe", "long-form");

// One frightening subject per arc — the thumbnail reads at feed size,
// so it's always a face/figure/death object filling the frame, never
// scenery. Episode-level `thumbPrompt` in the JSON overrides this.
const ARC_SUBJECT = {
  "loi-nguyen-gieng-cu":
    "a drowned Vietnamese ghost woman rising out of an ancient stone well at midnight, pale rotting face, hollow pitch-black eyes staring at the camera, long wet black hair dripping bloody water, hands gripping the well rim",
  "dung-tra-loi":
    "a gaunt ghost mother in a torn white ao ba ba standing in a dark doorway at night, face half-rotted, milky white eyes, mouth open in a scream, one hand reaching through the door frame",
  "hu-ma-ga":
    "a demonic pale face with bloodshot eyes and bared teeth emerging from an old clay jar wrapped in blood-soaked red cloth, strands of black hair sticking out of the jar mouth, candlelight horror",
  "dem-kham-liem":
    "a dead old man in a white funeral shroud sitting upright inside an open wooden coffin, grey rotting face, eyes snapped open, funeral candles burning around, incense smoke",
  "quan-tai-troi":
    "a black wooden coffin floating on dark floodwater at night with a pale drowned ghost face rising half out of the lid, hollow black eyes, wet hair over grey skin, a hand gripping the coffin edge, thin fog",
  "mieu-hoang":
    "a pale drowned ghost girl in a soaked old-fashioned white ao dai standing in the doorway of a ruined Vietnamese village shrine at night, hollow black eyes, wet hair covering half her rotting face, dripping dark water, faint red glow behind her",
  "cay-da":
    "a massive ancient banyan tree at night with aerial roots hanging like ropes, a rotting ghost girl's face emerging from the bark, hollow black eyes, red cloth strips torn around the trunk, thin fog",
  "cau-khi":
    "a pale drowned woman in a soaked ao ba ba and checkered khan ran rising from black canal water under a bamboo monkey bridge at night, hollow eyes, wet hair dripping, hands reaching up",
  "nguoi-di-dan-mua":
    "a skeletal drowned fisherman in a torn rain cape rising from black canal water at night, rotting grey face, hollow black eyes, wet straw hat dripping dark water, a ghostly fishing net wrapped around his shoulders",
  "ngo-mo-co":
    "a ghost woman with floor-length wet black hair covering her face sitting on an ancient unmarked grave mound at night, combing her hair with a bone comb, pale rotting hands, fog, one hollow eye visible through the hair",
  "chiec-khan-trang":
    "a strip of white funeral cloth wrapped around a ghost's neck hanging from a wooden beam inside a dark old Vietnamese house, the ghost's swollen purple face just below the frame edge, bloodshot eyes staring down at the camera, moonlight through cracks",
  "den-dau-xanh":
    "a drowned ghost face lit from below by a ghostly blue-green flame at night over a dark flooded marsh, hollow black eyes, wet hair, the flame's cold light revealing rotting cheeks, faint silhouette of an old man with a lamp behind",
  "chuong-chua":
    "a ghost monk in a mud-stained saffron robe standing beside an ancient bronze temple bell half-buried in rubble at night, rotting grey face under the hood, hollow black eyes, mud-covered hand pressed flat on the bell, thin fog",
  "ghe-mua-lu":
    "a drowned ghost woman in a soaked ao ba ba sitting upright in a wooden sampan on black floodwater at night, floor-length wet hair hiding a rotting face, hollow eyes through the hair, black water dripping upward from her bare feet",
  "ong-tho-duc":
    "a bronze Buddha statue head twisted backwards on its shoulders inside a dark foundry, a woman's rotting ghost face pushing through the molten bronze surface, hollow black eyes, molten metal dripping like blood, ember-orange glow",
  "buc-vai-do":
    "a strip of blood-red funeral cloth twisted around a massive old kapok tree at night, a drowned ghost woman's swollen face pressed out through the bark under the cloth, hollow black eyes, dead white chicken feet dangling from the aerial roots, thin fog",
  "can-nha-rong":
    "a drowned Vietnamese ghost mother crouched under an old wooden bed in a pitch-dark empty house, pale rotting face turned to the camera, hollow black eyes, floor-length wet hair spreading across the brick floor, fresh wet footprints leading to the bed, a frayed straw broom fallen across the doorway",
  "dan-oc-den":
    "a Vietnamese ghost woman rising from an ancient stone well at night with black snails crawling over her rotting face and wet hair, hollow black eyes, red slime trails down her cheeks, pale hand gripping the well rim covered in snail shells",
  "hom-go-so":
    "a waterlogged oak chest overflowing with severed black braids at the rim of a dark village well, a pale ghost woman's rotting face rising out of the well water behind it, hollow black eyes, loose wet braids crawling over the chest edge toward the camera",
  "ao-sen":
    "a drowned Vietnamese ghost woman rising waist-deep from a black lotus pond at night, mud-caked rotting face, hollow black eyes, wet hair tangled with dead lotus stems, pale hand gripping a forbidden bamboo stake",
  "dam-cuoi-do":
    "a ghost bride in a soaked crimson wedding veil standing in a dark flooded house at night, swollen rotting face half-showing under the damp veil, hollow black eyes, muddy handprint on her red sleeve, dead red candles behind her",
  "ben-do-cu":
    "a drowned ghost woman's pale rotting face rising between the rotten planks of an abandoned river ferry dock at night, hollow black eyes, wet black hair dripping black water, fingernails hooked over a plank edge",
  "xac-song":
    "a waterlogged ghost woman floating upright in black river water at night, swollen grey rotting face, hollow black eyes, a cracked silver bracelet on her muddy wrist, wet hair over half her face",
  "tieng-khan-phat":
    "a kneeling Vietnamese ghost woman in a torn white mourning robe praying at a stained wall shrine at night, rotting face turned over her shoulder to the camera, hollow black eyes, clasped pale hands, a dead yellow hen at her feet",
  "khuc-song-trang":
    "a drowned Vietnamese ghost woman lying face-up in shallow river water over a white sandbar at night, swollen pale rotting face staring straight up with hollow black eyes, wet black hair fanning out, wrists bound to a heavy stone slab",
};

// 2026-12-06: reach data shows two thumbs shipped with model-hallucinated
// text (a fake caption line, a fake UI bar) — "YouTube thumbnail" in the
// prompt makes the model draw YouTube's interface. Explicit no-text guard.
// 2026-12-13: reach data shows figure-bearing but desaturated thumbs
// still convert <1% (can-nha-rong-tap-05 re-roll 296 imp @0.34) while
// saturated red/amber thumbs run 2.4-3.2% — the style must force the
// palette, not just the subject.
// 2026-12-27: a whole arc shipped anime-styled faces (khuc-song-trang
// taps 02/03/04, 0-0.35% CTR on 128-572 imp) — nothing in the style
// forced photorealism, so the model drifted to illustration. Lead with
// photograph/actor language and name the banned styles explicitly.
const THUMB_STYLE =
  "photorealistic horror film still, photograph of a real Vietnamese actor in ghost makeup, extreme close-up filling the frame, blood-red rim lighting, vivid saturated deep-red and amber palette, thin fog, pitch black background, hyper-detailed skin texture, cinematic horror film photograph, high contrast, terrifying, unsettling, no text, no letters, no subtitles, no watermark, no user interface elements, no anime, no cartoon, no illustration, no painting, no 3d render";

const MODEL_CHAIN = (process.env.POLLINATIONS_MODELS ?? "flux,zimage,klein").split(",");
const pollinationsUrl = (prompt, seed, model, w, h) =>
  `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}` +
  `?width=${w}&height=${h}&seed=${seed}&model=${model}&nologo=true`;

const fetchImage = async (prompt, seed) => {
  let lastErr;
  for (const model of MODEL_CHAIN) {
    try {
      const res = await fetch(pollinationsUrl(prompt, seed, model, 1280, 720), {
        signal: AbortSignal.timeout(120_000),
      });
      if (!res.ok) {
        lastErr = new Error(`HTTP ${res.status} (${model})`);
        continue;
      }
      const type = res.headers.get("content-type") ?? "";
      const buf = Buffer.from(await res.arrayBuffer());
      if (!type.includes("image") || buf.length < 20_000) {
        lastErr = new Error(`unexpected payload (${type}, ${buf.length}B)`);
        continue;
      }
      return buf;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr ?? new Error("all image models failed");
};

const ffmpeg = findFfmpeg();
if (!ffmpeg) {
  console.error("No runnable ffmpeg (needed to crop the watermark).");
  process.exit(1);
}

const requested = process.argv.slice(2);
const files = (await readdir(longFormDir)).filter((f) => f.endsWith(".json"));
const force = !!process.env.FORCE;

let done = 0;
let skipped = 0;
for (const file of files) {
  const slug = file.replace(/\.json$/, "");
  if (requested.length && !requested.includes(slug)) continue;
  const episode = (await import(pathToFileURL(path.join(longFormDir, file)), { with: { type: "json" } }))
    .default;
  if (!episode.beats.every((b) => b.speaker === "narrator")) continue; // story arcs only

  const outDir = path.join(root, "public", "images", "suckhoe-long", slug);
  const outFile = path.join(outDir, "thumb.jpg");
  if (existsSync(outFile) && !force) {
    skipped++;
    continue;
  }

  // Scary anchor + per-episode variety (2026-11-08: one shared prompt
  // gave byte-identical thumbs; 2026-11-13: pure thumbnailSubjects gave
  // moody scenery, not scroll-stopping horror). Compose: the arc's
  // frightening figure/face leads, the episode's own subject varies the
  // scene — unique per tap AND still scary.
  const epIdx = Math.max(0, (parseInt(slug.match(/-tap-(\d+)$/)?.[1] ?? "1", 10) - 1));
  const subjects = Array.isArray(episode.thumbnailSubjects) ? episode.thumbnailSubjects : [];
  const epSubject = subjects[epIdx % Math.max(subjects.length, 1)] ?? episode.thumbPrompt;
  // 2026-12-13: the writer now emits `arcThumbAnchor` at outline level —
  // new arcs self-describe their figure and the ARC_SUBJECT table only
  // needs entries for arcs written before that (or to override).
  const arcAnchor = ARC_SUBJECT[arcBase(slug)] ?? episode.arcThumbAnchor;
  // 2026-11-29: reach data shows anchor-less thumbs (prop/scenery stills)
  // convert at ~0.5-1% CTR vs 1.5-2.8% for figure-bearing ones — a new
  // arc without any anchor must fail loudly, not silently ship
  // a scenery thumbnail.
  if (!arcAnchor && !episode.thumbPrompt) {
    console.warn(`${slug}: arc "${arcBase(slug)}" has no ARC_SUBJECT entry and no arcThumbAnchor — thumbnail will lack the figure anchor.`);
  }
  const subject = arcAnchor && epSubject
    ? `${arcAnchor}, set within: ${epSubject}`
    : epSubject ?? arcAnchor;
  if (!subject) {
    console.warn(`${slug}: no thumbnailSubjects, ARC_SUBJECT and no thumbPrompt — skipping`);
    continue;
  }
  const prompt = `${subject}. ${THUMB_STYLE}`;
  const seed = Math.abs(
    [...slug].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 2147483647
  ) + (parseInt(process.env.SEED_OFFSET ?? "0", 10) || 0);

  await mkdir(outDir, { recursive: true });
  const rawFile = `${outFile}.raw.jpg`;
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      const buf = await fetchImage(prompt, seed + attempt);
      await writeFile(rawFile, buf);
      execFileSync(ffmpeg, ["-y", "-i", rawFile, "-vf", "crop=iw:floor(ih*0.875/2)*2:0:0", "-q:v", "3", outFile], {
        stdio: "ignore",
      });
      await unlink(rawFile);
      done++;
      console.log(`${slug}: thumb.jpg written`);
      break;
    } catch (err) {
      await unlink(rawFile).catch(() => {});
      console.warn(`${slug} attempt ${attempt}/6 failed: ${err.message}`);
      if (attempt < 6) await new Promise((r) => setTimeout(r, 20_000));
    }
  }
}
console.log(`Done: ${done} generated, ${skipped} already existed.`);
