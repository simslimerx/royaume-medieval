import type { IdFinition } from '../../../donnees/finitions';
import type { IdRessource } from '../../../donnees/ressources';
import type { Vec } from '../../../rendu/contrat';
import type { Personne } from '../../../rendu/personnages';
import type { Consigne, ResultatTache } from '../lectures';
import type { EtatJeu } from '../../contrat';
import type { EcranRoyaume } from './rubriques';
import type { Standard } from './standard';

/** Une commande de la simulation, à appliquer sur l'état du moment. */
export type Commande = (etat: EtatJeu) => ResultatTache;

/** Ouvrir l'onglet Gens droit sur ce qui concerne quelqu'un, ou sur un avis à écrire ; ou Réserves sur un lieu, Lieux sur l'un d'eux, Équipement sur l'habit. `id` : la personne, le babillard, ou la clé du lieu (`lireEntrepots`). */
export interface SujetGens {
  ecran: 'travaux' | 'salaire' | 'renvoyer' | 'avis' | 'entrepot' | 'personne' | 'heritier' | 'couleurs' | 'lieu' | 'habit';
  id: string;
}
type Zone = NonNullable<Consigne['zone']>;
/** Choisir un coin sur la carte : la page se ferme, puis revient. */
export type Zoner = (travaux: Consigne['travaux'], depuis: Zone | undefined, rendre: (z: Zone | null) => void) => void;

/** Où mène un bouton de Royaume : la page se ferme et le jeu s'ouvre là. `dormir`, `ranger`, `abris`, `champs`, `clotures`, `village` : cette section de Construire, et la case de ce que l'on conseille ; `batir` : les murs ; `commun` : on trace une zone commune ; `agir` : le mode Agir. */
export type Destination = 'dormir' | 'ranger' | 'reserve' | 'abris' | 'champs' | 'betes' | 'clotures' | 'village' | 'batir' | 'commun' | 'agir';

/** Ce que la page prête à ses rubriques. */
export interface Outils {
  /** Titres, lignes, petits boutons, cases et rangées du standard (`GUIDE.md`). */
  readonly std: Standard;
  /** Ferme la page et ouvre le jeu au bon endroit, avec une phrase s'il en faut une. Absent : on ne mène nulle part d'ici. */
  mener?(ou: Destination, dit?: string, type?: string): void;
  /** Passe à une autre page de Royaume. */
  aller(vers: EcranRoyaume, sujet?: SujetGens): void;
  /** Ferme la page, une pancarte en main pour ce lieu (sa clé). Absent : on ne pose rien d'ici. */
  planter?(cle: string): void;
  /** Ferme la page et montre ce lieu en Regarder. Absent : `montrer`. */
  regarder?(cle: string, ou: Vec): void;
  /** Ferme la page : ton personnage va voir le marchand, et Commerce se rouvre quand il arrive. Absent : on n'y va pas d'ici. */
  versMarchand?(): void;
  /** Ferme la page, va chez cette famille et ouvre sa petite carte. Absent : « Voir » ne fait que montrer l'endroit. */
  famille?(id: string, ou: Vec): void;
  /** Une phrase en haut de la page, comme la réponse à une commande. */
  dire(texte: string): void;
  /** Ferme la page et montre cet endroit sur la carte : ce que fait « Voir ». */
  montrer(cle: string, ou: Vec): void;
  /** Écrit un nombre ; avec les niveaux, les grands nombres comme dans la barre du haut : « 120 k ». */
  nombre(n: number): string;
  /** Ouvre une lettre par-dessus la page. */
  lire(id: string): void;
  /** Redessine la page après un choix fait ici. */
  peindre(): void;
  /** Passe une commande et montre la réponse en haut de la page. `dit` : la phrase quand tout va bien. Null : rien n'est branché. */
  agir(commande: Commande, dit?: string): ResultatTache | null;
  /** Comme `agir`, là où rien ne doit bouger sous le doigt : ce qui se voit déjà n'est dit qu'à la voix. Un refus, ou des bras pleins, se montre. */
  agirSurPlace(commande: Commande): ResultatTache | null;
  /** Les commandes sont-elles branchées ? Sinon, pas de boutons. */
  readonly peutAgir: boolean;
  /** Absent : on ne peut pas choisir un coin sur la carte. */
  zoner?: Zoner;
  /** Voir sur la carte les zones de tous ses employés. */
  zones?(): void;
  /** Referme la page : la suite se passe sur la carte. */
  quitter(): void;
  /** Prend cet objet en main pour le poser sur la carte : la page se ferme. Absent : on ne pose rien d'ici. */
  poser?(type: string): void;
  /** « Placer » : ferme la page, et l'on choisit sur la carte où vivra cette famille. Absent hors du jeu. */
  placer?(familleId: string): void;
  /** « Voir » souligné des pages d'avant le standard ; les autres prennent `std.voir`. */
  voir(cle: string, quoi: string, ou: Vec): HTMLElement;
  section(titre: string, ...corps: (HTMLElement | null)[]): HTMLElement;
  cadre(classe: string, lignes: HTMLElement[]): HTMLElement;
  vide(texte: string): HTMLElement;
  tuile(valeur: string, texte: string, alerte?: boolean): HTMLElement;
  /** Moins, le nombre, plus. */
  compteur(o: { cle: string; nom: string; valeur: number; min: number; max: number; regler(v: number): void }): HTMLElement;
  dessinRes(ou: string, id: IdRessource): HTMLCanvasElement;
  /** Null : ce meuble n'est pas au catalogue. */
  dessinMeuble(ou: string, x: { type: string; modele: number; finition: IdFinition }): HTMLCanvasElement | null;
  dessinGens(ou: string, p: { id: string; nom: string; personne: Personne }): HTMLCanvasElement;
  marchand(): HTMLCanvasElement;
}
export interface Rubrique {
  /** Relit l'état ; ce qu'elle rend dit s'il faut redessiner. */
  lire(etat: EtatJeu): unknown;
  corps(): HTMLElement;
  /** Combien de lignes sa rangée « À faire » aurait : le point rouge de la bulle, même quand la page n'est pas ouverte. Absent : elle n’en a pas. */
  presse?(etat: EtatJeu): number;
  /** Quitte un écran intérieur ; faux s'il n'y en a pas. */
  reculer(): boolean;
  ouvrir(sujet?: SujetGens): void;
}
