import type { EtatJeu } from './jeu/contrat';
import type { Session } from './jeu/interface/session';
import { deserialiser } from './modele';
import brutes from './maquette-bases.json';

/** L'essai des réserves et de l'or : le jeu en ligne à gauche, celui du lot 6 à droite, avec les mêmes meubles et les mêmes contenus. */
interface Aide { session: Session; attendre(ms: number): Promise<void>; ici(): boolean }
export interface Situation { etat?(e: EtatJeu): EtatJeu; montrer(c: Aide): Promise<unknown> }
type P = { x: number; y: number };
const B = brutes as unknown as { lieux: { rangees: (P & { type: string; id: string; quoi: Record<string, number> })[][]; coffres: P[]; tas: P; sacs: P[]; seul: P }; rangees: string; tresor: string; tas: string };
const base = (k: 'rangees' | 'tresor' | 'tas', pieces?: number) => (): EtatJeu => {
  const r = deserialiser(B[k]);
  if (!r.ok) throw new Error(r.raison);
  return pieces === undefined ? r.etat : { ...r.etat, simulation: { ...r.etat.simulation!, pieces } };
};
async function autour(c: Aide, q: P, k: number): Promise<void> {
  c.session.partie.reglerVitesse(0);
  c.session.camera.recadrer({ x0: q.x - k, y0: q.y - k, x1: q.x + k, y1: q.y + k }, { marge: 0, anime: false });
  await c.attendre(500);
}
/** La rangée du milieu se remplit d'une unité à la fois, puis se vide de même, tant que l'on regarde cet écran. */
async function unParUn(c: Aide, types: readonly string[]): Promise<void> {
  const milieu = B.lieux.rangees[1]!.filter((x) => types.includes(x.type));
  const plein = new Map(B.lieux.rangees[2]!.map((x) => [x.type, Object.entries(x.quoi)]));
  const total = (x: { type: string }): number => plein.get(x.type)!.reduce((s, [, q]) => s + q, 0);
  /** Les `n` premières unités, dans l'ordre de ce que le meuble garde. */
  const premiers = (type: string, n: number): Record<string, number> => { const r: Record<string, number> = {}; for (const [k, q] of plein.get(type)!) { const p = Math.min(q, n); if (p > 0) r[k] = p; n -= p; } return r; };
  const n = new Map(milieu.map((x) => [x.id, { type: x.type, max: total(x), q: 0, sens: 1 }]));
  while (c.ici()) {
    const { partie } = c.session;
    const e = partie.etat;
    const contenus = new Map([...n].map(([id, x]) => [id, premiers(x.type, x.q)]));
    partie.vivre({ ...e, simulation: { ...e.simulation!, stocks: e.simulation!.stocks.map((s) => (s.objetId !== undefined && contenus.has(s.objetId) ? { ...s, contenu: contenus.get(s.objetId)! } : s)) } });
    c.session.version++;
    for (const x of n.values()) { if (x.q >= x.max) x.sens = -1; else if (x.q <= 0) x.sens = 1; x.q += x.sens; }
    await c.attendre(700);
  }
}
/** Ces meubles, dans les trois rangées : vides en haut, à moitié au milieu, pleins en bas. */
const rangees = (types: readonly string[], marge = 0.9): Situation => ({
  etat: base('rangees'),
  montrer: async (c) => { const l = B.lieux.rangees.flat().filter((x) => types.includes(x.type)); const xs = l.map((x) => x.x); await autour(c, { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: B.lieux.rangees[1]![0]!.y - 0.1 }, Math.max(2.6, (Math.max(...xs) - Math.min(...xs)) / 2 + marge)); void unParUn(c, types); },
});
/** Les coffres, du rang `a` au rang `b` : du pot caché au coffre-fort. */
const coffres = (pieces: number, a: number, b: number, k: number): Situation => ({ etat: base('tresor', pieces), montrer: (c) => { const [p, q] = [B.lieux.coffres[a]!, B.lieux.coffres[b]!]; return autour(c, { x: (p.x + q.x) / 2, y: p.y }, k); } });
const tas = (pieces: number): Situation => ({ etat: base('tas', pieces), montrer: (c) => autour(c, B.lieux.seul, 1.7) });
export const SITUATIONS: Record<string, Situation> = {
  casier: rangees(['casier_vin']),
  tonneaux: rangees(['tonneau', 'tonneau_gros', 'tonneau_robinet']),
  caisse: rangees(['caisse', 'panier']),
  maie: rangees(['coffre_grain', 'table_fromages']),
  viande: rangees(['barre_viande', 'couronne_viande', 'cordes_viande'], 1.7),
  vetements: rangees(['coffre']),
  petits: coffres(46050, 0, 2, 1.3),
  coffrespeu: coffres(4000, 3, 5, 2.6),
  coffresplein: coffres(46050, 3, 5, 2.6),
  sacs: { etat: base('tresor', 46050), montrer: (c) => autour(c, { x: (B.lieux.sacs[0]!.x + B.lieux.sacs[1]!.x) / 2, y: B.lieux.sacs[0]!.y }, 1.5) },
  tas500: tas(500),
  tas5000: tas(5000),
  tas30000: tas(30000),
};
