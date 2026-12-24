import { ficheExterieur } from '../donnees/exterieur';
import type { EtatJeu, HabitudePortail, Portail, TracePose } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { type Numeros, numeros, oublierBattants } from './etat';
import { boite, croix, distance, estPoint, moins, projeter } from './geometrie';
import { boitePoint, elargir, tracesAutour } from './index-spatial';
import { placeLibre } from './places';
import { segmentsTrace } from './regles';
import { IMMOBILE, POSITION_ILLISIBLE, type ResultatDetaille, echec, surPlace } from './resultat';

/**
 * Portails des clôtures et des haies : un passage avec son battant, compté le long du tracé, qui suit donc sa clôture. Ouvert, fermé ou
 * barré, il vit dans `etat.portes` comme une porte (`portes.ts`).
 */

export const LARGEUR_PORTAIL = { min: 0.8, defaut: 1.6, max: 4 } as const;
/** Combien de dessins de portail : `modele` va de 0 à ce nombre exclu. */
export const MODELES_PORTAIL = 3;
export const RAISONS_PORTAIL = {
  introuvable: 'Ce portail n’existe plus.',
  cloture: 'Un portail se pose dans une clôture ou une haie.',
  place: 'Il n’y a pas assez de place sur cette clôture pour un portail.',
  habitude: 'Cette habitude n’existe pas.',
} as const;
/** Habitudes proposées au joueur, dans l'ordre. */
export const HABITUDES_PORTAIL: readonly { id: HabitudePortail; nom: string; phrase: string }[] = [
  { id: 'ouvert', nom: 'Toujours ouvert', phrase: 'Le portail reste ouvert, jour et nuit.' },
  { id: 'nuit', nom: 'Fermé la nuit', phrase: 'Le portail est barré du coucher au lever du soleil.' },
  { id: 'ferme', nom: 'Toujours fermé', phrase: 'Le portail reste fermé : on l’ouvre pour passer, et on le referme.' },
];
export const habitudePortail = (p: Portail): HabitudePortail => p.habitude ?? 'ouvert';

/** Ce qu'on dit quand des portails se sont posés tout seuls. */
export const direPortails = (n: number): string | undefined => (n > 1 ? `${n} portails sont posés dans les clôtures.` : n ? 'Un portail est posé dans la clôture.' : undefined);

/** Ce tracé peut-il porter un portail ? Une clôture, une haie, une palissade, un muret de jardin. */
export const acceptePortail = (type: string): boolean => { const f = ficheExterieur(type); return f?.mode === 'trace' && f.categorie === 'cloture'; };

type Ligne = Pick<TracePose, 'trace' | 'ferme'>;
export const longueurLigne = (t: Ligne): number => segmentsTrace(t).reduce((s, [a, b]) => s + distance(a, b), 0);
/** Point du tracé à `s` mètres de son départ. */
export function pointA(t: Ligne, s: number): Vec {
  let reste = Math.max(0, s);
  const l = segmentsTrace(t);
  for (const [i, [a, b]] of l.entries()) {
    const d = distance(a, b);
    if (reste <= d || i === l.length - 1) { const k = d ? Math.min(1, reste / d) : 0; return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }; }
    reste -= d;
  }
  return { ...t.trace[0]! };
}
/** Où, le long du tracé, se trouve le point le plus proche de `p`, et à quelle distance. */
function surLigne(t: Ligne, p: Vec): { s: number; d: number } {
  let [fait, mieux] = [0, { s: 0, d: Infinity }];
  for (const [a, b] of segmentsTrace(t)) {
    const [l, q] = [distance(a, b), projeter(p, a, b)];
    if (q.d < mieux.d - 1e-9) mieux = { s: fait + q.t * l, d: q.d };
    fait += l;
  }
  return mieux;
}

export interface PortailPlace {
  portail: Portail;
  /** Ses deux poteaux, dans le monde, dans le sens du tracé. */
  a: Vec;
  b: Vec;
}
export const portailsPlaces = (t: TracePose): PortailPlace[] => (t.portails ?? []).map((portail) => ({ portail, a: pointA(t, portail.ou - portail.largeur / 2), b: pointA(t, portail.ou + portail.largeur / 2) }));
/** Ce qui reste plein d'une clôture, entre ses portails : à dessiner, et à contourner. Sans portail, une seule ligne ; une boucle répète alors son départ. */
export function morceauxCloture(t: TracePose): Vec[][] {
  const total = longueurLigne(t);
  const trous = [...(t.portails ?? [])].map((p): [number, number] => [p.ou - p.largeur / 2, p.ou + p.largeur / 2]).sort((x, y) => x[0] - y[0]);
  const bornes: [number, number][] = [];
  let debut = 0;
  for (const [x, y] of trous) {
    if (x > debut + 1e-6) bornes.push([debut, x]);
    debut = Math.max(debut, y);
  }
  if (total > debut + 1e-6) bornes.push([debut, total]);
  return bornes.map(([x, y]) => {
    const res = [pointA(t, x)];
    let s = 0;
    for (const [a, b] of segmentsTrace(t)) {
      s += distance(a, b);
      if (s > x + 1e-6 && s < y - 1e-6) res.push({ x: b.x, y: b.y });
    }
    return [...res, pointA(t, y)];
  });
}

/** Le tracé avec ces portails, sans ceux qui ne tiennent plus sur sa longueur. */
export function avecPortails<T extends TracePose>(t: T, portails: readonly Portail[] = t.portails ?? []): T {
  const l = acceptePortail(t.type) ? longueurLigne(t) : 0;
  const bons = portails.filter((p) => p.ou - p.largeur / 2 > -1e-6 && p.ou + p.largeur / 2 < l + 1e-6);
  if (bons.length === (t.portails?.length ?? 0) && bons.every((p, i) => p === t.portails![i])) return t;
  const { portails: _avant, ...nu } = t;
  return (bons.length ? { ...nu, portails: bons } : nu) as T;
}
/** Les mêmes, quand le tracé change de sens. */
export const retourner = (t: TracePose): TracePose => ({ ...t, trace: [...t.trace].reverse(), ...(t.portails && { portails: t.portails.map((p) => ({ ...p, ou: longueurLigne(t) - p.ou })) }) });
/** Les mêmes, pour une copie. */
export const copierPortails = (t: TracePose, n: Numeros): TracePose => (t.portails ? { ...t, portails: t.portails.map((p) => ({ ...p, id: n.id('portail') })) } : t);

export function trouverPortail(etat: EtatJeu, id: string): { trace: TracePose; portail: Portail } | null {
  for (const trace of etat.traces) {
    const portail = trace.portails?.find((p) => p.id === id);
    if (portail) return { trace, portail };
  }
  return null;
}
const remplacer = (etat: EtatJeu, t: TracePose, n?: Numeros): EtatJeu => ({ ...etat, traces: etat.traces.map((x) => (x.id === t.id ? t : x)), ...(n && { compteur: n.compteur }) });
const cible = (t: TracePose) => ({ genre: 'trace', traceId: t.id }) as const;

/** Place libre la plus proche de `s`, à la largeur voulue ou un peu moins. */
export const placerPortail = (t: TracePose, s: number, largeur: number, sauf?: string): { s: number; largeur: number } | null => {
  const r = placeLibre(longueurLigne(t), (t.portails ?? []).filter((p) => p.id !== sauf).map((p): [number, number] => [p.ou, p.largeur]), s, largeur, LARGEUR_PORTAIL.min);
  return r && { s: r.s, largeur: Math.max(LARGEUR_PORTAIL.min, r.largeur) };
};
export const bornerLargeur = (l: number | undefined): number => (Number.isFinite(l) ? Math.max(LARGEUR_PORTAIL.min, Math.min(LARGEUR_PORTAIL.max, l!)) : LARGEUR_PORTAIL.defaut);
const bonModele = (m: number | undefined): number => (Number.isInteger(m) && m! >= 0 && m! < MODELES_PORTAIL ? m! : 0);

/** Pose un portail dans une clôture ou une haie, au plus près de `ou` : un point du monde, ou des mètres depuis le départ du tracé. */
export function poserPortail(etat: EtatJeu, demande: { traceId: string; ou: Vec | number; largeur?: number; modele?: number }): ResultatDetaille & { portailId?: string } {
  const t = etat.traces.find((x) => x.id === demande.traceId);
  if (!t || !acceptePortail(t.type)) return echec(RAISONS_PORTAIL.cloture);
  const { ou } = demande;
  if (typeof ou === 'number' ? !Number.isFinite(ou) : !estPoint(ou)) return echec(POSITION_ILLISIBLE);
  const place = placerPortail(t, typeof ou === 'number' ? ou : surLigne(t, ou).s, bornerLargeur(demande.largeur));
  if (!place) return echec(RAISONS_PORTAIL.place, [...t.trace]);
  const n = numeros(etat);
  const id = n.id('portail');
  return { ok: true, etat: remplacer(etat, { ...t, portails: [...(t.portails ?? []), { id, ou: place.s, largeur: place.largeur, modele: bonModele(demande.modele) }] }, n), cible: cible(t), portailId: id };
}
/** Fait glisser un portail le long de sa clôture. */
export function glisserPortail(etat: EtatJeu, portailId: string, point: Vec): ResultatDetaille {
  const x = trouverPortail(etat, portailId);
  if (!x) return echec(RAISONS_PORTAIL.introuvable);
  if (!estPoint(point)) return echec(POSITION_ILLISIBLE);
  const place = placerPortail(x.trace, surLigne(x.trace, point).s, x.portail.largeur, portailId);
  if (!place || (Math.abs(place.s - x.portail.ou) < IMMOBILE && Math.abs(place.largeur - x.portail.largeur) < IMMOBILE)) return surPlace(etat, cible(x.trace));
  return changer(etat, x, { ou: place.s, largeur: place.largeur });
}
const changer = (etat: EtatJeu, { trace, portail }: { trace: TracePose; portail: Portail }, choix: Partial<Portail>): ResultatDetaille =>
  ({ ok: true, etat: remplacer(etat, { ...trace, portails: trace.portails!.map((p) => (p === portail ? { ...p, ...choix } : p)) }), cible: cible(trace) });
/** Change la largeur ou le dessin d'un portail. */
export function changerPortail(etat: EtatJeu, portailId: string, choix: { largeur?: number; modele?: number }): ResultatDetaille {
  const x = trouverPortail(etat, portailId);
  if (!x) return echec(RAISONS_PORTAIL.introuvable);
  const place = choix.largeur === undefined ? { s: x.portail.ou, largeur: x.portail.largeur } : placerPortail(x.trace, x.portail.ou, bornerLargeur(choix.largeur), portailId);
  if (!place) return echec(RAISONS_PORTAIL.place);
  const modele = choix.modele === undefined ? x.portail.modele : bonModele(choix.modele);
  if (place.s === x.portail.ou && place.largeur === x.portail.largeur && modele === x.portail.modele) return surPlace(etat, cible(x.trace));
  return changer(etat, x, { ou: place.s, largeur: place.largeur, modele });
}
/** Règle quand un portail est ouvert. Ce qu'on avait fait à la main est oublié. */
export function reglerHabitudePortail(etat: EtatJeu, portailId: string, habitude: HabitudePortail): ResultatDetaille {
  const x = trouverPortail(etat, portailId);
  if (!x) return echec(RAISONS_PORTAIL.introuvable);
  if (!HABITUDES_PORTAIL.some((h) => h.id === habitude)) return echec(RAISONS_PORTAIL.habitude);
  const r = habitudePortail(x.portail) === habitude ? { ok: true as const, etat, cible: cible(x.trace) } : changer(etat, x, { habitude });
  if (!r.ok || !r.etat.portes?.[portailId]) return r;
  const { [portailId]: _avant, ...portes } = r.etat.portes;
  return { ...r, etat: { ...r.etat, portes } };
}
export function supprimerPortail(etat: EtatJeu, portailId: string): ResultatDetaille {
  const x = trouverPortail(etat, portailId);
  if (!x) return echec(RAISONS_PORTAIL.introuvable);
  return { ok: true, etat: oublierBattants(remplacer(etat, avecPortails(x.trace, x.trace.portails!.filter((p) => p !== x.portail)))), cible: cible(x.trace) };
}
/** Le portail sous le doigt, le plus proche, ou null. */
export function portailSous(etat: EtatJeu, point: Vec, tolerance: number): { portailId: string; traceId: string } | null {
  let mieux: { portailId: string; traceId: string } | null = null;
  let d = Math.max(0.15, tolerance);
  for (const t of tracesAutour(etat, elargir(boitePoint(point), d))) for (const { portail, a, b } of portailsPlaces(t)) {
    const e = projeter(point, a, b).d;
    if (e < d) [d, mieux] = [e, { portailId: portail.id, traceId: t.id }];
  }
  return mieux;
}

/** Un chemin passe de `x` à `y` (m le long de la clôture) là où est déjà ce portail : il s'élargit pour le couvrir aussi, s'il le peut. */
export function couvrir(t: TracePose, p: Portail, x: number, y: number): TracePose {
  // Au quart de mètre près, la grille des sols y est pour quelque chose.
  if (p.ou - p.largeur / 2 <= x + 0.25 && p.ou + p.largeur / 2 >= y - 0.25) return t;
  const [a, b] = [Math.min(x, p.ou - p.largeur / 2), Math.max(y, p.ou + p.largeur / 2)];
  if (b - a > LARGEUR_PORTAIL.max + 1e-6) return t;
  const place = placerPortail(t, (a + b) / 2, b - a, p.id);
  if (!place || place.largeur < b - a - 0.25 || Math.abs(place.s - (a + b) / 2) > 0.25) return t;
  return { ...t, portails: t.portails!.map((q) => (q === p ? { ...q, ou: place.s, largeur: place.largeur } : q)) };
}

/** Un chemin large de `largeur` va de `a` à `b` : un portail à chaque clôture qu'il traverse, sauf s'il y en a déjà un là. */
export function ouvrirClotures(etat: EtatJeu, a: Vec, b: Vec, largeur: number): { etat: EtatJeu; portails: string[] } {
  const portails: string[] = [];
  const n = numeros(etat);
  const chemin = moins(b, a);
  const long = Math.hypot(chemin.x, chemin.y);
  if (!long) return { etat, portails };
  const changes = new Map<string, TracePose>();
  for (const t0 of tracesAutour(etat, boite([a, b]))) {
    if (!acceptePortail(t0.type)) continue;
    let t = t0;
    let fait = 0;
    for (const [c, d] of segmentsTrace(t0)) {
      const u = moins(d, c);
      const l = Math.hypot(u.x, u.y);
      const k = croix(chemin, u);
      const debut = fait;
      fait += l;
      if (l < 1e-6 || Math.abs(k) < 1e-9) continue;
      const [x, y] = [croix(moins(c, a), u) / k, croix(moins(c, a), chemin) / k];
      if (x < 0 || x > 1 || y < 0 || y >= 1) continue;
      const s = debut + y * l;
      // De biais, il faut un passage plus large.
      const voulue = bornerLargeur(largeur / Math.max(0.3, Math.abs(k) / (long * l)));
      const deja = t.portails?.find((p) => Math.abs(p.ou - s) < (p.largeur + voulue) / 2);
      if (deja) {
        const avant = t;
        t = couvrir(t, deja, s - voulue / 2, s + voulue / 2);
        if (t !== avant || Math.abs(deja.ou - s) <= deja.largeur / 2) continue;
      }
      const place = placerPortail(t, s, voulue);
      if (!place || Math.abs(place.s - s) > Math.max(1, voulue / 2)) continue;
      const id = n.id('portail');
      portails.push(id);
      t = { ...t, portails: [...(t.portails ?? []), { id, ou: place.s, largeur: place.largeur, modele: 0 }] };
    }
    if (t !== t0) changes.set(t.id, t);
  }
  return changes.size ? { etat: { ...etat, traces: etat.traces.map((t) => changes.get(t.id) ?? t), compteur: n.compteur }, portails } : { etat, portails };
}

/** Les portails d'une sauvegarde qui sont lisibles ; `identifier` leur garde ou leur donne un identifiant. */
export function lirePortails(brut: unknown, identifier: (v: unknown) => string): Portail[] | null {
  if (!Array.isArray(brut)) return null;
  return (brut as unknown[]).flatMap((x): Portail[] => {
    const p = x as Partial<Record<keyof Portail, unknown>> | null;
    if (typeof p !== 'object' || p === null || !Number.isFinite(p.ou) || !Number.isFinite(p.largeur)) return [];
    const habitude = HABITUDES_PORTAIL.find((h) => h.id === p.habitude)?.id;
    return [{ id: identifier(p.id), ou: p.ou as number, largeur: bornerLargeur(p.largeur as number), modele: bonModele(p.modele as number), ...(habitude && { habitude }) }];
  });
}
