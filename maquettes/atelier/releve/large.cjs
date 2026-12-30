const P=require('./pilote.cjs');(async()=>{const{b,p}=await P.pret(1400,900,true,1.5);await P.clic(p,'[data-commande="menu"]');await P.clic(p,'.reglage-ciel button|Coupées');await P.raz(p);
await p.evaluate(()=>{const c=window.jeu.session.camera;c.recaler=()=>{};c.vue.echelle=16;c.vue.cx=92;c.vue.cy=91.5});await p.waitForFunction(()=>window.jeu.moteur.pret(),null,{timeout:20000}).catch(()=>console.log('pas pret'));await p.waitForTimeout(6000);
const st='#jeu>*:not(.scene):not(.calque){visibility:hidden!important}#jeu>* *{visibility:hidden!important}';
await p.addStyleTag({content:st});await p.screenshot({path:__dirname+'/releve/large.png'});await P.clic(p,'[data-commande="construire"]');await p.evaluate(()=>{const c=window.jeu.session.camera;c.vue.echelle=16;c.vue.cx=92;c.vue.cy=91.5});await p.waitForTimeout(3500);await p.screenshot({path:__dirname+'/releve/grille.png'});
console.log(await p.evaluate(()=>JSON.stringify(window.jeu.session.camera.vue)));await b.close()})()
