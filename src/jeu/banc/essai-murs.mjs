/**
 * Murs libres : enclos, muret, bout de mur, cour accolée, maison rouverte.
 *   node src/jeu/banc/essai-murs.mjs [dossier d'une page déjà construite] [captures]
 * Compare l'écran au rendu de référence, de jour et de nuit ; ouvre une porte et un portillon ; bouge un coin et retire un mur,
 * et compare chaque fois à la même vue repeinte de zéro.
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build, preview } from 'vite';
import { chargerPlaywright } from '../../../scripts/capture-pages.mjs';

const captures = process.argv[3];
let dossier = process.argv[2] && resolve(process.argv[2]);
if (!dossier) {
  dossier = mkdtempSync(join(tmpdir(), 'essai-murs-'));
  await build({ logLevel: 'error', build: { outDir: dossier, emptyOutDir: true } });
}
const serveur = await preview({ logLevel: 'error', build: { outDir: dossier }, preview: { port: 7600 + (process.pid % 300) } });
const navigateur = await chargerPlaywright().chromium.launch();
const erreurs = [];
let fautes = 0;
const dire = (bon, texte) => {
  if (!bon) fautes++;
  console.log(`${texte}${bon ? '' : '  ← FAUTE'}`);
};
const L = 760;
const ouvrir = async (options, scene = 'murs') => {
  const page = await navigateur.newPage({ viewport: { width: L, height: L }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => erreurs.push(String(e.stack)));
  page.on('console', (m) => m.type() === 'error' && erreurs.push(m.text()));
  await page.goto(`${serveur.resolvedUrls.local[0]}banc.html?nu=1&fixe=1&temps=1.3&scene=${scene}&carte=petite&graine=12&maisons=1&tout=1&cx=0&cy=-1&echelle=36&${options}`);
  await page.waitForFunction(() => document.body.dataset.pret === 'oui', null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  return page;
};
/** Outils posés dans la page : photo, attente, comparaison. */
const outiller = (page) => page.evaluate((L) => {
  const attendre = (ms) => new Promise((f) => setTimeout(f, ms));
  const m = () => window.banc.lire().moteur;
  const lire = (source) => {
    const k = Object.assign(document.createElement('canvas'), { width: L, height: L }).getContext('2d', { willReadFrequently: true });
    k.drawImage(source, 0, 0, L, L);
    return k.getImageData(0, 0, L, L).data;
  };
  window.o = {
    attendre,
    ecart: (a, b) => {
      let n = 0;
      for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 100) n++;
      return n;
    },
    photo: () => new Promise((f) => {
      const g = m();
      const vrai = g.peindreGuides;
      g.peindreGuides = (...a) => { vrai.apply(g, a); delete g.peindreGuides; f(lire(g.canvas)); };
      g.retaille = true;
    }),
    pret: async () => {
      await attendre(150);
      for (const t = performance.now(); performance.now() - t < 20000 && !m().pret(); await attendre(40));
      await attendre(500);
    },
    aNeuf: async () => {
      const g = m();
      for (const b of g.jeu.blocs.values()) b.sale = { x0: -1e4, y0: -1e4, x1: 1e4, y1: 1e4 };
      g.aRefaire = true;
      await attendre(300);
      for (let i = 0; i < 100 && [...g.jeu.cases(g.zone, g.limite)].some((q) => g.jeu.lire(q.i, q.j)?.sale !== null); i++) await attendre(50);
      await attendre(300);
    },
  };
}, L);

for (const [nom, heure] of [['jour', 13], ['nuit', 23]]) {
  const images = [];
  for (const reference of [0, 1]) {
    const page = await ouvrir(`heure=${heure}${reference ? '&reference=1' : ''}`);
    images.push(await page.screenshot());
    if (captures) writeFileSync(join(captures, `murs-${nom}-${reference ? 'reference' : 'moteur'}.png`), images.at(-1));
    if (reference) {
      const n = await page.evaluate(async (urls) => {
        const lire = async (u) => {
          const i = await createImageBitmap(await (await fetch(u)).blob());
          const k = Object.assign(document.createElement('canvas'), { width: i.width, height: i.height }).getContext('2d');
          k.drawImage(i, 0, 0);
          return k.getImageData(0, 0, i.width, i.height).data;
        };
        const [a, b] = await Promise.all(urls.map(lire));
        let n = 0;
        for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 100) n++;
        return (100 * n) / (a.length / 4);
      }, images.map((i) => `data:image/png;base64,${i.toString('base64')}`));
      dire(n < 1, `${nom} : ${n.toFixed(2)} % de l'écran s'écarte du rendu de référence`);
    }
    await page.close();
  }
}

/** Touche un battant, suit son mouvement, et compare l'arrivée à la même vue repeinte de zéro. */
const toucher = async (id) => {
  const { photo, ecart, pret, aNeuf, attendre } = window.o;
  const avant = await photo();
  const ok = window.banc.basculer(id);
  const vues = [];
  for (const t = performance.now(); performance.now() - t < 1500; await attendre(20)) vues.push(await photo());
  await pret();
  const apres = await photo();
  let pas = 0;
  for (let i = 1; i < vues.length; i++) if (ecart(vues[i - 1], vues[i]) > 3) pas++;
  await aNeuf();
  return { ok, change: ecart(avant, apres), pas, faux: ecart(apres, await photo()) };
};

const page = await ouvrir('heure=13');
await outiller(page);
for (const [nom, id] of [['porte de l’enclos', 'enclos-o0'], ['portillon du muret', 'muret-o0'], ['porte de la maison rouverte', 'ouverte-o0']]) {
  for (const sens of ['ouvre', 'ferme']) {
    const r = await page.evaluate(toucher, id);
    dire(r.ok && r.change > 60 && r.pas >= 2 && r.faux < 30, `${nom} s'${sens} en ${r.pas} images, ${r.change} pixels changés, ${r.faux} faux`);
  }
}
// La maison, toit effacé : sa porte et ses volets.
await page.evaluate(async () => { window.banc.afficher({ toitsOuverts: ['coude'] }); await window.o.attendre(400); await window.o.pret(); });
for (const [nom, id] of [['porte de la maison', 'coude-o0'], ['volets de la maison', 'coude-o1']]) {
  for (const sens of ['touche', 'retouche']) {
    const r = await page.evaluate(toucher, id);
    dire(r.ok && r.change > 60 && r.pas >= 2 && r.faux < 30, `${nom}, on la ${sens} : ${r.pas} images, ${r.change} pixels changés, ${r.faux} faux`);
  }
}
if (captures) writeFileSync(join(captures, 'maison-ouverte.png'), await page.screenshot());
// La nuit, toit fermé : des volets clos ne laissent rien sortir, une porte ouverte éclaire le perron.
const nuit = await page.evaluate(async () => {
  const { photo, pret, attendre } = window.o;
  window.banc.afficher({ toitsOuverts: [] });
  window.banc.heure(21);
  window.banc.etat((e) => ({ ...e, horloge: { ...e.horloge, heure: 21 }, portes: {}, volets: { 'coude-o1': 'ouvert' } }));
  await attendre(400);
  await pret();
  const { moteur, camera } = window.banc.lire();
  /** Clarté moyenne d'un carré de 1,6 m devant un point de la maison (rouge + vert). */
  const clarte = async (x, y) => {
    const m = window.banc.lire().etat.maisons.find((h) => h.id === 'coude');
    const p = moteur.mondeVersEcran(camera, { x: m.x + x, y: m.y + y });
    const d = await photo();
    let s = 0;
    let n = 0;
    for (let j = -29; j < 29; j++) for (let i = -29; i < 29; i++) { const k = (Math.round(p.y + j) * 760 + Math.round(p.x + i)) * 4; s += d[k] + d[k + 1]; n++; }
    return s / n;
  };
  const res = { volets: [await clarte(3, -1.1)], porte: [await clarte(4.6, 4.3)] };
  window.banc.etat((e) => ({ ...e, volets: { 'coude-o1': 'ferme' }, portes: { 'coude-o0': { ouverte: true } } }));
  await attendre(700);
  await pret();
  res.volets.push(await clarte(3, -1.1));
  res.porte.push(await clarte(4.6, 4.3));
  // Personne n'y touche : ouverts en soirée, ils se ferment d'eux-mêmes à l'heure du coucher.
  for (const heure of [20.9, 23.8]) {
    window.banc.etat((e) => ({ ...e, horloge: { ...e.horloge, heure }, volets: {}, portes: {} }));
    await attendre(1200);
    await pret();
    (res.seuls ??= []).push(await clarte(3, -1.1));
  }
  return res;
});
if (captures) writeFileSync(join(captures, 'maison-nuit.png'), await page.screenshot());
dire(nuit.volets[1] < nuit.volets[0] - 5, `volets clos la nuit : clarté dehors de ${nuit.volets[0].toFixed(0)} à ${nuit.volets[1].toFixed(0)}`);
dire(nuit.porte[1] > nuit.porte[0] + 5, `porte ouverte la nuit : clarté du perron de ${nuit.porte[0].toFixed(0)} à ${nuit.porte[1].toFixed(0)}`);
dire(nuit.seuls[1] < nuit.seuls[0] - 5, `volets laissés à eux-mêmes, de 20 h 54 à 23 h 48 : clarté dehors de ${nuit.seuls[0].toFixed(0)} à ${nuit.seuls[1].toFixed(0)}`);
// Le mur de la lanterne s'en va : elle est posée par terre, et s'éteint. Il revient : elle se rallume.
const lanterne = await page.evaluate(async () => {
  const { photo, ecart, pret, aNeuf } = window.o;
  const { moteur: m } = window.banc.lire();
  const { murs } = window.banc.lire().etat.enceintes.find((q) => q.id === 'enclos');
  const lampes = () => m.scene.acteurs.filter((a) => a.pose.id === 'e:lan').reduce((n, a) => n + a.f.fiche.lumieres.length, 0);
  const avant = await photo();
  const res = { lampes: [lampes()] };
  window.banc.retoucher('enclos', (q) => ({ ...q, murs: q.murs.slice(1) }));
  await pret();
  const apres = await photo();
  res.lampes.push(lampes());
  await aNeuf();
  res.faux = ecart(apres, await photo());
  res.change = ecart(avant, apres);
  window.banc.retoucher('enclos', (q) => ({ ...q, murs }));
  await pret();
  res.lampes.push(lampes());
  return res;
});
dire(lanterne.lampes[0] > 0 && lanterne.lampes[1] === 0 && lanterne.lampes[2] > 0 && lanterne.change > 300 && lanterne.faux < 30, `lanterne sans mur : lumières ${lanterne.lampes.join(' puis ')}, ${lanterne.change} pixels changés, ${lanterne.faux} faux`);
await page.evaluate(async () => { window.banc.heure(13); await window.o.attendre(400); await window.o.pret(); });
for (const [nom, id, quoi] of [['un coin de l’enclos tiré', 'enclos', 'coin'], ['un mur du bout retiré', 'muret', 'mur'], ['un matériau changé', 'bout', 'materiau']]) {
  const r = await page.evaluate(async ({ id, quoi }) => {
    const { photo, ecart, pret, aNeuf } = window.o;
    const avant = await photo();
    window.banc.retoucher(id, (m) => quoi === 'coin' ? { ...m, coins: m.coins.map((c, i) => (i === 2 ? { ...c, x: c.x + 1.2, y: c.y + 0.8 } : c)) }
      : quoi === 'mur' ? { ...m, murs: m.murs.slice(0, 1) } : { ...m, murs: m.murs.map((w) => ({ ...w, materiau: 'pierre' })) });
    await pret();
    const apres = await photo();
    await aNeuf();
    return { change: ecart(avant, apres), faux: ecart(apres, await photo()) };
  }, { id, quoi });
  dire(r.change > 300 && r.faux < 30, `${nom} : ${r.change} pixels changés, ${r.faux} faux`);
}
if (captures) writeFileSync(join(captures, 'murs-retouches.png'), await page.screenshot());
// Une halle, la nuit : toit fermé, sa lanterne éclaire l'herbe autour et pas le toit ; toit ouvert, elle éclaire dedans.
const page2 = await ouvrir('heure=23&toits=0', 'halles');
await outiller(page2);
const halle = await page2.evaluate(async () => {
  const { photo, pret } = window.o;
  const clarte = async (points) => {
    const { moteur, camera, etat } = window.banc.lire();
    const m = etat.maisons.find((h) => h.id === 'halle');
    const d = await photo();
    return points.map(([x, y]) => {
      const [c, s] = [Math.cos(m.angle), Math.sin(m.angle)];
      const p = moteur.mondeVersEcran(camera, { x: m.x + x * c - y * s, y: m.y + x * s + y * c });
      let q = 0;
      for (let j = -9; j < 9; j++) for (let i = -9; i < 9; i++) { const k = (Math.round(p.y + j) * 760 + Math.round(p.x + i)) * 4; q += d[k] + d[k + 1]; }
      return Math.round(q / 324);
    });
  };
  const eteindre = (oui) => window.banc.etat((e) => ({ ...e, meubles: oui ? e.meubles.filter((q) => q.id !== 'l2') : [...e.meubles, { ...e.meubles[0], id: 'l2', maisonId: 'halle', x: 2.5, y: 2 }] }));
  const points = [[2.5, 5.1], [-1.1, 2], [2.5, 1.2]];
  const allumee = await clarte(points);
  eteindre(true);
  await pret();
  const eteinte = await clarte(points);
  eteindre(false);
  window.banc.afficher({ toitsOuverts: ['halle'] });
  await pret();
  return { allumee, eteinte, ouverte: await clarte([[2.5, 1.2]]) };
});
const gain = halle.allumee.map((v, i) => v - halle.eteinte[i]);
dire(gain[0] > 15 && gain[1] > 10 && Math.abs(gain[2]) < 4, `halle fermée, la nuit : l'herbe gagne ${gain[0]} et ${gain[1]} de clarté, le toit ${gain[2]}`);
if (captures) writeFileSync(join(captures, 'halles-nuit.png'), await page2.screenshot());
await navigateur.close();
await serveur.close();
for (const e of erreurs) console.error(e);
console.log(fautes || erreurs.length ? `Essai raté : ${fautes} fautes.` : 'Essai réussi.');
process.exit(fautes || erreurs.length ? 1 : 0);
