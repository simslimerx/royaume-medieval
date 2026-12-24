import type { Affichage } from '../contrat';
import type { MoteurJeu } from '../moteur';
import { toitsEnAttente } from './attenteToits';
import type { Session } from './session';

/** À chaque image : le temps avance, l'interface se met à jour si besoin, le moteur dessine. */
export interface Boucle {
  arreter(): void;
  /** Temps pris par l'interface seule (hors moteur) sur les dernières images, ms. */
  cout(): { moyen: number; pire: number };
}

export function lancerBoucle(s: Session, moteur: MoteurJeu, interfaceAJour: () => void, enPanne: (e: unknown) => void, calque: (affichage: Affichage) => void = () => {}): Boucle {
  let actif = true;
  let avant = 0;
  const couts: number[] = [];
  const image = (t: number): void => {
    if (!actif) return;
    try {
      const debut = performance.now();
      // Après une pause (onglet caché), le temps ne saute pas.
      s.avancer(avant ? Math.min(0.1, (t - avant) / 1000) : 0);
      avant = t;
      interfaceAJour();
      const affichage = s.affichage();
      calque(affichage);
      couts.push(performance.now() - debut);
      if (couts.length > 180) couts.shift();
      moteur.rendre(s.partie.etat, s.camera.vue, affichage, t / 1000);
      s.attente.suivre(toitsEnAttente(moteur), performance.now());
    } catch (e) {
      actif = false;
      enPanne(e);
      return;
    }
    requestAnimationFrame(image);
  };
  requestAnimationFrame(image);
  return {
    arreter: () => { actif = false; },
    cout: () => ({ moyen: couts.reduce((a, b) => a + b, 0) / Math.max(1, couts.length), pire: Math.max(0, ...couts) }),
  };
}
