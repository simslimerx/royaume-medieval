import { avecNiveaux } from './etages-maisons';
import { solDe } from './niveaux-grille';
import { surLEscalier } from './niveaux-marche';
import type { PlanMaison } from '../modele/plan';
import { etatDebout, maisonDebout } from './agrandir';
import { lieuFerme } from './atteindre';
import { attendSaVendange, attendSonLait } from './fours';
import type { IdRessource } from '../donnees/ressources';
import { MOBILIER } from '../donnees/mobilier';
import { AVEC_ARTICLE, RESERVES_ARTICLE } from './donnees/ressources';
import type { EtatJeu } from '../jeu/contrat';
import { graineTexte } from '../rendu/alea';
import { estHalle, pieceSous } from '../modele';
import type { Vec } from '../rendu/contrat';
import { bonusAlternance, perduAuGel, recolteDe, resteAMurir } from './champs';
import { type IdMetier, METIERS } from '../donnees/metiers';
import type { Avis, Chantier, IdEtape, IdCulture, Priorite, Consigne, Contenu, EtapeMaison, Etal, GenreTravail, MarqueSol, Ordre, OrigineFriche, Personne, PhaseParcelle, Statut, Tache, Venue } from './contrat';
import { SEUILS } from './donnees/besoins';
import { ABATTAGE, REPOUSSE, TRAVAUX } from './donnees/travaux';
import { nomDuChamp } from './cultures';
import { feuDeCuisine, rationsPretes } from './cuisine';
import { estArrose } from './eau';
import { GRAINS } from './garde-manger';
import { rangAuRepos } from './treilles';
import { type Feu, avancee, feuxDe } from './gens';
import { grilleDe } from './grille';
import { MINUTES_JOUR, type Monde, RIEN, changer, entrees, froideur, heureDeRepos, ouvrir, quantite, total, vue, parEtat, sourceDe } from './monde';
import { placeAssise } from './roles';
import { estFemme, metierDit, phrasePlainte } from './embauche';
import { ETAPES_CHANTIER, ETAPES_MAISON, NOMS_ETAPES, type PhaseMaison } from './donnees/chantiers';
import { batiMaisonDe, estCouverte } from './bati';
import { type DevisChantier, type LigneDevis, devisChantier, disponible, manqueEnTout, attenteDePose, auMetre, besoinDe, heuresEnPlus, heuresMaison, materiauxAttendus, planDe, resteDe } from './chantiers';
import { faitDuTravail, nomEtape } from './libelles';
import { nomOuvrage, totalAuMetre } from './ouvrages';
import { capaciteDe, conteneursDe, rationsDe, tailleDuSac } from './stocks';
import { porteUnSac, sacPorte } from './tas';
import { quantiteEnClair } from '../economie';
import { deLaCle } from './entrepots';
import { estPorteur, partitif, rangerAuRepos } from './ramassage';
import type { Personne as Apparence } from '../rendu/personnages/apparence';
import type { OptionsPersonne } from '../rendu/personnages/dessin';
import { type Signe, apparence, couche, croiser, devantSoi, franchit, gesteDeTache, optionsDe, porteSurLui, poseDe, regard, remettreLettre, seauDe, signeDe } from './dessin';
import { auPresDe, enAttente, entend } from './ordres';
import { HALTE_TOUCHER } from './donnees/vocations';
import { ID_JOUEUR } from './donnees/depart';
import { gensDesFamilles } from './familles-vie';
import { TEINTES } from './donnees/lignee';
import { enNoces, enPromenade, gensDeLaMaisonnee } from './maisonnee-vie';
import { aCeLieu, cleMaison, lieuDe as lieuNomme, nomDonne } from './noms-lieux';
import { bouchesDesPetits, petitAide } from './ages';
import { remiseEnCours } from './visites';
import { ROLES_CHANTIER, type Geste } from './donnees/postes';
import { avancerPerche, posteAuChantier, posteEnEquipe } from './postes';
import { type VueAttelage, attelage as attelageDe, dessinDuMeneur } from './attelage';
import { accorder } from './temps';
import { rentreManger } from './voyage';
import { phraseVocation } from './vocation';
import type { IdOutil, IdQualite } from './donnees/outils';
import { enMain } from './outils';
import { type Travail, auTravail, choisirTravail, estTransport, raisonBlocage, seulAuChamp, tousLesTravaux, travailDe, lireSciage } from './travaux';

/** Lire la simulation : ce que le moteur dessine et ce que l'interface affiche. Rien ici ne change l'état. */

/** Un plan de travail pour lire : jamais refermé. Gardé pour les lectures d'un même état. */
const lus = new WeakMap<EtatJeu, Monde>();
export function lire(recu: EtatJeu): Monde | null {
  const etat = sourceDe(recu);
  if (!etat.simulation || !etat.carte) return null;
  let m = lus.get(etat);
  if (!m) {
    lus.set(etat, (m = ouvrir(etat)));
    // Une réserve qu'on vient de poser, temps arrêté, se voit déjà.
    accorder(m);
    // Tout ce qui lit `m.etat` voit la même chose que `m` : un chantier ouvert à l'instant y est déjà.
    m.etat = vue(m);
  }
  return m;
}
/** L'état tel que l'écran doit le lire, ce qu'on vient de poser compris. */
const aJour = (etat: EtatJeu): EtatJeu => lire(etat)?.etat ?? etat;
export const devisDuChantier = (etat: EtatJeu, id: string): DevisChantier | null => devisChantier(aJour(etat), id);
export const toutCeQuiManque = (etat: EtatJeu): LigneDevis[] => manqueEnTout(aJour(etat));

export type Pose = 'debout' | 'marche' | 'travaille' | 'mange' | 'dort' | 'se_chauffe' | 'se_repose';
export interface Gens {
  id: string;
  nom: string;
  /** `libre` : ne pas proposer d'ordre. */
  statut: Statut;
  vocation: IdMetier;
  /** Sa file d'ordres directs, et ses ordres permanents. */
  ordres: readonly Ordre[];
  consignes: readonly Consigne[];
  /** Un ordre l'attend, qu'il n'a pas entendu. */
  enAttente: boolean;
  /** Le personnage du joueur peut lui parler d'ici. */
  aPortee: boolean;
  /** Position exacte à cet instant, entre deux minutes de jeu : elle glisse sans saut. */
  x: number;
  y: number;
  /** Direction du regard, en radians (0 : vers la droite). */
  angle: number;
  pose: Pose;
  /** Le travail en cours, pour choisir le geste et l'outil. */
  travail?: GenreTravail;
  /** L'outil qu'elle a en main et sa qualité, pour le dessin (`activerOutils`). Absent : les mains nues, ou réglage éteint. */
  outil?: { outil: IdOutil; qualite: IdQualite };
  /** Lit ou feu occupé. */
  meubleId?: string;
  porte: Contenu;
  /** À donner tels quels à `dessinerPersonne(ctx, personne, dessin)`. `personne` est toujours le même objet pour la même personne. */
  personne: Apparence;
  dessin: OptionsPersonne;
  /** « Bûcheron ». */
  metier: string;
  /** Journalier : il arrive, attend qu'on lui parle (`engager`), ou s'en va. */
  venue?: Venue['etape'];
  /** Le marchand ambulant : il arrive, tient son étal, ou s'en va. */
  etal?: Etal['etape'];
  /** Centre de sa halte quand il tient son étal : `creerHalteMarchand` posé là, lui à `x`, `y`. Absent : pas la place, il est debout tout seul. */
  halte?: Vec;
  /** Le même centre, quand sa charrette ne tenait nulle part : ne dessine que la toile et ses marchandises, sans charrette ni âne. */
  halteReduite?: Vec;
  /** À la solde du joueur : pièces par jour (0 : nourri et logé), jours payés d'avance (négatif : en retard), et ce dont il se plaint, en une phrase. */
  contrat?: { salaire: number; payes: number; plainte?: string };
  /** Son rôle parmi ceux du même ouvrage (`toit`, `passeur`, `scier`…), le geste voulu et la phrase. `geste` : la pose à dessiner dès qu'elle existe ; `dessin.pose` la remplace d'ici là. */
  poste?: { role: string; geste: Geste; fait: string };
  /** Il est monté : à dessiner par-dessus les murs et le toit, à `hauteur` mètres du sol. `x`, `y` disent où. */
  perche?: 'echelle' | 'toit' | 'echafaudage';
  hauteur?: number;
  /** −1 à −5 sous la montagne (`Personne.etage`). Absent : à la surface, ou à −1 si sa case y est creusée. */
  etage?: number;
  /** Le niveau de la maison où on le voit, à la minute près : 1 et 2 les étages, 3 le grenier, −1 et −2 les sous-sols. Absent : en bas, ou dehors. */
  auNiveau?: number;
  /** Dans une échelle ou un escalier : 0 en bas de la volée, 1 en haut. */
  monte?: number;
  /** Un besoin qui presse : le signe à montrer au-dessus d'elle. Absent quand tout va, et tant que les besoins n'existent pas. */
  signe?: Signe;
  /** « Abat un arbre », « Dort dehors »… */
  phrase: string;
  /** Où elle est : sous un toit fermé (à cacher tant que le toit l'est), sous une halle, ou dehors. `maisonId` : la maison ou la halle. */
  lieu: 'dehors' | 'halle' | 'dedans';
  maisonId?: string;
  /** Hutte où elle dort, à `x`, `y` : dessine-la dessous, cachée par les branches. */
  abri?: string;
  /** De cette famille (`Famille.id`) : elle ne reçoit aucun ordre, et n'est pas dans `simulation.personnes`. */
  famille?: string;
  /** Porte ou portail qu'elle tient ouvert en passant : à dessiner ouvert, quoi que dise l'état d'un portail. */
  passage?: string;
}

const majuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
/** `seul` : on ne fait que se déplacer. */
/** Un employé sans liste attend la sienne, quoi qu'il fasse de ses mains : la phrase ne change pas d'une minute à l'autre. */
const attendDuTravail = (p: Personne): string => (p.contrat && p.statut === 'solde' && !p.consignes.length && !p.consignesEnAttente ? 'Attend une liste de travaux' : 'Attend du travail');
function phraseDe(m: Pick<Monde, 'etat' | 'sim'>, p: Personne, t: Travail | null, seul: boolean, attend: boolean, enfant = false): string {
  if (p.etal) return { aller: 'Vient tenir son étal', tenir: 'Tient son étal', repartir: 'Reprend la route' }[p.etal.etape];
  if (p.venue && p.venue.etape !== 'attendre') return p.venue.etape === 'aller' ? 'Vient chercher du travail' : 'S’en va';
  if (p.venue && (p.activite.genre === 'oisif' || p.activite.genre === 'vaquer')) return 'Cherche du travail';
  if (p.visite) return { aller: attend ? 'T’attend avec une lettre' : 'T’apporte une lettre', remettre: 'Te remet une lettre', repartir: 'S’en retourne' }[p.visite.etape];
  const a = p.activite;
  const enRoute = a.etape !== 'faire';
  if (p.alite !== undefined && (a.genre === 'dormir' || a.genre === 'oisif')) return enRoute ? 'Est à bout : va se coucher' : 'Est à bout : garde le lit';
  switch (a.genre) {
    case 'dormir': return enRoute ? 'Va se coucher' : a.meubleId ? (a.meubleId.startsWith('objet') ? 'Dort dans sa hutte' : 'Dort dans son lit') : a.vers ? 'Dort par terre, à l’abri' : 'Dort dehors';
    case 'manger': if (a.siege !== undefined) return enRoute ? 'Va s’asseoir à table' : a.cuit ? 'Mange chaud, à table' : 'Mange à table';
      return a.etape === 'livrer' ? 'Va cuire son repas' : enRoute ? 'Va manger' : a.cuit ? 'Mange un repas chaud' : 'Mange';
    case 'boire': return enRoute ? 'Va boire' : 'Boit';
    case 'se_chauffer': return enRoute ? 'Va se chauffer' : 'Se chauffe près du feu';
    case 'se_laver': return enRoute ? 'Va se laver' : 'Prend son bain';
    case 'veiller': return `Porte à ${a.soin} à ${((q) => (!q ? 'quelqu’un' : q.id === ID_JOUEUR ? 'ton personnage' : q.nom))(m.sim.personnes.find((x) => x.id === a.vers))}`;
    case 'se_frayer': return a.par === 'fenetre' ? 'Sort par la fenêtre' : enRoute ? 'Est enfermé : va s’ouvrir un passage' : a.par === 'mur' ? 'Ouvre le mur pour sortir, et le refait' : 'Ouvre la clôture pour sortir, et la refait';
    case 'souffler': return 'Reprend son souffle';
    case 's_abriter': return enRoute ? 'Court s’abriter' : 'S’abrite du gros temps';
    case 'porter': if (porteUnSac(a)) return a.etape === 'aller' ? 'Va chercher le sac' : 'Porte le sac';
      return phraseRangement(m, p) ?? phraseTournee(m, p) ?? (t ? majuscule(faitDuTravail(m, t)) : 'Porte à la réserve');
    case 'travailler': return t?.cle[0] === 'r' ? (enRoute ? 'Accourt avec un seau' : 'Éteint le feu à pleins seaux') : t && enRoute && lireSciage(t.cle) ? 'Va scier des planches' : t ? majuscule(faitDuTravail(m, t)) : attendDuTravail(p);
    case 'se_deplacer': return p.cherche !== undefined ? 'Cherche son chemin' : p.ordres.some((o) => o.id === a.ordre && o.genre === 'prevenir') ? 'Va donner un ordre' : 'Va où tu l’envoies';
    // Un employé qui vaque n'a rien à faire : le dire, au lieu de « Fait le tour des champs ». Sa vraie partie s'ouvrait ainsi.
    case 'vaquer': return enfant ? 'Joue près de la maison' : p.contrat && p.statut === 'solde' ? attendDuTravail(p) : phraseVocation(p);
    case 'conduire': return a.quoi === 'charger' ? 'Charge la charrette' : a.quoi === 'decharger' ? 'Décharge la charrette' : 'Mène la charrette';
    case 'oisif': return enfant ? 'Joue près de la maison' : seul ? 'Regarde autour de lui' : p.voyage ? 'Va où tu l’envoies' : a.halte ? 'S’arrête un instant' : p.statut === 'joueur' && m.sim.travailSeul === false ? 'Attend tes ordres' : attendDuTravail(p);
  }
}

/** « Va ranger le bois », « Range le bois au bûcher », « Range les fruits dans la caisse » : le personnage du joueur, de lui-même. Null : ce n'est pas cela. */
function phraseRangement(m: Pick<Monde, 'etat' | 'sim'>, p: Personne): string | null {
  const { cle, ordre, ressource, etape, vers } = p.activite;
  if (p.statut !== 'joueur' || ordre !== undefined || !ressource || (cle !== undefined && !cle.startsWith('g:'))) return null;
  const quoi = AVEC_ARTICLE[ressource];
  if (etape === 'aller') return `Va ranger ${quoi}`;
  const la = vers === undefined ? undefined : conteneursDe(m.etat).get(vers);
  const type = la?.type;
  // Sous une halle, ou dans une maison qui a un nom, c'est le lieu qui se dit : « Range la pierre à la Grande Halle ».
  const maison = la && pieceSous(m.etat, la)?.maison.id;
  const chez = maison === undefined ? undefined : lieuNomme(m.etat, cleMaison(maison));
  if (chez && (chez.genre === 'halle' || nomDonne(m.etat, chez.cle) !== undefined)) return `Range ${quoi}${aCeLieu(m.etat, chez.cle)}`;
  const [, article, nom] = /^(un|une|des) (.+)$/.exec(RESERVES_ARTICLE[type ?? ''] ?? '') ?? [];
  if (!nom) return cle === undefined ? null : `Range ${quoi}`;
  const elide = article !== 'des' && /^[aeiouyéèêâîôû]/.test(nom);
  // On dépose au bûcher, à la meule ; on met dans un coffre.
  const dehors = Object.hasOwn(MOBILIER, type!);
  const ou = article === 'des' ? (dehors ? 'aux ' : 'dans les ') : elide ? (dehors ? 'à l’' : 'dans l’') : article === 'une' ? (dehors ? 'à la ' : 'dans la ') : dehors ? 'au ' : 'dans le ';
  return `Range ${quoi} ${ou}${nom}`;
}
/** « Rapporte 3 bûches et des fruits », « Ramasse des fruits en passant ». Null : ce n'est pas une tournée. */
function phraseTournee(m: Pick<Monde, 'sim'>, p: Personne): string | null {
  const a = p.activite;
  if (!a.cle?.startsWith('m:') && !estPorteur(m, p)) return null;
  const trop = deLaCle(a.cle)?.trop;
  const [premier, ...autres] = entrees(p.porte).sort((x, y) => Number(y[0] === a.ressource) - Number(x[0] === a.ressource));
  if (a.puis && a.ressource) return `Ramasse ${partitif(a.ressource)} en passant`;
  if (a.etape === 'aller') return premier && a.ressource && !Object.hasOwn(p.porte, a.ressource) ? `Ramasse ${partitif(a.ressource)} en passant` : a.ressource ? `Va chercher ${partitif(a.ressource)}${trop ? ' en trop' : ''}` : null;
  if (!premier) return null;
  const quoi = [premier[1] >= 1 ? quantiteEnClair(premier[0], Math.floor(premier[1] + 1e-6)) : partitif(premier[0]), ...autres.map(([r]) => partitif(r))];
  return `${trop ? 'Emporte ailleurs' : 'Rapporte'} ${quoi.length > 1 ? `${quoi.slice(0, -1).join(', ')} et ${quoi.at(-1)}` : quoi[0]}`;
}
/** La même, avec ce qu'il mène : « Rapporte 12 bûches avec son âne », « à la brouette », « avec la charrette ». */
function phraseAuBat(m: Pick<Monde, 'sim'>, p: Personne): string | null {
  const dit = p.mene && p.mene.avec !== 'araire' && p.mene.avec !== 'selle' && !p.mene.geste && !p.mene.longe && p.activite.genre === 'porter' ? phraseTournee(m, p) : null;
  if (dit && p.mene!.avec !== 'bat') return `${dit} ${p.mene!.avec === 'brouette' ? 'à la brouette' : 'avec la charrette'}`;
  return dit && `${dit} avec son ${m.sim.attelage?.betes.find((b) => b.id === p.mene!.bete)?.espece === 'cheval' ? 'cheval' : 'âne'}`;
}
/** « Transporte avec la charrette ». Null : rien de plus à dire. */
function phraseDeBete(m: Pick<Monde, 'sim'>, p: Personne): string | null {
  if (p.monture !== undefined) return 'Va à son cheval';
  if (!p.mene) return null;
  const ane = m.sim.attelage?.betes.find((b) => b.id === p.mene!.bete)?.espece !== 'cheval';
  if (p.mene.geste) return p.mene.descend ? 'Met pied à terre' : 'Monte en selle';
  if (p.mene.longe) return 'Mène son cheval à pied';
  if (p.activite.cle?.[0] === 'z') return ane ? 'Ramène son âne' : 'Ramène son cheval';
  if (p.activite.genre === 'conduire' && p.activite.etape === 'faire') return null;
  if (p.activite.genre === 'conduire' && p.mene.avec !== 'charrette') return 'Va atteler la charrette';
  return { brouette: 'Pousse sa brouette', charrette: 'Mène la charrette', bat: ane ? 'Transporte avec son âne' : 'Transporte avec son cheval', araire: ane ? 'Laboure avec son âne' : 'Laboure avec son cheval', selle: 'Va à cheval' }[p.mene.avec];
}
function lieuDe(etat: EtatJeu, p: Vec): Pick<Gens, 'lieu' | 'maisonId'> {
  const ici = pieceSous(etatDebout(etat), p);
  return ici ? { lieu: estHalle(ici.maison, ici.piece.id) ? 'halle' : 'dedans', maisonId: ici.maison.id } : { lieu: 'dehors' };
}
/** Sur son siège, tourné vers la table. */
function assis(m: Monde, p: Personne): { x: number; y: number; angle: number; abri?: string } | null {
  const { genre, etape, siege } = p.activite;
  return genre === 'manger' && etape === 'faire' && siege !== undefined ? placeAssise(m, p, siege) : null;
}
/** Les gens de la simulation, tels qu'il faut les dessiner à cet instant. */
const gensDuPays = (etat: EtatJeu): readonly Gens[] => {
  const m = lire(etat);
  if (!m) return [];
  const vues = m.sim.personnes.map((p) => {
    const v = avancee(etat, m, p);
    const passage = v.reste.length && !(p.file ?? 0) ? franchit(grilleDe(etat, undefined, p.auNiveau ? solDe(p) : undefined), p, v.ou, v.reste) : null;
    return { ...v, passage, angle: regard(v.ou, v.reste, devantSoi(passage)) };
  });
  const froid = froideur(m);
  const messager = remiseEnCours(m.sim.personnes);
  const depuis = etat.horloge.heure * 60 - Math.floor(etat.horloge.heure * 60 + 1e-6);
  return m.sim.personnes.map((p, i) => {
    const t = travailDe(m, p.activite.cle);
    const v = vues[i]!;
    const signe = m.sim.seulement || p.statut === 'libre' ? undefined : signeDe(p);
    const a = p.activite;
    // La lettre passe de main en main : ils se font face.
    const face = messager && (p === messager ? m.sim.personnes.find((q) => q.id === ID_JOUEUR) : p.id === ID_JOUEUR ? messager : undefined);
    const enMarche = !face && v.reste.length > 0 && !(p.file ?? 0);
    const marche = p.escalier ? surLEscalier(etat, p, Math.max(0, depuis)) : null;
    const lit = face ? null : marche ?? couche(etat, p) ?? assis(m, p);
    const { passage } = v;
    // Par-dessus une clôture, on ne s'écarte pas de son trait.
    // Son poste, et ce qu'il y fait à cet instant.
    const chantier = a.genre === 'travailler' && a.etape === 'faire' && a.cle?.[0] === 'c' ? posteAuChantier(m, p, a.cle, false) : null;
    const equipe = !chantier && t && a.genre === 'travailler' && a.etape === 'faire' ? posteEnEquipe(m, p, t, false) : null;
    const haut = p.perche ? avancerPerche(p.perche, Math.max(0, depuis)) : undefined;
    const enRoute = haut ? (haut.vers && haut.t >= 1 ? Math.hypot(haut.vers.x - haut.x, haut.vers.y - haut.y) > 0.25 : haut.t < 1 && !(haut.but === 'echelle' && haut.vers && haut.t > 0.69)) : false;
    const geste: Geste | undefined = haut ? (enRoute ? (haut.t < 1 ? (chantier?.role === 'passeur' && haut.vers ? 'monter_piece' : 'grimper_echelle') : 'marcher') : chantier?.place?.geste ?? (haut.t < 1 ? 'grimper_echelle' : 'marcher')) : enMarche ? undefined : chantier?.place?.geste ?? equipe?.geste ?? (a.genre === 'travailler' && a.etape === 'faire' ? gesteDeTache(m, t) : undefined);
    const objet = haut || enMarche || geste === 'monter_piece' ? chantier?.place?.objet ?? seauDe(p) : undefined;
    const outil = enMain(m, p, t);
    const ou = haut ? { x: haut.x, y: haut.y } : lit ?? (passage?.pose === 'enjamber' ? v.ou : vues.length > 1 && enMarche ? croiser(grilleDe(etat), vues, i) : v.ou);
    const cible = t && a.etape === 'faire' ? (t.regard ?? t) : undefined;
    const vers = chantier?.place && !enMarche ? (haut ? (haut.t < 1 ? haut.tete : haut.vers ?? haut.tete) : chantier.place.vers) : undefined;
    const cap = haut && haut.t >= 1 && !enRoute ? chantier?.place?.haut?.cap : undefined;
    const angle = face ? Math.atan2(face.y - ou.y, face.x - ou.x) : cap !== undefined ? cap : vers && Math.hypot(vers.x - ou.x, vers.y - ou.y) > 0.05 ? Math.atan2(vers.y - ou.y, vers.x - ou.x) : lit?.angle ?? v.angle ?? (cible && Math.hypot(cible.x - ou.x, cible.y - ou.y) > 0.05 ? Math.atan2(cible.y - ou.y, cible.x - ou.x) : Math.PI / 2);
    const monte = p.mene ? dessinDuMeneur(m, p, ou, Math.max(0, depuis), enMarche, (p.metres ?? 0) + v.metres) : null;
    const pose: Pose = enMarche || (haut && !chantier)
      ? 'marche'
      : a.etape !== 'faire' || face
        ? 'debout'
        : ({ travailler: 'travaille', manger: 'mange', dormir: 'dort', se_chauffer: 'se_chauffe', souffler: 'se_repose', oisif: 'debout', porter: 'debout', se_deplacer: 'debout', vaquer: 'debout', conduire: 'debout', boire: 'debout', s_abriter: 'debout', se_laver: 'se_repose', se_frayer: 'travaille', veiller: 'debout' } as const)[a.genre];
    return {
      id: p.id, nom: p.nom, statut: p.statut, vocation: p.vocation, ordres: p.ordres, consignes: p.consignes, enAttente: enAttente(p), aPortee: p.statut !== 'libre' && entend(m, p, ID_JOUEUR), x: ou.x, y: ou.y, angle: monte?.angle ?? angle, pose, porte: p.porte, phrase: chantier && chantier.role !== 'base' ? majuscule(ROLES_CHANTIER[chantier.role]) : haut ? 'Redescend' : phraseAuBat(m, p) ?? phraseDeBete(m, p) ?? (rentreManger(m, p) && !p.voyage ? 'Rentre manger, de loin' : null) ?? phraseDe(m, p, t, !!m.sim.seulement, !v.reste.length, p.vie !== undefined && petitAide(m, p)),
      ...(chantier && { poste: { role: chantier.role, geste: geste ?? 'marcher', fait: ROLES_CHANTIER[chantier.role] } }), ...(equipe?.geste && { poste: { role: equipe.poste.role, geste: equipe.geste, fait: t ? TRAVAUX[t.genre].fait : '' } }), ...(haut && { perche: haut.t < 1 ? 'echelle' as const : haut.ou, hauteur: haut.h * haut.t }),
      ...(haut ? { lieu: 'dehors' as const } : lieuDe(etat, ou)), ...(p.passage !== undefined && { passage: p.passage }), personne: apparence(p, m.sim.pas, enNoces(m.sim, p.id), m.sim.lignee?.couleurs && TEINTES[m.sim.lignee.couleurs.a].teinte, porteSurLui(m.sim, p.id)), dessin: face ? remettreLettre(etat, m, p, messager!, ou, angle) : { ...optionsDe(etat, m, p, poseDe(p, t?.genre, enMarche, froid, t?.genre === 'batir' ? m.sim.chantiers.find((c) => c.id === t.cle.slice(2)) : undefined, passage, geste), ou, angle, enMarche ? v.metres : -1, passage, objet, haut && haut.t < 1 ? haut.t : undefined), ...(outil && { qualiteOutil: outil.qualite }), ...(t?.chevalet && a.etape === 'faire' && { auChevalet: true }), ...(monte && !face && { pose: monte.pose, ...(monte.angle !== undefined && { angle: monte.angle }), ...(monte.phase !== undefined && { phase: monte.phase }) }), ...(p.mene && p.mene.avec !== 'araire' && { objetPorte: null }) },
      metier: p.etal ? 'Marchand' : p.visite ? 'Messager' : m.sim.cuisine?.cuisiniers[p.id] !== undefined ? metierDit({ ...p, vocation: 'cuisinier' }) : metierDit(p), ...(p.venue && { venue: p.venue.etape }), ...(p.etal && { etal: p.etal.etape, ...(p.etal.etape === 'tenir' && p.etal.halte && (p.etal.reduite ? { halteReduite: p.etal.halte } : { halte: p.etal.halte })) }), ...(p.contrat && { contrat: { salaire: p.contrat.salaire, payes: p.contrat.salaire ? Math.floor((p.contrat.payeJusqua - m.sim.pas) / MINUTES_JOUR) : 0, ...(p.contrat.plainte && { plainte: phrasePlainte(m, p)! }) } }),
      ...(lit?.abri !== undefined && { abri: lit.abri }), ...(p.etage !== undefined && { etage: p.etage }), ...((marche ? marche.niveau : p.auNiveau) && { auNiveau: marche ? marche.niveau : p.auNiveau! }), ...(marche && { monte: marche.t }), ...(signe && { signe }), ...(t && { travail: t.genre }), ...(outil && { outil }), ...(a.meubleId !== undefined && a.etape === 'faire' && { meubleId: a.meubleId }), ...((f) => f && a.etape === 'faire' && { meubleId: f.slice(2) })(feuDeCuisine(m, a.cle)),
    };
  });
};
/** Les gens du pays, puis ceux des familles. Tel qu'avant tant qu'il n'y a pas de famille. */
export const gens = parEtat((etat: EtatJeu): readonly Gens[] => {
  const l = gensDuPays(etat);
  const f = gensDesFamilles(etat);
  const tous = f.length ? [...l, ...f] : l;
  if (!etat.simulation?.lignee) return tous;
  const s = gensDeLaMaisonnee(etat, l);
  return enPromenade(etat, s.length ? [...tous, ...s] : tous);
});

/** Les bêtes, la charrette et l'araire à cet instant. À appeler à chaque image, avec ce que `gens` vient de rendre. Null : réglage éteint. */
export function attelage(etat: EtatJeu, vus?: readonly Gens[]): VueAttelage | null {
  const m = etat.simulation?.attelage ? lire(etat) : null;
  return m && attelageDe(m, vus ?? gens(etat), (p) => { const v = avancee(etat, m, p); return { bouge: v.reste.length > 0 && !(p.file ?? 0), metres: (p.metres ?? 0) + v.metres }; });
}

/** Une chose désignée, à marquer sur la carte. */
export interface Marquee {
  tache: Tache;
  /** 0..1 */
  avancement: number;
  /** Personnes dessus. */
  gens: number;
  /** Pourquoi rien ne se passe, s'il y a une raison. */
  raison?: string;
  /** Un arbre que l'on abat : quoi montrer à sa place. Absent tant que rien n'est commencé. */
  abattage?: Abattage;
}
/** Debout, on l'entaille ; puis il est couché, on l'ébranche et on le débite. Chaque part va de 0 à 1. */
export interface Abattage {
  debout: boolean;
  entaille: number;
  ebranche: number;
  debite: number;
  /** Vers où il tombe (radians), toujours le même pour le même arbre. */
  angle: number;
}
const part = (a: number, b: number, x: number): number => Math.max(0, Math.min(1, (x - a) / (b - a)));
function abattageDe(t: Pick<Tache, 'id' | 'fait' | 'heures' | 'sauvageId' | 'exterieurId'>): Abattage {
  const k = t.fait / t.heures;
  return { debout: k < ABATTAGE.debout, entaille: part(0, ABATTAGE.debout, k), ebranche: part(ABATTAGE.debout, ABATTAGE.ebranche, k), debite: part(ABATTAGE.ebranche, 1, k), angle: (graineTexte(t.sauvageId ?? t.exterieurId ?? t.id) % 628) / 100 };
}
export const tachesMarquees = parEtat((etat: EtatJeu): readonly Marquee[] => {
  const m = lire(etat);
  if (!m) return [];
  return m.sim.taches.map((tache) => {
    const cle = `t:${tache.id}`;
    const n = auTravail(m, cle);
    const raison = n ? null : raisonBlocage(m, travailDe(m, cle)!);
    return { tache, avancement: tache.fait / tache.heures, gens: n, ...(raison && { raison }), ...(tache.genre === 'abattre' && tache.fait > 0 && { abattage: abattageDe(tache) }) };
  });
});
/** Les arbres tombés que l'on a laissés là, sans plus personne pour les débiter : à dessiner couchés, comme pendant l'abattage. `id` : l'arbre, sauvage ou planté. */
export const arbresLaisses = parEtat((etat: EtatJeu): readonly { id: string; abattage: Abattage }[] => {
  const { entames, taches } = etat.simulation ?? {};
  const suivis = new Set(entames?.length ? taches!.filter((t) => t.genre === 'abattre').map((t) => t.sauvageId ?? t.exterieurId) : []);
  return (entames ?? []).filter((e) => !suivis.has(e.id)).map((e) => ({ id: e.id, abattage: abattageDe({ ...e, sauvageId: e.id }) }));
});
/** Ce que fait le personnage du joueur quand il travaille ou porte ; null quand il se promène ou attend. */
export interface OuvrageDuJoueur {
  /** « Abat un arbre ». */
  phrase: string;
  genre: GenreTravail;
  /** 0..1 ; absent pour un transport. */
  avancement?: number;
  /** Pour `annulerTache`. */
  tacheId?: string;
  ou: Vec;
  /** Ordres qui attendent après celui-ci. */
  suite: number;
}
export function ouvrageDuJoueur(etat: EtatJeu): OuvrageDuJoueur | null {
  const m = lire(etat);
  const p = m?.sim.personnes.find((q) => q.id === ID_JOUEUR);
  const t = m && p && travailDe(m, p.activite.cle ?? p.ordres.find((o) => o.transmis && o.attend === undefined)?.cle);
  if (!m || !p) return null;
  const suite = Math.max(0, p.ordres.length - 1);
  if (!t) return p.activite.genre === 'porter' ? { phrase: phraseDe(m, p, null, false, false), genre: 'ranger', ou: { x: p.x, y: p.y }, suite } : null;
  return { phrase: majuscule(faitDuTravail(m, t)), genre: t.genre, ...(t.heures > 0 && { avancement: Math.min(1, t.fait / t.heures) }), ...(t.cle[0] === 't' && { tacheId: t.cle.slice(2) }), ou: { x: t.x, y: t.y }, suite };
}
/** Celui que le personnage du joueur aide de lui-même au champ, parce qu'il y est seul ; `unique` : le joueur n'a que lui. Null : personne. */
export function aideAuChamp(etat: EtatJeu): { nom: string; femme: boolean; unique: boolean } | null {
  const m = lire(etat);
  const p = m?.sim.personnes.find((q) => q.id === ID_JOUEUR);
  const q = m && p && seulAuChamp(m, p);
  return q ? { nom: q.nom, femme: estFemme(q), unique: m.sim.personnes.filter((x) => x.statut === 'solde').length === 1 } : null;
}
/** Il n'a rien en main, et des travaux l'attendent : `dit`, ce qui le retient ; `cle`, le travail qu'il va prendre. Les deux absents : ces travaux sont bloqués (leur `raison` le dit). */
export function pourquoiAttend(etat: EtatJeu): { dit?: string; cle?: string } | null {
  const m = lire(etat);
  const p = m?.sim.personnes.find((q) => q.id === ID_JOUEUR);
  if (!m || p?.activite.genre !== 'oisif') return null;
  const la = p.activite.halte && (p.activite.reste ?? 0) > HALTE_TOUCHER + 1e-9 ? auPresDe(m, p) : null;
  if (la) return { dit: `Reste un moment auprès ${la}, puis reprend.` };
  if (heureDeRepos(m) && p.besoins.sommeil >= SEUILS.sommeilNuit) return { dit: 'Il fait nuit : il reprendra au matin.' };
  const t = choisirTravail(m, p);
  return t ? { cle: t.cle } : {};
}
/** Les gens ont-ils faim, sommeil et froid dans cette partie ? Faux tant que seuls les premiers morceaux du chapitre 3 tournent : ne pas montrer de jauges. */
export const besoinsActifs = (etat: EtatJeu): boolean => !!etat.simulation && !etat.simulation.seulement;
/** Peut-on récolter et ranger ? */
export const recolteActive = (etat: EtatJeu): boolean => !!etat.simulation && etat.simulation.seulement !== 'deplacements';

/** Un ouvrage en cours : maison, meuble, objet, tracé ou amélioration. */
export interface VueChantier {
  /** Identifiant de la maison, du meuble, de l'objet ou du tracé. */
  id: string;
  genre: Chantier['genre'];
  /** Type de l'objet : avec `genre`, il dit s'il se plante, se creuse ou se bâtit (`direOuvrage`). */
  type?: string;
  etape: IdEtape;
  /** « Murs à mi-hauteur ». */
  nom: string;
  /** Étape en cours, puis l'ensemble : 0..1. */
  fraction: number;
  avancement: number;
  /** Chaque étape, dans l'ordre (toujours dix pour une maison) : 0 pas commencée, 1 finie. Une maison qu'on agrandit garde ce qui est déjà bâti. */
  etapes: readonly { etape: IdEtape; nom: string; fraction: number }[];
  /** Une maison déjà couverte que l'on agrandit ou change : on y habite, dessine-la entière. */
  transforme?: true;
  /** Matériaux de l'étape en cours : voulus et déjà sur place. */
  materiaux: readonly { ressource: IdRessource; voulu: number; apporte: number }[];
  /** Où sont déposés les matériaux, et où se fabrique un meuble. */
  x: number;
  y: number;
  priorite: Priorite;
  gens: number;
  /** Pourquoi rien ne se passe. */
  raison?: string;
  /** Mur, clôture, chemin ou pont : « Muret de pierre », mètres (ou mètres carrés) faits et en tout. */
  ouvrage?: { nom: string; fait: number; total: number; unite: 'm' | 'm²' };
}
const maisonCouverte = (etat: EtatJeu, id: string): boolean => etat.maisons.some((h) => h.id === id && estCouverte(etat, h));
const mesure = (etat: EtatJeu, c: Chantier): VueChantier['ouvrage'] & object => {
  const { quantite: n, reste } = totalAuMetre(etat, c);
  return { nom: nomOuvrage(c), fait: Math.max(0, n - reste), total: n, unite: c.genre === 'sol' ? 'm²' : 'm' };
};
/** Tous les chantiers. Ce qui n'y est pas est fini : un meuble ou un objet qui y figure n'est encore qu'une intention, à dessiner en transparence. */
export const chantiers = parEtat((etat: EtatJeu): readonly VueChantier[] => {
  const m = lire(etat);
  if (!m) return [];
  return m.sim.chantiers.flatMap((c): VueChantier[] => {
    const b = besoinDe(m.etat, c);
    if (!b) return [];
    const r = resteDe(m.etat, c);
    const [fait, tout] = [r.reduce((s, x) => s + x.fait, 0), r.reduce((s, x) => s + x.total, 0)];
    const travaux = [travailDe(m, `c:${c.id}`), travailDe(m, `a:${c.id}`)].filter((t) => t !== null);
    const n = auTravail(m, `c:${c.id}`) + auTravail(m, `a:${c.id}`);
    const raisons = travaux.map((t) => raisonBlocage(m, t));
    const raison = n || raisons.some((x) => x === null) ? null : raisons[0];
    return [{
      id: c.id, genre: c.genre, ...(c.type !== undefined && { type: c.type }), etape: c.etape, nom: nomEtape(c), fraction: auMetre(m.etat, c) ? fait / (tout || 1) : b.heures ? Math.min(1, c.fait / b.heures) : 1, avancement: tout ? fait / tout : 1,
      etapes: r.map((x, i) => ({ etape: x.etape, nom: nomEtape({ ...c, etape: x.etape }), fraction: x.total ? x.fait / x.total : i < r.findIndex((y) => y.etape === c.etape) ? 1 : 0 })),
      materiaux: entrees(b.materiaux).map(([ressource, voulu]) => ({ ressource, voulu, apporte: Math.min(voulu, quantite(c.apporte, ressource)) })), x: c.x, y: c.y, priorite: c.priorite, gens: n, ...(auMetre(m.etat, c) && { ouvrage: mesure(m.etat, c) }), ...(c.transforme && maisonCouverte(m.etat, c.id) && { transforme: true as const }), ...(raison && { raison }),
    }];
  });
});
/** Le chantier d'une chose, ou null si elle est finie. */
export const chantierDe = (etat: EtatJeu, id: string): VueChantier | null => chantiers(etat).find((c) => c.id === id) ?? null;

/** Où en est une maison, pour le dessin comme pour la page Royaume. */
export interface EtapeDeMaison {
  /** 1 à 10 ; 10 quand elle est finie. */
  numero: number;
  etape: EtapeMaison;
  /** « Murs à mi-hauteur ». */
  nom: string;
  /** Part faite de cette étape, puis de toute la maison (en heures d'ouvrage) : 0..1. */
  fraction: number;
  avancement: number;
  finie: boolean;
  /** Déjà couverte avant ces travaux (agrandissement, autre matériau) : on y habite, dessine-la entière avec `creerMaison`. */
  transforme?: true;
  /** À donner tel quel à `creerMaisonEnChantier(plan, dessin)`. */
  dessin: Readonly<Record<PhaseMaison, number>> & { readonly portes: number; readonly fenetres: number };
  /** Agrandie : le plan voulu, et la maison qui tient debout, à dessiner entière. `dessin` ne compte alors que ce qui s'y ajoute. */
  rallonge?: { plan: PlanMaison; debout: PlanMaison };
}
/** L'étape en cours d'une maison ; null si elle n'existe pas. Ce qui se bâtit sans chantier (Atelier, premier morceau du chapitre 3) est fini. */
export function etapeMaison(etat: EtatJeu, maisonId: string): EtapeDeMaison | null {
  // Une vue du dessin montre la maison qui tient debout : les travaux se comptent sur le plan voulu.
  const h = avecNiveaux(sourceDe(etat).maisons).find((x) => x.id === maisonId) ?? etat.maisons.find((x) => x.id === maisonId);
  if (!h) return null;
  const m = lire(etat);
  const c = m?.sim.chantiers.find((x) => x.id === maisonId && x.genre === 'maison');
  const heures = m && c ? heuresMaison(m.etat, h, c) : [];
  const debout = m && c ? maisonDebout(m.etat, h) : h;
  const part = (id: EtapeMaison): number => {
    const x = heures.find((y) => y.etape === id);
    if (!x?.total) return 1;
    if (debout === h) return x.fait / x.total;
    // Une rallonge part de rien : seul compte ce que le plan a de plus que la maison debout.
    const neuf = heuresEnPlus(h, id, (cle) => planDe(debout).get(cle)?.quantite ?? 0);
    if (neuf <= RIEN) return 1;
    const encours = id === c!.etape ? c!.fait / (x.total - x.fait + c!.fait || 1) : 0;
    return Math.max(0, Math.min(1, 1 - (heuresEnPlus(h, id, (cle) => batiMaisonDe(m!.etat, h.id)?.postes[cle] ?? 0) * (1 - encours)) / neuf));
  };
  const i = c ? ETAPES_CHANTIER.findIndex((e) => e.id === c.etape) : ETAPES_CHANTIER.length - 1;
  const { id, nom } = ETAPES_CHANTIER[i]!;
  const [fait, tout] = [heures.reduce((s, x) => s + x.fait, 0), heures.reduce((s, x) => s + x.total, 0)];
  const [portes, fenetres] = [part('portes'), part('fenetres')];
  const np = h.ouvertures.filter((o) => o.type === 'porte').length;
  const n = h.ouvertures.length;
  const phases = Object.fromEntries(ETAPES_MAISON.map((p) => [p, ETAPES_CHANTIER.filter((e) => e.phase === p).reduce((s, e) => s + (e.part ?? 0) * part(e.id), 0)])) as Record<PhaseMaison, number>;
  return {
    numero: i + 1, etape: id, nom, fraction: part(id), avancement: tout ? fait / tout : 1, finie: !c, ...(c?.transforme && estCouverte(m!.etat, h) && { transforme: true as const }),
    dessin: { ...phases, ouvertures: n ? (portes * np + fenetres * (n - np)) / n : 1, portes, fenetres },
    ...(debout !== h && { rallonge: { plan: h, debout } }),
  };
}

/** Un champ ou un potager. Le dessin suit `phase` et `croissance`. */
export interface Champ {
  id: string;
  /** La famille, pour un dessin qui ne connaît que ces deux-là : grain ou légume. `espece` : ce qui y pousse vraiment, et son nom. */
  culture: 'ble' | 'legumes';
  espece: IdCulture;
  nom: string;
  /** Période sèche : 0..1, il jaunit. `arrose` : la terre est humide. */
  soif?: number;
  arrose?: true;
  /** On sèmera cela après la récolte. */
  ensuite?: IdCulture;
  /** Part de récolte en plus pour avoir alterné : 0,05, ou 0,1 après des pois. */
  alterne?: number;
  exterieurId?: string;
  cases: readonly Vec[];
  x: number;
  y: number;
  phase: PhaseParcelle;
  /** En friche : d'où elle vient, et son âge (0 le jour même, 1 quand l'herbe a tout repris). À donner tel quel à `etatDuChamp(champ, champ.friche)`. */
  friche?: { de: 'neuf' | OrigineFriche; age: number };
  croissance: number;
  herbes: number;
  /** Ce qu'il y a à y faire, et la part déjà faite. */
  travail?: { genre: GenreTravail; avancement: number };
  /** Récolte attendue en l'état, vide si le gel doit tout prendre ; pendant la moisson, ce qui reste sur pied. */
  recolte: readonly (readonly [IdRessource, number])[];
  /** Jours avant la récolte, à peu près (quand cela pousse). */
  mur?: number;
  /** Part du semis mangée par les oiseaux, 0..1 : à montrer par des trous. */
  pille?: number;
  /** Cela pousse, mais le gel viendra avant que ce soit mûr. */
  perdu?: true;
  raison?: string;
}
export const champs = parEtat((etat: EtatJeu): readonly Champ[] => {
  const m = lire(etat);
  if (!m) return [];
  return m.sim.parcelles.map((p) => {
    const t = travailDe(m, `p:${p.id}`) ?? travailDe(m, `s:${p.id}`);
    const raison = t && !auTravail(m, t.cle) ? raisonBlocage(m, t) : null;
    const perdu = p.phase === 'pousse' && perduAuGel(p, m.jour);
    const mur = p.phase === 'pousse' && !perdu ? resteAMurir(p, m.jour) : null;
    return {
      id: p.id, culture: p.culture === 'ble' || p.culture === 'lin' || GRAINS.includes(p.culture) ? 'ble' : 'legumes', espece: p.culture, nom: nomDuChamp(p), ...(p.ensuite && { ensuite: p.ensuite }), ...(bonusAlternance(p) > 1 && { alterne: bonusAlternance(p) - 1 }), ...(p.soif && { soif: p.soif }), ...(estArrose(m.sim.pas, p) && { arrose: true as const }), cases: p.cases, x: p.x, y: p.y, phase: p.phase, croissance: p.croissance, herbes: p.herbes, recolte: perdu ? [] : recolteDe(p).map(([r, q]) => [r, t?.genre === 'recolter' ? q * (1 - p.fait / t.heures) : q] as const),
      ...(p.phase === 'friche' && { friche: p.origine ? { de: p.origine, age: Math.min(1, (m.sim.pas - p.depuis) / (REPOUSSE.terre_nue * MINUTES_JOUR)) } : { de: 'neuf' as const, age: 0 } }),
      ...(p.exterieurId !== undefined && { exterieurId: p.exterieurId }), ...(mur !== null && { mur }), ...(p.pille !== undefined && { pille: p.pille }), ...(perdu && { perdu: true as const }),
      ...(t && { travail: { genre: t.genre, avancement: t.heures ? p.fait / t.heures : 0 } }), ...(raison && { raison }),
    };
  });
});

/** Souches et terre nue. `reste` : 1 toute fraîche ; à 0 la terre nue est effacée, et la souche grise reste jusqu'à ce qu'on l'arrache. */
export const marquesAuSol = (etat: EtatJeu): (MarqueSol & { reste: number })[] =>
  (etat.simulation?.marques ?? []).map((x) => ({ ...x, reste: Math.max(0, 1 - (etat.simulation!.pas - x.depuis) / (REPOUSSE[x.genre] * MINUTES_JOUR)) }));

/** Les feux bâtis et leur état. Vide tant que les besoins n'existent pas. */
export const feux = parEtat((etat: EtatJeu): readonly Feu[] => {
  const m = lire(etat);
  return m ? feuxDe(m) : [];
});

/** Contenu d'une réserve posée, d'un feu ou d'un tas. */
export interface VueStock {
  id: string;
  genre: 'reserve' | 'foyer' | 'sol';
  /** Meuble ou objet qui le garde. */
  objetId?: string;
  x: number;
  y: number;
  contenu: Contenu;
  occupe: number;
  /** Absent pour un tas à terre. */
  capacite?: number;
  baluchon?: true;
  /** Quelqu'un l'a sur l'épaule : il se voit sur lui, et non à terre. */
  porte?: true;
  /** −2 à −5. Absent : à la surface, ou au premier étage. */
  etage?: number;
}
export const stocks = parEtat((etat: EtatJeu): readonly VueStock[] => {
  const m = lire(etat);
  const c = m && conteneursDe(etat);
  // Le chargement de la charrette se lit et se dessine avec elle (`attelage`).
  return (m?.sim.stocks ?? []).filter((s) => !s.charrette).map((s) => {
    const k = c!.get(s.id);
    return { ...s, occupe: total(s.contenu), ...(k && { capacite: capaciteDe(k.type)!.quantite }), ...(s.baluchon && { capacite: tailleDuSac(s) }), ...(s.baluchon && m!.sim.personnes.some((p) => sacPorte(p) === s.id) && { porte: true as const }) };
  });
});
/** Contenu d'un meuble ou d'un objet du dehors, ou null s'il ne garde rien. */
export const stockDeLObjet = (etat: EtatJeu, objetId: string): VueStock | null => stocks(etat).find((s) => s.objetId === objetId) ?? null;

/** Feuilles clouées sur un babillard : celles que le dessin montre. */
export const avisAffiches = (etat: EtatJeu, babillardId: string): number => (etat.simulation?.avis ?? []).filter((a) => a.babillardId === babillardId && a.etat !== 'a_afficher').length;

/** Une feuille, telle qu'on la montre dans la carte du babillard. */
export interface VueAvis {
  id: string;
  babillardId: string;
  /** Pas encore clouée, clouée, ou à retirer. */
  etat: Avis['etat'];
  /** « Abattre un arbre, porter à la réserve ». */
  travaux: string;
  travail: Consigne;
  permanent: boolean;
  priorite: Priorite;
  bras: number;
  /** Noms de ceux qui s'en chargent. */
  pris: readonly string[];
  metier?: string;
  /** On cherche quelqu'un de ce métier : personne ne le « prend ». */
  cherche?: IdMetier;
}
/** Les feuilles d'un panneau, et qui le tient. */
export function babillard(etat: EtatJeu, babillardId: string): { avis: VueAvis[]; intendant?: string; aClouer: number } {
  const sim = etat.simulation;
  const nom = (id: string): string => sim?.personnes.find((p) => p.id === id)?.nom ?? '';
  const avis = (sim?.avis ?? []).filter((a) => a.babillardId === babillardId).map((a): VueAvis => ({
    id: a.id, babillardId, etat: a.etat, travaux: a.cherche ? `On cherche ${METIERS[a.cherche].nom === 'fileuse' ? 'une' : 'un'} ${METIERS[a.cherche].nom}` : majuscule(a.travail.travaux.map((g) => TRAVAUX[g].nom.toLowerCase()).join(', ')), ...(a.cherche && { cherche: a.cherche }), travail: a.travail, permanent: a.permanent, priorite: a.priorite, bras: a.bras, pris: a.pris.map(nom), ...(a.metier && { metier: METIERS[a.metier].nom }),
  }));
  const intendant = sim?.intendants?.[babillardId];
  return { avis, ...(intendant !== undefined && { intendant }), aClouer: avis.filter((a) => a.etat !== 'affiche').length };
}

/** Les feuilles clouées, à donner telles quelles à `creerBabillard(graine, { avis })`. */
export const feuilles = (etat: EtatJeu, babillardId: string): { id: string; permanent: boolean; presse: boolean }[] =>
  (etat.simulation?.avis ?? []).filter((a) => a.babillardId === babillardId && a.etat !== 'a_afficher').map((a) => ({ id: a.id, permanent: a.permanent, presse: a.priorite === 3 }));

/** Tout ce que l'on a et qui peut servir, par ressource : réserves, tas, et ce que les gens portent. Pas le bois déjà posé près des feux. Le seul compte du jeu : bande, page Royaume et devis disent le même nombre. */
export const inventaire = (etat: EtatJeu): Contenu => disponible(etat);
/** Bûches pour se chauffer : celles qui sont près des feux comptent aussi. */
export const boisDeChauffage = (etat: EtatJeu): number => quantiteDe(etat, 'bois') + (etat.simulation?.stocks ?? []).reduce((s, x) => s + (x.genre === 'foyer' ? quantite(x.contenu, 'bois') : 0), 0);
export const quantiteDe = (etat: EtatJeu, r: IdRessource): number => quantite(inventaire(etat), r);
export const pieces = (etat: EtatJeu): number => etat.simulation?.pieces ?? 0;
/** Y a-t-il un feu où cuisiner ? Sans lui, ni blé ni viande. */
export const aDuFeu = (etat: EtatJeu): boolean => !!etat.simulation && [...conteneursDe(etat).values()].some((k) => k.genre === 'foyer');
/** Jours de nourriture d'avance, pour soi et les gens à sa solde. */
export function joursDeNourriture(etat: EtatJeu): number {
  const n = (etat.simulation?.personnes.filter((p) => p.statut !== 'libre').length ?? 0) + bouchesDesPetits(etat.simulation);
  return n ? (rationsDe(inventaire(etat), aDuFeu(etat)) + rationsPretes(etat.simulation)) / n : 0;
}
/** Y a-t-il quelque chose à faire pour quelqu'un, tout de suite ? */
export const aDuTravail = (m: Monde): boolean => m.sim.personnes.some((p) => p.activite.cle !== undefined || p.ordres.length > 0 || p.consignes.length > 0 || (choisirTravail(m, p) ?? rangerAuRepos(m, p) ?? rangAuRepos(m, p)) !== null);
/** Travaux arrêtés, avec leur raison. */
export const bloques = (m: Monde): { travail: Travail; raison: string }[] => {
  /** Quelqu'un va déjà en rapporter : une tâche en donnera. */
  const enRoute = (r: IdRessource): boolean => m.sim.taches.some((t) => quantite(t.produit, r) > 0);
  return tousLesTravaux(m).flatMap((travail) => {
    if (auTravail(m, travail.cle)) return [];
    // Le bois du baluchon peut rester où il est : on ne réclame pas de réserve pour lui.
    if (estTransport(travail.genre) && m.sim.stocks.some((s) => s.baluchon && `g:${s.id}` === travail.cle)) return [];
    // Ce que le joueur a arrêté lui-même, ou qui s'arrange déjà, n'est pas une alerte.
    if (m.sim.importances[travail.genre] === 0) return [];
    const chantier = travail.cle[0] === 'c' || travail.cle[0] === 'a' ? m.sim.chantiers.find((x) => x.id === travail.cle.slice(2)) : undefined;
    if (chantier && attenteDePose(m.etat, chantier)) return [];
    if (travail.genre === 'apporter_graines' && enRoute('graines_plants')) return [];
    // Une fournée aussi se fait apporter ses matières, sans chantier (`fours.ts`).
    if (travail.genre === 'apporter_materiaux' && !travail.transport && chantier) {
      const c = chantier;
      const manque = entrees(materiauxAttendus(m.etat, c)).filter(([r, q]) => quantite(c.apporte, r) < q - 1e-6);
      if (manque.every(([r]) => enRoute(r))) return [];
    }
    // Enfermé, il n'attend pas seulement : l'alerte dit ce qui le ferme.
    if ((attendSonLait(m, travail.cle) || (!travail.transport && attendSaVendange(m, travail.cle))) && !lieuFerme(m, travail)) return [];
    const raison = raisonBlocage(m, travail);
    return raison ? [{ travail, raison }] : [];
  });
};
