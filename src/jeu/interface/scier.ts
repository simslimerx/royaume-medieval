import type { EtatJeu } from '../contrat';
import { type Fiche, type LigneFiche, proposer } from './fiches';
import { ID_JOUEUR, annulerOrdres, lireSciage, quantiteDe, tarifSciage } from './lectures';

/** « Scier des planches », quand on veut et autant qu'on veut. Un chantier qui en demande les fait toujours scier de lui-même. */

const QUANTITES = [3, 6, 12] as const;
/** L'ordre de scier déjà donné à son personnage. */
const enCours = (etat: EtatJeu) => {
  for (const o of etat.simulation?.personnes.find((p) => p.id === ID_JOUEUR)?.ordres ?? []) { const s = lireSciage(o.cle); if (s) return s; }
  return null;
};
/** Dans le menu d'un tas de bûches ou d'un bûcher : le petit menu des quantités. `de` : le tas touché. */
export const ligneScier = (de: string | null): LigneFiche => ({ id: 'scier', nom: 'Scier des planches', bouton: 'Choisir', detail: 'Combien de planches ?', sorte: 'proposee', vers: { scier: de } });
/** Combien de planches, ce qu'il y faut de bûches et de temps. `null` : depuis « Ce que je fais », le bois le plus proche. */
export function ficheScier(etat: EtatJeu, de: string | null): Fiche {
  const { bois, planches, heures } = tarifSciage(etat);
  const o = enCours(etat);
  const la = de === null ? {} : { de };
  const lignes: LigneFiche[] = QUANTITES.map((n) => {
    const fois = Math.ceil(n / planches);
    return { ...proposer(etat, { id: `scier-${n}`, nom: `${n} planches`, bouton: 'Scier', detail: `${fois * bois} bûches, ${fois * heures} h de travail.` }, { genre: 'scier', quantite: n, ...la }), court: `${fois * bois} bûches`, dit: () => 'Il va scier des planches.' };
  });
  lignes.push({ ...proposer(etat, { id: 'scier-tout', nom: 'Tant qu’il y a du bois', bouton: 'Scier', detail: 'Il garde le bois de ton feu et celui de tes chantiers.' }, { genre: 'scier', ...la }), dit: () => 'Il va scier des planches.' });
  if (o) lignes.push({ id: 'scier-fin', nom: 'Oublier ses ordres', bouton: 'Arrêter', detail: 'Il ne scie plus.', sorte: 'proposee', ordre: (e) => annulerOrdres(e, ID_JOUEUR) });
  // Refusées, elles disent toutes la même raison : elle se lit une fois, en entier.
  const refus = lignes[0]!.sorte === 'refusee' ? lignes[0]!.detail : null;
  const dits = [refus ?? `${planches} planches dans ${bois} bûches, ${heures} h.`, `Tu as ${Math.floor(quantiteDe(etat, 'planches'))} planches.`.replace(/ ([01]) planches/, ' $1 planche')];
  return {
    // Dans le petit menu d'un téléphone, cela passe à la ligne au lieu de se couper.
    titre: 'Scier des planches', resume: dits.join(' '), details: null, lignes: lignes.map((l) => (l.sorte === 'refusee' ? { ...l, court: 'Pas de bois' } : l)),
    infos: dits.map((texte) => ({ texte })),
  };
}
