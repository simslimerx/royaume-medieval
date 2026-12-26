import type { ModelePorte } from '../../donnees/ouvertures';
import type { OuverturePlacee } from '../../modele/plan';
import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { TRAIT, contourEncre, remplir } from '../encre';
import { rectangle, tourner } from '../formes';
import { PALETTE, assombrir, eclaircir, melanger } from '../palette';
import { planches } from '../textures';
import { biseau, ombreContact } from '../volume';
import type { MurTrace } from './murs';
import { targette } from './portillons';

/** Mouvement des portes et des volets : où se trouve le vantail, et ce qu'il laisse passer. */
type Ctx = CanvasRenderingContext2D;

/** État d'une ouverture, choisi par le jeu. Champ absent : le dessin de toujours. */
export interface EtatOuverture {
  /**
   * 0 = fermée, 1 = grande ouverte ; toute valeur intermédiaire se dessine.
   * Porte : 0,5 est exactement la porte entrouverte dessinée par défaut. Volet de bois : 1 est le volet rabattu
   * dessiné par défaut. Sans effet sur les autres fenêtres.
   */
  ouverture?: number;
  /** Porte verrouillée : une barre en travers, côté pièce. Ne se voit que porte fermée. */
  barree?: boolean;
}

const borner = (v: number): number => Math.max(0, Math.min(1, v));
const RABATTU = (172 * Math.PI) / 180;
const DROIT = Math.PI / 2;

/** Part de lumière qui passe : rien si c'est fermé, autant qu'avant à la position dessinée par défaut. */
export const passage = (o: OuverturePlacee, etat?: EtatOuverture): number => {
  if (etat?.ouverture === undefined || o.ouverture.libre) return 1;
  if (o.ouverture.type === 'porte') return borner(etat.ouverture * 2);
  return o.ouverture.style === 'volet_bois' ? borner(etat.ouverture) : 1;
};

/** Un battant : `cote` est le côté des gonds (-1 ou 1), `repos` son angle quand il est entrouvert comme par défaut. */
export interface Battant {
  cote: number;
  repos: number;
  longueur: number;
  /** Largeur du montant et épaisseur du battant (m). */
  montant: number;
  epaisseur: number;
}

/** Gonds (repère du mur centré sur l'ouverture) et angle : 0 dans le mur, 90° en travers de la pièce, 172° contre le mur. */
export function pose(m: MurTrace, o: OuverturePlacee, b: Battant, etat?: EtatOuverture): { x: number; y: number; angle: number } {
  const x = b.cote * (o.largeur / 2 - b.montant * 0.35);
  const y = m.epaisseur * 0.22;
  const v = borner(etat?.ouverture ?? 0.5);
  if (v === 0.5) return { x, y, angle: b.repos };
  // Contre le mur s'il y a la place de ce côté ; sinon la porte s'arrête d'équerre.
  const bord = o.s + (b.cote * o.largeur) / 2;
  const libre = Math.max(0, ...m.pleins.filter(([d, f]) => Math.abs((b.cote < 0 ? f : d) - bord) < 0.02).map(([d, f]) => f - d));
  const max = libre >= b.longueur + 0.3 ? RABATTU : DROIT;
  // Puissance qui passe par l'angle de repos à mi-course : aucun à-coup dans le mouvement.
  const angle = max * v ** Math.log2(max / b.repos);
  // Au-delà de l'équerre, les gonds sortent du mur, sinon le battant traverserait le montant.
  const sortie = max > DROIT ? borner((angle - DROIT) / (max - DROIT)) : 0;
  return { x, y: y + (m.epaisseur / 2 + b.epaisseur / 2 + 0.07 - y) * sortie * sortie * (3 - 2 * sortie), angle };
}

/** Met le contexte aux gonds, le battant le long de l'axe x. */
export function auxGonds(ctx: Ctx, m: MurTrace, o: OuverturePlacee, b: Battant, etat?: EtatOuverture): void {
  const p = pose(m, o, b, etat);
  ctx.translate(p.x, p.y);
  if (b.cote > 0) ctx.scale(-1, 1);
  ctx.rotate(p.angle);
}

/** Battants d'une porte : un, ou deux symétriques. `s` absent : la porte d'origine. */
export function battants(m: MurTrace, o: OuverturePlacee, s: ModelePorte | undefined, graine: number): Battant[] {
  const montant = s?.montant ?? Math.min(0.14, m.epaisseur * 0.6);
  const cotes = s?.vantaux === 2 ? [-1, 1] : [hacher(graine, 5) < 0.5 ? -1 : 1];
  return cotes.map((cote, k) => ({
    cote, montant, longueur: (o.largeur - montant * 0.9) / cotes.length, epaisseur: s?.epaisseur ?? 0.115,
    repos: 0.62 + 0.4 * hacher(graine, 6) + k * 0.12,
  }));
}

/** Barre posée dans deux crochets, en travers de la porte fermée, côté pièce ; un verrou de fer sur les portes à ferrures. */
export function dessinerBarre(ctx: Ctx, m: MurTrace, o: OuverturePlacee, s: ModelePorte | undefined, graine: number, etat?: EtatOuverture): void {
  if (!etat?.barree || (etat.ouverture ?? 0.5) > 0.01) return;
  const { montant, epaisseur, cote } = battants(m, o, s, graine)[0]!;
  if (s?.muret) return targette(ctx, o, s, m.epaisseur * 0.22 + epaisseur / 2 + 0.03, cote, graine);
  const y = m.epaisseur * 0.22 + epaisseur / 2 + 0.045;
  const l = o.largeur + montant * 0.9;
  const riche = s?.decor === 'ferrures';
  const barre = rectangle(0, y, l, riche ? 0.07 : 0.095, 0.012 * (hacher(graine, 71) - 0.5));
  ombreContact(ctx, barre.map((p) => ({ x: p.x, y: p.y + 0.03 })), 0.07, 0.45);
  if (riche) remplir(ctx, barre, eclaircir(PALETTE.fer, 0.25));
  else planches(ctx, barre, { graine: graine + 71, teinte: melanger(PALETTE.boisClair, PALETTE.jour, 0.18), largeur: 0.095, longueur: 4, usure: 0.4 });
  biseau(ctx, barre, 0.025, 0.9);
  contourEncre(ctx, barre, { ep: TRAIT.fin * 1.4, graine: graine + 71 });
  const fer = !s || s.decor === 'planches' ? PALETTE.fer : s.ferrures;
  for (const c of [-1, 1]) {
    const crochet = rectangle(c * (l / 2 - montant * 0.55), y, 0.06, 0.16);
    remplir(ctx, crochet, fer);
    biseau(ctx, crochet, 0.016, 1);
    contourEncre(ctx, crochet, { ep: TRAIT.detail * 1.2, graine, couleur: assombrir(fer, 0.75) });
  }
}

/** Ce qu'une porte presque fermée ajoute à l'ombre des murs dans la pièce, dans le repère de la maison ; rien à mi-course et au-delà. */
export function ombreVantaux(m: MurTrace, o: OuverturePlacee, s: ModelePorte | undefined, graine: number, etat?: EtatOuverture): { poly: Vec[]; part: number }[] {
  const part = 1 - passage(o, etat);
  return part <= 0 ? [] : emprisesBattants(m, o, s, graine, etat).map((poly) => ({ poly, part }));
}

/** Emprise au sol de chaque battant, dans le repère de la maison. */
export function emprisesBattants(m: MurTrace, o: OuverturePlacee, s: ModelePorte | undefined, graine: number, etat?: EtatOuverture): Vec[][] {
  return battants(m, o, s, graine).map((b) => {
    const p = pose(m, o, b, etat);
    const poly = rectangle(b.longueur / 2, 0, b.longueur, b.epaisseur).map((q) => {
      const t = tourner(q, p.angle);
      const r = tourner({ x: o.s + p.x + (b.cote > 0 ? -t.x : t.x), y: p.y + t.y }, m.angle);
      return { x: m.segment.a.x + r.x, y: m.segment.a.y + r.y };
    });
    return b.cote > 0 ? poly.reverse() : poly;
  });
}
