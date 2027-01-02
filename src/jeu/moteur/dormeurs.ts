import { MEUBLES } from '../../donnees/meubles';

import { parIdentifiant } from '../../modele/index-spatial';
import { sorteRiche } from '../../donnees/richesses-meubles';
import { LIT_DU_BAS, LIT_DU_HAUT } from '../../rendu/personnages/usages';
import { PALETTE } from '../../rendu/palette';
import { type OptionsPersonne, type Personne, dansLeMonde, dessinerCouverture, dessinerPersonne, usagesDe } from '../../rendu/personnages';
import type { EtatJeu, MeublePose } from '../contrat';

type Ctx = CanvasRenderingContext2D;

/**
 * Ceux qui dorment. La simulation donne la place du lit ou de la hutte ; ici, la tête va sur l'oreiller et la couverture par-dessus.
 */

/** Un lit occupé, dans son repère : tout ce qu'il faut pour peindre un dormeur et sa couverture. */
export interface Lit {
  l: number;
  h: number;
  couleur: string;
  /** Place de celui-ci, puis celles de tous ceux qui partagent le lit. */
  x: number;
  y: number;
  angle: number;
  tous: readonly number[];
  /** Dans des lits superposés : en haut, ou en bas, à moitié caché par l'autre. */
  etage?: 'haut' | 'bas';
}

const LAINE = '#8a5a4c';
/** Teinte de la couverture, par modèle : celle que montre le lit vide. */
const COUVERTURES: Readonly<Record<string, readonly string[]>> = {
  lit_planches: [LAINE, '#7d7a74', '#8f7354'],
  lit_bois: [PALETTE.tissuRouge, PALETTE.tissuVert, PALETTE.tissuBleu],
  lit_sculpte: ['#6b3a55', '#2f6b52', '#2f4470'],
  lit_colonnes: ['#a0503a', PALETTE.tissuVert, PALETTE.tissuBleu],
  lit_rideaux: ['#a2343c', '#7f9a76', '#7f9fbd'],
  lit_courtines: ['#2f5a45', '#8e2436', '#5d3f78'],
  baldaquin: [PALETTE.tissuRouge, PALETTE.tissuBleu, PALETTE.tissuVert],
  baldaquin_dore: ['#2c4b8c', '#7a2447', '#2f7a58'],
};
/** Lits superposés, par richesse : la couverture du haut, celle du bas. */
const SUPERPOSES = [['#8c7a5c', '#7d6c52'], ['#a8362f', '#33608c'], ['#a8362f', '#33608c'], ['#5b2352', '#1f4f4a']] as const;

export interface Couchable {
  x: number;
  y: number;
  angle?: number;
  dessin: OptionsPersonne;
  meubleId?: string;
  abri?: string;
}

const litDe = (m: MeublePose, rang: number, combien: number): Lit | null => {
  const f = MEUBLES[m.type];
  const places = usagesDe(m.type).filter((u) => u.ordre === 'couverture');
  const p = places[rang % Math.max(1, places.length)];
  if (!f || !p) return null;
  const riche = sorteRiche(m.type);
  if (riche) { const bas = rang % 2; return { l: 0.94, h: f.h, couleur: SUPERPOSES[riche.richesse][bas]!, x: p.x, y: p.y, angle: p.angle, tous: [p.x], etage: bas ? 'bas' : 'haut' }; }
  const teintes = COUVERTURES[m.type];
  return { l: f.l, h: f.h, couleur: m.teinte ?? teintes?.[m.modele % teintes.length] ?? LAINE, x: p.x, y: p.y, angle: p.angle, tous: places.slice(0, combien).map((u) => u.x) };
};

/** Installe les dormeurs : `lit` pour ceux qui sont dans un lit ; sous une hutte, la tête vers le fond. Les autres ne changent pas. */
export function coucher<T extends Couchable>(etat: EtatJeu, gens: readonly T[]): readonly (T & { lit?: Lit })[] {
  if (!gens.some((g) => g.abri !== undefined || g.dessin.pose === 'dormir_lit')) return gens;
  const occupes = new Map<string, number>();
  const parLit = new Map<string, number>();
  for (const g of gens) if (g.meubleId !== undefined && g.dessin.pose === 'dormir_lit') parLit.set(g.meubleId, (parLit.get(g.meubleId) ?? 0) + 1);
  const ceuxDe = (id: string): number => parLit.get(id) ?? 0;
  return gens.map((g) => {
    const a = g.angle ?? g.dessin.angle ?? 0;
    if (g.abri !== undefined) {
      // L'entrée est vers +y, l'oreiller de fougères au fond.
      const q = dansLeMonde({ x: 0, y: -0.14, angle: -Math.PI / 2 }, { x: g.x, y: g.y, angle: a });
      return { ...g, ...q, dessin: { ...g.dessin, ...q } };
    }
    if (g.dessin.pose !== 'dormir_lit' || g.meubleId === undefined) return g;
    const m = parIdentifiant(etat.meubles).get(g.meubleId);
    const rang = occupes.get(g.meubleId) ?? 0;
    occupes.set(g.meubleId, rang + 1);
    const lit = m && litDe(m, rang, ceuxDe(g.meubleId));
    return lit ? { ...g, lit } : g;
  });
}

/** Le dormeur puis sa couverture, dans le repère du lit : seule la tête dépasse. */
export function peindreDormeur(ctx: Ctx, qui: Personne, lit: Lit, o: OptionsPersonne): void {
  if (lit.etage) {
    const milieu = lit.etage === 'haut' ? LIT_DU_HAUT : LIT_DU_BAS;
    ctx.save();
    // Celui du bas ne se voit que par le côté qui dépasse, jusqu'à l'échelle, et dans l'ombre du lit du haut.
    const vu = () => { ctx.beginPath(); ctx.rect(0.345, -lit.h / 2 + 0.06, 0.34, lit.h / 2 + 0.01); };
    if (lit.etage === 'bas') { vu(); ctx.clip(); }
    dessinerPersonne(ctx, qui, { ...o, pose: 'dormir_lit', x: lit.x, y: lit.y, angle: lit.angle });
    ctx.translate(milieu, 0);
    dessinerCouverture(ctx, { l: lit.l, h: lit.h, couleur: lit.couleur, dormeurs: [{ x: lit.x - milieu }], phase: o.phase });
    ctx.translate(-milieu, 0);
    if (lit.etage === 'bas') { ctx.fillStyle = 'rgba(26, 16, 48, 0.24)'; vu(); ctx.fill(); }
    ctx.restore();
    return;
  }
  dessinerPersonne(ctx, qui, { ...o, pose: 'dormir_lit', x: lit.x, y: lit.y, angle: lit.angle });
  dessinerCouverture(ctx, { l: lit.l, h: lit.h, couleur: lit.couleur, dormeurs: lit.tous.map((x) => ({ x })), phase: o.phase });
}
