import type { EtatJeu } from '../contrat';
import { type Support, deserialiser, serialiser } from '../../modele';
import { desserrer, serrer } from './compression';

/**
 * La copie de secours d'une partie : un seul état par pays, gardé seulement quand le jeu a tourné sans faute avec lui. Si le pays ne s'ouvre
 * plus, on y revient. Rien ici ne lève d'erreur : au pire, il n'y a pas de copie.
 */
export interface Secours {
  /** `date` : quand cet état a été pris, et non quand il s'écrit. */
  garder(id: string, etat: EtatJeu, date?: number): Promise<boolean>;
  lire(id: string): Promise<{ etat: EtatJeu; date: number } | null>;
  oublier(id: string): Promise<void>;
}
const CLE = 'secours/';
/** Le petit stockage du navigateur (5 Mo en tout) ne prend que des copies modestes, pour ne pas voler la place des parties. */
const POIDS_MAX = 400_000;

export function creerSecours(supports: readonly Support[]): Secours {
  const vrais = supports.filter((s) => s.nom !== 'memoire');
  return {
    async garder(id, etat, date = Date.now()) {
      try {
        const texte = JSON.stringify({ date, partie: await serrer(serialiser(etat)) });
        for (const s of vrais) {
          if (s.nom === 'localStorage' && texte.length > POIDS_MAX) continue;
          try {
            await s.ecrire(CLE + id, texte);
            return true;
          } catch {
            // Plein ou interdit : le suivant.
          }
        }
      } catch {
        // Un état qui ne s'écrit pas n'est pas sain : l'ancienne copie reste.
      }
      return false;
    },
    async lire(id) {
      let bonne: { etat: EtatJeu; date: number } | null = null;
      for (const s of vrais) {
        try {
          const { date, partie } = JSON.parse((await s.lire(CLE + id)) ?? 'null') as { date: number; partie: string };
          if (bonne && bonne.date >= date) continue;
          const r = deserialiser((await desserrer(partie)) ?? '');
          if (r.ok) bonne = { etat: r.etat, date };
        } catch {
          // Pas de copie ici, ou illisible.
        }
      }
      return bonne;
    },
    async oublier(id) {
      for (const s of vrais) await s.supprimer(CLE + id).catch(() => {});
    },
  };
}

/** Le pays tel qu'il est bâti, sans ses gens ni ses réserves : la vie y recommence, les constructions restent. */
export function sansLesGens(etat: EtatJeu): EtatJeu {
  const { simulation: _simulation, ...reste } = etat;
  return reste;
}

/** Premier contrôle après tant de millisecondes de jeu sans faute, puis de temps en temps. */
export const PREMIER = 10_000;
export const ENSUITE = 2_000;
/** Une copie au plus chaque heure de jeu, et après chaque construction ; jamais plus d'une seconde de travail sur cinquante. */
const HEURES = 1;
const REPOS = 50;
/** La partie prise doit encore tenir tant d'images sans faute avant d'être rangée ; on regarde toutes les tant de millisecondes. */
const EPREUVE = { images: 2, ms: 200 } as const;
const heureDe = ({ horloge }: EtatJeu): number => (horloge.jour ?? 0) * 24 + horloge.heure;
/** Ce que le joueur bâtit : la vie des gens, elle, change sans arrêt. */
const BATI = ['maisons', 'enceintes', 'meubles', 'exterieurs', 'traces', 'dallages', 'ponts', 'terrain'] as const;
/**
 * Garde une copie tant que tout va bien : des images se dessinent, et aucune faute depuis le contrôle d'avant. L'état est pris tel qu'il
 * est à cet instant, puis rangé quand la page a un moment, et seulement s'il s'est lui-même dessiné sans faute : abîmé juste avant le contrôle,
 * rien ne l'avait encore montré, et il prenait la place de la bonne copie. Rend de quoi arrêter.
 */
export function veiller(sante: () => { images: number; fautes: number }, lire: () => EtatJeu, garder: (etat: EtatJeu, date: number) => Promise<void>): () => void {
  let avant = sante();
  let garde: EtatJeu | null = null;
  let libre = 0;
  let fini = false;
  let minuteur = setTimeout(controler, PREMIER);
  function controler(): void {
    const la = sante();
    const sain = la.images > avant.images && la.fautes === avant.fautes;
    avant = la;
    const etat = lire();
    const du = !garde || Math.abs(heureDe(etat) - heureDe(garde)) >= HEURES || BATI.some((k) => etat[k] !== garde![k]);
    if (sain && du && performance.now() >= libre) {
      const ancienne = garde;
      garde = etat;
      const date = Date.now();
      // Jusqu'à la fin de l'écriture, on n'en commence pas d'autre.
      libre = Infinity;
      const eprouver = (): void => {
        if (fini) return;
        const { images, fautes } = sante();
        if (fautes !== la.fautes) {
          [garde, libre] = [ancienne, 0];
          return;
        }
        if (images < la.images + EPREUVE.images) return void setTimeout(eprouver, EPREUVE.ms);
        quandLibre(ranger);
      };
      const ranger = (): void => {
        if (fini) return;
        const debut = performance.now();
        void garder(etat, date).catch(() => {}).then(() => { libre = performance.now() + (performance.now() - debut) * REPOS; });
      };
      setTimeout(eprouver, EPREUVE.ms);
    }
    minuteur = setTimeout(controler, sain ? ENSUITE : PREMIER);
  }
  return () => {
    fini = true;
    clearTimeout(minuteur);
  };
}
const quandLibre = (f: () => void): void => void (typeof requestIdleCallback === 'function' ? requestIdleCallback(f, { timeout: 1000 }) : setTimeout(f));

/** « il y a 3 minutes ». */
export function ilYA(date: number, maintenant = Date.now()): string {
  const m = Math.max(0, Math.round((maintenant - date) / 60_000));
  const dire = (n: number, mot: string): string => `il y a ${n} ${mot}${n > 1 ? 's' : ''}`;
  return m < 1 ? 'à l’instant' : m < 60 ? dire(m, 'minute') : m < 1440 ? dire(Math.round(m / 60), 'heure') : dire(Math.round(m / 1440), 'jour');
}
