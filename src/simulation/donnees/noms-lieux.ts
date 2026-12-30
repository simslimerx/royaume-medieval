/** Les lieux que l'on nomme : la pancarte d'abord, le nom ensuite (`noms-lieux.ts`). */

/**
 * Les ateliers posés seuls dehors : ils se nomment comme une halle ou un champ, avec leur pancarte à côté. Pas les réserves (bûcher, meule de foin), ni
 * le puits, que l'on nomme par leur zone. Un atelier nouveau s'ajoute ici, avec le mot qui le montre : « Pour nommer ce four ».
 */
export const ATELIERS_DEHORS: Readonly<Record<string, string>> = {
  four_banal: 'ce four', four_potier: 'ce four', four_fondeur: 'ce four', bas_fourneau: 'ce fourneau', meule_charbon: 'cette meule', meule_briques: 'cette meule',
  moulin_eau: 'ce moulin', moulin_vent: 'ce moulin', cuve_tanneur: 'cette cuve', banc_polisseur: 'cet atelier', meule_affuter: 'cette meule', chevalet_sciage: 'ce chevalet', fumoir: 'ce fumoir',
};
/** Où planter la pancarte (m), de son bord à celui du lieu. Une maison et une halle : `PORTEE_PANCARTE`, dans le modèle. Une zone commune : dedans. */
export const PORTEE = { enclos: 0.6, champ: 0.6, atelier: 1 } as const;
