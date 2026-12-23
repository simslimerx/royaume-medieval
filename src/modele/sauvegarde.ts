import { ficheExterieur } from '../donnees/exterieur';
import { MURS, SOLS, TOITS } from '../donnees/materiaux';
import { MEUBLES } from '../donnees/meubles';
import { COTE_CARTE, type TailleCarte, VERSION_GENERATEUR } from '../carte/contrat';
import { type EtatJeu, type ExterieurPose, type MeublePose, type PartieCarte, type SauvageChange, type TracePose, VERSION_ETAT } from '../jeu/contrat';
import type { Vec } from '../rendu/contrat';
import { normaliser } from './assemblage';
import { type EtatModele, compteurDe, compteurValable, contoursMonde, etatInitial, numeroDe, numeros, pieceSous, poseMonde, rattacherA, tailleMeuble } from './etat';
import { estPoint } from './geometrie';
import { boitePoint, maisonsAutour } from './index-spatial';
import { casesDes, coderMasque, decoderMasque, morceaux, plagesDe, retirerPlages } from './masque';
import { TAILLE_TAPIS } from './meubles';
import { carteBranchee, constructible, coteBrouillard, genererCarte } from './monde';
import { avecPonts } from './ponts';
import { dissiper, nouvellePartieCarte } from './territoire';
import { type TraceEcrite, champTexte } from './texte';
import type { Ouverture, Piece, PlanMaison } from './plan';
import { erreurStyle } from './styles';
import { borner, calerPied, calerMeuble, enTravers, fauteTrace, horsDeChezSoi, verifierPieces } from './regles';

/** Sauvegarde en texte. La lecture ne lève jamais d'erreur : elle répare ce qui peut l'être, ou explique le refus. */

export function serialiser(etat: EtatJeu): string {
  const { carte } = etat;
  return JSON.stringify({
    ...etat,
    version: VERSION_ETAT,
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
};

export type Lecture = { ok: true; etat: EtatJeu; reparations: string[] } | { ok: false; raison: string };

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
  const migre = migrer(brut, migrations, version);
  if (typeof migre === 'string') return { ok: false, raison: migre };
  if (!estObjet(migre['terrain']) || !Array.isArray(migre['maisons'])) return { ok: false, raison: 'Ce fichier n’est pas une sauvegarde du jeu.' };
  try {
    return lire(migre, version);
  } catch {
    return { ok: false, raison: 'Cette sauvegarde est abîmée : elle n’a pas pu être réparée.' };
  }
}

/** Relit ce que l'état retient de la carte, et refabrique la carte pour le vérifier. */
function lireCarte(b: Brut, reparer: (quoi: string) => void): PartieCarte | string {
  const taille = b['taille'];
  const graine = b['graine'];
  if (typeof taille !== 'string' || !Object.hasOwn(COTE_CARTE, taille) || typeof graine !== 'number' || !Number.isFinite(graine)) return 'Cette sauvegarde est abîmée : sa carte est illisible.';
  if (b['generateur'] !== VERSION_GENERATEUR) return 'Cette partie utilise une carte que cette version du jeu ne sait plus dessiner.';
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
    return [{ id, ...(estPoint(s) && { x: s.x, y: s.y, ...(typeof s['angle'] === 'number' && Number.isFinite(s['angle']) && { angle: s['angle'] }) }) }];
  });
  return { ...neuve, possede, decouvert, sauvages };
}

function lire(b: Brut, version: number): Lecture {
  const reparations: string[] = [];
  const reparer = (quoi: string): void => void (reparations.includes(quoi) || reparations.push(quoi));
  const carte = estObjet(b['carte']) ? lireCarte(b['carte'], reparer) : null;
  if (typeof carte === 'string') return { ok: false, raison: carte };
  const defaut = etatInitial();
  const t = b['terrain'] as Brut;
  const h = estObjet(b['horloge']) ? b['horloge'] : {};
  const cote = (v: unknown): number => Math.max(5, Math.min(1000, nombre(v, 20)));
  let etat: EtatModele = {
    ...defaut,
    version,
    terrain: { largeur: cote(t['largeur']), hauteur: cote(t['hauteur']), graine: nombre(t['graine'], 1) },
    horloge: { heure: ((nombre(h['heure'], 10) % 24) + 24) % 24, vitesse: ([0, 1, 2, 3] as const).find((v) => v === h['vitesse']) ?? 1 },
  };
  if (carte) {
    const jour = h['jour'];
    etat = {
      ...etat,
      terrain: { largeur: carte.possede.largeur, hauteur: carte.possede.hauteur, graine: carte.graine },
      horloge: { ...etat.horloge, jour: Number.isSafeInteger(jour) && (jour as number) >= 0 ? (jour as number) : 0 },
      carte,
    };
  }

  // Un seul usage par identifiant : les doublons et les absents en reçoivent un neuf, pris au-dessus de tous les autres.
  const numero = (source: unknown): number => numeroDe(typeof source === 'string' ? source : '');
  const maisonsBrutes = liste(b['maisons']);
  const elements = [...maisonsBrutes.flatMap((m) => [m, ...liste(m['pieces']), ...liste(m['ouvertures'])]), ...liste(b['meubles']), ...liste(b['exterieurs']), ...liste(b['traces'])];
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
      const style = texte(o['style']);
      const bonStyle = style !== null && !erreurStyle(o['type'], style);
      if (style !== null && !bonStyle) reparer('Un style de porte ou de fenêtre inconnu a été retiré.');
      const ouverture: Ouverture = {
        id: identifier(o['id'], 'ouverture'), type: o['type'], pieceId: piece.id, cote: cote as number,
        position: Math.max(0, Math.min(1, nombre(o['position'], 0.5))), largeur: Math.max(0.25, Math.min(3, nombre(o['largeur'], 0.9))),
        ...(bonStyle && { style }),
      };
      maison.ouvertures.push(ouverture);
    }
    etat = { ...etat, maisons: [...etat.maisons, maison] };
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
    };
    const existe = etat.maisons.some((x) => x.id === meuble.maisonId);
    const pose = poseMonde(etat, meuble);
    const lieu = pieceSous(etat, pose);
    if ((existe ? meuble.maisonId : null) !== (lieu?.maison.id ?? null) || (!existe && meuble.maisonId !== null)) {
      reparer('Un meuble a changé de maison.');
      meubles.push(rattacherA(meuble, lieu?.maison ?? null, lieu ? pose : { ...pose, ...borner(etat.terrain, pose) }));
    } else meubles.push(meuble);
    // En travers d'un mur : on le range à côté, ou on le retire s'il ne tient nulle part.
    const dernier = meubles[meubles.length - 1]!;
    const place = poseMonde(etat, dernier);
    const { l: large, h: long } = tailleMeuble(dernier);
    if (!enTravers(maisonsAutour(etat, boitePoint(place), 8).flatMap((x) => contoursMonde(x)), place, place.angle, large, long) && !(dernier.maisonId === null && horsDeChezSoi(etat, { meuble: dernier }))) continue;
    meubles.pop();
    const libre = calerMeuble(etat, place, place.angle, large, long);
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
    if (fiche?.mode !== 'trace' || trace.length < 2 || fauteTrace(etat, { type, trace, ferme })) {
      reparer('Un tracé impossible a été retiré.');
      continue;
    }
    traces.push(avecPonts(etat, { id: identifier(x['id'], 'trace'), type, modele: modele(x['modele'], fiche.modeles.length), graine: nombre(x['graine'], 1), trace, ferme, ...lireTexte(type, x['texte']) } satisfies TraceEcrite));
  }
  return { ok: true, etat: normaliser({ ...etat, meubles, exterieurs, traces, compteur: n.compteur } as EtatModele, n), reparations };
}
