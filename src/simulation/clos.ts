import type { EtatJeu, ExterieurPose } from '../jeu/contrat';
import { contoursMonde, estAMoi, pieceSous, poseMonde } from '../modele';
import { aire } from '../modele/geometrie';
import { parIdentifiant } from '../modele/index-spatial';
import type { Vec } from '../rendu/contrat';
import type { Boite } from '../rendu/formes';
import { estCouverte, estFait } from './bati';
import { ENCLOS, ETABLE } from './donnees/elevage';
import type { Enclos } from './elevage-etat';
import { type Mur, barrieres } from './grille';
import { memoire } from './monde';
import { plagesNues } from './troncons';

/**
 * Où finit un enclos : on part d'un point et l'on s'étend, par cases d'un demi-mètre, jusqu'à la clôture. Peu importe en combien de traits elle est faite. Un bout
 * que la tempête a couché laisse passer les bêtes, même s'il gêne encore les gens. Rien ne s'enregistre : la réponse se garde tant que rien n'est bâti ni démoli.
 */
const P = ENCLOS.pas;
/** Cases par ligne dans une clé. */
const LARGE = 20_000;
export interface Region {
  /** Clés des cases d'un demi-mètre : `y × LARGE + x`. */
  readonly cases: ReadonlySet<number>;
  /** Leurs milieux, dans l'ordre où on les a trouvées : du point de départ vers la clôture. */
  readonly milieux: readonly Vec[];
  readonly surface: number;
  readonly boite: Boite;
  /** Un portail ou une porte y donne. */
  readonly portail: boolean;
  /** Faux : la clôture est ouverte ; ce sont les quelques mètres autour du point. */
  readonly ferme: boolean;
}
const cleDe = (x: number, y: number): number => Math.floor(y / P) * LARGE + Math.floor(x / P);
export const dansLaRegion = (r: Region, p: Vec): boolean => r.cases.has(cleDe(p.x, p.y));

const coupe = (a: Vec, b: Vec, c: Vec, d: Vec): boolean => {
  const t = (p: Vec, q: Vec, r: Vec): number => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return t(a, b, c) > 0 !== t(a, b, d) > 0 && t(c, d, a) > 0 !== t(c, d, b) > 0;
};
/** Les traits rangés par carrés de 2 m : on ne regarde que ceux d'à côté. */
class Traits {
  private readonly par = new Map<number, Mur[]>();
  constructor(murs: readonly Mur[]) {
    for (const m of murs) {
      const [a, b] = m;
      const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 1));
      const vus = new Set<number>();
      for (let i = 0; i <= n; i++) {
        const [x, y] = [a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n];
        for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) vus.add(Math.floor((y + dy) / 2) * LARGE + Math.floor((x + dx) / 2));
      }
      for (const k of vus) { const l = this.par.get(k); if (l) l.push(m); else this.par.set(k, [m]); }
    }
  }
  arrete(a: Vec, b: Vec): boolean {
    return (this.par.get(Math.floor(a.y / 2) * LARGE + Math.floor(a.x / 2)) ?? []).some(([c, d]) => coupe(a, b, c, d));
  }
}
function etendre(etat: EtatJeu, o: Vec): Region {
  const r = Math.sqrt(ENCLOS.max) * 1.2;
  const { murs, portes } = barrieres(etat, { x0: o.x - r, y0: o.y - r, x1: o.x + r, y1: o.y + r });
  const couches = (etat.simulation?.usure?.degats ?? []).filter((d) => d.genre === 'cloture');
  const debout = couches.length ? murs.flatMap(([a, b]): Mur[] => {
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    return l < 1e-6 ? [] : plagesNues({ a, b }, couches).map(([p, q]): Mur => [{ x: a.x + ((b.x - a.x) * p) / l, y: a.y + ((b.y - a.y) * p) / l }, { x: a.x + ((b.x - a.x) * q) / l, y: a.y + ((b.y - a.y) * q) / l }]);
  }) : murs;
  const traits = new Traits([...debout, ...portes]);
  const seuils = new Traits(portes);
  const depart = { x: (Math.floor(o.x / P) + 0.5) * P, y: (Math.floor(o.y / P) + 0.5) * P };
  const parcourir = (loin: number): Omit<Region, 'ferme'> | null => {
    const cases = new Set([cleDe(depart.x, depart.y)]);
    const milieux: Vec[] = [depart];
    const b = { x0: depart.x, y0: depart.y, x1: depart.x, y1: depart.y };
    let portail = false;
    for (let i = 0; i < milieux.length; i++) {
      const p = milieux[i]!;
      [b.x0, b.y0, b.x1, b.y1] = [Math.min(b.x0, p.x - P / 2), Math.min(b.y0, p.y - P / 2), Math.max(b.x1, p.x + P / 2), Math.max(b.y1, p.y + P / 2)];
      for (const [dx, dy] of [[P, 0], [-P, 0], [0, P], [0, -P]] as const) {
        const q = { x: p.x + dx, y: p.y + dy };
        const k = cleDe(q.x, q.y);
        if (cases.has(k)) continue;
        if (traits.arrete(p, q)) { portail ||= seuils.arrete(p, q); continue; }
        if (loin < Infinity && Math.hypot(q.x - o.x, q.y - o.y) > loin) continue;
        cases.add(k);
        milieux.push(q);
        // Trop grand : ce n'est pas un enclos, c'est la campagne.
        if (milieux.length * P * P > ENCLOS.max) return null;
      }
    }
    return { cases, milieux, surface: Math.round(milieux.length * P * P), boite: b, portail };
  };
  const entier = parcourir(Infinity);
  return entier ? { ...entier, ferme: true } : { ...parcourir(ENCLOS.autour)!, ferme: false };
}
/** Une réponse par point de départ : un enclos n'en change pas. */
const gardees = new Map<string, ReturnType<typeof memoire<Region>>>();
export function regionDe(etat: EtatJeu, o: Vec): Region {
  const cle = `${o.x},${o.y}`;
  let g = gardees.get(cle);
  if (!g) {
    if (gardees.size > 200) gardees.clear();
    gardees.set(cle, (g = memoire<Region>()));
  }
  const s = etat.simulation;
  return g([etat.traces, etat.maisons, etat.enceintes, s?.ouvrages?.bouts, s?.faits, s?.batis, s?.usure?.degats], () => etendre(etat, o));
}
export const enclosSous = (etat: EtatJeu, p: Vec): Enclos | undefined =>
  etat.simulation?.elevage?.enclos.find((e) => Math.abs(e.x - p.x) < 80 && Math.abs(e.y - p.y) < 80 && dansLaRegion(regionDe(etat, e), p));
/** Les objets bâtis de cette sorte, dans l'enclos. La clôture ouverte, ceux des environs : les bêtes retrouvent leur abri. */
export function objetsDeLEnclos(etat: EtatJeu, e: Vec & { surface?: number }, type: string): ExterieurPose[] {
  const r = regionDe(etat, e);
  if (!r.ferme) return etat.exterieurs.filter((x) => x.type === type && Math.hypot(x.x - e.x, x.y - e.y) <= Math.max(ENCLOS.autour, Math.sqrt(e.surface ?? 0)) && estFait(etat, x.id));
  return etat.exterieurs.filter((x) => x.type === type && x.x > r.boite.x0 - 1 && x.x < r.boite.x1 + 1 && x.y > r.boite.y0 - 1 && x.y < r.boite.y1 + 1 && dansLaRegion(r, x) && estFait(etat, x.id));
}

// ───────────── L'étable ─────────────

/** Une pièce couverte où l'on a posé un râtelier, et l'enclos qu'elle touche. Aucun objet à part : c'est une maison dessinée par le joueur (décidé). */
export interface Etable {
  readonly maisonId: string;
  /** Le râtelier, ou les râteliers, de cette pièce. */
  readonly rateliers: readonly string[];
  /** Contours de la pièce, dans le monde, et ses mètres carrés. */
  readonly contours: readonly (readonly Vec[])[];
  readonly surface: number;
}
const etablesVues = memoire<ReadonlyMap<string, readonly Etable[]>>();
const AUCUNE: readonly Etable[] = [];
/** Les étables de chaque enclos, par identifiant d'enclos ; une étable qui en touche deux va au plus ancien. Gardées tant que rien n'est bâti ni démoli. */
function etables(etat: EtatJeu, enclos: readonly Enclos[]): ReadonlyMap<string, readonly Etable[]> {
  const s = etat.simulation;
  return etablesVues([etat.meubles, etat.maisons, etat.traces, etat.enceintes, s?.ouvrages?.bouts, s?.faits, s?.batis, s?.usure?.degats, enclos.map((e) => `${e.id},${e.x},${e.y},${e.surface}`).join(';')], () => {
    const res = new Map<string, Etable[]>();
    const pieces = new Map<string, { maisonId: string; rateliers: string[]; contours: (readonly Vec[])[]; murs: readonly (readonly Vec[])[] }>();
    for (const f of etat.meubles) {
      if (f.type !== ETABLE.ratelier || f.maisonId === null || !estFait(etat, f.id)) continue;
      const h = parIdentifiant(etat.maisons).get(f.maisonId);
      const p = h && estCouverte(etat, h) ? pieceSous(etat, poseMonde(etat, f)) : null;
      if (!h || p?.maison.id !== h.id) continue;
      const salle = p.piece.salle ?? p.piece.id;
      const la = pieces.get(`${h.id}/${salle}`);
      if (la) { la.rateliers.push(f.id); continue; }
      const murs = contoursMonde(h);
      pieces.set(`${h.id}/${salle}`, { maisonId: h.id, rateliers: [f.id], contours: murs.filter((_, i) => (h.pieces[i]!.salle ?? h.pieces[i]!.id) === salle), murs });
    }
    for (const { murs, contours, ...x } of pieces.values()) {
      const e = enclos.find((q) => touche(regionDe(etat, q), q, murs));
      if (e) res.set(e.id, [...(res.get(e.id) ?? []), { ...x, contours, surface: contours.reduce((n, c) => n + Math.abs(aire(c)), 0) }]);
    }
    return res;
  });
}
/** L'un de ces murs longe-t-il l'enclos ? La clôture ouverte, on regarde autour : les bêtes retrouvent leur abri. */
function touche(r: Region, e: Pick<Enclos, 'x' | 'y' | 'surface'>, murs: readonly (readonly Vec[])[]): boolean {
  const loin = ETABLE.touche;
  return murs.some((c) => c.some((a, i) => {
    const b = c[(i + 1) % c.length]!;
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (!r.ferme) return Math.hypot((a.x + b.x) / 2 - e.x, (a.y + b.y) / 2 - e.y) <= Math.max(ENCLOS.autour, Math.sqrt(e.surface)) + 1;
    const n = Math.max(1, Math.ceil(l / 0.5));
    for (let k = 0; k <= n; k++) for (const d of [-loin, -0.45, 0.45, loin]) if (l > 0 && dansLaRegion(r, { x: a.x + ((b.x - a.x) * k) / n - ((b.y - a.y) / l) * d, y: a.y + ((b.y - a.y) * k) / n + ((b.x - a.x) / l) * d })) return true;
    return false;
  }));
}
export const etablesDe = (etat: EtatJeu, enclosId: string, enclos: readonly Enclos[] = etat.simulation?.elevage?.enclos ?? []): readonly Etable[] => (etat.meubles.some((f) => f.type === ETABLE.ratelier) ? etables(etat, enclos).get(enclosId) : undefined) ?? AUCUNE;
/** L'enclos que sert ce râtelier. */
export const enclosDuRatelier = (etat: EtatJeu, id: string): Enclos | undefined => etat.simulation?.elevage?.enclos.find((e) => etablesDe(etat, e.id).some((x) => x.rateliers.includes(id)));

export const enclosDeLObjet = (etat: EtatJeu, id: string): Enclos | undefined => { const x = parIdentifiant(etat.exterieurs).get(id); return x && enclosSous(etat, x); };

export interface Candidat { possible: boolean; surface: number; raison?: string }
/** Ce point est-il au milieu d'une clôture fermée ? Null : rien ne l'entoure, on n'en parle pas. */
export function candidat(etat: EtatJeu, p: Vec): Candidat | null {
  if (!etat.simulation?.elevage || pieceSous(etat, p) || enclosSous(etat, p)) return null;
  const r = regionDe(etat, p);
  if (!r.ferme) return null;
  const non = (raison: string): Candidat => ({ possible: false, surface: r.surface, raison });
  if (r.surface < ENCLOS.min) return non(`C’est trop petit pour des bêtes : il faut au moins ${ENCLOS.min} m².`);
  if (r.milieux.some((c) => !estAMoi(etat, c.x, c.y))) return non('Une part de cet enclos n’est pas à toi : achète d’abord ce terrain.');
  if (!r.portail) return non('Il faut un portail pour y entrer : pose-en un dans la clôture.');
  return { possible: true, surface: r.surface };
}
