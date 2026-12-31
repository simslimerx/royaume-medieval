/** Sert maquettes-toucher/page, et ouvre un vrai navigateur dessus. Pour l'inventaire et la vérification. */
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
export async function ouvrir() {
  const serveur = createServer((q, r) => { try { const f = q.url.split(/[?#]/)[0]; const b = readFileSync(new URL(`../page${f === '/' ? '/index.html' : f}`, import.meta.url)); r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'max-age=60' }); r.end(b); } catch { r.writeHead(404); r.end(); } });
  await new Promise((f) => serveur.listen(0, f));
  const navigateur = await chromium.launch();
  return { adresse: `http://localhost:${serveur.address().port}/`, navigateur, fermer: async () => { await navigateur.close(); serveur.close(); } };
}
