/**
 * Vérifie que deux fenêtres ouvertes sur le jeu ne s'effacent rien l'une à l'autre.
 *   node scripts/essai-fenetres.mjs [--adresse=http://localhost:4173] [--sortie=dossier]
 * Sans adresse, le site est construit dans un dossier temporaire et servi le temps de l'essai.
 */
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build, preview } from 'vite';
import { chargerPlaywright } from './capture-pages.mjs';

const options = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const sortie = resolve(options.sortie ?? 'captures/fenetres');
mkdirSync(sortie, { recursive: true });
let adresse = options.adresse;
let serveur = null;
let travail = null;
if (!adresse) {
  travail = mkdtempSync(join(tmpdir(), 'essai-fenetres-'));
  await build({ logLevel: 'error', build: { outDir: travail, emptyOutDir: true } });
  serveur = await preview({ logLevel: 'error', build: { outDir: travail }, preview: { port: 0 } });
  adresse = serveur.resolvedUrls.local[0].replace(/\/$/, '');
}

let faits = 0;
const verifier = (vrai, quoi) => {
  if (!vrai) throw new Error(`Attendu : ${quoi}`);
  faits++;
  console.log(`  ok  ${quoi}`);
};
const navigateur = await chargerPlaywright().chromium.launch();
const erreurs = [];
const AVIS = 'dans une autre fenêtre';

/** Un navigateur neuf ; chaque `fenetre()` s'y ouvre sur l'écran des pays. */
async function neuf(titre) {
  console.log(titre);
  const contexte = await navigateur.newContext({ viewport: { width: 1200, height: 760 }, locale: 'fr-FR' });
  await contexte.addInitScript(() => { if (location.protocol === 'http:') localStorage.setItem('royaume-indication-mur', 'vu'); });
  const fenetre = async () => {
    const page = await contexte.newPage();
    page.on('console', (m) => m.type() === 'error' && erreurs.push(m.text()));
    page.on('pageerror', (e) => erreurs.push(e.stack));
    await page.goto(`${adresse}/jeu.html`);
    await liste(page);
    return page;
  };
  return { contexte, fenetre };
}
const liste = async (page) => {
  await page.waitForSelector('.accueil[data-lu="oui"]', { timeout: 60000 });
  return (await page.locator('.pays-garde').allInnerTexts()).map((t) => t.replace(/\s+/g, ' '));
};
const enJeu = (page) => page.waitForFunction(() => window.jeu?.moteur, null, { timeout: 60000 });
const creer = async (page, nom) => {
  await page.locator('.entree', { hasText: 'Nouveau pays' }).click();
  await page.locator('#nom-pays').fill(nom);
  await page.locator('.entree', { hasText: 'Petit pays' }).click();
  await page.locator('.creer').click();
  await enJeu(page);
};
const ouvrir = async (page, nom) => {
  await page.locator('.pays-garde .entree', { has: page.getByText(nom, { exact: false }) }).first().click();
  await enJeu(page);
};
const avis = (page) => page.locator('.dialogue', { hasText: AVIS }).waitFor({ timeout: 8000 }).then(() => true, () => false);
const reprendre = async (page) => {
  await page.bringToFront();
  await page.locator('.dialogue button', { hasText: 'Reprendre ici' }).click();
  await enJeu(page);
};
const compte = (page) => page.evaluate(() => { const e = window.jeu.session.partie.etat; return { maisons: e.maisons.length, enceintes: (e.enceintes ?? []).length }; });
/** Trace des murs à la souris, à partir d'un point du terrain (mètres). */
const tracer = async (page, points) => {
  await page.bringToFront();
  await page.mouse.move(600, 300);
  const coins = await page.evaluate((pts) => {
    const s = window.jeu.session;
    const { lignes } = s.partie.etat.carte.possede;
    const y0 = lignes.findIndex((l) => l.length);
    const x0 = lignes[y0][0];
    s.camera.recadrer({ x0: x0 + 6, y0: y0 + 6, x1: x0 + 34, y1: y0 + 34 }, { marge: 1, anime: false });
    s.prendreMur();
    return pts.map(([x, y]) => s.camera.versEcran({ x: x0 + x, y: y0 + y }));
  }, points);
  for (const c of coins) {
    await page.mouse.click(c.x, c.y);
    await page.waitForTimeout(400);
  }
  await page.waitForTimeout(700);
};
const MAISON = [[14, 14], [20, 14], [20, 19], [14, 19], [14, 14]];
const MUR = [[14, 25], [20, 25]];
const partir = async (page) => {
  await page.goto('about:blank');
  await page.goto(`${adresse}/jeu.html`);
  return liste(page);
};

try {
  for (const second of ['ne fait rien', 'trace un mur']) {
    const { contexte, fenetre } = await neuf(`Même pays dans deux fenêtres ; la seconde ${second}`);
    const a = await fenetre();
    await creer(a, 'Double');
    const b = await fenetre();
    await ouvrir(b, 'Double');
    verifier(await avis(a), 'la première prévient que le pays est ouvert ailleurs');
    if (second === 'ne fait rien') {
      await a.screenshot({ path: join(sortie, 'avis-ordinateur.png') });
      await a.setViewportSize({ width: 390, height: 844 });
      await a.screenshot({ path: join(sortie, 'avis-telephone.png') });
      await a.setViewportSize({ width: 1200, height: 760 });
    }
    await reprendre(a);
    verifier(await avis(b), 'reprise dans la première, la seconde prévient à son tour');
    await tracer(a, MAISON);
    verifier((await compte(a)).maisons === 1, 'une maison est bâtie dans la première');
    await a.close({ runBeforeUnload: false });
    await b.bringToFront();
    if (second === 'trace un mur') {
      await reprendre(b);
      verifier((await compte(b)).maisons === 1, 'la seconde reprend avec la maison');
      await tracer(b, MUR);
      await b.waitForTimeout(500);
    }
    const [fiche] = await partir(b);
    verifier(fiche?.includes('1 maison'), 'après avoir quitté la seconde, la liste annonce la maison');
    await ouvrir(b, 'Double');
    const fin = await compte(b);
    verifier(fin.maisons === 1 && fin.enceintes === (second === 'trace un mur' ? 1 : 0), 'le pays rouvert contient tout');
    await contexte.close();
  }

  {
    const { contexte, fenetre } = await neuf('La première fenêtre bâtit, puis la seconde ouvre aussitôt');
    const a = await fenetre();
    await creer(a, 'Vite');
    await tracer(a, MAISON);
    const b = await fenetre();
    await ouvrir(b, 'Vite');
    verifier((await compte(b)).maisons === 1, 'la seconde voit la maison');
    await contexte.close();
  }

  {
    const { contexte, fenetre } = await neuf('Une fenêtre figée par le téléphone se réveille');
    const a = await fenetre();
    await creer(a, 'Figée');
    const b = await fenetre();
    // Elle n'entend plus les autres, comme une page gelée.
    await a.evaluate(() => { BroadcastChannel.prototype.postMessage = () => {}; });
    const cdp = await contexte.newCDPSession(a);
    await cdp.send('Page.setWebLifecycleState', { state: 'frozen' });
    await ouvrir(b, 'Figée');
    await tracer(b, MAISON);
    await b.close({ runBeforeUnload: false });
    await cdp.send('Page.setWebLifecycleState', { state: 'active' });
    await a.bringToFront();
    verifier(await avis(a), 'à son réveil, elle prévient');
    const [fiche] = await partir(a);
    verifier(fiche?.includes('1 maison'), 'elle n’a rien effacé');
    await contexte.close();
  }

  {
    const { contexte, fenetre } = await neuf('Deux fenêtres, deux pays');
    const a = await fenetre();
    const b = await fenetre();
    // Les deux listes sont vides au départ : le second pays ne doit pas prendre la place du premier.
    await creer(a, 'Un');
    await creer(b, 'Deux');
    await tracer(b, MAISON);
    await b.goto('about:blank');
    await tracer(a, MUR);
    const fiches = await partir(a);
    verifier(fiches.length === 2 && fiches.some((f) => f.includes('Deux') && f.includes('1 maison')) && fiches.some((f) => f.includes('Un')), 'les deux pays sont dans la liste, chacun à jour');
    // Supprimer dans une fenêtre un pays que l'autre a dans sa liste, pendant qu'elle joue.
    await b.goto(`${adresse}/jeu.html`);
    await liste(b);
    await ouvrir(b, 'Un');
    await a.locator('.pays-garde', { hasText: 'Deux' }).locator('.options').click();
    await a.locator('.dialogue button', { hasText: 'Supprimer' }).click();
    await a.locator('.dialogue .principal').click();
    await a.locator('.pays-garde', { hasText: 'Deux' }).waitFor({ state: 'detached' });
    await tracer(b, [[14, 29], [20, 29]]);
    const reste = await partir(b);
    verifier(reste.length === 1 && reste[0].includes('Un'), 'un pays supprimé ne revient pas');
    await contexte.close();
  }

  {
    const { contexte, fenetre } = await neuf('L’Atelier dans deux fenêtres');
    const a = await fenetre();
    const b = await fenetre();
    for (const p of [a, b]) {
      await p.locator('.entree', { hasText: 'Atelier' }).click();
      await enJeu(p);
    }
    verifier(await avis(a), 'la première prévient');
    await a.locator('.dialogue button', { hasText: 'Retour à l’accueil' }).click();
    await liste(a);
    verifier(true, 'on peut aussi revenir à l’accueil');
    await contexte.close();
  }

  {
    const { contexte, fenetre } = await neuf('Écran des pays : Échap, et le nom d’une partie copiée');
    const a = await fenetre();
    await creer(a, 'Un');
    const texte = await a.evaluate(() => window.jeu.session.partie.instantane());
    await partir(a);
    const voiles = () => a.locator('.voile').count();
    await a.locator('.options').click();
    await a.keyboard.press('Escape');
    verifier((await voiles()) === 0, 'Échap ferme Renommer / Copier / Supprimer');
    for (const quoi of ['Renommer', 'Supprimer']) {
      await a.locator('.options').click();
      await a.locator('.dialogue button', { hasText: quoi }).click();
      await a.locator('.dialogue .principal', { hasText: quoi }).waitFor();
      await a.keyboard.press('Escape');
      verifier((await voiles()) === 0 && (await a.locator('.pays-garde').count()) === 1, `Échap ferme « ${quoi} » sans rien faire`);
    }
    const coller = async (t) => {
      await a.locator('.entree', { hasText: 'Reprendre une partie copiée' }).click();
      await a.locator('.dialogue textarea').fill(t);
      await a.locator('.dialogue .principal').click();
    };
    await coller(texte);
    await enJeu(a);
    let noms = await partir(a);
    verifier(noms.length === 2 && noms.some((n) => n.startsWith('Un (copie)')), 'la copie s’appelle « Un (copie) » à côté de « Un »');
    for (let i = 0; i < 2; i++) {
      await a.locator('.options').first().click();
      await a.locator('.dialogue button', { hasText: 'Supprimer' }).click();
      await a.locator('.dialogue .principal').click();
      await a.waitForFunction((n) => document.querySelectorAll('.pays-garde').length === n, 1 - i);
    }
    await coller(texte);
    await enJeu(a);
    noms = await partir(a);
    verifier(noms.length === 1 && /^Un ?Reprendre/.test(noms[0]), 'seule, elle garde le nom « Un »');
    await a.locator('.options').click();
    await a.locator('.dialogue button', { hasText: 'Renommer' }).click();
    await a.locator('.dialogue input').fill('Renommé');
    await a.keyboard.press('Enter');
    await a.locator('.pays-garde', { hasText: 'Renommé' }).waitFor();
    verifier((await voiles()) === 0, 'Entrée valide le nouveau nom');
    await a.locator('.entree', { hasText: 'Nouveau pays' }).click();
    await a.keyboard.press('Enter');
    verifier(await a.locator('#nom-pays').isVisible(), 'Entrée sans nom ne crée rien');
    await a.keyboard.type('Au clavier');
    await a.keyboard.press('Enter');
    await enJeu(a);
    verifier((await partir(a)).some((n) => n.startsWith('Au clavier')), 'Entrée crée le pays');
    const { nom: _nom, ...ancienne } = JSON.parse(texte);
    await coller(JSON.stringify(ancienne));
    await a.locator('.dialogue', { hasText: 'Quel nom' }).locator('input').fill('Retrouvé');
    await a.screenshot({ path: join(sortie, 'nommer.png') });
    await a.keyboard.press('Enter');
    await enJeu(a);
    verifier((await partir(a)).some((n) => n.startsWith('Retrouvé')), 'une copie d’avant, sans nom, le demande au joueur');
    await contexte.close();
  }
  verifier(!erreurs.length, `aucune erreur console ${[...new Set(erreurs)].join(' | ')}`);
  console.log(`\n${faits} vérifications réussies.`);
} finally {
  await navigateur.close();
  await serveur?.close();
  if (travail) rmSync(travail, { recursive: true, force: true });
}
process.exit(0);
