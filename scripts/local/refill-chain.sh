#!/bin/bash
# Refill chain: codex writes arc -> voiceover+captions -> push -> visuals -> push.
export PATH="/Users/kazu.nx/.npm-global/bin:/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin"
export HOME=/Users/kazu.nx
cd /Users/kazu.nx/devin_app/tokvideo || exit 1

node scripts/queue-refill.mjs --write --agent codex || exit 1

NEW=$(node -e "
const fs=require('fs');
const l=require('./src/suckhoe/published-long.json');
fs.readdirSync('src/suckhoe/long-form').filter(f=>f.endsWith('.json')).forEach(f=>{
  const s=f.replace('.json',''); if(l[s])return;
  const j=JSON.parse(fs.readFileSync('src/suckhoe/long-form/'+f));
  if(j.beats?.every(b=>b.speaker==='narrator')) console.log(s);
});")

for s in $NEW; do
  ls "public/audio/suckhoe-long/$s/beat-0.mp3" >/dev/null 2>&1 || RESUME=1 node scripts/generate-voiceover.mjs "suckhoe-long-$s"
done
git add -f public/audio/suckhoe-long/ public/captions/ src/suckhoe/long-form/ 2>/dev/null
git diff --staged --quiet || { git commit -m "arc refill: episodes + audio + captions" && git pull --rebase && git push; }

# Visual pass covers EVERY unpublished episode missing coverage, not just
# NEW — a prior interrupted run can leave mid-arc taps imageless
# (can-nha-rong 02/03/04, 2026-12-01), and the CI picker holds on them
# until the stills land (pollinations 402s runner IPs).
NEED_IMG=$(node -e "
const fs=require('fs');
const l=require('./src/suckhoe/published-long.json');
fs.readdirSync('src/suckhoe/long-form').filter(f=>f.endsWith('.json')).forEach(f=>{
  const s=f.replace('.json',''); if(l[s])return;
  const j=JSON.parse(fs.readFileSync('src/suckhoe/long-form/'+f));
  if(!j.beats?.every(b=>b.speaker==='narrator'))return;
  const ok=j.beats.every((b,i)=>j.beatImages?.[i]||j.sceneImages?.[b.scene]||j.sceneVideos?.[b.scene]);
  const refs=[...Object.values(j.sceneImages??{}),...Object.values(j.beatImages??{}),...Object.values(j.sceneVideos??{})];
  if(!ok||!refs.length||refs.some(r=>!fs.existsSync('public/'+r)))console.log(s);
});")
for s in $NEED_IMG; do
  node scripts/generate-story-visuals.mjs --long "$s"
done
git add -f public/images/suckhoe-long/ src/suckhoe/long-form/ 2>/dev/null
git diff --staged --quiet || { git commit -m "arc refill: scene visuals" && git pull --rebase && git push; }
echo "refill chain done"
