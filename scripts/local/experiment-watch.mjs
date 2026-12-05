// Distribution-recovery experiment watcher (2026-12-05).
//
// Owner directive: test the reverted teaser formula; if the first 1-2h
// of a new upload shows no views, change immediately — autonomously.
//
// What it does each tick:
//   1. Reads the teaser ledger from origin/main (no worktree touch).
//   2. Scrapes public viewCount for teasers younger than 72h (no API
//      key needed — view counts are public on the watch page).
//   3. Classifies the clean cohort (teasers published after the revert
//      landed): at age >=2h, <10 views = failed distribution test.
//   4. Lever ladder (fires once per lever, then commits+pushes):
//        lever 2: teaserVariant2=false  (exact November formula)
//      After lever 2, further failures raise NEEDS_HUMAN — the next
//      moves (title format, cadence, thumbnail frame) are judgment
//      calls, not config flips.
//   5. Recovery signal: any clean teaser >=20 views within 2h or
//      >=50 within 24h -> experiment marked recovered, levers stop.
//
// State: ~/.tokvideo-experiment-state.json (survives reboots).
// Logs to stdout — the selfheal monitor captures it per tick.

import { execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.join(import.meta.dirname, "..", "..");
const STATE_PATH = `${process.env.HOME}/.tokvideo-experiment-state.json`;
const CONFIG_PATH = path.join(ROOT, "experiment-config.json");

const FAIL_VIEWS = 10;      // below this at 2h = distribution dead
const FAIL_AGE_H = 2;
const RECOVER_2H = 20;      // healthy early signal
const RECOVER_24H = 50;     // healthy day-one signal

const sh = (cmd) => execSync(cmd, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

function loadState() {
  if (existsSync(STATE_PATH)) {
    try { return JSON.parse(readFileSync(STATE_PATH, "utf8")); } catch {}
  }
  return { measurements: {}, lever2Fired: false, needsHuman: false, recovered: false };
}
const saveState = (s) => writeFileSync(STATE_PATH, JSON.stringify(s, null, 2));

async function viewCount(videoId) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
        headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36" },
        signal: AbortSignal.timeout(15000),
      });
      const html = await res.text();
      const m = html.match(/"viewCount":"(\d+)"/);
      if (m) return parseInt(m[1], 10);
    } catch {}
  }
  return null;
}

function flipLever2() {
  const cfg = JSON.parse(readFileSync(CONFIG_PATH, "utf8"));
  cfg.teaserVariant2 = false;
  cfg.lever2AppliedAt = new Date().toISOString();
  cfg.leversApplied.push("variant2-off");
  writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2) + "\n");
  try {
    sh("git add experiment-config.json");
    sh('git commit -m "experiment: lever 2 - disable teaser variant-2 (clean cohort failed 2h view test)"');
    try {
      sh("git pull --rebase -X ours origin main");
    } catch {
      try { sh("git rebase --abort"); } catch {}
      sh("git fetch origin main");
      sh("git reset --hard origin/main");
    }
    sh("git push origin main");
    return true;
  } catch (e) {
    console.error(`lever2 push failed: ${e.message}`);
    return false;
  }
}

async function main() {
  const state = loadState();
  const cfg = JSON.parse(readFileSync(CONFIG_PATH, "utf8"));
  const expStart = new Date(cfg.experimentStartedAt).getTime();

  try { sh("git fetch origin main"); } catch {}
  let ledger;
  try {
    ledger = JSON.parse(sh("git show origin/main:src/suckhoe/published-long.json"));
  } catch {
    ledger = JSON.parse(readFileSync(path.join(ROOT, "src", "suckhoe", "published-long.json"), "utf8"));
  }

  const now = Date.now();
  const teasers = Object.entries(ledger)
    .filter(([k, v]) => v.videoId && k.includes("-teaser") && v.publishedAt)
    .map(([k, v]) => ({ key: k, videoId: v.videoId, publishedAt: new Date(v.publishedAt).getTime() }))
    .filter((t) => now - t.publishedAt < 72 * 3600e3)
    .sort((a, b) => a.publishedAt - b.publishedAt);

  const cohort = teasers.filter((t) => t.publishedAt >= expStart);
  if (cohort.length === 0) {
    console.log("experiment: no clean-cohort teaser yet");
    saveState(state);
    return;
  }

  // Scrape views — cache per hour-of-measurement to limit fetches.
  for (const t of cohort) {
    const ageH = (now - t.publishedAt) / 3600e3;
    if (ageH > 26) continue; // beyond the measurement window
    const views = await viewCount(t.videoId);
    if (views == null) continue;
    const rec = (state.measurements[t.key] ??= { samples: [] });
    rec.samples.push({ t: now, ageH: +ageH.toFixed(2), views });
    if (rec.samples.length > 60) rec.samples = rec.samples.slice(-60);
  }

  const verdicts = [];
  for (const t of cohort) {
    const ageH = (now - t.publishedAt) / 3600e3;
    const rec = state.measurements[t.key];
    const latest = rec?.samples.at(-1);
    if (!latest) { verdicts.push(`${t.key}: no-data`); continue; }

    // Recovery signals — strongest first.
    if (rec.samples.some((s) => s.ageH <= 2.5 && s.views >= RECOVER_2H) ||
        rec.samples.some((s) => s.ageH <= 26 && s.views >= RECOVER_24H)) {
      state.recovered = true;
    }
    const status = ageH < FAIL_AGE_H ? `measuring(${latest.views}v@${latest.ageH}h)`
      : latest.views < FAIL_VIEWS ? `FAILED(${latest.views}v@${latest.ageH}h)`
      : `ok(${latest.views}v)`;
    verdicts.push(`${t.key}: ${status}`);
  }
  console.log(`experiment: ${verdicts.join(" | ")}${state.recovered ? " RECOVERED" : ""}`);

  if (state.recovered) { saveState(state); return; }

  // Lever logic: any clean teaser failed at >=2h and lever2 not fired.
  const failed = cohort.some((t) => {
    const ageH = (now - t.publishedAt) / 3600e3;
    const latest = state.measurements[t.key]?.samples.at(-1);
    return ageH >= FAIL_AGE_H && latest && latest.views < FAIL_VIEWS;
  });

  if (failed && !state.lever2Fired && cfg.teaserVariant2 !== false) {
    console.log("experiment: clean cohort FAILED 2h test -> firing lever 2 (variant2 off)");
    if (flipLever2()) {
      state.lever2Fired = true;
      console.log("experiment: lever 2 pushed — next teasers use exact November formula");
    }
  } else if (failed && state.lever2Fired && !state.needsHuman) {
    // Lever 2 already applied and still failing -> stop auto-changing.
    state.needsHuman = true;
    console.log("experiment: STILL FAILING after lever 2 — NEEDS_HUMAN. Next moves are judgment calls (title/thumb/cadence), not config flips.");
  }

  saveState(state);
}

main().catch((e) => { console.error(`experiment-watch error: ${e.message}`); process.exit(0); });
