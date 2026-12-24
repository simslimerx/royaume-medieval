import { EAUX, ESSENCES, ROCHES, SOLS, type Eau, type Essence, type Roche, type Sol } from '../carte/contrat';
import { TERRAINS } from '../donnees/ressources';
import { type Catalogue, type EntreeCatalogue, ajouterSection } from './index';

/** Les terrains de la carte : sols, eaux, forêts, montagnes. Comme la nature sauvage, rien ne s'y achète à la pièce : seule la page les montre. */
export type Paysage = { sorte: 'sol'; sol: Sol } | { sorte: 'eau'; eau: Eau } | { sorte: 'foret'; essence: Essence } | { sorte: 'montagne'; roche: Roche };

/** Un oubli (sorte ajoutée au contrat de la carte) est refusé par le compilateur. */
const SOL: Readonly<Record<Exclude<Sol, 'foret' | 'montagne' | 'eau'>, string>> = {
  plaine: 'De l’herbe à perte de vue, facile à bâtir et à cultiver.',
  coteau: 'Une pente douce et ensoleillée, semée de pierres et d’arbres isolés.',
  humide: 'Une terre gorgée d’eau, entre roseaux et saules.',
  rive: 'Le sable et l’argile qui bordent l’eau.',
};
const EAU: Readonly<Record<Exclude<Eau, 'aucune'>, readonly [nom: string, texte: string]>> = {
  riviere: ['Rivière', 'Elle descend des hauteurs. Un sol peint d’une rive à l’autre la franchit sur un pont.'],
  lac: ['Lac', 'Une eau calme au milieu des terres.'],
  ocean: ['Océan', 'La grande eau salée, au bord de la carte.'],
};
const FORET: Readonly<Record<Essence, readonly [nom: string, texte: string]>> = {
  feuillus: ['Forêt de feuillus', 'Chênes et hêtres. Elle roussit en automne et se dénude en hiver.'],
  coniferes: ['Forêt de conifères', 'Sapins et pins, verts toute l’année.'],
  bouleaux: ['Bois de bouleaux', 'Un bois clair aux feuilles légères.'],
  mixte: ['Forêt mêlée', 'Feuillus et conifères côte à côte.'],
  vieille_foret: ['Vieille forêt', 'De très grands arbres et un sous-bois épais.'],
};
const MONTAGNE: Readonly<Record<Roche, readonly [nom: string, texte: string]>> = {
  granit: ['Montagne de granit', 'Une roche grise, dure et massive.'],
  calcaire: ['Montagne de calcaire', 'Une roche claire, presque blanche.'],
  ardoise: ['Montagne d’ardoise', 'Une roche sombre, en feuillets.'],
  gres_rouge: ['Montagne de grès rouge', 'Une roche chaude, couleur de brique.'],
};

const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const paysages = new Map<string, { paysage: Paysage; texte: string }>();
function entree(id: string, nom: string, texte: string, paysage: Paysage): EntreeCatalogue {
  const cle = `terrain-${paysage.sorte}-${id}`;
  paysages.set(cle, { paysage, texte });
  return { cle, ancre: cle.replace(/_/g, '-'), id, source: 'terrain', nom, modeles: [nom], eclaireLaNuit: false, contreMur: false };
}
const GROUPES = [
  { titre: 'Sols', entrees: SOLS.flatMap((s) => (s === 'foret' || s === 'montagne' || s === 'eau' ? [] : [entree(s, majuscule(TERRAINS[s]), SOL[s], { sorte: 'sol', sol: s })])) },
  { titre: 'Eaux', entrees: EAUX.flatMap((x) => (x === 'aucune' ? [] : [entree(x, ...EAU[x], { sorte: 'eau', eau: x })])) },
  { titre: 'Forêts', entrees: ESSENCES.map((x) => entree(x, ...FORET[x], { sorte: 'foret', essence: x })) },
  { titre: 'Montagnes', entrees: ROCHES.map((x) => entree(x, ...MONTAGNE[x], { sorte: 'montagne', roche: x })) },
];

export const paysageDe = (e: EntreeCatalogue): Paysage | undefined => paysages.get(e.cle)?.paysage;
export const texteTerrain = (e: EntreeCatalogue): string | undefined => paysages.get(e.cle)?.texte;
/** Le terrain d'où viennent des ressources ; rien pour l'eau, que les données ne citent pas. */
export function terrainDe(e: EntreeCatalogue): keyof typeof TERRAINS | undefined {
  const p = paysageDe(e);
  return !p || p.sorte === 'eau' ? undefined : p.sorte === 'sol' ? (p.sol as keyof typeof TERRAINS) : p.sorte;
}

export const ajouterTerrains = (c: Catalogue): Catalogue =>
  ajouterSection(c, { id: 'terrains', titre: 'Terrains', phrase: 'De quoi la carte est faite, de la plaine à la montagne.', groupes: GROUPES.map((g) => ({ ...g })) });
