import { surveillerMisesAJour } from './mise-a-jour';

// Ajouté à chaque page du site construit par `scripts/application.ts`.
// L'invitation à installer se fait sur la page d'accueil, jamais par-dessus le jeu.
addEventListener('beforeinstallprompt', (e) => e.preventDefault());
void surveillerMisesAJour();
