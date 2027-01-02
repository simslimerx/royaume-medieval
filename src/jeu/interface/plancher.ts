import { SOLS } from '../../donnees/materiaux';
import { devisMaison } from '../../economie';
import { type PlanTout, changerSol, contoursMonde, mettreEnMurs, peindreSol } from '../../modele';
import { PIECES } from '../../simulation/donnees/caravane';
import { boite } from '../../rendu/formes';
import type { EtatJeu } from '../contrat';
import { compterPieces } from './caravane';
import { besoinsActifs, faisable } from './lectures';

/**
 * Le plancher d'une maison plus grande que celui de la caravane. Au-delà du lot, les planches se scient une à une : sauf demande du joueur,
 * le reste est donc en terre battue, qui se fait tout de suite. Sans DOM.
 */

type Maison = EtatJeu['maisons'][number];
/** Le sol que l'on peut toujours avoir : il ne demande que du travail. */
export const SOL_SIMPLE = 'terre_battue';
/** Côté d'une case de sol peint (m). */
const CASE = 0.5;
const MINI = 0.05;
/** « reste » : le plancher de la caravane, puis de la terre battue. « tout » : rien que de la terre battue. */
export type ChoixSol = 'reste' | 'tout';

const surfaces = (m: Maison): { materiau: string; quantite: number }[] => {
  try {
    return devisMaison(m).postes.filter((p) => p.poste === 'sol' && p.quantite > MINI).map(({ materiau, quantite }) => ({ materiau, quantite }));
  } catch {
    return [];
  }
};
const enBois = (m: Maison): number => surfaces(m).filter((p) => PIECES.plancher.materiaux.includes(p.materiau)).reduce((n, p) => n + p.quantite, 0);
/** Ce que la caravane peut donner de plancher à cette maison (m²). */
function plancherLa(etat: EtatJeu, m: Maison): number {
  const c = compterPieces(etat, m, m.id).find((x) => x.id === 'plancher');
  return c ? c.la : 0;
}
const impossible = (etat: EtatJeu, sol: string): boolean => sol !== SOL_SIMPLE && !faisable(etat, { genre: 'sol', type: sol }).possible;

export interface ProblemeSol {
  /** La phrase à dire. */
  phrase: string;
  /** Faux : c'est déjà réglé, on dit seulement ce qui a été choisi. */
  bloque: boolean;
  /** Ce qu'on peut faire d'un toucher. */
  choix: readonly ChoixSol[];
}
const metres = (n: number): string => `${Math.floor(n + MINI)}\u00a0m²`;
/** Ce qu'il y a à dire du sol de cette maison ; null si tout va de soi. */
export function problemeSol(etat: EtatJeu, m: Maison): ProblemeSol | null {
  if (!besoinsActifs(etat)) return null;
  const la = plancherLa(etat, m);
  const postes = surfaces(m);
  const bois = enBois(m);
  const enPlancher = (sol: string): boolean => PIECES.plancher.materiaux.includes(sol);
  const jamais = postes.find((p) => !enPlancher(p.materiau) && impossible(etat, p.materiau));
  if (jamais) return { bloque: true, choix: ['tout'], phrase: `Personne ne sait encore faire ce sol ici (${(SOLS[jamais.materiau]?.nom ?? 'ce sol').toLowerCase()}) : change-le, ou le chantier s’arrêtera aux sols.` };
  const jamaisDeBois = impossible(etat, PIECES.plancher.materiaux[0]!);
  // Un plancher sans caravane est un choix du joueur : le devis dit déjà ses planches.
  if (bois > la + MINI && (la >= 1 || jamaisDeBois)) {
    return { bloque: jamaisDeBois, choix: la >= 1 ? ['reste', 'tout'] : ['tout'], phrase: la >= 1 ? `Plancher : ${metres(la)} dans ta caravane, sur ${metres(bois)}. ${jamaisDeBois ? 'Personne ne sait faire le reste : change le sol.' : 'Le reste est à scier.'}` : 'Personne ne sait encore faire ce plancher : change le sol.' };
  }
  const mele = postes.some((p) => p.materiau === SOL_SIMPLE);
  return bois > MINI && la > MINI && mele && m.pieces.some((p) => enPlancher(p.sol) && (m.dalles ?? []).length) ? { bloque: false, choix: ['tout'], phrase: `Sol : ${metres(bois)} de plancher de ta caravane, le reste en terre battue.` } : null;
}

/** La même maison, avec un sol que l'on peut avoir. Elle-même s'il n'y a rien à changer. */
export function changerPlancher(etat: EtatJeu, m: Maison, choix: ChoixSol): Maison {
  const la = choix === 'reste' ? plancherLa(etat, m) : 0;
  // Seule sur un terrain nu : ni voisine, ni limite de propriété n'entrent en compte.
  const { carte: _carte, dallages: _dallages, enceintes: _enceintes, ...reste } = etat;
  let seule: EtatJeu = mettreEnMurs({ ...reste, maisons: [m], traces: [], meubles: [], exterieurs: [] });
  // Un plan en deux morceaux garde son sol.
  if (seule.maisons.length !== 1) return m;
  const lire = (): Maison => seule.maisons[0]!;
  const mauvais = (sol: string): boolean => sol !== SOL_SIMPLE && (la < 1 || !PIECES.plancher.materiaux.includes(sol)) && (choix === 'tout' || PIECES.plancher.materiaux.includes(sol) || impossible(etat, sol));
  for (const p of lire().pieces) {
    if (!mauvais(p.sol)) continue;
    const r = changerSol(seule, lire().id, p.id, SOL_SIMPLE);
    if (r.ok) seule = r.etat;
  }
  if (choix === 'tout' || la < 1 || enBois(lire()) <= la + MINI) return lire();
  // De la terre battue par rangées entières, depuis un bout de la maison, jusqu'à ce que le plancher du lot suffise.
  const b = boite(contoursMonde(lire()).flat());
  const enLong = b.x1 - b.x0 >= b.y1 - b.y0;
  const [x0, x1, y0, y1] = [b.x0, b.x1, b.y0, b.y1].map((v) => Math.floor(v / CASE)) as [number, number, number, number];
  const salles = lire().pieces.filter((p) => PIECES.plancher.materiaux.includes(p.sol)).map((p) => p.id.split('~')[0]!);
  const rangees = Array.from({ length: (enLong ? x1 - x0 : y1 - y0) + 1 }, (_, i) => Array.from({ length: (enLong ? y1 - y0 : x1 - x0) + 1 }, (__, j) => (enLong ? { x: x1 - i, y: y0 + j } : { x: x0 + j, y: y1 - i })));
  const peinte = (n: number): EtatJeu => {
    const r = peindreSol(seule, rangees.slice(0, n).flat().flatMap((c) => salles.map((lieu) => ({ ...c, lieu }))), SOL_SIMPLE);
    return r.ok ? r.etat : seule;
  };
  let [peu, assez] = [0, rangees.length];
  while (assez - peu > 1) {
    const n = (peu + assez) >> 1;
    if (enBois(peinte(n).maisons[0]!) <= la + MINI) assez = n;
    else peu = n;
  }
  return peinte(assez).maisons[0]!;
}
/** Remplace cette maison par la même, avec un sol que l'on peut avoir. */
export function avecPlancher(etat: EtatJeu, maisonId: string, choix: ChoixSol = 'reste'): EtatJeu {
  const m = etat.maisons.find((x) => x.id === maisonId);
  if (!m) return etat;
  const neuve = changerPlancher(etat, m, choix);
  return neuve === m ? etat : { ...etat, maisons: etat.maisons.map((x) => (x === m ? neuve : x)) };
}

const vus = new WeakMap<Maison, { cle: string; maison: Maison }>();
/**
 * Une maison qu'on vient de tracer : si son sol ne peut pas se faire, elle reçoit celui qui le peut. `parDefaut` : le joueur n'a choisi aucun
 * sol, le plancher s'arrête donc où s'arrête la caravane. Gardée d'une image à l'autre.
 */
export function solPossible(etat: EtatJeu, m: Maison, parDefaut = false): Maison {
  if (!besoinsActifs(etat)) return m;
  const cle = `${plancherLa(etat, m)}/${parDefaut}`;
  const deja = vus.get(m);
  if (deja?.cle === cle) return deja.maison;
  let maison = m;
  try {
    const p = problemeSol(etat, m);
    if (p?.bloque || (parDefaut && p?.choix.includes('reste'))) maison = changerPlancher(etat, m, 'reste');
  } catch {
    // Un plan bizarre garde son sol : le devis dira ce qui manque.
  }
  vus.set(m, { cle, maison });
  return maison;
}
/** Un plan tout fait, avant d'être posé : posé seul au milieu du terrain, puis relu. */
export function planPossible(etat: EtatJeu, plan: PlanTout['maison'], parDefaut = false): PlanTout['maison'] {
  const { largeur, hauteur } = etat.terrain;
  const b = boite(plan.pieces.flatMap((p) => [...p.contour]));
  if (!plan.pieces.length) return plan;
  const m: Maison = { ...plan, id: 'devis', graine: 0, x: Math.round(largeur / 2 - b.x0), y: Math.round(hauteur / 2 - b.y0), angle: 0 };
  const n = solPossible(etat, m, parDefaut);
  if (n === m) return plan;
  const { id: _id, graine: _graine, x: _x, y: _y, angle: _angle, ...reste } = n;
  return reste;
}
