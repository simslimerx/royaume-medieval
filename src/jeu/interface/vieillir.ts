import { quantiteEnClair } from '../../economie';
import type { IdRessource } from '../../donnees/ressources';
import { contoursMonde } from '../../modele';
import { contient } from '../../modele/geometrie';
import type { EtatJeu } from '../contrat';
import type { Vec } from '../../rendu/contrat';
import { type Fiche, type LigneFiche, proposer } from './fiches';
import { ID_JOUEUR, type VueRuine, demanderRuine, entretenirMoiMeme, lireIncidents, lireRuines, lireVieillir, ordonner } from './lectures';

/** Une maison qui vieillit : son état, sa visite de l'année et ses petits ennuis ; et la fiche d'une ruine. Sans DOM. */
const ETATS = { neuve: 'Comme neuve', patinee: 'Patinée', usee: 'Usée', delabree: 'Délabrée', ruine: 'En ruine' } as const;
const aDesGens = (etat: EtatJeu): boolean => !!etat.simulation?.personnes.some((p) => p.statut === 'solde');
const jours = (n: number): string => { const j = Math.max(1, Math.ceil(n)); return `${j} jour${j > 1 ? 's' : ''}`; };
const lui = (e: EtatJeu, cle: string) => ordonner(e, ID_JOUEUR, { genre: 'reprendre', cle });

export function lignesVieillir(etat: EtatJeu, maisonId: string): LigneFiche[] {
  const v = lireVieillir(etat, maisonId);
  if (!v) return [];
  const visite = `d:maison/visite/${maisonId}`;
  const due = v.visite <= 0;
  return [
    ...lireIncidents(etat).filter((x) => x.maisonId === maisonId).map((x): LigneFiche => ({
      ...proposer(etat, { id: x.id, nom: x.nom, bouton: x.remede.split(' ')[0]!, detail: `${x.mal}.` }, { genre: 'reprendre', cle: x.cle }, x.cle), court: x.remede.split(' ')[0]!, sous: `${x.mal}.`, ...(x.part > 0 && { avancement: x.part }),
    })),
    { id: 'etat-maison', nom: 'Les murs', bouton: '', detail: v.etat === 'neuve' ? 'Ils sont en bon état.' : v.phrase, sorte: 'etat', avancement: 1 - v.usure, court: ETATS[v.etat] },
    ...(due && (v.moi || !v.gens) ? [proposer(etat, { id: 'visite', nom: 'La visite de l’année', bouton: 'Y aller', detail: 'Une demi-journée, aucun matériau.' }, { genre: 'reprendre', cle: visite }, visite)] : []),
    {
      id: 'entretien', nom: 'L’entretien', bouton: v.moi ? 'Mes gens' : 'Moi-même', sorte: 'proposee', court: v.moi ? 'Toi' : v.gens ? 'Tes gens' : 'Personne',
      detail: `${v.moi ? 'Tu t’en charges.' : v.gens ? 'Tes gens s’en chargent.' : 'Tu n’as pas encore de gens pour cela.'} ${due ? 'La visite de l’année est à faire.' : `Prochaine visite dans ${jours(v.visite)}.`}`,
      ordre: (e) => entretenirMoiMeme(e, maisonId, !v.moi), dit: () => (v.moi ? 'Tes gens s’en occuperont.' : 'Tu t’en occuperas, une demi-journée par an.'),
    },
  ];
}

/** La ruine sous ce point. */
export const ruineSous = (etat: EtatJeu, p: Vec): VueRuine | undefined => lireRuines(etat).find((r) => contoursMonde(r.plan).some((c) => contient(c, p)));
const liste = (c: Readonly<Partial<Record<IdRessource, number>>>): string => (Object.entries(c) as [IdRessource, number][]).map(([r, q]) => quantiteEnClair(r, Math.max(1, Math.round(q)))).join(', ');
const pluriel = (n: number, un: string): string => `${n} ${un}${n > 1 ? 's' : ''}`;
const DEPUIS = ['', 'Les herbes et le lierre arrivent.', 'Des buissons, des fougères et un petit bouleau y poussent.', 'La nature a tout repris.'] as const;
export function ficheRuine(etat: EtatJeu, id: string): Fiche | null {
  const r = lireRuines(etat).find((x) => x.id === id);
  if (!r) return null;
  const cle = `d:maison/ruine/${id}`;
  const gens = aDesGens(etat);
  const a = [r.meubles.length ? pluriel(r.meubles.length, 'meuble') : '', liste(r.reste)].filter(Boolean).join(', ');
  const perdu = [r.brises ? `${pluriel(r.brises, 'meuble')} brisé${r.brises > 1 ? 's' : ''}` : '', liste(r.perdu)].filter(Boolean).join(', ');
  const heures = (h: number): string => `${Math.max(1, Math.round(h))} h`;
  /** Ses gens y vont ; seul, c'est lui. */
  const faire = (quoi: 'ramasser' | 'deblayer') => (e: EtatJeu) => { const d = demanderRuine(e, id, quoi); return d.ok && !gens ? lui(d.etat, cle) : d; };
  const geste = (quoi: 'ramasser' | 'deblayer', l: Pick<LigneFiche, 'id' | 'nom' | 'bouton' | 'detail'> & Partial<LigneFiche>): LigneFiche => (r.demande === quoi
    ? { ...l, bouton: 'Arrêter', sorte: 'demandee', avancement: r.avancement, ordre: (e) => demanderRuine(e, id, null), question: undefined }
    : { ...l, sorte: 'proposee', ordre: faire(quoi), dit: () => (gens ? 'Tes gens s’en occupent.' : 'Il s’y met.') });
  const rend = liste(r.materiaux);
  return {
    titre: 'Ruine',
    infos: [
      { texte: r.hauts ? 'Tout s’est effondré : les étages sont tombés les uns sur les autres.' : 'La maison est tombée. Personne n’a été blessé.' },
      ...(r.friche ? [{ texte: DEPUIS[r.friche] }] : []),
      { texte: a ? `Sous les débris : ${a}.` : 'Il n’y a plus rien à y reprendre.' }, ...(perdu ? [{ texte: `Perdu dans la chute : ${perdu}.` }] : []), ...(r.sousSol ? [{ texte: 'Le sous-sol a tenu bon.' }] : []),
    ],
    lignes: [
      ...(a ? [geste('ramasser', { id: 'ramasser', nom: 'Ramasser', bouton: 'Ramasser', detail: `${a}, ${heures(r.heures.ramasser)}.`, sous: `${a}, ${heures(r.heures.ramasser)}` })] : []),
      geste('deblayer', {
        id: 'deblayer', nom: 'Déblayer', bouton: 'Déblayer', detail: `${rend ? `Rend ${rend}` : 'Rend la place'}, ${heures(r.heures.deblayer)}.`, sous: `${rend || 'La place'}, ${heures(r.heures.deblayer)}`,
        question: { titre: 'Déblayer cette ruine ?', texte: `Il n’en restera rien. ${rend ? `Tu reprends ${rend}. ` : ''}Pour rebâtir, passe par Construire.` },
      }),
      ...(r.demande && gens ? [proposer(etat, { id: 'aider', nom: 'Les aider', bouton: 'Aider', detail: 'À plusieurs, cela va plus vite.' }, { genre: 'reprendre', cle }, cle)] : []),
      ...(!r.laissee && !r.demande ? [{ id: 'laisser', nom: 'La laisser à la nature', bouton: 'Laisser', detail: 'Le jeu n’en parlera plus. Elle ne disparaît jamais seule.', sorte: 'proposee' as const, ordre: (e: EtatJeu) => demanderRuine(e, id, 'laisser'), dit: () => 'L’herbe et le lierre la prendront.' }] : []),
    ],
  };
}
