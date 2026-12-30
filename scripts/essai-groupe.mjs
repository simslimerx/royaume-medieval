/**
 * Joue plusieurs essais l'un après l'autre sur la même machine, chacun dans son propre programme.
 *   node scripts/essai-groupe.mjs vues troupeaux,cultures      une seule construction, puis chaque vue de scripts/essai-jeu.mjs
 *   node scripts/essai-groupe.mjs bancs interieur,chapitre3    les bancs de src/jeu/banc
 * Une faute n'arrête pas les suivants : tout est joué, puis le groupe échoue en nommant les fautifs. Aucun essai n'est relancé.
 * Restent dans captures-essai les captures des seules vues ratées.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';

/** Un essai figé ne doit pas priver les suivants de leur tour ; le plus long prend onze minutes. */
const DELAI = 20 * 60000;
const [genre, liste = ''] = process.argv.slice(2);
const noms = liste.split(',').filter(Boolean);
if (!['vues', 'bancs'].includes(genre) || !noms.length) {
  console.error('Usage : node scripts/essai-groupe.mjs vues|bancs nom,nom,…');
  process.exit(2);
}

const page = genre === 'vues' ? mkdtempSync(join(tmpdir(), 'essai-groupe-')) : null;
if (page) await build({ logLevel: 'error', build: { outDir: page, emptyOutDir: true } });
const commande = (nom) => (page ? ['scripts/essai-jeu.mjs', `--vue=${nom}`, `--sortie=captures-essai/${nom}`, `--page=${page}`] : [`src/jeu/banc/essai-${nom}.mjs`]);

/** Rend null si l'essai est réussi, sinon la raison. */
const jouer = (nom) => new Promise((fini) => {
  // Un groupe de programmes à lui : à l'arrêt forcé, son navigateur part avec lui.
  const essai = spawn(process.execPath, commande(nom), { stdio: 'inherit', detached: true });
  let fige = false;
  const garde = setTimeout(() => {
    fige = true;
    process.kill(-essai.pid, 'SIGKILL');
  }, DELAI);
  const finir = (raison) => {
    clearTimeout(garde);
    fini(raison);
  };
  essai.on('error', (e) => finir(e.message));
  essai.on('exit', (code, signal) => finir(fige ? `figé, arrêté après ${DELAI / 60000} minutes` : code === 0 ? null : signal ? `arrêté par ${signal}` : `code ${code}`));
});

const bilan = [];
for (const nom of noms) {
  console.log(`\n===== ${nom} =====`);
  const debut = Date.now();
  const raison = await jouer(nom);
  bilan.push({ nom, raison, duree: Math.round((Date.now() - debut) / 1000) });
  if (page && !raison) rmSync(join('captures-essai', nom), { recursive: true, force: true });
}
if (page) rmSync(page, { recursive: true, force: true });

console.log('\n===== Bilan =====');
for (const { nom, raison, duree } of bilan) console.log(`${raison ? 'RATÉ  ' : 'réussi'} ${nom} (${duree} s)${raison ? ` : ${raison}` : ''}`);
const rates = bilan.filter((b) => b.raison);
// Sur GitHub, ces lignes s'affichent aussi en tête du passage.
for (const { nom, raison } of rates) console.log(`::error title=Essai raté::${genre} ${nom} : ${raison}`);
console.log(rates.length ? `${rates.length} raté(s) sur ${noms.length} : ${rates.map((b) => b.nom).join(', ')}` : `Les ${noms.length} essais du groupe sont réussis.`);
process.exit(rates.length ? 1 : 0);
