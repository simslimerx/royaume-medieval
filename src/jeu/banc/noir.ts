import type { EtatJeu, MeublePose } from '../contrat';
import * as M from '../../modele';
import type { EtageMaison, Niveau, PlanMurs } from '../../modele/plan';
import * as S from '../../simulation';
import { domaine as rangements } from './entrepots';
import { type P, batirPiece, batiTout } from './ferme';

/**
 * Une maison de deux pièces, un lampadaire contre son mur, une torche devant sa porte, et deux sous-sols sous elle : de quoi voir où va la
 * lumière (`scripts/essai-jeu.mjs`, vue `noir`). Le jeu lui-même ne s'en sert pas : ce fichier n'est pas dans la page.
 */
function ok<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  if (!r.ok) throw new Error(`refusé : ${(r as unknown as { raison: string }).raison}`);
  return r as Extract<T, { ok: true }>;
}
const nom = (k: number) => (v: string): string => `${v.replace(/-\d+$/, '')}-${Number(/\d+$/.exec(v)![0]) + k}`;
/** Le même plan, une case plus bas : mêmes murs, mêmes portes du dedans, ni fenêtre ni porte du dehors. */
function sousSol(m: PlanMurs, n: Niveau, dedans: string): EtageMaison {
  const id = nom(n * -100_000);
  return {
    n, coins: m.coins.map((c) => ({ ...c, id: id(c.id) })), murs: m.murs.map((x) => ({ ...x, id: id(x.id), a: id(x.a), b: id(x.b), materiau: 'pierre' })),
    salles: m.salles.map((s) => ({ ...s, id: id(s.id), depart: id(s.depart), murs: s.murs.map(id), sol: 'pierre' })), pieces: m.pieces.map((p) => ({ ...p, id: id(p.id), mur: 'pierre', sol: 'pierre', ...(p.salle !== undefined && { salle: id(p.salle) }) })),
    ouvertures: m.ouvertures.filter((o) => o.id === dedans).map((o) => ({ ...o, id: id(o.id), pieceId: id(o.pieceId), ...(o.murId !== undefined && { murId: id(o.murId) }) })),
  };
}
export interface SceneNoire { e: EtatJeu; maison: string; /** Le milieu de la maison, et de chacune de ses pièces. */ milieu: P; gauche: P; droite: P; lampadaire: P; /** Portes : entre les pièces (en bas, puis à chaque sous-sol), et dehors. */ dedans: string; dehors: string; caves: readonly string[]; /** La lanterne posée dans la pièce de gauche. */ posee: string }
let base: SceneNoire | null = null;
export function noir(): SceneNoire {
  if (base) return base;
  const d = rangements();
  const p = (x: number, y: number): P => ({ x: d.o.x + x, y: d.o.y + y });
  let e = batirPiece(d.e, p(26, 16), p(30, 21));
  e = batirPiece(e, p(30, 16), p(34, 21));
  const { id } = M.pieceSous(e, p(28, 18))!.maison;
  e = ok(M.poserOuvertureAuPoint(e, 'porte', p(30, 18.5), 1)).etat;
  const dedans = e.maisons.find((m) => m.id === id)!.ouvertures.at(-1)!.id;
  e = ok(M.poserOuvertureAuPoint(e, 'porte', p(28, 21), 1)).etat;
  const dehors = e.maisons.find((m) => m.id === id)!.ouvertures.find((o) => o.id !== dedans && o.type === 'porte')!.id;
  e = ok(M.poserMeuble(e, { type: 'lanterne', point: p(28.4, 18.4), angle: 0 })).etat;
  e = ok(M.poserExterieur(e, { type: 'lampadaire', point: p(34.9, 18.5) })).etat;
  e = ok(M.poserExterieur(e, { type: 'torche_jardin', point: p(28, 22) })).etat;
  e = batiTout(e);
  e = ok(S.activerDemeures(e)).etat;
  // Personne n'est éveillé près d'elle : on la veut allumée quand même, pour voir où va sa lumière.
  const posee = e.meubles.find((m) => m.type === 'lanterne')!.id;
  e = ok(S.reglerLanterne(e, posee, 'nuit')).etat;
  e = { ...e, maisons: e.maisons.map((m) => (m.id === id ? { ...m, etages: [sousSol(m as PlanMurs, -2, dedans), sousSol(m as PlanMurs, -1, dedans)] } : m)) };
  base = { e, maison: id, milieu: p(30, 18.5), gauche: p(27.6, 18.6), droite: p(32, 18.5), lampadaire: p(34.9, 18.5), dedans, dehors, caves: [nom(100_000)(dedans), nom(200_000)(dedans)], posee };
  return base;
}
/** Le même pays, à cette heure, en pause ; `portes` ouvertes. */
export const aLHeure = (e: EtatJeu, heure: number, portes: readonly string[] = []): EtatJeu => ({ ...e, horloge: { ...e.horloge, heure, vitesse: 0 }, portes: Object.fromEntries(portes.map((x) => [x, { ouverte: true as const }])) });
/** Quelqu'un au sous-sol, avec ce qu'il porte ; et des lanternes posées, des tonneaux, une table. */
export function enBas(s: SceneNoire, n: -1 | -2, o: { porte?: 'torche' | 'lanterne'; richesse?: number; posees?: boolean; ouverte?: boolean } = {}): { e: EtatJeu; vue: EtatJeu } {
  const plan = s.e.maisons.find((m) => m.id === s.maison)!;
  const meuble = (i: number, type: string, q: P, auNiveau: number, richesse?: number): MeublePose => ({ id: `meuble-${900_000 + i}`, type, modele: 0, graine: i, maisonId: s.maison, ...M.versLocal(plan, q), angle: 0, ...(auNiveau && { auNiveau }), ...(richesse && { richesse }) });
  const ici = (x: number, y: number): P => ({ x: s.milieu.x + x, y: s.milieu.y + y });
  const meubles = [
    meuble(1, 'tonneau', ici(-3.4, -1.9), n), meuble(2, 'tonneau', ici(-2.7, -1.9), n), meuble(3, 'table_bois', ici(2, 0), n), meuble(4, 'coffre', ici(3.2, 1.9), n), meuble(5, 'etagere', ici(1.5, -2.1), n),
    ...(o.posees ? [meuble(7, 'lanterne', ici(-3.2, 1.6), n), meuble(8, 'lanterne', ici(3.2, -1.6), n)] : []),
  ];
  const garni = batiTout({ ...s.e, meubles: [...s.e.meubles, ...meubles] });
  // Une au moins n'a personne dans sa pièce : toutes deux « Toute la nuit ».
  const quand = o.posees ? [7, 8].map((i) => ({ id: `meuble-${900_000 + i}`, reste: 10, quand: 'nuit' as const })) : [];
  const sim = { ...garni.simulation!, demeures: { ...garni.simulation!.demeures!, lanternes: [...(garni.simulation!.demeures!.lanternes ?? []), ...quand] } };
  const e = aLHeure({
    ...garni,
    simulation: { ...sim, ...(o.porte && { ranges: [...(sim.ranges ?? []), { id: 'meuble-900006', type: o.porte, modele: 0, graine: 6, finition: 'brut' as const, qualite: 1, maisonId: s.maison, depuis: 0, ...(o.richesse && { richesse: o.richesse }) }] }), personnes: sim.personnes.map((q) => (q.statut === 'joueur' ? { ...q, ...s.gauche, chemin: [], auNiveau: n, ...(o.porte ? { lumiere: 'meuble-900006', eclaire: true as const } : { noir: true as const }) } : q)) },
  }, 23, o.ouverte ? s.caves : []);
  // Le moteur ne place que les meubles du bas : ici, ce niveau EST le bas.
  const vue = M.vueDuNiveau(e, n, s.maison);
  return { e, vue: { ...vue, meubles: vue.meubles.map(({ auNiveau: _n, ...m }) => m) } };
}
/** La nuit, devant la maison : le joueur et l'un de ses gens, une lumière à la main, ou rien. */
export function dehorsLaNuit(s: SceneNoire, porte: boolean): EtatJeu {
  const sim = s.e.simulation!;
  const moi = sim.personnes.find((q) => q.statut === 'joueur')!;
  const lampe = (id: string, type: string) => ({ id, type, modele: 0, graine: 6, finition: 'brut' as const, qualite: 1, maisonId: s.maison, depuis: 0 });
  const tient = (id: string) => (porte ? { lumiere: id, eclaire: true as const } : {});
  const ici = (x: number, y: number): P => ({ x: s.milieu.x + x, y: s.milieu.y + y });
  return aLHeure({ ...s.e, simulation: { ...sim, ranges: [...(sim.ranges ?? []), lampe('meuble-900010', 'lanterne'), lampe('meuble-900011', 'torche')], personnes: [
    ...sim.personnes.map((q) => (q === moi ? { ...q, ...ici(1.5, 4.2), chemin: [], ...tient('meuble-900010') } : q)), { ...moi, id: AUBIN, nom: 'Aubin', statut: 'solde' as const, ...ici(4.2, 5.4), chemin: [], ...tient('meuble-900011') },
  ] } }, 23);
}
export const AUBIN = 'personne-900';
/** La place « Lumière » avec ses bougies : lui et Aubin ont chacun une lanterne et `sur` bougies ; `n` en réserve, en deux endroits. */
export function bougiesEnReserve(s: SceneNoire, sur: number, n: number): EtatJeu {
  const e = aLHeure(dehorsLaNuit(s, true), 12);
  const sim = e.simulation!;
  const tas = (id: string, x: number, q: number) => (q ? [{ id, genre: 'sol' as const, x: s.milieu.x + x, y: s.milieu.y + 5, contenu: { bougies: q } }] : []);
  const lampe = (id: string, type: string, richesse?: number) => ({ id, type, modele: 0, graine: 6, finition: 'brut' as const, qualite: 1, maisonId: s.maison, depuis: 0, ...(richesse && { richesse }) });
  const stocks = sim.stocks.map((x) => { const { bougies: _b, ...contenu } = x.contenu; return { ...x, contenu }; });
  return { ...e, simulation: {
    ...sim, demeures: { ...sim.demeures!, lanternes: [{ id: 'meuble-900010', reste: 4 }] }, stocks: [...stocks, ...tas('stock-900020', 6, n - Math.floor(n / 3)), ...tas('stock-900021', -6, Math.floor(n / 3))],
    ranges: [...sim.ranges!.filter((r) => r.id !== 'meuble-900011'), lampe('meuble-900011', 'lanterne'), lampe('meuble-900012', 'lanterne', 1), lampe('meuble-900013', 'torche')],
    personnes: sim.personnes.map(({ eclaire: _e, ...q }) => (q.lumiere === undefined ? q : { ...q, ...(sur && { bougies: sur }) })),
  } };
}
/** La lanterne posée, à portée du doigt : l'âne est au loin. */
export function lanterneALaMain(s: SceneNoire): EtatJeu {
  const sim = s.e.simulation!;
  return aLHeure({ ...s.e, simulation: { ...sim, ...(sim.attelage && { attelage: { ...sim.attelage, betes: sim.attelage.betes.map((b) => ({ ...b, x: s.milieu.x + 25, y: s.milieu.y })) } }) } }, 23);
}
