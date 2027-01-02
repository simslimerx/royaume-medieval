import type { EtatJeu } from '../../src/jeu/contrat';
import type { Vec } from '../../src/rendu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { poserASol } from '../../src/simulation/stocks';
import { fermer, ouvrir } from '../../src/simulation/monde';
import { tracerPiece } from '../modele/outils';
import { brancher, ok, nouvelle, pret } from './joueur';

/** La partie de la capture du créateur : une pièce de 5 m sur 4, un lit, et un foyer commandé près du mur de droite. */
export const DANS = { l: 5, h: 4 };
export function maisonAuLit(): { e: EtatJeu; coin: Vec; lit: Vec } {
  brancher();
  let e = nouvelle(1);
  const d = M.carteDe(e)!.depart;
  const coin = { x: d.x + 24, y: d.y + 14 };
  e = ok(tracerPiece(e, coin, { x: coin.x + DANS.l, y: coin.y + DANS.h })).etat;
  e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: coin.x + 1.2, y: coin.y + DANS.h }, 1)).etat;
  const lit = { x: coin.x + 3, y: coin.y + 1.2 };
  e = pret(ok(M.poserMeuble(e, { type: 'lit_planches', point: lit, angle: 0 })).etat);
  const s = e.simulation!;
  e = { ...e, simulation: { ...s, stocks: s.stocks.map((x, i) => (i ? x : { ...x, contenu: { ...x.contenu, bois: 60, pierre: 60, planches: 30, pain: 60 } })) } };
  return { e, coin, lit };
}
/** Le foyer commandé, et mené jusqu'à ce que ses matériaux soient là et l'ouvrage entamé. */
export function foyerEntame(e: EtatJeu, coin: Vec): { e: EtatJeu; id: string } {
  e = ok(M.poserMeuble(e, { type: 'foyer', point: { x: coin.x + 4.2, y: coin.y + 2.6 }, angle: 0 })).etat;
  const id = e.meubles.at(-1)!.id;
  e = S.avancer(e, 0.02);
  e = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'chantier', chantierId: id })).etat;
  for (let i = 0; i < 400; i++) {
    const c = S.chantierDe(e, id);
    if (!c) throw new Error('foyer fini trop vite');
    if (c.avancement > 0.3 && c.materiaux.every((q) => q.apporte > 0)) return { e, id };
    e = S.avancer(e, 0.1);
  }
  throw new Error('le foyer n’avance pas');
}
export function deposer(e: EtatJeu, r: 'planches' | 'bois' | 'pierre', q: number, p: Vec): EtatJeu {
  const m = ouvrir(e);
  poserASol(m, r, q, p.x, p.y);
  return fermer(m);
}
