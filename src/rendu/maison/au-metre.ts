import { MURS } from '../../donnees/materiaux';
import { versLocal, versMonde } from '../../modele/geometrie';
import { type GenreMur, type OuverturePlacee, type PlanMaison, placerOuvertures, segmentsMur } from '../../modele/plan';
import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { TRAIT, contourEncre, ligneEncre, polyligneEncre, remplir } from '../encre';
import { type Fourniture, type MorceauBati, type Plage, cran, fournir, manques, tendre, unir } from '../exterieur/au-metre';
import { rectangle } from '../formes';
import { PALETTE, alpha, assombrir } from '../palette';
import { type MurTrace, type Poteau, dansMur, dessinerMur, dessinerSabliere, materiauMur, positionsPoteaux } from './murs';
import { estMaconne } from './murs-riches';

/**
 * Murs libres, murets, rangées de poteaux et enceintes bâtis en partie. Le mur fini est celui de toujours, découpé là où l'ouvrier est
 * passé : rien ne bouge quand il avance. Au front de travail, un bout de mur brut ; plus loin, des piquets et un cordeau.
 */
type Ctx = CanvasRenderingContext2D;

/** Un tronçon tel que le rend `troncons(etat, id)` : `a` et `b` sont dans le monde. */
export interface MorceauMur extends MorceauBati {
  murId?: string;
}
/** Avancement des murs libres d'un plan, dans le repère de chaque mur : il ne change ni quand on tourne la maison, ni quand on la déplace. */
export interface MursBatis {
  /** Par `murId`, les mètres debout depuis le début du mur. Un mur absent d'ici est entier. */
  debout: Readonly<Record<string, readonly Plage[]>>;
  /** Par identifiant, les ouvertures à venir : 0, rien ; 0.5, le cadre est posé, pas encore le battant. */
  ouvertures: Readonly<Record<string, 0 | 0.5>>;
  /** Par `murId`, l'ancien mur encore debout là où le nouveau n'est pas fait. */
  anciens?: Readonly<Record<string, readonly { mur: string; genre?: GenreMur; plages: readonly Plage[] }[]>>;
  /** Où l'on travaillera ensuite : de quoi continuer y attend. `sens` : vers la fin (1) ou vers le début du mur (-1). */
  suite?: { murId: string; s: number; sens: 1 | -1 };
}

const PRES = 0.1;
/** Une porte un peu glissée reste la même, comme dans les règles. */
const GLISSE = 0.75;
const ecart = (p: Vec, q: Vec): number => Math.hypot(p.x - q.x, p.y - q.y);
const commun = (p: readonly Plage[], q: readonly Plage[]): Plage[] => p.flatMap((x) => q.map((y) => ({ de: Math.max(x.de, y.de), a: Math.min(x.a, y.a) }))).filter((x) => x.a > x.de + 0.02);
/** Ces plages, sans ces trous. */
const sans = (plages: readonly Plage[], trous: readonly Plage[]): Plage[] => trous.reduce<Plage[]>((l, t) => l.flatMap((p) => [{ de: p.de, a: Math.min(p.a, t.de) }, { de: Math.max(p.de, t.a), a: p.a }].filter((x) => x.a > x.de + 0.02)), plages.map((p) => ({ ...p })));

/**
 * Ce que disent les règles, ramené aux murs du plan. À lire avec le plan à sa vraie place dans le monde ; le résultat sert ensuite où
 * qu'on le dessine. Null : tout est debout, dessin de toujours. `aDemolir` : `bientotDemolis(etat)`, pour garder l'ancien mur
 * jusqu'au nouveau quand on change de matériau.
 */
export function lireMursBatis(plan: PlanMaison, morceaux: readonly MorceauMur[] | null | undefined, aDemolir: readonly { cle: string; a: Vec; b: Vec }[] = []): MursBatis | null {
  if (!morceaux) return null;
  const segments = segmentsMur(plan);
  const libres = segments.filter((s) => s.type === 'libre' && s.murId !== undefined);
  const murs = morceaux.filter((m) => m.famille === 'mur');
  const sures = murs.filter((m) => m.etat === 'fait');
  const debout: Record<string, readonly Plage[]> = {};
  const anciens: Record<string, { mur: string; genre?: GenreMur; plages: readonly Plage[] }[]> = {};
  let suite: MursBatis['suite'];
  const prochain = murs.find((m) => m.etat === 'en_cours') ?? murs.find((m) => m.etat === 'a_faire');
  for (const mur of libres) {
    const id = mur.murId!;
    const siens = murs.filter((m) => m.murId === id);
    if (!siens.length) continue;
    const l = ecart(mur.a, mur.b);
    const u = { x: (mur.b.x - mur.a.x) / l, y: (mur.b.y - mur.a.y) / l };
    /** Mètres depuis le début du mur : un tronçon peut courir dans l'autre sens. */
    const le = (p: Vec): number => {
      const q = versLocal(plan, p);
      return Math.max(0, Math.min(l, (q.x - mur.a.x) * u.x + (q.y - mur.a.y) * u.y));
    };
    const plages = siens.flatMap((m): Plage[] => {
      // Il pousse depuis le mur déjà debout, le sien ou un voisin.
      const tient = (p: Vec): boolean => sures.some((x) => ecart(x.a, p) < PRES || ecart(x.b, p) < PRES);
      const [d, f] = tient(m.b) && !tient(m.a) ? [le(m.b), le(m.a)] : [le(m.a), le(m.b)];
      if (m === prochain) suite = { murId: id, s: d, sens: f >= d ? 1 : -1 };
      const fin = m.etat === 'fait' ? f : m.etat === 'en_cours' ? d + (f - d) * cran(m.part) : d;
      return [{ de: Math.min(d, fin), a: Math.max(d, fin) }];
    });
    const sien = unir(plages);
    if (sien.length === 1 && sien[0]!.de < 0.02 && sien[0]!.a > l - 0.02) continue;
    debout[id] = sien;
    const reste = manques(sien, l);
    for (const x of aDemolir) {
      const [famille, forme, materiau = ''] = x.cle.split('/');
      const [p, q] = [versLocal(plan, x.a), versLocal(plan, x.b)];
      if (famille !== 'mur' || forme === 'poteaux' || !MURS[materiau] || [p, q].some((r) => Math.abs((r.x - mur.a.x) * u.y - (r.y - mur.a.y) * u.x) > PRES)) continue;
      const [s, t] = [le(x.a), le(x.b)];
      const la = commun(reste, [{ de: Math.min(s, t), a: Math.max(s, t) }]);
      if (la.length) (anciens[id] ??= []).push({ mur: materiau, ...(forme === 'muret' && { genre: 'muret' as const }), plages: la });
    }
  }
  const ouvertures: Record<string, 0 | 0.5> = {};
  for (const o of placerOuvertures(plan, segments)) {
    if (o.segment.type !== 'libre') continue;
    const c = versMonde(plan, o.centre);
    const sien = morceaux.find((m) => m.famille === o.ouverture.type && ecart({ x: (m.a.x + m.b.x) / 2, y: (m.a.y + m.b.y) / 2 }, c) < GLISSE);
    if (sien?.etat === 'fait') continue;
    if (sien) ouvertures[o.ouverture.id] = sien.etat === 'en_cours' && cran(sien.part) >= 0.5 ? 0.5 : 0;
    else {
      // Une maison ne dit rien de ses portes : elles viennent avec leur bout de mur.
      const la = debout[o.segment.murId ?? ''];
      if (la && !la.some((p) => p.de < o.s - o.largeur / 2 + 0.05 && p.a > o.s + o.largeur / 2 - 0.05)) ouvertures[o.ouverture.id] = 0;
    }
  }
  if (!Object.keys(debout).length && !Object.keys(ouvertures).length) return null;
  return { debout, ouvertures, ...(Object.keys(anciens).length && { anciens }), ...(suite && { suite }) };
}
/** Tant que cette clé ne change pas, il n'y a rien à repeindre : quarts de mètre pour un mur, moitiés pour une porte. Vide : dessin de toujours. */
export const cleMurs = (bati?: MursBatis | null): string => (bati ? JSON.stringify(bati, (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v)) : '');

/** Un mur dans l'état où il est. Sans `plages` ni `trous`, il est entier. */
interface Ouvrage {
  m: MurTrace;
  plages: readonly Plage[];
  /** Embrasures dont la porte ou la fenêtre est posée. */
  poses: readonly Plage[];
  reste: readonly Plage[];
  graine: number;
}
export interface MursEnChantier {
  /** 0 : pas encore posée ; 0.5 : le cadre seul ; 1 : finie. */
  pose(o: OuverturePlacee): 0 | 0.5 | 1;
  /** Mètres debout de ce mur, embrasures vides ôtées ; undefined : il est entier. */
  debout(rang: number): readonly Plage[] | undefined;
  /** Murs d'avant, encore debout. */
  anciens: readonly { m: MurTrace; plages: readonly Plage[] }[];
  /** Ce poteau tel qu'il est debout : du nouveau mur, à défaut de l'ancien ; null s'il attend encore. */
  poteau(p: Poteau): Poteau | null;
  dessinerMur(ctx: Ctx, m: MurTrace, rang: number, graine: number): void;
  dessinerAnciens(ctx: Ctx): void;
  dessinerSabliere(ctx: Ctx, m: MurTrace, rang: number, graine: number): void;
  /** Piquets, cordeau et matériaux, au sol. */
  dessinerReste(ctx: Ctx, graine: number): void;
}

export function ouvrirChantier(bati: MursBatis, murs: readonly MurTrace[], ouvertures: readonly OuverturePlacee[]): MursEnChantier {
  const pose = (o: OuverturePlacee): 0 | 0.5 | 1 => bati.ouvertures[o.ouverture.id] ?? 1;
  const ouvrages = murs.map((m, i): Ouvrage | undefined => {
    const id = m.segment.murId ?? '';
    const siennes = ouvertures.filter((o) => o.segment === m.segment);
    const plage = (o: OuverturePlacee): Plage => ({ de: o.s - o.largeur / 2, a: o.s + o.largeur / 2 });
    const trous = siennes.filter((o) => pose(o) === 0).map(plage);
    if (m.segment.type !== 'libre' || (!bati.debout[id] && !trous.length)) return undefined;
    const faits = bati.debout[id] ?? [{ de: 0, a: m.longueur }];
    const occupes = [...faits, ...(bati.anciens?.[id] ?? []).flatMap((x) => x.plages), ...siennes.map(plage)];
    return { m, plages: sans(faits, trous), poses: siennes.filter((o) => pose(o)).map(plage), reste: manques(unir(occupes), m.longueur), graine: i };
  });
  const anciens = murs.flatMap((m, i) => (bati.anciens?.[m.segment.murId ?? ''] ?? []).map(({ mur, genre, plages }) => {
    const { genre: _genre, ...nu } = m.segment;
    const materiau = materiauMur(mur);
    return { m: { ...m, segment: { ...nu, mur, ...(genre && { genre }) }, materiau, epaisseur: materiau.epaisseur * (m.segment.genre === genre ? m.epaisseur / m.materiau.epaisseur || 1 : genre === 'muret' ? 0.6 : 1) }, plages, rang: i };
  }));
  return {
    pose, anciens,
    debout: (rang) => ouvrages[rang]?.plages,
    poteau: (p) => {
      let vieux: MurTrace | undefined;
      for (const [i, m] of murs.entries()) {
        const [x, y] = [p.p.x - m.segment.a.x, p.p.y - m.segment.a.y];
        const [s, d] = [x * Math.cos(m.angle) + y * Math.sin(m.angle), y * Math.cos(m.angle) - x * Math.sin(m.angle)];
        if (Math.abs(d) > PRES || s < -PRES || s > m.longueur + PRES) continue;
        const la = (plages: readonly Plage[]): boolean => plages.some((q) => s > q.de - 0.03 && s < q.a + 0.03);
        const o = ouvrages[i];
        if (!o || la(o.plages)) return p;
        if (s < PRES || s > m.longueur - PRES) vieux ??= anciens.find((a) => a.rang === i && la(a.plages))?.m;
      }
      if (!vieux) return null;
      const { taille, teinte } = vieux.materiau.poteau;
      return { ...p, taille: taille * (vieux.segment.genre === 'muret' ? 0.68 : 1), teinte, materiau: vieux.materiau, seul: false };
    },
    dessinerMur(ctx, m, rang, graine) {
      const o = ouvrages[rang];
      if (o) peindre(ctx, m, o.plages, o.poses, graine);
      else dessinerMur(ctx, m, graine);
    },
    dessinerAnciens(ctx) {
      for (const { m, plages, rang } of anciens) peindre(ctx, m, plages, ouvrages[rang]?.poses ?? [], rang * 5 + 3, false);
    },
    dessinerSabliere(ctx, m, rang, graine) {
      const o = ouvrages[rang];
      if (!o) return dessinerSabliere(ctx, m, graine);
      if (m.segment.genre !== 'poteaux') return;
      // La poutre se pose d'un poteau à l'autre, quand les deux sont debout.
      const pas = positionsPoteaux(m.longueur);
      const travees = pas.slice(1).map((a, i) => ({ de: pas[i]!, a })).filter((t) => o.plages.some((p) => p.de < t.de + 0.03 && p.a > t.a - 0.03));
      if (!travees.length) return;
      ctx.save();
      couper(ctx, m, unir(travees).map((t) => rectangle((t.de + t.a) / 2, 0, t.a - t.de, 0.4)));
      dessinerSabliere(ctx, m, graine);
      ctx.restore();
    },
    dessinerReste(ctx, graine) {
      ouvrages.forEach((o, i) => {
        if (!o) return;
        const en = (s: number, y = 0): Vec => ({ x: o.m.segment.a.x + Math.cos(o.m.angle) * s - Math.sin(o.m.angle) * y, y: o.m.segment.a.y + Math.sin(o.m.angle) * s + Math.cos(o.m.angle) * y });
        for (const p of o.reste) if (p.a - p.de > 0.2) tendre(ctx, [en(p.de), en(p.a)], graine + i * 23 + Math.round(p.de * 10));
        const { suite } = bati;
        if (suite && suite.murId === o.m.segment.murId) fournir(ctx, fourniture(o.m), en(Math.max(0.5, Math.min(o.m.longueur - 0.5, suite.s + suite.sens * 0.9)), Math.max(0.12, o.m.epaisseur / 2) + 0.42), o.m.angle, graine + 5);
      });
    },
  };
}
const fourniture = (m: MurTrace): Fourniture => (estMaconne(m.materiau.texture) ? 'pierres' : m.segment.genre === 'poteaux' ? 'perches' : m.materiau.texture === 'terre' ? 'terre' : 'planches');

/** Ne garde du dessin que ces formes, données le long du mur. */
function couper(ctx: Ctx, m: MurTrace, formes: readonly Vec[][]): void {
  ctx.beginPath();
  // Le chemin garde les points déjà placés : seul le repère est rendu.
  dansMur(ctx, m, () => {
    for (const f of formes) {
      f.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
    }
  });
  ctx.clip();
}
/** Arrachement : les lits du mur s'arrêtent en escalier, jamais au même endroit. `sens` : de quel côté la suite viendra. */
function arrachement(e: number, s: number, sens: 1 | -1, place: number, graine: number): Vec[] {
  const n = Math.max(2, Math.min(4, Math.round(e / 0.13)));
  return Array.from({ length: n }, (_, i): Vec[] => {
    const x = s - sens * Math.min(place * 0.5, 0.04 + (i % 2 ? 0.1 : 0) + 0.12 * hacher(graine, i));
    return [{ x, y: -e / 2 + (e * i) / n }, { x, y: -e / 2 + (e * (i + 1)) / n }];
  }).flat();
}
function peindre(ctx: Ctx, m: MurTrace, plages: readonly Plage[], poses: readonly Plage[], graine: number, brut = true): void {
  if (m.segment.genre === 'poteaux' || !plages.length) return;
  const e = m.epaisseur;
  const loin = e * 6 + 1;
  const bouts = plages.map((p, k) => {
    // Contre une porte posée, son cadre tient lieu de bout.
    const front = (s: number): boolean => s > 0.02 && s < m.longueur - 0.02 && !poses.some((q) => s > q.de - 0.03 && s < q.a + 0.03);
    const [d, f] = [front(p.de), front(p.a)];
    const g = graine + Math.round(p.de * 40) + k;
    const place = p.a - p.de;
    const debut = brut && d ? arrachement(e, p.de, -1, place, g) : null;
    const fin = brut && f ? arrachement(e, p.a, 1, place, Math.round(p.a * 40) + graine) : null;
    const [x0, x1] = [p.de <= 0.02 ? -loin : p.de, p.a >= m.longueur - 0.02 ? m.longueur + loin : p.a];
    const large = (l: Vec[] | null, x: number): Vec[] => (l ? [{ x: l[0]!.x, y: -loin }, ...l, { x: l[l.length - 1]!.x, y: loin }] : [{ x, y: -loin }, { x, y: loin }]);
    return { p, debut, fin, place, forme: [...large(debut, x0), ...large(fin, x1).reverse()] };
  });
  const maconne = estMaconne(m.materiau.texture);
  // Premier lit, plus bas, que les suivants n'ont pas encore couvert.
  dansMur(ctx, m, () => {
    for (const { p, debut, fin, place } of bouts) for (const [l, s, sens] of [[debut, p.de, -1], [fin, p.a, 1]] as const) if (l) {
      const x = s - sens * Math.min(place, 0.34);
      const base = rectangle((s + x) / 2, 0, Math.abs(s - x), e * 0.92);
      remplir(ctx, base, assombrir(m.materiau.teinte, maconne ? 0.2 : 0.34));
      const n = l.length / 2;
      for (let i = 1; i < n; i++) ligneEncre(ctx, { x, y: -e / 2 + (e * i) / n }, { x: s, y: -e / 2 + (e * i) / n }, { ep: TRAIT.fin, graine: graine + i, effile: false });
      contourEncre(ctx, base, { ep: TRAIT.moyen, graine });
    }
  });
  ctx.save();
  couper(ctx, m, bouts.map((b) => b.forme));
  dessinerMur(ctx, m, graine);
  ctx.restore();
  dansMur(ctx, m, () => {
    for (const { debut, fin } of bouts) for (const [l, sens] of [[debut, -1], [fin, 1]] as const) if (l) {
      polyligneEncre(ctx, l.map((p) => ({ x: p.x + sens * 0.03, y: p.y })), { ep: 0.06, graine, couleur: alpha(PALETTE.fondOmbre, 0.35) });
      polyligneEncre(ctx, l, { ep: TRAIT.moyen, graine });
    }
  });
}

/**
 * Le plan, avec les sols de ce qu'il était AVANT qu'on les change : à dessiner jusqu'à la fin de l'étape `sols` d'une maison finie. Ni
 * les murs ni les pièces ne changent ; une pièce née entre-temps garde son nouveau sol. Rend `plan` lui-même si rien ne diffère.
 */
export function avecSolsDe(plan: PlanMaison, avant: PlanMaison): PlanMaison {
  const parSalle = new Map([...avant.pieces.map((p) => [p.salle ?? p.id, p.sol] as const), ...(avant.salles ?? []).map((s) => [s.id, s.sol] as const)]);
  const vieux = <T extends { sol: string }>(x: T, id: string): T => {
    const sol = parSalle.get(id);
    return sol === undefined || sol === x.sol ? x : { ...x, sol };
  };
  const pieces = plan.pieces.map((p) => vieux(p, p.salle ?? p.id));
  const salles = plan.salles?.map((s) => vieux(s, s.id));
  const pareil = pieces.every((p, i) => p === plan.pieces[i]) && (salles ?? []).every((s, i) => s === plan.salles![i]);
  if (pareil && JSON.stringify(plan.dalles ?? []) === JSON.stringify(avant.dalles ?? [])) return plan;
  const { dalles: _dalles, ...reste } = plan;
  return { ...reste, pieces, ...(salles && { salles }), ...(avant.dalles?.length && { dalles: avant.dalles }) } as PlanMaison;
}
