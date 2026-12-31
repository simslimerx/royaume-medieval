import type { Apparence } from './apparence';
import { M, type Teinte, teinte } from './pinceaux';
import type { Coiffe } from './roles';

/**
 * CE QUE L'ON PORTE (chapitre 6, choix du créateur : « la couleur et la coupe »). L'habit change l'étoffe et la silhouette ; un ouvrier garde le chapeau de son
 * métier, sauf vêtu en noble ; ce qui est mis sur la tête passe devant tout. Rien ici ne s'appelle pour qui ne porte rien : son allure est celle d'avant.
 */
export interface Porte {
  /** Un habit de `HABITS` (`src/simulation/donnees/habits.ts`), un manteau de fourrure, une coiffe de `COIFFES` ou un bijou de tête. */
  readonly habit?: string;
  readonly manteau?: boolean;
  readonly tete?: string;
}
const [ECRU, OCRE, ROUX, CANARD, PRUNE, ROI, POURPRE] = ['#ded0a8', '#c98a26', '#a4562e', '#24808c', '#7a2a78', '#2a4fc0', '#c4142c'].map((c) => teinte(c)) as [Teinte, Teinte, Teinte, Teinte, Teinte, Teinte, Teinte];
const [VERT, BLEU_PALE, JAUNE, MARTRE, FEUTRE] = ['#4c6238', '#8fa3d8', '#e0ac34', '#6f4c33', '#6d4a32'].map((c) => teinte(c)) as [Teinte, Teinte, Teinte, Teinte, Teinte];

interface Vetu { etoffe: Teinte; coiffe: readonly [homme: Coiffe, femme: Coiffe]; coiffeT: readonly [Teinte, Teinte]; noble?: boolean; change?: (femme: boolean) => Partial<Apparence> }
const VETUS: Readonly<Record<string, Vetu>> = {
  vetements: { etoffe: ECRU, coiffe: ['bonnet', 'fichu'], coiffeT: [M.lin, M.lin] },
  habits_paysan: { etoffe: VERT, coiffe: ['capuchon', 'capuchon'], coiffeT: [OCRE, OCRE], change: () => ({ capuche: OCRE, galon: OCRE }) },
  habits_chauds: { etoffe: ROUX, coiffe: ['bonnet', 'fichu'], coiffeT: [M.fourrureClaire, M.fourrureClaire], change: () => ({ cape: ROUX, fourrure: M.fourrureClaire, galon: M.fourrureClaire, niveau: 5, tablier: null }) },
  habits_metier: { etoffe: CANARD, coiffe: ['feutre', 'coiffe'], coiffeT: [M.cuirNoir, M.lin], change: () => ({ gilet: M.cuir, galon: M.lin }) },
  beaux_habits: { etoffe: PRUNE, coiffe: ['chaperon', 'voile'], coiffeT: [PRUNE, M.lin], change: () => ({ robe: true, tablier: null, galon: M.or, niveau: 5, second: M.or }) },
  habits_noblesse: { etoffe: ROI, coiffe: ['beret', 'touret'], coiffeT: [ROI, ROI], noble: true, change: (femme) => ({ haut: BLEU_PALE, robe: femme, tablier: null, cape: ROI, galon: M.or, fourrure: M.fourrure, niveau: 6, ruban: M.lin }) },
  habits_cour: { etoffe: POURPRE, coiffe: ['fourree', 'touret'], coiffeT: [POURPRE, POURPRE], noble: true, change: () => ({ haut: JAUNE, robe: true, tablier: null, cape: POURPRE, galon: M.or, fourrure: M.fourrureClaire, niveau: 9, ruban: M.or }) },
};
const SUR_LA_TETE: Readonly<Record<string, readonly [Coiffe, Teinte]>> = { capuchons: ['capuchon', OCRE], chapeaux: ['feutre', FEUTRE], chaperons: ['chaperon', PRUNE],
  bijoux_diademe_lapis: ['bandeau', M.fer], bijoux_diamant: ['bandeau', M.or], bijoux_couronne: ['couronne', POURPRE],
};

/** Habille cette apparence. `garde` : la coiffe de son métier, qu'un ouvrier garde. */
export function habiller(a: Apparence, p: Porte, o: { femme: boolean; garde: boolean }): void {
  const h = p.habit === undefined ? undefined : VETUS[p.habit];
  const sexe = o.femme ? 1 : 0;
  if (h) {
    const marques = new Set(a.marques);
    if (h.noble && !o.femme && p.habit === 'habits_noblesse') marques.add('plumet');
    if (p.habit === 'habits_cour') { marques.add('hermine'); marques.add('chaine'); }
    Object.assign(a, { haut: h.etoffe, manteau: h.etoffe, pieces: [], cape: null, capuche: null, gilet: null, fourrure: null, marques }, h.change?.(o.femme));
    if (!o.garde || h.noble) coiffer(a, h.coiffe[sexe], h.coiffeT[sexe]);
  }
  // Un noble a déjà sa cape fourrée : elle reste, pour qu'on lise son rang.
  if (p.manteau && !h?.noble) Object.assign(a, { cape: MARTRE, fourrure: M.fourrure, galon: a.galon ?? M.cuir, niveau: 5 });
  const t = p.tete === undefined ? undefined : SUR_LA_TETE[p.tete];
  if (t) coiffer(a, t[0], t[1]);
}
function coiffer(a: Apparence, coiffe: Coiffe, t: Teinte): void {
  a.coiffe = coiffe;
  a.coiffeT = t;
  // Le ruban du joueur reste rouge : c'est à cela qu'on le reconnaît.
  if (a.foulard) a.ruban = M.rouge;
  a.coiffeHiver = ['fichu', 'coiffe', 'bonnet'].includes(coiffe) && !a.foulard ? 'capuchon' : coiffe;
}
