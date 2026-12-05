# CR-006: Cinematic teaser renderer (product-quality survival lever)

## What / Why

PO decision 2026-12-05. Data: the first clean-cohort teaser after the
cold-open revert measured ZERO views at every checkpoint (0.07h through
2.66h) — not suppressed distribution of a weak product, no distribution
at all. Config levers (titles, variants, opening frames) are cosmetic
against what this pattern indicates: channel-level content-farm
suppression, where the algorithm distrusts mass-produced formulaic
uploads. The only real way out is a product that is visibly, measurably
NOT mass-produced filler: cinematic motion instead of static images.

Research input (2026-12-05): Vincentwei1021/video-shotcraft (Apache
2.0) shot recipe knowledge — tension camera moves, depth-layer
parallax, crash-zoom punch, restraint discipline (<=2 motion languages
per film); video-talkcraft engineering patterns (word-locked motion —
we already have whisper word timings committed per beat).

## Scope

New teaser renderer alongside the ffmpeg one:

- `src/teaser/CinematicTeaser.tsx` — Remotion composition,
  1080x1920/30fps:
  - every scene image in constant slow parallax push-in (anti-static
    discipline: nothing on screen may be motionless)
  - crash-zoom micro-punch on tension beats (<=1 per teaser)
  - 10-frame crossfade scene transitions
  - kinetic word-by-word captions driven by committed whisper timings
  - horror grade: cold desaturation, vignette, film grain, sparse
    brightness flicker, pull-back-darken ending
  - audio contract unchanged: same beat concat mp3, 50s cap, fade
- `scripts/render-cinematic-teaser.mjs` — build spec assembly +
  audio pre-concat + remotion render, writing the SAME output path
  as make-long-teaser (`out/teaser-<slug>.mp4`) so upload/ledger/
  pin pipeline is untouched.
- Experiment integration: `experiment-config.json` gains
  `teaserRenderer` ("ffmpeg" default | "cinematic"). The teaser-ahead
  workflow step branches on it. Flip is a deliberate PO decision —
  deploying mid-ladder is acceptable because at literally-zero
  distribution there is nothing left to confound, but the flip
  happens after local frame-QA passes, not before.

## Impact assessment

- CI cost: +1-3min per teaser render (1500 frames vertical) x 3-5
  teasers/day — acceptable.
- Risk: render crashes in CI kill the teaser-ahead slot. Mitigation:
  fallback — if the cinematic render fails, the step falls back to
  make-long-teaser so a slot is never burned.
- No changes to upload/pin/ledger logic. No new secrets. Remotion
  already a project dependency.

## Rollback

`teaserRenderer: "ffmpeg"` in experiment-config.json — one line.
