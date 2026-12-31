/**
 * Refait la carte des fabrications : node outils-carte/generer.mjs   ->   outils-carte/carte-fabrications.html
 * Un argument change la version « en ligne » avec laquelle on compare (d'ordinaire origin/claude/admiring-turing-w5sqaq).
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { creerCalcul, indexer } from './calcul.js';
import { decouvrir } from './decouvertes.mjs';
import { extraire } from './extraire.mjs';
import { peindre } from './images.mjs';
import { mettreEnPage } from './mise-en-page.mjs';

const ici = dirname(fileURLToPath(import.meta.url)); const racine = resolve(ici, '..');
// `--garder-images` : reprend la planche de la page déjà faite, pour essayer un changement de présentation en quelques secondes.
const options = process.argv.slice(2).filter((a) => a.startsWith('--')); const enLigne = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'origin/claude/admiring-turing-w5sqaq';
const git = (...a) => execFileSync('git', a, { cwd: racine, maxBuffer: 1 << 30 });

const jeu = await extraire(racine);
// La version en ligne, dans un dossier à part : ce qui n'y est pas encore est « chapitre 6 ».
const autre = mkdtempSync(join(tmpdir(), 'carte-')); let ligne;
try { execFileSync('tar', ['x', '-C', autre], { input: git('archive', enLigne, 'src', 'package.json') }); symlinkSync(join(racine, 'node_modules'), join(autre, 'node_modules')); ligne = await extraire(autre); } finally { rmSync(autre, { recursive: true, force: true }); }
for (const [quoi, la] of [[jeu.choses, ligne.choses], [jeu.recettes, ligne.recettes], [jeu.ateliers, ligne.ateliers]]) for (const [id, x] of Object.entries(quoi)) if (!la[id]) x.ch6 = true;
for (const r of Object.values(jeu.recettes)) {
  if (!r.lignes) continue;
  // Un plat fait autrement tant qu'une de ses matières n'est pas en ligne (le festin, sans vin, prend de la bière).
  if (!r.ch6 && r.mat.some(([m]) => jeu.choses[m].ch6)) { const m = {}; for (const l of r.lignes) { const [x, q] = l.find(([k]) => !jeu.choses[k].ch6); m[x] = (m[x] ?? 0) + q; } r.mat0 = Object.entries(m); }
  delete r.lignes;
}
const recettesChangees = Object.keys(ligne.recettes).filter((k) => jeu.recettes[k] && JSON.stringify([ligne.recettes[k].mat, ligne.recettes[k].qp, ligne.recettes[k].chaleur]) !== JSON.stringify([jeu.recettes[k].mat, jeu.recettes[k].qp, jeu.recettes[k].chaleur]));

// Les composants à l'étude : rien n'est décidé, donc aucune quantité.
const bijoux = Object.keys(jeu.choses).filter((id) => jeu.choses[id].fam?.[0] === 'bijoux');
const utilise = (id, m) => Object.values(jeu.recettes).some((r) => r.p === id && r.mat.some(([x]) => x === m));
const beaux = Object.keys(jeu.choses).filter((id) => jeu.choses[id].meuble && jeu.choses[id].richesse >= 5 && utilise(id, 'r:planches'));
const GEMMES = ['r:lapis_lazuli', 'r:emeraude', 'r:diamant'];
const idees = [
  { id: 'i:monture', nom: 'Monture', img: ['ressource', 'bijoux_anneau_or'], de: ['r:cuivre', 'r:argent', 'r:or'], vers: bijoux, dit: 'Le métal d’un bijou, mis en forme avant de sertir.' },
  { id: 'i:gemme', nom: 'Pierre taillée à sertir', img: ['ressource', 'emeraude'], de: GEMMES, vers: bijoux.filter((b) => GEMMES.some((x) => utilise(b, x))), dit: 'La pierre fine, taillée pour entrer dans la monture.' },
  { id: 'i:panneau', nom: 'Panneau', img: ['ressource', 'planches'], de: ['r:planches'], vers: beaux, dit: 'Des planches assemblées, pour les beaux meubles.' },
  { id: 'i:pied', nom: 'Pied tourné', img: ['meuble', 'tabouret'], de: ['r:planches'], vers: beaux, dit: 'Un pied passé au tour, pour les beaux meubles.' },
  { id: 'i:ferrure', nom: 'Ferrure', img: ['ressource', 'clous'], de: ['r:fer'], vers: beaux, dit: 'Charnières, poignées et coins, pour les beaux meubles.' },
  { id: 'i:scierie', nom: 'Scierie', atelier: true, img: ['dehors', 'chevalet_sciage'], de: ['r:bois'], vers: ['r:planches'], dit: 'Un atelier pour les planches, au lieu de les scier à la main.' },
  { id: 'i:banc_taille', nom: 'Banc de taille', atelier: true, img: ['dehors', 'banc_polisseur'], de: ['r:pierre'], vers: ['r:pierre_taillee'], dit: 'Un atelier pour la pierre taillée, au lieu de la tailler à la carrière.' },
].map((i) => ({ ...i, versChose: i.vers }));
for (const i of idees) jeu.choses[i.id] = { nom: i.nom, genre: 'idee', atelier: i.atelier, niv: 1, libre: true, img: i.img, sert: i.dit, fam: [] };

const g = { ...jeu, idees, ...indexer(jeu.choses, jeu.recettes) };
// Une matière que l'on récolte garde son origine pour les totaux, même si une serre en donne aussi.
for (const id of Object.keys(g.faconsDe)) if (g.choses[id].genre === 'brut') delete g.faconsDe[id];
const calcul = creerCalcul(g);
const decouvertes = decouvrir(g, calcul);

// ───────────── Les familles : chacune a sa mise en page, plus petite et plus lisible ─────────────
const METAUX = ['fer', 'cuivre', 'etain', 'plomb', 'argent', 'or', 'bronze', 'acier', 'clous'].map((x) => `r:${x}`);
const famille = (f) => Object.keys(g.choses).filter((id) => g.choses[id].fam?.includes(f));
// Bêtes : ce que donnent l'élevage et la chasse, et tout ce que les ateliers en tirent ; pas les meubles, qui en prennent un peu tous.
const betes = new Set(Object.keys(g.choses).filter((id) => ['elever', 'chasser'].includes(g.choses[id].groupe) || ['r:fourrage'].includes(id)));
for (const id of betes) for (const f of g.usagesDe[id] ?? []) if (g.recettes[f].at) betes.add(g.recettes[f].p);
for (const id of ['e:poulailler', 'e:mangeoire', 'm:ratelier_foin']) betes.add(id);
const FAMILLES = [
  ['tout', 'Tout', Object.keys(g.choses)], ['nourriture', 'Nourriture', famille('nourriture')], ['habits', 'Habits', famille('habits')], ['bijoux', 'Bijoux', [...famille('bijoux'), 'i:monture', 'i:gemme']],
  ['meubles', 'Meubles', [...famille('meubles'), 'r:tapis', 'r:bougies', 'r:livres', 'i:panneau', 'i:pied', 'i:ferrure']], ['metal', 'Métal', [...METAUX, ...famille('metal'), 'i:ferrure']], ['batir', 'Bâtir', [...famille('batir'), 'i:scierie', 'i:banc_taille']], ['betes', 'Bêtes', [...betes]], ['outils', 'Outils', famille('outils')], ['dehors', 'Dehors', famille('dehors')],
];
const pages = FAMILLES.map(([id, nom, membres]) => {
  const choses = new Set(membres); const recettes = new Set();
  for (const x of choses) { for (const f of g.faconsDe[x] ?? []) { recettes.add(f); const r = g.recettes[f]; for (const m of [...r.mat.map(([k]) => k), ...(r.mat0 ?? []).map(([k]) => k), ...(r.ou ?? []), ...(r.chaleur ? ['r:charbon_bois', 'r:charbon'] : [])]) choses.add(m); } for (const i of idees) if (i.id === x) i.de.forEach((d) => choses.add(d)); }
  // Ce qui bâtit les ateliers de cette page y vient aussi, avec sa propre chaîne.
  const bati = new Set([...recettes].filter((f) => g.recettes[f].at).flatMap((f) => { const a = g.ateliers[g.recettes[f].at]; return [a.objet, ...(a.avec ?? [])].filter(Boolean).flatMap((o) => (g.faconsDe[o] ?? []).slice(0, 1)).flatMap((x) => g.recettes[x].mat.map(([m]) => m)); }));
  for (const x of bati) { choses.add(x); for (const f of g.faconsDe[x] ?? []) { recettes.add(f); const r = g.recettes[f]; for (const m of [...r.mat.map(([k]) => k), ...(r.chaleur ? ['r:charbon_bois', 'r:charbon'] : [])]) bati.add(m); } }
  return { id, nom, membres: id === 'tout' ? null : membres.filter((m) => g.choses[m]), ...mettreEnPage(g, { choses, recettes }) };
});

const cles = [...new Set([...Object.values(g.choses), ...Object.values(g.ateliers)].map((c) => JSON.stringify(c.img)))];
const sortieFichier = join(ici, 'carte-fabrications.html'); const empreinte = createHash('sha1').update(cles.join()).digest('hex').slice(0, 12);
const ancienne = options.includes('--garder-images') && existsSync(sortieFichier) ? readFileSync(sortieFichier, 'utf8') : '';
const gardee = ancienne.includes(`"empreinte":"${empreinte}"`) && ancienne.match(/data:image\/webp;base64,[A-Za-z0-9+/=]+/)?.[0];
const col = Math.ceil(Math.sqrt(cles.length));
const planche = gardee ? { col, cote: 100, l: col * 100, h: Math.ceil(cles.length / col) * 100, ratees: [], donnees: gardee } : await peindre(racine, cles);
if (planche.ratees.length) { console.error('Images ratées :', planche.ratees); process.exitCode = 1; }
for (const c of [...Object.values(g.choses), ...Object.values(g.ateliers)]) c.img = cles.indexOf(JSON.stringify(c.img));

const n = (f) => Object.values(g.choses).filter(f).length;
const fini = (id) => g.choses[id].genre === 'fini' || (g.choses[id].genre === 'fait' && !g.usagesDe[id]?.length);
const comptes = { ressources: Object.keys(g.choses).filter((id) => id.startsWith('r:') && id !== 'r:herbes').length, brutes: n((c) => c.genre === 'brut'), ateliers: Object.values(g.ateliers).filter((a) => !a.main && !a.feuDeCuisine).length, mains: Object.values(g.ateliers).filter((a) => a.main).length, feux: Object.values(g.ateliers).filter((a) => a.feuDeCuisine).length, recettesAteliers: Object.values(g.recettes).filter((r) => r.at).length, recettes: Object.keys(g.recettes).length, finis: Object.keys(g.choses).filter((id) => fini(id) && !id.startsWith('ent:')).length, meubles: n((c) => c.meuble), habits: n((c) => c.fam?.[0] === 'habits'), bijoux: bijoux.length };
const { choses, recettes, ateliers } = g;
const donnees = { choses, recettes, ateliers, idees: idees.map(({ id, de, vers }) => ({ id, de, vers })), pages, decouvertes, comptes, planche: { col: planche.col, cote: planche.cote, l: planche.l, h: planche.h, empreinte }, version: git('rev-parse', '--short', 'HEAD').toString().trim() };
const arrondi = (_, v) => (typeof v === 'number' && !Number.isInteger(v) ? Number(v.toFixed(6)) : v);
const sortie = readFileSync(join(ici, 'page.html'), 'utf8')
  .replace('/*CALCUL*/', () => readFileSync(join(ici, 'calcul.js'), 'utf8').replace(/^export /gm, ''))
  .replace('/*APPLI*/', () => readFileSync(join(ici, 'page.js'), 'utf8'))
  .replace('"DONNEES"', () => JSON.stringify(donnees, arrondi).replace(/</g, '\\u003c'))
  .replace('PLANCHE', () => planche.donnees);
writeFileSync(sortieFichier, sortie);
console.log(`carte-fabrications.html : ${Math.round(Buffer.byteLength(sortie) / 1024)} ko, dont images ${Math.round(planche.donnees.length / 1024)} ko (${cles.length})`);
console.log(JSON.stringify(comptes)); console.log('Recettes changées depuis la version en ligne :', recettesChangees.join(', ') || 'aucune');
for (const d of decouvertes) console.log(`- ${d.titre} : ${d.texte}`);
