import { readdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { sanityCheckAudio } from "./lib/audio-probe.mjs";
import { freshLongLedger } from "./lib/fresh-ledger.mjs";
import { loadQuarantine, isBlocked } from "./lib/quarantine.mjs";

// Prints the next unpublished long-form slug to stdout (empty output =
// queue drained). "Published" means present in published-long.json with
// a videoId — the ledger upload-youtube-long.mjs writes after every
// successful insert. Ordering follows filename sort so tap-01 lands
// before tap-02 of the same series.
//
// Arc-atomicity rule (owner directive 2026-10-13): a whole arc ships in
// ONE day across the six daily publish ticks. A mid-arc episode is
// always eligible. An episode that STARTS a new arc (its arc prefix
// differs from the most recently published episode's) is only eligible
// during the first daily slot (VN 05:00-08:59); later ticks skip, so
// the arc can never straddle two days.
//
// Usage: SLUG=$(node scripts/next-long-form-slug.mjs)

const root = path.join(import.meta.dirname, "..");
const longFormDir = path.join(root, "src", "suckhoe", "long-form");
const ledgerPath = path.join(root, "src", "suckhoe", "published-long.json");

// Upload-cap circuit breaker (2026-11-14): when upload-youtube-long hits
// the channel's daily uploadLimitExceeded it stamps upload-blocked.json.
// Scheduled ticks inside the blocked window must no-op — otherwise every
// slot renders a full episode just to die red at videos.insert, burning
// ~20min of compute and a failure email each time.
const blockPath = path.join(root, "src", "suckhoe", "upload-blocked.json");
if (existsSync(blockPath) && !process.env.IGNORE_UPLOAD_BLOCK) {
  const block = JSON.parse(await readFile(blockPath, "utf8"));
  if (Date.now() < Date.parse(block.resetAt ?? 0)) {
    console.error(
      `Channel upload cap active until ${block.resetAt} — tick no-ops (render+upload would fail anyway).`
    );
    process.exit(0);
  }
}

// Fresh ledger from origin/main — a delayed cron's checkout SHA can
// predate another run's just-published commit (2026-11-19 incident).
const ledger = freshLongLedger();
// Watchdog blocklist: deterministic per-slug failures (post-render
// gate, coverage) stop the picker from re-picking a poisoned episode
// and burning every slot on it.
const quarantine = loadQuarantine();

const files = (await readdir(longFormDir)).filter((f) => f.endsWith(".json")).sort();
const candidates = [];
for (const f of files) {
  const slug = f.replace(/\.json$/, "");
  if (ledger[slug]?.videoId) continue;
  if (isBlocked(quarantine, slug, path.join(longFormDir, f))) continue;
  // Skip the legacy remedy fact-check format (grandma/granddaughter
  // dialogue) — the channel publishes narrator-only story arcs now.
  // Same isStory rule as upload-youtube-long.mjs.
  const episode = JSON.parse(await readFile(path.join(longFormDir, f), "utf8"));
  if (!episode.beats?.every((b) => b.speaker === "narrator")) continue;
  // Dead-stub guard (2026-11-19): an episode with neither scenePrompts
  // nor sceneImages can never pass the visual-coverage gate — picking it
  // wastes a full render cycle and dies red. ba-ngay-truoc-dam-cuoi +
  // 3-days-before-the-wedding are such stubs.
  if (!episode.scenePrompts && !episode.sceneImages) continue;
  candidates.push({ slug, priority: episode.queuePriority ?? 99, episode });
}
// queuePriority (lower first) overrides filename order — the Giếng Củ
// arc carries priority 1 so it finishes before the xianxia pilots.
candidates.sort((a, b) => a.priority - b.priority || a.slug.localeCompare(b.slug));

const arcOf = (slug) => slug.replace(/-tap-\d+$/, "");
const arcStartsToday = () => {
  // VN (UTC+7, no DST) hour of the current tick — the first daily slot
  // is 05:30 VN, so arcs may only begin while vnHour < 9.
  // ALLOW_ARC_ANYTIME=1 is the manual escape hatch for when GitHub
  // drops/delays the sole arc-start tick — use via workflow_dispatch
  // only, never on the schedule.
  if (process.env.ALLOW_ARC_ANYTIME === "1") return true;
  const now = new Date();
  const vnHour = (now.getUTCHours() + 7) % 24;
  const vnDay = (now.getUTCDay() + ((now.getUTCHours() + 7) >= 24 ? 1 : 0)) % 7;
  // Weekend output target is 5 longs/day (owner directive): a 4-5 episode
  // arc started by ~14:30 VN still lands entirely the same day, so the
  // start window widens Sat/Sun. Weekdays keep the tight morning window
  // so a new arc never straddles two days.
  const lastStartHour = vnDay === 0 || vnDay === 6 ? 15 : 9;
  return vnHour >= 5 && vnHour < lastStartHour;
};

// Readiness gate (2026-10-15): an episode is only pickable when every
// beat has a committed, sanity-passing mp3. Edge TTS 403s GitHub
// Actions IPs, so CI cannot synthesize missing audio — it can only
// reuse what's in the repo. Picking an episode with incomplete audio
// used to let the voiceover step run a healthcheck, hit 403, and fail
// the whole run red (beat-46 of dung-tra-loi-tap-03 was committed as
// a 0-byte file mid-write and did exactly that). Holding instead turns
// the same state into a green no-op and the next tick retries.
const audioDir = (slug) =>
  path.join(root, "public", "audio", "suckhoe-long", slug);
// Visual readiness mirrors verify-scene-visuals.mjs: every beat resolves
// beatImages[i] ?? sceneImages[scene] ?? sceneVideos[scene] and each
// referenced file exists under public/. Picking an episode without
// visuals used to render a full cycle then die red at the coverage gate
// (can-nha-rong-tap-02, 2026-12-01) — holding is a green no-op until the
// local asset chain lands the stills (CI can't: pollinations 402s
// runner IPs, scene footage best-effort only).
const visualsReady = (episode) => {
  const refs = [
    ...Object.values(episode.sceneImages ?? {}),
    ...Object.values(episode.beatImages ?? {}),
    ...Object.values(episode.sceneVideos ?? {}),
  ];
  if (!refs.length) return false;
  if (episode.beats.some(
    (b, i) => !episode.beatImages?.[i] && !episode.sceneImages?.[b.scene] && !episode.sceneVideos?.[b.scene],
  )) return false;
  return refs.every((rel) => existsSync(path.join(root, "public", rel)));
};
const ready = (episode, slug) =>
  episode.beats.every((_, i) =>
    sanityCheckAudio(path.join(audioDir(slug), `beat-${i}.mp3`)).ok
  ) && visualsReady(episode);

// 2026-11-07 starvation bug: candidates are alphabetical, so after
// mieu-hoang-tap-01 published, EVERY later tick evaluated cau-khi-tap-01
// (alphabetically first), held it as a new arc outside the window, and
// never reached the eligible mieu-hoang-tap-02 behind it - a whole
// publish day went empty. Evaluate ALL candidates in order and pick the
// first ELIGIBLE one: the in-flight arc always wins, new arcs only in
// the morning window.
const latest = Object.entries(ledger)
  // -teaser/-fb ledger entries are derived artifacts, not episodes —
  // if one is the newest publishedAt the arc match below breaks and
  // every mid-arc episode gets held as a "new arc" (first seen
  // 2026-11-05 after the interleaved publish added teaser keys).
  .filter(([k, e]) => !/-(teaser\d*|fb)$/.test(k) && e?.videoId && e.publishedAt)
  .sort((a, b) => String(a[1].publishedAt).localeCompare(String(b[1].publishedAt)))
  .at(-1)?.[1];
const lastSlug = Object.entries(ledger).find(([, v]) => v === latest)?.[0];
const activeArc = lastSlug ? arcOf(lastSlug) : null;
const canStartArc = arcStartsToday();

// Orphaned-arc repair (2026-12-05): a mid-arc stall used to orphan the
// whole arc — once another arc started, the old arc's remaining taps
// became "new arcs", lost the morning window alphabetically, and never
// shipped (ong-tho-duc tap-01 live since 2026-11-29 with tap-02..05
// never published while dan-oc-den + hom-go-so leapfrogged it). An arc
// with ANY published episode is unfinished business: its continuation
// is window-free like the active arc, and outranks brand-new arcs.
// Ordering: in-flight active arc first, then unfinished arcs by oldest
// first-publish (viewers waiting longest), then new arcs.
const arcFirstPublished = {};
for (const [k, e] of Object.entries(ledger)) {
  if (/-(teaser\d*|fb)$/.test(k) || !e?.videoId || !e.publishedAt) continue;
  const a = arcOf(k);
  if (!arcFirstPublished[a] || e.publishedAt < arcFirstPublished[a]) {
    arcFirstPublished[a] = e.publishedAt;
  }
}
const arcRank = (slug) => {
  const a = arcOf(slug);
  if (a === activeArc) return 0;
  if (arcFirstPublished[a] != null) return 1;
  return 2;
};
candidates.sort((a, b) => {
  const ra = arcRank(a.slug), rb = arcRank(b.slug);
  if (ra !== rb) return ra - rb;
  if (ra === 1 && arcOf(a.slug) !== arcOf(b.slug)) {
    return arcFirstPublished[arcOf(a.slug)].localeCompare(arcFirstPublished[arcOf(b.slug)]);
  }
  return a.priority - b.priority || a.slug.localeCompare(b.slug);
});

let picked = null;
const stalledArcs = new Set();
for (const c of candidates) {
  const arc = arcOf(c.slug);
  // Mid-arc order is narrative — publishing tap-05 while tap-02 lacks
  // stills ships the story backwards. A stalled arc holds only itself:
  // other arcs (their own next-tap ready) stay eligible — new arcs still
  // need the morning window.
  if (stalledArcs.has(arc)) continue;
  const continuing = activeArc && arc === activeArc;
  const resuming = !continuing && arcFirstPublished[arc] != null;
  if (!continuing && !resuming && !canStartArc) continue; // brand-new arc outside window
  if (!ready(c.episode, c.slug)) {
    console.error(`Skipping "${c.slug}" — committed audio/visuals incomplete (CI cannot synthesize).`);
    stalledArcs.add(arc);
    continue;
  }
  picked = c.slug;
  break;
}

// Exit-code contract (2026-12-22 root-cause fix): the workflow cannot
// tell a deliberate hold apart from a real outage when both are empty
// stdout — so every arc-start hold and every asset-generation window
// fired the CR-003 empty-queue gate and died red, and the watchdog then
// misread those intentional holds as transient flakes and re-ran them,
// multiplying the noise. Now:
//   exit 0 + slug on stdout  -> publish this episode
//   exit 0 + empty stdout    -> deliberate hold/wait, green no-op by design
//   exit 3                   -> genuine starvation, loud failure is correct
// Starvation test: nothing published for 36h+. Every benign silence is
// shorter — the max arc-start hold is ~20h (weekday window) and asset
// generation takes hours — so 36h without a publish means the local
// refill chain is not delivering. That was the true CR-003 incident
// signature; the gate keeps its teeth for exactly that case.
if (picked) {
  console.log(picked);
} else {
  const hoursSincePublish = latest?.publishedAt
    ? (Date.now() - Date.parse(latest.publishedAt)) / 3600e3
    : 999;
  const starved = hoursSincePublish > 36;
  if (!candidates.length) {
    if (starved) {
      console.error(`STARVED: ${hoursSincePublish.toFixed(0)}h since last publish and zero unpublished episodes — refill chain is not writing.`);
      process.exit(3);
    }
    console.error("Queue momentarily empty — refill chain writes arcs before the buffer drains; green no-op.");
  } else {
    const holds = candidates.filter((c) => !(activeArc && arcOf(c.slug) === activeArc));
    if (starved) {
      console.error(`STARVED: ${hoursSincePublish.toFixed(0)}h since last publish and no episode is ready — refill chain is not delivering assets.`);
      process.exit(3);
    }
    console.error(
      holds.length
        ? `Holding new arc "${arcOf(holds[0].slug)}" — arcs only start on the first daily slot (VN 05:00-08:59). Green no-op by design.`
        : `Holding "${candidates[0].slug}" — committed audio/visuals incomplete; CI cannot synthesize. Green no-op, refill in flight.`
    );
  }
}
