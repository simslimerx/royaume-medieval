/** Planches des traces dans la neige : node scripts/apercu-traces.mjs <dossier> [planche] ... (voir tests/nature/planche-traces.ts) */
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
const [dossier = 'traces', ...choix] = process.argv.slice(2);
const sortie = resolve(dossier);
mkdirSync(sortie, { recursive: true });
const serveur = await createServer({ logLevel: 'error', server: { port: 6900 + (process.pid % 700), hmr: false, watch: null } });
await serveur.listen();
const navigateur = await chromium.launch();
let erreurs = 0;
try {
  const page = await navigateur.newPage();
  page.on('pageerror', (e) => (erreurs++, console.log(e.stack)));
  const module = `${serveur.resolvedUrls.local[0]}tests/nature/planche-traces.ts`;
  await page.goto(module);
  await page.setContent('<title>traces</title>');
  const noms = await page.evaluate(async (u) => (await import(u)).NOMS, module);
  for (const nom of choix.length ? choix : noms) {
    const { url, note } = await page.evaluate(async ([u, n]) => (await import(u)).peindre(n), [module, nom]);
    writeFileSync(join(sortie, `${nom}.png`), Buffer.from(url.split(',')[1], 'base64'));
    console.log(join(sortie, `${nom}.png`), note);
  }
} finally {
  await navigateur.close();
  await serveur.close();
}
process.exit(erreurs ? 1 : 0);
