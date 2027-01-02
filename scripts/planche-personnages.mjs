/**
 * Planches de contrôle des personnages.
 *   node scripts/planche-personnages.mjs <dossier> [planche[:zoom]] ...     sans nom : toutes
 */
import { mkdirSync, writeFileSync } from 'node:fs';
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
const [dossier, ...demandes] = process.argv.slice(2);
if (!dossier) throw new Error('Dossier de sortie manquant');
const sortie = resolve(dossier);
mkdirSync(sortie, { recursive: true });
const serveur = await createServer({ logLevel: 'error', server: { port: 6000 + (process.pid % 900), hmr: false, watch: null } });
await serveur.listen();
const navigateur = await chromium.launch();
let erreurs = 0;
try {
  const page = await navigateur.newPage();
  page.on('pageerror', (e) => (erreurs++, console.log(e.stack)));
  await page.goto(`${serveur.resolvedUrls.local[0]}src/rendu/personnages/planche.ts`);
  await page.setContent('<canvas></canvas>');
  const module = '/src/rendu/personnages/planche.ts';
  const noms = demandes.length ? demandes : await page.evaluate(async (m) => Object.keys((await import(m)).PLANCHES), module);
  for (const d of noms) {
    const [nom, zoom = '1'] = d.split(':');
    const url = await page.evaluate(async ([m, nom, zoom]) => {
      const c = document.querySelector('canvas');
      await (await import(m)).peindre(c, nom, +zoom);
      return c.toDataURL('image/png');
    }, [module, nom, zoom]);
    const fichier = join(sortie, `${nom}.png`);
    writeFileSync(fichier, Buffer.from(url.split(',')[1], 'base64'));
    console.log(fichier);
  }
} finally {
  await navigateur.close();
  await serveur.close();
}
process.exit(erreurs ? 1 : 0);
