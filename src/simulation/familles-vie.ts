import { parPlace } from './meubles-riches';
import { JOURS_ANNEE } from '../carte/contrat';
import { type IdMetier, METIERS } from '../donnees/metiers';
import { DUREE_JOUR_S, type EtatJeu } from '../jeu/contrat';
import { climatDe, pieceSous, poseMonde } from '../modele';
import { contient, versMonde } from '../modele/geometrie';
import type { PlanMaison } from '../modele/plan';
import { graineTexte, hacher } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import type { Personne as Apparence } from '../rendu/personnages/apparence';
import type { OptionsPersonne } from '../rendu/personnages/dessin';
import { POSES, type Pose as PoseDessin } from '../rendu/personnages/poses';
import type { Objet, Role } from '../rendu/personnages/roles';
import { ALLURE } from './donnees/besoins';
import { AGES, CHANTIER_FAMILLE, REPOS_TOUS_LES } from './donnees/familles';
import type { Famille, Membre } from './familles-etat';
import { atelierDe } from './familles-maisons';
import { batiDeFamille } from './familles-union';
import { FINS } from './familles-plans';
import { batiDe } from './grille';
import type { Gens } from './lecture';
import { heuresDAbri } from './meteo';
import { MINUTES_JOUR, froideur, parEtat } from './monde';

/**
 * La journée d'une famille est une FORMULE : son emploi du temps, ses trajets, l'heure. Rien ne se calcule quand personne ne regarde, rien n'est retenu,
 * et regarder ne change jamais ce qui arrive. Chaque jour d'un membre est une suite de moments ; au début de chacun, il marche de l'endroit d'avant à
 * celui-ci, puis y reste. Ces promeneurs peuvent se croiser l'un à travers l'autre.
 */

/** Mètres par minute de jeu : la même allure que tout le monde. */
export const PAR_MINUTE = ALLURE / 60;
export const longueurDe = (l: readonly Vec[]): number => l.reduce((s, p, i) => (i ? s + Math.hypot(p.x - l[i - 1]!.x, p.y - l[i - 1]!.y) : 0), 0);
/** Où l'on est après `d` mètres de ce chemin, et vers où l'on regarde. */
export function surLeTrajet(l: readonly Vec[], d: number): { x: number; y: number; angle: number | null } {
  let reste = Math.max(0, d);
  for (let i = 1; i < l.length; i++) {
    const [a, b] = [l[i - 1]!, l[i]!];
    const n = Math.hypot(b.x - a.x, b.y - a.y);
    if (n < 1e-9) continue;
    if (reste <= n || i === l.length - 1) { const k = Math.min(1, reste / n); return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, angle: Math.atan2(b.y - a.y, b.x - a.x) }; }
    reste -= n;
  }
  const p = l[l.length - 1] ?? { x: 0, y: 0 };
  return { x: p.x, y: p.y, angle: null };
}

// ───────────── Les âges ─────────────

export const ageDe = (m: Pick<Membre, 'ne'>, pas: number): number => Math.max(0, Math.floor((pas - m.ne) / (JOURS_ANNEE * MINUTES_JOUR)));
const estAdulte = (m: Membre): boolean => m.metier !== undefined;

// ───────────── Les endroits, et comment on va de l'un à l'autre ─────────────

interface Endroit { p: Vec; ou: 'dedans' | 'cour' | 'loin'; /** Depuis l'entrée. */ chemin?: readonly Vec[]; angle?: number; vers?: Vec; /** Le lit. */ meubleId?: string }
interface Boite { x0: number; y0: number; x1: number; y1: number }
interface Chez {
  endroits: ReadonlyMap<string, Endroit>;
  entree: Vec;
  /** Devant la porte, puis derrière. */
  seuil?: readonly [Vec, Vec];
  maison?: Boite;
  plan?: PlanMaison;
}
const autour = (b: Boite, m: number): Boite => ({ x0: b.x0 - m, y0: b.y0 - m, x1: b.x1 + m, y1: b.y1 + m });
/** Ce trait droit passe-t-il dans ce rectangle ? */
function coupe(a: Vec, b: Vec, r: Boite): boolean {
  let [t0, t1] = [0, 1];
  for (const [p, d, lo, hi] of [[a.x, b.x - a.x, r.x0, r.x1], [a.y, b.y - a.y, r.y0, r.y1]] as const) {
    if (Math.abs(d) < 1e-9) { if (p <= lo || p >= hi) return false; continue; }
    const [u, v] = [(lo - p) / d, (hi - p) / d];
    [t0, t1] = [Math.max(t0, Math.min(u, v)), Math.min(t1, Math.max(u, v))];
    if (t0 >= t1) return false;
  }
  return true;
}
/** D'un point de la cour à un autre, sans traverser la maison : tout droit, ou par ses coins. */
export function contourner(a: Vec, b: Vec, maison?: Boite): Vec[] {
  if (!maison || !coupe(a, b, autour(maison, 0.3))) return [a, b];
  const [mur, r] = [autour(maison, 0.3), autour(maison, 0.55)];
  const coins: Vec[] = [{ x: r.x0, y: r.y0 }, { x: r.x1, y: r.y0 }, { x: r.x1, y: r.y1 }, { x: r.x0, y: r.y1 }];
  let mieux: Vec[] | null = null;
  // Un tour par la droite ou par la gauche, de un à trois coins.
  for (let i = 0; i < 4; i++) for (const sens of [1, 3]) for (let n = 1; n <= 3; n++) {
    const l = [a, ...Array.from({ length: n }, (_, k) => coins[(i + sens * k) % 4]!), b];
    if (l.some((p, k) => k > 0 && coupe(l[k - 1]!, p, mur))) continue;
    if (!mieux || longueurDe(l) < longueurDe(mieux)) mieux = l;
  }
  return mieux ?? [a, b];
}
const chezs = new WeakMap<Famille, Chez>();
function chezDe(etat: EtatJeu, f: Famille): Chez {
  const connu = chezs.get(f);
  if (connu) return connu;
  const e = new Map<string, Endroit>();
  let r: Chez;
  const { maison: h, terre } = f;
  if (h && terre?.parcelle) {
    const m = (x: number, y: number): Vec => versMonde(h, { x, y });
    const pts = h.pieces.flatMap((q) => q.contour);
    const coins = pts.map((q) => m(q.x, q.y));
    const boite = { x0: Math.min(...coins.map((q) => q.x)), y0: Math.min(...coins.map((q) => q.y)), x1: Math.max(...coins.map((q) => q.x)), y1: Math.max(...coins.map((q) => q.y)) };
    const porte = batiDe(h).portes[0]!;
    const seuil = [1, -1].map((s) => ({ x: porte.centre.x + porte.normale.x * 0.8 * s, y: porte.centre.y + porte.normale.y * 0.8 * s })) as [Vec, Vec];
    const p = terre.parcelle;
    /** Jamais dans les murs : au plus près, dehors. */
    const large = autour(boite, 0.6);
    const hors = (q: Vec): Vec => {
      if (q.x <= large.x0 || q.x >= large.x1 || q.y <= large.y0 || q.y >= large.y1) return q;
      const l = [{ x: large.x0, y: q.y }, { x: large.x1, y: q.y }, { x: q.x, y: large.y0 }, { x: q.x, y: large.y1 }].filter((x) => x.x > terre.parcelle!.x + 0.3 && x.x < terre.parcelle!.x + terre.parcelle!.l - 0.3 && x.y > terre.parcelle!.y + 0.3 && x.y < terre.parcelle!.y + terre.parcelle!.h - 0.3);
      return l.sort((a, b) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y))[0] ?? seuil[0];
    };
    const cour = (cle: string, q: Vec, vers?: Vec): void => void e.set(cle, { p: hors(q), ou: 'cour', ...(vers && { vers }) });
    const dedans = (cle: string, q: Vec, plus: Partial<Endroit> = {}): void => void e.set(cle, { p: q, ou: 'dedans', ...plus });
    const lits = (f.meubles ?? []).filter((x) => x.id.includes('/lit-')).flatMap(parPlace);
    f.membres.forEach((_, i) => {
      const l = lits[i] ?? lits[lits.length - 1];
      // Plus de monde que de lits : le dernier se serre au pied d'un autre.
      if (l) dedans(`lit:${i}`, m(l.x + (lits[i] ? 0 : 0.25), l.y), { angle: l.angle + h.angle, meubleId: l.id });
    });
    const feu = (f.meubles ?? []).find((x) => x.id.endsWith('/foyer'));
    const u = feu ?? { x: 1.5, y: 2.6 };
    f.membres.forEach((_, i) => { const a = -0.4 + i * 1.05; dedans(`feu:${i}`, m(Math.max(0.5, u.x + Math.cos(a) * 0.85), u.y + Math.sin(a) * 0.62), { vers: m(u.x, u.y) }); });
    const [potager, bois] = [f.exterieurs?.find((x) => x.type === 'potager'), f.exterieurs?.find((x) => x.type === 'bucher')];
    // Les endroits de la cour, gardés dans la parcelle.
    const dans = (q: Vec): Vec => ({ x: Math.max(p.x + 0.5, Math.min(p.x + p.l - 0.5, q.x)), y: Math.max(p.y + 0.5, Math.min(p.y + p.h - 0.5, q.y)) });
    const [cote, avant] = [versMonde({ x: 0, y: 0, angle: h.angle }, { x: 1, y: 0 }), versMonde({ x: 0, y: 0, angle: h.angle }, { x: 0, y: 1 })];
    const pas = (q: Vec, a: number, b: number): Vec => dans({ x: q.x + cote.x * a + avant.x * b, y: q.y + cote.y * a + avant.y * b });
    const jardin = potager ?? seuil[0];
    f.membres.forEach((_, i) => {
      cour(`potager:${i}`, pas(jardin, i % 2 ? 0.9 : -0.9, i % 3 ? 1.05 : -1.05), jardin);
      cour(`jeu:${i}`, pas(seuil[0], (i % 2 ? 1 : -1) * (1 + 0.5 * i), 0.9 + 0.3 * (i % 3)));
      cour(`jeu2:${i}`, pas(jardin, (i % 2 ? 1.5 : -1.5) + 0.2 * i, 1.1));
      cour(`charrette:${i}`, pas(jardin, (i % 2 ? 1 : -1) * (0.7 + 0.35 * i), -1.25), jardin);
      if (bois) cour(`tente:${i}`, { x: bois.x + ((i % 3) - 1) * 0.55, y: bois.y + (i > 2 ? 0.7 : -0.5) });
    });
    if (bois) cour('bois', dans({ x: bois.x + Math.sign(seuil[0].x - bois.x) * 1, y: bois.y + avant.y * 0.7 }), bois);
    // Devant son atelier, s'il en a un ; tourné vers lui.
    const atelier = atelierDe(f);
    if (atelier) cour('atelier', dans({ x: atelier.x, y: atelier.y + (atelier.type === 'metier_tisser' ? 1.35 : atelier.type === 'four_banal' ? 1.65 : atelier.type === 'four_potier' ? 1.35 : 0.95) }), atelier);
    cour('cour', pas(seuil[0], 0.5, 0.5));
    cour('seuil', seuil[0]);
    const entree = f.chemins?.['entree']?.[0] ?? seuil[0];
    r = { endroits: e, entree, seuil, maison: boite, plan: h };
  } else {
    // Dans une maison du joueur, tout se cherche dans la vraie grille, chaque nuit (`familles.ts`).
    const lits = etat.meubles.filter((x) => x.maisonId === terre?.maisonId && f.chemins?.[`lit:${x.id}`]).flatMap(parPlace);
    r = { endroits: e, entree: f.chemins?.['entree']?.[0] ?? f.sortie };
    f.membres.forEach((_, i) => {
      const l = lits[i];
      const c = l ? f.chemins![`lit:${l.id}`]! : f.chemins?.['sol'];
      if (l && c) { const q = poseMonde(etat, l); e.set(`lit:${i}`, { p: q, ou: 'dedans', chemin: [...c, q], angle: q.angle, meubleId: l.id }); } else if (c) { const q = c[c.length - 1]!; e.set(`lit:${i}`, { p: { x: q.x + 0.35 * ((i % 3) - 1), y: q.y + 0.3 * (i % 2) }, ou: 'dedans', chemin: c }); }
      for (const [cle, ici] of [['feu', f.chemins?.['feu'] ?? f.chemins?.['sol']], ['jeu', f.chemins?.['cour-1']], ['jeu2', f.chemins?.['cour-2']], ['potager', f.chemins?.['cour-2']]] as const) if (ici?.length) {
        const q = ici[ici.length - 1]!;
        e.set(`${cle}:${i}`, { p: { x: q.x + 0.4 * Math.cos(i * 2.1), y: q.y + 0.4 * Math.sin(i * 2.1) }, ou: cle === 'feu' ? 'dedans' : 'loin', chemin: ici });
      }
    });
    for (const [cle, de] of [['cour', 'cour-1'], ['seuil', 'cour-1'], ['bois', 'cour-2']] as const) { const ici = f.chemins?.[de]; if (ici?.length) e.set(cle, { p: ici[ici.length - 1]!, ou: 'loin', chemin: ici }); }
  }
  e.set('entree', { p: r.entree, ou: 'loin', chemin: [r.entree] });
  for (const cle of ['eau', 'chezToi', 'balade', 'four', 'courses']) {
    const c = f.chemins?.[cle];
    if (c?.length) f.membres.forEach((_, i) => { const q = c[c.length - 1]!; e.set(`${cle}:${i}`, { p: q, ou: 'loin', chemin: c }); });
  }
  chezs.set(f, r);
  return r;
}
/** D'un endroit à l'entrée de la parcelle, points compris, à l'envers. */
const versEntree = (c: Chez, a: Endroit): Vec[] => (a.chemin ? [a.p, ...[...a.chemin].reverse()] : a.ou === 'dedans' ? [a.p, c.seuil![1], ...contourner(c.seuil![0], c.entree, c.maison)] : contourner(a.p, c.entree, c.maison));
function route(c: Chez, a: Endroit, b: Endroit): Vec[] {
  if (!a.chemin && !b.chemin) {
    if (a.ou === 'dedans' && b.ou === 'dedans') return [a.p, b.p];
    if (a.ou === 'dedans') return [a.p, c.seuil![1], ...contourner(c.seuil![0], b.p, c.maison)];
    if (b.ou === 'dedans') return [...contourner(a.p, c.seuil![0], c.maison), c.seuil![1], b.p];
    return contourner(a.p, b.p, c.maison);
  }
  const [x, y] = [versEntree(c, a), versEntree(c, b)];
  // Les deux finissent à l'entrée : le bout qu'ils ont en commun ne se fait pas deux fois.
  while (x.length > 2 && y.length > 2 && Math.hypot(x[x.length - 2]!.x - y[y.length - 2]!.x, x[x.length - 2]!.y - y[y.length - 2]!.y) < 0.01) { x.pop(); y.pop(); }
  return [...x, ...y.reverse()];
}

// ───────────── L'emploi du temps ─────────────

interface Moment {
  /** Minute du jour. */
  a: number;
  ou: string;
  pose: PoseDessin;
  dit: string;
  /** Ce qu'il porte en venant ici. */
  porte?: Objet;
  /** On n'y va que si l'on a le temps d'en revenir : minutes à y passer. */
  sinon?: number;
}
/** Le geste d'un métier, devant chez soi, en attendant les ateliers. */
const AU_METIER: Readonly<Partial<Record<IdMetier, readonly [PoseDessin, string]>>> = {
  paysan: ['becher', 'Bêche son potager'], bucheron: ['bucheronner', 'Fend du bois'], boulanger: ['petrir', 'Pétrit la pâte'], tisserand: ['tisser', 'Tisse devant sa porte'], brodeur: ['tisser', 'Brode devant sa porte'], potier: ['petrir', 'Pétrit l’argile'],
  menuisier: ['scier', 'Scie des planches'], charpentier: ['scier', 'Taille une poutre'], meunier: ['petrir', 'Moud du blé'], brasseur: ['gacher_torchis', 'Brasse sa bière'], macon: ['tailler_pierre', 'Taille une pierre'], forgeron: ['marteler', 'Martèle une ferrure'],
};
/** Ce qu'il porte sur l'épaule ou dans les bras en allant payer. */
const CHARGES: Readonly<Partial<Record<IdMetier, Objet>>> = { paysan: 'sac', bucheron: 'fagot', boulanger: 'pains', tisserand: 'ballot', brodeur: 'ballot', potier: 'pot', menuisier: 'planche', charpentier: 'planche', macon: 'pierre', meunier: 'sac', brasseur: 'sac', forgeron: 'sac' };
const H = 60;
const A_LA_NOCE = 'Est de ta noce';
/** Le jour de la partie où le joueur se marie, ou s'est marié aujourd'hui. */
const jourDeNoce = (etat: EtatJeu): number | null => {
  const l = etat.simulation?.lignee;
  const pas = l?.noces?.pas ?? l?.fete?.pas;
  return pas === undefined ? null : (etat.horloge.jour ?? 0) + Math.floor((pas - etat.simulation!.pas + etat.horloge.heure * 60) / MINUTES_JOUR);
};
function journeeChezSoi(f: Famille, i: number, jour: number, age: number): Moment[] {
  const m = f.membres[i]!;
  const seul = f.membres.filter(estAdulte).length < 2;
  // Personne ne se lève tout à fait à la même heure.
  const d = Math.floor(hacher(f.numero * 131 + i, jour, 17) * 24);
  const repos = (jour + f.numero) % REPOS_TOUS_LES === 0;
  const feu = `feu:${i}`;
  const lit: Moment = { a: 0, ou: `lit:${i}`, pose: 'dormir_lit', dit: 'Dort' };
  const repas = (a: number): Moment => ({ a: a * H + (d % 8), ou: feu, pose: 'manger_debout', dit: 'Mange avec les siens' });
  const coucher = (a: number): Moment => ({ ...lit, a: a * H + d });
  // Tous les six jours, le père porte le loyer chez toi : son grain, ou son ouvrage.
  const loyer: Moment[] = i === 0 && f.compte?.verse === jour ? [{ a: 10.4 * H + d, ou: 'chezToi:0', pose: 'donner', dit: 'Apporte son loyer', porte: CHARGES[f.metier] ?? 'sac', sinon: 12 }] : [];
  // Un jour sur deux, la mère cuit le pain au four de tous.
  const four: Moment[] = i === (seul ? 0 : 1) && (jour + f.numero) % 2 === 1 ? [{ a: 9.4 * H + d, ou: `four:${i}`, pose: 'cuisiner', dit: 'Cuit son pain au four de tous', porte: 'panier', sinon: 25 }] : [];
  // Une fois tous les six jours, elle fait ses courses chez un voisin, ou chez toi.
  const courses: Moment[] = i === (seul ? 0 : 1) && f.compte ? [{ a: 9.9 * H + d, ou: `courses:${i}`, pose: 'parler', dit: 'Fait ses courses', porte: 'panier', sinon: 12 }] : [];
  // Un nourrisson reste au chaud ; un ancien garde le feu, et prend le soleil devant la porte.
  if (age < 3) return [{ a: 0, ou: `lit:${i}`, pose: 'dormir', dit: 'Dort dans ses langes' }];
  if (i > 1 && age >= AGES.vieux) return [lit, { a: 6.5 * H + d, ou: feu, pose: 'chauffer', dit: 'Garde le feu' }, { a: 9 * H + d, ou: `jeu:${i}`, pose: 'assis_sol', dit: 'Prend le soleil' }, repas(12), { a: 13.5 * H + d, ou: `jeu2:${i}`, pose: 'assis_sol', dit: 'Regarde jouer les petits' }, { a: 16.5 * H + d, ou: feu, pose: 'chauffer', dit: 'Garde le feu' }, repas(19), coucher(20.5)];
  if (repos) return estAdulte(m)
    ? [lit, { a: 6.5 * H + d, ou: feu, pose: 'chauffer', dit: 'Se chauffe près du feu' }, { a: 8.5 * H + d, ou: `balade:${i}`, pose: 'parler', dit: 'Se promène', sinon: 20 }, ...loyer, { a: 11.3 * H, ou: 'seuil', pose: 'attendre', dit: 'Prend l’air devant sa porte' }, repas(12), { a: 13.5 * H + d, ou: `chezToi:${i}`, pose: 'parler', dit: 'Vient aux nouvelles', sinon: 30 }, { a: 17.5 * H, ou: `jeu:${i}`, pose: 'assis_sol', dit: 'Se repose' }, repas(19.3), coucher(21)]
    : [lit, { a: 7.5 * H + d, ou: feu, pose: 'manger_debout', dit: 'Mange' }, { a: 9 * H + d, ou: `jeu:${i}`, pose: 'jouer', dit: 'Joue' }, repas(12), { a: 13 * H + d, ou: `jeu2:${i}`, pose: 'jouer', dit: 'Joue' }, repas(19.3), coucher(20.3)];
  const eau = (a: number): Moment[] => [{ a: a * H + d, ou: `eau:${i}`, pose: 'puiser', dit: 'Va chercher de l’eau', porte: 'seau_vide', sinon: 8 }];
  if (!estAdulte(m)) {
    const grand = age >= AGES.ado;
    return [
      lit, { a: 7 * H + d, ou: feu, pose: 'manger_debout', dit: 'Mange' }, ...(grand ? eau(7.8) : []), { a: (grand ? 10.5 : 8.3) * H + d, ou: `jeu:${i}`, pose: 'jouer', dit: 'Joue' },
      ...(grand ? [] : [{ a: 10 * H + d, ou: `potager:${i}`, pose: 'cueillir', dit: 'Aide au potager' } as const]), repas(12),
      { a: 13 * H + d, ou: `jeu2:${i}`, pose: 'jouer', dit: 'Joue' }, ...(grand ? [{ a: 15 * H + d, ou: 'bois', pose: 'cueillir', dit: 'Range du bois' } as const] : []), { a: 17 * H + d, ou: `jeu:${i}`, pose: 'jouer', dit: 'Joue' }, repas(19), coucher(20.3),
    ];
  }
  const [pose, dit] = AU_METIER[m.metier!] ?? ['parler', 'Travaille devant chez lui'];
  const atelier = m.metier === 'paysan' ? `potager:${i}` : m.metier === 'bucheron' ? 'bois' : atelierDe(f) ? 'atelier' : 'cour';
  // Un grand enfant y va le matin ; sans lui, c'est la mère.
  const vaALEau = !f.membres.some((x) => !estAdulte(x) && ageDe(x, jour * MINUTES_JOUR) >= AGES.ado);
  if (i === 0) return [
    lit, { a: 5.3 * H + d, ou: feu, pose: 'chauffer', dit: 'Rallume le feu' }, { a: 6.2 * H + d, ou: feu, pose: 'manger_debout', dit: 'Mange' }, { a: 7 * H + d, ou: atelier, pose, dit }, ...(seul ? eau(8.6) : []), ...four, ...courses, ...loyer, ...(loyer.length || four.length ? [{ a: 11.4 * H + d, ou: atelier, pose, dit }] : []), repas(12),
    { a: 13 * H + d, ou: atelier, pose, dit }, { a: 16.5 * H + d, ou: 'bois', pose: 'bucheronner', dit: 'Fend du bois pour le soir' }, { a: 18 * H + d, ou: `jeu:${i}`, pose: 'assis_sol', dit: 'Se repose devant chez lui' }, repas(19), coucher(21),
  ];
  return [
    lit, { a: 5.8 * H + d, ou: feu, pose: 'cuisiner', dit: 'Prépare le repas' }, ...(vaALEau ? eau(7) : []), { a: 8.8 * H + d, ou: `potager:${i}`, pose: 'becher', dit: 'Bêche le potager' }, ...four, ...courses, { a: 11 * H + d, ou: feu, pose: 'cuisiner', dit: 'Prépare le repas' }, repas(12),
    { a: 13.3 * H + d, ou: 'seuil', pose: 'petrir', dit: 'Lave le linge' }, { a: 15 * H + d, ou: `potager:${i}`, pose: 'cueillir', dit: 'Cueille au potager' }, { a: 17.6 * H + d, ou: feu, pose: 'cuisiner', dit: 'Prépare la soupe' }, repas(19), coucher(21),
  ];
}
/** Où en est leur maison : le rang de l'étape (0 à 9) et sa part faite. */
export function etapeDeLeurMaison(f: Famille): { rang: number; part: number } {
  const c = f.chantier!;
  const k = Math.min(1, c.fait / c.maison);
  const rang = k >= 1 - 1e-9 ? 9 : Math.max(0, FINS.findIndex((x) => k < x - 1e-9));
  const debut = rang ? FINS[rang - 1]! : 0;
  return { rang, part: FINS[rang]! > debut ? Math.max(0, Math.min(1, (k - debut) / (FINS[rang]! - debut))) : 1 };
}
const GESTES: readonly (readonly [PoseDessin, PoseDessin, string])[] = [
  ['marteler', 'marteler', 'Plante des piquets'], ['becher', 'becher', 'Creuse les fondations'], ['scier', 'marteler', 'Monte les murs'], ['marteler', 'scier', 'Monte les murs'], ['scier', 'marteler', 'Dresse la charpente'],
  ['marteler', 'scier', 'Couvre le toit'], ['marteler', 'scier', 'Couvre le toit'], ['scier', 'marteler', 'Pose la porte'], ['marteler', 'scier', 'Pose les volets'], ['becher', 'marteler', 'Tasse le sol'],
];
const JARDIN: Readonly<Record<(typeof CHANTIER_FAMILLE.jardin)[number], readonly [string, PoseDessin, string]>> = { potager: ['potager', 'becher', 'Trace le potager'], bois: ['bois', 'bucheronner', 'Range le tas de bois'], cloture: ['jeu', 'marteler', 'Plante la clôture'] };
/** Heures qu'ils ont déjà passées au chantier aujourd'hui, comptées comme `tenirFamilles` : à chaque heure ronde, une fois arrivés depuis une heure. */
const faitesAujourdhui = (f: Famille, pas0: number, jusqua: number): number =>
  CHANTIER_FAMILLE.journee.reduce((n, [de, a]) => { for (let h = de; h < a; h++) if ((h + 1) * H <= jusqua && pas0 + (h + 1) * H - f.depuis >= 60) n++; return n; }, 0);
/** Toute la journée est écrite dès le matin : ce qu'ils feront à chaque heure se déduit de ce qui était fait à l'aube, et rien ne change sous leurs pas. */
function journeeDeChantier(f: Famille, i: number, jour: number, pas0: number, minute: number): Moment[] {
  const m = f.membres[i]!;
  const c = f.chantier!;
  const aube = c.fait - faitesAujourdhui(f, pas0, Math.floor(minute / H) * H);
  const faitA = (a: number): number => aube + faitesAujourdhui(f, pas0, a);
  const finie = (a: number): boolean => faitA(a) >= c.maison - 1e-6;
  const d = Math.floor(hacher(f.numero * 131 + i, jour, 17) * 12);
  const coucher = (a: number): Moment => (faitA(a) >= c.couverte - 1e-6 ? { a, ou: `lit:${i}`, pose: finie(a) ? 'dormir_lit' : 'dormir', dit: finie(a) ? 'Dort' : 'Dort sous son toit tout neuf' } : { a, ou: `tente:${i}`, pose: 'dormir', dit: 'Dort sous la toile' });
  const repas = (a: number): Moment => { const t = a * H + (d % 8); return { a: t, ou: finie(t) ? `feu:${i}` : `charrette:${i}`, pose: 'manger_debout', dit: 'Mange avec les siens' }; };
  const soir: Moment[] = [repas(18.3), coucher(20.7 * H + d)];
  if (!estAdulte(m)) return [coucher(0), repas(7.2), { a: 8 * H + d, ou: `jeu:${i}`, pose: 'jouer', dit: 'Joue près du chantier' }, repas(12), { a: 13 * H + d, ou: `jeu2:${i}`, pose: 'jouer', dit: 'Joue près du chantier' }, ...soir];
  const heures: Moment[] = CHANTIER_FAMILLE.journee.flatMap(([de, a]) => Array.from({ length: a - de }, (_, k): Moment => {
    const h = de + k;
    const fait = faitA(h * H);
    if (finie(h * H)) {
      const [ou, pose, dit] = JARDIN[CHANTIER_FAMILLE.jardin[Math.min(2, Math.floor((fait - c.maison) / CHANTIER_FAMILLE.parJour + 1e-6))]!];
      return { a: h * H, ou: ou === 'bois' ? (i ? 'cour' : 'bois') : ou === 'jeu' ? `${k % 2 ? 'jeu2' : 'jeu'}:${i}` : `potager:${i}`, pose, dit };
    }
    const g = GESTES[etapeDeLeurMaison({ ...f, chantier: { ...c, fait } }).rang]!;
    return { a: h * H, ou: `mur:${Math.floor(hacher(f.numero * 131 + i, jour, h) * 1000)}`, pose: g[i % 2]! as PoseDessin, dit: g[2] };
  }));
  return [coucher(0), repas(6.2), ...heures.filter((x) => x.a < 12 * H), repas(12), ...heures.filter((x) => x.a >= 12 * H), ...soir];
}
/** Un point au pied de la maison, tout autour : `mur:<0..999>`. */
function auPied(c: Chez, cle: string): Endroit {
  const r = autour(c.maison!, 0.75);
  const [l, h] = [r.x1 - r.x0, r.y1 - r.y0];
  let d = (Number(cle.slice(4)) / 1000) * 2 * (l + h);
  const p = d < l ? { x: r.x0 + d, y: r.y0 } : (d -= l) < h ? { x: r.x1, y: r.y0 + d } : (d -= h) < l ? { x: r.x1 - d, y: r.y1 } : { x: r.x0, y: r.y1 - (d - l) };
  return { p, ou: 'cour', vers: { x: Math.max(c.maison!.x0, Math.min(c.maison!.x1, p.x)), y: Math.max(c.maison!.y0, Math.min(c.maison!.y1, p.y)) } };
}
/** Le gros temps du jour, en minutes ; null : aucun. */
export const orageDuJour = (etat: EtatJeu, jour: number, pas0: number): readonly [number, number] | null => {
  const { meteo, usure } = etat.simulation!;
  const h = meteo ? heuresDAbri({ etat, jour, sim: { pas: pas0, meteo, ...(usure && { usure }) } }) : null;
  return h && [h[0] * H, h[1] * H];
};
/** Sous l'orage, chacun rentre près du feu, ou sous la toile tant que leur toit n'est pas posé ; puis il reprend ce qu'il ferait à cette heure-là. */
function sousLOrage(l: readonly Moment[], [de, a]: readonly [number, number], i: number, abri: string): Moment[] {
  const dedans = (x: Moment): boolean => /^(lit|feu|tente):/.test(x.ou);
  // Un aller et retour déjà fini, ou manqué, ne se reprend pas.
  const la = (t: number): Moment | undefined => l.filter((x) => x.a <= t && x.sinon === undefined).at(-1);
  const [avant, apres] = [la(de), la(a)];
  const refuge: Moment = { a: de, ou: abri, pose: abri.startsWith('tente:') ? 'assis_sol' : 'chauffer', dit: 'S’abrite de l’orage' };
  return [
    ...l.filter((x) => x.a < de), ...(avant && dedans(avant) ? [] : [refuge]),
    // Ce qui se fait dedans se fait quand même ; ce qui se fait dehors attend.
    ...l.filter((x) => x.a >= de && x.a < a && x.sinon === undefined).map((x) => (dedans(x) ? x : { ...refuge, a: x.a })),
    ...(apres && !dedans(apres) ? [{ ...apres, a }] : []), ...l.filter((x) => x.a >= a),
  ];
}
interface Etape extends Moment { la: Endroit; /** Le chemin depuis l'étape d'avant, et le pas du jour où l'on arrive. */ chemin: readonly Vec[]; arrive: number }
const jours = new WeakMap<Famille, Map<string, readonly Etape[]>>();
/** La journée d'un membre, trajets compris. Gardée tant que la famille ne change pas. */
function journee(etat: EtatJeu, f: Famille, i: number, jour: number, pas0: number, minute: number): readonly Etape[] {
  let par = jours.get(f);
  if (!par) jours.set(f, (par = new Map()));
  const noce = jourDeNoce(etat) === jour;
  const orage = orageDuJour(etat, jour, pas0);
  const cle = `${i}/${jour}${noce ? '/noce' : ''}${orage ? `/${orage.join()}` : ''}`;
  const vu = par.get(cle);
  if (vu) return vu;
  const c = chezDe(etat, f);
  const trouver = (ou: string): Endroit | undefined => (ou.startsWith('mur:') ? auPied(c, ou) : c.endroits.get(ou));
  let l = f.etape === 'bati' ? journeeDeChantier(f, i, jour, pas0, minute) : journeeChezSoi(f, i, jour, ageDe(f.membres[i]!, pas0));
  // Le jour où ils arrivent, tout commence à l'entrée.
  const arrivee = f.trajet && f.depuis === f.trajet.fin ? f.trajet.fin - pas0 : -1;
  if (arrivee >= 0 && arrivee < MINUTES_JOUR) l = [{ a: 0, ou: 'entree', pose: 'attendre', dit: 'Découvre sa terre' }, ...l.filter((x) => x.a > arrivee + 10)];
  // Jour de noces chez le joueur : ceux qui n'habitent pas trop loin y vont l'après-midi.
  const fete = noce ? c.endroits.get(`chezToi:${i}`) : undefined;
  if (fete?.chemin && longueurDe(fete.chemin) / PAR_MINUTE < 120) l = [...l.filter((x) => x.a < 13.2 * H || x.a >= 18 * H), { a: 15 * H - longueurDe(fete.chemin) / PAR_MINUTE, ou: `chezToi:${i}`, pose: (['parler', 'boire', 'saluer'] as const)[(i + f.numero) % 3]!, dit: A_LA_NOCE }].sort((a, b) => a.a - b.a);
  // Un jour de noces, on reste à la fête.
  if (orage && !noce) { const abri = [`feu:${i}`, `lit:${i}`].find((x) => c.endroits.has(x)); const toile = f.etape === 'bati' && !!f.chantier && f.chantier.fait < f.chantier.couverte; if (toile || abri) l = sousLOrage(l, orage, i, toile ? `tente:${i}` : abri!); }
  const res: Etape[] = [];
  let avant: Endroit | null = null;
  for (let k = 0; k < l.length; k++) {
    const x = l[k]!;
    const la = trouver(x.ou);
    // Pas encore rendu à l'endroit d'avant : on n'ajoute pas un détour.
    if (!la || (x.sinon !== undefined && res.length && x.a < res[res.length - 1]!.arrive)) continue;
    const chemin: Vec[] = avant ? route(c, avant, la) : [la.p, la.p];
    const arrive = x.a + (avant ? longueurDe(chemin) / PAR_MINUTE : 0);
    if (x.sinon !== undefined) {
      const suivante = l.slice(k + 1).find((y) => y.sinon === undefined && trouver(y.ou));
      const retour = suivante && longueurDe(route(c, la, trouver(suivante.ou)!)) / PAR_MINUTE;
      if (!suivante || arrive + x.sinon > suivante.a) continue;
      // On repart assez tôt pour être là à l'heure ; au retour du puits, le seau est plein.
      res.push({ ...x, la, chemin, arrive });
      l = l.map((y) => (y === suivante ? { ...y, a: Math.max(arrive + x.sinon!, Math.min(y.a, Math.max(arrive + x.sinon!, y.a - retour!))), ...(x.porte === 'seau_vide' && { porte: 'seau' as const }) } : y));
    } else res.push({ ...x, la, chemin, arrive });
    avant = la;
  }
  if (par.size > 60) par.clear();
  par.set(cle, res);
  return res;
}

// ───────────── En chemin, tous ensemble ─────────────

/** La charrette derrière le père, puis les autres, deux par deux (m derrière lui). */
const CHARRETTE = 1.9;
const derriere = (i: number): number => (i ? 4.1 + Math.floor((i - 1) / 2) * 0.95 : 0);
const aCote = (i: number, n: number): number => (!i || (n % 2 === 0 && i === n - 1) ? 0 : i % 2 ? 0.45 : -0.45);
export interface VueCharretteFamille { id: string; x: number; y: number; angle: number; roule: boolean; chemin: number }

interface Instant { pas: number; heure: number; jour: number; minute: number; pas0: number }
const instantDe = (etat: EtatJeu): Instant => {
  const minute = etat.horloge.heure * 60;
  const fraction = minute - Math.floor(minute + 1e-6);
  const pas = etat.simulation!.pas + Math.max(0, fraction);
  return { pas, heure: etat.horloge.heure, jour: etat.horloge.jour ?? 0, minute, pas0: Math.round(etat.simulation!.pas - Math.floor(minute + 1e-6)) };
};
/** Mètres faits sur leur trajet à cet instant, et sa longueur. */
const avance = (f: Famille, pas: number): { d: number; tout: number } => { const tout = longueurDe(f.trajet!.points); return { tout, d: Math.max(0, Math.min(tout, (pas - f.trajet!.depuis) * PAR_MINUTE)) }; };
/** Au bout du chemin, on se range derrière le dernier point ; au départ, tout le monde part du premier. */
const surLeChemin = (l: readonly Vec[], d: number): { x: number; y: number; angle: number } => {
  if (d >= 0) { const q = surLeTrajet(l, d); return { ...q, angle: q.angle ?? Math.PI / 2 }; }
  const q = surLeTrajet(l, 0);
  const a = q.angle ?? Math.PI / 2;
  return { x: q.x + Math.cos(a) * d, y: q.y + Math.sin(a) * d, angle: a };
};
const enRoute = (f: Famille): boolean => f.etape === 'arrive' || f.etape === 'repart' || f.etape === 'emmenage';
/** L'orage est là, à cet instant. */
const orageEn = (etat: EtatJeu, t: Instant): boolean => { const o = orageDuJour(etat, t.jour, t.pas0); return !!o && t.minute >= o[0] && t.minute < o[1]; };
export const LEVER_FAMILLE = 6;
const nuitDehors = (heure: number): boolean => heure >= 21 || heure < LEVER_FAMILLE;

/** Leur charrette : tirée par le père, posée pendant qu'ils attendent, puis à côté du chantier jusqu'à la fin de la maison. */
export function charrettesDesFamilles(etat: EtatJeu): VueCharretteFamille[] {
  const l = etat.simulation?.familles?.familles;
  if (!l?.length || !etat.carte) return [];
  const t = instantDe(etat);
  return l.flatMap((f): VueCharretteFamille[] => {
    if (!f.fondateur && (enRoute(f) || f.etape === 'attend')) {
      if (!f.trajet) return [];
      const { d, tout } = avance(f, t.pas);
      return [{ id: f.id, ...surLeChemin(f.trajet.points, d - CHARRETTE), roule: enRoute(f) && d < tout, chemin: d }];
    }
    if (f.etape !== 'bati' || !f.chantier || f.chantier.fait >= f.chantier.maison) return [];
    const p = f.exterieurs?.find((x) => x.type === 'potager') ?? f.exterieurs?.[0];
    return p ? [{ id: f.id, x: p.x, y: p.y, angle: f.maison!.angle, roule: false, chemin: 0 }] : [];
  });
}
/** La toile du soir : à côté de la charrette tant qu'ils attendent, puis sur leur terre jusqu'à ce que le toit soit posé. */
export function tentesDesFamilles(etat: EtatJeu): { id: string; x: number; y: number; angle: number; graine: number }[] {
  const l = etat.simulation?.familles?.familles;
  if (!l?.length || !etat.carte) return [];
  const t = instantDe(etat);
  return l.flatMap((f) => {
    if (f.etape === 'attend' && !f.fondateur && f.trajet && (nuitDehors(t.heure) || orageEn(etat, t))) { const q = surLeChemin(f.trajet.points, longueurDe(f.trajet.points) - 4.9); return [{ id: f.id, ...q, graine: f.numero }]; }
    const c = f.chantier;
    const b = f.exterieurs?.find((x) => x.type === 'bucher');
    return f.etape === 'bati' && c && c.fait < c.couverte && b ? [{ id: f.id, x: b.x, y: b.y, angle: b.angle, graine: f.numero }] : [];
  });
}

// ───────────── Les gens, prêts à dessiner ─────────────

const ROLES: Readonly<Partial<Record<IdMetier, readonly [homme: Role, femme: Role]>>> = {
  paysan: ['paysan', 'paysanne'], bucheron: ['bucheron', 'paysanne'], boulanger: ['boulanger', 'boulanger'], tisserand: ['tailleur', 'tisserande'], brodeur: ['tailleur', 'tisserande'], potier: ['potier', 'potier'], menuisier: ['charpentier', 'charpentier'],
  charpentier: ['charpentier', 'charpentier'], macon: ['macon', 'macon'], meunier: ['meunier', 'meunier'], brasseur: ['tavernier', 'tavernier'], forgeron: ['forgeron', 'forgeron'],
};
/** Leur mise suit leur maison, et non la bourse du jour : on ne change pas d'habit à chaque marché. */
export const aisance = (f: Pick<Famille, 'bourse' | 'meubles' | 'compte'>): number => {
  if (!f.compte) return f.bourse >= 220 ? 3 : f.bourse >= 120 ? 2 : 1;
  const l = (f.meubles ?? []).filter((x) => x.id.includes('/lit-') && x.type !== 'paillasse').length;
  return Math.min(3, 1 + (l >= 2 || (f.compte.achats?.length ?? 0) >= 2 ? 1 : 0) + ((f.compte.achats?.length ?? 0) >= 5 ? 1 : 0));
};
const tenues = new Map<string, Apparence>();
/** Même personne, même objet : le dessin s'en sert pour la reconnaître. */
export function apparenceDuMembre(f: Pick<Famille, 'id' | 'bourse' | 'meubles' | 'compte'>, m: Membre, pas: number): Apparence {
  const age = ageDe(m, pas);
  const palier = age < 3 ? 'nourrisson' : age < 8 ? 'petit' : age < AGES.ado ? 'enfant' : age < AGES.adulte ? 'adolescent' : age < 50 ? 'adulte' : age < AGES.vieux ? 'grisonnant' : 'vieillard';
  const niveau = aisance(f);
  const cle = `${m.id}/${m.nom}/${m.sexe}/${m.metier ?? ''}/${palier}/${niveau}`;
  const connue = tenues.get(cle);
  if (connue) return connue;
  if (tenues.size > 2000) tenues.clear();
  const role: Role = age < AGES.ado ? 'enfant' : (m.metier && ROLES[m.metier]?.[m.sexe === 'femme' ? 1 : 0]) ?? (m.sexe === 'femme' ? 'paysanne' : 'paysan');
  const a: Apparence = { graine: graineTexte(`${m.id}/${m.nom}`), role, sexe: m.sexe, age: palier, ...(!m.metier || palier === 'adolescent' ? { civil: true, niveau } : { niveau }) };
  tenues.set(cle, a);
  return a;
}
const ECHELLE = 1.25;
const phaseDe = (pose: PoseDessin, metres: number | null, etat: EtatJeu, graine: number): number => {
  const p = POSES[pose];
  if (p.avance && metres !== null) return (metres / (p.avance * ECHELLE)) % 1;
  const secondes = (((etat.horloge.jour ?? 0) % 7) * 24 + etat.horloge.heure) * (DUREE_JOUR_S / 24) + (graine % 97) / 10;
  return (secondes / p.duree) % 1;
};
/** Chacun des membres de chaque famille, à cet instant : ce que `gens` ajoute à la suite des autres. */
export const gensDesFamilles = parEtat((etat: EtatJeu): readonly Gens[] => {
  const l = etat.simulation?.familles?.familles;
  if (!l?.length || !etat.carte) return [];
  const t = instantDe(etat);
  const hiver = froideur({ climat: climatDe(etat) }) > 0.3;
  const nuit = etat.horloge.heure >= 20 || etat.horloge.heure < 6 ? 1 : 0;
  // Un ouvrier qui attend la réponse travaille encore : lui seul se voit, parmi les gens du joueur.
  return l.flatMap((f) => (f.fondateur ? [] : f.membres).map((m, i) => unMembre(etat, t, hiver, nuit, f, m, i)));
});
/** Où sera ce membre dans tant de minutes, d'après sa journée ; et le chemin qui l'y mène d'ici sans traverser les murs. */
export function versSaJournee(etat: EtatJeu, f: Famille, i: number, de: Vec, dans: number): { points: readonly Vec[]; la: Gens } {
  const t = instantDe(etat);
  const plus = Math.min(dans, MINUTES_JOUR - 1 - t.minute);
  const la = unMembre(etat, { ...t, pas: t.pas + plus, minute: t.minute + plus, heure: (t.minute + plus) / 60 }, false, 0, f, f.membres[i]!, i);
  const c = chezDe(etat, f);
  // Rentré chez lui entre-temps : par la porte.
  return { la, points: la.lieu === 'dedans' && c.seuil ? [...contourner(de, c.seuil[0], c.maison), c.seuil[1], la] : contourner(de, la, c.maison) };
}
/** Les enfants du joueur vivent leur journée par les mêmes formules : `maisonnee-vie.ts`. */
export function gensDUneMaisonnee(etat: EtatJeu, f: Famille, visage: (m: Membre) => Apparence): Gens[] {
  const nuit = etat.horloge.heure >= 20 || etat.horloge.heure < 6 ? 1 : 0;
  return f.membres.map((m, i) => unMembre(etat, instantDe(etat), froideur({ climat: climatDe(etat) }) > 0.3, nuit, f, m, i, visage(m)));
}
function unMembre(etat: EtatJeu, t: Instant, hiver: boolean, nuit: 0 | 1, f: Famille, m: Membre, i: number, visage?: Apparence): Gens {
    const personne = visage ?? apparenceDuMembre(f, m, t.pas);
    let lit: string | undefined;
    let [x, y, angle, pose, dit, metres, porte, abri]: [number, number, number, PoseDessin, string, number | null, Objet | null, string | undefined] = [f.sortie.x, f.sortie.y, 0, 'attendre', '', null, null, undefined];
    if (enRoute(f) || f.etape === 'attend' || !f.terre) {
      const pts = f.trajet?.points ?? [f.sortie, f.sortie];
      const { d, tout } = f.trajet ? avance(f, t.pas) : { d: 0, tout: 0 };
      const q = surLeChemin(pts, d - derriere(i));
      const e = aCote(i, f.membres.length);
      [x, y, angle] = [q.x - Math.sin(q.angle) * e, q.y + Math.cos(q.angle) * e, q.angle];
      if (enRoute(f) && d < tout) [pose, dit, metres] = ['marcher', f.etape === 'arrive' ? 'Cherche une terre' : f.etape === 'repart' ? 'Reprend la route' : 'Va s’installer', d];
      else if (f.etape === 'attend' && nuitDehors(t.heure)) { [pose, dit] = ['dormir', 'Dort sous la toile']; if (i) abri = `${f.id}/tente`; }
      else if (f.etape === 'attend' && i && orageEn(etat, t)) { [pose, dit] = ['assis_sol', 'S’abrite sous la toile']; abri = `${f.id}/tente`; }
      else [pose, dit] = [i ? 'assis_sol' : 'attendre', i ? 'Attend près de la charrette' : 'Voudrait te parler'];
    } else {
      const j = journee(etat, f, i, t.jour, t.pas0, t.minute);
      let k = 0;
      while (k + 1 < j.length && j[k + 1]!.a <= t.minute) k++;
      const s = j[k];
      if (s) {
        const fait = (t.minute - s.a) * PAR_MINUTE;
        const tout = longueurDe(s.chemin);
        if (k && fait < tout) {
          const q = surLeTrajet(s.chemin, fait);
          [x, y, angle, pose, dit, metres] = [q.x, q.y, q.angle ?? 0, 'marcher', s.pose === 'dormir_lit' || s.pose === 'dormir' ? 'Va se coucher' : s.porte === 'seau' ? 'Rapporte de l’eau' : s.dit, fait];
          if (s.porte) [pose, porte] = ['porter', s.porte];
        } else {
          [x, y, pose, dit] = [s.la.p.x, s.la.p.y, s.pose, s.dit];
          const v = s.la.vers;
          angle = s.la.angle ?? (v && Math.hypot(v.x - x, v.y - y) > 0.05 ? Math.atan2(v.y - y, v.x - x) : s.chemin.length > 1 ? (surLeTrajet(s.chemin, tout).angle ?? Math.PI / 2) : Math.PI / 2);
          // Un enfant qui joue court en rond : un petit tour, qui naît et s'éteint sur place.
          if (pose === 'jouer') {
            const fin = j[k + 1]?.a ?? MINUTES_JOUR;
            const r = 0.7 * Math.max(0, Math.min(1, (t.minute - s.arrive) / 4, (fin - t.minute) / 4));
            const tour = (t.minute * 20) / 60 / 0.75 + i;
            [x, y, angle] = [x + Math.cos(tour) * r, y + Math.sin(tour) * r, tour + Math.PI / 2];
            [pose, porte, metres] = r > 0.3 ? ['courir', personne.age === 'enfant' || personne.age === 'petit' ? 'cerceau' : null, tour * r] : ['attendre', null, null];
          }
          if (pose === 'dormir_lit') { lit = s.la.meubleId; if (!lit) pose = 'dormir'; }
          if (s.ou.startsWith('tente:')) abri = `${f.id}/tente`;
          if (s.dit === A_LA_NOCE) { x += 1.5 * Math.cos(f.numero * 1.9); y += 1.5 * Math.sin(f.numero * 1.9); }
          if (s.ou.startsWith('chezToi:') || s.ou.startsWith('balade:') || s.ou.startsWith('eau:') || s.ou.startsWith('four:') || s.ou.startsWith('courses:')) { x += 0.55 * Math.cos(i * 2.4); y += 0.55 * Math.sin(i * 2.4); }
        }
      }
    }
    const h = f.maison && batiDeFamille(f).maison;
    const chez = h ? (h.pieces.some((p) => contient(p.contour.map((c) => versMonde(h, c)), { x, y })) ? h.id : null) : f.terre?.maisonId ? (pieceSous(etat, { x, y })?.maison.id ?? null) : null;
    const dessin: OptionsPersonne = {
      x, y, angle, pose, phase: phaseDe(pose, metres, etat, personne.graine), nuit, ...(hiver && { hiver: true }), ...((pose === 'porter' || pose === 'marcher' || pose === 'courir') && { objetPorte: porte }), ...((pose === 'dormir_lit' || pose === 'dormir') && { teteNue: true }),
    };
    const fiche = m.metier && METIERS[m.metier];
    const metier = fiche ? (m.sexe === 'femme' ? (fiche.elle ?? fiche.nom) : (fiche.lui ?? fiche.nom)) : ageDe(m, t.pas) < AGES.ado ? 'enfant' : 'jeune';
    return {
      id: m.id, nom: `${m.nom} ${f.nom}`, statut: 'libre', vocation: m.metier ?? 'paysan', ordres: [], consignes: [], enAttente: false, aPortee: false, x, y, angle, porte: {}, personne, dessin,
      pose: metres !== null && dit !== 'Joue' && dit !== 'Joue près du chantier' ? 'marche' : pose === 'dormir_lit' || pose === 'dormir' ? 'dort' : pose === 'manger_debout' ? 'mange' : pose === 'assis_sol' ? 'se_repose' : 'debout',
      metier: metier.charAt(0).toUpperCase() + metier.slice(1), phrase: dit, lieu: chez ? 'dedans' : 'dehors', ...(chez && { maisonId: chez }), ...(abri && { abri }), ...(lit && { meubleId: lit }), famille: f.id,
    };
}
/** Les portes qu'un membre passe à cet instant, et les volets de leurs maisons que la famille endormie a fermés : pour `avecFamilles`. */
export const portesTenues = parEtat((etat: EtatJeu): { portes: readonly string[]; fermes: readonly string[]; ouverts: readonly string[] } => {
  const l = etat.simulation?.familles?.familles ?? [];
  if (!l.length) return { portes: [], fermes: [], ouverts: [] };
  const vus = gensDesFamilles(etat);
  const [portes, fermes, ouverts]: [string[], string[], string[]] = [[], [], []];
  for (const f of l) {
    const h = f.maison ? batiDeFamille(f).maison : etat.maisons.find((x) => x.id === f.terre?.maisonId);
    if (!h || (f.etape !== 'installee' && f.etape !== 'bati')) continue;
    const siens = vus.filter((g) => g.famille === f.id);
    for (const p of batiDe(h).portes) if (siens.some((g) => g.pose === 'marche' && Math.hypot(g.x - p.centre.x, g.y - p.centre.y) < 0.75)) portes.push(p.id);
    if (f.maison) for (const o of f.maison.ouvertures) if (o.type === 'fenetre') (siens.every((g) => g.pose === 'dort') ? fermes : ouverts).push(o.id);
  }
  return { portes, fermes, ouverts };
});
/** Leurs ateliers, au travail tant que quelqu'un s'y tient : le four fume, la meule tourne. */
export const ateliersDesFamilles = parEtat((etat: EtatJeu): readonly { id: string; type: string; dehors: boolean; au: boolean }[] => {
  const l = etat.simulation?.familles?.familles;
  if (!l?.length || !etat.carte) return [];
  const t = instantDe(etat);
  return l.flatMap((f) => {
    const a = f.etape === 'installee' && f.maison && f.terre?.parcelle ? atelierDe(f) : undefined;
    if (!a) return [];
    const j = journee(etat, f, 0, t.jour, t.pas0, t.minute);
    const s = j.filter((x) => x.a <= t.minute).at(-1);
    return [{ id: a.id, type: a.type, dehors: !!f.exterieurs?.some((x) => x.id === a.id), au: s?.ou === 'atelier' && t.minute >= s.arrive }];
  });
});
const planches = new WeakMap<Famille, { x: number; y: number; angle: number } | null>();
/** Où tient une planche de vente : contre le mur, à côté de la porte, là où rien n'est posé. */
export function placeDeLaPlanche(etat: EtatJeu, f: Famille): { x: number; y: number; angle: number } | null {
  const vu = planches.get(f);
  if (vu !== undefined) return vu;
  let res: { x: number; y: number; angle: number } | null = null;
  const p = f.terre?.parcelle;
  if (f.maison && p) {
    const porte = batiDe(f.maison).portes[0]!;
    const seuil = chezDe(etat, f).endroits.get('seuil')!.p;
    const s = (seuil.x - porte.centre.x) * porte.normale.x + (seuil.y - porte.centre.y) * porte.normale.y > 0 ? 1 : -1;
    const n = { x: porte.normale.x * s, y: porte.normale.y * s };
    const choses = [...(f.exterieurs ?? []), ...(f.meubles ?? []).filter((x) => x.maisonId === null)];
    for (const cote of [1.35, -1.35, 1.7, -1.7, 2.1, -2.1]) {
      const q = { x: porte.centre.x + n.x * 0.62 - n.y * cote, y: porte.centre.y + n.y * 0.62 + n.x * cote };
      if (q.x < p.x + 0.6 || q.y < p.y + 0.4 || q.x > p.x + p.l - 0.6 || q.y > p.y + p.h - 0.4) continue;
      if (choses.some((x) => Math.hypot(x.x - q.x, x.y - q.y) < 1.25)) continue;
      res = { ...q, angle: Math.atan2(n.y, n.x) - Math.PI / 2 };
      break;
    }
  }
  planches.set(f, res);
  return res;
}
/** Leurs foyers éteints : quand tout le monde dort, et l'été hors des repas. */
export function foyersDesFamilles(etat: EtatJeu): { id: string; allume: boolean }[] {
  const h = etat.horloge.heure;
  const allume = (h >= 5.2 && h < 8) || (h >= 10.8 && h < 13) || (h >= 17.5 && h < 21);
  return (etat.simulation?.familles?.familles ?? []).flatMap((f) => batiDeFamille(f).meubles.filter((m) => m.id.endsWith('/foyer')).map((m) => ({ id: m.id, allume })));
}
