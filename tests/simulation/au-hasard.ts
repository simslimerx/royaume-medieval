import type { IdRessource } from '../../src/donnees/ressources';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import type { Alea } from '../../src/rendu/alea';
import * as S from '../../src/simulation';
import { tenter } from './comptes';

const GENRES = ['garnir_feu', 'ranger', 'approvisionner', 'batir', 'abattre', 'scier', 'becher', 'recolter', 'apporter_materiaux', 'poser'] as const;
const OBJETS = ['bucher', 'hutte_branches', 'chevalet_sciage', 'grenier_pilotis', 'puits', 'aire_depot', 'four_banal', 'fumoir'];
const MEUBLES = ['paillasse', 'foyer', 'caisse', 'table_bois', 'huche_pain'];
/** Un geste au hasard d'un joueur qui touche à tout : ordres, longs voyages, réglages, objets et meubles n'importe où. `o` : le coin de son domaine. Refusé, il ne change rien. */
export function gesteAuHasard(e: EtatJeu, a: Alea, o: { x: number; y: number }): EtatJeu {
  const s = e.simulation!;
  const qui = a.choix(s.personnes.filter((p) => p.statut === 'joueur' || p.statut === 'solde')).id;
  const { cote } = M.carteDe(e)!;
  const dans = (v: number): number => Math.min(cote - 2, Math.max(1, v));
  const point = (d: number): { x: number; y: number } => ({ x: dans(o.x + 20 + a.entre(-d, d)), y: dans(o.y + 20 + a.entre(-d, d)) });
  const file = a.chance(0.5) ? {} : { file: false };
  const ordonner = (d: S.Demande): EtatJeu => tenter(e, S.ordonner(e, qui, d, file));
  switch (a.entier(0, 16)) {
    case 0: return tenter(e, S.annulerOrdres(e, qui));
    case 1: case 2: { const l = s.stocks.filter((x) => x.genre !== 'foyer' && Object.keys(x.contenu).length); if (!l.length) return e; const x = a.choix(l); return ordonner({ genre: 'porter', ressource: a.choix(Object.keys(x.contenu)) as IdRessource, de: x.id }); }
    case 3: return ordonner({ genre: 'scier', ...(a.chance(0.5) && { quantite: a.entier(2, 20) }) });
    case 4: return ordonner({ genre: 'aller', vers: point(a.choix([10, 40, 150, 400])) });
    case 5: return tenter(e, S.allerA(e, point(a.choix([20, 100, 400]))));
    case 6: return tenter(e, S.reglerImportance(e, a.choix(GENRES), a.choix([0, 1, 2, 3] as const)));
    case 7: return tenter(e, S.reglerAutonomie(e, qui, a.chance(0.6)));
    case 8: { const l = S.lireEntrepots(e); return l?.length ? tenter(e, S.reglerEntrepot(e, a.choix(l).cle, a.choix(['bois', 'pain', 'planches', 'legumes'] as const), a.entier(0, 40))) : e; }
    case 9: case 10: return tenter(e, M.poserExterieur(e, { type: a.choix(OBJETS), point: point(20) }));
    case 11: { if (!e.maisons.length) return e; const h = a.choix(e.maisons); return tenter(e, M.poserMeuble(e, { type: a.choix(MEUBLES), point: { x: h.x + a.entre(0, 6), y: h.y + a.entre(0, 6) } })); }
    case 12: { const p = point(18); return tenter(e, S.creerChamp(e, Array.from({ length: 30 }, (_, i) => ({ x: Math.floor(p.x) + (i % 6), y: Math.floor(p.y) + Math.floor(i / 6) })), a.choix(['legumes', 'pois', 'ble'] as const))); }
    case 13: { const p = point(60); const l = M.blocsVisibles(e, { x0: p.x - 30, y0: p.y - 30, x1: p.x + 30, y1: p.y + 30 }).flatMap(({ bx, by }) => M.sauvagesDuBloc(e, bx, by)).filter((q) => q.sorte === 'arbre'); return l.length ? ordonner({ genre: 'abattre', sauvageId: a.choix(l).id }) : e; }
    case 14: { const ou = S.trouverOu(e, a.choix(['bois', 'fruits', 'legumes', 'paille', 'pierre'] as const)); const x = ou && S.actionsSur(e, ou.cible).find((y) => y.possible); return x ? ordonner(x.demande) : e; }
    case 15: return ordonner(a.choix([{ genre: 'dormir' }, { genre: 'manger' }] as const));
    default: return ordonner({ genre: 'ranger' });
  }
}
