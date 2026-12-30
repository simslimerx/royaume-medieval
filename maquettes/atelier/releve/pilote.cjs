const L=require('./lib.cjs'),T=require('./etat.cjs');
exports.pret=async(w=360,h=780,mobile=true,scale=1)=>{const{b,p}=await L.ouvrir(w,h,mobile,scale);await L.pays(p);if(mobile)await p.touchscreen.tap(180,300);const info=await T.installer(p);
 await p.evaluate(()=>{const s=window.jeu.session;window.vue0={...s.camera.vue};});return{b,p,info}};
exports.raz=(p)=>p.evaluate(async()=>{const s=window.jeu.session;const dormir=ms=>new Promise(r=>setTimeout(r,ms));
 for(let i=0;i<8;i++){const v=[...document.querySelectorAll('.voile:not([hidden]),.voile-lettre:not([hidden])')].filter(e=>e.offsetParent!==null||e.getClientRects().length);
  if(v.length){const q=v.at(-1);const x=[...q.querySelectorAll('button')].find(b=>/Fermer|Annuler|Garder|Plus tard|Laisser/.test(b.textContent))||q.querySelector('button');x?x.click():q.remove();await dormir(60);continue}
  const pl=[...document.querySelectorAll('.plein')].filter(e=>e.getClientRects().length);if(pl.length){pl.at(-1).querySelector('.retour').click();await dormir(60);continue}break}
 for(let i=0;i<3;i++){const f=document.querySelector('.fiche-ciel:not([hidden]) button');if(!f)break;f.click();await dormir(60)}
 for(let i=0;i<8&&s.peutRevenir;i++)s.revenir();
 s.ouvrir(null);s.partie.remplacer(window.depart);s.partie.reglerVitesse(0);s.onglet='batir';s.changerOutil('regarder');s.camera.arreter?.();Object.assign(s.camera.vue,window.vue0);s.message=null;s.aDire.length=0;s.dejaDit='';document.querySelectorAll('details[open]').forEach(d=>d.open=false);s.version++;await dormir(250)});
exports.tenir=async(p,[x0,y0])=>{const q=await p.evaluate(([x,y])=>window.jeu.session.camera.versEcran({x:window.o.x+x,y:window.o.y+y}),[x0,y0]);const c=p.cdp??=await p.context().newCDPSession(p);await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:q.x,y:q.y}]});await p.waitForTimeout(650);await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await p.waitForTimeout(400)};
exports.clic=async(p,etape)=>{if(etape.tenir)return exports.tenir(p,etape.tenir);if(Array.isArray(etape)){const q=await p.evaluate(([x,y])=>window.jeu.session.camera.versEcran({x:window.o.x+x,y:window.o.y+y}),etape);await p.touchscreen.tap(q.x,q.y);await p.waitForTimeout(500);return true}
 const [css,txt]=etape.split('|');const r=await p.evaluate(([css,txt])=>{const e=[...document.querySelectorAll(css)].find(e=>e.getClientRects().length&&(!txt||e.textContent.replace(/\s+/g,' ').includes(txt)));if(!e)return false;e.click();return true},[css,txt]);if(!r)console.log('PAS TROUVÉ',etape);await p.waitForTimeout(320);return r};
