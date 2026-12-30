// Relevé : parcourt le jeu bouton par bouton et note chaque écran. node crawl.cjs <lot> <racines...>
const P=require('./pilote.cjs'),fs=require('fs'),cr=require('crypto');
const C='[data-commande="construire"]',R='[data-commande="royaume"]',A='[data-commande="outil.agir"]',M='[data-commande="menu"]',J='[data-commande="onglet.jardin"]',B='[data-commande="onglet.batir"]',me='[data-commande="onglet.meubler"]',Te='[data-commande="onglet.terrain"]',h=(x,y)=>({tenir:[x,y]});
const RAC={
 accueil:[[],1],agir:[[A],1],vie:[['.vie'],4],heure:[['.heure'],2],
 maison:[[A,h(4,4)],4],puits:[[A,h(16,6)],3],bucher:[[A,h(11,3)],4],tas:[[A,h(9.5,9.5)],3],champ:[[A,h(11,-1)],3],arbre:[[A,h(3,-1.7)],3],grenier:[[A,h(15.5,1)],3],babillard:[[A,h(19,8)],4],herbe:[[A,h(9,20)],3],enclos:[[A,h(18.4,13.2)],4],ouvrier:[[A,h(16,15)],3],marchand:[[A,h(20.6,3)],3],famille:[[A,h(5.5,14)],3],
 r_famille:[[[5.5,14]],2],
 menu:[[M],4],
 construire:[[C],1],batir:[[C,B],3],c_maison:[[C,[4,4]],3],c_mur:[[C,[2,4.5]],3],c_porte:[[C,[4.5,7]],3],terrain:[[C,Te],3],
 meubler:[[C,me],4],m_coffre:[[C,me,[6,6]],3],
 jardin:[[C,J],4],j_bucher:[[C,J,[11,3]],3],j_cloture:[[C,J,[20,15]],3],
 royaume:[[R],4],
 poules:[[A,h(13.4,16.8)],3],pommier:[[A,h(22,2.4)],2],
 av_auj:[[R],2],av_betes:[[R,'.onglets button|Biens','.ecrans-r button|Bêtes'],0],av_outils:[[R,'.onglets button|Biens','.ecrans-r button|Outils'],0],av_rang:[[R,'.onglets button|Mon rang'],2],av_gens:[[R,'.onglets button|Gens'],2],av_mienne:[[R,'.onglets button|Gens','.ecrans-r button|Ma famille'],3],av_chronique:[[R,'.onglets button|Mon rang','.ecrans-r button|Chronique'],2],
 av_reserves:[[R,'.onglets button|Biens'],2],av_chasse:[[R,'.onglets button|Biens','.ecrans-r button|Chasse'],2],av_maisons:[[R,'.onglets button|Biens','.ecrans-r button|Maisons'],2],av_prets:[[R,'.onglets button|Argent','.ecrans-r button|Prêts'],3],
 ch_maison:[[A,h(5.5,23)],3],ch_puits:[[A,h(14,23)],3],ch_construire:[[C,[5.5,23]],2],ch_file:[['.vie'],1],
};
const lot=process.argv[2],racs=process.argv.slice(3),FIN=Date.now()+(+process.env.DUREE||540)*1000;
const relever=(p,avecImages)=>p.evaluate(async(img)=>{
 const j=document.querySelector('#jeu');const im={};
 for(const d of j.querySelectorAll('details'))for(const x of d.children)if(x.tagName!=='SUMMARY')x.classList.toggle('mort',!d.open);const cl=j.cloneNode(true);const src=[...j.querySelectorAll('canvas')],dst=[...cl.querySelectorAll('canvas')];
 for(let i=0;i<src.length;i++){const c=src[i],d=dst[i];if(c.matches('.scene,.calque')){d.remove();continue}
  if(!img){d.remove();continue}
  let u='';try{if(c.width&&c.height&&c.width<=800)u=c.toDataURL('image/webp',.82)}catch{}
  let k='';if(u){let a=5381,b=52711;for(let n=0;n<u.length;n++){a=(a*33^u.charCodeAt(n))>>>0;b=(b*31+u.charCodeAt(n))>>>0}k=a.toString(36)+b.toString(36);im[k]=u}
  const s=document.createElement('img');s.className=c.className;s.dataset.m=k;if(c.style.cssText)s.style.cssText=c.style.cssText;s.setAttribute('width',Math.round(c.clientWidth)||c.width);s.setAttribute('height',Math.round(c.clientHeight)||c.height);s.alt='';d.replaceWith(s)}
 for(const d of j.querySelectorAll('details'))for(const x of d.children)if(x.tagName!=='SUMMARY')x.classList.toggle('mort',!d.open);
 const ins=[...j.querySelectorAll('input,textarea')],ind=[...cl.querySelectorAll('input,textarea')];ins.forEach((x,i)=>{if(x.type==='checkbox'){x.checked?ind[i].setAttribute('checked',''):ind[i].removeAttribute('checked')}else ind[i].setAttribute('value',x.value)});
 cl.querySelectorAll('[hidden],.mort').forEach(e=>e.remove());return{html:cl.innerHTML,im,dit:cl.querySelector('.bulle.visible')?.textContent||''}},avecImages);
const cand=(p)=>p.evaluate(()=>{const vis=e=>e.getClientRects().length>0;const top=[...document.querySelectorAll('.voile,.voile-lettre,.plein')].filter(vis).at(-1)||document;
 const tous=[...document.querySelectorAll('#jeu button,#jeu summary,#jeu input')].filter(e=>!e.closest('[hidden],.mort'));
 return tous.map((e,i)=>({i,e})).filter(({e})=>vis(e)&&!e.disabled&&top.contains(e)).map(({i,e})=>({i,t:e.textContent.replace(/\s+/g,' ').trim().slice(0,60),c:e.className,cmd:e.dataset.commande||'',cle:e.dataset.cle||'',tag:e.tagName,type:e.type||'',gr:e.parentElement.className,pm:!!e.closest('.petit-menu'),res:e.closest('.tiroir,.petit-menu,.plein,.voile,.voile-lettre')?1:0}))});
const norme=t=>t.replace(/<button class="fluidite[\s\S]*?<\/button>/,'').replace(/<p class="bulle[\s\S]*?<\/p>/,'').replace(/style="[^"]*"/g,'').replace(/data-m="[^"]*"/g,'').replace(/ (visible|vise)\b/g,'');
const GLOB=/^(outil\.regarder|outil\.agir|construire|royaume|menu|heure|pause|annuler|refaire|carte|moi|onglet\..*)$/;
(async()=>{const{b,p,info}=await P.pret(360,780,true,2);if(process.env.AVANCE)console.log(info.journal.slice(3).join('\n'));
 await p.evaluate(()=>localStorage.setItem('royaume.ciel','coupees'));
 await P.clic(p,M);await P.clic(p,'.reglage-ciel button|Coupées');await P.raz(p);
 const noeuds=new Map(),images={};let seq=0;const t0=Date.now();
 const aller=async rec=>{await P.raz(p);for(const e of rec){if(e.i!==undefined){const ok=await p.evaluate(({i,t})=>{window.jeu.session.message=null;window.jeu.session.aDire.length=0;window.jeu.session.dejaDit='';const l=[...document.querySelectorAll('#jeu button,#jeu summary,#jeu input')].filter(e=>!e.closest('[hidden],.mort'));const d=x=>x.textContent.replace(/\s+/g,' ').trim().slice(0,60);let x=l[i];if(!x||d(x)!==t||!x.getClientRects().length)x=l.find(y=>d(y)===t&&y.getClientRects().length);if(!x)return 0;x.click();return 1},e);if(!ok)return false;await p.waitForTimeout(330)}else await P.clic(p,e)}return true};
 const voir=async(rec,nom)=>{ // → identifiant
  const x=await relever(p,false);const k=cr.createHash('md5').update(norme(x.html)).digest('hex').slice(0,10);
  if(noeuds.has(k))return[k,false,x.dit];
  await p.waitForTimeout(350);
  await p.evaluate(async()=>{for(const c of document.querySelectorAll('.plein .contenu,.tiroir .rangees,.tiroir .corps,.petit-menu')){if(!c.getClientRects().length||c.scrollHeight<=c.clientHeight+4)continue;for(let y=0;y<c.scrollHeight;y+=600){c.scrollTop=y;await new Promise(r=>setTimeout(r,130))}c.scrollTop=0}});
  const y=await relever(p,true);Object.assign(images,y.im);
  const f=await p.evaluate(()=>{const s=window.jeu.session,v=s.camera.vue;const pl=[...document.querySelectorAll('.plein')].some(e=>e.getClientRects().length);return pl?null:[v.cx,v.cy,v.echelle].map(n=>n.toFixed(2)).join()});
  let fond=null;if(f){fond=`${lot}-${seq}.jpg`;const st=await p.addStyleTag({content:'#jeu>*:not(.scene):not(.calque){visibility:hidden!important}#jeu>* *{visibility:hidden!important}'});await p.screenshot({path:`${__dirname}/releve/${fond}`,type:'jpeg',quality:80});await st.evaluate(e=>e.remove())}
  noeuds.set(k,{k,nom,html:y.html,vue:f,fond,liens:{},rec});seq++;return[k,true,x.dit]};
 const depart={};const file=[];
 for(const n of racs){const[rec,prof]=RAC[n];if(!await aller(rec))continue;const[k,neuf]=await voir(rec,n);depart[n]=k;if(neuf)file.push({k,rec,prof,racine:1})}
 while(file.length&&Date.now()<FIN){const q=file.shift();if(!q.prof)continue;const N=noeuds.get(q.k);if(!await aller(q.rec)){console.log('perdu',N.nom);continue}
  const cs=await cand(p);const compte={};
  for(const c of cs){if(Date.now()>FIN)break;
   if(/fluidite|puce-triche|petite-carte|quantite/.test(c.c+c.gr)||c.tag==='INPUT'&&c.type!=='checkbox')continue;
   if(/^Changer de pays/.test(c.t))continue;
   if(GLOB.test(c.cmd)&&N.nom!=='accueil'&&N.nom!=='construire')continue;
   if(/^(vie|bande-res|annonce-|autres-annonces|trace-alerte|alerte-grave|ecarter)/.test(c.c)&&N.nom!=='accueil')continue;
   if(c.pm||/puces|segments/.test(c.gr)){const g=c.c.split(' ')[0]+c.gr;compte[g]=(compte[g]||0)+1;if(compte[g]>(/info/.test(c.c)?4:2))continue}
   if(/stock-r|quantites|reglage/.test(c.gr)){compte[c.gr]=(compte[c.gr]||0)+1;if(compte[c.gr]>4)continue}
   const pas={i:c.i,t:c.t};if(!await aller([...q.rec,pas]))continue;
   const[k,neuf,dit]=await voir([...q.rec,pas],N.nom+' › '+(c.t||c.c));N.liens[c.i]=k!==q.k?(dit?[k,dit]:k):[0,dit];
   if(neuf&&q.prof>1)file.push({k,rec:[...q.rec,pas],prof:q.prof-1});
  }
 }
 fs.writeFileSync(`${__dirname}/releve/${lot}.json`,JSON.stringify({depart,noeuds:[...noeuds.values()],images}));
 console.log(lot,'écrans',noeuds.size,'reste',file.filter(x=>x.prof).length,'images',Object.keys(images).length,Math.round((Date.now()-t0)/1000)+'s');await b.close()})().catch(e=>{console.log(lot,'ÉCHEC',e.stack);process.exit(1)});
