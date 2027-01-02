import type { EtatJeu } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { rangees, blocs, nettoyer } from './contour';
import { etageDe, planDuNiveau } from './etages-maison';
import { contient, versLocal, versMonde } from './geometrie';
import { poserMur } from './murs';
import { piecesSansEntree, poserOuverture } from './ouvertures-murs';
import { type Niveau, type PlanMaison, contoursExterieurs, segmentsMur } from './plan';
import { type Faute, type ResultatDetaille, echec } from './resultat';
import { type Carreaux, MONDE, caseDe, centreCase, lireCarreaux, transposer } from './sols-dedans';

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

/** La vue d'un sous-sol, ce qu'on y a peint hors des pièces devenu de nouvelles pièces ; la même s'il n'y a rien de peint. */
export function zoneEnPieces(etat: EtatJeu, n: Niveau, vue: EtatJeu): { vue: EtatJeu } | Faute {
  if (n >= 0 || !vue.dallages?.length) return { vue };
  const peints: Carreaux = new Map(vue.dallages.flatMap((d) => [...lireCarreaux([{ sol: d.sol, x: 0, y: 0, cases: d.cases }])]));
  const milieu = (k: number): Vec => { const c = caseDe(k); return centreCase(c.x, c.y); };
  // À qui est la zone : la maison à qui elle touche, ou la plus proche de celles qui ont ce sous-sol.
  const tous = [...peints.keys()].map(milieu);
  const centre = { x: tous.reduce((s, p) => s + p.x, 0) / tous.length, y: tous.reduce((s, p) => s + p.y, 0) / tous.length };
  const loin = (h: PlanMaison): number => Math.min(...planDuNiveau(h, 0)!.pieces.flatMap((p) => p.contour).map((c) => versMonde(h, c)).map((c) => Math.hypot(c.x - centre.x, c.y - centre.y)));
  const h = etat.maisons.filter((x) => etageDe(x, n)).sort((a, b) => loin(a) - loin(b))[0];
  if (!h) return { raison: RAISONS_ZONE.loin };
  const { dallages: _d, ...nue } = vue;
  const la = vue.maisons.filter((m) => m.id === h.id || !etat.maisons.some((x) => x.id === m.id)).map((m) => ({ ...m }));
  const contours = la.flatMap((m) => m.pieces.map((p) => p.contour.map((c) => versLocal(h, versMonde(m, c)))));
  const dedans = (k: number): boolean => contours.some((c) => contient(c, milieu(k), 0.02));
  const murs = la.flatMap((m) => contoursExterieurs(segmentsMur(m)).flatMap((c) => c.map((a, i) => [versLocal(h, versMonde(m, a)), versLocal(h, versMonde(m, c[(i + 1) % c.length]!))] as const)));
  const ici = transposer(peints, MONDE, h);
  const forme = nettoyer(new Set(ici.keys()), new Set(), dedans);
  if (!forme.size) return { raison: RAISONS_ZONE.petite, zone: [tous[0]!] };
  let e: EtatJeu = nue;
  const mur = murDe(h, n);
  for (const b of blocs(forme)) {
    const sol = plusDe([...b].flatMap((k) => ici.get(k) ?? [])) ?? 'bois';
    for (const l of rangees(b, dedans, murs, [])) for (let i = 1; i < l.length; i++) {
      const r: ResultatDetaille = poserMur(e, versMonde(h, l[i - 1]!), versMonde(h, l[i]!), { mur, sol });
      if (!r.ok) return { raison: r.raison, ...(r.zone && { zone: r.zone }) };
      e = r.etat;
    }
  }
  return { vue: avecPortes(vue, e) };
}
/** Une pièce neuve contre une pièce déjà là : une porte entre les deux, sinon personne n'y entrerait. */
function avecPortes(avant: EtatJeu, e: EtatJeu): EtatJeu {
  const la = new Set(avant.maisons.flatMap((m) => m.pieces.map((p) => p.id)));
  for (const m of e.maisons) for (const { pieceId, proposition: q } of piecesSansEntree(e, m.id)) {
    const cloison = q && segmentsMur(e.maisons.find((x) => x.id === m.id)!).some((s) => s.murId === q.murId && s.type === 'cloison');
    if (!cloison || la.has(pieceId)) continue;
    const r = poserOuverture(e, { ...q, style: 'porte_planches' });
    if (r.ok) e = r.etat;
  }
  return e;
}
/** Le même refus, pour qui rend un résultat. */
export const zoneRefusee = (f: Faute): ResultatDetaille => echec(f.raison, f.zone);
