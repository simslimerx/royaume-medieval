import { quantiteEnClair } from '../../economie';
import type { EtatJeu } from '../contrat';
import { type LigneFiche, proposer } from './fiches';
import { ID_JOUEUR, type AReparer, aReparer, annulerTache, etatToit, feuDeToit, ordonner } from './lectures';
import type { Offre } from './vivres';

/** Un toit qui vieillit, une clôture couchée : où cela en est, et le réparer. */
const quoi = (r: AReparer): string => (r.genre === 'toit' ? 'Réparer le toit' : r.traceId !== undefined ? 'Redresser la clôture' : 'Redresser');
const cout = (r: AReparer): string => r.materiaux.map(([x, q]) => quantiteEnClair(x, Math.ceil(q))).join(', ');
function ligneReparer(etat: EtatJeu, r: AReparer): LigneFiche {
  const l = { id: 'reparer', nom: quoi(r), bouton: 'Réparer', detail: `${r.phrase} ${[cout(r), `${Math.max(1, Math.round(r.heures))} h`].filter(Boolean).join(', ')}.` };
  const { tacheId } = r;
  if (tacheId !== undefined) return { ...l, bouton: 'Arrêter', sorte: 'demandee', avancement: r.avancement ?? 0, ordre: (e) => annulerTache(e, tacheId) };
  return { ...proposer(etat, l, r.demande), ...(r.materiaux[0] && { donne: r.materiaux[0][0] }), sous: [cout(r), `${Math.max(1, Math.round(r.heures))} h`].filter(Boolean).join(', '), court: r.possible ? cout(r) || `${Math.max(1, Math.round(r.heures))} h` : 'Il manque' };
}
const PALIERS = { neuf: 'Neuf', patine: 'Patiné', vieilli: 'Vieilli', troue: 'Troué' } as const;
export function lignesToit(etat: EtatJeu, maisonId: string): LigneFiche[] {
  const t = etatToit(etat, maisonId);
  if (!t) return [];
  const feu = feuDeToit(etat);
  const r = aReparer(etat).find((x) => x.maisonId === maisonId);
  return [
    ...(feu?.maisonId === maisonId && !feu.eteint ? [{ id: 'feu', nom: 'On éteint le feu', bouton: '', detail: feu.phrase, sorte: 'etat' as const, avancement: feu.part }] : []),
    { id: 'etat-toit', nom: 'Le toit', bouton: '', detail: r?.phrase ?? 'Il est en bon état.', sorte: 'etat', avancement: t.etat, court: t.brule ? 'Noirci' : t.trous ? `${t.trous} trou${t.trous > 1 ? 's' : ''}` : PALIERS[t.palier] },
    ...(r ? [ligneReparer(etat, r)] : []),
  ];
}
export function lignesReparation(etat: EtatJeu, c: { traceId?: string; exterieurId?: string }): LigneFiche[] {
  const r = aReparer(etat).find((x) => (c.traceId !== undefined && x.traceId === c.traceId) || (c.exterieurId !== undefined && x.exterieurId === c.exterieurId));
  return r ? [ligneReparer(etat, r)] : [];
}
/** L'annonce d'un toit ou d'une clôture à réparer, avec son bouton. */
export function offreReparer(a: { id: string; phrase: string; ou?: { x: number; y: number } } | undefined, etat: EtatJeu): Offre[] {
  const r = a && aReparer(etat).find((x) => a.id === `reparer:${x.id}`);
  return a && r && r.tacheId === undefined ? [{ cle: a.id, texte: a.phrase, bouton: quoi(r), dit: 'Ton personnage va s’en occuper.', ...(!r.possible && { impossible: true as const }), ordre: (e) => ordonner(e, ID_JOUEUR, r.demande) }] : [];
}
