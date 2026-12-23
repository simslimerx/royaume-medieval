/**
 * Bouton « retour » du téléphone : il referme ce qui est ouvert par-dessus la carte au lieu de quitter le jeu.
 * Dans un cadre isolé l'historique peut être refusé : tout continue alors sans lui.
 */
interface Couche {
  /** Rend vrai si la couche s'est fermée, faux si elle reste (elle a seulement reculé d'une page). */
  reculer(): boolean;
}
const pile: Couche[] = [];
let aIgnorer = 0;
let ecoute = false;

const avancer = (): void => {
  try {
    history.pushState({ couche: pile.length }, '');
  } catch {
    // Pas d'historique ici.
  }
};

export function empiler(c: Couche): void {
  if (pile.includes(c)) return;
  if (!ecoute) {
    ecoute = true;
    addEventListener('popstate', () => {
      if (aIgnorer > 0) return void aIgnorer--;
      const dessus = pile[pile.length - 1];
      if (!dessus) return;
      if (dessus.reculer()) pile.splice(pile.indexOf(dessus), 1);
      else avancer();
    });
  }
  pile.push(c);
  avancer();
}

/** La couche s'est fermée par un bouton de la page : on retire son pas de l'historique. */
export function depiler(c: Couche): void {
  const i = pile.indexOf(c);
  if (i < 0) return;
  pile.splice(i, 1);
  try {
    if (!(history.state as { couche?: number } | null)?.couche) return;
    aIgnorer++;
    history.back();
  } catch {
    aIgnorer = Math.max(0, aIgnorer - 1);
  }
}
