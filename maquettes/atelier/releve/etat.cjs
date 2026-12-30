// Construit une partie d'exemple riche dans la page (serveur de dév)
exports.installer=(p)=>p.evaluate(async([avecChantier,avance,betes])=>{window.betes=betes;window.avecChantier=avecChantier;window.avance=avance;
 const V=await import('/src/jeu/banc/village.ts'),F=await import('/src/jeu/banc/ferme.ts'),D=await import('/src/jeu/banc/domaine.ts'),E=await import('/src/jeu/banc/entrepots.ts'),M=await import('/src/modele/index.ts'),S=await import('/src/simulation/index.ts');
 const journal=[];const ok=(r,n)=>{if(!r.ok){journal.push(n+': '+r.raison);return null}return r.etat};
 const t0=performance.now();
 const d=D.domaine();let e=V.unVillage(2);
 const p=(x,y)=>({x:d.o.x+x,y:d.o.y+y});
 const poser=(type,x,y)=>{const n=ok(M.poserExterieur(e,{type,point:p(x,y)}),type);if(n)e=n;};
 const meu=(type,x,y,a=0)=>{const n=ok(M.poserMeuble(e,{type,point:p(x,y),angle:a}),type);if(n)e=n;};
 poser('bucher',11,3);poser('tas_pierres',11,7);poser('grenier_pilotis',15.5,1);poser('babillard',19,8);poser('pommier',22,3);poser('buisson_baies',23,8);
 meu('coffre',6,6);meu('table',4.5,5.2);
 e=F.batiTout(e);
 const rect=(x,y,l,h)=>Array.from({length:l*h},(_,i)=>({x:d.o.x+x+i%l,y:d.o.y+y+Math.floor(i/l)}));
 let n=ok(S.creerChamp(e,rect(9,-3,5,4),'legumes'),'champ')??ok(S.creerChamp(e,rect(2,9,6,4),'ble'),'champ2');if(n)e=n;
 for(const [i,m] of ['paysan','bucheron','charpentier'].entries())e=E.engagerA(e,m,p(12+i,10),i);
 for(const [t,r,q] of [['bucher','bois',64],['tas_pierres','pierre',38],['grenier_pilotis','ble',42],['grenier_pilotis','legumes',18],['coffre','pain',12],['coffre','planches',9]]){try{e=F.remplir(e,t,r,q)}catch(x){journal.push(t+x)}}
 e=F.donner(e,'bois',12,p(9.5,9.5));
 e=F.avecSim(e,{pieces:1240});
 try{let q=ok(M.creerTraceObjet(e,{type:'cloture_piquets',points:[p(12,11.5),p(20,11.5),p(20,18),p(12,18),p(12,11.5)]}),'cloture');if(q){q=ok(M.poserPortail(q,{traceId:q.traces.at(-1).id,ou:p(16,11.5)}),'portail')||q;q=F.batiTout(q);let z=ok(S.creerEnclos(q,p(16,15)),'enclos');if(z){z=F.regler(z,{troupes:[F.troupe('poule',6)]},F.el(z).enclos.length-1);e=z}else e=q}}catch(x){journal.push('enclos '+x)}
 journal.push('fam '+D.familles(e).length+' niveau '+JSON.stringify(e.simulation.richesse).slice(0,300));
 e=S.avancer(e,1);
 while(e.horloge.heure<9||e.horloge.heure>11)e=S.avancer(e,1);
 e={...e,horloge:{...e.horloge,vitesse:0}};
 // CHANTIER : une maison et un puits que l'on bâtit
 if(window.avecChantier){try{e=F.batirPiece(e,p(3,20.5),p(8,25.5));const q=ok(M.poserOuvertureAuPoint(e,'porte',p(5.5,25.5),1),'porte');if(q)e=q;poser('puits',14,23);e={...e,horloge:{...e.horloge,vitesse:1}};e=S.avancer(e,3);e={...e,horloge:{...e.horloge,vitesse:0}};journal.push(JSON.stringify(e.simulation.chantiers).slice(0,400))}catch(x){journal.push('chantier '+x)}}
 // AVANCE : une maisonnée de six, un prêt, des quantités réglées, l'équipement de chasse, la triche utilisée
 if(window.avance){const CH=await import('/src/jeu/banc/chasse.ts');const dire=(r,n)=>{const x=ok(r,n);if(x)e=x};
  e=F.avecSim(D.familleLibre(),{});e=V.auRang(e,3,12);const h=e.maisons[0];let n=0;
  for(const type of ['armoire','table_bois','armoire'])for(let y=.6;y<8&&n<3;y+=.3){for(let x=.6;x<8;x+=.3){const r=M.poserMeuble(e,{type,point:{x:h.x+x,y:h.y+y},angle:0});if(r.ok&&r.etat.meubles.at(-1).maisonId){e=r.etat;n++;y=99;break}}}
  dire(M.poserExterieur(e,{type:'bucher',point:p(11,3)}),'bucher');e=F.batiTout(e);dire(S.activerMobilier(e),'mobilier');
  e=F.avecSim(e,{pieces:4000});try{e=F.remplir(e,'bucher','bois',30)}catch(x){journal.push(''+x)}
  const bu=e.exterieurs.find(x=>x.type==='bucher');if(bu)dire(S.reglerEntrepot(e,'objet/'+bu.id,'bois',36),'regler');
  dire(S.reglerEntrepot(e,'maison/'+h.id,'pain',30),'regler2');dire(S.reglerEntrepot(e,'maison/'+h.id,'planches',40),'regler3');
  const g=S.lirePrets(e)?.gages.find(x=>x.genre==='meuble');if(g)dire(S.emprunter(e,'suzerain',Math.min(200,Math.floor(g.valeur)),[g.cle]),'pret');else journal.push('pas de gage');
  e=S.avancer(e,24*4);
  dire(S.reglerTriche(e,{allumee:true}),'triche');for(const r of ['laine','fer','clous'])dire(S.donnerRessource(e,r,5),'don '+r);dire(S.reglerTriche(e,{allumee:undefined}),'eteindre');
  e=CH.equiper(e,'arc','fronde','filet');
  while(e.horloge.heure<9||e.horloge.heure>11)e=S.avancer(e,1);
  // Des outils qui ont servi : un usé, un presque fini, un qui manque, une pioche de fer en plus de celle de bois
  const O=(id,outil,qualite,usure,reparations=0)=>({id:'outil-9'+id,outil,qualite,usure,reparations});
  e=F.avecSim(e,{outils:{...e.simulation.outils,liste:[O(1,'hache','fer',64),O(2,'marteau','bois',86,1),O(3,'pelle','bois',38),O(5,'pioche','fer',20),O(6,'pioche','bois',55)]}});
  // TROUPEAUX : un enclos de bétail et un de poules, avec quelques soucis
  if(window.betes){try{const enc=(x0,y0,x1,y1)=>{let q=ok(M.creerTraceObjet(e,{type:'cloture_piquets',points:[p(x0,y0),p(x1,y0),p(x1,y1),p(x0,y1),p(x0,y0)]}),'cl');q=ok(M.poserPortail(q,{traceId:q.traces.at(-1).id,ou:p((x0+x1)/2,y0)}),'po');q=F.batiTout(q);e=ok(S.creerEnclos(q,p((x0+x1)/2,(y0+y1)/2)),'en')||q;return F.el(e).enclos.length-1};
   const a=enc(12,14,22,30),c2=enc(24,14,34,30),b=enc(1,14,9,21);e=F.regler(e,{troupes:[F.troupe('mouton',3,{males:1})]},c2);
   e=F.regler(e,{troupes:[F.troupe('vache',2,{malade:1,petits:[]}),F.troupe('mouton',5,{males:1}),F.troupe('cochon',2,{faim:.8,etat:.5})],attente:{lait:3.4}},a);
   e=F.regler(e,{troupes:[F.troupe('poule',8),F.troupe('oie',2)],attente:{oeufs:5.2}},b);
   const at=e.simulation.attelage;if(at&&at.betes[0])e=F.avecSim(e,{attelage:{...at,betes:[...at.betes,{...at.betes[0],id:'bete-99',espece:'cheval',nom:'Bayard',faim:.75,x:at.betes[0].x+2}]}});
  }catch(x){journal.push('betes '+x)}}
  e={...e,horloge:{...e.horloge,vitesse:0}};journal.push('AVANCE '+JSON.stringify(e.simulation.prets).slice(0,300));
 }
 window.depart=e;window.o=d.o;window.S=S;window.M=M;
 const s=window.jeu.session;s.partie.remplacer(e);s.partie.reglerVitesse(0);
 s.camera.arreter?.();Object.assign(s.camera.vue,{cx:d.o.x+10,cy:d.o.y+8.5,echelle:16});s.version++;
 await new Promise(r=>setTimeout(r,2500));journal.push(JSON.stringify(e.simulation.elevage).slice(0,900));journal.push(JSON.stringify(D.familles(e).map(f=>f.terre)).slice(0,500));
 return {journal,ms:Math.round(performance.now()-t0),j:e.simulation.personnes.map(x=>[x.id,x.nom,x.statut]),ext:e.exterieurs.map(x=>x.type),champs:Object.keys(e.simulation)}
},[!!process.env.CHANTIER,!!process.env.AVANCE,!!process.env.BETES]);
