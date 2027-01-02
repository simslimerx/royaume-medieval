/**
 * Une partie ne s'écrit que depuis UNE fenêtre à la fois : celle qui l'a « en main ». Une autre qui veut l'ouvrir la
 * demande ; la première enregistre tout, la rend, et prévient le joueur. Qui n'a plus la main n'écrit plus rien.
 *
 * La main est un jeton dans localStorage, relu juste avant chaque écriture : une page figée par le téléphone, qui n'a rien
 * entendu, ne peut donc pas effacer le travail d'une autre à son réveil. Le canal ne sert qu'à demander.
 */

type Mot = { quoi: 'demande' | 'patiente' | 'non'; cle: string } | { quoi: 'plans' };
/** Ce que la page fait de la partie qu'elle tient. */
export interface Gardien {
  /** Une autre fenêtre la demande : enregistrer, fermer, puis `rendre`. Faux si on ne peut pas sans perdre du travail. */
  ceder(): Promise<boolean>;
  /** La main a été prise pendant que la page dormait : ne plus rien écrire. */
  perdue(): void;
  /** La page revient telle quelle (bouton « page précédente ») : sa partie est peut-être ancienne. */
  revenue(): void;
}
export interface Mains {
  /** Vrai si la page a la main ; faux si l'autre fenêtre la garde. */
  prendre(cle: string): Promise<boolean>;
  /** Qui répond pour cette partie, une fois qu'elle est ouverte. */
  confier(cle: string, gardien: Gardien): void;
  rendre(cle: string): void;
  /** Vrai si cette page peut écrire cette partie, à cet instant. */
  peutEcrire(cle: string): boolean;
  /** À appeler au retour de la page au premier plan. */
  verifier(): void;
  /** La page s'en va : tout est écrit, on ne fait attendre personne. */
  partir(): void;
  revenir(): void;
  /** Les plans du joueur ont changé ici. */
  direPlans(): void;
}

const JETON = 'royaume-medieval-main/';
/** Sans réponse au bout de ce temps, la fenêtre qui avait la main est fermée ou figée : elle a tout écrit en se cachant (ms). */
const SILENCE = 2000;
/** Une fenêtre qui répond a droit à plus : finir d'écrire un grand pays (ms). */
const PATIENCE = 12000;

export interface Liens {
  /** Null si le navigateur le refuse : rien n'est alors partagé entre les pages, il n'y a rien à protéger. */
  local: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
  canal: Pick<BroadcastChannel, 'postMessage' | 'onmessage'> | null;
  moi?: string;
  plansChanges?(): void;
}

export function creerMains({ local, canal, moi = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`, plansChanges }: Liens): Mains {
  const tenues = new Map<string, Gardien | null>();
  /** Perdues sans avoir été rendues : ce que cette page en sait est ancien, tant qu'elle ne les a pas reprises. */
  const perdues = new Set<string>();
  const cessions = new Set<string>();
  let parties: Gardien[] = [];
  /** Dernière réponse d'une autre page, par partie demandée. */
  const reponses = new Map<string, Mot['quoi']>();
  const lire = (cle: string): string | null => {
    try {
      return local?.getItem(JETON + cle) ?? null;
    } catch {
      return null;
    }
  };
  const dire = (mot: Mot): void => {
    try {
      canal?.postMessage(mot);
    } catch {
      // Canal fermé : le jeton suffit.
    }
  };
  const verifierUne = (cle: string): boolean => {
    if (perdues.has(cle)) return false;
    const jeton = lire(cle);
    if (!tenues.has(cle)) return jeton === null || jeton === moi;
    if (jeton === moi) return true;
    const gardien = tenues.get(cle);
    tenues.delete(cle);
    perdues.add(cle);
    // Jamais au milieu d'une écriture : la partie se ferme juste après.
    queueMicrotask(() => gardien?.perdue());
    return false;
  };
  const rendre = (cle: string): void => {
    tenues.delete(cle);
    try {
      if (lire(cle) === moi) local?.removeItem(JETON + cle);
    } catch {
      // Le jeton restera : la prochaine page attendra un peu, puis passera outre.
    }
  };
  const demandee = async (cle: string): Promise<void> => {
    if (!tenues.has(cle) || !verifierUne(cle)) return;
    dire({ quoi: 'patiente', cle });
    const gardien = tenues.get(cle);
    if (!gardien || cessions.has(cle)) return;
    cessions.add(cle);
    try {
      if (!(await gardien.ceder())) dire({ quoi: 'non', cle });
    } finally {
      cessions.delete(cle);
    }
  };
  if (canal) canal.onmessage = ({ data }: MessageEvent<Mot>) => {
    if (data.quoi === 'plans') plansChanges?.();
    else if (data.quoi === 'demande') void demandee(data.cle);
    else if (reponses.has(data.cle)) reponses.set(data.cle, data.quoi);
  };

  return {
    async prendre(cle) {
      const debut = Date.now();
      let demande = -Infinity;
      reponses.set(cle, 'demande');
      try {
        for (let autre = lire(cle); autre !== null && autre !== moi; autre = lire(cle)) {
          const attendu = Date.now() - debut;
          const reponse = reponses.get(cle);
          if (reponse === 'non' || (reponse === 'patiente' && attendu > PATIENCE)) return false;
          if (reponse === 'demande' && attendu > SILENCE) break;
          if (Date.now() - demande > 400) {
            demande = Date.now();
            dire({ quoi: 'demande', cle });
          }
          await new Promise((oui) => setTimeout(oui, 40));
        }
      } finally {
        reponses.delete(cle);
      }
      perdues.delete(cle);
      try {
        local?.setItem(JETON + cle, moi);
        if (lire(cle) === moi) tenues.set(cle, null);
      } catch {
        // Plus de place pour un jeton : on joue quand même, sans cette protection.
      }
      return true;
    },
    confier(cle, gardien) {
      if (tenues.has(cle)) tenues.set(cle, gardien);
    },
    rendre,
    peutEcrire: verifierUne,
    verifier: () => { for (const cle of [...tenues.keys()]) verifierUne(cle); },
    partir() {
      parties = [...tenues.values()].filter((g) => g !== null);
      for (const cle of [...tenues.keys()]) rendre(cle);
    },
    revenir() {
      const ici = parties;
      parties = [];
      for (const g of ici) g.revenue();
    },
    direPlans: () => dire({ quoi: 'plans' }),
  };
}

/** Les mains de cette page, branchées sur le navigateur. */
export function mainsDeLaPage(plansChanges: () => void): Mains {
  let local: Storage | null = null;
  let canal: BroadcastChannel | null = null;
  try {
    local = localStorage;
    canal = new BroadcastChannel('royaume-medieval');
  } catch {
    // Cadre isolé, ou vieux navigateur : on fait sans.
  }
  const mains = creerMains({ local, canal, plansChanges });
  addEventListener('storage', (e) => (e.key === null || e.key.startsWith(JETON)) && mains.verifier());
  addEventListener('focus', mains.verifier);
  document.addEventListener('visibilitychange', () => document.hidden || mains.verifier());
  addEventListener('pagehide', mains.partir);
  addEventListener('pageshow', (e) => e.persisted && mains.revenir());
  return mains;
}
