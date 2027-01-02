import { type MateriauSol, SOLS } from '../../donnees/materiaux';
import { COTE_DALLE, type Masque } from '../../jeu/contrat';
import type { SolPeint } from '../../modele/plan';
import { graineTexte } from '../alea';
import type { Env, Vec } from '../contrat';
import { TRAIT, ajouter } from '../encre';
import { assouplir, bordDe, contoursMasque, diagonales } from '../exterieur/dallages';
import { type Boite, boite } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, melanger } from '../palette';

/**
 * Morceaux de sol peints au pinceau dans une pièce, par-dessus son sol de base. La matière seule, ancrée sur le repère de la
 * maison : ajouter une case ne fait bouger aucune planche. Les escaliers de cases deviennent des diagonales, et un fin liseré
 * sépare deux matières. Ni cadre ni motif centré : ils n'ont de sens que pour une pièce entière.
 */
type Ctx = CanvasRenderingContext2D;

interface Plage {
  m: MateriauSol;
  souple: boolean;
  graine: number;
  tours: Vec[][];
  zone: Boite;
}

const D = 1 << 14;
const cle = (x: number, y: number): number => (x + D / 2) * D + y + D / 2;
const casesDe = (s: SolPeint): Set<number> => new Set(s.cases.lignes.flatMap((l, j) => l.flatMap((a, i) => (i % 2 ? [] : Array.from({ length: l[i + 1]! - a }, (_, k) => cle(s.x + a + k, s.y + j))))));

/** Contours de ces cases, en mètres, angles adoucis. */
function contours(cases: ReadonlySet<number>, souple: boolean): Vec[][] {
  const pts = [...cases].map((k) => ({ x: Math.floor(k / D) - D / 2, y: (k % D) - D / 2 }));
  const b = boite(pts);
  const lignes: number[][] = Array.from({ length: b.y1 - b.y0 + 1 }, () => []);
  for (const p of pts.sort((u, v) => u.x - v.x)) {
    const l = lignes[p.y - b.y0]!;
    const x = p.x - b.x0;
    if (l[l.length - 1] === x) l[l.length - 1] = x + 1;
    else l.push(x, x + 1);
  }
  const masque: Pick<Masque, 'lignes'> = { lignes };
  return contoursMasque(masque).map((c) => assouplir(diagonales(c).map((p) => ({ x: (p.x + b.x0) * COTE_DALLE, y: (p.y + b.y0) * COTE_DALLE })), souple ? 0.3 : 0.1, 0.12));
}

function decrire(peints: readonly SolPeint[], graine: number): Plage[] {
  // Terre et gravier d'abord : les matières nettes se posent dessus.
  const liste = peints.flatMap((p) => (SOLS[p.sol] ? [{ m: SOLS[p.sol]!, souple: bordDe(SOLS[p.sol]!) === 'terre', cases: casesDe(p) }] : [])).sort((a, b) => Number(b.souple) - Number(a.souple));
  return liste.filter((p) => p.cases.size).map(({ m, souple, cases }, i) => {
    // Chacune se glisse d'une case sous celles qui viennent après : le sol de base ne perce pas entre deux morceaux.
    const large = new Set(cases);
    for (const k of cases) {
      for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) if (liste.slice(i + 1).some((q) => q.cases.has(k + dx * D + dy))) large.add(k + dx * D + dy);
    }
    const tours = contours(large, souple);
    return { m, souple, graine: graine + (graineTexte(m.id) % 997), tours, zone: boite(tours.flat()) };
  });
}

const connues = new WeakMap<readonly SolPeint[], { graine: number; plages: Plage[] }>();

/** Teinte du liseré : le bois ou la pierre de la matière, sans dorure ni couleur vive. */
function teinteLisere(m: MateriauSol): string {
  const bord = bordDe(m);
  return bord === 'bois' ? assombrir(m.teintes?.[m.teintes.length > 2 ? 2 : 0] ?? m.teinte, 0.2) : bord === 'brique' ? assombrir(m.teinte, 0.2) : melanger(PALETTE.pierreClaire, m.teinte, 0.4);
}

/** Peint les morceaux, découpés au contour de la salle. À appeler après son sol de base, avant les ombres du pied des murs. */
export function peindreMorceaux(ctx: Ctx, contour: readonly Vec[], peints: readonly SolPeint[], graine: number, env: Env | undefined, matiere: (ctx: Ctx, m: MateriauSol, zone: Boite, graine: number, env?: Env) => void): void {
  if (!peints.length) return;
  let connu = connues.get(peints);
  if (connu?.graine !== graine) connues.set(peints, (connu = { graine, plages: decrire(peints, graine) }));
  ctx.save();
  ctx.beginPath();
  ajouter(ctx, contour);
  ctx.clip();
  ctx.lineJoin = 'round';
  for (const p of connu.plages) {
    const chemin = (): void => {
      ctx.beginPath();
      for (const t of p.tours) ajouter(ctx, t);
    };
    const trait = (couleur: string, ep: number): void => {
      ctx.strokeStyle = couleur;
      ctx.lineWidth = ep;
      ctx.stroke();
    };
    ctx.save();
    chemin();
    ctx.clip('evenodd');
    matiere(ctx, p.m, p.zone, p.graine, env);
    chemin();
    if (p.souple) for (const l of [0.34, 0.18]) trait(alpha(assombrir(p.m.teinte, 0.5), 0.2), l);
    else {
      // Le liseré est à l'intérieur du morceau ; sa moitié extérieure est coupée.
      trait(alpha(PALETTE.encre, 0.8), 0.13);
      trait(teinteLisere(p.m), 0.105);
      trait(alpha(eclaircir(teinteLisere(p.m), 0.5), 0.45), 0.05);
    }
    ctx.restore();
    chemin();
    trait(p.souple ? alpha(PALETTE.encreDouce, 0.5) : PALETTE.encre, p.souple ? TRAIT.detail : TRAIT.fin);
  }
  ctx.restore();
}
