import type { Affichage } from '../contrat';
import type { MoteurJeu } from '../moteur';
import { noterIncident } from './incidents';
import { lecturesRatees } from './lectures';
import type { Session } from './session';

/** À chaque image : le temps avance, l'interface se met à jour si besoin, le moteur dessine. */
export interface Boucle {
  arreter(): void;
  /** Temps pris par l'interface seule (hors moteur) sur les dernières images, ms. */
  cout(): { moyen: number; pire: number };
  /** Images dessinées, et fautes rencontrées en route. */
  sante(): { images: number; fautes: number };
}

/** Une partie du travail qui échoue tant d'images de suite ne se remettra pas : on le dit au joueur. Avant, l'image d'après suffit souvent. */
export const TOLERE = 30;

export function lancerBoucle(s: Session, moteur: MoteurJeu, interfaceAJour: () => void, enPanne: (e: unknown) => void, calque: () => void = () => {}): Boucle {
  let actif = true;
  let avant = 0;
  let images = 0;
  let fautes = 0;
  const couts: number[] = [];
  const suites = new Map<string, number>();
  const tenter = (nom: string, faire: () => void): void => {
    try {
      faire();
      suites.delete(nom);
    } catch (e) {
      fautes++;
      const n = (suites.get(nom) ?? 0) + 1;
      suites.set(nom, n);
      if (n >= TOLERE) throw e;
      if (n > 1) return;
      noterIncident(`${nom} : ${String(e)}`);
      console.error(`Image ratée (${nom})`, e);
    }
  };
  let affichage: Affichage | null = null;
  const image = (t: number): void => {
    if (!actif) return;
    try {
      const debut = performance.now();
      const dt = avant ? Math.min(0.1, (t - avant) / 1000) : 0;
      avant = t;
      // Après une pause (onglet caché), le temps ne saute pas.
      tenter('temps', () => s.avancer(dt));
      tenter('interface', interfaceAJour);
      tenter('affichage', () => { affichage = s.affichage(); });
      tenter('calque', calque);
      couts.push(performance.now() - debut);
      if (couts.length > 180) couts.shift();
      const { reel: etat } = s.partie;
      if (affichage) tenter('moteur', () => moteur.rendre(etat, s.camera.vue, affichage!, t / 1000));
      tenter('suites', () => {
        s.brosse.quitter(s.partie.reel, () => moteur.pret(), performance.now());
        s.attente.suivre(moteur.toitsEnAttente(), performance.now());
      });
      images++;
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
    sante: () => ({ images, fautes: fautes + lecturesRatees() }),
  };
}
