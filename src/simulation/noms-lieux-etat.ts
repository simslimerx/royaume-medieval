import type { Vec } from '../rendu/contrat';
import { LETTRES } from './donnees/noms-lieux';

/**
 * Ce que la partie retient des lieux (`simulation.lieux`, chapitre 6). ABSENT tant qu'aucun lieu n'a ni pancarte à lui, ni nom, et que rien n'a disparu : les
 * numéros se lisent alors dans l'ordre des listes, et une telle partie s'enregistre au bit près comme avant.
 */
export interface EtatLieux {
  /** Le numéro d'un lieu, par « <sorte>/<identifiant> ». Écrit le jour où un lieu de cette sorte s'en va : les autres gardent le leur. */
  readonly numeros?: Readonly<Record<string, number>>;
  /** Le dernier numéro donné dans chaque sorte : il ne ressert jamais. */
  readonly derniers?: Readonly<Record<string, number>>;
  /** Ce que l'on sait d'une pancarte, par son identifiant. Le joueur l'ôte, ou son lieu : tout est oublié (`oublierNoms`) ; « Annuler » la rend, et son nom avec, pris dans l'historique. */
  readonly pancartes?: Readonly<Record<string, LienPancarte>>;
  /** Les pancartes gratuites d'une ancienne partie ont été données, ou une famille logée depuis n'y a pas droit : on n'en offre plus jamais. */
  readonly offertes?: true;
}
/** À quel lieu est une pancarte, quand le joueur l'a dit ou qu'elle y a été posée. */
export interface LienPancarte {
  /** La clé du lieu (`noms-lieux.ts`). */
  readonly lieu: string;
  /** Une maison : ses pièces, pour la retrouver quand on la réunit à une autre. */
  readonly pieces?: readonly string[];
  /** Le nom du lieu, tel que le joueur l'a gardé. Absent : pas encore nommé. */
  readonly nom?: string;
  /** Offerte, et plantée plus loin faute de place contre le lieu : elle est à lui tant qu'elle reste là. */
  readonly ici?: Vec;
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
  const nom = texte(b['nom']) ? b['nom'].trim().slice(0, LETTRES.relu) : '';
  const ici = b['ici'];
  return { lieu: b['lieu'], ...(pieces.length && { pieces }), ...(nom && { nom }), ...(estObjet(ici) && Number.isFinite(ici['x']) && Number.isFinite(ici['y']) && { ici: { x: ici['x'] as number, y: ici['y'] as number } }) };
}
/** Relit une sauvegarde. Ce qui est illisible est laissé, jamais d'erreur ; plus rien à retenir : absent. */
export function relireLieux(v: unknown): EtatLieux | undefined {
  if (!estObjet(v)) return undefined;
  const [numeros, derniers] = [comptes(v['numeros']), comptes(v['derniers'])];
  const liens = estObjet(v['pancartes']) ? Object.entries(v['pancartes']).flatMap(([id, b]) => { const l = lienLu(b); return l ? [[id, l] as const] : []; }) : [];
  const r: EtatLieux = { ...(numeros && { numeros }), ...(derniers && { derniers }), ...(liens.length && { pancartes: Object.fromEntries(liens) }), ...(v['offertes'] === true && { offertes: true as const }) };
  return Object.keys(r).length ? r : undefined;
}
