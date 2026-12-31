/**
 * Les gens, vus du dessus. Tout est en mètres et ne dépend que de la description, de la pose et de la phase.
 *
 *   dessinerPersonne(ctx, personne, { x, y, angle, pose, phase, … })   la personne, sans son ombre
 *   ombrePersonne(ctx, personne, env, { … })                          son ombre portée, à part
 *   creerPersonnage(personne, { … })                                  les deux, en `ObjetScene`
 *   dessinerAuraJoueur(ctx, { … })                                    la lueur au sol du joueur, à peindre sous les ombres
 *   GRANDEUR, RAYON                                                   facteur de taille, et rayon où tout tient
 *   ATTACHES                                                          selle, étriers, rênes, longe, mancherons, barreau
 *   phaseEnjamber(depasse)                                            phase de la pose `enjamber`, d'après la distance à la clôture
 *   POSES[pose]                                                       durée d'un cycle, avance d'un pas, objets gardés
 *   usagesDe(meuble)                                                  où se mettre pour dormir, s'asseoir, ouvrir, puiser…
 */
export { type Apparence, type Personne, creerApparence, habitant, tenueDe, varianteDe } from './apparence';
export { GRANDEUR, RAYON, centreAuSol, RAYON_AURA, type OptionsAura, creerAuraJoueur, dessinerAuraJoueur, type OptionsPersonne, apparenceDe, creerPersonnage, dessinerPersonne, lumierePersonne, ombrePersonne } from './dessin';
export { type Porte } from './porte';
export { type QualiteOutil } from './objets';
export { ATTACHES, FRANCHISSEMENT, type FichePose, IDS_POSES, POSES, type Pose, mainDroite, phaseEnjamber } from './poses';
export { type Age, type Coiffe, type FicheRole, IDS_ROLES, NOUVEAUX_ROLES, type Objet, ROLES, type Role, type Sexe } from './roles';
export { type Usage, dansLeMonde, dessinerCouverture, dessinerPoutre, usagesDe } from './usages';
export { VARIANTES } from './variantes';
