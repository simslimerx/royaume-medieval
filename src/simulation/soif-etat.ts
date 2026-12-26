/** Ce que l'état retient de l'eau à boire, et sa relecture. La jauge est dans `Besoins.soif`. L'eau se compte en gorgées : ce n'est pas une ressource. */

export interface EtatSoif {
  /** Pas auquel le réglage a été allumé. */
  readonly depuis: number;
  /** Pays déjà commencé : jusqu'à ce pas, la soif ne compte pas encore. */
  readonly repit?: number;
  /** Gorgées dans chaque cruche, par identifiant du meuble. */
  readonly cruches: Readonly<Record<string, number>>;
  /** Gorgées dans l'outre de chacun, par identifiant de la personne. Absente : il n'en a pas. Vide : 0. */
  readonly outres: Readonly<Record<string, number>>;
  /** Outre en train de se faire : pour qui, et heures faites. */
  readonly ouvrage?: { readonly pour: string; readonly fait: number };
  /** Le puits que le personnage a décidé de creuser lui-même : son objet. Annulé ou démoli, il ne recommence pas de lui-même. */
  readonly puits?: string;
}

type Brut = Readonly<Record<string, unknown>>;
const estObjet = (v: unknown): v is Brut => typeof v === 'object' && v !== null && !Array.isArray(v);
const estNombre = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const gorgees = (v: unknown): Record<string, number> => (estObjet(v) ? Object.fromEntries(Object.entries(v).filter((x): x is [string, number] => estNombre(x[1]))) : {});

/** Relit une sauvegarde. Ce qui est illisible est laissé, jamais d'erreur. */
export function relireSoif(v: unknown): EtatSoif | undefined {
  if (!estObjet(v)) return undefined;
  const { depuis, repit, ouvrage, puits } = v;
  return {
    depuis: estNombre(depuis) ? depuis : 0, ...(estNombre(repit) && { repit }), cruches: gorgees(v['cruches']), outres: gorgees(v['outres']),
    ...(estObjet(ouvrage) && typeof ouvrage['pour'] === 'string' && ouvrage['pour'] && { ouvrage: { pour: ouvrage['pour'], fait: estNombre(ouvrage['fait']) ? ouvrage['fait'] : 0 } }),
    ...(typeof puits === 'string' && puits && { puits }),
  };
}
