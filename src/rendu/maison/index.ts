import { type OuverturePlacee, type PlanMaison, SANS_SOL, type SegmentMur, contoursExterieurs, estEnMurs, noeudsMur, placerOuvertures, segmentsMur } from '../../modele/plan';
import { espaceDe, estHalle, facade } from '../../modele/halles';
import { solsDedans } from '../../modele/sols-dedans';
import { contourSalle, dansPolygone } from '../../modele/segments-graphe';
import { hacher } from '../alea';
import type { Env, Lumiere, ObjetScene, Vec } from '../contrat';
import { ajouter } from '../encre';
import { aire, boite, decaler, tourner } from '../formes';
import { solDeHalle } from '../exterieur/dallages';
import { clarte, lumiereAmbiance } from '../lumieres';
import { PALETTE, alpha, varierDe } from '../palette';
import { ombreContact, ombreVolume, placer } from '../volume';
import { vacillement } from '../pipeline';
import { type MursBatis, ouvrirChantier } from './au-metre';
import { bordsDe, calculerToit, decalerCotes, retirer } from './geometrie-toit';
import { type Ennui, peindreEclats, peindreFumee, peindreManteau, peindreSouris } from './ennuis';
import { type PanUse, lierres, vieillirLeTour, vieillirMurs, vieillirSol } from './decrepit';
import { type MurTrace, type Poteau, dessinerMur, dessinerPoteau, dessinerSabliere, emprisePoteau, emprisesMur, epaisseurDe, hauteurDe, materiauMur, poteaux, tracerMurs } from './murs';
import { sansSeuil } from './en-hauteur';
import { dessinerFenetre, dessinerLueurFenetre, dessinerPerron, dessinerPorte, dessinerVantaux, devant, lueurs } from './ouvertures';
import { empriseSaillie, lueurDe, modeleFenetre, modelePorte, toitSaillie } from './ouvertures-styles';
import { murDeNuit } from './murs-riches';
import { dessinerRevetement, dessinerSol } from './sols';
import { peindreMorceaux } from './sols-peints';
import { reculCoude } from './textures-riches';
import { toitBrillant, toitDeNuit } from './toits-riches';
import { dessinerCheminee, dessinerFumee, dessinerToit, materiauToit, ombreToit } from './toit';
import { type EtatDuToit, type FeuDeToit, feuSurLeToit, joncher, lireUsure } from './toit-use';
import { type EtatOuverture, emprisesBattants, ombreVantaux, passage } from './vantaux';

export type { EtatOuverture } from './vantaux';
export { type OptionsRuine, creerRuine } from './ruine';
export { type EtatDuToit, type FeuDeToit, type PalierToit, PERIODE_FEU, cleDuToit } from './toit-use';
export { type MorceauMur, type MursBatis, avecSolsDe, cleMurs, lireMursBatis } from './au-metre';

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
  /** État des portes et des volets, par identifiant d'ouverture. Absent : porte entrouverte, volet rabattu. */
  etats?: Readonly<Record<string, EtatOuverture>>;
  /** Faux : les murs sont peints sans battants ni volets, que `creerVantaux` dessine à part pour les animer. */
  vantaux?: boolean;
  /** Murs libres bâtis en partie : ce que rend `lireMursBatis`. Absent ou null : tout est debout. */
  bati?: MursBatis | null;
  /** Toit vieilli, troué par une tempête, noirci par un petit feu ou en réparation. Absent : neuf. Pierre et métal l'ignorent. */
  etatToit?: EtatDuToit | null;
}

/** Hauteur d'ombre des murs DANS les pièces : courte, pour garder l'intérieur lisible. */
const OMBRE_INTERIEURE = 0.55;
/** Hauteur de l'ombre d'un battant dans un muret (m). */
const OMBRE_PORTILLON = 0.7;

/** Une salle telle qu'on la peint : son contour entier, même en L, et les pièces convexes que lisent le moteur et la simulation. */
interface SalleRendue {
  id: string;
  contour: Vec[];
  sol: string;
  pieces: readonly string[];
}
function sallesDe(plan: PlanMaison): SalleRendue[] {
  if (!estEnMurs(plan)) return plan.pieces.map((p) => ({ id: p.id, contour: p.contour, sol: p.sol, pieces: [p.id] }));
  return plan.salles.filter((s) => !s.cour).map((s) => {
    const pieces = plan.pieces.filter((p) => (p.salle ?? p.id) === s.id);
    return { id: s.id, contour: pieces.length === 1 ? pieces[0]!.contour : contourSalle(plan, s).map(({ x, y }) => ({ x, y })), sol: s.sol, pieces: pieces.map((p) => p.id) };
  });
}

/**
 * Murs du plan. Entre une vraie pièce et un toit sur poteaux, le mur est un mur du dehors, tourné vers la halle : il garde son
 * épaisseur, et la lumière de la pièce sort par ses fenêtres.
 */
function segmentsDe(plan: PlanMaison): SegmentMur[] {
  return segmentsMur(plan).map((s) => facade(plan, s) ?? s);
}

/** Ce mur est-il sur la droite a-b, à quelques centimètres près ? */
function surDroite(s: SegmentMur, a: Vec, b: Vec): boolean {
  const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const n = { x: b.y - a.y, y: a.x - b.x };
  const l = Math.hypot(n.x, n.y);
  return [s.a, s.b].every((p) => Math.abs((p.x - m.x) * n.x + (p.y - m.y) * n.y) / l < 0.08);
}

/** Ce mur court-il le long du côté a-b, et pas seulement sur la même droite, plus loin ? */
function longe(s: SegmentMur, a: Vec, b: Vec): boolean {
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const [t0, t1] = [s.a, s.b].map((p) => ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l).sort((x, y) => x - y) as [number, number];
  return Math.min(t1, l) - Math.max(t0, 0) > 0.02;
}

/** Sol couvert, vu toit ouvert : une ombre douce sous l'emprise du toit, fondue sur les bords. */
function ombreDouce(ctx: CanvasRenderingContext2D, contour: readonly Vec[], debord: number): void {
  const pas = 14;
  ctx.fillStyle = alpha(PALETTE.fondOmbre, 1 - (1 - 0.24) ** (1 / pas));
  for (let i = 0; i < pas; i++) {
    const d = debord + 0.12 - (i / (pas - 1)) * 0.75;
    ctx.beginPath();
    ajouter(ctx, decalerCotes(contour, contour.map(() => d)));
    ctx.fill();
  }
}

/** La salle, et celles dont seuls des poteaux la séparent. */
function reliees(plan: PlanMaison, salles: readonly SalleRendue[], id: string): SalleRendue[] {
  const espace = estEnMurs(plan) ? espaceDe(plan, id) : null;
  return salles.filter((s) => s.id === id || espace?.has(s.id));
}

/** Portée de la lanterne d'une halle au-delà de son toit fermé (m) : la même que dans le moteur du jeu (`LUEUR_HALLE`). */
const LUEUR_HALLE = 3.4;

/** Ce que couvre le toit, d'un seul tenant, dans le repère de la maison. Une cour tourne dans l'autre sens : elle reste sombre. */
function emprisesToit(plan: PlanMaison): Vec[][] {
  const tours = contoursExterieurs(segmentsMur(plan));
  const sens = Math.sign(aire(tours.reduce((a, b) => (Math.abs(aire(b)) > Math.abs(aire(a)) ? b : a), tours[0] ?? [])));
  return tours.filter((c) => Math.sign(aire(c)) === sens).map((c) => decaler(c, materiauToit(plan.toit).debord));
}

/** La lanterne d'une halle au toit fermé : on ne la voit plus, mais elle éclaire l'herbe au-delà de l'égout. */
function autourDuToit(l: Lumiere, toits: readonly Vec[][], temps: number): Lumiere {
  const bord = Math.max(0, ...toits.map((c) => reculCoude(c, l)));
  const portee = Math.max(l.rayon, bord + LUEUR_HALLE);
  // Au pied du toit, il en reste la même part, que la halle soit petite ou grande.
  const u = (bord / portee) ** 2;
  const reste = (1 - u) ** 2 / (1 + 5 * u);
  // C'est une lumière du dehors : une découpe qui scintille passerait pour celle d'une pièce. Le vacillement est donc fait ici.
  const v = vacillement(l, temps);
  const b = boite([...toits.flat(), { x: l.x - portee * 1.3, y: l.y - portee * 1.3 }, { x: l.x + portee * 1.3, y: l.y + portee * 1.3 }]);
  const coin = { x: b.x0 - 1, y: b.y0 - 1 };
  // Un grand carré percé des toits, d'un seul trait : chaque trou tourne à l'envers.
  const decoupe = [coin, { x: b.x1 + 1, y: coin.y }, { x: b.x1 + 1, y: b.y1 + 1 }, { x: coin.x, y: b.y1 + 1 }, coin];
  for (const c of toits) {
    const trou = aire(c) > 0 ? [...c].reverse() : c;
    decoupe.push(...trou, trou[0]!, coin);
  }
  return { ...l, scintille: false, decoupe, rayon: portee * (0.5 + 0.5 * v), intensite: Math.min(1.9, Math.max(l.intensite, (0.75 * l.intensite) / reste)) * v };
}

/** Ombre au pied de plusieurs formes qui se touchent, sans double épaisseur aux jonctions. */
function ombreAuPied(ctx: CanvasRenderingContext2D, formes: readonly Vec[][], largeur: number, force: number): void {
  if (!formes.length) return;
  const pas = 7;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = alpha(PALETTE.fondOmbre, 1 - (1 - force) ** (1 / pas));
  for (let i = 1; i <= pas; i++) {
    ctx.beginPath();
    for (const f of formes) ajouter(ctx, f);
    ctx.lineWidth = 2 * largeur * (i / pas) ** 1.4;
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Tous les objets d'une maison (couches plancher, mur, toit), placés dans le monde. Des murs libres sans maison (enclos, cour,
 * ruine) donnent les deux premières couches seulement.
 */
export function creerMaison(plan: PlanMaison, options: OptionsMaison = {}): ObjetScene[] {
  const opacite = plan.pieces.length ? Math.max(0, Math.min(1, options.opaciteToit ?? 1)) : 0;
  const cache = opacite > 0.997;
  const segments = segmentsDe(plan);
  const noeuds = noeudsMur(segments);
  const ouvertures = placerOuvertures(plan, segments);
  const murs = tracerMurs(segments, noeuds, ouvertures);
  const salles = sallesDe(plan);
  const salleDe = (id: string | undefined): SalleRendue | undefined => salles.find((s) => s.id === id || s.pieces.includes(id!));
  const eclairees = new Set((options.piecesEclairees ?? []).map((id) => salleDe(id)?.id ?? id));
  const estLibre = (s: SegmentMur): boolean => s.type === 'libre';
  const etat = (o: OuverturePlacee): EtatOuverture | undefined => options.etats?.[o.ouverture.id];

  /** Contour d'une salle, chaque arête reculée (k = -1) ou avancée (k = 1) d'une demi-épaisseur de mur. */
  const auMur = (id: string, k: number, kCloison = k): Vec[] => {
    const piece = salleDe(id)!;
    const d = piece.contour.map((a, i) => {
      const b = piece.contour[(i + 1) % piece.contour.length]!;
      const surArete = segments.filter((s) => (s.piece === id || s.autre === id) && surDroite(s, a, b) && longe(s, a, b));
      if (!surArete.length) return 0;
      const dehors = surArete.some((s) => s.type === 'exterieur');
      return (Math.max(...surArete.map(epaisseurDe)) / 2) * (dehors ? k : kCloison);
    });
    return decalerCotes(piece.contour, d);
  };
  const interieurs = salles.map((s) => auMur(s.id, -1));
  /**
   * Clarté d'une salle : la somme de ses sources, si quelqu'un y veille. Des salles que seuls des poteaux séparent n'en font qu'une :
   * mêmes sources, surfaces ajoutées.
   */
  const clair = (id: string | undefined, env: Env): number => {
    if (id === undefined) return 0;
    const ensemble = reliees(plan, salles, id);
    const sources = ensemble.filter((s) => eclairees.has(s.id)).flatMap((s) => s.pieces.flatMap((p) => (options.meubles?.[p] ?? []).flatMap((o) => o.lumieres?.(env) ?? [])));
    return sources.length ? clarte(sources, ensemble.reduce((t, s) => t + Math.abs(aire(interieurs[salles.indexOf(s)]!)), 0)) : 0;
  };
  /** Les salles où l'on veille, et celles où leur lumière entre entre les poteaux. */
  const claires = new Set([...eclairees].flatMap((id) => [id, ...reliees(plan, salles, id).map((s) => s.id)]));
  const e0 = materiauMur(plan.pieces[0]?.mur ?? segments[0]?.mur ?? 'bois');
  // decaler() agrandit : pour une cour intérieure, c'est l'inverse qu'on veut.
  const dehors = segments.some((s) => s.type === 'exterieur' && s.genre === 'poteaux') ? [] : contoursExterieurs(segments).map((c) => decaler(c, (Math.sign(aire(c)) * e0.epaisseur) / 2));
  const mat = materiauToit(plan.toit);
  const toit = plan.pieces.length ? calculerToit(plan.pieces, segmentsMur(plan), mat.debord, options.formeToit) : null;
  const toitUse = toit && options.etatToit ? lireUsure(options.etatToit, mat, toit, plan.graine) : null;
  const g = plan.graine;
  const usurer = (c: string, k: number): string => varierDe(c, hacher(g, k), hacher(g, k, 1), 0.08);
  for (const m of murs) m.materiau = { ...m.materiau, teinte: usurer(m.materiau.teinte, 1), teinteCloison: usurer(m.materiau.teinteCloison, 2) };

  /** Une maison que le temps a marquée (`decrepit.ts`) : ses murs du dehors, et ce qu'ils portent. */
  const age = options.etatToit?.murs;
  const pans: PanUse[] = age ? segments.filter((s) => s.type === 'exterieur' && !s.genre).map((s) => ({ a: s.a, b: s.b, n: s.normale, mur: s.mur, epaisseur: epaisseurDe(s), ouvertures: ouvertures.filter((o) => o.segment === s).map((o) => ({ s: o.s, largeur: o.largeur })) })) : [];
  const a = (q: Ennui): boolean => !!options.etatToit?.ennuis?.includes(q);
  const fenetre = a('vitre') ? ouvertures.find((o) => o.ouverture.type === 'fenetre') : undefined;
  const mursNus = (ctx: CanvasRenderingContext2D): void => murs.forEach((m, i) => dessinerMur(ctx, m, g + i * 5));
  const enCours = options.bati ? ouvrirChantier(options.bati, murs, ouvertures) : null;
  /** Emprises de ce qui est debout de ce mur. */
  const emprises = (m: MurTrace, avecOuvertures: boolean): Vec[][] => emprisesMur(m, avecOuvertures, enCours?.debout(murs.indexOf(m)));
  /** Null : ce poteau attend encore ; les autres gardent leur rang. */
  const piliers = poteaux(noeuds, murs).map((p) => (enCours ? enCours.poteau(p) : p));
  const debout = piliers.filter((p): p is Poteau => !!p);
  /** Sa porte ou sa fenêtre est-elle posée ? Cadre compris. */
  const posee = (o: OuverturePlacee): boolean => !enCours || enCours.pose(o) > 0;
  // Sous un toit fermé, seuls les murs libres se voient encore.
  const visible = (s: SegmentMur): boolean => !cache || estLibre(s);
  /** Pieds des murs qu'aucun contour de maison n'entoure. */
  const pieds = [
    ...murs.filter((m) => estLibre(m.segment) || (m.segment.type === 'exterieur' && !dehors.length)).flatMap((m) => emprises(m, false)),
    ...(enCours?.anciens ?? []).flatMap(({ m, plages }) => emprisesMur(m, false, plages)),
    ...(segments.some((s) => s.genre === 'poteaux') ? debout.map(emprisePoteau) : []),
  ];
  /** Morceaux d'autres sols peints au pinceau, par salle. */
  const morceaux = new Map(plan.dalles?.length ? solsDedans(plan).filter((s) => !s.ouverte).map((s) => [s.salleId, s.peints] as const) : []);
  const halles = salles.filter((s) => estHalle(plan, s.id));
  /** Le sol d'une halle passe un peu sous ses poteaux, et s'arrête au mur d'une maison ou à la halle voisine. */
  const solsHalles = halles.filter((s) => s.sol !== SANS_SOL).map((s) => {
    const autres = salles.filter((x) => x !== s).map((x) => x.contour);
    const contre = (p: Vec): boolean => autres.some((c) => dansPolygone(c, p));
    const d = s.contour.map((a, i) => {
      const b = s.contour[(i + 1) % s.contour.length]!;
      return segments.some((m) => m.autre !== undefined && (m.piece === s.id || m.autre === s.id) && surDroite(m, a, b) && longe(m, a, b)) ? 0 : 0.34;
    });
    const graine = g + salles.indexOf(s) * 11;
    const fond = solDeHalle(s.sol, decalerCotes(s.contour, d), graine, contre);
    return (ctx: CanvasRenderingContext2D, env: Env): void => {
      fond(ctx, env);
      peindreMorceaux(ctx, s.contour, morceaux.get(s.id) ?? [], graine, env, dessinerRevetement);
    };
  });
  const demiCloisons = murs.filter((m) => m.segment.type === 'cloison' && m.segment.piece === m.segment.autre).flatMap((m) => emprisesMur(m, false));

  const plancher: ObjetScene = {
    couche: 'plancher',
    dessiner(ctx, env) {
      for (const c of dehors) ombreContact(ctx, c, 0.4, 0.42);
      // Le sol d'une halle passe sous les marches des portes qui y donnent.
      if (!cache) for (const peindre of solsHalles) peindre(ctx, env);
      ombreAuPied(ctx, pieds, 0.32, 0.42);
      enCours?.dessinerReste(ctx, g);
      ouvertures.forEach((o, i) => {
        if (o.ouverture.type === 'porte' && o.segment.type === 'exterieur' && !sansSeuil(plan)) dessinerPerron(ctx, murs[segments.indexOf(o.segment)]!, o, g + i * 3);
      });
      if (age) vieillirLeTour(ctx, pans, age, g, 0.35);
      if (toitUse) joncher(ctx, toit!, toitUse, mat, env);
      if (cache) return;
      for (const h of halles) ombreDouce(ctx, h.contour, mat.debord);
      salles.forEach((s, i) => {
        if (!halles.includes(s) && s.sol !== SANS_SOL) dessinerSol(ctx, s, interieurs[i]!, g + i * 11, env, morceaux.get(s.id));
        if (age && !halles.includes(s) && s.sol !== SANS_SOL) vieillirSol(ctx, s.sol, interieurs[i]!, age, g + i * 11, (c) => dessinerSol(c, s, interieurs[i]!, g + i * 11));
      });
      ombreAuPied(ctx, demiCloisons, 0.3, 0.4);
      if (a('souris') && interieurs[0]) peindreSouris(ctx, interieurs[0], g);
      if (fenetre) peindreEclats(ctx, fenetre.centre, fenetre.segment.normale);
    },
  };

  const mur: ObjetScene = {
    couche: 'mur',
    dessiner(ctx, env) {
      if (!cache || segments.some(estLibre)) {
        // Les filets d'or des murs de marbre gardent un éclat la nuit.
        const peints = murs.map((m) => (m.materiau.filet ? { ...m, materiau: murDeNuit(m.materiau, env) } : m));
        const ordre = peints.map((m, i) => ({ m, i })).sort((a, b) => Number(a.m.segment.type !== 'cloison') - Number(b.m.segment.type !== 'cloison'));
        for (const { m, i } of ordre) if (visible(m.segment)) (enCours ? enCours.dessinerMur(ctx, m, i, g + i * 5) : dessinerMur(ctx, m, g + i * 5));
        enCours?.dessinerAnciens(ctx);
        ouvertures.forEach((o, i) => {
          if (!visible(o.segment) || o.segment.genre === 'poteaux' || !posee(o)) return;
          const m = peints[segments.indexOf(o.segment)]!;
          if (o.ouverture.type === 'porte') dessinerPorte(ctx, env, m, o, g + i * 17);
          else dessinerFenetre(ctx, env, m, o, Math.max(clair(o.segment.piece, env), clair(o.segment.autre, env)), g + i * 17);
          if (options.vantaux !== false && (!enCours || enCours.pose(o) === 1)) dessinerVantaux(ctx, env, m, o, g + i * 17, etat(o));
        });
        murs.forEach((m, i) => {
          if (visible(m.segment)) (enCours ? enCours.dessinerSabliere(ctx, m, i, g + i * 5) : dessinerSabliere(ctx, m, g + i * 5));
        });
        piliers.forEach((p, i) => {
          if (p && (!cache || p.libre)) dessinerPoteau(ctx, p.p, p.angle, p.taille, p.teinte, g + i * 13, murDeNuit(p.materiau, env));
        });
        if (age && !cache) {
          vieillirMurs(ctx, pans, age, g, mursNus);
          if (age > 1) lierres(ctx, pans, age, g, 0.17);
        }
        if (!cache && a('fumee') && interieurs[0]) peindreFumee(ctx, interieurs[0], g);
      }
      if (opacite > 0) {
        ctx.save();
        ctx.globalAlpha *= opacite;
        ouvertures.forEach((o, i) => { if (posee(o)) toitSaillie(ctx, murs[segments.indexOf(o.segment)]!, o, g + i * 17); });
        ctx.restore();
        for (const o of ouvertures) {
          if (o.segment.type === 'exterieur') dessinerLueurFenetre(ctx, env, murs[segments.indexOf(o.segment)]!, o, mat.debord, clair(o.segment.piece, env), passage(o, etat(o)));
        }
      }
    },
    dessinerOmbre(ctx, env) {
      // Dehors : la hauteur réelle. Dedans : une ombre courte, sinon on ne verrait plus la pièce.
      const points = [...dehors.flat(), ...pieds.flat()];
      if (!points.length) return;
      const b = boite(points);
      ctx.save();
      ctx.beginPath();
      ajouter(ctx, [{ x: b.x0 - 20, y: b.y0 - 20 }, { x: b.x1 + 20, y: b.y0 - 20 }, { x: b.x1 + 20, y: b.y1 + 20 }, { x: b.x0 - 20, y: b.y1 + 20 }]);
      for (const p of interieurs) ajouter(ctx, p);
      ctx.clip('evenodd');
      for (const m of murs) if (m.segment.type !== 'cloison') for (const p of emprises(m, m.segment.genre !== 'muret')) ombreVolume(ctx, p, hauteurDe(m), env);
      for (const { m, plages } of enCours?.anciens ?? []) for (const p of emprisesMur(m, m.segment.genre !== 'muret', plages)) ombreVolume(ctx, p, hauteurDe(m), env);
      // Rien ne passe au-dessus d'un muret : dans une embrasure, seul le battant fait de l'ombre.
      ouvertures.forEach((o, i) => {
        if (o.ouverture.type !== 'porte' || o.ouverture.libre || o.segment.genre !== 'muret' || !estLibre(o.segment) || (enCours && enCours.pose(o) < 1)) return;
        for (const p of emprisesBattants(murs[segments.indexOf(o.segment)]!, o, modelePorte(o), g + i * 17, etat(o))) ombreVolume(ctx, p, OMBRE_PORTILLON, env);
      });
      if (segments.some((s) => s.genre === 'poteaux')) for (const p of debout) if (p.seul && p.libre) ombreVolume(ctx, emprisePoteau(p), p.materiau.hauteur, env);
      for (const o of ouvertures) {
        const avancee = posee(o) && empriseSaillie(murs[segments.indexOf(o.segment)]!, o);
        if (avancee) ombreVolume(ctx, avancee, 1.9, env);
      }
      ctx.restore();
      if (cache) return;
      // Sous un toit, l'ombre d'un poteau est courte, dedans comme dehors.
      if (halles.length) for (const p of debout) if (p.seul && !p.libre) ombreVolume(ctx, emprisePoteau(p), OMBRE_INTERIEURE, env);
      for (const piece of interieurs) {
        ctx.save();
        ctx.beginPath();
        ajouter(ctx, piece);
        ctx.clip();
        for (const m of murs) if (!estLibre(m.segment)) for (const p of emprisesMur(m, false)) ombreVolume(ctx, p, m.segment.genre === 'muret' ? OMBRE_INTERIEURE / 2 : OMBRE_INTERIEURE, env);
        ouvertures.forEach((o, i) => {
          if (o.ouverture.type !== 'porte' || o.ouverture.libre || estLibre(o.segment)) return;
          for (const v of ombreVantaux(murs[segments.indexOf(o.segment)]!, o, modelePorte(o), g + i * 17, etat(o))) ombreVolume(ctx, v.poly, OMBRE_INTERIEURE * v.part, env);
        });
        ctx.restore();
      }
    },
    lumieres(env) {
      const res: Lumiere[] = [];
      // Lueur d'ambiance ; les taches vives viennent des meubles eux-mêmes. Le toit les cache, mais pas ce qui sort par les ouvertures.
      for (const id of claires) {
        const force = clair(id, env) * (1 - opacite);
        // Sous une halle, rien n'arrête la lumière : pas de lueur enfermée entre des murs.
        if (!cache && force > 0 && !estHalle(plan, id)) res.push(lumiereAmbiance(auMur(id, 1, 0), force));
      }
      for (const o of ouvertures) {
        const m = murs[segments.indexOf(o.segment)]!;
        const porte = o.ouverture.type === 'porte';
        const passe = passage(o, etat(o));
        const versDehors = Math.atan2(o.segment.normale.y, o.segment.normale.x);
        if (o.segment.type === 'exterieur') {
          const lueur = lueurDe(o);
          const force = Math.min(1, 1.5 * clair(o.segment.piece, env)) * lueur.part * passe;
          if (force <= 0) continue;
          const avancee = empriseSaillie(m, o);
          const face = m.epaisseur / 2 + (avancee ? (modeleFenetre(o)?.saillie ?? 0) : 0);
          const p = devant(m, o, face + Math.max(0, mat.debord - face) * opacite);
          // La banquette d'une avancée est dans la clarté de la pièce.
          if (avancee && !cache) res.push(lumiereAmbiance(avancee, clair(o.segment.piece, env) * (1 - opacite)));
          for (const l of lueurs(p, versDehors, o.largeur * 1.05, porte ? 2.7 : 2.1, force, lueur.teintes)) {
            // Toit en place : la lueur reste au sol, elle ne monte pas sur le toit d'une aile voisine.
            const sol = opacite < 0.5 || !toit ? [l.decoupe!] : toit.emprises.reduce<Vec[][]>((morceaux, e) => morceaux.flatMap((c) => retirer(c, bordsDe(e))), [l.decoupe!]);
            for (const decoupe of sol) res.push({ ...l, decoupe });
          }
        } else if (porte && !cache) {
          // Porte intérieure : la lumière glisse vers la pièce la plus sombre.
          const ecart = clair(o.segment.piece, env) - clair(o.segment.autre, env);
          if (Math.abs(ecart) < 0.05 || passe <= 0) continue;
          const sens = Math.sign(ecart);
          const p = devant(m, o, (sens * m.epaisseur) / 2);
          res.push(...lueurs(p, versDehors + (sens > 0 ? 0 : Math.PI), o.largeur, 1.8, Math.min(1, 1.5 * Math.abs(ecart)) * 0.7 * (1 - opacite) * passe));
        }
      }
      return res;
    },
  };

  const objets = [plancher, mur];
  if (opacite > 0 && toit) {
    objets.push({
      couche: 'toit',
      brille: toitBrillant(mat),
      opacite,
      dessiner(ctx, env) {
        dessinerToit(ctx, toit, toitDeNuit(mat, env), g, toitUse);
        for (const [i, c] of (options.cheminees ?? []).entries()) {
          dessinerCheminee(ctx, env, c, 0, g + i);
          if (c.fume) dessinerFumee(ctx, env, c, g + i);
        }
        // Le lierre qui dépasse du bord du toit.
        if (age && age > 1) lierres(ctx, pans, age, g, mat.debord + 0.06);
        if (a('neige')) peindreManteau(ctx, toit, g);
      },
      dessinerOmbre: (ctx, env) => ombreToit(ctx, toit, e0.hauteur * 0.9, env),
    });
  }
  return [
    ...objets.map((o) => placer(o, plan.x, plan.y, plan.angle)),
    ...Object.entries(options.meubles ?? {}).flatMap(([id, poses]) => meublerMaison(plan, id, poses, opacite, eclairees.has(salleDe(id)?.id ?? id))),
  ];
}

/**
 * Un petit feu dans le toit, à poser par-dessus la maison tant qu'on l'éteint : flammes, lueur et fumée, animées par `env.temps` et sans
 * couture toutes les `PERIODE_FEU` secondes. La tache noire, elle, vient de `etatToit.brule`. `ou` : son foyer dans
 * le monde ; tout tient à 1,6 m autour, et jusqu'à 3,5 m vers le haut à droite de la maison pour la fumée. Null : ce toit ne brûle pas.
 */
export function creerFeuDeToit(plan: PlanMaison, feu: FeuDeToit, formeToit?: OptionsMaison['formeToit']): (ObjetScene & { ou: Vec }) | null {
  const mat = materiauToit(plan.toit);
  if (!plan.pieces.length || (mat.texture !== 'chaume' && mat.texture !== 'bardeaux')) return null;
  const f = feuSurLeToit(calculerToit(plan.pieces, segmentsMur(plan), mat.debord, formeToit), feu, plan.graine);
  if (!f) return null;
  const q = tourner(f.ou, plan.angle);
  return { ...placer(f.objet, plan.x, plan.y, plan.angle), ou: { x: plan.x + q.x, y: plan.y + q.y } };
}

/**
 * Les battants seuls (portes, barres, volets), placés dans le monde : à peindre par-dessus des murs faits avec
 * `vantaux: false`. `ids` : ne garder que ces ouvertures, pour animer une porte sans toucher aux autres.
 */
export function creerVantaux(plan: PlanMaison, etats: Readonly<Record<string, EtatOuverture>> = {}, ids?: readonly string[]): ObjetScene {
  const segments = segmentsDe(plan);
  const ouvertures = placerOuvertures(plan, segments);
  const murs = tracerMurs(segments, noeudsMur(segments), ouvertures);
  return placer({
    couche: 'mur',
    dessiner(ctx, env) {
      ouvertures.forEach((o, i) => {
        if ((!ids || ids.includes(o.ouverture.id)) && o.segment.genre !== 'poteaux') dessinerVantaux(ctx, env, murs[segments.indexOf(o.segment)]!, o, plan.graine + i * 17, etats[o.ouverture.id]);
      });
    },
  }, plan.x, plan.y, plan.angle);
}

/**
 * Pose dans la maison des objets donnés dans SON repère (meubles, tapis). Leurs lumières restent
 * enfermées dans la salle de `pieceId` et celles que des poteaux y relient, et disparaissent sous un toit opaque, sauf autour d'une halle. `allume` : quelqu'un veille dans la pièce.
 * Préférer l'option `meubles` de `creerMaison`, qui règle aussi la clarté de la pièce.
 */
export function meublerMaison(plan: PlanMaison, pieceId: string, objets: readonly ObjetScene[], opaciteToit = 0, allume = true): ObjetScene[] {
  const salles = sallesDe(plan);
  const piece = salles.find((s) => s.id === pieceId || s.pieces.includes(pieceId));
  if (!piece) return [];
  const halle = estHalle(plan, piece.id);
  const cache = opaciteToit > 0.997;
  if (cache && !(halle && allume)) return [];
  const toits = halle && opaciteToit > 0.003 ? emprisesToit(plan) : [];
  const ouvertes = reliees(plan, salles, piece.id);
  return objets.map((o) => {
    // Sous un toit fermé, il ne reste d'une halle que la lumière de ses lampes.
    const enferme: ObjetScene = cache ? { couche: o.couche, dessiner: () => undefined } : (Object.create(o) as ObjetScene);
    if (!allume) {
      enferme.lumieres = undefined;
      enferme.dessiner = (ctx, env) => o.dessiner(ctx, { ...env, eteint: true });
    } else if (o.lumieres) enferme.lumieres = (env) => o.lumieres!(env).flatMap((l): Lumiere[] => {
      const dessous = { ...l, intensite: l.intensite * (1 - opaciteToit) };
      if (!halle) return l.decoupe ? [dessous] : ouvertes.map((s) => ({ ...dessous, decoupe: s.contour }));
      const autour = toits.length ? autourDuToit(l, toits, env.temps) : null;
      return [...(cache ? [] : [dessous]), ...(autour ? [{ ...autour, intensite: autour.intensite * opaciteToit }] : [])];
    });
    return placer(enferme, plan.x, plan.y, plan.angle);
  });
}
