import type { Carte, TailleCarte } from '../../carte/contrat';
import { champDistanceEau, genererCarte } from '../../carte';
import { type Gue, guesDe } from '../../carte/gues';
import { type Demande, type Livraison, fabriquer, poserCarte } from './atelier';
import { EXTERIEUR } from '../../donnees/exterieur';
import { MOBILIER } from '../../donnees/mobilier';
import { ETAPES } from './etapes';
import { TUILE_SOL } from './pavage';

/** Ce que l'ouvrier comprend : une demande d'image, la carte à garder sous la main, ou une carte à fabriquer. */
export type Message = Demande | { type: 'carte'; carte: Carte; gues: readonly Gue[] } | { type: 'generer'; graine: number; taille: TailleCarte } | { type: 'chauffer' };
export type Reponse = Livraison | 'pret' | { type: 'essai'; ms: number } | { type: 'generee'; carte: Carte; /** Ce que la page devrait sinon calculer elle-même, en se figeant. */ gues: readonly Gue[]; eau: Uint8Array | null };

/** Ouvrier : reçoit des demandes, renvoie des images. Il ne garde que ses propres brouillons. */
const moi = self as unknown as { onmessage: ((e: MessageEvent<Message>) => void) | null; postMessage(m: Reponse, transferts?: Transferable[]): void };

/** Dessins faits pour rien, le temps que le navigateur compile les pinceaux. S'arrête dès qu'un vrai travail arrive. */
let chauffe = 0;
/** Essais déjà faits : on reprend où l'on en était. */
let avancee = 0;
const PLANTES = ['chene', 'sapin', 'bouleau', 'buisson', 'rocher_sauvage', 'fougere', 'hetre'];
const PIECE = [[0, 0], [5, 0], [5, 4], [0, 4]].map(([x, y]) => ({ x: x!, y: y! }));

/** Puis les objets que le joueur peut poser : leurs pinceaux se compilent aussi. */
const FAMILLES = Object.entries({ ...EXTERIEUR, ...MOBILIER }).flatMap(([type, f]) => f.modeles.map((_, modele) => ({ type, modele, mode: f.mode })));
const ESSAIS = 60;

function famille(k: number): Demande {
  const { type, modele, mode } = FAMILLES[k]!;
  const { climat } = ETAPES[0]!;
  return {
    type: 'fiche', cle: `famille${k}`, nue: `famille${k}`, palier: 16, variantes: ['jour'], deja: [],
    sujet: mode === 'trace' ? { genre: 'trace', type, modele, graine: k, ferme: false, trace: [{ x: 0, y: 0 }, { x: 4, y: 0 }], climat } : { genre: 'exterieur', type, modele, graine: k, angle: 0.3, echelle: 1, climat },
  };
}

function essais(k: number, cote: number): Demande {
  const niveau = [32, 16, 8][k % 3]!;
  const n = Math.max(1, Math.floor((cote * niveau) / TUILE_SOL));
  if (k % 2 === 0) return { type: 'tuile', cle: '', famille: 'sol', niveau, i: (k * 7) % n, j: (k * 11) % n };
  const climat = ETAPES[(k * 5) % ETAPES.length]!.climat;
  const commun = { type: 'fiche', cle: `essai${k}`, palier: 16, variantes: ['jour'], deja: [] } as const;
  if (k % 6 === 5) return { ...commun, variantes: ['jour'], deja: [], sujet: { genre: 'maison', plan: { id: 'essai', x: 0, y: 0, angle: 0.1 * k, toit: ['chaume', 'tuiles', 'ardoise', 'bardeaux'][k % 4]!, graine: k, pieces: [{ id: 'p', contour: PIECE, sol: 'bois', mur: 'pierre' }], ouvertures: [] }, puissances: [0], climat } };
  return { ...commun, variantes: ['jour'], deja: [], sujet: { genre: 'sauvage', type: PLANTES[k % PLANTES.length]!, modele: k % 3, graine: k, angle: 1, echelle: 1.25, climat } };
}

function chauffer(): void {
  const tour = ++chauffe;
  const essai = avancee < ESSAIS ? genererCarte(1, 'petite') : null;
  const suite = (): void => {
    if (tour !== chauffe || avancee >= ESSAIS + FAMILLES.length) return;
    const k = avancee++;
    if (essai) poserCarte(essai);
    for (const i of fabriquer(k < ESSAIS ? essais(k, essai?.cote ?? 256) : famille(k - ESSAIS)).images) if ('close' in i.image) i.image.close();
    setTimeout(suite);
  };
  suite();
}

moi.onmessage = ({ data }) => {
  if (data.type === 'chauffer') return chauffer();
  chauffe++;
  if (data.type === 'carte') return poserCarte(data.carte, data.gues);
  if (data.type === 'generer') {
    // Une petite carte d'abord : sa durée dit à la page combien de temps prendra la vraie.
    const debut = performance.now();
    genererCarte(1, 'petite');
    moi.postMessage({ type: 'essai', ms: performance.now() - debut });
    const carte = genererCarte(data.graine, data.taille);
    // Ici, le tracé des rivières est encore en mémoire ; la page, elle, devrait redessiner tout le pays pour le retrouver.
    const [gues, eau] = [guesDe(carte), champDistanceEau(carte)];
    return moi.postMessage({ type: 'generee', carte, gues, eau }, [carte.sols, carte.eaux, carte.relief, carte.varietes, ...(eau ? [eau] : [])].map((t) => t.buffer as ArrayBuffer));
  }
  let l: Livraison;
  try {
    l = fabriquer(data);
  } catch (e) {
    l = { cle: data.cle, images: [], ms: 0, erreur: e instanceof Error ? (e.stack ?? e.message) : String(e) };
  }
  moi.postMessage(l, l.images.map((i) => i.image as ImageBitmap));
};
moi.postMessage('pret');
