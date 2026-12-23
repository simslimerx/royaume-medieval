import './interface/styles/jeu.css';
import { demarrer } from './interface/demarrage';

void demarrer(document.querySelector<HTMLElement>('#jeu')!).then((app) => {
  document.querySelector('#attente')?.remove();
  // Prise pour `scripts/essai-jeu.mjs` : lire l'état et la fluidité, rien d'autre.
  if (app) Object.assign(window, { jeu: app });
});
