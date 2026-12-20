#!/usr/bin/env node
// One-shot Gemini-web writer for local queue refill. Reads the prompt on
// stdin and prints only the final response on stdout so callers can treat it
// like a CLI writer backend. Uses the existing subscription browser session;
// no API key is involved.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
const STUDENT_SCRIPTS = path.join(homedir(), "devin_app/student-self-practice-web/scripts");
const AUTH_STATE = process.env.GEMINI_AUTH_STATE || path.join(STUDENT_SCRIPTS, "gemini-auth.json");
const PROFILE = process.env.GEMINI_WEB_PROFILE || path.join(STUDENT_SCRIPTS, "gemini-web-profile");
const INPUT = 'div.ql-editor[contenteditable="true"], rich-textarea [contenteditable="true"], div[contenteditable="true"][role="textbox"]';
const RESPONSE = "message-content";
const RATE_RE = /reached your (usage |)limit|try again (later|tomorrow)|rate.?limit|quota exceeded|too many requests/i;

function killProfileProcesses() {
  try {
    const out = execFileSync("pgrep", ["-f", `--user-data-dir=${PROFILE}`], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    for (const line of out.trim().split(/\n+/).filter(Boolean)) {
      const pid = Number(line);
      if (pid && pid !== process.pid) {
        try { process.kill(pid, "SIGTERM"); } catch {}
      }
    }
  } catch {}
}

function loadChromium() {
  const bases = [ROOT, STUDENT_SCRIPTS, process.env.PLAYWRIGHT_REQUIRE_BASE].filter(Boolean);
  let lastErr = null;
  for (const base of bases) {
    try {
      const req = createRequire(path.join(base, "noop.js"));
      return req("@playwright/test").chromium;
    } catch (e) { lastErr = e; }
  }
  throw new Error(`@playwright/test not found: ${lastErr?.message || "no candidate resolution path worked"}`);
}

async function ensureBestMode(page) {
  try {
    const picker = page.locator('button:has(span.picker-primary-text), [aria-label*="mode picker" i], [class*="input-area"] button:has-text("Flash")').first();
    if (!(await picker.count())) return;
    const cur = (await picker.innerText().catch(() => "")).trim();
    if (/argon|pro|thinking|suy luận/i.test(cur)) return;
    await picker.click();
    await page.waitForTimeout(1200);
    const scope = page.locator('[role="menuitemradio"], [role="option"], [role="menuitem"], li, button');
    for (const re of [/\bpro\b/i, /thinking|suy luận/i, /argon/i]) {
      const opt = scope.filter({ hasText: re }).first();
      if (await opt.count()) { await opt.click(); break; }
    }
    await page.waitForTimeout(800);
    const lvl = scope.filter({ hasText: /^(cao|high)$/i }).first();
    if (await lvl.count()) await lvl.click().catch(() => {});
  } catch {}
}

const prompt = await new Promise((resolve, reject) => {
  let s = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (d) => { s += d; });
  process.stdin.on("end", () => resolve(s));
  process.stdin.on("error", reject);
});
if (!prompt.trim()) throw new Error("empty prompt on stdin");

const chromium = loadChromium();
let browser = null;
let ctx = null;
const usePersistentProfile = !existsSync(AUTH_STATE) && existsSync(PROFILE);
if (existsSync(AUTH_STATE)) {
  browser = await chromium.launch({
    headless: true,
    args: ["--disable-blink-features=AutomationControlled"],
  });
  ctx = await browser.newContext({
    storageState: AUTH_STATE,
    viewport: { width: 1200, height: 800 },
  });
} else if (existsSync(PROFILE)) {
  ctx = await chromium.launchPersistentContext(PROFILE, {
    headless: true,
    viewport: { width: 1200, height: 800 },
    args: ["--disable-blink-features=AutomationControlled"],
  });
} else {
  throw new Error(`no Gemini browser session found at ${AUTH_STATE} or ${PROFILE}`);
}

try {
  const page = await ctx.newPage();
  await page.route("**/*", (route) =>
    ["image", "media", "font"].includes(route.request().resourceType()) ? route.abort() : route.continue());
  await page.goto("https://gemini.google.com/app", { waitUntil: "domcontentloaded" });
  const box = page.locator(INPUT).first();
  await box.waitFor({ timeout: 45_000 });
  await ensureBestMode(page);
  await box.click();
  await page.keyboard.insertText(prompt);
  await page.keyboard.press("Enter");

  const t0 = Date.now();
  let last = "", stable = 0;
  while (Date.now() - t0 < 360_000) {
    await page.waitForTimeout(2_000);
    const texts = await page.locator(RESPONSE).allInnerTexts().catch(() => []);
    const cur = (texts[texts.length - 1] || "").trim();
    if (cur === last && cur.length > 20 && cur.includes("{")) {
      if (++stable >= 8) break;
    } else {
      stable = 0;
      last = cur;
    }
  }
  if (!last || last.length <= 20) throw new Error("gemini-empty-response");
  if (RATE_RE.test(last)) throw new Error("gemini-rate-limited");
  await new Promise((resolve, reject) => {
    process.stdout.write(last + "\n", (err) => err ? reject(err) : resolve());
  });
} catch (e) {
  console.error(e?.stack || e?.message || String(e));
  process.exitCode = 1;
} finally {
  let closed = false;
  const closeAll = Promise.allSettled([ctx?.close(), browser?.close()].filter(Boolean)).then(() => { closed = true; });
  await Promise.race([closeAll, new Promise((resolve) => setTimeout(resolve, 5_000))]);
  if (usePersistentProfile) killProfileProcesses();
  if (!closed) process.exit(process.exitCode || 0);
}
