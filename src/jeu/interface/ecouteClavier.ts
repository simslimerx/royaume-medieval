import { contexte } from './actions';
import type { Appui, Condition, Raccourci } from './clavier';
import { raccourcisDe } from './clavier';
import { type Commandes, aUnModele } from './commandes';
import type { Session } from './session';

/** Décide ce que fait une touche ; séparé de la page pour être éprouvé seul. */
export interface Situation {
  /** On écrit dans un champ de texte : tout est coupé (le champ gère lui-même Entrée et Échap). */
  champ: boolean;
  /** Un bouton, un curseur… a le focus. */
  commande: 'bouton' | 'curseur' | null;
  /** Une vue plein écran ou une question couvre la carte. */
  couche: boolean;
  /** Sur ordinateur, cette vue n'est qu'un panneau (Royaume, l'Aide, le catalogue) : la carte est à côté, et ce qui porte `partout` répond encore. */
  panneau?: boolean;
  /** Des mots de la page sont choisis : Ctrl + C les copie. */
  texte?: boolean;
  /** Sous cette vue, le temps continue (la page Royaume) : Espace l'arrête et le relance quand même. */
  tempsQuiCourt?: boolean;
}

/** Même sous une page entière ou une question. */
const TOUJOURS: ReadonlySet<string> = new Set(['echapper', 'catalogue', 'royaume', 'aide']);

/** Ce qui est là pour cette touche : sinon elle n'est pas au jeu (`Tab` garde son rôle dans la page, les flèches bougent la carte). */
const REMPLIE: Record<Condition, (s: Session) => boolean> = {
  modele: aUnModele,
  peinture: (s) => s.outil === 'terrain' || s.main?.genre === 'sol',
  chose: (s) => !s.visite && !s.main && (!!s.selection.cible || !!s.selection.partie || !!s.selection.portail),
  copiable: (s) => contexte(s).actions.some((a) => a.id === 'dupliquer' && !a.inactif),
};

export class Clavier {
  /** Touches tenues, par position : on relâche la bonne même si l'outil a changé entre-temps. */
  private readonly tenues = new Map<string, Raccourci>();

  constructor(private readonly s: Session, private readonly commandes: Commandes) {}

  /** Vrai si le jeu a pris la touche (il faut alors empêcher le navigateur d'agir). */
  appuyer(e: Appui & { repeat?: boolean }, o: Situation): boolean {
    if (o.champ) return false;
    const r = raccourcisDe(e, this.s.outil, this.s.surLaCarte).find((x) => !x.quand || REMPLIE[x.quand](this.s));
    if (!r) return false;
    const { commande } = r;
    const [fleche, tab] = [/^(Arrow|Home|End|Page)/.test(e.code), r.touches.some((t) => t.cle === 'tab')];
    if (o.couche) {
      // À côté de la carte, tout ce qui ne bâtit rien répond encore ; les flèches et Début servent à la page ouverte.
      const permis = (commande === 'pause' && !!o.tempsQuiCourt) || (o.panneau ? !!r.partout && !fleche : TOUJOURS.has(commande));
      if (!permis) return false;
    }
    // Entrée et Espace appuient sur le bouton qui a le focus ; Tab passe au suivant ; les flèches règlent le curseur.
    if (o.commande && (commande === 'valider' || commande === 'valider-zone' || commande === 'pause' || tab)) return false;
    if (o.commande === 'curseur' && fleche) return false;
    // Des mots choisis dans la page se copient comme partout.
    if (commande === 'dupliquer' && o.texte) return false;
    if (r.tenu) {
      if (!e.repeat && !this.tenues.has(e.code)) {
        this.tenues.set(e.code, r);
        this.commandes[commande]!(true);
      }
      return true;
    }
    if (!e.repeat || r.repete) this.commandes[commande]!();
    return true;
  }
  relacher(code: string): void {
    const r = this.tenues.get(code);
    if (!r) return;
    this.tenues.delete(code);
    this.commandes[r.commande]!(false);
  }
  /** La page perd le clavier : plus rien n'est tenu. */
  toutRelacher(): void {
    this.s.oublierEspace();
    for (const code of [...this.tenues.keys()]) this.relacher(code);
  }
}
