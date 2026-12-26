/**
 * Peint les icônes de l'application avec le moteur de dessin du jeu : npm run icones -> public/icones/*.png
 * Les images sont versionnées : la mise en ligne n'a pas besoin de navigateur. À relancer si src/application/icone.ts change.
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

/** Une icône « maskable » peut être rognée jusqu'au disque central de 80 % : la maison tient dedans. */
const ICONES = [
  { nom: 'icone-192', cote: 192, metres: 6.2, cadre: true },
  { nom: 'icone-512', cote: 512, metres: 6.2, cadre: true },
  { nom: 'icone-masque-192', cote: 192, metres: 7.5, cadre: false },
  { nom: 'icone-masque-512', cote: 512, metres: 7.5, cadre: false },
  { nom: 'icone-apple-180', cote: 180, metres: 6.4, cadre: false },
  { nom: 'favicon-48', cote: 48, metres: 5.6, cadre: true },
];

const sortie = resolve(process.argv[2] ?? 'public/icones');
mkdirSync(sortie, { recursive: true });
const serveur = await createServer({ logLevel: 'error', server: { port: 5900 + (process.pid % 90), hmr: false, watch: null } });
await serveur.listen();
const navigateur = await chromium.launch();
try {
  const page = await navigateur.newPage();
  await page.goto(`${serveur.resolvedUrls.local[0]}index.html`);
  for (const { nom, ...options } of ICONES) {
    const donnees = await page.evaluate(async (o) => {
      const { peindreIcone } = await import('/src/application/icone.ts');
      return peindreIcone(o).toDataURL('image/png');
    }, options);
    const image = Buffer.from(donnees.split(',')[1], 'base64');
    writeFileSync(join(sortie, `${nom}.png`), image);
    console.log(`${nom}.png : ${Math.round(image.length / 1024)} ko`);
  }
} finally {
  await navigateur.close();
  await serveur.close();
}
