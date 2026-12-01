#!/bin/bash
# tokvideo self-heal monitor - launchd service. Every 10min:
#   1. report new CI failures
#   2. pickable queue < 5 -> full refill chain (codex arc -> voiceover -> visuals -> push)
# Env: needs gh auth + codex CLI on PATH for the refill branch.
export PATH="/Users/kazu.nx/.npm-global/bin:/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin"
export HOME=/Users/kazu.nx
cd /Users/kazu.nx/devin_app/tokvideo || exit 1
LOCK=/tmp/tokvideo-refill.lock
LOG=/tmp/tokvideo-monitor.log

# Emits "ready:unpublished" - ready mirrors the CI picker's real gate
# (audio sanity + every beat resolves an image/clip whose file exists).
# 2026-12-01: counting scenePrompts/sceneImages FIELDS reported 8
# pickable while can-nha-rong taps 02-04 had zero image files - queue
# looked OK, the chain never ran, CI burned every slot at the coverage
# gate. Asset gaps now trigger the chain the same as a drained queue.
pickable_count() {
node --input-type=module -e "
import fs from 'node:fs';
import { sanityCheckAudio } from './scripts/lib/audio-probe.mjs';
const l=JSON.parse(fs.readFileSync('./src/suckhoe/published-long.json','utf8'));
let ready=0, unpub=0;
for(const f of fs.readdirSync('src/suckhoe/long-form').filter(f=>f.endsWith('.json'))){
  const s=f.replace('.json',''); if(l[s])continue;
  const j=JSON.parse(fs.readFileSync('src/suckhoe/long-form/'+f,'utf8'));
  if(!j.beats?.every(b=>b.speaker==='narrator'))continue;
  if(!j.scenePrompts&&!j.sceneImages)continue;
  unpub++;
  const audio=j.beats.every((_,i)=>sanityCheckAudio('public/audio/suckhoe-long/'+s+'/beat-'+i+'.mp3').ok);
  const vis=j.beats.every((b,i)=>j.beatImages?.[i]||j.sceneImages?.[b.scene]||j.sceneVideos?.[b.scene])
    &&[...Object.values(j.sceneImages??{}),...Object.values(j.beatImages??{}),...Object.values(j.sceneVideos??{})].length>0
    &&[...Object.values(j.sceneImages??{}),...Object.values(j.beatImages??{}),...Object.values(j.sceneVideos??{})].every(r=>fs.existsSync('public/'+r));
  if(audio&&vis)ready++;
}
console.log(ready+':'+unpub);"
}

while true; do
  TS=$(date '+%H:%M %d/%m')
  SINCE=$(date -u -v-2H +%FT%TZ 2>/dev/null || date -u -d '2 hours ago' +%FT%TZ)
  FAILS=$(gh run list --limit 30 --json databaseId,conclusion,createdAt \
    --jq '.[]|select(.conclusion=="failure")|select(.createdAt>"'$SINCE'")|.databaseId' 2>/dev/null | tr '\n' ' ')
  git pull --rebase -q 2>/dev/null
  COUNTS=$(pickable_count)
  READY=${COUNTS%%:*}
  UNPUB=${COUNTS##*:}
  LAST=$(node -e "const l=require('./src/suckhoe/published-long.json');const t=Object.values(l).map(e=>e.publishedAt).filter(Boolean).sort().pop();console.log(t?((Date.now()-Date.parse(t))/36e5).toFixed(1):'?')")
  echo "$TS ready:$READY unpublished:$UNPUB last_upload:${LAST}h fails:${FAILS:-none}" >> "$LOG"
  if { [ "$READY" -lt 5 ] || [ "$READY" -lt "$UNPUB" ]; } && [ ! -f "$LOCK" ]; then
    echo "$TS QUEUE_LOW/GAPS -> refill chain" >> "$LOG"
    touch "$LOCK"
    ( /Users/kazu.nx/devin_app/tokvideo/scripts/local/refill-chain.sh >> /tmp/tokvideo-refill.log 2>&1; rm -f "$LOCK" ) &
  fi
  sleep 600
done
