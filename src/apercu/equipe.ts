import type { TailleCarte } from '../carte/contrat';
import { CARREAU, type DemandeTuile, type Ordre, type Pays, type Reponse } from './messages';
import Ouvrier from './ouvrier?worker&inline';
import { fabriquerPays } from './pays';
import { PeintreCarte, lueurs } from './tuiles';

export type ImageTuile = ImageBitmap | HTMLCanvasElement;

/** Ceux qui peignent : des ouvriers si la page les accepte, sinon la page elle-même, entre deux gestes. */
export interface Equipe {
  /** Vrai si peindre fige la page : à ne faire qu'au repos. */
  readonly surPlace: boolean;
  /** Tuiles qu'on peut encore demander tout de suite. */
  readonly libres: number;
  creer(graine: number, taille: TailleCarte): Promise<Pays>;
  peindre(t: DemandeTuile): Promise<ImageTuile>;
}

function surPlace(): Equipe {
  let peintre: PeintreCarte | null = null;
  let occupe = false;
  return {
    surPlace: true,
    get libres() {
      return occupe ? 0 : 1;
    },
    async creer(graine, taille) {
      // Laisse l'écran d'attente s'afficher avant de bloquer la page.
      await new Promise((r) => setTimeout(r, 60));
      const p = fabriquerPays(graine, taille);
      const pays = { ...p, lumieres: lueurs(p.village) };
      peintre = new PeintreCarte(pays);
      return pays;
    },
    async peindre(t) {
      occupe = true;
      await new Promise((r) => setTimeout(r, 0));
      try {
        return peintre!.peindre(t);
      } finally {
        occupe = false;
      }
    },
  };
}

interface Poste {
  w: Worker;
  attente: Map<number, { oui: (i: ImageTuile) => void; non: (e: Error) => void }>;
}

/** Embauche les ouvriers ; si aucun ne répond, la page fera le travail. */
export async function reunirEquipe(): Promise<Equipe> {
  const nb = Number(/ouvriers=(\d)/.exec(location.hash)?.[1]) || Math.max(1, Math.min(((navigator as { deviceMemory?: number }).deviceMemory ?? 8) > 4 ? 3 : 2, (navigator.hardwareConcurrency || 4) - 1));
  let premier: Poste;
  const embaucher = (): Promise<Poste> =>
    new Promise((oui, non) => {
      const w = new Ouvrier();
      const trop = setTimeout(() => non(new Error('ouvrier muet')), 5000);
      w.onerror = () => non(new Error('ouvrier refusé'));
      w.onmessage = () => {
        clearTimeout(trop);
        oui({ w, attente: new Map() });
      };
    });
  try {
    if (typeof OffscreenCanvas === 'undefined' || location.hash.includes('sans-ouvrier')) throw new Error('pas de canevas hors écran');
    premier = await embaucher();
  } catch {
    return surPlace();
  }
  const postes: Poste[] = [premier];
  let numero = 0;
  let pays: Pays | null = null;
  let surPays: ((p: Pays) => void) | null = null;
  let surEchec: ((e: Error) => void) | null = null;
  const ecouter = (p: Poste): void => {
    p.w.onmessage = ({ data }: MessageEvent<Reponse>) => {
      if (data.genre === 'pays') surPays?.(data.pays);
      else if (data.genre === 'tuile') {
        const d = document.body.dataset;
        d.temps = String(Number(d.temps ?? 0) + data.ms);
        d.tuiles = String(Number(d.tuiles ?? 0) + 1);
        p.attente.get(data.numero)?.oui(data.image);
        p.attente.delete(data.numero);
      } else if (data.genre === 'erreur') {
        const e = new Error(data.message);
        if (data.numero < 0) surEchec?.(e);
        p.attente.get(data.numero)?.non(e);
        p.attente.delete(data.numero);
      }
    };
  };
  ecouter(premier);
  const dire = (p: Poste, o: Ordre): void => p.w.postMessage(o);
  for (let k = 1; k < nb; k++) {
    void embaucher().then((p) => {
      ecouter(p);
      if (pays) dire(p, { genre: 'pays', pays });
      postes.push(p);
    }, () => undefined);
  }
  /** Deux commandes par ouvrier : la suivante l'attend déjà quand il finit. */
  const PILE = 2;
  return {
    surPlace: false,
    get libres() {
      return postes.reduce((s, p) => s + PILE - p.attente.size, 0);
    },
    creer(graine, taille) {
      return new Promise((oui, non) => {
        surEchec = non;
        surPays = (p) => {
          pays = p;
          for (const q of postes.slice(1)) dire(q, { genre: 'pays', pays: p });
          oui(p);
        };
        dire(premier, { genre: 'creer', graine, taille });
      });
    },
    peindre(tuile) {
      // À chacun son quartier, autant que possible : les mêmes maisons et les mêmes arbres ne sont préparés qu'une fois.
      const quartier = Math.floor(tuile.i / CARREAU) + 2 * Math.floor(tuile.j / CARREAU);
      const sien = postes[quartier % postes.length]!;
      // On n'aide un voisin débordé que si l'on n'a rien d'autre à faire.
      const p = sien.attente.size < PILE ? sien : (postes.find((q) => !q.attente.size) ?? postes.reduce((a, b) => (b.attente.size < a.attente.size ? b : a)));
      return new Promise((oui, non) => {
        p.attente.set(++numero, { oui, non });
        dire(p, { genre: 'tuile', numero, tuile });
      });
    },
  };
}
