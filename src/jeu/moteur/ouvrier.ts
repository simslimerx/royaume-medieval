import type { Carte, TailleCarte } from '../../carte/contrat';
import { genererCarte } from '../../carte';
import { type Demande, type Livraison, fabriquer, poserCarte } from './atelier';

/** Ce que l'ouvrier comprend : une demande d'image, la carte à garder sous la main, ou une carte à fabriquer. */
export type Message = Demande | { type: 'carte'; carte: Carte } | { type: 'generer'; graine: number; taille: TailleCarte };
export type Reponse = Livraison | 'pret' | { type: 'essai'; ms: number } | { type: 'generee'; carte: Carte };

/** Ouvrier : reçoit des demandes, renvoie des images. Il ne garde que ses propres brouillons. */
const moi = self as unknown as { onmessage: ((e: MessageEvent<Message>) => void) | null; postMessage(m: Reponse, transferts?: Transferable[]): void };

moi.onmessage = ({ data }) => {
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
