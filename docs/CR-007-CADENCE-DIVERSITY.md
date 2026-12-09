# CR-007: Structural anti-suppression — teaser cadence cap + per-arc visual diversity

## Why (evidence)

Peak teaser views per arc, monotonically declining across 4 consecutive arcs
(all cinematic renders, all technically clean):

| Arc | Peak | Notes |
|---|---|---|
| hom-go-so | 232 | first cinematic, fast pop |
| tieng-khan-phat | 101 | fast pop |
| dam-cuoi-do | 63 | slow late pops |
| xac-song | ~7 | near-zero at 12h |

Zero-era ffmpeg was 0-11 flat. The cinematic leap recovered distribution,
then distribution decayed again *while quality stayed constant*. Under every
competing hypothesis (format fingerprint learning, audience fatigue from
repeated similar impressions, channel-level farm-cadence signal) the same
structural response is correct: publish fewer, make each more distinct.

Cosmetic levers are exhausted (CR-004 ladder); ao-sen cohort cannot change
this decision because the trend is cross-arc, not within-arc.

## What changes

1. **Teaser cadence cap: max 1 teaser per 20h** (was 3-5/day).
   Enforced inside `next-teaser-ahead-slug.mjs` by scanning the ledger —
   cron slots may fire but the picker emits nothing. The surviving slot
   pattern lands more often near VN waking/prime hours by probability.
2. **Teaser priority: new-arc `tap-01` first.** Discovery surface is new
   stories; continuation-episode teasers only emit when no arc-start teaser
   is pending. (Funnel is 0% anyway; teasers exist for discovery.)
3. **Per-arc visual identity in the cinematic renderer.** Seeded by arc slug
   hash (deterministic): caption highlight color (amber/crimson/cold-white),
   caption vertical anchor band, grade tint (cold blue/sepia/green-tinged),
   grain+vignette strength. Within an arc identity stays consistent (series
   recognition); across arcs the fingerprint breaks.
4. **Long-form cadence unchanged** — longs receive zero distribution either
   way and carry the watch-hour inventory.

## Impact assessment

- `next-teaser-ahead-slug.mjs`: +cadence gate, +priority reorder. Pure
  picker logic, no workflow changes. Slots firing with empty pick = no-op.
- `src/teaser/CinematicTeaserComposition.tsx`: seeded style params. Same
  assets, same duration contract, same output paths.
- `experiment-config.json`: lever 6 = cadence-diversity, cohort resets.
  Watcher measures the new cohort unchanged.
- Teaser inventory growth slows ~3x. Acceptable: 3 live videos beat
  8 suppressed ones in watch time, subs and algorithmic trust.

## Rollback

Config lever back to 5 restores cadence/diversity defaults (both gates read
config; absence = old behavior).
