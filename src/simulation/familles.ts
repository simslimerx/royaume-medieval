import { RAISONS_TERRAIN, metresDuSousSol, sousSolDessous } from '../modele/sous-sol-terrain';
import { JOURS_ANNEE } from '../carte/contrat';
import { guesOuverts } from '../carte/gues';
import { type IdMetier, METIERS } from '../donnees/metiers';
import type { EtatJeu } from '../jeu/contrat';
import { type Case, carteDe, contoursMonde, coutMarche, estAMoi, estBuisson, estHalle, pieceSous, poseMonde, prixCase } from '../modele';
import { boiteMaison } from '../modele/etat';
import { contient, distancePolygone, projeter } from '../modele/geometrie';
import { boiteTrace, maisonsAutour, objetsAutour, tracesAutour } from '../modele/index-spatial';
import { contientCase, nombreCases } from '../modele/masque';
import { constructible, gene, rayonSauvage, sauvagesPres } from '../modele/monde';
import { rayonGenant, segmentsTrace } from '../modele/regles';
import type { PlanMaison } from '../modele/plan';
import { creerAlea, hacher } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import type { Alerte } from './alertes';
import { valeurDeLaMaison } from './avoir';
import { estCouverte, estFait } from './bati';
import { chercherChemin } from './chemin';
import { ID_JOUEUR } from './donnees/depart';
import { EAU } from './donnees/eau';
import {
  AGES, ANNONCE, BOURSE, CARACTERES, CHANTIER_FAMILLE, COULEURS, type Caractere, type Couleur, FAMILLES_PAR_NIVEAU, FONDER, FORTUNES, GAIN, GOUTS, type Gout, LOYER, METIERS_FAMILLES, NOMS_FAMILLES, PARCELLE, PRENOMS, SURFACE_PREMIERE, VENUE,
} from './donnees/familles';
import { detacher } from './attelage';
import { babillards, estFemme, sEnAller } from './embauche';
import type { Personne } from './contrat';
import { MEUBLES } from '../donnees/meubles';
import { ETAPES_CHANTIER } from './donnees/chantiers';
import { type EtatFamilles, type EtapeFamille, type FaconFamille, type Famille, type Membre, SANS_FAMILLE, type TerreFamille } from './familles-etat';
import { type Cote, type Parcelle, chezEux, devant } from './familles-plans';
import { jardinFait, maisonsDesFamilles, occupants } from './familles-union';
import { attraitsDe } from './estime';
import { AIDE, CREDIT, PORTEE_COMMUN } from './donnees/village';
import { JOURS_VERSEMENT } from './donnees/impots';
import { direDernier, enGrace, lieuxCommunsDe, tauxPour, tauxVoulus } from './familles-compte';
import { enPanne } from './communs';
import { type VueCompte, type VueLaissee, aReprendre, alertesVillage, lireCompte, lireLaissees, reprendre, tenirVillage } from './village';
import { type OffreDeZone, type VueLoyer, type VueRachat, empieteSurUneZone, lireOffre, lireRachat, uneZonePour, vueLoyer } from './louer-vendre';
import { ouFaireLesCourses } from './familles-marche';
import { PAR_MINUTE, ageDe, etapeDeLeurMaison, gensDesFamilles, longueurDe, surLeTrajet } from './familles-vie';
import { aUnePorte, batiDe, coutCase, pointCase } from './grille';
import { lire } from './lecture';
import { MINUTES_JOUR, type Monde, grille, mettre, parEtat, retirer } from './monde';
import { LETTRES } from './donnees/noms-lieux';
import { cleMaison, nomDonne, pancarteDuLieu, recopier } from './noms-lieux';
import { type ResultatTache, commander } from './taches';
import { type Regard, deplaire, direAttente, habitDemande, refusDeTenue, regardDeFamille } from './tenue';
import { eauLaPlusProche, estCreusee } from './terre';
import { trouverEntree } from './visites';
import { lesZones } from './terres';
import { toutEmporter } from './habits';
import { inscrireAuLivre } from './lignee';
import { compterDot, quitterLaMaison } from './succession';

/**
 * Les familles (chapitre 5, partie A). Une famille se présente ; on refuse, on la laisse attendre, ou on l'installe : sur une terre louée
 * ou vendue, où elle bâtit elle-même, ou dans une maison à soi. Personne ne lui donne d'ordre. Rien de ce qui est ici ne touche aux autres gens, aux
 * réserves ni aux tirages du pays : tout ce qu'elle est vient du numéro du pays et de son rang d'arrivée.
 */

// ───────────── Allumer ─────────────

/** RÉGLAGE. L'état lui-même si c'est déjà fait. Va aux pays déjà créés : rien n'y change tant que personne ne se présente. */
export const activerFamilles = (recu: EtatJeu): ResultatTache =>
  recu.simulation?.familles ? { ok: true, etat: recu } : commander(recu, (m) => {
    if (m.sim.seulement) return { raison: 'Les familles ne viennent pas encore ici.' };
    m.sim.familles = SANS_FAMILLE;
    return undefined;
  });

const etat = (m: Monde): EtatFamilles => m.sim.familles!;
export const ecrire = (m: Monde, e: Partial<EtatFamilles>): void => void (m.sim.familles = { ...etat(m), ...e });
export const changer = (m: Monde, f: Famille): void => ecrire(m, { familles: etat(m).familles.map((x) => (x.id === f.id ? f : x)) });
const enChemin = (f: Famille): boolean => f.etape === 'arrive' || f.etape === 'attend' || f.etape === 'repart';
/** Combien de familles ce niveau permet. */
export const famillesPermises = (niveau: number): number => FAMILLES_PAR_NIVEAU.reduce((n, [a, combien]) => (niveau >= a ? combien : n), 0);
const niveauDe = (m: Pick<Monde, 'sim'>): number => m.sim.richesse?.niveau ?? 0;
const e = (n: number): string => (n > 1 ? 's' : '');

// ───────────── Qui sont-ils ─────────────

/** Une famille, tirée du numéro du pays et de son rang d'arrivée : relue ou rejouée, c'est toujours la même. */
function tirer(graine: number, numero: number, pas: number, dejaPris: ReadonlySet<string>, appel?: IdMetier, installees = 0): Omit<Famille, 'etape' | 'depuis' | 'sortie' | 'trajet'> {
  const a = creerAlea(Math.floor(hacher(graine, numero, 5005) * 2 ** 31) + numero);
  const id = `famille-${numero}`;
  const debut = Math.floor(a.suivant() * NOMS_FAMILLES.length);
  const noms = NOMS_FAMILLES.map((_, i) => NOMS_FAMILLES[(debut + i) % NOMS_FAMILLES.length]!);
  const nom = noms.find((n) => !dejaPris.has(n)) ?? noms[0]!;
  const choix = METIERS_FAMILLES.filter((x) => numero > 1 || x.surface <= SURFACE_PREMIERE);
  let t = a.suivant() * choix.reduce((s, x) => s + x.poids, 0);
  const { metier, surface } = METIERS_FAMILLES.find((x) => (appel ? x.metier === appel : x.rare && installees >= x.rare.familles && hacher(graine, numero, 5021) < x.rare.part)) ?? choix.find((x) => (t -= x.poids) < 0) ?? choix[0]!;
  const prenoms = new Set<string>();
  const prenom = (sexe: 'homme' | 'femme'): string => { const l = PRENOMS[sexe].filter((x) => !prenoms.has(x)); const p = a.choix(l); prenoms.add(p); return p; };
  const ne = (age: number): number => pas - Math.floor((age + a.suivant() * 0.9) * JOURS_ANNEE * MINUTES_JOUR);
  // Deux parents le plus souvent ; un seul une fois sur six. Deux à six en tout.
  const seul = a.suivant() < 1 / 6;
  const sexe = seul && a.suivant() < 0.5 ? 'femme' : 'homme';
  const agePere = a.entier(AGES.parent[0], AGES.parent[1]);
  const parents: Membre[] = [{ id: `${id}/1`, nom: prenom(sexe), sexe, ne: ne(agePere), metier }];
  const ageMere = Math.max(AGES.parent[0] - 2, agePere - a.entier(0, 4));
  if (!seul) parents.push({ id: `${id}/2`, nom: prenom('femme'), sexe: 'femme', ne: ne(ageMere), metier: a.suivant() < 0.5 ? metier : 'paysan' });
  // Personne n'a d'enfant avant dix-huit ans.
  const vieux = Math.min(AGES.enfant[1], Math.min(agePere, seul ? agePere : ageMere) - 18);
  const nombre = vieux < AGES.enfant[0] ? 0 : Math.min(a.choix([0, 1, 1, 2, 2, 2, 3, 3, 4]), vieux - AGES.enfant[0] + 1);
  const ages = Array.from({ length: Math.max(nombre, seul ? 1 : 0) }, () => a.entier(AGES.enfant[0], Math.max(AGES.enfant[0], vieux))).sort((x, y) => y - x);
  const enfants = ages.map((age, i): Membre => { const s = a.suivant() < 0.5 ? 'homme' : 'femme'; return { id: `${id}/${parents.length + 1 + i}`, nom: prenom(s), sexe: s, ne: ne(age), parents: parents.map((p) => p.id) }; });
  return {
    id, numero, nom, metier, surface, caractere: a.choix(Object.keys(CARACTERES) as Caractere[]), gouts: { couleur: a.choix(Object.keys(COULEURS) as Couleur[]), aime: a.choix(Object.keys(GOUTS) as Gout[]) },
    bourse: appel ? a.entier(ANNONCE.bourse[0], ANNONCE.bourse[1]) : a.entier(BOURSE[0], BOURSE[1]), membres: [...parents, ...enfants],
  };
}
/** Ce qu'elle produit en une année ordinaire, en pièces. */
export const produitDe = (f: Pick<Famille, 'metier' | 'membres' | 'caractere' | 'compte'>): number => {
  const { produit } = METIERS_FAMILLES.find((x) => x.metier === f.metier) ?? { produit: METIERS[f.metier].salaire * GAIN.jours * 2 };
  const adultes = f.membres.filter((m) => m.metier).length;
  const enfants = f.membres.length - adultes;
  // La table compte deux parents et deux enfants. Seul, il manque un gagne-pain.
  // Un artisan sans clients cultive et se loue à la journée : il gagne alors comme un paysan.
  const [champ, part] = [Math.min(produit, METIERS_FAMILLES[0]!.produit), f.compte?.clients ?? 1];
  return Math.round((champ + (produit - champ) * part - (adultes < 2 ? GAIN.jours * GAIN.autres : 0) + Math.max(0, adultes - 2) * GAIN.adulte + (enfants - 2) * (GAIN.enfant / 2)) * (f.caractere === 'travailleur' ? 1.1 : 1));
};
/** Le loyer d'une année à ce taux. Il n'est levé qu'à partir du rang de paysan libre. */
export const loyerParAn = (f: Pick<Famille, 'metier' | 'membres' | 'caractere' | 'compte'>, taux: number = LOYER.taux): number => Math.round(produitDe(f) * taux);

// ───────────── Où peut-on les mettre ─────────────

const REFUS = {
  a_toi: 'Cette terre n’est pas à toi.', eau: 'Il y a de l’eau ici : ils ne peuvent pas y bâtir.', roche: 'On ne bâtit pas sur la roche.', arbre: 'Un arbre est ici : coupe-le d’abord, ou trace à côté.', rocher: 'Un rocher est ici : enlève-le d’abord, ou trace à côté.',
  buisson: 'Un buisson est ici : débroussaille d’abord, ou trace à côté.', maison: 'C’est trop près d’une maison ou d’un mur.', objet: 'Quelque chose est posé ici : enlève-le d’abord, ou trace à côté.', cloture: 'Une clôture passe ici.', champ: 'Un champ est ici.',
  chemin: 'Un chemin passe ici : laisse-le libre.', fosse: 'Un canal ou un fossé passe ici.', lieu: 'Cet endroit ne se bâtit pas.', famille: 'Une autre famille est déjà ici.', tas: 'Des affaires traînent ici : fais-les ranger d’abord.',
} as const;
/** Range des choses rondes par carrés de 8 m : on ne regarde que celles d'à côté, même sur un grand domaine. */
function semer<T>(l: readonly T[], rond: (x: T) => { x: number; y: number; r: number }): (p: Vec) => readonly T[] {
  const par = new Map<string, T[]>();
  for (const x of l) {
    const { x: cx, y: cy, r } = rond(x);
    for (let j = Math.floor((cy - r) / 8); j <= Math.floor((cy + r) / 8); j++) for (let i = Math.floor((cx - r) / 8); i <= Math.floor((cx + r) / 8); i++) { const k = `${i},${j}`; par.set(k, [...(par.get(k) ?? []), x]); }
  }
  const aucun: readonly T[] = [];
  return (p) => par.get(`${Math.floor(p.x / 8)},${Math.floor(p.y / 8)}`) ?? aucun;
}
/** Pourquoi cette case ne va pas ; null : elle est libre. À préparer une fois pour tout un rectangle. */
export function examiner(m: EtatJeu, zone: { x0: number; y0: number; x1: number; y1: number }): (c: Case) => string | null {
  const carte = carteDe(m)!;
  const murs = [...maisonsAutour(m, zone, 2), ...maisonsAutour({ ...m, maisons: m.enceintes ?? [] }, zone, 2)].map((h) => ({ boite: boiteMaison(h), contours: contoursMonde(h) }));
  const sauvages = sauvagesPres(m, zone).filter(gene);
  const objets = objetsAutour(m, zone);
  const traces = tracesAutour(m, zone).filter((t) => { const b = boiteTrace(t); return b.x1 > zone.x0 - 1 && b.x0 < zone.x1 + 1 && b.y1 > zone.y0 - 1 && b.y0 < zone.y1 + 1; }).flatMap((t) => segmentsTrace(t));
  const lieux = carte.lieux.filter((l) => l.x + l.rayon > zone.x0 && l.x - l.rayon < zone.x1 && l.y + l.rayon > zone.y0 && l.y - l.rayon < zone.y1);
  const pris = new Set([...(m.simulation?.parcelles ?? []).flatMap((p) => p.cases), ...(m.simulation?.elevage?.pres ?? []).flatMap((p) => p.cases)].map((c) => c.y * carte.cote + c.x));
  const autres = occupants(m).flatMap((f) => f.terre?.parcelle ?? []);
  const tas = (m.simulation?.stocks ?? []).filter((s) => s.genre === 'sol' && s.etage === undefined);
  const enclos = m.simulation?.elevage?.enclos ?? [];
  const cotesSauvages = sauvages.map((s) => ({ x: s.x, y: s.y, r: rayonSauvage(s) + 0.5, dit: s.type.startsWith('rocher') ? REFUS.rocher : estBuisson(s) ? REFUS.buisson : REFUS.arbre }));
  const [arbres, choses, batis] = [semer(cotesSauvages, (x) => x), semer(objets, (x) => ({ x: x.x, y: x.y, r: rayonGenant(x) + 0.5 })), semer(murs, ({ boite: b }) => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, r: Math.max(b.x1 - b.x0, b.y1 - b.y0) / 2 + 2 }))];
  return (c) => {
    const p = { x: c.x + 0.5, y: c.y + 0.5 };
    if (c.x < 0 || c.y < 0 || c.x >= carte.cote || c.y >= carte.cote) return REFUS.a_toi;
    if (!constructible(carte, c.x, c.y)) return carte.eaux[c.y * carte.cote + c.x] ? REFUS.eau : REFUS.roche;
    if (!estAMoi(m, c.x, c.y)) return REFUS.a_toi;
    if (autres.some((a) => c.x >= a.x - 1 && c.x < a.x + a.l + 1 && c.y >= a.y - 1 && c.y < a.y + a.h + 1)) return REFUS.famille;
    if (estCreusee(m, c)) return REFUS.fosse;
    if (sousSolDessous(m, c.x, c.y)) return RAISONS_TERRAIN.donner;
    const s = arbres(p).find((x) => Math.hypot(x.x - p.x, x.y - p.y) < x.r);
    if (s) return s.dit;
    if (batis(p).some(({ boite: b, contours }) => p.x > b.x0 - 2 && p.x < b.x1 + 2 && p.y > b.y0 - 2 && p.y < b.y1 + 2 && (contours.length ? contours.some((k) => contient(k, p) || distancePolygone(k, p) < PARCELLE.mur + 0.5) : true))) return REFUS.maison;
    if (pris.has(c.y * carte.cote + c.x)) return REFUS.champ;
    if (coutMarche(m, p) !== null) return REFUS.chemin;
    if (choses(p).some((x) => Math.hypot(x.x - p.x, x.y - p.y) < rayonGenant(x) + 0.5)) return REFUS.objet;
    if (traces.some(([a, b]) => projeter(p, a, b).d < 0.7)) return REFUS.cloture;
    if (tas.some((x) => Math.hypot(x.x - p.x, x.y - p.y) < 1)) return REFUS.tas;
    if (enclos.some((x) => Math.hypot(x.x - p.x, x.y - p.y) < 1.5)) return REFUS.objet;
    return lieux.some((l) => Math.hypot(l.x - p.x, l.y - p.y) < l.rayon + 0.5) ? REFUS.lieu : null;
  };
}
/** L'eau la plus proche d'un point : un puits bâti, ou une rive. Null au-delà de ce rayon. */
export function eauDe(m: EtatJeu, p: Vec, rayon: number): { x: number; y: number; distance: number; puits: boolean } | null {
  const puits = m.exterieurs.filter((x) => EAU.puits.includes(x.type) && estFait(m, x.id)).map((x) => ({ x: x.x, y: x.y, distance: Math.hypot(x.x - p.x, x.y - p.y), puits: true })).sort((a, b) => a.distance - b.distance)[0];
  const rive = eauLaPlusProche(m, { x: Math.floor(p.x) + 0.5, y: Math.floor(p.y) + 0.5 }, rayon);
  const r = puits && (!rive || puits.distance <= rive.distance) ? puits : rive ? { x: rive.x, y: rive.y, distance: rive.distance, puits: false } : (puits ?? null);
  return r && r.distance <= rayon ? r : null;
}
/** Les maisons à soi où une famille pourrait entrer : couvertes, avec une porte, et où personne à toi ne dort. */
export function maisonsVides(m: EtatJeu): { maisonId: string; lits: number }[] {
  const sim = m.simulation;
  if (!sim) return [];
  return m.maisons.flatMap((h) => {
    if (!estCouverte(m, h) || !aUnePorte(h) || h.pieces.every((p) => estHalle(h, p.id)) || sim.chantiers.some((c) => c.id === h.id)) return [];
    if (raisonOccupee(m, h) !== null) return [];
    return [{ maisonId: h.id, lits: m.meubles.filter((x) => x.maisonId === h.id && MEUBLES[x.type]?.categorie === 'lit' && estFait(m, x.id)).length }];
  });
}
/** Pourquoi cette maison n'est pas à prendre ; null : elle est vide. */
function raisonOccupee(m: EtatJeu, h: PlanMaison): string | null {
  const sim = m.simulation!;
  const autre = occupants(m).find((f) => f.terre?.maisonId === h.id);
  if (autre) return autre.membres.length ? `Les ${autre.nom} y vivent déjà.` : `Cette maison est encore aux ${autre.nom} : rachète-la d’abord.`;
  const lits = new Set(m.meubles.filter((x) => x.maisonId === h.id).map((x) => x.id));
  const dormeur = sim.personnes.find((p) => p.lit !== undefined && lits.has(p.lit));
  if (dormeur) return dormeur.id === ID_JOUEUR ? 'C’est là que tu dors : garde-la pour toi.' : `${dormeur.nom} y dort déjà.`;
  // Un lit donné, même vide ou en chantier, est à quelqu'un : le jeu ne le lui prend pas.
  const attendu = sim.personnes.find((p) => p.litReserve !== undefined && lits.has(p.litReserve));
  if (attendu) return `Un lit y est à ${attendu.id === ID_JOUEUR ? 'toi' : attendu.nom} : laisse-le d’abord « Au premier venu ».`;
  // Tes gens et toi, avez-vous encore où dormir ailleurs ? Une seule maison : c'est la tienne.
  return m.maisons.filter((x) => estCouverte(m, x) && aUnePorte(x) && !occupants(m).some((f) => f.terre?.maisonId === x.id)).length < 2 && !sim.montagne?.creusees.length ? 'C’est ta seule maison : garde-la pour toi.' : null;
}

/** Y a-t-il, sur la terre du joueur, un rectangle libre assez grand ? On compte les cases libres une fois, puis chaque rectangle en quatre additions. */
function placeLibre(m: EtatJeu, surface: number): boolean {
  const lignes = m.carte!.possede.lignes;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  lignes.forEach((l, y) => { if (l.length) [x0, y0, x1, y1] = [Math.min(x0, l[0]!), Math.min(y0, y), Math.max(x1, l[l.length - 1]!), Math.max(y1, y + 1)]; });
  if (x1 <= x0) return false;
  const [l, h] = [x1 - x0, y1 - y0];
  const faute = examiner(m, { x0, y0, x1, y1 });
  const s = new Uint32Array((l + 1) * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) s[(y + 1) * (l + 1) + x + 1] = s[y * (l + 1) + x + 1]! + s[(y + 1) * (l + 1) + x]! - s[y * (l + 1) + x]! + (estAMoi(m, x0 + x, y0 + y) && faute({ x: x0 + x, y: y0 + y }) === null ? 1 : 0);
  const voulue = Math.ceil(surface * PARCELLE.assez);
  for (let a = PARCELLE.cote; a <= Math.ceil(voulue / PARCELLE.cote); a++) {
    const b = Math.max(PARCELLE.cote, Math.ceil(voulue / a));
    for (let y = 0; y + b <= h; y++) for (let x = 0; x + a <= l; x++) if (s[(y + b) * (l + 1) + x + a]! - s[y * (l + 1) + x + a]! - s[(y + b) * (l + 1) + x]! + s[y * (l + 1) + x]! === a * b) return true;
  }
  return false;
}

/** Des rectangles de terre nue du joueur, du plus grand au plus petit, qui ne se touchent pas : de quoi les mettre en gage. `pris` : ceux qui le sont déjà. */
export function terresLibres(m: EtatJeu, cotes: readonly number[], nombre: number, pris: readonly Parcelle[] = []): Parcelle[] {
  const lignes = m.carte?.possede.lignes ?? [];
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  lignes.forEach((l, y) => { if (l.length) [x0, y0, x1, y1] = [Math.min(x0, l[0]!), Math.min(y0, y), Math.max(x1, l[l.length - 1]!), Math.max(y1, y + 1)]; });
  if (x1 <= x0) return [];
  const [l, h] = [x1 - x0, y1 - y0];
  const faute = examiner(m, { x0, y0, x1, y1 });
  const s = new Uint32Array((l + 1) * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) s[(y + 1) * (l + 1) + x + 1] = s[y * (l + 1) + x + 1]! + s[(y + 1) * (l + 1) + x]! - s[y * (l + 1) + x]! + (estAMoi(m, x0 + x, y0 + y) && faute({ x: x0 + x, y: y0 + y }) === null ? 1 : 0);
  const res: Parcelle[] = [];
  const loin = (a: Parcelle): boolean => ![...pris, ...res].some((b) => a.x < b.x + b.l && a.x + a.l > b.x && a.y < b.y + b.h && a.y + a.h > b.y);
  // Depuis les bords du domaine : rendre un morceau du milieu y ferait un trou.
  for (const a of cotes) for (const y of parLesBords(h - a)) for (const x of parLesBords(l - a)) {
    if (res.length >= nombre) return res;
    if (s[(y + a) * (l + 1) + x + a]! - s[y * (l + 1) + x + a]! - s[(y + a) * (l + 1) + x]! + s[y * (l + 1) + x]! !== a * a) continue;
    const r = { x: x0 + x, y: y0 + y, l: a, h: a };
    if (loin(r)) res.push(r);
  }
  return res;
}
const parLesBords = (n: number): number[] => Array.from({ length: Math.max(0, n + 1) }, (_, i) => (i % 2 ? n - (i - 1) / 2 : i / 2));

// ───────────── Venir, attendre, repartir ─────────────

/** Ce qui manque pour qu'une famille se présente, en une phrase ; null : tout y est. */
function empechement(m: Monde): string | null {
  const l = etat(m).familles;
  const permis = famillesPermises(niveauDe(m));
  if (!permis) return `Une première famille viendra quand tu seras au niveau ${FAMILLES_PAR_NIVEAU[0]![0]}.`;
  if (l.some(enChemin)) return null;
  if (l.length >= permis) { const suivant = FAMILLES_PAR_NIVEAU.find(([, n]) => n > permis); return suivant ? `D’autres familles viendront au niveau ${suivant[0]}.` : 'Ton domaine est plein.'; }
  if (m.climat.saison === 'hiver') return 'L’hiver, personne ne prend la route : une famille viendra au printemps.';
  return null;
}
/** Il faut de l'eau à portée, et de quoi les mettre. Cherché le matin seulement, quand quelqu'un est prêt à venir. */
function accueilPossible(m: Monde, f: Famille): 'eau' | 'place' | null {
  const joueur = m.sim.personnes.find((p) => p.id === ID_JOUEUR);
  if (!joueur) return 'place';
  const chez = m.etat.maisons.find((h) => estCouverte(m.etat, h)) ?? joueur;
  if (!eauDe(m.etat, chez, VENUE.eau)) return 'eau';
  return aReprendre(m) || maisonsVides(m.etat).length || uneZonePour(m, f) || placeLibre(m.etat, f.surface) ? null : 'place';
}
const partir = (f: Famille, points: readonly Vec[], etape: EtapeFamille, pas: number): Famille => ({ ...f, etape, depuis: pas, trajet: { points, depuis: pas, fin: pas + Math.ceil(longueurDe(points) / PAR_MINUTE) } });
/** Un chemin à pied entre deux points, tel que n'importe qui le prendrait. Les portes barrées arrêtent. */
export function marcher(m: Monde, de: Vec, vers: Vec & { portee: number }): Vec[] | null {
  const r = chercherChemin(grille(m), de, vers, () => true, m.climat.neige, { gues: guesOuverts(m.climat), loin: true });
  return r.points ? [de, ...r.points] : null;
}
/** Jusqu'où il vient : un endroit dégagé près de toi, où sa charrette et les siens tiennent derrière lui, à l'écart des murs. À défaut, au plus près. */
function approcher(m: Monde, entree: Vec, but: Vec): Vec[] | null {
  const g = grille(m);
  const libre = (p: Vec, r: number): boolean => {
    const b = { x0: p.x - r, y0: p.y - r, x1: p.x + r, y1: p.y + r };
    if (maisonsAutour(m.etat, b, 1).some((h) => { const q = boiteMaison(h); return q.x1 > b.x0 && q.x0 < b.x1 && q.y1 > b.y0 && q.y0 < b.y1; })) return false;
    for (let y = Math.floor(b.y0); y <= Math.floor(b.y1); y++) for (let x = Math.floor(b.x0); x <= Math.floor(b.x1); x++) if (x < 0 || y < 0 || x >= g.cote || y >= g.cote || coutCase(g, x, y) <= 0) return false;
    return true;
  };
  let essais = 0;
  for (const r of [5, 7, 9, 12, 15]) {
    // Du côté d'où il vient d'abord.
    const a0 = Math.atan2(entree.y - but.y, entree.x - but.x);
    for (let k = 0; k < 12 && essais < 14; k++) {
      const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 6);
      const q = { x: but.x + Math.cos(a) * r, y: but.y + Math.sin(a) * r };
      if (!libre(q, 2)) continue;
      essais++;
      const c = marcher(m, entree, { ...q, portee: 0.8 });
      if (!c) continue;
      // Les sept derniers mètres : la charrette, puis la file.
      const tout = longueurDe(c);
      if (tout > 9 && [2, 3.5, 5, 7].every((d) => libre(surLeTrajet(c, tout - d), 1.8))) return c;
    }
  }
  return marcher(m, entree, { x: but.x, y: but.y, portee: VENUE.portee });
}
function seMettreEnRoute(m: Monde): void {
  const s = etat(m);
  const numero = s.venues + 1;
  const noms = new Set(s.familles.map((f) => f.nom));
  const f0 = tirer(m.etat.carte!.graine, numero, m.sim.pas, noms, s.appel?.metier, s.familles.filter((f) => f.etape === 'installee').length);
  if (accueilPossible(m, f0 as Famille)) return;
  const joueur = m.sim.personnes.find((p) => p.id === ID_JOUEUR)!;
  // Il vient chez toi : là où tu es, si tu es près de ta maison ; sinon devant ta porte.
  const chez = m.etat.maisons.find((h) => estCouverte(m.etat, h));
  const loin = joueur.etage !== undefined || (chez && Math.hypot(chez.x - joueur.x, chez.y - joueur.y) > 60);
  const but = loin && chez ? batiDe(chez).portes[0]?.centre ?? chez : joueur;
  const entree = trouverEntree(m, but);
  const points = entree && approcher(m, entree, but);
  // Aucun chemin jusqu'à toi : on réessaie demain, sans compter cette venue.
  if (!entree || !points || longueurDe(points) < 1) return;
  const { prochaine: _prochaine, appel: _appel, ...reste } = s;
  // Une maison laissée depuis plus d'un an : la première famille qui passe s'y installe d'elle-même (« premier arrivé, premier servi »).
  const libre = aReprendre(m);
  const chezElle = libre && reprendre(m, { ...f0, sortie: entree, etape: 'arrive', depuis: m.sim.pas }, libre, entree);
  if (chezElle) {
    const { prochaine: _p, appel: _a, ...suite } = etat(m);
    m.sim.familles = { ...suite, venues: numero, familles: [...s.familles, partir(chezElle, chezElle.trajet!.points, 'emmenage', m.sim.pas)] };
    return;
  }
  m.sim.familles = { ...reste, venues: numero, familles: [...s.familles, partir({ ...f0, sortie: entree, etape: 'arrive', depuis: m.sim.pas }, points, 'arrive', m.sim.pas)] };
}
/** S'en retourner par où ils sont venus. */
export function repartir(m: Monde, f: Famille): Famille {
  const ici = f.trajet?.points.at(-1) ?? f.sortie;
  const retour = marcher(m, ici, { ...f.sortie, portee: 1.5 }) ?? [...(f.trajet?.points ?? [f.sortie])].reverse();
  const { terre: _terre, maison: _maison, meubles: _meubles, exterieurs: _exterieurs, traces: _traces, chantier: _chantier, chemins: _chemins, compte: _compte, ...reste } = f;
  return partir(reste, retour.length > 1 ? retour : [ici, f.sortie], 'repart', m.sim.pas);
}
/** Un ouvrier du joueur demande une terre pour s'y marier et bâtir. Il continue de travailler en attendant la réponse. Faux : ce n'est pas le moment. */
export function fonderUneFamille(m: Monde, p: Personne, plus: { bourse?: number; nom?: string } = {}): boolean {
  const s = etat(m);
  if (s.familles.some(enChemin) || s.familles.length >= famillesPermises(niveauDe(m))) return false;
  const numero = s.venues + 1;
  const metier = METIERS_FAMILLES.some((x) => x.metier === p.vocation) ? p.vocation : 'paysan';
  const f = tirer(m.etat.carte!.graine, numero, m.sim.pas, new Set(s.familles.map((x) => x.nom)), metier);
  if (accueilPossible(m, f as Famille)) return false;
  const elle = estFemme(p);
  const a = f.membres[0]!;
  const l = PRENOMS[elle ? 'homme' : 'femme'];
  const membres: Membre[] = [{ ...a, ...(p.vie?.ne !== undefined && p.parente && { ne: p.vie.ne }), nom: p.nom, sexe: elle ? 'femme' : 'homme', metier }, { id: `${f.id}/2`, nom: l.filter((x) => x !== p.nom)[Math.floor(hacher(numero, 5013) * (l.length - 1))]!, sexe: elle ? 'homme' : 'femme', ne: a.ne + Math.round((hacher(numero, 5014) - 0.3) * 4 * JOURS_ANNEE * MINUTES_JOUR), metier: 'paysan' }];
  const epargne = Math.round(((m.sim.pas - (p.contrat?.depuis ?? m.sim.pas)) / (JOURS_ANNEE * MINUTES_JOUR)) * FONDER.parAn);
  const ici = { x: p.x, y: p.y };
  m.sim.familles = { ...s, venues: numero, familles: [...s.familles, { ...f, ...(plus.nom !== undefined && { nom: plus.nom }), bourse: plus.bourse ?? Math.max(FONDER.bourse[0], Math.min(FONDER.bourse[1], epargne)), membres, sortie: ici, etape: 'attend', depuis: m.sim.pas, trajet: { points: [ici, ici], depuis: m.sim.pas, fin: m.sim.pas }, fondateur: p.id }] };
  return true;
}
/** La réponse est non, ou n'est pas venue : il reste ouvrier, et redemandera dans un an. */
export const renoncer = (m: Monde, f: Famille): void => {
  // C'était un enfant du joueur : l'aide pour s'installer revient dans sa bourse.
  if (m.sim.personnes.find((p) => p.id === f.fondateur)?.parente) { m.sim.pieces += f.bourse; compterDot(m, -f.bourse); }
  ecrire(m, { familles: etat(m).familles.filter((x) => x.id !== f.id), refusFondateurs: { ...etat(m).refusFondateurs, [f.fondateur!]: m.sim.pas } });
};
/** Il quitte la solde du joueur et part de là où il est ; ce qu'il portait reste à terre. La famille prête à s'installer ; null : il n'est plus là. */
function quitterLaSolde(m: Monde, f: Famille): Famille | null {
  if (!f.fondateur) return f;
  const parti = m.sim.personnes.find((x) => x.id === f.fondateur && x.statut === 'solde');
  if (!parti) return null;
  // La bête, la charrette ou la brouette qu'il menait restent au joueur, là où il s'arrête.
  const p = detacher(m, parti);
  // Ton enfant garde ses affaires ; un ouvrier rend les tiennes (`sEnAller`).
  if (p.parente && m.sim.lignee) toutEmporter(m, p.id);
  const { venue } = sEnAller(m, p, '');
  // Un enfant du joueur s'établit : sa page reste dans le livre.
  if (p.parente && m.sim.lignee) { quitterLaMaison(m, p, 'etabli'); inscrireAuLivre(m, { quoi: 'terre', qui: [p.id], nom: p.nom }); }
  retirer(m.sim.personnes, p.id);
  if (m.sim.cuisine && m.sim.cuisine.cuisiniers[p.id] !== undefined) { const { [p.id]: _c, ...cuisiniers } = m.sim.cuisine.cuisiniers; m.sim.cuisine = { ...m.sim.cuisine, cuisiniers }; }
  const { fondateur: _f, ...reste } = f;
  // S'ils repartent un jour, ce sera par le bord du pays, comme les autres.
  return { ...reste, ...(venue && { sortie: venue.sortie }) };
}
/** Là où il se trouve en ce moment : c'est de là qu'ils partiront. */
const delaOuIlEst = (m: Monde, f: Famille): Famille => { const p = f.fondateur && m.sim.personnes.find((x) => x.id === f.fondateur); return p ? { ...f, sortie: { x: p.x, y: p.y }, trajet: { points: [{ x: p.x, y: p.y }, { x: p.x, y: p.y }], depuis: m.sim.pas, fin: m.sim.pas } } : f; };
/** Bien vu, on en reçoit plus vite ; mal vu, plus lentement. Ordinaire, exactement comme avant. */
const attrait = (s: EtatFamilles): number => (s.village ? attraitsDe(s.village.estime, s.village.reputation).familles : 1);
/** Une fois par heure (`temps.ts`). Ne lit ni ne change rien d'autre que `familles`. */
export function tenirFamilles(m: Monde): void {
  const s = etat(m);
  const { pas } = m.sim;
  // Personne n'a pu répondre à l'annonce : les frais de route sont rendus.
  if (s.appel && pas - s.appel.pas >= ANNONCE.rendu * MINUTES_JOUR) {
    m.sim.pieces += s.appel.prix;
    const { appel: _appel, ...reste } = s;
    m.sim.familles = reste;
  }
  // La prochaine demande.
  if (!etat(m).familles.some(enChemin)) {
    const libre = empechement(m) === null;
    if (libre && s.prochaine === undefined) {
      const [a, b] = VENUE.premiere;
      const jours = s.venues ? (VENUE.ecart * (0.75 + 0.5 * hacher(m.etat.carte!.graine, s.venues, 5011))) / attrait(s) : a + (b - a) * hacher(m.etat.carte!.graine, 5010);
      ecrire(m, { prochaine: pas + Math.round(jours * MINUTES_JOUR), ...(s.annonce === undefined && { annonce: pas }) });
    } else if (libre && pas >= s.prochaine! && m.heure >= VENUE.heure && m.heure < VENUE.heure + 1) seMettreEnRoute(m);
  }
  const nuit = Math.floor(m.heure) === 3;
  for (const f0 of etat(m).familles) {
    let f: Famille | null = f0;
    const arrive = !f.trajet || pas >= f.trajet.fin;
    if (f.etape === 'arrive' && arrive) f = { ...f, etape: 'attend', depuis: f.trajet!.fin };
    else if (f.fondateur && f.etape === 'attend') { if (pas - f.depuis >= VENUE.attente * MINUTES_JOUR || !m.sim.personnes.some((p) => p.id === f0.fondateur && p.statut === 'solde')) { renoncer(m, f); continue; } }
    else if (f.etape === 'attend' && pas - f.depuis >= VENUE.attente * MINUTES_JOUR) f = repartir(m, f);
    else if (f.etape === 'repart' && arrive) f = null;
    else if (f.etape === 'emmenage' && arrive) f = { ...f, etape: f.terre!.facon === 'maison' ? 'installee' : 'bati', depuis: f.trajet?.fin ?? pas };
    else if (f.etape === 'bati') {
      const c = f.chantier!;
      const h = Math.floor(m.heure) - 1;
      const auTravail = CHANTIER_FAMILLE.journee.some(([de, a]) => h >= de && h < a) && pas - f.depuis >= 60;
      const fait = Math.min(c.maison + CHANTIER_FAMILLE.jardin.length * CHANTIER_FAMILLE.parJour, c.fait + 1);
      if (auTravail && fait !== c.fait) f = { ...f, chantier: { ...c, fait } };
      if (auTravail && fait >= c.debout && c.fait < c.debout) degagerLeurMaison(m, f);
      // Tout est fini : la nuit, quand ils dorment, le chantier devient leur vie de tous les jours.
      if (nuit && f.chantier!.fait >= c.maison + CHANTIER_FAMILLE.jardin.length * CHANTIER_FAMILLE.parJour) f = { ...f, etape: 'installee', depuis: pas };
    }
    // La maison du joueur où ils logeaient n'est plus là : ils reprennent la route.
    if (f?.terre?.maisonId && !m.etat.maisons.some((x) => x.id === f!.terre!.maisonId)) f = repartir(m, f);
    // Chacune à son heure, de une à quatre heures du matin : trente-cinq familles d'un coup se sentiraient. Celle qui vient de finir sa maison, tout de suite.
    if (f && (Math.floor(m.heure) === 1 + (f.numero % 4) || (nuit && f.etape !== f0.etape)) && (f.etape === 'bati' || f.etape === 'installee')) f = { ...f, chemins: cheminsDe(m, f) };
    if (!f) ecrire(m, { familles: etat(m).familles.filter((x) => x.id !== f0.id) });
    else if (f !== f0) changer(m, f);
  }
  // La vie de celles qui sont chez elles, et des maisons laissées.
  tenirVillage(m);
}
/** Leurs murs se lèvent : qui se trouvait dedans est remis devant la porte, tas compris (`degager` et `degagerLesTas` ne voient que ce qui est pris DANS un mur). */
export function degagerLeurMaison(m: Monde, f: Famille): void {
  const h = f.maison!;
  const contours = contoursMonde(h);
  const dehors = f.chemins?.['entree']?.[0] ?? f.sortie;
  m.sim.personnes.forEach((p, i) => { if (p.etage === undefined && contours.some((k) => contient(k, p))) mettre(m.sim.personnes, i, { ...p, x: dehors.x, y: dehors.y, chemin: [] }); });
  m.sim.stocks.forEach((s, i) => { if (s.genre === 'sol' && s.etage === undefined && contours.some((k) => contient(k, s))) mettre(m.sim.stocks, i, { ...s, x: dehors.x, y: dehors.y }); });
}
/** Leurs trajets de tous les jours, depuis l'entrée. Recherchés une fois par nuit : ce que tu bâtis en travers les fait passer ailleurs dès le lendemain. */
export function cheminsDe(m: Monde, f: Famille, libre: (litId: string) => boolean = () => true): Readonly<Record<string, readonly Vec[]>> {
  const h = f.terre?.maisonId ? m.etat.maisons.find((x) => x.id === f.terre!.maisonId) : undefined;
  let entree = f.chemins?.['entree']?.[0];
  if (h) { const p = batiDe(h).portes.find((x) => pieceSous(m.etat, { x: x.centre.x + x.normale.x, y: x.centre.y + x.normale.y }) === null) ?? batiDe(h).portes[0]!; entree = { x: p.centre.x + p.normale.x * 1.1, y: p.centre.y + p.normale.y * 1.1 }; }
  if (!entree) return f.chemins ?? {};
  const de = entree;
  const r: Record<string, readonly Vec[]> = { entree: [de] };
  const chemin = (cle: string, vers: Vec & { portee: number }): void => { const c = marcher(m, de, vers); if (c && longueurDe(c) > 0.05 && longueurDe(c) < 220) r[cle] = c; };
  // Le puits et le four de tous d'abord, s'ils marchent et ne sont pas trop loin.
  const communs = m.sim.familles?.village?.zones?.length || m.sim.cuisine?.communs?.length ? lieuxCommunsDe({ ...m.etat, simulation: m.sim as never }).filter((x) => !enPanne(x.etat)).map((x) => ({ ...x, d: Math.hypot(x.x - de.x, x.y - de.y) })).filter((x) => x.d <= PORTEE_COMMUN).sort((a, b) => a.d - b.d) : [];
  const [puits, four] = (['puits', 'four'] as const).map((quoi) => communs.find((x) => x.quoi === quoi));
  if (four) chemin('four', { x: four.x, y: four.y, portee: 2 });
  const eau = puits ? { x: puits.x, y: puits.y, puits: true } : eauDe(m.etat, de, VENUE.eau);
  if (eau) chemin('eau', { x: eau.x, y: eau.y, portee: eau.puits ? 1.8 : 1.6 });
  const chezToi = m.etat.maisons.find((x) => estCouverte(m.etat, x) && x.id !== h?.id && aUnePorte(x));
  const porte = chezToi && batiDe(chezToi).portes[0];
  if (porte) chemin('chezToi', { x: porte.centre.x + porte.normale.x * 1.6, y: porte.centre.y + porte.normale.y * 1.6, portee: 1 });
  const courses = ouFaireLesCourses(m, f);
  if (courses === 'toi') { if (r['chezToi']) r['courses'] = r['chezToi']; } else if (courses) chemin('courses', { ...courses, portee: 1.4 });
  // Une promenade, chaque fois ailleurs : un point à une vingtaine de mètres, où l'on peut aller.
  const jour = Math.floor(m.jour);
  const g = grille(m);
  for (let k = 0; k < 8 && !r['balade']; k++) {
    const a = 2 * Math.PI * hacher(f.numero, jour, k, 5020);
    const q = { x: de.x + Math.cos(a) * 20, y: de.y + Math.sin(a) * 20 };
    const c = { x: Math.floor(q.x), y: Math.floor(q.y) };
    if (c.x > 0 && c.y > 0 && c.x < g.cote && c.y < g.cote && coutCase(g, c.x, c.y) > 0) chemin('balade', { ...pointCase(g, c.x, c.y), portee: 1 });
  }
  if (h) {
    // Dans une maison du joueur : ses lits, son feu, et deux coins de la cour.
    const siens = m.etat.meubles.filter((x) => x.maisonId === h.id && estFait(m.etat, x.id));
    for (const l of siens.filter((x) => MEUBLES[x.type]?.categorie === 'lit' && libre(x.id)).slice(0, f.membres.length)) chemin(`lit:${l.id}`, { ...poseMonde(m.etat, l), portee: 1.4 });
    const feu = siens.find((x) => MEUBLES[x.type]?.categorie === 'cuisson');
    if (feu) chemin('feu', { ...poseMonde(m.etat, feu), portee: 1.6 });
    const salle = contoursMonde(h)[0]!;
    chemin('sol', { x: salle.reduce((s, p) => s + p.x, 0) / salle.length, y: salle.reduce((s, p) => s + p.y, 0) / salle.length, portee: 1.2 });
    let n = 0;
    for (let k = 0; k < 12 && n < 2; k++) {
      const a = (k * Math.PI) / 3 + 0.3;
      const q = { x: de.x + Math.cos(a) * (2 + n), y: de.y + Math.sin(a) * (2 + n) };
      if (pieceSous(m.etat, q) || coutCase(g, Math.floor(q.x), Math.floor(q.y)) <= 0) continue;
      const avant = Object.keys(r).length;
      chemin(`cour-${n + 1}`, { ...q, portee: 0.8 });
      if (Object.keys(r).length > avant) n++;
    }
  }
  return r;
}

// ───────────── Décider ─────────────

export const trouver = (m: Pick<Monde, 'sim'>, id: string): Famille | undefined => m.sim.familles?.familles.find((f) => f.id === id);
const PARTIS = 'Ils ne sont plus là.';
/** Clouer une annonce pour un métier : on paie les frais de route, et quelqu'un de ce métier se présente dans quatre à huit jours. */
export const appelerFamille = (recu: EtatJeu, metier: IdMetier): ResultatTache =>
  commander(recu, (m) => {
    if (!m.sim.familles) return { raison: 'Les familles ne viennent pas encore ici.' };
    if (!METIERS_FAMILLES.some((x) => x.metier === metier)) return { raison: 'Personne n’a encore de quoi exercer ce métier ici.' };
    if (!babillards(m.etat).length) return { raison: 'Pose d’abord un babillard : c’est là que l’annonce se cloue.' };
    if (m.sim.familles.appel) return { raison: 'Une annonce est déjà clouée : attends la réponse.' };
    if (m.sim.familles.familles.some(enChemin)) return { raison: 'Une famille est déjà là : réponds-lui d’abord.' };
    const empeche = empechement(m);
    if (empeche) return { raison: empeche };
    const prix = fraisDeRoute(metier);
    if (m.sim.pieces < prix) return { raison: `Il faut ${prix} pièces pour les frais de route.` };
    m.sim.pieces -= prix;
    const [a, b] = ANNONCE.reponse;
    ecrire(m, { appel: { metier, prix, pas: m.sim.pas }, prochaine: m.sim.pas + Math.round((a + (b - a) * hacher(m.etat.carte!.graine, m.sim.familles.venues, 5012)) * MINUTES_JOUR) });
    return { avis: `L’annonce est clouée : une famille devrait répondre dans ${a} à ${b} jours. Sinon, tes pièces te seront rendues.` };
  });
/** « Refuser » : ils repartent sans rancune. */
export const refuserFamille = (recu: EtatJeu, id: string): ResultatTache =>
  commander(recu, (m) => {
    const f = trouver(m, id);
    if (!f || (f.etape !== 'attend' && f.etape !== 'arrive')) return { raison: PARTIS };
    return refuser(m, f);
  });
/** Ils s'en retournent ; un ouvrier reste à ton service. `pourquoi` : c'est eux qui n'ont pas voulu. */
export function refuser(m: Monde, f: Famille, pourquoi?: string): { avis: string } {
  if (f.fondateur) { renoncer(m, f); return { avis: pourquoi ? `${f.membres[0]!.nom} reste à ton service : ${pourquoi}.` : `${f.membres[0]!.nom} reste à ton service.` }; }
  changer(m, repartir(m, f.etape === 'arrive' ? enCours(m, f) : f));
  return { avis: pourquoi ? `Les ${f.nom} reprennent la route : ${pourquoi} pour eux.` : `Les ${f.nom} reprennent la route, sans rancune.` };
}
/** Encore en marche vers toi : on fait comme s'ils s'arrêtaient là où ils sont. */
function enCours(m: Monde, f: Famille): Famille {
  let d = (m.sim.pas - f.trajet!.depuis) * PAR_MINUTE;
  const faits: Vec[] = [];
  const l = f.trajet!.points;
  for (let i = 0; i < l.length; i++) {
    if (i) {
      const n = Math.hypot(l[i]!.x - l[i - 1]!.x, l[i]!.y - l[i - 1]!.y);
      if (n > d) { const k = n ? d / n : 0; faits.push({ x: l[i - 1]!.x + (l[i]!.x - l[i - 1]!.x) * k, y: l[i - 1]!.y + (l[i]!.y - l[i - 1]!.y) * k }); break; }
      d -= n;
    }
    faits.push(l[i]!);
  }
  return { ...f, trajet: { ...f.trajet!, points: faits.length > 1 ? faits : [faits[0]!, faits[0]!] } };
}

export interface TriParcelle {
  parcelle: Parcelle;
  surface: number;
  /** Les cases qui empêchent, avec leur raison. */
  refusees: readonly (Case & { raison: string })[];
  valide: boolean;
  /** Pourquoi elle ne va pas, en une phrase. */
  raison?: string;
  /** « près du puits », « à 72 m de l’eau ». */
  eau: string;
  presDeLEau: boolean;
  /** Ce qu'ils paieraient pour l'acheter, et s'ils ont de quoi. */
  prix: number;
  /** De quoi en payer un tiers comptant : le reste vient sur leur récolte, en deux ans. */
  peutAcheter: boolean;
  /** Le tiers à payer aujourd'hui. */
  comptant: number;
  loyer: number;
}
/** Le rectangle entre deux points touchés, en cases entières. */
export const rectangleEntre = (a: Vec, b: Vec): Parcelle => {
  const [x0, y0] = [Math.floor(Math.min(a.x, b.x)), Math.floor(Math.min(a.y, b.y))];
  return { x: x0, y: y0, l: Math.max(1, Math.ceil(Math.max(a.x, b.x)) - x0), h: Math.max(1, Math.ceil(Math.max(a.y, b.y)) - y0) };
};
/** Ce que vaudrait cette parcelle, sans rien changer : à chaque mouvement du doigt. La même règle qu'`installerFamille`. */
export function trierParcelle(recu: EtatJeu, id: string, p: Parcelle): TriParcelle | null {
  const f = recu.simulation?.familles?.familles.find((x) => x.id === id);
  if (!f || !carteDe(recu)) return null;
  const surface = p.l * p.h;
  const eau = eauDe(recu, { x: p.x + p.l / 2, y: p.y + p.h / 2 }, 200);
  const base = { parcelle: p, surface, loyer: loyerParAn(f, (tauxVoulus(recu.simulation?.familles).loyer ?? 0) / 100), eau: !eau ? 'pas d’eau à moins de 200 m' : eau.distance <= VENUE.presDeLEau ? (eau.puits ? 'près du puits' : 'près de l’eau') : `à ${Math.round(eau.distance)} m de l’eau`, presDeLEau: !!eau && eau.distance <= VENUE.presDeLEau };
  const trop = surface > f.surface * PARCELLE.trop;
  const refusees: (Case & { raison: string })[] = [];
  let prix = 0;
  if (surface <= 1600) {
    const faute = examiner(recu, { x0: p.x, y0: p.y, x1: p.x + p.l, y1: p.y + p.h });
    for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.l; x++) { const raison = faute({ x, y }); if (raison) refusees.push({ x, y, raison }); prix += prixCase(recu, x, y); }
  }
  prix = Math.max(1, Math.round(prix));
  const compte = new Map<string, number>();
  for (const c of refusees) compte.set(c.raison, (compte.get(c.raison) ?? 0) + 1);
  const principale = [...compte].sort((a, b) => b[1] - a[1])[0]?.[0];
  const assez = Math.ceil(f.surface * PARCELLE.assez);
  const raison = trop ? `C’est trop grand pour eux : ${f.surface * PARCELLE.trop} m² au plus.` : principale
    ?? (surface < assez ? `C’est trop petit : les ${f.nom} veulent au moins ${assez} m².` : p.l < PARCELLE.cote || p.h < PARCELLE.cote ? `C’est trop étroit : il faut au moins ${PARCELLE.cote} m de chaque côté.`
      : !eau || eau.distance > VENUE.eau ? `C’est trop loin de l’eau : il en faut à moins de ${VENUE.eau} m.` : undefined);
  return { ...base, refusees, valide: !raison, ...(raison && { raison }), prix, ...comptantDe(f, prix) };
}
/** Un tiers comptant, tout de suite ; qui a de quoi paie tout. */
export const comptantDe = (f: Pick<Famille, 'bourse'>, prix: number): { comptant: number; peutAcheter: boolean } => { const tiers = Math.ceil(prix * CREDIT.comptant); return { comptant: f.bourse >= prix ? prix : tiers, peutAcheter: f.bourse >= tiers }; };
/** Ce qui reste dû, et la part de chaque versement : seize en deux ans. */
const aCredit = (prix: number, comptant: number): Pick<TerreFamille, 'du' | 'part'> => (prix > comptant ? { du: prix - comptant, part: (prix - comptant) / ((CREDIT.ans * JOURS_ANNEE) / JOURS_VERSEMENT) } : {});
export const pretAEntendre = (f: Famille | undefined): f is Famille => f?.etape === 'attend' || f?.etape === 'arrive';
/** Ce que coûte une annonce pour ce métier : les frais de route. */
const fraisDeRoute = (metier: IdMetier): number => METIERS[metier].salaire * ANNONCE.salaires;
/** Ceux qui ne passent jamais d'eux-mêmes : une annonce, payée, les a fait venir. */
const appelee = (f: Famille): boolean => !f.fondateur && METIERS_FAMILLES.some((x) => x.metier === f.metier && x.poids === 0 && !x.rare);
/** Ce qu'ils attendent de ton habit quand ils viennent te demander une place. Un ouvrier qui fonde sa famille te connaît. */
const quiVeutVenir = (m: Monde, f: Famille): Regard | null => (f.fondateur ? null : regardDeFamille(m, f));
/** Ton habit leur déplaît. Ceux qu'une annonce a fait venir reprennent la route, et ce qu'elle a coûté t'est rendu (décision du créateur) ; une seule fois : ils ne sont plus là pour refuser encore. Null : ils veulent bien. */
function refusDHabit(m: Monde, f: Famille): { raison: string } | { avis: string } | null {
  const r = quiVeutVenir(m, f);
  const raison = refusDeTenue(m, r);
  if (!r || !raison) return null;
  if (!appelee(f)) return { raison };
  const prix = fraisDeRoute(f.metier);
  m.sim.pieces += prix;
  changer(m, repartir(m, f.etape === 'arrive' ? enCours(m, f) : f));
  return { avis: `Les ${f.nom} n’ont pas voulu s’installer : porte l’habit de ton rang, au moins ${habitDemande(r)}. Tes ${prix} pièces te sont rendues.` };
}
/** Leur donne cette terre, louée ou vendue. Vendue, leurs pièces viennent dans ta bourse : elles arrivent du dehors avec eux. */
export const installerFamille = (recu: EtatJeu, id: string, facon: Exclude<FaconFamille, 'maison'>, p: Parcelle): ResultatTache =>
  commander(recu, (m) => {
    const f = trouver(m, id);
    if (!pretAEntendre(f)) return { raison: PARTIS };
    const t = trierParcelle(m.etat, id, p)!;
    if (!t.valide) return { raison: t.raison!, ...(t.refusees.length && { zone: t.refusees.slice(0, 1).map((c) => ({ x: c.x + 0.5, y: c.y + 0.5 })) }) };
    return installer(m, f, facon, p, { prix: t.prix });
  });
/** Le marché conclu, sur ce rectangle : la rue, la maison, et la route. `loyer` : celui convenu pour une zone peinte. Rien ne change si c'est refusé. */
export function installer(m: Monde, f: Famille, facon: Exclude<FaconFamille, 'maison'>, p: Parcelle, { prix, loyer }: { prix: number; loyer?: number }): { raison: string } | { avis: string } {
  const t = { prix, ...comptantDe(f, prix) };
  const non = refusDHabit(m, f);
  if (non) return non;
  if (facon === 'vendue' && !t.peutAcheter) return { raison: `Ils n’ont que ${f.bourse} pièces : il en faut ${t.comptant}, le tiers du prix. Loue-la-leur, ou trace plus petit.` };
  const ici = f.etape === 'arrive' ? enCours(m, f) : delaOuIlEst(m, f);
  const de = ici.trajet!.points.at(-1)!;
  // La rue : le côté où l'on arrive par le chemin le plus court.
  const cotes = ([0, 1, 2, 3] as const).flatMap((cote): { cote: Cote; d: number }[] => { const c = marcher(m, de, { ...devant(p, cote), portee: 0.8 }); return c ? [{ cote, d: longueurDe(c) }] : []; }).sort((a, b) => a.d - b.d);
  if (!cotes.length) return { raison: 'On ne peut pas y aller à pied : ouvre un passage, ou trace ailleurs.' };
  const chez = chezEux(f, p, cotes[0]!.cote, maisonsDesFamilles(m.etat));
  const { entree, ...bati } = chez;
  const chemin = marcher(m, de, { ...entree, portee: 0.8 });
  if (!chemin) return { raison: 'On ne peut pas y aller à pied : ouvre un passage, ou trace ailleurs.' };
  const terre: TerreFamille = { facon, parcelle: p, depuis: m.sim.pas, ...(facon === 'vendue' && { prix: t.prix, ...aCredit(t.prix, t.comptant) }), ...(loyer !== undefined && { loyer }) };
  const parti = quitterLaSolde(m, ici);
  if (!parti) return { raison: PARTIS };
  deplaire(m, quiVeutVenir(m, f));
  if (facon === 'vendue') m.sim.pieces += t.comptant;
  changer(m, partir({ ...parti, ...bati, terre, bourse: f.bourse - (facon === 'vendue' ? t.comptant : 0), chemins: { entree: [entree] } }, [...chemin, entree], 'emmenage', m.sim.pas));
  return { avis: facon === 'vendue' ? `Les ${f.nom} t’achètent cette terre : ${direVente(t.prix, t.comptant)}` : `Les ${f.nom} vont s’installer ici. Ils bâtiront eux-mêmes.` };
}
const direVente = (prix: number, comptant: number): string => (prix > comptant ? `${comptant} pièces tout de suite, et ${prix - comptant} sur leur récolte, en deux ans.` : `${prix} pièces.`);
/** De quoi l'acheter : ce que vaut cette maison, et le tiers comptant. */
export const venteMaison = (recu: EtatJeu, id: string, maisonId: string): { prix: number; comptant: number; peutAcheter: boolean } | null => { const f = recu.simulation?.familles?.familles.find((x) => x.id === id); if (!f) return null; const prix = prixDeMaison(recu, maisonId); return { prix, ...comptantDe(f, prix) }; };
/** Ce que vaut une maison à soi : ses murs, son toit, ses meubles bâtis, et la terre dessous. */
export const prixDeMaison = (recu: EtatJeu, maisonId: string): number => {
  const h = recu.maisons.find((x) => x.id === maisonId);
  if (!h) return 0;
  const b = boiteMaison(h);
  return Math.round(valeurDeLaMaison(recu, maisonId) + (b.x1 - b.x0) * (b.y1 - b.y0) * prixCase(recu, Math.floor((b.x0 + b.x1) / 2), Math.floor((b.y0 + b.y1) / 2)));
};
/** Pourquoi on ne peut pas les loger là ; null : on peut. */
export function refusLogement(recu: EtatJeu, maisonId: string): string | null {
  const h = recu.maisons.find((x) => x.id === maisonId);
  if (!h) return 'Touche une de tes maisons.';
  if (!estCouverte(recu, h)) return 'Cette maison n’a pas encore de toit.';
  if (!aUnePorte(h)) return 'Cette maison n’a pas de porte.';
  if (h.pieces.every((p) => estHalle(h, p.id))) return 'Une halle n’a pas de murs : on n’y vit pas.';
  if (recu.simulation?.chantiers.some((c) => c.id === h.id)) return 'Cette maison est encore en travaux.';
  return raisonOccupee(recu, h);
}
/** Les loger dans une maison à soi : louée, ou vendue s'ils ont de quoi. */
export const logerFamille = (recu: EtatJeu, id: string, maisonId: string, vendre = false): ResultatTache =>
  commander(recu, (m) => {
    const f = trouver(m, id);
    if (!pretAEntendre(f)) return { raison: PARTIS };
    // Ici la maison se vend sans terre : son sous-sol ne peut donc pas dépasser.
    const h = vendre ? m.etat.maisons.find((x) => x.id === maisonId) : undefined;
    if (h && metresDuSousSol(m.etat, maisonId).some((c) => !contoursMonde(h).some((l) => contient(l, { x: c.x + 0.5, y: c.y + 0.5 }, 0.02)))) return { raison: RAISONS_TERRAIN.vendreSeule };
    return loger(m, f, maisonId, vendre, { prix: vendre ? prixDeMaison(m.etat, maisonId) : 0 });
  });
/** Le marché conclu, dans cette maison. `loyer` : celui convenu pour une zone peinte. */
export function loger(m: Monde, f: Famille, maisonId: string, vendre: boolean, { prix, loyer }: { prix: number; loyer?: number }): { raison: string } | { avis: string } {
  const refus = refusLogement(m.etat, maisonId);
  if (refus) return { raison: refus };
  const non = refusDHabit(m, f);
  if (non) return non;
  const { comptant, peutAcheter } = comptantDe(f, prix);
  if (vendre && !peutAcheter) return { raison: `Ils n’ont que ${f.bourse} pièces : il en faut ${comptant}, le tiers du prix. Loue-la-leur.` };
  const ici = f.etape === 'arrive' ? enCours(m, f) : delaOuIlEst(m, f);
  const logee: Famille = { ...ici, terre: { facon: 'maison', maisonId, depuis: m.sim.pas, ...(vendre && { vendue: true as const, prix, ...aCredit(prix, comptant) }), ...(loyer !== undefined && { loyer }) }, bourse: f.bourse - (vendre ? comptant : 0) };
  const chemins = cheminsDe(m, logee);
  const [entree] = chemins['entree'] ?? [];
  const chemin = entree && marcher(m, ici.trajet!.points.at(-1)!, { ...entree, portee: 0.8 });
  if (!entree || !chemin || !(chemins['sol'] ?? chemins['feu'])) return { raison: 'On ne peut pas y entrer : ouvre un passage jusqu’à sa porte.' };
  const parti = quitterLaSolde(m, logee);
  if (!parti) return { raison: PARTIS };
  deplaire(m, quiVeutVenir(m, f));
  if (vendre) m.sim.pieces += comptant;
  changer(m, partir({ ...parti, chemins }, [...chemin, entree], 'emmenage', m.sim.pas));
  // Seules les familles déjà logées quand les pancartes sont arrivées en reçoivent une (`offrirPancartes`).
  m.sim.lieux = { ...m.sim.lieux, offertes: true };
  return { avis: vendre ? `Les ${f.nom} t’achètent cette maison : ${direVente(prix, comptant)}` : `Les ${f.nom} vont vivre dans cette maison.` };
}
/** Le lieu où ils vivent (`noms-lieux.ts`) ; null : ils n'ont pas encore de maison. */
export const cleDeLeurMaison = (f: Pick<Famille, 'terre' | 'maison'>): string | null => (f.terre?.facon === 'maison' ? (f.terre.maisonId === undefined ? null : cleMaison(f.terre.maisonId)) : f.maison ? cleMaison(f.maison.id) : null);
/** Leur nom ne se change que si leur maison a sa pancarte (décision 10) ; sans elle, il se lit, et c'est tout. */
export const peutSeNommer = (etat: EtatJeu, f: Pick<Famille, 'terre' | 'maison'>): boolean => { const cle = cleDeLeurMaison(f); return cle !== null && pancarteDuLieu(etat, cle) !== undefined; };
/** Un autre nom, si le joueur le veut. */
export const nommerFamille = (recu: EtatJeu, id: string, nom: string): ResultatTache =>
  commander(recu, (m) => {
    const f = trouver(m, id);
    const net = nom.replace(/\s+/g, ' ').trim().replace(/^les\s+/i, '').slice(0, LETTRES.famille);
    if (!f) return { raison: PARTIS };
    if (!net) return { raison: 'Il faut un nom.' };
    const cle = cleDeLeurMaison(f);
    const pancarte = cle === null ? undefined : pancarteDuLieu(m.etat, cle);
    if (!peutSeNommer(m.etat, f)) return { raison: 'Pose d’abord une pancarte devant leur maison.' };
    // La chronique parle d'eux sous le nom qu'ils avaient ce jour-là.
    changer(m, { ...f, nom: net, ...(f.terre && { arrives: f.arrives ?? f.nom }) });
    // Leur pancarte dit leur nom, sauf si leur maison en a un à elle, ou si l'on y a écrit autre chose.
    if (pancarte !== undefined && nomDonne(m.etat, cle!) === undefined) recopier(m, pancarte, `Les ${f.nom}`, `Les ${net}`);
    return undefined;
  });

// ───────────── Chez eux, on ne bâtit pas ─────────────

/** À qui est cette case ? */
export const familleEn = (recu: EtatJeu, x: number, y: number): Famille | null =>
  recu.simulation?.familles?.familles.find((f) => { const p = f.terre?.parcelle; return p && x >= p.x && x < p.x + p.l && y >= p.y && y < p.y + p.h; }) ?? dansSaZone(recu, x, y);
/** Le reste de sa zone, autour de la maison que le joueur lui loue ou lui a vendue, ou de sa parcelle. */
function dansSaZone(recu: EtatJeu, x: number, y: number): Famille | null {
  const id = lesZones(recu)?.find((z) => z.famille !== undefined && contientCase(z.masque, Math.floor(x), Math.floor(y)))?.famille;
  return id === undefined || pieceSous(recu, { x, y }) ? null : recu.simulation!.familles?.familles.find((f) => f.id === id) ?? null;
}
/** La famille qui vit dans cette maison du joueur. */
export const familleDansMaison = (recu: EtatJeu, maisonId: string): Famille | null => recu.simulation?.familles?.familles.find((f) => f.terre?.maisonId === maisonId) ?? null;
/** Ce geste a-t-il touché à la terre ou à la maison d'une famille ? La phrase, ou null. On ne regarde que ce qui a changé. */
export function empieteChezEux(avant: EtatJeu, apres: EtatJeu): string | null {
  const l = occupants(avant).filter((f) => f.terre);
  if (!l.length || avant === apres) return null;
  const zone = empieteSurUneZone(avant, apres);
  if (zone) return zone;
  const neufs = <T extends { id: string }>(a: readonly T[] = [], b: readonly T[] = []): T[] => { if (a === b) return []; const la = new Set(a); return b.filter((x) => !la.has(x)); };
  const boites = [
    ...[...neufs(avant.maisons, apres.maisons), ...neufs(avant.enceintes, apres.enceintes)].map(boiteMaison),
    ...neufs(avant.exterieurs, apres.exterieurs).map((x) => { const r = Math.min(1, rayonGenant(x)); return { x0: x.x - r, y0: x.y - r, x1: x.x + r, y1: x.y + r }; }),
    ...neufs(avant.meubles, apres.meubles).filter((x) => x.maisonId === null).map((x) => ({ x0: x.x - 0.2, y0: x.y - 0.2, x1: x.x + 0.2, y1: x.y + 0.2 })),
    ...neufs(avant.traces, apres.traces).flatMap((t) => segmentsTrace(t).map(([a, b]) => ({ x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y) }))),
    ...neufs(avant.ponts, apres.ponts).map((q) => ({ x0: Math.min(q.a.x, q.b.x), y0: Math.min(q.a.y, q.b.y), x1: Math.max(q.a.x, q.b.x), y1: Math.max(q.a.y, q.b.y) })),
  ];
  for (const f of l) {
    const p = f.terre!.parcelle;
    if (!p) {
      const [h0, h1] = [avant, apres].map((x) => x.maisons.find((h) => h.id === f.terre!.maisonId));
      if (h0 && !h1) return f.membres.length ? `Les ${f.nom} vivent dans cette maison.` : `Cette maison est encore aux ${f.nom} : rachète-la d’abord.`;
      if (f.terre!.vendue && h0 !== h1) return `Cette maison est aux ${f.nom} : tu ne peux pas la changer.`;
      const lits = (x: EtatJeu): number => x.meubles.filter((q) => q.maisonId === f.terre!.maisonId).length;
      if (f.terre!.vendue && avant.meubles !== apres.meubles && lits(avant) !== lits(apres)) return `Cette maison est aux ${f.nom} : tu ne peux pas la changer.`;
      continue;
    }
    const dit = f.membres.length ? `C’est la terre des ${f.nom} : tu ne peux pas y bâtir.` : `Les ${f.nom} ont laissé cette maison : rachète-la d’abord, ou attends.`;
    if (boites.some((b) => b.x1 > p.x && b.x0 < p.x + p.l && b.y1 > p.y && b.y0 < p.y + p.h)) return dit;
    if (avant.dallages !== apres.dallages || avant.carte?.possede !== apres.carte?.possede) for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.l; x++) {
      if (!estAMoi(apres, x, y)) return f.membres.length ? `Les ${f.nom} vivent sur cette terre : tu ne peux pas la rendre.` : dit;
      if ((apres.dallages ?? []).some((d) => contientCase(d.cases, 2 * x, 2 * y) || contientCase(d.cases, 2 * x + 1, 2 * y + 1))) return dit;
    }
  }
  return null;
}

// ───────────── Lire ─────────────

export interface VueMembre { id: string; nom: string; age: number; quoi: string; fait: string }
export interface VueFamille {
  id: string;
  nom: string;
  metier: string;
  /** « modeste ». */
  fortune: string;
  ames: number;
  enfants: number;
  caractere: string;
  caracterePhrase: string;
  gouts: string;
  couleur: string;
  bourse: number;
  surface: number;
  loyer: number;
  /** Quand il se paiera, en une phrase. */
  loyerDit: string;
  etape: EtapeFamille;
  /** Où ils en sont, en une phrase. */
  phrase: string;
  /** Il attend une réponse : jours entiers qui restent. */
  reste?: number;
  /** Où les trouver : le père, à cet instant. */
  ou: Vec;
  membres: readonly VueMembre[];
  /** « Terre louée, 120 m² ». */
  terre?: string;
  /** Maison en chantier : étape de 1 à 10, son nom, et part faite de la maison (0..1). */
  chantier?: { numero: number; nom: string; part: number; jours: number };
  parcelle?: Parcelle;
  maisonId?: string;
  /** Son compte, une fois installée : bonheur, vivres, loyer apporté, aide, départ. */
  /** Fondée par un ouvrier du joueur, qui attend sa réponse. */
  fondateur?: string;
  compte?: VueCompte;
  /** Elle attend ta réponse : la zone peinte qu'elle demande, ou ce qui l'en empêche. Absent : on trace sa terre à la main. */
  offre?: OffreDeZone | { raison: string };
  /** Sa terre vendue peut se racheter. */
  rachat?: VueRachat;
  /** Elle te loue sa terre ou sa maison : de quoi changer son loyer. */
  bail?: VueLoyer;
}
export interface VueFamilles {
  /** Les maisons laissées, à racheter. */
  laissees: readonly VueLaissee[];
  familles: readonly VueFamille[];
  /** Celle qui arrive ou qui attend ; null : personne. */
  demande: VueFamille | null;
  permises: number;
  /** Ce que l'on peut demander par une annonce, et les frais de route ; `appel` : le métier déjà demandé. */
  annonces: readonly { metier: IdMetier; nom: string; prix: number }[];
  appel?: string;
  /** Pourquoi on ne peut pas en clouer une maintenant. */
  raisonAnnonce?: string;
  /** Quand la prochaine viendra, ou ce qui l'en empêche. */
  phrase: string;
}
/** Ce qu'il en est du loyer, en une phrase : le rang, la prévenance, la grâce, ou ce qu'ils ont apporté. */
function direLoyer(m: Monde, f: Famille): string {
  const [s, c, { pas }] = [m.sim.familles, f.compte, m.sim];
  if ((m.sim.richesse?.rang ?? 1) < LOYER.rang) return 'Pas de loyer tant que tu n’es pas paysan libre.';
  if (c?.libre !== undefined && c.libre > pas) return `Premier loyer dans ${Math.ceil((c.libre - pas) / MINUTES_JOUR)} jours : ils sont prévenus.`;
  if (enGrace(s, pas)) return 'Tu leur fais grâce en ce moment.';
  if (f.terre?.facon === 'vendue' || f.terre?.vendue) return f.terre.du ? `Pas de loyer : ils sont chez eux. Ils te doivent encore ${Math.ceil(f.terre.du)} pièces, qu’ils rendent sur leur récolte.` : 'Pas de loyer : ils sont chez eux.';
  if (!Object.keys(tauxPour(f, tauxVoulus(s), m.sim.richesse?.rang ?? 1, pas, false)).length) return 'Tu ne leur prends rien.';
  return c?.dernier ? `Dernier loyer : ${direDernier(c.dernier)}.` : 'Le loyer se porte tous les six jours : en pièces s’ils en ont, sinon en grain ou en ouvrage.';
}
/** Toute sa zone, ou sa parcelle tracée à la main. */
const surfaceDe = (etat: EtatJeu, f: Famille): number => { const z = lesZones(etat)?.find((x) => x.famille === f.id); const p = f.terre!.parcelle!; return z ? nombreCases(z.masque) : p.l * p.h; };
const voir = (m: Monde, f: Famille): VueFamille => {
  const adultes = f.membres.filter((x) => x.metier);
  const chef = f.membres[0]!;
  const qui = f.fondateur ? m.sim.personnes.find((p) => p.id === f.fondateur) : undefined;
  const fondateur = qui && { x: qui.x, y: qui.y };
  const fiche = METIERS[f.metier];
  const metier = chef.sexe === 'femme' ? (fiche.elle ?? fiche.nom) : (fiche.lui ?? fiche.nom);
  const vus = gensDesFamilles(m.etat).filter((g) => g.famille === f.id);
  const c = f.etape === 'bati' ? f.chantier : undefined;
  const t = f.terre;
  const reste = f.etape === 'attend' ? Math.max(1, Math.ceil(VENUE.attente - (m.sim.pas - f.depuis) / MINUTES_JOUR)) : undefined;
  const etape = c && f.maison ? etapeDeLeurMaison(f) : null;
  const n = jardinFait(f);
  const compte = lireCompte(m, f);
  const jours = c ? Math.max(1, Math.ceil((c.maison - c.fait) / CHANTIER_FAMILLE.parJour)) : 0;
  const phrase = f.etape === 'arrive' ? 'Ils viennent te voir.' : f.etape === 'attend' && fondateur ? `${chef.nom} travaille pour toi depuis deux ans. Il voudrait une terre et une famille. Tu perds un ouvrier, tu gagnes un voisin.`.replace('Il voudrait', chef.sexe === 'femme' ? 'Elle voudrait' : 'Il voudrait') : f.etape === 'attend' ? `Ils attendent ta réponse : encore ${reste} jour${e(reste!)}.` : f.etape === 'repart' ? 'Ils reprennent la route.' : f.etape === 'emmenage' ? 'Ils vont s’installer.'
    : f.etape === 'bati' ? (c!.fait < c!.maison ? `Ils bâtissent leur maison : elle sera finie dans ${jours} jour${e(jours)} environ.` : n >= 2 ? 'Leur maison est finie. Ils plantent leur clôture.' : n >= 1 ? 'Leur maison est finie. Ils rangent leur bois.' : 'Leur maison est finie. Ils tracent leur potager.')
    : compte?.part ? compte.part.phrase : compte?.demande ? `Il leur manque ${AIDE.jours} jours de pain.` : compte?.toitFuit ? 'Leur toit fuit.' : `Ils vivent chez eux.${((t) => t && ` ${t}`)(direAttente(m, f))}`;
  return {
    id: f.id, nom: f.nom, metier, fortune: FORTUNES.find(([a]) => f.bourse >= a)![chef.sexe === 'femme' ? 2 : 1], ames: f.membres.length, enfants: f.membres.length - adultes.length, caractere: CARACTERES[f.caractere].nom, caracterePhrase: CARACTERES[f.caractere].phrase,
    gouts: `${COULEURS[f.gouts.couleur].nom}, ${GOUTS[f.gouts.aime]}`, couleur: COULEURS[f.gouts.couleur].teinte, bourse: f.bourse, surface: f.surface, loyer: f.terre?.loyer ?? compte?.parAn ?? loyerParAn(f, (tauxVoulus(m.sim.familles).loyer ?? 0) / 100), loyerDit: direLoyer(m, f), etape: f.etape, phrase, ...(reste !== undefined && { reste }),
    ou: vus[0] ? { x: vus[0].x, y: vus[0].y } : (fondateur ?? f.sortie), ...(fondateur && { fondateur: chef.nom }),
    membres: f.membres.map((x, i) => { const age = ageDe(x, m.sim.pas); return { id: x.id, nom: x.nom, age, quoi: vus[i]?.metier ?? '', fait: vus[i]?.phrase ?? '' }; }),
    ...(t && { terre: t.facon === 'maison' ? (t.vendue ? `Maison achetée${t.prix ? ` ${t.prix} pièces` : ''}` : 'Dans une maison à toi') : `${t.facon === 'loue' ? 'Terre louée' : `Terre achetée${t.prix ? ` ${t.prix} pièces` : ''}`}, ${surfaceDe(m.etat, f)} m²` }),
    ...(etape && c!.fait < c!.maison && { chantier: { numero: etape.rang + 1, nom: ETAPES_CHANTIER[etape.rang]!.nom, part: Math.min(1, c!.fait / c!.maison), jours } }),
    ...(t?.parcelle && { parcelle: t.parcelle }), ...((f.maison ?? t?.maisonId) !== undefined && { maisonId: t?.maisonId ?? f.maison!.id }), ...(compte && { compte }),
    ...((o) => o && { offre: o })(lireOffre(m.etat, f)), ...((r) => r && { rachat: r })(lireRachat(m.etat, f)), ...((l) => l && { bail: l })(vueLoyer(m, f)),
  };
};
/** Tout ce que l'écran montre des familles. Null : réglage éteint. */
export const lireFamilles = parEtat((recu: EtatJeu): VueFamilles | null => {
  const m = recu.simulation?.familles ? lire(recu) : null;
  if (!m) return null;
  const s = m.sim.familles!;
  const familles = s.familles.map((f) => voir(m, f));
  const demande = familles.find((f) => f.etape === 'arrive' || f.etape === 'attend') ?? null;
  const empeche = empechement(m);
  const dans = s.prochaine === undefined ? null : Math.max(1, Math.ceil((s.prochaine - m.sim.pas) / MINUTES_JOUR));
  const phrase = demande ? `Les ${demande.nom} cherchent une terre.` : empeche ?? (s.prochaine !== undefined && m.sim.pas >= s.prochaine
    ? 'Une famille voudrait venir. Il lui faut une terre libre d’au moins 7 m de côté ou une maison vide, et de l’eau à moins de 100 m de chez toi.' : dans !== null ? `Une famille pourrait se présenter dans ${dans} jour${e(dans)} environ.` : 'On parle de ton domaine. Des familles cherchent une terre.');
  const raisonAnnonce = s.appel ? undefined : demande ? 'Une famille est déjà là : réponds-lui d’abord.' : empeche ?? (babillards(m.etat).length ? undefined : 'Pose d’abord un babillard : c’est là que l’annonce se cloue.');
  return {
    laissees: lireLaissees(m.etat), familles, demande, permises: famillesPermises(niveauDe(m)), phrase, annonces: METIERS_FAMILLES.map(({ metier }) => ({ metier, nom: METIERS[metier].nom, prix: fraisDeRoute(metier) })),
    ...(s.appel && { appel: METIERS[s.appel.metier].nom }), ...(raisonAnnonce && { raisonAnnonce }),
  };
});
/** Ce que les alertes en disent (`alertes.ts`). */
export function alertesFamilles(m: Monde): Alerte[] {
  const s = m.sim.familles;
  if (!s) return [];
  const res: Alerte[] = alertesVillage(m);
  if (s.annonce !== undefined && m.sim.pas - s.annonce < MINUTES_JOUR && !s.familles.length) res.push({ id: 'familles', niveau: 'info', phrase: 'On parle de ton domaine. Des familles cherchent une terre.' });
  for (const f of s.familles) {
    const ou = (): Vec => { const g = gensDesFamilles(m.etat).find((x) => x.famille === f.id); return g ? { x: g.x, y: g.y } : f.sortie; };
    if (f.etape === 'attend' && f.fondateur) { const p = m.sim.personnes.find((x) => x.id === f.fondateur); if (p) res.push({ id: `famille:${f.id}`, niveau: 'info', phrase: `${p.nom} voudrait fonder une famille : va lui répondre.`, ou: { x: p.x, y: p.y }, familleId: f.id }); }
    else if (f.etape === 'attend' || (f.etape === 'arrive' && m.sim.pas >= f.trajet!.fin)) res.push({ id: `famille:${f.id}`, niveau: 'info', phrase: `Les ${f.nom} cherchent une terre : va leur répondre.`, ou: ou(), familleId: f.id });
    else if (f.etape === 'arrive') res.push({ id: `famille_vient:${f.id}`, niveau: 'info', phrase: 'Une famille arrive avec sa charrette : elle vient te voir.', ou: ou(), familleId: f.id });
    else if (f.maison && f.chantier && f.etape === 'bati' && f.chantier.fait >= f.chantier.maison && f.chantier.fait < f.chantier.maison + 3) res.push({ id: `famille_batie:${f.id}`, niveau: 'info', phrase: `Les ${f.nom} ont fini leur maison.`, ou: ou(), familleId: f.id });
  }
  return res;
}
