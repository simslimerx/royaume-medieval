import { type PlanMaison, contoursExterieurs, noeudsMur, placerOuvertures, segmentsMur } from '../../modele/plan';
import { hacher } from '../alea';
import type { Env, Lumiere, ObjetScene, Vec } from '../contrat';
import { ajouter } from '../encre';
import { aire, boite, decaler } from '../formes';
import { clarte, lumiereAmbiance } from '../lumieres';
import { varierDe } from '../palette';
import { ombreContact, ombreVolume, placer } from '../volume';
import { bordsDe, calculerToit, decalerCotes, retirer } from './geometrie-toit';
import { dessinerMur, dessinerPoteau, emprisesMur, epaisseurDe, materiauMur, poteaux, tracerMurs } from './murs';
import { dessinerFenetre, dessinerLueurFenetre, dessinerPerron, dessinerPorte, devant, lueurs } from './ouvertures';
import { empriseSaillie, lueurDe, modeleFenetre, toitSaillie } from './ouvertures-styles';
import { murDeNuit } from './murs-riches';
import { dessinerSol } from './sols';
import { toitBrillant, toitDeNuit } from './toits-riches';
import { dessinerCheminee, dessinerFumee, dessinerToit, materiauToit, ombreToit } from './toit';

export interface OptionsMaison {
  /** 1 = toit en place (par défaut), 0 = toit retiré, entre les deux = fondu. */
  opaciteToit?: number;
  /** Identifiants des pièces où quelqu'un veille : leurs feux, bougies et lanternes sont allumés ; ailleurs ils sont éteints. */
  piecesEclairees?: string[];
  /**
   * Meubles posés, par identifiant de pièce, dans le repère de la maison. `creerMaison` les place elle-même
   * (ne pas les repasser à `meublerMaison`) et tire d'eux la clarté des pièces : sans source de lumière, une pièce reste sombre.
   */
  meubles?: Readonly<Record<string, readonly ObjetScene[]>>;
  /** Cheminées visibles sur le toit, dans le repère de la maison. Elles fument si `fume`. */
  cheminees?: { x: number; y: number; fume?: boolean }[];
  /** Croupe sur tous les côtés (par défaut), ou pignons au bout des pièces rectangulaires. */
  formeToit?: 'croupe' | 'pignons';
}

/** Hauteur d'ombre des murs DANS les pièces : courte, pour garder l'intérieur lisible. */
const OMBRE_INTERIEURE = 0.55;

/** Tous les objets d'une maison (couches plancher, mur, toit), placés dans le monde. */
export function creerMaison(plan: PlanMaison, options: OptionsMaison = {}): ObjetScene[] {
  const opacite = Math.max(0, Math.min(1, options.opaciteToit ?? 1));
  const cache = opacite > 0.997;
  const segments = segmentsMur(plan);
  const noeuds = noeudsMur(segments);
  const ouvertures = placerOuvertures(plan, segments);
  const murs = tracerMurs(segments, noeuds, ouvertures);
  const eclairees = new Set(options.piecesEclairees ?? []);

  /** Contour d'une pièce, chaque arête reculée (k = -1) ou avancée (k = 1) d'une demi-épaisseur de mur. */
  const auMur = (id: string, k: number, kCloison = k): Vec[] => {
    const piece = plan.pieces.find((p) => p.id === id)!;
    const d = piece.contour.map((a, i) => {
      const b = piece.contour[(i + 1) % piece.contour.length]!;
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const n = { x: b.y - a.y, y: a.x - b.x };
      const l = Math.hypot(n.x, n.y);
      const surArete = segments.filter((s) => (s.piece === id || s.autre === id) && [s.a, s.b].every((p) => Math.abs((p.x - m.x) * n.x + (p.y - m.y) * n.y) / l < 0.08));
      if (!surArete.length) return 0;
      const dehors = surArete.some((s) => s.type === 'exterieur');
      return (Math.max(...surArete.map(epaisseurDe)) / 2) * (dehors ? k : kCloison);
    });
    return decalerCotes(piece.contour, d);
  };
  const interieurs = plan.pieces.map((p) => auMur(p.id, -1));
  /** Clarté d'une pièce : la somme de ses sources, si quelqu'un y veille. */
  const clair = (id: string | undefined, env: Env): number => {
    const i = plan.pieces.findIndex((p) => p.id === id);
    if (i < 0 || !eclairees.has(id!)) return 0;
    const sources = (options.meubles?.[id!] ?? []).flatMap((o) => o.lumieres?.(env) ?? []);
    return sources.length ? clarte(sources, Math.abs(aire(interieurs[i]!))) : 0;
  };
  const e0 = materiauMur(plan.pieces[0]!.mur);
  // decaler() agrandit : pour une cour intérieure, c'est l'inverse qu'on veut.
  const dehors = contoursExterieurs(segments).map((c) => decaler(c, (Math.sign(aire(c)) * e0.epaisseur) / 2));
  const mat = materiauToit(plan.toit);
  const toit = calculerToit(plan.pieces, segments, mat.debord, options.formeToit);
  const g = plan.graine;
  const usurer = (c: string, k: number): string => varierDe(c, hacher(g, k), hacher(g, k, 1), 0.08);
  for (const m of murs) m.materiau = { ...m.materiau, teinte: usurer(m.materiau.teinte, 1), teinteCloison: usurer(m.materiau.teinteCloison, 2) };

  const plancher: ObjetScene = {
    couche: 'plancher',
    dessiner(ctx, env) {
      for (const c of dehors) ombreContact(ctx, c, 0.4, 0.42);
      ouvertures.forEach((o, i) => {
        if (o.ouverture.type === 'porte' && o.segment.type === 'exterieur') dessinerPerron(ctx, murs[segments.indexOf(o.segment)]!, o, g + i * 3);
      });
      if (!cache) plan.pieces.forEach((p, i) => dessinerSol(ctx, p, interieurs[i]!, g + i * 11, env));
    },
  };

  const mur: ObjetScene = {
    couche: 'mur',
    dessiner(ctx, env) {
      if (!cache) {
        // Les filets d'or des murs de marbre gardent un éclat la nuit.
        const peints = murs.map((m) => (m.materiau.filet ? { ...m, materiau: murDeNuit(m.materiau, env) } : m));
        const ordre = peints.map((m, i) => ({ m, i })).sort((a, b) => Number(a.m.segment.type === 'exterieur') - Number(b.m.segment.type === 'exterieur'));
        for (const { m, i } of ordre) dessinerMur(ctx, m, g + i * 5);
        ouvertures.forEach((o, i) => {
          const m = peints[segments.indexOf(o.segment)]!;
          if (o.ouverture.type === 'porte') dessinerPorte(ctx, env, m, o, g + i * 17);
          else dessinerFenetre(ctx, env, m, o, Math.max(clair(o.segment.piece, env), clair(o.segment.autre, env)), g + i * 17);
        });
        poteaux(noeuds, murs).forEach((p, i) => dessinerPoteau(ctx, p.p, p.angle, p.taille, p.teinte, g + i * 13, murDeNuit(p.materiau, env)));
      }
      if (opacite > 0) {
        ctx.save();
        ctx.globalAlpha *= opacite;
        ouvertures.forEach((o, i) => toitSaillie(ctx, murs[segments.indexOf(o.segment)]!, o, g + i * 17));
        ctx.restore();
        for (const o of ouvertures) {
          if (o.segment.type === 'exterieur') dessinerLueurFenetre(ctx, env, murs[segments.indexOf(o.segment)]!, o, mat.debord, clair(o.segment.piece, env));
        }
      }
    },
    dessinerOmbre(ctx, env) {
      // Dehors : la hauteur réelle. Dedans : une ombre courte, sinon on ne verrait plus la pièce.
      const b = boite(dehors.flat());
      ctx.save();
      ctx.beginPath();
      ajouter(ctx, [{ x: b.x0 - 20, y: b.y0 - 20 }, { x: b.x1 + 20, y: b.y0 - 20 }, { x: b.x1 + 20, y: b.y1 + 20 }, { x: b.x0 - 20, y: b.y1 + 20 }]);
      for (const p of interieurs) ajouter(ctx, p);
      ctx.clip('evenodd');
      for (const m of murs) if (m.segment.type === 'exterieur') for (const p of emprisesMur(m, true)) ombreVolume(ctx, p, m.materiau.hauteur, env);
      for (const o of ouvertures) {
        const avancee = empriseSaillie(murs[segments.indexOf(o.segment)]!, o);
        if (avancee) ombreVolume(ctx, avancee, 1.9, env);
      }
      ctx.restore();
      if (cache) return;
      for (const piece of interieurs) {
        ctx.save();
        ctx.beginPath();
        ajouter(ctx, piece);
        ctx.clip();
        for (const m of murs) for (const p of emprisesMur(m, false)) ombreVolume(ctx, p, OMBRE_INTERIEURE, env);
        ctx.restore();
      }
    },
    lumieres(env) {
      const res: Lumiere[] = [];
      // Lueur d'ambiance ; les taches vives viennent des meubles eux-mêmes. Le toit les cache, mais pas ce qui sort par les ouvertures.
      for (const id of eclairees) {
        const force = clair(id, env) * (1 - opacite);
        if (!cache && force > 0) res.push(lumiereAmbiance(auMur(id, 1, 0), force));
      }
      for (const o of ouvertures) {
        const m = murs[segments.indexOf(o.segment)]!;
        const porte = o.ouverture.type === 'porte';
        const versDehors = Math.atan2(o.segment.normale.y, o.segment.normale.x);
        if (o.segment.type === 'exterieur') {
          const lueur = lueurDe(o);
          const force = Math.min(1, 1.5 * clair(o.segment.piece, env)) * lueur.part;
          if (force <= 0) continue;
          const avancee = empriseSaillie(m, o);
          const face = m.epaisseur / 2 + (avancee ? (modeleFenetre(o)?.saillie ?? 0) : 0);
          const p = devant(m, o, face + Math.max(0, mat.debord - face) * opacite);
          // La banquette d'une avancée est dans la clarté de la pièce.
          if (avancee && !cache) res.push(lumiereAmbiance(avancee, clair(o.segment.piece, env) * (1 - opacite)));
          for (const l of lueurs(p, versDehors, o.largeur * 1.05, porte ? 2.7 : 2.1, force, lueur.teintes)) {
            // Toit en place : la lueur reste au sol, elle ne monte pas sur le toit d'une aile voisine.
            const sol = opacite < 0.5 ? [l.decoupe!] : toit.emprises.reduce<Vec[][]>((morceaux, e) => morceaux.flatMap((c) => retirer(c, bordsDe(e))), [l.decoupe!]);
            for (const decoupe of sol) res.push({ ...l, decoupe });
          }
        } else if (porte && !cache) {
          // Porte intérieure : la lumière glisse vers la pièce la plus sombre.
          const ecart = clair(o.segment.piece, env) - clair(o.segment.autre, env);
          if (Math.abs(ecart) < 0.05) continue;
          const sens = Math.sign(ecart);
          const p = devant(m, o, (sens * m.epaisseur) / 2);
          res.push(...lueurs(p, versDehors + (sens > 0 ? 0 : Math.PI), o.largeur, 1.8, Math.min(1, 1.5 * Math.abs(ecart)) * 0.7 * (1 - opacite)));
        }
      }
      return res;
    },
  };

  const objets = [plancher, mur];
  if (opacite > 0) {
    objets.push({
      couche: 'toit',
      brille: toitBrillant(mat),
      opacite,
      dessiner(ctx, env) {
        dessinerToit(ctx, toit, toitDeNuit(mat, env), g);
        for (const [i, c] of (options.cheminees ?? []).entries()) {
          dessinerCheminee(ctx, env, c, 0, g + i);
          if (c.fume) dessinerFumee(ctx, env, c, g + i);
        }
      },
      dessinerOmbre: (ctx, env) => ombreToit(ctx, toit, e0.hauteur * 0.9, env),
    });
  }
  return [
    ...objets.map((o) => placer(o, plan.x, plan.y, plan.angle)),
    ...Object.entries(options.meubles ?? {}).flatMap(([id, poses]) => meublerMaison(plan, id, poses, opacite, eclairees.has(id))),
  ];
}

/**
 * Pose dans la maison des objets donnés dans SON repère (meubles, tapis). Leurs lumières restent
 * enfermées dans `pieceId`, et disparaissent sous un toit opaque. `allume` : quelqu'un veille dans la pièce.
 * Préférer l'option `meubles` de `creerMaison`, qui règle aussi la clarté de la pièce.
 */
export function meublerMaison(plan: PlanMaison, pieceId: string, objets: readonly ObjetScene[], opaciteToit = 0, allume = true): ObjetScene[] {
  const piece = plan.pieces.find((p) => p.id === pieceId);
  if (!piece || opaciteToit > 0.997) return [];
  return objets.map((o) => {
    const enferme = Object.create(o) as ObjetScene;
    if (!allume) {
      enferme.lumieres = undefined;
      enferme.dessiner = (ctx, env) => o.dessiner(ctx, { ...env, eteint: true });
    } else if (o.lumieres) enferme.lumieres = (env) => o.lumieres!(env).map((l) => ({ ...l, intensite: l.intensite * (1 - opaciteToit), decoupe: l.decoupe ?? piece.contour }));
    return placer(enferme, plan.x, plan.y, plan.angle);
  });
}
