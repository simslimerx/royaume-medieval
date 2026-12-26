/**
 * Bouton « retour » du téléphone : il recule d'un cran dans le jeu (vue ouverte, tiroir, chose choisie, outil) au lieu de
 * le quitter. Dans un cadre isolé l'historique peut être refusé : tout continue alors sans lui.
 */
interface Couche {
  /** Rend vrai si la couche s'est fermée, faux si elle reste (elle a seulement reculé d'un cran). */
  reculer(): boolean;
}
const pile: Couche[] = [];
/**
 * Pas ajoutés à l'historique. Il peut y en avoir plus que de couches : une couche fermée par un bouton laisse le sien, qui
 * resservira. Le retirer aussitôt serait risqué, le navigateur ne reculant qu'un peu plus tard.
 */
let pas = 0;
let ecoute = false;

const completer = (): void => {
  try {
    while (pas < pile.length) {
      history.pushState({ couche: pas + 1 }, '');
      pas++;
    }
  } catch {
    // Pas d'historique ici.
  }
};

export function empiler(c: Couche): void {
  if (pile.includes(c)) return;
  if (!ecoute) {
    ecoute = true;
    addEventListener('popstate', () => {
      if (!pas) return;
      pas--;
      const dessus = pile[pile.length - 1];
      // Un pas resté là sans rien à fermer : le joueur voulait vraiment reculer.
      if (!dessus) return history.back();
      if (dessus.reculer()) {
        const i = pile.indexOf(dessus);
        if (i >= 0) pile.splice(i, 1);
      }
      completer();
    });
  }
  pile.push(c);
  completer();
}

/** La couche s'est fermée par un bouton de la page. */
export function depiler(c: Couche): void {
  const i = pile.indexOf(c);
  if (i >= 0) pile.splice(i, 1);
}
