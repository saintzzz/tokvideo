// CR-004: fully autonomous closed-loop distribution experiment.
// Owner directive 2026-12-05: no human in the loop — the ladder covers
// every reversible lever and terminates in a deliberate STEADY state,
// never in a wait-for-human one.
//
// Lever ladder (cumulative — each rung keeps the previous ones):
//   1. cold-open off, variant-3 off        (applied manually)
//   2. teaserVariant2 = false              (exact November formula)
//   3. titleMode = "standalone"            (no "(xem trước)" repost label)
//   4. openingVisual = "punch"             (scene-still first frame)
//   5. STEADY — ladder exhausted; suppression recovery is time-based.
//      Keep publishing, keep measuring, stop flipping.
//
// Advance rule (owner directive): a clean-cohort teaser (published
// after the current lever landed) reaching age >=2h with <10 views =
// failed distribution test -> advance immediately, commit, push.
// Recovery (any post-experiment teaser >=20 views within 2h or >=50
// within 24h) freezes the ladder at the current rung.
//
// Config authority is origin/main — decisions read what CI actually
// runs; flips write+push and retry next tick if the push fails.
// State: ~/.tokvideo-experiment-state.json. Logs to stdout for the
// selfheal monitor tick.

import { execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.join(import.meta.dirname, "..", "..");
const STATE_PATH = `${process.env.HOME}/.tokvideo-experiment-state.json`;
const CONFIG_PATH = path.join(ROOT, "experiment-config.json");

const FAIL_VIEWS = 10;
const FAIL_AGE_H = 2;
const RECOVER_2H = 20;
const RECOVER_24H = 50;
const MAX_LEVER = 6; // STEADY — lever 5 is the cinematic renderer

const sh = (cmd) => execSync(cmd, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

function loadState() {
  if (existsSync(STATE_PATH)) {
    try { return JSON.parse(readFileSync(STATE_PATH, "utf8")); } catch {}
  }
  return { measurements: {}, recovered: false };
}
const saveState = (s) => writeFileSync(STATE_PATH, JSON.stringify(s, null, 2));

function originConfig() {
  try {
    sh("git fetch origin main");
    return JSON.parse(sh("git show origin/main:experiment-config.json"));
  } catch {}
  try { return JSON.parse(readFileSync(CONFIG_PATH, "utf8")); } catch {}
  return null;
}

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

// lever -> config mutation. Returns false when nothing to flip (already
// terminal).
function applyLever(cfg, lever) {
  cfg.currentLever = lever;
  cfg.currentLeverAppliedAt = new Date().toISOString();
  if (lever === 2) { cfg.teaserVariant2 = false; }
  else if (lever === 3) { cfg.teaserVariant2 = false; cfg.titleMode = "standalone"; }
  else if (lever === 4) { cfg.teaserVariant2 = false; cfg.titleMode = "standalone"; cfg.openingVisual = "punch"; }
  else if (lever === 5) { cfg.teaserVariant2 = false; cfg.titleMode = "standalone"; cfg.openingVisual = "punch"; cfg.teaserRenderer = "cinematic"; }
  else if (lever === 6) { cfg.teaserVariant2 = false; cfg.titleMode = "standalone"; cfg.openingVisual = "punch"; cfg.teaserRenderer = "cinematic"; }
  else return false;
  const names = { 2: "variant2-off", 3: "title-standalone", 4: "opening-punch-visual", 5: "cinematic-renderer", 6: "STEADY-terminal" };
  if (!cfg.leversApplied.includes(names[lever])) cfg.leversApplied.push(names[lever]);
  return true;
}

function pushConfig(cfg, lever) {
  writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2) + "\n");
  try {
    sh("git add experiment-config.json");
    sh(`git commit -m "experiment: advance to lever ${lever} (cohort failed 2h view test)"`);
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
    console.error(`lever push failed: ${e.message.split("\n")[0]}`);
    return false;
  }
}

async function main() {
  const state = loadState();
  const cfg = originConfig();
  if (!cfg) { console.log("experiment: no config readable"); return; }

  let ledger;
  try {
    ledger = JSON.parse(sh("git show origin/main:src/suckhoe/published-long.json"));
  } catch {
    ledger = JSON.parse(readFileSync(path.join(ROOT, "src", "suckhoe", "published-long.json"), "utf8"));
  }

  const now = Date.now();
  const expStart = new Date(cfg.experimentStartedAt).getTime();
  const leverStart = new Date(cfg.currentLeverAppliedAt || cfg.experimentStartedAt).getTime();

  const teasers = Object.entries(ledger)
    .filter(([k, v]) => v.videoId && k.includes("-teaser") && v.publishedAt)
    .map(([k, v]) => ({ key: k, videoId: v.videoId, publishedAt: new Date(v.publishedAt).getTime() }))
    .filter((t) => now - t.publishedAt < 72 * 3600e3)
    .sort((a, b) => a.publishedAt - b.publishedAt);

  const postExp = teasers.filter((t) => t.publishedAt >= expStart);
  const cohort = postExp.filter((t) => t.publishedAt >= leverStart);

  // Scrape anything post-experiment still inside the measurement window.
  for (const t of postExp) {
    const ageH = (now - t.publishedAt) / 3600e3;
    if (ageH > 26) continue;
    const views = await viewCount(t.videoId);
    if (views == null) continue;
    const rec = (state.measurements[t.key] ??= { samples: [] });
    const last = rec.samples.at(-1);
    if (!last || last.views !== views || now - last.t > 1800e3) {
      rec.samples.push({ t: now, ageH: +ageH.toFixed(2), views });
      if (rec.samples.length > 60) rec.samples = rec.samples.slice(-60);
    }
  }

  // Recovery scan — any post-experiment teaser, any lever era.
  for (const t of postExp) {
    const rec = state.measurements[t.key];
    if (!rec) continue;
    if (rec.samples.some((s) => s.ageH <= 2.5 && s.views >= RECOVER_2H) ||
        rec.samples.some((s) => s.ageH <= 26 && s.views >= RECOVER_24H)) {
      if (!state.recovered) console.log(`experiment: RECOVERY signal on ${t.key}`);
      state.recovered = true;
    }
  }

  const verdict = (t) => {
    const rec = state.measurements[t.key];
    const latest = rec?.samples.at(-1);
    if (!latest) return "no-data";
    const ageH = (now - t.publishedAt) / 3600e3;
    return ageH < FAIL_AGE_H ? `measuring(${latest.views}v@${latest.ageH}h)`
      : latest.views < FAIL_VIEWS ? `FAILED(${latest.views}v@${latest.ageH}h)`
      : `ok(${latest.views}v)`;
  };
  console.log(`experiment: lever=${cfg.currentLever ?? 1}${state.recovered ? " RECOVERED" : cfg.currentLever >= MAX_LEVER ? " STEADY" : ""} cohort:[${cohort.map((t) => `${t.key.replace(/-teaser\d?$/, "")}:${verdict(t)}`).join(" ")}]`);

  if (state.recovered || cfg.currentLever >= MAX_LEVER) { saveState(state); return; }

  const failed = cohort.some((t) => {
    const ageH = (now - t.publishedAt) / 3600e3;
    const latest = state.measurements[t.key]?.samples.at(-1);
    return ageH >= FAIL_AGE_H && latest && latest.views < FAIL_VIEWS;
  });
  if (!failed) { saveState(state); return; }

  const next = (cfg.currentLever || 1) + 1;
  console.log(`experiment: cohort FAILED 2h test -> advancing to lever ${next}`);
  if (!applyLever(cfg, next)) { saveState(state); return; }
  cfg.leverHistory = [...(cfg.leverHistory || []), { lever: next, reason: "2h-fail", at: cfg.currentLeverAppliedAt }];
  if (pushConfig(cfg, next)) {
    console.log(`experiment: lever ${next} live — next teasers measure the new rung`);
  }
  saveState(state);
}

main().catch((e) => { console.error(`experiment-watch error: ${e.message}`); process.exit(0); });
