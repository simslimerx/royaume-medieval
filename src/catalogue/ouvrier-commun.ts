import { canevasOuvrier } from './fausse-page';

/** Ce que la page envoie à un ouvrier, et ce qu'il répond. */
export interface Commande<D> { numero: number; demande: D; l: number; h: number; nuit: boolean }
export type Reponse = 'pret' | { numero: number; image?: ImageBitmap; erreur?: string };

/** Met l'ouvrier au travail : une commande, une image. */
export function servir<D>(executer: (canevas: HTMLCanvasElement, demande: D, nuit: boolean) => void): void {
  const moi = self as unknown as { onmessage: ((e: MessageEvent<Commande<D>>) => void) | null; postMessage(m: Reponse, transferts?: Transferable[]): void };
  moi.onmessage = ({ data }) => {
    try {
      const c = canevasOuvrier(data.l, data.h);
      executer(c, data.demande, data.nuit);
      const image = (c as unknown as OffscreenCanvas).transferToImageBitmap();
      moi.postMessage({ numero: data.numero, image }, [image]);
    } catch (e) {
      moi.postMessage({ numero: data.numero, erreur: String(e) });
    }
  };
  moi.postMessage('pret');
}
