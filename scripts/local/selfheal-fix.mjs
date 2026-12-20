// CR-005: self-fixing pipeline loop. Runs inside the selfheal monitor
// tick (spawned detached with its own lock — codex diagnosis can take
// minutes).
//
// Loop per owner directive: detect -> read -> fix -> golive -> keep
// checking the monitor.
//   1. Detect: failed CI runs in the last 24h, deduped by error
//      signature (workflow + normalized error line).
//   2. Skip transient flakes: if the same workflow has a GREEN run
//      newer than the failure, it already healed itself.
//   3. Playbook: known shapes (asset gaps, Edge TTS 403, pollinations
//      402, network) are handled without AI — the refill chain owns
//      asset gaps, the rest are environmental.
//   4. Novel failures -> codex exec diagnoses and patches in place,
//      constrained to scripts/|src/, small diffs, node --check clean.
//      Validation failure = patch discarded, nothing committed.
//   5. Golive: validated fixes commit as `selfheal:` and push to main.
//   6. Verify: if the same signature reappears in a run created AFTER
//      the fix push, the fix did not work -> git revert it, push the
//      revert, blacklist the signature so tokens are not burned twice.
//      A green run of the same workflow marks the fix verified.
//
// Circuit breakers: max 1 codex fix/hour, 3/day. State:
// ~/.tokvideo-selfheal-fixes.json

import { execFileSync, execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.join(import.meta.dirname, "..", "..");
const STATE_PATH = `${process.env.HOME}/.tokvideo-selfheal-fixes.json`;

const sh = (cmd, opts = {}) =>
  execSync(cmd, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...opts }).trim();

function loadState() {
  if (existsSync(STATE_PATH)) {
    try { return JSON.parse(readFileSync(STATE_PATH, "utf8")); } catch {}
  }
  return { handled: {}, fixes: {}, blacklist: [], fixTimestamps: [] };
}
const saveState = (s) => writeFileSync(STATE_PATH, JSON.stringify(s, null, 2));

// ---- detection ----------------------------------------------------------
function failedRuns() {
  try {
    const rows = JSON.parse(sh(
      'gh run list --limit 30 --json databaseId,conclusion,createdAt,workflowName',
    ));
    const since = Date.now() - 24 * 3600e3;
    return rows.filter((r) => r.conclusion === "failure" && new Date(r.createdAt).getTime() > since);
  } catch { return []; }
}

function errorLines(runId) {
  let log = "";
  try { log = sh(`gh run view ${runId} --log-failed`, { maxBuffer: 32 << 20 }); } catch {}
  if (!log) return [];
  return log.split("\n")
    .filter((l) => /error|Error|ERROR|exit code|throw|ReferenceError|TypeError/i.test(l))
    .filter((l) => !/##\[|warning|npm warn/i.test(l))
    .slice(0, 12);
}

function normalize(line) {
  return line
    .replace(/\d{4}-\d{2}-\d{2}T[\d:.]+Z?/g, "T")  // ISO timestamps — without this every signature is unique and dedupe never fires
    .replace(/^\S+\s+\S+\s+/, "")           // gh log step+time prefix
    .replace(/0x[0-9a-f]+/gi, "X")
    .replace(/\b\d{5,}\b/g, "N")
    .replace(/\/[\w./-]+/g, "P")             // paths
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

function signatureOf(workflow, lines) {
  const key = lines.map(normalize).find((l) => l.length > 15) || lines.map(normalize)[0] || "unknown";
  return `${workflow}|${key}`;
}

// ---- playbook -----------------------------------------------------------
const TRANSIENT = [
  /edge.?tts|tts.*403|403.*tts/i,
  /pollinations|402/i,
  /ETIMEDOUT|ECONNRESET|ECONNREFUSED|rate.?limit|429/i,
  /network|socket hang up|fetch failed/i,
];
const ASSET_GAP = /visual coverage gate|coverage gate/i;

// ---- codex diagnostician ------------------------------------------------
function codexFix(sig, lines, workflow) {
  const prompt = `You are fixing a failing CI job in this repo (tokvideo - automated YouTube horror-story pipeline, Vietnamese channel).

Failed workflow: ${workflow}
Error signature: ${sig}
Error lines from the failed run log:
${lines.slice(0, 12).join("\n")}

Task: find the root cause in the code and apply a MINIMAL fix by editing files directly. Hard rules:
- Only edit files under scripts/ or src/. NEVER touch .github/, package.json, package-lock.json, experiment-config.json, or any file containing secrets/tokens.
- The smallest correct change only. No refactors, no renames, no comment edits.
- After editing, run node --check on every .mjs/.js file you changed and fix any syntax error before finishing.
- Do NOT run any git command - the wrapper validates and commits.
- If you cannot confidently identify and fix the root cause, edit NOTHING and end your reply with the line CANNOT_FIX.`;
  try {
    execFileSync("codex", ["exec", "--skip-git-repo-check", prompt], {
      cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 64 << 20, timeout: 600000,
      env: { ...process.env, CODEX_INTERNAL_ORIGINATOR_OVERRIDE: "codex_cli_rs" },
    });
  } catch (e) {
    return { ok: false, reason: `codex exited badly: ${e.message.split("\n")[0]}` };
  }

  // Validate the diff before it may exist at all.
  let changed = [];
  try { changed = sh("git diff --name-only").split("\n").filter(Boolean); } catch {}
  if (!changed.length) return { ok: false, reason: "codex made no edit (CANNOT_FIX or no-op)" };
  const allowed = /^((scripts|src)\/)/;
  const forbidden = /^\.github\/|package(-lock)?\.json$|experiment-config\.json/;
  if (changed.length > 3 || changed.some((f) => !allowed.test(f) || forbidden.test(f))) {
    try { sh("git checkout -- ."); } catch {}
    return { ok: false, reason: `diff outside allowlist: ${changed.join(",")}` };
  }
  let statLines = 0;
  try {
    const stat = sh("git diff --shortstat");
    const m = stat.match(/(\d+) insertion/);
    const d = stat.match(/(\d+) deletion/);
    statLines = (m ? +m[1] : 0) + (d ? +d[1] : 0);
  } catch {}
  if (statLines > 200) {
    try { sh("git checkout -- ."); } catch {}
    return { ok: false, reason: `diff too big (${statLines} lines)` };
  }
  for (const f of changed) {
    if (/\.(mjs|js|cjs)$/.test(f)) {
      try { execFileSync("node", ["--check", path.join(ROOT, f)], { stdio: "pipe" }); }
      catch (e) {
        try { sh("git checkout -- ."); } catch {}
        return { ok: false, reason: `node --check failed on ${f}` };
      }
    }
  }
  return { ok: true, changed };
}

function commitAndPush(msg, files) {
  // Stage EXACTLY the files codex touched — `git add -A -- scripts src`
  // would sweep half-written arc JSONs from a concurrent refill-chain
  // run into the fix commit.
  for (const f of files) sh(`git add ${JSON.stringify(f)}`);
  sh(`git commit -m ${JSON.stringify(msg)}`);
  try { sh("git pull --rebase -X ours origin main"); }
  catch {
    try { sh("git rebase --abort"); } catch {}
    sh("git fetch origin main");
    sh("git reset --hard origin/main");
    return null; // fix lost in reset — safer than a wedged repo
  }
  sh("git push origin main");
  return sh("git rev-parse HEAD");
}

// ---- main ----------------------------------------------------------------
async function main() {
  const state = loadState();
  const now = Date.now();
  const runs = failedRuns();
  const actions = [];

  // Pass 1: verification of pending fixes — a NEW failure matching a
  // pending fix's signature means the fix did not work.
  for (const [sha, fix] of Object.entries(state.fixes)) {
    if (fix.status !== "pending") continue;
    const recurrence = runs.find((r) => {
      if (state.handled[r.databaseId]) return false;
      if (new Date(r.createdAt).getTime() < new Date(fix.pushedAt).getTime()) return false;
      const lines = errorLines(r.databaseId);
      return signatureOf(r.workflowName, lines) === fix.signature;
    });
    if (recurrence) {
      actions.push(`fix ${sha.slice(0, 7)} did NOT work (signature back in run ${recurrence.databaseId}) -> reverting`);
      try {
        sh(`git revert --no-edit ${sha}`);
        try { sh("git pull --rebase -X ours origin main"); } catch {
          try { sh("git rebase --abort"); } catch {}
        }
        sh("git push origin main");
        fix.status = "reverted";
      } catch (e) {
        try { sh("git revert --abort"); } catch {}
        fix.status = "revert-failed";
      }
      if (!state.blacklist.includes(fix.signature)) state.blacklist.push(fix.signature);
      state.handled[recurrence.databaseId] = "reverted-fix-recurrence";
    }
  }

  // Pass 2: green-run verification — cheap, no extra gh calls needed
  // beyond one list we already have; use a wider query once per tick.
  let allRuns = [];
  try {
    allRuns = JSON.parse(sh('gh run list --limit 40 --json databaseId,conclusion,createdAt,workflowName'));
  } catch {}
  for (const [sha, fix] of Object.entries(state.fixes)) {
    if (fix.status !== "pending") continue;
    const green = allRuns.find((r) =>
      r.conclusion === "success" &&
      r.workflowName === fix.workflow &&
      new Date(r.createdAt).getTime() > new Date(fix.pushedAt).getTime());
    if (green) {
      fix.status = "verified";
      actions.push(`fix ${sha.slice(0, 7)} VERIFIED (${fix.workflow} green at ${green.createdAt})`);
    }
  }

  // Pass 3: diagnose new failures. Signatures are computed once per
  // run — re-deriving per comparison means repeated gh API calls.
  const sigCache = new Map();
  const batchFixed = new Set();
  for (const run of runs) {
    if (state.handled[run.databaseId]) continue;
    if (!sigCache.has(run.databaseId)) {
      sigCache.set(run.databaseId, { lines: errorLines(run.databaseId) });
    }
    const lines = sigCache.get(run.databaseId).lines;
    const sig = signatureOf(run.workflowName, lines);
    sigCache.get(run.databaseId).sig = sig;
    const text = lines.join("\n");

    // Transient flake self-healed? A newer green run of the same
    // workflow means the pipeline already recovered without us.
    const newerGreen = allRuns.find((r) =>
      r.conclusion === "success" && r.workflowName === run.workflowName &&
      new Date(r.createdAt).getTime() > new Date(run.createdAt).getTime());
    if (newerGreen) {
      state.handled[run.databaseId] = "self-healed";
      continue;
    }
    if (state.blacklist.includes(sig)) {
      state.handled[run.databaseId] = "blacklisted-signature";
      continue;
    }
    // Same root cause already has a fix in flight — never burn a
    // second codex session on it. batchFixed covers multiple runs of
    // one signature inside a single tick.
    const inFlight = Object.values(state.fixes).some((f) => f.status === "pending" && f.signature === sig);
    if (inFlight || batchFixed.has(sig)) {
      state.handled[run.databaseId] = "same-signature-in-flight";
      continue;
    }
    if (TRANSIENT.some((re) => re.test(text) || re.test(sig))) {
      state.handled[run.databaseId] = "transient-ignored";
      actions.push(`${run.workflowName}#${run.databaseId}: transient, ignored`);
      continue;
    }
    if (ASSET_GAP.test(text)) {
      state.handled[run.databaseId] = "asset-gap-refill-owns";
      actions.push(`${run.workflowName}#${run.databaseId}: asset gap — refill chain owns repair`);
      continue;
    }

    // Circuit breakers.
    state.fixTimestamps = state.fixTimestamps.filter((t) => now - t < 24 * 3600e3);
    const lastHour = state.fixTimestamps.filter((t) => now - t < 3600e3).length;
    if (lastHour >= 1 || state.fixTimestamps.length >= 3) {
      actions.push(`breaker: ${lastHour}/hour ${state.fixTimestamps.length}/day — defer ${run.workflowName}#${run.databaseId}`);
      continue;
    }

    actions.push(`${run.workflowName}#${run.databaseId}: novel failure -> codex diagnosing`);
    const res = codexFix(sig, lines, run.workflowName);
    if (!res.ok) {
      state.handled[run.databaseId] = `codex-failed: ${res.reason}`;
      actions.push(`codex could not fix: ${res.reason}`);
      continue;
    }
    const msg = `selfheal: fix ${run.workflowName} failure — ${sig.slice(0, 90)}

Diagnosed and patched by codex inside the self-fixing loop (CR-005).
Validation: allowlisted paths, small diff, node --check clean.
If the same signature recurs, the loop reverts this automatically.

Generated with [Devin](https://devin.ai)

Co-Authored-By: Devin <158243242+devin-ai-integration[bot]@users.noreply.github.com>`;
    const sha = commitAndPush(msg, res.changed);
    if (sha) {
      state.fixTimestamps.push(now);
      state.fixes[sha] = {
        signature: sig, workflow: run.workflowName, runId: run.databaseId,
        pushedAt: new Date().toISOString(), status: "pending", files: res.changed,
      };
      state.handled[run.databaseId] = `fix-pushed:${sha.slice(0, 7)}`;
      batchFixed.add(sig);
      actions.push(`fix LIVE as ${sha.slice(0, 7)} (${res.changed.join(", ")}) — watching for verification`);
    } else {
      state.handled[run.databaseId] = "push-conflict-lost";
    }
  }

  saveState(state);
  if (actions.length) console.log(`selfheal-fix: ${actions.join(" | ")}`);
}

main().catch((e) => { console.error(`selfheal-fix error: ${e.message}`); process.exit(0); });
