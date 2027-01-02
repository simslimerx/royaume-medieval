import { FAMILLES_RICHES, type IdMeubleRiche, type Richesse, idRiche } from '../../donnees/richesses-meubles';
import { MEUBLES } from '../../donnees/meubles';
import type { IdRessource } from '../../donnees/ressources';
import * as M from '../../modele';
import * as S from '../../simulation';
import type { EtatJeu } from '../contrat';
import { domaine } from './domaine';
import { type P, avecSim, batirPiece, batiTout } from './ferme';

/** Les sept meubles neufs et les quatre présentoirs (`scripts/essai-jeu.mjs`, vue `meublesneufs`, et les essais du lot). Le jeu lui-même ne s'en sert pas. */
export interface Pose { type: string; id: string; ou: P }
const bon = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => { if (!r.ok) throw new Error(`refusé : ${(r as unknown as { raison: string }).raison}`); return r as Extract<T, { ok: true }>; };
const allumer = (e: EtatJeu): EtatJeu => bon(S.activerDemeures(e)).etat;
const poser = (e: EtatJeu, type: string, point: P, angle = 0): { e: EtatJeu; id: string } => { const r = bon(M.poserMeuble(e, { type, point, angle })); return { e: r.etat, id: r.etat.meubles.at(-1)!.id }; };
type Contenus = ReadonlyMap<string, Partial<Record<IdRessource, number>>>;
const garnir = (e: EtatJeu, contenus: Contenus): EtatJeu => avecSim(e, { stocks: e.simulation!.stocks.map((s) => (s.objetId !== undefined && contenus.has(s.objetId) ? { ...s, contenu: contenus.get(s.objetId)! } : s)) });
/** De quoi garnir chaque présentoir. */
export const GARNIS: Readonly<Record<string, Partial<Record<IdRessource, number>>>> = {
  presentoir_outils: { outils: 12 }, presentoir_ratelier: { outils: 16 },
  presentoir_armurier: { habits_cour: 1, habits_metier: 1, beaux_habits: 2, manteaux: 2, chapeaux: 1, chaperons: 1, capuchons: 1, bijoux_collier_argent: 1, bijoux: 1, bijoux_collier_lapis: 1 },
  presentoir_table: { fromage: 2, tissu: 2, fruits: 1, pain: 1, miel: 1, viande: 1, bijoux_collier_lapis: 1, bijoux_couronne: 1 },
};

/** Les six meubles du dedans en quatre richesses, rang par rang, et les présentoirs vides puis pleins. */
export function rangees(): { e: EtatJeu; riches: Pose[][]; presentoirs: Pose[][]; pre: { x: number; y: number; l: number; h: number } } {
  const d = domaine(); let e = allumer(d.e); const contenus = new Map<string, Partial<Record<IdRessource, number>>>();
  const mettre = (type: string, ou: P): Pose => { const r = poser(e, type, ou); e = r.e; return { type, id: r.id, ou }; };
  let y = d.pre.y + 2;
  const riches = FAMILLES_RICHES.filter((f) => f !== 'poulie').map((f) => { const { h } = MEUBLES[f]!; y += h / 2; const r = ([0, 1, 2, 3] as const).map((q) => mettre(idRiche(f, q), { x: d.pre.x + 2 + q * 2.9, y })); y += h / 2 + 0.55; return r; });
  const presentoirs = Object.keys(GARNIS).map((t, i) => [0, 1].map((plein): Pose => { const p = mettre(t, { x: d.pre.x + 15 + plein * 2.9, y: d.pre.y + 2.6 + i * 1.7 }); if (plein) contenus.set(p.id, GARNIS[t]!); return p; }));
  e = garnir(S.avancer(batiTout(e), 0.02), contenus);
  return { e, riches, presentoirs, pre: d.pre };
}

export interface Logis { e: EtatJeu; maison: string; /** Le milieu de chaque pièce. */ chambre: P; salle: P; pose: Readonly<Record<'lits' | 'malle' | 'banc' | 'poele' | 'paravent' | 'panier' | 'poulie' | 'lanterne', string>>; cle: (x: number, y: number) => P }
const logis = new Map<Richesse, Logis>();
/** Une maison de deux pièces et ses meubles, tous de cette richesse : le poêle dans la salle ; les lits, la malle et le paravent dans la chambre ; la poulie dehors. */
export function maisonNeuve(r: Richesse = 0): Logis {
  const vu = logis.get(r); if (vu) return vu;
  const d = domaine(); const p = (x: number, y: number): P => ({ x: d.pre.x + x - 20, y: d.pre.y + y - 9 });
  let e = batirPiece(d.e, p(24, 15), p(30, 21)); e = batirPiece(e, p(30, 15), p(36, 21));
  const maison = M.pieceSous(e, p(27, 18))!.maison.id;
  e = bon(M.poserOuvertureAuPoint(e, 'porte', p(30, 19.6), 1)).etat; e = bon(M.poserOuvertureAuPoint(e, 'porte', p(26, 21), 1)).etat;
  e = allumer(batiTout(e));
  const mettre = (type: IdMeubleRiche | string, ou: P, angle = 0): string => { const q = poser(e, type, ou, angle); e = q.e; return q.id; };
  const pose = {
    poele: mettre(idRiche('poele', r), p(27, 18)), banc: mettre(idRiche('banc_coffre', r), p(28.6, 15.7)), panier: mettre(idRiche('panier_chat', r), p(25.2, 16)),
    lits: mettre(idRiche('lits_superposes', r), p(35, 16.4)), malle: mettre(idRiche('malle_basse', r), p(31.3, 15.6)), paravent: mettre(idRiche('paravent', r), p(33.4, 18.2)), lanterne: mettre('lanterne', p(33.4, 16.6)),
    poulie: mettre(idRiche('poulie', r), p(33, 14)),
  };
  e = S.avancer(batiTout(e), 0.02);
  const v: Logis = { e, maison, chambre: p(33, 18), salle: p(27, 18), pose, cle: p };
  logis.set(r, v);
  return v;
}
/** Le poêle a du bois ; l'heure et la saison données ; en pause. */
export function chauffe(l: Logis, bois: number, heure: number, jour?: number): EtatJeu {
  const e = garnir(l.e, new Map([[l.pose.poele, { bois }]]));
  return { ...e, horloge: { ...e.horloge, heure, vitesse: 0, ...(jour !== undefined && { jour }) } };
}
