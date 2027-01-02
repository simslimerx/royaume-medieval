import type { Commande, Reponse } from './ouvrier-commun';

/**
 * Fait dessiner des ouvriers (Web Workers) pendant que la page défile sans à-coup.
 * S'ils ne peuvent pas démarrer (vieux navigateur, page sous règles strictes), `absent` : la page dessine elle-même.
 */
export interface Atelier<D> {
  readonly etat: 'demarre' | 'pret' | 'absent';
  /** Vrai si un ouvrier peut prendre un dessin tout de suite. */
  libre(): boolean;
  /** L'image demandée ; `null` si les ouvriers ont disparu entre-temps. */
  demander(demande: D, l: number, h: number, nuit: boolean): Promise<ImageBitmap | null>;
  /** Appelé quand l'atelier est prêt, ou quand il renonce. */
  auChangement: () => void;
}

/** Au-delà (ms), un ouvrier muet est tenu pour absent. */
const PATIENCE = 4000;

export function creerAtelier<D>(ouvrir: () => Worker): Atelier<D> {
  type Attente = { finir(image: ImageBitmap | null): void; rater(e: Error): void; w: Worker };
  const attentes = new Map<number, Attente>();
  const ouvriers: { w: Worker; pret: boolean; enVol: number }[] = [];
  let numero = 0;
  let etat: Atelier<D>['etat'] = 'demarre';
  const renoncer = (): void => {
    if (etat === 'absent') return;
    etat = 'absent';
    for (const { w } of ouvriers.splice(0)) w.terminate();
    for (const a of attentes.values()) a.finir(null);
    attentes.clear();
    atelier.auChangement();
  };
  const atelier: Atelier<D> = {
    get etat() { return etat; },
    libre: () => ouvriers.some((o) => o.pret && !o.enVol),
    demander: (demande, l, h, nuit) => new Promise((finir, rater) => {
      const o = ouvriers.find((x) => x.pret && !x.enVol);
      if (!o) return finir(null);
      o.enVol++;
      attentes.set(++numero, { finir, rater, w: o.w });
      o.w.postMessage({ numero, demande, l, h, nuit } satisfies Commande<D>);
    }),
    auChangement: () => undefined,
  };
  try {
    if (typeof OffscreenCanvas === 'undefined' || !new OffscreenCanvas(1, 1).getContext('2d')) throw new Error('pas de canevas hors écran');
    const nombre = (navigator.hardwareConcurrency || 2) >= 4 ? 2 : 1;
    for (let i = 0; i < nombre; i++) {
      const o = { w: ouvrir(), pret: false, enVol: 0 };
      ouvriers.push(o);
      o.w.onmessage = ({ data }: MessageEvent<Reponse>) => {
        if (data === 'pret') {
          o.pret = true;
          if (etat === 'demarre') etat = 'pret';
          return atelier.auChangement();
        }
        o.enVol--;
        const a = attentes.get(data.numero);
        attentes.delete(data.numero);
        if (data.image) a?.finir(data.image);
        else a?.rater(new Error(data.erreur));
      };
      o.w.onerror = (e) => {
        e.preventDefault();
        renoncer();
      };
    }
    setTimeout(() => etat === 'demarre' && renoncer(), PATIENCE);
  } catch {
    // Après la construction, pour que la page ait eu le temps de s'abonner.
    setTimeout(renoncer, 0);
  }
  return atelier;
}
