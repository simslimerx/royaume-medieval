import type { Climat, Espece, TypeLieu } from '../carte/contrat';
import type { IdFinition } from '../donnees/finitions';
import { MURS, SOLS, TOITS } from '../donnees/materiaux';
import { ANIMAUX, LIEUX, ROCHERS, type TypeRocher } from '../donnees/nature';
import { OUVERTURES } from '../donnees/ouvertures';
import { COTE_DALLE } from '../jeu/contrat';
import { masqueRectangle } from '../modele/masque';
import { accorder } from '../modele/pont';
import { LARGEUR_PORTAIL } from '../modele/portails';
import { type GenreMur, type PlanMaison, type PlanMurs, SANS_SOL } from '../modele/plan';
import type { ObjetScene, Vec } from '../rendu/contrat';
import { envPourHeure } from '../rendu/env';
import { creerBattant, creerExterieur, creerPont, creerTrace } from '../rendu/exterieur';
import { creerDallages } from '../rendu/exterieur/dallages';
import { neigeSur } from '../rendu/exterieur/neige';
import { etatDe, verdure } from '../rendu/exterieur/saisons';
import { type Boite, courbe, rectangle } from '../rendu/formes';
import { lumierePiece } from '../rendu/lumieres';
import { creerMaison } from '../rendu/maison';
import { dessinerSol } from '../rendu/maison/sols';
import { creerMeuble } from '../rendu/meubles';
import { POSE_REPOS, creerLieu, creerRocherSauvage, dessinerAnimal, ombreAnimal } from '../rendu/nature';
import { nappeEau } from '../rendu/nature/outils';
import { PALETTE } from '../rendu/palette';
import { rendreScene } from '../rendu/pipeline';
import { herbe } from '../rendu/textures';
import { placer } from '../rendu/volume';
import { PONTS, cloturePortail, estPont } from './chemins';
import { CHAISE_TEMOIN, TEMOIN } from './finitions';
import type { EntreeCatalogue } from './index';
import { sorteNature } from './nature';
import { hauteurPaysage, peindrePaysage } from './paysage';
import { MURETS } from './structures';
import { paysageDe } from './terrains';

export const HEURE_JOUR = 15;
export const HEURE_NUIT = 23;

/** Ce que montre une vignette : `cx`, `cy` au centre, `hauteur` mètres de haut en bas. */
interface Cadre {
  cx: number;
  cy: number;
  hauteur: number;
}

/** Graine stable tirée du nom : le même objet a toujours le même dessin. */
const graineDe = (cle: string, modele: number): number => [...cle].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 9973, 7) + modele;

/** Comment un meuble est amélioré. */
interface Habit {
  finition?: IdFinition;
  /** Cran de garniture imposé, 1 à 4. */
  garniture?: number;
}

function objetsDe(e: EntreeCatalogue, modele: number, habit: Habit = {}): ObjetScene[] {
  const o = { modele, graine: graineDe(e.cle, modele) };
  if (e.source === 'meuble') return creerMeuble(e.id, 0, 0, 0, { ...o, ...habit });
  if (e.taille?.forme !== 'trace') return creerExterieur(e.id, 0, 0, 0, o);
  // Un angle puis une courbe : les deux façons de tracer.
  return creerTrace(e.id, [{ x: -1.35, y: 1.2 }, { x: -1.25, y: -0.8 }, ...courbe([{ x: -1.25, y: -0.8 }, { x: 0.2, y: -0.75 }, { x: 1.4, y: -0.05 }]).slice(1)], o);
}

const encombrements = new Map<string, Boite>();
let mesureur: CanvasRenderingContext2D | null = null;

/** Place peinte par un modèle (m). Un meuble remplit la place écrite dans sa fiche ; au-dehors, elle est mesurée sur un petit dessin d'essai : tout objet est ainsi centré, même un lampadaire à potence. */
function encombrement(e: EntreeCatalogue, modele: number): Boite {
  const cle = `${e.cle}-${modele}`;
  const connu = encombrements.get(cle);
  if (connu) return connu;
  const t = e.taille;
  if (e.source === 'meuble' && t?.forme === 'rectangle') return { x0: -t.l / 2, y0: -t.h / 2, x1: t.l / 2, y1: t.h / 2 };
  const demi = t?.forme === 'rectangle' ? Math.max(t.l, t.h) : t?.forme === 'rond' ? Math.max(1.2, t.diametre) : 2.4;
  const n = 128;
  if (!mesureur) {
    const c = document.createElement('canvas');
    c.width = c.height = n;
    mesureur = c.getContext('2d', { willReadFrequently: true })!;
  }
  const ctx = mesureur;
  const px = n / (2 * demi);
  const env = envPourHeure(HEURE_JOUR, { pxParM: px });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, n, n);
  for (const o of objetsDe(e, modele)) {
    ctx.save();
    ctx.setTransform(px, 0, 0, px, n / 2, n / 2);
    o.dessiner(ctx, env);
    ctx.restore();
  }
  const { data } = ctx.getImageData(0, 0, n, n);
  const colonnes = new Array<number>(n).fill(0);
  const lignes = new Array<number>(n).fill(0);
  for (let i = 0; i < n * n; i++) {
    // Au-dessous, ce n'est que l'ombre qui ancre l'objet au sol.
    if (data[i * 4 + 3]! < 150) continue;
    colonnes[i % n]!++;
    lignes[Math.floor(i / n)]!++;
  }
  // Quelques points isolés (pétales tombés) ne comptent pas.
  const etendue = (t: number[]): [number, number] => {
    const pleins = t.flatMap((v, i) => (v > 4 ? [i] : []));
    return [pleins[0] ?? -1, (pleins.pop() ?? -1) + 1];
  };
  const [x0, x1] = etendue(colonnes);
  const [y0, y1] = etendue(lignes);
  const m = (v: number): number => v / px - demi;
  if (x0 < 0 || y0 < 0) throw new Error(`Rien de dessiné : ${cle}`);
  const b: Boite = { x0: m(x0), y0: m(y0), x1: m(x1), y1: m(y1) };
  encombrements.set(cle, b);
  return b;
}

/** Mesure un modèle de plus avant le dessin : un arbre et ses variantes prennent sinon trop de temps d'un coup. Vrai quand tout est prêt. */
export function preparerVignette(e: EntreeCatalogue): boolean {
  if (e.source !== 'exterieur' && e.source !== 'mobilier') return true;
  const manque = e.modeles.findIndex((_, i) => !encombrements.has(`${e.cle}-${i}`));
  if (manque < 0) return true;
  encombrement(e, manque);
  return manque === e.modeles.length - 1;
}

const borner = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** Tous les modèles d'un élément sont montrés à la même échelle. */
function cadrer(e: EntreeCatalogue, modele: number, impose?: number): Cadre {
  const boites = e.modeles.map((_, i) => encombrement(e, i));
  const b = boites[modele]!;
  const cote = Math.max(...boites.flatMap((q) => [q.x1 - q.x0, q.y1 - q.y0]));
  // Un petit objet garde un peu d'espace ; une lampe en garde davantage, pour qu'on voie son halo.
  const mini = e.source === 'meuble' ? (e.eclaireLaNuit ? borner(cote * 2.6, 0.75, 1.4) : 0.8) : e.eclaireLaNuit ? borner(cote * 2.6, 1.7, 2.9) : 1.3;
  return { cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, hauteur: impose ?? Math.max(mini, cote * 1.24) };
}

/** Hauteur (m) que montre d'ordinaire la vignette carrée d'un meuble ou d'un objet d'extérieur. */
export const hauteurCadre = (e: EntreeCatalogue): number => cadrer(e, 0).hauteur;

/** Place prise par un objet et un peu de sol autour (m), pour le montrer à sa vraie taille. */
export function placeReelle(e: EntreeCatalogue): { l: number; h: number } {
  const boites = e.modeles.map((_, i) => encombrement(e, i));
  const cote = (f: (b: Boite) => number): number => Math.max(0.9, Math.max(...boites.map(f)) + 0.3);
  return { l: cote((b) => b.x1 - b.x0), h: cote((b) => b.y1 - b.y0) };
}

const gazon = (zone: Vec[], graine: number): ObjetScene => ({
  couche: 'sol',
  dessiner(ctx, env) {
    herbe(ctx, zone, { graine, teinte: verdure(PALETTE.herbe, etatDe(env)) });
    const neige = env.climat?.neige ?? 0;
    if (neige > 0) neigeSur(ctx, [zone], neige, env.nuit, { graine });
  },
});

/** Sol de pièce qui remplit la vignette ; `lampe` : une lumière hors champ l'éclaire la nuit. `murs` : là où tombe l'ombre du pied des murs. */
function plancher(sol: string, zone: Vec[], c: Cadre, graine: number, lampe: boolean, murs = zone): ObjetScene {
  const objet: ObjetScene = { couche: 'plancher', dessiner: (ctx, env) => dessinerSol(ctx, { id: 'fond', contour: zone, sol, mur: '' }, murs, graine, env) };
  if (lampe) objet.lumieres = () => [lumierePiece(zone, c.cx, c.cy - c.hauteur * 0.7, { rayon: c.hauteur * 1.6, intensite: 0.85, scintille: false })];
  return objet;
}

/** Le matériau d'un niveau donné, ou le meilleur en dessous : une chaumière n'a pas de sol en marbre. */
function assorti(liste: Readonly<Record<string, { id: string; niveau: number; dehors?: true }>>, niveau = 1): string {
  const tous = Object.values(liste).filter((m) => !m.dehors).sort((a, b) => a.niveau - b.niveau);
  return (tous.filter((m) => m.niveau <= niveau).pop() ?? tous[0]!).id;
}

/** Rocher, lieu ou animal de la carte, chacun à l'échelle qui le montre le mieux. */
function sceneNature(e: EntreeCatalogue, modele: number, graine: number, rapport: number, climat?: Climat): { objets: ObjetScene[]; cadre: Cadre } {
  const cadrerSur = (hauteur: number): { cadre: Cadre; zone: Vec[] } => ({ cadre: { cx: 0, cy: 0, hauteur: hauteur / Math.min(1, rapport) }, zone: rectangle(0, 0, (hauteur * rapport) / Math.min(1, rapport) + 0.4, hauteur / Math.min(1, rapport) + 0.4) });
  const o = { climat };
  const sorte = sorteNature(e);
  if (sorte === 'lieu') {
    const type = e.id as TypeLieu;
    const { cadre, zone } = cadrerSur(LIEUX[type].rayon * 2.15);
    return { cadre, objets: [gazon(zone, graine), ...creerLieu({ id: e.cle, type, modele, x: 0, y: 0, angle: 0, rayon: LIEUX[type].rayon }, o)] };
  }
  if (sorte === 'rocher') {
    const type = e.id as TypeRocher;
    const { cadre, zone } = cadrerSur(ROCHERS[type].modeles[modele]!.rayon * 2.9);
    return { cadre, objets: [gazon(zone, graine), ...creerRocherSauvage({ id: e.cle, type, modele, x: 0, y: 0, angle: 0, echelle: 1 }, o)] };
  }
  const espece = e.id as Espece;
  const { cadre, zone } = cadrerSur(ANIMAUX[espece].longueur * 1.75);
  const options = { graine, climat };
  const animal: ObjetScene = { couche: 'exterieurBas', dessiner: (ctx, env) => dessinerAnimal(ctx, espece, POSE_REPOS, env, options) };
  const dansLeau = ['nageur', 'poisson'].includes(ANIMAUX[espece].allure);
  if (ANIMAUX[espece].allure !== 'poisson') animal.dessinerOmbre = (ctx, env) => ombreAnimal(ctx, espece, POSE_REPOS, env, options);
  // Les rives restent loin du cadre : on est au milieu de l'eau.
  const large = rectangle(0, 0, cadre.hauteur * 3 + 4, cadre.hauteur * 3 + 4);
  const eau: ObjetScene = { couche: 'sol', dessiner: (ctx, env) => nappeEau(ctx, env, { forme: large, graine: 4 }, climat) };
  return { cadre, objets: [dansLeau ? eau : gazon(zone, graine), placer(animal, 0, 0, -0.35)] };
}

/** Muret, halle ou passage, faits comme par l'outil Mur. */
function sceneStructure(e: EntreeCatalogue, modele: number, graine: number, rapport: number): { objets: ObjetScene[]; cadre: Cadre } {
  const fond = (c: Cadre): ObjetScene => gazon(rectangle(c.cx, c.cy, c.hauteur * rapport + 0.4, c.hauteur + 0.4), graine);
  const batir = (coins: [number, number][], murs: { a: number; b: number; materiau: string; genre?: GenreMur }[]): PlanMurs => {
    let n = 0;
    return accorder({
      id: e.cle, x: 0, y: 0, angle: 0, graine, toit: 'chaume', pieces: [], ouvertures: [], salles: [],
      coins: coins.map(([x, y], i) => ({ id: `c${i}`, x, y })), murs: murs.map((m, i) => ({ ...m, id: `m${i}`, a: `c${m.a}`, b: `c${m.b}` })),
    }, (g) => `${g}-${++n}`, null, SANS_SOL);
  };
  if (e.id === 'muret') {
    const cadre: Cadre = { cx: 0, cy: 0, hauteur: 3.4 / Math.min(1, rapport) };
    const materiau = MURETS[modele]!;
    return { cadre, objets: [fond(cadre), ...creerMaison(batir([[-1.25, 6], [-1.25, -0.7], [6, -0.7]], [{ a: 0, b: 1, materiau, genre: 'muret' }, { a: 1, b: 2, materiau, genre: 'muret' }]))] };
  }
  if (e.id === 'poteaux') {
    const cadre: Cadre = { cx: 0, cy: 0.1, hauteur: 7 / Math.min(1, rapport) };
    const cote = (a: number) => ({ a, b: (a + 1) % 4, materiau: 'bois', genre: 'poteaux' as const });
    return { cadre, objets: [fond(cadre), ...creerMaison(batir([[-2.6, -1.8], [2.6, -1.8], [2.6, 1.8], [-2.6, 1.8]], [0, 1, 2, 3].map(cote)), { opaciteToit: modele ? 1 : 0 })] };
  }
  const cadre: Cadre = { cx: 0, cy: 0, hauteur: 2.4 / Math.min(1, rapport) };
  const [y, demi] = [0.05 * cadre.hauteur, 4];
  const piece = (id: string, haut: number, bas: number) => ({ id, contour: [{ x: -demi, y: haut }, { x: demi, y: haut }, { x: demi, y: bas }, { x: -demi, y: bas }], sol: 'bois', mur: 'pierre' });
  const plan: PlanMaison = {
    id: e.cle, x: 0, y, angle: 0, toit: 'tuiles', graine, pieces: [piece('p', 0, 3), ...(modele ? [piece('q', -3, 0)] : [])],
    ouvertures: [{ id: 'o', type: 'porte', pieceId: 'p', cote: 0, position: 0.5, largeur: 1.1, libre: true }],
  };
  return { cadre, objets: [fond(cadre), ...creerMaison(plan, { opaciteToit: 0, piecesEclairees: ['p', 'q'], meubles: { p: creerMeuble('atre_pierre', 0, 2.6, Math.PI, { graine }), q: creerMeuble('atre_pierre', 0, -2.6, 0, { graine }) } })] };
}

/** Un chemin peint jusqu'aux deux rives, et le pont qu'il bâtit. */
function scenePont(modele: number, graine: number, rapport: number, climat?: Climat): { objets: ObjetScene[]; cadre: Cadre } {
  const cadre: Cadre = { cx: 0, cy: 0, hauteur: 15 / Math.min(1, rapport) };
  const { sol } = PONTS[modele]!;
  const [large, rive, cote] = [2, 4.5, 80];
  const n = cote / COTE_DALLE;
  // La rivière du catalogue passe en biais : on la redresse pour que le pont la prenne de face.
  const portee = Math.hypot(cadre.hauteur * rapport, cadre.hauteur) + 2;
  const terrain = placer(peindrePaysage({ sorte: 'eau', eau: 'riviere' }, portee, portee, climat)[0]!, 0, 0, Math.PI / 2 - Math.atan(5 / 11));
  const bande = (x: number): ObjetScene[] => creerDallages([{ sol, graine, cases: masqueRectangle(n, n, (x + cote / 2) / COTE_DALLE, (cote / 2 - large / 2) / COTE_DALLE, 20 / COTE_DALLE, large / COTE_DALLE) }]).map((o) => placer(o, -cote / 2, -cote / 2));
  return { cadre, objets: [terrain, ...bande(-rive - 20), ...bande(rive), ...creerPont({ a: { x: -rive, y: 0 }, b: { x: rive, y: 0 }, largeur: large, sol, graine })] };
}

/** Un portail à demi ouvert au milieu de sa clôture. */
function scenePortail(type: string, modele: number, graine: number, rapport: number): { objets: ObjetScene[]; cadre: Cadre } {
  const cadre: Cadre = { cx: 0, cy: 0.1, hauteur: 3.2 / Math.min(1, rapport) };
  const [demi, largeur] = [Math.max(4, cadre.hauteur * rapport), LARGEUR_PORTAIL.defaut];
  const cloture = { type, modele: 0, graine };
  return { cadre, objets: [
    gazon(rectangle(cadre.cx, cadre.cy, cadre.hauteur * rapport + 0.4, cadre.hauteur + 0.4), graine),
    ...creerTrace(type, [{ x: -demi, y: 0 }, { x: demi, y: 0 }], { modele: 0, graine, portails: [{ ou: demi, largeur, modele }] }),
    creerBattant(cloture, modele, { x: -largeur / 2, y: 0 }, { x: largeur / 2, y: 0 }, { ouverture: 0.35 }),
  ] };
}

function scene(e: EntreeCatalogue, modele: number, rapport: number, hauteur?: number, habit?: Habit, climat?: Climat): { objets: ObjetScene[]; cadre: Cadre } {
  const graine = graineDe(e.cle, modele);
  const zoneDe = (c: Cadre, marge = 0): Vec[] => rectangle(c.cx, c.cy, c.hauteur * rapport + marge, c.hauteur + marge);
  const centre = (hauteur: number): Cadre => ({ cx: 0, cy: 0, hauteur });

  if (estPont(e)) return scenePont(modele, graine, rapport, climat);
  const cloture = cloturePortail(e);
  if (cloture) return scenePortail(cloture, modele, graine, rapport);
  if (e.source === 'structure') return sceneStructure(e, modele, graine, rapport);
  const paysage = paysageDe(e);
  if (paysage) {
    const cadre = centre(hauteurPaysage(paysage) / Math.min(1, rapport));
    return { cadre, objets: peindrePaysage(paysage, cadre.hauteur * rapport, cadre.hauteur, climat) };
  }
  if (e.source === 'nature') return sceneNature(e, modele, graine, rapport, climat);
  if (e.source === 'sol') {
    const cadre = centre(1.9);
    return { cadre, objets: [plancher(e.id, zoneDe(cadre), cadre, graine, true)] };
  }
  if (e.source === 'mur') {
    // L'angle d'une grande pièce : l'herbe dehors, le sol dedans, et une fenêtre.
    const cadre = centre(2);
    const x = (-cadre.hauteur * rapport) / 2 + 0.6;
    const y = -0.3;
    const plan: PlanMaison = {
      id: e.cle, x: 0, y: 0, angle: 0, toit: assorti(TOITS, e.niveau), graine,
      pieces: [{ id: 'p', contour: [{ x, y }, { x: x + 9, y }, { x: x + 9, y: y + 3 }, { x, y: y + 3 }], sol: assorti(SOLS, e.niveau), mur: e.id }],
      ouvertures: [{ id: 'f', type: 'fenetre', pieceId: 'p', cote: 0, position: (cadre.hauteur * rapport - 0.6) / 2 / 9, largeur: 0.8 }],
    };
    return { cadre, objets: [gazon(zoneDe(cadre, 0.4), graine), ...maison(plan, 0, { x: 0.6, y: y + 2.4 })] };
  }
  if (e.source === 'toit') {
    const cadre = { cx: 0, cy: 0.3, hauteur: Math.max(4.7, 6.2 / rapport) };
    const plan: PlanMaison = {
      id: e.cle, x: -2.4, y: -1.35, angle: 0, toit: e.id, graine,
      pieces: [{ id: 'p', contour: [{ x: 0, y: 0 }, { x: 4.8, y: 0 }, { x: 4.8, y: 2.5 }, { x: 0, y: 2.5 }], sol: assorti(SOLS, e.niveau), mur: assorti(MURS, e.niveau) }],
      ouvertures: [
        { id: 'e', type: 'porte', pieceId: 'p', cote: 2, position: 0.62, largeur: 0.9 },
        { id: 'f', type: 'fenetre', pieceId: 'p', cote: 2, position: 0.22, largeur: 0.8 },
      ],
    };
    return { cadre, objets: [gazon(zoneDe(cadre, 0.4), graine), ...maison(plan, 1, { x: 2.4, y: 1.25 })] };
  }
  if (e.source === 'ouverture') {
    // Un bout de mur vu de près, le dehors au-dessus, côté soleil, la pièce habitée au-dessous : la nuit, on voit ce qui en sort.
    const fiche = OUVERTURES[e.id]!;
    const { type, largeur } = fiche;
    const cadre = centre(Math.max(2.1, (largeur + 0.9) / Math.min(1, rapport)));
    const demi = Math.max(3, cadre.hauteur * rapport);
    if (fiche.type === 'porte' && fiche.muret) {
      // Un portillon ferme un muret : de l'herbe des deux côtés.
      const muret: PlanMaison = {
        id: e.cle, x: 0, y: -0.12 * cadre.hauteur, angle: 0, toit: 'chaume', graine, pieces: [], salles: [],
        coins: [{ id: 'a', x: -demi, y: 0 }, { id: 'b', x: demi, y: 0 }], murs: [{ id: 'm', a: 'a', b: 'b', materiau: assorti(MURS, Math.max(3, e.niveau ?? 1)), genre: 'muret' }],
        ouvertures: [{ id: 'o', type, pieceId: '', cote: 0, position: 0.5, largeur, style: e.id, murId: 'm', surMur: 0.5 }],
      };
      return { cadre, objets: [gazon(zoneDe(cadre, 0.4), graine), ...creerMaison(muret)] };
    }
    const plan: PlanMaison = {
      id: e.cle, x: 0, y: 0.05 * cadre.hauteur, angle: 0, toit: assorti(TOITS, e.niveau), graine,
      pieces: [{ id: 'p', contour: [{ x: -demi, y: 0 }, { x: demi, y: 0 }, { x: demi, y: 3 }, { x: -demi, y: 3 }], sol: assorti(SOLS, e.niveau), mur: assorti(MURS, e.niveau) }],
      ouvertures: [{ id: 'o', type, pieceId: 'p', cote: 0, position: 0.5, largeur, style: e.id }],
    };
    return { cadre, objets: [gazon(zoneDe(cadre, 0.4), graine), ...maison(plan, 0, { x: 0, y: 2.6 })] };
  }
  const cadre = cadrer(e, modele, hauteur);
  const fond = e.source === 'meuble' ? plancher(assorti(SOLS, Math.min(2, e.niveau ?? 1)), zoneDe(cadre), cadre, graine, !e.eclaireLaNuit, zoneDe(cadre, 0.9)) : gazon(zoneDe(cadre, 0.4), graine);
  // Une enseigne ou une lanterne murale : l'origine est sur la face du mur.
  if (e.source === 'mobilier' && e.contreMur) {
    cadre.cy -= 0.12;
    cadre.hauteur += 0.24;
    const demi = cadre.hauteur * rapport;
    return { cadre, objets: [fond, ...creerTrace('muret_pierre', [{ x: cadre.cx - demi, y: -0.25 }, { x: cadre.cx + demi, y: -0.25 }], { graine, modele: 0 }), ...objetsDe(e, modele)] };
  }
  return { cadre, objets: [fond, ...objetsDe(e, modele, habit)] };
}

/** Maison habitée. Un âtre, caché par le toit ou hors du cadre, l'éclaire : sans lui, elle resterait sombre la nuit. */
const maison = (plan: PlanMaison, opaciteToit: number, atre: Vec): ObjetScene[] =>
  creerMaison(plan, { opaciteToit, piecesEclairees: ['p'], meubles: { p: creerMeuble('atre_pierre', atre.x, atre.y, Math.PI, { graine: plan.graine }) } });

/** Peint un modèle sur toute la surface du canevas (dont `width` et `height` sont déjà réglés). `hauteur` : mètres montrés de haut en bas, pour comparer des objets à la même échelle. `finition` : celle d'un meuble amélioré ; `garniture` : ses accessoires, de 1 à 4 ; `climat` : la saison (absent : plein été). */
export function dessinerVignette(canevas: HTMLCanvasElement, e: EntreeCatalogue, modele: number, nuit: boolean, hauteur?: number, finition?: IdFinition, garniture?: number, climat?: Climat): void {
  const { objets, cadre } = scene(e, modele, canevas.width / canevas.height, hauteur, { finition, garniture }, climat);
  peindre(canevas, objets, cadre, nuit, climat);
}

function peindre(canevas: HTMLCanvasElement, objets: ObjetScene[], cadre: Cadre, nuit: boolean, climat?: Climat): void {
  const { width, height } = canevas;
  const echelle = height / cadre.hauteur;
  rendreScene(canevas.getContext('2d')!, objets, envPourHeure(nuit ? HEURE_NUIT : HEURE_JOUR, { pxParM: echelle, temps: 1.3, climat }), {
    cx: cadre.cx, cy: cadre.cy, echelle, px: 0, py: 0, largeur: width, hauteur: height,
  });
}

/** Le meuble témoin et sa chaise dans une finition : toujours les mêmes, seule la matière change. */
export function dessinerFinition(canevas: HTMLCanvasElement, finition: IdFinition, nuit: boolean): void {
  const rapport = canevas.width / canevas.height;
  const cadre: Cadre = { cx: 0, cy: 0, hauteur: Math.max(1.7, 1.7 / rapport) };
  const zone = rectangle(0, 0, cadre.hauteur * rapport, cadre.hauteur);
  peindre(canevas, [
    plancher('pierre', zone, cadre, 3, true, rectangle(0, 0, cadre.hauteur * rapport + 0.9, cadre.hauteur + 0.9)),
    ...creerMeuble(TEMOIN, 0, -0.4, 0, { finition, graine: 8 }),
    ...creerMeuble(CHAISE_TEMOIN, 0, 0.42, 0, { finition, modele: 1, graine: 8 }),
  ], cadre, nuit);
}
