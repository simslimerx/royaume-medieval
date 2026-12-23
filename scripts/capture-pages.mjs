/** Outil commun aux captures du catalogue et de la planche de style : photographie des vues entières, de jour et de nuit. */
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';

const require = createRequire(import.meta.url);
export function chargerPlaywright() {
  try {
    return require('playwright');
  } catch {
    return require('/opt/node-tools/node_modules/playwright');
  }
}

/**
 * @param {string} fichier page à ouvrir, par exemple `catalogue.html`
 * @param {string[]} vues ancres à photographier
 * @param {string} defaut dossier de sortie sans `--sortie`
 * Options de la ligne de commande : --sortie --largeur --hauteur --densite, --vues=accueil,murs
 */
export async function capturer(fichier, vues, defaut) {
  const options = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
  const sortie = resolve(options.sortie ?? defaut);
  mkdirSync(sortie, { recursive: true });
  const serveur = await createServer({ logLevel: 'error', server: { port: 5900 + (process.pid % 700), hmr: false, watch: null } });
  await serveur.listen();
  const navigateur = await chargerPlaywright().chromium.launch();
  let erreurs = 0;
  const signaler = (texte) => {
    erreurs++;
    console.log(texte);
  };
  try {
    const page = await navigateur.newPage({
      viewport: { width: Number(options.largeur ?? 390), height: Number(options.hauteur ?? 844) },
      deviceScaleFactor: Number(options.densite ?? 2),
    });
    page.on('console', (m) => m.type() === 'error' && signaler(m.text()));
    page.on('pageerror', (e) => signaler(e.stack));
    for (const moment of ['jour', 'nuit']) {
      for (const vue of options.vues?.split(',') ?? vues) {
        await page.goto('about:blank');
        await page.goto(`${serveur.resolvedUrls.local[0]}${fichier}?tout&${moment}${vue ? `#${vue}` : ''}`);
        await page.waitForSelector('body[data-pret]', { timeout: 120000 });
        const trop = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        if (trop > 0) signaler(`${vue} déborde de ${trop} px en largeur (${moment}).`);
        const nom = [fichier.replace('.html', ''), vue, moment].filter(Boolean).join('-');
        // Une image ne peut pas dépasser 16 384 pixels de haut : une page plus longue est photographiée en plusieurs morceaux.
        const { width, height, densite } = await page.evaluate(() => ({ width: innerWidth, height: document.documentElement.scrollHeight, densite: devicePixelRatio }));
        const pas = Math.floor(16000 / densite);
        const morceaux = Math.ceil(height / pas);
        for (let i = 0; i < morceaux; i++) {
          await page.screenshot({
            path: join(sortie, `${nom}${morceaux > 1 ? `-${i + 1}` : ''}.jpg`), type: 'jpeg', quality: 86, fullPage: true,
            clip: { x: 0, y: i * pas, width, height: Math.min(pas, height - i * pas) },
          });
        }
      }
    }
    console.log(`Captures dans ${sortie}${erreurs ? ` (${erreurs} erreur(s))` : ''}`);
  } finally {
    await navigateur.close();
    await serveur.close();
  }
  process.exit(erreurs ? 1 : 0);
}
