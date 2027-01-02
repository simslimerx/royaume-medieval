/**
 * Vérifie l'application installable comme sur GitHub Pages : le site construit est servi sous /royaume-medieval/.
 *   npm run application:essai [-- --sortie=dossier]        captures dans captures/application
 * Installation possible, hors ligne, mise à jour annoncée puis faite sans perdre la partie, aucune erreur console.
 */
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { build } from 'vite';
import { chargerPlaywright } from './capture-pages.mjs';

const options = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const sortie = resolve(options.sortie ?? 'captures/application');
mkdirSync(sortie, { recursive: true });
const travail = mkdtempSync(join(tmpdir(), 'essai-application-'));
const SOUS = '/royaume-medieval/';
const PAGES = ['index', 'jeu', 'catalogue', 'style', 'planche', 'banc', 'apercu-carte', 'chapitres'];
const TEXTES = PAGES.slice(-1);

let faits = 0;
const verifier = (vrai, quoi) => {
  if (!vrai) throw new Error(`Attendu : ${quoi}`);
  faits++;
  console.log(`  ok  ${quoi}`);
};

/** Une version du site. La date affichée change : comme dans une vraie mise à jour, certains fichiers changent de nom. */
async function construire(nom) {
  const dossier = join(travail, nom);
  process.env.GITHUB_SHA = nom.padEnd(7, '0');
  // Sur GitHub, le numéro d'envoi remplacerait ce nom dans la version.
  delete process.env.GITHUB_RUN_NUMBER;
  await build({ logLevel: 'error', build: { outDir: dossier, emptyOutDir: true }, define: { __DATE_CONSTRUCTION__: JSON.stringify(nom) } });
  // Un texte modifié ne change que sa page HTML, dont le nom reste le même.
  const texte = join(dossier, 'chapitres.html');
  writeFileSync(texte, readFileSync(texte, 'utf8').replace('</article>', `<p id="marque">${nom}</p></article>`));
  // Deux constructions dans la même seconde auraient la même date ; le commit les distingue de toute façon.
  return dossier;
}

// ── Un serveur qui se conduit comme GitHub Pages : sous-dossier, et dix minutes de cache sur tout
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
let dossier = '';
let lent = false;
const muets = [];
let demandes = [];
const reseau = createServer((req, res) => {
  const chemin = new URL(req.url, 'http://x').pathname;
  demandes.push(chemin);
  if (chemin === '/cadre') return void res.writeHead(200, { 'content-type': 'text/html' }).end(`<iframe sandbox="allow-scripts" src="${SOUS}index.html"></iframe>`);
  const fichier = join(dossier, chemin.startsWith(SOUS) ? chemin.slice(SOUS.length) || 'index.html' : '__absent');
  if (!existsSync(fichier) || !statSync(fichier).isFile()) return void res.writeHead(404).end();
  if (lent && chemin.endsWith('.html')) return void muets.push(res);
  res.writeHead(200, { 'content-type': TYPES[extname(fichier)] ?? 'application/octet-stream', 'cache-control': 'max-age=600', 'access-control-allow-origin': '*' });
  createReadStream(fichier).pipe(res);
});
const ouvrirReseau = (port = 0) => new Promise((ok) => reseau.listen(port, '127.0.0.1', () => ok(reseau.address().port)));
const couperReseau = () => new Promise((ok) => { reseau.close(ok); reseau.closeAllConnections(); });

const chromium = chargerPlaywright().chromium;
const navigateur = await chromium.launch();
const erreurs = [];
/** Hors ligne, le navigateur note lui-même chaque demande sans réponse : ce ne sont pas des erreurs du jeu. */
let coupe = false;
const surveiller = (page) => {
  page.on('console', (m) => m.type() === 'error' && !(coupe && /ERR_CONNECTION|ERR_FAILED|ERR_INTERNET|sw\.js|fetching the script/.test(m.text())) && erreurs.push(`${page.url()} : ${m.text()}`));
  page.on('pageerror', (e) => erreurs.push(`${page.url()} : ${e.stack}`));
  return page;
};
const version = (page) => page.locator('meta[name="version-royaume"]').getAttribute('content');
const cachesDe = (page) => page.evaluate(() => caches.keys());
const servi = (page) => page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated', null, { timeout: 30000 });
const chercher = (page) => page.evaluate(async () => void (await (await navigator.serviceWorker.getRegistration()).update()));

try {
  const v1 = await construire('aaaaaaa');
  await new Promise((ok) => setTimeout(ok, 1100));
  const v2 = await construire('bbbbbbb');
  const v3 = await construire('ccccccc');
  dossier = v1;
  const port = await ouvrirReseau();
  const base = `http://127.0.0.1:${port}${SOUS}`;
  const contexte = await navigateur.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'America/Toronto', colorScheme: 'light' });

  console.log('Installation');
  const page = surveiller(await contexte.newPage());
  await page.goto(base);
  await servi(page);
  const cdp = await contexte.newCDPSession(page);
  const { errors: fautes, url } = await cdp.send('Page.getAppManifest');
  verifier(url === `${base}application.webmanifest` && !fautes.length, 'manifeste lu sans faute');
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
  // Une fenêtre de test est une navigation privée : le navigateur n'y installe rien, c'est le seul reproche admis.
  const reproches = installabilityErrors.map((e) => e.errorId).filter((e) => e !== 'in-incognito');
  verifier(!reproches.length, `rien n'empêche l'installation ${reproches.join(', ')}(${installabilityErrors.length} remarque du navigateur de test)`);
  const manifeste = await page.evaluate(async () => {
    const lien = document.querySelector('link[rel=manifest]').href;
    const m = await (await fetch(lien)).json();
    const tailles = await Promise.all(m.icons.map(async (i) => {
      const b = await createImageBitmap(await (await fetch(new URL(i.src, lien))).blob());
      return `${b.width}x${b.height}` === i.sizes;
    }));
    return { ok: tailles.every(Boolean), depart: new URL(m.start_url, lien).href };
  });
  verifier(manifeste.ok && manifeste.depart === base, 'icônes aux bonnes tailles, départ dans le sous-dossier');
  verifier(!demandes.some((d) => !d.startsWith(SOUS)), 'aucune demande hors du sous-dossier');
  verifier(await page.locator('#par-menu').isVisible() && !(await page.locator('#installer').isVisible()), "sans invitation du navigateur : la marche à suivre dans le menu de Chrome");
  await page.evaluate(() => {
    window.essai = 0;
    dispatchEvent(Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: async () => void window.essai++, userChoice: Promise.resolve({ outcome: 'accepted' }) }));
  });
  verifier(await page.locator('#installer').isVisible() && !(await page.locator('#par-menu').isVisible()), "avec l'invitation : le bouton Installer");
  verifier(/^Version du .+ · aaaaaaa$/.test(await page.locator('#version').textContent()), `version lisible : « ${await page.locator('#version').textContent()} »`);
  for (const [nom, width, height, nuit] of [['accueil-portrait', 390, 844], ['accueil-petit', 320, 568], ['accueil-paysage', 844, 390], ['accueil-nuit', 390, 844, true], ['accueil-ordinateur', 1280, 800]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate((n) => { document.documentElement.dataset.moment = n ? 'nuit' : 'jour'; }, nuit);
    await page.waitForTimeout(350);
    verifier(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${nom} : rien ne dépasse`);
    await page.screenshot({ path: join(sortie, `${nom}.png`), fullPage: true });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { document.documentElement.dataset.moment = 'jour'; });
  await page.locator('#installer').click();
  await page.evaluate(() => dispatchEvent(new Event('appinstalled')));
  verifier(await page.evaluate(() => window.essai) === 1 && await page.locator('#installee').isVisible(), 'installation demandée une fois, puis confirmée');

  console.log('Pages de lecture');
  const lecture = surveiller(await contexte.newPage());
  for (const nom of TEXTES) {
    await lecture.goto(base);
    await lecture.locator(`nav a[href="./${nom}.html"]`).click();
    await lecture.waitForURL(`**/${nom}.html`);
    for (const [vue, width, height] of [['portrait', 360, 780], ['paysage', 780, 360], ['ordinateur', 1280, 800]]) {
      await lecture.setViewportSize({ width, height });
      const large = await lecture.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      verifier(large <= 0, `${nom} : rien ne dépasse en ${vue} (${width} px)`);
      await lecture.screenshot({ path: join(sortie, `${nom}-${vue}.png`) });
    }
    await lecture.setViewportSize({ width: 360, height: 780 });
    await lecture.locator('summary').click();
    await lecture.screenshot({ path: join(sortie, `${nom}-sommaire.png`) });
    const cassees = await lecture.evaluate(() => [...document.querySelectorAll('#sommaire a')].filter((a) => !document.getElementById(decodeURIComponent(a.hash.slice(1)))).length);
    verifier(!cassees && (await lecture.locator('#sommaire a').count()) === (await lecture.locator('article h2').count()), `${nom} : le sommaire mène à chaque partie`);
    await lecture.locator('#sommaire a').last().click();
    await lecture.waitForTimeout(900);
    verifier(await lecture.locator('article h2').last().isVisible() && await lecture.evaluate(() => scrollY > 300), `${nom} : un titre du sommaire fait défiler jusqu'à lui`);
// Un seul PDF, demandé par le créateur (1er janvier) : la mise à jour expliquée à un nouveau joueur. Rien d'autre à télécharger, et il est bien là.
    const telecharges = await lecture.evaluate(() => [...document.querySelectorAll('article a[download]')].map((a) => a.getAttribute('href')));
    verifier(telecharges.every((a) => a === 'docs/royaume-medieval-mise-a-jour.pdf'), `${nom} : rien de périmé à télécharger (${telecharges.join(', ')})`);
    for (const a of telecharges) { const r = await lecture.request.get(new URL(a, `${base}${nom}.html`).href); verifier(r.ok() && (await r.body()).subarray(0, 5).toString() === '%PDF-', `${nom} : le PDF se télécharge (${r.status()})`); }
    await lecture.locator('.barre a').first().click();
    await lecture.waitForURL('**/index.html');
  }
  await lecture.goto(`${base}chapitres.html`);
  await lecture.evaluate(() => { document.documentElement.dataset.moment = 'nuit'; });
  await lecture.waitForTimeout(400);
  await lecture.screenshot({ path: join(sortie, 'chapitres-nuit.png') });
  await lecture.close();

  console.log('Hors ligne après une seule visite (accueil)');
  await couperReseau();
  coupe = true;
  for (const nom of PAGES) {
    const p = surveiller(await contexte.newPage());
    const r = await p.goto(`${base}${nom === 'index' ? '' : `${nom}.html`}`);
    await p.waitForTimeout(nom === 'index' ? 200 : 1500);
    const vide = await p.evaluate(() => document.body.innerText.trim().length + document.querySelectorAll('canvas').length === 0);
    verifier(r.ok() && r.fromServiceWorker() && !vide, `${nom} s'ouvre sans réseau`);
    await p.close();
  }

  console.log('Mise à jour pendant une partie');
  coupe = false;
  await ouvrirReseau(port);
  const jeu = surveiller(await contexte.newPage());
  await jeu.goto(`${base}jeu.html`);
  const entrer = async () => {
    await jeu.waitForSelector('.accueil[data-lu="oui"]', { timeout: 60000 });
    await jeu.locator('.entree').filter({ has: jeu.locator('b', { hasText: 'Atelier' }) }).first().click();
    await jeu.waitForFunction(() => window.jeu?.moteur, null, { timeout: 60000 });
  };
  await entrer();
  const ancienne = await version(jeu);
  // Planche ouverte dans l'ancienne version : elle doit survivre à la mise à jour faite ailleurs.
  const temoin = surveiller(await contexte.newPage());
  await temoin.goto(`${base}catalogue.html`);
  await jeu.bringToFront();
  // Du temps qui passe : le jeu ne l'écrit qu'en partant. C'est la preuve que la partie est bien rangée avant de recharger.
  const heure = await jeu.evaluate(() => {
    window.temoin = 'jamais rechargée';
    const { partie } = window.jeu.session;
    partie.reglerVitesse(0);
    partie.reglerHeure(9.75);
    return partie.etat.horloge;
  });
  dossier = v2;
  demandes = [];
  await chercher(jeu);
  await jeu.waitForSelector('.maj-royaume', { timeout: 30000 });
  const repris = demandes.filter((d) => d.includes('/assets/')).length;
  const total = readdirSync(join(v2, 'assets')).length;
  verifier(repris < total, `seuls les fichiers changés sont téléchargés (${repris} sur ${total})`);
  await jeu.waitForTimeout(1500);
  verifier(await jeu.evaluate(() => window.temoin) === 'jamais rechargée' && await version(jeu) === ancienne, 'le bandeau paraît, la partie continue sans recharger');
  for (const [nom, width, height] of [['bandeau-portrait', 390, 844], ['bandeau-paysage', 844, 390]]) {
    await jeu.setViewportSize({ width, height });
    await jeu.waitForTimeout(900);
    const b = await jeu.locator('.maj-royaume').boundingBox();
    verifier(b.x >= 0 && b.x + b.width <= width && b.y + b.height <= height, `${nom} : tient dans l'écran`);
    await jeu.screenshot({ path: join(sortie, `${nom}.png`) });
  }
  await jeu.setViewportSize({ width: 390, height: 844 });
  await Promise.all([jeu.waitForEvent('load', { timeout: 20000 }), jeu.locator('.maj-royaume .oui').click()]);
  verifier((await version(jeu)).endsWith('bbbbbbb'), 'après « Mettre à jour », la nouvelle version est là');
  await entrer();
  const apres = await jeu.evaluate(() => window.jeu.session.partie.etat.horloge);
  verifier(Math.abs(apres.heure - heure.heure) < 0.2, `la partie est retrouvée (heure ${heure.heure.toFixed(2)} puis ${apres.heure.toFixed(2)})`);
  verifier(!(await jeu.locator('.maj-royaume').count()), "le bandeau ne revient pas une fois à jour");
  await temoin.waitForSelector('.maj-royaume', { timeout: 10000 });
  verifier((await version(temoin)).endsWith('aaaaaaa'), "l'autre page ouverte n'est pas rechargée, elle propose de l'être");
  const ancienFichier = await temoin.evaluate(async () => (await fetch(document.querySelector('script[src*="assets/catalogue"]').src)).ok);
  verifier(ancienFichier, "ses anciens fichiers, disparus du serveur, sont encore là");
  await temoin.close();

  await couperReseau();
  coupe = true;
  const relu = surveiller(await contexte.newPage());
  await relu.goto(`${base}chapitres.html`);
  verifier((await relu.locator('#marque').textContent()) === 'bbbbbbb', "un texte modifié est à jour, même relu sans réseau");
  await relu.close();
  coupe = false;
  await ouvrirReseau(port);

  console.log('Ouvertures suivantes');
  dossier = v3;
  const neuve = surveiller(await contexte.newPage());
  await neuve.goto(base);
  verifier((await version(neuve)).endsWith('ccccccc'), "ouvrir l'application avec du réseau donne tout de suite la dernière version");
  await jeu.waitForSelector('.maj-royaume', { timeout: 30000 });
  await neuve.waitForTimeout(800);
  verifier(!(await neuve.locator('.maj-royaume').count()), 'sans bandeau inutile');
  let noms = await cachesDe(neuve);
  for (let i = 0; i < 40 && noms.length !== 2; i++) {
    await neuve.waitForTimeout(500);
    noms = await cachesDe(neuve);
  }
  verifier(noms.length === 2 && noms.some((n) => n.endsWith('ccccccc')) && !noms.some((n) => n.endsWith('aaaaaaa')), `les vieux caches sont effacés (restent : ${noms.map((n) => n.slice(-7)).join(', ')})`);
  lent = true;
  const debut = Date.now();
  await neuve.goto(`${base}catalogue.html`);
  verifier(Date.now() - debut < 9000, `réseau muet : la page gardée s'ouvre quand même (${((Date.now() - debut) / 1000).toFixed(1)} s)`);
  lent = false;
  for (const r of muets) r.destroy();

  console.log('Pas de service worker hors du site');
  const cadre = surveiller(await contexte.newPage());
  await cadre.goto(new URL('/cadre', base).href);
  const f = await (await cadre.waitForSelector('iframe')).contentFrame();
  await f.waitForSelector('#version:not(:empty)', { state: 'attached' });
  verifier(await f.evaluate(() => document.querySelector('#installation').hidden && !document.querySelector('.maj-royaume')), 'cadre isolé : ni installation, ni erreur');

  verifier(!erreurs.length, `aucune erreur console${erreurs.map((e) => `\n    ${e}`).join('')}`);
  console.log(`\n${faits} vérifications réussies. Captures dans ${sortie}`);
} catch (e) {
  console.error(e.message, erreurs);
  process.exitCode = 1;
} finally {
  await navigateur.close();
  reseau.close();
  reseau.closeAllConnections();
  rmSync(travail, { recursive: true, force: true });
}
