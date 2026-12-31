import { creerAlea, hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { TRAIT, polygoneEncre } from '../encre';
import { ovale, rectangle } from '../formes';
import { PALETTE, alpha, assombrir, eclaircir, varier } from '../palette';
import { biseau, ombreContact, ombreVolume, versLumiere } from '../volume';
import { fruit } from './arbres-fruitiers';
import { feuilleLobee, gerbeLavande, paquerette, peindreFeuilleLobee, pensee } from './corolles';
import { CADUC, type Cycle, type Feuillage, HERBACE, type Touffe, creerTouffe, ombreFeuillage, peindreFeuillage, ton, varierTeintes } from './feuillage';
import { repartir, troncons } from './parcours';
import { type Lame, PROFIL_TIGE, axeCourbe, face, lame, peindreLame, teintesDuMoment } from './pinceaux';
import type { DessinTrace } from './registre';
import { FLORAISON, auMoment, etatDe, etatPropre, faner, fondre, pousse } from './saisons';
import { semer } from './vegetation';

/** Tracés plantés : ruban de fleurs basses, rang de vigne. */

// ---------------------------------------------------------------- Bordure de fleurs

const PETALES = [
  ['#fffaec', '#fdf1e2', '#f8dbe3'],
  ['#7c56b8', '#f0b52e', '#d9486a', '#f7ead0', '#4f68c4'],
  ['#7f69c9', '#9079d6', '#6d62bd'],
] as const;

export const bordureFleurs: DessinTrace = ({ fiche, trace, graine, modele, ferme }): ObjetScene[] => {
  const alea = creerAlea(graine + modele * 89);
  const W = fiche.largeur;
  const dent = W * 0.1;
  const lavande = modele === 2;
  const couleurs = PETALES[modele]!;
  const touffes: Touffe[] = [];
  const fleurs: (Vec & { r: number; a: number; c: string })[] = [];
  for (const t of troncons(trace, ferme)) {
    const n = Math.max(1, Math.round(t.longueur / (W * 0.42)));
    for (let i = 0; i <= n; i++) {
      for (const c of [-1, 1]) {
        const s = Math.max(0, Math.min(t.longueur, ((i + c * 0.25) / n) * t.longueur));
        const p = t.point(s, c * W * alea.entre(0.18, 0.27));
        const a = t.angle(s) + (Math.PI / 2) * c;
        touffes.push(creerTouffe(p.x, p.y, W * alea.entre(0.25, 0.32), alea.suivant() * 0.4, Math.cos(a) * 0.6, Math.sin(a) * 0.6, dent, alea.entre(1, 9999)));
      }
    }
    const ecart = W * (lavande ? 0.36 : 0.31);
    const nb = Math.round((t.longueur * W * 0.9) / (ecart * ecart));
    for (const p of semer(alea, nb, ecart, () => t.point(alea.entre(0, t.longueur), alea.entre(-0.36, 0.36) * W))) {
      // Les couleurs viennent par petites taches, pas au hasard fleur par fleur.
      const tache = Math.floor(hacher(Math.floor(p.x / (W * 1.3)), Math.floor(p.y / (W * 1.3)), graine) * couleurs.length);
      fleurs.push({ ...p, r: W * (lavande ? 0.24 : 0.18) * alea.entre(0.85, 1.12), a: alea.entre(0, 6.283), c: varier(alea.chance(0.75) ? couleurs[tache]! : alea.choix(couleurs), alea, 0.06) });
    }
  }
  const f: Feuillage = { graine, rayon: W, dent, fond: [], masses: [{ touffes: touffes.sort((a, b) => a.h - b.h) }], branches: [], festons: [], cycle: { ...HERBACE, densite: [0.9, 1, 0.85, 0.6] } };
  const teintes = varierTeintes(lavande ? { creux: '#33513f', base: '#6f9670', clair: '#bcd0a4' } : { creux: '#1d4a26', base: '#458a34', clair: '#a6d058' }, graine, 0.08);
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx, env) {
        const L = versLumiere(ctx);
        const general = etatDe(env);
        const etat = general && etatPropre(general, graine);
        peindreFeuillage(ctx, env, f, teintes, { ep: TRAIT.moyen });
        ctx.save();
        ctx.lineJoin = ctx.lineCap = 'round';
        for (const q of fleurs) {
          const p = auMoment(q, etat, FLORAISON, (q.a * 7) % 1, (u, t) => ({ c: faner(u.c, t) }));
          if (!p) continue;
          if (modele === 0) paquerette(ctx, p.x, p.y, p.r, p.c, p.a, L);
          else if (modele === 1) pensee(ctx, p.x, p.y, p.r, p.c, p.a, L, '#f6dc6a');
          else gerbeLavande(ctx, p.x, p.y, p.r, p.c, p.a, L, 20);
        }
        ctx.restore();
      },
      dessinerOmbre: (ctx, env) => ombreFeuillage(ctx, f, 0, fiche.hauteur, env, 0),
    },
  ];
};

// ---------------------------------------------------------------- Rang de vigne

const VIGNES = [
  { teintes: { creux: '#2a4a20', base: '#5c9436', clair: '#c4dc68' }, raisin: '#5b3a7a' },
  { teintes: { creux: '#44501f', base: '#8ba03a', clair: '#e3e07a' }, raisin: '#cfc95e' },
] as const;

/** La vigne rougit et dore, puis ne garde que ses ceps noueux. */
const CYCLE_VIGNE: Cycle = { ...CADUC, densite: [0.7, 1, 0.8, 0] };

/** Grains d'une grappe : rangée large contre la feuille, puis de moins en moins. */
const GRAPPE = [[0, -1.5], [0, 0], [0, 1.5], [1.4, -0.8], [1.4, 0.8], [2.8, 0]] as const;

export const rangVigne: DessinTrace = ({ fiche, trace, graine, modele, ferme, vendange }): ObjetScene[] => {
  const alea = creerAlea(graine + modele * 97);
  const W = fiche.largeur;
  const H = fiche.hauteur;
  const def = VIGNES[modele]!;
  const teintes = varierTeintes(def.teintes, graine, 0.07);
  const lignes = troncons(trace, ferme);
  const poteaux = repartir(lignes, fiche.ecartPoteaux ?? W * 2.4, ferme).map((p) => ({
    x: p.x,
    y: p.y,
    p: modele === 0 ? ovale(p.x, p.y, W * 0.12, W * 0.12, graine + p.x, 0.07) : rectangle(p.x, p.y, W * 0.21, W * 0.21, p.angle + 0.1),
    c: varier(PALETTE.boisClair, alea, 0.12),
    g: alea.entre(1, 999),
  }));
  const fils: Vec[][] = [];
  const ceps: Lame[] = [];
  const feuilles: { pts: Vec[]; a: number; h: number; v: number }[] = [];
  const grappes: { grains: Vec[]; c: string }[] = [];
  for (const t of lignes) {
    const n = Math.max(2, Math.ceil(t.longueur / 0.4));
    for (const d of [-0.16, 0.16]) fils.push(Array.from({ length: n + 1 }, (_, i) => t.point((i / n) * t.longueur, d * W)));
    for (let s = W * 0.7; s < t.longueur - W * 0.3; s += W * 1.25) {
      const p = t.point(s);
      const a = t.angle(s);
      for (const sens of [0, Math.PI]) ceps.push(lame(axeCourbe(p.x, p.y, a + sens + alea.entre(-0.3, 0.3), W * 0.62, alea.entre(-0.9, 0.9), 6), W * 0.13, (u) => PROFIL_TIGE(u) * (1 + 0.2 * Math.sin(u * 15))));
    }
    for (let s = W * 0.12; s < t.longueur - W * 0.1; s += W * 0.075) {
      const d = alea.entre(-0.27, 0.27) * W;
      const p = t.point(Math.max(0, s + alea.entre(-0.05, 0.05) * W), d);
      // On laisse voir les piquets, et un peu le cep entre deux pieds.
      if (poteaux.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < W * 0.24) || (Math.abs(d) < W * 0.12 && alea.chance(0.45))) continue;
      const a = t.angle(s) + (d >= 0 ? 1 : -1) * (Math.PI / 2) + alea.entre(-0.9, 0.9);
      feuilles.push({ pts: feuilleLobee(p.x, p.y, W * alea.entre(0.15, 0.215), a, 0.36), a, h: 1 - Math.abs(d) / (W * 0.5), v: alea.entre(-0.12, 0.12) });
    }
    for (let s = W * 0.5; s < t.longueur - W * 0.3; s += W * alea.entre(0.5, 0.8)) {
      const c = alea.chance(0.5) ? 1 : -1;
      const p = t.point(s, c * W * alea.entre(0.27, 0.33));
      const a = t.angle(s) + (c * Math.PI) / 2;
      const r = W * 0.042;
      grappes.push({ grains: GRAPPE.map(([u, v]) => ({ x: p.x + (Math.cos(a) * u - Math.sin(a) * v) * r, y: p.y + (Math.sin(a) * u + Math.cos(a) * v) * r })), c: varier(def.raisin, alea, 0.12) });
    }
  }
  feuilles.sort((a, b) => a.h - b.h);
  const silhouettes = feuilles.filter((_, i) => i % 2 === 0).map((q) => [2, 7, 12, 17, 22, 25].map((i) => q.pts[i]!));
  return [
    {
      couche: 'exterieurBas',
      dessiner(ctx, env) {
        const L = versLumiere(ctx);
        const general = etatDe(env);
        const etat = general && etatPropre(general, graine);
        const part = etat ? fondre(etat, CYCLE_VIGNE.densite) : 1;
        const raisins = vendange ? 0 : etat ? fondre(etat, [0, 1, 1, 0]) : 1;
        const t = teintesDuMoment(teintes, env, graine, CYCLE_VIGNE);
        const encre = assombrir(t.creux, 0.6);
        ctx.save();
        ctx.lineJoin = ctx.lineCap = 'round';
        for (const f of fils) ombreContact(ctx, f, W * 0.3, 0.16);
        for (const [ep, c] of [[TRAIT.fin * 1.6, PALETTE.encre], [TRAIT.detail, eclaircir(PALETTE.fer, 0.5)]] as const) {
          ctx.beginPath();
          for (const f of fils) f.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
          ctx.strokeStyle = c;
          ctx.lineWidth = ep;
          ctx.stroke();
        }
        for (const c of ceps) peindreLame(ctx, c, '#94704c', '#5d402c', PALETTE.encre, TRAIT.fin * 0.8, L);
        const moitie = Math.floor(feuilles.length * 0.45);
        feuilles.forEach((q, i) => {
          if (i === moitie) {
            for (const [k, g] of grappes.entries()) {
              const s = etat || vendange ? pousse(raisins, hacher(k, graine, 827)) : 1;
              if (s > 0.1) for (const p of g.grains) fruit(ctx, p.x, p.y, W * 0.045 * s, g.c, L);
            }
          }
          const k = 0.36 + 0.16 * face(q.a, L) + 0.22 * q.h + q.v;
          const s = etat ? pousse(part, hacher(i, graine, 828)) : 1;
          if (s < 0.08) return;
          const { x: ox, y: oy } = q.pts[q.pts.length - 1]!; // le pétiole
          peindreFeuilleLobee(ctx, s < 1 ? q.pts.map((p) => ({ x: ox + (p.x - ox) * s, y: oy + (p.y - oy) * s })) : q.pts, q.a, ton(t, k + 0.15), ton(t, k - 0.12), encre, L, alpha(ton(t, k + 0.45), 0.8));
        });
        for (const q of poteaux) {
          ombreContact(ctx, q.p, 0.06, 0.5);
          polygoneEncre(ctx, q.p, q.c, { ep: TRAIT.moyen, graine: q.g });
          biseau(ctx, q.p, W * 0.05, 0.9);
        }
        ctx.restore();
      },
      dessinerOmbre(ctx, env) {
        const general = etatDe(env);
        const part = general ? fondre(etatPropre(general, graine), CYCLE_VIGNE.densite) : 1;
        for (const [k, s] of silhouettes.entries()) {
          if (part < 1 && pousse(part, hacher(k * 2, graine, 828)) < 0.5) continue;
          for (const h of [0.35, 0.65, 0.95]) {
            ctx.beginPath();
            s.forEach((p, i) => {
              const [x, y] = [p.x + env.ombre.dx * H * h, p.y + env.ombre.dy * H * h];
              if (i) ctx.lineTo(x, y);
              else ctx.moveTo(x, y);
            });
            ctx.fill();
          }
        }
        for (const q of poteaux) ombreVolume(ctx, q.p, H, env);
      },
    },
  ];
};
