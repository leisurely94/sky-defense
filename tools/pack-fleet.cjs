// Run from repository root after replacing original aircraft textures.
const fs=require('node:fs');
const names='player destroyer hornet megatron xblaster wing laserWing scout fighter interceptor raider gunship bomber carrier stealth titan bossTwinC bossWedgeC bossBastionC bossHiveC bossTrussC'.split(' ');
const sources=Object.fromEntries(names.map(k=>[k,fs.readFileSync('assets-export/imgMecha_'+k+'.webp','base64')]));
fs.writeFileSync('assets-export/fleet-pack.js','window.fleetSources='+JSON.stringify(sources)+';\n');
fs.writeFileSync('assets-export/fleet-list.js','window.fleetSources='+JSON.stringify(Object.fromEntries(names.map(k=>[k,null])))+';\n');
