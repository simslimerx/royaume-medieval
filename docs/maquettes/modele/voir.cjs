// Les deux versions côte à côte, pour relire à l'œil : depuis le dossier de travail, node …/voir.cjs <écran> <écran>… puis regarder v.png.
const {chromium}=require('playwright');const fs=require('fs');const {execFileSync}=require('child_process');
(async()=>{const ids=process.argv.slice(2);const b=await chromium.launch();
const un=async(cote)=>{const c=await b.newContext({viewport:{width:390,height:780},isMobile:true,hasTouch:true,locale:'fr-FR'});const p=await c.newPage();p.on('console',m=>{if(/warning|error/.test(m.type())&&!/GL|GPU/.test(m.text()))console.log(cote,m.text().slice(0,260))});p.on('pageerror',e=>console.log(cote,'ERR',e.message.slice(0,200)));
await p.goto('file://'+process.cwd()+'/site/jeu-'+cote+'.html');await p.waitForFunction(()=>window.montrer,null,{timeout:60000});
for(const id of ids){const t=Date.now();await p.evaluate(id=>window.montrer(id),id);await p.waitForTimeout(500);await p.screenshot({path:`v-${id}-${cote}.png`});}
await c.close()};
await Promise.all([un('actuel'),un('nouveau')]);await b.close();
execFileSync('python3',['-c',`
from PIL import Image
import sys
ids=sys.argv[1:]
o=Image.new('RGB',(len(ids)*800,780),'white')
for i,d in enumerate(ids):
  for j,c in enumerate(['actuel','nouveau']): o.paste(Image.open(f'v-{d}-{c}.png').convert('RGB'),(i*800+j*395,0))
o.save('v.png')`,...ids]);})().catch(e=>{console.log(String(e).slice(0,600));process.exit(1)})
