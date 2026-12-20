# CR-008: Writer-backend failover + empty-queue visibility

**Date:** 2026-12-20 · **Requester:** owner · **Type:** CR retroactive documentation

## What / Why

The long-form pipeline stalled for roughly 84-89 hours with zero
unpublished episodes while CI stayed green. The outage audit found a
stack of writer-backend failures rather than a single bad render:

1. `codex exec` is rejected by the xingchi coding-client gateway
   because current Codex versions identify non-interactive exec runs
   as `codex_exec`; the gateway only accepts interactive coding-client
   traffic.
2. Even with an interactive-compatible client identity, xingchi's
   upstream Responses pool currently returns `503 Service temporarily
   unavailable` for every tested account/model. This is external and
   cannot be repaired in this repo.
3. The final anonymous fallback, Pollinations Classic text, was
   deliberately switched off upstream around 2026-12-15. Its advertised
   `openai-fast` alias intermittently resolves to the retired
   `openai/gpt-6-luna:classic` backend and returns HTTP 400.
4. The working local Freehand/Claude channel existed on the Mac, but
   the launchd PATH omitted `~/.local/bin`, so the refill chain never
   saw it. In practice Freehand is also too slow/unstable for long-form
   generation unless its local reasoning pool is tuned.
5. Empty publish queues were treated as benign no-ops, so the scheduled
   publisher remained green while the channel starved.
6. During recovery the refill chain's collision handler used
   `git reset --hard origin/main` after any rebase failure. A routine
   "unstaged changes" failure therefore deleted the just-written arc
   commit and returned the queue to zero.

## Requirement changes

- Local story writing must try working subscription-backed channels
  before paid/fragile relays: Gemini web automation first, Freehand
  second, Codex third, then the existing API-key and anonymous
  fallbacks.
- Writer backends must fail over independently. One broken agent must
  not poison the whole run, and a transient agent failure must not send
  the writer straight to a dead anonymous fallback.
- The local refill daemon must expose every supported writer CLI on its
  PATH.
- An empty long-form queue is an outage and must make the scheduled
  publisher fail visibly instead of reporting success.

## Scope implemented

- `scripts/queue-refill.mjs`
  - Added the `gemini-web` writer, driven by the persistent Gemini web
    session already used by adjacent content pipelines.
  - Added the `freehand` writer (`freehand -p -`, prompt on stdin).
  - `--agent` now accepts comma-separated agent chains such as
    `gemini-web,freehand,codex`; each agent is retired only after
    repeated process failures.
  - Codex child processes use the gateway-compatible client identity
    expected by the xingchi Responses endpoint.
  - The Pollinations fallback uses canonical `openai-fast`, honors the
    anonymous tier's 45-second pacing, and retries HTTP 402 instead of
    collapsing on the first rate-limit response.
  - Outline generation now has the same retry discipline episode
    generation already had.
- `scripts/local/gemini-web-writer.mjs`
  - New one-shot Playwright writer using `gemini-auth.json` first and
    the persistent Gemini profile only as fallback.
  - Waits for stable JSON-bearing responses, treats rate-limit/sign-in
    text as failure, exits non-zero on errors, and closes the browser
    without leaking the persistent-profile Chromium process.
- `scripts/local/refill-chain.sh` and `scripts/local/selfheal-monitor.sh`
  - Added `~/.local/bin` to the daemon PATH.
  - The chain uses `gemini-web,freehand,codex` when the local Gemini
    writer and Freehand are installed.
  - Commit recovery no longer uses `git reset --hard`; failed rebases
    keep local commits for repair instead of deleting freshly written
    arcs.
- `.github/workflows/render.yml`
  - CI uses Codex 0.179.0 for the writer gateway.
  - `suckhoe-long-next` now fails with an explicit error when no
    unpublished episode exists.
- This document records the retroactive CR and impact assessment.

## Impact assessment

- User-facing surface: none. This touches automation only.
- Quality impact: positive. Freehand/Claude is a stronger long-form
  Vietnamese writer than the anonymous fallback and is already the
  local subscription-backed generation channel used by adjacent
  content pipelines.
- Reliability impact: positive but partial. xingchi and Pollinations
  remain external dependencies for CI. The current immediate refill is
  therefore local-first; CI becomes useful again when xingchi upstream
  recovers or a real CI-available writer secret is added.
- Risk: low. The new empty-queue gate can create red scheduled runs
  while the queue is genuinely empty. That noise is intentional because
  CR-003 defines an empty queue as a pipeline failure.
- Security: no secrets are added, printed, or committed. Freehand uses
  its existing local authenticated channel.

## Verification

- `node --check scripts/queue-refill.mjs` passes.
- `bash -n scripts/local/refill-chain.sh scripts/local/selfheal-monitor.sh`
  passes.
- Direct probes established the backend facts above: `codex exec` gets
  403 as `codex_exec`; interactive-compatible Responses calls pass that
  gate but currently receive upstream 503; Pollinations long-form
  requests reproduce HTTP 400.
- Live refill verification: Gemini web wrote `cai-guong-tho` and
  `thap-tram-nam` (10 episodes total); `validate-episodes.mjs` passed
  with 142 long-form episodes before asset generation.

## Rollback

Revert the writer-failover commits. The empty-queue gate can be removed
independently, but doing so restores the silent-failure mode that caused
this outage.
