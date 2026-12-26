import { hacher } from '../alea';
import type { Env, ObjetScene, Vec } from '../contrat';
import { tracer } from '../encre';
import { courbe, ovale, rectangle, tourner } from '../formes';
import { type PoseAnimal, POSE_REPOS } from '../nature/deplacement';
import { dans, gelDe, rampe } from '../nature/outils';
import { ATTACHES } from '../personnages/poses';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { ombreSuspendue, ombreVolume, versLumiere } from '../volume';
import { CUIR, CUIR_CLAIR, type Dos, anneaux, bat, collier, harnais, selle } from './equipement';
import { CHARPENTES, membresCouches, peindreMembres, placerMembres, suspension } from './membres';
import { type Ctx, TOUR, cerner, effile, masse, oreilles, pelage, pois, porter, symetrique, trait, v, yeux } from './pinceaux';

/**
 * L'âne et le cheval au travail, vus de dessus, museau vers +x, autour de (0, 0). C'est l'âne de la caravane ; le cheval a la même
 * charpente, plus long d'encolure, avec sa crinière et sa queue de crins. Unité de dessin : la longueur de l'espèce.
 */
export const ESPECES = ['ane', 'cheval'] as const;
export type EspeceBete = (typeof ESPECES)[number];
export const ETATS_BETE = ['marche', 'trot', 'arret', 'broute', 'couche', 'attele', 'bate', 'selle', 'araire'] as const;
export type EtatBete = (typeof ETATS_BETE)[number];
export type Allure = 'arret' | 'marche' | 'trot';

interface Robe {
  dos: string;
  sombre: string;
  creme: string;
  /** Crins du cheval. */
  crins?: string;
  /** Tache blanche sur le front. */
  liste?: true;
  pommele?: true;
}
export const ROBES = {
  // Le premier est l'âne de la caravane.
  ane: {
    gris: { dos: '#8d8478', sombre: '#40382f', creme: '#e6dcc8' },
    brun: { dos: '#775a40', sombre: '#30241c', creme: '#dcc9a8' },
    cendre: { dos: '#b3a48d', sombre: '#5a4a3a', creme: '#f0e6d2' },
  },
  cheval: {
    bai: { dos: '#8a4f2b', sombre: '#2c1f1a', creme: '#a9683a', crins: '#33241e', liste: true },
    alezan: { dos: '#b26a34', sombre: '#74401f', creme: '#d79a5c', crins: '#e0b472', liste: true },
    gris: { dos: '#b7b3aa', sombre: '#5d5a58', creme: '#e8e4da', crins: '#77736f', pommele: true },
  },
} as const satisfies Record<EspeceBete, Record<string, Robe>>;
export type NomRobe = keyof (typeof ROBES)['ane'] | keyof (typeof ROBES)['cheval'];

/** Mesures d'une espèce, en mètres. `foulee` : distance parcourue en un cycle, `vitesse` : m/s d'une allure de référence. */
export const FICHES_BETES = {
  ane: { longueur: 1.75, hauteur: 1.1, largeur: 0.52, foulee: { marche: 0.79, trot: 0.79 }, vitesse: { marche: 1, trot: 1 } },
  cheval: { longueur: 2.3, hauteur: 1.55, largeur: 0.64, foulee: { marche: 1.19, trot: 2.19 }, vitesse: { marche: 1.5, trot: 3.6 } },
} as const;
/** Du centre de la bête à sa croupe, à ses épaules, à l'anneau de son licol et à son museau, tête levée (m) : pour y accrocher traits, brancards et longe. */
export const REPERES = {
  ane: { croupe: -0.735, epaule: 0.14, licol: 0.76, museau: 0.9 },
  cheval: { croupe: -0.97, epaule: 0.22, licol: 1.1, museau: 1.32 },
} as const satisfies Record<EspeceBete, unknown>;

/** Milieu de la selle, du centre du cheval (m). */
const X_SELLE = -0.04;
/**
 * Où s'assied le cavalier (pose `cavalier`), dans le repère du cheval : l'origine de la personne, tournée comme lui. Ses étriers et ses rênes
 * tombent sur les nôtres (`ATTACHES`). Il se peint APRÈS le cheval, `monte: true`. `flanc` : où il se tient pour monter.
 */
export const SELLE = { x: X_SELLE, y: 0, angle: 0, hauteur: 1.5, flanc: { x: X_SELLE + ATTACHES.flanc.x, y: ATTACHES.flanc.y } } as const;
/** La bête tenue à la longe, dans le repère de celui qui la mène (pose `mener_bete`) : son licol arrive au bout de la corde qu'il tient. */
export const PLACE_MENEE = {
  ane: { x: ATTACHES.longe.x - REPERES.ane.licol, y: ATTACHES.longe.y, angle: 0 },
  cheval: { x: ATTACHES.longe.x - REPERES.cheval.licol, y: ATTACHES.longe.y, angle: 0 },
} as const;

export interface OptionsBete {
  /** Secondes. */
  temps?: number;
  graine?: number;
  robe?: NomRobe;
  /** Attelée, bâtée, sellée ou à l'araire : avance-t-elle ? D'office à l'arrêt, sauf à l'araire. Sans effet sur les autres états. */
  allure?: Allure;
  /** Avancement du cycle de marche (1 = un cycle) : distance parcourue / `foulee`. Absent : tiré de `temps`. */
  phase?: number;
  /** Tête tournée (rad), à la place de son mouvement naturel. 0 pour une bête menée à la longe. */
  regard?: number;
  /** Cheval sellé : quelqu'un est dessus. Les rênes s'arrêtent alors là où ses mains les reprennent. */
  monte?: boolean;
  /** Âne bâté : nombre de charges, 0 à 3, et ce qu'il porte (bûches si absent). */
  charge?: number;
  ressource?: string;
}

const HARNACHES: ReadonlySet<EtatBete> = new Set<EtatBete>(['attele', 'bate', 'selle', 'araire']);
export const allureDe = (etat: EtatBete, allure?: Allure): Allure =>
  etat === 'marche' || etat === 'trot' ? etat : HARNACHES.has(etat) ? (allure ?? (etat === 'araire' ? 'marche' : 'arret')) : 'arret';

/** Attitude de la bête à cet instant : c'est tout ce qui change d'une image à l'autre. Fonction pure du temps. */
export function poseBete(espece: EspeceBete, etat: EtatBete, o: OptionsBete = {}): PoseAnimal {
  const g = o.graine ?? 1;
  const t = (o.temps ?? 0.6) + hacher(g, 41) * 40;
  let allure = allureDe(etat, o.allure);
  if (espece === 'ane' && allure === 'trot') allure = 'marche';
  if (allure !== 'arret') {
    const f = FICHES_BETES[espece];
    const phase = o.phase ?? ((o.temps ?? 0) * f.vitesse[allure]) / f.foulee[allure];
    // La tête bat la mesure, deux fois par cycle ; au travail, elle plonge dans le collier.
    const bat = 0.5 + 0.5 * Math.sin(phase * TOUR * 2);
    return { ...POSE_REPOS, marche: 1, phase, broute: (etat === 'araire' ? 0.3 : 0.1) + 0.12 * bat, regard: o.regard ?? 0.05 * Math.sin(phase * TOUR), t };
  }
  const calme = o.regard ?? 0.24 * Math.sin(t * 0.5) * rampe(0.1, 0.8, Math.sin(t * 0.19));
  if (etat === 'broute') {
    // De longues bouchées, puis elle relève la tête et mâche.
    const bas = 1 - rampe(0.62, 0.9, Math.sin(t * 0.33));
    return { ...POSE_REPOS, broute: bas * (0.93 + 0.07 * Math.sin(t * 3.2)), regard: o.regard ?? bas * 0.3 * Math.sin(t * 0.7) + (1 - bas) * calme, t };
  }
  return { ...POSE_REPOS, regard: calme, t };
}

/** Ce qu'il faut repeindre : tant que cette clé ne change pas, l'image de la bête est la même à l'œil. */
export const cleBete = (espece: EspeceBete, etat: EtatBete, p: PoseAnimal, o: OptionsBete = {}): string =>
  [espece, etat, o.robe ?? '', o.graine ?? 1, etat === 'bate' ? `${nombreDeCharges(o)}${o.ressource ?? ''}` : '', allureDe(etat, o.allure), o.monte ? 'm' : '', p.marche ? Math.floor((((p.phase % 1) + 1) % 1) * 12) : 0, Math.round(p.broute * 5), Math.round(p.regard * 8), Math.round(p.t * 0.5) % 2].join('|');

const nombreDeCharges = (o: OptionsBete): number => Math.max(0, Math.min(3, Math.round(o.charge ?? 0)));

/** La robe d'une bête : celle demandée, sinon l'âne gris de la caravane, ou un cheval au hasard de sa graine. */
export function robeDe(espece: EspeceBete, graine: number, robe?: NomRobe): NomRobe {
  if (robe && Object.hasOwn(ROBES[espece], robe)) return robe;
  return espece === 'ane' ? 'gris' : (Object.keys(ROBES.cheval) as NomRobe[])[Math.floor(hacher(graine, 51) * 3)]!;
}

const LICOL = '#7a3f2c';
/** Demi-largeur du corps, de la croupe au poitrail. Le cheval a les hanches rondes, la taille creusée et l'épaule forte. */
const PROFILS: Record<EspeceBete, readonly (readonly [number, number])[]> = {
  ane: [[-0.42, 0.04], [-0.37, 0.108], [-0.27, 0.138], [-0.14, 0.142], [-0.02, 0.135], [0.07, 0.112], [0.14, 0.065], [0.17, 0.025]],
  cheval: [[-0.405, 0.028], [-0.387, 0.076], [-0.34, 0.12], [-0.27, 0.137], [-0.19, 0.125], [-0.11, 0.113], [-0.03, 0.115], [0.04, 0.125], [0.1, 0.119], [0.145, 0.086], [0.172, 0.04]],
};
const dosDe = (espece: EspeceBete): Dos => (x) => {
  const p = PROFILS[espece];
  const i = Math.max(0, Math.min(p.length - 2, p.findIndex((q) => q[0] > x) - 1));
  const [[x0, w0], [x1, w1]] = [p[i]!, p[i + 1]!];
  return w0 + (w1 - w0) * Math.max(0, Math.min(1, (x - x0) / (x1 - x0)));
};

/** Relief d'un muscle, sans bord : le jour d'un côté, un pli d'ombre de l'autre, tout en fondu. */
function muscle(ctx: Ctx, x: number, y: number, rx: number, ry: number, a: number, teinte: string, pli: string): void {
  dans(ctx, x, y, a, () => {
    ctx.scale(1, ry / rx);
    const V = versLumiere(ctx);
    const voile = (d: number, r: number, c: string, force: number): void => {
      const o = { x: V.x * rx * d, y: V.y * rx * d };
      const g = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, r);
      g.addColorStop(0, alpha(c, force));
      g.addColorStop(0.55, alpha(c, force * 0.6));
      g.addColorStop(1, alpha(c, 0));
      ctx.fillStyle = g;
      ctx.fillRect(o.x - r, o.y - r, r * 2, r * 2);
    };
    voile(-0.3, rx * 1.25, pli, 0.36);
    voile(0.12, rx * 1.05, eclaircir(teinte, 0.14), 0.75);
    voile(0.32, rx * 0.6, eclaircir(teinte, 0.5), 0.42);
  });
}

/** Queue de crins : fine à l'attache, pleine au milieu, en mèches au bout. */
function queueDeCrins(ctx: Ctx, q: number, vague: number, crins: string, ep: number): void {
  const axe = courbe(v([[-0.385, 0], [-0.44, 0.018 * q + vague], [-0.51, 0.06 * q - vague * 0.4], [-0.585, 0.12 * q - vague]]), 6);
  const demi = (t: number): number => 0.013 + 0.03 * Math.sin(Math.min(1, t * 1.05) * Math.PI * 0.78) ** 1.2;
  const n = axe.length - 1;
  const bord = (k: number): Vec[] => axe.map((p, i) => ({ x: p.x, y: p.y + k * demi(i / n) }));
  // Le bout se divise en trois pointes inégales.
  const fin = axe[n]!;
  const w = demi(1);
  const f = [...bord(-1), { x: fin.x - 0.012, y: fin.y - w * 0.6 }, { x: fin.x + 0.012, y: fin.y - w * 0.25 }, { x: fin.x - 0.022, y: fin.y + w * 0.1 }, { x: fin.x + 0.01, y: fin.y + w * 0.45 }, { x: fin.x - 0.006, y: fin.y + w * 0.8 }, ...bord(1).reverse()];
  cerner(ctx, [f], ep);
  tracer(ctx, f);
  ctx.fillStyle = crins;
  ctx.fill();
  for (const [k, c] of [[-0.72, eclaircir(crins, 0.32)], [-0.4, assombrir(crins, 0.35)], [-0.08, eclaircir(crins, 0.22)], [0.3, assombrir(crins, 0.35)], [0.64, assombrir(crins, 0.5)]] as const) trait(ctx, bord(k), alpha(c, 0.6), 0.0075);
}

/** Crinière couchée d'un côté : des mèches larges qui se recouvrent, du garrot à la nuque, et le toupet. */
function criniere(ctx: Ctx, axe: readonly Vec[], cote: number, crins: string, graine: number, vent: number, ep: number): void {
  const n = 11;
  const en = (t: number): Vec => {
    const u = t * (axe.length - 1);
    const i = Math.min(axe.length - 2, Math.floor(u));
    return { x: axe[i]!.x + (axe[i + 1]!.x - axe[i]!.x) * (u - i), y: axe[i]!.y + (axe[i + 1]!.y - axe[i]!.y) * (u - i) };
  };
  const meches = Array.from({ length: n }, (_, i) => {
    const t = (i + 0.4) / n;
    const p = en(t);
    const l = (0.036 + 0.026 * Math.sin(Math.min(1, t * 1.5) * Math.PI * 0.6)) * (0.88 + 0.26 * hacher(graine, i, 44)) * (1 + 0.12 * vent * Math.sin(i * 1.3 + vent * 4));
    const m = { x: p.x - 0.016, y: p.y + cote * l * 0.55 };
    const f = { x: p.x - 0.05 - 0.014 * hacher(graine, i, 45), y: p.y + cote * l };
    return { p: { x: p.x + 0.012, y: p.y - cote * 0.008 }, m, f, c: varierDe(crins, hacher(graine, i, 46), 0.5, 0.16) };
  });
  const formes = meches.map((m) => effile([m.p, m.m, m.f], 0.04, 0.006, 4));
  cerner(ctx, formes, ep * 0.75);
  meches.forEach((m, i) => {
    tracer(ctx, formes[i]!);
    ctx.fillStyle = m.c;
    ctx.fill();
  });
  for (const m of meches) {
    const fil = courbe([m.p, m.m, m.f], 4);
    trait(ctx, fil, alpha(eclaircir(crins, 0.35), 0.5), 0.0055);
    trait(ctx, fil.map((q) => ({ x: q.x + 0.008, y: q.y })), alpha(assombrir(crins, 0.45), 0.5), 0.0045);
  }
  // La raie, d'où tombent les crins.
  trait(ctx, axe, alpha(assombrir(crins, 0.45), 0.7), 0.0075);
}

/** Peint une bête autour de (0, 0), museau vers +x, en mètres. Coût d'un animal sauvage : repeignable à chaque pas. */
export function dessinerBete(ctx: Ctx, env: Env, espece: EspeceBete, etat: EtatBete, pose: PoseAnimal, o: OptionsBete = {}): void {
  const graine = o.graine ?? 1;
  const L = FICHES_BETES[espece].longueur;
  const cheval = espece === 'cheval';
  const robe = (ROBES[espece] as Record<string, Robe>)[robeDe(espece, graine, o.robe)]!;
  const ep = Math.max(0.0085, 0.4 / env.pxParM) / L;
  const dos = varierDe(robe.dos, hacher(graine, 32), hacher(graine, 33), 0.1);
  const { sombre, creme } = robe;
  const crins = robe.crins ?? sombre;
  const couche = etat === 'couche';
  const trot = cheval && allureDe(etat, o.allure) === 'trot';
  const base = cheval ? 0.14 : 0.12;
  const dos_ = dosDe(espece);
  ctx.save();
  // Au trot, il quitte le sol entre deux battues : un rien plus près de nous.
  const saut = trot ? 1 + 0.02 * suspension(pose.phase) : 1;
  ctx.scale(L * saut, L * saut);
  const c = porter(pose, base, cheval ? 0.225 : 0.2, 0.12);
  const jambe = cheval ? melanger(dos, sombre, robe.pommele ? 0.4 : 0.5) : eclaircir(dos, 0.12);
  const sabot = cheval ? '#3a302b' : '#2f2723';
  const charpente = CHARPENTES[espece];
  const cotePlie = hacher(graine, 42) < 0.5 ? -1 : 1;
  peindreMembres(ctx, couche ? membresCouches(cotePlie) : placerMembres(charpente, pose, trot), charpente.canon, {
    haut: cheval ? assombrir(dos, 0.1) : jambe, bas: jambe, sabot, ...(robe.liste && { balzanes: hacher(graine, 47) < 0.5 ? [2, 3] : [0, 3] }),
  }, ep);
  // La queue chasse les mouches.
  const q = 0.6 * Math.sin(pose.t * 2.1) * Math.max(0, Math.sin(pose.t * 0.6)) ** 4 + (couche ? 0.8 : 0);
  if (cheval) {
    queueDeCrins(ctx, q, 0.016 * pose.marche * Math.sin(pose.phase * TOUR), crins, ep);
  } else {
    const queue = courbe([{ x: -0.4, y: 0 }, { x: -0.47, y: 0.02 * q }, { x: -0.53, y: 0.09 * q }], 5);
    cerner(ctx, [effile(queue.filter((_, i) => i % 5 === 0), 0.03, 0.02), ovale(-0.55, 0.1 * q, 0.045, 0.024, 1, 0, 0, 12)], ep);
    trait(ctx, queue, dos, 0.024);
    tracer(ctx, ovale(-0.55, 0.1 * q, 0.045, 0.024, 1, 0, 0, 12));
    ctx.fillStyle = sombre;
    ctx.fill();
  }
  // Couchée, le ventre s'étale ; et elle respire.
  const souffle = couche ? 1.1 + 0.012 * Math.sin(pose.t * 1.4) : 1;
  const profil = PROFILS[espece];
  const corps = symetrique(souffle === 1 ? profil : profil.map(([x, w]) => [x, w * souffle] as const));
  // L'encolure du cheval naît dans les épaules et s'affine jusqu'à la nuque.
  const cou = cheval ? effile([{ x: 0.085, y: 0 }, ...c.axe], 0.158, 0.066, 4) : effile(c.axe, 0.13, 0.088, 4);
  cerner(ctx, [corps, cou], ep);
  if (cheval) {
    // Poil ras et luisant : pas de mèches, des muscles.
    pelage(ctx, corps, dos, graine, { flancs: creme, force: 0.7, meches: 0, motif() {
      if (robe.pommele) pois(ctx, Array.from({ length: 40 }, (_, i) => ({ x: -0.37 + 0.4 * hacher(graine, i, 61), y: (hacher(graine, i, 62) - 0.5) * 0.25 })), 0.0115, alpha('#f8f5ec', 0.42));
    } });
    for (const s of [-1, 1]) {
      muscle(ctx, -0.283, s * 0.066, 0.094, 0.058, s * -0.16, dos, sombre);
      muscle(ctx, 0.052, s * 0.08, 0.076, 0.037, s * 0.5, dos, sombre);
      // Pli de l'omoplate et rondeur de la hanche, en deux touches : une large et pâle, une fine.
      for (const [w, a] of [[0.017, 0.13], [0.0065, 0.34]] as const) {
        trait(ctx, courbe(v([[0.022, s * 0.028], [-0.012, s * 0.062], [-0.006, s * 0.104]]), 5), alpha(sombre, a), w);
        trait(ctx, courbe(v([[-0.232, s * 0.022], [-0.198, s * 0.058], [-0.214, s * 0.106]]), 5), alpha(sombre, a), w);
      }
    }
    // L'échine, et le sillon de la croupe.
    trait(ctx, v([[-0.24, 0], [0.03, 0]]), alpha(sombre, 0.22), 0.011);
    trait(ctx, v([[-0.39, 0], [-0.25, 0]]), alpha(sombre, 0.42), 0.0085);
    for (const [x0, x1, w] of [[-0.24, 0.02, 0.026], [-0.2, -0.02, 0.016], [-0.16, -0.06, 0.008]] as const) trait(ctx, v([[x0, -0.02], [x1, -0.02]]), alpha(PALETTE.jour, 0.075), w);
    pelage(ctx, cou, dos, graine + 3, { force: 0.7, meches: 0 });
    const cote = hacher(graine, 43) < 0.5 ? -1 : 1;
    // Le muscle de l'encolure, du côté que la crinière laisse nu.
    trait(ctx, courbe([{ x: 0.12, y: -cote * 0.048 }, { x: c.axe[1]!.x, y: c.axe[1]!.y - cote * 0.03 }, { x: c.axe[2]!.x - 0.02, y: c.axe[2]!.y - cote * 0.02 }], 5), alpha(eclaircir(dos, 0.35), 0.4), 0.014);
    criniere(ctx, courbe([{ x: 0.06, y: 0 }, ...c.axe], 6), cote, crins, graine, pose.marche * Math.sin(pose.phase * TOUR * 2), ep);
  } else {
    pelage(ctx, corps, dos, graine, { flancs: creme, meches: 40, long: 0.03 });
    for (const s of [-1, 1]) {
      masse(ctx, -0.28, s * 0.078, 0.088, 0.05, s * 0.2, eclaircir(dos, 0.05), graine + 2 + s, sombre);
      masse(ctx, 0.05, s * 0.066, 0.07, 0.04, s * 0.3, eclaircir(dos, 0.05), graine + 5 + s, sombre);
    }
    pelage(ctx, cou, dos, graine + 3, { force: 0.6, meches: 14 });
    // La croix de l'âne : raie sur l'échine, barre sur les épaules ; crinière courte et dressée.
    trait(ctx, courbe([{ x: -0.38, y: 0 }, { x: -0.1, y: 0 }, c.axe[0]!], 5), alpha(sombre, 0.8), 0.02);
    trait(ctx, [{ x: 0.045, y: -0.1 }, { x: 0.06, y: 0 }, { x: 0.045, y: 0.1 }], alpha(sombre, 0.7), 0.018);
    trait(ctx, courbe(c.axe, 5), sombre, 0.034);
    trait(ctx, courbe(c.axe, 5), alpha(eclaircir(sombre, 0.35), 0.8), 0.01);
  }
  if (etat === 'attele' || etat === 'araire') {
    harnais(ctx, dos_, etat === 'araire');
    collier(ctx, base + (cheval ? 0.012 : 0.03), cheval ? 0.086 : 0.084, pose.regard * 0.2);
  }
  if (etat === 'bate') bat(ctx, env, L, dos_, nombreDeCharges(o), o.ressource ?? 'bois', graine);
  if (etat === 'selle') selle(ctx, L, SELLE.x, dos_);
  if (HARNACHES.has(etat) && etat !== 'bate') {
    // Rênes : du mors au pommeau, ou à l'anneau de la sellette.
    const but = etat === 'selle' ? (o.monte ? { x: (SELLE.x + ATTACHES.renes.x) / L, y: ATTACHES.renes.y / L } : { x: (SELLE.x + 0.24) / L, y: 0.02 }) : { x: -0.038, y: 0.046 };
    const milieu = (s: number): Vec[] => (etat === 'selle' && o.monte ? [] : [{ x: c.axe[1]!.x, y: c.axe[1]!.y + s * (cheval ? 0.062 : 0.075) }]);
    for (const s of [-1, 1]) {
      const mors = tourner({ x: 0.118, y: s * (cheval ? 0.036 : 0.047) }, c.angle);
      trait(ctx, courbe([{ x: c.x + mors.x, y: c.y + mors.y }, ...milieu(s), { x: but.x, y: s * but.y }], 5), PALETTE.encre, 0.013);
      trait(ctx, courbe([{ x: c.x + mors.x, y: c.y + mors.y }, ...milieu(s), { x: but.x, y: s * but.y }], 5), CUIR_CLAIR, 0.007);
    }
  }
  dans(ctx, c.x, c.y, c.angle, () => {
    const bouge = (s: number): number => 0.3 * Math.max(0, Math.sin(pose.t * 0.9 + s * 1.7)) ** 5;
    const bride = etat === 'selle' || etat === 'attele' || etat === 'araire';
    const cuir = bride ? CUIR : LICOL;
    if (cheval) {
      // Oreilles courtes, droites et mobiles : l'une écoute devant, l'autre derrière.
      oreilles(ctx, -0.008, 0.026, 0.074, 0.034, 0.62, eclaircir(dos, 0.08), '#cfa98c', ep, (s) => 0.9 * rampe(0.55, 0.95, Math.sin(pose.t * 0.8 + s * 2.1)) + 0.12 * pose.marche);
      const crane = symetrique([[-0.042, 0.022], [-0.018, 0.038], [0.022, 0.047], [0.06, 0.043], [0.1, 0.0305], [0.142, 0.0265], [0.172, 0.0305], [0.196, 0.0275], [0.212, 0.012]]);
      pelage(ctx, crane, dos, graine + 7, { ep, force: 0.6, meches: 5, long: 0.016, motif() {
        // Bout du nez sombre, joues marquées, chanfrein éclairé.
        for (const [x, a] of [[0.15, 0.3], [0.168, 0.4]] as const) {
          tracer(ctx, symetrique([[x, 0.05], [x + 0.03, 0.05], [0.225, 0.05]]));
          ctx.fillStyle = alpha(sombre, a);
          ctx.fill();
        }
        for (const s of [-1, 1]) trait(ctx, courbe(v([[0.012, s * 0.03], [0.05, s * 0.036], [0.085, s * 0.026]]), 4), alpha(sombre, 0.3), 0.007);
        trait(ctx, v([[0.03, -0.004], [0.15, -0.004]]), alpha(eclaircir(dos, 0.45), 0.55), 0.015);
        if (robe.liste) {
          tracer(ctx, symetrique([[0.008, 0.003], [0.032, 0.0135], [0.06, 0.0085], [0.13, 0.0065], [0.168, 0.0095], [0.185, 0.003]]));
          ctx.fillStyle = '#f3ead8';
          ctx.fill();
        }
      } });
      // Toupet : trois mèches qui tombent entre les yeux.
      for (const [k, c1] of [[-1, assombrir(crins, 0.12)], [1, crins], [0, eclaircir(crins, 0.08)]] as const) {
        const m = effile(v([[-0.04, k * 0.006], [0.004, k * 0.011], [0.05 - 0.012 * Math.abs(k), k * 0.013]]), 0.022, 0.004, 3);
        tracer(ctx, m);
        ctx.fillStyle = c1;
        ctx.fill();
        trait(ctx, v([[-0.03, k * 0.006], [0.004, k * 0.011], [0.035, k * 0.012]]), alpha(assombrir(crins, 0.5), 0.5), 0.004);
      }
      yeux(ctx, 0.044, 0.0405, 0.0098);
      // Naseaux en virgule.
      for (const s of [-1, 1]) trait(ctx, courbe(v([[0.182, s * 0.022], [0.194, s * 0.019], [0.197, s * 0.012]]), 4), '#1f1613', 0.0075);
    } else {
      oreilles(ctx, -0.015, 0.036, 0.165, 0.055, 2.05, eclaircir(dos, 0.06), '#d9c2ac', ep, bouge);
      const crane = symetrique([[-0.05, 0.026], [-0.015, 0.054], [0.035, 0.055], [0.1, 0.04], [0.155, 0.038], [0.19, 0.034], [0.207, 0.014]]);
      pelage(ctx, crane, dos, graine + 7, { ep, force: 0.55, meches: 12, long: 0.022, motif() {
        // Museau farineux.
        tracer(ctx, symetrique([[0.125, 0.06], [0.16, 0.06], [0.22, 0.05]]));
        ctx.fillStyle = alpha(creme, 0.9);
        ctx.fill();
      } });
      yeux(ctx, 0.045, 0.046, 0.0115);
      pois(ctx, [{ x: 0.187, y: -0.015 }, { x: 0.187, y: 0.015 }], 0.006, '#4a3a36');
    }
    // Licol de corde, ou bride de cuir avec son mors.
    const nez = cheval ? 0.031 : 0.044;
    const nuque = cheval ? 0.044 : 0.05;
    trait(ctx, [{ x: 0.115, y: -nez }, { x: 0.12, y: 0 }, { x: 0.115, y: nez }], cuir, 0.013);
    trait(ctx, [{ x: 0.0, y: -nuque }, { x: 0.005, y: 0 }, { x: 0.0, y: nuque }], cuir, 0.013);
    if (bride || cheval) for (const s of [-1, 1]) trait(ctx, [{ x: 0.002, y: s * nuque * 0.97 }, ...(cheval ? [{ x: 0.055, y: s * 0.043 }] : []), { x: 0.115, y: s * nez * 0.95 }], cuir, 0.0085);
    if (bride) anneaux(ctx, [[0.118, -nez - 0.003], [0.118, nez + 0.003]], 0.008);
    // Par grand froid, on voit son haleine.
    const froid = gelDe(env.climat);
    if (froid > 0.3) for (const k of [0, 0.5]) {
      const u = (pose.t * 0.3 + k) % 1;
      tracer(ctx, ovale(0.23 + 0.06 * u, (k - 0.25) * 0.05, 0.015 + 0.035 * u, 0.012 + 0.028 * u, graine, 0.1, 0, 12));
      ctx.fillStyle = `rgba(248,250,255,${0.42 * froid * (1 - u) * Math.min(1, u * 5)})`;
      ctx.fill();
    }
  }, c.k);
  ctx.restore();
}

/** Ombre portée de la bête, dans le même repère. Celle de l'âne debout est celle de la caravane. */
export function ombreBete(ctx: Ctx, env: Env, espece: EspeceBete, etat: EtatBete, pose: PoseAnimal, o: OptionsBete = {}): void {
  const L = FICHES_BETES[espece].longueur;
  const en = (f: readonly Vec[]): Vec[] => f.map((p) => ({ x: p.x * L, y: p.y * L }));
  if (espece === 'ane') {
    const [bas, haut] = etat === 'couche' ? [0.42, 0.55] : [0.75, 0.85];
    ombreVolume(ctx, en(ovale(-0.13, 0, 0.29, 0.125, 1, 0, 0, 18)), bas, env);
    ombreSuspendue(ctx, en(ovale(0.33, 0.12 * Math.sin(pose.regard), 0.2, 0.055, 1, 0, pose.regard * 0.5, 14)), haut, env);
  } else {
    const couche = etat === 'couche';
    const trot = allureDe(etat, o.allure) === 'trot';
    const vol = trot ? 0.1 * suspension(pose.phase) : 0;
    const dos = couche ? 0.6 : 1.2 + vol;
    // Le tronc, l'encolure et la tête, à leur vraie forme ; les membres relient l'ombre aux sabots.
    if (couche) ombreVolume(ctx, en(symetrique(PROFILS.cheval)), dos, env);
    else {
      ombreSuspendue(ctx, en(symetrique(PROFILS.cheval)), dos, env);
      for (const m of placerMembres(CHARPENTES.cheval, pose, trot)) ombreVolume(ctx, en(ovale(m.sabot.x, m.sabot.y, 0.026, 0.021, 1, 0, 0, 10)), dos * 0.9, env);
    }
    const c = porter(pose, 0.14, 0.225, 0.12);
    ombreSuspendue(ctx, en(effile([{ x: 0.06, y: 0 }, ...c.axe], 0.17, 0.07, 3)), dos + 0.12, env);
    ombreSuspendue(ctx, en(ovale(c.x + Math.cos(c.angle) * 0.085, c.y + Math.sin(c.angle) * 0.085, 0.12, 0.036, 1, 0, c.angle, 14)), dos + 0.16 - 0.5 * pose.broute, env);
    ombreSuspendue(ctx, en(ovale(-0.46, 0, 0.11, 0.032, 1, 0, 0, 12)), dos * 0.95, env);
  }
  const n = etat === 'bate' ? nombreDeCharges(o) : 0;
  if (n) ombreVolume(ctx, en(rectangle(-0.112, 0, 0.3, n === 1 ? 0.36 : 0.44)), espece === 'cheval' ? 1.3 : 1, env);
  if (etat === 'selle') ombreVolume(ctx, rectangle(SELLE.x, 0, 0.5, 0.36), 1.25, env);
}

/**
 * Une bête prête à peindre, museau vers +x. `marche`, `trot` (l'âne reste au pas), `arret`, `broute`, `couche` ; harnachée : `attele`,
 * `bate`, `selle`, `araire`, à l'allure voulue. La charrette et l'araire se dessinent à part.
 */
export function creerBete(espece: EspeceBete, etat: EtatBete, o: OptionsBete = {}): ObjetScene[] {
  const pose = poseBete(espece, etat, o);
  return [{
    couche: 'exterieurBas',
    dessiner: (ctx, env) => dessinerBete(ctx, env, espece, etat, pose, o),
    dessinerOmbre: (ctx, env) => ombreBete(ctx, env, espece, etat, pose, o),
  }];
}
