/** Chaque version et chaque réponse, dans le téléphone de droite seul, avec un vrai doigt. */
import { ouvrir } from './serveur.mjs';
const { adresse, navigateur, fermer } = await ouvrir();
const CAS = [ // réglages, situation, lieu, attendu : outil, menu
  ['A', {}, 'tiroir', 'marchand', 'agir', /marchand/], ['A', {}, 'tiroir', 'ane', 'agir', /Basile/], ['A', {}, 'tiroir', 'moi', 'agir', /file/], ['A', {}, 'tiroir', 'tas', 'agir', /Bois/], ['A', {}, 'tiroir', 'rocher-dehors', 'agir', /Rocher/],
  ['A', { nature: 'avant' }, 'tiroir', 'arbre-dehors', 'agir', /^$/], ['A', { sol: 'dessous' }, 'tiroir', 'ouvrier-chemin', 'jardin', /Terre battue/], ['A', { herbe: 'reste' }, 'tiroir', 'herbe', 'jardin', /^$/], ['A', {}, 'tiroir', 'herbe', 'agir', /^$/],
  ['A', {}, 'tiroir', 'pommier', 'jardin', /Pommier/], ['A', {}, 'tiroir', 'arbre-chez-soi', 'jardin', /Couper|./], ['A', {}, 'couche', 'ouvrier', 'agir', /Aubin/],
  ['B', {}, 'tiroir', 'marchand', 'jardin', /marchand/], ['B', {}, 'tiroir', 'arbre-dehors', 'jardin', /Bouleau/], ['B', {}, 'tiroir', 'herbe', 'agir', /^$/], ['B', {}, 'couche', 'ouvrier', 'jardin', /Aubin/], ['B', {}, 'couche', 'voisin', 'jardin', /Noël/], ['B', { main: 'menu' }, 'mur', 'ouvrier', 'batir', /Aubin/],
  ['C', {}, 'tiroir', 'ane', 'jardin', /^$/], ['C', {}, 'tiroir', 'arbre-dehors', 'jardin', /^$/], ['C', {}, 'tiroir', 'ouvrier-chemin', 'jardin', /Terre battue/], ['C', {}, 'tiroir', 'collet', 'agir', /Collet/], ['C', {}, 'tiroir', 'herbe', 'agir', /^$/], ['C', {}, 'meuble', 'ouvrier', 'meubler', /^$/],
];
let fautes = 0;
const jouer = async (part) => {
  const c = await navigateur.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });
  const page = await c.newPage();
  page.on('pageerror', (e) => { fautes++; console.log('ERREUR', e.message); });
  page.on('console', (m) => { if (m.type() === 'error') { fautes++; console.log('CONSOLE', m.text()); } });
  await page.goto(`${adresse}jeu.html#droite`);
  await page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  for (const [v, plus, sit, lieu, outil, menu] of CAS.filter((_, i) => i % 4 === part)) {
    await page.setViewportSize(sit === 'couche' ? { width: 780, height: 360 } : { width: 360, height: 780 });
    await page.evaluate(([r, id]) => new Promise((f) => { const l = (e) => { if (e.data.de && e.data.quoi === 'situation') { removeEventListener('message', l); f(); } }; addEventListener('message', l); postMessage({ quoi: 'reglages', r }, '*'); postMessage({ quoi: 'situation', id }, '*'); }), [{ version: v, main: 'pose', nature: 'pareil', herbe: 'agir', sol: 'personne', ...plus }, sit === 'couche' ? 'tiroir' : sit]);
    const q = await page.evaluate(async (l) => { let p = lieux[l]; if (Array.isArray(p)) p = p[0]; const s = jeu.session; if (Math.hypot(p.x - 97.7, p.y - 95.4) > 3 || innerWidth > 500) { cadrer(p); await new Promise((f) => setTimeout(f, 700)); } const e = s.camera.versEcran(p); if (l === 'collet') e.y -= 25; return e; }, lieu);
    await page.touchscreen.tap(q.x, q.y);
    await page.waitForTimeout(700);
    const r = await page.evaluate(() => { const s = jeu.session; const vu = (x) => { const e = document.querySelector(x); const b = e?.getBoundingClientRect(); return b?.height && b.x >= 0 && b.right <= innerWidth && b.y >= 0 && b.bottom <= innerHeight ? e : null; }; const m = vu('.modif-k'); return { outil: s.outil, trace: s.partie.enTrace, message: s.message?.texte, menu: s.roulette.ouverte ? (vu('.roulette') ? s.roulette.titre : 'HORS ÉCRAN') : s.fileOuverte ? (vu('.carte-file') ? 'file' : 'HORS ÉCRAN') : s.familles.carte ? (vu('.carte-famille')?.innerText ?? 'HORS ÉCRAN') : m?.getAttribute('aria-label') ?? '' }; });
    const ok = r.outil === outil && menu.test(r.menu) && (sit !== 'mur' || r.trace);
    if (!ok) fautes++;
    console.log(ok ? 'ok ' : 'NON', v, JSON.stringify(plus), sit, lieu, '→', r.outil, '|', r.menu.split('\n')[0], '|', r.message ?? '');
  }
  if (part === 0) {
    // Refaire rend le tracé retiré.
    await page.setViewportSize({ width: 360, height: 780 });
    await page.evaluate(() => { Object.assign(reglages, { version: 'A', main: 'menu' }); postMessage({ quoi: 'situation', id: 'mur' }, '*'); });
    await page.waitForTimeout(1200);
    const r = await page.evaluate(() => { const s = jeu.session; const n = s.partie.etat.maisons.length + (s.partie.etat.enceintes?.length ?? 0); s.changerOutil('agir'); const m = s.partie.etat.maisons.length + (s.partie.etat.enceintes?.length ?? 0); s.ouvrirConstruire(); s.refaire(); return [n, m, s.partie.etat.maisons.length + (s.partie.etat.enceintes?.length ?? 0), s.partie.enTrace]; });
    const ok = r[0] > r[1] && r[2] === r[0] && r[3];
    if (!ok) fautes++;
    console.log(ok ? 'ok ' : 'NON', 'Refaire rend le tracé', JSON.stringify(r));
  }
};
await Promise.all([0, 1, 2, 3].map(jouer));
console.log(fautes ? `${fautes} FAUTES` : 'Tout va bien.');
await fermer();
