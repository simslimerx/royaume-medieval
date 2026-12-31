/**
 * Quand on touche une maison, son toit s'efface-t-il sur un intérieur complet ? Pays d'essai, densité 3, deux ouvriers.
 *   node src/jeu/banc/essai-interieur.mjs [dossier d'une page déjà construite] [captures] [ralentissement, 4 par défaut] [cas voulus, par exemple 3,5]
 * Trois maisons touchées dès que la vue est prête, rien en mémoire ; une quatrième, après huit secondes de calme ; une cinquième dont la mémoire trop pleine
 * vient de jeter les images des meubles, peintes d'avance sous le toit fermé (le cas rare qui faisait échouer ce banc une fois sur quarante).
 * En cas de faute, les images du moment sont gardées dans `captures`, et ce qui n'est pas dessiné est écrit.
 * On compte les meubles qui paraissent après le premier instant où l'on voit l'intérieur.
 */
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build, preview } from 'vite';
import { chargerPlaywright } from '../../../scripts/capture-pages.mjs';

const captures = process.argv[3] || null;
const frein = Number(process.argv[4] ?? 4);
const cas = (process.argv[5] ?? '1,2,3,4,5').split(',').map((n) => n - 1);
let dossier = process.argv[2] && resolve(process.argv[2]);
if (!dossier) {
  dossier = mkdtempSync(join(tmpdir(), 'essai-interieur-'));
  await build({ logLevel: 'error', build: { outDir: dossier, emptyOutDir: true } });
}
const serveur = await preview({ logLevel: 'error', build: { outDir: dossier }, preview: { port: 7600 + (process.pid % 300) } });
const navigateur = await chargerPlaywright().chromium.launch();
const contexte = await navigateur.newContext({ viewport: { width: 390, height: 836 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'fr-FR' });
await contexte.addInitScript(() => Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 4 }));
const page = await contexte.newPage();
const erreurs = [];
page.on('pageerror', (e) => erreurs.push(String(e.stack)));
await page.goto(`${serveur.resolvedUrls.local[0]}jeu.html#essai`);
await page.waitForSelector('.accueil[data-lu="oui"]', { timeout: 60000 });
await page.locator('.entree').filter({ hasText: 'Nouveau pays' }).first().click();
await page.locator('.entree').filter({ hasText: 'Pays d’essai' }).click();
await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 120000 });
await page.waitForFunction(() => window.jeu.moteur.pret(), null, { timeout: 60000 });
await (await contexte.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: frein });

let fautes = 0;
await page.exposeFunction('toucher', (x, y) => page.touchscreen.tap(x, y));
for (const n of cas) {
  const r = await page.evaluate(async (n) => {
    const { session: s, moteur: m } = window.jeu;
    const attendre = (ms) => new Promise((f) => setTimeout(f, ms));
    const { maisons, meubles } = s.partie.etat;
    // Les mieux meublées : le cas le plus long.
    const combien = (h) => meubles.filter((q) => q.maisonId === h.id).length;
    const maison = [...maisons].sort((a, b) => combien(b) - combien(a) || (a.id < b.id ? -1 : 1))[n % 4];
    const c = maison.pieces.flatMap((p) => p.contour);
    const [cx, cy] = ['x', 'y'].map((k) => maison[k] + c.reduce((q, p) => q + p[k], 0) / c.length);
    s.partie.reglerVitesse(0);
    for (const id of [...s.toits]) s.basculerToitDe(id);
    // Un recadrage de l'interface en cours (un mot d'aide qui se ferme, une vue hors du pays) ramènerait la carte ailleurs après nous.
    const viser = (x, y) => { s.camera.trajet = null; Object.assign(s.camera.vue, { cx: x, cy: y, echelle: 11 }); };
    const pays = m.monde.cote;
    viser(cx > pays / 2 ? 40 : pays - 40, cy > pays / 2 ? 60 : pays - 60);
    await attendre(1500);
    m.images.vider();
    m.fiches.vider();
    m.suivis.clear();
    m.monde.montrees.clear();
    m.aRefaire = true;
    viser(cx, cy);
    await attendre(300);
    // Toucher avant que la vue soit prête mesurerait le pays qui se peint, pas l'intérieur : sur une machine chargée, cela prend parfois plus de quarante secondes.
    for (const t = performance.now(); performance.now() - t < 180000 && !m.pret(); await attendre(30));
    if (!m.pret()) throw new Error(`la vue autour de ${maison.id} n'est pas prête en trois minutes`);
    if (n === 3) await attendre(8000);
    if (n === 4) {
      // Les meubles sont peints sous le toit fermé…
      const siens = meubles.filter((q) => q.maisonId === maison.id).map((q) => `m:${q.id}`);
      const images = () => siens.map((id) => m.fiches.voir(m.suivis.get(id)?.courante ?? '')).map((f) => !!f && f.fiche.parties.filter((p) => !p.reflet).every((p) => m.images.a(`${p.cles.jour}#j0@${p.palierBase}:0,0`) || m.images.a(`${p.cles.nuit}#n0@${p.palierBase}:0,0`)));
      // Ils passent après le sol fin : le compte reste à zéro longtemps, puis tout vient d'un coup. Ce n'est qu'une mise en place, on laisse le temps à une machine chargée, comme plus haut.
      for (const t = performance.now(); performance.now() - t < 180000 && !images().every(Boolean); await attendre(50));
      if (!images().every(Boolean)) throw new Error(`les meubles de ${maison.id} ne sont pas peints d'avance : ${images().filter(Boolean).length} sur ${siens.length} ; images : ${Math.round(m.images.poids / 1e6)} Mo sur ${Math.round(m.images.plafond / 1e6)}, toit ${m.toits.get(maison.id)?.t}, prêt : ${m.pret()}`);
      // … puis la mémoire déborde : tout ce que l'écran ne montre pas est jeté.
      const { plafond } = m.images;
      m.images.plafond = 1;
      for (const t = performance.now(); performance.now() - t < 5000 && images().some(Boolean); await attendre(20)) m.aRefaire = true;
      m.images.plafond = plafond;
      if (images().some(Boolean)) throw new Error('la mémoire pleine n’a pas jeté les images des meubles');
    }
    if (!m.toits.has(maison.id)) throw new Error(`la maison ${maison.id} n'est pas à l'écran : ${JSON.stringify(s.camera.vue)}`);
    // À cette taille, un sol qui se précise ne change rien ; un meuble qui paraît, si.
    const cote = 66;
    const k = Object.assign(document.createElement('canvas'), { width: cote, height: cote }).getContext('2d', { willReadFrequently: true });
    k.imageSmoothingQuality = 'high';
    const grand = Object.assign(document.createElement('canvas'), { width: 420, height: 420 }).getContext('2d');
    const vues = [];
    let derniere = 0;
    const vrai = m.rendre;
    const debut = performance.now();
    m.rendre = (...a) => {
      const avant = m.composeA;
      vrai.apply(m, a);
      if (m.composeA === avant || performance.now() - derniere < 60) return;
      derniere = performance.now();
      const p = s.camera.versEcran({ x: cx, y: cy });
      const e = m.canvas.width / 390;
      const w = 15 * 11;
      k.drawImage(m.canvas, (p.x - w / 2) * e, (p.y - w / 2) * e, w * e, w * e, 0, 0, cote, cote);
      // Ce que la scène compte comme présent, mais dont aucune image n'est dessinée.
      const sansImage = m.toits.get(maison.id)?.t === 0 ? m.scene.acteurs.flatMap((q) => (q.pose.id === `h:${maison.id}` || m.logis.get(q.pose.id) === maison.id ? q.f.fiche.parties.filter((x) => !x.avecToit && !x.reflet && x.couche !== 'toit' && !m.scene.collages.some((v) => v.acteur === q && v.id.startsWith(`${q.pose.id}/${x.rang}/`))).map((x) => `${q.pose.sujet.type ?? q.pose.sujet.genre} (${x.couche})`) : [])) : [];
      grand.drawImage(m.canvas, (p.x - w / 2) * e, (p.y - w / 2) * e, w * e, w * e, 0, 0, 420, 420);
      const presents = new Set(m.scene.acteurs.filter((q) => q.pose.sujet.genre === 'meuble').map((q) => q.pose.id));
      vues.push({ enCours: !!m.lot || !!m.ancien, t: derniere - debut, toit: m.toits.get(maison.id)?.t ?? 1, meubles: meubles.filter((q) => q.maisonId === maison.id && presents.has(`m:${q.id}`)).length, d: k.getImageData(0, 0, cote, cote).data, image: grand.canvas.toDataURL('image/jpeg', 0.85), sansImage, memoire: m.images.poids });
    };
    // Une maison finie : son toit est plein (seul celui qu'on bâtit laisse voir au travers).
    const toit = m.scene.acteurs.find((q) => q.pose.id === `h:${maison.id}`);
    if (toit?.pose.sujet.genre !== 'maison' || toit.toit !== 1) throw new Error(`le toit fermé de ${maison.id} n'est pas plein : ${toit?.toit}`);
    // Un vrai doigt sur le toit, comme le joueur en mode Regarder.
    const doigt = s.camera.versEcran({ x: cx, y: cy });
    await window.toucher(doigt.x, doigt.y);
    for (const t = performance.now(); performance.now() - t < 5000 && !s.toits.has(maison.id); await attendre(20));
    const touche = s.toits.has(maison.id);
    if (!touche) s.basculerToitDe(maison.id);
    const total = combien(maison);
    for (const t = performance.now(); performance.now() - t < 30000; await attendre(50)) if (vues.at(-1)?.toit === 0 && m.pret() && vues.at(-1).meubles >= total) break;
    await attendre(1500);
    m.rendre = vrai;
    const fin = vues.at(-1).d;
    const faux = vues.map(({ d }) => {
      let q = 0;
      for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - fin[i]) + Math.abs(d[i + 1] - fin[i + 1]) + Math.abs(d[i + 2] - fin[i + 2]) > 110) q++;
      return q / (cote * cote);
    });
    // Une fois le toit effacé (et le fondu fini), plus rien ne doit apparaître.
    const ouvert = vues.findIndex((v) => v.toit === 0);
    // La dernière image du fondu se peint en coulisse : on attend qu'elle soit montrée.
    if (ouvert < 0) {
      const o = m.toits.get(maison.id);
      const pieces = [`h:${maison.id}`, ...meubles.filter((q) => q.maisonId === maison.id).map((q) => `m:${q.id}`)].filter((id) => { const u = m.suivis.get(id); return !u || u.courante !== u.voulue; });
      throw new Error(`le toit de ${maison.id} ne s'ouvre pas en trente secondes ; ouverture ${o?.t}, ${o?.manquent} choses manquent, ${pieces.length} sans fiche (${pieces.join(', ')}), sol troué ${m.solTroue}, ${m.chantier.enAttente} dessins en attente dont en cours ${[...m.chantier.enCours].map(([c, p]) => `${p.toFixed(1)} ${c.slice(0, 40)}`).join(' ; ')}, ${m.chantier.livrees} à ranger, un dessin prend ${Math.round(m.chantier.msMoyen)} ms`);
    }
    const montre = vues.findIndex((v, i) => i >= ouvert && !v.enCours && v.t > vues[ouvert].t);
    const apres = vues.findIndex((v, i) => i >= montre && v.t > vues[montre].t + 100);
    const vagues = [];
    for (let i = Math.max(1, apres); i < vues.length; i++) {
      const gain = faux[i - 1] - faux[i];
      // Moins d'un centième : un dessin qui se précise. Un petit meuble en retard, lui, se voit au nombre de meubles.
      if (gain < 0.008) continue;
      const v = vagues.at(-1);
      if (v && vues[i].t - v.fin < 300) Object.assign(v, { fin: vues[i].t, part: v.part + gain });
      else vagues.push({ debut: vues[i].t, fin: vues[i].t, part: gain });
    }
    const suite = [vues[0], vues[Math.max(0, apres)], ...vagues.map((w) => vues.find((v) => v.t === w.fin)), vues.at(-1)].map((v) => v.image);
    return { touche, total, debutOuverture: vues.find((v) => v.toit < 1)?.t, aLOuverture: vues[ouvert]?.meubles, vagues, manque: faux[Math.max(0, apres)], sansImage: vues[ouvert].sansImage, memoire: `${Math.round(vues[ouvert].memoire / 1e6)} Mo sur ${Math.round(m.images.plafond / 1e6)}`, suite };
  }, n);
  const faute = !r.touche || r.vagues.length > 0 || r.manque > 0.01 || r.aLOuverture < r.total || r.sansImage.length > 0;
  if (faute) fautes++;
  if (!r.touche) console.log('  toucher la maison ne l\'ouvre pas  ← FAUTE');
  console.log(`maison ${n + 1} (${r.total} meubles)${n === 3 ? ', après 8 s de calme' : n === 4 ? ', mémoire pleine' : ''} : le toit s'efface à ${(r.debutOuverture / 1000).toFixed(1)} s avec ${r.aLOuverture} meubles, ${(100 * r.manque).toFixed(1)} % de l'intérieur manque ; ensuite ${r.vagues.length} vague(s) ${r.vagues.map((v) => `${(v.fin / 1000).toFixed(1)} s`).join(', ')}${faute ? '  ← FAUTE' : ''}`);
  if (faute) console.log(`  toit effacé, mémoire ${r.memoire}, sans image : ${r.sansImage.join(', ') || 'rien'}`);
  if (captures) r.suite.forEach((u, k) => writeFileSync(join(captures, `${faute ? `faute-${process.pid}` : 'interieur'}-${n + 1}-${k}.jpg`), Buffer.from(u.split(',')[1], 'base64')));
}
await navigateur.close();
await serveur.close();
for (const e of erreurs) console.error(e);
console.log(fautes || erreurs.length ? `Essai raté : ${fautes} intérieurs par morceaux.` : 'Essai réussi.');
process.exit(fautes || erreurs.length ? 1 : 0);
