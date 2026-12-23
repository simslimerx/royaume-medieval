/** La fiche de la hutte de branches vient d'un autre chantier : en attendant, les essais en prennent une toute simple. */
type Module = typeof import('../../src/donnees/exterieur');
export const avecHutte = (vrai: Module): Module => {
  if (vrai.ficheExterieur('hutte_branches')) return vrai;
  const fiche = { nom: 'Hutte de branches', categorie: 'mobilier', niveau: 1, mode: 'pose', rayon: 1.2, l: 2, h: 1.8, hauteur: 1.4, modeles: [{ nom: 'Feuillage' }] } as const;
  return { ...vrai, ficheExterieur: (id: string) => (id === 'hutte_branches' ? fiche : vrai.ficheExterieur(id)) };
};
