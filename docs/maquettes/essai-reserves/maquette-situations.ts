import type { EtatJeu } from './jeu/contrat';
import type { Session } from './jeu/interface/session';
import { deserialiser } from './modele';
import { ordonner } from './simulation';
import brutes from './maquette-bases.json';

/** L'essai des réserves et de l'or : le jeu en ligne à gauche, celui du lot 6 à droite, avec les mêmes meubles et les mêmes contenus. */
interface Aide { session: Session; attendre(ms: number): Promise<void>; ici(): boolean }
export interface Situation { etat?(e: EtatJeu): EtatJeu; montrer(c: Aide): Promise<unknown> }
type P = { x: number; y: number };
const B = brutes as unknown as { lieux: { rangees: (P & { type: string; id: string; quoi: Record<string, number> })[][]; coffres: (P & { id: string; garde: number; bijoux: Record<string, number> })[]; tas: P; sacs: P[]; seul: P }; rangees: string; tresor: string; tas: string };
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
type Sim = NonNullable<EtatJeu['simulation']>;
/** Change la partie que l'on regarde, sans y toucher autrement. */
function changer(c: Aide, f: (s: Sim) => Partial<Sim>): void { const { partie } = c.session; const e = partie.etat; partie.vivre({ ...e, simulation: { ...e.simulation!, ...f(e.simulation!) } }); c.session.version++; }
/** L'or monte de `a` à `b` pièces, puis redescend, tant que l'on regarde ; plus vite quand il y en a beaucoup. */
async function orQuiMonte(c: Aide, a: number, b: number): Promise<void> {
  for (let k = 0; c.ici(); k = (k + 1) % 80) { const u = k <= 40 ? k / 40 : 2 - k / 40; changer(c, () => ({ pieces: Math.round(a + (b - a) * u * u) })); await c.attendre(280); }
}
const C = B.lieux.coffres;
/** Ce que tiennent les coffres plus petits que celui-ci : ils se remplissent d'abord. */
const avant = (k: number): number => C.slice(0, k).reduce((s, x) => s + x.garde, 0);
/** Les coffres du rang `p` au rang `q`, du pot caché au coffre-fort, pendant que l'or monte. */
const coffres = (p: number, q: number, k: number): Situation => ({ etat: base('tresor', avant(p)), montrer: async (c) => { await autour(c, { x: (C[p]!.x + C[q]!.x) / 2, y: C[p]!.y }, k); void orQuiMonte(c, avant(p), avant(q + 1)); } });
/** Les bijoux entrent dans le coffre clouté un par un, puis en ressortent. */
async function bijouxUnParUn(c: Aide): Promise<void> {
  const x = C[4]!;
  const tous = Object.keys(x.bijoux);
  for (let n = 0, sens = 1; c.ici(); n += sens) {
    changer(c, (s) => ({ stocks: s.stocks.map((y) => (y.objetId === x.id ? { ...y, contenu: Object.fromEntries(tous.slice(0, n).map((b) => [b, 1])) } : y)) }) as Partial<Sim>);
    if (n >= tous.length) sens = -1; else if (n <= 0) sens = 1;
    await c.attendre(900);
  }
}
const PAR_TERRE = ['bijoux_couronne', 'bijoux_collier_argent', 'diamant', 'bijoux_bracelet_or'];
/** Quatre bijoux par terre, un coffre presque vide : ton personnage les porte un par un. */
async function porter(c: Aide): Promise<void> {
  const x = C[4]!;
  const sol = (i: number): string => `sol-essai-${i}`;
  changer(c, (s) => ({
    stocks: [...s.stocks.map((y) => (y.objetId === x.id ? { ...y, contenu: {} } : y)), ...PAR_TERRE.map((b, i) => ({ id: sol(i), genre: 'sol' as const, x: x.x - 1.6 + i * 0.7, y: x.y + 2.2, contenu: { [b]: 1 } }))],
    personnes: s.personnes.map((p) => (p.statut === 'joueur' ? { ...p, x: x.x - 2, y: x.y + 1.2, chemin: [] } : p)),
  }) as Partial<Sim>);
  c.session.partie.reglerVitesse(1);
  for (let i = 0; i < PAR_TERRE.length && c.ici(); i++) {
    await c.attendre(700);
    const { partie } = c.session;
    const vers = partie.etat.simulation!.stocks.find((y) => y.objetId === x.id);
    const r = vers && ordonner(partie.etat, 'joueur', { genre: 'porter', ressource: PAR_TERRE[i], de: sol(i), vers: vers.id, quantite: 1 } as never);
    if (!r?.ok) return;
    partie.vivre(r.etat);
    c.session.version++;
    for (let k = 0; k < 60 && c.ici() && !(partie.etat.simulation!.stocks.find((y) => y.objetId === x.id)?.contenu as Record<string, number> | undefined)?.[PAR_TERRE[i]!]; k++) await c.attendre(250);
  }
}
export const SITUATIONS: Record<string, Situation> = {
  casier: rangees(['casier_vin']),
  tonneaux: rangees(['tonneau', 'tonneau_gros', 'tonneau_robinet']),
  caisse: rangees(['caisse', 'panier']),
  maie: rangees(['coffre_grain', 'table_fromages']),
  viande: rangees(['barre_viande', 'couronne_viande', 'cordes_viande'], 1.7),
  vetements: rangees(['coffre']),
  petits: coffres(0, 2, 1.3),
  grands: coffres(3, 5, 2.6),
  sacs: { etat: base('tresor', avant(6)), montrer: async (c) => { await autour(c, { x: (B.lieux.sacs[0]!.x + B.lieux.sacs[1]!.x) / 2, y: B.lieux.sacs[0]!.y }, 1.5); void orQuiMonte(c, avant(6), avant(6) + 3000); } },
  tas: { etat: base('tas', 0), montrer: async (c) => { await autour(c, B.lieux.seul, 1.9); void orQuiMonte(c, 0, 30000); } },
  bijoux: { etat: base('tresor', avant(5) - 300), montrer: async (c) => { await autour(c, C[4]!, 1.1); void bijouxUnParUn(c); } },
  porter: { etat: base('tresor', avant(5) - 300), montrer: async (c) => { await autour(c, { x: C[4]!.x - 0.3, y: C[4]!.y + 1.1 }, 2.2); void porter(c); } },
};
