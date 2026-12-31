/** Assemble la page en un seul fichier : node maquettes-arbres/assembler.mjs <sortie.html> */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const ici = dirname(fileURLToPath(import.meta.url));
const { output } = await build({ configFile: false, root: ici, logLevel: 'warn', base: './', build: { write: false, modulePreload: false, cssCodeSplit: false, assetsInlineLimit: () => true, rolldownOptions: { input: join(ici, 'index.html'), output: { codeSplitting: false } } } });
const lus = new Map(output.map((f) => [f.fileName, String(f.type === 'chunk' ? f.code : f.source)]));
let script = '';
const html = lus.get('index.html')
  .replace(/<script\b[^>]*\bsrc="\.\/([^"]+)"[^>]*><\/script>/g, (_, n) => { script = `<script type="module">${lus.get(n).replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--')}</script>`; return ''; })
  .replace(/<link\b[^>]*\bhref="\.\/([^"]+)"[^>]*>/g, (_, n) => `<style>${lus.get(n)}</style>`);
writeFileSync(process.argv[2], html.replace('</body>', () => `${script}</body>`));
console.log(process.argv[2], `${Math.round(html.length / 1024 + script.length / 1024)} ko`);
