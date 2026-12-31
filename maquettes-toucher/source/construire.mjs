/**
 * Assemble la page : maquettes-toucher/page/index.html (la page) et jeu.html (un téléphone, chargé deux fois).
 *   node maquettes-toucher/source/preparer.mjs && node maquettes-toucher/source/construire.mjs
 */
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { constantes } from '../../scripts/constantes.mjs';

const ici = (x) => fileURLToPath(new URL(x, import.meta.url));
/** La version B montre deux petites cartes en Construire : le jeu les y cache. Sans effet à gauche, où `maquetteB` n'existe pas. */
const RETOUCHES = [['carteFamille.ts', '!!f.carte && session.visite && !session.tiroir', '!!f.carte && ((session.visite && !session.tiroir) || !!(session as any).maquetteB)'], ['carteFile.ts', 's.fileOuverte && s.visite && !s.tiroir', 's.fileOuverte && ((s.visite && !s.tiroir) || !!(s as any).maquetteB)']];
const faites = new Set();
const { output } = await build({
  configFile: false, logLevel: 'warn', base: './', root: ici('.'), define: constantes({ catalogue: '', style: '', jeu: '' }),
  plugins: [{ name: 'maquette-b', enforce: 'pre', transform(code, id) { for (const [f, a, b] of RETOUCHES) if (id.endsWith(`/interface/${f}`)) { if (!code.includes(a)) throw new Error(`${f} a changé`); faites.add(f); return code.replace(a, b); } } }],
  build: { write: false, modulePreload: false, cssCodeSplit: false, assetsInlineLimit: () => true, rolldownOptions: { input: ici('jeu.html'), output: { codeSplitting: false } } },
});
if (faites.size !== RETOUCHES.length) throw new Error('Une retouche n’a pas été faite.');
const fichiers = new Map(output.map((f) => [f.fileName, String(f.type === 'chunk' ? f.code : f.source)]));
const contenu = (x) => fichiers.get(x.replace(/^\.\//, ''));
const html = fichiers.get('jeu.html')
  .replace(/<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/g, (_, x) => `<script type="module">${contenu(x).replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--')}</script>`)
  .replace(/<link\b[^>]*\brel="stylesheet"[^>]*>/g, (l) => `<style>${contenu(/href="([^"]+)"/.exec(l)[1]).replace(/<\/(style)/gi, '<\\/$1')}</style>`);
mkdirSync(ici('../page'), { recursive: true });
writeFileSync(ici('../page/jeu.html'), html);
try { copyFileSync(ici('page.html'), ici('../page/index.html')); } catch { console.log('page.html manque encore'); }
console.log(`jeu.html : ${Math.round(Buffer.byteLength(html) / 1024)} ko`);
