import { CHARGE_PLEINE, creerCaravane } from '../chantiers/caravane';
import { BOIS_NEUF, bout, perche } from '../chantiers/outils';
import { hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { courbe } from '../formes';
import { filet, latte, rondin } from '../meubles/outils';
import { PALETTE, alpha, eclaircir, varierDe } from '../palette';
import { ombreContact, placer } from '../volume';
import { type Allure, type EspeceBete, type NomRobe, FICHES_BETES, REPERES, allureDe, creerBete } from './betes';
import { type Charge, cleCharge, creerChargement, repartirCharge } from './chargement';
import { type Ctx, TOUR, v } from './pinceaux';

/**
 * Le chariot de la caravane, tiré par l'âne ou par le cheval. L'avant est vers +x, l'origine au centre de la caisse. C'est le dessin
 * de `creerCaravane` vidé de sa maison ; seuls changent ses brancards, levés, et ce qu'il porte.
 */
export interface OptionsCharrette {
  /** `null` : dételée, brancards à terre. L'âne si absent. */
  bete?: EspeceBete | null;
  robe?: NomRobe;
  /** Ce qu'elle porte : une à quatre sortes, chacune à sa place (`repartirCharge`). */
  charge?: Charge | readonly Charge[] | null;
  /** Quantité totale d'une charrette pleine. Absent : `VOYAGES_PLEINS` voyages d'une personne, selon le poids de chaque sorte. */
  plein?: number;
  temps?: number;
  /** Roule-t-elle ? À l'arrêt si absent. */
  allure?: Allure;
  /** Mètres parcourus : font tourner les roues et marcher la bête. Absent : tiré de `temps`. */
  chemin?: number;
  /** Angle de la bête et des brancards par rapport à la caisse (rad), dans un virage. */
  braquage?: number;
}

/** Tout ce qui se peint autour de l'origine (m), au plus long : cheval attelé, bête tournée de 0,5 rad. */
export const EMPRISE_ATTELAGE = { x0: -2.35, y0: -2, x1: 4.75, y1: 2 } as const;
/** Où pivotent les brancards, et où se tient la bête dans ce repère-là. */
export const PIVOT = { x: 1.2, y: 0 } as const;
export const PLACE_BETE = { ane: 1.72, cheval: 1.97 } as const;
/** Le meneur assis à l'avant, ou à pied à la tête de la bête. */
export const PLACE_MENEUR = { x: 1.62, y: 0, angle: 0, hauteur: 1.1 } as const;
const RAYON_ROUE = 0.44;
/** Clé d'image du chariot et de son chargement : on ne le repeint que lorsqu'elle change (climat et graine à part). */
export const cleCharrette = (charge?: OptionsCharrette['charge'], plein?: number): string => cleCharge(repartirCharge(charge, plein));

/** Le chariot et ce qu'il porte, sans bête : le seul morceau cher, et il ne bouge pas. `atterre` : brancards posés au sol. */
export function creerChariot(graine: number, o: Pick<OptionsCharrette, 'charge' | 'plein'> & { atterre?: boolean } = {}): ObjetScene[] {
  const [base] = creerCaravane(graine, { ane: false, reste: { murs: 0, plancher: 0, toit: 0, portes: 0, fenetres: 0, lits: 0 }, plein: CHARGE_PLEINE }) as [ObjetScene];
  const places = repartirCharge(o.charge, o.plein);
  const objets = creerChargement(places, graine);
  const bois = varierDe('#9a6a40', hacher(graine, 1), hacher(graine, 2), 0.1);
  const tout: ObjetScene = {
    couche: 'exterieurHaut',
    dessiner(ctx, env) {
      ctx.save();
      if (!o.atterre) {
        // Sans ses brancards : ils sont levés, avec la bête.
        ctx.beginPath();
        ctx.rect(-1.7, -1.935, 3.4, 4.4);
        ctx.clip();
      }
      base.dessiner(ctx, env);
      ctx.restore();
      for (const q of objets) q.dessiner(ctx, env);
      // Les arceaux passent par-dessus un petit chargement ; un grand les a fait démonter.
      if (places.length && places.every((e) => e.palier < 4)) for (const y of [-0.42, 1.66]) perche(ctx, v([[-0.93, y + 0.03], [-0.5, y], [0, y - 0.015], [0.5, y], [0.93, y + 0.03]]), 0.05, eclaircir(bois, 0.3));
    },
    dessinerOmbre(ctx, env) {
      base.dessinerOmbre?.(ctx, env);
      for (const q of objets) q.dessinerOmbre?.(ctx, env);
    },
  };
  return [placer(tout, 0, 0, Math.PI / 2)];
}

/** Les bandes de fer des roues défilent : quelques clous qui passent sur chaque jante. Minuscule, à repeindre en marche. */
export function dessinerRoues(ctx: Ctx, chemin: number): void {
  const tour = chemin / RAYON_ROUE;
  for (const passe of [0, 1]) {
    ctx.beginPath();
    for (const x of [-1.2, 1.2]) for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
      const a = tour + (i * TOUR) / 9 + x + s;
      if (Math.cos(a) < 0.12) continue;
      const u = x + RAYON_ROUE * 0.97 * Math.sin(a);
      const w = 0.125 * Math.sqrt(Math.max(0, 1 - Math.sin(a) ** 2)) + 0.012;
      ctx.moveTo(u, s * 1.08 - w);
      ctx.lineTo(u, s * 1.08 + w);
    }
    ctx.lineCap = 'round';
    ctx.strokeStyle = passe ? '#bdb2a0' : alpha(PALETTE.encre, 0.7);
    ctx.lineWidth = passe ? 0.014 : 0.034;
    ctx.stroke();
  }
}

/** Brancards levés de part et d'autre de la bête, traits, palonnier et guides, dans le repère du pivot. */
function brancards(ctx: Ctx, bete: EspeceBete, graine: number): void {
  const bois = eclaircir(varierDe('#9a6a40', hacher(graine, 1), hacher(graine, 2), 0.1), 0.16);
  const w = FICHES_BETES[bete].largeur / 2 + 0.07;
  const fin = PLACE_BETE[bete] + REPERES[bete].epaule + 0.2;
  latte(ctx, 0.62, 0, 0.13, 0.98, bois, { graine: graine + 3, ep: 0.026, relief: 1 });
  for (const s of [-1, 1]) {
    const axe = courbe(v([[0.35, s * 0.42], [0.9, s * 0.43], [PLACE_BETE[bete] - 0.3, s * (w + 0.02)], [fin, s * w]]), 6);
    ombreContact(ctx, axe.flatMap((p) => [p]).concat([...axe].reverse().map((p) => ({ x: p.x, y: p.y + 0.05 }))), 0.06, 0.35);
    perche(ctx, axe, 0.075, bois);
    bout(ctx, fin, s * w, 0.045, BOIS_NEUF, graine + s);
  }
  // Traits et palonnier.
  rondin(ctx, 0.78, 0, 0.62, 0.07, eclaircir(bois, 0.1), { angle: Math.PI / 2, graine: graine + 6 });
  for (const s of [-1, 1]) {
    const t: Vec[] = v([[0.78, s * 0.27], [PLACE_BETE[bete] + REPERES[bete].croupe + 0.05, s * (w - 0.12)]]);
    filet(ctx, t, PALETTE.encre, 0.04);
    filet(ctx, t, '#6b4028', 0.022);
  }
  // Guides jusqu'au siège.
  const l = FICHES_BETES[bete].longueur;
  for (const s of [-1, 1]) {
    const g = courbe(v([[PLACE_BETE[bete] - 0.045 * l, s * 0.05 * l], [1, s * 0.13], [0.42, s * 0.06]]), 5);
    filet(ctx, g, PALETTE.encre, 0.028);
    filet(ctx, g, '#94603a', 0.015);
  }
}
/** Ce que couvrent les brancards seuls, dans le repère du pivot (m) ; et leur hauteur, pour l'ombre. */
export const EMPRISE_BRANCARDS = { ane: { x0: 0.25, y0: -0.6, x1: 2.15, y1: 0.6, hauteur: 0.8 }, cheval: { x0: 0.25, y0: -0.6, x1: 2.5, y1: 0.6, hauteur: 1 } } as const satisfies Record<EspeceBete, unknown>;
/**
 * Les brancards seuls, autour du pivot (`PIVOT`) : une image fixe, qui ne dépend que de la graine du chariot et de l'espèce. La bête se
 * peint avant, sur sa propre case, comme toute bête harnachée : `dessinerBete(..., 'attele', ...)`, à `placeAttelee`.
 */
export const creerBrancards = (graine: number, bete: EspeceBete = 'ane'): ObjetScene[] => [{ couche: 'exterieurBas', dessiner: (ctx) => brancards(ctx, bete, graine) }];
/** Où se tient la bête attelée, dans le repère de la charrette. */
export const placeAttelee = (bete: EspeceBete, braquage = 0): { x: number; y: number; angle: number } =>
  ({ x: PIVOT.x + PLACE_BETE[bete] * Math.cos(braquage), y: PIVOT.y + PLACE_BETE[bete] * Math.sin(braquage), angle: braquage });

/**
 * La charrette attelée, en objets rangés du dessous au-dessus : brancards et bête (animés), chariot chargé (fixe, voir `cleCharrette`),
 * roues (animées). Sans bête : le chariot dételé, brancards à terre.
 */
export function creerCharretteAttelee(graine: number, o: OptionsCharrette = {}): ObjetScene[] {
  const bete = o.bete === undefined ? 'ane' : o.bete;
  if (!bete) return creerChariot(graine, { ...o, atterre: true });
  let allure = allureDe('attele', o.allure);
  if (bete === 'ane' && allure === 'trot') allure = 'marche';
  const f = FICHES_BETES[bete];
  const chemin = o.chemin ?? (allure === 'arret' ? 0 : (o.temps ?? 0) * f.vitesse[allure]);
  const phase = allure === 'arret' ? undefined : chemin / f.foulee[allure];
  const [animal] = creerBete(bete, 'attele', { temps: o.temps, graine, robe: o.robe, allure, phase }) as [ObjetScene];
  const train: ObjetScene = {
    couche: 'exterieurBas',
    dessiner(ctx, env) {
      placer(animal, PLACE_BETE[bete], 0).dessiner(ctx, env);
      brancards(ctx, bete, graine);
    },
    dessinerOmbre(ctx, env) {
      placer(animal, PLACE_BETE[bete], 0).dessinerOmbre?.(ctx, env);
    },
  };
  const roues: ObjetScene = { couche: 'exterieurHaut', dessiner: (ctx) => dessinerRoues(ctx, chemin) };
  return [placer(train, PIVOT.x, PIVOT.y, o.braquage ?? 0), ...creerChariot(graine, o), ...(allure === 'arret' ? [] : [roues])];
}
