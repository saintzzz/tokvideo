# CR-003: Never-empty queue + pipeline resilience

**Date:** 2026-12-02 · **Requester:** owner · **Type:** CR (requirement change)

## Requirement

Owner directive: "luôn luôn có hàng chờ, đừng để pipeline lỗi nữa" —
the long-form queue must never run dry, and the pipeline must not
fail silently again. Standing requirement, not a one-off fix.

## Current state (audit 2026-12-02)

- Ready queue: 5 episodes (`can-nha-rong-tap-05`, `ong-tho-duc` tap-02..05).
  Cadence observed ~1 long/day + 5 teaser slots → 5 days of runway.
- Self-heal chain works (can-nha-rong gap-repair proved end-to-end),
  but four real holes can still drain or corrupt the queue.

## Defects found

1. **Motif pool exhaustion → silent overwrite (critical).**
   `MOTIF_POOL` has 8 motifs; 6 already used. `pickMotif()` falls back
   to a random USED motif, and `writeFileSync` overwrites the existing
   `*-tap-0N.json` in place — new beats on an old slug desync every
   committed asset (audio, captions, images) and corrupt what CI
   renders. ~10 days of runway remain before this fires.
2. **Buffer too thin.** `MIN_QUEUE=5`, one arc (5 eps) per chain run.
   Owner's 6-slots/day ceiling would drain it in under a day.
3. **Silent-failure modes.**
   - Chain killed mid-run → `/tmp/tokvideo-refill.lock` persists
     forever → monitor never fires again → total silence.
   - `queue-refill` failure (codex outage/key dead) is swallowed by
     `|| true` → monitor refires every 10 min forever, burning codex
     sessions with no backoff and no alert.
   - `unpublishedSlugs()` counts quarantined episodes
     (`quan-tai-troi-tap-03`) toward `pending` — phantom inventory.
   - No escalation channel: a dead chain is invisible until the
     channel stops posting.

## Changes

1. `scripts/queue-refill.mjs`
   - `MOTIF_POOL` 8 -> 40+ Vietnamese folk-horror motifs (~200 days of
     runway at 1 arc/5 days).
   - Loop: keep writing arcs until `pending >= MIN_QUEUE`, capped at
     `MAX_ARCS_PER_RUN=2` to bound a chain run.
   - Hard guard: refuse to overwrite an existing episode JSON.
   - `unpublishedSlugs()` excludes quarantined slugs (same
     `isBlocked` gate the pickers use).
   - `MIN_QUEUE` default 5 -> 10.
   - `pickMotif()` throws a loud "pool exhausted" error instead of
     falling back to a used arc.
2. `scripts/local/selfheal-monitor.sh`
   - Refill trigger `READY<5` -> `READY<8` (fires earlier; asset-repair
     triggers unchanged).
   - Stale-lock sweep: lock older than 90 min is removed + logged
     (a chain run takes ~30-60 min max).
   - Alert: 6 consecutive ticks (1h) with unmet need or thin ready
     queue after a chain run -> `ALERT` line in monitor log.
3. `scripts/local/refill-chain.sh`
   - Codex failure cooldown: if queue-refill exits non-zero, stamp a
     cooldown file and skip the codex branch for 60 min (repair
     stages still run every pass).

## Impact

- Behavior change: deeper buffer (10 unpublished vs 5), earlier
  trigger, ~40 motifs of headroom. No CI workflow changes needed —
  the watchdog's CI refill benefits from the same pool/loop fixes.
- Risk: low. All changes are in local automation + one library-free
  script; nothing user-facing. The overwrite guard is additive.
- Revert: single commit, no state migration.

## Verification

- `node --check` all touched files; dry-run `queue-refill` (no
  `--write`) prints pending count respecting quarantine.
- `queue_probe` output unchanged in shape (monitor parses it).
- Confirm no existing episode JSON is touched by a refill run.
