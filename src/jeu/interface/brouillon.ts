import type { EtatJeu, PartieCarte } from '../contrat';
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
