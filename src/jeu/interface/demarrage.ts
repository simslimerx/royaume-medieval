import type { EtatJeu } from '../contrat';
import { type Magasin, etatInitial, magasinPartie, magasinPlans } from '../../modele';
import { type Application, creerApplication } from './application';
import { demander } from './dialogue';
import { bouton, h } from './dom';
import { Partie, lireInstantane } from './magasin';

/** Démarrage : retrouver la partie, prévenir si elle est abîmée, puis lancer le jeu. */

interface ClaudeHot {
  data?: unknown;
  snapshot?(f: () => string): void;
}
const hot = (): ClaudeHot | undefined => (window as unknown as { claude?: { hot?: ClaudeHot } }).claude?.hot;

/** Cadre isolé : ni IndexedDB ni localStorage. Rien n'a donc pu y être enregistré, il n'y a rien à protéger. */
async function rangementInterdit(): Promise<boolean> {
  try {
    void localStorage.length;
    return false;
  } catch {
    // On vérifie aussi IndexedDB.
  }
  try {
    return await new Promise<boolean>((oui) => {
      const r = indexedDB.open('royaume-medieval-essai');
      r.onsuccess = () => {
        r.result.close();
        indexedDB.deleteDatabase('royaume-medieval-essai');
        oui(false);
      };
      r.onerror = r.onblocked = () => oui(true);
      setTimeout(() => oui(true), 1500);
    });
  } catch {
    return true;
  }
}

async function charger(racine: HTMLElement, magasin: Magasin<EtatJeu>): Promise<{ etat: EtatJeu | null; ecrire: boolean; annonces: string[] }> {
  for (;;) {
    const { valeur, erreur, reparations } = await magasin.charger();
    if (!erreur) return { etat: valeur, ecrire: true, annonces: reparations?.length ? [reparations.join(' ')] : [] };
    if (!valeur && (await rangementInterdit())) return { etat: null, ecrire: true, annonces: ['Ici, le navigateur ne garde pas ta partie : elle sera perdue en fermant la page.'] };
    const reponse = await demander(racine, 'Ta partie est abîmée', valeur ? `${erreur} Veux-tu continuer avec elle ? La plus récente sera remplacée.` : `${erreur} Tu peux réessayer, ou regarder le jeu sans rien écrire dessus. Repartir de zéro efface l’ancienne partie.`, [
      ...(valeur ? [{ texte: 'Continuer avec l’ancienne', valeur: 'continuer', principal: true }] : [{ texte: 'Réessayer', valeur: 'reessayer', principal: true }]),
      { texte: 'Jouer sans enregistrer', valeur: 'lecture' },
      { texte: 'Repartir de zéro', valeur: 'zero' },
    ], { obligatoire: true });
    if (reponse === 'reessayer') continue;
    if (reponse === 'continuer') return { etat: valeur, ecrire: true, annonces: [] };
    if (reponse === 'zero') return { etat: null, ecrire: true, annonces: [] };
    return { etat: valeur, ecrire: false, annonces: ['Cette partie ne s’enregistre pas : l’ancienne sauvegarde reste intacte.'] };
  }
}

export async function demarrer(racine: HTMLElement): Promise<Application | null> {
  let partie: Partie | null = null;
  let affichee = false;
  /** Jamais d'écran figé : on enregistre, on explique, on propose de recharger. */
  const enPanne = (e: unknown): void => {
    console.error(e);
    if (affichee) return;
    affichee = true;
    let sauve = false;
    try {
      partie?.finir();
      sauve = !!partie?.ecritureAutorisee && magasin.support() !== 'memoire' && magasin.support() !== null;
    } catch {
      // On affiche quand même le message.
    }
    racine.append(h('div', 'voile', h('div', 'dialogue', h('h2', '', 'Quelque chose s’est mal passé.'), h('p', '', sauve ? 'Ta maison est sauvegardée.' : 'Recharge la page pour reprendre.'),
      h('div', 'choix', bouton('principal', () => {
        try {
          location.reload();
        } catch {
          // Cadre qui interdit de recharger : le joueur le fera lui-même.
        }
      }, 'Recharger')))));
  };
  const magasin = magasinPartie();
  addEventListener('error', (e) => {
    // Avertissement sans gravité du navigateur, pas une erreur du jeu.
    if (!e.error && /ResizeObserver/.test(e.message)) return;
    enPanne(e.error ?? e.message);
  });
  addEventListener('unhandledrejection', (e) => enPanne(e.reason));

  try {
    const plans = magasinPlans();
    const garde = lireInstantane(hot()?.data);
    const lu = garde ? { etat: garde.etat, ecrire: true, annonces: [] } : await charger(racine, magasin);
    const mesPlans = garde?.plans ?? (await plans.charger()).valeur ?? [];
    partie = new Partie(lu.etat ?? etatInitial(1), { partie: magasin, plans });
    partie.plans = mesPlans;
    partie.ecritureAutorisee = lu.ecrire;
    const app = creerApplication(racine, partie, enPanne);
    lu.annonces.forEach(app.annoncer);
    const p = partie;
    // Stockage qui lâche en cours de route : le joueur doit le savoir avant de fermer.
    let prevenu = lu.annonces.length > 0;
    p.ecouter(() => setTimeout(() => {
      if (prevenu || magasin.support() !== 'memoire') return;
      prevenu = true;
      app.annoncer('Le navigateur n’a plus de place pour ta partie : elle sera perdue en fermant la page.');
    }, 2500));
    try {
      hot()?.snapshot?.(() => p.instantane());
    } catch {
      // Page hébergée ailleurs : la sauvegarde ordinaire suffit.
    }
    return app;
  } catch (e) {
    enPanne(e);
    return null;
  }
}
