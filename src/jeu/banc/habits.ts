import type { IdRessource } from '../../donnees/ressources';
import type { EtatJeu } from '../contrat';
import * as M from '../../modele';
import * as S from '../../simulation';
import { HABIT_DU_CRAN } from '../../simulation/donnees/habits';
import { regardDeFamille } from '../../simulation/tenue';
import { avecSim, batiTout, donner, engager, remplir } from './ferme';
import { domaine, familles } from './domaine';
import { auRang, regler, unVillage } from './village';

/** Des habits et des bijoux, une famille qui regarde ce que l'on porte, et quelqu'un à habiller : pour la page Équipement (`tests/`, `scripts/essai-jeu.mjs`). Le jeu lui-même ne s'en sert pas. */
export const AUBIN = 'ouvrier-forgeron';
/** Vêt quelqu'un (0 : sa tenue de tous les jours), sans rien compter. */
export function vetir(e: EtatJeu, cran: number, id: string = S.ID_JOUEUR): EtatJeu {
  const { [id]: _avant, ...autres } = e.simulation!.roles!.habits ?? {};
  return avecSim(e, { roles: { ...e.simulation!.roles!, habits: { ...autres, ...(cran && { [id]: HABIT_DU_CRAN[cran - 1]! }) } } });
}
/** La première famille, dans une maison de cette catégorie au moins : on la meuble jusqu'à ce qu'elle y soit. */
export function enrichir(e0: EtatJeu, cran: number): EtatJeu {
  const f = familles(e0)[0]!;
  const lit = f.meubles![0]!;
  for (let n = 0; n < 200; n++) {
    const e = n ? regler(e0, {}, { meubles: [...f.meubles!, ...Array.from({ length: n }, (_, i) => ({ ...lit, id: `riche-${i}`, type: 'armoire' }))] }, f.id) : e0;
    if (regardDeFamille({ sim: e.simulation!, etat: e }, familles(e)[0]!).attend >= cran) return e;
  }
  throw new Error('Cette maison ne s’enrichit pas.');
}
/** Rangé dans son armoire et son coffre : personne n'a rien à porter. Sans meuble, à terre près de lui. */
export function avecEnReserve(e: EtatJeu, l: Partial<Record<IdRessource, number>>): EtatJeu {
  const p = e.simulation!.personnes[0]!;
  return (Object.entries(l) as [IdRessource, number][]).reduce((x, [r, q], i) => {
    const meuble = x.meubles.find((m) => m.type === (/^bijoux/.test(r) ? 'coffre' : 'armoire'));
    return meuble ? remplir(x, meuble.type, r, q) : donner(x, r, q, { x: Math.round(p.x) + 2 + (i % 6), y: Math.round(p.y) + 1 });
  }, e);
}
/** Paysan libre, au niveau 7, dans l'habit de son rang ; Aubin travaille pour lui ; une famille attend un habit de cette catégorie. Aucun habit en réserve. Sans `meubles`, ce qu'il enlève lui reste dans les bras. */
export function unVoisinageRegardant(cran = 4, meubles = true): EtatJeu {
  const { o } = domaine();
  let e = enrichir(auRang(unVillage(1), 2, 7), cran);
  if (meubles) for (const [type, x, y] of [['armoire', 3, 5.6], ['coffre', 5, 5.6]] as const) { const r = M.poserMeuble(e, { type, point: { x: o.x + x, y: o.y + y }, angle: 0 }); if (!r.ok) throw new Error(r.raison); e = r.etat; }
  const p = e.simulation!.personnes[0]!;
  e = batiTout(engager(e, 'forgeron', { x: p.x + 2, y: p.y }));
  const s = e.simulation!;
  const siens = e.meubles.filter((m) => (m.type === 'armoire' || m.type === 'coffre') && !s.stocks.some((k) => k.objetId === m.id));
  return avecSim(e, { stocks: [...s.stocks, ...siens.map((m) => ({ id: `essai-${m.id}`, genre: 'reserve' as const, objetId: m.id, x: m.x, y: m.y, contenu: {} }))] });
}
/** Ces bijoux, mis en gage chez le marchand. */
export const enGage = (e: EtatJeu, ...l: S.IdBijou[]): EtatJeu => { const { pas } = e.simulation!; return avecSim(e, { prets: { liste: [{ id: 'pret-900', preteur: 'marchand', capital: 60, prete: 60, courus: 0, maj: pas, fin: pas + 40 * 1440, gages: l.map((r) => ({ genre: 'bijou' as const, id: `${r}/1` })), delais: 0 }], demandes: [], livre: { recu: 60, rendu: 0 } } }); };
