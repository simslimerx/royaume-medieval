import type { IdMetier } from '../donnees/metiers';
import { ficheExterieur } from '../donnees/exterieur';
import { MEUBLES } from '../donnees/meubles';
import type { IdRessource } from '../donnees/ressources';
import { DUREE_JOUR_S, type EtatJeu } from '../jeu/contrat';
import { poseMonde } from '../modele';
import { graineTexte } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import { meubleDe } from './bati';
// Types et durées seulement : la simulation ne dessine rien.
import { type Personne as Apparence, creerApparence } from '../rendu/personnages/apparence';
import type { Porte } from '../rendu/personnages/porte';
import type { OptionsPersonne } from '../rendu/personnages/dessin';
import { FRANCHISSEMENT, POSES, phaseEnjamber, type Pose as PoseDessin } from '../rendu/personnages/poses';
import type { Objet, Role } from '../rendu/personnages/roles';
import type { Besoin, Chantier, Contenu, GenreTravail, Personne, Simulation } from './contrat';
import { FOULE, SANTE, SIGNES } from './donnees/besoins';
import { MESSAGER } from './donnees/depart';
import { EAU } from './donnees/eau';
import { type IdRecetteFour, RECETTES_FOUR } from './donnees/fours';
import { ECHELLE as ECHELLE_CHANTIER, type Geste } from './donnees/postes';
import { AGES_VIE } from './donnees/lignee';
import { annees, sexeDe } from './ages';
import { GORGEES } from './donnees/soif';
import { gesteDessine } from './postes';
import { depasse } from './enjamber';
import { type Grille, coutEn, ecartAuMur, gueEn, surGlace } from './grille';
import { type Monde, entrees, froideur } from './monde';
import { lumierePortee } from './lanternes';
import { sacPorte } from './tas';
import { eauLaPlusProche } from './terre';

/** De la simulation au dessin : qui dessiner, dans quelle pose, à quel moment du geste (`dessinerPersonne`, `src/rendu/personnages`). */

const ROLES: Readonly<Partial<Record<IdMetier, Role>>> = {
  paysan: 'paysan', eleveur: 'berger', pecheur: 'pecheur', bucheron: 'bucheron', jardinier: 'laboureur', apiculteur: 'apiculteur', carrier: 'carrier', meunier: 'meunier', boulanger: 'boulanger', tanneur: 'tanneur',
  cirier: 'cirier', mineur: 'mineur', vigneron: 'vigneron', potier: 'potier', tisserand: 'tisserande', tailleur: 'tailleur', menuisier: 'charpentier', charpentier: 'charpentier', macon: 'macon',
  tailleur_pierre: 'tailleur_pierre', forgeron: 'forgeron', verrier: 'verrier', copiste: 'scribe', orfevre: 'orfevre',
  // Chapitre 4 : chacun la sienne.
  couvreur: 'couvreur', charbonnier: 'charbonnier', tonnelier: 'tonnelier', boucher: 'boucher', menestrel: 'menestrel',
  cuisinier: 'cuisinier', chaufournier: 'chaufournier', tuilier: 'tuilier', terrassier: 'terrassier', puisatier: 'puisatier', charretier: 'charretier', marechal_ferrant: 'marechal_ferrant', charron: 'charron', bourrelier: 'bourrelier',
  // Ses crochets de portefaix sur le dos.
  transporteur: 'transporteur',
  chasseur: 'chasseur',
  // Le fromager met la toque et le tablier blanc du cuisinier.
  fromager: 'cuisinier', saunier: 'saunier', cordier: 'cordier', fileuse: 'fileuse', herboriste: 'herboriste', berger: 'berger', soigneur: 'soigneur', intendant: 'intendant', armurier: 'armurier', barbier: 'barbier', boutiquier: 'boutiquier', banquier: 'banquier',
};
const GESTES: Readonly<Record<GenreTravail, PoseDessin>> = {
  chasser: 'guetter', equiper: 'marteler', dresser: 'donner',
  soigner: 'debout', abattre: 'bucheronner', arracher_souche: 'becher', enlever_rocher: 'piocher', deplacer_rocher: 'pousser', debroussailler: 'faucher', glaner: 'cueillir', pecher: 'pecher_ligne', poser_collet: 'cueillir', relever_collet: 'cueillir', reparer: 'marteler', prospecter: 'piocher', forger: 'marteler', creuser: 'piocher', creuser_terre: 'creuser_pelle', remblayer: 'becher', tailler: 'marteler', scier: 'scier', becher: 'becher', semer: 'semer', desherber: 'cueillir', recolter: 'faucher', cueillir: 'cueillir',
  ranger: 'debout', replanter: 'becher', approvisionner: 'debout', garnir_feu: 'debout', apporter_graines: 'debout', apporter_materiaux: 'debout', batir: 'marteler', poser: 'pousser', fabriquer_outil: 'scier', forger_outil: 'marteler', entretenir_outil: 'marteler', apprendre: 'attendre', afficher: 'marteler', lire_avis: 'lire', cuisiner: 'cuisiner', arroser: 'arroser', conserver: 'cueillir', puiser: 'cueillir', extraire: 'piocher', effondrer: 'piocher', fondre: 'cueillir', ouvrager: 'cueillir', recolter_ruche: 'cueillir', trier: 'marteler', faucher_foin: 'faucher', botteler: 'cueillir', tondre: 'traire', boucherie: 'debout', fumer_champ: 'remblayer', pailler: 'semer', tailler_vigne: 'cueillir', vendanger: 'cueillir',
};
const OBJETS: Readonly<Partial<Record<IdRessource, Objet>>> = {
  bois: 'fagot', planches: 'planche', pierre: 'pierre', pierre_taillee: 'pierre', paille: 'gerbe', ble: 'gerbe', fourrage: 'gerbe', osier: 'fagot', legumes: 'panier', fruits: 'panier', graines_plants: 'semence', pain: 'pains', farine: 'sac', riz: 'sac',
  argile: 'seau', sable: 'seau', lait: 'seau', poisson: 'poissons', peaux: 'peau', tuiles: 'tuiles', tissu: 'rouleaux', biere: 'tonneau', vin: 'tonneau', raisin: 'hotte_raisin',
};
/** Ce que l'on voit dans les bras : la plus grosse part de la charge. */
export function objetPorte(c: Contenu): Objet | null {
  // De la viande et des plumes : des oiseaux au crochet.
  if ((c.viande ?? 0) > 0 && (c.plumes ?? 0) > 0 && entrees(c).length === 2) return 'oiseaux';
  if ((c.viande ?? 0) >= 1 && (c.peaux ?? 0) > 0 && entrees(c).length === 2) return 'chevreuil';
  // Viande et peau d'un seul tenant : la bête prise au collet.
  if ((c.viande ?? 0) > 0 && (c.peaux ?? 0) > 0 && entrees(c).length === 2) return 'lapin';
  const plus = entrees(c).sort((a, b) => b[1] - a[1])[0];
  return plus ? (OBJETS[plus[0]] ?? 'ballot') : null;
}

const connues = new Map<string, Apparence>();
/** Ce qu'il a sur lui, pour le dessin ; undefined : rien de cousu, son allure d'avant. */
export function porteSurLui(sim: Pick<Simulation, 'roles'>, id: string): Porte | undefined {
  const { habits, fourres, parures } = sim.roles ?? {};
  const [habit, manteau, tete] = [habits?.[id], fourres?.[id], parures?.[id]?.tete];
  return habit || manteau || tete ? { ...(habit && { habit }), ...(manteau && { manteau: true }), ...(tete && { tete }) } : undefined;
}
/** La même personne, dans la même tenue, garde le même objet : le dessin s'en sert pour retrouver son apparence. Elle porte le tablier de son dernier vrai ouvrage (`tenue`), sinon celui de sa vocation. Un tablier de femme, fileuse ou tisserande, ne change pas l'allure du joueur, ni son chapeau. */
export function apparence(p: Personne, pas = 0, noces = false, couleur?: string, porte?: Porte): Apparence {
  const lisere = p.statut === 'libre' ? undefined : couleur;
  const age = p.vie?.ne === undefined ? undefined : paliers(annees(p.vie.ne, pas));
  const role: Role = p.visite ? 'messager' : p.etal ? 'marchand' : age === 'enfant' ? 'enfant' : (ROLES[p.tenue ?? p.vocation] ?? 'manoeuvre');
  const cle = `${p.id}/${role}${p.vie ? `/${age}/${p.vie.sexe}/${p.vie.visage}/${noces}` : ''}${lisere ?? ''}${porte ? `/${porte.habit ?? ''}/${porte.manteau ?? ''}/${porte.tete ?? ''}` : ''}`;
  let a = connues.get(cle);
  if (!a) {
    if (connues.size > 2000) connues.clear();
    // Un visage écrit : l'enfant devenu grand, ou quelqu'un venu d'une famille. Les autres gardent la tête qu'ils ont toujours eue.
    const sien = p.vie?.visage !== undefined;
    connues.set(cle, (a = {
      graine: p.vie?.visage ?? graineTexte(p.id), role, ...(p.statut === 'joueur' ? { joueur: true, sexe: p.vie?.sexe ?? 'homme', niveau: 1 } : sien && { sexe: sexeDe(p) }),
      ...(age && (age !== 'adulte' || sien) && { age }), ...(lisere !== undefined && { lisere }), ...(porte && { porte }), ...((age === 'enfant' || age === 'adolescent') && { civil: true, niveau: 2 }), ...(noces && { noces: true, sexe: sexeDe(p), ...(p.statut !== 'joueur' && { civil: true, niveau: 3 }) }),
    }));
  }
  return a;
}
/** Ce que l'on voit de l'âge. */
export const paliers = (age: number): NonNullable<Apparence['age']> => (age < AGES_VIE.berceau ? 'nourrisson' : age < AGES_VIE.personne ? 'petit' : age < AGES_VIE.apprend ? 'enfant' : age < AGES_VIE.adulte ? 'adolescent' : age < AGES_VIE.gris ? 'adulte' : age < AGES_VIE.ancien ? 'grisonnant' : 'vieillard');

/** Couché dans un lit ou sous une hutte : c'est là qu'il faut le dessiner, et non là où il s'est arrêté pour s'y mettre. */
export function couche(etat: EtatJeu, p: Personne): { x: number; y: number; angle: number; abri?: string } | null {
  const { genre, etape, meubleId } = p.activite;
  if (genre !== 'dormir' || etape !== 'faire' || meubleId === undefined) return null;
  const lit = meubleDe(etat, meubleId);
  if (lit) return poseMonde(etat, lit);
  const hutte = etat.exterieurs.find((e) => e.id === meubleId);
  // Les pieds vers l'entrée.
  return hutte ? { x: hutte.x, y: hutte.y, angle: hutte.angle, abri: hutte.id } : null;
}

/** Le geste du bâtisseur, d'après l'étape : on scie d'abord, puis on assemble. */
function gesteDuChantier(c: Pick<Chantier, 'genre' | 'etape' | 'type' | 'fait' | 'total'>): PoseDessin {
  const debut = c.total > 0 && c.fait / c.total < 0.4;
  switch (c.etape) {
    case 'fondations': case 'sols': return 'becher';
    case 'charpente': case 'portes': case 'fenetres': return debut ? 'scier' : 'marteler';
    case 'ouvrage': {
      if (c.genre === 'sol' || c.type === 'trace/haie' || c.type === 'trace/bordure_fleurs' || c.type === 'trace/rang_vigne') return 'becher';
      const categorie = c.genre === 'exterieur' ? ficheExterieur(c.type ?? '')?.categorie : undefined;
      if (categorie === 'arbre' || categorie === 'vegetation' || categorie === 'fleurs') return 'becher';
      return c.genre === 'meuble' && debut && MEUBLES[c.type ?? '']?.categorie !== 'cuisson' ? 'scier' : 'marteler';
    }
    default: return 'marteler';
  }
}
/** Ce qui ne va pas : le signe à montrer au-dessus d'elle. Le plus pressant d'abord ; rien quand tout va. */
export interface Signe {
  besoin: Besoin;
  /** Elle s'affaiblit déjà. */
  grave: boolean;
}
export function signeDe(p: Personne): Signe | undefined {
  let mieux: Signe | undefined;
  let n = 0;
  for (const besoin of ['faim', 'froid', 'sommeil', 'repos'] as const) {
    const b = p.besoins[besoin];
    // Au même point que l'alerte : le signe et la phrase viennent ensemble.
    if (b < SIGNES[besoin] || b <= n) continue;
    [mieux, n] = [{ besoin, grave: besoin !== 'repos' && b >= SANTE.bout }, b];
  }
  const soif = p.besoins.soif ?? 0;
  return soif >= SIGNES.soif && soif > n ? { besoin: 'soif', grave: soif >= SANTE.bout } : mieux;
}

/** Ce que l'on franchit en marchant : l'eau d'un gué, une rivière gelée, une clôture basse (`depasse` : mètres faits au-delà d'elle). */
export type Franchit = { pose: 'marcher_gue' | 'marcher_glace' } | { pose: 'enjamber'; depasse: number };
export function franchit(g: Grille, p: Personne, ou: Vec, reste: readonly Vec[]): Franchit | null {
  const d = p.enjambe ? depasse(g, ou, reste[0], reste[1]) : null;
  if (d !== null) return { pose: 'enjamber', depasse: d };
  return gueEn(g, ou) ? { pose: 'marcher_gue' } : surGlace(g, ou) ? { pose: 'marcher_glace' } : null;
}
/** Jusqu'où regarder devant soi : par-dessus une clôture, droit devant, puis vers la suite du chemin une fois le pied reposé. */
export const devantSoi = (passage: Franchit | null): number => (passage?.pose === 'enjamber' ? FRANCHISSEMENT / 2 - passage.depasse + Math.max(0, passage.depasse - 0.25) * 1.8 : 0.9);
/** Le geste du moment. `enMarche` : elle avance vraiment ; `passage` : ce qu'elle franchit. */
export function poseDe(p: Personne, travail: GenreTravail | undefined, enMarche: boolean, froid: number, chantier?: Chantier, passage?: Franchit | null, geste?: Geste): PoseDessin {
  if (geste) return gesteDessine(geste, POSES);
  if (enMarche && p.aDeux) return 'porter_a_deux';
  if (enMarche && passage) return passage.pose;
  if (enMarche) return entrees(p.porte).length ? 'porter' : p.sante < 0.3 || p.besoins.repos > 0.85 ? 'fatigue' : 'marcher';
  const a = p.activite;
  if (p.vie?.mal && (a.etape !== 'faire' || a.genre === 'oisif')) return 'malade';
  if (a.etape !== 'faire') return (p.file ?? 0) > 0 ? 'attendre' : 'debout';
  switch (a.genre) {
    case 'travailler': return travail === 'batir' && chantier ? gesteDuChantier(chantier) : travail ? (Object.hasOwn(POSES, travail) ? (travail as PoseDessin) : GESTES[travail]) : 'debout';
    case 'porter': return 'pousser';
    case 'manger': return a.siege !== undefined ? 'manger' : 'manger_debout';
    case 'dormir': return a.meubleId && !a.meubleId.startsWith('objet') ? 'dormir_lit' : 'dormir';
    case 'se_chauffer': return 'chauffer';
    case 'souffler': return 'assis_sol';
    case 'se_laver': return 'laver';
    case 'veiller': return 'debout';
    case 'se_frayer': return a.par === 'fenetre' ? 'grimper_echelle' : 'marteler';
    // À son outre, à genoux au bord de l'eau, ou un gobelet en main : à la cruche, au tonneau, au puits (`boitA`).
    case 'boire': return a.de === 'outre' ? 'boire_outre' : a.de === 'eau' ? 'boire_rive' : 'boire';
    default: return p.besoins.froid > 0.6 && froid > 0.3 ? 'grelotter' : p.passage ? 'ouvrir_porte' : 'attendre';
  }
}
const aTraire = (m: Pick<Monde, 'sim'>, cle: string): boolean => !!m.sim.elevage?.enclos.some((e) => cle.endsWith(`/${e.id}`) && (e.attente.lait ?? 0) > 0.2);
/** Ce que dit la tâche de plus que son genre : couvrir un toit que l'on répare, nouer sa ligne avant de pêcher. */
export function gesteDeTache(m: Pick<Monde, 'sim'>, t: { cle: string; genre: GenreTravail } | null | undefined): Geste | undefined {
  if (t?.genre === 'pecher') return m.sim.peche?.ligne ? undefined : 'cueillir';
  // Le grain d'abord, à la volée ; puis les œufs, un à un.
  if (t?.genre === 'soigner' && t.cle.startsWith('d:elevage/')) {
    const part = 'fait' in t && 'heures' in t ? Number(t.fait) / Number(t.heures) : 1;
    // Le foin d'abord ; puis la traite, une bête après l'autre, s'il y en a une à traire.
    return part < 0.45 && !(part > 0.2 && aTraire(m, t.cle)) ? 'semer' : aTraire(m, t.cle) ? 'traire' : 'cueillir';
  }
  if (t?.genre === 'botteler') return 'botteler';
  // Il guette d'abord, sans bouger ; puis il se lève, et tire. L'homme à l'épieu tient ferme ; ses compagnons l'entourent.
  if (t?.genre === 'chasser') {
    const x = m.sim.chasse?.sorties.find((q) => t.cle.endsWith(`/${q.id}`));
    return !x || x.moyen === 'filet' || x.fait / x.heures < 0.55 ? 'guetter' : x.moyen === 'fronde' ? 'tourner_fronde' : x.moyen === 'epieu' || x.moyen === 'epieu_acier' ? 'tenir_epieu' : 'tirer_arc';
  }
  // Tailler le bois ou l'osier assis, forger debout ; un affût se plante branche après branche.
  if (t?.genre === 'equiper') {
    const x = m.sim.chasse?.facons.find((q) => t.cle.endsWith(`/${q.id}`));
    return x?.type === 'filet' || x?.type === 'fronde' ? 'petrir' : x?.type === 'affut' ? 'cueillir' : x?.type === 'arc' || x?.type === 'arc_long' ? 'scier' : 'marteler';
  }
  // Assis au rouet ; les deux mains à la peau, au caillé ou au moule ; et la perche, quand on remue la cuve.
  if (t?.genre === 'ouvrager') {
    const f = m.sim.fours?.fournees.find((x) => t.cle.endsWith(`/${x.id}`));
    // Sous la serre : on sème, on arrose, on cueille. Devant le four de verrier, la canne tourne au bout des bras.
    const atelier = f && RECETTES_FOUR[f.recette as IdRecetteFour]?.atelier;
    if (atelier === 'petite_serre' || atelier === 'grande_serre') return f!.etape === 'charger' ? 'semer' : f!.etape === 'cuire' ? 'arroser' : 'cueillir';
    if (atelier === 'four_verrier') return 'gacher_torchis';
    return f?.recette === 'fil' || f?.recette.startsWith('tissu') || f?.recette.startsWith('tapis') ? 'tisser' : f?.recette === 'clous' || f?.recette === 'anneau_argent' || f?.recette.startsWith('bijou_') ? 'marteler' : f?.recette === 'biere' ? 'gacher_torchis' : f?.recette === 'cuir' && f.etape === 'cuire' ? 'gacher_torchis' : 'petrir';
  }
  return t?.genre === 'reparer' && m.sim.taches.find((x) => `t:${x.id}` === t.cle)?.objetId?.startsWith('toit:') ? 'couvrir_toit' : undefined;
}
/** Qui remplit une cruche porte aussi son seau. */
const CRUCHE = 'd:soif/cruche/';
/** Le seau de qui arrose, sur le trajet : vide jusqu'à la rive, plein au retour. */
export const seauDe = (p: Personne): Objet | undefined => (sacPorte(p) !== undefined ? 'baluchon' : p.activite.genre === 'travailler' && p.activite.cle?.startsWith(CRUCHE) ? ((p.activite.reste ?? 0) > 1e-6 ? 'seau' : 'seau_vide') : p.activite.genre !== 'travailler' || (p.activite.cle?.[0] !== 'w' && p.activite.cle?.[0] !== 'r') ? undefined : p.activite.cle[0] === 'r' || (p.activite.reste ?? 0) > 1e-6 ? 'seau' : 'seau_vide');
/** Il boit : tourné vers l'eau, à genoux à la rive, debout au puits. Null : il ne boit pas, ou n'a pas à se tourner. */
function boitA(etat: EtatJeu, p: Personne, pose: PoseDessin, ou: Vec): { pose: PoseDessin; angle?: number } | null {
  const { genre, etape, de, lieu } = p.activite;
  if (genre !== 'boire' || etape !== 'faire' || !lieu || (pose !== 'boire_rive' && pose !== 'boire')) return null;
  const vers = (q: Vec): { angle?: number } => (Math.hypot(q.x - ou.x, q.y - ou.y) > 0.05 ? { angle: Math.atan2(q.y - ou.y, q.x - ou.x) } : {});
  if (de !== 'eau' || etat.exterieurs.some((e) => EAU.puits.includes(e.type) && Math.hypot(e.x - lieu.x, e.y - lieu.y) < 0.1)) return { pose: 'boire', ...vers(lieu) };
  const eau = eauLaPlusProche(etat, ou, 4);
  return { pose, ...(eau && vers(eau)) };
}
/** Ce que tient encore son outre, par quarts ; absent : il n'en a pas. */
const outreDe = (m: Monde, p: Personne): number | undefined => { const q = m.sim.soif?.outres[p.id]; return q === undefined ? undefined : Math.min(1, Math.ceil(q - 1e-6) / GORGEES.outre); };
/** Options toutes prêtes pour `dessinerPersonne(ctx, personne, options)`. */
export function optionsDe(etat: EtatJeu, m: Monde, p: Personne, pose: PoseDessin, ou: Vec, angle: number, avance: number, passage?: Franchit | null, objet?: Objet, gravi?: number): OptionsPersonne {
  const boit = boitA(etat, p, pose, ou);
  if (boit) [pose, angle] = [boit.pose, boit.angle ?? angle];
  const outre = outreDe(m, p);
  const fiche = POSES[pose];
  // En marche, la phase suit les mètres parcourus : les pieds ne glissent pas. Sinon, elle suit les secondes de jeu à ×1.
  const secondes = (((etat.horloge.jour ?? 0) % 7) * 24 + etat.horloge.heure) * (DUREE_JOUR_S / 24) + (graineTexte(p.id) % 97) / 10;
  const phase = pose === 'enjamber' && passage?.pose === 'enjamber' ? phaseEnjamber(passage.depasse, creerApparence(apparence(p)).taille) : fiche.avance && avance >= 0 ? (((p.metres ?? 0) + avance) / (fiche.avance * ECHELLE)) % 1 : (secondes / fiche.duree) % 1;
  // À l'échelle, un cycle fait deux barreaux ; à rebours, il descend.
  if (gravi !== undefined) return { ...optionsDe(etat, m, p, pose, ou, angle, avance, passage), phase: (gravi * ECHELLE_CHANTIER.haut / 0.6) % 1, ...(objet && pose !== 'grimper_echelle' && { objetPorte: objet }) };
  if (objet) return { ...optionsDe(etat, m, p, pose === 'marcher' ? 'porter' : pose, ou, angle, avance, passage), objetPorte: objet };
  return { x: ou.x, y: ou.y, angle, pose, phase, ...((pose === 'porter' || (CHARGEE.has(pose) && entrees(p.porte).length > 0)) && { objetPorte: objetPorte(p.porte) }), ...(outre !== undefined && { outre }), ...(froideur(m) > 0.3 && { hiver: true }), nuit: etat.horloge.heure < 6 || etat.horloge.heure >= 20 ? 1 : 0, ...lumiereTenue(etat, p) };
}
/** Sous terre, la lumière qu'il tient, toujours allumée. */
const lumiereTenue = (etat: EtatJeu, p: Personne): Pick<OptionsPersonne, 'lumiere' | 'nuit'> => { const l = lumierePortee(etat, p); return l ? { lumiere: l.sorte, nuit: 1 } : {}; };
/** Ce que l'on franchit chargé comme les mains vides : la charge se voit s'il y en a une. */
const CHARGEE: ReadonlySet<PoseDessin> = new Set(['marcher_gue', 'marcher_glace', 'enjamber']);
/** Le messager tend la lettre, le joueur la prend : un seul geste, joué une fois. */
export function remettreLettre(etat: EtatJeu, m: Monde, p: Personne, messager: Personne, ou: Vec, angle: number): OptionsPersonne {
  const minute = etat.horloge.heure * 60;
  const faites = m.sim.pas - messager.visite!.depuis + Math.max(0, minute - Math.floor(minute + 1e-6));
  return { ...optionsDe(etat, m, p, p === messager ? 'donner' : 'recevoir', ou, angle, -1), phase: Math.max(0, Math.min(1, faites / MESSAGER.remise)), objetPorte: 'lettre' };
}
/** `GRANDEUR` du dessin des personnages : elles sont peintes un quart plus grandes que nature, leurs pas aussi. */
const ECHELLE = 1.25;

/** Regard et corps : vers un point un peu plus loin sur le chemin. Le demi-tour se prend donc en douceur, avant l'angle. */
export function regard(ou: Vec, reste: readonly Vec[], devant = 0.9): number | null {
  let p = ou;
  let d = devant;
  for (const q of reste) {
    const l = Math.hypot(q.x - p.x, q.y - p.y);
    if (l >= d) {
      p = { x: p.x + ((q.x - p.x) * d) / l, y: p.y + ((q.y - p.y) * d) / l };
      d = 0;
      break;
    }
    [d, p] = [d - l, q];
  }
  return Math.hypot(p.x - ou.x, p.y - ou.y) < 1e-3 ? null : Math.atan2(p.y - ou.y, p.x - ou.x);
}
/** On se croise en tenant sa droite. Rien qu'à l'affichage : l'écart naît et disparaît en douceur, et s'efface près d'un mur ou d'une porte. */
export function croiser(g: Grille, gens: readonly { ou: Vec; angle: number | null }[], i: number): Vec {
  const { ou, angle } = gens[i]!;
  if (angle === null) return ou;
  let force = 0;
  for (let k = 0; k < gens.length; k++) {
    const q = gens[k]!.ou;
    // La plupart sont loin : inutile de mesurer.
    if (k === i || Math.abs(q.x - ou.x) >= FOULE.distance || Math.abs(q.y - ou.y) >= FOULE.distance) continue;
    const d = Math.hypot(q.x - ou.x, q.y - ou.y);
    if (d < FOULE.distance) force = Math.max(force, 1 - d / FOULE.distance);
  }
  if (!force) return ou;
  const e = FOULE.ecart * Math.min(1, force * 1.6) * Math.max(0, Math.min(1, (ecartAuMur(g, ou) - 0.35) / 0.4));
  const p = { x: ou.x - Math.sin(angle) * e, y: ou.y + Math.cos(angle) * e };
  return coutEn(g, p) ? p : ou;
}
