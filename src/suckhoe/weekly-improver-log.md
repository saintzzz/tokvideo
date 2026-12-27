# Weekly Improver Log - Truyen Ma Dai Ky

## 2026-11-29 (fourth run)

**Data seen:**
- channel-report-vi (28d): 12351 views (was 9292), 2730 watch-min (was
  1631), +52 net subs (was +39), 307 subs. Fourth consecutive week up.
- channel-review.md is one week stale - the Sunday 13:00 UTC cron has not
  fired yet as of this run (last week it landed ~7h late). Report data is
  fresh (regenerated today 14:55 VN), so decisions below rest on it.
- Last week's thumbnail repair verified COMPLETE: all 8 regenerated
  tofu-box thumbs are pushed (thumb-sync.json md5s match local files).
- Retention: 3/7 videos under 15% avg - chuong-chua longs taps 02/04/05
  on 0/8/5 views. Audited the beat text: these are post-fix episodes and
  open correctly on concrete disturbing events; at 5-8 views the numbers
  are noise. No hook action warranted.
- Longs now get real browse impressions: chuong-chua-tap-04 1270 imp @
  2.83% CTR, ghe-mua-lu-tap-03 204 @ 1.47%, ghe-mua-lu-tap-01 94 @ 1.06%.
- Visual audit pairs CTR to thumb content: figure/body-horror thumbs
  (muddy feet tap-04, bloody eye ghe-tap-03, statue face ong-tho-duc-tap-01)
  run 1.5-2.8%; figure-less scenery/prop stills run ~0.5-1% -
  quan-tai-troi-tap-01 dark water 0.58% on 2911 imp (flagged last week,
  second data point), chuong-chua-tap-05 blurry ledger 0.54% on 367,
  ghe-mua-lu-tap-01 misty empty boat 1.06% on 94.
- Root cause found: ARC_SUBJECT in gen-thumb-visuals.mjs lacks entries for
  all 4 newest arcs (chuong-chua, ghe-mua-lu, ong-tho-duc, buc-vai-do) -
  their thumbs generate with NO frightening-figure anchor, so quality is a
  coin flip on whatever thumbnailSubjects the writer produced.
- Measurement gap: the reach table filters to the recent-25 uploads, so
  the 8 repaired thumbs and quan-tai-troi-tap-01 (2911 imp) are all
  invisible - last week's fix literally cannot be measured from the report.

**Decision:** one theme - figure-bearing thumbnails and their
measurability. Restore the intended anchor+subject compose for the new
arcs, widen the reach table so catalog thumbs stay measurable after they
age out of recent-25, and re-roll the 3 confirmed figure-less thumbs.

**Changes:**
- `scripts/gen-thumb-visuals.mjs`: added ARC_SUBJECT entries for
  chuong-chua (ghost monk + buried bell), ghe-mua-lu (drowned woman in
  sampan), ong-tho-duc (reversed bronze head + face in molten metal),
  buc-vai-do (ghost face under red cloth on kapok tree). New warn when an
  arc has no anchor and no thumbPrompt - future arcs fail loudly instead
  of silently shipping scenery thumbs. New SEED_OFFSET env to nudge the
  deterministic seed for re-rolls (otherwise FORCE regenerates the
  identical image on an unchanged prompt).
- `scripts/channel-report.mjs`: reach table now includes older catalog
  videos with >=20 impressions in the window (top 15, marked `*`);
  zero-impressions counter stays scoped to recent uploads.
- Regenerated thumb.jpg + thumb-composed.jpg for quan-tai-troi-tap-01
  (SEED_OFFSET=23 - drowned face under coffin edge), chuong-chua-tap-05
  (anchor roll - hooded monk by the bell), ghe-mua-lu-tap-01 (anchor roll -
  drowned woman rising between planks). All verified visually. Watchdog's
  fix-thumbnails md5-diff pushes them next ticks (3 < 6-push cap).

**Not changed, and why:**
- Hooks/queue-refill: low-retention longs are 5-8 view samples on
  correctly-hooked episodes; teasers retain 21-75%. No evidence.
- Titles: CTR spread is explained by thumbnail content; title-order test
  still premature per last week's reasoning.
- Cadence/render.yml: teasers still spiky (0-956), subs rising, watchdog
  handled dropped ticks itself (dispatched ong-tho-duc-tap-02). No change.
- channel-review CI delay: the job runs but lands hours late on Sundays;
  acceptable since channel-report already covers funnel+reach.
- Ledgers, quarantine, thumb-sync.json: untouched (watchdog owns sync).

## 2026-11-22 (third run)

**Data seen:**
- channel-report-vi (28d): 9292 views (was 5757), 1631 watch-min (was 1115),
  +39 net subs (was +25), 294 subs. Third consecutive week up.
- Retention recovered: 3/13 videos under 15% avg (was 5/7 last week). The
  2026-11-11 beat-1 hook fix is landing - den-dau-xanh teasers hold 21-36%,
  quan-tai-troi longs 15.6-21.9% at 110-132s avg view. No further hook
  tightening warranted.
- New bottleneck is long-form CTR. Longs now get real browse/suggested
  impressions (quan-tai-troi-tap-01 2911, tap-02 1752, den-dau-xanh-tap-02
  825, tap-01 368) but convert at 0.0-1.7% while teasers sit at 2.5-8.5%.
- Root cause found on inspection: the live long thumbnails for the two
  arcs with the most impressions carry a visible tofu box (missing glyph)
  at the end of headline line 1 - "Bai Tha[]", "Ong[]", "Doi[]", "Vang[]".
  The drawtext fix (per-line textfiles, 7734ed4, 2026-11-18) postdates all
  these uploads; only den-dau-xanh-tap-02 was ever re-rendered. Confirmed
  defect on 8 thumbs: den-dau-xanh taps 01/03/04/05, chiec-khan-trang taps
  02/03/04/05.
- The "Shorts -> Long funnel" metric is structurally blind: it counts
  SHORTS-sourced views on longs, but longs are never distributed in the
  Shorts feed and pinned-comment taps attribute to other source types.
  Its own premise comment ("long videos get ~0 browse/suggested
  impressions") is now contradicted by the reach data. The query already
  fetches every source type but threw the breakdown away.

**Decision:** one theme - long-form discovery. Repair the visibly broken
thumbnails that sit on the highest-impression videos, and make the funnel
table report where long views actually enter so next week's data is
actionable.

**Changes:**
- Regenerated `thumb-composed.jpg` locally (full ffmpeg + Arial) for the 8
  confirmed-defect thumbs with the current make-long-thumbnail.mjs. All 8
  verified visually - identical layout, boxes gone. The watchdog's
  fix-thumbnails md5-diff picks these up and pushes them to YouTube on its
  next tick (<=6 pushes/run, ~2 watchdog cycles to cover all 8).
- `scripts/channel-report.mjs`: funnel block now keeps the full
  insightTrafficSourceType breakdown it already fetched and prints a
  "Top sources" column per long video; summary line explains the Shorts
  column's blind spot; stale "only discovery path" comment updated.

**Not changed, and why:**
- Titles: keyword-first format ("Truyen Ma Co Thay | ...") vs premise-first
  is a plausible CTR factor, but teaser-vs-long CTR comparison is confounded
  by different impression surfaces (feed vs browse). Fix the unambiguous
  rendering defect first; revisit title order only if CTR stays <1% after
  repaired thumbs have had a week in the field.
- Hooks/retention: improving on its own (3/13 vs 5/7 under 15%).
- Cadence/render.yml: teaser views still spiky (0-943), subs rising, no
  upload-limit errors - no evidence for a slot change.
- quan-tai-troi-tap-01's murky abstract still (2911 imp, 0.58% CTR - worst
  of all) has no tofu but a weak subject; changing gen-thumb-visuals
  guidance without more data is premature. Note it for next week.
- Retired jobs untouched; ledgers only appended by upload scripts;
  thumb-sync.json left alone (watchdog owns it).

## 2026-11-15 (second run)

**Data seen:**
- channel-report-vi (28d): 5757 views (was 4118), 1115 watch-min (was 710),
  +25 net subs (was +16), 283 subs. Trend up across the board.
- Reach table landed for the first time (channel_reach_basic_a1 CSVs). Long
  episodes get real impressions: cau-khi-tap-04 236, cay-da-tap-02 116,
  cau-khi-tap-01 104, cay-da-tap-01 103, cau-khi-tap-05 68, cau-khi-tap-03 62.
- Found a metric bug while reading it: the report's `CTR%` column prints the
  CSV's raw 0-1 ratio unscaled - "0.05" reads as 0.05% but is actually 5%.
  Verified: 236 imp x 0.05 = ~12 clicks ~ the video's 11 views;
  103 x 0.01 = ~1 ~ its 1 view. True CTR is 1-5% - normal for this scale, so
  no thumbnail emergency. The mislabel nearly produced a wrong diagnosis.
- Teaser->long conversion still ~0.3%: cau-khi-tap-05-teaser 969 views vs
  cau-khi-tap-05 long 3 views; chiec-khan-trang-tap-01-teaser 712 views in <1d.
  The pinned comment is the only bridge and its copy was generic
  ("Nghe TRON TAP day du tren kenh") with no episode identifier.
- Long retention still weak (cau-khi/cay-da longs 1.3-24.5%) but every
  measured episode predates last week's beat-1 hook fix - too early to judge.

**Decision:** one theme - the teaser->long handoff. Fix the CTR metric that
misreads the click surface, and name the concrete episode in the pinned
comment so the only bridge tells viewers exactly what they get.

**Changes:**
- `scripts/channel-report.mjs`: CTR now displayed as a real percent (x100);
  comment notes the CSV field is a 0-1 ratio.
- `scripts/upload-long-teaser.mjs` + `scripts/pin-teaser-comments.mjs`:
  teaser pinned comment now reads `Nghe TRON TAP "<Arc> - Tap N" tai day`
  instead of generic "day du tren kenh". pin-teaser-comments hoists the
  episode JSON read so both branches share arcLabel. Only new/unpinned
  teasers get the new copy - existing pins untouched (no churn).

**Not changed, and why:**
- Hook rules / queue-refill: last week's beat-1 fix is in-flight only; all
  measured longs were written before it. Re-tightening now = acting without
  new evidence.
- Cadence/render.yml: teaser views spiky (0-969), not the sustained >100
  signal required to add slots; no upload-limit errors this week.
- Thumbnails: true CTR 1-5% is acceptable on 60-236 impressions; one video
  at 0% on 62 imp is too small a sample to conclude weakness.
- Legacy/retired jobs untouched; ledgers only appended by upload scripts.

## 2026-11-11 (first run)

**Data seen:**
- channel-report-vi (28d): 4118 views, 710 watch-min, +16 net subs, 275 subs total.
- Funnel: 5/7 videos under 15% avg retention. Mapped videoIds via published-long.json -
  ALL low-retention rows are long-form episodes (mieu-hoang taps 3-5, cau-khi tap-01:
  5.7-13.9%, viewers gone in 13-34s of a ~4min video). Teasers retain fine
  (44.6%, one at 493% = looping).
- Teaser->long conversion near zero: cau-khi teasers 886/249 views but longs 0-11 views.
- Review: winning arcs hu-ma-ga (352 avg teaser views), cau-khi (229), loi-nguyen-gieng-cu
  (189); dead arcs dung-tra-loi (1.0), chuyen-do-dem (0.6), dem-kham-liem (0.0).
  Motif steering already auto-applied into strategy-directives.json.
- Manual beat-1 audit: losing arcs open with narrator self-intro or exposition
  ("Nghe cua toi thuo truoc la buon trau...", "Nguoi ta don rang..."); winning arcs
  open on the cursed object/taboo itself (cau khi, cay da). Correlates with funnel.

**Decision:** one theme - first-30-seconds hook on long-form. Teasers reuse the same
first beats, so this fixes both surfaces at once.

**Changes:**
- `scripts/queue-refill.mjs` SCHEMA_NOTE: new mandatory rule - BEAT 1 of every episode
  must open on a concrete disturbing image/event (cursed object, corpse, strange sound,
  taboo breaking); bans occupation/name/age intros, "nguoi ta don rang", generic
  scenery/weather opens. Beat 2 must escalate into a concrete unanswered question;
  exposition deferred to beat 3+.
- `scripts/queue-refill.mjs` arcPrompt: tap 1 no longer "dat boi canh" - opens at the
  moment the taboo breaks or its first consequence.
- `scripts/pin-teaser-comments.mjs`: replaced an em-dash in pinned-comment copy with a
  hyphen (violated the hyphen-only Vietnamese copy rule; upload-long-teaser already
  uses `-`).

**Not changed, and why:**
- Cadence/render.yml cron: teaser views are spiky (0-886), subs rising (+16) but not a
  sustained >100-everywhere signal; no upload-limit errors. No evidence for a change.
- Titles/thumbnails: premise-first teaser titles already perform on winning arcs; no
  look-alike flag in the review.
- Review script: retention lives in channel-report (Analytics scope), not reachable via
  videos.list - adding it here is out of scope and redundant with channel-report.
- In-flight queue (23 unpublished episodes): prompt changes only affect NEW arcs;
  normalization/ledger untouched, fully backward-compatible.

## 2026-12-06 (fifth run)

**Data seen:**
- channel-report-vi (28d): 13720 views (was 12351), 2628 watch-min (was
  2730), +48 net subs (was +52), 316 subs. Fifth consecutive week up;
  watch-min flat is expected while longs still pull 0-12 views each.
- channel-review.md stale again (last regenerated 2026-11-29; today's
  13:00 UTC cron had not fired by run time - same GitHub cron lag as
  last week, not a job failure). Decisions rest on the fresh report.
- Retention: only 2 longs measured, 1 under 15% (dan-oc-den-tap-01 at
  3.1% on 1 view - noise). No hook action.
- Reach (last week's report change now paying off - catalog videos with
  >=20 imp are visible): the figure-vs-scenery split held, and a second
  pattern emerged: saturated red/high-contrast thumbs run 2.4-3.2%
  (buc-vai-do-tap-02 1998 imp @3.20, chuong-chua-tap-04 3468 @2.62,
  ong-tho-duc-tap-03 188 @2.66, dan-oc-den-tap-03 249 @2.41) while
  murky desaturated thumbs sit at 0.55-0.97% regardless of figure:
  chuong-chua-tap-01 7835 imp @0.75 (channel's top impression source),
  buc-vai-do-tap-05 1130 @0.71, ghe-mua-lu-tap-03 1127 @0.89,
  ong-tho-duc-tap-01 927 @0.97, can-nha-rong-tap-05 182 @0.55.
- Visual audit found a new defect class: model-hallucinated text baked
  into thumbs - buc-vai-do-tap-05 carries a fake caption line
  ("tay dat vao tay Lua"), ghe-mua-lu-tap-03 a fake UI bar fragment
  top-left. The style prompt saying "YouTube ... thumbnail" makes the
  image model draw YouTube's interface.
- Last week's 3 re-rolls: chuong-chua-tap-05 0.54->0.96% (better, still
  <1%), ghe-mua-lu-tap-01 ~flat at 1.04%, quan-tai-troi-tap-01 fell out
  of the reach table (<20 imp this window - unmeasurable).
- Recurring root cause: the 3 newest arcs (can-nha-rong, dan-oc-den,
  hom-go-so) again have no ARC_SUBJECT entry - third week running the
  writer outpaces the anchor table. hom-go-so thumbs came out strong
  anyway (bloody-eyed ghost faces); dan-oc-den shipped murky snail-prop
  thumbs (tap-01 123 imp @0.81, tap-05 57 @0.00).

**Decision:** one theme - thumbnail CTR, round 2. Kill the
hallucinated-text failure mode, restore anchors for the 3 newest arcs,
re-roll the confirmed weak thumbs sitting on the most impressions.

**Changes:**
- `scripts/gen-thumb-visuals.mjs`: THUMB_STYLE now says "horror movie
  thumbnail art" (dropped "YouTube" - the literal cause of fake-UI
  renders) and adds an explicit "no text, no letters, no subtitles, no
  watermark, no user interface elements" guard. Added ARC_SUBJECT for
  can-nha-rong (ghost mother under the bed), dan-oc-den (snail-covered
  ghost at the well), hom-go-so (braid chest + ghost at the well).
- Re-rolled thumb.jpg + thumb-composed.jpg (FORCE, SEED_OFFSET 41/57,
  all visually verified): chuong-chua-tap-01 (murky girl face -> hooded
  ghost monk in fog), buc-vai-do-tap-05 (fake-caption scenery ->
  saturated red cloth on kapok), ghe-mua-lu-tap-03 (fake-UI eye ->
  drowned woman surfacing), can-nha-rong-tap-05 (murky feet -> ghost
  girl crouched in the house), dan-oc-den-tap-01 (murky snail -> ghost
  face rising from the well). Watchdog fix-thumbnails md5-diff pushes
  them next ticks (5 < 6-push cap).

**Not changed, and why:**
- Hooks/queue-refill: 1/2 under 15% on a 1-view sample - noise, no
  evidence.
- Titles: CTR spread still explained by thumbnail content; title-order
  test remains premature.
- Cadence/render.yml: teasers spiky, subs +48, no upload-limit errors.
- dan-oc-den taps 02-05 + ong-tho-duc-tap-01 thumbs: small impression
  samples (57-927); new ARC_SUBJECT covers any future re-roll - watch
  next week's reach data before churning more pushes.
- channel-review cron lag: CI-side GitHub scheduling delay, the report
  already covers funnel+reach; noting it twice is enough unless it
  misses a full week.
- Ledgers, quarantine, thumb-sync.json: untouched (watchdog owns sync).

## 2026-12-13 (sixth run)

**Data seen:**
- channel-report-vi (28d): 12248 views (was 13720), 2293 watch-min (was
  2628), +38 net subs (was +48), 320 subs. First down week after five
  consecutive up - growth is slowing, not reversing.
- channel-review.md stale once more (last regenerated 2026-12-06 -
  third week of the same GitHub cron lag). Decisions rest on the fresh
  report committed today 20:49 VN.
- Retention regressed on paper: 6/15 under 15% avg. Mapping videoIds
  shows the weak rows concentrate in dam-cuoi-do (a weak new arc:
  teasers 9-20 views, longs 0-16 views) plus 1-16-view noise samples
  elsewhere. A dead motif, not a hook regression - next review's
  avoidMotifs list absorbs it.
- Thumbnail audit, fourth week of the same root cause: all 5 newest
  arcs (ao-sen, dam-cuoi-do, ben-do-cu, xac-song, tieng-khan-phat)
  shipped with no ARC_SUBJECT entry and no thumbPrompt. Visual check
  confirms the coin-flip: dam-cuoi-do-tap-01 got a figure (bride),
  ao-sen-tap-01 got a jar prop, tieng-khan-phat taps 02/04 got
  near-abstract prop/texture stills.
- Reach ties it to real impressions: tieng-khan-phat-tap-04 589 imp
  @0.85 (abstract red texture), tieng-khan-phat-tap-02 293 @0.68 (crowbar
  prop), dam-cuoi-do-tap-01 632 @0.63 (murky bride), ao-sen-tap-05 211
  @0.95.
- Second pattern confirmed: figure-bearing but desaturated thumbs still
  fail - can-nha-rong-tap-05's own re-roll (ghost girl, near-B&W) sits
  at 296 imp @0.34 while saturated red/amber thumbs run 2.4-3.2%.

**Decision:** one theme - the thumbnail figure anchor, made structural.
Stop patching ARC_SUBJECT by hand every week: the writer now emits the
anchor once at outline level and every episode JSON carries it, so a new
arc can never ship anchor-less again. Backfill anchors for the 5 arcs
already shipped, force the saturated palette in the style string, and
re-roll the 3 confirmed-weak thumbs on the most impressions.

**Changes:**
- `scripts/queue-refill.mjs`: arcPrompt outline JSON gains
  `arcThumbAnchor` (one recurring frightening figure/face per arc);
  SCHEMA_NOTE describes the field; normalizeEpisode writes it onto every
  episode (outline value preferred, episode-emitted value as fallback).
  Backward-compatible - missing field degrades to today's behavior.
- `scripts/gen-thumb-visuals.mjs`: arcAnchor now falls back to
  `episode.arcThumbAnchor`; ARC_SUBJECT remains the override + covers
  pre-change arcs. Warn updated. THUMB_STYLE adds "vivid saturated
  deep-red and amber palette" (murk kills even figure thumbs). Added
  ARC_SUBJECT entries for ao-sen, dam-cuoi-do, ben-do-cu, xac-song,
  tieng-khan-phat.
- Re-rolled thumb.jpg + thumb-composed.jpg (FORCE, SEED_OFFSET=63, all
  visually verified): tieng-khan-phat-tap-04 (abstract texture ->
  kneeling praying ghost), tieng-khan-phat-tap-02 (crowbar prop ->
  white-robed ghost girl), dam-cuoi-do-tap-01 (murky bride -> saturated
  red-veiled bride). Watchdog fix-thumbnails md5-diff pushes them next
  ticks (3 < 6-push cap).
- `node --check` both edited scripts: OK. `validate-episodes.mjs`: 132
  episodes OK.

**Not changed, and why:**
- Hooks/queue-refill beat rules: the retention dip is a weak-arc
  artifact (dam-cuoi-do) plus sub-20-view noise; motif steering already
  handles dead arcs. No new hook evidence.
- Cadence/render.yml: one down week, subs still +38, no upload-limit
  errors - no signal for a slot change.
- can-nha-rong-tap-05: already re-rolled once; the saturation style fix
  is the systemic response - re-rolling it again blind is churn. Watch
  next week's reach data.
- Titles: CTR spread is still explained by thumbnail content; the
  title-order test stays premature.
- channel-review cron lag: reported two weeks running; the report
  covers funnel+reach so the only cost is a stale motif list for one
  queue-refill cycle. Escalate only if a full review week is missed.
- ao-sen/dam-cuoi-do/ben-do-cu/xac-song thumbs not flagged above:
  impression samples are thin (0-211); ARC_SUBJECT now covers any future
  re-roll - decide on next week's data.
- Ledgers, quarantine, thumb-sync.json: untouched (watchdog owns sync).

## 2026-12-20 (seventh run)

**Data seen:**
- channel-report-vi (28d): 10615 views (was 12248), 1768 watch-min (was
  2293), +28 net subs (was +38), 322 subs. Second consecutive down week;
  watch-min keeps sliding because longs still pull 0-24 views each.
- channel-review.md regenerated 2026-12-14 - a week stale at run time
  (same Sunday cron lag, fourth week). A full review week has NOT been
  missed, so per last week's note this still does not escalate.
  Decisions rest on the fresh report committed today.
- Retention on paper regressed to 10/25 under 15% avg, but the weak rows
  are 0-19-view noise; every video with a real sample (20+ views) holds
  18-81%. No hook evidence.
- Last week's measurable re-roll verdict is in: dam-cuoi-do-tap-01 went
  632 imp @0.63 -> 144 @3.47 (5.5x CTR). The figure+saturated formula
  confirmed working. tieng-khan-phat taps 02/04 fell below the 20-imp
  floor - unmeasurable, not failed.
- New weak-thumb set on the largest live impression blocks:
  xac-song-tap-01 514 imp @0.00 (visual check: door/bolt scenery, the
  model dropped the ARC_SUBJECT figure - generation-luck failure, not a
  missing config; taps 02/03/05 same arc carry figures and run
  1.90-3.65%), ben-do-cu-tap-01 2735 @1.43 (figure but desaturated -
  pre-12-13 style, biggest impression block this week), ao-sen-tap-04
  924 @1.08, ao-sen-tap-02 758 @1.32, ao-sen-tap-03 668 @1.20 (all
  desaturated figure/prop thumbs predating the saturated-palette style).
- Shorts->Long funnel still 0/78: all long views arrive via
  RELATED_VIDEO. Teaser description already carries the direct watch
  link + arc playlist link + named pinned comment - the upload-time
  bridge has no missing piece left; the lever remains long-thumb CTR.

**Decision:** one theme - re-roll the confirmed-weak thumbs burning the
largest impression inventory, under the now-validated figure+saturated
compose. The structural fix (arcThumbAnchor + palette style) covers new
arcs; this week's work is the catalog tail generated before it.

**Changes:**
- Re-rolled thumb.jpg + thumb-composed.jpg (FORCE, SEED_OFFSET 71;
  ben-do-cu-tap-01 needed a second pass at 83 after Pollinations 402
  backoff; all visually verified):
  xac-song-tap-01 (door scenery -> drowned ghost face against the
  door), ben-do-cu-tap-01 (desaturated face -> ghost rising between
  dock planks), ao-sen-tap-02 (rooster prop -> woman in lotus pond,
  tear-streaked red eyes), ao-sen-tap-03 (shrouded lump -> woman in a
  rotted hull), ao-sen-tap-04 (beaten man's face -> woman in the pond
  by candlelight). Watchdog fix-thumbnails md5-diff pushes them next
  ticks (5 < 6-push cap).
- No script edits this week, so no node --check needed; assets only.

**Not changed, and why:**
- Hooks/queue-refill: low-retention rows are sub-20-view noise; real
  samples hold. No evidence.
- Titles: CTR spread is still explained by thumbnail content; the
  title-order test stays premature (fourth week deferred).
- Cadence/render.yml: two down weeks but subs still +28, teasers spiky
  not sustained, no upload-limit errors - no slot signal.
- ao-sen-tap-01 (572 @1.57) + dam-cuoi-do-tap-05 (586 @1.54): just over
  the weak band and hitting the push cap anyway - watch next week.
- channel-review cron lag: fourth occurrence, but no full week missed;
  report covers funnel+reach. Noted again per the escalation rule.
- Ledgers, quarantine, thumb-sync.json: untouched (watchdog owns sync).

## 2026-12-27 (eighth run)

**Data seen:**
- channel-report-vi (28d): 6637 views (was 10615), 984 watch-min (was
  1768), +15 net subs (was +28), 331 subs. Third consecutive down week
  and the steepest drop yet - teaser spikes are landing less often
  (this week's best: 726, 511, 334 vs prior weeks' ~950s), and longs
  still pull 0-25 views each.
- channel-review.md dated 2026-12-20 - a week stale at run time (same
  Sunday cron lag, fifth occurrence; the 12-20 review did land ~4.5h
  late, so still no full week missed). Decisions rest on the fresh
  report committed today.
- Retention: 4/10 under 15% avg but every weak row is a 0-7-view noise
  sample; the only real sample (129 views) holds 88.7%. No hook action.
- Structural thumb fix verified working: every arc written after
  2026-12-13 carries arcThumbAnchor, and visual audit confirms all
  audited thumbs now bear figures. The failure mode moved upstream:
  this week's weak cluster is STYLE drift, not missing anchors -
  khuc-song-trang taps 02/03/04 generated anime-illustration faces
  (0.00-0.35% CTR on 128-572 imp), ong-dat-cop taps 04/05 came out
  sepia-mud (1.04% on the week's biggest recent block 1250 imp, 0.00%
  on 226). All generated after the 12-13 saturated-palette fix, so the
  style string still under-constrains the model: nothing forced
  photorealism, Flux drifted to illustration on face prompts.
- Also confirmed on inspection: khuc-song-trang-tap-01 shipped a rooster
  prop (788 imp @1.52) - the writer's anchor fragment "rooster feather
  tangled in wet hair" let the bird win the frame over the ghost.
- cai-guong-tho carries the channel's biggest live impression blocks:
  tap-02 2154 @1.02 (visual: plain pale face, weak horror read),
  tap-05 1354 @1.26 (striking red eyes - keep), tap-01 673 @2.67
  (good). One weak sibling on the largest inventory is worth a re-roll.
- Last week's re-roll verdicts: xac-song-tap-01 66 imp @0.00 (pushed;
  sample too small to convict - hold), ben-do-cu-tap-01 and ao-sen taps
  02/03/04 all fell below the 20-imp floor - unmeasurable this window,
  not failed.
- Audit friction hit this run: every per-video table prints raw
  videoIds, so the thumb audit required a manual published-long.json
  lookup per row. Recurring weekly cost.

**Decision:** one theme - thumbnail CTR round 3. Force photorealism in
the style string (kill the anime/illustration drift), pin a ghost-led
ARC_SUBJECT for khuc-song-trang so the prop can't win the frame again,
re-roll the six confirmed-weak thumbs sitting on real impression
inventory. Plus one review-quality fix: slug columns in the report so
next week's audit starts mapped.

**Changes:**
- `scripts/gen-thumb-visuals.mjs`: THUMB_STYLE now leads with
  "photorealistic horror film still, photograph of a real Vietnamese
  actor in ghost makeup" and bans anime/cartoon/illustration/painting/
  3d render explicitly. Added ARC_SUBJECT for khuc-song-trang (drowned
  ghost woman face-up on the sandbar, bound to a stone slab - matches
  the arc's actual imagery).
- `scripts/channel-report.mjs`: vidToSlug map built once from
  published-long.json; Episode column added to the funnel, Shorts->Long
  and reach tables. The funnel block now derives longIds from the same
  map instead of re-reading the ledger.
- Re-rolled thumb.jpg + thumb-composed.jpg (FORCE, SEED_OFFSET=97,
  Pollinations 402 backoff needed multi-attempt retries on 4/6 - all
  landed via the model chain; all 6 visually verified photoreal with
  legible figures): khuc-song-trang-tap-02 (anime girl -> real woman
  half-drowned), khuc-song-trang-tap-03 (anime murk -> face breaking
  green water), khuc-song-trang-tap-04 (dark murk -> corpse floating
  face-up), ong-dat-cop-tap-04 (back-of-head -> clay-faced man),
  ong-dat-cop-tap-05 (sepia blob -> staring man in forest mist),
  cai-guong-tho-tap-02 (plain pale face -> scratched face beside the
  mirror). Watchdog fix-thumbnails md5-diff pushes them next ticks
  (6 = push cap, all land in one tick).
- `node --check` both edited scripts: OK.

**Not changed, and why:**
- Hooks/queue-refill: weak retention rows are 0-7-view noise; real
  samples hold 54-88%. No evidence.
- Titles: CTR spread is still explained by thumbnail content (same
  title format, 0.35 vs 2.67% across sibling taps). Fifth week
  deferred - but the defensible window is closing; if next week's
  re-rolls don't lift these blocks above ~1.5%, title order becomes
  the remaining variable.
- Cadence/render.yml: three down weeks is a volume signal, not a slot
  signal - teasers still spike 726, subs still +15, no upload-limit
  errors, watchdog self-healed its one dropped tick
  (thap-tram-nam-tap-02). No change.
- khuc-song-trang-tap-01 (rooster prop @1.52 on 788 imp): over the
  weak band and thematically correct for a "ga gay lac giong"
  episode; the new ARC_SUBJECT covers any future re-roll. Watch next
  week.
- xac-song-tap-01: already re-rolled once, 66-imp sample - third roll
  blind is churn. Watch.
- channel-review cron lag: fifth occurrence, no full week missed per
  the standing escalation rule; moving the cron earlier only narrows
  the lag window probabilistically - not worth churning render.yml on
  a guess while channel-report covers decisions.
- Ledgers, quarantine, thumb-sync.json: untouched (watchdog owns sync).
