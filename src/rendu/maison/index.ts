import { type PlanMaison, contoursExterieurs, noeudsMur, placerOuvertures, segmentsMur } from '../../modele/plan';
import { hacher } from '../alea';
import type { Lumiere, ObjetScene, Vec } from '../contrat';
import { ajouter } from '../encre';
import { aire, boite, decaler } from '../formes';
import { lumierePiece } from '../lumieres';
import { varierDe } from '../palette';
import { ombreContact, ombreVolume, placer } from '../volume';
import { bordsDe, calculerToit, decalerCotes, retirer } from './geometrie-toit';
import { dessinerMur, dessinerPoteau, emprisesMur, epaisseurDe, materiauMur, poteaux, tracerMurs } from './murs';
import { dessinerFenetre, dessinerLueurFenetre, dessinerPerron, dessinerPorte, devant, lueurs } from './ouvertures';
import { dessinerSol } from './sols';
import { dessinerCheminee, dessinerFumee, dessinerToit, materiauToit, ombreToit } from './toit';

export interface OptionsMaison {
  /** 1 = toit en place (par défaut), 0 = toit retiré, entre les deux = fondu. */
  opaciteToit?: number;
  /** Identifiants des pièces où quelqu'un veille. */
  piecesEclairees?: string[];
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
  const eclairee = (id?: string): boolean => id !== undefined && eclairees.has(id);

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
    dessiner(ctx) {
      for (const c of dehors) ombreContact(ctx, c, 0.4, 0.42);
      ouvertures.forEach((o, i) => {
        if (o.ouverture.type === 'porte' && o.segment.type === 'exterieur') dessinerPerron(ctx, murs[segments.indexOf(o.segment)]!, o, g + i * 3);
      });
      if (!cache) plan.pieces.forEach((p, i) => dessinerSol(ctx, p, interieurs[i]!, g + i * 11));
    },
  };

  const mur: ObjetScene = {
    couche: 'mur',
    dessiner(ctx, env) {
      if (!cache) {
        const ordre = murs.map((m, i) => ({ m, i })).sort((a, b) => Number(a.m.segment.type === 'exterieur') - Number(b.m.segment.type === 'exterieur'));
        for (const { m, i } of ordre) dessinerMur(ctx, m, g + i * 5);
        ouvertures.forEach((o, i) => {
          const m = murs[segments.indexOf(o.segment)]!;
          if (o.ouverture.type === 'porte') dessinerPorte(ctx, m, o, g + i * 17);
          else dessinerFenetre(ctx, env, m, o, eclairee(o.segment.piece) || eclairee(o.segment.autre), g + i * 17);
        });
        poteaux(noeuds, murs).forEach((p, i) => dessinerPoteau(ctx, p.p, p.angle, p.taille, p.teinte, g + i * 13));
      }
      if (opacite > 0) {
        for (const o of ouvertures) {
          if (o.segment.type === 'exterieur' && eclairee(o.segment.piece)) dessinerLueurFenetre(ctx, env, murs[segments.indexOf(o.segment)]!, o, mat.debord);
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
    lumieres() {
      const res: Lumiere[] = [];
      for (const id of eclairees) {
        const i = plan.pieces.findIndex((p) => p.id === id);
        if (i < 0) continue;
        // Le toit cache la lumière de la pièce, mais pas celle qui sort par les ouvertures.
        if (!cache) {
          const b = boite(interieurs[i]!);
          const l = lumierePiece(auMur(id, 1, 0), (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, { rayon: Math.max(b.x1 - b.x0, b.y1 - b.y0) * 0.75 });
          res.push({ ...l, intensite: l.intensite * (1 - opacite) });
        }
      }
      for (const o of ouvertures) {
        const m = murs[segments.indexOf(o.segment)]!;
        const porte = o.ouverture.type === 'porte';
        const versDehors = Math.atan2(o.segment.normale.y, o.segment.normale.x);
        if (o.segment.type === 'exterieur') {
          if (!eclairee(o.segment.piece)) continue;
          const p = devant(m, o, m.epaisseur / 2 + (mat.debord - m.epaisseur / 2) * opacite);
          for (const l of lueurs(p, versDehors, o.largeur * 1.05, porte ? 2.7 : 2.1)) {
            // Toit en place : la lueur reste au sol, elle ne monte pas sur le toit d'une aile voisine.
            const sol = opacite < 0.5 ? [l.decoupe!] : toit.emprises.reduce<Vec[][]>((morceaux, e) => morceaux.flatMap((c) => retirer(c, bordsDe(e))), [l.decoupe!]);
            for (const decoupe of sol) res.push({ ...l, decoupe });
          }
        } else if (porte && !cache && eclairee(o.segment.piece) !== eclairee(o.segment.autre)) {
          // Porte intérieure : la lumière glisse dans la pièce sombre.
          const sens = eclairee(o.segment.piece) ? 1 : -1;
          const p = devant(m, o, (sens * m.epaisseur) / 2);
          res.push(...lueurs(p, versDehors + (sens > 0 ? 0 : Math.PI), o.largeur, 1.8, 0.7 * (1 - opacite)));
        }
      }
      return res;
    },
  };

  const objets = [plancher, mur];
  if (opacite > 0) {
    objets.push({
      couche: 'toit',
      opacite,
      dessiner(ctx, env) {
        dessinerToit(ctx, toit, mat, g);
        for (const [i, c] of (options.cheminees ?? []).entries()) {
          dessinerCheminee(ctx, env, c, 0, g + i);
          if (c.fume) dessinerFumee(ctx, env, c, g + i);
        }
      },
      dessinerOmbre: (ctx, env) => ombreToit(ctx, toit, e0.hauteur * 0.9, env),
    });
  }
  return objets.map((o) => placer(o, plan.x, plan.y, plan.angle));
}

/**
 * Pose dans la maison des objets donnés dans SON repère (meubles, tapis). Leurs lumières restent
 * enfermées dans `pieceId`, et s'éteignent sous un toit opaque.
 */
export function meublerMaison(plan: PlanMaison, pieceId: string, objets: readonly ObjetScene[], opaciteToit = 0): ObjetScene[] {
  const piece = plan.pieces.find((p) => p.id === pieceId);
  if (!piece || opaciteToit > 0.997) return [];
  return objets.map((o) => {
    const enferme = Object.create(o) as ObjetScene;
    if (o.lumieres) enferme.lumieres = (env) => o.lumieres!(env).map((l) => ({ ...l, intensite: l.intensite * (1 - opaciteToit), decoupe: l.decoupe ?? piece.contour }));
    return placer(enferme, plan.x, plan.y, plan.angle);
  });
}
