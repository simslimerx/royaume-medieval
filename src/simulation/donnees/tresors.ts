/** L'or que l'on voit (mise à jour des maisons). Aucune logique ici. */
/** Ce que montre ce qui n'est pas un coffre : le sac posé sur un meuble, le tas par terre. Ni l'un ni l'autre n'est à l'abri du prêteur. */
export const OR_A_DECOUVERT: Readonly<Record<string, number>> = { sac_pieces: 1500, tas_or: 30000 };
/** Le dessin d'un coffre suit l'or par deux-centièmes de ce qu'il garde, celui d'un tas par centièmes de ce qu'il montre : l'œil n'en voit pas plus, et un téléphone modeste ne repeint pas à chaque pièce. Les comptes, eux, sont à la pièce près. */
export const CRANS_OR = { coffre: 200, tas: 100 } as const;
/** Meubles du jeu et meubles neufs qui montrent leur contenu à l'unité près. */
export const SE_VOIENT: ReadonlySet<string> = new Set(['tonneau', 'tonneau_gros', 'tonneau_robinet', 'casier_vin', 'caisse', 'coffre_grain', 'panier', 'coffre', 'barre_viande', 'couronne_viande', 'cordes_viande', 'table_fromages', 'presentoir_outils', 'presentoir_armurier', 'presentoir_table', 'presentoir_ratelier']);
/** Modèles qui étaient déjà dessinés ouverts ou entrouverts avant la mise à jour : ceux-là restent ouverts, et montrent enfin ce qu'ils gardent. Fermer un tel coffre lui rend son modèle fermé. */
export const MODELES_OUVERTS: Readonly<Record<string, readonly number[]>> = { bourse_cuir: [0], cassette: [1], coffre_serrure: [1, 2], coffre_cloute: [1, 2], coffre_fort: [1, 2], coffre_fort_scelle: [1], armoire_forte: [1] };
/** Le modèle fermé de chacun. */
export const MODELE_FERME: Readonly<Record<string, number>> = { bourse_cuir: 1 };
/** Ceux que l'on ouvre et ferme sans être des coffres d'argent. */
export const AUSSI_OUVRABLES: readonly string[] = ['coffre'];
