import type { Carte, TailleCarte } from '../../carte/contrat';
import { genererCarte } from '../../carte';
import { type Demande, type Livraison, fabriquer, poserCarte } from './atelier';
import { TUILE_SOL } from './pavage';

/** Ce que l'ouvrier comprend : une demande d'image, la carte à garder sous la main, ou une carte à fabriquer. */
export type Message = Demande | { type: 'carte'; carte: Carte } | { type: 'generer'; graine: number; taille: TailleCarte } | { type: 'chauffer' };
export type Reponse = Livraison | 'pret' | { type: 'essai'; ms: number } | { type: 'generee'; carte: Carte };

/** Ouvrier : reçoit des demandes, renvoie des images. Il ne garde que ses propres brouillons. */
const moi = self as unknown as { onmessage: ((e: MessageEvent<Message>) => void) | null; postMessage(m: Reponse, transferts?: Transferable[]): void };

/** Tuiles peintes pour rien, le temps que le navigateur compile le dessin. S'arrête dès qu'un vrai travail arrive. */
let chauffe = 0;
function chauffer(): void {
  const tour = ++chauffe;
  const essai = genererCarte(1, 'petite');
  let k = 0;
  const suite = (): void => {
    if (tour !== chauffe || k >= 36) return;
    const niveau = [32, 16, 8][k % 3]!;
    const n = Math.max(1, Math.floor((essai.cote * niveau) / TUILE_SOL));
    poserCarte(essai);
    for (const i of fabriquer({ type: 'tuile', cle: '', famille: 'sol', niveau, i: (k * 7) % n, j: (k * 11) % n }).images) if ('close' in i.image) i.image.close();
    k++;
    setTimeout(suite);
  };
  suite();
}

moi.onmessage = ({ data }) => {
  if (data.type === 'chauffer') return chauffer();
  chauffe++;
  if (data.type === 'carte') return poserCarte(data.carte);
  if (data.type === 'generer') {
    // Une petite carte d'abord : sa durée dit à la page combien de temps prendra la vraie.
    const debut = performance.now();
    genererCarte(1, 'petite');
    moi.postMessage({ type: 'essai', ms: performance.now() - debut });
    const carte = genererCarte(data.graine, data.taille);
    return moi.postMessage({ type: 'generee', carte }, [carte.sols, carte.eaux, carte.relief, carte.varietes].map((t) => t.buffer as ArrayBuffer));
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
