// Picks the next long-form episode needing a teaser Short so the
// Shorts feed keeps getting fresh horror content even while the long
// render queue is backed up (owner directive: Shorts are the channel's
// growth engine — they must not starve when a long fails).
//
// Round 1 (variant=1): unpublished/any episode missing its `-teaser`.
// Round 2 (variant=2): every episode already has teaser-1 → emit the
// mid-episode "climax cut" (`-teaser2`) for an episode that has one —
// doubles Shorts inventory on the existing catalog without new
// writing. Published-long episodes sort first so the pinned-comment
// bridge works immediately.
// Round 3 (variant=3): teaser-1 AND teaser-2 exist → emit the
// final-act "hồi kết" cut (~85% window, `-teaser3`) — one more Short
// per episode on the only surface that converts.
//
// Output: slug=<s> variant=<1|2|3>  (slug empty when nothing to do)

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { freshLongLedger } from "./lib/fresh-ledger.mjs";
import { loadQuarantine, isBlocked } from "./lib/quarantine.mjs";
import { teaserKeyFor } from "./lib/teaser-keys.mjs";

const ROOT = path.join(import.meta.dirname, "..");
const LONG_DIR = path.join(ROOT, "src", "suckhoe", "long-form");
const ledger = freshLongLedger();
const quarantine = loadQuarantine();

const slugs = readdirSync(LONG_DIR)
  .filter((f) => f.endsWith(".json"))
  .map((f) => f.replace(/\.json$/, ""));

const epInfo = (slug) => {
  const ep = JSON.parse(readFileSync(path.join(LONG_DIR, `${slug}.json`), "utf8"));
  if (ep.locale !== "vi") return null;
  if (!(ep.beats ?? []).every((b) => b.speaker === "narrator")) return null;

  const audioDir = path.join(ROOT, "public", "audio", "suckhoe-long", slug);
  const mp3s = existsSync(audioDir)
    ? readdirSync(audioDir).filter((f) => f.endsWith(".mp3")).length
    : 0;
  if (mp3s < 1) return null;

  const imgDir = path.join(ROOT, "public", "images", "suckhoe-long", slug);
  const hasImg =
    existsSync(imgDir) &&
    ["hook.jpg", "thumb.jpg", ...Object.values(ep.sceneImages ?? {})].some((p) =>
      existsSync(path.join(imgDir, path.basename(p)))
    );
  if (!hasImg) return null;

  return { slug, ep, mp3s, priority: ep.queuePriority ?? 999 };
};


// CR-007 cadence cap: at most ONE teaser per 20h. Mass-publishing 3-5
// near-identical Shorts a day is itself the farm signal — distribution
// peaks decayed 232 -> 101 -> 63 -> ~0 across 4 arcs despite constant
// render quality. Config-gated: teaserCadenceHours absent = no cap
// (rollback to lever<=5 behavior).
const expCfg0 = JSON.parse(readFileSync(path.join(ROOT, "experiment-config.json"), "utf8"));
const cadenceH = expCfg0.teaserCadenceHours ?? 0;
if (cadenceH > 0) {
  const cutoff = Date.now() - cadenceH * 3600e3;
  const recentTeaser = Object.keys(ledger).some(
    (k) => k.endsWith("-teaser") && new Date(ledger[k]?.publishedAt ?? 0).getTime() > cutoff,
  );
  if (recentTeaser) {
    console.log(`cadence cap: a teaser went out within ${cadenceH}h — hold (CR-007)`);
    console.log("slug= variant=");
    process.exit(0);
  }
}

const candidates = [];
for (const slug of slugs) {
  if (isBlocked(quarantine, slug, path.join(LONG_DIR, `${slug}.json`))) continue;
  const info = epInfo(slug);
  if (!info) continue;

  if (!ledger[teaserKeyFor(slug, 1)]?.videoId) {
    candidates.push({ ...info, variant: 1, published: false });
    continue;
  }
  // Round 2: climax cut needs >=5 committed beats past the 55% mark
  // (16-beat arc -> window starts at beat 8, so ~11+ mp3s). Gated by
  // experiment-config.json — the distribution-recovery experiment may
  // flip variant-2 off if the clean cohort fails the 2h view test.
  const expCfg = JSON.parse(readFileSync(path.join(ROOT, "experiment-config.json"), "utf8"));
  const startBeat = Math.floor(info.ep.beats.length * 0.55);
  if (
    expCfg.teaserVariant2 !== false &&
    !ledger[teaserKeyFor(slug, 2)]?.videoId &&
    info.mp3s - startBeat >= 5
  ) {
    candidates.push({
      ...info,
      variant: 2,
      published: !!ledger[slug]?.videoId,
    });
  }
  // Round 3: final-act cut — same window formula as make-long-teaser
  // (85% mark, capped at beats-4), needs >=3 committed beats past it.
  // Only offered after the climax cut exists (teaser keys land in order).
  const finalBeat = Math.min(
    Math.floor(info.ep.beats.length * 0.85),
    Math.max(0, info.ep.beats.length - 4),
  );
  // 2026-12-05: round 3 paused — three near-duplicate Shorts per
  // episode adds reused-content signal at exactly the time new-upload
  // distribution collapsed. Re-enable via TEASER_VARIANT3=1 only as a
  // deliberate experiment.
  if (
    process.env.TEASER_VARIANT3 === "1" &&
    ledger[teaserKeyFor(slug, 2)]?.videoId &&
    !ledger[teaserKeyFor(slug, 3)]?.videoId &&
    info.mp3s - finalBeat >= 3
  ) {
    candidates.push({
      ...info,
      variant: 3,
      published: !!ledger[slug]?.videoId,
    });
  }
}

// CR-007: arc-start teasers (tap-01) outrank continuation episodes —
// discovery surface is new stories, and a new arc is the freshest
// audience hook the channel has.
const arcStart = (s) => (/-tap-01$/.test(s) ? 0 : 1);
candidates.sort(
  (a, b) =>
    a.variant - b.variant ||
    arcStart(a.slug) - arcStart(b.slug) ||
    Number(b.published) - Number(a.published) ||
    a.priority - b.priority ||
    a.slug.localeCompare(b.slug),
);
const next = candidates[0];
console.log(next ? `slug=${next.slug} variant=${next.variant}` : "slug= variant=");
