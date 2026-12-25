import { creerHutte } from '../chantiers/abri';
import { creerBabillard, marqueDe } from '../chantiers/babillard';
import type { DessinPose } from './registre';

/** La hutte finie est la dernière étape de son chantier : un seul dessin, rien ne saute quand l'ouvrage s'achève. Entrée vers +y. */
export const hutteBranches: DessinPose = ({ graine, modele }) => creerHutte(graine, { modele });

/** Le babillard porte ses feuilles, et la couleur de sa zone : `teinte` si le joueur l'a choisie. Il se lit depuis +y. */
export const babillard: DessinPose = ({ graine, modele, teinte, feuilles }) => creerBabillard(graine, { avis: feuilles, marque: teinte ?? marqueDe(graine), auvent: modele === 1 ? 'chaume' : 'bardeaux' });
