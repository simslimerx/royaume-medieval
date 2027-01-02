import type { IdRessource } from '../../src/donnees/ressources';
import type { ObjetScene } from '../../src/rendu/contrat';
import { creerTasAuSol } from '../../src/rendu/chantiers';
import { envPourHeure } from '../../src/rendu/env';
import { rectangle } from '../../src/rendu/formes';
import { creerMeuble } from '../../src/rendu/meubles';
import { ETATS_ATELIERS, type EtatAtelier, type TypeAtelier, creerMobilier } from '../../src/rendu/mobilier';
import { type FicheRole, NOUVEAUX_ROLES, type OptionsPersonne, ROLES, type Role, creerPersonnage } from '../../src/rendu/personnages';
import { rendreScene } from '../../src/rendu/pipeline';
import { creerCruche, creerOutre } from '../../src/rendu/mobilier/soif';
import { creerExterieur, creerTrace } from '../../src/rendu/exterieur';
import { dessinerImageSoif, dessinerRessource } from '../../src/rendu/ressources';
import { TEINTES_BRUTES } from '../../src/rendu/ressources/minerais';
import { type SentierHerbe, dessinerSentiersHerbe, foulure, dessinerEntreeEffondree, dessinerEntreeMine, dessinerRochePleine, dessinerSousRoche, dessinerTerrain } from '../../src/rendu/terrain';
import { herbe } from '../../src/rendu/textures';
import { placer } from '../../src/rendu/volume';
import type { VueRoche } from '../../src/simulation/montagne';
import { carteEssai, climatEssai } from '../terrain/cartes';
import { falaise } from '../terrain/roche-essai';
import { mesures as mesuresDesHabits, planche as plancheDesHabits } from './habits';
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

/** Les rangements des minéraux, vides, à moitié, pleins, près du bûcher et d'un coffre. */
function rangements(): HTMLCanvasElement {
  const ctx = toile(1980, 1890);
  const stock = { minerai_fer: 60, minerai_cuivre: 30, minerai_or: 8, charbon: 45, charbon_bois: 20, fer: 9, cuivre: 4, acier: 7, or: 3, emeraude: 5, lapis_brut: 6 };
  const rang = (y: number, e: number, l: number, h: number, liste: [string, ObjetScene[]][], heure = 15, climat = ETE): void => liste.forEach(([t, o], i) => {
    const [w, k] = [Math.round(l * e), Math.round(h * e)];
    const X = i * (w + 6);
    const parquet: ObjetScene = { couche: 'plancher', dessiner(c) { c.fillStyle = '#a98a64'; c.fillRect(0, 0, l, h); } };
    rendreScene(ctx, [l < 2.5 ? parquet : pre(l, h, climat.neige), ...en(o, l / 2, h / 2)], envPourHeure(heure, { pxParM: e, climat }), { cx: l / 2, cy: h / 2, echelle: e, px: X, py: y, largeur: w, hauteur: k });
    titre(ctx, t, X + w / 2, y + k + 11, 13);
  });
  const etats = (type: string, meuble: boolean): [string, ObjetScene[]][] => [
    ...([['vide', { plein: 0 }], ['à moitié', { plein: 0.5 }], ['plein', { plein: 1 }], ['un stock réel', { stock }], ['2e modèle', { plein: 0.75, modele: 1 }]] as const).map(([t, o]): [string, ObjetScene[]] => [`${nommer(type)} : ${t}`, meuble ? creerMeuble(type, 0, 0, 0, { graine: 4, modele: 0, ...o }) : creerMobilier(type, 0, 0, 0, { graine: 4, modele: 0, ...o })]),
    ...(meuble ? [] : [[`${nommer(type)} : chantier`, creerMobilier(type, 0, 0, 0, { graine: 4, modele: 0, atelier: 'chantier', avance: 0.6 })] as [string, ObjetScene[]]]),
  ];
  rang(0, 55, 5.8, 4.9, etats('parc_minerai', false).slice(0, 6));
  rang(295, 90, 3.3, 2.5, etats('appentis_charbon', false));
  rang(545, 170, 1.85, 0.8, etats('ratelier_barres', true));
  rang(705, 420, 0.75, 0.6, etats('ecrin_gemmes', true));
  rang(985, 55, 5.8, 4.9, [['parc, nuit', creerMobilier('parc_minerai', 0, 0, 0, { graine: 4, modele: 1 })], ['appentis, nuit', creerMobilier('appentis_charbon', 0, 0, 0, { graine: 4, modele: 1 })]], 23);
  rang(1280, 55, 5.8, 4.9, [['parc, hiver', creerMobilier('parc_minerai', 0, 0, 0, { graine: 4, modele: 0 })], ['appentis, hiver', creerMobilier('appentis_charbon', 0, 0, 0, { graine: 4, modele: 0 })],
    ['bûcher du jeu', creerMobilier('bucher', 0, 0, 0, { graine: 4, modele: 0 })]], 15, HIVER);
  // Tout ensemble, à deux fois la taille du jeu.
  const e = 26;
  rendreScene(ctx, [pre(70, 11), ...en(creerMobilier('parc_minerai', 0, 0, 0, { graine: 4, modele: 0 }), 4, 4), ...en(creerMobilier('parc_minerai', 0, 0, 0, { graine: 5, modele: 1, stock }), 11, 4), ...en(creerMobilier('appentis_charbon', 0, 0, 0, { graine: 4, modele: 0 }), 16.5, 3), ...en(creerMobilier('appentis_charbon', 0, 0, 0, { graine: 5, modele: 1, plein: 0.4 }), 20.5, 3),
    ...en(creerMobilier('bucher', 0, 0, 0, { graine: 4, modele: 0 }), 24.5, 3), ...en(creerMeuble('coffre', 0, 0, 0, { graine: 2 }), 27.5, 3), ...en(creerMeuble('ratelier_barres', 0, 0, 0, { graine: 2 }), 30, 3), ...en(creerMeuble('ecrin_gemmes', 0, 0, 0, { graine: 2 }), 32.5, 3), placer(creerPersonnage({ role: 'charbonnier', graine: 3 }), 14, 6.4, 1), ...en(creerMobilier('bas_fourneau', 0, 0, 0, { graine: 4, atelier: 'cuire' }), 18, 6.6)],
  envPourHeure(15, { pxParM: e, climat: ETE }), { cx: 19, cy: 4.4, echelle: e * 2, px: 0, py: 1590, largeur: 1980, hauteur: 290 });
  return ctx.canvas;
}

const vignetteSoif = (ctx: CanvasRenderingContext2D, X: number, Y: number): void => (['outre', 'outre_vide', 'cruche', 'cruche_vide'] as const).forEach((id, i) => {
  ctx.fillStyle = '#e9dbb9';
  ctx.fillRect(X + i * 200, Y, 194, 180);
  dessinerImageSoif(ctx, id, 120, { x: X + i * 200 + 8, y: Y + 8 });
  dessinerImageSoif(ctx, id, 48, { x: X + i * 200 + 134, y: Y + 14 });
  dessinerImageSoif(ctx, id, 32, { x: X + i * 200 + 140, y: Y + 74 });
  ctx.fillStyle = '#2b2533';
  ctx.fillRect(X + i * 200 + 8, Y + 134, 178, 40);
  dessinerImageSoif(ctx, id, 36, { x: X + i * 200 + 20, y: Y + 136, nuit: 1 });
  titre(ctx, nommer(id), X + i * 200 + 97, Y + 192, 13);
});
function soif(): HTMLCanvasElement {
  const ctx = toile(1500, 1240);
  vignetteSoif(ctx, 0, 0);
  const sol = (t: string, X: number, Y: number, e: number, l: number, h: number, o: ObjetScene[], fond = pre(l, h), heure = 15): void => {
    rendreScene(ctx, [fond, ...o], envPourHeure(heure, { pxParM: e, climat: ETE }), { cx: l / 2, cy: h / 2, echelle: e, px: X, py: Y, largeur: Math.round(l * e), hauteur: Math.round(h * e) });
    titre(ctx, t, X + (l * e) / 2, Y + h * e + 11, 13);
  };
  sol('outre pleine, à moitié, vide ; cruche pleine, à moitié, vide', 0, 215, 330, 3.6, 0.7, [1, 0.5, 0].flatMap((plein, i) => [...en(creerOutre(3 + i, { plein }), 0.4 + i * 0.58, 0.33), ...en(creerCruche(3 + i, { plein }), 2.1 + i * 0.5, 0.35)]));
  sol('sur une table', 1200, 215, 125, 2.3, 1.85, [...en(creerMeuble('table_bois', 0, 0, 0, { graine: 2 }), 1.15, 0.92), ...en(creerCruche(4, { sur: 'table' }), 0.95, 0.9), ...en(creerOutre(4, { sur: 'table' }), 1.35, 0.95)]);
  const gens = (['paysan', 'servante', 'enfant'] as const).map((role, k) => ({ role, graine: 4 + k * 3 }));
  const eau: ObjetScene = { couche: 'sol', dessiner(c) { c.fillStyle = '#3f86a5'; c.fillRect(0, 0, 40, 40); c.fillStyle = '#a58a5c'; for (let k = 0; k < 8; k++) c.fillRect(k * 1.7, 0, 1.12, 40); } };
  const rang = (Y: number, t: string, faire: (k: number) => ObjetScene, fond?: ObjetScene): void => sol(t, 0, Y, 108, 13.6, 1.6, Array.from({ length: 8 }, (_, k) => placer(faire(k), 0.7 + k * 1.7, 0.8)), fond);
  rang(490, 'boire à l’outre', (k) => creerPersonnage(gens[0]!, { pose: 'boire_outre', phase: k / 8, outre: 1, teteNue: true }));
  rang(690, 'boire au bord de l’eau', (k) => creerPersonnage(gens[1]!, { pose: 'boire_rive', phase: k / 8, outre: 0 }), eau);
  rang(890, 'l’outre à la ceinture : pleine, vide, en marchant, en portant', (k) => creerPersonnage(gens[k % 3]!, { pose: k < 3 ? 'debout' : k < 6 ? 'marcher' : 'porter', phase: k / 8, outre: k % 2 ? 0 : 1, angle: k * 0.8 }));
  sol('à 26 px par mètre, jour', 0, 1095, 26, 27, 4, [...gens.flatMap((g, k) => [placer(creerPersonnage(g, { pose: 'boire_outre', phase: 0.5 }), 2 + k * 2, 2), placer(creerPersonnage(g, { pose: 'boire_rive', phase: 0.6 }), 9 + k * 2, 2), placer(creerPersonnage(g, { pose: 'marcher', phase: 0.3, outre: 1 }), 16 + k * 2, 2)]), ...en(creerOutre(2), 22, 2), ...en(creerCruche(2), 23.5, 2)]);
  sol('nuit', 750, 1095, 26, 27, 4, [...gens.flatMap((g, k) => [placer(creerPersonnage(g, { pose: 'boire_outre', phase: 0.5 }), 2 + k * 2, 2), placer(creerPersonnage(g, { pose: 'boire_rive', phase: 0.6 }), 9 + k * 2, 2)]), ...en(creerOutre(2), 22, 2), ...en(creerCruche(2), 23.5, 2)], undefined, 23);
  return ctx.canvas;
}

/** Une prairie de la vraie carte, une route peinte, des sentiers qui se croisent. */
function sentiers(): HTMLCanvasElement {
  const ctx = toile(1560, 1590);
  const carte = carteEssai(48, 7, () => ({ sol: 'plaine', relief: 40 }));
  const vue = (t: string, X: number, Y: number, l: number, h: number, e: number, liste: SentierHerbe[], climat = ETE, o: { route?: boolean; gens?: boolean } = {}): void => {
    const [L, H] = [l / e, h / e];
    const route = [{ x: 0, y: H * 0.72 }, { x: L * 0.5, y: H * 0.66 }, { x: L, y: H * 0.74 }];
    const surRoute = (x: number, y: number): number => { const u = Math.min(1, Math.max(0, x / L)); const yr = u < 0.5 ? H * (0.72 - 0.12 * u) : H * (0.66 + 0.16 * (u - 0.5)); return Math.abs(y - yr) < 0.75 ? 0 : 1; };
    const objets: ObjetScene[] = [{ couche: 'sol', dessiner(c) { dessinerTerrain(c, carte, 0, 0, L, H, { echelle: e, climat }); } }];
    if (o.route) objets.push(...creerTrace('route_gravier', route, { graine: 3, modele: 0 }));
    // Peint par blocs de 128 px, comme le moteur : une couture se verrait.
    objets.push({ couche: 'sol', dessiner(c) {
      const B = 128 / e;
      for (let y = 0; y < H; y += B) for (let x = 0; x < L; x += B) {
        c.save();
        c.beginPath();
        c.rect(x, y, B, B);
        c.clip();
        dessinerSentiersHerbe(c, liste, { x0: x, y0: y, x1: x + B, y1: y + B }, { climat, echelle: e, ...(o.route && { herbe: surRoute }) });
        c.restore();
      }
    } });
    if (o.gens) objets.push(placer(creerPersonnage({ role: 'paysan', graine: 3 }, { pose: 'marcher', phase: 0.3 }), L * 0.3, H * 0.42, 0.2), ...creerExterieur('chene', L * 0.86, H * 0.22, 0, { graine: 5 }));
    rendreScene(ctx, objets, envPourHeure(15, { pxParM: e, climat }), { cx: L / 2, cy: H / 2, echelle: e, px: X, py: Y, largeur: l, hauteur: h });
    titre(ctx, t, X + l / 2, Y + h + 11, 13);
  };
  const courbeDe = (L: number, H: number, k = 0): { x: number; y: number }[] => Array.from({ length: 24 }, (_, i) => ({ x: (i / 23) * L, y: H * (0.42 + 0.13 * Math.sin(i * 0.45 + k)) }));
  for (const [i, [t, n]] of ([['herbe couchée (15 passages)', 15], ['clairsemée (45)', 45], ['terre battue (150)', 150]] as const).entries()) vue(t, i * 520, 0, 515, 250, 80, [{ graine: 5, chemin: courbeDe(515 / 80, 250 / 80), passages: foulure(n) }]);
  const croise = (L: number, H: number): SentierHerbe[] => [
    { graine: 5, chemin: courbeDe(L, H), passages: foulure(170) }, { graine: 8, chemin: Array.from({ length: 20 }, (_, i) => ({ x: L * (0.35 + 0.012 * i + 0.03 * Math.sin(i * 0.6)), y: (i / 19) * H })), passages: foulure(130) },
    { graine: 11, chemin: Array.from({ length: 16 }, (_, i) => ({ x: L * (0.98 - 0.038 * i), y: H * (0.03 + 0.027 * i) })), passages: foulure(50) }, { graine: 14, chemin: Array.from({ length: 16 }, (_, i) => ({ x: L * (0.08 + 0.02 * i), y: H * (1 - 0.034 * i) })), passages: foulure(18) },
  ];
  vue('croisements, et une route de gravier (60 px/m)', 0, 280, 1040, 480, 60, croise(1040 / 60, 8), ETE, { route: true, gens: true });
  vue('de rien à la terre battue, d’un bout à l’autre', 1045, 280, 510, 200, 60, [{ graine: 3, chemin: courbeDe(8.5, 3.3), passages: Array.from({ length: 24 }, (_, i) => i / 23) }]);
  vue('un bout de sentier', 1045, 510, 510, 250, 80, [{ graine: 3, chemin: courbeDe(4, 3).map((p) => ({ x: p.x + 1, y: p.y })), passages: 1 }]);
  vue('à la taille du jeu, 26 px par mètre', 0, 790, 1040, 480, 26, croise(40, 18.4), ETE, { route: true, gens: true });
  vue('de loin, 10 px/m', 1045, 790, 510, 480, 10, croise(51, 48), ETE);
  for (const [i, [t, c]] of ([['printemps', climatEssai({ printemps: 1 })], ['automne', climatEssai({ automne: 1 })], ['hiver sans neige', climatEssai({ hiver: 1 })], ['première neige (0,35)', climatEssai({ hiver: 1 }, 0.35, 0.2)]] as const).entries()) vue(t, i * 390, 1300, 385, 262, 40, croise(9.6, 6.5), c);
  return ctx.canvas;
}

/** Chaque tenue neuve à côté de celle qui la remplaçait. */
const TENUES: readonly [Role, Role][] = [
  ['cuisinier', 'boulanger'], ['chaufournier', 'carrier'], ['puisatier', 'macon'], ['charretier', 'laboureur'], ['saunier', 'pecheur'], ['cordier', 'manoeuvre'], ['fileuse', 'tisserande'], ['herboriste', 'semeur'],
  ['intendant', 'scribe'], ['tuilier', 'potier'], ['terrassier', 'manoeuvre'], ['marechal_ferrant', 'forgeron'], ['charron', 'charpentier'], ['bourrelier', 'tanneur'], ['armurier', 'forgeron'], ['soigneur', 'medecin'],
];
function tenues(): HTMLCanvasElement {
  const [e, w, h] = [66, 990, 170];
  const ctx = toile(2 * w + 6, 8 * (h + 20));
  TENUES.forEach(([r, v], i) => {
    const [X, Y] = [(i % 2) * (w + 6), Math.floor(i / 2) * (h + 20)];
    const p = (role: Role, o: object, pose: OptionsPersonne, k: number): ObjetScene => placer(creerPersonnage({ role, graine: 30 + i * 7, variante: 0, ...o }, pose), 1.05 + k * 1.84, 1.2, pose.angle ?? 0);
    const travail = ROLES[r] as FicheRole;
    rendreScene(ctx, [pre(w / e, h / e),
      p(v, {}, { pose: 'debout', angle: 0.78 }, 0), p(r, {}, { pose: 'debout', angle: 0.78 }, 1), p(r, { variante: 1, graine: 3 + i }, { pose: 'marcher', phase: 0.2, angle: 0.3 }, 2), p(r, { variante: 2, graine: 9 + i }, { pose: 'marcher', phase: 0.7, angle: -0.6 }, 3),
      p(r, {}, { pose: travail.travail ?? 'maconner', phase: 0.3, angle: 0.1 }, 4), p(r, {}, { pose: 'debout', hiver: true, angle: 0.4 }, 5), p(r, { graine: 12, joueur: true, niveau: 1 }, { pose: 'debout', angle: 0.4 }, 6), p(r, { graine: 12, joueur: true, niveau: 1 }, { pose: 'marteler', phase: 0.55, angle: 0.4 }, 7),
    ], envPourHeure(14, { pxParM: e, climat: ETE }), { cx: w / e / 2, cy: h / e / 2, echelle: e, px: X, py: Y, largeur: w, hauteur: h });
    titre(ctx, `${ROLES[v].nom} (avant)   |   ${ROLES[r].nom} : debout, ses deux autres tenues, au travail, l’hiver   |   toi, debout et au travail`, X + w / 2, Y + h + 10, 13);
  });
  return ctx.canvas;
}
function tenuesJeu(): HTMLCanvasElement {
  const ctx = toile(1180, 1105);
  const autres: Role[] = ['paysan', 'boulanger', 'macon', 'forgeron', 'charpentier', 'potier', 'laboureur', 'pecheur', 'tisserande', 'medecin'];
  const neufs = TENUES.map(([r]) => r);
  const melees: Role[] = Array.from({ length: 26 }, (_, i) => (i % 13 < 8 ? neufs[Math.floor(i / 13) * 8 + (i % 13)]! : autres[Math.floor(i / 13) * 5 + (i % 13) - 8]!));
  const e = 26;
  const [w, h] = [1180, 210];
  [[14, 0], [22, 0], [14, 1]].forEach(([heure, hiver], n) => {
    const climat = hiver ? HIVER : ETE;
    rendreScene(ctx, [pre(w / e, h / e, climat.neige), ...melees.map((role, i) => creerPersonnage({ role, graine: 40 + i * 5, variante: 0 }, { x: 1.9 + (i % 13) * 3.4, y: 2 + Math.floor(i / 13) * 3.9, angle: 0.6 + i * 0.35, pose: i % 3 ? 'marcher' : 'debout', phase: (i * 0.17) % 1 }, 'exterieurBas', climat))],
      envPourHeure(heure!, { pxParM: e, climat }), { cx: w / e / 2, cy: h / e / 2, echelle: e, px: 0, py: n * (h + 34), largeur: w, hauteur: h });
    melees.forEach((r, i) => titre(ctx, `${NOUVEAUX_ROLES.has(r) ? '* ' : ''}${ROLES[r].nom.split(' ')[0]}`, (1.9 + (i % 13) * 3.4) * e, n * (h + 34) + (i < 13 ? h + 9 : h + 24), 11));
  });
  // Les premiers de chaque rang, agrandis deux fois sans lissage : ce que l'œil reçoit vraiment.
  ctx.imageSmoothingEnabled = false;
  const copie = document.createElement('canvas');
  [copie.width, copie.height] = [w, h];
  copie.getContext('2d')!.drawImage(ctx.canvas, 0, 0, w, h, 0, 0, w, h);
  ctx.drawImage(copie, 0, 12, 590, 90, 0, 735, 1180, 180);
  ctx.drawImage(copie, 0, 112, 590, 90, 0, 920, 1180, 180);
  return ctx.canvas;
}

export const PLANCHES: Record<string, () => HTMLCanvasElement | null> = {
  // L'habit porté (chapitre 6) : trois propositions, rien de branché dans le jeu.
  habits: plancheDesHabits, mesures_habits: mesuresDesHabits,
  ressources, etages, 'ateliers-jour': () => ateliers(15), 'ateliers-nuit': () => ateliers(23), 'ateliers-hiver': () => ateliers(15, 60, HIVER), jeu, rangements, soif, sentiers, tenues, 'tenues-jeu': tenuesJeu, mesures,
};
