import type { EtatJeu } from '../jeu/contrat';
import { type Case, agrandirTerrain, devisTerrain, jourDe, prixCase, prixZone } from '../modele';
import { hacher } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import { arrive, chercherChemin } from './chemin';
import type { BatiMaison, Lettre, Personne } from './contrat';
import { ID_JOUEUR, LETTRES_SUIVANTES, MESSAGER, PREMIER_BON } from './donnees/depart';
import { guesOuverts } from '../carte/gues';
import { portes } from './portes';
import { coutCase, coutSurPlace, pointCase } from './grille';
import { type Monde, DT, MINUTES_JOUR, grille, nouvelId, quantite, vue } from './monde';

/**
 * Le messager du seigneur et ses lettres. Une vraie personne : elle entre dans le pays à pied, rejoint le joueur, lui remet sa lettre et repart.
 * Trois lettres : le bon de terrain, puis la première moisson et la première maison. Les nouvelles, commandes et impôts prendront le même chemin (`Lettre.genre`).
 */

/** La lettre à porter, s'il y en a une : jamais deux à la fois, et le bon de terrain d'abord. */
function prochaineLettre(m: Monde): Pick<Lettre, 'genre' | 'surface'> | null {
  const { lettres, pas } = m.sim;
  if (!lettres.length) return pas >= PREMIER_BON.jour * MINUTES_JOUR ? { genre: 'bon_terrain', surface: PREMIER_BON.surface } : null;
  if (lettres.some((l) => l.recue === undefined || pas - l.recue < LETTRES_SUIVANTES.ecart * MINUTES_JOUR)) return null;
  const neuve = (genre: Lettre['genre']): boolean => !lettres.some((l) => l.genre === genre);
  // La paille ne vient que du blé moissonné.
  if (neuve('moisson') && quantite(m.sim.bilan.recolte, 'paille') >= 1) return { genre: 'moisson', surface: LETTRES_SUIVANTES.moisson };
  if (neuve('maison') && m.sim.batis?.some((b) => aBatiSoiMeme(m, b))) return { genre: 'maison', surface: LETTRES_SUIVANTES.maison };
  return null;
}
/** Une maison finie, et non reçue toute faite d'un palier où bâtir était gratuit. */
const aBatiSoiMeme = (m: Monde, b: BatiMaison): boolean =>
  m.etat.maisons.some((h) => h.id === b.id) && !m.sim.chantiers.some((c) => c.id === b.id) && Object.entries(b.postes).some(([k, q]) => k.startsWith('toit/') && q - (b.offerts?.[k] ?? 0) > 0.01);

/** Une fois par heure : est-ce le moment d'envoyer quelqu'un ? */
export function envoyerMessager(m: Monde): void {
  if (m.heure < PREMIER_BON.heure || m.heure > PREMIER_BON.heure + 8) return;
  const suite = prochaineLettre(m);
  if (!suite) return;
  const joueur = m.sim.personnes.find((p) => p.id === ID_JOUEUR);
  if (!joueur) return;
  const lettre: Lettre = { id: nouvelId(m, 'lettre'), ...suite };
  const entree = trouverEntree(m, joueur);
  m.sim.lettres = [...m.sim.lettres, lettre];
  // Une île sans accès : la lettre arrive par un pêcheur, sans qu'on voie personne.
  if (!entree) return remettre(m, lettre.id);
  m.sim.personnes.push({
    id: nouvelId(m, 'messager'), nom: MESSAGER.nom, statut: 'libre', vocation: 'copiste', ordres: [], consignes: [], autonome: false, x: entree.x, y: entree.y, metiers: {}, porte: {},
    besoins: { faim: 0, sommeil: 0, froid: 0, repos: 0 }, moral: 1, regime: [], sante: 1, activite: { genre: 'se_deplacer', etape: 'aller' }, chemin: [],
    visite: { lettreId: lettre.id, etape: 'aller', sortie: entree, depuis: m.sim.pas },
  });
}
/** Par où entrer : le bord du pays s'il est proche, sinon un point éloigné d'où l'on peut venir à pied. */
function trouverEntree(m: Monde, vers: Vec): Vec | null {
  const g = grille(m);
  const but = { x: vers.x, y: vers.y, portee: 2.5 };
  for (const rayon of [MESSAGER.distance, MESSAGER.distance * 0.65, MESSAGER.distance * 0.35]) {
    let essais = 0;
    for (let k = 0; k < 24 && essais < 3; k++) {
      const a = 2 * Math.PI * hacher(m.etat.carte!.graine, k, rayon, 77);
      const borne = (v: number): number => Math.max(0, Math.min(g.cote - 1, Math.floor(v)));
      const [x, y] = [borne(vers.x + Math.cos(a) * rayon), borne(vers.y + Math.sin(a) * rayon)];
      if (!coutCase(g, x, y)) continue;
      const p = pointCase(g, x, y);
      const r = chercherChemin(g, p, but);
      if (r.cases) essais++;
      if (r.points?.length) return p;
    }
  }
  return null;
}
function remettre(m: Monde, id: string): void {
  const l = m.sim.lettres.find((x) => x.id === id);
  if (!l || l.recue !== undefined) return;
  m.sim.lettres = m.sim.lettres.map((x) => (x === l ? { ...l, recue: m.sim.pas } : x));
  m.sim.terrainOffert += l.surface;
}

/** Une minute de la visite. Rend la personne, ou null quand elle a quitté le pays. `avancer` la fait marcher d'une minute. */
export function visiter(m: Monde, p: Personne, avancer: (p: Personne) => Personne): Personne | null {
  const v = p.visite!;
  const g = grille(m);
  const joueur = m.sim.personnes.find((q) => q.id === ID_JOUEUR);
  const but = v.etape === 'aller' && joueur ? { x: joueur.x, y: joueur.y, portee: 2.5 } : { ...v.sortie, portee: 1.5 };
  if (arrive(g, p, but) || (v.etape === 'aller' && (m.sim.pas - v.depuis) * DT > MESSAGER.patience)) {
    if (v.etape === 'repartir') return null;
    remettre(m, v.lettreId);
    return { ...p, chemin: [], visite: { ...v, etape: 'repartir', depuis: m.sim.pas } };
  }
  // Il s'en va aussi s'il ne trouve plus la sortie.
  if (v.etape === 'repartir' && (m.sim.pas - v.depuis) * DT > MESSAGER.patience) return null;
  const fin = p.chemin[p.chemin.length - 1];
  // Le joueur a bougé : nouveau chemin.
  if (fin && Math.hypot(fin.x - but.x, fin.y - but.y) < 8 && coutSurPlace(g, p)) return avancer(p);
  if (m.budget <= 0) return p;
  const etat = vue(m);
  const r = chercherChemin(g, p, but, (porte) => portes().peutPasser(etat, p.id, porte, m.heure), m.climat.neige, { gues: guesOuverts(m.climat) });
  m.budget -= r.cases;
  return { ...p, chemin: r.points ?? [] };
}

// ───────────── Lire son courrier ─────────────

export interface LettreLue {
  id: string;
  de: string;
  titre: string;
  /** Paragraphes. */
  texte: readonly string[];
  /** Mètres carrés offerts, pour un bon de terrain. */
  surface?: number;
  lue: boolean;
  /** Jour de la partie où elle a été remise. */
  jour: number;
}
const bon = (l: Lettre): string[] => (l.surface ? [`Avec cette lettre, prends ${l.surface} mètres carrés de terre de plus, sans rien payer.`] : []);
const TEXTES: Readonly<Record<Lettre['genre'], (l: Lettre) => { titre: string; texte: string[] }>> = {
  bon_terrain: (l) => ({
    titre: 'Bon de terrain',
    texte: [
      'À toi qui viens de t’établir sur mes terres, salut.',
      `On m’a dit ton courage. Par cette lettre, je te donne le droit de prendre ${l.surface} mètres carrés de terre, sans rien payer.`,
      'Choisis-les où tu veux, à côté de ce que tu possèdes déjà : un champ, un coin de bois, un bord de rivière. Ce droit est à toi et ne se perd pas.',
      'Fais vivre ce pays, et tu auras d’autres nouvelles de moi.',
    ],
  }),
  moisson: (l) => ({
    titre: 'Ta première moisson',
    texte: [
      'À toi qui as fauché ton premier blé, salut.',
      'Mes gens ont vu les gerbes debout dans ton champ. Là où il n’y avait que de l’herbe, il y a maintenant du grain : c’est ainsi qu’un pays commence.',
      ...bon(l),
      'Garde une part de ta récolte pour l’hiver. La terre dort longtemps, et la faim ne dort pas.',
    ],
  }),
  maison: (l) => ({
    titre: 'Ta première maison',
    texte: [
      'À toi qui as maintenant un toit, salut.',
      'On me dit que ta maison est debout, et que tu l’as bâtie de tes mains. Celui qui bâtit a choisi de rester : désormais, tu es d’ici.',
      ...bon(l),
      'Tiens ton feu allumé. D’autres verront ta fumée de loin, et viendront peut-être s’établir près de toi.',
    ],
  }),
};
/** Les lettres reçues, de la plus récente à la plus ancienne. */
export const lettres = (etat: EtatJeu): LettreLue[] =>
  (etat.simulation?.lettres ?? [])
    .filter((l) => l.recue !== undefined)
    .map((l): LettreLue => ({ id: l.id, de: 'Le seigneur du pays', ...TEXTES[l.genre](l), ...(l.surface > 0 && { surface: l.surface }), lue: !!l.lue, jour: Math.floor(jourDe(etat) - (etat.simulation!.pas - l.recue!) / MINUTES_JOUR + 1e-6) }))
    .reverse();

// ───────────── Le terrain ─────────────

export interface DevisAchat {
  acceptees: Case[];
  refusees: Case[];
  /** Mètres carrés payés par le bon, et ce qu'il en resterait. */
  offerts: number;
  resteDuBon: number;
  /** Pièces à payer pour le reste, et si l'on en a assez. */
  pieces: number;
  assez: boolean;
  raison?: string;
}
/** Ce que coûteraient des cases peintes : d'abord sur les bons (les plus chères), le reste en pièces. */
export function devisAchat(etat: EtatJeu, cases: Iterable<Case>): DevisAchat {
  const d = devisTerrain(etat, cases);
  const bon = Math.floor(etat.simulation?.terrainOffert ?? 0);
  const tri = d.acceptees.map((c) => ({ c, prix: prixCase(etat, c.x, c.y) })).sort((a, b) => b.prix - a.prix);
  const offerts = Math.min(bon, tri.length);
  const pieces = etat.simulation ? prixZone(etat, tri.slice(offerts).map((x) => x.c)) : 0;
  const assez = pieces <= (etat.simulation?.pieces ?? 0);
  return {
    acceptees: d.acceptees, refusees: d.refusees, offerts, resteDuBon: bon - offerts, pieces, assez,
    ...(!assez ? { raison: `Il te manque ${pieces - Math.floor(etat.simulation!.pieces)} pièces pour tout ce terrain.` } : d.raison && { raison: d.raison }),
  };
}
/** Achète des cases, à la place de `agrandirTerrain`. Refusé en bloc si l'on n'a pas de quoi payer. */
export function acheterTerrain(etat: EtatJeu, cases: Iterable<Case>): ReturnType<typeof agrandirTerrain> {
  const liste = [...cases];
  const d = devisAchat(etat, liste);
  if (!d.assez) return { ok: false, raison: d.raison! };
  const r = agrandirTerrain(etat, liste);
  if (!r.ok || !r.etat.simulation || r.etat === etat) return r;
  const { simulation } = r.etat;
  return { ...r, etat: { ...r.etat, simulation: { ...simulation, terrainOffert: simulation.terrainOffert - d.offerts, pieces: simulation.pieces - d.pieces } } };
}
/** Marque une lettre comme lue. */
export const lireLettre = (etat: EtatJeu, id: string): EtatJeu =>
  etat.simulation?.lettres.some((l) => l.id === id && !l.lue) ? { ...etat, simulation: { ...etat.simulation, lettres: etat.simulation.lettres.map((l) => (l.id === id ? { ...l, lue: true as const } : l)) } } : etat;
