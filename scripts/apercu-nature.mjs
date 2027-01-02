/**
 * Planches de contrôle de la nature sauvage.
 *   node scripts/apercu-nature.mjs <dossier> <planche>[:climat[:heure[:echelle]]] ...
 *   exemple : node scripts/apercu-nature.mjs /tmp/nature rochers lieux:hiver lieux:ete:23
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
const serveur = await createServer({ logLevel: 'error', server: { port: 5900 + (process.pid % 90), hmr: false, watch: null } });
await serveur.listen();
const navigateur = await chromium.launch();
let erreurs = 0;
try {
  const page = await navigateur.newPage();
  page.on('pageerror', (e) => (erreurs++, console.log(e.stack)));
  await page.goto(`${serveur.resolvedUrls.local[0]}src/rendu/nature/apercu.ts`);
  await page.setContent('<style>body{margin:0}canvas{display:block}</style><canvas></canvas>');
  for (const d of demandes) {
    const [nom, climat = 'ete', heure = '15', echelle = '46'] = d.split(':');
    try {
      const ms = await page.evaluate(async ([nom, climat, heure, echelle]) => {
        const { peindre } = await import('/src/rendu/nature/apercu.ts');
        const t = performance.now();
        peindre(document.querySelector('canvas'), nom, { climat, heure: +heure, echelle: +echelle });
        return performance.now() - t;
      }, [nom, climat, heure, echelle]);
      const fichier = join(sortie, `${nom}-${climat}-${heure}h.jpg`);
      await page.locator('canvas').screenshot({ path: fichier, type: 'jpeg', quality: 90 });
      console.log(fichier, `${Math.round(ms)} ms`);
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
