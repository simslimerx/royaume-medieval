import '../catalogue/fausse-page';
import type { Ordre, Pays, Reponse } from './messages';
import { fabriquerPays } from './pays';
import { PeintreCarte, lueurs } from './tuiles';

/** Ouvrier de l'aperçu : crée les pays et peint les tuiles sans jamais figer la page. */
const moi = self as unknown as { onmessage: ((e: MessageEvent<Ordre>) => void) | null; postMessage(m: Reponse, transferts?: Transferable[]): void };
let peintre: PeintreCarte | null = null;

moi.onmessage = ({ data }) => {
  const numero = data.genre === 'tuile' ? data.numero : -1;
  try {
    if (data.genre === 'creer') {
      const p = fabriquerPays(data.graine, data.taille);
      const pays: Pays = { ...p, lumieres: lueurs(p.village) };
      peintre = new PeintreCarte(pays);
      moi.postMessage({ genre: 'pays', pays });
    } else if (data.genre === 'pays') peintre = new PeintreCarte(data.pays);
    else {
      const debut = performance.now();
      const image = (peintre!.peindre(data.tuile) as unknown as OffscreenCanvas).transferToImageBitmap();
      moi.postMessage({ genre: 'tuile', numero, image, ms: performance.now() - debut }, [image]);
    }
  } catch (e) {
    moi.postMessage({ genre: 'erreur', numero, message: String((e as Error).stack ?? e) });
  }
};
moi.postMessage({ genre: 'pret' });
