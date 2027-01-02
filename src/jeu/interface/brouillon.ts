import type { EtatJeu, PartieCarte } from '../contrat';
import { pieceSous, poseMonde } from '../../modele';
import { unir } from '../../modele/masque';

/**
 * Un tracé en cours, tant que « Bâtir » ne l'a pas commandé. Ce que l'on voit (`Partie.etat`) porte le tracé ; le monde, lui, continue sans lui :
 * les chantiers, les livraisons et les réserves n'en savent rien. Ici, de quoi garder les deux au même instant.
 */

type AvecId = { readonly id: string };
const parId = (l: readonly unknown[]): l is readonly AvecId[] => l.every((x) => typeof (x as Partial<AvecId> | null)?.id === 'string');
/** Ce qui a changé de `de` à `vers`, chose par chose, refait sur `sur`. Ce que `sur` a déjà changé lui-même reste à lui. */
function reporterListe(de: readonly unknown[] = [], vers: readonly unknown[] = [], sur: readonly unknown[] = []): readonly unknown[] {
  if (!parId(de) || !parId(vers) || !parId(sur)) return sur;
  const [avant, apres] = [new Map(de.map((x) => [x.id, x])), new Map(vers.map((x) => [x.id, x]))];
  const la = new Set(sur.map((x) => x.id));
  const garde = sur.flatMap((x) => (avant.get(x.id) !== x ? [x] : apres.has(x.id) ? [apres.get(x.id)!] : []));
  return [...garde, ...vers.filter((x) => !avant.has(x.id) && !la.has(x.id))];
}
function reporterCarte(de: PartieCarte, vers: PartieCarte, sur: PartieCarte): PartieCarte {
  const suite = { ...sur } as Record<string, unknown>;
  for (const k of new Set([...Object.keys(de), ...Object.keys(vers)]) as Set<keyof PartieCarte>) {
    if (de[k] === vers[k]) continue;
    // Ce que l'on a découvert le reste.
    suite[k] = sur[k] === de[k] ? vers[k] : k === 'decouvert' ? unir(sur.decouvert, vers.decouvert) : Array.isArray(vers[k]) ? reporterListe(de[k] as unknown as unknown[], vers[k] as unknown as unknown[], sur[k] as unknown as unknown[]) : sur[k];
  }
  return suite as unknown as PartieCarte;
}
/** `sur`, avec tout ce qui a changé de `de` à `vers`. */
export function reporter(de: EtatJeu, vers: EtatJeu, sur: EtatJeu): EtatJeu {
  if (de === vers) return sur;
  if (de === sur) return vers;
  const suite = { ...sur } as Record<string, unknown>;
  for (const k of new Set([...Object.keys(de), ...Object.keys(vers)]) as Set<keyof EtatJeu>) {
    if (de[k] === vers[k]) continue;
    if (k === 'compteur') suite[k] = Math.max(sur.compteur ?? 0, vers.compteur ?? 0);
    else if (sur[k] === de[k]) suite[k] = vers[k];
    else if (k === 'carte' && de.carte && vers.carte && sur.carte) suite[k] = reporterCarte(de.carte, vers.carte, sur.carte);
    else if (Array.isArray(vers[k] ?? de[k])) suite[k] = reporterListe(de[k] as unknown[] | undefined, vers[k] as unknown[] | undefined, sur[k] as unknown[] | undefined);
    // Les gens, les réserves, l'heure, les portes : les deux n'en ont qu'un exemplaire, celui du monde.
    else if (k === 'simulation' || k === 'horloge' || k === 'portes' || k === 'volets') suite[k] = vers[k];
    if (suite[k] === undefined) delete suite[k];
  }
  return suite as unknown as EtatJeu;
}

const estObjet = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
/** Ce que le geste a changé (`de` → `vers`), refait sur `sur`, champ par champ. Changé des deux côtés, c'est le geste qui vaut. */
function refaireSur(de: unknown, vers: unknown, sur: unknown): unknown {
  if (vers === de) return sur;
  if (sur === de) return vers;
  if (Array.isArray(de) && Array.isArray(vers) && Array.isArray(sur) && parId(de) && parId(vers) && parId(sur)) {
    const [avant, apres] = [new Map(de.map((x) => [x.id, x])), new Map(vers.map((x) => [x.id, x]))];
    // Ce que la vie a ôté ne revient pas ; ce qu'elle a posé reste ; ce que le geste a ôté s'en va.
    return [...sur.flatMap((x) => (!avant.has(x.id) ? [x] : apres.has(x.id) ? [refaireSur(avant.get(x.id), apres.get(x.id), x)] : [])), ...vers.filter((x) => !avant.has(x.id))];
  }
  if (!estObjet(de) || !estObjet(vers) || !estObjet(sur)) return vers;
  const suite: Record<string, unknown> = { ...sur };
  for (const k of new Set([...Object.keys(de), ...Object.keys(vers)])) {
    suite[k] = refaireSur(de[k], vers[k], sur[k]);
    if (suite[k] === undefined) delete suite[k];
  }
  return suite;
}
/** Deux choses plus proches que cela (m) sont l'une sur l'autre. */
const SERRE = 0.8;
/**
 * Un geste parti de `base` se valide plus tard : le temps a couru, un arbre est tombé, une récolte est rentrée. Ce qu'il a changé, sur la partie telle
 * qu'elle est. Null : il a payé ou ordonné sur un état ancien, ou donné un nom qu'une autre chose a pris entre-temps, ou mis une chose là où une autre vient d'arriver ; c'est à refaire.
 */
export function rattraper(base: EtatJeu, voulu: EtatJeu, present: EtatJeu): EtatJeu | null {
  if (base === present) return voulu;
  if (voulu.simulation !== base.simulation) return null;
  const { horloge: _a, compteur: _b, ...de } = base;
  const { horloge: _c, compteur = 0, ...vers } = voulu;
  const pris = (l: (e: EtatJeu) => readonly AvecId[]): boolean => { const [avant, la] = [new Set(l(base).map((x) => x.id)), new Set(l(present).map((x) => x.id))]; return l(voulu).some((x) => !avant.has(x.id) && la.has(x.id)); };
  if ([(e: EtatJeu) => e.maisons, (e: EtatJeu) => e.meubles, (e: EtatJeu) => e.exterieurs, (e: EtatJeu) => e.traces, (e: EtatJeu) => e.enceintes ?? []].some(pris)) return null;
  // Ce que l'on pose ou déplace arrive là où quelque chose vient d'être mis : jamais l'un sur l'autre.
  const lieux = (e: EtatJeu): (AvecId & { x: number; y: number })[] => [...e.exterieurs, ...e.meubles.map((m) => ({ id: m.id, ...poseMonde(e, m) }))];
  const la = new Map(lieux(base).map((x) => [x.id, x]));
  const venus = lieux(present).filter((x) => !la.has(x.id));
  const maisonsVenues = present.maisons.filter((x) => !base.maisons.some((y) => y.id === x.id));
  const bouges = venus.length || maisonsVenues.length ? lieux(voulu).filter((x) => { const y = la.get(x.id); return !y || y.x !== x.x || y.y !== x.y; }) : [];
  if (bouges.some((x) => venus.some((y) => Math.hypot(x.x - y.x, x.y - y.y) < SERRE) || (maisonsVenues.length && maisonsVenues.some((h) => pieceSous(present, x)?.maison.id === h.id)))) return null;
  const suite = refaireSur(de, vers, present) as EtatJeu;
  const n = Math.max(compteur, present.compteur ?? 0);
  // Ce que l'on a découvert le reste.
  const carte = suite.carte && voulu.carte && present.carte && suite.carte.decouvert !== present.carte.decouvert ? { ...suite.carte, decouvert: unir(present.carte.decouvert, voulu.carte.decouvert) } : suite.carte;
  return { ...suite, ...(carte && { carte }), ...(n && { compteur: n }) };
}
