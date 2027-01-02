import { generateur, genererCarte } from '../../carte';
import type { Carte, Generateur, TailleCarte } from '../../carte/contrat';
import { retenirGues } from '../../carte/gues';
import { retenirDistanceEau } from '../../carte/lecture';
import { embaucher, enService, garder, nombreOuvriers } from './equipe';
import type { Reponse } from './ouvrier';

/**
 * Fabriquer une grande carte prend de une à dix secondes : jamais dans la page. Un ouvrier s'en charge, les autres
 * s'échauffent ; puis la carte est remise toute prête au modèle par `generateurPret`.
 */

const pretes = new Map<string, Carte>();
const nom = (graine: number, taille: TailleCarte): string => `${taille}:${graine}`;
/** Cette carte est-elle déjà en mémoire ? */
export const cartePrete = (partie: { graine: number; taille: TailleCarte }): boolean => pretes.has(nom(partie.graine, partie.taille));
/** À appeler dès l'accueil : les ouvriers se préparent pendant que le joueur choisit sa partie. Sans effet s'ils le sont déjà. */
export function preparerOuvriers(): void {
  try {
    if (enService.size) return;
    const liste = Array.from({ length: nombreOuvriers() }, () => embaucher().w);
    for (const w of liste) {
      w.postMessage({ type: 'chauffer' });
      garder(w);
    }
  } catch {
    // Pas d'ouvriers sur cette page : le moteur s'en passera.
  }
}

/** Durée d'une carte, comparée à celle d'une petite. */
const RAPPORT: Record<TailleCarte, number> = { petite: 1, moyenne: 3.2, grande: 9.5, immense: 20 };

/** Le générateur à donner à `brancherCarte` : il rend sans attendre toute carte déjà chargée. */
export const generateurPret: Generateur = {
  ...generateur,
  genererCarte: (graine, taille) => pretes.get(nom(graine, taille)) ?? genererCarte(graine, taille),
};

/**
 * Fabrique la carte hors de la page. `surProgres` reçoit la part faite (0 à 1), environ dix fois par seconde :
 * c'est une estimation, qui ralentit en approchant de la fin mais ne recule jamais.
 */
export function chargerCarte(partie: { graine: number; taille: TailleCarte }, surProgres?: (part: number) => void): Promise<Carte> {
  const { graine, taille } = partie;
  const cle = nom(graine, taille);
  const deja = pretes.get(cle);
  if (deja) {
    surProgres?.(1);
    return Promise.resolve(deja);
  }
  const retenir = (c: Carte): Carte => {
    if (pretes.size > 1) pretes.delete(pretes.keys().next().value!);
    pretes.set(cle, c);
    surProgres?.(1);
    return c;
  };
  return new Promise((resoudre, refuser) => {
    const secours = (): void => {
      // Page sous règles strictes : on fabrique ici, après avoir laissé l'écran d'attente s'afficher.
      setTimeout(() => {
        try {
          resoudre(retenir(genererCarte(graine, taille)));
        } catch (e) {
          refuser(e instanceof Error ? e : new Error(String(e)));
        }
      }, 50);
    };
    let w: Worker;
    /** Ouvriers du futur moteur, qui s'échauffent en attendant. */
    const autres: Worker[] = [];
    try {
      w = embaucher().w;
      if (enService.size) for (const c of enService) c.chauffer();
      else for (let i = 1; i < nombreOuvriers(); i++) autres.push(embaucher().w);
    } catch {
      return secours();
    }
    for (const q of autres) q.postMessage({ type: 'chauffer' });
    let debut = performance.now();
    let attendu = (1500 * RAPPORT[taille]) / RAPPORT.grande;
    let part = 0;
    const minuterie = setInterval(() => {
      const t = (performance.now() - debut) / attendu;
      part = Math.max(part, 0.97 * (t < 0.8 ? t * 0.95 : 1 - 0.24 * Math.exp(-(t - 0.8) / 0.25)));
      surProgres?.(part);
    }, 90);
    w.onmessage = ({ data }: MessageEvent<Reponse>) => {
      if (data === 'pret' || !('type' in data)) return;
      if (data.type === 'essai') {
        attendu = Math.max(80, data.ms * RAPPORT[taille]);
        debut = performance.now();
        return;
      }
      clearInterval(minuterie);
      if (enService.size) w.terminate();
      else {
        // Celui qui a fait la carte n'a encore rien peint.
        w.postMessage({ type: 'chauffer' });
        for (const q of [...autres, w]) garder(q);
      }
      retenirGues(data.carte, data.gues);
      retenirDistanceEau(data.carte, data.eau);
      resoudre(retenir(data.carte));
    };
    w.onerror = () => {
      clearInterval(minuterie);
      for (const q of [w, ...autres]) q.terminate();
      secours();
    };
    w.postMessage({ type: 'generer', graine, taille });
  });
}
