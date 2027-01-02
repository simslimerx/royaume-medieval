import { noterTempsPerdu } from './temps-perdu';
import { tenirTerres } from './terres';
import { DUREE_JOUR_S, type EtatJeu } from '../jeu/contrat';
import { ALLURES, auMatin } from '../modele/horloge';
import { accorderPlantations, pousser } from './champs';
import { accorderChantiers, enSuspens, noterAvancees } from './chantiers';
import { BUDGET_PAS } from './chemin';
import { tenirCuisine } from './cuisine';
import { conserver } from './rangement';
import { oublierArrosages } from './eau';
import { vieillirPistes } from './pistes';
import { pasDePromenade } from './promenade';
import { accorderAvis } from './avis';
import { envoyerMarchand } from './commerce';
import { accueillir, congedierVisiteurs, tenirLesContrats } from './embauche';
import { envoyerMessager } from './visites';
import { degager, vivre } from './gens';
import { MINUTES_JOUR, type Monde, fermer, ouvrir, situer } from './monde';
import { accorderStocks, gater } from './stocks';
import { accorderEntrepots, noterManques } from './entrepots';
import { suivreLieux } from './noms-lieux';
import { degagerLesTas } from './tas';
import { oublierHorsSaison, regarnir, repousser } from './travaux';
import { rangerLesBetes, soigner } from './attelage';
import { accorderRoche } from './montagne';
import { couler } from './terrassement';
import { passerNature } from './nature';
import { accorderOutils } from './outils';
import { passerLEau } from './arbres-eau';
import { suivreLesJeunes } from './designation';
import { arreterLesDisparus } from './entames';
import { tenirLecons } from './lecons';
import { accorderOuvrages, ouvragesEnSuspens } from './ouvrages';
import { tenirRichesse } from './richesse';
import { accorderEtages, tenirEtages } from './etages';
import { accorderNiveaux, tenirEscaliers } from './niveaux-marche';
import { accorderFours, relireLaFile, tenirFours } from './fours';
import { accorderSoif } from './soif';
import { tenirElevage } from './elevage';
import { tenirFamilles } from './familles';
import { tenirPrets } from './prets';
import { finirLaPromenade, tenirLignee } from './lignee';
import { passerMeteo } from './meteo';
import { saler, tenirRoles } from './roles';
import { vieillirSentiers } from './sentiers';
import { tenirVin } from './vin';
import { comblerLesBetes } from './triche';
import { betesSansBesoins } from './triche-etat';
import { HEURE_SENTIERS } from './donnees/sentiers';
import { tenirMaisons } from './maisons-temps';

/** Le temps qui passe. */

/** Minutes entières écoulées depuis le début de la partie. La marge efface les restes de calcul (59,9999999). */
const minutes = (etat: EtatJeu): number => (etat.horloge.jour ?? 0) * MINUTES_JOUR + Math.floor(etat.horloge.heure * 60 + 1e-6);

function avancerHorloge(etat: EtatJeu, heures: number): EtatJeu {
  const t = etat.horloge.heure + heures;
  // Le même arrondi que le modèle et la sauvegarde : une partie relue garde exactement son heure.
  const r = ((t % 24) + 24) % 24;
  const heure = r >= 24 ? 0 : r;
  const jours = Math.round((t - heure) / 24);
  return { ...etat, horloge: { ...etat.horloge, heure, ...(etat.carte && { jour: (etat.horloge.jour ?? 0) + jours }) } };
}

/** Met la simulation d'accord avec ce que le joueur a posé, déplacé ou enlevé. `demolir` : le temps passe, ce qui est enlevé est perdu. */
export function accorder(m: Monde, demolir = false): void {
  if (m.sim.seulement === 'deplacements') return degager(m);
  arreterLesDisparus(m);
  if (!m.sim.seulement) {
    accorderRoche(m);
    accorderOuvrages(m, demolir);
    accorderChantiers(m, demolir);
  }
  accorderStocks(m);
  if (m.sim.entrepots) accorderEntrepots(m);
  degagerLesTas(m);
  accorderPlantations(m);
  accorderAvis(m);
  accorderOutils(m);
  // Chapitre 4 : rien ne s'appelle tant que le réglage n'est pas là.
  if (m.sim.fours) accorderFours(m);
  if (m.sim.soif) accorderSoif(m);
  if (m.sim.montagne?.filons) accorderEtages(m);
  accorderNiveaux(m);
  degager(m);
}

/** Toutes les tant de minutes, un tas sur lequel on a posé un lit ou une table descend à côté. */
const TAS_DEGAGES = 10;
function unPas(m: Monde): void {
  if (m.sim.seulement === 'deplacements') return pasDePromenade(m);
  m.sim.pas++;
  m.budget = BUDGET_PAS;
  accorderOutils(m);
  tenirLecons(m);
  // Avant les gens : une bête qu'on lâche pendant cette minute part à la suivante, comme on le voit à l'écran.
  rangerLesBetes(m);
  const avant = m.etat;
  const partis = new Set<string>();
  for (let i = 0; i < m.sim.personnes.length; i++) if (!vivre(m, i)) partis.add(m.sim.personnes[i]!.id);
  if (partis.size) m.sim.personnes = m.sim.personnes.filter((p) => !partis.has(p.id));
  // Un arbre abattu, un rocher posé : le monde a changé.
  if (m.etat !== avant) accorder(m, true);
  if (m.sim.terrassement) couler(m);
  if (m.sim.montagne?.filons) tenirEtages(m);
  tenirEscaliers(m);
  if (m.sim.pas % TAS_DEGAGES === 0) degagerLesTas(m, true);
  if (m.sim.lignee?.promenade) finirLaPromenade(m);
  if (m.sim.pas % 60) return relireLaFile(m);
  if (!m.sim.seulement && ouvragesEnSuspens(m)) accorderOuvrages(m, true);
  if (!m.sim.seulement && enSuspens(m)) accorderChantiers(m, true);
  if (m.sim.entrepots) { accorderEntrepots(m); noterManques(m); }
  pousser(m);
  if (m.sim.meteo) passerMeteo(m);
  oublierArrosages(m);
  if (!m.sim.seulement) tenirCuisine(m);
  tenirTerres(m);
  if (!m.sim.seulement) noterTempsPerdu(m);
  vieillirPistes(m);
  regarnir(m);
  passerLEau(m);
  suivreLesJeunes(m);
  oublierHorsSaison(m);
  if (betesSansBesoins(m.sim)) comblerLesBetes(m);
  soigner(m);
  passerNature(m);
  if (m.sim.demeures && !m.sim.seulement) { const la = m.etat.maisons; tenirMaisons(m); if (m.etat.maisons !== la) accorder(m, true); }
  if (m.sim.fours) tenirFours(m);
  if (m.sim.elevage) tenirElevage(m);
  if (m.sim.roles) tenirRoles(m);
  if (m.sim.vin) tenirVin(m);
  if (m.sim.richesse) tenirRichesse(m);
  if (m.sim.sentiers && Math.floor(m.heure) === HEURE_SENTIERS) vieillirSentiers(m);
  if (!m.sim.seulement) {
    noterAvancees(m);
    envoyerMessager(m);
    if (m.sim.visiteurs) {
      accueillir(m);
      envoyerMarchand(m);
    } else congedierVisiteurs(m);
    tenirLesContrats(m);
    // En dernier, et à part : les familles ne lisent que ce qui est, et n'écrivent que chez elles.
    if (m.sim.familles) tenirFamilles(m);
    if (m.sim.prets) tenirPrets(m);
    // Rien tant que le joueur n'a pas commencé de cour.
    if (m.sim.lignee) tenirLignee(m);
  }
  const perimes = Object.entries(m.sim.inaccessibles).filter(([, pas]) => pas > m.sim.pas);
  if (perimes.length !== Object.keys(m.sim.inaccessibles).length) {
    m.sim.inaccessibles = Object.fromEntries(perimes);
    if (m.sim.motifs) m.sim.motifs = Object.fromEntries(Object.entries(m.sim.motifs).filter(([k]) => m.sim.inaccessibles[k] !== undefined));
  }
  if (m.sim.pas % MINUTES_JOUR) return;
  // Cultures allumées : chaque denrée se garde selon l'endroit où elle est, le frais compris.
  if (m.sim.cuisine) conserver(m);
  else gater(m);
  if (m.sim.roles) saler(m);
  repousser(m);
}

/**
 * Fait passer `heures` heures de jeu : l'horloge et, sur la carte, la vie des gens. Sans simulation (Atelier), l'horloge seule.
 * Tout avance par minutes entières : dix petits appels donnent la même chose qu'un grand.
 */
export function avancer(etat: EtatJeu, heures: number): EtatJeu {
  if (!(heures > 0) || !Number.isFinite(heures)) return etat;
  const apres = avancerHorloge(etat, heures);
  if (!etat.simulation || !etat.carte) return auMatin(apres, etat.horloge.heure, etat.horloge.heure + heures);
  const [debut, fin] = [minutes(etat), minutes(apres)];
  if (fin <= debut) return apres;
  const m = ouvrir(etat);
  accorder(m, true);
  for (let t = debut + 1; t <= fin; t++) {
    const h = ((t - 1) % MINUTES_JOUR) / 60;
    m.etat = auMatin(m.etat, h, h + 1 / 60);
    situer(m, t);
    // À chaque minute, et pas seulement à chaque appel : un grand pas vaut tous ses petits. La glace a pu céder, un gué se fermer.
    degager(m);
    unPas(m);
  }
  return suivreLieux(etat, { ...fermer(m), horloge: apres.horloge });
}

/** Au plus une seconde réelle d'un coup : après une longue pause de l'onglet, on ne rattrape pas une journée. */
const SECONDES_MAX = 1;
/** À chaque image, à la place de `avancer` du modèle : `secondes` réelles, à la vitesse choisie. En pause, rend l'état lui-même. */
export function avancerPartie(etat: EtatJeu, secondes: number): EtatJeu {
  return avancer(etat, ((Math.min(SECONDES_MAX, secondes) * 24) / DUREE_JOUR_S) * ALLURES[etat.horloge.vitesse]);
}
