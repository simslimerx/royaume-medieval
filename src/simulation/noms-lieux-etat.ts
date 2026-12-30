/**
 * Ce que la partie retient des lieux (`simulation.lieux`, chapitre 6). ABSENT tant qu'aucun lieu n'a ni pancarte à lui, ni nom, et que rien n'a disparu : les
 * numéros se lisent alors dans l'ordre des listes, et une telle partie s'enregistre au bit près comme avant.
 */
export interface EtatLieux {
  /** Le numéro d'un lieu, par « <sorte>/<identifiant> ». Écrit le jour où un lieu de cette sorte s'en va : les autres gardent le leur. */
  readonly numeros?: Readonly<Record<string, number>>;
  /** Le dernier numéro donné dans chaque sorte : il ne ressert jamais. */
  readonly derniers?: Readonly<Record<string, number>>;
}

type Brut = Readonly<Record<string, unknown>>;
const estObjet = (v: unknown): v is Brut => typeof v === 'object' && v !== null && !Array.isArray(v);
const compte = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0;
const comptes = (v: unknown): Record<string, number> | null => {
  const l = estObjet(v) ? Object.entries(v).filter((x): x is [string, number] => compte(x[1])) : [];
  return l.length ? Object.fromEntries(l) : null;
};
/** Relit une sauvegarde. Ce qui est illisible est laissé, jamais d'erreur ; plus rien à retenir : absent. */
export function relireLieux(v: unknown): EtatLieux | undefined {
  if (!estObjet(v)) return undefined;
  const [numeros, derniers] = [comptes(v['numeros']), comptes(v['derniers'])];
  const r: EtatLieux = { ...(numeros && { numeros }), ...(derniers && { derniers }) };
  return Object.keys(r).length ? r : undefined;
}
