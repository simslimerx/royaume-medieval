import type { EtatJeu } from '../jeu/contrat';
import { type Case, agrandirTerrain, devisTerrain, estDecouvert, jourDe, pieceSous, prixCase, prixZone } from '../modele';
import { noterAchat } from './avoir';
import { estCouverte } from './bati';
import { rangAPorter } from './richesse';
import { creuseDe } from './roche';
import { devantSaMine } from './etages';
import { hacher } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import { arrive, chercherChemin } from './chemin';
import type { BatiMaison, Lettre, Personne } from './contrat';
import { ID_JOUEUR, LETTRES_SUIVANTES, MESSAGER, PREMIER_BON } from './donnees/depart';
import { RANGS } from './donnees/richesse';
import { guesOuverts } from '../carte/gues';
import { portes } from './portes';
import { batiDe, coutCase, coutEn, coutSurPlace, pointCase, voieLibre } from './grille';
import { type Monde, DT, MINUTES_JOUR, grille, nouvelId, quantite, vue, ajouterA } from './monde';

/**
 * Le messager du seigneur et ses lettres. Une vraie personne : elle entre dans le pays à pied, rejoint le joueur, lui remet sa lettre et repart.
 * Trois lettres : le bon de terrain, le lendemain du jour où l'on s'est installé ; puis la première moisson, et la première maison bâtie de ses mains
 * (ni celle de l'installation, ni une maison montée avec la caravane). Puis, avec les niveaux (`richesse.ts`), une lettre pour chaque rang proposé. Les nouvelles, commandes et impôts prendront le même chemin (`Lettre.genre`).
 */

/** Est-il arrivé avec une caravane chargée ? Les pays d'avant elle gardent leurs anciennes dates. */
const enCaravane = (m: Monde): boolean => (m.sim.caravane?.lot.toit ?? 0) > 0;
/** La lettre à porter, s'il y en a une : jamais deux à la fois, et le bon de terrain d'abord. */
function prochaineLettre(m: Monde): Pick<Lettre, 'genre' | 'surface' | 'rang'> | null {
  const { lettres, pas } = m.sim;
  if (!lettres.length) return (m.sim.installe && Math.floor(m.jour + 1e-9) > m.sim.installe.jour) || pas >= (enCaravane(m) ? PREMIER_BON.auPlusTard : PREMIER_BON.sansCaravane) * MINUTES_JOUR ? { genre: 'bon_terrain', surface: PREMIER_BON.surface } : null;
  if (lettres.some((l) => l.recue === undefined || pas - l.recue < LETTRES_SUIVANTES.ecart * MINUTES_JOUR)) return null;
  const neuve = (genre: Lettre['genre']): boolean => !lettres.some((l) => l.genre === genre);
  if (neuve('moisson') && (m.sim.moissonne || m.sim.parcelles.some((p) => p.origine === 'moisson'))) return { genre: 'moisson', surface: LETTRES_SUIVANTES.moisson };
  if (neuve('maison') && m.sim.batis?.some((b) => aBatiSoiMeme(m, b))) return { genre: 'maison', surface: LETTRES_SUIVANTES.maison };
  const rang = rangAPorter(m);
  return rang === null ? null : { genre: 'rang', surface: 0, rang };
}
/** Une maison finie, ni reçue toute faite d'un palier où bâtir était gratuit, ni montée avec la caravane, ni déjà saluée par le bon de terrain. */
const aBatiSoiMeme = (m: Monde, b: BatiMaison): boolean =>
  b.id !== m.sim.installe?.maisonId && !m.sim.caravane?.maisons.some((h) => h.id === b.id && Object.keys(h.montes).length > 0) && m.etat.maisons.some((h) => h.id === b.id) && !m.sim.chantiers.some((c) => c.id === b.id) && Object.entries(b.postes).some(([k, q]) => k.startsWith('toit/') && q - (b.offerts?.[k] ?? 0) > 0.01);

/** Retient le jour où le joueur a enfin un toit : une maison couverte, ou une demeure dans la roche. */
function noterInstallation(m: Monde): void {
  if (m.sim.installe || m.sim.lettres.length || !enCaravane(m)) return;
  const h = m.etat.maisons.find((x) => estCouverte(m.etat, x));
  if (h || (m.sim.montagne && creuseDe(m.etat).demeures.length)) m.sim.installe = { jour: Math.floor(m.jour + 1e-9), ...(h && { maisonId: h.id }) };
}
/** Une fois par heure : est-ce le moment d'envoyer quelqu'un ? */
export function envoyerMessager(m: Monde): void {
  noterInstallation(m);
  if (m.heure < PREMIER_BON.heure || m.heure > PREMIER_BON.heure + 8) return;
  const suite = prochaineLettre(m);
  if (!suite) return;
  const joueur = m.sim.personnes.find((p) => p.id === ID_JOUEUR);
  if (!joueur) return;
  const lettre: Lettre = { id: nouvelId(m, 'lettre'), ...suite };
  const la = devantSaMine(m, joueur) ?? joueur;
  const entree = bordDuPays(m, la) ?? trouverEntree(m, la);
  m.sim.lettres = [...m.sim.lettres, lettre];
  // Une île sans accès : la lettre arrive par un pêcheur, sans qu'on voie personne.
  if (!entree) return remettre(m, lettre.id);
  ajouterA(m.sim.personnes, {
    id: nouvelId(m, 'messager'), nom: MESSAGER.nom, statut: 'libre', vocation: 'copiste', ordres: [], consignes: [], autonome: false, x: entree.x, y: entree.y, metiers: {}, porte: {},
    besoins: { faim: 0, sommeil: 0, froid: 0, repos: 0 }, moral: 1, regime: [], sante: 1, activite: { genre: 'oisif', etape: 'faire' }, chemin: [],
    visite: { lettreId: lettre.id, etape: 'aller', sortie: entree, depuis: m.sim.pas },
  });
}
/** Il sort de la brume : quelques pas au-delà de ce que l'on connaît, là d'où l'on peut venir à pied. */
function bordDuPays(m: Monde, vers: Vec): Vec | null {
  const g = grille(m);
  let essais = 0;
  for (let k = 0; k < 24 && essais < 3; k++) {
    const a = 2 * Math.PI * hacher(m.etat.carte!.graine, k, m.sim.lettres.length, 78);
    const case_ = (r: number): Vec => ({ x: Math.floor(vers.x + Math.cos(a) * r), y: Math.floor(vers.y + Math.sin(a) * r) });
    let r = 0;
    while (r < MESSAGER.distance && ((q) => estDecouvert(m.etat, q.x, q.y))(case_(r + 4))) r += 4;
    if (r < 20) continue;
    const c = [r + 8, r + 4, r, r - 4, r - 8].map(case_).find((q) => q.x >= 0 && q.y >= 0 && q.x < g.cote && q.y < g.cote && coutCase(g, q.x, q.y) > 0);
    if (!c) continue;
    const p = pointCase(g, c.x, c.y);
    const t = chercherChemin(g, p, { x: vers.x, y: vers.y, portee: 2.5 }, () => true, 0, { presse: true });
    if (t.cases) essais++;
    if (t.points?.length) return p;
  }
  return null;
}
/** Par où entrer : le bord du pays s'il est proche, sinon un point éloigné d'où l'on peut venir à pied. */
export function trouverEntree(m: Monde, vers: Vec): Vec | null {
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
      const r = chercherChemin(g, p, but, () => true, 0, { presse: true });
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

/** Le messager qui remet sa lettre en ce moment. */
export const remiseEnCours = (personnes: readonly Personne[]): Personne | undefined => personnes.find((p) => p.visite?.etape === 'remettre');
/** Le messager est au pied de l'échelle : il redescend le voir. */
export const attendLettre = (m: Monde, p: Personne): boolean => p.id === ID_JOUEUR && !devantSaMine(m, p) && m.sim.personnes.some((q) => q.visite?.etape === 'aller' && arrive(grille(m), q, { x: p.x, y: p.y, portee: 2.5 }));
/** Devant la porte la plus proche de lui, dehors ; à défaut, là où il est. */
function devantChez(m: Monde, joueur: Personne): Vec & { portee: number } {
  const chez = pieceSous(m.etat, joueur)?.maison;
  const g = grille(m);
  if (chez) {
    const portes = batiDe(chez).portes.map((o) => o.centre).sort((a, b) => Math.hypot(a.x - joueur.x, a.y - joueur.y) - Math.hypot(b.x - joueur.x, b.y - joueur.y));
    for (const c of portes) for (const r of [1.6, 1.2, 2.2]) for (let k = 0; k < 8; k++) {
      const q = { x: c.x + Math.cos((k * Math.PI) / 4) * r, y: c.y + Math.sin((k * Math.PI) / 4) * r };
      if (coutEn(g, q) && !pieceSous(m.etat, q) && voieLibre(g, c, q, true)) return { ...q, portee: 0.7 };
    }
  }
  return { x: joueur.x, y: joueur.y, portee: 2.5 };
}
/** Des endroits où se tenir autour de lui, du plus près au plus loin. */
function* autourDe(m: Monde, o: Vec): Generator<Vec & { portee: number }> {
  const g = grille(m);
  for (let r = 3; r <= 18; r += 3) for (let k = 0; k < 8; k++) {
    const q = { x: Math.floor(o.x + Math.cos((k * Math.PI) / 4) * r) + 0.5, y: Math.floor(o.y + Math.sin((k * Math.PI) / 4) * r) + 0.5 };
    if (coutEn(g, q) && !pieceSous(m.etat, q)) yield { ...q, portee: 0.7 };
  }
}
/** Une minute de la visite. Rend la personne, ou null quand elle a quitté le pays. `avancer` la fait marcher d'une minute. */
export function visiter(m: Monde, p: Personne, avancer: (p: Personne) => Personne): Personne | null {
  const v = p.visite!;
  const g = grille(m);
  const repartir = (): Personne => {
    remettre(m, v.lettreId);
    return { ...p, chemin: [], visite: { ...v, etape: 'repartir', depuis: m.sim.pas } };
  };
  if (v.etape === 'remettre') return m.sim.pas - v.depuis >= MESSAGER.remise ? repartir() : p;
  const las = (m.sim.pas - v.depuis) * DT > MESSAGER.patience;
  // Il s'en va aussi s'il ne trouve plus la sortie.
  if (v.etape === 'repartir') {
    if (las) return null;
    const r = rejoindreEnVisite(m, p, { ...v.sortie, portee: 1.5 }, avancer);
    return r === 'arrive' ? null : r;
  }
  const joueur = m.sim.personnes.find((q) => q.id === ID_JOUEUR);
  if (!joueur || las) return repartir();
  // Au fond de la mine, il ne le rejoint pas : il l'attend devant l'entrée, celle par où il remontera.
  const entree = devantSaMine(m, joueur);
  if (entree) {
    const r = rejoindreEnVisite(m, p, { ...entree, portee: 1.5 }, avancer);
    return r !== 'arrive' ? r : p.chemin.length ? { ...p, chemin: [] } : p;
  }
  const dort = joueur.activite.genre === 'dormir' && joueur.activite.etape === 'faire';
  // Face à face, à portée de bras ; de plus loin s'il est en marche, car il s'arrête alors.
  if (!dort && !joueur.aDeux && !joueur.perche && arrive(g, p, { x: joueur.x, y: joueur.y, portee: joueur.chemin.length || joueur.poste ? 2.5 : 1.5 })) return { ...p, chemin: [], visite: { ...v, etape: 'remettre', depuis: m.sim.pas } };
  // Il ne le réveille pas : il attend devant chez lui. De même s'il ne peut pas le joindre.
  const attente = dort ? devantChez(m, joueur) : null;
  if (attente && arrive(g, p, attente)) return p.chemin.length ? { ...p, chemin: [] } : p;
  // Arrêté sans l'avoir trouvé : il rend sa recherche plus rare.
  if (!p.chemin.length && !joueur.chemin.length && m.sim.pas > v.depuis + 1 && m.sim.pas % 5) return p;
  const r = rejoindreEnVisite(m, p, attente ?? { x: joueur.x, y: joueur.y, portee: 1.4 }, avancer);
  if (r === 'arrive' || r.chemin.length || dort) return r === 'arrive' ? p : r;
  // Enfermé, ou dans une maison sans porte : il vient au plus près et attend qu'on lui ouvre.
  const seuil = devantChez(m, joueur);
  const arrete: Personne = p.chemin.length ? { ...p, chemin: [] } : p;
  for (const but of [seuil, ...autourDe(m, joueur)]) {
    if (arrive(g, p, but) || m.budget <= 0) return arrete;
    const q = rejoindreEnVisite(m, arrete, but, avancer);
    if (q !== 'arrive' && q.chemin.length) return q;
  }
  return arrete;
}
/** Marche d'une minute vers un but qui peut bouger ; « arrive » quand il y est. */
export function rejoindreEnVisite(m: Monde, p: Personne, but: Vec & { portee: number }, avancer: (p: Personne) => Personne): Personne | 'arrive' {
  const g = grille(m);
  if (arrive(g, p, but)) return 'arrive';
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
  /** Le rang qu'elle propose. Elle attend une réponse tant que `lireRichesse(etat).rangPropose?.lettreId` est son `id`. */
  rang?: number;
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
      'À toi qui as rentré ta première récolte, salut.',
      'Mes gens ont vu tes paniers pleins au bord du champ. Là où il n’y avait que de l’herbe, il y a maintenant de quoi vivre : c’est ainsi qu’un pays commence.',
      ...bon(l),
      'Garde une part de ta récolte pour l’hiver. La terre dort longtemps, et la faim ne dort pas.',
    ],
  }),
  maison: (l) => ({
    titre: 'Ta première maison',
    texte: [
      'À toi qui bâtis sur mes terres, salut.',
      'On me dit que ta maison est debout, et que tu l’as bâtie de tes mains. Celui qui bâtit a choisi de rester : désormais, tu es d’ici.',
      ...bon(l),
      'Tiens ton feu allumé. D’autres verront ta fumée de loin, et viendront peut-être s’établir près de toi.',
    ],
  }),
  rang: (l) => { const f = RANGS[(l.rang ?? 2) - 1]!; return { titre: `Un rang pour toi : ${f.nom}`, texte: [...f.lettre] }; },
};
/** Les lettres reçues, de la plus récente à la plus ancienne. */
export const lettres = (etat: EtatJeu): LettreLue[] =>
  (etat.simulation?.lettres ?? [])
    .filter((l) => l.recue !== undefined)
    .map((l): LettreLue => ({ id: l.id, de: 'Le seigneur du pays', ...TEXTES[l.genre](l), ...(l.surface > 0 && { surface: l.surface }), ...(l.rang !== undefined && { rang: l.rang }), lue: !!l.lue, jour: Math.floor(jourDe(etat) - (etat.simulation!.pas - l.recue!) / MINUTES_JOUR + 1e-6) }))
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
  return { ...r, etat: { ...r.etat, simulation: { ...simulation, terrainOffert: simulation.terrainOffert - d.offerts, pieces: simulation.pieces - d.pieces, ...(simulation.richesse && { richesse: noterAchat(simulation.richesse, { offerts: d.offerts, surface: d.acceptees.length - d.offerts, payees: d.pieces, pas: simulation.pas }) }) } } };
}
/** Marque une lettre comme lue. */
export const lireLettre = (etat: EtatJeu, id: string): EtatJeu =>
  etat.simulation?.lettres.some((l) => l.id === id && !l.lue) ? { ...etat, simulation: { ...etat.simulation, lettres: etat.simulation.lettres.map((l) => (l.id === id ? { ...l, lue: true as const } : l)) } } : etat;
