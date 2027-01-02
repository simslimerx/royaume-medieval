import * as M from '../../modele';
import * as S from '../../simulation';
import type { EtatJeu } from '../contrat';
import { unAtelier } from './ateliers';
import { type P, avecSim, batiTout, donner } from './ferme';
import { allumer } from './reserves-pleines';

/** Le lingot d'or (`tests/`, et la vue `lingot` de `scripts/essai-jeu.mjs`). Le jeu lui-même ne s'en sert pas. */
export interface PaysDuLingot { e: EtatJeu; /** Le four de fondeur. */ id: string; four: P; pile: { id: string; ou: P }; coffre: { id: string; ou: P } }
const bon = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => { if (!r.ok) throw new Error((r as unknown as { raison: string }).raison); return r as Extract<T, { ok: true }>; };
/** Un four de fondeur, un fondeur, de quoi fondre à terre, une pile et un coffre vides. Maisons allumées. */
export function paysDuLingot({ pieces = 3200, pepites = 8, charbon = 6, fondeur = true, rangements = true } = {}): PaysDuLingot {
  const a = unAtelier('four_fondeur', { garni: false, artisan: fondeur });
  const [ouPile, ouCoffre] = [{ x: a.p.x + 4.4, y: a.p.y + 0.4 }, { x: a.p.x + 4.4, y: a.p.y - 2 }];
  let e = allumer(a.e);
  if (rangements) for (const [type, point] of [['pile_lingots', ouPile], ['coffre_fort', ouCoffre]] as const) e = bon(M.poserMeuble(e, { type, point, angle: 0 })).etat;
  e = batiTout(e);
  if (pepites) e = donner(e, 'or', pepites, { x: a.p.x - 3, y: a.p.y + 1 });
  if (charbon) e = donner(e, 'charbon_bois', charbon, { x: a.p.x - 3, y: a.p.y - 1 });
  const de = (type: string): string => e.meubles.find((m) => m.type === type)?.id ?? '';
  return { e: avecSim(e, { pieces }), id: a.id, four: a.p, pile: { id: de('pile_lingots'), ou: ouPile }, coffre: { id: de('coffre_fort'), ou: ouCoffre } };
}
const la = (e: EtatJeu): boolean => e.simulation!.personnes.some((p) => p.etal?.etape === 'tenir');
/** Le même pays, le jour où le marchand tient son étal, le joueur devant lui. */
export function devantLeMarchand(e0: EtatJeu): EtatJeu {
  let e = e0;
  for (let h = 0; h < 24 * 30 && !la(e); h++) e = S.avancer(e, 1);
  const m = e.simulation!.personnes.find((p) => p.etal?.etape === 'tenir');
  if (!m) throw new Error('Le marchand n’est pas venu.');
  const { x, y } = m.etal!.halte ?? m;
  return avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, x: x + 0.1, y: y + 1.62, chemin: [], ordres: [] } : p)) });
}
/** Ce que l'on photographie : commander, l'or qui coule, le lingot à sortir, la pile et le coffre garnis, le lingot à terre, la vente. */
export function scenesDuLingot(): { d: PaysDuLingot; coulee: EtatJeu; pret: EtatJeu; ranges: EtatJeu; vente: EtatJeu } {
  const d = paysDuLingot();
  const pas = (e0: EtatJeu, etape: string): EtatJeu => { let e = e0; for (let h = 0; h < 72 && e.simulation!.fours!.fournees[0]?.etape !== etape; h++) e = S.avancer(e, 0.5); return e; };
  const auFeu = pas(bon(S.commanderOuvrage(d.e, { objetId: d.id, recette: 'lingot_pieces' })).etat, 'cuire');
  const fours = auFeu.simulation!.fours!;
  const coulee = avecSim(auFeu, { fours: { ...fours, fournees: fours.fournees.map((f) => ({ ...f, allume: auFeu.simulation!.pas - 60 * 11.6 })) } });
  const pret = pas(coulee, 'prete');
  const garnis = avecSim(d.e, { stocks: d.e.simulation!.stocks.map((s) => (s.objetId === d.pile.id ? { ...s, contenu: { lingot_or: 27 } } : s.objetId === d.coffre.id ? { ...s, contenu: { lingot_or: 5, diamant: 2, bijoux_couronne: 1 } } : s)) });
  const ranges = donner(donner({ ...garnis, meubles: garnis.meubles.map((m) => (m.id === d.coffre.id ? { ...m, ouvert: true as const } : m)) }, 'lingot_or', 1, { x: d.four.x + 1.2, y: d.four.y + 2.6 }), 'lingot_or', 3, { x: d.four.x + 2.6, y: d.four.y + 2.8 });
  return { d, coulee, pret, ranges, vente: devantLeMarchand(donner(d.e, 'lingot_or', 2, { x: d.four.x + 1.2, y: d.four.y + 2.6 })) };
}
