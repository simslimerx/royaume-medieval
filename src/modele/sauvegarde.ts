import { ficheExterieur } from '../donnees/exterieur';
import { MURS, SOLS, TOITS } from '../donnees/materiaux';
import { MEUBLES } from '../donnees/meubles';
import { COTE_CARTE, type TailleCarte, VERSION_GENERATEUR } from '../carte/contrat';
import { type Dallage, type EtatJeu, type ExterieurPose, type MeublePose, type PartieCarte, type SauvageChange, type TracePose, VERSION_DEMEURES, VERSION_ETAT } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { estAchevee, retenirDebout } from '../simulation/agrandir';
import { lireSimulation } from '../simulation/sauvegarde';
import { oublierLesDisparus } from '../simulation/entames';
import { avecDallages, grilleSol, rognerDallages } from './dallage';
import { ecrireMurs, lireMurs } from './lecture-murs';
import { mursMonde } from './murs-monde';
import { placerMeuble } from './place-meuble';
import { type EtatModele, compteurDe, compteurValable, batis, boiteMaison, contoursMonde, etatInitial, maisonDe, numeroDe, numeros, pieceSous, poseMonde, rattacherA, tailleMeuble } from './etat';
import { estPoint, penetration, segmentDans, versMonde } from './geometrie';
import { batisAutour, boitePoint, maisonsAutour } from './index-spatial';
import { casesDes, coderMasque, decoderMasque, morceaux, plagesDe, retirerPlages } from './masque';
import { TAILLE_TAPIS } from './meubles';
import { carteBranchee, constructible, coteBrouillard, genererCarte } from './monde';
import { convertirRoutes } from './conversion-routes';
import { estRoute } from './ponts';
import { avecPortails, lirePortails } from './portails';
import { accorderPonts, avecTabliers, lirePonts } from './tabliers';
import { dissiper, nouvellePartieCarte } from './territoire';
import { type TraceEcrite, champTexte } from './texte';
import { type Ouverture, type Piece, type PlanMaison, estEnMurs } from './plan';
import { estNiveau, niveauxDe, planDuNiveau, surBalcon, vueDuNiveau } from './etages-maison';
import { murer } from './pont';
import { lireBattants, lireHabitudes } from './portes';
import { PORTILLON_DEVENU, erreurStyle, estPortillon, porteOrdinaire } from './styles';
import { borner, calerPied, dansTerrain, fauteTrace, horsDeChezSoi, noyau, verifierPieces } from './regles';

/** Sauvegarde en texte. La lecture ne lève jamais d'erreur : elle répare ce qui peut l'être, ou explique le refus. */

export function serialiser(etat: EtatJeu): string {
  const { carte, enceintes } = etat;
  const ecrire = (m: PlanMaison): unknown => (estEnMurs(m) ? ecrireMurs(m) : m);
  return JSON.stringify({
    ...etat,
    maisons: etat.maisons.map(ecrire),
    ...((etat.simulation?.batis?.some((b) => b.debout) || etat.simulation?.demeures?.ruines.length) && {
      // Achevée, une maison tient debout telle que son plan la montre : on ne l'écrit pas deux fois (`retenirDebout` la retrouve).
      simulation: {
        ...etat.simulation, ...(etat.simulation.demeures?.ruines.length && { demeures: { ...etat.simulation.demeures, ruines: etat.simulation.demeures.ruines.map((r) => ({ ...r, plan: ecrire(r.plan) })) } }),
        ...(etat.simulation.batis && { batis: etat.simulation.batis.map(({ debout, ...b }) => { const h = etat.maisons.find((m) => m.id === b.id); return debout && !(h && estAchevee(h, b)) ? { ...b, debout: ecrire(debout) } : b; }) }),
      },
    }),
    ...(enceintes && { enceintes: enceintes.map(ecrire) }),
    ...(etat.dallages && { dallages: etat.dallages.map((d) => ({ ...d, cases: coderMasque(d.cases) })) }),
    version: etat.simulation?.demeures ? VERSION_DEMEURES : VERSION_ETAT,
    compteur: compteurDe(etat),
    ...(carte && { carte: { ...carte, possede: coderMasque(carte.possede), decouvert: coderMasque(carte.decouvert) } }),
  });
}

type Brut = Record<string, unknown>;
/** Transforme une sauvegarde de la version N (la clé) en version N + 1. */
export type Migrations = Readonly<Record<number, (brut: Brut) => Brut>>;
/** À chaque changement de format : augmenter VERSION_ETAT et ajouter ici la clé de l'ancienne version. */
export const MIGRATIONS: Migrations = {
  // Étape 2 : la carte, le calendrier et les ponts. Une partie de l'étape 1 n'a rien de tout cela : c'est une partie « Atelier ».
  1: (brut) => {
    const { carte: _carte, ...reste } = brut;
    return reste;
  },
  // Les maisons peuvent être faites de murs, et il y a des enceintes. Celles d'avant, faites de pièces, sont converties à la lecture.
  2: (brut) => brut,
  // Les ponts des sols peints et les portails des clôtures : une page restée sur l'ancienne version les perdrait. Rien à changer dans le fichier.
  3: (brut) => brut,
  // Étages de la mine, soif, fours, niveaux, sentiers et métiers nouveaux, tous facultatifs : une page restée sur l'ancienne version les effacerait en silence. Rien à changer dans le fichier.
  4: (brut) => brut,
  // Un seul passage pour tout le chapitre 5 : `simulation.elevage`, et plus tard les familles, les âges et la chasse, tous facultatifs. Une page restée sur
  // l'ancienne version les effacerait en silence : elle refuse désormais d'ouvrir, et le dit. Rien à changer dans le fichier.
  5: (brut) => brut,
};

/** Partie saine, mais dont la carte vient d'une version précédente du générateur : elle ne se rouvrira plus jamais. */
export interface Perimee {
  graine: number;
  nom?: string;
}
export type Lecture = { ok: true; etat: EtatJeu; reparations: string[] } | { ok: false; raison: string; perimee?: Perimee };

const estObjet = (v: unknown): v is Brut => typeof v === 'object' && v !== null && !Array.isArray(v);
const nombre = (v: unknown, defaut: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : defaut);
const texte = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const liste = (v: unknown): Brut[] => (Array.isArray(v) ? v.filter(estObjet) : []);
const points = (v: unknown): Vec[] => (liste(v) as unknown[]).filter(estPoint).map((p) => ({ x: p.x, y: p.y }));
const modele = (v: unknown, nb: number): number => (Number.isInteger(v) && (v as number) >= 0 && (v as number) < nb ? (v as number) : 0);
const connu = (table: object, id: unknown, defaut: string): string => (typeof id === 'string' && Object.hasOwn(table, id) ? id : defaut);

/** Applique les migrations une à une. */
export function migrer(brut: Brut, migrations: Migrations, cible: number): Brut | string {
  let v = brut['version'];
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) return 'Cette sauvegarde est abîmée : elle est illisible.';
  if (v > cible) return 'Cette sauvegarde vient d’une version plus récente du jeu.';
  let courant = brut;
  while ((v as number) < cible) {
    const etape = Object.hasOwn(migrations, v as number) ? migrations[v as number] : undefined;
    if (!etape) return 'Cette sauvegarde est trop ancienne pour être lue.';
    try {
      courant = etape(courant);
    } catch {
      return 'Cette ancienne sauvegarde n’a pas pu être convertie.';
    }
    if (!estObjet(courant)) return 'Cette ancienne sauvegarde n’a pas pu être convertie.';
    v = (v as number) + 1;
    courant = { ...courant, version: v };
  }
  return courant;
}

/** Lit une partie sauvegardée. Un champ ajouté au contrat doit être lu ici, sinon il est perdu au rechargement. */
export function deserialiser(source: string, migrations: Migrations = MIGRATIONS, version = VERSION_ETAT): Lecture {
  let brut: unknown;
  try {
    brut = JSON.parse(source);
  } catch {
    return { ok: false, raison: 'Cette sauvegarde est abîmée : elle est illisible.' };
  }
  if (!estObjet(brut)) return { ok: false, raison: 'Ce fichier n’est pas une sauvegarde du jeu.' };
  // Enregistrée avec la mise à jour des maisons : le même format, sous un numéro que les anciennes pages refusent d'ouvrir.
  const migre = migrer(version === VERSION_ETAT && brut['version'] === VERSION_DEMEURES ? { ...brut, version } : brut, migrations, version);
  if (typeof migre === 'string') return { ok: false, raison: migre };
  if (!estObjet(migre['terrain']) || !Array.isArray(migre['maisons'])) return { ok: false, raison: 'Ce fichier n’est pas une sauvegarde du jeu.' };
  try {
    return lire(migre, version);
  } catch {
    return { ok: false, raison: 'Cette sauvegarde est abîmée : elle n’a pas pu être réparée.' };
  }
}

const CARTE_CHANGEE = 'Cette partie utilise une carte que cette version du jeu ne sait plus dessiner.';

/** Relit ce que l'état retient de la carte, et refabrique la carte pour le vérifier. */
function lireCarte(b: Brut, reparer: (quoi: string) => void): PartieCarte | string {
  const taille = b['taille'];
  const graine = b['graine'];
  if (typeof taille !== 'string' || !Object.hasOwn(COTE_CARTE, taille) || typeof graine !== 'number' || !Number.isFinite(graine)) return 'Cette sauvegarde est abîmée : sa carte est illisible.';
  if (b['generateur'] !== VERSION_GENERATEUR) return CARTE_CHANGEE;
  if (!carteBranchee()) return 'La carte n’est pas encore prête : réessaie dans un instant.';
  const neuve = nouvellePartieCarte({ taille: taille as TailleCarte, graine }).carte!;
  const cote = COTE_CARTE[taille as TailleCarte];
  const n = coteBrouillard(cote);
  let possede = decoderMasque(b['possede'], cote, cote);
  if (possede) {
    // Ni eau ni montagne, et d'un seul tenant : sinon, on garde le plus grand morceau valable.
    const monde = genererCarte(neuve);
    const mauvaises = [...casesDes(possede.lignes.entries())].filter((c) => !constructible(monde, c.x, c.y));
    const propre = mauvaises.length ? retirerPlages(possede, plagesDe(mauvaises, cote, cote)) : possede;
    const parts = morceaux(propre);
    if (propre !== possede || parts.length !== 1) reparer('Le terrain abîmé a été réparé.');
    possede = parts[0] ?? null;
  }
  if (!possede) {
    reparer('Le terrain abîmé a été réparé.');
    possede = neuve.possede;
  }
  const decouvert = decoderMasque(b['decouvert'], n, n) ?? dissiper(neuve.decouvert, possede, null);
  const sauvages = liste(b['sauvages']).flatMap((s): SauvageChange[] => {
    const id = texte(s['id']);
    if (!id || !/^s:\d+:\d+:\d+$/.test(id)) return [];
    return [{ id, ...(estPoint(s) && { x: s.x, y: s.y, ...(typeof s['angle'] === 'number' && Number.isFinite(s['angle']) && { angle: s['angle'] }) }), ...(s['parTravail'] === true && { parTravail: true as const }) }];
  });
  return { ...neuve, possede, decouvert, sauvages };
}

function lire(b: Brut, version: number): Lecture {
  const reparations: string[] = [];
  const reparer = (quoi: string): void => void (reparations.includes(quoi) || reparations.push(quoi));
  const carte = estObjet(b['carte']) ? lireCarte(b['carte'], reparer) : null;
  if (typeof carte === 'string') {
    // Plus ancienne, et non plus récente : une page restée sur une vieille version du jeu ne doit pas condamner un pays neuf.
    const { generateur, graine } = b['carte'] as Brut;
    const perimee = carte === CARTE_CHANGEE && typeof generateur === 'number' && generateur < VERSION_GENERATEUR;
    return { ok: false, raison: carte, ...(perimee && { perimee: { graine: graine as number } }) };
  }
  const defaut = etatInitial();
  const t = b['terrain'] as Brut;
  const h = estObjet(b['horloge']) ? b['horloge'] : {};
  const cote = (v: unknown): number => Math.max(5, Math.min(1000, nombre(v, 20)));
  let etat: EtatModele = {
    ...defaut,
    version,
    terrain: { largeur: cote(t['largeur']), hauteur: cote(t['hauteur']), graine: nombre(t['graine'], 1) },
    horloge: { heure: ((nombre(h['heure'], 10) % 24) + 24) % 24, vitesse: ([0, 1, 2, 3, 5, 10] as const).find((v) => v === h['vitesse']) ?? 1 },
  };
  if (carte) {
    const jour = h['jour'];
    etat = {
      ...etat,
      terrain: { largeur: carte.possede.largeur, hauteur: carte.possede.hauteur, graine: carte.graine },
      horloge: { ...etat.horloge, jour: Number.isSafeInteger(jour) && (jour as number) >= 0 ? (jour as number) : 0 },
      carte,
    };
    const simulation = lireSimulation(b['simulation']);
    if (simulation) etat = { ...etat, simulation };
    else if (b['simulation'] !== undefined) reparer('Les gens et leurs réserves étaient illisibles : ils repartent de zéro.');
  }

  // Un seul usage par identifiant : les doublons et les absents en reçoivent un neuf, pris au-dessus de tous les autres.
  const numero = (source: unknown): number => numeroDe(typeof source === 'string' ? source : '');
  const maisonsBrutes = [...liste(b['maisons']), ...liste(b['enceintes'])];
  const elements = [...maisonsBrutes.flatMap((m) => [m, ...liste(m['liaisons']), ...liste(m['lucarnes']), ...[m, ...liste(m['etages'])].flatMap((e) => ['pieces', 'ouvertures', 'coins', 'murs', 'salles', 'souvenirs'].flatMap((k) => liste(e[k])))]), ...liste(b['meubles']), ...liste(b['exterieurs']), ...liste(b['traces']), ...liste(b['traces']).flatMap((t) => liste(t['portails'])), ...liste(b['dallages']), ...liste(b['ponts'])];
  const n = numeros(etat, Math.max(compteurValable(b['compteur']) ? b['compteur'] : 0, ...elements.map((e) => numero(e['id']))));
  const pris = new Set<string>();
  const identifier = (v: unknown, genre: string): string => {
    let id = texte(v);
    if (!id || pris.has(id)) {
      reparer('Des éléments en double ont été corrigés.');
      id = n.id(genre);
    }
    pris.add(id);
    return id;
  };

  for (const m of maisonsBrutes) {
    const id = identifier(m['id'], 'maison');
    const maison: PlanMaison = { id, x: nombre(m['x'], 0), y: nombre(m['y'], 0), angle: nombre(m['angle'], 0), pieces: [], ouvertures: [], toit: connu(TOITS, m['toit'], 'chaume'), graine: nombre(m['graine'], 1) };
    Object.assign(maison, lireHabitudes(m));
    const proprietaire = texte(m['proprietaire']);
    if (proprietaire) maison.proprietaire = proprietaire;
    if (Array.isArray(m['murs'])) {
      const lue = lireMurs(maison, m, { identifier, neuf: (genre) => n.id(genre === 'salle' ? 'piece' : genre), reparer, bonCoin: (c) => dansTerrain(etat.terrain, versMonde(maison, c), -0.01) });
      if (!lue) {
        reparer('Une maison sans murs a été retirée.');
        continue;
      }
      const b0 = boiteMaison(lue);
      const gene = maisonsAutour(etat, b0, 1).some((x) => contoursMonde(x).some((c) => contoursMonde(lue).some((d) => penetration(c, d).profondeur > 0.1)));
      if (gene || horsDeChezSoi(etat, { maison: lue })) reparer('Une maison impossible a été retirée.');
      else etat = lue.pieces.length ? { ...etat, maisons: [...etat.maisons, lue] } : { ...etat, enceintes: [...(etat.enceintes ?? []), lue] };
      continue;
    }
    for (const p of liste(m['pieces'])) {
      const piece: Piece = { id: identifier(p['id'], 'piece'), contour: points(p['contour']), sol: connu(SOLS, p['sol'], 'terre_battue'), mur: connu(MURS, p['mur'], 'bois') };
      const essai = { ...maison, pieces: [...maison.pieces, piece] };
      if (piece.contour.length < 3 || verifierPieces(etat, [...etat.maisons, essai], new Set([piece.id]))) reparer('Une pièce impossible a été retirée.');
      else maison.pieces.push(piece);
    }
    if (!maison.pieces.length) continue;
    for (const o of liste(m['ouvertures'])) {
      const piece = maison.pieces.find((p) => p.id === o['pieceId']);
      const cote = o['cote'];
      if (!piece || (o['type'] !== 'porte' && o['type'] !== 'fenetre') || !Number.isInteger(cote) || !piece.contour[cote as number]) {
        reparer('Une porte ou une fenêtre sans mur a été retirée.');
        continue;
      }
      const lu = texte(o['style']);
      // Une maison en pièces n'a pas de muret.
      const egare = o['type'] === 'porte' && lu !== null && estPortillon(lu);
      if (egare) reparer(PORTILLON_DEVENU);
      const style = egare ? porteOrdinaire(lu) : lu;
      const bonStyle = style !== null && !erreurStyle(o['type'], style);
      if (style !== null && !bonStyle) reparer('Un style de porte ou de fenêtre inconnu a été retiré.');
      const ouverture: Ouverture = {
        id: identifier(o['id'], 'ouverture'), type: o['type'], pieceId: piece.id, cote: cote as number,
        position: Math.max(0, Math.min(1, nombre(o['position'], 0.5))), largeur: Math.max(0.25, Math.min(3, nombre(o['largeur'], 0.9))),
        ...(bonStyle && { style }),
      };
      maison.ouvertures.push(ouverture);
    }
    // Une maison d'avant les murs : ses pièces deviennent des murs, avec les mêmes identifiants.
    etat = { ...etat, maisons: [...etat.maisons, ...murerMaison(maison, n)] };
  }

  const meubles: MeublePose[] = [];
  for (const m of liste(b['meubles'])) {
    const type = texte(m['type']) ?? '';
    if (!Object.hasOwn(MEUBLES, type) || !estPoint(m)) {
      reparer('Un meuble inconnu a été retiré.');
      continue;
    }
    const taille = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? Math.max(TAILLE_TAPIS.min, Math.min(TAILLE_TAPIS.max, v)) : undefined);
    const [l, prof, teinte] = [taille(m['l']), taille(m['h']), texte(m['teinte'])];
    const meuble: MeublePose = {
      id: identifier(m['id'], 'meuble'), type, modele: modele(m['modele'], MEUBLES[type]!.modeles.length), graine: nombre(m['graine'], 1),
      maisonId: texte(m['maisonId']), x: m.x, y: m.y, angle: nombre(m['angle'], 0),
      ...(l !== undefined && { l }), ...(prof !== undefined && { h: prof }), ...(teinte && { teinte }),
      ...((m['richesse'] === 1 || m['richesse'] === 2 || m['richesse'] === 3) && { richesse: m['richesse'] }), ...(m['ouvert'] === true && { ouvert: true as const }),
    };
    if (estNiveau(m['auNiveau'])) {
      // À l'étage : ce sont les murs de l'étage qui comptent. S'il a disparu, son meuble redescend, et la suite lui trouve une place.
      const n = m['auNiveau'];
      const vue = vueDuNiveau(etat, n);
      // Son étage peut être rouvert, sans une pièce : sur le balcon, il est toujours chez lui.
      const chez = etat.maisons.find((x) => x.id === meuble.maisonId);
      if (chez && (pieceSous(vue, poseMonde(etat, meuble))?.maison.id === chez.id || surBalcon(chez, n, meuble))) { meubles.push({ ...meuble, auNiveau: n }); continue; }
      reparer('Un meuble d’un étage abîmé est redescendu.');
    }
    const existe = etat.maisons.some((x) => x.id === meuble.maisonId);
    const pose = poseMonde(etat, meuble);
    const lieu = pieceSous(etat, pose);
    if ((existe ? meuble.maisonId : null) !== (lieu?.maison.id ?? null) || (!existe && meuble.maisonId !== null)) {
      reparer('Un meuble a changé de maison.');
      meubles.push(rattacherA(meuble, lieu?.maison ?? null, lieu ? pose : { ...pose, ...borner(etat.terrain, pose) }));
    } else meubles.push(meuble);
    const dernier = meubles[meubles.length - 1]!;
    // Dans une demeure creusée, la roche n'est pas un mur en travers : la simulation connaît ce meuble et le garde à sa place (`montagne.ts`).
    if (dernier.maisonId === null && etat.simulation?.montagne?.meubles?.some((f) => f.id === dernier.id && f.type === dernier.type && f.x === dernier.x && f.y === dernier.y)) continue;
    // En travers d'un mur : on le range à côté, ou on le retire s'il ne tient nulle part.
    const place = poseMonde(etat, dernier);
    const { l: large, h: long } = tailleMeuble(dernier);
    if (!malPlace(etat, place, large, long) && !(dernier.maisonId === null && horsDeChezSoi(etat, { meuble: dernier }))) continue;
    meubles.pop();
    const libre = placerMeuble(etat, place, place.angle, large, long);
    reparer(libre ? 'Un meuble en travers d’un mur a été rangé à côté.' : 'Un meuble en travers d’un mur a été retiré.');
    if (libre) meubles.push(rattacherA(dernier, pieceSous(etat, libre)?.maison ?? null, { ...place, ...libre }));
  }

  /** Le texte du joueur, nettoyé et borné comme à la saisie : on ne fait pas confiance au fichier. */
  const lireTexte = (type: string, brut: unknown): { texte?: string } => {
    const champ = champTexte(type, brut);
    if (brut !== undefined && champ.texte !== brut) reparer('Le texte d’une pancarte a été corrigé ou retiré.');
    return champ;
  };

  const exterieurs: ExterieurPose[] = [];
  for (const e of liste(b['exterieurs'])) {
    const type = texte(e['type']) ?? '';
    const fiche = ficheExterieur(type);
    if (fiche?.mode !== 'pose' || !estPoint(e)) {
      reparer('Un objet inconnu a été retiré.');
      continue;
    }
    const objet: ExterieurPose = {
      id: identifier(e['id'], 'objet'), type, modele: modele(e['modele'], fiche.modeles.length), graine: nombre(e['graine'], 1), x: e.x, y: e.y, angle: nombre(e['angle'], 0),
      ...(e['echelle'] !== undefined && { echelle: Math.max(0.2, Math.min(3, nombre(e['echelle'], 1))) }),
      ...lireTexte(type, e['texte']),
    };
    // Deux grands objets qui se chevauchent depuis longtemps restent comme ils sont : on ne vérifie que le pied.
    const place = calerPied(etat, objet);
    if (!place) reparer('Un objet mal placé a été retiré.');
    else {
      if (place.x !== objet.x || place.y !== objet.y) reparer('Un objet mal placé a été déplacé.');
      exterieurs.push({ ...objet, ...place });
    }
  }

  const traces: TracePose[] = [];
  for (const x of liste(b['traces'])) {
    const type = texte(x['type']) ?? '';
    const fiche = ficheExterieur(type);
    const trace = points(x['trace']);
    const ferme = x['ferme'] === true && trace.length > 2;
    if (fiche?.mode !== 'trace' || trace.length < 2 || (!estRoute(type) && fauteTrace(etat, { type, trace, ferme }, true))) {
      reparer('Un tracé impossible a été retiré.');
      continue;
    }
    const id = identifier(x['id'], 'trace');
    const portails = x['portails'] === undefined ? [] : lirePortails(x['portails'], (v) => identifier(v, 'portail'));
    const nu: TracePose = { id, type, modele: modele(x['modele'], fiche.modeles.length), graine: nombre(x['graine'], 1), trace, ferme, ...lireTexte(type, x['texte']) } satisfies TraceEcrite;
    const fini = avecPortails(nu, portails ?? []);
    if (!portails || (fini.portails?.length ?? 0) !== (x['portails'] === undefined ? 0 : (x['portails'] as unknown[]).length)) reparer('Un portail abîmé a été retiré.');
    traces.push(fini);
  }
  const dallages: Dallage[] = [];
  const { largeur, hauteur } = grilleSol(etat);
  for (const d of liste(b['dallages'])) {
    const cases = decoderMasque(d['cases'], largeur, hauteur);
    const sol = d['sol'];
    if (!cases || typeof sol !== 'string' || !Object.hasOwn(SOLS, sol) || dallages.some((x) => x.sol === sol)) {
      reparer('Un sol peint abîmé a été retiré.');
      continue;
    }
    // Une case n'a qu'un sol : le premier lu la garde.
    const seul = dallages.reduce((m, x) => retirerPlages(m, new Map(x.cases.lignes.map((l, y) => [y, l] as const).filter(([, l]) => l.length))), cases);
    if (seul !== cases) reparer('Un sol peint abîmé a été réparé.');
    dallages.push({ id: identifier(d['id'], 'dallage'), sol, graine: nombre(d['graine'], 1), cases: seul });
  }
  if (dallages.length) {
    const peint = avecDallages(etat, dallages);
    etat = rognerDallages(peint);
    if (etat !== peint) reparer('Un sol peint abîmé a été réparé.');
  }
  if (b['ponts'] !== undefined) {
    const { ponts, abimes } = lirePonts(etat, b['ponts'], (v) => identifier(v, 'pont'));
    const poses = avecTabliers(etat, ponts);
    etat = accorderPonts(poses);
    if (abimes || etat !== poses) reparer('Un pont abîmé a été retiré.');
  }
  etat = { ...etat, ...lireBattants(batis(etat).flatMap((m) => niveauxDe(m).map((n) => planDuNiveau(m, n)!)), b['portes'], b['volets'], traces.flatMap((t) => t.portails ?? [])) };
  const fini = { ...etat, meubles, exterieurs, traces, compteur: n.compteur } as EtatModele;
  return { ok: true, etat: oublierLesDisparus(retenirDebout(convertirRoutes(fini))), reparations };
}

/** Un mur redressé peut mordre d'autant sur un meuble collé contre lui (m) : cela ne se voit pas, et ne se répare pas. */
const JEU_RELECTURE = 0.02;
/** Un meuble est-il en travers d'un mur ? Seuls les murs comptent : pas la découpe d'une pièce en L. */
function malPlace(etat: EtatJeu, place: Vec & { angle: number }, l: number, h: number): boolean {
  const emprise = noyau(place, place.angle, l, h);
  return batisAutour(etat, boitePoint(place), 8).some((m) => mursMonde(m).some(([p, q]) => segmentDans(emprise, p, q, JEU_RELECTURE)));
}

const murerMaison = (m: PlanMaison, n: ReturnType<typeof numeros>): PlanMaison[] =>
  murer(m, (genre) => n.id(genre === 'salle' ? 'piece' : genre), () => { const id = n.id('maison'); return { id, graine: n.graine(id) }; });
/** Convertit en murs toutes les maisons encore faites de pièces : un état qui n'est pas passé par la lecture. Rend l'état lui-même s'il n'y en a pas. */
export function mettreEnMurs(etat: EtatJeu): EtatJeu {
  if (etat.maisons.every((m) => estEnMurs(m))) return etat;
  const n = numeros(etat);
  const maisons = etat.maisons.flatMap((m) => murerMaison(m, n));
  const suite = { ...etat, maisons, compteur: n.compteur };
  if (maisons.length === etat.maisons.length) return suite;
  // Une maison séparée en plusieurs : chaque meuble suit la pièce où il est.
  return { ...suite, meubles: etat.meubles.map((m) => { const p = poseMonde(etat, m); return rattacherA(m, pieceSous(suite, p)?.maison ?? null, p); }) };
}
