import type { EtatJeu } from '../jeu/contrat';
import { etatInitial } from './etat';
import { creerTraceObjet, poserExterieur } from './exterieur';
import { planToutFait, poserPlan } from './plans';
import type { ResultatDetaille } from './resultat';

/** Terrain d'essai : une chaumière de deux pièces meublée, des arbres, un lampadaire, une clôture. Pour les captures et les tests. */
export function etatDeDemonstration(): EtatJeu {
  let etat = etatInitial(7);
  const faire = (r: ResultatDetaille): void => {
    if (!r.ok) throw new Error(`Démonstration impossible : ${r.raison}`);
    etat = r.etat;
  };
  faire(poserPlan(etat, planToutFait('chaumiere_double')!, { x: 9, y: 8.5 }, -0.12));
  faire(poserExterieur(etat, { type: 'chene', point: { x: 3.2, y: 4 } }));
  faire(poserExterieur(etat, { type: 'arbre_bleu', point: { x: 16.8, y: 4.2 } }));
  faire(poserExterieur(etat, { type: 'buisson', point: { x: 4.2, y: 12.4 }, modele: 2 }));
  faire(poserExterieur(etat, { type: 'massif_fleurs', point: { x: 11.4, y: 12 } }));
  faire(poserExterieur(etat, { type: 'lampadaire', point: { x: 9.6, y: 13 } }));
  const cloture = [[2, 13], [2, 16.5], [8, 17], [14, 16.5], [18, 15.5], [18, 9]].map(([x, y]) => ({ x: x!, y: y! }));
  faire(creerTraceObjet(etat, { type: 'cloture_piquets', points: cloture }));
  return etat;
}
