import { solEn } from '../carte/lecture';
import type { IdRessource } from '../donnees/ressources';
import type { Carte, Gisement, Sauvage } from '../carte/contrat';
import { ficheExterieur } from '../donnees/exterieur';
import type { EtatJeu, ExterieurPose } from '../jeu/contrat';
import { carteDe, climatDe, constructible, estBuisson, estDecouvert, jourDe, sauvageDe } from '../modele';
import { ageDe } from '../modele/croissance';
import { objetsAutour, parIdentifiant } from '../modele/index-spatial';
import { sauvagesPres } from '../modele/monde';
import { hacher } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import { estFait } from './bati';
import { estDeFamille } from './familles-union';
import { resteARamasser } from './designation';
import { ID_JOUEUR } from './donnees/depart';
import { BUISSON_A_BAIES, GLANAGE, type IdGlanage, RECHERCHE, SOLS_TOUCHES, SOURCES, VERGER, aUnAge } from './donnees/travaux';
import type { ZoneDeTravail } from './contrat';
import { MINUTES_JOUR } from './monde';
import { casesPeintes, dansLaZone, nombreDeCases } from './zone-peinte';

/** Où trouver ce qui se ramasse : tout ce que le jeu conseille doit pouvoir se toucher. */

/** Ce qu'un sauvage donne à qui le touche, dans l'ordre où le proposer. */
export const sourcesDe = (s: Pick<Sauvage, 'sorte' | 'type'>): readonly IdGlanage[] =>
  s.sorte === 'arbre' ? ['bois'] : s.sorte === 'rocher' ? ['pierre'] : estBuisson(s) ? ['fruits'] : (SOURCES[s.type] ?? []);

/** Au pied de quoi l'on ramasse : un sauvage, ou un arbre ou un rocher que le joueur a posé. */
export interface AuPied { sauvageId?: string; exterieurId?: string }
export const idDuPied = (p: AuPied): string | undefined => p.sauvageId ?? p.exterieurId;
/** Jours avant qu'un fruitier ou un buisson planté ne porte ; 0 : il porte. Null : il n'est pas encore en terre. */
export function joursAvantDePorter(etat: EtatJeu, id: string): number | null {
  const f = etat.simulation?.fruitiers.find((x) => x.id === id);
  return f ? Math.max(0, Math.ceil(VERGER.jours - (etat.simulation!.pas - f.depuis) / MINUTES_JOUR - 1e-9)) : null;
}
const commeSauvages = new WeakMap<ExterieurPose, Sauvage>();
/**
 * Un arbre ou un rocher posé, vu comme un sauvage : il donne alors la même chose, de la même façon. Null s'il ne donne rien : autre objet,
 * chantier pas fini, buisson encore trop jeune pour porter (`VERGER`), de même un fruitier dont on ne sait pas l'âge. Un arbre qui grandit
 * est à sa taille du moment : quelques branches dès la première année.
 */
export function commeSauvage(etat: EtatJeu, e: ExterieurPose): Sauvage | null {
  const sorte = ficheExterieur(e.type)?.categorie === 'arbre' ? 'arbre' : e.type === 'rocher' ? 'rocher' : e.type === BUISSON_A_BAIES ? 'buisson' : null;
  // L'arbre du jardin d'une famille est à elle : ni ramassé, ni montré avec ses branches (l'écran réunit les deux listes, `avecFamilles`).
  if (!sorte || estDeFamille(e.id) || !estFait(etat, e.id)) return null;
  const c = ageDe(etat, e.id);
  if (!c && aUnAge(e.type) && joursAvantDePorter(etat, e.id) !== 0) return null;
  const echelle = (e.echelle ?? 1) * (c?.couronne ?? 1);
  let s = commeSauvages.get(e);
  if (s?.echelle !== echelle) commeSauvages.set(e, (s = { id: e.id, sorte, type: e.type, modele: e.modele, x: e.x, y: e.y, angle: e.angle, echelle }));
  return s;
}
/** Ce qui se trouve là, sauvage ou posé ; undefined s'il n'y est plus ou ne donne rien. */
export function piedDe(etat: EtatJeu, p: AuPied): Sauvage | undefined {
  if (p.sauvageId !== undefined) return sauvageDe(etat, p.sauvageId);
  const e = p.exterieurId === undefined ? undefined : parIdentifiant(etat.exterieurs).get(p.exterieurId);
  return (e && commeSauvage(etat, e)) ?? undefined;
}
/** Tout ce qui donne quelque chose à moins de `marge` m, sauvage ou posé. */
export const piedsPres = (etat: EtatJeu, p: Vec, marge: number): Sauvage[] => {
  const b = { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
  return [...sauvagesPres(etat, b, marge), ...objetsAutour(etat, b).flatMap((e) => commeSauvage(etat, e) ?? [])];
};
const selDe = new WeakMap<Carte, readonly Gisement[]>();
/** Les croûtes de sel du bord de mer. */
export function selsDe(etat: EtatJeu): readonly Gisement[] {
  const carte = carteDe(etat);
  if (!carte) return [];
  let l = selDe.get(carte);
  if (!l) selDe.set(carte, (l = carte.gisements.filter((g) => g.ressource === 'sel')));
  return l;
}
/** La mer a-t-elle laissé du sel ici ? */
export const selIci = (etat: EtatJeu, p: Vec): boolean => selsDe(etat).some((g) => Math.hypot(g.x - p.x, g.y - p.y) <= g.rayon);
export interface CrouteDeSel extends Vec { readonly id: string; readonly r: number }
/** Où la rive blanchit, pour le dessin : quelques croûtes par dépôt découvert, sauf là où l'on vient de tout ramasser. */
export function croutesDeSel(etat: EtatJeu): CrouteDeSel[] {
  const carte = carteDe(etat);
  if (!carte) return [];
  return selsDe(etat).flatMap((g, i) => Array.from({ length: Math.round(4 + g.rayon * 2) }, (_, k): CrouteDeSel => {
    const a = hacher(carte.graine, i, k, 6601) * 2 * Math.PI;
    const d = Math.sqrt(hacher(carte.graine, i, k, 6602)) * g.rayon * 0.95;
    return { id: `${i}:${k}`, x: g.x + Math.cos(a) * d, y: g.y + Math.sin(a) * d, r: 0.45 + 0.6 * hacher(carte.graine, i, k, 6603) };
  }).filter((p) => p.x > 0 && p.y > 0 && p.x < carte.cote && p.y < carte.cote && estDecouvert(etat, p.x, p.y) && duSol(etat, p).includes('sel') && resteARamasser(etat, 'sel', p).revient === undefined));
}
/** Ce que donne le sol lui-même, touché sans rien dessus. */
export const duSol = (etat: EtatJeu, p: Vec): readonly IdGlanage[] => {
  const carte = carteDe(etat);
  if (!carte || !constructible(carte, Math.floor(p.x), Math.floor(p.y))) return [];
  const sol = solEn(carte, p.x, p.y);
  return sol === 'rive' && selIci(etat, p) ? ['sel', ...SOLS_TOUCHES.rive!] : SOLS_TOUCHES[sol] ?? [];
};
export const estGlanable = (r: IdRessource): r is IdGlanage => Object.hasOwn(GLANAGE, r);
export const enSaisonDeRamasser = (etat: EtatJeu, r: IdGlanage): boolean => (GLANAGE[r].saisons as readonly string[]).includes(climatDe(etat).saison);

export interface Endroit {
  /** À passer à `actionsSur(etat, cible)` : ce que le joueur touche. */
  cible: { sauvageId: string } | { point: Vec };
  x: number;
  y: number;
}
interface DansLaZone { sauvages: unknown; decouvert: unknown; graine: number; pieds: readonly Sauvage[]; sol: Map<IdGlanage, readonly Vec[]> }
const dansLesZones = new WeakMap<ZoneDeTravail, DansLaZone>();
/** Ce que la nature met dans cette zone. Gardé tant que rien n'y est coupé ni découvert : on le relit à chaque choix de travail. */
function natureDe(etat: EtatJeu, carte: Carte, z: ZoneDeTravail): DansLaZone {
  const { sauvages, decouvert } = etat.carte!;
  let la = dansLesZones.get(z);
  if (la && la.sauvages === sauvages && la.decouvert === decouvert && la.graine === carte.graine) return la;
  // Deux petits bouts peints loin l'un de l'autre : on ne fouille que les carrés touchés, pas tout ce qui les sépare.
  const COTE = 32;
  const carres = new Map<string, { x: number; y: number }>();
  const toucher = (x: number, y: number): void => { const [a, b] = [Math.floor(x / COTE), Math.floor(y / COTE)]; carres.set(`${a},${b}`, { x: a * COTE, y: b * COTE }); };
  if (z.cases) for (const l of z.cases) for (let i = 1; i < l.length; i += 2) { for (let x = l[i]!; x < l[i + 1]!; x += COTE) toucher(x, l[0]!); toucher(l[i + 1]! - 1, l[0]!); }
  else for (let y = z.y - z.rayon; y < z.y + z.rayon + COTE; y += COTE) for (let x = z.x - z.rayon; x < z.x + z.rayon + COTE; x += COTE) toucher(x, y);
  const bon = (p: Vec): boolean => dansLaZone(z, p) && constructible(carte, Math.floor(p.x), Math.floor(p.y)) && estDecouvert(etat, p.x, p.y);
  const pieds = new Map<string, Sauvage>();
  for (const c of carres.values()) for (const s of sauvagesPres(etat, { x0: c.x, y0: c.y, x1: c.x + COTE, y1: c.y + COTE }, 1)) if (sourcesDe(s).length && bon(s)) pieds.set(s.id, s);
  dansLesZones.set(z, (la = { sauvages, decouvert, graine: carte.graine, pieds: [...pieds.values()], sol: new Map() }));
  return la;
}
/** Les points d'herbe de la zone qui donnent cette ressource. */
function solDe(etat: EtatJeu, z: ZoneDeTravail, la: DansLaZone, r: IdGlanage): readonly Vec[] {
  let l = la.sol.get(r);
  if (!l) {
    const pas = RECHERCHE.pas;
    const points: Vec[] = z.cases
      ? z.cases.flatMap((c) => { const res: Vec[] = []; if (c[0]! % pas === 0) for (let i = 1; i < c.length; i += 2) for (let x = Math.ceil(c[i]! / pas) * pas; x < c[i + 1]!; x += pas) res.push({ x: x + 0.5, y: c[0]! + 0.5 }); return res; })
      : Array.from({ length: Math.ceil((2 * z.rayon) / pas) ** 2 }, (_, i) => { const n = Math.ceil((2 * z.rayon) / pas); return { x: Math.floor(z.x - z.rayon + (i % n) * pas) + 0.5, y: Math.floor(z.y - z.rayon + Math.floor(i / n) * pas) + 0.5 }; });
    const bons = (x: readonly Vec[]): Vec[] => x.filter((p) => dansLaZone(z, p) && estDecouvert(etat, p.x, p.y) && duSol(etat, p).includes(r));
    l = bons(points);
    // Une toute petite zone tombe entre les points : on regarde alors chacune de ses cases.
    if (!l.length && z.cases && nombreDeCases(z) <= 100) l = bons(casesPeintes(z).map((c) => ({ x: c.x + 0.5, y: c.y + 0.5 })));
    la.sol.set(r, l);
  }
  return l;
}
/**
 * Dans une zone peinte : l'endroit le plus proche de `de` où ramasser cette ressource. `epuise` : il y en a, mais tout y est pris pour quelques jours.
 * Null : cette zone n'en donne pas, ou rien qui ne soit dans `pris`. Les arbres et rochers posés comptent, sauf chez une famille (`chezElle`).
 */
export function trouverDansLaZone(etat: EtatJeu, r: IdGlanage, z: ZoneDeTravail, de: Vec, pris: ReadonlySet<string>, chezElle: (p: Vec) => boolean): (Vec & AuPied) | 'epuise' | null {
  const carte = carteDe(etat);
  if (!carte || !etat.carte) return null;
  const la = natureDe(etat, carte, z);
  let mieux: (Vec & AuPied) | null = null;
  let d = Infinity;
  let epuise = false;
  const essayer = (p: Vec, pied: AuPied): void => {
    const e = Math.hypot(p.x - de.x, p.y - de.y);
    const id = idDuPied(pied);
    if (e >= d || pris.has(id ?? `${p.x},${p.y}`) || chezElle(p)) return;
    if (resteARamasser(etat, r, p, id).revient !== undefined) epuise = true;
    else [mieux, d] = [{ x: p.x, y: p.y, ...pied }, e];
  };
  for (const s of la.pieds) if (sourcesDe(s).includes(r)) essayer(s, { sauvageId: s.id });
  for (const e of objetsAutour(etat, { x0: z.x - z.rayon, y0: z.y - z.rayon, x1: z.x + z.rayon, y1: z.y + z.rayon })) {
    const s = dansLaZone(z, e) ? commeSauvage(etat, e) : null;
    if (s && sourcesDe(s).includes(r)) essayer(s, { exterieurId: s.id });
  }
  // Dans l'herbe : seulement s'il n'y a pas de touffe à toucher, comme pour `trouverOu`.
  if (!mieux) for (const p of solDe(etat, z, la, r)) essayer(p, {});
  return mieux ?? (epuise ? 'epuise' : null);
}
let vus: { cle: string; decouvert: unknown; ramasses: unknown; sauvages: unknown; trouves: Map<IdGlanage, Endroit | null> } | null = null;
/**
 * L'endroit touchable le plus proche du joueur où ramasser cette ressource aujourd'hui ; null s'il n'y en a pas de découvert.
 * Sert aux alertes (« montrer l'endroit ») et à dire ce qui est vraiment à sa portée.
 */
export function trouverOu(etat: EtatJeu, r: IdRessource, pris?: ReadonlySet<string>): Endroit | null {
  const carte = carteDe(etat);
  const joueur = etat.simulation?.personnes.find((p) => p.id === ID_JOUEUR);
  if (!carte || !joueur || !estGlanable(r) || !enSaisonDeRamasser(etat, r)) return null;
  // Depuis chez soi plutôt que depuis ses pieds : la réponse ne change pas à chaque pas.
  const o = { x: carte.depart.x + 20, y: carte.depart.y + 20 };
  const { decouvert, sauvages } = etat.carte!;
  const { ramasses } = etat.simulation!;
  const cle = `${carte.graine}/${Math.floor(jourDe(etat))}`;
  if (vus?.cle !== cle || vus.decouvert !== decouvert || vus.ramasses !== ramasses || vus.sauvages !== sauvages) vus = { cle, decouvert, ramasses, sauvages, trouves: new Map() };
  const la = pris?.size ? undefined : vus.trouves.get(r);
  if (la !== undefined) return la;
  const libre = (p: Vec, id?: string): boolean => constructible(carte, Math.floor(p.x), Math.floor(p.y)) && estDecouvert(etat, p.x, p.y) && !(pris?.has(id ?? `${p.x},${p.y}`)) && resteARamasser(etat, r, p, id).revient === undefined;
  let mieux: Endroit | null = null;
  let d = RECHERCHE.rayon;
  for (const s of sauvagesPres(etat, { x0: o.x - d, y0: o.y - d, x1: o.x + d, y1: o.y + d }, 0)) {
    const e = Math.hypot(s.x - o.x, s.y - o.y);
    if (e < d && sourcesDe(s).includes(r) && libre(s, s.id)) [mieux, d] = [{ cible: { sauvageId: s.id }, x: s.x, y: s.y }, e];
  }
  if (!mieux) {
    for (let y = -RECHERCHE.rayon; y <= RECHERCHE.rayon; y += RECHERCHE.pas) {
      for (let x = -RECHERCHE.rayon; x <= RECHERCHE.rayon; x += RECHERCHE.pas) {
        const p = { x: Math.floor(o.x + x) + 0.5, y: Math.floor(o.y + y) + 0.5 };
        const e = Math.hypot(x, y);
        if (e < d && p.x > 0 && p.y > 0 && p.x < carte.cote && p.y < carte.cote && duSol(etat, p).includes(r) && libre(p)) [mieux, d] = [{ cible: { point: p }, ...p }, e];
      }
    }
  }
  if (!pris?.size) vus.trouves.set(r, mieux);
  return mieux;
}
