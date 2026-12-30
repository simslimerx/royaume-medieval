import type { EtatJeu } from '../../contrat';
import { lireRichesse } from '../lectures';
import type { VueRoyaume } from './donnees';
import type { EcranRoyaume } from './rubriques';

/** Pourquoi une page demande l'attention, pour le point rouge de la bulle ; '' : rien. Seulement les pages sans rangée « À faire » : celles qui en ont une la comptent elles-mêmes (`Rubrique.presse`), et leur ligne disparaît d'ici. */
const RAISONS: Partial<Record<EcranRoyaume, (etat: EtatJeu, v: VueRoyaume) => string>> = {
  'Mon rang': (etat) => (lireRichesse(etat)?.sousLeSeuil ? 'Ta fortune baisse' : ''),
  Gens(etat) {
    const n = etat.simulation!.personnes.filter((p) => p.contrat?.plainte).length;
    return n > 1 ? `${n} personnes se plaignent` : n ? 'Quelqu’un se plaint' : '';
  },
  'Ma famille': (_, v) => ([...v.manques, ...v.aSavoir].some((m) => /^(nommer|metier):/.test(m.id)) ? 'Ta famille attend une réponse' : ''),
  Réserves(_, v) {
    const n = v.rangements.filter((r) => r.capacite && r.occupe >= r.capacite).length;
    return n > 1 ? `${n} rangements sont pleins` : n ? 'Un rangement est plein' : '';
  },
  Outils: (_, v) => (v.outils?.familles.some((f) => f.outils[0] && f.outils[0].etat < 0.2) ? 'Un outil est à réparer' : ''),
  Bêtes: (_, v) => (v.betes.some((b) => b.refus) ? 'Des bêtes ont besoin de toi' : ''),
};
export const raisonDuPoint = (ecran: EcranRoyaume, etat: EtatJeu, v: VueRoyaume): string => RAISONS[ecran]?.(etat, v) ?? '';
