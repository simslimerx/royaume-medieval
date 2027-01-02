import { barre } from '../meubles/or-par-terre';
import { MOBILIER } from '../../donnees/mobilier';
import { hacher } from '../alea';
import type { Env, Lumiere, ObjetScene, Vec } from '../contrat';
import { contourEncre, remplir, tracer } from '../encre';
import { ovale, polygoneRegulier, rectangle, rectangleArrondi } from '../formes';
import { objet, perche } from '../chantiers/outils';
import { lumiereFlamme } from '../lumieres';
import { braises, flammes } from '../meubles/feux';
import { ferrure, filet, latte, moellon, onduler, rivet } from '../meubles/outils';
import { tacheDeSol } from '../nature/outils';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { biseau, bomber, ombreContact, ombreInterne, ombreVolume } from '../volume';
import { fondDePuits } from './eau';
import { type Ctx, accessoire, anneauPierres, corde, dans, herbes, seau } from './outils';
import type { DemandePose, DessinPose } from './registre';

/**
 * Les ateliers du dehors : meules, fours, et le petit puits que l'on creuse seul. Vus de dessus, le devant (la gueule, la coulée) vers
 * y positif. Le corps est immobile ; flammes et fumées, qui suivent `env.temps`, sont un second objet, au-dessus.
 */

/**
 * Où en est l'atelier. Ceux des règles : `chantier`, `vide`, `charger` (on l'emplit), `cuire`, `prete` (refroidi, ouvert, le produit visible).
 * En plus, au choix du moteur : `couverte`, la meule fermée et pas encore allumée ; `coulee`, la fin de la cuisson, quand le métal sort.
 * `ameliorer` : un rangement à cases sur lequel monte le palier suivant (`contenu` : lequel), sans cesser de servir (`depots.ts`).
 */
export type EtatAtelier = 'chantier' | 'ameliorer' | 'vide' | 'charger' | 'couverte' | 'cuire' | 'coulee' | 'prete' | 'fini';
export const ETATS_ATELIERS = {
  meule_charbon: ['chantier', 'vide', 'charger', 'couverte', 'cuire', 'prete'],
  meule_briques: ['chantier', 'vide', 'charger', 'cuire', 'prete'],
  bas_fourneau: ['chantier', 'vide', 'charger', 'cuire', 'coulee', 'prete'],
  four_fondeur: ['chantier', 'vide', 'charger', 'cuire', 'coulee', 'prete'],
  puits_fortune: ['chantier', 'fini'],
} as const satisfies Record<string, readonly EtatAtelier[]>;
export type TypeAtelier = keyof typeof ETATS_ATELIERS;
/** Ce que montre le catalogue, ou un atelier dont on ne sait rien. */
export const ETAT_PAR_DEFAUT: Readonly<Record<TypeAtelier, EtatAtelier>> = { meule_charbon: 'couverte', meule_briques: 'charger', bas_fourneau: 'vide', four_fondeur: 'vide', puits_fortune: 'fini' };

/** RÉGLAGE. Emprise au sol (m) : celle des fiches, pour qu'il n'y ait qu'un endroit à changer. */
export const TAILLES_ATELIERS = Object.fromEntries(Object.keys(ETATS_ATELIERS).map((id) => {
  const { l, h, hauteur } = MOBILIER[id as TypeAtelier];
  return [id, { l, h, haut: hauteur }];
})) as Readonly<Record<TypeAtelier, { l: number; h: number; haut: number }>>;

/** RÉGLAGE. Lueur de nuit, une fois le feu pris : portée (m) et force. */
const LUEURS = { meule_charbon: [1.7, 0.45], meule_briques: [2.6, 0.75], bas_fourneau: [3, 0.95], four_fondeur: [3.8, 1.1], coulee: [2.2, 0.9] } as const;

const borner = (x: number): number => Math.max(0, Math.min(1, x));
const v = (...p: (readonly [number, number])[]): Vec[] => p.map(([x, y]) => ({ x, y }));
/** L'état demandé, ou celui par défaut s'il n'est pas de cet atelier. */
const etatDe = (d: DemandePose, type: TypeAtelier): EtatAtelier => ((ETATS_ATELIERS[type] as readonly EtatAtelier[]).includes(d.atelier!) ? d.atelier! : ETAT_PAR_DEFAUT[type]);

// ───────────── Feu et fumée ─────────────

/** Matière en fusion : bord rouge, cœur presque blanc. */
function fusion(ctx: Ctx, forme: readonly Vec[], graine: number): void {
  remplir(ctx, forme, '#d8481c');
  ctx.save();
  tracer(ctx, forme);
  ctx.clip();
  ctx.lineJoin = 'round';
  tracer(ctx, forme);
  for (const [c, w] of [['#8a2614', 0.035], ['#f07a26', 0.02]] as const) {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.stroke();
  }
  ctx.restore();
  const m = { x: forme.reduce((s, p) => s + p.x, 0) / forme.length, y: forme.reduce((s, p) => s + p.y, 0) / forme.length };
  const vers = (k: number): Vec[] => forme.map((p) => ({ x: m.x + (p.x - m.x) * k, y: m.y + (p.y - m.y) * k }));
  remplir(ctx, vers(0.74), '#ffb63c');
  remplir(ctx, vers(0.42), '#fff2b4');
  contourEncre(ctx, forme, { ep: 0.018, graine, couleur: '#5a1c18' });
}
/** Lueur peinte autour d'un feu, visible aussi le jour. */
function lueur(ctx: Ctx, x: number, y: number, r: number, force: number): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, alpha('#ffab4a', force));
  g.addColorStop(0.5, alpha('#ff8a35', force * 0.35));
  g.addColorStop(1, alpha('#ff7a2a', 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

interface Source extends Vec {
  /** Rayon de la bouffée à la sortie (m), et longueur du panache. */
  r: number;
  long: number;
}
/** Fumées qui montent et partent vers le haut à droite, comme celles des cheminées. Des ronds simples : il y en a jusqu'à huit à la fois. */
function fumees(ctx: Ctx, env: Env, sources: readonly Source[], graine: number, teinte: string, force: number): void {
  // Sur la neige, une fumée claire ne se verrait plus.
  const c = melanger(teinte, '#8f93ab', 0.6 * (env.climat?.neige ?? 0));
  const [creux, clair] = [assombrir(c, 0.2), eclaircir(c, 0.35)];
  const n = 7;
  for (const [k, s] of sources.entries()) {
    const phase = hacher(graine, k, 51);
    for (let i = 0; i < n; i++) {
      const t = (i + ((env.temps * 0.32 + phase) % 1)) / n;
      const x = s.x + t * s.long + Math.sin(t * 6 + graine + k) * 0.09 * (0.3 + t);
      const y = s.y - t * s.long * 0.9 + Math.cos(t * 5 + k) * 0.07 * t;
      const r = s.r * (0.8 + 2.3 * t);
      const a = force * (1 - t) ** 1.3 * Math.min(1, t * 8 + 0.25);
      for (const [couleur, q, d, w] of [[creux, 1, 0, 0.34], [c, 0.82, 0.12, 0.42], [clair, 0.48, 0.3, 0.5]] as const) {
        ctx.fillStyle = alpha(couleur, a * w);
        ctx.beginPath();
        ctx.ellipse(x - r * d, y - r * d, r * q, r * q * 0.88, 0.5, 0, 7);
        ctx.fill();
      }
    }
  }
}
/** L'objet qui bouge, au-dessus du corps : sans ombre ni neige. */
const vivant = (dessiner: (ctx: Ctx, env: Env) => void): ObjetScene => ({ couche: 'exterieurHaut', dessiner });

/** Terre noircie, foulée tout autour. */
const aireNoire = (ctx: Ctx, env: Env, rx: number, ry: number, graine: number, force = 0.7): void => {
  tacheDeSol(ctx, ovale(0, 0.03, rx * 1.06, ry * 1.06, graine, 0.08), '#6b5136', graine, force * 0.75, env.climat);
  tacheDeSol(ctx, ovale(0, 0, rx * 0.8, ry * 0.8, graine + 1, 0.1), '#33282a', graine + 1, force, env.climat);
};
/** Tas en dôme : trois étages, pour que l'ombre s'arrondisse. */
const ombreDome = (ctx: Ctx, env: Env, r: number, haut: number): void => {
  for (const [k, z] of [[1, 0.42], [0.76, 0.75], [0.42, 1]] as const) ombreVolume(ctx, ovale(0, 0, r * k, r * k, 1, 0, 0, 26), haut * z, env);
};

// ───────────── Meule de charbonnier ─────────────

/** Bâtonnets de charbon jetés en vrac dans un rond. */
function charbons(ctx: Ctx, x: number, y: number, r: number, nb: number, graine: number): void {
  for (let i = 0; i < nb; i++) {
    const a = i * 2.4 + graine;
    const d = r * Math.sqrt((nb - i - 0.4) / nb);
    const [l, w] = [0.2 + 0.12 * hacher(graine, i, 1), 0.066 + 0.03 * hacher(graine, i, 2)];
    dans(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.95, hacher(graine, i, 3) * 6.28, () => {
      const f = rectangleArrondi(0, 0, l, w, 0.012);
      remplir(ctx, f, varierDe('#312b2d', hacher(graine, i, 4), 0.5, 0.25));
      remplir(ctx, rectangle(0, -w * 0.2, l * 0.92, w * 0.3), alpha('#736a6c', 0.75));
      filet(ctx, v([-l * 0.15, -w / 2], [-l * 0.1, w / 2]), '#120d0f', 0.01);
      contourEncre(ctx, f, { ep: 0.02, graine: i });
    });
  }
}

export const meuleCharbon: DessinPose = (d) => {
  const { graine, modele, fiche } = d;
  const voulu = etatDe(d, 'meule_charbon');
  const R = fiche.l / 2 - 0.07;
  // On empile, puis on couvre : la terre vient sur la fin du chargement.
  const couvre = voulu === 'charger' && d.avance !== undefined && d.avance > 0.8;
  const etat = couvre ? 'couverte' : voulu;
  const part = borner(voulu === 'charger' ? (d.avance ?? 0.8) / 0.75 : (d.avance ?? (voulu === 'chantier' ? 0.5 : 1)));
  const emprise = R + 0.5;
  const chaud = etat === 'cuire';

  if (etat === 'chantier' || etat === 'vide' || etat === 'charger') {
    // Rondins debout, penchés vers le mât : deux couronnes, le bout scié tourné vers nous.
    const pose = etat === 'chantier' ? part : 1;
    const n = etat !== 'charger' ? 0 : Math.max(1, Math.round(part * 58));
    const buches = Array.from({ length: n }, (_, i) => {
      const dehors = i < 34;
      const a = (dehors ? i / 34 : (i - 34) / 24) * 6.283 + (hacher(graine, i, 1) - 0.5) * 0.07;
      const bois = varierDe(['#8a5a38', '#74503a', '#a07a55', '#c2ab8c'][Math.floor(hacher(graine, i, 2) * 3.5)]!, hacher(graine, i, 3), hacher(graine, i, 4), 0.14);
      return dehors ? { a, r0: R * 0.99, r1: R * 0.56, w: 0.165, bois } : { a: a + 0.1, r0: R * 0.66, r1: R * 0.17, w: 0.15, bois };
    });
    return [objet('exterieurBas', (ctx, env) => {
      // La place d'abord, à nu ; elle ne noircit qu'en servant.
      if (etat === 'chantier') tacheDeSol(ctx, ovale(0, 0, R * (0.6 + 0.45 * part), R * (0.6 + 0.45 * part), graine, 0.08), '#7a5a3a', graine, 0.8, env.climat);
      else aireNoire(ctx, env, R * 1.05, R * 1.05, graine, 0.8);
      if (!n) {
        // Une couronne de mottes et de pierres attend, quelques charbons oubliés.
        for (let i = 0; i < Math.round(15 * pose); i++) if (hacher(graine, i, 9) > 0.25) motte(ctx, Math.cos(i * 0.419) * R * 0.92, Math.sin(i * 0.419) * R * 0.92, 0.12, i * 0.419, graine + i, modele);
        if (etat === 'vide') charbons(ctx, 0.25, 0.3, 0.42, 9, graine);
      }
      for (const b of buches) {
        const [c, s] = [Math.cos(b.a), Math.sin(b.a)];
        perche(ctx, v([c * b.r0, s * b.r0], [c * b.r1, s * b.r1]), b.w * 0.86, b.bois);
        const bout = ovale(c * b.r1, s * b.r1, b.w * 0.5, b.w * 0.4, 1, 0.04, b.a + 1.57, 12);
        remplir(ctx, bout, '#e2bf8a');
        filet(ctx, ovale(c * b.r1, s * b.r1, b.w * 0.25, b.w * 0.2, 1, 0.04, b.a + 1.57, 9), alpha('#8a5c33', 0.8), 0.011, true);
        contourEncre(ctx, bout, { ep: 0.018, graine: 1 });
      }
      // Le mât qui réserve la cheminée.
      const mat = ovale(0, 0, 0.075, 0.075, graine, 0.05, 0, 12);
      ombreContact(ctx, mat, 0.08, 0.6);
      remplir(ctx, mat, '#d9b27a');
      contourEncre(ctx, mat, { ep: 0.022, graine });
    }, {
      emprise, graine, neige: { force: 0.8 },
      ombre: (ctx, env) => {
        if (n > 33) ombreDome(ctx, env, R * 0.98, fiche.hauteur * 0.85);
        else for (const b of buches) ombreVolume(ctx, ovale(Math.cos(b.a) * R * 0.76, Math.sin(b.a) * R * 0.76, 0.16, 0.16, 1, 0, 0, 10), 0.8, env);
        ombreVolume(ctx, ovale(0, 0, 0.06, 0.06, 1, 0, 0, 10), fiche.hauteur, env);
      },
    })];
  }

  if (etat === 'prete') {
    // La terre tirée au râteau fait un anneau ; dedans, le charbon, qui diminue à mesure qu'on le sort.
    return [objet('exterieurBas', (ctx, env) => {
      aireNoire(ctx, env, R * 1.1, R * 1.1, graine);
      for (let i = 0; i < 46; i++) {
        const a = i * 2.4;
        const k = 0.8 + 0.22 * hacher(graine, i, 1);
        // Une brèche devant, par où l'on sort le charbon.
        if (Math.abs(Math.atan2(Math.sin(a - 1.57), Math.cos(a - 1.57))) < 0.45) continue;
        motte(ctx, Math.cos(a) * R * k, Math.sin(a) * R * k, 0.115 + 0.045 * hacher(graine, i, 2), a, graine + i, hacher(graine, i, 3) < 0.35 ? modele : 0);
      }
      const lit = ovale(0, 0.03, R * 0.74, R * 0.72, graine, 0.07);
      remplir(ctx, lit, '#2a2224');
      for (let i = 0; i < 12; i++) remplir(ctx, ovale((hacher(graine, i, 5) - 0.5) * R * 1.1, (hacher(graine, i, 6) - 0.5) * R * 1.1, 0.13, 0.08, i, 0.2, i, 9), alpha('#8f8783', 0.35));
      ombreInterne(ctx, lit, 0.14, 0.5);
      charbons(ctx, 0, 0.02, R * 0.66 * Math.sqrt(0.25 + 0.75 * part), Math.round(6 + 74 * part), graine);
      charbons(ctx, 0.05, R * 0.94, 0.24, 6, graine + 3);
      rateau(ctx, R * 0.62, R * 0.62, -0.95, graine);
    }, { emprise, graine, neige: { force: 0.75 }, ombre: (ctx, env) => ombreVolume(ctx, ovale(0, 0, R * 0.9, R * 0.9, 1, 0, 0, 26), 0.3, env) })];
  }

  // Couverte : des mottes tassées en écailles, du pied vers le sommet.
  const events = Array.from({ length: 6 }, (_, i) => {
    const a = i * 1.047 + 0.3 + (hacher(graine, i, 21) - 0.5) * 0.3;
    return { x: Math.cos(a) * R * 0.62, y: Math.sin(a) * R * 0.62 };
  });
  const corps = objet('exterieurBas', (ctx, env) => {
    aireNoire(ctx, env, R * 1.12, R * 1.12, graine, 0.6);
    const base = ovale(0, 0, R, R, graine, 0.03, 0, 40);
    ombreContact(ctx, base, 0.2, 0.5);
    remplir(ctx, base, modele ? '#4d4428' : '#4f3a2a');
    contourEncre(ctx, base, { ep: 0.06, graine });
    for (const [rang, k] of [0.88, 0.72, 0.56, 0.4, 0.24, 0.1].entries()) {
      const n = Math.max(4, Math.round(25 * k));
      for (let i = 0; i < n; i++) {
        const a = ((i + (rang % 2) * 0.5) / n) * 6.283 + (hacher(graine, rang, i, 7) - 0.5) * 0.1;
        motte(ctx, Math.cos(a) * R * k, Math.sin(a) * R * k, 0.13 - 0.008 * rang, a, graine + rang * 31 + i, modele, 0.05 * rang);
      }
    }
    bomber(ctx, base, 0.62);
    if (chaud) for (const e of events) {
      const brule = ovale(e.x, e.y, 0.15, 0.13, graine, 0.12, 0, 14);
      remplir(ctx, brule, alpha('#1d1416', 0.55));
      const trou = ovale(e.x, e.y, 0.07, 0.06, graine + 1, 0.08, 0, 12);
      remplir(ctx, trou, '#2a1210');
      remplir(ctx, ovale(e.x, e.y + 0.008, 0.04, 0.032, 2, 0.1, 0, 10), '#e8602a');
      contourEncre(ctx, trou, { ep: 0.018, graine });
    }
    // Le sommet : bouché d'une grosse motte ; entrouvert quand elle fume.
    const gueule = ovale(0, 0, 0.17, 0.16, graine, 0.08, 0, 18);
    ombreContact(ctx, gueule, 0.06, 0.55);
    remplir(ctx, gueule, chaud ? '#2a1614' : modele ? '#6f7038' : '#7a5a3a');
    if (chaud) braises(ctx, gueule, 0, 0, 0.12, 0.11, graine, 14);
    else bomber(ctx, gueule, 0.6);
    contourEncre(ctx, gueule, { ep: 0.026, graine });
  }, {
    // Chaude, elle fond la neige qui y tombe.
    emprise, graine, neige: { force: chaud ? 0.3 : 0.9 }, ombre: (ctx, env) => ombreDome(ctx, env, R, fiche.hauteur),
    ...(chaud && { lumieres: () => [lumiereFlamme(0, 0, ...LUEURS.meule_charbon)] }),
  });
  if (!chaud) return [corps];
  const sources = [{ x: 0, y: 0, r: 0.17, long: 1.8 }, ...events.map((e) => ({ ...e, r: 0.075, long: 0.95 }))];
  return [corps, vivant((ctx, env) => fumees(ctx, env, sources, graine, '#e4dfd6', 1))];
};

/** Motte de terre, ou plaque de gazon : un carré mou aux bords rongés, mat. `clair` : plus haut sur le dôme, plus de lumière. */
function motte(ctx: Ctx, x: number, y: number, r: number, angle: number, g: number, modele: number, clair = 0): void {
  const herbe = modele && hacher(g, 1) < 0.78;
  const f = onduler(rectangleArrondi(x, y, r * 1.65, r * 2.25, r * 0.5, angle + (hacher(g, 4) - 0.5) * 0.5), r * 0.2, g, r * 0.5);
  const c = eclaircir(varierDe(herbe ? '#6d7a3c' : '#7c5a3b', hacher(g, 2), hacher(g, 3), 0.17), clair);
  remplir(ctx, f, c);
  filet(ctx, f, alpha(PALETTE.encre, 0.42), 0.016, true);
  // Brins couchés, ou miettes de terre.
  for (const [k, ton] of [[0, eclaircir(c, 0.3)], [1, assombrir(c, 0.38)]] as const) {
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const [px, py] = [x + (hacher(g, i, k, 5) - 0.5) * r * 1.5, y + (hacher(g, i, k, 6) - 0.5) * r * 1.5];
      const a = angle + (hacher(g, i, k, 7) - 0.5) * 1.6;
      const l = herbe ? r * 0.6 : r * 0.14;
      ctx.moveTo(px, py);
      ctx.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l);
    }
    ctx.strokeStyle = alpha(ton, 0.8);
    ctx.lineWidth = herbe ? 0.015 : 0.024;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}
function rateau(ctx: Ctx, x: number, y: number, angle: number, graine: number): void {
  dans(ctx, x, y, angle, () => {
    ombreContact(ctx, rectangle(0, 0, 1.25, 0.04), 0.05, 0.45);
    perche(ctx, v([-0.55, 0], [0.62, 0.01]), 0.036, '#c99a5e');
    for (let k = -2; k <= 2; k++) perche(ctx, v([-0.56, k * 0.055], [-0.65, k * 0.055]), 0.02, '#a57c48');
    latte(ctx, -0.55, 0, 0.32, 0.05, '#a57c48', { angle: Math.PI / 2, graine, ep: 0.02 });
  });
}

// ───────────── Meule à briques ─────────────

/** Un lit de briques de chant, alternées, avec leurs jours. `garde` 0..1 : celles qui sont encore là, de l'arrière vers l'avant. */
function litDeBriques(ctx: Ctx, l: number, h: number, teintes: readonly string[], graine: number, garde: number, tuiles = false): void {
  const [nx, ny] = [Math.round(l / 0.2), Math.round(h / 0.34)];
  const total = nx * ny;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (j * nx + i >= total * garde) return;
    const g = graine + j * 41 + i;
    const [x, y] = [(i + 0.5 - nx / 2) * (l / nx), (j + 0.5 - ny / 2) * (h / ny)];
    const c = varierDe(teintes[Math.floor(hacher(g, 1) * teintes.length)]!, hacher(g, 2), hacher(g, 3), 0.13);
    // Par paires en long, puis une paire en travers : on laisse passer le feu.
    const travers = (i + j) % 3 === 0;
    for (const s of [-1, 1]) {
      const f = travers ? rectangle(x, y + s * 0.084, l / nx - 0.012, 0.125, (hacher(g, s, 4) - 0.5) * 0.06) : rectangle(x + s * 0.049, y, 0.082, h / ny - 0.018, (hacher(g, s, 4) - 0.5) * 0.05);
      remplir(ctx, f, s < 0 ? eclaircir(c, 0.1) : c);
      if (tuiles) filet(ctx, travers ? v([x - 0.07, y + s * 0.084], [x + 0.07, y + s * 0.084]) : v([x + s * 0.049, y - 0.12], [x + s * 0.049, y + 0.12]), alpha(eclaircir(c, 0.55), 0.8), 0.022);
      filet(ctx, f, alpha(PALETTE.encre, 0.85), 0.018, true);
    }
  }
}

export const meuleBriques: DessinPose = (d) => {
  const { graine, modele, fiche } = d;
  const etat = etatDe(d, 'meule_briques');
  const part = borner(d.avance ?? (etat === 'chantier' ? 0.5 : 1));
  const [L, H] = [fiche.l - 0.24, fiche.h - 0.42];
  const cy = -0.1;
  const contenu = d.contenu ?? 'briques';
  const cru = contenu === 'chaux' ? ['#cfc3a4', '#dcd2b8'] : ['#b7937a', '#c4a48c', '#a88570'];
  const cuit = contenu === 'chaux' ? ['#efebe0', '#e2dccd'] : contenu === 'tuiles' ? ['#c25a3c', '#cf6b48', '#b04a34'] : ['#a84f38', '#b9603f', '#98432f', '#8a3a32'];
  const enduit = d.nuance(modele ? '#9d9384' : '#ad7352', 1, 0.08);
  const bord = onduler(rectangleArrondi(0, cy, L, H, 0.14), 0.02, graine);
  const gueules = [-0.42, 0.42];
  const chaud = etat === 'cuire';
  const emprise = 1.45;
  const place = (ctx: Ctx, env: Env): void => aireNoire(ctx, env, fiche.l * 0.56, fiche.h * 0.56, graine, 0.6);
  /** Deux foyers voûtés, à l'avant. */
  const foyers = (ctx: Ctx, feu: boolean): void => {
    for (const x of gueules) {
      const y0 = cy + H / 2;
      const f = rectangleArrondi(x, y0 + 0.02, 0.36, 0.3, 0.09);
      ombreContact(ctx, f, 0.05, 0.5);
      remplir(ctx, f, '#241518');
      if (feu) {
        braises(ctx, f, x, y0 + 0.03, 0.16, 0.13, graine + x * 10, 22);
        lueur(ctx, x, y0 + 0.1, 0.36, 0.5);
      }
      ombreInterne(ctx, f, 0.07, 0.6);
      for (const s of [-1, 1]) moellon(ctx, onduler(rectangleArrondi(x + s * 0.22, y0 + 0.03, 0.11, 0.3, 0.03), 0.008, graine + s), PALETTE.pierreGrise, graine + s + x * 9, { ep: 0.024, suie: 0.25 });
      if (etat !== 'prete' && etat !== 'chantier') for (const k of [-0.07, 0.05]) perche(ctx, v([x + k, y0 + 0.02], [x + k * 1.6, y0 + 0.32]), 0.07, feu ? '#5a3a2a' : '#8a5f3c');
    }
  };
  const ombre = (haut: number) => (ctx: Ctx, env: Env): void => {
    ombreVolume(ctx, bord, haut * 0.8, env);
    ombreVolume(ctx, rectangle(0, cy, L * 0.86, H * 0.86), haut, env);
  };
  if (etat === 'vide' || etat === 'chantier') {
    const neuf = etat === 'chantier';
    return [objet('exterieurBas', (ctx, env) => {
      place(ctx, env);
      // La sole de vieilles briques, noircie, et ses deux foyers.
      ombreContact(ctx, bord, 0.08, 0.4);
      remplir(ctx, bord, neuf ? '#8a6546' : '#4d3a36');
      ctx.save();
      tracer(ctx, bord);
      ctx.clip();
      dans(ctx, 0, cy, 0, () => litDeBriques(ctx, L, H, neuf ? cru : ['#7a5248', '#6b4a44', '#8a6054'], graine, neuf ? part : 1));
      ctx.restore();
      if (!neuf) remplir(ctx, ovale(0, cy, L * 0.36, H * 0.32, graine, 0.15), alpha('#1d1416', 0.35));
      contourEncre(ctx, bord, { ep: 0.034, graine });
      if (!neuf || part > 0.6) foyers(ctx, false);
    }, { emprise, graine, ombre: (ctx, env) => ombreVolume(ctx, bord, 0.15, env) })];
  }
  if (etat === 'charger' || etat === 'prete') {
    const cuite = etat === 'prete';
    return [objet('exterieurBas', (ctx, env) => {
      place(ctx, env);
      if (cuite) {
        // L'enduit, abattu, reste en croûtes tout autour.
        for (let i = 0; i < 26; i++) {
          const a = i * 0.2417 + hacher(graine, i, 1) * 0.12;
          const [x, y] = [Math.cos(a) * (L / 2 + 0.06), cy + Math.sin(a) * (H / 2 + 0.05)];
          if (y > cy + H * 0.3) continue;
          const f = polygoneRegulier(x, y, 0.07 + 0.07 * hacher(graine, i, 2), 5, hacher(graine, i, 3) * 6);
          remplir(ctx, f, varierDe(enduit, hacher(graine, i, 4), 0.5, 0.2));
          contourEncre(ctx, f, { ep: 0.02, graine: i });
        }
      }
      const pile = rectangle(0, cy, L * 0.94, H * 0.94);
      ombreContact(ctx, pile, 0.12, 0.5);
      remplir(ctx, pile, cuite ? '#4a2824' : '#5e4a40');
      const nue = contenu === 'chaux';
      for (const [k, lit] of [[0.94, 0], [0.74, 1]] as const) {
        const garde = borner(part * 2 - lit);
        if (garde <= 0) continue;
        const [w, z] = [L * k, H * k];
        if (lit) {
          ombreContact(ctx, rectangle(0, cy - (z * (1 - garde)) / 2, w, z * garde), 0.1, 0.55);
          remplir(ctx, rectangle(0, cy - (z * (1 - garde)) / 2, w, z * garde), cuite ? '#3d2020' : '#4f3d36');
        }
        dans(ctx, 0, cy, 0, () => {
          if (!nue) return litDeBriques(ctx, w, z, (cuite ? cuit : cru).map((c) => (lit ? eclaircir(c, 0.12) : c)), graine + lit * 500, garde, contenu === 'tuiles');
          const nb = Math.round((lit ? 26 : 42) * garde);
          for (let i = 0; i < nb; i++) {
            const g = graine + lit * 99 + i;
            const f = ovale((((i * 0.618) % 1) - 0.5) * (w - 0.2), ((i + 0.5) / (lit ? 26 : 42) - 0.5) * (z - 0.18), 0.12, 0.1, g, 0.16, hacher(g, 1) * 3, 9);
            ombreContact(ctx, f, 0.03, 0.4);
            moellon(ctx, f, (cuite ? cuit : cru)[i % 2]!, g, { rond: true, ep: 0.022 });
          }
        });
      }
      if (cuite) for (const [x, y, r] of [[-0.5, 0.3, 0.3], [0.45, 0.35, 0.28], [0.1, -0.5, 0.22]] as const) remplir(ctx, ovale(x, cy + y, r, r * 0.7, graine, 0.15), alpha('#1d1416', 0.2));
      foyers(ctx, false);
    }, { emprise, graine, neige: { force: 0.85 }, ombre: ombre(fiche.hauteur * (0.3 + 0.6 * part)) })];
  }
  // En cuisson : tout est enduit de terre, sauf les fentes du sommet.
  const fentes = [-0.5, 0, 0.5].flatMap((x) => [-0.32, 0.2].map((y) => ({ x: x * 0.95, y: cy + y })));
  return [
    objet('exterieurBas', (ctx, env) => {
      place(ctx, env);
      ombreContact(ctx, bord, 0.16, 0.5);
      remplir(ctx, bord, enduit);
      ctx.save();
      tracer(ctx, bord);
      ctx.clip();
      // Coups de main dans la terre, craquelures de chaleur.
      for (let i = 0; i < 34; i++) {
        const [x, y] = [(hacher(graine, i, 1) - 0.5) * L, cy + (hacher(graine, i, 2) - 0.5) * H];
        remplir(ctx, ovale(x, y, 0.19, 0.1, graine + i, 0.1, hacher(graine, i, 3) * 3, 12), alpha(i % 2 ? eclaircir(enduit, 0.35) : assombrir(enduit, 0.3), 0.3));
      }
      for (let i = 0; i < 9; i++) {
        let [x, y, a] = [(hacher(graine, i, 5) - 0.5) * L * 0.9, cy + (hacher(graine, i, 6) - 0.5) * H * 0.9, hacher(graine, i, 7) * 6.28];
        const f = [{ x, y }];
        for (let k = 0; k < 3; k++) f.push({ x: (x += Math.cos(a) * 0.12), y: (y += Math.sin(a) * 0.12) }), (a += (hacher(graine, i, k, 8) - 0.5) * 1.6);
        filet(ctx, f, alpha('#3a1c18', 0.75), 0.016);
      }
      ctx.restore();
      biseau(ctx, bord, 0.09, 0.9);
      const haut = onduler(rectangleArrondi(0, cy, L * 0.78, H * 0.76, 0.1), 0.015, graine + 1);
      filet(ctx, haut, alpha(assombrir(enduit, 0.5), 0.5), 0.02, true);
      for (const f of fentes) {
        remplir(ctx, ovale(f.x, f.y, 0.16, 0.11, graine, 0.12), alpha('#1d1416', 0.42));
        const t = rectangleArrondi(f.x, f.y, 0.17, 0.065, 0.03);
        remplir(ctx, t, '#3a1210');
        remplir(ctx, rectangleArrondi(f.x, f.y + 0.004, 0.12, 0.034, 0.016), '#ff8a35');
        contourEncre(ctx, t, { ep: 0.018, graine });
      }
      contourEncre(ctx, bord, { ep: 0.042, graine });
      foyers(ctx, chaud);
    }, {
      emprise, graine, neige: { force: 0.25 }, ombre: ombre(fiche.hauteur),
      lumieres: () => gueules.map((x): Lumiere => lumiereFlamme(x, cy + H / 2 + 0.15, ...LUEURS.meule_briques)),
    }),
    vivant((ctx, env) => {
      for (const x of gueules) flammes(ctx, x, cy + H / 2 + 0.09, 0.1, 0.1, graine + x, env.temps);
      fumees(ctx, env, fentes.map((f) => ({ ...f, r: 0.075, long: 1.05 })), graine, '#c9c0b8', 0.8);
    }),
  ];
};

// ───────────── Bas fourneau ─────────────

/** À la place d'une teinte de barres : il n'en sort qu'un seul lingot, le même que partout ailleurs. */
const LINGOT = 'lingot';
/** Rigole de sable qui part de la gueule vers une petite fosse. `chaud` 0..1 : noire et froide, ou pleine de métal en fusion. */
function coulee(ctx: Ctx, x: number, y0: number, y1: number, w: number, r: number, chaud: boolean, graine: number, barres?: string): void {
  const levre = [...v([x - w, y0], [x + w, y0], [x + w * 0.9, y1 - r]), ...ovale(x, y1, r * 1.35, r * 1.2, graine, 0.05, 0, 18).filter((p) => p.y > y1 - r * 0.7), { x: x - w * 0.9, y: y1 - r }];
  const sable = ovale(x, (y0 + y1) / 2 + 0.05, r * 1.75, (y1 - y0) / 2 + r * 0.7, graine, 0.08, 0, 22);
  remplir(ctx, sable, '#b89a6a');
  filet(ctx, sable, alpha(PALETTE.encre, 0.6), 0.018, true);
  remplir(ctx, levre, '#4a3a34');
  const lit = [...v([x - w * 0.45, y0], [x + w * 0.45, y0], [x + w * 0.42, y1 - r * 0.8]), ...Array.from({ length: 11 }, (_, i) => {
    const a = -1.1 + (i / 10) * (Math.PI + 2.2);
    return { x: x + Math.cos(a) * r, y: y1 + Math.sin(a) * r * 0.85 };
  }), { x: x - w * 0.42, y: y1 - r * 0.8 }];
  if (chaud) {
    fusion(ctx, lit, graine);
    lueur(ctx, x, y1, r * 3.2, 0.42);
  } else {
    remplir(ctx, lit, '#2e2426');
    ombreInterne(ctx, lit, 0.04, 0.6);
    contourEncre(ctx, lit, { ep: 0.018, graine });
    // Une croûte de scories.
    if (!barres) remplir(ctx, ovale(x, y1, r * 0.55, r * 0.4, graine, 0.2, 0, 9), '#5b5057');
    else if (barres === LINGOT) barre(ctx, x, y1, r * 2.3, 1.5, graine, 0.05);
    // Les barres, démoulées, côte à côte.
    else for (const [k, a] of [[-1, -0.12], [0, 0.05], [1, 0.14]] as const) {
      const f = rectangleArrondi(x + k * r * 0.72, y1, r * 0.6, r * 1.9, 0.015, a);
      ombreContact(ctx, f, 0.04, 0.6);
      remplir(ctx, f, varierDe(barres, hacher(graine, k, 71), 0.5, 0.1));
      biseau(ctx, f, 0.025, 1);
      contourEncre(ctx, f, { ep: 0.022, graine: graine + k });
    }
  }
}

/** Teintes des barres, celles des images de ressources. `contenu` : ce que l'on a fondu. */
const BARRES: Readonly<Record<string, string>> = { fer: '#7b7a86', cuivre: '#cb7440', etain: '#b3ada0', plomb: '#5f6c8a', argent: '#d3dbe6', or: PALETTE.or, lingot_or: LINGOT, bronze: '#b98235', acier: '#9aa9bd' };
const metalDe = (d: DemandePose): string => BARRES[d.contenu ?? 'fer'] ?? BARRES.fer!;
/** Ce que l'on enfourne : lit de charbon et de minerai dans la bouche, et deux tas qui baissent à côté. */
function charge(ctx: Ctx, x: number, y: number, r: number, tas: readonly Vec[], part: number, graine: number): void {
  const bouche = ovale(x, y, r, r, graine, 0.03, 0, 20);
  ctx.save();
  tracer(ctx, bouche);
  ctx.clip();
  const n = Math.round(4 + 12 * part);
  for (let i = 0; i < n; i++) {
    const [a, q] = [i * 2.4 + graine, r * 0.85 * Math.sqrt((i + 0.4) / 16)];
    const f = ovale(x + Math.cos(a) * q, y + Math.sin(a) * q, 0.05, 0.042, graine + i, 0.18, a, 8);
    remplir(ctx, f, varierDe(i % 3 ? '#3b363d' : '#a35a3c', hacher(graine, i, 72), 0.5, 0.2));
    filet(ctx, f, alpha(PALETTE.encre, 0.85), 0.014, true);
  }
  ombreInterne(ctx, bouche, 0.06, 0.55);
  ctx.restore();
  for (const [k, p] of tas.entries()) for (let i = Math.round(3 + 8 * (1 - part)) - 1; i >= 0; i--) {
    const [a, q] = [i * 2.4 + k, 0.13 * Math.sqrt((i + 0.2) / 11)];
    const f = ovale(p.x + Math.cos(a) * q, p.y + Math.sin(a) * q, 0.058, 0.048, graine + i + k * 20, 0.18, a, 8);
    ombreContact(ctx, f, 0.03, 0.45);
    remplir(ctx, f, varierDe(k ? '#a35a3c' : '#3b363d', hacher(graine, i, k, 73), 0.5, 0.2));
    biseau(ctx, f, 0.02, 0.8);
    contourEncre(ctx, f, { ep: 0.02, graine: i });
  }
}

export const basFourneau: DessinPose = (d) => {
  const { graine, modele, fiche } = d;
  const etat = etatDe(d, 'bas_fourneau');
  const part = etat === 'chantier' ? borner(d.avance ?? 0.5) : 1;
  const feu = etat === 'cuire' || etat === 'coulee';
  const R = fiche.l / 2 - 0.13;
  const cy = -0.12;
  const argile = d.nuance(d.teinte ?? (modele ? '#a97852' : '#b98057'), 1, 0.08);
  const pierre = d.nuance(PALETTE.pierreGrise, 2, 0.08);
  const base = ovale(0, cy, R, R, graine, 0.025, 0, 36);
  const col = R * 0.68;
  const bouche = R * 0.4;
  const gy = cy + R * 0.9;
  const corps = objet('exterieurBas', (ctx, env) => {
    aireNoire(ctx, env, fiche.l * 0.56, fiche.h * 0.56, graine, 0.55);
    if (etat === 'chantier') {
      // Le cercle de pierres, puis l'argile qui monte par boudins ; un tas de terre mouillée attend.
      remplir(ctx, base, '#5a4538');
      const n = 13;
      for (let i = 0; i < Math.ceil(n * Math.min(1, part * 2)); i++) {
        const a = (i / n) * 6.283 + 1.9;
        const f = ovale(Math.cos(a) * R * 0.86, cy + Math.sin(a) * R * 0.86, 0.105, 0.135, graine + i, 0.1, a, 12);
        ombreContact(ctx, f, 0.05, 0.5);
        moellon(ctx, f, pierre, graine + i, { rond: true, ep: 0.026 });
      }
      for (let k = 0; k < Math.ceil((part - 0.5) * 8); k++) {
        const r = R * (0.84 - 0.05 * k);
        const anneau = ovale(0, cy, r, r, graine + k, 0.03, 0, 30);
        filet(ctx, anneau, PALETTE.encre, 0.15, true);
        filet(ctx, anneau, varierDe(argile, hacher(graine, k, 3), 0.4, 0.12), 0.115, true);
        filet(ctx, anneau.map((p) => ({ x: p.x - 0.018, y: p.y - 0.02 })), alpha(eclaircir(argile, 0.4), 0.7), 0.03, true);
      }
      const boue = ovale(0.42, 0.5, 0.2, 0.15, graine + 9, 0.12, 0, 16);
      ombreContact(ctx, boue, 0.06, 0.5);
      remplir(ctx, boue, assombrir(argile, 0.1));
      bomber(ctx, boue, 0.6);
      contourEncre(ctx, boue, { ep: 0.026, graine });
      return;
    }
    coulee(ctx, 0, gy - 0.06, fiche.h / 2 - 0.16, 0.085, 0.13, etat === 'coulee', graine, etat === 'prete' ? metalDe(d) : undefined);
    ombreContact(ctx, base, 0.14, 0.55);
    // La tuyère du soufflet, à gauche.
    const tuyau = v([-R * 0.8, cy + 0.02], [-fiche.l / 2 + 0.03, cy + 0.1]);
    filet(ctx, tuyau, PALETTE.encre, 0.14);
    filet(ctx, tuyau, '#8a5a42', 0.1);
    filet(ctx, tuyau.map((p) => ({ x: p.x, y: p.y - 0.022 })), alpha('#e2b48c', 0.7), 0.024);
    remplir(ctx, ovale(tuyau[1]!.x, tuyau[1]!.y, 0.03, 0.045, 1, 0.05, 0, 10), '#1d1416');
    remplir(ctx, base, modele ? '#6d5444' : argile);
    if (modele) {
      for (const [rang, k] of [0.87, 0.66].entries()) {
        const n = rang ? 11 : 14;
        for (let i = 0; i < n; i++) {
          const a = ((i + rang * 0.5) / n) * 6.283;
          moellon(ctx, ovale(Math.cos(a) * R * k, cy + Math.sin(a) * R * k, 0.075, R * (rang ? 0.16 : 0.18), graine + i + rang * 20, 0.09, a, 11), hacher(graine, i, rang, 4) < 0.3 ? argile : pierre, graine + i + rang * 20, { rond: true, ep: 0.022 });
        }
      }
    } else {
      // Boudins lissés à la main, et craquelures.
      ctx.save();
      tracer(ctx, base);
      ctx.clip();
      for (const k of [0.9, 0.76, 0.62]) {
        filet(ctx, ovale(0, cy, R * k, R * k, graine + k * 9, 0.03, 0, 28), alpha(assombrir(argile, 0.4), 0.55), 0.024, true);
        filet(ctx, ovale(-0.012, cy - 0.014, R * (k - 0.05), R * (k - 0.05), graine + k * 9, 0.03, 0, 28), alpha(eclaircir(argile, 0.4), 0.4), 0.022, true);
      }
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9 + hacher(graine, i, 5) * 0.5;
        const e = (r: number, t: number): Vec => ({ x: Math.cos(a + t) * R * r, y: cy + Math.sin(a + t) * R * r });
        filet(ctx, [e(0.98, 0), e(0.82, 0.07), e(0.7, -0.03)], alpha('#3a1c18', 0.8), 0.016);
      }
      ctx.restore();
    }
    bomber(ctx, base, 0.5);
    // Gueule basse : elle mord dans le devant du mur.
    const gueule = rectangleArrondi(0, gy - 0.04, 0.26, 0.2, 0.06);
    remplir(ctx, gueule, feu ? '#5a1c14' : '#1d1416');
    if (feu) {
      remplir(ctx, rectangleArrondi(0, gy - 0.01, 0.17, 0.12, 0.04), '#ff9a3c');
      remplir(ctx, rectangleArrondi(0, gy + 0.01, 0.1, 0.07, 0.03), '#ffe7a0');
    }
    contourEncre(ctx, gueule, { ep: 0.026, graine });
    contourEncre(ctx, base, { ep: 0.04, graine });
    // Le col de la cheminée, plus haut, et sa bouche.
    const levre = ovale(0, cy - 0.02, col, col, graine + 4, 0.03, 0, 30);
    ombreContact(ctx, levre, 0.09, 0.6);
    remplir(ctx, levre, eclaircir(argile, 0.16));
    bomber(ctx, levre, 0.45);
    contourEncre(ctx, levre, { ep: 0.032, graine: graine + 1 });
    const trou = ovale(0, cy - 0.02, bouche, bouche, graine + 5, 0.03, 0, 24);
    remplir(ctx, ovale(0, cy - 0.02, bouche * 1.3, bouche * 1.3, graine + 5, 0.08, 0, 24), alpha('#1d1416', 0.5));
    remplir(ctx, trou, feu ? '#4a1410' : '#1a1015');
    if (feu) braises(ctx, trou, 0, cy - 0.02, bouche * 0.9, bouche * 0.9, graine, 26);
    ombreInterne(ctx, trou, 0.07, feu ? 0.35 : 0.8);
    contourEncre(ctx, trou, { ep: 0.026, graine });
    if (etat === 'charger') charge(ctx, 0, cy - 0.02, bouche * 0.95, v([-0.44, 0.5], [0.44, 0.48]), borner(d.avance ?? 0.5), graine);
    if (feu) lueur(ctx, 0, gy + 0.08, 0.42, 0.45);
  }, {
    emprise: 1.05, graine, neige: { force: feu ? 0.3 : 0.9 },
    ombre: (ctx, env) => {
      if (etat === 'chantier') return ombreVolume(ctx, base, 0.12 + 0.5 * part, env);
      ombreVolume(ctx, base, fiche.hauteur * 0.55, env);
      ombreVolume(ctx, ovale(0, cy, col, col, 1, 0, 0, 24), fiche.hauteur, env);
    },
    ...(feu && { lumieres: () => [lumiereFlamme(0, gy - 0.1, ...LUEURS.bas_fourneau), ...(etat === 'coulee' ? [lumiereFlamme(0, fiche.h / 2 - 0.16, ...LUEURS.coulee)] : [])] }),
  });
  if (!feu) return [corps];
  return [corps, vivant((ctx, env) => {
    flammes(ctx, 0, cy - 0.02, bouche * 0.68, bouche * 0.68, graine, env.temps);
    fumees(ctx, env, [{ x: 0.03, y: cy - 0.12, r: 0.12, long: 1.5 }], graine, '#a49a98', 0.95);
    if (etat === 'coulee') etincelles(ctx, env, 0, fiche.h / 2 - 0.16, 0.34, graine);
  })];
};

/** Quelques étincelles qui sautent de la coulée. */
function etincelles(ctx: Ctx, env: Env, x: number, y: number, r: number, graine: number): void {
  for (let i = 0; i < 9; i++) {
    const t = (env.temps * 1.3 + hacher(graine, i, 61)) % 1;
    const a = hacher(graine, i, Math.floor(env.temps * 1.3 + hacher(graine, i, 61)), 62) * 6.283;
    const p = { x: x + Math.cos(a) * r * t, y: y + Math.sin(a) * r * t - 0.12 * Math.sin(t * 3.14) };
    filet(ctx, [p, { x: p.x - Math.cos(a) * 0.05, y: p.y - Math.sin(a) * 0.05 }], alpha(t < 0.5 ? '#fff0b0' : '#ff9a3c', 1 - t), 0.022);
  }
}

// ───────────── Four de fondeur ─────────────

/** Mur de briques en rond ou en carré, vu de dessus : des anneaux de briques, de plus en plus hauts vers le milieu. */
function anneauBriques(ctx: Ctx, cx: number, cy: number, l: number, h: number, e: number, teintes: readonly string[], graine: number): void {
  const cote = (n: number, f: (t0: number, t1: number, i: number) => Vec[]): void => {
    for (let i = 0; i < n; i++) {
      const p = f(i / n, (i + 1) / n, i);
      const c = varierDe(teintes[Math.floor(hacher(graine, i, n, 1) * teintes.length)]!, hacher(graine, i, 2), hacher(graine, i, 3), 0.14);
      remplir(ctx, p, c);
      remplir(ctx, [p[0]!, p[1]!, { x: p[1]!.x, y: p[1]!.y + 0.02 }, { x: p[0]!.x, y: p[0]!.y + 0.02 }], alpha(PALETTE.jour, 0.28));
      filet(ctx, p, alpha(PALETTE.encre, 0.75), 0.017, true);
    }
  };
  const [x0, y0, x1, y1] = [cx - l / 2, cy - h / 2, cx + l / 2, cy + h / 2];
  const [nx, ny] = [Math.max(2, Math.round(l / 0.2)), Math.max(2, Math.round((h - 2 * e) / 0.2))];
  for (const y of [y0, y1 - e]) cote(nx, (a, b) => v([x0 + l * a, y], [x0 + l * b, y], [x0 + l * b, y + e], [x0 + l * a, y + e]));
  for (const x of [x0, x1 - e]) cote(ny, (a, b) => v([x, y0 + e + (h - 2 * e) * a], [x + e, y0 + e + (h - 2 * e) * a], [x + e, y0 + e + (h - 2 * e) * b], [x, y0 + e + (h - 2 * e) * b]));
}

export const fourFondeur: DessinPose = (d) => {
  const { graine, modele, fiche } = d;
  const etat = etatDe(d, 'four_fondeur');
  const part = etat === 'chantier' ? borner(d.avance ?? 0.5) : 1;
  const feu = etat === 'cuire' || etat === 'coulee';
  const briques = modele ? ['#84594a', '#75503f', '#96705a'] : ['#b25a40', '#a34c36', '#c06a4a'];
  const angle = d.nuance(PALETTE.pierre, 1, 0.08);
  // Le four à gauche, le soufflet couché à droite, la coulée devant.
  const [B, P] = [1.28, 1.26];
  const [cx, cy] = [-fiche.l / 2 + B / 2 + 0.03, -fiche.h / 2 + P / 2 + 0.03];
  const base = rectangle(cx, cy, B, P);
  const E = 0.155;
  const gy = cy + P / 2;
  const y1 = fiche.h / 2 - 0.2;
  const corps = objet('exterieurBas', (ctx, env) => {
    tacheDeSol(ctx, ovale(0, 0.05, fiche.l * 0.56, fiche.h * 0.58, graine, 0.08), '#6b5136', graine, 0.55, env.climat);
    tacheDeSol(ctx, ovale(cx, gy, B * 0.6, 0.5, graine + 1, 0.1), '#33282a', graine + 1, 0.6, env.climat);
    if (etat !== 'chantier') coulee(ctx, cx, gy - 0.06, y1, 0.1, 0.15, etat === 'coulee', graine, etat === 'prete' ? metalDe(d) : undefined);
    ombreContact(ctx, base, 0.14, 0.55);
    remplir(ctx, base, assombrir(PALETTE.joint, 0.45));
    const rangs = etat === 'chantier' ? Math.max(1, Math.ceil(part * 4)) : 4;
    for (let k = 0; k < Math.min(3, rangs); k++) {
      const [l, h] = [B - k * E * 1.72, P - k * E * 1.72];
      if (k) {
        // Chaque retrait est plus haut que le précédent : il jette son ombre dessus.
        ombreContact(ctx, rectangle(cx, cy, l, h), 0.08, 0.6);
        remplir(ctx, rectangle(cx, cy, l, h), assombrir(PALETTE.joint, 0.4));
      }
      anneauBriques(ctx, cx, cy, l, h, E, briques.map((c) => eclaircir(c, 0.07 * k)), graine + k * 17);
      biseau(ctx, rectangle(cx, cy, l, h), 0.035, 0.9);
      contourEncre(ctx, rectangle(cx, cy, l, h), { ep: 0.032, graine: graine + k });
    }
    if (rangs > 1) for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const f = onduler(rectangleArrondi(cx + sx * (B / 2 - 0.09), cy + sy * (P / 2 - 0.09), 0.23, 0.23, 0.03), 0.008, graine + sx + sy * 3);
      ombreContact(ctx, f, 0.05, 0.5);
      moellon(ctx, f, angle, graine + sx * 3 + sy, { ep: 0.028 });
    }
    if (etat === 'chantier') {
      // Le reste des briques, et l'auge de mortier.
      const trou = rectangle(cx, cy, B - 2 * E - 0.3 * Math.min(2, rangs - 1), P - 2 * E - 0.3 * Math.min(2, rangs - 1));
      remplir(ctx, trou, '#3a2c2a');
      ombreInterne(ctx, trou, 0.12, 0.6);
      dans(ctx, 0.72, -0.4, 0.06, () => {
        ombreContact(ctx, rectangle(0, 0, 0.62, 0.68), 0.08, 0.5);
        litDeBriques(ctx, 0.62, 0.68, briques, graine + 3, 1.05 - part * 0.8);
      });
      dans(ctx, 0.72, 0.38, -0.12, () => {
        const auge = rectangleArrondi(0, 0, 0.5, 0.32, 0.04);
        ombreContact(ctx, auge, 0.06, 0.5);
        remplir(ctx, auge, '#8a5f3c');
        remplir(ctx, rectangleArrondi(0, 0, 0.4, 0.22, 0.05), '#cbc0ab');
        ombreInterne(ctx, rectangleArrondi(0, 0, 0.4, 0.22, 0.05), 0.04, 0.4);
        contourEncre(ctx, auge, { ep: 0.028, graine });
      });
      return;
    }
    // Gueule de fer au ras du sol.
    const gueule = rectangleArrondi(cx, gy - 0.05, 0.34, 0.22, 0.05);
    remplir(ctx, gueule, feu ? '#5a1c14' : '#1d1416');
    if (feu) {
      remplir(ctx, rectangleArrondi(cx, gy - 0.02, 0.24, 0.14, 0.04), '#ff9a3c');
      remplir(ctx, rectangleArrondi(cx, gy, 0.14, 0.08, 0.03), '#ffe7a0');
    }
    ferrure(ctx, cx, gy - 0.17, 0.44, 0.055, { graine });
    contourEncre(ctx, gueule, { ep: 0.028, graine });
    // Cheminée ronde, cerclée de fer.
    const r = 0.3;
    const levre = ovale(cx, cy - 0.04, r, r, graine, 0.015, 0, 30);
    ombreContact(ctx, levre, 0.08, 0.6);
    dans(ctx, cx, cy - 0.04, 0, () => anneauPierres(ctx, r * 0.62, r, 11, eclaircir(briques[0]!, 0.2), graine, { ep: 0.02, saillie: 0.01, jeu: 0.008 }));
    filet(ctx, levre, PALETTE.encre, 0.062, true);
    filet(ctx, levre, '#6d6c78', 0.034, true);
    for (let i = 0; i < 6; i++) rivet(ctx, cx + Math.cos(i * 1.047) * r, cy - 0.04 + Math.sin(i * 1.047) * r, 0.013);
    const trou = ovale(cx, cy - 0.04, r * 0.64, r * 0.64, graine + 1, 0.02, 0, 24);
    remplir(ctx, trou, feu ? '#4a1410' : '#1a1015');
    if (feu) braises(ctx, trou, cx, cy - 0.04, r * 0.58, r * 0.58, graine, 28);
    ombreInterne(ctx, trou, 0.07, feu ? 0.3 : 0.8);
    contourEncre(ctx, trou, { ep: 0.024, graine });
    // Le soufflet, tuyère dans le flanc du four.
    dans(ctx, 0, 0, 0, () => accessoire(ctx, { ...env, climat: undefined }, 'soufflet_forge', cx + B / 2 + 0.39, cy + 0.12, Math.PI / 2, 0.76, graine, modele));
    if (etat === 'charger') charge(ctx, cx, cy - 0.04, r * 0.62, v([0.5, 0.42], [0.86, 0.46]), borner(d.avance ?? 0.5), graine);
    if (feu) lueur(ctx, cx, gy + 0.08, 0.5, 0.45);
  }, {
    emprise: 1.5, graine, neige: { force: feu ? 0.45 : 0.9 },
    ombre: (ctx, env) => {
      if (etat === 'chantier') return ombreVolume(ctx, base, 0.15 + 0.9 * part, env);
      ombreVolume(ctx, base, fiche.hauteur * 0.55, env);
      ombreVolume(ctx, rectangle(cx, cy, B - E * 3.4, P - E * 3.4), fiche.hauteur * 0.85, env);
      ombreVolume(ctx, ovale(cx, cy - 0.04, 0.3, 0.3, 1, 0, 0, 22), fiche.hauteur, env);
      ombreVolume(ctx, rectangle(cx + B / 2 + 0.42, cy + 0.12, 0.7, 0.42), 0.6, env);
    },
    ...(feu && { lumieres: () => [lumiereFlamme(cx, gy - 0.2, ...LUEURS.four_fondeur), ...(etat === 'coulee' ? [lumiereFlamme(cx, y1, ...LUEURS.coulee)] : [])] }),
  });
  if (!feu) return [corps];
  return [corps, vivant((ctx, env) => {
    flammes(ctx, cx, cy - 0.04, 0.15, 0.15, graine, env.temps);
    fumees(ctx, env, [{ x: cx + 0.04, y: cy - 0.16, r: 0.15, long: 1.8 }], graine, '#8f8688', 1);
    if (etat === 'coulee') etincelles(ctx, env, cx, y1, 0.42, graine);
  })];
};

// ───────────── Puits de fortune ─────────────

export const puitsFortune: DessinPose = (d) => {
  const { graine, modele, fiche } = d;
  const etat = etatDe(d, 'puits_fortune');
  const part = etat === 'chantier' ? borner(d.avance ?? 0.5) : 1;
  const R = fiche.rayon - 0.04;
  const trou = R * 0.58;
  const pierre = d.nuance(PALETTE.pierreGrise, 1, 0.1);
  const bois = d.nuance('#8f6a42', 2, 0.12);
  const pied = ovale(0, 0, R, R, graine, 0.03, 0, 30);
  const sx = d.tirage(5) < 0.5 ? -1 : 1;
  if (etat === 'chantier') {
    const prof = borner(part * 1.6);
    return [objet('exterieurBas', (ctx, env) => {
      tacheDeSol(ctx, ovale(0, 0, R * 1.4, R * 1.35, graine, 0.1), '#6b4d33', graine, 0.75, env.climat);
      const f = ovale(0, 0, trou * (0.7 + 0.4 * prof), trou * (0.68 + 0.4 * prof), graine, 0.07, 0, 22);
      remplir(ctx, f, melanger('#5a4030', '#150e14', prof));
      ombreInterne(ctx, f, 0.16, 0.75);
      contourEncre(ctx, f, { ep: 0.034, graine });
      // Les pierres se posent une à une une fois le trou creusé.
      const n = 11;
      for (let i = 0; i < Math.round(n * borner((part - 0.4) / 0.6)); i++) {
        const a = (i / n) * 6.283 - 2;
        const p = ovale(Math.cos(a) * R * 0.79, Math.sin(a) * R * 0.79, 0.11, 0.145, graine + i, 0.1, a, 12);
        ombreContact(ctx, p, 0.05, 0.5);
        moellon(ctx, p, pierre, graine + i, { rond: true, ep: 0.026 });
      }
      const terre = ovale(sx * 0.48, 0.4, 0.27, 0.2, graine + 3, 0.12, 0, 18);
      ombreContact(ctx, terre, 0.08, 0.5);
      remplir(ctx, terre, '#7d5a3a');
      bomber(ctx, terre, 0.6);
      for (let i = 0; i < 7; i++) remplir(ctx, ovale(sx * 0.48 + (hacher(graine, i, 1) - 0.5) * 0.36, 0.4 + (hacher(graine, i, 2) - 0.5) * 0.24, 0.032, 0.025, i, 0.2, 0, 8), i % 2 ? '#a98560' : '#54392a');
      contourEncre(ctx, terre, { ep: 0.028, graine });
      // La pelle, plantée dans le tas.
      perche(ctx, v([sx * 0.42, 0.34], [-sx * 0.1, 0.62]), 0.036, '#c99a5e');
      const fer = polygoneRegulier(sx * 0.46, 0.32, 0.085, 5, sx > 0 ? -0.5 : 2.6);
      remplir(ctx, fer, '#77757f');
      contourEncre(ctx, fer, { ep: 0.022, graine });
    }, { emprise: 1.05, graine, ombre: (ctx, env) => ombreVolume(ctx, ovale(sx * 0.48, 0.4, 0.24, 0.17, 1, 0, 0, 14), 0.25, env) })];
  }
  return [
    objet('exterieurBas', (ctx) => {
      herbes(ctx, pied, graine, 0.55);
      ombreContact(ctx, pied, 0.13, 0.5);
      remplir(ctx, pied, assombrir(PALETTE.joint, 0.5));
      fondDePuits(ctx, trou, graine, pierre);
      // Pierres sèches, telles qu'on les a trouvées : rien n'est taillé, aucune n'est pareille.
      const n = 11;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + (hacher(graine, i, 1) - 0.5) * 0.12;
        const k = 0.79 + 0.05 * hacher(graine, i, 2);
        const p = ovale(Math.cos(a) * R * k, Math.sin(a) * R * k, 0.105 + 0.03 * hacher(graine, i, 3), 0.14 + 0.03 * hacher(graine, i, 4), graine + i, 0.13, a, 11);
        ombreContact(ctx, p, 0.05, 0.5);
        moellon(ctx, p, hacher(graine, i, 5) < 0.25 ? melanger(pierre, PALETTE.mousse, 0.35) : varierDe(pierre, hacher(graine, i, 6), hacher(graine, i, 7), 0.16), graine + i, { rond: true, ep: 0.028 });
      }
    }, {
      emprise: 1, graine, ombre: (ctx, env) => ombreVolume(ctx, pied, fiche.hauteur * 0.7, env),
      neige: { epargne: () => [{ forme: ovale(0, 0, trou * 0.9, trou * 0.9, 1, 0), part: 0 }] },
    }),
    objet('exterieurHaut', (ctx) => {
      if (modele) {
        // Deux rondins calés sur les pierres, un troisième en travers.
        for (const y of [-0.27, 0.24]) {
          ombreContact(ctx, rectangle(0, y, 1.06, 0.1), 0.05, 0.5);
          perche(ctx, v([-0.54, y + 0.02], [0.54, y - 0.02]), 0.1, bois);
        }
        perche(ctx, v([0.05, -0.42], [0.01, 0.4]), 0.085, eclaircir(bois, 0.12));
      } else {
        // Une perche posée en travers, dans deux branches fourchues.
        for (const s of [-1, 1]) {
          perche(ctx, v([s * 0.45, 0], [s * 0.55, -0.1]), 0.05, assombrir(bois, 0.12));
          perche(ctx, v([s * 0.45, 0], [s * 0.56, 0.09]), 0.05, assombrir(bois, 0.12));
        }
        ombreContact(ctx, rectangle(0, 0, 1.1, 0.08), 0.05, 0.5);
        perche(ctx, v([-0.57, 0.01], [0, -0.012], [0.57, 0.01]), 0.082, bois);
      }
      // La corde fait trois tours, pend dans le trou, et court jusqu'au seau.
      const y0 = modele ? 0.02 : -0.01;
      for (const k of [-0.05, -0.01, 0.03]) corde(ctx, v([k * (modele ? 0 : 1) - (modele ? 0.05 : 0.004), y0 + (modele ? k : -0.055)], [k * (modele ? 0 : 1) + (modele ? 0.1 : 0.004), y0 + (modele ? k : 0.055)]), 0.024);
      const [bx, by] = [sx * 0.4, 0.42];
      corde(ctx, v([0.03, 0.05], [sx * 0.12, 0.2], [sx * 0.25, 0.24], [bx, by - 0.02]), 0.026);
      seau(ctx, bx, by, 0.135, '#b0824e', graine + 3);
    }, {
      emprise: 1, graine, neige: { force: 0.6 },
      ombre: (ctx, env) => {
        ombreVolume(ctx, ovale(sx * 0.4, 0.42, 0.13, 0.13, 1, 0, 0, 14), 0.5, env);
        ombreVolume(ctx, rectangle(0, 0, 1.1, 0.08), fiche.hauteur, env);
      },
    }),
  ];
};
