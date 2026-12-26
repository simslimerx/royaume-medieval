import type { Recette, Transformation } from './recettes';
import type { FicheRessource } from './ressources';

/**
 * Mithril et runite : deux métaux de légende, au-dessus de l'or. Rares et précieux, rien de plus : aucun pouvoir. ÉTEINTS et invisibles tant
 * qu'`activerLegendes` (`src/simulation/legendes.ts`) n'est pas appelé : ne les montre que d'après `legendes(etat)`. Aucune logique ici.
 */
export type Metal = 'mithril' | 'runite';
export type IdLegende = Metal | `minerai_${Metal}`;
export const METAUX_LEGENDE = ['mithril', 'runite'] as const satisfies readonly Metal[];

/** Les noms que lit le joueur, écrits ici et nulle part ailleurs. */
export const NOMS_LEGENDE: Readonly<Record<Metal, string>> = { mithril: 'Mithril', runite: 'Runite' };
const nom = (m: Metal): string => NOMS_LEGENDE[m].toLowerCase();
/** « de mithril », et l'élision si un nom commence un jour par une voyelle. */
export const deMetal = (m: Metal): string => (/^[aeiouyéèêœ]/i.test(NOMS_LEGENDE[m]) ? `d’${nom(m)}` : `de ${nom(m)}`);

const minerai = (m: Metal, niveau: number, valeur: number): Omit<FicheRessource, 'id'> =>
  ({ nom: `Minerai ${deMetal(m)}`, groupe: 'primaire', unite: 'bloc', compte: [`bloc de minerai ${deMetal(m)}`, `blocs de minerai ${deMetal(m)}`], niveau, terrain: 'montagne', metier: 'mineur', valeur });
const lingot = (m: Metal, niveau: number): Omit<FicheRessource, 'id'> =>
  ({ nom: NOMS_LEGENDE[m], groupe: 'construction', unite: 'lingot', compte: [`lingot ${deMetal(m)}`, `lingots ${deMetal(m)}`], niveau });
/** Leurs fiches de ressource. `RESSOURCES` les connaît sans jamais les énumérer. Niveau 8 : seigneur ; 9 : roi. */
export const FICHES_LEGENDE: Readonly<Record<IdLegende, Omit<FicheRessource, 'id'>>> = {
  minerai_mithril: minerai('mithril', 8, 130), minerai_runite: minerai('runite', 9, 200), mithril: lingot('mithril', 8), runite: lingot('runite', 9),
};
export const IDS_LEGENDE = Object.keys(FICHES_LEGENDE) as readonly IdLegende[];

const FOUR = 'Four à soufflets';
/** La fonte. Le reste du minerai part en scories : il en faut trois blocs pour un lingot de mithril, quatre pour un de runite. */
export const FONTES: Readonly<Record<Metal, Transformation>> = {
  mithril: { materiaux: { minerai_mithril: 3, charbon: 10 }, jours: 2, metier: 'forgeron', produit: 1, atelier: FOUR },
  runite: { materiaux: { minerai_runite: 4, charbon: 20 }, jours: 4, metier: 'forgeron', produit: 1, atelier: FOUR },
};
/** Le four spécial, à bâtir d'abord. Le grès tient la chaleur, les soufflets sont de cuir. */
export const FOUR_LEGENDE: Recette & { nom: string } = { nom: FOUR, materiaux: { gres: 40, briques: 60, chaux: 10, acier: 6, cuir: 4 }, jours: 12, metier: 'forgeron' };

export interface OutilLegende {
  nom: string;
  recette: Recette;
  /** Combien de fois plus longtemps qu'un outil de fer. */
  duree: number;
  /** Vitesse, comparée à un outil de fer : à la roche, et partout ailleurs. */
  roche: number;
  ailleurs: number;
}
export const OUTILS_LEGENDE: Readonly<Record<Metal, OutilLegende>> = {
  // Léger : on se fatigue moins le bras.
  mithril: { nom: `Outil ${deMetal('mithril')}`, recette: { materiaux: { mithril: 1, bois: 1 }, jours: 2, metier: 'forgeron' }, duree: 20, roche: 1.1, ailleurs: 1.1 },
  // Dur et lourd : fait pour la pierre et la mine.
  runite: { nom: `Outil ${deMetal('runite')}`, recette: { materiaux: { runite: 1, bois: 1 }, jours: 3, metier: 'forgeron' }, duree: 30, roche: 1.25, ailleurs: 1 },
};

export interface FinitionLegende {
  nom: string;
  /** Niveau de richesse à partir duquel un meuble peut la recevoir. */
  niveau: number;
  /** Pour UNE part d'ouvrage du meuble (`RecetteMeuble.ouvrage`) ; les métaux s'arrondissent à l'unité au-dessus. */
  recette: Recette;
}
/** Pour les meubles les plus riches : ferrures, filets et serrures. */
export const FINITIONS_LEGENDE: Readonly<Record<Metal, FinitionLegende>> = {
  mithril: { nom: `Filets et ferrures ${deMetal('mithril')}`, niveau: 8, recette: { materiaux: { mithril: 0.5, acier: 0.5 }, jours: 3, metier: 'forgeron' } },
  runite: { nom: `Serrures et ferrures ${deMetal('runite')}`, niveau: 9, recette: { materiaux: { runite: 0.5, or: 0.5 }, jours: 4, metier: 'forgeron' } },
};
/** Part d'ouvrage d'un meuble royal, qui n'en a pas dans sa recette. */
export const OUVRAGE_ROYAL = 4;

export interface ObjetPrestige {
  nom: string;
  /** 8 : seigneur, 9 : roi. */
  niveau: number;
  genre: 'meuble' | 'exterieur' | 'parure';
  recette: Recette;
}
/** Objets nouveaux. Ils se forgent, mais aucun n'a encore son dessin : on ne les pose pas. */
export const PRESTIGE: Readonly<Record<string, ObjetPrestige>> = {
  coupe_mithril: { nom: `Coupe de cérémonie ${deMetal('mithril')}`, niveau: 8, genre: 'parure', recette: { materiaux: { mithril: 1, or: 1 }, jours: 6, metier: 'forgeron' } },
  miroir_mithril: { nom: `Miroir ${deMetal('mithril')}`, niveau: 8, genre: 'meuble', recette: { materiaux: { mithril: 2, bois_precieux: 6, or: 1 }, jours: 12, metier: 'forgeron' } },
  armure_mithril: { nom: `Armure ${deMetal('mithril')}`, niveau: 8, genre: 'meuble', recette: { materiaux: { mithril: 4, acier: 6, cuir: 4, tissu: 3 }, jours: 45, metier: 'forgeron' } },
  lustre_mithril: { nom: `Grand lustre ${deMetal('mithril')}`, niveau: 8, genre: 'meuble', recette: { materiaux: { mithril: 4, bronze: 6, cire: 12, verre: 8 }, jours: 30, metier: 'forgeron' } },
  epee_apparat: { nom: 'Épée d’apparat', niveau: 9, genre: 'parure', recette: { materiaux: { runite: 1, mithril: 1, or: 1, cuir: 1 }, jours: 20, metier: 'forgeron' } },
  couronne: { nom: 'Couronne royale', niveau: 9, genre: 'parure', recette: { materiaux: { mithril: 1, or: 4, emeraude: 2, diamant: 2 }, jours: 25, metier: 'forgeron' } },
  coffre_runite: { nom: `Coffre du trésor à serrures ${deMetal('runite')}`, niveau: 9, genre: 'meuble', recette: { materiaux: { runite: 3, acier: 20, planches: 12, or: 2 }, jours: 45, metier: 'forgeron' } },
  portail_runite: { nom: `Portail de château à ferrures ${deMetal('runite')}`, niveau: 9, genre: 'exterieur', recette: { materiaux: { runite: 3, acier: 12, planches: 40, clous: 20 }, jours: 40, metier: 'forgeron' } },
  grande_cloche: { nom: 'Grande cloche', niveau: 9, genre: 'exterieur', recette: { materiaux: { mithril: 3, bronze: 80, charbon: 40, bois: 30 }, jours: 50, metier: 'forgeron' } },
  trone_legende: { nom: `Trône ${deMetal('mithril')} et ${deMetal('runite')}`, niveau: 9, genre: 'meuble', recette: { materiaux: { mithril: 4, runite: 2, or: 8, marbre_poli: 8, tissu: 8, teinture: 4, plumes: 6 }, jours: 60, metier: 'forgeron' } },
};
