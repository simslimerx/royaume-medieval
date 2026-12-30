import type { MateriauMur, MateriauToit } from '../../donnees/materiaux';
import { type OuverturePlacee, type PlanMaison, SANS_SOL, contoursExterieurs, noeudsMur, placerOuvertures, segmentsMur } from '../../modele/plan';
import { centreDeGravite, contient } from '../../modele/geometrie';
import { hacher } from '../alea';
import type { Env, ObjetScene, Vec } from '../contrat';
import { ajouter, contourEncre, remplir } from '../encre';
import { neigeSur } from '../exterieur/neige';
import { etatDe } from '../exterieur/saisons';
import { aire, boite, contourDentele, decaler, rectangle } from '../formes';
import { type OptionsMaison, creerMaison } from '../maison';
import { type LigneToit, type Pan, type Toit, calculerToit, couper } from '../maison/geometrie-toit';
import { type MurTrace, type Poteau, dessinerMur, dessinerPoteau, emprisePoteau, emprisesMur, poteaux, tracerMurs } from '../maison/murs';
import { dessinerFenetre, dessinerPerron, dessinerPorte, dessinerVantaux } from '../maison/ouvertures';
import { dessinerSol } from '../maison/sols';
import { dessinerCheminee, dessinerToit, materiauToit, ombreToit } from '../maison/toit';
import { toitDeNuit } from '../maison/toits-riches';
import { filet, latte } from '../meubles/outils';
import { type Mur as MurDePierres, creerMur, neigerPierres, peindrePierres } from '../nature/maconnerie';
import { tacheDeSol } from '../nature/outils';
import { PALETTE, alpha, assombrir, eclaircir, melanger, varierDe } from '../palette';
import { terreBattue } from '../textures';
import { ombreContact, ombreInterne, ombreVolume, placer, versLumiere } from '../volume';
import { type TypeTas, creerEchafaudage, creerEchelle, creerEtabli, creerMenuiseries, creerTas } from './materiaux';
import { BOIS_NEUF, CORDE, type Ctx, bande, borner, bout, brinsCouches, copeaux, entre, part } from './outils';

/**
 * Une maison qui se bâtit. Elle part du même plan, des mêmes murs et du même toit que `creerMaison` : chaque ouvrage
 * est posé à sa vraie place, et le chantier fini EST la maison. Marche pour tout plan : pièces accolées, salles en L.
 */

/** Étapes de `ETAPES_MAISON` (src/simulation/donnees/chantiers.ts), chacune de 0 à 1. */
export type EtapeMaison = 'fondations' | 'murs' | 'charpente' | 'toit' | 'ouvertures' | 'sols';
export type AvancementMaison = Readonly<Record<EtapeMaison, number>> & {
  /**
   * Portes et fenêtres, 0..1 chacune, quand les règles en font deux travaux (décision du créateur) : elles peuvent avancer dans
   * n'importe quel ordre. Absentes : on les déduit de `ouvertures`, portes d'abord.
   */
  readonly portes?: number;
  readonly fenetres?: number;
};
const ORDRE: readonly EtapeMaison[] = ['fondations', 'murs', 'charpente', 'toit', 'ouvertures', 'sols'];

/**
 * Les dix étapes que voit le joueur (demande du créateur). Chacune est un morceau d'une étape de la simulation ; `postes` :
 * début des clés de `planDe(maison)` et de `BatiMaison.postes` qui la font avancer.
 */
export interface EtapeChantier {
  numero: number;
  nom: string;
  etape: EtapeMaison;
  /** Morceau de l'étape de la simulation, 0..1. Portes et fenêtres se la partagent selon leur nombre (voir `partPortes`). */
  de: number;
  a: number;
  postes: string;
}
const PIQUETS = 0.22;
export function etapesChantier(portes = 0.5): readonly EtapeChantier[] {
  const e = (nom: string, etape: EtapeMaison, de: number, a: number, postes: string) => ({ nom, etape, de, a, postes });
  return [
    e('Piquets et cordeau', 'fondations', 0, PIQUETS, 'fondations/'),
    e('Tranchées et fondations', 'fondations', PIQUETS, 1, 'fondations/'),
    e('Murs à mi-hauteur', 'murs', 0, 0.5, 'murs/'),
    e('Murs finis, linteaux', 'murs', 0.5, 1, 'murs/'),
    e('Charpente', 'charpente', 0, 1, 'charpente/'),
    e('Lattis, premiers rangs', 'toit', 0, 0.45, 'toit/'),
    e('Toit à moitié couvert', 'toit', 0.45, 1, 'toit/'),
    e('Portes, tous les pans', 'ouvertures', 0, portes, 'ouvertures/porte/'),
    e('Fenêtres, faîtage et rives', 'ouvertures', portes, 1, 'ouvertures/fenetre/'),
    e('Sols, patine, nettoyage', 'sols', 0, 1, 'sols/'),
  ].map((x, i) => ({ numero: i + 1, ...x }));
}
/** Part des portes parmi les ouvertures d'un plan. */
export const partPortes = (plan: Pick<PlanMaison, 'ouvertures'>): number => {
  const portes = plan.ouvertures.filter((o) => o.type === 'porte').length;
  return plan.ouvertures.length ? portes / plan.ouvertures.length : 0.5;
};

/** Avancement pour un chantier fait à la part `t` (0..1) : un dixième par étape visible. */
export function avancementGlobal(t: number, portes = 0.5): AvancementMaison {
  const res = Object.fromEntries(ORDRE.map((e) => [e, 0])) as Record<EtapeMaison, number>;
  for (const { numero, etape, de, a } of etapesChantier(portes)) {
    const k = part((numero - 1) / 10, numero / 10, t);
    if (k > 0) res[etape] = Math.max(res[etape], de + (a - de) * k);
  }
  return t >= 1 ? (Object.fromEntries(ORDRE.map((e) => [e, 1])) as Record<EtapeMaison, number>) : res;
}

/** Étape visible en cours, pour l'afficher au joueur. */
export function etapeEnCours(a: AvancementMaison, portes = 0.5): EtapeChantier {
  const liste = etapesChantier(portes);
  const finie = (e: EtapeChantier): boolean => {
    const propre = e.postes === 'ouvertures/porte/' ? a.portes : e.postes === 'ouvertures/fenetre/' ? a.fenetres : undefined;
    return propre !== undefined ? propre >= 1 - 1e-6 : a[e.etape] >= e.a - 1e-6;
  };
  return liste.find((e) => e.a > e.de && !finie(e)) ?? liste[liste.length - 1]!;
}

/**
 * Avancement d'après la simulation : `voulu` = les postes de `planDe(maison)`, `bati` = `BatiMaison.postes`,
 * `enCours` = le chantier ouvert (son étape, ses heures faites et demandées). Son étape peut être `ouvertures`, comme aujourd'hui,
 * ou `portes` puis `fenetres` quand ce seront deux travaux.
 */
export function avancementDe(voulu: Iterable<{ cle: string; etape: string; quantite: number }>, bati: Readonly<Record<string, number>>, enCours?: { etape: string; fait: number; total: number }): AvancementMaison {
  const somme = Object.fromEntries(ORDRE.map((e) => [e, [0, 0]])) as unknown as Record<EtapeMaison, [number, number]>;
  const genres: [string, number, number][] = [['portes', 0, 0], ['fenetres', 0, 0]];
  for (const p of voulu) {
    const s = somme[p.etape as EtapeMaison];
    if (!s) continue;
    const genre = p.cle.startsWith('ouvertures/porte/') ? genres[0]! : p.cle.startsWith('ouvertures/fenetre/') ? genres[1]! : null;
    if (genre) [genre[1], genre[2]] = [genre[1] + Math.min(p.quantite, bati[p.cle] ?? 0), genre[2] + p.quantite];
    s[0] += Math.min(p.quantite, bati[p.cle] ?? 0);
    s[1] += p.quantite;
  }
  const heures = (e: string, base: number): number => (enCours?.etape === e && enCours.total > 0 ? borner(base + (1 - base) * (enCours.fait / enCours.total)) : base);
  const res = Object.fromEntries(ORDRE.map((e) => [e, heures(e, somme[e][1] > 0 ? somme[e][0] / somme[e][1] : 1)])) as Record<EtapeMaison, number>;
  // Un seul travail pour toutes les ouvertures : ses heures ne disent pas lesquelles sont posées, `ouvertures` suffit.
  if (enCours?.etape === 'ouvertures' || !genres.some(([, , tout]) => tout > 0)) return res;
  const [portes, fenetres] = genres.map(([nom, fait, tout]) => heures(nom, tout > 0 ? fait / tout : 1)) as [number, number];
  const [np, nf] = [genres[0]![2], genres[1]![2]];
  return { ...res, ouvertures: (portes * np + fenetres * nf) / (np + nf), portes, fenetres };
}

export interface OptionsChantier {
  /** 1 = couverture visible, 0 = on regarde dessous. */
  opaciteToit?: number;
  /** Tas de matériaux, échafaudage, échelle et établi autour (vrai par défaut). À couper si le jeu montre ses vrais tas. */
  abords?: boolean;
  /** Faux : les abords sans leurs tas de matériaux, quand le jeu montre ceux qu'on a vraiment apportés (`creerTasAuSol`). */
  tas?: boolean;
  /** Cheminées de la maison finie (voir `creerMaison`) : maçonnées à la dernière étape. */
  cheminees?: OptionsMaison['cheminees'];
  /** Une maison que l'on agrandit : la partie qui tient déjà debout, dans le même repère. Elle se dessine à part, par `creerMaison` ; ici, seulement ce qui s'y ajoute. */
  debout?: PlanMaison;
  /** Meubles, posés quand tout est fini. */
  meubles?: OptionsMaison['meubles'];
}

const MACONNES: ReadonlySet<MateriauMur['texture']> = new Set(['blocs', 'taille', 'brique', 'marbre']);
const longueur = (a: Vec, b: Vec): number => Math.hypot(b.x - a.x, b.y - a.y);
const POUTRE = '#a9773f';
/** Au-delà de cette surface au sol (m²), même une maison de bois a son échafaudage. */
const GRANDE_DEMEURE = 70;

/** Morceau plein d'un mur, dans l'ordre où on le bâtit : `rang` 0..1 autour de la maison. */
interface Troncon {
  m: MurTrace;
  a: Vec;
  b: Vec;
  l: number;
  rang: [number, number];
  graine: number;
}

/** Ce que prend un mur de chaque côté de son axe (m). */
const DEMI_MUR = 0.2;
const surLeTrait = (p: Vec, a: Vec, b: Vec): boolean => longueur(a, p) + longueur(p, b) - longueur(a, b) < 0.02;
const entier = (o: ObjetScene): ObjetScene => o;
/** Le même objet, sans rien peindre dans ces formes. */
const sauf = (formes: readonly (readonly Vec[])[]) => (o: ObjetScene): ObjetScene => {
  const dehors = (ctx: Ctx, peindre: () => void): void => {
    ctx.save();
    for (const f of formes) {
      ctx.beginPath();
      ajouter(ctx, [{ x: -500, y: -500 }, { x: 500, y: -500 }, { x: 500, y: 500 }, { x: -500, y: 500 }]);
      ajouter(ctx, f);
      ctx.clip('evenodd');
    }
    peindre();
    ctx.restore();
  };
  // Les ombres, relevées à part, n'acceptent qu'une découpe : ce qui tient debout n'y est simplement pas dessiné.
  return { ...o, dessiner: (ctx, env) => dehors(ctx, () => o.dessiner(ctx, env)) };
};

export function creerMaisonEnChantier(plan: PlanMaison, avancement: number | AvancementMaison, options: OptionsChantier = {}): ObjetScene[] {
  const a = typeof avancement === 'number' ? avancementGlobal(avancement, partPortes(plan)) : avancement;
  const opacite = borner(options.opaciteToit ?? 1);
  if (!options.debout && ORDRE.every((e) => a[e] >= 0.9995) && (a.portes ?? 1) >= 0.9995 && (a.fenetres ?? 1) >= 0.9995) return creerMaison(plan, { opaciteToit: opacite, cheminees: options.cheminees, meubles: options.meubles });
  const g = plan.graine;
  const segments = segmentsMur(plan);
  const noeuds = noeudsMur(segments);
  const ouvertures = placerOuvertures(plan, segments);
  const murs = tracerMurs(segments, noeuds, ouvertures).filter((m) => m.segment.genre !== 'poteaux');
  // Même légère variation de teinte que la maison finie.
  for (const m of murs) m.materiau = { ...m.materiau, teinte: varierDe(m.materiau.teinte, hacher(g, 1), hacher(g, 1, 1), 0.08), teinteCloison: varierDe(m.materiau.teinteCloison, hacher(g, 2), hacher(g, 2, 1), 0.08) };
  const piliers = poteaux(noeuds, murs);
  const dehors = contoursExterieurs(segments);
  const mat = materiauToit(plan.toit);
  const toit = plan.pieces.length ? calculerToit(plan.pieces, segments, mat.debord) : null;
  const total = murs.reduce((s, m) => s + m.longueur, 0) || 1;
  let fait = 0;
  const troncons: Troncon[] = murs.flatMap((m, i) => {
    const en = (s: number): Vec => ({ x: m.segment.a.x + Math.cos(m.angle) * s, y: m.segment.a.y + Math.sin(m.angle) * s });
    const depart = fait;
    fait += m.longueur;
    return m.pleins.filter(([s0, s1]) => s1 - s0 > 0.05).map(([s0, s1], k): Troncon => ({ m, a: en(s0), b: en(s1), l: s1 - s0, rang: [(depart + s0) / total, (depart + s1) / total], graine: g + i * 5 + k * 31 }));
  });
  // Les baies, portes d'abord puis fenêtres, chacune avec sa part de pose.
  const seuil = partPortes(plan);
  const kPortes = a.portes ?? (seuil > 0 ? part(0, seuil, a.ouvertures) : 1);
  const kFenetres = a.fenetres ?? (seuil < 1 ? part(seuil, 1, a.ouvertures) : 1);
  /**
   * Le toit s'achève pendant que l'on pose les ouvertures. Pour la simulation il est déjà fait (`toit/` à 1, le bâtiment est
   * à l'abri) : c'est un habillage du dessin. Il suit l'ensemble des deux travaux, portes et fenêtres, quel qu'en soit l'ordre.
   */
  const nb = [seuil > 0 ? kPortes : -1, seuil < 1 ? kFenetres : -1].filter((k) => k >= 0);
  const finitions = a.toit >= 0.9995 ? (plan.ouvertures.length ? nb.reduce((s, k) => s + k, 0) / nb.length : 1) : 0;
  const travaux = toit ? etatDuToit(toit, a.toit, part(0, 0.5, finitions), part(0.5, 1, finitions), a.sols) : null;
  const couvert = travaux?.couvert ?? a.toit;
  const baies = (['porte', 'fenetre'] as const).flatMap((type) => {
    const liste = ouvertures.map((o, i) => ({ o, i })).filter(({ o }) => o.ouverture.type === type);
    const k = (type === 'porte' ? kPortes : kFenetres) * liste.length;
    return liste.flatMap(({ o, i }, n): Baie[] => {
      const m = murs.find((q) => q.segment === o.segment);
      if (!m) return [];
      const depart = murs.slice(0, murs.indexOf(m)).reduce((t, q) => t + q.longueur, 0);
      const en = (x: number): Vec => ({ x: m.segment.a.x + Math.cos(m.angle) * x, y: m.segment.a.y + Math.sin(m.angle) * x });
      const t: Troncon = { m, a: en(o.s - o.largeur / 2), b: en(o.s + o.largeur / 2), l: o.largeur, rang: [(depart + o.s) / total, (depart + o.s) / total], graine: g + i * 17 };
      return [{ o, t, pose: part(n, n + 1, k) }];
    });
  });
  const enBois = murs.some((m) => !MACONNES.has(m.materiau.texture));
  const vieux = options.debout ? segmentsMur(options.debout) : [];
  const surUnVieuxMur = (p: Vec): boolean => vieux.some((s) => surLeTrait(p, s.a, s.b));
  const neufs = murs.filter((m) => !surUnVieuxMur(entre(m.segment.a, m.segment.b, 0.5)));
  const chezLesVieux = (p: Vec): boolean => !!options.debout?.pieces.some((q) => contient(q.contour, p));
  /** Ce qui reste à ouvrir, hors des murs qui tiennent déjà debout. */
  const aOuvrir = baies.filter((q) => q.pose < 1 && !surUnVieuxMur(q.o.centre));
  const reperer = (ctx: Ctx, env: Env): void => { for (const q of aOuvrir) repere(ctx, q, env); };
  const tout = boite((dehors.length ? dehors.flat() : segments.flatMap((s) => [s.a, s.b])));

  // ───────────── Le sol : terrain dégagé, cordeau, tranchées, solin ─────────────

  const solins = murs.map((m, i) => ({ m, p: solin(m, g + i * 13) }));
  const sol: ObjetScene = {
    couche: 'sol',
    dessiner(ctx, env) {
      const neige = etatDe(env)?.neige ?? 0;
      for (const c of dehors) {
        const large = contourDentele(decaler(c, Math.sign(aire(c)) * 1), 0.3, g, 0.5);
        tacheDeSol(ctx, large, '#94784c', g, 0.62 * (1 - 0.55 * a.toit), env.climat);
        const nu = contourDentele(decaler(c, Math.sign(aire(c)) * 0.32), 0.12, g + 3, 0.3);
        ctx.save();
        ctx.globalAlpha *= Math.min(1, 0.3 + a.fondations);
        terreBattue(ctx, nu, { graine: g, teinte: '#a07c4d' });
        ctx.restore();
      }
      // Pièces planchéiées une à une, tout à la fin.
      plan.pieces.forEach((p, i) => {
        const k = part(i, i + 1, a.sols * plan.pieces.length);
        if (k <= 0 || p.sol === SANS_SOL) return;
        ctx.save();
        ctx.beginPath();
        const b = boite(p.contour);
        ctx.rect(b.x0 - 1, b.y0 - 1, (b.x1 - b.x0) * k + 1, b.y1 - b.y0 + 2);
        ctx.clip();
        dessinerSol(ctx, p, p.contour, g + i * 11, env);
        ctx.restore();
      });
      if (neige > 0 && couvert < 1) for (const c of dehors) neigeSur(ctx, [decaler(c, Math.sign(aire(c)) * 0.5)], neige * 0.72 * (1 - couvert), env.nuit, { graine: g });
      let s = 0;
      for (const { m, p } of solins) {
        const k = part(s, s + m.longueur, part(PIQUETS, 0.95, a.fondations) * total);
        s += m.longueur;
        fondation(ctx, m, p, k, env.climat, g, 1 - 0.75 * Math.max(part(0.1, 0.6, a.murs), 0));
      }
      if (enBois) {
        let u = 0;
        murs.forEach((m, i) => {
          const k = part(u, u + m.longueur, part(0.6, 1, a.fondations) * total);
          u += m.longueur;
          if (k > 0 && !MACONNES.has(m.materiau.texture)) sabliere(ctx, m, k, g + i);
        });
      }
      for (const q of baies) if (q.pose > 0.9 && q.o.ouverture.type === 'porte' && q.o.segment.type === 'exterieur') dessinerPerron(ctx, q.t.m, q.o, q.t.graine);
      // Copeaux et éclats jonchent la maison jusqu'au grand balayage.
      const sale = part(0.1, 0.5, a.murs) * (1 - part(0, 0.8, a.sols));
      if (sale > 0) for (const [i, p] of plan.pieces.entries()) {
        const z = boite(p.contour);
        copeaux(ctx, (z.x0 + z.x1) / 2, (z.y0 + z.y1) / 2, Math.min(z.x1 - z.x0, z.y1 - z.y0) * 0.42, Math.round(34 * sale), g + i);
      }
      const fil = 1 - part(0.55, 1, a.fondations);
      if (fil > 0) cordeau(ctx, neufs, fil, g);
      if (a.murs <= 0) reperer(ctx, env);
    },
    dessinerOmbre(ctx, env) {
      const k = 1 - part(0.55, 1, a.fondations);
      if (k > 0.02) for (const p of piquets(neufs)) ombreVolume(ctx, rectangle(p.x, p.y, 0.05, 0.05), 0.5 * k, env);
    },
  };

  // ───────────── Les murs ─────────────

  const presque = part(0.93, 1, a.murs);
  const maconnes = troncons.filter((t) => MACONNES.has(t.m.materiau.texture) && !(t.m.segment.type === 'cloison')).map((t) => {
    const taille = t.m.materiau.texture === 'brique' ? 0.3 : 0.5;
    const teinte = melanger(assombrir(t.m.materiau.teinte, 0.24), t.m.materiau.teinte, a.murs);
    // Les assises montent en escalier : le début du mur a toujours un rang ou deux d'avance.
    return { t, mur: creerMur({ trace: [t.a, t.b], largeur: t.m.epaisseur * 1.06, pierre: taille, graine: t.graine, teinte, mousse: 0, hauteur: (u) => hauteurMur(t, u, a.murs) * 2.4 }) };
  });
  const alleges = baies.filter((q) => q.o.ouverture.type === 'fenetre' && MACONNES.has(q.t.m.materiau.texture)).map((q) => ({ q, mur: creerMur({ trace: [q.t.a, q.t.b], largeur: q.t.m.epaisseur * 0.98, pierre: 0.36, graine: q.t.graine, teinte: assombrir(q.t.m.materiau.teinte, 0.36), mousse: 0, hauteur: (u) => Math.min(0.95, hauteurMur(q.t, u, a.murs) * 2.4) }) }));
  const mur: ObjetScene = {
    couche: 'mur',
    dessiner(ctx, env) {
      if (a.murs <= 0) return;
      if (presque < 1) {
        for (const t of troncons) if (!maconnes.some((q) => q.t === t)) murDeBois(ctx, t, a.murs);
        for (const { mur: q } of maconnes) {
          peindrePierres(ctx, q.pierres, env.climat, 0.07);
          neigerPierres(ctx, q.pierres, env.climat, q.graine);
        }
        for (const q of alleges) if (q.q.pose <= 0) peindrePierres(ctx, q.mur.pierres, env.climat, 0.05);
        for (const q of baies) baieVide(ctx, q, a.murs);
        piliers.forEach((p, i) => {
          if (a.murs * 1.6 > i / Math.max(1, piliers.length) && estBois(p)) dessinerPoteau(ctx, p.p, p.angle, p.taille * 0.92, p.teinte, g + i * 13, p.materiau);
        });
      }
      if (presque > 0) {
        ctx.save();
        ctx.globalAlpha *= presque;
        murs.forEach((m, i) => dessinerMur(ctx, m, g + i * 5));
        for (const q of alleges) if (q.q.pose <= 0) peindrePierres(ctx, q.mur.pierres, env.climat, 0.05);
        for (const q of baies) {
          if (q.pose <= 0) baieVide(ctx, q, 1);
          else if (q.pose < 0.5) huisserie(ctx, q, q.pose * 2);
          else poserOuverture(ctx, env, q.t.m, q.o, q.t.graine, q.pose);
        }
        piliers.forEach((p, i) => dessinerPoteau(ctx, p.p, p.angle, p.taille, p.teinte, g + i * 13, p.materiau));
        ctx.restore();
        const neige = (etatDe(env)?.neige ?? 0) * (1 - couvert);
        if (neige > 0.01) neigeSur(ctx, murs.flatMap((m) => emprisesMur(m, false)), neige * 0.75, env.nuit, { graine: g + 5, taille: 0.7 });
      }
      reperer(ctx, env);
    },
    dessinerOmbre(ctx, env) {
      if (a.murs <= 0) return;
      const morceaux = troncons.flatMap((t) => {
        const n = Math.max(1, Math.round(t.l / 0.9));
        return Array.from({ length: n }, (_, i) => i).filter((i) => !surUnVieuxMur(entre(t.a, t.b, (i + 0.5) / n))).map((i) => ({ q: bande(entre(t.a, t.b, i / n), entre(t.a, t.b, (i + 1) / n), t.m.epaisseur), h: hauteurOmbre(t, (i + 0.5) / n, a.murs) * t.m.materiau.hauteur }));
      }).filter((q) => q.h > 0.03);
      // Les poteaux d'angle, dressés avant les murs : même règle qu'eux.
      if (enBois && a.murs < 0.6) piliers.forEach((p, i) => {
        if (a.murs * 1.6 > i / piliers.length && estBois(p) && !surUnVieuxMur(p.p)) morceaux.push({ q: emprisePoteau(p), h: p.materiau.hauteur });
      });
      // Dehors, la vraie hauteur ; dedans, une ombre courte, comme dans une maison finie.
      const b = { x0: tout.x0 - 12, y0: tout.y0 - 12, x1: tout.x1 + 12, y1: tout.y1 + 12 };
      ctx.save();
      ctx.beginPath();
      ajouter(ctx, [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y0 }, { x: b.x1, y: b.y1 }, { x: b.x0, y: b.y1 }]);
      for (const c of dehors) ajouter(ctx, c);
      ctx.clip('evenodd');
      for (const { q, h } of morceaux) ombreVolume(ctx, q, h, env);
      ctx.restore();
      for (const c of dehors) {
        ctx.save();
        ctx.beginPath();
        ajouter(ctx, c);
        ctx.clip();
        for (const { q, h } of morceaux) ombreVolume(ctx, q, Math.min(0.55, h), env);
        ctx.restore();
      }
    },
  };

  // La maison qui tient debout garde sa place : rien ne se peint sur elle, sauf une cloison neuve entre ses murs.
  const [horsDElle, horsDesMurs] = options.debout ? [sauf(options.debout.pieces.map((p) => decaler(p.contour, Math.sign(aire(p.contour)) * DEMI_MUR))), sauf(vieux.map((s) => bande(s.a, s.b, DEMI_MUR * 2)))] : [entier, entier];
  const objets: ObjetScene[] = [placer(horsDElle(sol), plan.x, plan.y, plan.angle), placer(horsDesMurs(mur), plan.x, plan.y, plan.angle)];

  // ───────────── La charpente, puis la couverture ─────────────

  if (toit && a.charpente > 0) {
    const pieces = charpente(toit, mat.debord);
    const montees = pieces.filter((p) => p.rang < a.charpente);
    const t = travaux!;
    const couverture = couvrirJusque(toit, t.pans, g);
    const haut = murs[0]?.materiau.hauteur ?? 2.2;
    const neuf: MateriauToit = { ...mat, teinte: eclaircir(mat.teinte, 0.13), teinteClaire: eclaircir(mat.teinteClaire, 0.16), usure: 0.06, mousse: 0, rapiecages: -1, epis: t.faitage >= 1 ? mat.epis : undefined };
    const poses = lignesPosees(toit, t);
    const comble: ObjetScene = {
      couche: 'toit',
      opacite,
      dessiner(ctx, env) {
        if (t.couvert < 1) {
          peindreCharpente(ctx, montees);
          const neige = etatDe(env)?.neige ?? 0;
          if (neige > 0.01) neigeSur(ctx, montees.map((p) => bande(p.a, p.b, p.ep * 0.8)), neige * 0.8, env.nuit, { graine: g, taille: 0.6 });
          if (t.lattis > 0) lattis(ctx, toit, t.pans, t.lattis, g);
        }
        if (t.couvert <= 0) return reperer(ctx, env);
        ctx.save();
        if (t.couvert < 1) {
          // Tranche de la couverture : elle projette une ombre franche sur les chevrons.
          const L = versLumiere(ctx);
          for (const f of couverture.fronts) filet(ctx, f.map((p) => ({ x: p.x - L.x * 0.05, y: p.y - L.y * 0.05 })), alpha(PALETTE.fondOmbre, 0.5), 0.13);
          ctx.beginPath();
          for (const r of couverture.regions) ajouter(ctx, r);
          ctx.clip();
        }
        if (a.sols < 1) dessinerToit(ctx, { ...toit, lignes: poses.faites }, toitDeNuit(neuf, env), g);
        if (a.sols > 0) {
          // Le toit neuf se patine : la mousse, l'usure et les rapiéçages d'une maison habitée viennent en fondu.
          ctx.globalAlpha *= a.sols;
          dessinerToit(ctx, toit, toitDeNuit(mat, env), g);
        }
        ctx.restore();
        if (t.couvert < 1) frontDePose(ctx, couverture.fronts, mat.texture === 'chaume', neuf.teinte, g);
        boisApparents(ctx, poses.reste, mat.texture === 'chaume', neuf.teinte, g);
        if (t.cheminee > 0 && options.cheminees) {
          for (const [i, c] of options.cheminees.entries()) monterCheminee(ctx, env, c, t.cheminee, g + i);
        }
        // La couverture cache les murs : les mêmes repères, au même endroit, par-dessus elle.
        reperer(ctx, env);
      },
      dessinerOmbre(ctx, env) {
        if (t.couvert >= 1) return ombreToit(ctx, toit, haut * 0.9, env);
        const h = (p: Vec): number => haut * 0.92 + Math.max(0, toit.altitude(p)) * 0.85;
        const projeter = (pts: readonly Vec[], hauteur: (p: Vec) => number): void => {
          ctx.beginPath();
          ajouter(ctx, pts.map((p) => ({ x: p.x + env.ombre.dx * hauteur(p), y: p.y + env.ombre.dy * hauteur(p) })));
          ctx.fill();
        };
        for (const p of montees) if (!chezLesVieux(entre(p.a, p.b, 0.5))) projeter(bande(p.a, p.b, p.ep), (q) => h({ x: p.a.x + (p.b.x - p.a.x) * (longueur(p.a, q) > longueur(p.b, q) ? 1 : 0), y: p.a.y + (p.b.y - p.a.y) * (longueur(p.a, q) > longueur(p.b, q) ? 1 : 0) }));
        for (const [i, r] of couverture.pans.entries()) if (!chezLesVieux(centreDeGravite([r]))) projeter(r, (q) => haut * 0.92 + valeur(couverture.plans[i]!, q) * 0.85);
      },
    };
    objets.push(placer(horsDElle(comble), plan.x, plan.y, plan.angle));
  }

  if (options.abords === false) return objets;

  // ───────────── Les abords ─────────────

  const poser = (liste: ObjetScene[], x: number, y: number, angle: number): void => void objets.push(...liste.map((o) => placer(placer(o, x, y, angle), plan.x, plan.y, plan.angle)));
  // L'échelle suffit aux maisons de bois ; on n'échafaude que la pierre et les grandes demeures (décision du créateur).
  const surface = dehors.reduce((s, c) => s + Math.abs(aire(c)), 0);
  const aEchafaudage = surface > GRANDE_DEMEURE || murs.some((m) => m.segment.type === 'exterieur' && MACONNES.has(m.materiau.texture));
  const facades = neufs.filter((m) => m.segment.type === 'exterieur').sort((p, q) => q.longueur - p.longueur);
  if (facades[0] && a.murs > 0.38 && travaux && travaux.faitage < 0.95) {
    // Devant la plus longue façade sans porte, si possible.
    const sansPorte = facades.filter((m) => !ouvertures.some((o) => o.segment === m.segment && o.ouverture.type === 'porte'));
    const f = sansPorte.find((m) => m.longueur > 2.4) ?? facades[0];
    const n = f.segment.normale;
    const c = entre(f.segment.a, f.segment.b, 0.5);
    const d = f.epaisseur / 2 + 0.55;
    if (aEchafaudage) poser(creerEchafaudage(Math.min(f.longueur * 0.82, 5), g + 7, 1.7), c.x + n.x * d, c.y + n.y * d, Math.atan2(n.y, n.x) - Math.PI / 2);
    const autre = facades.find((m) => m !== f && m.longueur > 1.8) ?? f;
    const e = entre(autre.segment.a, autre.segment.b, 0.16);
    const k = autre.segment.normale;
    poser(creerEchelle(g + 8, 2.3), e.x + k.x * 0.12, e.y + k.y * 0.12, Math.atan2(k.y, k.x));
  }
  const tas = options.tas === false ? [] : besoinsDe(murs, plan.toit, a, travaux ? 0.85 * couvert + 0.15 * travaux.faitage : 1);
  const places: { x: number; y: number; angle: number }[] = [
    { x: tout.x1 + 2.1, y: tout.y0 + 0.9, angle: 0.06 }, { x: tout.x1 + 2.15, y: tout.y0 + 2.7, angle: -0.09 }, { x: tout.x0 + 0.8, y: tout.y1 + 2, angle: 0.05 },
    { x: tout.x0 + 3.3, y: tout.y1 + 2.15, angle: -0.07 }, { x: tout.x1 + 1.9, y: tout.y1 + 0.6, angle: 0.12 }, { x: tout.x0 - 2, y: tout.y1 - 0.7, angle: 1.5 },
  ];
  tas.forEach(({ type, plein }, i) => {
    const p = places[i % places.length]!;
    poser(creerTas(type, g + i * 9, plein), p.x, p.y, p.angle);
  });
  // Portes et volets attendent, à plat sur des tréteaux, d'être pendus à leurs gonds.
  const attente = (type: 'porte' | 'fenetre'): number => baies.filter((q) => q.o.ouverture.type === type && q.pose < 0.5).length;
  const volets = baies.filter((q) => q.o.ouverture.type === 'fenetre' && q.pose < 0.5 && q.o.ouverture.style === 'volet_bois').length;
  if (a.toit > 0.8 && attente('porte') + attente('fenetre')) poser(creerMenuiseries(attente('porte'), attente('fenetre'), g + 33, { volets }), tout.x1 - 1.5, tout.y1 + 2, -0.05);
  // L'échelle suit la fenêtre que l'on pose.
  const fenetre = baies.find((q) => q.o.ouverture.type === 'fenetre' && q.o.segment.type === 'exterieur' && q.pose < 0.999);
  if (kPortes >= 1 && (travaux?.faitage ?? 1) >= 0.95 && kFenetres < 1 && fenetre) {
    const { segment } = fenetre.o;
    const c = entre(fenetre.t.a, fenetre.t.b, 0.5);
    const d = fenetre.t.m.epaisseur / 2;
    poser(creerEchelle(g + 41, 2), c.x + segment.normale.x * d, c.y + segment.normale.y * d, Math.atan2(segment.normale.y, segment.normale.x));
  }
  if (a.murs > 0.02 && a.charpente < 1) poser(creerEtabli(g + 21), tout.x1 - 1, tout.y1 + 2.4, -0.12);
  return objets;
}

// ───────────── Au sol ─────────────

type Climat = Parameters<typeof tacheDeSol>[5];
const valeur = (f: Pan['altitude'], p: Vec): number => Math.max(0, f.a * p.x + f.b * p.y + f.c);

function piquets(murs: readonly MurTrace[]): Vec[] {
  return murs.filter((m) => m.segment.type !== 'cloison').flatMap(({ segment: { a, b } }) => [entre(a, b, -0.55 / longueur(a, b)), entre(a, b, 1 + 0.55 / longueur(a, b))]);
}

/** Cordeau tendu sur les deux faces de chaque mur, entre des piquets plantés au-delà des angles. */
function cordeau(ctx: Ctx, murs: readonly MurTrace[], force: number, graine: number): void {
  ctx.save();
  ctx.globalAlpha *= force;
  murs.forEach((m, i) => {
    const { a, b } = m.segment;
    const debord = m.segment.type === 'cloison' ? 0 : 0.55 / m.longueur;
    const [p, q] = [entre(a, b, -debord), entre(a, b, 1 + debord)];
    // Trait de chaux au sol, sous la corde.
    for (const c of [-0.5, 0.5]) {
      const n = { x: -(b.y - a.y) / m.longueur, y: (b.x - a.x) / m.longueur };
      const e = c * (m.epaisseur + 0.1);
      filet(ctx, [a, b].map((r) => ({ x: r.x + n.x * e, y: r.y + n.y * e })), alpha('#f3ead2', 0.7), 0.045);
    }
    filet(ctx, [p, q].map((r) => ({ x: r.x + 0.02, y: r.y + 0.045 })), alpha(PALETTE.fondOmbre, 0.4), 0.035);
    filet(ctx, [p, q], PALETTE.encre, 0.045);
    filet(ctx, [p, q], eclaircir(CORDE, 0.45), 0.026);
    const n = Math.floor(m.longueur / 2.2);
    for (let k = 1; k <= n; k++) {
      const r = entre(a, b, k / (n + 1));
      bout(ctx, r.x, r.y, 0.045, BOIS_NEUF, graine + i * 3 + k);
    }
  });
  piquets(murs).forEach((p, i) => bout(ctx, p.x, p.y, 0.08, BOIS_NEUF, graine + i));
  ctx.restore();
}

/** Pierres du solin, tout le long du mur, portes comprises. */
const solin = (m: MurTrace, graine: number): MurDePierres =>
  creerMur({ trace: [m.segment.a, m.segment.b], largeur: m.epaisseur + 0.16, pierre: 0.36, graine, teinte: melanger(PALETTE.pierreGrise, PALETTE.pierre, 0.5), mousse: 0, hauteur: () => 0.75 });

function fondation(ctx: Ctx, m: MurTrace, pierres: MurDePierres, k: number, climat: Climat, graine: number, ouverte: number): void {
  if (k <= 0) return;
  const { a, b } = m.segment;
  const u = { x: (b.x - a.x) / m.longueur, y: (b.y - a.y) / m.longueur };
  // La tranchée a une longueur d'avance sur les pierres.
  const creuse = Math.min(1, k * 1.5);
  const fosse = contourDentele(bande(entre(a, b, -0.02), entre(a, b, creuse), m.epaisseur + 0.34), 0.05, graine, 0.2);
  // On la rebouche à mesure que les murs montent.
  ctx.save();
  ctx.globalAlpha *= ouverte;
  remplir(ctx, fosse, '#5d4430');
  ombreInterne(ctx, fosse, 0.14, 0.6);
  contourEncre(ctx, fosse, { ep: 0.025, graine, couleur: alpha(PALETTE.encre, 0.6) });
  ctx.restore();
  const posees = pierres.pierres.filter((p) => ((p.forme[0]!.x - a.x) * u.x + (p.forme[0]!.y - a.y) * u.y) / m.longueur <= part(0.2, 1, k) + 0.001);
  if (posees.length) {
    peindrePierres(ctx, posees, climat, 0.05);
    neigerPierres(ctx, posees, climat, graine);
  }
}

/** Poutre basse, posée sur le solin : elle porte les murs de bois. */
function sabliere(ctx: Ctx, m: MurTrace, k: number, graine: number): void {
  const l = m.longueur * k;
  const c = entre(m.segment.a, m.segment.b, k / 2);
  latte(ctx, c.x, c.y, l, Math.min(0.24, m.epaisseur * 0.8), POUTRE, { angle: m.angle, graine, ep: 0.034, relief: 1 });
}

// ───────────── Les murs ─────────────

const estBois = (p: Poteau): boolean => !MACONNES.has(p.materiau.texture);

/** Hauteur 0..1 d'un mur maçonné à l'abscisse `u` du tronçon. */
const hauteurMur = (t: Troncon, u: number, k: number): number => borner(k * 1.4 - 0.4 * (t.rang[0] + (t.rang[1] - t.rang[0]) * u) + 0.02 * Math.sign(k));
/** Hauteur de l'ombre : un pan de bois est à claire-voie jusqu'à son remplissage. */
function hauteurOmbre(t: Troncon, u: number, k: number): number {
  const r = t.rang[0] + (t.rang[1] - t.rang[0]) * u;
  if (MACONNES.has(t.m.materiau.texture) && t.m.segment.type !== 'cloison') return hauteurMur(t, u, k);
  if (t.m.materiau.texture === 'madriers' || t.m.segment.type === 'cloison') return borner(k * 1.15 - 0.15 * r);
  return part(0.5, 0.95, k) > r ? 1 : 0;
}

/** Madriers empilés, ou pans de bois que l'on tresse puis que l'on enduit. */
function murDeBois(ctx: Ctx, t: Troncon, k: number): void {
  const { m, graine } = t;
  const cloison = m.segment.type === 'cloison';
  ctx.save();
  ctx.translate(t.a.x, t.a.y);
  ctx.rotate(m.angle);
  const w = m.epaisseur;
  if (cloison || m.materiau.texture === 'madriers') {
    const teinte = cloison ? m.materiau.teinteCloison : m.materiau.teinte;
    // Un rondin après l'autre : le dernier posé, plus clair, court jusqu'où l'on en est.
    const rangs = 7;
    const ici = borner(k * 1.15 - 0.15 * t.rang[0]) * rangs;
    const pleins = Math.floor(ici);
    const madrier = (l: number, h: number): void => {
      ombreContact(ctx, rectangle(l / 2, 0, l, w * 0.9), 0.05 + 0.02 * h, 0.4);
      const c = melanger(assombrir(teinte, 0.34), eclaircir(teinte, 0.16), h / rangs);
      // Emboîtés d'un bout sur l'autre : un rang sur deux dépasse à l'angle.
      const d = h % 2 ? 0.13 : 0;
      latte(ctx, l / 2 + (l > t.l * 0.98 ? 0 : -d / 2), 0, l + d, w * 0.94, varierDe(c, hacher(graine, h), hacher(graine, h, 1), 0.1), { graine: graine + h, ep: 0.036, relief: 1.1, usure: 0.6, arrondi: 0.05 });
    };
    if (pleins > 0) madrier(t.l, Math.min(rangs, pleins));
    const reste = ici - pleins;
    if (pleins < rangs && reste > 0.05) madrier(Math.max(0.25, t.l * reste), pleins + 1);
    ctx.restore();
    return;
  }
  const n = Math.max(1, Math.round(t.l / 0.85));
  const pas = t.l / n;
  const debout = part(0, 0.42, k) * 1.02;
  const rempli = part(0.5, 0.95, k);
  const torchis = m.materiau.teinte;
  for (let i = 0; i < n; i++) {
    const r = (t.rang[0] + ((t.rang[1] - t.rang[0]) * (i + 0.5)) / n);
    // D'abord l'osier tressé, puis la terre jetée dessus.
    const osier = part(r * 0.8, r * 0.8 + 0.1, rempli);
    const terre = part(r * 0.8 + 0.1, r * 0.8 + 0.2, rempli);
    const x0 = i * pas + 0.05;
    const l = pas - 0.1;
    if (osier > 0 && terre < 1) {
      for (const s of [-1, 0, 1]) {
        const pts = Array.from({ length: 13 }, (_, j) => ({ x: x0 + (l * osier * j) / 12, y: s * w * 0.2 + (j % 2 ? 1 : -1) * w * 0.13 }));
        filet(ctx, pts, PALETTE.encre, 0.055);
        filet(ctx, pts, s ? '#b18c52' : '#c9a566', 0.03);
      }
    }
    if (terre > 0) {
      const f = contourDentele(rectangle(x0 + (l * terre) / 2, 0, l * terre, w * 0.86), 0.02, graine + i, 0.12);
      ombreContact(ctx, f, 0.05, 0.35);
      terreBattue(ctx, f, { graine: graine + i, teinte: varierDe(assombrir(torchis, 0.1), hacher(graine, i, 3), 0.5, 0.06) });
      brinsCouches(ctx, Array.from({ length: Math.round(16 * terre) }, (_, j) => ({ x: x0 + l * terre * hacher(graine, i, j, 1), y: (hacher(graine, i, j, 2) - 0.5) * w * 0.6 })), 0.1, 0, 1.4, PALETTE.paille, graine + i, 0.012);
      contourEncre(ctx, f, { ep: 0.03, graine: graine + i });
    }
  }
  // Sablière haute, puis les têtes de poteaux qui la dépassent.
  const chapeau = part(0.34, 0.52, k);
  const lc = t.l * borner((chapeau - t.rang[0] * 0.5) / 0.5);
  if (lc > 0.05) latte(ctx, lc / 2, 0, lc, w * 0.42, POUTRE, { graine: graine + 40, ep: 0.03, relief: 1 });
  for (let i = 0; i <= n; i++) {
    const r = t.rang[0] + ((t.rang[1] - t.rang[0]) * i) / n;
    if (debout < r) continue;
    dessinerPoteau(ctx, { x: Math.max(0.09, Math.min(t.l - 0.09, i * pas)), y: 0 }, 0, w * 0.68, POUTRE, graine + i * 3);
  }
  ctx.restore();
}

/** Une porte ou une fenêtre : sa place dans le mur, et où en est sa pose (0 : baie vide, 0,5 : huisserie en place, 1 : finie). */
interface Baie {
  o: OuverturePlacee;
  t: Troncon;
  pose: number;
}

function dansBaie(ctx: Ctx, { t }: Baie, f: () => void): void {
  ctx.save();
  ctx.translate(t.a.x, t.a.y);
  ctx.rotate(t.m.angle);
  ctx.translate(t.l / 2, 0);
  f();
  ctx.restore();
}

/** Baie réservée dans le mur : allège sous une fenêtre, étais de bois brut, puis le linteau. `k` : avancement des murs. */
function baieVide(ctx: Ctx, q: Baie, k: number): void {
  const { t, o } = q;
  const w = t.m.epaisseur;
  const l = t.l;
  const haut = k * 1.25 - t.rang[0] * 0.25;
  if (haut < 0.06) return;
  dansBaie(ctx, q, () => {
    if (o.ouverture.type === 'fenetre' && !MACONNES.has(t.m.materiau.texture)) {
      const f = rectangle(0, 0, l, w * 0.78);
      ombreContact(ctx, f, 0.05, 0.4);
      latte(ctx, 0, 0, l, w * 0.78, assombrir(t.m.materiau.teinte, 0.42), { graine: t.graine, ep: 0.026, relief: 0.8 });
    }
    // Une porte descend jusqu'au sol : on passe déjà par là, la terre est battue.
    if (o.ouverture.type === 'porte') terreBattue(ctx, contourDentele(rectangle(0, 0, l - 0.04, w + 0.5), 0.05, t.graine, 0.14), { graine: t.graine, teinte: '#a8834f', usure: 0.1 });
    const c = '#ecc98c';
    for (const s of [-1, 1]) latte(ctx, s * (l / 2 - 0.05), 0, w * 1.36, 0.12, c, { angle: Math.PI / 2, graine: t.graine + s, ep: 0.028, relief: 1 });
    // Le linteau, posé quand le mur arrive à sa hauteur : une poutre qui mord des deux côtés.
    const pose = part(0.62, 0.74, k * 1.12 - t.rang[0] * 0.12);
    if (pose > 0) {
      const L = (l + 0.42) * pose;
      ombreContact(ctx, rectangle(0, 0, L, w * 0.42), 0.06, 0.45);
      latte(ctx, 0, 0, L, w * 0.42, '#b98647', { graine: t.graine + 4, ep: 0.032, relief: 1.1 });
    }
  });
}

/** L'or de la porte que l'on propose en traçant (`src/jeu/interface/calque.ts`), éclairci : le bleu de la nuit l'éteindrait. Et le clair d'une vitre. */
export const REPERE_PORTE = '#ffdc82';
export const REPERE_FENETRE = '#f1fafd';
/** Jusqu'où va le pas d'une porte, depuis l'axe du mur (m) : il dépasse du toit, sans sortir de l'image des murs. */
const PAS_DE_PORTE = 0.84;

/**
 * Où sera une porte ou une fenêtre, du tracé à la pose. Une porte traverse le mur : un seuil doré, et son pas dehors. Une fenêtre reste
 * dans le mur : une croisée claire, à quatre carreaux. De loin, le trait s'épaissit pour rester lisible ; sur la neige, la croisée bleuit. S'efface quand l'ouverture se pose.
 */
function repere(ctx: Ctx, q: Baie, env: Env): void {
  const { t, o } = q;
  const force = 1 - part(0.5, 0.95, q.pose);
  if (force <= 0) return;
  const w = t.m.epaisseur;
  const l = t.l;
  const trait = Math.min(0.085, 0.045 * Math.max(1, 26 / env.pxParM));
  const cerner = (f: readonly Vec[], teinte: string, ep = trait): void => {
    remplir(ctx, f, teinte);
    filet(ctx, f, PALETTE.encre, ep, true);
  };
  ctx.save();
  ctx.globalAlpha *= force;
  dansBaie(ctx, q, () => {
    if (o.ouverture.type === 'porte') {
      if (o.segment.type === 'exterieur') {
        // Le côté du dehors, dans le repère du mur.
        const n = o.segment.normale;
        const s = -Math.sin(t.m.angle) * n.x + Math.cos(t.m.angle) * n.y > 0 ? 1 : -1;
        const pas = Array.from({ length: 13 }, (_, i) => ({ x: Math.cos((i * Math.PI) / 12) * l * 0.5, y: s * (w / 2 + Math.sin((i * Math.PI) / 12) * (PAS_DE_PORTE - w / 2)) }));
        cerner(pas, eclaircir(REPERE_PORTE, 0.35));
      }
      cerner(rectangle(0, 0, l, w + 0.12), REPERE_PORTE);
    } else {
      // Un peu plus large que le mur : ni une pierre ni une planche n'a cette forme.
      const h = Math.max(0.5, w + 0.16);
      const neige = borner((etatDe(env)?.neige ?? 0) * 2);
      cerner(rectangle(0, 0, l + 0.06, h), neige > 0 ? melanger(REPERE_FENETRE, '#8fcbe8', neige) : REPERE_FENETRE, trait * 1.4);
      filet(ctx, [{ x: 0, y: -h / 2 }, { x: 0, y: h / 2 }], PALETTE.encre, trait);
      filet(ctx, [{ x: -l / 2 - 0.03, y: 0 }, { x: l / 2 + 0.03, y: 0 }], PALETTE.encre, trait);
    }
  });
  ctx.restore();
}

/** Le bâti : dormant de chêne neuf, seuil, et la traverse d'une fenêtre. Pas encore de battant : on voit au travers. */
function huisserie(ctx: Ctx, q: Baie, k: number): void {
  const { t, o } = q;
  const w = t.m.epaisseur;
  const l = t.l;
  const porte = o.ouverture.type === 'porte';
  const chene = '#cd9550';
  dansBaie(ctx, q, () => {
    remplir(ctx, rectangle(0, 0, l, w * 0.9), porte ? '#8f6c43' : assombrir(t.m.materiau.teinte, 0.45));
    if (porte) latte(ctx, 0, w * 0.02, l * Math.min(1, k * 2), w * 0.62, '#a8794a', { graine: t.graine, ep: 0.024 });
    ombreInterne(ctx, rectangle(0, 0, l, w), 0.07, 0.4);
    for (const s of [-1, 1]) latte(ctx, s * (l / 2 - 0.06), 0, w * 1.12, 0.13, chene, { angle: Math.PI / 2, graine: t.graine + s, ep: 0.03, relief: 1.1 });
    const e = part(0.35, 1, k);
    if (e > 0 && porte) latte(ctx, 0, -w * 0.4, (l - 0.1) * e, 0.09, chene, { graine: t.graine + 5, ep: 0.026, relief: 1 });
    if (e > 0 && !porte) {
      for (const s of [-1, 1]) latte(ctx, 0, s * w * 0.24, (l - 0.14) * e, 0.065, chene, { graine: t.graine + 6 + s, ep: 0.022, relief: 1 });
      latte(ctx, 0, 0, w * 0.5, 0.06, chene, { angle: Math.PI / 2, graine: t.graine + 8, ep: 0.022, relief: 1 });
    }
  });
}

/** L'ouverture finie ; ses volets ou son vantail arrivent en dernier. */
function poserOuverture(ctx: Ctx, env: Parameters<ObjetScene['dessiner']>[1], m: MurTrace, o: OuverturePlacee, graine: number, pose: number): void {
  if (o.ouverture.type === 'porte') dessinerPorte(ctx, env, m, o, graine);
  else dessinerFenetre(ctx, env, m, o, 0, graine);
  if (pose > 0.72) dessinerVantaux(ctx, env, m, o, graine);
}

// ───────────── La charpente ─────────────

interface PieceBois {
  a: Vec;
  b: Vec;
  ep: number;
  /** Moment de sa pose, 0..1. */
  rang: number;
  teinte: number;
}

/** Morceau de la droite {p + t·d} dans un polygone convexe. */
function traverser(poly: readonly Vec[], p: Vec, d: Vec): [Vec, Vec] | null {
  let [t0, t1] = [-Infinity, Infinity];
  const s = Math.sign(aire(poly)) || 1;
  for (let i = 0; i < poly.length; i++) {
    const u = poly[i]!;
    const w = poly[(i + 1) % poly.length]!;
    const [nx, ny] = [-(w.y - u.y) * s, (w.x - u.x) * s];
    const den = nx * d.x + ny * d.y;
    const num = nx * (u.x - p.x) + ny * (u.y - p.y);
    if (Math.abs(den) < 1e-9) {
      if (num > 1e-9) return null;
    } else if (den > 0) t0 = Math.max(t0, num / den);
    else t1 = Math.min(t1, num / den);
  }
  return t1 - t0 > 0.06 ? [{ x: p.x + d.x * t0, y: p.y + d.y * t0 }, { x: p.x + d.x * t1, y: p.y + d.y * t1 }] : null;
}

/** Tous les bois du toit, dans l'ordre de pose : entraits, faîtage et arêtiers, puis les chevrons. */
function charpente(toit: Toit, debord: number): PieceBois[] {
  const res: PieceBois[] = [];
  const poser = (liste: { a: Vec; b: Vec }[], ep: number, de: number, a: number): void => liste.forEach((p, i) => res.push({ ...p, ep, rang: de + ((a - de) * i) / Math.max(1, liste.length), teinte: hacher(i, ep) }));
  const faites = toit.lignes.filter((l) => l.type === 'faitage');
  const entraits = (faites.length ? faites : []).flatMap((l) => {
    const n = Math.max(1, Math.round(longueur(l.a, l.b) / 1.7));
    const u = { x: (l.b.x - l.a.x) / (longueur(l.a, l.b) || 1), y: (l.b.y - l.a.y) / (longueur(l.a, l.b) || 1) };
    return Array.from({ length: n + 1 }, (_, i) => {
      const p = entre(l.a, l.b, i / n);
      const aller = (s: number): Vec => {
        let d = 0;
        while (d < 9 && toit.altitude({ x: p.x - u.y * s * (d + 0.1), y: p.y + u.x * s * (d + 0.1) }) > debord * 0.7) d += 0.1;
        return { x: p.x - u.y * s * d, y: p.y + u.x * s * d };
      };
      return { a: aller(-1), b: aller(1) };
    });
  });
  poser(entraits, 0.15, 0, 0.3);
  poser(toit.lignes.filter((l): l is LigneToit => l.type === 'faitage' || l.type === 'aretier' || l.type === 'noue'), 0.14, 0.24, 0.5);
  const chevrons = toit.pans.flatMap((pan) => {
    const d = { x: Math.cos(pan.angle), y: Math.sin(pan.angle) };
    const n = { x: -d.y, y: d.x };
    return pan.visibles.flatMap((poly) => {
      const ts = poly.map((p) => (p.x - pan.egout.x) * n.x + (p.y - pan.egout.y) * n.y);
      const [t0, t1] = [Math.min(...ts), Math.max(...ts)];
      const lignes: { a: Vec; b: Vec }[] = [];
      const pas = 0.56;
      for (let k = Math.ceil((t0 + 0.05) / pas); k * pas < t1 - 0.05; k++) {
        const s = traverser(poly, { x: pan.egout.x + n.x * k * pas, y: pan.egout.y + n.y * k * pas }, d);
        if (s) lignes.push({ a: s[0], b: s[1] });
      }
      return lignes;
    });
  });
  poser(chevrons, 0.092, 0.46, 0.99);
  return res;
}

/** Bois équarris : cerne commun, puis chaque pièce en trois tons. Entraits d'abord, chevrons, puis faîtage au-dessus. */
function peindreCharpente(ctx: Ctx, pieces: readonly PieceBois[]): void {
  const L = versLumiere(ctx);
  const ordre = [0.15, 0.092, 0.14];
  ctx.save();
  ctx.lineCap = 'butt';
  for (const ep of ordre) {
    const lot = pieces.filter((p) => p.ep === ep);
    if (!lot.length) continue;
    const passer = (w: number, couleur: string, dx = 0, dy = 0): void => {
      ctx.beginPath();
      for (const p of lot) {
        ctx.moveTo(p.a.x + dx, p.a.y + dy);
        ctx.lineTo(p.b.x + dx, p.b.y + dy);
      }
      ctx.strokeStyle = couleur;
      ctx.lineWidth = w;
      ctx.stroke();
    };
    passer(ep + 0.12, alpha(PALETTE.fondOmbre, 0.16), -L.x * 0.05, -L.y * 0.05);
    passer(ep + 0.05, PALETTE.encre);
    const c = ep === 0.092 ? '#c89a5c' : POUTRE;
    passer(ep, assombrir(c, 0.12));
    passer(ep * 0.42, eclaircir(c, 0.3), L.x * ep * 0.2, L.y * ep * 0.2);
    // Quelques bois plus sombres, et le fil.
    ctx.beginPath();
    for (const p of lot) {
      if (p.teinte < 0.6) continue;
      ctx.moveTo(p.a.x, p.a.y);
      ctx.lineTo(p.b.x, p.b.y);
    }
    ctx.strokeStyle = alpha(assombrir(c, 0.5), 0.22);
    ctx.lineWidth = ep;
    ctx.stroke();
  }
  ctx.restore();
}

// ───────────── La couverture ─────────────

/** Où en est chaque partie du toit, 0..1. `pans` suit l'ordre de `toit.pans`. */
interface EtatDuToit {
  lattis: number;
  pans: number[];
  /** Part de la surface couverte. */
  couvert: number;
  aretiers: number;
  rives: number;
  faitage: number;
  cheminee: number;
}

/**
 * Partie par partie : le lattis et les premiers rangs d'un pan (étape 6), puis les pans un à un, jusqu'à la moitié du toit
 * (7) ; les pans restants pendant les portes (8) ; arêtiers, rives, cheminée et faîtage pendant les fenêtres (9).
 */
function etatDuToit(toit: Toit, k: number, portes: number, fenetres: number, sols: number): EtatDuToit {
  // Les pans d'un même plan se couvrent ensemble ; les plus grands d'abord.
  const plans: { membres: number[]; surface: number }[] = [];
  toit.pans.forEach((p, i) => {
    const surface = p.visibles.reduce((s, q) => s + Math.abs(aire(q)), 0);
    if (!surface) return;
    const meme = plans.find((q) => {
      const o = toit.pans[q.membres[0]!]!.altitude;
      return Math.hypot(o.a - p.altitude.a, o.b - p.altitude.b, o.c - p.altitude.c) < 0.01;
    });
    if (meme) [meme.surface] = [meme.surface + surface, meme.membres.push(i)];
    else plans.push({ membres: [i], surface });
  });
  plans.sort((p, q) => q.surface - p.surface);
  const total = plans.reduce((s, p) => s + p.surface, 0) || 1;
  let moitie = 0;
  for (let s = 0; moitie < plans.length - 1 && s < total * 0.5; moitie++) s += plans[moitie]!.surface;
  moitie = Math.max(1, moitie);
  const [six, sept] = [part(0, 0.45, k), part(0.45, 1, k)];
  /** Avancement du n-ième plan d'une série dont on a fait la part x. */
  const tour = (n: number, nb: number, x: number): number => part(n, n + 1, x * nb);
  const de = plans.map((_, i) => {
    if (i >= moitie) return tour(i - moitie, plans.length - moitie, portes);
    const base = i ? 0 : 0.42 * part(0.45, 1, six);
    return base + (1 - base) * tour(i, moitie, sept);
  });
  const pans = toit.pans.map(() => 1);
  plans.forEach((p, i) => p.membres.forEach((m) => (pans[m] = de[i]!)));
  return {
    lattis: part(0, 0.6, six), pans, couvert: plans.reduce((s, p, i) => s + p.surface * de[i]!, 0) / total,
    aretiers: part(0, 0.4, fenetres), rives: part(0.3, 0.65, fenetres), faitage: part(0.62, 0.86, fenetres), cheminee: Math.max(part(0.5, 0.92, fenetres), sols > 0 ? 1 : 0),
  };
}

/** Lignes du toit déjà finies, et ce qui reste à nu, chacune posée d'un bout à l'autre. */
function lignesPosees(toit: Toit, t: EtatDuToit): { faites: LigneToit[]; reste: LigneToit[] } {
  const faites = toit.lignes.filter((l) => l.type === 'noue');
  const reste: LigneToit[] = [];
  const serie = (liste: LigneToit[], x: number): void => liste.forEach((l, i) => {
    const k = part(i, i + 1, x * liste.length);
    // Un arêtier se pose du bas vers le haut.
    const [a, b] = toit.altitude(l.a) <= toit.altitude(l.b) ? [l.a, l.b] : [l.b, l.a];
    const p = entre(a, b, k);
    if (k > 0.02) faites.push({ ...l, a, b: p });
    if (k < 0.98) reste.push({ ...l, a: p, b });
  });
  serie(toit.lignes.filter((l) => l.type === 'aretier'), t.aretiers);
  serie(toit.lignes.filter((l) => l.type === 'egout' || l.type === 'rive'), t.rives);
  serie(toit.lignes.filter((l) => l.type === 'faitage'), t.faitage);
  return { faites, reste };
}

/** Ce que la couverture n'a pas encore recouvert : la panne faîtière et les arêtiers au fond d'une fente, la planche de rive. */
function boisApparents(ctx: Ctx, reste: readonly LigneToit[], paille: boolean, teinte: string, graine: number): void {
  const aretes = reste.filter((l) => l.type === 'aretier' || l.type === 'faitage');
  for (const [i, l] of aretes.entries()) {
    const angle = Math.atan2(l.b.y - l.a.y, l.b.x - l.a.x);
    // Bords bruts de la couverture, de chaque côté de la fente.
    // Bouts ronds : on les retient à l'égout, et au faîte quand les arêtiers sont déjà posés.
    const r = Math.min(0.45, 0.18 / Math.max(0.01, longueur(l.a, l.b)));
    const seul = aretes.every((x) => x.type === 'faitage');
    const fente = [l.type === 'aretier' || seul ? entre(l.a, l.b, r) : l.a, seul ? entre(l.a, l.b, 1 - r) : l.b];
    filet(ctx, fente, PALETTE.encre, 0.36);
    filet(ctx, fente, '#4b3428', 0.3);
    if (paille) {
      const n = Math.round(longueur(l.a, l.b) / 0.03);
      for (const s of [-1, 1]) brinsCouches(ctx, Array.from({ length: n }, (_, k) => {
        const p = entre(l.a, l.b, (k + 0.5) / n);
        return { x: p.x - Math.sin(angle) * s * 0.17, y: p.y + Math.cos(angle) * s * 0.17 };
      }), 0.17, angle + Math.PI / 2, 0.5, teinte, graine + i * 2 + s, 0.018);
    }
  }
  peindreCharpente(ctx, aretes.map((l) => ({ a: l.a, b: l.b, ep: 0.14, rang: 0, teinte: 0.3 })));
  for (const l of reste) {
    if (l.type !== 'egout' && l.type !== 'rive') continue;
    filet(ctx, [l.a, l.b], PALETTE.encre, 0.1);
    filet(ctx, [l.a, l.b], '#dcb877', 0.06);
  }
}

/** Souche de cheminée qui monte, assise après assise. */
function monterCheminee(ctx: Ctx, env: Parameters<ObjetScene['dessiner']>[1], c: Vec, k: number, graine: number): void {
  if (k >= 1) return dessinerCheminee(ctx, env, c, 0, graine);
  const l = 0.86;
  const w = 0.66;
  const trou = rectangle(c.x, c.y, l, w);
  // La trémie ouverte dans la couverture, puis les pierres sur ses quatre côtés.
  remplir(ctx, trou, '#2b1c20');
  contourEncre(ctx, trou, { ep: 0.04, graine });
  const e = 0.2;
  const q = (x: number, y: number): Vec => ({ x: c.x + x, y: c.y + y });
  const m = creerMur({ trace: [q(-l / 2 + e / 2, -w / 2 + e / 2), q(l / 2 - e / 2, -w / 2 + e / 2), q(l / 2 - e / 2, w / 2 - e / 2), q(-l / 2 + e / 2, w / 2 - e / 2), q(-l / 2 + e / 2, -w / 2 + e)], largeur: e, pierre: 0.26, graine, teinte: assombrir(PALETTE.pierreClaire, 0.25 * (1 - k)), mousse: 0, hauteur: () => 1 });
  const n = m.pierres.length;
  peindrePierres(ctx, [...m.pierres].sort((p, r) => p.graine - r.graine).slice(0, Math.ceil(n * Math.min(1, k * 1.5))), env.climat, 0.05);
}

/** Lattes clouées en travers des chevrons, de bas en haut et d'un bout à l'autre, sur les pans qui ne sont pas encore couverts. */
function lattis(ctx: Ctx, toit: Toit, faits: readonly number[], k: number, graine: number): void {
  ctx.beginPath();
  for (const [i, pan] of toit.pans.entries()) {
    if (faits[i]! >= 1) continue;
    const n = { x: -Math.sin(pan.angle), y: Math.cos(pan.angle) };
    for (const poly of pan.visibles) {
      const alt = poly.map((p) => valeur(pan.altitude, p));
      // Trois ou quatre lattes en cours à la fois : la dernière touche au bout quand `k` arrive à 1.
      const avance = (Math.max(...alt) + 0.9) * k;
      for (let j = 0; j * 0.3 < Math.max(...alt); j++) {
        const c = j * 0.3 + 0.12;
        const clouee = part(0, 1, (avance - c + (hacher(graine, j, pan.cote) - 0.5) * 0.24 + 0.12) / 0.9);
        if (clouee <= 0.02) continue;
        // Un point du pan à l'altitude c.
        const f = pan.altitude;
        const q = (c - (f.a * pan.egout.x + f.b * pan.egout.y + f.c)) / (f.a * f.a + f.b * f.b);
        const s = traverser(poly, { x: pan.egout.x + f.a * q, y: pan.egout.y + f.b * q }, n);
        if (!s) continue;
        ctx.moveTo(s[0].x, s[0].y);
        const fin = entre(s[0], s[1], clouee);
        ctx.lineTo(fin.x, fin.y);
      }
    }
  }
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.strokeStyle = PALETTE.encre;
  ctx.lineWidth = 0.075;
  ctx.stroke();
  ctx.strokeStyle = '#d8b57a';
  ctx.lineWidth = 0.044;
  ctx.stroke();
  ctx.restore();
}

/** Ce qui est couvert, chaque pan étant fait à la part `faits[i]` : on monte de l'égout au faîte, par rangs inégaux. */
function couvrirJusque(toit: Toit, faits: readonly number[], graine: number): { regions: Vec[][]; pans: Vec[][]; plans: Pan['altitude'][]; fronts: Vec[][] } {
  const res = { regions: [] as Vec[][], pans: [] as Vec[][], plans: [] as Pan['altitude'][], fronts: [] as Vec[][] };
  const large = 0.7;
  toit.pans.forEach((pan, i) => {
    const n = { x: -Math.sin(pan.angle), y: Math.cos(pan.angle) };
    const f = pan.altitude;
    const fait = faits[i]!;
    if (fait <= 0) return;
    const limite = fait * (Math.max(0.1, ...pan.visibles.flatMap((q) => q.map((s) => valeur(f, s)))) + 0.35);
    const en = (p: Vec): number => (p.x - pan.egout.x) * n.x + (p.y - pan.egout.y) * n.y;
    for (const poly of pan.visibles) {
      const ts = poly.map(en);
      for (let j = Math.floor(Math.min(...ts) / large); j * large < Math.max(...ts); j++) {
        const [s0, s1] = [j * large - 0.004, (j + 1) * large + 0.004];
        // Chaque couvreur a son avance, au rang près.
        const c = fait >= 1 ? 99 : Math.max(0.14, Math.round((limite + (hacher(graine, i, j) - 0.5) * 0.5) / 0.27) * 0.27);
        const r = couper(couper(couper(poly, { a: n.x, b: n.y, c: -(pan.egout.x * n.x + pan.egout.y * n.y) - s0 }), { a: -n.x, b: -n.y, c: pan.egout.x * n.x + pan.egout.y * n.y + s1 }), { a: -f.a, b: -f.b, c: c - f.c });
        if (r.length < 3) continue;
        res.pans.push(r);
        res.plans.push(f);
        res.regions.push(r.length ? decaler(r, 0.006) : r);
        // Au-delà de l'égout : la frange qui dépasse.
        const bas = r.filter((p) => valeur(f, p) < 0.02);
        if (bas.length >= 2) {
          const [u, w] = [bas[0]!, bas[bas.length - 1]!];
          const d = { x: Math.cos(pan.angle) * 0.4, y: Math.sin(pan.angle) * 0.4 };
          const q = [u, w, { x: w.x + d.x, y: w.y + d.y }, { x: u.x + d.x, y: u.y + d.y }];
          res.regions.push(aire(q) * aire(r) > 0 ? q : q.reverse());
        }
        const haut = r.filter((p) => valeur(f, p) > c - 0.02);
        if (haut.length >= 2) res.fronts.push([...haut].sort((p, q) => en(p) - en(q)));
      }
    }
  });
  return res;
}

/** Bord haut de la couverture : tranche encrée, ou javelles qui dépassent. */
function frontDePose(ctx: Ctx, fronts: readonly (readonly Vec[])[], paille: boolean, teinte: string, graine: number): void {
  for (const [i, f] of fronts.entries()) {
    const [a, b] = [f[0]!, f[f.length - 1]!];
    if (paille) {
      const l = longueur(a, b);
      const n = Math.round(l / 0.025);
      const angle = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
      brinsCouches(ctx, Array.from({ length: n }, (_, k) => entre(a, b, (k + 0.5) / n)), 0.22, angle, 0.35, teinte, graine + i, 0.02);
    } else {
      filet(ctx, [a, b], PALETTE.encre, 0.05);
      filet(ctx, [a, b], eclaircir(teinte, 0.2), 0.018);
    }
  }
}

// ───────────── Les tas ─────────────

const TOITURE: Readonly<Record<string, TypeTas>> = { chaume: 'paille', tuiles: 'tuiles', tuiles_plates: 'tuiles', vernissees: 'tuiles', ardoise: 'ardoise', lauzes: 'pierre' };
const MURAILLE: Readonly<Partial<Record<MateriauMur['texture'], readonly TypeTas[]>>> = {
  madriers: ['bois', 'pierre'], terre: ['argile', 'bois'], colombages: ['bois', 'argile'], brique: ['briques', 'sable'], taille: ['pierre_taillee', 'sable'], marbre: ['pierre_taillee', 'sable'], blocs: ['pierre', 'sable'],
};

/** Ce qui attend sur le chantier, et combien il en reste. */
export function besoinsDe(murs: readonly Pick<MurTrace, 'materiau'>[], toitId: string, a: AvancementMaison, toiture = a.toit): { type: TypeTas; plein: number }[] {
  const res = new Map<TypeTas, number>();
  const ajouterTas = (t: TypeTas, plein: number): void => void res.set(t, Math.max(res.get(t) ?? 0, plein));
  const mur = murs[0]?.materiau.texture ?? 'madriers';
  (MURAILLE[mur] ?? ['bois']).forEach((t, i) => ajouterTas(t, i && mur === 'madriers' ? 1 - a.fondations : 1 - (a.fondations * 0.25 + a.murs * 0.75)));
  if (a.murs > 0.35) ajouterTas('planches', 1 - 0.45 * a.charpente - 0.55 * Math.min(1, a.sols * 1.2));
  if (a.murs > 0.7) ajouterTas(TOITURE[materiauToit(toitId).texture] ?? 'planches', 1 - toiture);
  return [...res].filter(([, p]) => p > 0.02).map(([type, plein]) => ({ type, plein }));
}

