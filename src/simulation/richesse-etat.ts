/** Ce que l'état retient de l'avoir, du niveau et du rang, et sa relecture. Rien du modèle ici : `sauvegarde.ts` lit ce fichier. */

/** Les terres, pour les compter dans l'avoir : ce qu'on en a payé ne se devine pas d'après la carte. */
export interface TerresComptees {
  /** Mètres carrés du départ : un forfait, le même dans tous les pays. */
  readonly depart: number;
  /** Mètres carrés achetés, et pièces données pour eux. */
  readonly achetees: { readonly surface: number; readonly payees: number };
  /** Reçues par lettre : elles comptent peu à peu, à partir de ce pas. */
  readonly recues: readonly { readonly surface: number; readonly pas: number }[];
}
export interface EtatRichesse {
  /** 1 à 30. */
  readonly niveau: number;
  /** 1 à 6. Il ne se perd jamais. */
  readonly rang: number;
  /** Rang refusé, et le pas du refus : le suzerain le repropose plus tard. */
  readonly refus?: { readonly rang: number; readonly pas: number };
  /** Le rang suivant demande des livres (`LIVRES_DU_RANG`). Écrit tant que sa lettre n'est pas due : une partie où elle l'était déjà ne l'a pas, et rien n'y est retardé. `pas` : depuis quand elle attend. `dispense` : partie commencée avant les livres (`dispenserDesLivres`) ; le rang qu'elle visait alors n'en demande pas, les suivants si. */
  readonly savoir?: { readonly rang: number; readonly pas?: number; readonly dispense?: true };
  /** Rang accepté après un refus : on rattrape ses niveaux un par saison. Pas du dernier gagné. */
  readonly rattrape?: number;
  /** Pas depuis lequel l'avoir est sous le seuil du niveau tenu. */
  readonly sousDepuis?: number;
  /** Niveaux gagnés dont la fête reste à donner, du plus ancien au plus récent. */
  readonly fetes?: readonly number[];
  /** La dernière montée ou descente, à annoncer ; `office` : niveau donné d'office à un pays déjà commencé. */
  readonly annonce?: { readonly niveau: number; readonly pas: number; readonly baisse?: true; readonly office?: true };
  /** L'avoir à son plus haut depuis que l'on tient ce niveau : ce qui a baissé s'y compare. Absent (pays d'avant) : on ne sait pas. */
  readonly repere?: Repere;
  readonly terres: TerresComptees;
}
/** En pièces entières ; `pieces` passe sous zéro quand les dettes dépassent la bourse. Les six familles de l'avoir, puis ce que l'usure ôtait ce jour-là. */
export const PARTS_REPERE = ['maisons', 'meubles', 'terres', 'betes', 'reserves', 'pieces', 'toits', 'outils', 'clotures'] as const;
export type Repere = { readonly niveau: number } & Readonly<Record<(typeof PARTS_REPERE)[number], number>>;

type Brut = Readonly<Record<string, unknown>>;
const estObjet = (v: unknown): v is Brut => typeof v === 'object' && v !== null && !Array.isArray(v);
const positif = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
const estNombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const entre = (v: unknown, max: number): number => (Number.isSafeInteger(v) ? Math.max(1, Math.min(max, v as number)) : 1);

/** Relit une sauvegarde. Ce qui est illisible est laissé, jamais d'erreur. */
export function relireRichesse(v: unknown): EtatRichesse | undefined {
  if (!estObjet(v)) return undefined;
  const { refus, savoir, annonce, repere } = v;
  const terres = estObjet(v['terres']) ? v['terres'] : {};
  const achetees = estObjet(terres['achetees']) ? terres['achetees'] : {};
  return {
    niveau: entre(v['niveau'], 30), rang: entre(v['rang'], 6),
    ...(estObjet(refus) && { refus: { rang: entre(refus['rang'], 6), pas: positif(refus['pas']) } }),
    ...(estObjet(savoir) && { savoir: { rang: entre(savoir['rang'], 6), ...(savoir['pas'] !== undefined && { pas: positif(savoir['pas']) }), ...(savoir['dispense'] === true && { dispense: true as const }) } }),
    ...(estNombre(v['rattrape']) && { rattrape: v['rattrape'] }),
    ...(estNombre(v['sousDepuis']) && { sousDepuis: v['sousDepuis'] }),
    ...(Array.isArray(v['fetes']) && { fetes: v['fetes'].filter((n): n is number => Number.isSafeInteger(n) && n >= 1 && n <= 30) }),
    ...(estObjet(annonce) && { annonce: { niveau: entre(annonce['niveau'], 30), pas: positif(annonce['pas']), ...(annonce['baisse'] === true && { baisse: true as const }), ...(annonce['office'] === true && { office: true as const }) } }),
    ...(estObjet(repere) && PARTS_REPERE.every((x) => estNombre(repere[x]) || (x === 'pieces' && Number.isFinite(repere[x]))) && { repere: { niveau: entre(repere['niveau'], 30), ...(Object.fromEntries(PARTS_REPERE.map((x) => [x, repere[x]])) as Record<(typeof PARTS_REPERE)[number], number>) } }),
    terres: {
      depart: positif(terres['depart']), achetees: { surface: positif(achetees['surface']), payees: positif(achetees['payees']) },
      recues: (Array.isArray(terres['recues']) ? terres['recues'] : []).flatMap((t) => (estObjet(t) && positif(t['surface']) > 0 ? [{ surface: positif(t['surface']), pas: positif(t['pas']) }] : [])),
    },
  };
}
