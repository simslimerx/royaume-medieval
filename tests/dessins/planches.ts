import type { IdRessource } from '../../src/donnees/ressources';
import type { ObjetScene } from '../../src/rendu/contrat';
import { creerTasAuSol } from '../../src/rendu/chantiers';
import { envPourHeure } from '../../src/rendu/env';
import { rectangle } from '../../src/rendu/formes';
import { creerMeuble } from '../../src/rendu/meubles';
import { ETATS_ATELIERS, type EtatAtelier, type TypeAtelier, creerMobilier } from '../../src/rendu/mobilier';
import { creerPersonnage } from '../../src/rendu/personnages';
import { rendreScene } from '../../src/rendu/pipeline';
import { dessinerRessource } from '../../src/rendu/ressources';
import { TEINTES_BRUTES } from '../../src/rendu/ressources/minerais';
import { dessinerEntreeEffondree, dessinerEntreeMine, dessinerRochePleine, dessinerSousRoche, dessinerTerrain } from '../../src/rendu/terrain';
import { herbe } from '../../src/rendu/textures';
import { placer } from '../../src/rendu/volume';
import type { VueRoche } from '../../src/simulation/montagne';
import { climatEssai } from '../terrain/cartes';
import { falaise } from '../terrain/roche-essai';
import { ETAGE_DESSUS, etageEssai } from './etages-essai';

/** Planches de contrôle des dessins du chapitre 4 : `node scripts/apercu-chapitre4.mjs <dossier> [noms]`. */

const ETE = climatEssai({ ete: 1 });
const HIVER = climatEssai({ hiver: 1 }, 1, 1);
const toile = (l: number, h: number): CanvasRenderingContext2D => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [l, h];
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#2a211d';
  ctx.fillRect(0, 0, l, h);
  return ctx;
};
const titre = (ctx: CanvasRenderingContext2D, t: string, x: number, y: number, taille = 14): void => {
  ctx.font = `600 ${taille}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#efe0bb';
  ctx.fillText(t, x, y);
};
const en = (o: ObjetScene[], x: number, y: number): ObjetScene[] => o.map((q) => placer(q, x, y));
const pre = (l: number, h: number, neige = 0): ObjetScene => ({ couche: 'sol', dessiner(ctx) {
  herbe(ctx, rectangle(l / 2, h / 2, l, h), { graine: 2 });
  ctx.fillStyle = `rgba(232,238,246,${neige * 0.9})`;
  ctx.fillRect(0, 0, l, h);
} });
const nommer = (r: string): string => r.replace('_', ' ');

const IDS = [...Object.keys(TEINTES_BRUTES), 'charbon', 'fer', 'pierre'] as IdRessource[];
function ressources(): HTMLCanvasElement {
  const [w, cols] = [190, 7];
  const ctx = toile(w * cols, 2 * 430);
  IDS.forEach((id, i) => {
    const [x, y] = [(i % cols) * w, Math.floor(i / cols) * 430];
    ctx.fillStyle = '#e9dbb9';
    ctx.fillRect(x + 3, y + 3, w - 6, 192);
    dessinerRessource(ctx, id, 120, { x: x + 8, y: y + 8 });
    dessinerRessource(ctx, id, 48, { x: x + 132, y: y + 14 });
    dessinerRessource(ctx, id, 32, { x: x + 138, y: y + 72 });
    ctx.fillStyle = '#2b2533';
    ctx.fillRect(x + 10, y + 132, w - 20, 58);
    dessinerRessource(ctx, id, 48, { x: x + 24, y: y + 137, nuit: 1 });
    dessinerRessource(ctx, id, 32, { x: x + 100, y: y + 145, nuit: 1 });
    const [l, h] = [w - 6, 200];
    rendreScene(ctx, [pre(4, 4), ...en(creerTasAuSol(id, 4, 3), 0.65, 0.75), ...en(creerTasAuSol(id, 60, 5), 1.9, 2)], envPourHeure(15, { pxParM: 62, climat: ETE }), { cx: l / 124, cy: h / 124, echelle: 62, px: x + 3, py: y + 198, largeur: l, hauteur: h });
    titre(ctx, nommer(id), x + w / 2, y + 414);
  });
  return ctx.canvas;
}

/** Une vue de la mine : roche pleine, étage du dessus estompé, étage choisi. */
function mine(ctx: CanvasRenderingContext2D, etage: number, o: { x: number; y: number; l: number; h: number; e: number; X: number; Y: number; dessus?: boolean; gens?: boolean; part?: number; reste?: number }): void {
  const carte = falaise();
  const ech = { echelle: o.e, climat: ETE };
  const [L, H] = [o.l / o.e, o.h / o.e];
  const objets: ObjetScene[] = [{ couche: 'plancher', dessiner(c) {
    c.save();
    c.translate(o.x, o.y);
    dessinerRochePleine(c, o.x, o.y, L, H, { echelle: o.e, etage });
    if (o.dessus) dessinerSousRoche(c, carte, ETAGE_DESSUS.vue, o.x, o.y, L, H, { ...ech, etage: etage + 1, estompe: true, puits: ETAGE_DESSUS.puits });
    const v = etageEssai(etage, o.part, o.reste);
    dessinerSousRoche(c, carte, v.vue, o.x, o.y, L, H, { ...ech, etage, lampes: v.lampes, puits: v.puits, filons: v.filons, temps: 1.3 });
    c.restore();
  } }];
  if (o.gens) objets.push(placer(creerPersonnage({ role: 'mineur', graine: 4 }), 17.2, 22.5, 0.4));
  rendreScene(ctx, objets, envPourHeure(12, { pxParM: o.e }), { cx: o.x + L / 2, cy: o.y + H / 2, echelle: o.e, px: o.X, py: o.Y, largeur: o.l, hauteur: o.h });
}
function eboulis(ctx: CanvasRenderingContext2D, X: number, Y: number, l: number, h: number, e: number, quoi: { reprise?: number; poussiere?: number; hiver?: boolean; ouverte?: boolean }): void {
  const carte = falaise();
  const climat = quoi.hiver ? HIVER : ETE;
  const [x, y] = [10.5 - l / e / 2, 30.4 - h / e / 2];
  ctx.save();
  ctx.beginPath();
  ctx.rect(X, Y, l, h);
  ctx.clip();
  ctx.translate(X, Y);
  ctx.scale(e, e);
  dessinerTerrain(ctx, carte, x, y, l / e, h / e, { echelle: e, climat });
  ctx.translate(-x, -y);
  if (quoi.ouverte) {
    ctx.translate(10.5, 30);
    ctx.scale(0.62, 0.62);
    dessinerEntreeMine(ctx, 0, 0, Math.PI / 2, { roche: 'granit', graine: 4, climat, rails: 0 });
  } else dessinerEntreeEffondree(ctx, 10.5, 30, Math.PI / 2, { roche: 'granit', graine: 4, climat, ...quoi, temps: 1.3 });
  ctx.restore();
}
function etages(): HTMLCanvasElement {
  const [w, h, T] = [400, 330, 24];
  const ctx = toile(w * 5 + 20, (h + T) * 4);
  for (let i = 0; i < 5; i++) {
    const X = i * (w + 5);
    mine(ctx, -1 - i, { x: 10.2, y: 17.3, l: w, h, e: 40, X, Y: 0, gens: true });
    titre(ctx, `étage −${i + 1}`, X + w / 2, h + T / 2);
  }
  const Y = h + T;
  mine(ctx, -2, { x: 7, y: 15, l: w * 2 + 5, h, e: 30, X: 0, Y, dessus: true, gens: true });
  titre(ctx, 'étage −2, le −1 en très pâle', w, Y + h + T / 2);
  mine(ctx, -4, { x: 7, y: 15, l: w * 2 + 5, h, e: 30, X: 2 * (w + 5), Y, dessus: true });
  titre(ctx, 'étage −4, le −3 en très pâle', 3 * w, Y + h + T / 2);
  mine(ctx, -3, { x: 12.2, y: 18, l: w, h, e: 40, X: 4 * (w + 5), Y, reste: 0.35, part: 0.4 });
  titre(ctx, 'filons au tiers, puits en cours', 4.5 * w + 20, Y + h + T / 2);
  const Z = 2 * (h + T);
  for (const [i, [t, x, part]] of ([['puits commencé', 17.3, 0.25], ['aux trois quarts', 17.3, 0.8], ['fini, vu d’en haut', 17.3, 1], ['on creuse au-dessus', 13.3, 0.6], ['fini, vu d’en bas', 13.3, 1]] as const).entries()) {
    mine(ctx, -2, { x, y: i < 3 ? 17.05 : 21.05, l: w, h, e: 120, X: i * (w + 5), Y: Z, part });
    titre(ctx, t, i * (w + 5) + w / 2, Z + h + T / 2);
  }
  const W = 3 * (h + T);
  for (const [i, [t, q]] of ([['avant', { ouverte: true }], ['elle s’effondre', { poussiere: 1 }], ['fraîche', {}], ['reprise par l’herbe', { reprise: 0.5 }], ['fraîche, l’hiver', { hiver: true }]] as const).entries()) {
    eboulis(ctx, i * (w + 5), W, w, h, 70, q);
    titre(ctx, t, i * (w + 5) + w / 2, W + h + T / 2);
  }
  return ctx.canvas;
}

const NOMS: Record<TypeAtelier, string> = { meule_charbon: 'Meule de charbonnier', meule_briques: 'Meule à briques', bas_fourneau: 'Bas fourneau', four_fondeur: 'Four de fondeur', puits_fortune: 'Puits de fortune' };
type Vue = [string, ObjetScene[]];
const un = (type: TypeAtelier, atelier: EtatAtelier, o: { modele?: number; avance?: number; contenu?: string; graine?: number } = {}): ObjetScene[] => creerMobilier(type, 0, 0, 0, { graine: 5, modele: 0, atelier, ...o });
const VUES = (): Vue[] => [
  ...(Object.keys(ETATS_ATELIERS) as TypeAtelier[]).flatMap((t) => ETATS_ATELIERS[t].map((e): Vue => [`${NOMS[t]} : ${e}`, un(t, e)])),
  ['Bois à moitié empilé', un('meule_charbon', 'charger', { avance: 0.4 })], ['Mottes d’herbe', un('meule_charbon', 'couverte', { modele: 1 })], ['Mottes d’herbe, cuire', un('meule_charbon', 'cuire', { modele: 1 })], ['Charbon presque sorti', un('meule_charbon', 'prete', { avance: 0.3 })],
  ['Briques à moitié', un('meule_briques', 'charger', { avance: 0.4 })], ['Terre grise, cuire', un('meule_briques', 'cuire', { modele: 1 })], ['Tuiles prêtes', un('meule_briques', 'prete', { contenu: 'tuiles' })], ['Chaux prête', un('meule_briques', 'prete', { contenu: 'chaux' })],
  ['Fourneau de pierre, cuivre', un('bas_fourneau', 'prete', { modele: 1, contenu: 'cuivre' })], ['Fourneau, chantier 3/4', un('bas_fourneau', 'chantier', { avance: 0.8 })],
  ['Briques brunes, or', un('four_fondeur', 'prete', { modele: 1, contenu: 'or' })], ['Puits à rondins', un('puits_fortune', 'fini', { modele: 1, graine: 8 })],
  ['Foyer et enclume du jeu', [...creerMeuble('foyer', -0.5, 0, 0, { graine: 3 }), ...creerMeuble('enclume', 0.6, 0.1, 0, { graine: 3 })]],
];
function ateliers(heure: number, e = 92, climat = ETE): HTMLCanvasElement {
  const vues = VUES();
  const [cote, cols, T] = [3.2, 7, 22];
  const w = Math.round(cote * e);
  const ctx = toile(cols * (w + 4), Math.ceil(vues.length / cols) * (w + T));
  vues.forEach(([t, o], i) => {
    const [X, Y] = [(i % cols) * (w + 4), Math.floor(i / cols) * (w + T)];
    rendreScene(ctx, [pre(cote, cote, climat.neige), ...en(o, cote / 2, cote / 2)], envPourHeure(heure, { pxParM: e, temps: 1.3, climat }), { cx: cote / 2, cy: cote / 2, echelle: e, px: X, py: Y, largeur: w, hauteur: w });
    titre(ctx, t, X + w / 2, Y + w + T / 2, Math.min(14, e / 5));
  });
  return ctx.canvas;
}

/** Tout à 26 px par mètre, comme sur un téléphone. */
function jeu(): HTMLCanvasElement {
  const [e, w, h] = [26, 1160, 560];
  const ctx = toile(w, 2 * h + 330);
  [15, 23].forEach((heure, n) => {
    const vues = VUES();
    const objets = vues.flatMap(([, o], i) => en(o, 2 + (i % 11) * 4, 2.2 + Math.floor(i / 11) * 3.9));
    const tas = IDS.flatMap((id, i) => en(creerTasAuSol(id, 60, 5 + i), 1.8 + i * 3.3, 17.6).concat(en(creerTasAuSol(id, 4, 3 + i), 1.8 + i * 3.3, 19.6)));
    const gens = [[12, 4], [28, 8], [40, 11.5]].map(([x, y], i) => placer(creerPersonnage({ role: 'charbonnier', graine: 3 + i }), x!, y!, i));
    const k = w / 44.6;
    rendreScene(ctx, [pre(46, 24), ...objets, ...tas, ...gens], envPourHeure(heure, { pxParM: k, temps: 1.3, climat: ETE }), { cx: w / k / 2, cy: h / k / 2, echelle: k, px: 0, py: n * h, largeur: w, hauteur: h - 4 });
  });
  mine(ctx, -2, { x: 7, y: 15, l: 380, h: 326, e, X: 0, Y: 2 * h, dessus: true, gens: true });
  mine(ctx, -3, { x: 7, y: 15, l: 380, h: 326, e, X: 390, Y: 2 * h, dessus: true, gens: true });
  mine(ctx, -5, { x: 7, y: 15, l: 380, h: 326, e, X: 780, Y: 2 * h, dessus: true, gens: true });
  return ctx.canvas;
}

/** Coût des ateliers, en ms par image, pour le corps et pour ce qui bouge. */
function mesures(): null {
  const ctx = toile(400, 400);
  for (const e of [26, 60]) for (const [t, etat] of [['meule_charbon', 'cuire'], ['meule_briques', 'cuire'], ['bas_fourneau', 'coulee'], ['four_fondeur', 'coulee'], ['puits_fortune', 'fini']] as const) {
    const objets = un(t, etat);
    const temps = objets.map((o) => {
      const l: number[] = [];
      for (let n = 0; n < 40; n++) {
        const env = envPourHeure(15, { pxParM: e, temps: n * 0.1, climat: ETE });
        const a = performance.now();
        ctx.setTransform(e, 0, 0, e, 200, 200);
        for (let k = 0; k < 4; k++) o.dessiner(ctx, env);
        ctx.getImageData(0, 0, 1, 1);
        l.push((performance.now() - a) / 4);
      }
      return `${o.couche} ${l.sort((p, q) => p - q)[20]!.toFixed(2)}`;
    });
    console.log(`${e} px/m, ${t} : ${temps.join(', ')} ms`);
  }
  const carte = falaise();
  const v = etageEssai(-3);
  const sansLampes: VueRoche = v.vue;
  for (const [nom, o] of [['étage −3 éclairé', { etage: -3, lampes: v.lampes, puits: v.puits, filons: v.filons }], ['étage −1 comme avant', { filons: v.filons }], ['estompé', { etage: -2, estompe: true }]] as const) {
    const l: number[] = [];
    for (let n = 0; n < 15; n++) {
      const a = performance.now();
      ctx.setTransform(26, 0, 0, 26, 0, 0);
      dessinerSousRoche(ctx, carte, sansLampes, 12, 17, 256 / 26, 256 / 26, { echelle: 26, climat: ETE, ...o });
      ctx.getImageData(0, 0, 1, 1);
      l.push(performance.now() - a);
    }
    console.log(`bloc de 256 px, ${nom} : ${l.sort((p, q) => p - q)[7]!.toFixed(1)} ms`);
  }
  return null;
}

export const PLANCHES: Record<string, () => HTMLCanvasElement | null> = {
  ressources, etages, 'ateliers-jour': () => ateliers(15), 'ateliers-nuit': () => ateliers(23), 'ateliers-hiver': () => ateliers(15, 60, HIVER), jeu, mesures,
};
