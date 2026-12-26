import type { Vec } from '../contrat';
import { tracer } from '../encre';
import { ovale } from '../formes';
import type { PoseAnimal } from '../nature/deplacement';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { versLumiere } from '../volume';
import { type Ctx, cerner, effile, trait } from './pinceaux';

/**
 * Les membres d'un cheval ou d'un âne, vus de dessus. Le tronc les cache presque : on voit l'avant-bras et le canon sortir devant le poitrail
 * quand l'antérieur s'avance, ou derrière la croupe quand le postérieur pousse, et finir par un sabot. Ils vont droit devant, jamais
 * de côté, et partent toujours de l'épaule et de la hanche. Unité : la longueur de la bête.
 */
export interface Charpente {
  /** Attache cachée sous le tronc, écart du sabot à l'axe, place du sabot au repos, et milieu de sa course. */
  avant: { x: number; y: number; ecart: number; repos: number; milieu: number };
  arriere: { x: number; y: number; ecart: number; repos: number; milieu: number };
  /** Largeur du canon. */
  canon: number;
  /** Demi-course du sabot au pas et au trot. */
  course: { marche: number; trot: number };
}
export const CHARPENTES = {
  cheval: { avant: { x: 0.04, y: 0.076, ecart: 0.086, repos: 0.15, milieu: 0.115 }, arriere: { x: -0.27, y: 0.078, ecart: 0.084, repos: -0.392, milieu: -0.35 }, canon: 0.03, course: { marche: 0.16, trot: 0.19 } },
  ane: { avant: { x: 0.03, y: 0.07, ecart: 0.086, repos: 0.135, milieu: 0.1 }, arriere: { x: -0.27, y: 0.078, ecart: 0.088, repos: -0.392, milieu: -0.35 }, canon: 0.03, course: { marche: 0.14, trot: 0.14 } },
} as const satisfies Record<string, Charpente>;

/**
 * Part du cycle où chaque pied est à terre. Au pas, plus de la moitié : deux ou trois pieds portent toujours. Au trot, moins : entre
 * deux battues, la bête est en l'air.
 */
const APPUI = { marche: 0.62, trot: 0.4 } as const;
/** Quand chaque pied se pose, en part de cycle : avant gauche, avant droit, arrière gauche, arrière droit (gauche = -y). */
const BATTUES = { marche: [0.25, 0.75, 0, 0.5], trot: [0.5, 0, 0, 0.5] } as const;

export interface Membre {
  avant: boolean;
  /** -1 à gauche, 1 à droite. */
  cote: number;
  attache: Vec;
  /** Genou ou jarret. */
  pli: Vec;
  boulet: Vec;
  sabot: Vec;
  /** 0 posé, 1 au plus haut. */
  leve: number;
}

/** Hauteur au-dessus du sol, 0..1 : le temps de suspension du trot, deux fois par foulée. */
export const suspension = (phase: number): number => 0.5 - 0.5 * Math.cos(4 * Math.PI * (phase - APPUI.trot / 2));

/** Où sont les quatre membres à cet instant. Continu, et immobile sur le sol tant que le pied porte. */
export function placerMembres(c: Charpente, pose: Pick<PoseAnimal, 'marche' | 'phase'>, trot: boolean): Membre[] {
  const allure = trot ? 'trot' : 'marche';
  const appui = APPUI[allure];
  return ([[true, -1], [true, 1], [false, -1], [false, 1]] as const).map(([avant, cote], i) => {
    const m = avant ? c.avant : c.arriere;
    const u = (((pose.phase - BATTUES[allure][i]!) % 1) + 1) % 1;
    const s = u < appui ? 0 : (u - appui) / (1 - appui);
    // À terre, le sabot recule à la vitesse du sol ; en l'air, il revient en douceur.
    const e = u < appui ? 1 - (2 * u) / appui : -1 + 2 * (s * s * (3 - 2 * s));
    const leve = pose.marche * Math.sin(Math.PI * s);
    const x = m.repos + (m.milieu + e * c.course[allure] - m.repos) * pose.marche;
    const sabot = { x, y: cote * m.ecart * (1 - 0.07 * leve) };
    // Le pied dépasse toujours au bout du membre : devant s'il s'avance, derrière s'il pousse.
    const sens = Math.max(-1, Math.min(1, (x - m.x) / 0.05));
    const boulet = { x: x - 0.036 * sens, y: sabot.y * 0.985 };
    const pli = { x: m.x + (boulet.x - m.x) * 0.54 + (avant ? 0.028 : -0.014) * leve, y: cote * (m.y + (m.ecart - m.y) * 0.5) };
    return { avant, cote, attache: { x: m.x, y: cote * m.y }, pli, boulet, sabot, leve };
  });
}

export interface RobeMembres {
  haut: string;
  bas: string;
  sabot: string;
  /** Balzanes : ces membres-là finissent en blanc (rangs de `placerMembres`). */
  balzanes?: readonly number[];
}

/** Peint les membres : à appeler avant le tronc, qui les recouvre. */
export function peindreMembres(ctx: Ctx, membres: readonly Membre[], canon: number, robe: RobeMembres, ep: number): void {
  const formes = membres.map((m) => {
    const dir = Math.sign(m.sabot.x - m.boulet.x) || 1;
    return {
      m,
      // Avant-bras musclé, canon sec, boulet qui ressort, et un peu de fanon derrière.
      bras: effile([m.attache, { x: (m.attache.x + m.pli.x) / 2, y: (m.attache.y + m.pli.y) / 2 }, m.pli], canon * (m.avant ? 2 : 2.5), canon * 1.32, 3),
      genou: ovale(m.pli.x, m.pli.y, canon * 0.78, canon * 0.68, 1, 0, 0, 12),
      canon: effile([m.pli, { x: (m.pli.x + m.boulet.x) / 2, y: (m.pli.y + m.boulet.y) / 2 }, m.boulet], canon * 1.05, canon * 0.92, 3),
      boulet: ovale(m.boulet.x, m.boulet.y, canon * 0.6, canon * 0.62, 1, 0, 0, 12),
      fanon: [[-0.75, -0.3], [-0.2, -0.86], [0.42, -0.82], [0.62, -0.4], [0.74, 0], [0.62, 0.4], [0.42, 0.82], [-0.2, 0.86], [-0.75, 0.3]].map(([x, y]) => ({ x: m.boulet.x + dir * x! * canon, y: m.boulet.y + y! * canon })),
      // Pince ronde devant, talons droits derrière.
      sabot: [[-0.62, -0.62], [-0.1, -0.78], [0.5, -0.7], [0.92, -0.36], [1.02, 0], [0.92, 0.36], [0.5, 0.7], [-0.1, 0.78], [-0.62, 0.62]].map(([x, y]) => ({ x: m.sabot.x + x! * canon * (1 + 0.1 * m.leve), y: m.sabot.y + y! * canon * (1 + 0.1 * m.leve) })),
    };
  });
  cerner(ctx, formes.flatMap((f) => [f.sabot, f.fanon, f.boulet, f.canon, f.genou, f.bras]), ep);
  const aplat = (f: readonly Vec[], c: string): void => {
    tracer(ctx, f);
    ctx.fillStyle = c;
    ctx.fill();
  };
  const V = versLumiere(ctx);
  for (const [i, f] of formes.entries()) {
    const { m } = f;
    const blanc = robe.balzanes?.includes(i);
    aplat(f.bras, robe.haut);
    aplat(f.canon, robe.bas);
    aplat(f.genou, blanc ? robe.haut : robe.bas);
    if (blanc) aplat(effile([{ x: m.pli.x + (m.boulet.x - m.pli.x) * 0.45, y: m.pli.y + (m.boulet.y - m.pli.y) * 0.45 }, m.boulet, m.boulet], canon * 1.05, canon * 0.92, 3), '#f1e8d6');
    aplat(f.boulet, blanc ? '#f1e8d6' : robe.bas);
    // Le sabot, puis la couronne de poils qui retombe dessus.
    aplat(f.sabot, robe.sabot);
    trait(ctx, f.sabot.slice(2, 7), alpha(eclaircir(robe.sabot, 0.55), 0.75), canon * 0.17);
    aplat(f.fanon, blanc ? '#e6dcc6' : assombrir(robe.bas, 0.18));
    for (const k of [-0.45, 0, 0.45]) trait(ctx, [m.boulet, { x: (m.boulet.x + m.sabot.x) / 2, y: m.boulet.y + k * canon }], alpha(blanc ? '#a89a80' : assombrir(robe.bas, 0.5), 0.6), canon * 0.12);
    // Tendon clair côté lumière ; le pied levé s'éloigne du sol, donc de l'ombre.
    const d = canon * 0.2;
    trait(ctx, [{ x: m.attache.x + V.x * d, y: m.attache.y + V.y * d }, { x: m.pli.x + V.x * d, y: m.pli.y + V.y * d }, { x: m.boulet.x + V.x * d, y: m.boulet.y + V.y * d }], alpha(PALETTE.jour, 0.22 + 0.12 * m.leve), canon * 0.26);
  }
}

/** Membres repliés d'une bête couchée : les genoux devant le poitrail, les postérieurs jetés d'un côté. */
export function membresCouches(cote: number): Membre[] {
  const m = (avant: boolean, c: number, attache: [number, number], pli: [number, number], boulet: [number, number], sabot: [number, number]): Membre => ({ avant, cote: c, attache: { x: attache[0], y: attache[1] }, pli: { x: pli[0], y: pli[1] }, boulet: { x: boulet[0], y: boulet[1] }, sabot: { x: sabot[0], y: sabot[1] }, leve: 0 });
  return [
    m(true, -1, [0.05, -0.08], [0.2, -0.092], [0.11, -0.128], [0.082, -0.134]),
    m(true, 1, [0.05, 0.08], [0.215, 0.088], [0.12, 0.128], [0.092, 0.134]),
    m(false, -cote, [-0.24, -cote * 0.08], [-0.27, -cote * 0.115], [-0.18, -cote * 0.142], [-0.148, -cote * 0.144]),
    m(false, cote, [-0.26, cote * 0.08], [-0.315, cote * 0.158], [-0.185, cote * 0.186], [-0.152, cote * 0.186]),
  ];
}
