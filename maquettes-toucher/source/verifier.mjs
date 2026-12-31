/**
 * Vérifie la page comme un joueur : à quatre tailles, côte à côte, rien ne déborde, versions, situations, touchers, réponses, copie, aucune erreur, aucun appel au dehors.
 *   node maquettes-toucher/source/verifier.mjs 360x780 [dossier des captures]
 */
import { ouvrir } from './serveur.mjs';
const [l, h] = process.argv[2].split('x').map(Number);
const sortie = process.argv[3];
const { adresse, navigateur, fermer } = await ouvrir();
const mobile = l < 1000;
const c = await navigateur.newContext({ viewport: { width: l, height: h }, isMobile: mobile, hasTouch: true, deviceScaleFactor: 1, permissions: [] });
const page = await c.newPage();
const fautes = [];
const voir = (ok, quoi) => { if (!ok) fautes.push(quoi); console.log(ok ? 'ok ' : 'NON', quoi); };
page.on('console', (m) => m.type() === 'error' && fautes.push(`console : ${m.text().slice(0, 300)}`));
page.on('pageerror', (e) => fautes.push(`erreur : ${e.message}`));
page.on('request', (r) => { if (!r.url().startsWith(adresse) && !/^(data|blob):/.test(r.url())) fautes.push(`appel : ${r.url()}`); });
const debut = Date.now();
await page.goto(adresse);
const pret = (k) => page.waitForFunction((x) => document.querySelector(`.${x} .attente`).hidden, k, { timeout: 60000 });
await pret('gauche');
voir(await page.evaluate(() => !document.querySelector('.droite iframe')), 'le second jeu attend le premier');
await pret('droite');
console.log(`ouverts en ${Date.now() - debut} ms`);
await page.waitForTimeout(2500);
const photo = (nom, plein) => sortie && page.screenshot({ path: `${sortie}/p-${l}-${nom}.png`, fullPage: !!plein });
const mesure = () => page.evaluate(() => { const [a, b] = [...document.querySelectorAll('.verre')].map((e) => e.getBoundingClientRect()); return { a: [a.x, a.y, a.width, a.height].map(Math.round), b: [b.x, b.y, b.width, b.height].map(Math.round), cote: Math.abs(a.y - b.y) < 2 && a.right <= b.x + 1 && b.right <= innerWidth + 1, large: document.documentElement.scrollWidth <= innerWidth }; });
const cotes = async (nom) => { const m = await mesure(); voir(m.cote && m.large, `${nom} : côte à côte, rien ne déborde (${JSON.stringify(m)})`); };
await cotes('à l’ouverture');
await photo('ouverture');
await photo('entiere', true);
const etat = (k) => page.evaluate((x) => document.querySelector(`.${x} .etat`).innerText.replace(/\s+/g, ' '), k);
const taper = async (sel) => { const e = page.locator(sel).first(); await e.scrollIntoViewIfNeeded(); await e.tap(); };
/** « Touche pour moi » : ce qui se passe de chaque côté. */
const jouer = async (lieu, attendu) => {
  await taper(`#puces [data-l="${lieu}"]`);
  await page.waitForTimeout(2900);
  const [g, d] = [await etat('gauche'), await etat('droite')];
  if (lieu === 'ouvrier') voir(await page.evaluate(() => { const v = document.querySelector('.verre').getBoundingClientRect(); return innerHeight < 500 || (v.top >= 0 && v.bottom <= innerHeight); }), 'les téléphones restent en vue pendant la démonstration');
  voir(attendu[0].test(g) && attendu[1].test(d), `${lieu} : à gauche « ${g} » ; à droite « ${d} »`);
};
const version = (v) => taper(`#versions [data-v="${v}"]`);
const sit = async (s) => { await taper('#recommencer'); await taper(`#situations [data-s="${s}"]`); await page.waitForTimeout(1500); };
const AG = /Agir.*Aucun menu/, RIEN = /Construire.*Aucun menu, le tiroir/;
const quoi = process.argv[4] ?? 'tout';
if (quoi !== 'B') {
  await jouer('ouvrier', [AG, /Agir.*Aubin/]); await photo('A-ouvrier');
  await jouer('mouton', [AG, /Agir.*moutons/]);
  await jouer('voisin', [AG, /Agir.*Les Noël/]);
  await jouer('ouvrier-chemin', [/Construire.*Terre battue/, /Agir.*Colin/]);
  await jouer('arbre-dehors', [AG, /Agir.*Menu ouvert/]);
  await jouer('collet', [/Agir.*Collet/, /Agir.*Collet/]);
  await jouer('herbe', [AG, AG]);
}
if (quoi !== 'A') {
  await version('B');
  await jouer('ouvrier', [AG, /Construire.*Aubin.*tiroir reste/]); await photo('B-ouvrier');
  await jouer('moi', [AG, /Construire.*Ce que je fais.*tiroir reste/]);
  await jouer('voisin', [AG, /Construire.*Les Noël.*tiroir reste/]); await photo('B-voisin');
  await version('C'); await page.waitForTimeout(500);
  await jouer('ouvrier', [AG, RIEN]); await photo('C-ouvrier');
}
await version('A');
for (const [s, r] of [['meuble', /Construire.*Meuble toujours en main/], ['mur', /Construire.*Tracé gardé/]]) {
  await sit(s);
  await cotes(s);
  await jouer('ouvrier', [r, r]);
  await photo(`${s}-pose`);
}
// Le cas qui fâche : l'autre réponse, avec le tracé.
await taper('#questions label:has(#main-menu)');
await page.waitForTimeout(300);
await jouer('ouvrier', [/Construire.*Tracé gardé/, /Agir.*retiré.*Aubin/]);
await photo('mur-menu');
await taper('#questions label:has(#main-pose)');
await sit('couche');
await cotes('couché');
await photo('couche');
await sit('tiroir');
// La loupe, et un vrai doigt dans le téléphone agrandi.
await taper('.droite .loupe');
await page.waitForTimeout(500);
await photo('loupe');
const cadre = page.frames().find((f) => f.url().endsWith('#droite'));
const r = await page.evaluate(() => { const v = document.querySelector('.droite .verre').getBoundingClientRect(); return { x: v.x, y: v.y, k: v.width / 360, tient: v.right <= innerWidth + 1 && v.bottom <= innerHeight + 1 }; });
voir(r.tient, `la loupe tient à l’écran (${JSON.stringify(r)})`);
const q = await cadre.evaluate(() => window.jeu.session.camera.versEcran(window.lieux.ouvrier));
await page.touchscreen.tap(r.x + q.x * r.k, r.y + q.y * r.k);
await page.waitForTimeout(900);
voir(await cadre.evaluate(() => window.jeu.session.roulette.ouverte), 'un vrai doigt, dans la loupe, ouvre le menu d’Aubin');
await photo('loupe-doigt');
await taper('#deux');
await page.waitForTimeout(300);
await cotes('« Les deux »');
// Mes choix.
await taper('#questions label:has(#herbe-reste)');
await taper('#ouvrir-choix');
await page.waitForTimeout(300);
await photo('choix');
voir(await page.evaluate(() => { const d = document.querySelector('#liste'); const b = document.querySelector('#copier').getBoundingClientRect(); return d.scrollHeight <= d.clientHeight + 1 && b.bottom <= innerHeight; }), 'tous les choix sur un seul écran');
await taper('#copier');
await page.waitForTimeout(300);
console.log(await page.evaluate(() => [document.querySelector('#dit').textContent, document.querySelector('#texte').value, document.querySelector('#texte').hidden].join('\n')));
await photo('copie');
const petits = await page.evaluate(() => [...document.querySelectorAll('button,.rep')].filter((b) => b.offsetParent && (b.getBoundingClientRect().height < 43.5 || b.scrollWidth > b.clientWidth + 1)).map((b) => b.textContent.trim().slice(0, 30)));
voir(!petits.length, `boutons assez grands, mots entiers ${petits.join(' / ')}`);
console.log(fautes.length ? `FAUTES\n${fautes.join('\n')}` : 'Tout va bien.');
await fermer();
process.exit(fautes.length ? 1 : 0);
