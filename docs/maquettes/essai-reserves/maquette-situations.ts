import type { EtatJeu } from './jeu/contrat';
import type { Session } from './jeu/interface/session';
import { deserialiser } from './modele';
import brutes from './maquette-bases.json';

/** L'essai des réserves et de l'or : le jeu en ligne à gauche, celui du lot 6 à droite, avec les mêmes meubles et les mêmes contenus. */
interface Aide { session: Session; attendre(ms: number): Promise<void>; ici(): boolean }
export interface Situation { etat?(e: EtatJeu): EtatJeu; montrer(c: Aide): Promise<unknown> }
type P = { x: number; y: number };
const B = brutes as unknown as { lieux: { rangees: (P & { type: string })[][]; coffres: P[]; tas: P; sacs: P[]; seul: P }; rangees: string; tresor: string; tas: string };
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
/** Ces meubles, dans les trois rangées : vides en haut, à moitié au milieu, pleins en bas. */
const rangees = (types: readonly string[], marge = 0.9): Situation => ({
  etat: base('rangees'),
  montrer: (c) => { const l = B.lieux.rangees.flat().filter((x) => types.includes(x.type)); const xs = l.map((x) => x.x); return autour(c, { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: B.lieux.rangees[1]![0]!.y - 0.1 }, Math.max(2.6, (Math.max(...xs) - Math.min(...xs)) / 2 + marge)); },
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
