// La proposition, essayée sur une COPIE du jeu : jamais sur le dépôt. `node patch.mjs <copie>`.
import { readFileSync, writeFileSync } from 'node:fs';
const ici = process.argv[2];
const changer = (f, ...paires) => { let s = readFileSync(`${ici}/${f}`, 'utf8'); for (const [a, b] of paires) { if (s.split(a).length !== 2) throw new Error(`${f} : « ${a.slice(0, 60)} » trouvé ${s.split(a).length - 1} fois`); s = s.replace(a, () => b); } writeFileSync(`${ici}/${f}`, s); };
writeFileSync(`${ici}/src/lourds.ts`, `
/** Maçonnés ou scellés : on les démonte, on ne les déplace pas. */
export const SUR_PLACE: ReadonlySet<string> = new Set(['atre_pierre', 'foyer', 'four_pain', 'four_double', 'fourneau_brique', 'cuisiniere_pierre', 'cheminee_tournebroche', 'grande_cheminee', 'cuisine_marbre', 'cheminee_calcaire',
  'bain_pierre', 'bassin_marbre', 'pierre_eau', 'evier_gres', 'comptoir_marbre', 'office_royal', 'plan_carrele', 'rangee_pierre', 'rangee_marbre', 'casier_pierre', 'casier_marbre', 'cave_voutee', 'cuve_biere', 'table_marbre', 'bureau_marbre', 'coffre_fort_scelle', 'armoire_forte']);
export const DEHORS_SUR_PLACE: ReadonlySet<string> = new Set(['puits', 'puits_fortune', 'fontaine', 'statue', 'kiosque', 'horloge_publique', 'petite_serre', 'grande_serre', 'poulailler', 'fumoir', 'four_banal', 'four_potier', 'four_verrier', 'four_fondeur', 'bas_fourneau', 'pressoir', 'moulin_eau', 'moulin_vent', 'aire_couverte', 'grenier_pilotis']);
export const TROP_LOURD = 'Bâti sur place, trop lourd à porter : démonte-le, puis rebâtis-le ailleurs.';
export const SOL_PAYANT: boolean = true;
`);
changer('src/jeu/interface/outils/deplacer.ts',
  ["import type { Essai, GesteOutil } from './types';", "import type { Essai, GesteOutil } from './types';\nimport { DEHORS_SUR_PLACE, SUR_PLACE, TROP_LOURD } from '../../../lourds';\nimport { poserOuvertureAuPoint } from '../../../modele';"],
  ['      return c && { r: glisser(s, base, cible, plus(c, d)) };', `      const o = batiDe(base, cible.maisonId)?.ouvertures.find((x) => x.id === cible.ouvertureId);
      if (c && o && !peutDeplacerMaison(base, cible.maisonId).possible) {
        const p = plus(c, d);
        // Trop près, rien encore : l'ancienne reste là jusqu'à ce que la neuve soit bâtie.
        if (Math.hypot(d.x, d.y) < o.largeur + 0.2) return { r: { ok: true, etat: base, cible } };
        return { r: poserOuvertureAuPoint(base, o.type, p, 1.5, o.largeur, o.style) };
      }
      return c && { r: glisser(s, base, cible, plus(c, d)) };`],
  ['      if (!m) return null;\n', '      if (!m) return null;\n      if (SUR_PLACE.has(m.type)) return { r: { ok: false, raison: TROP_LOURD } };\n'],
  ['      if (!e) return null;\n', '      if (!e) return null;\n      if (DEHORS_SUR_PLACE.has(e.type)) return { r: { ok: false, raison: TROP_LOURD } };\n']);
changer('src/jeu/interface/actions.ts',
  ["/** Ce qui est choisi dans Construire ; null : rien. */", "import { DEHORS_SUR_PLACE, SUR_PLACE } from '../../lourds';\n/** Ce qui est choisi dans Construire ; null : rien. */"],
  ["          deplacer, ...(autres(sorteDuMeuble(m.type)", "          ...(SUR_PLACE.has(m.type) ? [] : [deplacer]), ...(autres(sorteDuMeuble(m.type)"],
  ["          enlever(() => supprimerMeuble(etat, m.id)),", "          SUR_PLACE.has(m.type) ? a('supprimer', 'Démonter', 'supprimer', () => k.demander({ titre: 'Le démonter ?', texte: MOITIE('le'), faire: () => { if (s.appliquer(supprimerMeuble(etat, m.id))) s.ouvrirConstruire(); } }), { danger: true }) : enlever(() => supprimerMeuble(etat, m.id)),"],
  ["          deplacer, ...(autres(sorteDehors(e.type)", "          ...(DEHORS_SUR_PLACE.has(e.type) ? [] : [deplacer]), ...(autres(sorteDehors(e.type)"],
  ["          enlever(() => supprimerExterieur(etat, e.id)),", "          DEHORS_SUR_PLACE.has(e.type) ? a('supprimer', 'Démolir', 'supprimer', () => k.demander({ titre: 'Le démolir ?', texte: MOITIE('le'), faire: () => { if (s.appliquer(supprimerExterieur(etat, e.id))) s.ouvrirConstruire(); } }), { danger: true }) : enlever(() => supprimerExterieur(etat, e.id)),"]);
// Un sol remplacé dans une maison bâtie est un travail : il se paie, et l'ancien rend la moitié.
changer('src/simulation/chantiers.ts',
  ["/** « murs/mur » : un mur de pierre remplace un mur de bois. */", "import { SOL_PAYANT } from '../lourds';\n/** « murs/mur » : un mur de pierre remplace un mur de bois. */"],
  ["if (cle.startsWith('sols/') && !m.sim.ouvrages) {", "if (cle.startsWith('sols/') && !m.sim.ouvrages && !SOL_PAYANT) {"]);
