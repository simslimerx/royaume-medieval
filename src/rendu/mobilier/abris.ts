import { creerHutte } from '../chantiers/abri';
import type { DessinPose } from './registre';

/** La hutte finie est la dernière étape de son chantier : un seul dessin, rien ne saute quand l'ouvrage s'achève. Entrée vers +y. */
export const hutteBranches: DessinPose = ({ graine, modele }) => creerHutte(graine, { modele });
