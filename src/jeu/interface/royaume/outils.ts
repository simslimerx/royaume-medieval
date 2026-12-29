import type { IdRessource } from '../../../donnees/ressources';
import type { Vec } from '../../../rendu/contrat';
import type { Personne } from '../../../rendu/personnages';
import type { Consigne, ResultatTache } from '../lectures';
import type { EtatJeu } from '../../contrat';

/** Une commande de la simulation, à appliquer sur l'état du moment. */
export type Commande = (etat: EtatJeu) => ResultatTache;

/** Ouvrir l'onglet Gens droit sur ce qui concerne quelqu'un, ou sur un avis à écrire ; ou Réserves sur un lieu. `id` : la personne, le babillard, ou la clé du lieu (`lireEntrepots`). */
export interface SujetGens {
  ecran: 'travaux' | 'salaire' | 'renvoyer' | 'avis' | 'entrepot' | 'personne' | 'heritier' | 'couleurs';
  id: string;
}
type Zone = NonNullable<Consigne['zone']>;
/** Choisir un coin sur la carte : la page se ferme, puis revient. */
export type Zoner = (travaux: Consigne['travaux'], depuis: Zone | undefined, rendre: (z: Zone | null) => void) => void;

/** Ce que la page prête à ses rubriques. */
export interface Outils {
  /** Écrit un nombre ; avec les niveaux, les grands nombres comme dans la barre du haut : « 120 k ». */
  nombre(n: number): string;
  /** Ouvre une lettre par-dessus la page. */
  lire(id: string): void;
  /** Redessine la page après un choix fait ici. */
  peindre(): void;
  /** Passe une commande et montre la réponse en haut de la page. `dit` : la phrase quand tout va bien. Null : rien n'est branché. */
  agir(commande: Commande, dit?: string): ResultatTache | null;
  /** Les commandes sont-elles branchées ? Sinon, pas de boutons. */
  readonly peutAgir: boolean;
  /** Absent : on ne peut pas choisir un coin sur la carte. */
  zoner?: Zoner;
  /** Referme la page : la suite se passe sur la carte. */
  quitter(): void;
  /** Prend cet objet en main pour le poser sur la carte : la page se ferme. Absent : on ne pose rien d'ici. */
  poser?(type: string): void;
  /** « Voir » : la carte va à cet endroit. */
  voir(cle: string, quoi: string, ou: Vec): HTMLElement;
  section(titre: string, ...corps: (HTMLElement | null)[]): HTMLElement;
  cadre(classe: string, lignes: HTMLElement[]): HTMLElement;
  vide(texte: string): HTMLElement;
  tuile(valeur: string, texte: string, alerte?: boolean): HTMLElement;
  /** Moins, le nombre, plus. */
  compteur(o: { cle: string; nom: string; valeur: number; min: number; max: number; regler(v: number): void }): HTMLElement;
  dessinRes(ou: string, id: IdRessource): HTMLCanvasElement;
  dessinGens(ou: string, p: { id: string; nom: string; personne: Personne }): HTMLCanvasElement;
  marchand(): HTMLCanvasElement;
}
export interface Rubrique {
  /** Relit l'état ; ce qu'elle rend dit s'il faut redessiner. */
  lire(etat: EtatJeu): unknown;
  corps(): HTMLElement;
  /** Quitte un écran intérieur ; faux s'il n'y en a pas. */
  reculer(): boolean;
  ouvrir(sujet?: SujetGens): void;
}
