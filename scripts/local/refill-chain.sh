#!/bin/bash
# Refill chain: codex writes arc when queue thin -> repair EVERY gap in
# unpublished episodes (audio+captions -> thumb -> scene visuals) -> push.
# Fired by selfheal-monitor on any missing-file list or ready<5.
export PATH="/Users/kazu.nx/.npm-global/bin:/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin"
export HOME=/Users/kazu.nx
cd /Users/kazu.nx/devin_app/tokvideo || exit 1

# New-arc writing only when the queue is actually thin — a gap-repair
# trigger must not burn a codex session writing an unneeded arc.
node scripts/queue-refill.mjs --write --agent codex || true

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
git diff --staged --quiet || { git commit -m "arc refill: episodes + audio + captions + thumbs" && git pull --rebase && git push; }

# Scene visuals last - slowest stage (pollinations retries), so audio/
# thumbs land and push first.
for line in $GAP; do
  s=${line%%:*}; gaps=${line##*:}
  case "$gaps" in *visuals*)
    node scripts/generate-story-visuals.mjs --long "$s";; esac
done
git add -f public/images/suckhoe-long/ src/suckhoe/long-form/ 2>/dev/null
git diff --staged --quiet || { git commit -m "arc refill: scene visuals" && git pull --rebase && git push; }
echo "refill chain done"
