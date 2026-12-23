import { ANIMAUX, LIEUX, ROCHERS } from '../donnees/nature';
import type { Catalogue, EntreeCatalogue, Taille } from './index';

/**
 * La nature sauvage de la carte : rochers, lieux à découvrir, animaux. Elle n'est pas dans `listerCatalogue`, que le jeu lit
 * pour ce qui se pose : rien ici ne s'achète. Seule la page la montre.
 */
export type SorteNature = 'rocher' | 'lieu' | 'animal';
const possede = (liste: object, id: string): boolean => Object.hasOwn(liste, id);

export function sorteNature(e: EntreeCatalogue): SorteNature | undefined {
  if (e.source !== 'nature') return undefined;
  return possede(LIEUX, e.id) ? 'lieu' : possede(ANIMAUX, e.id) ? 'animal' : 'rocher';
}

/** Ce que c'est, en clair. Un lieu ne dit jamais où il se cache. */
export const EXPLICATIONS: Readonly<Record<SorteNature, string>> = {
  rocher: 'Il fait partie du paysage, comme les arbres sauvages. Il ne s’achète pas.',
  lieu: 'Une curiosité cachée sur la carte : on la découvre en explorant. Elle ne s’achète pas et ne se construit pas.',
  animal: 'Décor vivant : on en croise en explorant la carte. Rien à acheter ni à nourrir.',
};

const entree = (id: string, nom: string, modeles: readonly { nom: string }[], taille?: Taille): EntreeCatalogue => ({
  cle: `nature-${id}`, ancre: `nature-${id.replace(/_/g, '-')}`, id, source: 'nature', nom, taille, modeles: modeles.map((m) => m.nom), eclaireLaNuit: false, contreMur: false,
});

/** Le même catalogue, avec la rubrique « Nature sauvage » à la fin. */
export function ajouterNature(c: Catalogue): Catalogue {
  const groupes = [
    { titre: 'Lieux à découvrir', entrees: Object.entries(LIEUX).map(([id, f]) => entree(id, f.nom, f.modeles, { forme: 'rond', diametre: f.rayon * 2 })) },
    { titre: 'Animaux', entrees: Object.entries(ANIMAUX).map(([id, f]) => entree(id, f.nom, [f])) },
    { titre: 'Rochers', entrees: Object.entries(ROCHERS).map(([id, f]) => entree(id, f.nom, f.modeles)) },
  ];
  const nouvelles = groupes.flatMap((g) => g.entrees);
  return {
    ...c,
    sections: [...c.sections, { id: 'nature', titre: 'Nature sauvage', phrase: 'Ce qu’on rencontre sur la carte en explorant.', groupes }],
    nbElements: c.nbElements + nouvelles.length,
    nbModeles: c.nbModeles + nouvelles.reduce((s, e) => s + e.modeles.length, 0),
  };
}
