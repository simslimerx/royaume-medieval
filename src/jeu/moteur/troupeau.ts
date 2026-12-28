import { type Enclos, ELEVAGE, type Etable, type EspeceElevage, type Region, TONTE, type Troupe, dansLaRegion } from '../../simulation';
import { contoursMonde, climatDe, poseMonde } from '../../modele';
import { contient } from '../../modele/geometrie';
import { parIdentifiant } from '../../modele/index-spatial';
import { gene, rayonSauvage, sauvagesPres } from '../../modele/monde';
import { rayonGenant } from '../../modele/regles';
import type { Vec } from '../../rendu/contrat';
import { type BeteDuTroupeau, FICHES_TROUPEAUX } from '../../rendu/elevage/troupeaux';
import type { EtatJeu } from '../contrat';

/**
 * Ce que montrent les troupeaux, en plus de `basse-cour.ts` : quelle bête l'on voit (laineuse ou tondue, grande ou petite), où elle dort dans son étable, par où
 * elle y entre, et celle que l'éleveur a devant lui. Rien ici ne décide de rien.
 */
export interface VueDuTroupeau { nom: BeteDuTroupeau; petit: boolean; rang: number; espece: EspeceElevage }
const PETITS = { mouton: 'agneau', chevre: 'chevreau', cochon: 'porcelet', vache: 'veau' } as const;
type Betail = keyof typeof PETITS;
const estBetail = (e: EspeceElevage): e is Betail => Object.hasOwn(PETITS, e);

/** La toison du k-ième mouton : on en tond un après l'autre, puis la laine repousse. */
function toison(etat: EtatJeu, e: Enclos, t: Troupe, k: number): BeteDuTroupeau {
  const { annee } = climatDe(etat);
  if (t.mue !== annee && e.tonte !== undefined) return k < Math.floor(e.tonte / ELEVAGE.mouton.parAn!.heures! + 1e-6) ? 'tondu' : 'mouton';
  const depuis = t.tondu === undefined ? Infinity : (etat.simulation!.pas - t.tondu) / 1440;
  return depuis < TONTE.mi ? 'tondu' : depuis < TONTE.pleine ? 'mi_laine' : 'mouton';
}
/** Les bêtes de l'enclos, les plus grosses d'abord ; `max` au plus. */
export function betesDuTroupeau(etat: EtatJeu, e: Enclos, max: number): VueDuTroupeau[] {
  const res: VueDuTroupeau[] = [];
  for (const espece of ['vache', 'cochon', 'chevre', 'mouton'] as const) {
    const t = e.troupes.find((x) => x.espece === espece);
    if (!t || !estBetail(espece)) continue;
    for (let k = 0; k < t.adultes && res.length < max; k++) res.push({ nom: espece === 'mouton' ? toison(etat, e, t, k) : espece, petit: false, rang: k, espece });
    const petits = (t.petits ?? []).reduce((n, p) => n + p.nombre, 0);
    for (let k = 0; k < petits && res.length < max; k++) res.push({ nom: PETITS[espece], petit: true, rang: k, espece });
  }
  return res;
}
/** La bête que l'on trait ou que l'on tond en ce moment, et où elle se tient : le flanc vers celui qui s'en occupe. */
export function betesEnMain(etat: EtatJeu, e: Enclos): { espece: EspeceElevage; rang: number; ou: Vec; angle: number } | null {
  if (e.fait === undefined && e.tonte === undefined) return null;
  const p = etat.simulation!.personnes.find((x) => x.activite.genre === 'travailler' && x.activite.etape === 'faire' && (x.activite.cle === `d:elevage/soin/${e.id}` || x.activite.cle === `d:elevage/tonte/${e.id}`));
  if (!p || Math.hypot(p.x - e.x, p.y - e.y) > 1.5) return null;
  const angle = Math.atan2(p.y - e.y, p.x - e.x) + Math.PI / 2;
  if (p.activite.cle!.startsWith('d:elevage/tonte')) return { espece: 'mouton', rang: Math.floor((e.tonte ?? 0) / ELEVAGE.mouton.parAn!.heures! + 1e-6), ou: e, angle };
  const laitiere = (['vache', 'chevre'] as const).find((x) => e.troupes.some((t) => t.espece === x && t.adultes));
  return laitiere ? { espece: laitiere, rang: 0, ou: e, angle } : null;
}

// ───────────── Dans l'étable ─────────────

export interface Place { x: number; y: number; angle: number }
/** Où chacune se couche, par rang dans `betesDuTroupeau` ; celles qui n'y sont pas dorment dehors. `seuil` : par où l'on entre. */
export interface Couchage { maisons: readonly string[]; places: readonly (Place & { maisonId: string; seuil: Vec } | null)[] }
function seuilDe(etat: EtatJeu, x: Etable, r: Region): Vec {
  const h = parIdentifiant(etat.maisons).get(x.maisonId)!;
  const murs = contoursMonde(h);
  for (const o of h.ouvertures) {
    const c = o.type === 'porte' ? murs[h.pieces.findIndex((p) => p.id === o.pieceId)] : undefined;
    if (!c) continue;
    const [a, b] = [c[o.cote % c.length]!, c[(o.cote + 1) % c.length]!];
    const l = Math.max(1e-6, Math.hypot(b.x - a.x, b.y - a.y));
    for (const s of [1, -1]) {
      const p = { x: a.x + (b.x - a.x) * o.position - ((b.y - a.y) / l) * s * 0.9, y: a.y + (b.y - a.y) * o.position + ((b.x - a.x) / l) * s * 0.9 };
      if (dansLaRegion(r, p)) return p;
    }
  }
  // Pas de porte de ce côté-là : le coin d'herbe le plus proche.
  const [k] = x.contours[0]!;
  return r.milieux.reduce((m, p) => (Math.hypot(p.x - k!.x, p.y - k!.y) < Math.hypot(m.x - k!.x, m.y - k!.y) ? p : m));
}
/** Chacune face au râtelier, sans se chevaucher, dans la limite des mètres carrés que comptent les règles. */
export function coucher(etat: EtatJeu, etables: readonly Etable[], r: Region, betes: readonly VueDuTroupeau[]): Couchage {
  const libre = etables.map((x) => x.surface + 1e-6);
  const seuils = etables.map((x) => seuilDe(etat, x, r));
  const la: { k: number; x: number; y: number; demi: Vec }[] = [];
  const reperes = etables.map((x) => x.rateliers.map((id) => poseMonde(etat, parIdentifiant(etat.meubles).get(id)!)));
  // Les règles serrent les plus petites d'abord : ce sont les grosses qui manquent de place.
  const ordre = betes.map((b, i) => ({ b, i, m2: ELEVAGE[b.espece].place / (b.petit ? 2 : 1) })).sort((a, b) => a.m2 - b.m2 || a.i - b.i);
  const loges = new Set<number>();
  const ou = new Map<number, number>();
  for (const { i, m2 } of ordre) { const k = libre.findIndex((x) => x >= m2); if (k >= 0) { libre[k]! -= m2; loges.add(i); ou.set(i, k); } }
  const places = betes.map((b, i): Couchage['places'][number] => {
    if (!loges.has(i)) return null;
    const k = ou.get(i)!;
    const e = etables[k]!;
    const f = FICHES_TROUPEAUX[b.nom];
    const demi = { x: Math.max(0.26, f.large * f.longueur * 1.15), y: f.longueur * 0.52 };
    for (const q of reperes[k]!) {
      const [cos, sin] = [Math.cos(q.angle), Math.sin(q.angle)];
      const monde = (x: number, y: number): Vec => ({ x: q.x + x * cos - y * sin, y: q.y + x * sin + y * cos });
      for (let y = 0.35 + demi.y; y < 9; y += 0.3) for (let n = 0; n < 120; n++) {
        const x = Math.ceil(n / 2) * (n % 2 ? 0.2 : -0.2);
        if (la.some((o) => o.k === k && Math.abs(o.x - x) < o.demi.x + demi.x && Math.abs(o.y - y) < o.demi.y + demi.y)) continue;
        if (![[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([a, c]) => { const p = monde(x + a! * (demi.x + 0.12), y + c! * (demi.y + 0.05)); return e.contours.some((w) => contient(w, p)); })) continue;
        la.push({ k, x, y, demi });
        return { ...monde(x, y), angle: q.angle - Math.PI / 2, maisonId: e.maisonId, seuil: seuils[k]! };
      }
    }
    // Vraiment serrées : elle se glisse entre deux autres.
    const c = e.contours[0]!;
    const m = { x: c.reduce((n, p) => n + p.x, 0) / c.length, y: c.reduce((n, p) => n + p.y, 0) / c.length };
    return { ...m, angle: i, maisonId: e.maisonId, seuil: seuils[k]! };
  });
  return { maisons: etables.map((x) => x.maisonId), places };
}
/** Ce que les grosses bêtes contournent dans l'enclos : arbres, rochers, meule, chariot. Des ronds, avec leur rayon. */
export function obstaclesDe(etat: EtatJeu, r: Region): (Vec & { r: number })[] {
  const b = r.boite;
  const dedans = (p: Vec): boolean => p.x > b.x0 && p.x < b.x1 && p.y > b.y0 && p.y < b.y1;
  return [
    ...etat.exterieurs.filter(dedans).map((e) => ({ x: e.x, y: e.y, r: rayonGenant(e) })),
    ...sauvagesPres(etat, b).filter((s) => gene(s) && dedans(s)).map((s) => ({ x: s.x, y: s.y, r: rayonSauvage(s) })),
  ].filter((o) => o.r > 0.1);
}
/** Où grandit le tas de fumier : contre l'étable, à l'écart de sa porte ; sinon dans un coin. */
export function placeDuTas(r: Region, e: Vec, obstacles: readonly (Vec & { r: number })[], etable?: { contours: Etable['contours']; seuil: Vec }): Vec {
  const [but, seuil] = etable ? [etable.contours[0]![0]!, etable.seuil] : [{ x: r.boite.x0, y: r.boite.y0 }, e];
  const bonnes = r.milieux.filter((p) => obstacles.every((o) => Math.hypot(p.x - o.x, p.y - o.y) > o.r + 1) && Math.hypot(p.x - seuil.x, p.y - seuil.y) > 2.4 && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => dansLaRegion(r, { x: p.x + a! * 0.95, y: p.y + b! * 0.95 })));
  return (bonnes.length ? bonnes : r.milieux).reduce((m, p) => (Math.hypot(p.x - but.x, p.y - but.y) < Math.hypot(m.x - but.x, m.y - but.y) ? p : m));
}
