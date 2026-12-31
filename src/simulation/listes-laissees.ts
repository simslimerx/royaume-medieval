import type { EtatJeu } from '../jeu/contrat';
import type { Alerte } from './alertes';
import type { ListeLaissee, Personne } from './contrat';
import { LISTES_LAISSEES } from './donnees/embauche';
import { MINUTES_JOUR, type Monde, remplacer } from './monde';
import { CONSIGNES_MAX } from './donnees/vocations';
import { type ResultatTache, commander } from './taches';

/** L'EMPLOYÉ PARTI OU ABSENT (décision du créateur) : sa liste reste et se donne à un autre ; malade ou prêté, elle l'attend, et le jeu le dit après une journée. */

/** Il quitte ton service : sa liste reste. */
export function laisserSaListe(m: Monde, p: Personne): void {
  const consignes = p.consignesEnAttente?.liste ?? p.consignes;
  if (!consignes.length) return;
  const l: ListeLaissee = { id: p.id, nom: p.nom, consignes, depuis: m.sim.pas };
  m.sim.listesLaissees = [...(m.sim.listesLaissees ?? []).filter((x) => x.id !== p.id), l].slice(-LISTES_LAISSEES);
}
const oter = (m: Monde, id: string): void => { const l = m.sim.listesLaissees!.filter((x) => x.id !== id); m.sim.listesLaissees = l.length ? l : undefined; };
/** La donner à quelqu'un : elle vient à la suite de la sienne. Sans personne : on l'oublie. */
export const donnerListeLaissee = (etat: EtatJeu, id: string, personneId?: string): ResultatTache =>
  commander(etat, (m) => {
    const l = m.sim.listesLaissees?.find((x) => x.id === id);
    if (!l) return { raison: 'Cette liste n’est plus là.' };
    if (personneId !== undefined) {
      const p = m.sim.personnes.find((x) => x.id === personneId && x.statut === 'solde');
      if (!p) return { raison: 'Cette personne ne travaille pas pour toi.' };
      const liste = [...(p.consignesEnAttente?.liste ?? p.consignes), ...l.consignes];
      if (liste.length > CONSIGNES_MAX) return { raison: `Cela fait trop de travaux à retenir pour ${p.nom} : ${CONSIGNES_MAX} au plus.` };
      const { consignesEnAttente: _avant, ...reste } = p;
      remplacer(m.sim.personnes, { ...reste, consignes: liste });
    }
    oter(m, id);
    return undefined;
  });
/** Une liste sans personne, et ceux que leur liste attend depuis plus d'une journée. */
export function alertesDesAbsents(m: Monde): Alerte[] {
  const bras = m.sim.familles?.village?.bras;
  return [
    ...(m.sim.listesLaissees ?? []).map((l): Alerte => ({ id: `liste-laissee:${l.id}`, niveau: 'attention', phrase: `${l.nom} n’est plus là, et sa liste de travaux non plus n’avance pas : donne-la à un autre, dans Gens.` })),
    ...m.sim.personnes.flatMap((p): Alerte[] => {
      if (p.statut !== 'solde' || !p.consignes.length || p.alite === undefined || m.sim.pas - p.alite < MINUTES_JOUR || (bras?.etape === 'la' && bras.personne === p.id)) return [];
      return [{ id: `absent:${p.id}`, niveau: 'info', phrase: `${p.nom} garde le lit : ses travaux l’attendent. Personne ne les fait à sa place.`, ou: { x: p.x, y: p.y } }];
    }),
  ];
}
/** Relit une sauvegarde. */
export const relireListes = (v: unknown, consignes: (v: unknown) => Personne['consignes']): readonly ListeLaissee[] | undefined => {
  const l = (Array.isArray(v) ? v : []).flatMap((b: unknown): ListeLaissee[] => {
    if (typeof b !== 'object' || b === null) return [];
    const { id, nom, depuis, consignes: c } = b as Record<string, unknown>;
    const liste = consignes(c);
    return typeof id === 'string' && id && typeof nom === 'string' && liste.length ? [{ id, nom, consignes: liste, depuis: typeof depuis === 'number' && depuis > 0 ? depuis : 0 }] : [];
  });
  return l.length ? l.slice(-LISTES_LAISSEES) : undefined;
};
