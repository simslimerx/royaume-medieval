/**
 * L'inventaire, au vrai navigateur : de vrais doigts (CDP) sur le jeu en ligne, chaque chose, dans chaque situation, touchée puis tenue.
 *   node maquettes-toucher/source/inventaire.mjs [droite]     -> maquettes-toucher/inventaire.json (ou un tableau à l'écran)
 */
import { writeFileSync } from 'node:fs';
import { ouvrir } from './serveur.mjs';
const { adresse, navigateur, fermer } = await ouvrir();
const cote = process.argv[2] ?? 'gauche';
const contexte = await navigateur.newContext({ viewport: { width: 412, height: 860 }, isMobile: true, hasTouch: true, locale: 'fr-FR' });
const page = await contexte.newPage();
page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text().slice(0, 300)));
page.on('pageerror', (e) => console.log('ERREUR', e.message));
await page.goto(`${adresse}jeu.html#${cote}&tout`);
await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 90000 });
await page.waitForTimeout(3000);
if (!process.argv[3] || /gibier|-/.test(process.argv[3])) for (let k = 0, r = 25, a = 0; k < 70; k++) {
  // On parcourt le pays jusqu'à voir une bête sauvage.
  a += 12 / r; r += 12 / r * 3.5;
  const vu = await page.evaluate(async (p) => { window.cadrer(p, 9); await new Promise((f) => setTimeout(f, 260)); const i = [...(window.jeu.moteur.monde?.animaux.individus.values() ?? [])].find((x) => x.bete.groupe && x.case >= 0); return i ? (window.ouGibier = { x: i.ou.x, y: i.ou.y }) : null; }, { x: 98 + Math.cos(a) * r, y: 96 + Math.sin(a) * r });
  if (vu) { console.log('gibier vu', JSON.stringify(vu)); break; }
}
const cdp = await contexte.newCDPSession(page);
const doigt = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
const CHOSES = { 'Toi': 'moi', 'Un de tes gens, sur l’herbe': 'ouvrier', 'Un de tes gens, sur un chemin': 'ouvrier-chemin', 'Un voisin (sur sa terre)': 'voisin', 'Le marchand': 'marchand', 'Un journalier': 'journalier', 'Un messager': 'messager', 'Ton âne (au piquet)': 'ane', 'Un mouton dans son enclos': 'mouton', 'L’herbe de l’enclos': 'enclos', 'Une bête sauvage': 'gibier', 'Arbre sauvage, chez soi': 'arbre-chez-soi', 'Arbre sauvage, dehors': 'arbre-dehors', 'Rocher sauvage, chez soi': 'rocher-chez-soi', 'Rocher sauvage, dehors': 'rocher-dehors', 'Buisson sauvage, dehors': 'buisson-dehors', 'Arbre planté': 'pommier', 'Champ': 'champ', 'Objet posé (banc)': 'banc', 'Meuble (foyer, toit fermé)': 'meuble', 'Mur': 'mur', 'Chantier (hutte)': 'chantier', 'Atelier (four de potier)': 'atelier', 'Puits': 'puits', 'Étal': 'etal', 'Babillard': 'babillard', 'Tas à terre': 'tas', 'Collet': 'collet', 'Clôture': 'cloture', 'Chemin': 'chemin', 'Herbe nue': 'herbe', 'Eau': 'eau' };
const SITUATIONS = ['tiroir', 'dormir', 'meuble', 'serie', 'porte', 'mur', 'agir'];
const lignes = [];
const [part, parts] = (process.argv[4] ?? '0/1').split('/').map(Number);
let rang = -1;
const filtre = process.argv[3] && process.argv[3] !== '-' ? process.argv[3].split(',') : null;
for (const [nom, cle] of Object.entries(CHOSES)) for (const sit of SITUATIONS) for (const geste of ['toucher', 'tenir']) {
  if (filtre && !filtre.includes(cle)) continue;
  if (sit === SITUATIONS[0] && geste === 'toucher') rang++;
  if (rang % parts !== part) continue;
  await page.evaluate((id) => new Promise((f) => { const l = (e) => { if (e.data.de && e.data.quoi === 'situation') { removeEventListener('message', l); f(); } }; addEventListener('message', l); window.postMessage({ quoi: 'situation', id }, '*'); }), ['meuble', 'mur'].includes(sit) ? sit : 'tiroir');
  const pret = await page.evaluate(([c, sit]) => {
    const { session: s, moteur } = window.jeu;
    if (sit === 'agir') s.changerOutil('agir');
    if (sit === 'dormir') s.ouvrirConstruire('dormir');
    // En série : la première est déjà bâtie, un toucher en pose une autre.
    if (sit === 'serie') { s.placer({ genre: 'exterieur', type: 'marguerites', modele: 0 }); s.placement.viser({ x: 96.8, y: 93.6 }); s.batirIci(); }
    if (sit === 'porte') { s.placer({ genre: 'ouverture', type: 'fenetre', style: 'volet_bois' }); s.placement.viser({ x: 88.1, y: 90 }); s.batirIci(); }
    const { partie } = s;
    let p = window.lieux[c];
    if (Array.isArray(p)) p = p[0];
    if (c === 'eau') { const M = window.eau(partie.etat, s.promeneur.ou()); p = M; }
    if (c === 'gibier') p = window.ouGibier ?? null;
    window.cadrer(p ?? { x: 101.5, y: 105.5 });
    return !!p || c === 'mouton';
  }, [cle, sit]);
  if (!pret) { lignes.push([nom, sit, geste, 'absent']); continue; }
  await page.waitForTimeout(500);
  const avant = await page.evaluate((c) => {
    const { session: s, moteur } = window.jeu;
    let p = window.lieux[c];
    if (Array.isArray(p)) p = p[0];
    if (c === 'eau') p = window.eau(s.partie.etat, s.promeneur.ou());
    const ind = [...(moteur.monde?.animaux.individus ?? [])];
    if (c === 'mouton') p = ind.find(([k, i]) => k.startsWith('troupeau/') && i.case >= 0)?.[1].ou;
    if (c === 'gibier') p = ind.find(([, i]) => i.bete.groupe && i.case >= 0)?.[1].ou;
    if (!p) return null;
    const q = s.camera.versEcran(c === 'collet' ? { x: p.x, y: p.y - 0.3 } : p);
    const z = s.camera.zone;
    if (q.y > z.y1 - 10 || q.y < z.y0 + 10) { s.camera.deplacer(0, (z.y0 + z.y1) / 2 - q.y); }
    const e = s.camera.versEcran(p);
    if (c === 'collet') e.y -= 12;
    const { largeur } = s.camera;
    return { x: e.x, y: e.y, dessus: document.elementFromPoint(e.x, e.y)?.tagName, n: s.partie.etat.exterieurs.length + s.partie.etat.meubles.length, coins: s.trace.coins, trace: s.partie.enTrace, main: s.main?.genre ?? null, ou: s.placement?.ou, largeur };
  }, cle);
  if (!avant) { lignes.push([nom, sit, geste, 'pas en vue']); continue; }
  await doigt('touchStart', { x: avant.x, y: avant.y });
  await page.waitForTimeout(geste === 'tenir' ? 650 : 70);
  await doigt('touchEnd');
  await page.waitForTimeout(350);
  const r = await page.evaluate((a) => {
    const { session: s } = window.jeu;
    const vu = (x) => { const e = document.querySelector(x); return e?.offsetParent || (e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height) ? e : null; };
    const t = [];
    const mode = s.outil === 'agir' ? 'Agir' : s.visite ? 'Regarder' : 'Construire';
    const m = vu('.modif-k');
    if (m) t.push(`menu de Construire « ${m.getAttribute('aria-label')} » (${[...m.querySelectorAll('.case-m b')].map((b) => b.textContent).join(', ')})`);
    if (s.roulette.ouverte) t.push(`menu d’Agir « ${s.roulette.titre} »`);
    if (s.fileOuverte) t.push('« Ce que je fais »');
    if (vu('.carte-famille')) t.push('carte de la famille');
    if (s.tiroir) t.push(s.tiroir === 'construire' ? 'tiroir' : `tiroir ${s.tiroir}`);
    if (a.main && !s.main) t.push('LÂCHÉ');
    if (a.trace && !s.partie.enTrace) t.push('TRACÉ RETIRÉ');
    if (s.trace.coins > a.coins) t.push('un coin de plus');
    const n = s.partie.etat.exterieurs.length + s.partie.etat.meubles.length;
    if (n > a.n) t.push('posé');
    if (a.ou && s.placement?.ou && Math.hypot(s.placement.ou.x - a.ou.x, s.placement.ou.y - a.ou.y) > 0.01) t.push(`l’objet vient là${s.placement.bon ? '' : ' (en rouge)'}`);
    if (s.message) t.push(`dit « ${s.message.texte} »`);
    if (s.partie.etat.simulation.personnes.find((p) => p.id === 'joueur').ordres.length) t.push('ton personnage y va');
    return { mode, quoi: t.join(' ; ') || 'rien' };
  }, avant);
  lignes.push([nom, sit, geste, r.mode, r.quoi, ...(avant.dessus === 'CANVAS' ? [] : [`COUVERT ${avant.dessus}`])]);
  console.log(lignes.at(-1).join(' | '));
}
if (process.argv[5]) writeFileSync(process.argv[5], JSON.stringify(lignes));
await fermer();
