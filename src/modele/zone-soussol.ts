import { COTE_DALLE, type EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { boite } from '../rendu/formes';
import { rangees, blocs, nettoyer } from './contour';
import { contoursMonde, numeros } from './etat';
import { etageDe, planDuNiveau } from './etages-maison';
import { contient, projeter, versLocal, versMonde } from './geometrie';
import { conclure, fondre, prendre } from './murs';
import { piecesSansEntree, poserOuverture } from './ouvertures-murs';
import { type Niveau, type PlanMaison, type PlanMurs, estEnMurs, segmentsMur } from './plan';
import { estEntame, refusIci } from './sous-sol-terrain';
import { type Faute, type ResultatDetaille, echec } from './resultat';
import { type Carreaux, MONDE, caseDe, centreCase, cleCase, lireCarreaux, transposer } from './sols-dedans';

/**
 * La zone que l'on choisit sous une maison : on la peint avec l'outil Sol, et le jeu dresse les murs autour. On creuse, puis viennent les murs et le
 * plancher (`simulation/sous-sols.ts`). Tracer les murs un à un marche aussi.
 */
export const RAISONS_ZONE = {
  petite: 'Cette zone est trop petite : il faut au moins un mètre de large.',
  loin: 'Il faut d’abord un escalier ou une échelle qui descend.',
} as const;

const plusDe = (l: Iterable<string>): string | undefined => { const m = new Map<string, number>(); for (const s of l) m.set(s, (m.get(s) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0]; };
/** Le mur des pièces déjà là ; à défaut, le même qu'en bas. */
function murDe(h: PlanMaison, n: number): string {
  const metres = new Map<string, number>();
  for (const p of [planDuNiveau(h, n), planDuNiveau(h, 0)]) {
    for (const s of p ? segmentsMur(p) : []) if (s.type === 'exterieur' && !s.genre) metres.set(s.mur, (metres.get(s.mur) ?? 0) + Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y));
    if (metres.size) break;
  }
  return [...metres].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'pierre';
}

type Salles = { m: PlanMurs; id: string; plan: PlanMaison }[];
/** Les pièces d'un plan, chacune avec tous ses morceaux. */
const sallesDe = (l: readonly PlanMaison[]): Salles => l.flatMap((m) => (estEnMurs(m) ? [...new Set(m.pieces.map((p) => p.id))].map((id) => ({ m, id, plan: { ...m, pieces: m.pieces.filter((p) => p.id === id) } })) : []));
const COTES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const a = (k: number, x: number, y: number): number => { const c = caseDe(k); return cleCase(c.x + x, c.y + y); };
/** Ce que le doigt et le pinceau rond laissent au bord : un retrait d'une case, sur trois mètres au plus, se remplit. Un vrai décrochement reste. */
function carrer(s: ReadonlySet<number>, libre: (k: number) => boolean): Set<number> {
  const r = new Set(s);
  for (let tour = 0; tour < 4; tour++) {
    const neuves = new Set<number>();
    for (const k0 of r) for (const [dx, dy] of COTES) {
      // `k` : le retrait, contre la zone du côté (−dx, −dy). On part du bout qui touche une case avancée, et l'on suit le bord.
      const k = a(k0, dx, dy);
      if (r.has(k)) continue;
      for (const t of [1, -1]) {
        const [tx, ty] = [dy * t, dx * t];
        const bout = a(k, -tx, -ty);
        if (!r.has(bout) || r.has(a(bout, dx, dy))) continue;
        const rang: number[] = [];
        for (let q = k; !r.has(q) && r.has(a(q, -dx, -dy)) && rang.length <= 6; q = a(q, tx, ty)) rang.push(q);
        if (rang.length <= 6 && rang.every(libre)) for (const q of rang) neuves.add(q);
      }
    }
    if (!neuves.size) break;
    for (const k of neuves) r.add(k);
  }
  return r;
}

/** La vue d'un sous-sol, ce qu'on y a peint hors des pièces devenu de nouvelles pièces ; la même s'il n'y a rien de peint. */
export function zoneEnPieces(etat: EtatJeu, n: Niveau, vue: EtatJeu): { vue: EtatJeu } | Faute {
  if (n >= 0 || !vue.dallages?.length) return { vue };
  const peints: Carreaux = new Map(vue.dallages.flatMap((d) => [...lireCarreaux([{ sol: d.sol, x: 0, y: 0, cases: d.cases }])]));
  const milieu = (k: number): Vec => { const c = caseDe(k); return centreCase(c.x, c.y); };
  // À qui est la zone : la maison à qui elle touche, ou la plus proche de celles qui ont ce sous-sol.
  const tous = [...peints.keys()].map(milieu);
  const centre = { x: tous.reduce((s, p) => s + p.x, 0) / tous.length, y: tous.reduce((s, p) => s + p.y, 0) / tous.length };
  const loin = (h: PlanMaison): number => Math.min(...planDuNiveau(h, 0)!.pieces.flatMap((p) => p.contour).map((c) => versMonde(h, c)).map((c) => Math.hypot(c.x - centre.x, c.y - centre.y)));
  const h = etat.maisons.filter((x) => etageDe(x, n)).sort((x, y) => loin(x) - loin(y))[0];
  if (!h) return { raison: RAISONS_ZONE.loin };
  const { dallages: _d, ...nue } = vue;
  const siennes = (e: EtatJeu): PlanMaison[] => e.maisons.filter((m) => m.id === h.id || !etat.maisons.some((x) => x.id === m.id));
  const casesDe = (plan: PlanMaison): Set<number> => {
    const l = plan.pieces.map((p) => p.contour.map((c) => versLocal(h, versMonde(plan, c))));
    const r = new Set<number>();
    for (const c of l) { const b = boite(c); for (let y = Math.floor(b.y0 / COTE_DALLE); y < b.y1 / COTE_DALLE; y++) for (let x = Math.floor(b.x0 / COTE_DALLE); x < b.x1 / COTE_DALLE; x++) if (contient(c, centreCase(x, y), 0.02)) r.add(cleCase(x, y)); }
    return r;
  };
  const la = sallesDe(siennes(nue)).map((s) => ({ ...s, cases: casesDe(s.plan), entamee: estEntame(etat, n, s.plan) }));
  const dedans = new Set(la.flatMap((s) => [...s.cases]));
  const creusable = (k: number): boolean => refusIci(etat, n, versMonde(h, milieu(k)), h.id) === null;
  const ici = transposer(peints, MONDE, h);
  const forme = nettoyer(new Set(ici.keys()), new Set(), (k) => dedans.has(k));
  for (const k of [...forme]) if (!ici.has(k) && !creusable(k)) forme.delete(k);
  if (!forme.size) return { raison: RAISONS_ZONE.petite, zone: [tous[0]!] };
  let e: EtatJeu = nue;
  const mur = murDe(h, n);
  const refaites = new Set<string>();
  // Une pièce que l'on n'a pas encore creusée, et que la zone touche : c'est la même zone, choisie en plusieurs traits.
  const reste = new Set(forme);
  for (const s of la) if (!s.entamee) for (const k of s.cases) reste.add(k);
  for (const b0 of blocs(reste)) {
    if (![...b0].some((k) => forme.has(k))) continue;
    const fondues = la.filter((s) => !s.entamee && [...s.cases].some((k) => b0.has(k)));
    const fixes = new Set(la.filter((s) => !fondues.includes(s)).flatMap((s) => [...s.cases]));
    const b = carrer(b0, (k) => !fixes.has(k) && creusable(k));
    const sol = plusDe([...b].flatMap((k) => ici.get(k) ?? [])) ?? 'bois';
    const r = dresser(e, h, b, fixes, new Set(fondues.map((s) => s.id)), { mur, sol });
    if ('raison' in r) return r;
    e = r.etat;
    for (const s of fondues) refaites.add(s.id);
  }
  return { vue: avecPortes(e, new Set(la.map((s) => s.id).filter((id) => !refaites.has(id)))) };
}
/** Dresse d'un coup les murs d'une forme (cases, dans le repère de `h`), à la place de ceux des pièces `fondues`. */
function dresser(etat: EtatJeu, h: PlanMaison, b: ReadonlySet<number>, fixes: ReadonlySet<number>, fondues: ReadonlySet<string>, { mur, sol }: { mur: string; sol: string }): { etat: EtatJeu } | Faute {
  const num = numeros(etat);
  const contour = [...b].map((k) => { const c = caseDe(k); return versMonde(h, centreCase(c.x, c.y)); });
  const pres = (m: PlanMaison): boolean => m.pieces.some((p) => fondues.has(p.id)) || contoursMonde(m).some((c) => contour.some((q) => contient(c, q, COTE_DALLE * 1.5)));
  const anciens = etat.maisons.filter(pres);
  const pris: PlanMurs[] = [];
  for (const m of anciens) { const p = prendre(etat, num, m); if ('ok' in p) return { raison: p.raison }; pris.push(p); }
  const mid = pris.length ? '' : num.id('maison');
  const avant: PlanMurs = pris.length ? fondre(pris) : { id: mid, x: h.x, y: h.y, angle: h.angle, toit: h.toit, graine: num.graine(mid), pieces: [], ouvertures: [], coins: [], murs: [], salles: [] };
  const garde = new Set(avant.salles.filter((s) => !fondues.has(s.id)).flatMap((s) => s.murs));
  const otes = new Set(avant.salles.filter((s) => fondues.has(s.id)).flatMap((s) => s.murs).filter((id) => !garde.has(id)));
  const coinDe = new Map(avant.coins.map((c) => [c.id, c]));
  const murs = avant.murs.filter((m) => !otes.has(m.id));
  const neufs: { id: string; a: Vec; b: Vec }[] = [];
  const coins = [...avant.coins];
  const lesMurs = murs.map((m) => [m.a, m.b].map((c) => versLocal(h, versMonde(avant, coinDe.get(c)!))) as [Vec, Vec]);
  for (const l of rangees(b, (k) => fixes.has(k), lesMurs, [])) {
    const pts = l.map((p) => versLocal(avant, versMonde(h, p)));
    const ids = pts.map((p, i) => { if (i && i === pts.length - 1 && Math.hypot(p.x - pts[0]!.x, p.y - pts[0]!.y) < 1e-6) return ''; const id = num.id('coin'); coins.push({ id, x: p.x, y: p.y }); return id; });
    for (let i = 1; i < pts.length; i++) { const id = num.id('mur'); murs.push({ id, a: ids[i - 1]!, b: ids[i] || ids[0]!, materiau: mur }); neufs.push({ id, a: pts[i - 1]!, b: pts[i]! }); }
  }
  // Une porte déjà posée reste où elle est, s'il y a encore un mur là.
  const ouvertures = avant.ouvertures.flatMap((o) => {
    if (!o.murId || !otes.has(o.murId)) return [o];
    const m = avant.murs.find((x) => x.id === o.murId)!;
    const [p, q] = [coinDe.get(m.a)!, coinDe.get(m.b)!];
    const t = o.surMur ?? 0.5;
    const ou = { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
    const sur = neufs.map((x) => ({ x, e: projeter(ou, x.a, x.b) })).find(({ e }) => e.d < 0.05);
    return sur ? [{ ...o, murId: sur.x.id, surMur: sur.e.t }] : [];
  });
  const servis = new Set(murs.flatMap((m) => [m.a, m.b]));
  const r = conclure({ etat, n: num, anciens, avant, voulu: { ...avant, coins: coins.filter((c) => servis.has(c.id)), murs, ouvertures }, ferme: true, sol });
  return r.ok ? { etat: r.etat } : { raison: r.raison, ...(r.zone && { zone: r.zone }) };
}
/** Une pièce neuve contre une pièce déjà creusée : une porte entre les deux, sans quoi personne n'y entrerait. */
function avecPortes(recu: EtatJeu, deja: ReadonlySet<string>): EtatJeu {
  let e = recu;
  for (const m of e.maisons) for (const { pieceId, proposition: q } of piecesSansEntree(e, m.id)) {
    const cloison = q && segmentsMur(e.maisons.find((x) => x.id === m.id)!).some((s) => s.murId === q.murId && s.type === 'cloison');
    if (!cloison || deja.has(pieceId)) continue;
    const r = poserOuverture(e, { ...q, style: 'porte_planches' });
    if (r.ok) e = r.etat;
  }
  return e;
}
/** Le même refus, pour qui rend un résultat. */
export const zoneRefusee = (f: Faute): ResultatDetaille => echec(f.raison, f.zone);
