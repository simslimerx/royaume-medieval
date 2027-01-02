/**
 * Planches de contrôle des dessins du chapitre 4 : node scripts/apercu-chapitre4.mjs <dossier> [noms séparés par des virgules]
 * Les scènes sont décrites dans tests/dessins/planches.ts.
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
const sortie = resolve(process.argv[2] ?? 'terrain');
const choix = process.argv[3]?.split(',') ?? null;
mkdirSync(sortie, { recursive: true });
const serveur = await createServer({ logLevel: 'error', server: { port: 6900 + (process.pid % 700), hmr: false, watch: null } });
await serveur.listen();
const navigateur = await chromium.launch();
let erreurs = 0;
try {
  const base = serveur.resolvedUrls.local[0];
  const page = await navigateur.newPage();
  page.on('console', (m) => console.log(m.text()));
  page.on('pageerror', (e) => {
    erreurs++;
    console.log(e.stack);
  });
  await page.route('**/vide.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>terrain</title>' }));
  await page.goto(`${base}vide.html`);
  const noms = await page.evaluate(async (u) => Object.keys((globalThis.planches = (await import(u)).PLANCHES)), `${base}tests/dessins/planches.ts`);
  for (const nom of noms.filter((n) => (choix ? choix.includes(n) : !['mesures', 'mesures_habits'].includes(n)))) {
    const url = await page.evaluate(async (n) => (await globalThis.planches[n]())?.toDataURL('image/png') ?? null, nom);
    if (url) writeFileSync(join(sortie, `${nom}.png`), Buffer.from(url.split(',')[1], 'base64'));
    console.log(nom);
  }
} finally {
  await navigateur.close();
  await serveur.close();
}
process.exit(erreurs ? 1 : 0);
