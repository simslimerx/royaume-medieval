/**
 * Captures et contrôles du tiroir des meubles et du petit menu, hors du jeu.
 *   node src/jeu/interface/meubler/capture.mjs <dossier> [début du nom des vues] [format]
 */
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  ({ chromium } = require('/opt/node-tools/node_modules/playwright'));
}
const sortie = resolve(process.argv[2] ?? '/tmp/meubler');
mkdirSync(sortie, { recursive: true });
const serveur = await createServer({ logLevel: 'error', server: { port: 6900 + (process.pid % 300), hmr: false, watch: null } });
await serveur.listen();
const base = `${serveur.resolvedUrls.local[0]}src/jeu/interface/meubler/essai.html`;
const navigateur = await chromium.launch();
const fautes = [];
const FORMATS = { 320: [320, 640], 360: [360, 740], 390: [390, 844], couche: [844, 390], ordinateur: [1366, 768] };
const VUES = [
  ...['dormir', 'manger', 'ranger', 'cuisiner', 'travailler', 'decorer'].map((r) => [`tiroir-${r}`, `rubrique=${r}`]), ['tiroir-manger-nuit', 'rubrique=manger&nuit=1'], ['tiroir-atelier', 'exemple=atelier&rubrique=manger'],
  ['versions-lit', 'sorte=lit'], ...[1, 5, 9].map((n) => [`versions-richesse${n}`, `sorte=lit&niveau=${n}`]), ['versions-richesse5-nuit', 'sorte=lit&niveau=5&nuit=1'], ['plus-riche-richesse5', 'meuble=lit_planches&page=remplacer&niveau=5'], ['versions-lit-nuit', 'sorte=lit&nuit=1'], ['versions-caravane', 'exemple=caravane&sorte=lit'], ['versions-banc', 'rubrique=manger&sorte=banc'], ['versions-atelier', 'exemple=atelier&sorte=lit'],
  ['pose-lit', 'meuble=lit_planches'], ['pose-lit-nuit', 'meuble=lit_planches&nuit=1'], ['pose-atelier', 'exemple=atelier&meuble=lit_planches'], ['pose-chantier', 'meuble=lit_planches&chantier=1'], ['pose-chat', 'meuble=chat'], ['pose-tapis', 'meuble=tapis'], ['pose-riche', 'exemple=menuisier&meuble=baldaquin_dore'],
  ['ameliorer-seul', 'meuble=table_bois&page=ameliorer'], ['ameliorer-simple', 'meuble=lit_planches&page=ameliorer'], ['ameliorer-menuisier', 'exemple=menuisier&meuble=table_ciree&page=ameliorer'], ['ameliorer-nuit', 'exemple=menuisier&meuble=table_ciree&page=ameliorer&nuit=1'], ['ameliorer-garniture', 'exemple=menuisier&meuble=baignoire_cuivre&page=ameliorer'],
  ['plus-riche', 'meuble=lit_planches&page=remplacer'], ['modeles', 'meuble=lit_planches&page=modeles'],
];
try {
  for (const [format, [width, height]] of Object.entries(FORMATS).filter(([f]) => !process.argv[4] || f === process.argv[4])) {
    const page = await navigateur.newPage({ reducedMotion: 'reduce', viewport: { width, height }, deviceScaleFactor: 2, hasTouch: format !== 'ordinateur', isMobile: format !== 'ordinateur' });
    let ou = '';
    page.on('pageerror', (e) => fautes.push(`${ou} : ${e.stack}`));
    page.on('console', (m) => m.type() === 'error' && fautes.push(`${ou} : ${m.text()}`));
    const aller = async (options) => {
      await page.goto(`${base}?${options}`);
      await page.waitForSelector('body[data-pret]', { timeout: 120000 });
    };
    const verifier = (oui, quoi) => { if (!oui) fautes.push(`${ou} : ${quoi}`); };
    for (const [nom, options] of VUES.filter(([n]) => n.startsWith(process.argv[3] ?? ''))) {
      ou = `${nom} ${format}`;
      await aller(options);
      const constat = await page.evaluate(() => {
        const trop = [];
        const vus = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent);
        const m = document.querySelector('.petit-menu:not([hidden])');
        if (m) {
          const r = m.getBoundingClientRect();
          if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) trop.push('le menu sort de l’écran');
          const p = document.querySelector('.pose-essai')?.getBoundingClientRect();
          if (p && r.left < p.right && r.right > p.left && r.top < p.bottom && r.bottom > p.top && innerHeight > 500) trop.push('le menu cache le meuble');
        }
        const t = document.querySelector('.tiroir:not([hidden])')?.getBoundingClientRect();
        if (t && innerHeight > innerWidth) {
          const part = t.height / (innerHeight - 122);
          if (part > 0.4) trop.push(`le tiroir prend ${Math.round(part * 100)} %`);
          const p = document.querySelector('.place');
          if (p.scrollHeight > p.clientHeight + 1) trop.push(`le tiroir est coupé de ${p.scrollHeight - p.clientHeight} px`);
        }
        for (const e of vus('.six button, .six span, .meubler .carte, .meubler .carte b, .six .icone, .cran, .action-meuble, .action-meuble span, .pied-menu, .corps-ameliorer, .prix-menu li, .avant-apres')) if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') trop.push(`trop étroit : ${e.textContent.slice(0, 40)}`);
        for (const e of vus('.six button')) if (e.scrollHeight > e.clientHeight + 1) trop.push(`rubrique coupée : ${e.textContent}`);
        for (const b of vus('.petit-menu button, .meubler button')) {
          const r = b.getBoundingClientRect();
          if (r.height < 39.5 || r.width < 39.5) trop.push(`bouton trop petit (${Math.round(r.width)} × ${Math.round(r.height)}) : ${b.textContent}`);
        }
        return [...trop, ...window.essai.incidents];
      });
      fautes.push(...constat.map((x) => `${ou} : ${x}`));
      const tailles = await page.evaluate(() => ['.petit-menu:not([hidden])', '.tiroir:not([hidden])'].map((s) => { const r = document.querySelector(s)?.getBoundingClientRect(); return r ? `${Math.round(r.width)} × ${Math.round(r.height)}` : '-'; }).join(' ; tiroir '));
      if (format === '390') console.log(`${nom} : menu ${tailles}`);
      await page.screenshot({ path: join(sortie, `${nom}-${format}.png`) });
    }
    // Les gestes : ouvrir, choisir, revenir, refermer à côté ; puis chaque ligne d'un meuble posé.
    ou = `gestes ${format}`;
    const journal = () => page.evaluate(() => window.essai.journal);
    const ouvert = () => page.evaluate(() => window.essai.menu.ouvert);
    const ligne = (cle) => page.click(`.petit-menu [data-cle="${cle}"]`);
    await aller('');
    await page.click('.meubler .carte[data-cle="lit"]');
    verifier(await ouvert(), 'toucher une carte n’ouvre pas ses versions');
    await page.click('.meubler .carte[data-cle="lit"]', { force: true, position: { x: 8, y: 60 } });
    if (format !== 'couche') verifier(!(await ouvert()), 'toucher encore la carte ne referme pas');
    if (!(await ouvert())) await page.click('.meubler .carte[data-cle="lit"]');
    await ligne('paillasse');
    verifier(!(await ouvert()) && JSON.stringify(await journal()) === '[["choisi",{"type":"paillasse"}]]', `choisir une version : ${JSON.stringify(await journal())}`);
    await page.click('.meubler .carte[data-cle="lit"]');
    verifier(await page.evaluate(() => document.activeElement?.dataset.cle === 'paillasse'), 'la version en main n’est pas visée');
    await page.click('.pied-menu [data-cle="modele/1"]');
    verifier(JSON.stringify((await journal())[1]) === '["choisi",{"type":"paillasse","modele":1}]', 'choisir un modèle');
    await page.click('.meubler .carte[data-cle="lit"]');
    await page.mouse.click(4, height / 2 > 200 ? 70 : 60);
    verifier(!(await ouvert()), 'toucher à côté ne referme pas');
    await page.click('.six [data-cle="decorer"]');
    verifier(await page.locator('.meubler .carte').first().textContent().then((t) => t.startsWith('Éclairer')), 'Décorer ne commence pas par Éclairer');
    // La liste s'ouvre sur le niveau de richesse, et défile dans les deux sens.
    const vues = () => page.evaluate(() => { const f = document.querySelector('.fenetre-crans'), r = f.getBoundingClientRect(); return [[...f.querySelectorAll('.cran')].filter((l) => { const x = l.getBoundingClientRect(); return x.top > r.top - 2 && x.bottom < r.bottom + 2; }).map((l) => l.dataset.cle).join(), !document.querySelector('.haut-menu').hidden, !document.querySelector('.bas-menu').hidden].join('|'); });
    for (const [n, attendu] of [[1, 'paillasse,lit_planches,lit_bois,lit_sculpte,lit_colonnes|false|true'], [5, 'lit_bois,lit_sculpte,lit_colonnes,lit_rideaux,lit_courtines|true|true'], [9, 'lit_colonnes,lit_rideaux,lit_courtines,baldaquin,baldaquin_dore|true|false']]) {
      await aller(`sorte=lit&niveau=${n}`);
      verifier(await vues() === attendu, `ouverture à la richesse ${n} : ${await vues()}`);
    }
    await page.evaluate(() => { document.querySelector('.fenetre-crans').scrollTop = 0; });
    await page.waitForTimeout(100);
    verifier((await vues()).startsWith('paillasse,') && (await vues()).endsWith('|false|true'), `défiler vers le haut : ${await vues()}`);
    await page.waitForTimeout(1700);
    verifier((await vues()).startsWith('paillasse,'), 'la liste ressaute quand elle se relit');
    await aller('exemple=menuisier&meuble=table_bois');
    await ligne('tourner');
    await ligne('tourner');
    verifier(await ouvert(), 'tourner referme le menu');
    await ligne('modeles');
    await ligne('modele/1');
    verifier(await page.evaluate(() => document.querySelector('.petit-menu .un-modele[aria-pressed=true]')?.dataset.cle === 'modele/1'), 'le nouveau modèle n’est pas marqué');
    await page.keyboard.press('Escape');
    verifier(await page.locator('.petit-menu [data-cle="deplacer"]').count() === 1, 'Échap ne revient pas au menu');
    await ligne('remplacer');
    await page.click('.retour-menu');
    await ligne('ameliorer');
    await ligne('oui').catch(() => {});
    verifier(!(await ouvert()), '« Améliorer » reste ouvert');
    verifier(JSON.stringify((await journal()).map(([q]) => q)) === '["tourner","tourner","modele","ameliorer"]', `journal : ${JSON.stringify(await journal())}`);
    await page.evaluate(() => window.essai.menu.pose('essai', { x: innerWidth / 2, y: innerHeight / 2 }));
    verifier(await page.locator('.petit-menu [data-cle="ameliorer"]').textContent() === 'AméliorerEn cours', 'l’amélioration commandée n’est pas dite');
    await page.keyboard.press('ArrowDown');
    await page.evaluate(() => { const e = window.essai; e.etat = { ...e.etat, meubles: [] }; });
    await page.waitForTimeout(1800);
    verifier(!(await ouvert()), 'le menu reste ouvert sur un meuble disparu');
    await page.close();
  }
} finally {
  await navigateur.close();
  await serveur.close();
}
console.log(fautes.length ? `${fautes.length} défauts :\n${[...new Set(fautes)].join('\n')}` : `Tout va bien. Captures : ${sortie}`);
process.exitCode = fautes.length ? 1 : 0;
