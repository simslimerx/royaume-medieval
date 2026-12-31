import './interface/styles/jeu.css';
import { demarrer } from './interface/demarrage';

// Le garde de jeu.html n'a plus rien à surveiller.
document.documentElement.dataset['lance'] = 'oui';
// Prise pour `scripts/essai-jeu.mjs` : lire l'état et la fluidité, rien d'autre. Absente à l'écran de départ.
void demarrer(document.querySelector<HTMLElement>('#jeu')!, (app) => Object.assign(window, { jeu: app ?? undefined }));
