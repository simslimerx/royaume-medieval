import { MURS, SOLS } from '../donnees/materiaux';
import type { Vec } from '../rendu/contrat';
import { enEtage, estNiveau } from './etages-maison';
import { estPoint } from './geometrie';
import type { Numeroteur } from './graphe';
import { type Coin, type EtageMaison, FORMES_LIAISON, type Liaison, type Lucarne, type Mur, type Ouverture, type PlanMaison, type PlanMurs, SANS_SOL, type Salle, type SalleOuverte, placerOuvertures } from './plan';
import { coderMasque, decoderMasque } from './masque';
import { accorder } from './pont';
import { type Carreaux, lireCarreaux, partager } from './sols-dedans';
import { PORTILLON_DEVENU, erreurStyle, estPortillon, porteOrdinaire } from './styles';

/**
 * Une maison faite de murs, écrite et relue. On n'écrit que ce qui fait foi : coins, murs, salles, ouvertures. Les pièces se
 * recalculent à la lecture, à l'identique.
 */
type Brut = Record<string, unknown>;
const estObjet = (v: unknown): v is Brut => typeof v === 'object' && v !== null && !Array.isArray(v);
const liste = (v: unknown): Brut[] => (Array.isArray(v) ? v.filter(estObjet) : []);

/** Ce qu'on écrit d'une maison (ou d'un plan) faite de murs. */
export function ecrireMurs<T extends Pick<PlanMaison, 'pieces' | 'ouvertures'>>(m: T): Omit<T, 'pieces'> {
  const { pieces: _pieces, ...reste } = m;
  const { dalles, etages } = m as Partial<PlanMaison>;
  return {
    ...reste, ouvertures: m.ouvertures.map(({ cote: _cote, position: _position, ...o }) => o),
    ...(dalles && { dalles: dalles.map(({ cases, ...d }) => ({ ...d, largeur: cases.largeur, hauteur: cases.hauteur, cases: coderMasque(cases) })) }),
    ...(etages && { etages: etages.map(ecrireMurs) }),
  } as unknown as Omit<T, 'pieces'>;
}

export interface OptionsLecture {
  /** Identifiant valable pour ce qu'on lit : le sien, ou un neuf s'il manque ou s'il est déjà pris. */
  identifier(brut: unknown, genre: string): string;
  neuf: Numeroteur;
  reparer(phrase: string): void;
  /** Coin acceptable (dans le terrain). */
  bonCoin?(c: Vec): boolean;
}
const ABIMES = 'Des murs abîmés ont été réparés.';

/** Cases de sol peint d'une maison ; null si quelque chose n'y est pas lisible (et rien n'est gardé). */
function lireDalles(brut: unknown): Carreaux | null {
  if (!Array.isArray(brut)) return null;
  const res: Carreaux = new Map();
  for (const d of brut as unknown[]) {
    if (!estObjet(d)) return null;
    const { sol, x, y, largeur, hauteur } = d;
    const entier = (v: unknown, max: number): v is number => Number.isInteger(v) && Math.abs(v as number) <= max;
    if (typeof sol !== 'string' || !Object.hasOwn(SOLS, sol) || !entier(x, 4000) || !entier(y, 4000) || !entier(largeur, 2000) || !entier(hauteur, 2000)) return null;
    const cases = decoderMasque(d['cases'], largeur, hauteur);
    if (!cases) return null;
    for (const [k, v] of lireCarreaux([{ sol, x, y, cases }])) if (!res.has(k)) res.set(k, v);
  }
  return res;
}

/** Étages, échelles et lucarnes. Une maison qui n'en a pas est rendue telle quelle. */
function lireHauts(plan: PlanMurs, b: Brut, o: OptionsLecture): PlanMurs {
  const abime = (): null => (o.reparer('Un étage abîmé a été réparé.'), null);
  const vus = new Set<number>();
  const etages = liste(b['etages']).flatMap((e): EtageMaison[] => {
    const n = e['n'];
    if (!estNiveau(n) || vus.has(n)) return (abime(), []);
    const { bonCoin: _b, ...sansBornes } = o;
    const lu = lireUnNiveau({ id: plan.id, x: plan.x, y: plan.y, angle: plan.angle, toit: plan.toit, graine: plan.graine }, e, n < 0 ? o : sansBornes);
    if (!lu) return (abime(), []);
    vus.add(n);
    // « Aucune fenêtre au sous-sol. »
    const sombres = n < 0 ? lu.ouvertures.filter((x) => x.type !== 'fenetre') : lu.ouvertures;
    if (sombres.length !== lu.ouvertures.length) abime();
    return [enEtage(n, { ...lu, ouvertures: sombres })];
  }).sort((x, y) => x.n - y.n);
  const fini = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  const place = (x: Brut, genre: string): { id: string; x: number; y: number; angle: number } | null => (estPoint(x) && typeof x['id'] === 'string' ? { id: o.identifier(x['id'], genre), x: x.x, y: x.y, angle: fini(x['angle']) ? x['angle'] : 0 } : abime());
  const la = (v: unknown): v is number => v === 0 || estNiveau(v);
  const liaisons = liste(b['liaisons']).flatMap((x): Liaison[] => {
    const { forme, de, vers, richesse } = x;
    if (!FORMES_LIAISON.includes(forme as Liaison['forme']) || !la(de) || !la(vers) || de >= vers) return (abime(), []);
    const p = place(x, 'liaison');
    return p ? [{ ...p, forme: forme as Liaison['forme'], de, vers, richesse: fini(richesse) ? Math.max(1, Math.min(9, Math.round(richesse))) : 1, ...(x['double'] === true && forme !== 'echelle' && { double: true as const }), ...(x['dehors'] === true && { dehors: true as const }) }] : [];
  });
  const lucarnes = liste(b['lucarnes']).flatMap((x): Lucarne[] => { const p = place(x, 'lucarne'); return p ? [{ ...p, modele: Number.isInteger(x['modele']) && (x['modele'] as number) >= 0 ? (x['modele'] as number) : 0 }] : []; });
  return etages.length || liaisons.length || lucarnes.length ? { ...plan, ...(etages.length && { etages }), ...(liaisons.length && { liaisons }), ...(lucarnes.length && { lucarnes }) } : plan;
}

/** Relit les murs de `b` dans `base`, avec ses étages. Null s'il n'en reste aucun. Ne lève jamais d'erreur. */
export function lireMurs(base: Omit<PlanMaison, 'pieces' | 'ouvertures'>, b: Brut, o: OptionsLecture): PlanMurs | null {
  const bas = lireUnNiveau(base, b, o);
  return bas && lireHauts(bas, b, o);
}
function lireUnNiveau(base: Omit<PlanMaison, 'pieces' | 'ouvertures'>, b: Brut, { identifier, neuf, reparer, bonCoin }: OptionsLecture): PlanMurs | null {
  // Les références du fichier passent par ces tables : un identifiant refait reste relié aux bons murs.
  const table = <T extends { id: string }>(brutes: readonly Brut[], genre: string, faire: (x: Brut, id: () => string) => T | null): Map<string, T> => {
    const res = new Map<string, T>();
    for (const x of brutes) {
      const cle = typeof x['id'] === 'string' ? x['id'] : '';
      const t = !cle || res.has(cle) ? null : faire(x, () => identifier(cle, genre));
      if (t) res.set(cle, t);
      else reparer(ABIMES);
    }
    return res;
  };
  const coins = table(liste(b['coins']), 'coin', (x, id): Coin | null => (estPoint(x) && (!bonCoin || bonCoin(x)) ? { id: id(), x: x.x, y: x.y, ...(x['voulu'] === true && { voulu: true }) } : null));
  const coinDe = (v: unknown): string | undefined => (typeof v === 'string' ? coins.get(v)?.id : undefined);
  const murs = table(liste(b['murs']), 'mur', (x, id): Mur | null => {
    const [p, q] = [coinDe(x['a']), coinDe(x['b'])];
    if (!p || !q || p === q) return null;
    const materiau = typeof x['materiau'] === 'string' && Object.hasOwn(MURS, x['materiau']) ? x['materiau'] : null;
    if (!materiau) reparer('Un matériau de mur inconnu a été remplacé par du bois.');
    const genre = x['genre'];
    return { id: id(), a: p, b: q, materiau: materiau ?? 'bois', ...((genre === 'muret' || genre === 'poteaux') && { genre }) };
  });
  if (!murs.size) return null;

  const ouvertures = [...table(liste(b['ouvertures']), 'ouverture', (x, id): Ouverture | null => {
    const mur = typeof x['murId'] === 'string' ? murs.get(x['murId']) : undefined;
    const { type, surMur, largeur } = x;
    if (!mur || mur.genre === 'poteaux' || (type !== 'porte' && type !== 'fenetre') || typeof surMur !== 'number' || !(surMur >= 0 && surMur <= 1)) return null;
    const lu = x['style'];
    const egare = type === 'porte' && typeof lu === 'string' && estPortillon(lu) && mur.genre !== 'muret';
    if (egare) reparer(PORTILLON_DEVENU);
    const style = egare ? porteOrdinaire(lu) : lu;
    const bonStyle = typeof style === 'string' && !erreurStyle(type, style, true);
    if (style !== undefined && !bonStyle) reparer('Un style de porte ou de fenêtre inconnu a été retiré.');
    return {
      id: id(), type, pieceId: typeof x['pieceId'] === 'string' ? x['pieceId'] : '', cote: 0, position: 0, largeur: typeof largeur === 'number' && Number.isFinite(largeur) ? Math.max(0.25, Math.min(3, largeur)) : 0.9,
      ...(bonStyle && { style }), ...(type === 'porte' && x['libre'] === true && { libre: true as const }), murId: mur.id, surMur,
    };
  }).values()];

  const solDe = (v: unknown): string => {
    if (v === SANS_SOL || (typeof v === 'string' && Object.hasOwn(SOLS, v))) return v;
    reparer('Un sol inconnu a été remplacé par de la terre battue.');
    return 'terre_battue';
  };
  const parId = new Map([...murs.values()].map((m) => [m.id, m]));
  const salles = [...table(liste(b['salles']), 'piece', (x, id): Salle | null => {
    const tour = Array.isArray(x['murs']) ? x['murs'].map((m) => (typeof m === 'string' ? murs.get(m)?.id : undefined)) : [];
    const depart = coinDe(x['depart']);
    // Le tour doit se suivre de mur en mur, et revenir au départ.
    let ici = depart;
    for (const m of tour) {
      const mur = m === undefined ? undefined : parId.get(m);
      ici = mur && (mur.a === ici ? mur.b : mur.b === ici ? mur.a : undefined);
    }
    if (!depart || tour.length < 3 || ici !== depart) return null;
    return { id: id(), sol: solDe(x['sol']), ...(x['cour'] === true && { cour: true }), depart, ...(x['envers'] === true && { envers: true }), murs: tour as string[] };
  }).values()];
  const souvenirs = [...table(liste(b['souvenirs']), 'piece', (x, id): SalleOuverte | null => {
    const contour = (Array.isArray(x['contour']) ? x['contour'] : []).filter(estPoint).map(({ x: u, y: v }) => ({ x: u, y: v }));
    return contour.length > 2 ? { id: id(), sol: solDe(x['sol']), contour } : null;
  }).values()];

  const lu: PlanMurs = { ...base, coins: [...coins.values()], murs: [...murs.values()], salles, ouvertures, pieces: [], ...(souvenirs.length && { souvenirs }) };
  const net = accorder(lu, neuf);
  if (net.coins.length !== lu.coins.length || net.murs.length !== lu.murs.length || net.salles.length !== salles.length || net.salles.some((s, i) => s.id !== salles[i]!.id)) reparer(ABIMES);
  const placees = new Set(placerOuvertures(net).map((o) => o.ouverture));
  let fini = net;
  if (placees.size !== net.ouvertures.length) {
    reparer('Une porte ou une fenêtre sans mur a été retirée.');
    fini = { ...net, ouvertures: net.ouvertures.filter((o) => placees.has(o)) };
  }
  if (b['dalles'] === undefined) return fini;
  const carreaux = lireDalles(b['dalles']);
  const { maisons, reste } = partager([fini], carreaux ?? new Map());
  if (!carreaux || reste.size) reparer('Un sol peint abîmé a été réparé.');
  return maisons[0]!;
}
