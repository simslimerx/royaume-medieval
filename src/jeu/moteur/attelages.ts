import type { VueAttelage, VueBete, VueCharretteFamille } from '../../simulation';
import { CHARIOT } from '../../simulation/donnees/attelage';
import { graineTexte } from '../../rendu/alea';
import type { ObjetScene, Vec } from '../../rendu/contrat';
import { tourner } from '../../rendu/formes';
import { creerFilDePeche } from '../../rendu/chantiers';
import {
  EMPRISE_BRANCARDS, type EspeceBete, FICHES_BETES, PIVOT, cleBete, cleBrouette, cleCharrette, creerAraire, creerAraireAuRepos, creerBrancards, creerBrouette, creerChariot,
  creerLonge, dessinerBete, dessinerCordeMenee, dessinerRoues, licolDe, placeAttelee, poseBete, positionAuPiquet,
} from '../../rendu/attelage';
import { GRANDEUR, apparenceDe, mainDroite } from '../../rendu/personnages';
import { contient } from './placement';
import type { Etape } from './etapes';
import type { Figure, Passant } from './foule';

/**
 * L'âne, le cheval, la charrette et l'araire, tels que `attelage(etat, gens)` les donne à chaque image ; et le fil de qui pêche.
 * Ils se peignent avec les gens (`Foule`) : le cavalier et son cheval glissent dans la même image, sans se décaler.
 */

/** Attitudes par seconde d'une bête à l'arrêt, et du bouchon sur l'eau. */
const CADENCE = 4;
/** Attitudes par pas d'une bête. */
const PAS = 12;
/** Terre remuée : elle avance d'une motte à la fois (m). */
const MOTTE = 0.085;
/** Neuf clous par roue : la jante est la même après cette distance (m). Attitudes entre deux clous. */
const [CLOU, CRANS_ROUE] = [(0.44 * 2 * Math.PI) / 9, 3] as const;
/** Ce qu'il faut autour du milieu d'une bête (m). */
const DEMI_BETE = { ane: 1.08, cheval: 1.5 } as const;
/** Hauteurs où l'on répète chaque silhouette : assez serrées pour que l'ombre d'une patte ou d'un brancard ne fasse pas de barreaux. */
const jusqua = (haut: number): number[] => Array.from({ length: Math.ceil(haut / 0.11) }, (_, i, l = Math.ceil(haut / 0.11)) => (haut * (i + 1)) / l);
const HAUTS = { ane: jusqua(1), cheval: jusqua(1.35), couche: jusqua(0.4), chariot: jusqua(1.1), araire: jusqua(0.35), brouette: jusqua(0.55), corde: [0.7, 0.74], ras: [0.02, 0.03, 0.04] } as const;

const peindre = (objets: () => readonly ObjetScene[], dx = 0, dy = 0): Figure['peindre'] => (ctx, env) => {
  ctx.translate(-dx, -dy);
  for (const o of objets()) o.dessiner(ctx, env);
};
/** Un point du repère d'une chose, dans le monde. */
const dans = (q: Vec & { angle: number }, p: Vec): Vec => {
  const v = tourner(p, q.angle);
  return { x: q.x + v.x, y: q.y + v.y };
};
const cran = (v: number, pas: number): number => Math.floor(v / pas + 1e-6) * pas;

function longe(id: string, espece: EspeceBete, ou: Parameters<typeof licolDe>[1], piquet: Vec, graine: number, saison: string, longueur?: number): Figure {
  const l = licolDe(espece, ou);
  // À dix centimètres près : la corde bouge trop peu pour valoir plus de coups de pinceau.
  const [x, y] = [Math.round((l.x - piquet.x) * 10) / 10, Math.round((l.y - piquet.y) * 10) / 10];
  const milieu = { x: x / 2, y: y / 2 };
  return {
    id, x: piquet.x + milieu.x, y: piquet.y + milieu.y, angle: 0, demi: Math.max(1, Math.max(Math.abs(x), Math.abs(y)) / 2 + 0.95), cases: 1, cle: `longe|${graine}|${longueur ?? ''}|${x}|${y}|${saison}`, hauts: HAUTS.ras,
    peindre: peindre(() => creerLonge({ x, y }, { x: 0, y: 0 }, { graine, ...(longueur && { longueur }) }), milieu.x, milieu.y),
  };
}

/** Au-delà, il ne la tient plus (m) : elle l'attend à l'entrée d'une cour, et lui porte à pied. Menée, sa corde ne passe jamais 1,8 m. */
export const CORDE_MAX = 2;
/**
 * La corde d'une bête que l'on mène, au bât, à la longe ou devant la charrette : d'un seul tenant, de la main de qui la tient à l'anneau du
 * licol, là où ils sont vraiment à cet instant. Elle tourne et s'allonge avec eux ; son image ne change que tous les cinq centimètres.
 */
function corde(id: string, main: Vec, licol: Vec, graine: number, saison: string): Figure | null {
  const d = Math.hypot(licol.x - main.x, licol.y - main.y);
  if (d > CORDE_MAX) return null;
  const l = Math.max(0.05, Math.round(d * 20) / 20);
  return {
    // Le même demi-côté que la bête, au moins : de loin, elles s'effacent ensemble.
    id: `corde/${id}`, x: (main.x + licol.x) / 2, y: (main.y + licol.y) / 2, angle: Math.atan2(licol.y - main.y, licol.x - main.x), demi: Math.max(1.08, l / 2 + 0.1), hauts: HAUTS.corde,
    long: l, cle: `corde|${graine}|${l.toFixed(2)}|${saison}`, peindre: (ctx) => { ctx.translate(-l / 2, 0); dessinerCordeMenee(ctx, l, graine); },
  };
}
/** Où est la main droite de cette personne, telle qu'on la dessine. */
export function mainDe(g: Pick<Passant, 'x' | 'y' | 'personne' | 'dessin'>): Vec {
  const k = GRANDEUR * apparenceDe(g.personne).taille;
  const m = mainDroite(g.dessin.pose ?? 'debout', g.dessin.phase);
  return dans({ x: g.x, y: g.y, angle: g.dessin.angle ?? 0 }, { x: m.x * k, y: m.y * k });
}

/** Longe entière : la bête fait un tour large autour de son piquet. Raccourcie : elle tourne au plus près (m). */
const [LARGE, COURTE] = [2.9, { longe: 1.45, place: 1.65 }] as const;
/**
 * Où elle tourne sans passer sous la caravane, une charrette ou un toit, qui la cacheraient : près d'eux, sa longe est plus courte, et son
 * piquet s'écarte d'un pas s'il le faut. Dans un abri (le piquet est dedans), rien ne change.
 */
export function placeAuPiquet(piquet: Vec, obstacles: readonly (readonly Vec[])[]): { piquet: Vec; longueur?: number } {
  let pres: { d: number; x: number; y: number } | null = null;
  for (const o of obstacles) {
    if (contient(o, piquet)) continue;
    o.forEach((a, i) => {
      const b = o[(i + 1) % o.length]!;
      const [ux, uy] = [b.x - a.x, b.y - a.y];
      const t = Math.max(0, Math.min(1, ((piquet.x - a.x) * ux + (piquet.y - a.y) * uy) / (ux * ux + uy * uy || 1)));
      const [x, y] = [a.x + ux * t, a.y + uy * t];
      const d = Math.hypot(piquet.x - x, piquet.y - y);
      if (d < (pres?.d ?? LARGE)) pres = { d, x, y };
    });
  }
  if (!pres) return { piquet };
  const { d, x, y } = pres as { d: number; x: number; y: number };
  const k = d < 1e-3 ? 0 : Math.max(0, COURTE.place - d) / d;
  return { piquet: { x: piquet.x + (piquet.x - x) * k, y: piquet.y + (piquet.y - y) * k }, longueur: COURTE.longe };
}
/** Ce que couvre une charrette dételée, brancards à terre. */
const emprise = (c: Vec & { angle: number }): Vec[] => [[-2.45, -1.2], [3.4, -1.2], [3.4, 1.2], [-2.45, 1.2]].map(([x, y]) => dans(c, { x: x!, y: y! }));

function bete(b: VueBete, temps: number, saison: string, obstacles: readonly (readonly Vec[])[], meneur?: Passant): Figure[] {
  const graine = graineBete(b.id);
  // En marche, seul son pas la change.
  const T = b.allure === 'arret' ? cran(temps, 1 / CADENCE) : 0;
  const auPiquet = b.avec === 'longe' && b.dessin === 'broute' && b.piquet;
  // À l'attache, elle fait seule le tour de son piquet.
  const la = auPiquet ? placeAuPiquet(b.piquet!, obstacles) : null;
  const ou = la ? positionAuPiquet(b.espece, la.piquet, temps, graine, la.longueur) : null;
  // Son corps glisse à chaque image ; son attitude et sa corde suivent la cadence.
  const alors = la && positionAuPiquet(b.espece, la.piquet, T, graine, la.longueur);
  const phase = (Math.floor((((b.phase % 1) + 1) % 1) * PAS) + 0.5) / PAS;
  const o = { graine, temps: T, allure: b.allure, monte: b.monte, charge: b.charges, ressource: b.charge[0]?.ressource, ...(b.allure !== 'arret' && { phase, ...(b.meneur !== undefined && !b.monte && { regard: 0 }) }) };
  const pose = alors ? { ...alors.pose, phase: (Math.floor((((alors.pose.phase % 1) + 1) % 1) * PAS) + 0.5) / PAS, marche: Math.round(alors.pose.marche * 4) / 4 } : poseBete(b.espece, b.dessin, o);
  const place = ou ?? { x: b.x, y: b.y, angle: b.angle };
  const corps: Figure = {
    id: `bete/${b.id}`, x: place.x, y: place.y, angle: place.angle, demi: DEMI_BETE[b.espece], hauts: b.dessin === 'couche' ? HAUTS.couche : HAUTS[b.espece],
    cle: `${cleBete(b.espece, b.dessin, pose, o)}|${pose.marche}|${saison}`,
    peindre: (ctx, env) => dessinerBete(ctx, env, b.espece, b.dessin, pose, o),
  };
  return b.avec === 'longe' && b.piquet ? [longe(`longe/${b.id}`, b.espece, { ...(alors ?? place), pose }, la?.piquet ?? b.piquet, graine, saison, la?.longueur), corps] : [corps, ...tenir(b, { ...place, pose }, graine, saison, meneur)];
}
/** Sa corde, par-dessus la bête et sous les gens. Personne ne la tient d'en haut d'une échelle. */
function tenir(b: Pick<VueBete, 'id' | 'espece' | 'avec'>, ou: Parameters<typeof licolDe>[1], graine: number, saison: string, meneur?: Passant): Figure[] {
  if (!meneur || meneur.perche || (b.avec !== 'bat' && b.avec !== 'charrette')) return [];
  const c = corde(b.id, mainDe(meneur), licolDe(b.espece, ou), graine, saison);
  return c ? [c] : [];
}

const graineBete = (id: string): number => graineTexte(id) % 97;
function charrette(c: VueAttelage['charrettes'][number], premiere: number, temps: number, saison: string, meneur?: Passant): Figure[] {
  // La première est celle de la caravane ; chacune garde ses bois.
  const graine = c.id === CHARIOT ? premiere : graineTexte(c.id) % 97;
  const chariot = (atterre: boolean): Figure => {
    const milieu = { x: atterre ? 0.5 : -0.25, y: 0 };
    return {
      id: `chariot/${c.id}`, ...dans(c, milieu), angle: c.angle, demi: atterre ? 3 : 2.25, hauts: HAUTS.chariot, cle: `chariot|${graine}|${atterre ? 't' : ''}|${cleCharrette(c.charge, c.plein)}|${saison}`,
      peindre: peindre(() => creerChariot(graine, { charge: c.charge, plein: c.plein, atterre }), milieu.x),
    };
  };
  if (!c.bete) return [chariot(true)];
  const espece = c.bete;
  const T = c.roule ? 0 : cran(temps, 1 / CADENCE);
  const allure = c.roule ? 'marche' : 'arret';
  const foulee = FICHES_BETES[espece].foulee.marche;
  const phase = (Math.floor((((c.chemin / foulee) % 1) + 1) % 1 * PAS) + 0.5) / PAS;
  // Sa robe est celle qu'elle a au piquet.
  const o = { graine: graineBete(c.beteId ?? c.id), temps: T, allure, ...(c.roule && { phase }) } as const;
  const roues = Math.floor(c.chemin / (CLOU / CRANS_ROUE)) % CRANS_ROUE;
  const { x, y, angle } = placeAttelee(espece, c.braquage);
  const e = EMPRISE_BRANCARDS[espece];
  const milieu = (e.x0 + e.x1) / 2;
  const pose = poseBete(espece, 'attele', o);
  const la = { ...dans(c, { x, y }), angle: c.angle + angle };
  return [
    { id: `attelee/${c.id}`, ...la, demi: DEMI_BETE[espece], hauts: HAUTS[espece], cle: `${cleBete(espece, 'attele', pose, o)}|${saison}`, peindre: (ctx, env) => dessinerBete(ctx, env, espece, 'attele', pose, o) },
    // Les brancards ne changent jamais : ils tournent seulement autour de leur pivot.
    { id: `brancards/${c.id}`, ...dans({ ...dans(c, PIVOT), angle: c.angle + c.braquage }, { x: milieu, y: 0 }), angle: c.angle + c.braquage, demi: (e.x1 - e.x0) / 2 + 0.08, cases: 1, hauts: jusqua(e.hauteur), cle: `brancards|${graine}|${espece}|${saison}`, peindre: peindre(() => creerBrancards(graine, espece), milieu) },
    chariot(false),
    ...(c.roule ? [{ id: `roues/${c.id}`, x: c.x, y: c.y, angle: c.angle, demi: 1.72, hauts: HAUTS.ras, cle: `roues|${roues}`, peindre: (ctx: CanvasRenderingContext2D) => dessinerRoues(ctx, ((roues + 0.5) / CRANS_ROUE) * CLOU) }] : []),
    ...tenir({ id: c.beteId ?? c.id, espece, avec: 'charrette' }, { ...la, pose }, o.graine, saison, meneur),
  ];
}

function araire(a: NonNullable<VueAttelage['araire']>, graine: number, saison: string): Figure {
  if (!a.bete) return { id: 'araire', x: a.x, y: a.y, angle: a.angle, demi: 1.55, hauts: HAUTS.araire, cle: `araire|${graine}|${saison}`, peindre: peindre(() => creerAraireAuRepos(graine)) };
  const chemin = cran(a.chemin, MOTTE);
  const milieu = { x: -0.4, y: 0 };
  return { id: 'araire', ...dans(a, milieu), angle: a.angle, demi: 2.75, hauts: HAUTS.araire, cle: `araire|${graine}|${a.bete}|${chemin.toFixed(2)}|${saison}`, peindre: peindre(() => creerAraire(graine, { bete: a.bete, chemin }), milieu.x) };
}

function brouette(b: VueAttelage['brouettes'][number], saison: string): Figure {
  const graine = graineTexte(b.id) % 97;
  const o = { charge: b.charge, plein: b.plein, posee: b.meneur === undefined };
  const milieu = { x: 0.12, y: 0 };
  return { id: `brouette/${b.id}`, ...dans(b, milieu), angle: b.angle, demi: 0.95, hauts: HAUTS.brouette, cle: `brouette|${graine}|${cleBrouette(o)}|${saison}`, peindre: peindre(() => creerBrouette(graine, o), milieu.x) };
}

/** Tout l'attelage, du dessous au-dessus. `obstacles` : ce qui cacherait une bête (caravane, toits), dans le monde. `graine` : celle du chariot arrivé avec la caravane. `gens` : ceux que l'on dessine ; qui mène une bête en tient la corde. */
export function figuresAttelage(a: VueAttelage, graine: number, temps: number, etape: Etape, obstacles: readonly (readonly Vec[])[] = [], gens: readonly Passant[] = []): Figure[] {
  const meneurDe = (id: string | undefined): Passant | undefined => { const m = a.betes.find((b) => b.id === id)?.meneur; return m === undefined ? undefined : gens.find((g) => g.id === m); };
  const genes = [...obstacles, ...a.charrettes.filter((c) => !c.bete).map(emprise)];
  const saison = etape.cle;
  const charrettes = (attelees: boolean): Figure[] => a.charrettes.filter((c) => !!c.bete === attelees).flatMap((c) => charrette(c, graine, temps, saison, meneurDe(c.beteId)));
  return [
    // Dételées, on passe devant elles ; attelées, elles viennent avec leur bête.
    ...charrettes(false),
    ...a.brouettes.map((b) => brouette(b, saison)),
    ...(a.araire ? [araire(a.araire, graine, saison)] : []),
    ...a.betes.filter((b) => b.dessin !== 'attele').flatMap((b) => bete(b, temps, saison, genes, meneurDe(b.id))),
    ...charrettes(true),
  ];
}

/** La charrette d'une famille : le père est entre les brancards, il n'y a pas de bête. À l'arrêt, elle pose ses brancards à terre. */
export function figuresCharretteFamille(c: VueCharretteFamille, temps: number, etape: Etape): Figure[] {
  const graine = graineTexte(c.id) % 97;
  const charge = [{ ressource: 'planches', quantite: 14 }, { ressource: 'paille', quantite: 12 }, { ressource: 'tissu', quantite: 8 }, { ressource: 'meubles', quantite: 4 }];
  const vue = { ...c, bete: null, braquage: 0, charge, plein: 40, part: 0.95 };
  if (!c.roule) return charrette(vue, graine, temps, etape.cle);
  const milieu = { x: -0.25, y: 0 };
  const roues = Math.floor(c.chemin / (CLOU / CRANS_ROUE)) % CRANS_ROUE;
  const e = EMPRISE_BRANCARDS.ane;
  const m = (e.x0 + e.x1) / 2;
  return [
    { id: `brancards/${c.id}`, ...dans({ ...dans(c, PIVOT), angle: c.angle }, { x: m, y: 0 }), angle: c.angle, demi: (e.x1 - e.x0) / 2 + 0.08, cases: 1, hauts: jusqua(e.hauteur), cle: `brancards|${graine}|ane|${etape.cle}`, peindre: peindre(() => creerBrancards(graine, 'ane'), m) },
    { id: `chariot/${c.id}`, ...dans(c, milieu), angle: c.angle, demi: 2.25, hauts: HAUTS.chariot, cle: `chariot|${graine}||${cleCharrette(charge, 40)}|${etape.cle}`, peindre: peindre(() => creerChariot(graine, { charge, plein: 40, atterre: false }), milieu.x) },
    { id: `roues/${c.id}`, x: c.x, y: c.y, angle: c.angle, demi: 1.72, hauts: HAUTS.ras, cle: `roues|${roues}`, peindre: (ctx) => dessinerRoues(ctx, ((roues + 0.5) / CRANS_ROUE) * CLOU) },
  ];
}

/** Bout de la gaule levée, dans le repère de qui la tient (taille 1). */
const BOUT_DE_GAULE = { x: 0.728, y: 0.02 } as const;
/**
 * Qui pêche pour de vrai : son fil va jusqu'au point de l'eau où il a lancé. La pose `pecher_ligne` porte un petit fil à elle, devant le
 * pêcheur ; la même attitude, au premier instant de `ferrer`, tient la gaule sans fil.
 */
export function lancer<T extends Passant>(gens: readonly T[], lignes: readonly { personneId: string; eau: Vec }[], temps: number): { gens: readonly T[]; fils: Figure[] } {
  if (!lignes.length) return { gens, fils: [] };
  const fils: Figure[] = [];
  const T = cran(temps, 1 / CADENCE);
  const vus = gens.map((g) => {
    const l = lignes.find((q) => q.personneId === g.id);
    if (!l || g.dessin.pose !== 'pecher_ligne') return g;
    const k = GRANDEUR * apparenceDe(g.personne).taille;
    const de = dans({ x: g.x, y: g.y, angle: g.dessin.angle ?? 0 }, { x: BOUT_DE_GAULE.x * k, y: BOUT_DE_GAULE.y * k });
    const milieu = { x: (de.x + l.eau.x) / 2, y: (de.y + l.eau.y) / 2 };
    const vers = { x: l.eau.x - milieu.x, y: l.eau.y - milieu.y };
    const graine = graineTexte(g.id) % 97;
    fils.push({
      id: `fil/${g.id}`, ...milieu, angle: 0, demi: Math.max(1, Math.max(Math.abs(vers.x), Math.abs(vers.y)) + 0.5), hauts: HAUTS.ras, cle: `fil|${graine}|${vers.x.toFixed(2)}|${vers.y.toFixed(2)}|${T.toFixed(1)}`,
      peindre: peindre(() => creerFilDePeche(graine, { de: { x: -vers.x, y: -vers.y }, vers, temps: T })),
    });
    return { ...g, dessin: { ...g.dessin, pose: 'ferrer' as const, phase: 0 } };
  });
  return { gens: vus, fils };
}
