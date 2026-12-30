import { heuresPour } from './temps';
import type { EtatJeu } from '../contrat';
import { type Fiche, type LigneFiche, proposer } from './fiches';
import { ID_JOUEUR, annulerOrdres, gens, lireSciage, quantiteDe, tarifSciage } from './lectures';
import { CHEVALET } from '../../simulation/donnees/chantiers';

/** « Scier des planches », quand on veut et autant qu'on veut. Un chantier qui en demande les fait toujours scier de lui-même. */

const QUANTITES = [3, 6, 12] as const;
/** L'ordre de scier déjà donné à son personnage. */
const enCours = (etat: EtatJeu) => {
  for (const o of etat.simulation?.personnes.find((p) => p.id === ID_JOUEUR)?.ordres ?? []) { const s = lireSciage(o.cle); if (s) return s; }
  return null;
};
/** Dans le menu d'un tas de bûches ou d'un bûcher : le petit menu des quantités. `de` : le tas touché. */
export const ligneScier = (de: string | null): LigneFiche => ({ id: 'scier', nom: 'Scier des planches', bouton: 'Choisir', detail: 'Combien de planches ?', sorte: 'proposee', vers: { scier: de } });
/** Qui scie à ce chevalet en ce moment, et où il en est : « Scie des planches (2 sur 6) ». */
const quiScie = (etat: EtatJeu, c: { x: number; y: number }): string[] => gens(etat).filter((g) => g.travail === 'scier' && Math.hypot(g.x - c.x, g.y - c.y) < 1.2).map((g) => `${g.id === ID_JOUEUR ? '' : `${g.nom} : `}${g.phrase}.`);
/** Combien de planches, ce qu'il y faut de bûches et de temps. `de` : le tas touché, ou le chevalet ; `null` : le bois le plus proche. */
export function ficheScier(etat: EtatJeu, de: string | null): Fiche {
  const { bois, planches, heures: ouvrage } = tarifSciage(etat);
  // Le temps qu'y mettra ton personnage, qui n'est pas forcément menuisier.
  const enHeures = (fois: number): string => `${Math.max(1, Math.round(heuresPour(etat, { genre: 'scier' }, fois * ouvrage)))} h`;
  const o = enCours(etat);
  const la = de === null ? {} : { de };
  const lignes: LigneFiche[] = QUANTITES.map((n) => {
    const fois = Math.ceil(n / planches);
    return { ...proposer(etat, { id: `scier-${n}`, nom: `${n} planches`, bouton: 'Scier', detail: `${fois * bois} bûches, ${enHeures(fois)} de travail.` }, { genre: 'scier', quantite: n, ...la }), sous: `${fois * bois} bûches, ${enHeures(fois)}`, dit: () => 'Il va scier des planches.' };
  });
  lignes.push({ ...proposer(etat, { id: 'scier-tout', nom: 'Tant qu’il y a du bois', bouton: 'Scier', detail: 'Il garde le bois de ton feu et celui de tes chantiers.' }, { genre: 'scier', ...la }), dit: () => 'Il va scier des planches.' });
  if (o) lignes.push({ id: 'scier-fin', nom: 'Oublier ses ordres', bouton: 'Arrêter', detail: 'Il ne scie plus.', sorte: 'proposee', ordre: (e) => annulerOrdres(e, ID_JOUEUR) });
  // Refusées, elles disent toutes la même raison : elle se lit une fois, en entier.
  const refus = lignes[0]!.sorte === 'refusee' ? lignes[0]!.detail : null;
  const chevalet = etat.exterieurs.find((e) => e.id === de && e.type === CHEVALET.type);
  const pose = chevalet ?? etat.exterieurs.find((e) => e.type === CHEVALET.type);
  const dits = [...(chevalet ? quiScie(etat, chevalet) : []), refus ?? `${planches} planches dans ${bois} bûches, ${enHeures(1)}.`, `Tu as ${Math.floor(quantiteDe(etat, 'planches'))} planches.`.replace(/ ([01]) planches/, ' $1 planche'),
    // Où scier : dit tant qu'il n'a pas son chevalet.
    ...(chevalet && !etat.simulation?.stocks.some((x) => x.genre !== 'foyer' && (x.contenu.bois ?? 0) >= bois && Math.hypot(x.x - chevalet.x, x.y - chevalet.y) < 25) && !refus ? ['Les bûches sont loin : pose-le plutôt près de ton bûcher.'] : []),
    ...(pose ? [] : ['Pour scier toujours au même endroit, pose un chevalet : Construire, Jardin, Abris, Sciage.'])];
  return {
    // Dans le petit menu d'un téléphone, cela passe à la ligne au lieu de se couper.
    titre: chevalet ? 'Chevalet de sciage' : 'Scier des planches', resume: dits.join(' '), details: null, lignes: lignes.map((l) => (l.sorte === 'refusee' ? { ...l, court: 'Pas de bois' } : l)),
    infos: dits.map((texte) => ({ texte })),
  };
}
