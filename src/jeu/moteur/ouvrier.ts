import { type Demande, type Livraison, fabriquer } from './atelier';

/** Ouvrier : reçoit des demandes, renvoie des images. Il ne garde que ses propres brouillons. */
const moi = self as unknown as { onmessage: ((e: MessageEvent<Demande>) => void) | null; postMessage(m: Livraison | 'pret', transferts?: Transferable[]): void };

moi.onmessage = ({ data }) => {
  let l: Livraison;
  try {
    l = fabriquer(data);
  } catch (e) {
    l = { cle: data.cle, images: [], ms: 0, erreur: e instanceof Error ? (e.stack ?? e.message) : String(e) };
  }
  moi.postMessage(l, l.images.map((i) => i.image as ImageBitmap));
};
moi.postMessage('pret');
