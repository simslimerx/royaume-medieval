import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { tracerPiece } from '../modele/outils';
import { nouvellePersonne } from '../../src/simulation/gens';
import { nouvelle, ok, pret } from './joueur';

/** Un ménage installé : une maison avec son lit et son foyer, et à une quinzaine de mètres, dans l'herbe, ses réserves. `gens` : combien ils sont. */
export function menage(graine = 1, gens = 1): { e: EtatJeu; maison: { x: number; y: number }; reserves: { x: number; y: number } } {
  let e = nouvelle(graine);
  const d = M.carteDe(e)!.depart;
  const [x, y] = [Math.floor(d.x) + 14, Math.floor(d.y) + 14];
  e = ok(tracerPiece(e, { x, y }, { x: x + 5, y: y + 4 })).etat;
  e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: x + 2.5, y: y + 4 }, 1, undefined, 'porte_planches')).etat;
  e = ok(M.poserMeuble(e, { type: 'lit_planches', point: { x: x + 1.2, y: y + 1.4 } })).etat;
  e = ok(M.poserMeuble(e, { type: 'foyer', point: { x: x + 3.8, y: y + 1.2 } })).etat;
  const reserves = { x: x + 12, y: y + 14 };
  e = pret(e);
  const s = e.simulation!;
  const autres = Array.from({ length: gens - 1 }, (_, i) => ({ ...nouvellePersonne({ id: `aide-${i}`, nom: ['Aubin', 'Colas', 'Perrin'][i]!, statut: 'solde', vocation: 'paysan', metiers: { paysan: 1 }, x: reserves.x - 4 + i, y: reserves.y - 3 }), contrat: { salaire: 0, payeJusqua: 1e9, depuis: s.pas, abrite: 1e9 } }));
  const tas = [0, 1, 2, 3, 4, 5].map((i) => ({ id: `sol-90${i}`, genre: 'sol' as const, x: reserves.x + (i % 3) * 1.2, y: reserves.y + (i > 2 ? 1.2 : 0), contenu: { legumes: 40 } }));
  const stocks = [...s.stocks.filter((q) => q.genre !== 'sol').map((q) => ({ ...q, contenu: q.genre === 'foyer' ? { bois: 8 } : {} })), ...tas, { id: 'sol-910', genre: 'sol' as const, x: reserves.x, y: reserves.y + 2.4, contenu: { bois: 48 } }];
  return { e: { ...e, simulation: { ...s, numero: 1000, personnes: [...s.personnes, ...autres], stocks } }, maison: { x: x + 2.5, y: y + 4 }, reserves };
}
