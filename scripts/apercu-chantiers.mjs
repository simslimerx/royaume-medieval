/**
 * Planches de contrôle des chantiers, des champs et du campement.
 *   node scripts/apercu-chantiers.mjs <dossier> [planche[:pixelsParMetre]] ...
 *   exemple : node scripts/apercu-chantiers.mjs /tmp/chantiers maison-etapes champs:60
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
const [dossier, ...demandes] = process.argv.slice(2);
const sortie = resolve(dossier);
mkdirSync(sortie, { recursive: true });
const serveur = await createServer({ logLevel: 'error', server: { port: 6000 + (process.pid % 900), hmr: false, watch: null } });
await serveur.listen();
const navigateur = await chromium.launch();
let erreurs = 0;
try {
  const page = await navigateur.newPage();
  page.on('pageerror', (e) => (erreurs++, console.log(e.stack)));
  await page.goto(`${serveur.resolvedUrls.local[0]}src/rendu/chantiers/apercu.ts`);
  await page.setContent('<style>body{margin:0}canvas{display:block}</style><canvas></canvas>');
  for (const d of demandes) {
    const [nom, echelle] = d.split(':');
    try {
      const temps = await page.evaluate(async ([nom, echelle]) => {
        const { peindre } = await import('/src/rendu/chantiers/apercu.ts');
        return peindre(document.querySelector('canvas'), nom, echelle ? { echelle: +echelle } : {});
      }, [nom, echelle]);
      const fichier = join(sortie, `${nom}.png`);
      await page.locator('canvas').screenshot({ path: fichier });
      console.log(fichier, temps.map((t) => t.ms).join(' '), 'ms');
    } catch (e) {
      erreurs++;
      console.log(d, String(e));
    }
  }
} finally {
  await navigateur.close();
  await serveur.close();
}
process.exit(erreurs ? 1 : 0);
