# CR-004: Fully autonomous closed-loop experiment ladder

## What / Why

Owner directive 2026-12-05: "mày phải tự động làm tất cả những cái trên
theo quy trình khép kín, chứ tao không làm cùng mày đâu" — the
distribution-recovery experiment must run end-to-end without any human
in the loop. The CR-003-adjacent watcher (commit 10ebecf) stopped at
lever 2 and raised NEEDS_HUMAN afterwards; that state is useless when
the human never comes. The ladder must cover every reversible lever and
terminate in a deliberate steady state, never in a wait-for-human one.

## Scope

Lever ladder (cumulative — each rung keeps the previous rungs applied,
because the direction of travel is toward fewer distribution-risk
signals; reversal tests belong to the post-recovery phase):

1. cold-open off, teaser variant-3 off — applied manually 2026-12-05
2. teaser variant-2 off (exact November formula) — already automated
3. teaser titles go standalone: the `(xem trước)` / `(cao trào)` /
   `(hồi kết)` suffixes literally label every Short as a cut-down
   trailer of another video — a derivative-content signal to the
   dedupe systems and weak click copy. Standalone mode: mystery
   premise only, no suffix. Safe because rung 2 already removed the
   multi-variant collision the suffixes existed to disambiguate.
4. opening visual: first frame = the punch beat's scene still instead
   of hook.jpg — visual novelty in the feed (every teaser opening on
   the same hook-card composition reads as repost) WITHOUT the
   context-free audio rewind that made cold-open fail.
5. STEADY — ladder exhausted. Stop flipping; channel-level suppression
   recovery is time-based, not config-based. Keep publishing the best
   known formula, keep measuring, report weekly. This is a deliberate
   terminal state, not a failure.

## Impact assessment

- `experiment-config.json` — new fields: currentLever, titleMode,
  openingVisual. Plain JSON, watcher-flippable.
- `scripts/upload-long-teaser.mjs` — title template gate. Risk: dedupe
  derives variant from the suffix; standalone mode is only correct
  because variants are off at that rung — guard: suffix mode force-
  stays if variant2/3 are somehow re-enabled.
- `scripts/make-long-teaser.mjs` — imgCandidates ordering gate.
- `scripts/local/experiment-watch.mjs` — per-lever cohort tracking
  (cohort = teasers published after the current lever's appliedAt),
  ladder advance on 2h failure, recovery freezes the ladder, STEADY
  terminal. No human-required states.
- CI picks up flips on the next teaser slot via git push; no workflow
  changes needed.

## Rollback

Every lever is a JSON value; flipping back is a one-line commit. The
watcher never deletes levers, only advances.
