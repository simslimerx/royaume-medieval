import { de } from '../economie/elision';
import { MEUBLES } from '../donnees/meubles';
import { type IdMetier, METIERS } from '../donnees/metiers';
import { type IdBijou, estBijou } from '../donnees/recettes';
import type { EtatJeu } from '../jeu/contrat';
import { contoursMonde } from '../modele';
import { centreDeGravite } from '../modele/geometrie';
import type { PlanMaison } from '../modele/plan';
import { graineTexte, hacher } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import { graineRessemblante } from '../rendu/personnages/apparence';
import { PAS_PAR_AN, ageDePersonne, annees, bouchesDesPetits, naissance, selonLAge, sexeDe } from './ages';
import { estCouverte, estFait } from './bati';
import { aucunBijou, bijouSimple, bijouxLibres, unBijou } from './bijoux';
import type { Activite, Ordre, Personne } from './contrat';
import { ID_JOUEUR } from './donnees/depart';
import { GOUTS, type Gout, NOMS_FAMILLES } from './donnees/familles';
import { ADOPTER, AGES_VIE, COUR, LIVRE_AU_PLUS, LONGUEUR_NOM, METIERS_ENFANT, NAISSANCE, NOCES, PANIER, PARTI, PRENOMS_VIE, RANG_COULEURS, SAVOIR, SUCCESSION, DESSINS_FANION, TEINTES } from './donnees/lignee';
import { OFFRIR } from './donnees/village';
import { couchages, estFemme, litsVoulus, metierPour } from './embauche';
import { enClair, villageDe, vitIci } from './familles-compte';
import type { Famille, Membre, Sexe } from './familles-etat';
import { cheminsDe, marcher } from './familles';
import { maisonsPrises } from './familles-union';
import { PAR_MINUTE, longueurDe } from './familles-vie';
import { litPourDeux, nouvellePersonne } from './gens';
import { aUnePorte, batiDe, caseLibre, coutCase } from './grille';
import { aDuFeu, gens, joursDeNourriture } from './lecture';
import { type Couleurs, type EtatLignee, type Cour, type Enfant, type Ligne, SANS_LIGNEE, type Vie, familleFondee } from './lignee-etat';
import { MAISONNEE, maisonnee } from './maisonnee-vie';
import { heuresDAbri } from './meteo';
import { type Monde, ajouterA, entrees, grille, mettre, noter, nouvelId, quantite, remplacer, vue } from './monde';
import { rationsEnReserve, servir } from './richesse';
import { libreDe, prendreLibre } from './cote';
import { poserASol } from './stocks';
import { type ResultatTache, commander } from './taches';
import { type Regard, deplaire, egal, refusDeTenue, regardDeFamille } from './tenue';
import { trouverEntree } from './visites';
import { tenirLesMalades } from './maladies';
import { ETUDE } from './donnees/roles';
import { type ChoixVin, vinDeFete } from './vin';
import { TAPISSERIE_DITE, aOffrir, etudeDe, fetesATable } from './roles';
import { tenirLesLignees } from './familles-lignees';
import { tenirLesFins, tenirLesPierres } from './succession';

/**
 * Ma famille (chapitre 5, partie B, lots B0 à B4) : la cour, les noces, les enfants, ce qu'ils apprennent. Tout part d'un geste du joueur ; tant qu'il n'en
 * fait aucun, `simulation.lignee` n'existe pas et rien d'ici ne s'appelle. Les tirages viennent du numéro du pays, jamais d'un hasard partagé.
 * Lire : `lignee-lire.ts`. Personne ne meurt : la fin de vie viendra avec la succession (lot B5).
 */

export const ligneeDe = (m: Pick<Monde, 'sim'>): EtatLignee => m.sim.lignee ?? SANS_LIGNEE;
export const ecrireLignee = (m: Monde, l: Partial<EtatLignee>): void => void (m.sim.lignee = { ...ligneeDe(m), ...l });
/** Retire des champs. */
export function oublierDeLaLignee(m: Monde, ...cles: readonly (keyof EtatLignee)[]): void {
  m.sim.lignee = Object.fromEntries(Object.entries(ligneeDe(m)).filter(([k]) => !cles.includes(k as keyof EtatLignee))) as unknown as EtatLignee;
}
export const inscrireAuLivre = (m: Monde, l: Omit<Ligne, 'pas'>): void => ecrireLignee(m, { livre: [...ligneeDe(m).livre, { pas: m.sim.pas, ...l }].slice(-LIVRE_AU_PLUS) });
const joueurDe = (m: Pick<Monde, 'sim'>): Personne | undefined => m.sim.personnes.find((p) => p.id === ID_JOUEUR);
const graineDe = (m: Pick<Monde, 'etat'>): number => m.etat.carte!.graine;
// Écrit ici : ces fichiers se chargent les uns les autres, et une constante d'un autre peut ne pas être encore là.
const JOUR = 1440;
/** Le pas où il sera cette heure-là, dans tant de jours. */
const pasA = (m: Monde, dans: number, heure: number): number => m.sim.pas + dans * JOUR + Math.round((heure - m.heure) * 60);
const entre = ([a, b]: readonly [number, number], h: number): number => Math.round(a + (b - a) * h);
export const il = (s: Sexe): string => (s === 'femme' ? 'elle' : 'il');
export const Il = (s: Sexe): string => (s === 'femme' ? 'Elle' : 'Il');
const jours = (n: number): string => `${n} jour${n > 1 ? 's' : ''}`;

// ───────────── Qui peut te plaire ─────────────

export interface Promis {
  id: string;
  nom: string;
  sexe: Sexe;
  age: number;
  metier: IdMetier;
  aime: Gout;
  genre: 'gens' | 'famille' | 'invite';
  famille?: Famille;
  membre?: Membre;
  personne?: Personne;
}
const gouts = Object.keys(GOUTS) as Gout[];
const goutDe = (graine: number, id: string): Gout => gouts[Math.floor(hacher(graine, graineTexte(id), 6110) * gouts.length)]!;
/** Jours avant de pouvoir se remarier. */
export const resteDeVeuvage = (m: Pick<Monde, 'sim'>): number => (m.sim.lignee?.veuf === undefined ? 0 : Math.max(0, Math.ceil(SUCCESSION.veuvage - (m.sim.pas - m.sim.lignee.veuf) / JOUR)));
/** Tous ceux qui sont libres, adultes et d'un âge proche du tien, chez toi, au village, ou venus par lettre. */
export function promisPossibles(m: Pick<Monde, 'sim' | 'etat'>): Promis[] {
  const moi = joueurDe(m);
  // Veuf ou veuve, on laisse passer un an.
  if (!moi || moi.parente?.conjoint || resteDeVeuvage(m) > 0) return [];
  const [graine, pas] = [graineDe(m), m.sim.pas];
  const mien = annees(naissance(moi, pas), pas);
  const va = (age: number): boolean => age >= AGES_VIE.adulte && Math.abs(age - mien) <= COUR.ecart;
  const l: Promis[] = [];
  for (const p of m.sim.personnes) {
    if (p.statut !== 'solde' || p.parente?.conjoint || p.parente?.parents?.length || p.vie?.retraite) continue;
    // Il fonde déjà sa famille, ou travaille chez un voisin ces jours-ci.
    if (m.sim.familles?.familles.some((f) => f.fondateur === p.id) || (m.sim.familles?.village?.bras?.etape === 'la' && m.sim.familles.village.bras.personne === p.id)) continue;
    const age = annees(naissance(p, pas), pas);
    if (va(age)) l.push({ id: p.id, nom: p.nom, sexe: sexeDe(p), age, metier: p.vocation, aime: p.vie?.aime ?? goutDe(graine, p.id), genre: 'gens', personne: p });
  }
  for (const f of m.sim.familles?.familles ?? []) if (vitIci(f)) for (const x of f.membres) {
    // Un grand enfant de la maison ; ses parents, eux, ont déjà leur vie.
    const age = annees(x.ne, pas);
    if (x.parents?.length && x.conjoint === undefined && va(age)) l.push({ id: x.id, nom: x.nom, sexe: x.sexe, age, metier: x.metier ?? f.metier, aime: goutDe(graine, x.id), genre: 'famille', famille: f, membre: x });
  }
  const i = m.sim.lignee?.invite;
  if (i && i.etape === 'la') l.push({ id: i.membre.id, nom: i.membre.nom, sexe: i.membre.sexe, age: annees(i.membre.ne, pas), metier: i.membre.metier ?? 'paysan', aime: i.aime, genre: 'invite', membre: i.membre });
  return l;
}
export const promis = (m: Pick<Monde, 'sim' | 'etat'>, id: string): Promis | undefined => promisPossibles(m).find((x) => x.id === id);
/** La barre à cet instant : elle baisse d'un point par jour quand on ne se voit plus. */
export function barreDe(m: Pick<Monde, 'sim' | 'etat'>, c: Pick<Promis, 'id' | 'genre'>): number {
  const cour = m.sim.lignee?.cours?.[c.id];
  if (!cour) return entre(c.genre === 'invite' ? COUR.lettre : COUR.depart, hacher(graineDe(m), graineTexte(c.id), 6101));
  return Math.max(0, Math.round(cour.barre - Math.max(0, Math.floor((m.sim.pas - cour.maj) / JOUR) - COUR.oubli)));
}
const plaire = (m: Monde, c: Promis, points: number, plus: Partial<Cour> = {}): void => {
  const { [c.id]: avant, ...autres } = ligneeDe(m).cours ?? {};
  ecrireLignee(m, { cours: { ...autres, [c.id]: { ...avant, barre: Math.max(0, Math.min(100, barreDe(m, c) + points)), maj: m.sim.pas, ...plus } } });
};
/** Une fête de niveau, ensemble (`lancerFete`). */
export function fetePartagee(m: Monde): void {
  for (const c of promisPossibles(m)) if (ligneeDe(m).cours?.[c.id]) plaire(m, c, COUR.fete);
}

// ───────────── Se promener, offrir ─────────────

const ouEst = (etat: EtatJeu, id: string): { x: number; y: number; etage?: number; pose: string } | undefined => gens(etat).find((g) => g.id === id);
const PLUS_LA = 'Cette personne n’est plus libre, ou plus là.';
/** Qui juge ton habit quand tu lui fais la cour : les siens, s'ils vivent ici. Quelqu'un qui travaille chez toi te connaît ; un invité te croit de son monde. */
const regardDe = (m: Pick<Monde, 'sim' | 'etat'>, c: Promis): Regard | null => (c.famille ? regardDeFamille(m, c.famille) : c.genre === 'invite' ? egal(m, c.id, c.nom) : null);
/** Pourquoi l'on ne peut pas se promener maintenant ; null : c'est le moment. */
export function refusPromenade(m: Monde, etat: EtatJeu, c: Promis): string | null {
  const cour = m.sim.lignee?.cours?.[c.id];
  const lui = c.sexe === 'femme' ? 'elle' : 'lui';
  if (m.sim.lignee?.promenade) return 'Vous êtes déjà en promenade.';
  if (cour?.promene !== undefined && Math.floor(m.jour) === Math.floor(m.jour - (m.sim.pas - cour.promene) / JOUR)) return 'Vous vous êtes déjà promenés aujourd’hui.';
  const tenue = refusDeTenue(m, regardDe(m, c));
  if (tenue) return tenue;
  if (m.heure < 6.5 || m.heure > 18.5) return 'On se promène de jour.';
  const [moi, la] = [ouEst(etat, ID_JOUEUR), ouEst(etat, c.id)];
  if (!moi || !la || moi.etage !== undefined || la.etage !== undefined) return 'Il faut être tous les deux dehors.';
  if (joueurDe(m)?.mene || joueurDe(m)?.perche || c.personne?.mene || c.personne?.perche) return 'Attends que l’ouvrage en cours soit fini.';
  if (la.pose === 'dort' || moi.pose === 'dort') return 'Quelqu’un dort encore.';
  return Math.hypot(moi.x - la.x, moi.y - la.y) > COUR.portee ? `Approche-toi d’abord de ${lui}.` : null;
}
/** Une boucle de quelques pas, qui revient d'où l'on part, et ses trois tournants. */
function boucle(m: Monde, de: Vec, graine: number): { points: Vec[]; tournants: Vec[] } | null {
  const g = grille(m);
  const cote = COUR.tour / 3;
  for (let k = 0; k < 8; k++) {
    const a = 2 * Math.PI * hacher(graine, k, 6120);
    const [p, q] = [a, a + Math.PI / 3].map((u) => ({ x: Math.floor(de.x + Math.cos(u) * cote) + 0.5, y: Math.floor(de.y + Math.sin(u) * cote) + 0.5 }));
    if ([p!, q!].some((x) => x.x < 1 || x.y < 1 || x.x >= g.cote - 1 || x.y >= g.cote - 1 || coutCase(g, Math.floor(x.x), Math.floor(x.y)) <= 0)) continue;
    const l = [marcher(m, de, { ...p!, portee: 0.6 }), marcher(m, p!, { ...q!, portee: 0.6 }), marcher(m, q!, { ...de, portee: 0.6 })];
    if (l.some((x) => !x)) continue;
    const tout = [...l[0]!, ...l[1]!, ...l[2]!, de];
    if (longueurDe(tout) < COUR.tour * 1.6) return { points: tout, tournants: [l[0]!.at(-1)!, l[1]!.at(-1)!, de] };
  }
  return null;
}
const allerLa = (m: Monde, lieu: Vec): Ordre => ({ id: nouvelId(m, 'ordre'), donnePar: ID_JOUEUR, transmis: true, presse: true, genre: 'aller', lieu });
/** « Se promener » : tu la rejoins, et vous faites un tour côte à côte. */
export const sePromener = (recu: EtatJeu, id: string): ResultatTache =>
  commander(recu, (m) => {
    const c = promis(m, id);
    const moi = joueurDe(m);
    if (!c || !moi) return { raison: PLUS_LA };
    const raison = refusPromenade(m, recu, c);
    if (raison) return { raison };
    const la = ouEst(recu, id)!;
    const de = { x: la.x, y: la.y };
    const vers = marcher(m, moi, { ...de, portee: 1.2 });
    const trouvee = vers && boucle(m, de, Math.floor(m.jour) + graineTexte(id));
    if (!vers || !trouvee) return { raison: 'Il n’y a pas de chemin pour vous promener d’ici.' };
    const attente = Math.ceil(longueurDe(vers) / PAR_MINUTE);
    const { points: tour, tournants } = trouvee;
    // Les mêmes tournants pour les deux : entre eux, le même chemin.
    const arret = (d: Vec): Vec[] => tournants.map((p) => ({ x: p.x + d.x, y: p.y + d.y }));
    ecrireLignee(m, { promenade: { avec: id, depuis: m.sim.pas, rejoint: m.sim.pas + attente, fin: m.sim.pas + attente + Math.ceil(longueurDe(tour) / PAR_MINUTE) + 4, points: tour } });
    const halte: Activite = { genre: 'oisif', etape: 'faire', reste: Math.max(1, attente) / 60, halte: true };
    remplacer(m.sim.personnes, { ...moi, chemin: [], activite: { genre: 'oisif', etape: 'faire' }, ordres: [...[vers.at(-1)!, ...arret({ x: 0, y: 0 })].map((p) => allerLa(m, p)), ...moi.ordres.filter((o) => o.genre !== 'aller')] });
    if (c.personne) for (const [r, q] of entrees(c.personne.porte)) poserASol(m, r, q, c.personne.x, c.personne.y);
    if (c.personne) remplacer(m.sim.personnes, { ...c.personne, porte: {}, chemin: [], activite: halte, ordres: [...arret({ x: 0.45, y: 0.45 }).map((p) => allerLa(m, p)), ...c.personne.ordres.filter((o) => o.genre !== 'aller')] });
    deplaire(m, regardDe(m, c));
    return { avis: `Tu pars te promener avec ${c.nom}.` };
  });
/** À la fin du tour : ils se sont parlé, s'ils sont restés ensemble. */
export function finirLaPromenade(m: Monde): void {
  const p = m.sim.lignee?.promenade;
  if (!p || m.sim.pas < p.fin) return;
  const [c, moi] = [promis(m, p.avec), joueurDe(m)];
  oublierDeLaLignee(m, 'promenade');
  const fin = p.points.at(-1)!;
  if (c && !c.personne) ecrireLignee(m, { rentre: { avec: c.id, pas: p.fin, de: fin } });
  if (c && moi && Math.hypot(moi.x - fin.x, moi.y - fin.y) < 14) plaire(m, c, COUR.promenade, { promene: m.sim.pas });
}
export type Cadeau = { r: 'panier'; q: number } | { r: 'tapisserie'; q: number } | { r: IdBijou; q: number } | { r: (typeof OFFRIR)[Gout]['ressource']; q: number };
/** Ce que l'on offrirait maintenant : ce qu'il ou elle aime si on l'a, sinon un panier de vivres ; ou ce qui manque. */
export function cadeauPour(m: Monde, c: Promis, bijou?: IdBijou): { cadeau: Cadeau; aSonGout: boolean; dit: string } | { raison: string } {
  const cour = m.sim.lignee?.cours?.[c.id];
  const reste = cour?.offert === undefined ? 0 : Math.ceil(COUR.entreCadeaux - (m.sim.pas - cour.offert) / JOUR);
  if (reste > 0) return { raison: `Ton dernier cadeau est tout frais : attends ${jours(reste)}.` };
  if (bijou !== undefined) return !estBijou(bijou) || bijouxLibres(m, bijou) < 1 ? { raison: aucunBijou(estBijou(bijou) ? bijou : 'bijoux') } : { cadeau: { r: bijou, q: 1 }, aSonGout: true, dit: unBijou(bijou) };
  const { ressource, quantite: q } = OFFRIR[c.aime];
  const la = libreDe(m, ressource);
  if (la >= q - 1e-6) return { cadeau: { r: ressource, q }, aSonGout: true, dit: enClair(ressource, q) };
  if (aOffrir(m)) return { cadeau: { r: 'tapisserie', q: 1 }, aSonGout: true, dit: TAPISSERIE_DITE };
  if (rationsEnReserve(m, aDuFeu(m.etat)) >= PANIER + 1) return { cadeau: { r: 'panier', q: PANIER }, aSonGout: false, dit: 'un panier de vivres' };
  // Le bijou en dernier : jamais d'office quand un cadeau moins cher est là.
  const b = bijouSimple(m);
  if (b) return { cadeau: { r: b, q: 1 }, aSonGout: true, dit: unBijou(b) };
  return { raison: `Il te faut ${enClair(ressource, q)}, ou de quoi remplir un panier.` };
}
/** `bijou` : celui que l'on choisit d'offrir. Absent : ce que dit `cadeauPour`. */
export const offrirA = (recu: EtatJeu, id: string, bijou?: IdBijou): ResultatTache =>
  commander(recu, (m) => {
    const c = promis(m, id);
    if (!c) return { raison: PLUS_LA };
    const k = cadeauPour(m, c, bijou);
    if ('raison' in k) return k;
    if (k.cadeau.r === 'panier') servir(m, k.cadeau.q, aDuFeu(m.etat));
    else if (k.cadeau.r === 'tapisserie') { const t = aOffrir(m); m.sim.ranges = m.sim.ranges!.filter((x) => x !== t); }
    else {
      const { r, q } = k.cadeau;
      noter(m, 'utilise', r, q);
      prendreLibre(m, r, q);
    }
    plaire(m, c, estBijou(k.cadeau.r) ? COUR.bijoux[k.cadeau.r] : k.aSonGout ? COUR.aSonGout : COUR.offrir, { offert: m.sim.pas });
    return { avis: k.aSonGout ? `Tu offres à ${c.nom} ${k.dit} : c’est tout à fait à son goût.` : `Tu offres à ${c.nom} ${k.dit}. ${Il(c.sexe)} te remercie.` };
  });

// ───────────── La demande, les noces ─────────────

/** Ta maison : celle où tu dors, sinon la première couverte où l'on peut entrer. */
export function maMaison(m: Pick<Monde, 'sim' | 'etat'>): PlanMaison | undefined {
  const prises = maisonsPrises(m.etat);
  const bonnes = m.etat.maisons.filter((h) => estCouverte(m.etat, h) && aUnePorte(h) && !prises.has(h.id));
  const lit = joueurDe(m)?.lit;
  const ou = lit === undefined ? undefined : m.etat.meubles.find((x) => x.id === lit)?.maisonId;
  return bonnes.find((h) => h.id === ou) ?? bonnes[0];
}
const aLitPourDeux = (m: Pick<Monde, 'etat'>): boolean => m.etat.meubles.some((f) => MEUBLES[f.type]?.categorie === 'lit' && litPourDeux(m.etat, f.id) && estFait(m.etat, f.id));
/** Pourquoi l'on ne peut pas encore demander ; null : c'est possible, sans être sûr sous `COUR.sur`. */
export function refusDemande(m: Monde, c: Promis): string | null {
  const l = m.sim.lignee;
  if (l?.noces) return l.noces.avec === c.id ? 'C’est déjà oui.' : 'Tu as déjà promis ta main.';
  const refus = l?.cours?.[c.id]?.refus;
  const attend = refus === undefined ? 0 : Math.ceil(COUR.refus - (m.sim.pas - refus) / JOUR);
  if (attend > 0) return `Laisse-${c.sexe === 'femme' ? 'la' : 'le'} réfléchir : encore ${jours(attend)}.`;
  const tenue = refusDeTenue(m, regardDe(m, c));
  if (tenue) return tenue;
  if (barreDe(m, c) < COUR.oser) return 'Vous ne vous connaissez pas encore assez.';
  if (!maMaison(m)) return 'Il te faut une maison couverte, avec une porte.';
  const siens = m.sim.personnes.filter((p) => p.statut !== 'libre').length + (c.genre === 'gens' ? 0 : 1);
  if (!aLitPourDeux(m) && couchages(m.etat) < litsVoulus(m, siens)) return 'Il vous faut un lit pour deux, ou un lit de plus.';
  if (c.famille && villageDe(m.sim.familles).estime < COUR.estime) return `Les ${c.famille.nom} ne t’estiment pas assez : l’estime du village doit être à ${COUR.estime}.`;
  return null;
}
export const demanderEnMariage = (recu: EtatJeu, id: string): ResultatTache =>
  commander(recu, (m) => {
    const c = promis(m, id);
    if (!c) return { raison: PLUS_LA };
    const raison = refusDemande(m, c);
    if (raison) return { raison };
    deplaire(m, regardDe(m, c));
    const barre = barreDe(m, c);
    if (barre < COUR.sur && hacher(graineDe(m), graineTexte(id), Math.floor(m.jour), 6130) > (barre - COUR.oser) / (COUR.sur - COUR.oser)) {
      plaire(m, c, Math.min(0, COUR.apresRefus - barre), { refus: m.sim.pas });
      return { avis: `« Laisse-moi le temps », répond ${c.nom}. Rien n’est perdu : redemande dans ${jours(COUR.refus)}.` };
    }
    plaire(m, c, 0);
    ecrireLignee(m, { noces: { avec: id, pas: pasA(m, NOCES.choix[0], NOCES.heure) } });
    return { avis: `${c.nom} dit oui ! Choisis le jour des noces.` };
  });
/** Choisir le jour, tant qu'il n'est pas venu. */
export const fixerNoces = (recu: EtatJeu, dans: number): ResultatTache =>
  commander(recu, (m) => {
    const n = ligneeDe(m).noces;
    if (!n) return { raison: 'Aucune noce n’est prévue.' };
    if (!(NOCES.choix as readonly number[]).includes(dans)) return { raison: 'Choisis un des jours proposés.' };
    const c = promis(m, n.avec);
    const tenue = c ? refusDeTenue(m, regardDe(m, c)) : null;
    if (tenue) return { raison: tenue };
    if (c) deplaire(m, regardDe(m, c));
    ecrireLignee(m, { noces: { avec: n.avec, pas: pasA(m, dans, NOCES.heure), ...(n.vin && { vin: n.vin }) } });
    return { avis: `Les noces auront lieu dans ${jours(dans)}, à ${NOCES.heure} h.` };
  });
/** Le vin que l'on servira aux noces. On peut le choisir avant de l'avoir : s'il n'y en a pas assez pour tous le jour venu, on trinque à l'eau. */
export const choisirVinDesNoces = (recu: EtatJeu, choix: ChoixVin): ResultatTache =>
  commander(recu, (m) => {
    const n = ligneeDe(m).noces;
    if (!n) return { raison: 'Aucune noce n’est prévue.' };
    const { vin: _avant, ...reste } = n;
    ecrireLignee(m, { noces: { ...reste, ...(choix !== 'aucun' && { vin: choix }) } });
    return undefined;
  });
/** Qui vient à la noce : tes gens, et les familles du village. */
export const invitesDeLaNoce = (m: Pick<Monde, 'sim'>): number => m.sim.personnes.filter((p) => p.statut !== 'libre').length + (m.sim.familles?.familles ?? []).filter(vitIci).reduce((s, f) => s + f.membres.length, 0);

/** Une personne de plus dans la maison, avec son visage à elle. */
export function entrer(m: Monde, q: { nom: string; sexe: Sexe; ne: number; visage: number; metier: IdMetier; habilete: number }, plus: Partial<Personne>, id: string, ou?: Vec): Personne {
  const moi = joueurDe(m)!;
  const la = caseLibre(grille(m), { x: (ou ?? moi).x + 0.9, y: (ou ?? moi).y + 0.3 }) ?? moi;
  const p: Personne = { ...nouvellePersonne({ id, nom: q.nom, statut: 'solde', vocation: q.metier, metiers: { paysan: Math.min(0.7, q.habilete), [q.metier]: q.habilete }, x: la.x, y: la.y }), ...plus, vie: selonLAge({ ne: q.ne, sexe: q.sexe, visage: q.visage, ...plus.vie }, m.sim.pas) };
  ajouterA(m.sim.personnes, p);
  return p;
}
/** À partir de ce jour, l'âge de chacun est écrit, et compte. */
function inscrireLesAges(m: Monde): void {
  m.sim.personnes.forEach((p, i) => {
    if (p.statut === 'libre') return;
    const vie: Vie = selonLAge({ ...p.vie, ne: naissance(p, m.sim.pas) }, m.sim.pas);
    if (JSON.stringify(vie) !== JSON.stringify(p.vie)) mettre(m.sim.personnes, i, { ...p, vie });
  });
}
function marier(m: Monde, c: Promis, vin = 1): void {
  const moi = joueurDe(m)!;
  let dot = 0;
  let conjoint: Personne;
  if (c.personne) {
    // Il ou elle travaillait pour toi : plus de contrat, plus de salaire.
    const { contrat: _contrat, ...p } = m.sim.personnes.find((x) => x.id === c.id)!;
    conjoint = { ...p, parente: { ...p.parente, conjoint: ID_JOUEUR }, vie: { ...p.vie, sexe: c.sexe, aime: c.aime } };
    remplacer(m.sim.personnes, conjoint);
  } else {
    const x = c.membre!;
    if (c.famille) {
      const f = m.sim.familles!.familles.find((q) => q.id === c.famille!.id)!;
      dot = Math.floor(Math.min(f.bourse, Math.max(NOCES.dot[0], Math.min(NOCES.dot[1], f.bourse * NOCES.part))));
      const v = villageDe(m.sim.familles);
      m.sim.familles = { ...m.sim.familles!, familles: m.sim.familles!.familles.map((q) => (q.id === f.id ? { ...f, bourse: f.bourse - dot, membres: f.membres.filter((y) => y.id !== x.id) } : q)), village: { ...v, livre: { ...v.livre, piecesVersees: v.livre.piecesVersees + dot } } };
    } else {
      dot = ligneeDe(m).invite?.dot ?? 0;
      const v = m.sim.familles?.village;
      if (v) m.sim.familles = { ...m.sim.familles!, village: { ...v, livre: { ...v.livre, piecesVenues: v.livre.piecesVenues + dot } } };
      oublierDeLaLignee(m, 'invite');
    }
    conjoint = entrer(m, { nom: x.nom, sexe: x.sexe, ne: x.ne, visage: graineTexte(`${x.id}/${x.nom}`), metier: c.metier, habilete: SAVOIR.maitre }, { parente: { conjoint: ID_JOUEUR }, vie: { aime: c.aime } }, nouvelId(m, 'proche'));
  }
  m.sim.pieces += dot;
  remplacer(m.sim.personnes, { ...joueurDe(m)!, parente: { ...moi.parente, conjoint: conjoint.id } });
  inscrireLesAges(m);
  const table = fetesATable(m, maMaison(m)?.id);
  m.sim.personnes.forEach((p, i) => { if (p.statut !== 'libre') mettre(m.sim.personnes, i, { ...p, moral: Math.min(1, p.moral + NOCES.entrain * vin + table), besoins: { ...p.besoins, faim: 0 } }); });
  oublierDeLaLignee(m, 'cours', 'noces', 'promenade');
  ecrireLignee(m, { conjoint: conjoint.id, mariage: m.sim.pas, fete: { avec: conjoint.id, pas: m.sim.pas }, ...(maMaison(m) && { maisonId: maMaison(m)!.id }) });
  inscrireAuLivre(m, { quoi: 'mariage', qui: [ID_JOUEUR, conjoint.id], nom: `${c.nom}${c.famille ? ` ${c.famille.nom}` : ''}`, ...(dot && { n: dot }) });
}
/** L'heure approche : tout le monde vient devant ta porte. */
function appelerLaNoce(m: Monde, avec: string): void {
  const h = maMaison(m);
  const o = h && batiDe(h).portes[0];
  const g = grille(m);
  const centre = o ? { x: o.centre.x + o.normale.x * 2.2, y: o.centre.y + o.normale.y * 2.2 } : joueurDe(m)!;
  let k = 0;
  for (const p of [...m.sim.personnes]) {
    if (p.statut === 'libre' || p.etage !== undefined || p.perche || p.mene || p.activite.genre === 'dormir' || Math.hypot(p.x - centre.x, p.y - centre.y) > 60) continue;
    const place = p.id === ID_JOUEUR ? centre : p.id === avec ? { x: centre.x + 0.8, y: centre.y } : { x: centre.x + Math.cos(++k * 1.1) * 2.3, y: centre.y + Math.sin(k * 1.1) * 2.3 };
    const la = caseLibre(g, place);
    if (la) remplacer(m.sim.personnes, { ...p, ordres: [allerLa(m, la), ...p.ordres.filter((x) => x.genre !== 'aller')] });
  }
}
function tenirLesNoces(m: Monde): void {
  const { noces: n, fete } = ligneeDe(m);
  if (fete && m.sim.pas - fete.pas >= NOCES.duree * 60) oublierDeLaLignee(m, 'fete');
  if (!n) return;
  const c = promis(m, n.avec);
  if (!c) return void oublierDeLaLignee(m, 'noces');
  if (n.pas - m.sim.pas <= 60 && n.pas > m.sim.pas) appelerLaNoce(m, n.avec);
  if (m.sim.pas < n.pas) return;
  const feu = aDuFeu(m.etat);
  const rations = invitesDeLaNoce(m) * NOCES.rations;
  if (rationsEnReserve(m, feu) < rations) return ecrireLignee(m, { noces: { avec: n.avec, pas: n.pas + NOCES.attendre * JOUR, reculees: true, ...(n.vin && { vin: n.vin }) } });
  servir(m, rations, feu);
  marier(m, c, vinDeFete(m, invitesDeLaNoce(m), n.vin ?? 'aucun'));
}

// ───────────── Un parti par lettre ─────────────

export interface Parti { annee: number; membre: Membre; aime: Gout; dot: number; famille: string; reste: number }
/** La lettre de cette année, si elle est là et sans réponse. C'est une formule : rien n'est écrit tant qu'on n'a pas répondu. */
export function partiDeLAnnee(m: Pick<Monde, 'sim' | 'etat' | 'jour'>): Parti | null {
  const [l, moi, graine] = [m.sim.lignee, joueurDe(m), graineDe(m)];
  if (!moi || moi.parente?.conjoint || resteDeVeuvage(m) > 0 || l?.noces || l?.invite || (m.sim.richesse?.rang ?? 0) < PARTI.rang || (m.sim.familles?.village?.reputation ?? 50) < PARTI.reputation) return null;
  const annee = Math.floor(m.jour / 48);
  if (l?.partis?.[annee]) return null;
  const debut = entre(PARTI.jour, hacher(graine, annee, 6140));
  const jour = m.jour - annee * 48;
  if (jour < debut || jour >= debut + PARTI.attente) return null;
  const pas0 = m.sim.pas - Math.round((jour - debut) * JOUR);
  const mien = annees(naissance(moi, m.sim.pas), m.sim.pas);
  const autre: Sexe = sexeDe(moi) === 'homme' ? 'femme' : 'homme';
  const sexe = hacher(graine, annee, 6141) < PARTI.meme ? sexeDe(moi) : autre;
  const age = Math.max(AGES_VIE.adulte, mien - 5 + Math.floor(hacher(graine, annee, 6142) * 8));
  const noms = PRENOMS_VIE[sexe];
  const metiers = METIERS_ENFANT;
  const id = `parti-${annee}`;
  return {
    annee, aime: goutDe(graine, id), dot: Math.round(entre(NOCES.lettre, hacher(graine, annee, 6143)) / 10) * 10, famille: NOMS_FAMILLES[Math.floor(hacher(graine, annee, 6144) * NOMS_FAMILLES.length)]!, reste: Math.ceil(debut + PARTI.attente - jour),
    membre: { id, nom: noms[Math.floor(hacher(graine, annee, 6145) * noms.length)]!, sexe, ne: pas0 - Math.round((age + 0.5) * PAS_PAR_AN), metier: metiers[Math.floor(hacher(graine, annee, 6146) * metiers.length)]! },
  };
}
export const repondreAuParti = (recu: EtatJeu, oui: boolean): ResultatTache =>
  commander(recu, (m) => {
    const p = partiDeLAnnee(m);
    if (!p) return { raison: 'Cette lettre n’attend plus de réponse.' };
    if (!oui) { ecrireLignee(m, { partis: { ...ligneeDe(m).partis, [p.annee]: 'refuse' } }); return { avis: 'Tu as répondu, poliment, que non.' }; }
    const h = maMaison(m);
    if (!h) return { raison: 'Il te faut d’abord une maison couverte, avec une porte, pour recevoir.' };
    const o = batiDe(h).portes[0]!;
    const devant = caseLibre(grille(m), { x: o.centre.x + o.normale.x * 2, y: o.centre.y + o.normale.y * 2 }) ?? o.centre;
    const entree = trouverEntree(m, devant);
    const points = entree && marcher(m, entree, { ...devant, portee: 1 });
    if (!points || points.length < 2) return { raison: 'Aucun chemin ne mène chez toi depuis le bord du pays.' };
    deplaire(m, egal(m, p.membre.id, p.membre.nom));
    const depuis = pasA(m, m.heure < 7 ? 0 : 1, 7);
    const cote = { x: o.centre.x - o.normale.x * 0.9, y: o.centre.y - o.normale.y * 0.9 };
    ecrireLignee(m, { partis: { ...ligneeDe(m).partis, [p.annee]: 'invite' }, invite: { membre: p.membre, aime: p.aime, dot: p.dot, etape: 'vient', depuis, trajet: { points, depuis, fin: depuis + Math.ceil(longueurDe(points) / PAR_MINUTE) }, coin: [points.at(-1)!, o.centre, cote, centreDeGravite([contoursMonde(h)[0]!])] } });
    return { avis: `${p.membre.nom} se met en route demain matin, et restera ${jours(PARTI.sejour)}.` };
  });
function tenirLInvite(m: Monde): void {
  const { invite: i, noces } = ligneeDe(m);
  if (!i) return;
  const { pas } = m.sim;
  if (i.etape === 'vient' && pas >= i.trajet.fin) return ecrireLignee(m, { invite: { ...i, etape: 'la', depuis: i.trajet.fin } });
  // On ne part pas quand l'orage menace, ni tant qu'on n'est pas ressorti de l'abri.
  const orage = i.etape === 'la' ? heuresDAbri(m) : null;
  const retenu = !!orage && m.heure >= orage[0] - 1 && m.heure < orage[1] + 0.5;
  if (i.etape === 'la' && noces?.avec !== i.membre.id && pas - i.depuis >= PARTI.sejour * JOUR && m.heure >= 8 && m.heure < 18 && !retenu) {
    const points = [...i.trajet.points].reverse();
    return ecrireLignee(m, { invite: { ...i, etape: 'repart', depuis: pas, trajet: { points, depuis: pas, fin: pas + Math.ceil(longueurDe(points) / PAR_MINUTE) } } });
  }
  if (i.etape === 'repart' && pas >= i.trajet.fin) oublierDeLaLignee(m, 'invite');
}

// ───────────── Les enfants ─────────────

const parentsDe = (m: Pick<Monde, 'sim'>): Personne[] => { const moi = joueurDe(m); const c = m.sim.personnes.find((p) => p.id === moi?.parente?.conjoint); return [moi, c].flatMap((p) => p ?? []); };
/** La mère, si l'un des deux peut porter un enfant ; undefined : deux hommes, deux femmes, ou seul. */
export const mereDe = (m: Pick<Monde, 'sim'>): Personne | undefined => { const l = parentsDe(m); return l.length === 2 && sexeDe(l[0]!) !== sexeDe(l[1]!) ? l.find((p) => sexeDe(p) === 'femme') : undefined; };
/** Tous tes enfants, petits et grands. */
export const nombreDEnfants = (m: Pick<Monde, 'sim'>): number => (m.sim.lignee?.enfants ?? []).filter((e) => e.parents?.includes(ID_JOUEUR)).length + m.sim.personnes.filter((p) => p.parente?.parents?.includes(ID_JOUEUR)).length;
function refusBouche(m: Monde): string | null {
  const l = ligneeDe(m);
  if (l.naissance) return 'Un enfant est déjà souhaité.';
  if (l.adoption !== undefined) return 'Un enfant est déjà en route.';
  if (nombreDEnfants(m) >= NAISSANCE.auPlus) return `Ta maison a déjà ${NAISSANCE.auPlus} enfants.`;
  if (!maMaison(m)) return 'Il faut une maison couverte, avec une porte.';
  const siens = m.sim.personnes.filter((p) => p.statut !== 'libre').length;
  if (couchages(m.etat) < litsVoulus(m, siens)) return 'Il manque déjà un lit dans ta maison.';
  const v = joursDeNourriture(vue(m));
  return v < NAISSANCE.vivres ? `Il faut ${NAISSANCE.vivres} jours de vivres pour tous ; tu en as ${Math.floor(v)}.` : null;
}
export function refusSouhait(m: Monde): string | null {
  if (parentsDe(m).length < 2) return 'Il faut d’abord te marier.';
  const mere = mereDe(m);
  if (!mere) return 'Vous pouvez adopter un enfant.';
  const age = annees(naissance(mere, m.sim.pas), m.sim.pas + NAISSANCE.attente[1] * JOUR);
  if (age < NAISSANCE.mere[0] || age > NAISSANCE.mere[1]) return age > NAISSANCE.mere[1] ? 'L’âge d’avoir un enfant est passé : vous pouvez adopter.' : 'Vous êtes encore trop jeunes.';
  return refusBouche(m);
}
export function refusAdopter(m: Monde): string | null {
  const moi = joueurDe(m)!;
  return annees(naissance(moi, m.sim.pas), m.sim.pas) < ADOPTER.age ? `On adopte à partir de ${ADOPTER.age} ans.` : refusBouche(m);
}
/** « Souhaiter un enfant ». Il naîtra dans un an environ, et deux ans au moins après le dernier. */
export const souhaiterUnEnfant = (recu: EtatJeu): ResultatTache =>
  commander(recu, (m) => {
    const raison = refusSouhait(m);
    if (raison) return { raison };
    const l = ligneeDe(m);
    const dernier = Math.max(-Infinity, ...l.livre.filter((x) => x.quoi === 'naissance').map((x) => x.pas));
    const pas = Math.max(m.sim.pas + entre(NAISSANCE.attente, hacher(graineDe(m), l.nes, 6150)) * JOUR, dernier + NAISSANCE.ecart * JOUR);
    ecrireLignee(m, { naissance: { depuis: m.sim.pas, pas: pas - (pas % JOUR) + ((pasA(m, 0, 3) % JOUR) + JOUR) % JOUR } });
    return { avis: 'C’est dit. Un enfant viendra peut-être dans un an environ.' };
  });
export const NAISSANCE_ANNONCEE = NAISSANCE.annonce * JOUR;
export const neplusSouhaiter = (recu: EtatJeu): ResultatTache =>
  commander(recu, (m) => {
    const n = ligneeDe(m).naissance;
    if (!n || n.pas - m.sim.pas <= NAISSANCE_ANNONCEE) return { raison: n ? 'L’enfant est déjà attendu.' : 'Aucun enfant n’est souhaité.' };
    oublierDeLaLignee(m, 'naissance');
    return { avis: 'C’est noté : pas d’enfant pour le moment.' };
  });
export const adopter = (recu: EtatJeu): ResultatTache =>
  commander(recu, (m) => {
    const raison = refusAdopter(m);
    if (raison) return { raison };
    ecrireLignee(m, { adoption: pasA(m, 1, 10) });
    return { avis: 'Un enfant sans parents t’est confié : il arrive demain matin.' };
  });
/** Un prénom que personne ne porte encore dans la maison. */
export function prenomAuHasard(m: Pick<Monde, 'sim' | 'etat'>, sexe: Sexe, essai: number): string {
  const pris = new Set([...m.sim.personnes.map((p) => p.nom), ...(m.sim.lignee?.enfants ?? []).map((e) => e.nom)]);
  const l = PRENOMS_VIE[sexe].filter((x) => !pris.has(x));
  return l[Math.floor(hacher(graineDe(m), essai, 6160) * l.length)] ?? PRENOMS_VIE[sexe][0]!;
}
function nouvelEnfant(m: Monde, age: number, adopte: boolean): void {
  const l = ligneeDe(m);
  const n = l.nes + 1;
  const g = graineDe(m);
  const sexe: Sexe = hacher(g, n, 6151) < 0.5 ? 'femme' : 'homme';
  const parents = parentsDe(m);
  const visages = parents.map((p) => p.vie?.visage ?? graineTexte(p.id));
  const depart = Math.floor(hacher(g, n, 6152) * 1e6);
  const h = hacher(g, n, 6153);
  const enfant: Enfant = {
    id: `enfant-${n}`, nom: prenomAuHasard(m, sexe, n), sexe, ne: m.sim.pas - Math.round(age * PAS_PAR_AN), parents: parents.map((p) => p.id),
    visage: adopte || visages.length < 2 ? depart : hacher(g, n, 6154) < 0.5 ? graineRessemblante(visages[0]!, visages[1]!, depart) : graineRessemblante(visages[1]!, visages[0]!, depart),
    ...(h < NAISSANCE.doue && { doue: METIERS_ENFANT[Math.floor((h / NAISSANCE.doue) * METIERS_ENFANT.length)]! }), ...(adopte && { adopte: true as const }), aNommer: true,
  };
  ecrireLignee(m, { nes: n, enfants: [...l.enfants, enfant].sort((a, b) => a.ne - b.ne), ...(maMaison(m) && { maisonId: maMaison(m)!.id }) });
  inscrireLesAges(m);
  inscrireAuLivre(m, { quoi: adopte ? 'adoption' : 'naissance', qui: [enfant.id], nom: enfant.nom, ...(sexe === 'femme' && { mot: 'e' }), ...(adopte && { n: Math.floor(age) }) });
  refaireLesChemins(m);
}
/** À huit ans, il entre dans la liste de tes gens, sous le même identifiant : il mange, dort et aide comme eux. */
function grandir(m: Monde): void {
  for (const e of ligneeDe(m).enfants) {
    if (annees(e.ne, m.sim.pas) < AGES_VIE.personne) continue;
    const c = ligneeDe(m).chemins;
    ecrireLignee(m, { enfants: ligneeDe(m).enfants.filter((x) => x.id !== e.id) });
    entrer(m, { nom: e.nom, sexe: e.sexe, ne: e.ne, visage: e.visage, metier: 'paysan', habilete: SAVOIR.debut }, { parente: { parents: e.parents ?? [ID_JOUEUR] }, vie: { ...(e.doue && { doue: e.doue }), ...(e.adopte && { adopte: true as const }) } }, e.id, c?.['sol']?.at(-1));
    inscrireAuLivre(m, { quoi: 'aide', qui: [e.id], nom: e.nom });
  }
}
/** Qui, chez toi, sait assez ce métier pour l'apprendre à un jeune. Son parent d'abord. */
export function maitreDe(m: Pick<Monde, 'sim'>, p: Personne, metier: IdMetier): Personne | undefined {
  const l = m.sim.personnes.filter((q) => q.id !== p.id && q.statut !== 'libre' && (q.vie?.ne === undefined || annees(q.vie.ne, m.sim.pas) >= AGES_VIE.adulte) && (q.metiers[metier] ?? 0) >= SAVOIR.enseigne);
  return l.find((q) => p.parente?.parents?.includes(q.id)) ?? l[0];
}
/** Chaque nuit, de douze à dix-huit ans : il en sait un peu plus. À dix-huit ans, le métier est le sien. */
function apprendreChaqueNuit(m: Monde): void {
  m.sim.personnes.forEach((p, i) => {
    const v = p.vie;
    if (!p.parente?.parents?.length || p.statut === 'joueur' || v?.ne === undefined) return;
    const age = annees(v.ne, m.sim.pas);
    let q = p;
    if (v.apprend && age < AGES_VIE.adulte) {
      const [maitre, doue] = [maitreDe(m, p, v.apprend), v.doue === v.apprend];
      const cible = (maitre ? (doue ? SAVOIR.doue : SAVOIR.maitre) : doue ? SAVOIR.doueSeul : SAVOIR.seul) + ETUDE.enfant * etudeDe(m, p);
      const reste = Math.max(1, (v.ne + AGES_VIE.adulte * PAS_PAR_AN - m.sim.pas) / JOUR);
      const h = p.metiers[v.apprend] ?? SAVOIR.debut;
      q = { ...q, metiers: { ...q.metiers, [v.apprend]: h + Math.max(0, cible - h) / reste } };
    }
    if (age >= AGES_VIE.adulte && !ligneeDe(m).livre.some((x) => x.quoi === 'metier' && x.qui?.[0] === p.id)) {
      const metier = v.apprend ?? 'paysan';
      const { apprend: _a, ...vie } = v;
      q = { ...q, vocation: metier, vie, metiers: { ...q.metiers, [metier]: Math.max(q.metiers[metier] ?? 0, SAVOIR.seul) } };
      inscrireAuLivre(m, { quoi: 'metier', qui: [p.id], nom: p.nom, mot: metier });
    }
    if (q !== p) mettre(m.sim.personnes, i, q);
  });
}
/** « Thomas a douze ans. Que va-t-il apprendre ? » On peut changer d'avis : il repart alors du début. */
export const choisirMetierEnfant = (recu: EtatJeu, id: string, metier: IdMetier): ResultatTache =>
  commander(recu, (m) => {
    const p = m.sim.personnes.find((x) => x.id === id);
    const age = p?.vie?.ne === undefined ? 0 : annees(p.vie.ne, m.sim.pas);
    if (!p?.parente?.parents?.length || p.statut === 'joueur') return { raison: 'Ce n’est pas un de tes enfants.' };
    if (age < AGES_VIE.apprend || age >= AGES_VIE.adulte) return { raison: age < AGES_VIE.apprend ? 'On apprend un métier à partir de douze ans.' : `${p.nom} a déjà son métier.` };
    if (!METIERS_ENFANT.includes(metier)) return { raison: 'Ce métier ne s’apprend pas ici.' };
    if (p.vie!.apprend === metier) return undefined;
    remplacer(m.sim.personnes, { ...p, vie: { ...p.vie, apprend: metier }, metiers: { ...p.metiers, [metier]: Math.min(p.metiers[metier] ?? SAVOIR.debut, SAVOIR.debut) } });
    inscrireAuLivre(m, { quoi: 'apprend', qui: [id], nom: p.nom, mot: metier });
    const maitre = maitreDe(m, p, metier);
    return { avis: maitre ? `${p.nom} apprend le métier ${de(metierPour(metier, p))} ${maitre.id === ID_JOUEUR ? 'à tes côtés' : `auprès de ${maitre.nom}`}.` : `${p.nom} apprend le métier ${de(metierPour(metier, p))}, sans maître : ce sera plus lent.` };
  });
/** Une demi-ration par jour et par petit, au souper. */
function nourrirLesPetits(m: Monde): void {
  const n = bouchesDesPetits(m.sim);
  if (!n) return;
  const manque = servir(m, n, aDuFeu(m.etat));
  if (manque > 1e-6) ecrireLignee(m, { faim: (ligneeDe(m).faim ?? 0) + 1 });
  else if (ligneeDe(m).faim) oublierDeLaLignee(m, 'faim');
}
/** Les chemins des petits, cherchés une fois par nuit, comme ceux d'une famille. Les lits des grands ne sont pas pour eux. */
function refaireLesChemins(m: Monde): void {
  const l = ligneeDe(m);
  if (!l.enfants.length) { if (l.chemins) oublierDeLaLignee(m, 'chemins'); return; }
  const h = maMaison(m);
  if (!h) return;
  const pris = new Set(m.sim.personnes.flatMap((p) => p.lit ?? []));
  ecrireLignee(m, { maisonId: h.id });
  ecrireLignee(m, { chemins: cheminsDe(m, maisonnee(vue(m))!, (id) => !pris.has(id)) });
}

// ───────────── Les noms ─────────────

const propre = (nom: string): string => nom.replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, LONGUEUR_NOM);
export const nommerMaison = (recu: EtatJeu, nom: string): ResultatTache =>
  commander(recu, (m) => {
    const n = propre(nom).replace(/^maison (de |d’|d')?/i, '');
    if (!n) return { raison: 'Écris un nom.' };
    const premier = ligneeDe(m).nom === undefined;
    ecrireLignee(m, { nom: n.charAt(0).toUpperCase() + n.slice(1) });
    if (premier) inscrireAuLivre(m, { quoi: 'nom', nom: ligneeDe(m).nom! });
    return undefined;
  });
/** Renommer quelqu'un à toi : toi, ton conjoint, un enfant, un ouvrier. Son visage et ses ordres ne changent pas. */
export const renommer = (recu: EtatJeu, id: string, nom: string): ResultatTache =>
  commander(recu, (m) => {
    const n = propre(nom);
    if (!n) return { raison: 'Écris un prénom.' };
    const petit = m.sim.lignee?.enfants.find((e) => e.id === id);
    if (petit) {
      const { aNommer: _a, ...e } = petit;
      ecrireLignee(m, { enfants: ligneeDe(m).enfants.map((x) => (x.id === id ? { ...e, nom: n } : x)), livre: ligneeDe(m).livre.map((x) => ((x.quoi === 'naissance' || x.quoi === 'adoption') && x.qui?.[0] === id ? { ...x, nom: n } : x)) });
      return undefined;
    }
    const p = m.sim.personnes.find((x) => x.id === id);
    if (!p || p.statut === 'libre') return { raison: 'Cette personne garde son nom.' };
    // On savait son sexe à son prénom : c'est écrit avant d'en changer.
    remplacer(m.sim.personnes, { ...p, nom: n, vie: { ...p.vie, sexe: sexeDe(p) } });
    return undefined;
  });
/** « Homme ou femme », dans ta propre fiche. Pas une fois marié : l'arbre en dépend. */
export const choisirSexe = (recu: EtatJeu, sexe: Sexe): ResultatTache =>
  commander(recu, (m) => {
    const moi = joueurDe(m);
    if (!moi) return { raison: 'Tu n’es pas encore là.' };
    if (moi.parente?.conjoint) return { raison: 'Cela ne se change plus, une fois marié.' };
    remplacer(m.sim.personnes, { ...moi, vie: { ...moi.vie, sexe } });
    return undefined;
  });

// ───────────── Les couleurs ─────────────

/** Pourquoi l'on ne choisit pas encore ses couleurs ; null : on peut. */
export const refusCouleurs = (sim: Pick<Monde['sim'], 'richesse'>): string | null => ((sim.richesse?.rang ?? 0) >= RANG_COULEURS ? null : 'Tu choisiras tes couleurs en devenant paysan libre.');
export const choisirCouleurs = (recu: EtatJeu, c: Couleurs): ResultatTache =>
  commander(recu, (m) => {
    const raison = refusCouleurs(m.sim);
    if (raison) return { raison };
    if (!Object.hasOwn(TEINTES, c.a) || !Object.hasOwn(TEINTES, c.b) || !Object.hasOwn(DESSINS_FANION, c.dessin)) return { raison: 'Choisis deux couleurs et un dessin.' };
    if (c.a === c.b && c.dessin !== 'uni') return { raison: 'Prends deux couleurs différentes.' };
    const premieres = ligneeDe(m).couleurs === undefined;
    ecrireLignee(m, { couleurs: { a: c.a, b: c.b, dessin: c.dessin } });
    if (premieres) inscrireAuLivre(m, { quoi: 'couleurs', mot: `${TEINTES[c.a].nom.toLowerCase()} et ${TEINTES[c.b].nom.toLowerCase()}` });
    return { avis: 'Voilà tes couleurs : sur ton fanion, à tes portes, et sur l’habit de tes gens.' };
  });

// ───────────── Le temps ─────────────

/** Ce que la chronique remarque : un niveau, une grande maison, un puits, une mine, un four. */
function regarderLeDomaine(m: Monde): void {
  const l = ligneeDe(m);
  const e = vue(m);
  const surface = (h: PlanMaison): number => h.pieces.reduce((s, p) => { const c = p.contour; return s + Math.abs(c.reduce((a, q, i) => { const r = c[(i + 1) % c.length]!; return a + q.x * r.y - r.x * q.y; }, 0)) / 2; }, 0);
  const vu = {
    niveau: m.sim.richesse?.niveau ?? 0, maisons: e.maisons.filter((h) => estCouverte(e, h) && !m.sim.chantiers.some((c) => c.id === h.id) && surface(h) >= 60).map((h) => h.id),
    puits: e.exterieurs.filter((x) => x.type === 'puits' && estFait(e, x.id)).length, mine: !!m.sim.montagne?.creusees.length, fours: e.exterieurs.filter((x) => (x.type === 'bas_fourneau' || x.type === 'four_fondeur') && estFait(e, x.id)).length,
  };
  if (l.vu && JSON.stringify(l.vu) === JSON.stringify(vu)) return;
  if (l.vu) {
    if (vu.niveau > l.vu.niveau) inscrireAuLivre(m, { quoi: 'niveau', n: vu.niveau });
    for (const id of vu.maisons) if (!l.vu.maisons.includes(id)) inscrireAuLivre(m, { quoi: 'maison', n: Math.round(surface(e.maisons.find((h) => h.id === id)!)) });
    if (vu.puits > l.vu.puits) inscrireAuLivre(m, { quoi: 'puits' });
    if (vu.mine && !l.vu.mine) inscrireAuLivre(m, { quoi: 'mine' });
    if (vu.fours > l.vu.fours) inscrireAuLivre(m, { quoi: 'four' });
  }
  ecrireLignee(m, { vu });
}
/** Une fois par heure (`temps.ts`), et seulement si `simulation.lignee` existe. */
export function tenirLignee(m: Monde): void {
  const heure = Math.floor(m.heure);
  if (ligneeDe(m).rentre && m.sim.pas - ligneeDe(m).rentre!.pas > 6 * 60) oublierDeLaLignee(m, 'rentre');
  tenirLInvite(m);
  tenirLesNoces(m);
  const l = ligneeDe(m);
  if (l.adoption !== undefined && m.sim.pas >= l.adoption) {
    oublierDeLaLignee(m, 'adoption');
    nouvelEnfant(m, ADOPTER.enfant[0] + 0.3 + Math.floor(hacher(graineDe(m), l.nes, 6155) * (ADOPTER.enfant[1] - ADOPTER.enfant[0] + 1)), true);
  }
  if (!familleFondee(ligneeDe(m))) return;
  tenirLesPierres(m);
  tenirLesMalades(m);
  if (heure === 19) nourrirLesPetits(m);
  if (heure !== 3) return;
  const n = ligneeDe(m).naissance;
  const mere = n && mereDe(m);
  if (n && mere && mere.id !== ID_JOUEUR && n.pas - m.sim.pas <= NAISSANCE.repos[0] * JOUR && (mere.vie?.repos ?? 0) < m.sim.pas) remplacer(m.sim.personnes, { ...mere, vie: { ...mere.vie, repos: n.pas + NAISSANCE.repos[1] * JOUR } });
  if (n && m.sim.pas >= n.pas - 60) {
    oublierDeLaLignee(m, 'naissance');
    if (mere) nouvelEnfant(m, 0, false);
  }
  inscrireLesAges(m);
  grandir(m);
  apprendreChaqueNuit(m);
  tenirLesFins(m);
  tenirLesLignees(m);
  refaireLesChemins(m);
  regarderLeDomaine(m);
}
export { MAISONNEE, estFemme, ageDePersonne };
