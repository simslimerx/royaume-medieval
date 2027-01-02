import { type Alea, creerAlea, hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { TRAIT, ajouter } from '../encre';
import { ovale } from '../formes';
import { PALETTE, alpha, assombrir, melanger } from '../palette';
import { versLumiere } from '../volume';
import { feuillesMortes } from './feuilles-mortes';
import { CADUC_DORE, type Cycle, PERSISTANT, type TeintesFeuillage, densiteDe, ombreFeuillage, peindreFeuillage, presenceRamure, teintesDepuis, ton, varierTeintes } from './feuillage';
import { type Lame, PROFIL_TIGE, axeCourbe, cernerLames, coeurSombre, contourLame, face, feuillageAjoure, grappe, lame, ombreCone, peindreLame, reduireLame, teintesDuMoment, tronc } from './pinceaux';
import { blanc } from './neige';
import { type Ramure, creerRamure, ombreRamure, peindreRamure } from './ramure';
import type { DessinPose } from './registre';
import { etatDe, etatPropre, fondre, pousse } from './saisons';

/** Arbres des bois : bouleau, sapin, saule. */

type Ctx = CanvasRenderingContext2D;

// ---------------------------------------------------------------- Bouleau

/** Gris de bois clair, jamais blanc : le blanc est réservé à la neige. */
const ECORCE = '#a89c8b';
const BOULEAUX: readonly TeintesFeuillage[] = [
  { creux: '#3d6b2f', base: '#86b63c', clair: '#dcea84' },
  { creux: '#37682f', base: '#79ae44', clair: '#cfe685' },
  { creux: '#4a6f2c', base: '#96b83a', clair: '#e8ea86' },
];

/** Grappes de petites feuilles : position et rayon en fraction de la couronne. */
const COURONNES: readonly (readonly (readonly [number, number, number])[])[] = [
  [[0.5, -0.32, 0.36], [0.02, -0.62, 0.32], [-0.55, -0.3, 0.36], [-0.52, 0.4, 0.34], [0.12, 0.6, 0.35], [0.62, 0.3, 0.32], [0.26, 0.14, 0.14]],
  [[-0.5, -0.42, 0.42], [-0.62, 0.22, 0.31], [0.5, 0.4, 0.42], [0.6, -0.22, 0.31], [0.05, -0.62, 0.29], [-0.1, 0.62, 0.31], [0.04, 0.32, 0.13]],
  [[0.55, 0, 0.32], [0.2, -0.6, 0.3], [-0.38, -0.55, 0.29], [-0.66, 0, 0.29], [-0.32, 0.56, 0.31], [0.3, 0.6, 0.29], [0, -0.06, 0.22]],
];

/** Écorce blanche rayée de noir. */
function peindreBouleau(ctx: Ctx, branches: readonly Lame[], L: Vec, graine: number): void {
  cernerLames(ctx, branches, PALETTE.encre, TRAIT.moyen * 0.8);
  for (const b of branches) peindreLame(ctx, b, ECORCE, melanger(ECORCE, PALETTE.ombre, 0.42), '', 0, L);
  ctx.beginPath();
  branches.forEach((b, k) => {
    for (let i = 1; i < b.gauche.length - 1; i++) {
      const [p, q] = [b.gauche[i]!, b.droite[i]!];
      const t = 0.35 + 0.35 * hacher(i, k, graine);
      const [de, vers] = hacher(k, i, graine, 2) < 0.5 ? [p, q] : [q, p];
      ctx.moveTo(de.x, de.y);
      ctx.lineTo(de.x + (vers.x - de.x) * t, de.y + (vers.y - de.y) * t);
    }
  });
  ctx.strokeStyle = PALETTE.encre;
  ctx.lineWidth = TRAIT.fin * 1.3;
  ctx.stroke();
}

export const bouleau: DessinPose = ({ fiche, graine, modele, teinte }) => {
  const alea = creerAlea(graine + modele * 37);
  const R = fiche.rayon * alea.entre(0.94, 1.05);
  const tour = alea.entre(0, 6.283);
  const pied = fiche.rayonPied ?? R * 0.1;
  const dent = R * 0.04;
  const teintes = varierTeintes(teinte ? teintesDepuis(teinte) : BOULEAUX[modele]!, graine, 0.07);
  const troncs: readonly Vec[] = modele === 1 ? [{ x: -pied * 1.3, y: -pied * 0.6 }, { x: pied * 1.2, y: pied * 0.7 }] : [{ x: 0, y: 0 }];
  const branches: Lame[] = [];
  const touffes = COURONNES[modele]!.flatMap(([u, v, r], i) => {
    const a = Math.atan2(v, u) + tour + alea.entre(-0.12, 0.12);
    const d = Math.hypot(u, v) * R * alea.entre(0.92, 1.06);
    const x = Math.cos(a) * d;
    const y = Math.sin(a) * d;
    const de = troncs.reduce((m, p) => (Math.hypot(p.x - x, p.y - y) < Math.hypot(m.x - x, m.y - y) ? p : m));
    if (d > R * 0.4) branches.push(lame(axeCourbe(de.x, de.y, Math.atan2(y - de.y, x - de.x) - 0.2, Math.hypot(x - de.x, y - de.y) * 1.3, 0.4, 14), pied * alea.entre(0.65, 0.95), PROFIL_TIGE));
    return grappe(alea, x, y, r * R * alea.entre(0.9, 1.08), { nb: 12, taille: R * 0.125, dent, h: i * 0.05, rayonArbre: R, ecart: 1.12 });
  });
  // Aucune touffe isolée dans le vide.
  const liees = [...coeurSombre(graine + modele, R, dent), ...touffes].filter((t, _, toutes) => toutes.some((q) => q !== t && Math.hypot(q.x - t.x, q.y - t.y) < (q.r + t.r) * 0.92));
  const f = feuillageAjoure(liees, alea, graine, R, dent, { cycle: CADUC_DORE, ramure: () => creerRamure(liees, [], R, graine, { couleur: '#7d6a62', maitresses: branches.map((b) => b.axe) }) });
  return [
    tronc(pied, graine, fiche.hauteur * 0.6, ECORCE, feuillesMortes(R, graine, CADUC_DORE, teintes)),
    {
      couche: 'exterieurHaut',
      dessiner(ctx, env) {
        const L = versLumiere(ctx);
        const general = etatDe(env);
        const nu = general ? presenceRamure(densiteDe(f, etatPropre(general, graine))) : 0;
        if (nu > 0.004) {
          ctx.save();
          ctx.globalAlpha *= nu;
          peindreBouleau(ctx, branches, L, graine);
          // Tête du tronc, au milieu.
          for (const p of troncs) {
            ctx.beginPath();
            ctx.arc(p.x, p.y, pied * 0.42, 0, 7);
            ctx.fillStyle = ECORCE;
            ctx.fill();
          }
          ctx.restore();
        }
        peindreFeuillage(ctx, env, f, teintes, { ep: TRAIT.fort * 0.8 });
      },
      dessinerOmbre: (ctx, env) => ombreFeuillage(ctx, f, fiche.hauteur * 0.35, fiche.hauteur * 0.7, env, 0.35),
    },
  ];
};

// ---------------------------------------------------------------- Sapin

interface Sapin {
  teintes: TeintesFeuillage;
  /** Étages de branches, et nombre de branches du plus bas. */
  etages: number;
  branches: number;
  /** Largeur d'une branche rapportée à la place dont elle dispose. */
  ampleur: number;
  /** Irrégularité des longueurs. */
  desordre: number;
}

const SAPINS: readonly Sapin[] = [
  { teintes: { creux: '#0a2b2c', base: '#1d5c42', clair: '#5f9f5c' }, etages: 5, branches: 12, ampleur: 1.5, desordre: 0.12 },
  { teintes: { creux: '#0d2a38', base: '#2a6058', clair: '#7fb3a0' }, etages: 6, branches: 15, ampleur: 1.35, desordre: 0.07 },
  { teintes: { creux: '#142e22', base: '#2f6334', clair: '#86a94c' }, etages: 5, branches: 10, ampleur: 1.45, desordre: 0.26 },
];

export const sapin: DessinPose = ({ fiche, graine, modele, teinte }) => {
  const alea = creerAlea(graine + modele * 41);
  const def = SAPINS[modele]!;
  const R = fiche.rayon * alea.entre(0.93, 1.04);
  const H = fiche.hauteur;
  const pied = fiche.rayonPied ?? R * 0.14;
  const teintes = varierTeintes(teinte ? teintesDepuis(teinte) : def.teintes, graine, 0.08);
  // Du plus bas (large) au plus haut (étroit) ; chaque étage est une étoile de branches à aiguilles.
  const etages = Array.from({ length: def.etages }, (_, k) => {
    const q = k / def.etages;
    const r = R * (1 - q) ** 0.92;
    const n = Math.max(5, Math.round(def.branches * (1 - q * 0.62)));
    const tour = alea.entre(0, 6.283);
    const branches = Array.from({ length: n }, (_, i) => {
      const a = tour + ((i + alea.entre(-0.2, 0.2)) / n) * 6.283;
      const l = r * (1 - alea.suivant() * def.desordre);
      const large = ((6.283 * r) / n) * 0.62 * def.ampleur;
      const profil = (t: number): number => (t < 0.45 ? 0.55 + t : 1.0) * (1 - t) ** 0.62 * 1.15;
      return { f: lame(axeCourbe(0, 0, a, l, alea.entre(-0.16, 0.16), 5), large, profil, Math.max(3, Math.round(l / (R * 0.12)))), v: alea.entre(-0.07, 0.07) };
    });
    // Les branches ne se recouvrent pas toutes dans le même sens.
    branches.sort((u, v) => hacher(u.f.angle, graine) - hacher(v.f.angle, graine));
    return { q, r, branches };
  });
  const silhouettes = etages.map((e) =>
    [...e.branches]
      .sort((u, v) => Math.atan2(u.f.axe[5]!.y, u.f.axe[5]!.x) - Math.atan2(v.f.axe[5]!.y, v.f.axe[5]!.x))
      .flatMap(({ f }) => {
        const b = f.axe[5]!;
        const a = Math.atan2(b.y, b.x);
        const creux = a + Math.PI / e.branches.length;
        return [b, { x: Math.cos(creux) * e.r * 0.72, y: Math.sin(creux) * e.r * 0.72 }];
      }),
  );
  return [
    tronc(pied, graine, H * 0.2, PALETTE.boisFonce),
    {
      couche: 'exterieurHaut',
      dessiner(ctx, env) {
        const L = versLumiere(ctx);
        const t = teintesDuMoment(teintes, env, graine, PERSISTANT);
        const etat = etatDe(env);
        const neige = etat ? etatPropre(etat, graine).neige : 0;
        const encre = assombrir(t.creux, 0.6);
        const fin = env.pxParM > 25;
        ctx.save();
        ctx.lineJoin = 'round';
        cernerLames(ctx, etages[0]!.branches.map((b) => b.f), encre, TRAIT.fort * 0.85);
        etages.forEach((e, k) => {
          if (k) {
            // Ombre franche de l'étage sur celui du dessous.
            ctx.save();
            ctx.translate(-L.x * R * 0.075, -L.y * R * 0.075);
            ctx.beginPath();
            for (const b of e.branches) ajouter(ctx, contourLame(b.f));
            ctx.fillStyle = alpha(ton(t, 0), 0.6);
            ctx.fill();
            ctx.restore();
          }
          for (const b of e.branches) {
            const c = 0.36 + 0.3 * face(b.f.angle, L) + 0.2 * e.q + b.v;
            peindreLame(ctx, b.f, ton(t, c + 0.16), ton(t, c - 0.14), alpha(encre, 0.75), fin ? TRAIT.detail : 0, L, fin ? alpha(ton(t, c + 0.42), 0.8) : undefined);
            if (neige > 0.002) {
              // Chaque branche se charge à son heure ; le bout des aiguilles reste vert.
              const s = pousse(neige, hacher(b.f.angle, graine, k), 0.6);
              if (s <= 0.03) continue;
              ctx.save();
              ctx.translate(L.x * R * 0.012, L.y * R * 0.012);
              const charge = chargerLame(b.f, 0.25 + 0.67 * s, 0.3 + 0.52 * s);
              peindreLame(ctx, charge, blanc(0.42 + c * 0.75, env.nuit), blanc(0.08 + c * 0.7, env.nuit), '', 0, L);
              ctx.restore();
            }
          }
        });
        // Flèche au centre.
        const fleche = etages[etages.length - 1]!.r;
        ctx.beginPath();
        ctx.arc(0, 0, fleche * 0.24, 0, 7);
        ctx.fillStyle = neige > 0.002 ? melanger(ton(t, 0.7), blanc(1, env.nuit), neige) : ton(t, 0.7);
        ctx.fill();
        ctx.strokeStyle = encre;
        ctx.lineWidth = TRAIT.fin;
        ctx.stroke();
        ctx.restore();
      },
      dessinerOmbre(ctx, env) {
        silhouettes.forEach((s, k) => ombreCone(ctx, s, H * (0.12 + 0.75 * etages[k]!.q), H * Math.min(1, 0.5 + 0.75 * etages[k]!.q), env));
      },
    },
  ];
};

/** Lame raccourcie et amincie : la neige posée sur une branche de sapin. */
function chargerLame(f: Lame, long: number, large: number): Lame {
  const o = f.axe[0]!;
  const cote = (pts: readonly Vec[]): Vec[] => pts.map((p, i) => {
    const [mx, my] = [(f.gauche[i]!.x + f.droite[i]!.x) / 2, (f.gauche[i]!.y + f.droite[i]!.y) / 2];
    const [x, y] = [mx + (p.x - mx) * large, my + (p.y - my) * large];
    return { x: o.x + (x - o.x) * long, y: o.y + (y - o.y) * long };
  });
  return { axe: f.axe.map((p) => ({ x: o.x + (p.x - o.x) * long, y: o.y + (p.y - o.y) * long })), gauche: cote(f.gauche), droite: cote(f.droite), angle: f.angle };
}

// ---------------------------------------------------------------- Saule

/** Le saule jaunit tard et garde l'hiver ses longs rameaux nus, couleur de paille. */
const CYCLE_SAULE: Cycle = { ...CADUC_DORE, densite: [1, 1, 0.8, 0] };

const SAULES: readonly { teintes: TeintesFeuillage; tetes: readonly (readonly [x: number, y: number, r: number])[] }[] = [
  { teintes: { creux: '#37551f', base: '#8fa93a', clair: '#e3e27c' }, tetes: [[0, 0, 1]] },
  { teintes: { creux: '#2f5426', base: '#7ea141', clair: '#d3dd80' }, tetes: [[0.33, 0.22, 0.68], [-0.32, 0.28, 0.66], [-0.04, -0.32, 0.7]] },
];

interface Rameau {
  f: Lame;
  /** Rang : 0 = bas du rideau, 1 = sommet. */
  h: number;
  v: number;
}

/** Ce qu'il reste d'un rameau quand la part `part` des feuilles tient encore. */
function brinDe(m: Rameau, part: number): Lame[] {
  if (part >= 1) return [m.f];
  const k = pousse(part, hacher(m.f.angle, m.v, 824));
  return k > 0.06 ? [reduireLame(m.f, k)] : [];
}

/**
 * Chevelure de rameaux souples : des mèches de quelques brins qui retombent de part et d'autre d'une crête.
 * Le rang du bas dépasse, celui du dessus le recouvre.
 */
function chevelure(alea: Alea, cx: number, cy: number, R: number): Rameau[] {
  const crete = alea.entre(0, 6.283);
  return [
    { meches: 17, brins: 5, de: 0.4, a: 1, h: 0 },
    { meches: 14, brins: 5, de: 0.2, a: 0.78, h: 0.45 },
    { meches: 9, brins: 5, de: 0.02, a: 0.52, h: 0.9 },
  ].flatMap(({ meches, brins, de, a: jusque, h }) => {
    const depart = alea.entre(0, 6.283);
    return Array.from({ length: meches }, (_, i) => {
      const a = depart + ((i + alea.entre(-0.3, 0.3)) / meches) * 6.283;
      const v = alea.entre(-0.12, 0.12);
      const long = R * jusque * alea.entre(0.86, 1);
      const pli = alea.entre(-0.75, 0.75);
      const ouverture = 6.283 / meches / brins;
      return Array.from({ length: brins }, (_, k): Rameau => {
        const c = k - (brins - 1) / 2;
        const b = a + c * ouverture * 1.15;
        // Les racines s'étalent le long de la crête : la couronne n'est pas une étoile.
        const u = Math.cos(b - crete) * R * 0.16 * (h + 0.35);
        const x = cx + Math.cos(b) * R * de + Math.cos(crete) * u;
        const y = cy + Math.sin(b) * R * de + Math.sin(crete) * u;
        const l = (long - R * de) * (1 - 0.055 * c * c) * alea.entre(0.9, 1);
        const large = ((6.283 * R * jusque) / meches / brins) * 1.35;
        return { f: lame(axeCourbe(x, y, b - pli * 0.45, l, pli, 6), large, (t) => (0.45 + 0.75 * t) * (1 - t ** 4)), h, v: v + alea.entre(-0.05, 0.05) };
      });
    }).flat();
  });
}

export const saule: DessinPose = ({ fiche, graine, modele, teinte }): ObjetScene[] => {
  const alea = creerAlea(graine + modele * 43);
  const def = SAULES[modele]!;
  const R = fiche.rayon * alea.entre(0.95, 1.05);
  const pied = fiche.rayonPied ?? R * 0.13;
  const tour = alea.entre(0, 6.283);
  const teintes = varierTeintes(teinte ? teintesDepuis(teinte) : def.teintes, graine, 0.07);
  const tetes = def.tetes.map(([x, y, r]) => {
    const c = { x: (x * Math.cos(tour) - y * Math.sin(tour)) * R, y: (x * Math.sin(tour) + y * Math.cos(tour)) * R };
    return { ...c, r: r * R, meches: chevelure(alea, c.x, c.y, r * R), coeur: ovale(c.x, c.y, r * R * 0.74, r * R * 0.74, graine, 0.05) };
  });
  // L'hiver : trois ou quatre maîtresses branches, et chaque mèche réduite à son rameau souple.
  let nue: Ramure | null = null;
  const charpente = (): Ramure => {
    if (nue) return nue;
    const base = creerRamure([], tetes.length > 1 ? tetes : [0.4, 2.5, 4.6].map((a) => ({ x: Math.cos(a + tour) * R * 0.36, y: Math.sin(a + tour) * R * 0.36 })), R, graine, { couleur: '#8a7048' });
    const brindilles = new Path2D();
    for (const c of tetes) for (const [i, m] of c.meches.entries()) if (i % 2 === 0) m.f.axe.forEach((p, k) => (k ? brindilles.lineTo(p.x, p.y) : brindilles.moveTo(p.x, p.y)));
    return (nue = { ...base, brindilles });
  };
  // Contour simplifié pour l'ombre : les bouts des rameaux, un creux entre deux.
  const ombres = tetes.map((c) => {
    const bouts = c.meches.filter((m, i) => m.h === 0 && i % 5 === 2).map((m) => m.f.axe[m.f.axe.length - 1]!);
    bouts.sort((p, q) => Math.atan2(p.y - c.y, p.x - c.x) - Math.atan2(q.y - c.y, q.x - c.x));
    return bouts.flatMap((p, i) => {
      const q = bouts[(i + 1) % bouts.length]!;
      return [p, { x: c.x + ((p.x + q.x) / 2 - c.x) * 0.9, y: c.y + ((p.y + q.y) / 2 - c.y) * 0.9 }];
    });
  });
  return [
    tronc(pied, graine, fiche.hauteur * 0.5, undefined, feuillesMortes(R, graine, CYCLE_SAULE, teintes)),
    {
      couche: 'exterieurHaut',
      dessiner(ctx, env) {
        const L = versLumiere(ctx);
        const general = etatDe(env);
        const etat = general && etatPropre(general, graine);
        const part = etat ? fondre(etat, CYCLE_SAULE.densite) : 1;
        const neige = etat?.neige ?? 0;
        if (etat) peindreRamure(ctx, env, charpente(), presenceRamure(part), neige, graine);
        if (part <= 0.01) return;
        const t = teintesDuMoment(teintes, env, graine, CYCLE_SAULE);
        const encre = assombrir(t.creux, 0.6);
        const fin = env.pxParM > 25;
        ctx.save();
        ctx.lineJoin = 'round';
        cernerLames(ctx, tetes.flatMap((c) => c.meches.filter((m) => m.h === 0).flatMap((m) => brinDe(m, part))), encre, TRAIT.fort * 0.8 * (0.4 + 0.6 * part));
        for (const c of tetes) {
          ctx.beginPath();
          const plein = part < 1 ? pousse(Math.max(0, (part - 0.4) / 0.6), 0.3, 0.7) : 1;
          ajouter(ctx, plein < 1 ? c.coeur.map((p) => ({ x: c.x + (p.x - c.x) * plein, y: c.y + (p.y - c.y) * plein })) : c.coeur);
          ctx.fillStyle = ton(t, 0.12);
          ctx.fill();
          for (const h of [0, 0.45, 0.9]) {
            const rang = c.meches.filter((m) => m.h === h);
            ctx.save();
            ctx.translate(-L.x * c.r * 0.05, -L.y * c.r * 0.05);
            ctx.beginPath();
            for (const m of rang) for (const f of brinDe(m, part)) ajouter(ctx, contourLame(f));
            ctx.fillStyle = alpha(ton(t, 0), 0.5);
            ctx.fill();
            ctx.restore();
            for (const m of rang) {
              const bout = m.f.axe[5]!;
              // La rondeur de l'arbre entier compte autant que celle de la tête.
              const k = 0.38 + 0.16 * face(m.f.angle, L) + 0.24 * ((bout.x * L.x + bout.y * L.y) / R) + 0.2 * h + m.v;
              for (const f of brinDe(m, part)) {
                peindreLame(ctx, f, ton(t, k + 0.13), ton(t, k - 0.13), alpha(encre, 0.6), fin ? TRAIT.detail * 0.8 : 0, L);
                const s = neige > 0.002 ? pousse(neige, (m.v + 0.17) / 0.34, 0.6) : 0;
                if (s > 0.03) peindreLame(ctx, chargerLame(f, 0.4 + 0.5 * s, 0.6 * s), blanc(0.45 + k * 0.6, env.nuit), blanc(0.15 + k * 0.6, env.nuit), '', 0, L);
              }
            }
          }
        }
        ctx.restore();
      },
      dessinerOmbre(ctx, env) {
        const general = etatDe(env);
        const part = general ? fondre(etatPropre(general, graine), CYCLE_SAULE.densite) : 1;
        if (part < 0.86) ombreRamure(ctx, charpente(), fiche.hauteur * 0.3, fiche.hauteur * 0.45, env);
        if (part < 0.02) return;
        const plein = part < 1 ? Math.sqrt(part) : 1;
        // Le rideau descend presque jusqu'au sol : ombre large, d'un seul tenant.
        const [bas, haut] = [fiche.hauteur * 0.1, fiche.hauteur * 0.62];
        for (const s of ombres) {
          for (let i = 0; i <= 5; i++) {
            const h = bas + ((haut - bas) * i) / 5;
            const e = (1 - 0.3 * (i / 5) ** 2) * plein;
            ctx.beginPath();
            ajouter(ctx, s.map((p) => ({ x: p.x * e + env.ombre.dx * h, y: p.y * e + env.ombre.dy * h })));
            ctx.fill();
          }
        }
      },
    },
  ];
};
