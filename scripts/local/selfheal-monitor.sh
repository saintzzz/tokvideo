#!/bin/bash
# tokvideo self-heal monitor - launchd service. Every 10min:
#   1. report new CI failures
#   2. any unpublished episode missing a required file (audio/captions/
#      thumb/visual coverage) -> refill chain repairs it
#   3. fewer than 8 fully-ready episodes -> refill chain writes a new arc
# Env: needs gh auth + codex CLI on PATH for the refill branch.
#
# 2026-12-01 design note: the trigger is the MISSING-FILE LIST itself,
# not a count. The old monitor counted scenePrompts/sceneImages FIELDS
# and reported 8 "pickable" while can-nha-rong taps 02-04 had zero image
# files - the queue looked healthy, the chain never ran, and CI burned
# every slot at the coverage gate. Existence checks cannot phantom.
export PATH="/Users/kazu.nx/.local/bin:/Users/kazu.nx/.npm-global/bin:/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin"
export HOME=/Users/kazu.nx
cd /Users/kazu.nx/devin_app/tokvideo || exit 1
LOCK=/tmp/tokvideo-refill.lock
LOG=/tmp/tokvideo-monitor.log

# Emits one line: "ready|ep1,ep2,..." where ready = unpublished episodes
# whose every required asset exists on disk (same gate as the CI picker:
# per-beat audio sanity + every beat resolves an image/clip + files on
# disk + captions dir + hero image) and the comma list = episodes still
# missing something. Quarantined/black-gated slugs are excluded - the
# chain would loop forever on an unfixable file otherwise.
queue_probe() {
node --input-type=module -e "
import fs from 'node:fs';
import { sanityCheckAudio } from './scripts/lib/audio-probe.mjs';
import { loadQuarantine, isBlocked } from './scripts/lib/quarantine.mjs';
const l=JSON.parse(fs.readFileSync('./src/suckhoe/published-long.json','utf8'));
const q=loadQuarantine();
const missing=[];
let ready=0;
for(const f of fs.readdirSync('src/suckhoe/long-form').filter(f=>f.endsWith('.json'))){
  const s=f.replace('.json',''); if(l[s])continue;
  const fp='src/suckhoe/long-form/'+f;
  if(isBlocked(q,s,fp))continue;
  const j=JSON.parse(fs.readFileSync(fp,'utf8'));
  if(!j.beats?.every(b=>b.speaker==='narrator'))continue;
  if(!j.scenePrompts&&!j.sceneImages)continue;
  const gaps=[];
  j.beats.forEach((_,i)=>{if(!sanityCheckAudio('public/audio/suckhoe-long/'+s+'/beat-'+i+'.mp3').ok)gaps.push('audio');});
  if(!fs.existsSync('public/captions/suckhoe-long-'+s))gaps.push('captions');
  if(!fs.existsSync('public/images/suckhoe-long/'+s+'/thumb.jpg')&&!fs.existsSync('public/images/suckhoe-long/'+s+'/hook.jpg'))gaps.push('thumb');
  const refs=[...Object.values(j.sceneImages??{}),...Object.values(j.beatImages??{}),...Object.values(j.sceneVideos??{})];
  const covered=j.beats.every((b,i)=>j.beatImages?.[i]||j.sceneImages?.[b.scene]||j.sceneVideos?.[b.scene])
    &&refs.length>0&&refs.every(r=>fs.existsSync('public/'+r));
  if(!covered)gaps.push('visuals');
  if(gaps.length)missing.push(s+'('+[...new Set(gaps)]+')');else ready++;
}
console.log(ready+'|'+missing.join(','));"
}

while true; do
  TS=$(date '+%H:%M %d/%m')
  SINCE=$(date -u -v-2H +%FT%TZ 2>/dev/null || date -u -d '2 hours ago' +%FT%TZ)
  FAILS=$(gh run list --limit 30 --json databaseId,conclusion,createdAt \
    --jq '.[]|select(.conclusion=="failure")|select(.createdAt>"'$SINCE'")|.databaseId' 2>/dev/null | tr '\n' ' ')
  git pull --rebase -q 2>/dev/null
  PROBE=$(queue_probe)
  READY=${PROBE%%|*}
  NEED=${PROBE#*|}
  LAST=$(node -e "const l=require('./src/suckhoe/published-long.json');const t=Object.values(l).map(e=>e.publishedAt).filter(Boolean).sort().pop();console.log(t?((Date.now()-Date.parse(t))/36e5).toFixed(1):'?')")
  echo "$TS ready:$READY need:[${NEED}] last_upload:${LAST}h fails:${FAILS:-none}" >> "$LOG"

  # CR-003: a chain killed mid-run leaves the lock forever and the
  # monitor silently stops firing — sweep locks older than 90 min.
  if [ -f "$LOCK" ] && [ $(( $(date +%s) - $(stat -f %m "$LOCK") )) -gt 5400 ]; then
    echo "$TS stale refill lock cleared (>90min)" >> "$LOG"
    rm -f "$LOCK"
  fi

  # CR-003: track consecutive cycles where the queue is still short or
  # gaps persist while NO chain is running — 6 ticks (~1h) of unmet
  # need with an idle chain means refill is failing, not working.
  # (While the lock is held the chain is actively repairing; a healthy
  # full refill legitimately spans >6 ticks, so don't count those.)
  if { [ -n "$NEED" ] || [ "$READY" -lt 8 ]; } && [ ! -f "$LOCK" ]; then
    SHORT=$((SHORT + 1))
  elif [ -f "$LOCK" ]; then
    : # chain running — hold the count, don't reset
  else
    SHORT=0
  fi
  if [ "$SHORT" -ge 6 ]; then
    echo "$TS ALERT: queue unhealed for $SHORT cycles (ready:$READY need:$NEED) — chain is failing, check /tmp/tokvideo-refill.log" >> "$LOG"
  fi

  if { [ -n "$NEED" ] || [ "$READY" -lt 8 ]; } && [ ! -f "$LOCK" ]; then
    echo "$TS ${NEED:+gaps:$NEED }${READY:+ready:$READY} -> refill chain" >> "$LOG"
    touch "$LOCK"
    ( /Users/kazu.nx/devin_app/tokvideo/scripts/local/refill-chain.sh >> /tmp/tokvideo-refill.log 2>&1; rm -f "$LOCK" ) &
  fi

  # Distribution experiment (2026-12-05): scrape public view counts of
  # the clean-cohort teasers and auto-fire the lever ladder when the
  # 2h test fails. Cheap — a few small page fetches per tick.
  EXP=$(node scripts/local/experiment-watch.mjs 2>&1 | tail -2 | tr '\n' ' ')
  [ -n "$EXP" ] && echo "$TS $EXP" >> "$LOG"

  # CR-005 self-fixing loop: detect CI failures -> diagnose -> fix ->
  # golive -> verify. Detached with its own lock (codex diagnosis takes
  # minutes; the tick must not block). Stale lock swept at 30min —
  # codex timeout is 10min, so 30 means the wrapper died.
  FIXLOCK=/tmp/tokvideo-fix.lock
  if [ -f "$FIXLOCK" ] && [ $(( $(date +%s) - $(stat -f %m "$FIXLOCK") )) -gt 1800 ]; then
    rm -f "$FIXLOCK"
  fi
  # Fire on new failures OR when fix verification is still pending —
  # the verify/revert passes must run even in green periods.
  FIXPENDING=$(node -e "try{const s=require(process.env.HOME+'/.tokvideo-selfheal-fixes.json');process.stdout.write(Object.values(s.fixes||{}).some(f=>f.status==='pending')?'1':'')}catch{}" 2>/dev/null)
  if { [ -n "$FAILS" ] || [ -n "$FIXPENDING" ]; } && [ ! -f "$FIXLOCK" ]; then
    touch "$FIXLOCK"
    ( node scripts/local/selfheal-fix.mjs >> /tmp/tokvideo-fix.log 2>&1; rm -f "$FIXLOCK" ) &
  fi
  sleep 600
done
