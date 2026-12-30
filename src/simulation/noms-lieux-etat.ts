/**
 * Ce que la partie retient des lieux (`simulation.lieux`, chapitre 6). ABSENT tant qu'aucun lieu n'a ni pancarte à lui, ni nom, et que rien n'a disparu : les
 * numéros se lisent alors dans l'ordre des listes, et une telle partie s'enregistre au bit près comme avant.
 */
export interface EtatLieux {
  /** Le numéro d'un lieu, par « <sorte>/<identifiant> ». Écrit le jour où un lieu de cette sorte s'en va : les autres gardent le leur. */
  readonly numeros?: Readonly<Record<string, number>>;
  /** Le dernier numéro donné dans chaque sorte : il ne ressert jamais. */
  readonly derniers?: Readonly<Record<string, number>>;
  /** Ce que l'on sait d'une pancarte, par son identifiant. Elle partie, ou son lieu, rien ne compte plus ; « Annuler » la rend, et tout avec. */
  readonly pancartes?: Readonly<Record<string, LienPancarte>>;
}
/** À quel lieu est une pancarte, quand le joueur l'a dit ou qu'elle y a été posée. */
export interface LienPancarte {
  /** La clé du lieu (`noms-lieux.ts`). */
  readonly lieu: string;
  /** Une maison : ses pièces, pour la retrouver quand on la réunit à une autre. */
  readonly pieces?: readonly string[];
}

type Brut = Readonly<Record<string, unknown>>;
const estObjet = (v: unknown): v is Brut => typeof v === 'object' && v !== null && !Array.isArray(v);
const compte = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0;
const comptes = (v: unknown): Record<string, number> | null => {
  const l = estObjet(v) ? Object.entries(v).filter((x): x is [string, number] => compte(x[1])) : [];
  return l.length ? Object.fromEntries(l) : null;
};
const texte = (v: unknown): v is string => typeof v === 'string' && v !== '';
function lienLu(b: unknown): LienPancarte | null {
  if (!estObjet(b) || !texte(b['lieu'])) return null;
  const pieces = Array.isArray(b['pieces']) ? b['pieces'].filter(texte) : [];
  return { lieu: b['lieu'], ...(pieces.length && { pieces }) };
}
/** Relit une sauvegarde. Ce qui est illisible est laissé, jamais d'erreur ; plus rien à retenir : absent. */
export function relireLieux(v: unknown): EtatLieux | undefined {
  if (!estObjet(v)) return undefined;
  const [numeros, derniers] = [comptes(v['numeros']), comptes(v['derniers'])];
  const liens = estObjet(v['pancartes']) ? Object.entries(v['pancartes']).flatMap(([id, b]) => { const l = lienLu(b); return l ? [[id, l] as const] : []; }) : [];
  const r: EtatLieux = { ...(numeros && { numeros }), ...(derniers && { derniers }), ...(liens.length && { pancartes: Object.fromEntries(liens) }) };
  return Object.keys(r).length ? r : undefined;
}
