#!/bin/bash
# Refill chain: codex writes arc when queue thin -> repair EVERY gap in
# unpublished episodes (audio+captions -> thumb -> scene visuals) -> push.
# Fired by selfheal-monitor on any missing-file list or ready<8.
export PATH="/Users/kazu.nx/.local/bin:/Users/kazu.nx/.npm-global/bin:/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin"
export HOME=/Users/kazu.nx
cd /Users/kazu.nx/devin_app/tokvideo || exit 1

# commit + push, with race recovery: a failed rebase (CI watchdog refill
# pushed a colliding arc mid-run) gets aborted and the tree reset to
# origin — the remote's same-slug content is canonical, our duplicate
# commit is dropped instead of wedging every future pull (CR-003).
commit_push() {
  msg=$1
  git diff --staged --quiet && return 0
  git commit -m "$msg" || return 0
  # Never reset --hard here: a routine rebase failure used to delete the
  # arc commit the chain had just written (and every uncommitted repair),
  # sending the queue back to zero. Keep the local commit for recovery.
  git pull --rebase -X ours --autostash || {
    git rebase --abort 2>/dev/null
    echo "rebase failed; keeping local commit for recovery" >&2
    return 1
  }
  git push
}

# New-arc writing only when the queue is actually thin — a gap-repair
# trigger must not burn a codex session writing an unneeded arc.
# Cooldown (CR-003): a hard failure (exit 1 — codex outage/dead key)
# stamps a 60-min cooldown so the monitor's 10-min cadence doesn't
# burn a session every tick while the backend is down. Exit 3 (wrote
# arcs but still under MIN_QUEUE) is progress, not failure.
COOLDOWN=/tmp/tokvideo-refill-cooldown
if [ -f "$COOLDOWN" ] && [ $(( $(date +%s) - $(stat -f %m "$COOLDOWN") )) -lt 3600 ]; then
  echo "queue-refill skipped (codex cooldown $(( (3600 - ($(date +%s) - $(stat -f %m "$COOLDOWN"))) / 60 ))min left)"
else
  rm -f "$COOLDOWN"
  WRITER_AGENTS=codex
  if command -v freehand >/dev/null 2>&1; then
    WRITER_AGENTS=freehand,codex
  fi
  if [ -f scripts/local/gemini-web-writer.mjs ]; then
    WRITER_AGENTS=gemini-web,${WRITER_AGENTS}
  fi
  node scripts/queue-refill.mjs --write --agent "$WRITER_AGENTS" || { rc=$?; [ "$rc" = 1 ] && touch "$COOLDOWN"; true; }
fi

# Land the arc JSONs IMMEDIATELY (CR-003): the CI watchdog refill picks
# the same deterministic first-fresh motif — whoever pushes first wins,
# so committing now shrinks the race window from ~15min (old: JSONs sat
# uncommitted through voiceover) to seconds. On a real collision
# "rebase -X ours" keeps the REMOTE (upstream) version — the remote's
# same-slug arc is canonical and our duplicate JSONs get dropped
# cleanly instead of wedging a permanent rebase conflict.
git add -f src/suckhoe/long-form/ 2>/dev/null
commit_push "arc refill: episode JSONs"

# Gap probe: emit "slug:gap1,gap2" per unpublished episode missing files.
# Mirrors selfheal-monitor's queue_probe — quarantined slugs excluded.
GAP=$(node --input-type=module -e "
import fs from 'node:fs';
import { loadQuarantine, isBlocked } from './scripts/lib/quarantine.mjs';
const l=JSON.parse(fs.readFileSync('./src/suckhoe/published-long.json','utf8'));
const q=loadQuarantine();
const out=[];
for(const f of fs.readdirSync('src/suckhoe/long-form').filter(f=>f.endsWith('.json'))){
  const s=f.replace('.json',''); if(l[s])continue;
  const fp='src/suckhoe/long-form/'+f;
  if(isBlocked(q,s,fp))continue;
  const j=JSON.parse(fs.readFileSync(fp,'utf8'));
  if(!j.beats?.every(b=>b.speaker==='narrator'))continue;
  const gaps=[];
  if(j.beats.some((_,i)=>!fs.existsSync('public/audio/suckhoe-long/'+s+'/beat-'+i+'.mp3')))gaps.push('audio');
  if(!fs.existsSync('public/captions/suckhoe-long-'+s))gaps.push('captions');
  if(!fs.existsSync('public/images/suckhoe-long/'+s+'/thumb.jpg')&&!fs.existsSync('public/images/suckhoe-long/'+s+'/hook.jpg'))gaps.push('thumb');
  const refs=[...Object.values(j.sceneImages??{}),...Object.values(j.beatImages??{}),...Object.values(j.sceneVideos??{})];
  const covered=j.beats.every((b,i)=>j.beatImages?.[i]||j.sceneImages?.[b.scene]||j.sceneVideos?.[b.scene])
    &&refs.length>0&&refs.every(r=>fs.existsSync('public/'+r));
  if(!covered)gaps.push('visuals');
  if(gaps.length)out.push(s+':'+gaps.join(','));
}
console.log(out.join('\n'));")

# Repair each gap type with the generator that produces it.
for line in $GAP; do
  s=${line%%:*}; gaps=${line##*:}
  case "$gaps" in *audio*|*captions*)
    RESUME=1 node scripts/generate-voiceover.mjs "suckhoe-long-$s";; esac
  case "$gaps" in *thumb*)
    node scripts/gen-thumb-visuals.mjs "$s";; esac
done
git add -f public/audio/suckhoe-long/ public/captions/ public/images/suckhoe-long/ src/suckhoe/long-form/ 2>/dev/null
commit_push "arc refill: episodes + audio + captions + thumbs"

# Scene visuals last - slowest stage (pollinations retries), so audio/
# thumbs land and push first.
for line in $GAP; do
  s=${line%%:*}; gaps=${line##*:}
  case "$gaps" in *visuals*)
    node scripts/generate-story-visuals.mjs --long "$s";; esac
done
git add -f public/images/suckhoe-long/ src/suckhoe/long-form/ 2>/dev/null
commit_push "arc refill: scene visuals"
echo "refill chain done"
