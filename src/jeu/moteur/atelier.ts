import { boiteDuSujet, objetsDuSujet } from './niveaux';
import { EXTERIEUR, ficheExterieur } from '../../donnees/exterieur';
import { SOLS } from '../../donnees/materiaux';
import { MEUBLES } from '../../donnees/meubles';
import { MOBILIER } from '../../donnees/mobilier';
import { MURS, TOITS } from '../../donnees/materiaux';
import { FENETRES, PORTES } from '../../donnees/ouvertures';
import { type PlanMaison, estEnMurs, placerOuvertures, segmentsMur } from '../../modele/plan';
import { creerCanevas } from '../../rendu/canevas';
import type { Carte, Climat } from '../../carte/contrat';
import { ROCHERS, estRocherSauvage } from '../../donnees/nature';
import { creerLieu, creerRocherSauvage } from '../../rendu/nature';
import { dessinerBrouillard } from '../../rendu/terrain';
import { type Fouilles, peindreEtage, peindreTerrain } from './fouilles-dessin';
import type { Gue } from '../../carte/gues';
import { COTE_DALLE, type Masque } from '../contrat';
import { solsDedans } from '../../modele/sols-dedans';
import { ETAPES, ETAPES_EXTREMES } from './etapes';
import { BOITES_HALTE, boiteRecolte, objetsRecolte } from './recolte-dessin';
import { FAMILLES, type Famille } from './places';
import { type Ilot, ilotsDe } from './dallages';
import { TUILE_SOL } from './pavage';
import type { Couche, Env, Lumiere, ObjetScene, Vec } from '../../rendu/contrat';
import { creerBornage, creerCarreau, creerMaisonEnChantier } from '../../rendu/chantiers';
import { creerPre } from '../../rendu/elevage/pre';
import { envPourHeure } from '../../rendu/env';
import { creerExterieur, creerTrace } from '../../rendu/exterieur';
import { creerPont, emprisePont } from '../../rendu/exterieur/ponts';
import { creerBattant } from '../../rendu/exterieur/portails';
import { bordDe, contoursMasque, creerDallages, diagonales } from '../../rendu/exterieur/dallages';
import { silhouetteFeuillage } from '../../rendu/exterieur/feuillage';
import { type Boite, boite, rectangle, tourner } from '../../rendu/formes';
import { PERIODE_FEU, cleDuToit, creerFeuDeToit, creerMaison, creerVantaux } from '../../rendu/maison';
import { porteBrillante } from '../../rendu/maison/ouvertures-styles';
import { dessinerSol } from '../../rendu/maison/sols';
import { toitBrillant } from '../../rendu/maison/toits-riches';
import { dessinerCheminee, dessinerFumee } from '../../rendu/maison/toit';
import { creerMeuble } from '../../rendu/meubles';
import { garnirRatelier } from '../../rendu/outils';
import { peindreReflet } from '../../rendu/metaux';
import { herbe } from '../../rendu/textures';
import { placer } from '../../rendu/volume';
import { TUILE, grilleDe, palierEntier } from './camera';
import { type Maillage, type Tampon, enregistrerOmbre, enregistrerPastilles } from './enregistreur';
import { type Ouvrage, type ToitUse, type Etats, MARGE_SOL, type Sujet, angleDe, clePlan, groupeOmbre, suffixeLumiere } from './sujets';
import { placesVoilees } from './voile';

/**
 * L'atelier fabrique les images et les mesures d'un sujet. Il tourne dans un ouvrier (Web Worker), donc
 * hors du fil qui suit le doigt ; à défaut, dans la page. Il ne connaît ni l'écran ni l'état du jeu.
 */

export type Variante = 'jour' | 'nuit';

/** Une couche peinte d'un sujet. */
export interface Partie {
  /** Noms de ses images en cache, de jour et de nuit (les vitres d'une maison dépendent aussi de la clarté des pièces). */
  cles: Record<Variante, string>;
  /** Rang parmi les parties du sujet. */
  rang: number;
  couche: Couche;
  /** S'efface avec le toit de la maison. */
  avecToit: boolean;
  /** Reflet des métaux : image ajoutée à la précédente, la nuit seulement (voir `src/rendu/metaux.ts`). */
  reflet: boolean;
  /** Emprise peinte, en mètres autour de l'origine du sujet. */
  boite: Boite;
  /** Le dessin change la nuit (vitres, lanternes, feuillage bleu) : deux images, mélangées selon l'heure. */
  nuit: boolean;
  /** Vitesse du passage jour → nuit de l'image : 1, ou 3 pour les bougies qu'on allume tôt. */
  facteurNuit: number;
  /** Dessins successifs d'une chose qui bouge (flammes, fumée), de jour et de nuit. 1 = immobile. */
  phases: Record<Variante, number>;
  /** Durée d'une phase, en secondes. */
  pas: number;
  /** Au-delà de ce palier, l'image n'apporte plus rien. */
  palierMax: number;
  /** Palier de l'image d'un seul morceau, qui sert de secours tant que mieux n'est pas prêt. */
  palierBase: number;
}

export interface TamponFait extends Omit<Tampon, 'feuillage'> {
  /** Silhouette, sous forme d'image. */
  cle: string;
  boite: Boite;
}

export interface OmbreFaite {
  groupe: 'A' | 'B';
  /** `mur` : coupée dans les pièces sous un toit fermé ; `toit` : suit le fondu du toit. */
  role: 'normal' | 'mur' | 'toit';
  maillage: Maillage | null;
  tampons: TamponFait[];
}

export interface Pastille {
  poly: Vec[];
  couleur: string;
  force: number;
}

export interface Fiche {
  /** Angle auquel tout a été peint. Il voyage avec les images : le deviner à l'arrivée les ferait tourner deux fois. */
  angle: number;
  parties: Partie[];
  ombres: OmbreFaite[];
  /** Lumières toit ouvert (ou sans toit), autour de l'origine du sujet. */
  lumieres: Lumiere[];
  /** Lumières toit fermé (maisons). */
  lumieresFermees: Lumiere[];
  /** Fenêtres qui luisent au pied d'un toit fermé. */
  pastilles: Pastille[];
}

export interface ImageFaite {
  cle: string;
  image: ImageBitmap | HTMLCanvasElement;
  l: number;
  h: number;
  /** Pixels de bord ajoutés tout autour, pris chez les voisines, pour des raccords sans couture. */
  bord: number;
  /** Tuile de brume : les places (points de l'image) où elle n'est pas transparente. */
  pleins?: Boite[];
}

export type Demande =
  /** Mesure le sujet et peint ses parties d'un seul morceau, au plus fin possible jusqu'à `palier`. */
  | { type: 'fiche'; /** Clé sans le climat : la place prise par la chose est alors la même toute l'année. */ nue?: string; /** Place de chaque partie, déjà mesurée à une autre étape de l'année. */ places?: readonly Boite[]; /** Sur la carte : se fier à la table des familles plutôt que de mesurer chaque objet. */ rapide?: boolean; cle: string; sujet: Sujet; palier: number; variantes: Variante[]; deja: string[]; roles?: Couche[] }
  /** Peint une case d'une partie déjà mesurée. */
  | { type: 'image'; cle: string; sujet: Sujet; partie: Partie; variante: Variante; phase: number; palier: number; colonne: number; ligne: number; /** Côté du carré de cases peintes d'un seul geste (1 par défaut). */ lot?: number }
  /** Peint une tuile du sol de la carte (détaillée ou « carte ancienne »). La carte est arrivée avant, par `poserCarte`. */
  | { type: 'tuile'; cle: string; famille: 'sol' | 'ancien'; niveau: number; i: number; j: number; climat?: Climat; /** Sols peints dehors qui la touchent. */ ilots?: Ilot[]; /** Canaux, carrières et mines qui la touchent. */ fouilles?: Fouilles }
  /** Peint une tuile du brouillard. */
  | { type: 'voile'; cle: string; niveau: number; i: number; j: number; decouvert: Masque };

export interface Livraison {
  cle: string;
  fiche?: Fiche;
  images: ImageFaite[];
  /** Temps de fabrication, ms. */
  ms: number;
  erreur?: string;
}

export const cleImage = (p: Pick<Partie, 'cles'>, variante: Variante, phase: number, palier: number, colonne: number, ligne: number): string =>
  `${p.cles[variante]}#${variante[0]}${phase}@${palier}:${colonne},${ligne}`;

const JOUR = envPourHeure(13);
/** Environnement de peinture : l'ombre au sol n'est jamais peinte dans l'image (elle tourne avec l'heure). */
const envPeinture = (palier: number, variante: Variante, temps: number, heure = JOUR.heure, climat?: Climat): Env => ({ ...JOUR, ...(climat ? { climat } : {}), heure, ombre: { ...JOUR.ombre, force: 0 }, nuit: variante === 'nuit' ? 1 : 0, pxParM: palier, temps });

const NUIT_NOIRE: Env = { ...JOUR, nuit: 1 };

// ---------------------------------------------------------------- Ce que contient un sujet

interface Contenu {
  /** Objets à peindre, regroupés : un groupe = une partie. */
  groupes: { cle: string; objets: ObjetScene[]; boite?: Boite; pas?: number; phases?: number; palierMax?: number; nuit?: boolean;
    /** Reflet nocturne des métaux du groupe précédent. */ reflet?: boolean; /** Suit le toit : visible toit fermé, s'efface avec lui. */ avecToit?: boolean; /** La nuit, dépend de la clarté des pièces. */ clarte?: boolean }[];
  heure?: number;
  climat?: Climat;
  ombres: { groupe: 'A' | 'B'; role: OmbreFaite['role']; objets: ObjetScene[] }[];
  lumieres: Lumiere[];
  lumieresFermees: Lumiere[];
  pastilles: Pastille[];
}

function regrouper(cle: string, objets: ObjetScene[], options: { boite?: Boite; pas?: number } = {}): Contenu {
  const groupes: Contenu['groupes'] = [];
  for (const o of objets) {
    const dernier = groupes[groupes.length - 1];
    if (dernier && !dernier.reflet && !o.brille && !dernier.objets[0]!.brille && dernier.objets[0]!.couche === o.couche) dernier.objets.push(o);
    else groupes.push({ cle: `${cle}/${groupes.length}`, objets: [o], ...options });
    // Le reflet d'un métal se pose juste après l'objet qui le porte.
    if (o.brille && groupeOmbre(o.couche) === 'B') groupes.push({ cle: `${cle}/${groupes.length}`, objets: [o], ...options, nuit: false, phases: 1, reflet: true });
  }
  return {
    groupes,
    ombres: (['A', 'B'] as const).map((groupe) => ({ groupe, role: 'normal' as const, objets: objets.filter((o) => o.dessinerOmbre && groupeOmbre(o.couche) === groupe) })).filter((g) => g.objets.length),
    lumieres: objets.flatMap((o) => o.lumieres?.(NUIT_NOIRE) ?? []),
    lumieresFermees: [],
    pastilles: [],
  };
}

const agrandir = (b: Boite, d: number): Boite => ({ x0: b.x0 - d, y0: b.y0 - d, x1: b.x1 + d, y1: b.y1 + d });

/** Durée d'une image de flamme, et nombre d'images avant de reboucler. */
const PAS_FLAMME = 0.12;
const PHASES = 8;
const PERIODE_FUMEE = 1 / 0.35;
const PHASES_FUMEE = 12;

/** Durée d'un tour de l'eau des cascades : celui de leurs filets. */
const PERIODE_CASCADE = 1 / 0.75;

/** Rien n'y bouge ni n'y luit : inutile de le vérifier. */
function fixer(c: Contenu): Contenu {
  for (const g of c.groupes) Object.assign(g, { nuit: false, phases: 1 });
  return c;
}

const solsBrillants = new Map<string, boolean>();

/**
 * Ce sol change-t-il d'aspect la nuit (filets d'or) ? Aucune donnée du catalogue ne le dit : on le demande au dessin,
 * une fois par matériau, en peignant une petite pièce et en regardant s'il consulte la nuit.
 */
export function solBrillant(sol: string): boolean {
  // Une halle ou une galerie n'a pas de sol à elle : on y voit l'herbe.
  if (!sol) return false;
  let brillant = solsBrillants.get(sol);
  if (brillant === undefined) {
    const contour = rectangle(1.5, 1.5, 3, 3);
    const { env, lu } = espionner(NUIT_NOIRE);
    const ctx = contexte(24, 24);
    ctx.setTransform(8, 0, 0, 8, 0, 0);
    dessinerSol(ctx, { id: '', contour, sol, mur: '' }, contour, 1, env);
    solsBrillants.set(sol, (brillant = lu.nuit));
  }
  return brillant;
}

/**
 * La lueur sous l'égout se relève dans un faux canevas, qui note chaque rectangle peint. Un mur libre, visible même toit fermé,
 * y laisserait ses pierres en guise de fenêtres : on relève la maison sans lui.
 */
export function sansMursLibres(plan: PlanMaison): PlanMaison {
  if (!estEnMurs(plan)) return plan;
  const libres = new Set(segmentsMur(plan).filter((s) => s.type === 'libre').map((s) => s.murId));
  return libres.size ? { ...plan, murs: plan.murs.filter((m) => !libres.has(m.id)), ouvertures: plan.ouvertures.filter((o) => !libres.has(o.murId)) } : plan;
}

function contenuMaison(plan: PlanMaison, puissances: readonly number[], climat?: Climat, cleClimat = '', etats?: Etats, toitUse?: ToitUse): Contenu {
  const base = clePlan(plan).cle;
  const source = (p: number): ObjetScene => ({ couche: 'meuble', dessiner() {}, lumieres: () => [{ x: 0, y: 0, rayon: 1, couleur: '#fff', intensite: p }] });
  // Seule la puissance compte pour la clarté : les vrais meubles sont peints à part.
  const meubles = Object.fromEntries(plan.pieces.map((p, i) => [p.id, puissances[i] ? [source(puissances[i]!)] : []]));
  const piecesEclairees = plan.pieces.map((p) => p.id);
  // Toit usé (voir `Vie.toits`) : la paille qu'il a perdue est peinte avec le plancher.
  const commun = { piecesEclairees, meubles, etats, vantaux: false, ...(toitUse && { etatToit: toitUse }) };
  const usure = toitUse ? `|${cleDuToit(toitUse)}` : '';
  const ouverte = creerMaison(plan, { opaciteToit: 0, ...commun });
  const fermee = creerMaison(plan, { opaciteToit: 1, ...commun });
  const saillies = plan.ouvertures.some((o) => !!FENETRES[o.style ?? '']?.saillie);
  /** Un enclos accolé se voit aussi quand le toit est fermé. */
  const libres = estEnMurs(plan) && segmentsMur(plan).some((s) => s.type === 'libre');
  // La lueur sous l'égout est la même pour une avancée : on l'enregistre sans son petit toit, peint à part.
  const bati = sansMursLibres(plan);
  const sansSaillie = saillies || bati !== plan ? creerMaison({ ...bati, ouvertures: bati.ouvertures.map((o) => (FENETRES[o.style ?? '']?.saillie ? { ...o, style: undefined } : o)) }, { opaciteToit: 1, ...commun }) : fermee;
  const de = (liste: ObjetScene[], couche: Couche): ObjetScene => liste.find((o) => o.couche === couche)!;
  const toitures = boite(plan.pieces.flatMap((p) => p.contour.map((q) => tourner(q, plan.angle))));
  const b = boite([...plan.pieces.flatMap((p) => p.contour), ...(plan.coins ?? [])].map((q) => tourner(q, plan.angle)));
  const debord = TOITS[plan.toit]?.debord ?? 0.44;
  return {
    groupes: [
      { cle: `${base}/plancher${usure}`, objets: [de(ouverte, 'plancher')], boite: agrandir(b, 1.55), nuit: [...plan.pieces, ...(plan.dalles ?? [])].some((p) => solBrillant(p.sol)) },
      { cle: `${base}/mur${toitUse?.murs ? `|w${toitUse.murs}` : ''}${toitUse?.ennuis?.includes('fumee') ? '|f' : ''}`, objets: [de(ouverte, 'mur')], boite: agrandir(b, saillies || toitUse?.murs ? 1.1 : 0.45), clarte: true, nuit: plan.ouvertures.some((o) => o.type === 'fenetre' || porteBrillante(PORTES[o.style ?? ''])) || [...plan.pieces.map((p) => p.mur), ...(plan.murs ?? []).map((m) => m.materiau)].some((m) => !!MURS[m]?.filet) },
      // De jour, sous un toit fermé, les murs ne montrent que les petits toits des avancées.
      ...(saillies || libres ? [{ cle: `${base}/saillies${cleClimat}`, objets: [de(fermee, 'mur')], boite: agrandir(b, 1), nuit: false, avecToit: true }] : []),
      { cle: `${base}/toit${usure}${cleClimat}`, objets: [de(fermee, 'toit')], boite: agrandir(toitures, debord + 0.35), nuit: toitBrillant(TOITS[plan.toit]!) },
      ...(de(fermee, 'toit').brille ? [{ cle: `${base}/reflet${usure}${cleClimat}`, objets: [de(fermee, 'toit')], boite: agrandir(toitures, debord + 0.35), nuit: false, reflet: true }] : []),
    ],
    ombres: [
      { groupe: 'B', role: 'mur', objets: [de(ouverte, 'mur')] },
      { groupe: 'B', role: 'toit', objets: [de(fermee, 'toit')] },
    ],
    climat,
    lumieres: de(ouverte, 'mur').lumieres!(NUIT_NOIRE),
    lumieresFermees: de(fermee, 'mur').lumieres!(NUIT_NOIRE),
    pastilles: enregistrerPastilles(de(sansSaillie, 'mur'), NUIT_NOIRE).map((p) => ({ poly: p.poly, couleur: p.couleur, force: Number(p.couleur.match(/,([\d.]+)\)$/)?.[1] ?? 1) })),
  };
}

/** Maison rouverte : ses sols restent, à ciel ouvert, en attendant qu'on la referme. */
export function solsEnAttente(plan: PlanMaison): ObjetScene[] {
  const peints = new Map(plan.dalles?.length ? solsDedans(plan).filter((s) => s.ouverte).map((s) => [s.salleId, s.peints] as const) : []);
  return (plan.souvenirs ?? []).filter((s) => s.sol).map((s, i) => placer({
    couche: 'plancher',
    dessiner(ctx, env) {
      const contour = s.contour.map(({ x, y }) => ({ x, y }));
      dessinerSol(ctx, { id: s.id, contour, sol: s.sol }, contour, plan.graine + i * 11, env, peints.get(s.id));
    },
  }, plan.x, plan.y, plan.angle));
}

/** Enclos, ruine, bout de mur : les pieds et les murs, avec leur ombre de toute leur hauteur. */
function contenuMurs(plan: PlanMaison, etats: Etats): Contenu {
  const base = clePlan(plan).cle;
  const objets = creerMaison(plan, { opaciteToit: 0, vantaux: false, etats });
  const b = boite((plan.coins ?? []).map((q) => tourner(q, plan.angle)));
  const saillies = plan.ouvertures.some((o) => !!FENETRES[o.style ?? '']?.saillie);
  const de = (couche: Couche): ObjetScene[] => objets.filter((o) => o.couche === couche);
  const souvenirs = solsEnAttente(plan);
  return {
    groupes: [
      { cle: `n/${base}/plancher`, objets: [...souvenirs, ...de('plancher')], boite: agrandir(b, 1.55), nuit: false, phases: 1 },
      { cle: `n/${base}/mur`, objets: de('mur'), boite: agrandir(b, saillies ? 1 : 0.6), phases: 1, nuit: plan.ouvertures.some((o) => o.type === 'fenetre' || porteBrillante(PORTES[o.style ?? ''])) || (plan.murs ?? []).some((m) => !!MURS[m.materiau]?.filet) },
    ],
    ombres: [{ groupe: 'B', role: 'normal', objets: de('mur') }],
    lumieres: [], lumieresFermees: [], pastilles: [],
  };
}

function contenuBattant(cle: string, plan: PlanMaison, id: string, etat: Etats[string]): Contenu {
  const o = placerOuvertures(plan).find((q) => q.ouverture.id === id);
  const c = tourner(o?.centre ?? { x: 0, y: 0 }, plan.angle);
  return regrouperBattant(cle, creerVantaux(plan, { [id]: etat }, [id]), agrandir({ x0: c.x, y0: c.y, x1: c.x, y1: c.y }, (o?.largeur ?? 0) + 0.7), porteBrillante(PORTES[o?.ouverture.style ?? '']));
}
const regrouperBattant = (cle: string, objet: ObjetScene, b: Boite, nuit: boolean): Contenu => ({ groupes: [{ cle: `${cle}/0`, objets: [objet], boite: b, nuit, phases: 1 }], ombres: [], lumieres: [], lumieresFermees: [], pastilles: [] });

/** L'herbe du terrain, puis une marge éteinte qui se fond dans le noir : le joueur voit où finit sa parcelle. */
export function objetSol(l: number, h: number, graine: number): ObjetScene {
  const M = MARGE_SOL;
  return {
    couche: 'sol',
    dessiner(ctx) {
      herbe(ctx, rectangle(l / 2, h / 2, l + 2 * M, h + 2 * M), { graine });
      const cadre = (x0: number, y0: number, x1: number, y1: number): void => {
        ctx.beginPath();
        ctx.rect(x0, y0, x1 - x0, y1 - y0);
      };
      ctx.save();
      cadre(-M, -M, l + M, h + M);
      ctx.rect(l, 0, -l, h);
      ctx.fillStyle = 'rgba(52,44,38,0.6)';
      ctx.fill('evenodd');
      // Fondu vers le vide, un bord après l'autre.
      ctx.globalCompositeOperation = 'destination-out';
      for (const [x, y, dx, dy, bx, by, bl, bh] of [
        [0, 0, -1, 0, -2 * M, -2 * M, 2 * M, h + 4 * M],
        [l, 0, 1, 0, l, -2 * M, 2 * M, h + 4 * M],
        [0, 0, 0, -1, -2 * M, -2 * M, l + 4 * M, 2 * M],
        [0, h, 0, 1, -2 * M, h, l + 4 * M, 2 * M],
      ] as const) {
        const g = ctx.createLinearGradient(x, y, x + dx * M, y + dy * M);
        g.addColorStop(0.1, 'rgba(0,0,0,0)');
        g.addColorStop(0.55, 'rgba(0,0,0,0.5)');
        g.addColorStop(0.96, 'rgba(0,0,0,1)');
        ctx.fillStyle = g;
        ctx.fillRect(bx, by, bl, bh);
      }
      ctx.restore();
    },
  };
}

/** Une maison en travaux : le sol, les murs, la charpente et sa couverture, puis ce qui l'entoure, chacun à sa place. */
function contenuChantier(cle: string, s: Extract<Sujet, { genre: 'chantier' }>): Contenu {
  // Les tas sont ceux de la simulation : le dessin n'en invente pas.
  const objets = creerMaisonEnChantier(s.plan, s.dessin, { tas: false, ...(s.debout && { debout: s.debout }) });
  const b = boite([...s.plan.pieces.flatMap((p) => p.contour), ...(s.plan.coins ?? [])].map((q) => tourner(q, s.plan.angle)));
  const marge: Partial<Record<Couche, number>> = { sol: 1.9, mur: 0.9, toit: (TOITS[s.plan.toit]?.debord ?? 0.44) + 0.5 };
  const groupes = objets.flatMap((o, i): Contenu['groupes'] => {
    const m = marge[o.couche];
    const boites = m !== undefined ? [agrandir(b, m)] : morceauxDe(`${cle}/${i}`, [o], agrandir(b, 5.5));
    return boites.map((boite, k) => ({ cle: `${cle}/${i}.${k}`, objets: [o], boite, nuit: false, phases: 1 }));
  });
  const ombres = (role: 'normal' | 'toit'): Contenu['ombres'][number] => ({ groupe: 'B', role, objets: objets.filter((o) => o.dessinerOmbre && (o.couche === 'toit') === (role === 'toit')) });
  return { groupes, ombres: [ombres('normal'), ombres('toit')].filter((o) => o.objets.length), climat: s.climat, lumieres: [], lumieresFermees: [], pastilles: [] };
}

/** Un tour complet des fumées d'un atelier (`fumees`, `src/rendu/mobilier/ateliers.ts`). */
const PERIODE_ATELIER = 1 / 0.32;
const panaches = new Map<string, Boite>();
/**
 * Meule, four, puits que l'on creuse. Au feu, le corps ne bouge pas : une seule image. Flammes et fumées, au-dessus, ont les leurs, petites
 * et moins fines, qui bouclent. La verrière d'une serre, elle aussi au-dessus, ne bouge pas.
 */
function contenuOuvrage(cle: string, s: Extract<Sujet, { genre: 'exterieur' }> & { ouvrage: Ouvrage }): Contenu {
  const objets = creerExterieur(s.type, 0, 0, s.angle, { ...s, ...s.ouvrage });
  const c = regrouper(cle, objets);
  for (const g of c.groupes) if (g.objets[0]!.couche === 'exterieurHaut' && s.ouvrage.atelier !== 'ameliorer' && !surPlace(s.type)) {
    const nom = [s.type, s.modele, s.graine, s.angle, s.echelle, s.ouvrage.atelier].join('|');
    let boite = panaches.get(nom);
    if (!boite) {
      boite = agrandir([0, 1, 2, 3, 4].map((k) => boitePeinte(s, g.objets, s.climat, 0.4 + (k * PERIODE_ATELIER) / 5)).reduce(unir), 0.12);
      if (panaches.size > 200) panaches.clear();
      panaches.set(nom, boite);
    }
    Object.assign(g, { boite, pas: PERIODE_ATELIER / PHASES_FUMEE, phases: PHASES_FUMEE, palierMax: 64, nuit: false });
  }
  return { ...c, climat: s.climat };
}

const morceauxVus = new Map<string, readonly Boite[]>();
/** Places des morceaux séparés d'un dessin, relevées une fois sur un petit essai d'été ; les mêmes toute l'année. */
function morceauxDe(cle: string, objets: readonly ObjetScene[], zone: Boite): readonly Boite[] {
  let res = morceauxVus.get(cle);
  if (res) return res;
  const px = 16;
  const { data, l, h } = essai(objets, zone, px, 'jour', 0.4, ETAPES_EXTREMES[0]!.climat);
  const vu = new Uint8Array(l * h);
  const plein = (i: number): boolean => !vu[i] && data[i * 4 + 3]! > 3;
  const boites: Boite[] = [];
  for (let i = 0; i < l * h; i++) {
    if (!plein(i)) continue;
    const b = { x0: l, y0: h, x1: 0, y1: 0 };
    vu[i] = 1;
    for (const file = [i]; file.length; ) {
      const q = file.pop()!;
      const [x, y] = [q % l, Math.floor(q / l)];
      Object.assign(b, { x0: Math.min(b.x0, x), y0: Math.min(b.y0, y), x1: Math.max(b.x1, x + 1), y1: Math.max(b.y1, y + 1) });
      for (let v = Math.max(0, y - 2); v <= Math.min(h - 1, y + 2); v++) for (let u = Math.max(0, x - 2); u <= Math.min(l - 1, x + 2); u++) if (plein(v * l + u)) {
        vu[v * l + u] = 1;
        file.push(v * l + u);
      }
    }
    boites.push({ x0: zone.x0 + (b.x0 - 2) / px, y0: zone.y0 + (b.y0 - 2) / px, x1: zone.x0 + (b.x1 + 2) / px, y1: zone.y0 + (b.y1 + 2) / px });
  }
  res = boites.length ? boites : [zone];
  if (morceauxVus.size > 400) morceauxVus.clear();
  morceauxVus.set(cle, res);
  return res;
}

function preparer(cle: string, s: Sujet): Contenu {
  switch (s.genre) {
    case 'sol': {
      const M = MARGE_SOL;
      return { ...regrouper(cle, []), groupes: [{ cle: `${cle}/0`, objets: [objetSol(s.largeur, s.hauteur, s.graine), ...(s.ilots ?? []).flatMap(objetsIlot)], boite: { x0: -M, y0: -M, x1: s.largeur + M, y1: s.hauteur + M }, nuit: false, phases: 1 }] };
    }
    case 'meuble':
      if (s.feu) return fixer(regrouper(cle, creerMeuble(s.type, 0, 0, s.angle, s)));
      // Le râtelier se repeint nu, puis on y pend ce qu'il y a vraiment.
      if (s.outils) return regrouper(cle, [...creerMeuble(s.type, 0, 0, s.angle, s), ...garnirRatelier(s.outils, { graine: s.graine }).map((o) => placer(o, 0, 0, s.angle))]);
      return regrouper(cle, creerMeuble(s.type, 0, 0, s.angle, s), { pas: s.type === 'baquet' ? 0.9 : PAS_FLAMME });
    case 'exterieur':
      return s.ouvrage ? contenuOuvrage(cle, { ...s, ouvrage: s.ouvrage }) : { ...regrouper(cle, creerExterieur(s.type, 0, 0, s.angle, s)), heure: s.heure, climat: s.climat };
    case 'trace':
      return { ...regrouper(cle, creerTrace(s.type, s.trace, s)), climat: s.climat };
    case 'pont':
      return { ...fixer(regrouper(cle, creerPont(s.pont, { origine: s.origine, graineSol: s.graineSol }), { boite: emprisePont(s.pont) })), climat: s.climat };
    case 'portail': {
      const l = Math.hypot(s.b.x, s.b.y) + 0.7;
      return { ...fixer(regrouper(cle, [creerBattant(s.cloture, s.modele, s.a, s.b, s.etat)], { boite: agrandir(boite([s.a, s.b]), l) })), climat: s.climat };
    }
    case 'maison':
      return contenuMaison(s.plan, s.puissances, s.climat, cle.includes('~') ? cle.slice(cle.lastIndexOf('~')) : '', s.etats, s.toitUse);
    case 'murs':
      return contenuMurs(s.plan, s.etats);
    case 'battant':
      return contenuBattant(cle, s.plan, s.ouvertureId, s.etat);
    case 'sauvage':
      return { ...fixer(regrouper(cle, estRocherSauvage(s.type) ? creerRocherSauvage({ id: `g${s.graine}`, type: s.type, modele: s.modele, x: 0, y: 0, angle: s.angle, echelle: s.echelle }, { climat: s.climat }) : creerExterieur(s.type, 0, 0, s.angle, s))), climat: s.climat };
    case 'chantier':
      return contenuChantier(cle, s);
    case 'carreau': {
      const place = (o: ObjetScene): ObjetScene => placer(o, -s.origine.x, -s.origine.y);
      const objets = [...creerCarreau(s.carreau), ...(s.bornage ? creerBornage(s.bornage, s.carreau.graine) : [])].map(place);
      return { ...fixer(regrouper(cle, objets, { boite: s.boite })), climat: s.climat };
    }
    case 'pre':
      return fixer(regrouper(cle, creerPre(s.pre).map((o) => placer(o, -s.origine.x, -s.origine.y)), { boite: s.boite }));
    case 'recolte': {
      const objets = objetsRecolte(s);
      const c = regrouper(cle, objets, { boite: boiteRecolte(s) });
      // Quatre branches autour d'une couronne : une petite image chacune, plutôt qu'une grande presque vide.
      if (s.quoi === 'branches' && objets.length) c.groupes = morceauxDe([s.quoi, s.type, s.modele, s.graine, s.angle, s.part].join('|'), objets, boiteRecolte(s)).map((b, i) => ({ cle: `${cle}/${i}`, objets, boite: b }));
      if (s.quoi === 'halte') c.groupes = objets.map((o, i) => ({ cle: `${cle}/${i}`, objets: [o], boite: BOITES_HALTE[i]! }));
      fixer(c);
      // Un nuage n'a pas de contour : des images peu fines suffisent. Il retombe avant d'avoir bouclé.
      if (s.quoi === 'eboulis' && s.fin) for (const g of c.groupes) Object.assign(g, { palierMax: 32, phases: PHASES, pas: 0.6 });
      return { ...c, climat: s.climat };
    }
    case 'lieu': {
      const eau = s.lieu.type === 'cascade' || s.lieu.type === 'source';
      const c = regrouper(cle, creerLieu(s.lieu, { climat: s.climat }), eau ? { pas: PERIODE_CASCADE / PHASES } : {});
      // L'eau qui tombe reboucle en une période ; gelée, elle s'arrête.
      for (const g of c.groupes) Object.assign(g, { nuit: false, phases: eau && (s.climat?.gel ?? 0) < 0.8 ? PHASES : 1 });
      return { ...c, climat: s.climat };
    }
    case 'cheminee': {
      const o: ObjetScene = { couche: 'toit', dessiner: (ctx, env) => dessinerCheminee(ctx, env, { x: 0, y: 0 }, 0, s.graine) };
      return regrouper(cle, [placer(o, 0, 0, s.angle)], { boite: { x0: -0.85, y0: -0.85, x1: 0.85, y1: 0.85 } });
    }
    case 'etage':
      return { ...fixer(regrouper(cle, objetsDuSujet(s), { boite: boiteDuSujet(s) })), climat: s.climat };
    case 'feu_toit': {
      const o = creerFeuDeToit(s.plan, { force: s.force });
      if (!o) return regrouper(cle, []);
      const { x, y } = o.ou;
      return { ...regrouper(cle, [o]), groupes: [{ cle: `${cle}/0`, objets: [o], boite: { x0: x - 3.9, y0: y - 3.9, x1: x + 3.9, y1: y + 3.9 }, pas: PERIODE_FEU / PHASES_FUMEE, phases: PHASES_FUMEE, palierMax: 64, nuit: s.force > 0 }] };
    }
    case 'fumee': {
      const o: ObjetScene = { couche: 'toit', dessiner: (ctx, env) => dessinerFumee(ctx, env, { x: 0, y: 0 }, s.graine) };
      const b = boite([{ x: -0.5, y: 0.5 }, { x: 2.3, y: 0.5 }, { x: 2.3, y: -2.1 }, { x: -0.5, y: -2.1 }].map((p) => tourner(p, s.angle)));
      return { ...regrouper(cle, []), groupes: [{ cle: `${cle}/0`, objets: [placer(o, 0, 0, s.angle)], boite: b, pas: PERIODE_FUMEE / PHASES_FUMEE, phases: PHASES_FUMEE, palierMax: 64, nuit: false }] };
    }
  }
}

const contenus = new Map<string, Contenu>();

/** Les objets d'un sujet, gardés un moment : ses cases sont peintes l'une après l'autre. */
function contenuDe(cle: string, s: Sujet): Contenu {
  let c = contenus.get(cle);
  if (!c) {
    c = preparer(cle, s);
    if (contenus.size >= 40) contenus.delete(contenus.keys().next().value!);
    contenus.set(cle, c);
  }
  return c;
}

// ---------------------------------------------------------------- Peinture

function peindre(ctx: CanvasRenderingContext2D, objets: readonly ObjetScene[], b: Boite, palier: number, px: number, py: number, env: Env): void {
  for (const o of objets) {
    ctx.save();
    ctx.setTransform(palier, 0, 0, palier, px - b.x0 * palier, py - b.y0 * palier);
    // Un calque, pour que l'objet s'éclaircisse d'un seul bloc (la couronne d'un arbre qu'on abat).
    if (o.opacite !== undefined && o.opacite < 0.997 && o.opacite > 0.003) {
      const calque = contexte(ctx.canvas.width, ctx.canvas.height);
      calque.setTransform(ctx.getTransform());
      o.dessiner(calque, env);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = o.opacite;
      ctx.drawImage(calque.canvas, 0, 0);
    } else o.dessiner(ctx, env);
    ctx.restore();
  }
}

/**
 * Peinture par le processeur (`willReadFrequently`), jamais par la carte graphique : dans un ouvrier elle ne gêne
 * personne, alors que des milliers de petits tracés confiés à la carte feraient hoqueter l'affichage.
 */
function contexte(l: number, h: number): CanvasRenderingContext2D {
  return creerCanevas(l, h).getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
}

const enImage = (ctx: CanvasRenderingContext2D): ImageBitmap | HTMLCanvasElement => {
  const c = ctx.canvas as unknown as OffscreenCanvas;
  return typeof c.transferToImageBitmap === 'function' ? c.transferToImageBitmap() : ctx.canvas;
};

/** Marge de sécurité autour d'une case, en mètres : les motifs à cheval sur deux cases y sont peints des deux côtés. */
const MARGE_CASE = 0.3;

function peindrePartie(ctx: CanvasRenderingContext2D, p: Partie, objets: readonly ObjetScene[], palier: number, px: number, py: number, env: Env): void {
  if (!p.reflet) return peindre(ctx, objets, p.boite, palier, px, py, env);
  peindreReflet(ctx, contexte(ctx.canvas.width, ctx.canvas.height), (c, metal) => peindre(c, objets, p.boite, palier, px, py, { ...env, nuit: 1, metal }));
}

class Deborde extends Error {}

function peindreCase(p: Partie, objets: readonly ObjetScene[], heure: number | undefined, variante: Variante, phase: number, palier: number, colonne: number, ligne: number, climat?: Climat, controle = false): ImageFaite {
  const g = grilleDe(p.boite, palier);
  const cle = cleImage(p, variante, phase, palier, colonne, ligne);
  const env = envPeinture(palier, variante, phase * p.pas + 0.4, heure, climat);
  if (g.colonnes * g.lignes === 1) {
    const ctx = contexte(g.l, g.h);
    peindrePartie(ctx, p, objets, palier, 0, 0, env);
    if (controle && !p.reflet && touche(ctx)) throw new Deborde();
    return { cle, image: enImage(ctx), l: g.l, h: g.h, bord: 0 };
  }
  const T = TUILE;
  const l = Math.min(T, g.l - colonne * T);
  const h = Math.min(T, g.h - ligne * T);
  const m = Math.ceil(MARGE_CASE * palier);
  const large = contexte(l + 2 * m, h + 2 * m);
  peindrePartie(large, p, objets, palier, m - colonne * T, m - ligne * T, env);
  const ctx = contexte(l + 2, h + 2);
  ctx.drawImage(large.canvas, 1 - m, 1 - m);
  return { cle, image: enImage(ctx), l: l + 2, h: h + 2, bord: 1 };
}

/**
 * Plusieurs cases voisines d'un seul geste. Une longue clôture se dessine en entier pour chaque case : autant n'en payer
 * le tracé qu'une fois, puis découper.
 */
function peindreLot(p: Partie, objets: readonly ObjetScene[], heure: number | undefined, variante: Variante, phase: number, palier: number, colonne: number, ligne: number, lot: number, climat?: Climat): ImageFaite[] {
  const g = grilleDe(p.boite, palier);
  const T = TUILE;
  const [c0, l0] = [Math.floor(colonne / lot) * lot, Math.floor(ligne / lot) * lot];
  const [c1, l1] = [Math.min(g.colonnes, c0 + lot), Math.min(g.lignes, l0 + lot)];
  const m = Math.ceil(MARGE_CASE * palier);
  const [L, H] = [Math.min(g.l, c1 * T) - c0 * T, Math.min(g.h, l1 * T) - l0 * T];
  const large = contexte(L + 2 * m, H + 2 * m);
  peindrePartie(large, p, objets, palier, m - c0 * T, m - l0 * T, envPeinture(palier, variante, phase * p.pas + 0.4, heure, climat));
  const res: ImageFaite[] = [];
  for (let l = l0; l < l1; l++) {
    for (let c = c0; c < c1; c++) {
      const [w, h] = [Math.min(T, g.l - c * T), Math.min(T, g.h - l * T)];
      const ctx = contexte(w + 2, h + 2);
      ctx.drawImage(large.canvas, 1 - m - (c - c0) * T, 1 - m - (l - l0) * T);
      res.push({ cle: cleImage(p, variante, phase, palier, c, l), image: enImage(ctx), l: w + 2, h: h + 2, bord: 1 });
    }
  }
  return res;
}

/** Place à explorer pour trouver l'emprise peinte d'un sujet qui ne la connaît pas d'avance. */
function rayonEssai(s: Sujet): Boite {
  // Une arche de haie et ses poteaux débordent un peu plus.
  if (s.genre === 'trace') return agrandir(boite(s.trace), s.portails ? 1.8 : 1.2);
  if (s.genre === 'exterieur') {
    const f = ficheExterieur(s.type);
    const r = f?.mode === 'pose' ? Math.max(1.7, f.rayon * 1.7 + (f.portee ?? 0)) : 2;
    // La fumée d'un atelier s'en va bien au-delà de lui.
    return agrandir({ x0: 0, y0: 0, x1: 0, y1: 0 }, (r + (s.ouvrage && !surPlace(s.type) ? 1.6 : 0)) * s.echelle);
  }
  if (s.genre === 'lieu') return agrandir({ x0: 0, y0: 0, x1: 0, y1: 0 }, s.lieu.rayon * 1.6 + 2);
  // La litière et la cloison du râtelier vont bien plus loin que lui.
  if (s.genre === 'meuble') return agrandir({ x0: 0, y0: 0, x1: 0, y1: 0 }, Math.hypot(s.l ?? 0, s.h ?? 0) / 2 + (s.type === 'ratelier_foin' ? 2.7 : MEUBLES[s.type]?.capacite && 'cases' in MEUBLES[s.type]!.capacite! ? 0.5 + Math.hypot(MEUBLES[s.type]!.l, MEUBLES[s.type]!.h) / 2 : 1.5));
  return { x0: -2, y0: -2, x1: 2, y1: 2 };
}

/** Un environnement qui retient si le dessin a consulté la nuit ou le temps. */
function espionner(vrai: Env): { env: Env; lu: { nuit: boolean; temps: boolean } } {
  const lu = { nuit: false, temps: false };
  const env = Object.defineProperties({ ...vrai }, {
    nuit: { enumerable: true, get: () => ((lu.nuit = true), vrai.nuit) },
    temps: { enumerable: true, get: () => ((lu.temps = true), vrai.temps) },
  });
  return { env, lu };
}

/**
 * Peint un petit essai et rend les pixels. Il note aussi ce que le dessin a consulté : un dessin qui n'a lu ni la nuit
 * ni le temps n'en dépend pas, inutile de le repeindre cinq fois pour s'en assurer.
 */
function essai(objets: readonly ObjetScene[], b: Boite, palier: number, variante: Variante, temps: number, climat?: Climat): { data: Uint8ClampedArray; l: number; h: number; litNuit: boolean; litTemps: boolean } {
  const l = Math.max(1, Math.ceil((b.x1 - b.x0) * palier));
  const h = Math.max(1, Math.ceil((b.y1 - b.y0) * palier));
  const ctx = contexte(l, h);
  const { env, lu } = espionner(envPeinture(palier, variante, temps, undefined, climat));
  peindre(ctx, objets, b, palier, 0, 0, env);
  return { data: ctx.getImageData(0, 0, l, h).data, l, h, litNuit: lu.nuit, litTemps: lu.temps };
}

const differents = (a: Uint8ClampedArray, b: Uint8ClampedArray): boolean => {
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i]! - b[i]!) > 10) return true;
  return false;
};

/** Pour chaque famille d'objet, ce qui change dans son dessin : trouvé une fois en comparant des essais. */
const habitudes = new Map<string, { nuit: boolean; phases: Record<Variante, number> }>();

/** Place réellement peinte par des objets, trouvée sur un petit essai. */
function boitePeinte(s: Sujet, objets: readonly ObjetScene[], climat?: Climat, temps = 0.4): Boite {
  const palier = s.genre === 'trace' ? 12 : 20;
  const zone = rayonEssai(s);
  const { data, l, h } = essai(objets, zone, palier, 'jour', temps, climat);
  let [x0, y0, x1, y1] = [l, h, 0, 0];
  for (let y = 0, i = 3; y < h; y++) {
    for (let x = 0; x < l; x++, i += 4) {
      if (data[i]! < 3) continue;
      if (x < x0) x0 = x;
      if (x >= x1) x1 = x + 1;
      if (y < y0) y0 = y;
      y1 = y + 1;
    }
  }
  if (x1 <= x0) [x0, y0, x1, y1] = [0, 0, 1, 1];
  return { x0: zone.x0 + (x0 - 1.5) / palier, y0: zone.y0 + (y0 - 1.5) / palier, x1: zone.x0 + (x1 + 1.5) / palier, y1: zone.y0 + (y1 + 1.5) / palier };
}

/**
 * Place d'un arbre ou d'un rocher sauvage : connue d'avance (mesurée une fois sur tous les modèles, toute l'année),
 * large d'une part fixe de son rayon. On épargne ainsi un essai par dessin, et les étapes de l'année se superposent.
 */
function boiteSauvage(s: Extract<Sujet, { genre: 'sauvage' }>, couche: Couche): Boite {
  const f = ficheExterieur(s.type);
  const rayon = estRocherSauvage(s.type) ? ROCHERS[s.type].modeles[s.modele % ROCHERS[s.type].modeles.length]!.rayon : f?.mode === 'pose' ? f.rayon : 2;
  const r = rayon * s.echelle * (couche === 'exterieurHaut' ? 1.3 : 1.55) + 0.1;
  return { x0: -r, y0: -r, x1: r, y1: r };
}

const boitesAnnee = new Map<string, readonly Boite[] | null>();
const unir = (a: Boite, b: Boite): Boite => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) });

/**
 * Une même place pour toute l'année : deux étapes voisines se superposent alors au pixel près, et se mêlent sans
 * trembler. L'été a les plus grandes couronnes, l'automne des feuilles au sol, l'hiver de la neige : on mesure les trois.
 * `null` si la chose n'a pas les mêmes parties toute l'année.
 */
function boitesDeLAnnee(s: Sujet, cle: string): readonly Boite[] | null {
  let b = boitesAnnee.get(cle);
  if (b === undefined) {
    const saisons = ETAPES_EXTREMES.map(({ climat }) => ({ climat, groupes: preparer(cle, { ...s, climat } as Sujet).groupes }));
    const n = saisons[0]!.groupes.length;
    b = saisons.every((q) => q.groupes.length === n) ? Array.from({ length: n }, (_, i) => saisons.map((q) => boitePeinte(s, q.groupes[i]!.objets, q.climat)).reduce(unir)) : null;
    if (boitesAnnee.size > 600) boitesAnnee.delete(boitesAnnee.keys().next().value!);
    boitesAnnee.set(cle, b);
  }
  return b;
}

/** Exemplaires mesurés par famille. */
const GRAINES_MESURE = [11, 47, 83, 131, 197, 263, 311, 379] as const;
const LONG_MESURE = 3;
/** Objets que la mesure de leur famille coupait : ceux-là sont mesurés un par un. */
const debordent = new Set<string>();

type SujetDeFamille = Extract<Sujet, { genre: 'exterieur' | 'trace' | 'meuble' }>;
const cleFamille = (s: SujetDeFamille): string => `${s.genre[0]}|${s.type}|${s.modele}`;

/** Une serre ne fume pas, et tient toujours dans la même place, quoi qu'il y pousse : la table des familles vaut pour tous ses états. */
const surPlace = (type: string): boolean => type.endsWith('_serre');
/** Demi-côté de la place d'un arbre qui grandit : celle de l'adulte rapetissée de `k`, à tous les angles, et de quoi loger son tuteur. */
export const placeDuJeune = (adulte: readonly [number, number, number, number], k: number): number => k * Math.hypot(Math.max(-adulte[0], adulte[2]), Math.max(-adulte[1], adulte[3])) * 0.86 + 0.46;
/**
 * Place des parties d'un objet du joueur, lue dans la table de `places.ts`. L'essai qui la mesure coûte autant que le vrai
 * dessin : le faire pour chaque objet doublait ou triplait l'attente devant une vue neuve. `null` : à mesurer soi-même.
 */
function placesDeFamille(s: Sujet): readonly Boite[] | null {
  // Par terre, un objet n'a plus la place des siens.
  if (('decroche' in s && s.decroche) || ('portails' in s && s.portails) || ('couche' in s && s.couche) || ('ouvrage' in s && s.ouvrage && !surPlace(s.type))) return null;
  if ((s.genre !== 'exterieur' && s.genre !== 'trace' && s.genre !== 'meuble') || (s.genre === 'meuble' && (s.l || s.h))) return null;
  const f = FAMILLES[cleFamille(s)];
  if (!f) return null;
  return f.places.map(([x0, y0, x1, y1]) => {
    if (s.genre === 'trace') return agrandir(boite(s.trace), Math.max(-x0, -y0, x1 - LONG_MESURE, y1));
    const jeune = s.genre === 'exterieur' ? s.jeune : undefined;
    const k = s.genre === 'exterieur' ? s.echelle * (jeune?.couronne ?? 1) : 1;
    if (jeune) { const r = placeDuJeune([x0, y0, x1, y1], k); return { x0: -r, y0: -r, x1: r, y1: r }; }
    return boite([[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => tourner({ x: x! * k, y: y! * k }, s.angle)));
  });
}

/** Refait la table de `places.ts` (voir `src/jeu/banc/places.mjs`) : place au plus large de l'année, et ce qui change la nuit ou bouge. */
export function mesurerFamilles(): Record<string, Famille> {
  const res: Record<string, Famille> = {};
  const ajouter = (type: string, modele: number, genre: SujetDeFamille['genre']): void => {
    const un = (graine: number): SujetDeFamille => (genre === 'trace' ? { genre, type, modele, graine, ferme: false, trace: [{ x: 0, y: 0 }, { x: LONG_MESURE, y: 0 }] } : genre === 'meuble' ? { genre, type, modele, graine, angle: 0 } : { genre, type, modele, graine, angle: 0, echelle: 1 });
    const mesures = GRAINES_MESURE.map((g) => (genre === 'meuble' ? preparer('', un(g)).groupes.map((q) => boitePeinte(un(g), q.objets)) : boitesDeLAnnee(un(g), `famille|${genre}|${type}|${modele}|${g}`)));
    const [m] = mesures;
    if (!m || !mesures.every((q) => q?.length === m.length)) return;
    // Un dixième de plus que le plus grand des quatre : un exemplaire peut toujours être un peu plus touffu.
    const places = m.map((_, i) => {
      const u = mesures.map((q) => q![i]!).reduce(unir);
      const d = 0.05 * Math.min(u.x1 - u.x0, u.y1 - u.y0) + 0.02;
      return [u.x0 - d, u.y0 - d, u.x1 + d, u.y1 + d].map((v) => Math.round(v * 100) / 100) as [number, number, number, number];
    });
    const s = un(11);
    const c = preparer('', s);
    const habitudes = mesurer({ ...s, ...(genre === 'meuble' ? {} : { climat: ETAPES_EXTREMES[0]!.climat }) } as Sujet, c, 32).map((p) => [Number(p.nuit), p.phases.jour, p.phases.nuit] as [number, number, number]);
    res[cleFamille(s)] = { places, habitudes };
  };
  for (const [type, f] of Object.entries({ ...EXTERIEUR, ...MOBILIER })) if (f.categorie !== 'route') f.modeles.forEach((_, i) => ajouter(type, i, f.mode === 'trace' ? 'trace' : 'exterieur'));
  for (const [type, f] of Object.entries(MEUBLES)) f.modeles.forEach((_, i) => ajouter(type, i, 'meuble'));
  return res;
}

/** Peint d'autres exemplaires que ceux de la table, sous plusieurs angles et à toutes les saisons, et rend ceux qui en sortent. */
export function verifierFamilles(): string[] {
  const sortis: string[] = [];
  for (const cle of Object.keys(FAMILLES)) {
    const [g, type, m] = cle.split('|') as [string, string, string];
    const modele = Number(m);
    let n = 0;
    for (const [i, graine] of [5, 29, 401].entries()) {
      for (const { climat } of g === 'm' ? [ETAPES_EXTREMES[0]!] : ETAPES.filter((_, k) => k % 3 === i)) {
        const s: Sujet = g === 't' ? { genre: 'trace', type, modele, graine, ferme: false, trace: [{ x: 0, y: 0 }, { x: 4, y: 1 }, { x: 6, y: 4 }], climat } : g === 'm' ? { genre: 'meuble', type, modele, graine, angle: i * 0.7 } : { genre: 'exterieur', type, modele, graine, angle: i * 0.7, echelle: 0.8 + i * 0.3, climat };
        const places = placesDeFamille(s)!;
        const { groupes } = preparer('', s);
        if (groupes.length !== places.length || groupes.some((q, k) => {
          const { data, l, h } = essai(q.objets, places[k]!, 24, 'jour', 0.4, g === 'm' ? undefined : climat);
          for (let y = 0, j = 3; y < h; y++) for (let x = 0; x < l; x++, j += 4) if (data[j]! > 40 && (!x || !y || x === l - 1 || y === h - 1)) return true;
          return false;
        })) n++;
      }
    }
    if (n) sortis.push(`${cle} (${n})`);
  }
  return sortis;
}

/** Le dessin touche-t-il le bord de son image ? Alors la place prévue était trop petite. */
function touche(ctx: CanvasRenderingContext2D): boolean {
  const { width: l, height: h } = ctx.canvas;
  for (const [x, y, w, k] of [[0, 0, l, 1], [0, h - 1, l, 1], [0, 0, 1, h], [l - 1, 0, 1, h]] as const) {
    const { data } = ctx.getImageData(x, y, w, k);
    for (let i = 3; i < data.length; i += 4) if (data[i]! > 40) return true;
  }
  return false;
}

function mesurer(s: Sujet, contenu: Contenu, voulu: number, nue?: string, places?: readonly Boite[], /** Clé de l'objet, si l'on peut se fier à la table des familles. */ cle?: string): Partie[] {
  // Ce qui luit se juge en été : la neige du dessin s'assombrit la nuit, mais la teinte de l'écran s'en charge déjà.
  const ete = contenu.climat ? ETAPES_EXTREMES[0]!.climat : undefined;
  const gele = (contenu.climat?.gel ?? 0) > 0.8;
  const connue = cle !== undefined && !debordent.has(cle) ? placesDeFamille(s) : null;
  const annee = connue ?? (nue && s.genre !== 'sauvage' && s.genre !== 'maison' && contenu.groupes.some((g) => !g.boite) ? boitesDeLAnnee(s, nue) : null);
  const table = connue && !gele && (s.genre === 'exterieur' || (s.genre === 'meuble' && !s.teinte)) ? FAMILLES[cleFamille(s)]!.habitudes : null;
  return contenu.groupes.map((g, rang) => {
    const couche = g.objets[0]!.couche;
    let b = g.boite ?? (s.genre === 'sauvage' ? boiteSauvage(s, couche) : places?.length === contenu.groupes.length ? places[rang] : annee?.length === contenu.groupes.length ? annee[rang] : undefined);
    if (!b) {
      b = boitePeinte(s, g.objets, contenu.climat);
    }
    const famille = s.genre === 'meuble' || s.genre === 'exterieur' ? `${s.type}|${s.modele}|${s.genre === 'meuble' ? (s.teinte ?? '') : (s.ouvrage?.atelier ?? '')}|${rang}|${gele}` : s.genre;
    let habitude = g.nuit === undefined || g.phases === undefined ? habitudes.get(famille) : undefined;
    const su = table?.length === contenu.groupes.length && !habitude && g.nuit === undefined && g.phases === undefined ? table[rang] : undefined;
    if (su) habitude = { nuit: !!su[0], phases: { jour: su[1], nuit: su[2] } };
    if (!habitude) {
      if (g.phases !== undefined || s.genre === 'maison') habitude = { nuit: !!g.nuit, phases: { jour: g.phases ?? 1, nuit: g.phases ?? 1 } };
      else {
        const voir = (v: Variante, t: number): ReturnType<typeof essai> => essai(g.objets, b!, Math.min(32, 200 / Math.max(b!.x1 - b!.x0, b!.y1 - b!.y0)), v, t, gele && t > 1 ? contenu.climat : ete);
        const jour = voir('jour', 0.4);
        const nuit = jour.litNuit ? voir('nuit', 0.4) : jour;
        // Seuls les meubles et les feux du dehors ont des flammes ou de la vapeur.
        const bougePeutEtre = s.genre === 'meuble' || (s.genre === 'exterieur' && couche !== 'sol' && !!ficheExterieur(s.type)?.lumiere);
        const bouge = (v: Variante, a: ReturnType<typeof essai>): number => (bougePeutEtre && a.litTemps && (differents(a.data, voir(v, 1.9).data) || differents(a.data, voir(v, 3.1).data)) ? PHASES : 1);
        const phases = bouge('jour', jour);
        habitude = { nuit: nuit !== jour && differents(jour.data, nuit.data), phases: { jour: phases, nuit: nuit === jour ? phases : bouge('nuit', nuit) } };
        habitudes.set(famille, habitude);
      }
    }
    const palierMax = g.palierMax ?? 256;
    return {
      cles: { jour: g.cle, nuit: s.genre === 'maison' && g.clarte ? `${g.cle}|${suffixeLumiere(s.puissances)}` : g.cle },
      rang, couche, avecToit: !!g.avecToit || couche === 'toit', reflet: !!g.reflet, boite: b, ...habitude, facteurNuit: couche === 'meuble' ? 3 : 1, pas: g.pas ?? PAS_FLAMME,
      palierMax, palierBase: Math.min(palierEntier(b, voulu), palierMax),
    };
  });
}

function silhouettes(cle: string, objets: ObjetScene[], palier: number, images: ImageFaite[], deja: ReadonlySet<string>, climat?: Climat): { maillage: Maillage | null; tampons: TamponFait[] } {
  let releve: ReturnType<typeof enregistrerOmbre>;
  try {
    releve = enregistrerOmbre(objets, climat ? { ...JOUR, climat } : JOUR);
  } catch (e) {
    // Mieux vaut un objet sans ombre qu'un objet invisible ; les tests, eux, refusent.
    console.error(`Moteur, ombre incomprise (${cle}) : ${String(e)}`);
    releve = { maillage: null, tampons: [] };
  }
  const { maillage, tampons } = releve;
  return {
    maillage,
    tampons: tampons.map(({ feuillage, ...t }, i) => {
      let b = boite([...feuillage.fond, ...feuillage.masses.flatMap((m) => m.touffes)].flatMap((q) => [{ x: q.x - q.r * 1.2, y: q.y - q.r * 1.2 }, { x: q.x + q.r * 1.2, y: q.y + q.r * 1.2 }]));
      b = agrandir(b, 0.05);
      const cleT = `${cle}/ombre${i}`;
      if (!deja.has(cleT)) {
        const px = Math.min(palier, 45, 512 / Math.max(b.x1 - b.x0, b.y1 - b.y0));
        const l = Math.ceil((b.x1 - b.x0) * px);
        const h = Math.ceil((b.y1 - b.y0) * px);
        const ctx = contexte(l, h);
        ctx.setTransform(l / (b.x1 - b.x0), 0, 0, h / (b.y1 - b.y0), (-b.x0 * l) / (b.x1 - b.x0), (-b.y0 * h) / (b.y1 - b.y0));
        ctx.fillStyle = '#fff';
        ctx.fill(silhouetteFeuillage(feuillage));
        images.push({ cle: cleT, image: enImage(ctx), l, h, bord: 0 });
      }
      return { ...t, cle: cleT, boite: b };
    }),
  };
}

// ---------------------------------------------------------------- Sol de la carte

let carte: Carte | null = null;
let gues: readonly Gue[] = [];

/** Donne à l'atelier la carte dont il peindra les tuiles. Elle voyage une seule fois. */
export function poserCarte(c: Carte, g: readonly Gue[] = []): void {
  carte = c;
  recues = [];
  gues = g;
}

const ETE: Climat = { saison: 'ete', jourDeSaison: 7, annee: 1, poids: { printemps: 0, ete: 1, automne: 0, hiver: 0 }, neige: 0, gel: 0 };

/** Derniers îlots de sol peint décrits : un chemin traverse beaucoup de tuiles, son contour ne se calcule qu'une fois. */
const ILOTS_GARDES = 24;
const decrits = new Map<string, ObjetScene[]>();
function objetsIlot(i: Ilot): ObjetScene[] {
  const o = decrits.get(i.cle) ?? creerDallages(i.dallages);
  decrits.delete(i.cle);
  decrits.set(i.cle, o);
  if (decrits.size > ILOTS_GARDES) decrits.delete(decrits.keys().next().value!);
  return o;
}

/** Jusqu'à ce niveau (px/m), un pavé fait moins d'un pixel : un échantillon de la matière, répété, suffit. Ces tuiles arrivent les premières. */
const SOLS_DE_LOIN = 4;
/** Côté de l'échantillon (m) ; il se répète sur la grille du monde. */
const ECHANTILLON = 16;
const echantillons = new Map<string, CanvasImageSource>();
function echantillon(sol: string, graine: number, env: Env, e: number, climat: string): CanvasImageSource {
  const cle = `${sol}|${graine}|${e}|${climat}`;
  let q = echantillons.get(cle);
  if (!q) {
    // Peint deux fois trop fin, puis réduit : le grain reste, sans scintiller. Au milieu d'une grande étendue, donc sans bord.
    const [n, debut] = [ECHANTILLON * e, 4];
    const cote = 2 * (ECHANTILLON + 2 * debut);
    const fin = contexte(2 * n, 2 * n);
    fin.setTransform(2 * e, 0, 0, 2 * e, -debut * 2 * e, -debut * 2 * e);
    const lignes = Array.from({ length: cote }, () => [0, cote]);
    for (const o of creerDallages([{ sol, graine, cases: { largeur: cote, hauteur: cote, lignes } }])) o.dessiner(fin, { ...env, pxParM: 2 * e });
    const ctx = contexte(n, n);
    ctx.drawImage(fin.canvas, 0, 0, n, n);
    echantillons.set(cle, (q = ctx.canvas));
    if (echantillons.size > 40) echantillons.delete(echantillons.keys().next().value!);
  }
  return q;
}
function peindreIlotDeLoin(ctx: CanvasRenderingContext2D, i: Ilot, env: Env, e: number, neige: number): void {
  for (const { sol, graine, cases } of i.dallages) {
    const m = SOLS[sol];
    if (!m) continue;
    ctx.beginPath();
    for (const c of contoursMasque(cases)) {
      diagonales(c).forEach((p, k) => (k ? ctx.lineTo(p.x * COTE_DALLE, p.y * COTE_DALLE) : ctx.moveTo(p.x * COTE_DALLE, p.y * COTE_DALLE)));
      ctx.closePath();
    }
    const motif = ctx.createPattern(echantillon(sol, graine, env, e, env.climat ? JSON.stringify(env.climat.poids) + env.climat.neige : ''), 'repeat');
    if (!motif) continue;
    motif.setTransform({ a: 1 / e, b: 0, c: 0, d: 1 / e, e: 0, f: 0 });
    ctx.fillStyle = motif;
    ctx.fill('evenodd');
    ctx.strokeStyle = neige > 0.3 ? `rgba(238,242,248,${0.8 * neige})` : bordDe(m) === 'terre' ? 'rgba(70,92,34,0.4)' : 'rgba(84,78,60,0.4)';
    ctx.lineWidth = 0.32;
    ctx.stroke();
  }
}

/** Chaque tuile apporte sa copie ; garder la première évite de tout relire pour les suivantes. */
let recues: Fouilles[] = [];
const fouillesRecues = (f: Fouilles): Fouilles => {
  const la = recues.find((q) => q.no === f.no);
  // Quelques-unes : l'étage regardé et ses voisins, peints d'avance.
  if (!la) recues = [f, ...recues.slice(0, 3)];
  return la ?? f;
};

function peindreTuile(d: Extract<Demande, { type: 'tuile' | 'voile' }>): ImageFaite[] {
  if (!carte) throw new Error('Tuile demandée avant la carte.');
  const e = d.niveau;
  const n = TUILE_SOL + 2;
  const [x, y] = [(d.i * TUILE_SOL - 1) / e, (d.j * TUILE_SOL - 1) / e];
  const ctx = contexte(n, n);
  ctx.setTransform(e, 0, 0, e, 0, 0);
  if (d.type === 'voile') dessinerBrouillard(ctx, d.decouvert, x, y, n / e, n / e, { echelle: e, graine: carte.graine });
  else {
    const options = { echelle: e, climat: d.climat ?? ETE, simplifie: d.famille === 'ancien' };
    // La clé d'une tuile dit son étape de l'année : crue, glace et neige du gué y sont toujours celles du climat peint.
    peindreTerrain(ctx, carte, gues, x, y, n / e, n / e, options, d.fouilles ? fouillesRecues(d.fouilles) : null);
  }
  if (d.type === 'tuile' && d.ilots) {
    ctx.setTransform(e, 0, 0, e, -x * e, -y * e);
    const env: Env = { ...JOUR, pxParM: e, ...(d.climat && { climat: d.climat }) };
    for (const i of d.ilots) {
      if (e <= SOLS_DE_LOIN) peindreIlotDeLoin(ctx, i, env, e, d.climat?.neige ?? 0);
      else for (const o of objetsIlot(i)) o.dessiner(ctx, env);
    }
  }
  if (d.type === 'tuile' && d.fouilles?.etage) {
    ctx.setTransform(e, 0, 0, e, 0, 0);
    peindreEtage(ctx, carte, fouillesRecues(d.fouilles), x, y, n / e, n / e, { echelle: e, climat: d.climat ?? ETE, simplifie: d.famille === 'ancien' });
  }
  const pleins = d.type === 'voile' ? { pleins: placesVoilees(ctx.getImageData(0, 0, n, n).data, n) } : {};
  return [{ cle: d.cle, image: enImage(ctx), l: n, h: n, bord: 1, ...pleins }];
}

/** Exécute une demande. Seul point d'entrée de l'atelier. */
export function fabriquer(d: Demande): Livraison {
  const debut = performance.now();
  if (d.type === 'tuile' || d.type === 'voile') return { cle: d.cle, images: peindreTuile(d), ms: performance.now() - debut };
  const contenu = contenuDe(d.cle.split('§')[0]!, d.sujet);
  const cleSujet = d.cle.split('§')[0]!;
  const images: ImageFaite[] = [];
  if (d.type === 'image') {
    const { objets } = contenu.groupes[d.partie.rang]!;
    if ((d.lot ?? 1) > 1) images.push(...peindreLot(d.partie, objets, contenu.heure, d.variante, d.phase, d.palier, d.colonne, d.ligne, d.lot!, contenu.climat));
    else images.push(peindreCase(d.partie, objets, contenu.heure, d.variante, d.phase, d.palier, d.colonne, d.ligne, contenu.climat));
    return { cle: d.cle, images, ms: performance.now() - debut };
  }
  const deja = new Set(d.deja);
  const parties = mesurer(d.sujet, contenu, d.palier, d.nue, d.places, d.rapide ? d.cle : undefined);
  const controle = !!d.rapide && !debordent.has(d.cle) && !!placesDeFamille(d.sujet);
  const ombres = contenu.ombres.map((o, i): OmbreFaite => ({ groupe: o.groupe, role: o.role, ...silhouettes(`${cleSujet}/${i}`, o.objets, d.palier, images, deja, contenu.climat) }));
  for (const p of parties) {
    if (d.roles && !d.roles.includes(p.couche)) continue;
    if (p.reflet && !d.variantes.includes('nuit')) continue;
    for (const v of p.nuit ? d.variantes : (['jour'] as const)) {
      const cle = cleImage(p, v, 0, p.palierBase, 0, 0);
      if (deja.has(cle)) continue;
      try {
        images.push(peindreCase(p, contenu.groupes[p.rang]!.objets, contenu.heure, v, 0, p.palierBase, 0, 0, contenu.climat, controle));
      } catch (e) {
        if (!(e instanceof Deborde)) throw e;
        debordent.add(d.cle);
        const l = fabriquer({ ...d, places: undefined });
        return { ...l, ms: performance.now() - debut };
      }
    }
  }
  const { lumieres, lumieresFermees, pastilles } = contenu;
  return { cle: d.cle, fiche: { angle: angleDe(d.sujet), parties, ombres, lumieres, lumieresFermees, pastilles }, images, ms: performance.now() - debut };
}
