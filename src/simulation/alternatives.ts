import type { EtatJeu } from '../jeu/contrat';
import { type PlanMaison, changerMateriauMur, changerSol, changerStyleOuverture, changerToit } from '../modele';
import { type ResultatDetaille, echec } from '../modele/resultat';
import { reste } from './caravane';
import { type GenrePoste, devisDePoste, faisable, postesManquants } from './chantiers';
import { MODELES_SIMPLES, NOMS_SIMPLES } from './donnees/chantiers';
import { quantite } from './monde';

/** Ce qui bloque ou retarde une maison, et le matériau que l'on peut vraiment obtenir à la place : un bouton suffit. */
export interface Alternative {
  maisonId: string;
  poste: GenrePoste;
  /** Matériau ou modèle d'aujourd'hui, et celui que l'on propose. */
  de: string;
  vers: string;
  /** Impossible aujourd'hui (vrai), ou seulement long (faux) : des planches à scier. */
  bloque: boolean;
  /** « Il manque 64 planches à scier, environ 9 jours : un sol en terre battue se fait tout de suite. » */
  phrase: string;
  /** « Mettre un sol en terre battue ». */
  bouton: string;
}
/** Pour une maison tracée ou en chantier, ou un aperçu ajouté à `etat.maisons`. Vide : tout peut se faire comme prévu. */
export function alternatives(etat: EtatJeu, maisonId: string): Alternative[] {
  const h = etat.maisons.find((x) => x.id === maisonId);
  if (!h || !etat.simulation || etat.simulation.seulement) return [];
  return postesManquants(etat, h).flatMap(({ poste, type, q }): Alternative[] => {
    const vers = MODELES_SIMPLES[poste];
    if (vers === type || !faisable(etat, { genre: poste, type: vers }).possible) return [];
    const f = faisable(etat, { genre: poste, type });
    const nom = NOMS_SIMPLES[poste];
    const bouton = `Mettre ${nom}`;
    if (!f.possible) return [{ maisonId, poste, de: type, vers, bloque: true, phrase: f.raison!, bouton }];
    const { materiaux, sciage } = devisDePoste(etat, poste, type, q);
    if (!sciage) return [];
    const n = Math.ceil(sciage.planches - 1e-6);
    const jours = Math.max(1, Math.ceil(sciage.jours));
    return quantite(materiaux, 'planches') > 0 ? [{ maisonId, poste, de: type, vers, bloque: false, phrase: `Il reste ${n} planches à scier, environ ${jours} jour${jours > 1 ? 's' : ''} : ${nom} se fait sans planches.`, bouton }] : [];
  });
}
/** Le même geste que changer de matériau à la main : il s'annule pareil. Ce que la caravane gardait pour ce poste lui revient. */
export function choisirAlternative(etat: EtatJeu, a: Pick<Alternative, 'maisonId' | 'poste' | 'de' | 'vers'>): ResultatDetaille {
  const h = etat.maisons.find((x) => x.id === a.maisonId);
  if (!h) return echec('Cette maison n’existe plus.');
  let r: ResultatDetaille = { ok: true, etat };
  const suite = (f: (e: EtatJeu) => ResultatDetaille): void => { if (r.ok) r = f(r.etat); };
  const maison = (e: EtatJeu): PlanMaison | undefined => e.maisons.find((x) => x.id === a.maisonId);
  switch (a.poste) {
    case 'sol': for (const p of h.pieces) if (p.sol === a.de) suite((e) => changerSol(e, h.id, p.id, a.vers)); break;
    case 'toit': suite((e) => changerToit(e, h.id, a.vers)); break;
    case 'mur': case 'cloison': for (const w of h.murs ?? []) if (w.materiau === a.de) suite((e) => (maison(e)?.murs?.find((x) => x.id === w.id)?.materiau === a.de ? changerMateriauMur(e, h.id, a.vers, w.id) : { ok: true, etat: e })); break;
    case 'porte': case 'fenetre': for (const o of h.ouvertures) if (o.type === a.poste && o.style === a.de) suite((e) => changerStyleOuverture(e, { genre: 'ouverture', maisonId: h.id, ouvertureId: o.id }, a.vers)); break;
  }
  return r.ok && r.etat === etat ? echec('Rien à changer.') : r;
}
/** Le sol à proposer pour une maison de cette surface : le plancher tant que la caravane le donne en entier, sinon la terre battue, qui ne coûte rien. */
export function solConseille(etat: EtatJeu, surface: number): string {
  const c = etat.simulation?.caravane;
  return c && reste(c).plancher >= surface - 0.05 ? 'bois' : 'terre_battue';
}
