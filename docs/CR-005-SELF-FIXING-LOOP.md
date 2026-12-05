# CR-005: Self-fixing pipeline loop (detect -> diagnose -> fix -> golive -> verify)

## What / Why

Owner directive 2026-12-05: the closed loop means "log vào monitor,
sau đó mày tự đọc, tự fix, golive, và lại check monitor liên tục".
CR-003/004 closed the loop for queue gaps (refill-chain) and the
distribution experiment (lever ladder), but CI run failures caused by
code bugs still required a human session: the monitor counted them,
logged them, and nothing happened. That is not a closed loop.

This CR adds the missing remediation layer: when a CI run fails, the
system itself fetches the failure, diagnoses it, applies a fix, pushes
it live, and then keeps watching the monitor to verify the fix — with
automatic revert when a self-fix does not actually green the pipeline.

## Scope

`scripts/local/selfheal-fix.mjs`, invoked every monitor tick:

1. **Detect** — list recent failed CI runs (gh CLI), dedupe by error
   signature (job + normalized error line) so one root cause is never
   "fixed" twice in parallel.
2. **Playbook first** — known transient/environmental signatures
   (coverage-gate asset gaps, Edge TTS 403, pollinations 402, ffmpeg
   flake) get deterministic scripted handling: trigger refill-chain,
   or mark transient/ignore. No AI needed for known shapes.
3. **Codex diagnostician** — unmatched signatures go to `codex exec`
   with a constrained prompt: root-cause + minimal patch, editing only
   `scripts/**` or `src/**`. The wrapper validates the diff before it
   may land: <=3 files, <=200 diff lines, no workflows/package/secrets
   paths, `node --check` passes on every changed js/mjs file.
4. **Golive** — validated fixes commit as `selfheal:` and push
   directly to main (owner accepted this risk explicitly; the safety
   net is verification + revert, not a human gate).
5. **Verify** — the state file tracks every fix commit. Subsequent
   ticks watch new runs: same job goes green -> fix verified; the same
   error signature reappears -> the fix did not work, `git revert` it
   automatically, push the revert, and blacklist the signature so the
   loop cannot burn tokens retrying it forever.
6. **Circuit breakers** — max 1 codex fix/hour, 3/day; blacklisted
   signatures never retry; validation failure discards the patch
   without committing anything.

## Impact assessment

- Monitor tick gains one cheap invocation; codex only fires on novel
  failures, bounded by the breakers.
- Risk: a bad self-fix lands on main. Mitigated by: diff validation
  gates, small-diff constraint, verification pass, auto-revert. Worst
  case is one broken slot cycle before the revert lands — strictly
  better than the status quo, where the pipeline stays red until a
  human session happens.
- No workflow/secret surface changes. No new dependencies.

## Rollback

`experiment-config` unaffected; this loop only touches scripts/src.
Disable by removing the invocation line from selfheal-monitor.sh.
