import { MODES } from './bureau';
import type { Appui, Raccourci } from './clavier';
import { trouverRaccourci } from './clavier';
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
  /** Sur ordinateur, cette vue n'est qu'un panneau (Royaume, l'Aide, le catalogue) : les cinq modes répondent encore. */
  panneau?: boolean;
}

export class Clavier {
  /** Touches tenues, par position : on relâche la bonne même si l'outil a changé entre-temps. */
  private readonly tenues = new Map<string, Raccourci>();

  constructor(private readonly s: Session, private readonly commandes: Commandes) {}

  /** Vrai si le jeu a pris la touche (il faut alors empêcher le navigateur d'agir). */
  appuyer(e: Appui & { repeat?: boolean }, o: Situation): boolean {
    const r = trouverRaccourci(e, this.s.outil, this.s.surLaCarte);
    if (!r || o.champ) return false;
    const { commande } = r;
    if (o.couche) {
      const permis = commande === 'echapper' || commande === 'catalogue' || commande === 'royaume' || commande === 'aide' || (!!o.panneau && MODES.has(commande));
      if (permis && !e.repeat) this.commandes[commande]!();
      return permis;
    }
    // Entrée et Espace appuient sur le bouton qui a le focus ; les flèches règlent le curseur.
    if (o.commande && (commande === 'valider' || commande === 'valider-zone' || commande === 'pause')) return false;
    if (o.commande === 'curseur' && /^(Arrow|Home|End|Page)/.test(e.code)) return false;
    if ((commande === 'modele' || commande === 'modelePrecedent') && (o.commande || !aUnModele(this.s))) return false;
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
