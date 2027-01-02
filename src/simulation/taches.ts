import { oublierSaZone, relireSaZone } from './collecte';
import { lieuFerme } from './atteindre';
import { interditParLAge } from './ages';
import { estFemme } from './embauche';
import { COTE_DEPART, JOURS_ANNEE } from '../carte/contrat';
import type { IdRessource } from '../donnees/ressources';
import type { EtatJeu } from '../jeu/contrat';
import { solEn } from '../carte/lecture';
import { type Case, carteDe, contoursMonde, coutMarche, estAMoi, poseMonde } from '../modele';
import type { IdFinition } from '../donnees/finitions';
import { distancePolygone } from '../modele/geometrie';
import { maisonsAutour, objetsAutour } from '../modele/index-spatial';
import { gene, rayonSauvage, sauvagesPres } from '../modele/monde';
import { rayonGenant } from '../modele/regles';
import { type ResultatDetaille, echec } from '../modele/resultat';
import type { Vec } from '../rendu/contrat';
import { attenteDuChamp, autreCulture, retourner, enRangs, enSaison, attenteDuDegel, milieuDe, semable, nouvelleParcelle, solMoyen, trierChamp, supprimerParcelle } from './champs';
import type { Consigne, Contenu, GenreTache, GenreTravail, IdCulture, Ordre, Personne, Priorite, Simulation, Stock } from './contrat';
import { cleArbre, refusArroserArbre } from './arbres-eau';
import { laisserLArbre } from './entames';
import { BALUCHON, BUCHES_EN_PLUS, HABILETES_DEPART, ID_JOUEUR, NOM_JOUEUR, PIECES_DEPART } from './donnees/depart';
import { REPIT } from './donnees/besoins';
import { AVEC_ARTICLE, SAC_DOUBLE } from './donnees/ressources';
import { CHAMP, TRAVAUX } from './donnees/travaux';
import { OISIF, nouvellePersonne } from './gens';
import { caseLibre, coutCase, grilleDe } from './grille';
import { MINUTES_JOUR, type Monde, RIEN, entrees, estVide, fermer, noter, nouvelId, ouvrir, publier, quantite, remplacer, retirer, ajouterA } from './monde';
import { libreDe, prendreLibre } from './cote';
import { contenancePour, placePour, stockDe } from './stocks';
import { placeDuTas, sacPorte } from './tas';
import { CONSIGNES_MAX, ORDRES_MAX } from './donnees/vocations';
import { recevoirCaravane } from './caravane';
import { toutEstBati } from './ouvrages';
import { fauteAmelioration, nouveauChantier, toutEstFait } from './chantiers';
import { accorder } from './temps';
import { type Designation, ajouterDemande, demandee, preparer, reserver } from './designation';
import { entend } from './ordres';
import { rappelerDeLAutreRive } from './autre-rive';
import { lacherVoyage, sansEntame, sousLesYeux } from './promenade';
import { butDuVoyage } from './voyage';
import { responsable } from './avis';
import { refusDeConduire } from './attelage';
import { ouvrirProjet, prioriserTerre } from './terrassement';
import type { GenreTerre } from './terrassement-etat';
import { commanderPlat } from './cuisine';
import { fauteCulture } from './cultures';
import type { IdRecette } from './donnees/cuisine';
import { TOUTES_CULTURES as CULTURES } from './donnees/cultures';
import { type DemandeChasse, ordreDeChasse } from './chasse';
import { refusArroser } from './eau';
import { ordreDuMoment, refusConserver } from './rangement';
import { cleEntrepot, refusDeRemplir } from './entrepots';
import { suivreLieux } from './noms-lieux';
import { SCIAGE } from './donnees/chantiers';
import { rangerLeTrace } from './lots';
import { raisonOutilPris } from './outils';
import { TOUT_RANGER, cleDeSciage, refusDeScier, raisonBlocage, repondA, sansAttendre, tasARanger, travailDe, tropTard } from './travaux';

/** Les commandes du joueur : commencer, désigner, régler les priorités, tracer un champ. Mêmes règles que celles du modèle. */

/** `tacheId` : ce qui vient d'être désigné ; `nombre` : combien, pour une zone. */
export type ResultatTache = ResultatDetaille & { tacheId?: string; parcelleId?: string; nombre?: number };

const PAS_DE_GENS = 'Il n’y a personne pour travailler ici.';
const VIDE = { depart: {}, recolte: {}, fabrique: {}, rendu: {}, mange: {}, brule: {}, utilise: {}, use: {}, perdu: {}, vendu: {}, achete: {} } satisfies Simulation['bilan'];

const joursDeRepit = (jour: number): number => Math.ceil(jour <= REPIT.tard ? REPIT.jours : JOURS_ANNEE - jour + REPIT.printemps);
/**
 * Fait entrer les gens dans une partie sur la carte : le joueur, seul, et son baluchon. Tout tourne : besoins, chantiers, lettres. Sans
 * effet si c'est déjà fait. Une partie du palier `recolte` garde tout ce qu'elle a, et ne reçoit pas un second baluchon.
 */
export function commencer(etat: EtatJeu, options: { nom?: string } = {}): ResultatDetaille {
  const debut = etat.simulation?.seulement === 'recolte' ? ({ ok: true, etat } as const) : arriver(etat, options);
  if (!debut.ok || !debut.etat.simulation!.seulement) return debut;
  const { seulement: _seulement, ...simulation } = debut.etat.simulation!;
  const m = ouvrir({ ...debut.etat, simulation });
  // Ce qui est déjà bâti l'est pour de bon.
  toutEstFait(m, true);
  // Il arrive avec sa caravane, sauf s'il a déjà un toit. Les gens et leurs réserves ne changent pas.
  const avec = recevoirCaravane({ ...m.etat, simulation: { ...m.sim } as Simulation });
  if (avec.simulation!.caravane) {
    m.etat = avec;
    Object.assign(m.sim, { caravane: avec.simulation!.caravane, faits: avec.simulation!.faits });
  }
  // Il n'avait ni faim ni froid, et peut-être aucun abri : il commence en forme, avec un répit pour s'en bâtir un.
  m.sim.personnes = m.sim.personnes.map((p) => ({ ...p, sante: 1, besoins: { faim: 0, sommeil: 0, froid: 0, repos: 0 } }));
  if ((etat.horloge.jour ?? 0) > 0) m.sim.grace = m.sim.pas + joursDeRepit(m.jour % JOURS_ANNEE) * MINUTES_JOUR;
  accorder(m);
  return { ok: true, etat: fermer(m) };
}
/** Le deuxième morceau du chapitre 3 : récolter et stocker. Le joueur reçoit son baluchon, une seule fois. Sans effet sur une partie plus avancée. */
export function commencerRecolte(etat: EtatJeu, options: { nom?: string } = {}): ResultatDetaille {
  const r = arriver(etat, options);
  if (!r.ok || r.etat === etat) return r;
  const m = ouvrir(r.etat);
  accorder(m);
  return { ok: true, etat: fermer(m) };
}
/** Le joueur et son baluchon, au palier `recolte`. L'état lui-même s'il en est déjà là, ou plus loin. */
function arriver(etat: EtatJeu, options: { nom?: string }): ResultatDetaille {
  const carte = carteDe(etat);
  if (!carte) return echec('Dans l’Atelier, le temps du travail n’existe pas.');
  const avant = etat.simulation;
  if (avant && avant.seulement !== 'deplacements') return { ok: true, etat };
  const milieu = { x: carte.depart.x + COTE_DEPART / 2 + 0.5, y: carte.depart.y + COTE_DEPART / 2 + 0.5 };
  const g = grilleDe(etat);
  // Jusqu'ici il ne faisait que se promener (`placerJoueur`) : sa vie commence là où il est.
  const deja = avant?.personnes.find((p) => p.id === ID_JOUEUR);
  const ici = deja ?? caseLibre(g, milieu) ?? milieu;
  const la = caseLibre(g, { x: ici.x + 2, y: ici.y }) ?? ici;
  const joueur = deja ? { ...sansEntame(sousLesYeux(etat, ouvrir(etat), deja)), chemin: [], activite: OISIF } : nouvellePersonne({ id: ID_JOUEUR, nom: options.nom?.trim() || NOM_JOUEUR, statut: 'joueur', vocation: 'paysan', metiers: HABILETES_DEPART, x: ici.x, y: ici.y });
  const vivres = { ...BALUCHON, bois: BALUCHON.bois! + BUCHES_EN_PLUS };
  const simulation: Simulation = {
    seulement: 'recolte', pas: avant?.pas ?? 0, personnes: [joueur], ...(avant?.pistes && { pistes: avant.pistes }), ...(avant?.trajets && { trajets: avant.trajets }), stocks: [{ id: 'sol-1', genre: 'sol', x: la.x, y: la.y, contenu: vivres, baluchon: true, place: SAC_DOUBLE }], pieces: PIECES_DEPART,
    taches: [], parcelles: [], fruitiers: [], marques: [], importances: {}, inaccessibles: {}, enleves: [], chantiers: [], outillage: { fortune: 0, usureFer: 0, usureFortune: 0, taille: 0 }, lettres: [], terrainOffert: 0, bilan: { ...VIDE, depart: vivres }, numero: 1,
  };
  return { ok: true, etat: { ...etat, simulation } };
}

/** Exécute une commande sur un plan de travail à jour. */
export function commander(etat: EtatJeu, f: (m: Monde) => { raison: string; zone?: Vec[] } | Omit<Extract<ResultatTache, { ok: true }>, 'ok' | 'etat'> | void): ResultatTache {
  if (!etat.simulation || !etat.carte) return echec(PAS_DE_GENS);
  if (etat.simulation.seulement === 'deplacements') return echec('Ton personnage ne sait encore que marcher.');
  const m = ouvrir(etat);
  accorder(m);
  const r = f(m);
  if (r && 'raison' in r) return echec(r.raison, r.zone);
  // Un nouvel ordre du joueur à son personnage : l'endroit où il l'envoyait s'oublie.
  const moi = m.sim.personnes.find((p) => p.id === ID_JOUEUR);
  if (moi && butDuVoyage(moi)) {
    const connus = new Set(etat.simulation.personnes.find((p) => p.id === ID_JOUEUR)?.ordres.map((o) => o.id));
    if (moi.ordres.some((o) => !connus.has(o.id))) remplacer(m.sim.personnes, lacherVoyage(etat, m, moi));
  }
  return { ok: true, etat: suivreLieux(etat, fermer(m), true), ...r };
}

/** Marque une chose à faire. Refusé, avec la phrase à montrer, si elle ne peut pas l'être. */
export const designer = (etat: EtatJeu, d: Designation, priorite: Priorite = 2): ResultatTache =>
  commander(etat, (m) => {
    const n = preparer(m.etat, d);
    return 'raison' in n ? n : { tacheId: ajouterDemande(m, n, priorite) };
  });

const SORTES = { abattre: 'arbre', enlever_rocher: 'rocher', debroussailler: 'buisson' } as const;
const RIEN_ICI = { abattre: 'Il n’y a pas d’arbre sauvage à toi dans cette zone.', enlever_rocher: 'Il n’y a pas de rocher à toi dans cette zone.', debroussailler: 'Il n’y a pas de buisson à débroussailler ici.' };
/** Marque tous les arbres, rochers ou buissons sauvages d'une zone peinte (`casesDuPinceau`). Les arbres plantés n'y sont jamais. */
export const designerZone = (etat: EtatJeu, genre: keyof typeof SORTES, cases: Iterable<Case>, priorite: Priorite = 2): ResultatTache =>
  commander(etat, (m) => {
    const zone = new Set<string>();
    const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const { x, y } of cases) {
      zone.add(`${x},${y}`);
      [b.x0, b.y0, b.x1, b.y1] = [Math.min(b.x0, x), Math.min(b.y0, y), Math.max(b.x1, x + 1), Math.max(b.y1, y + 1)];
    }
    let nombre = 0;
    for (const s of zone.size ? sauvagesPres(m.etat, b, 0) : []) {
      if (s.sorte !== SORTES[genre] || !zone.has(`${Math.floor(s.x)},${Math.floor(s.y)}`)) continue;
      const n = preparer(m.etat, { genre, sauvageId: s.id } as Designation);
      if ('raison' in n) continue;
      ajouterDemande(m, n, priorite);
      nombre++;
    }
    return nombre ? { nombre } : { raison: RIEN_ICI[genre] };
  });

/** Oublie une tâche. Le travail déjà fait est perdu, sauf ce qu'on a ramassé, qui est à terre. */
export const annulerTache = (etat: EtatJeu, tacheId: string): ResultatTache =>
  commander(etat, (m) => {
    const t = m.sim.taches.find((x) => x.id === tacheId);
    if (!t) return { raison: 'Cette tâche n’existe plus.' };
    laisserLArbre(m.sim, t);
    return retirer(m.sim.taches, tacheId);
  });

/** Ce qu'on peut ordonner : une chose à faire (comme `designer`), un champ dont s'occuper, une charge à porter, un lieu où aller, manger, dormir… */
export type Demande =
  | Designation
  | { genre: 'tache'; tacheId: string }
  /** `risque` : semer même trop tard pour récolter avant le gel (« Semer quand même »). */
  | { genre: 'champ'; parcelleId: string; risque?: true }
  /** Pendant une période sèche. */
  | { genre: 'arroser'; parcelleId: string }
  /** Un jeune arbre qui a soif, puis ses voisins jusqu'au fond du seau. */
  | { genre: 'arroser_arbre'; exterieurId: string }
  /** Tout ce qui est par terre et a une place quelque part : il y va jusqu'au dernier tas. */
  | { genre: 'ranger' }
  /** Scier des planches, sans attendre qu'un chantier en demande. `quantite` absente : tant qu'il y a du bois. `de` : le tas de bûches ou le bûcher touché. */
  | { genre: 'scier'; quantite?: number; de?: string }
  /** « Le remplir maintenant » : jusqu'à ce que les quantités de cet entrepôt soient là, ou qu'il n'y ait plus rien à prendre. */
  | { genre: 'remplir'; entrepotId: string }
  /** Fumer, ou pendre les herbes : l'objet est un fumoir ou un séchoir. */
  | { genre: 'conserver'; objetId: string }
  /** Un plat précis, ou le menu du jour si `recette` est absente ; pour soi, ou pour `tous`. */
  | { genre: 'cuisiner'; recette?: IdRecette; tous?: boolean }
  /** Un arbre fruitier, ou un rang de vigne du jardin (l'identifiant de son tracé). */
  | { genre: 'cueillir'; exterieurId: string }
  /** Un tracé de canal, de fossé ou de remblai ; ou des cases, qui en font un nouveau. */
  | { genre: 'terrasser'; projetId: string }
  | { genre: 'terrasser'; quoi: GenreTerre; cases: readonly Case[] }
  /** Clouer et retirer les feuilles qui attendent sur ce panneau. */
  | { genre: 'afficher'; babillardId: string }
  /** Une maison, un meuble ou un objet à bâtir : apporter les matériaux et y travailler jusqu'au bout. */
  | { genre: 'chantier'; chantierId: string }
  | { genre: 'porter'; ressource: IdRessource; de: string; vers?: string }
  /** Le sac du départ, avec tout ce qu'il contient : le prendre sur l'épaule et le poser là, ou au plus près. */
  | { genre: 'deplacer_sac'; sacId: string; point: Vec }
  /** La charrette : la mener là, la charger des tas de cet endroit, la décharger (dans cette réserve, à terre à cet endroit, ou sans rien dire là où chaque chose se range). */
  | { genre: 'conduire' | 'charger'; point: Vec; charretteId?: string }
  | { genre: 'decharger'; point?: Vec; vers?: string; charretteId?: string }
  | { genre: 'aller'; vers: Vec }
  | { genre: 'manger' }
  | { genre: 'dormir' }
  /** Un travail de la mine, des fours ou de la soif déjà demandé (`d:…`), à redonner tel quel : on change l'ordre de la file. */
  | { genre: 'reprendre'; cle: string }
  /** Chasser, faire de quoi chasser, dresser le chien (`chasse.ts`). */
  | DemandeChasse
  /** Aller dire à quelqu'un les ordres qui l'attendent. */
  | { genre: 'prevenir'; personneId: string };

const PAS_ENCORE = 'Ce n’est pas encore utile : pour le moment, personne n’a faim ni sommeil, et ce que tu bâtis est fini aussitôt.';
function traduire(m: Monde, p: Personne, d: Demande): Omit<Ordre, 'id' | 'donnePar' | 'transmis'> | { raison: string; zone?: Vec[] } {
  if (m.sim.seulement && (d.genre === 'manger' || d.genre === 'dormir' || d.genre === 'chantier')) return { raison: PAS_ENCORE };
  switch (d.genre) {
    case 'manger': case 'dormir': return { genre: d.genre };
    case 'prevenir': return d.personneId !== p.id && m.sim.personnes.some((x) => x.id === d.personneId && (x.statut === 'solde' || x.venue?.etape === 'attendre' || x.etal?.etape === 'tenir')) ? { genre: 'prevenir', personneId: d.personneId } : { raison: 'Cette personne n’attend pas d’ordre de toi.' };
    case 'aller': {
      const ou = Number.isFinite(d.vers.x) && Number.isFinite(d.vers.y) && coutCase(grilleDe(m.etat), Math.floor(d.vers.x), Math.floor(d.vers.y));
      return ou ? { genre: 'aller', lieu: { x: d.vers.x, y: d.vers.y } } : { raison: 'On ne peut pas se tenir à cet endroit.', zone: [d.vers] };
    }
    case 'champ': {
      const c = m.sim.parcelles.find((x) => x.id === d.parcelleId);
      if (!c) return { raison: 'Ce champ n’existe plus.' };
      if (d.risque && (c.phase === 'friche' || c.phase === 'bechee')) remplacer(m.sim.parcelles, { ...c, risque: true });
      const t = travailDe(m, `p:${c.id}`) ?? travailDe(m, `s:${c.id}`);
      const tard = (c.phase === 'friche' || c.phase === 'bechee') && !d.risque && enSaison(c.culture, m.jour) && !(c.phase === 'bechee' && attenteDuDegel(c.culture, m.jour)) && !semable(c, m.jour);
      const raison = tard ? tropTard(c.culture) : t ? (raisonOutilPris(m, t, p.id) ? null : raisonBlocage(m, t, p.id)) : c.phase === 'friche' ? (attenteDuChamp(c, m.jour) ?? 'Il n’y a rien à faire dans ce champ pour le moment.') : 'Il n’y a rien à faire dans ce champ pour le moment.';
      return raison ? { raison } : { genre: 'travailler', cle: `p:${c.id}`, phase: c.phase };
    }
    case 'arroser': {
      const c = m.sim.parcelles.find((x) => x.id === d.parcelleId);
      const raison = c ? refusArroser(m, c) : 'Ce champ n’existe plus.';
      return raison ? { raison } : { genre: 'travailler', cle: `w:${d.parcelleId}` };
    }
    case 'arroser_arbre': {
      const raison = refusArroserArbre(m, d.exterieurId, p);
      return raison === null ? { genre: 'travailler', cle: cleArbre(d.exterieurId) } : { raison: raison ?? 'Cet arbre n’a pas besoin de toi pour boire.' };
    }
    case 'ranger': return tasARanger(m, p) ? { genre: 'travailler', cle: TOUT_RANGER } : { raison: 'Il n’y a rien à ranger, ou plus de place : pose une réserve de plus.' };
    case 'scier': {
      if (d.quantite !== undefined && (!Number.isSafeInteger(d.quantite) || d.quantite < 1 || d.quantite > SCIAGE.plusGrand)) return { raison: `Choisis de 1 à ${SCIAGE.plusGrand} planches.` };
      const raison = refusDeScier(m, p, d.de);
      return raison ? { raison } : { genre: 'travailler', cle: cleDeSciage({ qui: p.id, faites: 0, voulues: d.quantite ?? null }), ...(d.de !== undefined && { de: d.de }) };
    }
    case 'remplir': {
      const raison = refusDeRemplir(m, p, d.entrepotId);
      return raison ? { raison } : { genre: 'travailler', cle: cleEntrepot(d.entrepotId, '*') };
    }
    case 'conserver': {
      const raison = refusConserver(m, `k:${d.objetId}`);
      return raison ? { raison } : { genre: 'travailler', cle: `x:k:${d.objetId}`, ...(ordreDuMoment(m, `k:${d.objetId}`) && { commande: true as const }) };
    }
    case 'cuisiner': {
      const r = commanderPlat(m, p, d);
      return 'raison' in r ? r : { genre: 'travailler', cle: r.cle };
    }
    case 'chantier': return m.sim.chantiers.some((x) => x.id === d.chantierId) ? { genre: 'travailler', cle: `c:${d.chantierId}` } : { raison: 'Il n’y a plus rien à faire ici.' };
    case 'terrasser': {
      const r = 'projetId' in d ? { projetId: d.projetId } : ouvrirProjet(m, d.quoi, d.cases);
      if ('raison' in r) return r;
      return m.sim.terrassement?.projets.some((x) => x.id === r.projetId) ? { genre: 'travailler', cle: `e:${r.projetId}` } : { raison: 'Ce tracé n’existe plus.' };
    }
    case 'afficher': return !travailDe(m, `v:${d.babillardId}`) ? { raison: 'Aucune feuille n’attend sur ce panneau.' } : responsable(m, d.babillardId) !== p.id ? { raison: `Ce panneau est confié à ${m.sim.personnes.find((x) => x.id === responsable(m, d.babillardId))!.nom}.` } : { genre: 'travailler', cle: `v:${d.babillardId}` };
    case 'reprendre': return d.cle.startsWith('d:') && (d.cle === `d:soif/boire/${p.id}` || d.cle === `d:soif/plein/${p.id}` || travailDe(m, d.cle)) ? { genre: 'travailler', cle: d.cle } : { raison: 'Ce travail est fini, ou ne peut plus se faire.' };
    case 'chasser': case 'equiper': case 'dresser': return ordreDeChasse(m, p, d);
    case 'cueillir': {
      const t = travailDe(m, `f:${d.exterieurId}`);
      if (!t) return { raison: 'Il n’y a pas de fruits à cueillir sur cet arbre pour le moment.' };
      // Enfermé, on le dit tout de suite : l'ordre attendrait sans un mot.
      const ferme = lieuFerme(m, t, p.id);
      return ferme ? { raison: ferme } : { genre: 'travailler', cle: t.cle };
    }
    case 'conduire': case 'charger': case 'decharger': {
      const vers = d.genre === 'decharger' ? d.vers : undefined;
      const raison = refusDeConduire(m, p, d.genre, d.point, vers, d.charretteId);
      return raison ? { raison, ...(d.point && { zone: [d.point] }) } : { genre: 'travailler', quoi: d.genre, ...(d.charretteId !== undefined && { charrette: d.charretteId }), cle: `x:${d.genre}${d.point ? `:${Math.round(d.point.x)},${Math.round(d.point.y)}` : ''}${vers !== undefined ? `:${vers}` : ''}`, ...(d.point && { lieu: { x: d.point.x, y: d.point.y } }), ...(vers !== undefined && { vers }) };
    }
    case 'porter': {
      const s = m.sim.stocks.find((x) => x.id === d.de);
      if (!s || !quantite(s.contenu, d.ressource)) return { raison: 'Il n’y a plus rien à prendre ici.' };
      if (d.vers !== undefined && (d.vers === d.de || !m.sim.stocks.some((x) => x.id === d.vers && placePour(m.etat, x, d.ressource) > 0))) return { raison: `On ne peut pas ranger ${AVEC_ARTICLE[d.ressource]} à cet endroit.` };
      return { genre: 'porter', ressource: d.ressource, de: d.de, ...(d.vers !== undefined && { vers: d.vers }) };
    }
    case 'deplacer_sac': {
      const s = m.sim.stocks.find((x) => x.id === d.sacId);
      if (!s?.baluchon || estUneBache(s)) return { raison: 'Ce sac n’est plus là.' };
      if (m.sim.personnes.some((q) => q.id !== p.id && (sacPorte(q) === s.id || q.ordres.some((o) => o.genre === 'porter' && o.lieu && o.de === s.id)))) return { raison: 'Quelqu’un s’en occupe déjà.' };
      if (!Number.isFinite(d.point.x) || !Number.isFinite(d.point.y) || !coutCase(grilleDe(m.etat), Math.floor(d.point.x), Math.floor(d.point.y))) return { raison: 'On ne peut pas poser le sac à cet endroit.', zone: [d.point] };
      const lieu = placeDuTas(m, { x: d.point.x, y: d.point.y });
      return { genre: 'porter', de: s.id, lieu: { x: lieu.x, y: lieu.y } };
    }
    case 'tache': {
      const t = m.sim.taches.find((x) => x.id === d.tacheId);
      if (!t) return { raison: 'Cette tâche n’existe plus.' };
      remplacer(m.sim.taches, reserver(demandee(t, 2), p.id));
      return { genre: 'travailler', cle: `t:${t.id}` };
    }
    default: {
      const n = preparer(m.etat, d);
      return 'raison' in n ? n : { genre: 'travailler', cle: `t:${ajouterDemande(m, n, 2, p.id)}` };
    }
  }
}
/** Ce que la caravane gardait, resté à terre sous sa bâche : ce n'est pas un sac, cela ne se porte pas. */
export const estUneBache = (s: Pick<Stock, 'id'>): boolean => s.id.startsWith('bache-');
/** Replie le sac du départ, une fois vide, quand un vrai rangement garde les vivres. Avant, il sert encore. */
export const retirerLeSac = (etat: EtatJeu, sacId: string): ResultatTache =>
  commander(etat, (m) => {
    const s = m.sim.stocks.find((x) => x.id === sacId);
    if (!s?.baluchon || estUneBache(s)) return { raison: 'Ce sac n’est plus là.' };
    if (m.sim.personnes.some((p) => sacPorte(p) === s.id)) return { raison: 'Il l’a sur l’épaule.' };
    if (!estVide(s.contenu)) return { raison: 'Il n’est pas vide : sors d’abord ce qu’il contient.' };
    if (!m.sim.stocks.some((x) => x.genre === 'reserve' && x.objetId !== m.sim.caravane?.objetId && contenancePour(m.etat, x, 'pain'))) return { raison: 'Il te faut d’abord un vrai rangement pour tes vivres.' };
    retirer(m.sim.stocks, s.id);
    return undefined;
  });
/** Les tâches qu'un ordre oublié réservait redeviennent à tout le monde. */
function liberer(m: Monde, p: Personne, garder: readonly Ordre[] = []): void {
  // Ce qu'il s'était noté de lui-même dans sa zone n'est à personne d'autre.
  oublierSaZone(m, p);
  for (const t of m.sim.taches.filter((x) => x.pour === p.id && !garder.some((o) => o.cle === `t:${x.id}`))) remplacer(m.sim.taches, reserver(t, undefined));
}
type Nomme = Pick<Personne, 'nom'>;
/** « Il » ou « Elle », en tête de phrase. */
const Lui = (p: Nomme): string => (estFemme(p) ? 'Elle' : 'Il');
export const pasEntendu = (p: Nomme): string => `${Lui(p)} n’entend pas : approche-toi, ou ${Lui(p).toLowerCase()} le recevra à son retour.`;
export const attendsLaFin = (p: Nomme): string => `Cela fait déjà beaucoup d’ordres : attends qu’${Lui(p).toLowerCase()} en finisse.`;
const aMonService = (m: Monde, id: string): Personne | { raison: string } => {
  const p = m.sim.personnes.find((x) => x.id === id);
  return !p ? { raison: 'Cette personne n’est plus là.' } : p.statut === 'libre' ? { raison: `${p.nom} n’est pas à ton service et mène sa propre vie.` } : p;
};

/**
 * Donne un ordre direct à son personnage, ou à quelqu'un à sa solde. Les travaux se font dans l'ordre où on les demande ; aller, manger ou
 * dormir passent tout de suite. `file` tranche : `true` ajoute à la suite, `false` remplace tout.
 * Il est donné PAR le personnage du joueur, qui doit être à portée de voix : sinon l'ordre attend, et `avis` le dit.
 */
export const ordonner = (etat: EtatJeu, personneId: string, demande: Demande, options: { file?: boolean; /** Avant ses autres ordres, qui suivront. */ devant?: boolean } = {}): ResultatTache =>
  commander(etat, (m) => {
    const p = aMonService(m, personneId);
    if ('raison' in p) return p;
    const SUITE: readonly Ordre['genre'][] = ['travailler', 'porter'];
    const travail = !['aller', 'manger', 'dormir', 'prevenir'].includes(demande.genre);
    const file = options.devant ? false : options.file ?? (travail && p.ordres.some((x) => SUITE.includes(x.genre)));
    if (file && p.ordres.length >= ORDRES_MAX) return { raison: attendsLaFin(p) };
    const o = traduire(m, p, demande);
    if ('raison' in o) return o;
    const ouvrage = p.vie && o.cle !== undefined ? travailDe(m, o.cle) : null;
    const jeune = ouvrage && interditParLAge(m, p, ouvrage);
    if (jeune) return { raison: jeune };
    // Déjà demandé : il le fera à son tour.
    if (file && o.cle !== undefined && p.ordres.some((x) => x.cle === o.cle)) return p.activite.halte ? remplacer(m.sim.personnes, { ...p, activite: OISIF }) : undefined;
    const transmis = entend(m, p, ID_JOUEUR);
    const remplace = !file && !options.devant && (travail || options.file === false);
    const ordre: Ordre = { ...o, id: nouvelId(m, 'ordre'), donnePar: ID_JOUEUR, transmis, ...(!transmis && remplace && { remplace: true as const }), ...((options.file === false || options.devant) && { presse: true as const }) };
    const { refus: _refus, ...reste } = p;
    const garder = remplace ? (transmis ? [] : p.ordres.filter((x) => x.transmis)) : options.devant ? p.ordres.filter((x) => x.cle === undefined || x.cle !== o.cle) : file ? p.ordres : p.ordres.filter((x) => SUITE.includes(x.genre));
    if (remplace && transmis) liberer(m, p, [ordre]);
    remplacer(m.sim.personnes, { ...reste, ordres: file || remplace ? [...garder, ordre] : [ordre, ...garder], ...(transmis && p.activite.halte && { activite: OISIF }) });
    return transmis ? undefined : { avis: pasEntendu(p) };
  });
/** Le bouton de l'alerte `gue:` : il rentre avant que l'hiver ne ferme le gué. */
export const rentrerParLeGue = (etat: EtatJeu, personneId: string): ResultatTache => commander(etat, (m) => rappelerDeLAutreRive(m, personneId));
/** Oublie ses ordres directs. Hors de portée de voix, seuls ceux qu'il n'a pas encore entendus s'oublient. */
export const annulerOrdres = (etat: EtatJeu, personneId: string): ResultatTache =>
  commander(etat, (m) => {
    const p = aMonService(m, personneId);
    if ('raison' in p) return p;
    const entendu = entend(m, p, ID_JOUEUR);
    const ordres = entendu ? [] : p.ordres.filter((o) => o.transmis);
    liberer(m, p, ordres);
    // Il s'arrête là où on le voit.
    const la = entendu && p.activite.ordre !== undefined ? { ...sansEntame(sousLesYeux(etat, m, p)), activite: OISIF, chemin: [] } : p;
    remplacer(m.sim.personnes, { ...(p.id === ID_JOUEUR && butDuVoyage(p) ? lacherVoyage(etat, m, p) : la), ordres, ...(p.refus?.ordre !== undefined && !ordres.some((o) => o.id === p.refus!.ordre) && { refus: undefined }) });
    return ordres.length ? { avis: `${Lui(p)} n’entend pas : approche-toi pour lui dire d’arrêter.` } : undefined;
  });
/**
 * Ordres permanents : la liste des travaux à faire chaque jour, du plus important au moins important, jusqu'à nouvel ordre.
 * Elle remplace la précédente ; vide, il n'a plus d'ordre permanent. Il faut être à portée de voix, sinon elle attend.
 */
export const donnerConsignes = (etat: EtatJeu, personneId: string, liste: readonly Consigne[]): ResultatTache =>
  commander(etat, (m) => {
    const p = aMonService(m, personneId);
    if ('raison' in p) return p;
    if (liste.length > CONSIGNES_MAX) return { raison: `Cela fait trop de travaux à retenir : ${CONSIGNES_MAX} au plus.` };
    for (const c of liste) {
      if (!c.travaux.length || c.travaux.some((g) => !Object.hasOwn(TRAVAUX, g))) return { raison: 'Choisis au moins un travail à faire.' };
      if (c.parcelleId !== undefined && !m.sim.parcelles.some((x) => x.id === c.parcelleId)) return { raison: 'Ce champ n’existe plus.' };
      if (c.zone && !(Number.isFinite(c.zone.x) && Number.isFinite(c.zone.y) && c.zone.rayon > 0)) return { raison: 'Cette zone est illisible.' };
    }
    const { consignesEnAttente: _avant, ...reste } = p;
    const entendu = entend(m, p, ID_JOUEUR);
    if (entendu) oublierSaZone(m, p);
    remplacer(m.sim.personnes, entendu ? { ...reste, consignes: liste } : { ...reste, consignesEnAttente: { donnePar: ID_JOUEUR, liste } });
    // Parti ramasser ailleurs : sa zone vaut tout de suite.
    if (entendu) relireSaZone(m, { ...reste, consignes: liste });
    return entendu ? undefined : { avis: pasEntendu(p) };
  });
/** Prend-il les autres tâches désignées quand ses ordres ne lui donnent rien à faire ? */
export const reglerAutonomie = (etat: EtatJeu, personneId: string, autonome: boolean): ResultatTache =>
  commander(etat, (m) => {
    const p = aMonService(m, personneId);
    if ('raison' in p) return p;
    return remplacer(m.sim.personnes, { ...p, autonome });
  });

/** Priorité d'une tâche, d'un champ ou d'un chantier. */
export const prioriser = (etat: EtatJeu, id: string, priorite: Priorite): ResultatTache =>
  commander(etat, (m) => {
    const t = m.sim.taches.find((x) => x.id === id);
    const p = m.sim.parcelles.find((x) => x.id === id);
    const c = m.sim.chantiers.find((x) => x.id === id);
    if (t) remplacer(m.sim.taches, { ...t, priorite });
    else if (p) remplacer(m.sim.parcelles, { ...p, priorite });
    else if (c) remplacer(m.sim.chantiers, { ...c, priorite });
    else if (!prioriserTerre(m, id, priorite)) return { raison: 'Cette tâche n’existe plus.' };
    return undefined;
  });
/** Importance de toute une sorte de travail : 0 l'arrête. */
export const reglerImportance = (etat: EtatJeu, genre: GenreTravail | GenreTache, importance: 0 | Priorite): ResultatTache =>
  commander(etat, (m) => void (m.sim.importances = { ...m.sim.importances, [genre]: importance }));
/** « Ranger ce qui traîne quand il n'a rien à faire » : le personnage du joueur seulement. Ce qu'il est en train de ranger, il le finit. */
export const reglerRangementAuto = (etat: EtatJeu, actif: boolean): ResultatTache =>
  commander(etat, (m) => void (m.sim.rangeSeul = actif ? undefined : false));
/** « Prendre le travail qui attend » : le personnage du joueur seulement ; pour ses gens, c'est `reglerAutonomie`. Décoché, il lâche aussitôt ce qu'il faisait de lui-même, là où on le voit. */
export const reglerTravailAuto = (etat: EtatJeu, actif: boolean): ResultatTache =>
  commander(etat, (m) => {
    m.sim.travailSeul = actif ? undefined : false;
    const p = m.sim.personnes.find((x) => x.id === ID_JOUEUR);
    const t = p && !actif && p.activite.ordre === undefined && (p.activite.genre === 'travailler' || p.activite.genre === 'porter') ? travailDe(m, p.activite.cle) : null;
    if (p && t && !sansAttendre(p, t) && !p.consignes.some((c) => repondA(t, c))) remplacer(m.sim.personnes, { ...sansEntame(sousLesYeux(etat, m, p)), activite: OISIF, chemin: [] });
  });

/** Trace un champ sur des cases peintes, ou plusieurs si elles ne se touchent pas (`nombre`), ou agrandit celui de même semence qu'elles touchent (`lots.ts`). Celles qui ne conviennent pas (pas à soi, eau, maison, arbre, chemin peint…) sont laissées. */
export const creerChamp = (etat: EtatJeu, cases: Iterable<Case>, culture: IdCulture): ResultatTache =>
  commander(etat, (m) => {
    const faute = fauteCulture(m, culture);
    if (faute) return { raison: faute };
    const { bonnes: cases_, refusees, valide, raison, tard } = trierChamp(m.etat, cases, culture);
    if (!valide) return { raison: refusees.length && cases_.length < CHAMP.min ? `Un champ demande au moins ${CHAMP.min} mètres carrés de terre libre, sur ton terrain. ${raison}` : (raison ?? 'Trace d’abord ton champ.') };
    const bonnes = enRangs(cases_);
    const p = nouvelleParcelle(m, culture, milieuDe(bonnes), bonnes, bonnes.length, solMoyen(m.etat, culture, bonnes));
    ajouterA(m.sim.parcelles, p);
    if (m.sim.cuisine) m.sim.cuisine = { ...m.sim.cuisine, derniere: culture };
    const lots = rangerLeTrace(m, p.id);
    return { parcelleId: lots[0]!, nombre: lots.length, ...((tard ?? refusees.length > 0) && { avis: tard ?? `Une partie a été laissée : ${raison!.charAt(0).toLowerCase()}${raison!.slice(1)}` }) };
  });
/** Change ce qu'on sème. Cultures allumées : à tout moment ; ce qui est mûr se récolte d'abord, ce qui pousse encore est perdu (`perteSiChange` le dit avant). Éteint : ce qui pousse déjà se récolte d'abord. */
export const changerCulture = (etat: EtatJeu, parcelleId: string, culture: IdCulture): ResultatTache =>
  commander(etat, (m) => {
    const p = m.sim.parcelles.find((x) => x.id === parcelleId);
    if (!p) return { raison: 'Ce champ n’existe plus.' };
    if (m.sim.cuisine) m.sim.cuisine = { ...m.sim.cuisine, derniere: culture };
    if (p.culture === culture) {
      const { ensuite, ...meme } = p;
      return ensuite ? remplacer(m.sim.parcelles, meme) : undefined;
    }
    const faute = fauteCulture(m, culture);
    if (faute) return { raison: faute };
    if (m.sim.cuisine && p.phase === 'mure') return remplacer(m.sim.parcelles, { ...p, ensuite: culture });
    if (m.sim.cuisine && p.phase === 'pousse') return remplacer(m.sim.parcelles, retourner(m, p, culture));
    if (p.phase === 'pousse' || p.phase === 'mure') return { raison: 'Quelque chose pousse déjà ici : récolte d’abord.' };
    return remplacer(m.sim.parcelles, autreCulture(m, p, culture));
  });
export const supprimerChamp = (etat: EtatJeu, parcelleId: string): ResultatTache =>
  commander(etat, (m) => {
    const p = m.sim.parcelles.find((x) => x.id === parcelleId);
    if (!p) return { raison: 'Ce champ n’existe plus.' };
    if (p.exterieurId !== undefined) return { raison: 'Pour enlever un potager, enlève l’objet lui-même.' };
    return supprimerParcelle(m, p);
  });

/** Commande une finition plus riche pour un meuble (règles et prix de `src/economie`). Elle se fait sur place. */
export const ameliorer = (etat: EtatJeu, meubleId: string, vers: IdFinition): ResultatTache =>
  commander(etat, (m) => {
    const meuble = m.etat.meubles.find((x) => x.id === meubleId);
    if (m.sim.seulement) return { raison: PAS_ENCORE };
    const faute = fauteAmelioration(m.etat, meuble, vers);
    if (faute) return { raison: m.sim.ranges?.some((r) => r.id === meubleId) ? 'Ce meuble est rangé : ressors-le d’abord.' : faute };
    if (m.sim.chantiers.some((c) => c.id === meubleId)) return { raison: 'On travaille déjà sur ce meuble.' };
    ajouterA(m.sim.chantiers, { ...nouveauChantier(meubleId, 'amelioration', 'ouvrage', poseMonde(m.etat, meuble!)), type: meuble!.type, vers });
    return undefined;
  });

/**
 * RÉGLAGE. À partir de là, murs libres, clôtures, portails, ponts et sols peints sont du travail et coûtent des matériaux. Ce qui est déjà tracé
 * est tenu pour bâti, gratuitement. L'état lui-même si c'est déjà fait. À appeler une fois, après `commencer`.
 */
export const activerOuvrages = (etat: EtatJeu): ResultatTache =>
  etat.simulation?.ouvrages ? { ok: true, etat } : commander(etat, (m) => {
    if (m.sim.seulement) return { raison: PAS_ENCORE };
    toutEstBati(m);
    m.sim.faits = m.sim.faits!.filter((f) => f.genre !== 'trace');
    publier(m);
    return undefined;
  });
/**
 * RÉGLAGE. À partir de là, des journaliers cherchent du travail, le marchand ambulant passe et l'on affiche des avis au babillard. L'état
 * lui-même si c'est déjà fait. Éteint, seul le messager du seigneur entre dans le pays, et rien ne parle des autres.
 */
export const activerVisiteurs = (etat: EtatJeu): ResultatTache =>
  etat.simulation?.visiteurs ? { ok: true, etat } : commander(etat, (m) => {
    if (m.sim.seulement) return { raison: PAS_ENCORE };
    m.sim.visiteurs = true;
    return undefined;
  });
/** Ce réglage est-il en route ? Sinon, ne montre ni Commerce, ni embauche, ni babillard. */
export const visiteursActifs = (etat: EtatJeu): boolean => !!etat.simulation?.visiteurs;
/** Retire des ressources des réserves et des tas, pour s'en servir. Refusé en bloc s'il en manque. Servira aux chantiers. */
export const depenser = (etat: EtatJeu, quoi: Contenu): ResultatTache =>
  commander(etat, (m) => {
    for (const [r, q] of entrees(quoi)) {
      const a = libreDe(m, r);
      if (!(q >= 0) || a < q - 1e-6) return { raison: `Il manque ${AVEC_ARTICLE[r]} : ${Math.floor(a + 1e-6)} sur ${Math.ceil(q - 1e-6)}.` };
    }
    for (const [r, q] of entrees(quoi)) prendreLibre(m, r, q, (n) => noter(m, 'utilise', r, n));
    return undefined;
  });
