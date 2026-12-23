import type { EtatJeu } from '../contrat';
import { chargerCarte, generateurPret } from '../moteur';
import { climatPour } from '../../carte';
import { type Magasin, type PlanPersonnel, brancherCarte, etatInitial, magasinCarte, magasinPartie, magasinPlans, nouvellePartieCarte } from '../../modele';
import { type Gardees, montrerAccueil, patienter, peindre } from './accueil';
import { type Application, creerApplication } from './application';
import { type Copie, reprendrePartie } from './copie';
import { demander } from './dialogue';
import { bouton, h } from './dom';
import { Partie, lireInstantane, surveillerStockage, unirPlans } from './magasin';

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

const NON_GARDEE = 'Ici, le navigateur ne garde pas ta partie : elle sera perdue en fermant la page.';

async function charger(racine: HTMLElement, magasin: Magasin<EtatJeu>): Promise<{ etat: EtatJeu | null; ecrire: boolean; annonces: string[]; perdue?: boolean }> {
  for (;;) {
    const { valeur, erreur, reparations } = await magasin.charger();
    if (!erreur) return { etat: valeur, ecrire: true, annonces: reparations?.length ? [reparations.join(' ')] : [] };
    if (!valeur && (await rangementInterdit())) return { etat: null, ecrire: true, annonces: [NON_GARDEE], perdue: true };
    const reponse = await demander(racine, 'Ta partie est abîmée', valeur ? `${erreur} Veux-tu continuer avec elle ? La plus récente sera remplacée.` : `${erreur} Tu peux réessayer, ou regarder le jeu sans rien écrire dessus. Repartir de zéro efface l’ancienne partie.`, [
      ...(valeur ? [{ texte: 'Continuer avec l’ancienne', valeur: 'continuer', principal: true }] : [{ texte: 'Réessayer', valeur: 'reessayer', principal: true }]),
      { texte: 'Jouer sans enregistrer', valeur: 'lecture' },
      { texte: 'Repartir de zéro', valeur: 'zero' },
    ], { obligatoire: true });
    if (reponse === 'reessayer') continue;
    if (reponse === 'continuer') return { etat: valeur, ecrire: true, annonces: [] };
    if (reponse === 'zero') return { etat: null, ecrire: true, annonces: [] };
    return { etat: valeur, ecrire: false, annonces: ['Cette partie ne s’enregistre pas : l’ancienne sauvegarde reste intacte.'], perdue: true };
  }
}

/** Conduit le joueur de l'écran de départ à sa partie, et retour. `montree` reçoit la partie ouverte, ou null à l'écran de départ. */
export async function demarrer(racine: HTMLElement, montree: (app: Application | null) => void): Promise<void> {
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
      const support = partie && (partie.etat.carte ? carte : atelier).support();
      sauve = !!partie?.ecritureAutorisee && support !== 'memoire' && support !== null;
    } catch {
      // On affiche quand même le message.
    }
    racine.append(h('div', 'voile', h('div', 'dialogue', h('h2', '', 'Quelque chose s’est mal passé.'), h('p', '', sauve ? 'Ta partie est sauvegardée.' : 'Recharge la page pour reprendre.'),
      h('div', 'choix', bouton('principal', () => {
        try {
          location.reload();
        } catch {
          // Cadre qui interdit de recharger : le joueur le fera lui-même.
        }
      }, 'Recharger')))));
  };
  const atelier = magasinPartie();
  const carte = magasinCarte();
  const plans = magasinPlans();
  addEventListener('error', (e) => {
    // Avertissement sans gravité du navigateur, pas une erreur du jeu.
    if (!e.error && /ResizeObserver/.test(e.message)) return;
    enPanne(e.error ?? e.message);
  });
  addEventListener('unhandledrejection', (e) => enPanne(e.reason));

  /** Ouvre une partie, et rend la main quand le joueur en sort ; avec une copie s'il en a collé une d'un autre genre. */
  const jouer = (etat: EtatJeu, mesPlans: readonly PlanPersonnel[], o: { ecrire?: boolean; annonces?: string[]; perdue?: boolean; neuve?: boolean } = {}): Promise<Copie | null> =>
    new Promise((sortir) => {
      const magasin = etat.carte ? carte : atelier;
      const p = (partie = new Partie(etat, { partie: magasin, plans }));
      p.plans = mesPlans;
      p.ecritureAutorisee = o.ecrire ?? true;
      p.stockagePerdu = !!o.perdue;
      p.neuve = !!o.neuve;
      const quitter = (copie: Copie | null): void => {
        app.detruire();
        montree(null);
        sortir(copie);
      };
      const app = creerApplication(racine, p, enPanne, { accueil: () => quitter(null), ouvrir: quitter });
      const annonces = o.annonces ?? [];
      for (const a of annonces) app.annoncer(a);
      if (!annonces.length) surveillerStockage(p, magasin, app.annoncer);
      // Un pays neuf existe dès maintenant : fermer la page aussitôt ne le perd pas.
      if (o.neuve) p.finir();
      montree(app);
    });

  try {
    brancherCarte(generateurPret, climatPour);
    const garde = lireInstantane(hot()?.data);
    try {
      hot()?.snapshot?.(() => partie?.instantane() ?? '');
    } catch {
      // Page hébergée ailleurs : la sauvegarde ordinaire suffit.
    }
    const lesPlans = async (): Promise<readonly PlanPersonnel[]> => partie?.plans ?? (await plans.charger()).valeur ?? [];
    let copie: Copie | null = garde && (await jouer(garde.etat, garde.plans ?? (await lesPlans())));
    for (;;) {
      if (copie) {
        const { etat, plans: siens } = copie;
        copie = await jouer(etat, unirPlans(await lesPlans(), siens ?? []), { neuve: false });
        continue;
      }
      const lire = async (m: Magasin<EtatJeu>): Promise<EtatJeu | 'abimee' | null> => {
        const { valeur, erreur } = await m.charger();
        return erreur ? ((await rangementInterdit()) ? null : 'abimee') : valeur;
      };
      let pays: EtatJeu | 'abimee' | null = null;
      const gardees = peindre().then(async (): Promise<Gardees> => {
        const a = await lire(atelier);
        pays = await lire(carte);
        return { atelier: a === 'abimee' || (a && !new Partie(a).vide) ? a : null, pays };
      });
      racine.querySelector('#attente')?.remove();
      const choix = await montrerAccueil(racine, gardees);
      await gardees;
      if (choix.quoi === 'copie') {
        copie = await new Promise<Copie | null>((oui) => reprendrePartie(racine, 'Elle prendra la place de la partie du même genre gardée ici.', oui, () => oui(null)));
      } else if (choix.quoi === 'nouveau') {
        const remplacer = !pays || (await demander(racine, 'Remplacer ton pays ?', 'Un seul pays est gardé à la fois. L’ancien sera perdu ; pour le garder, ouvre-le et copie-le d’abord depuis le Menu.', [{ texte: 'Garder mon pays', valeur: '' }, { texte: 'Remplacer', valeur: 'oui', principal: true }])) === 'oui';
        if (!remplacer) continue;
        const { taille } = choix;
        const graine = graineNeuve();
        const etat = await patienter(racine, 'Ton pays se dessine…', async (avance) => {
          await chargerCarte({ graine, taille }, avance);
          return nouvellePartieCarte({ taille, graine });
        });
        const perdue = await rangementInterdit();
        copie = await jouer(etat, await lesPlans(), { neuve: true, perdue, annonces: perdue ? [NON_GARDEE] : [] });
      } else {
        const magasin = choix.quoi === 'pays' ? carte : atelier;
        const lu = await patienter(racine, choix.quoi === 'pays' ? 'Ton pays se déplie…' : 'L’atelier s’ouvre…', () => charger(racine, magasin));
        // Un pays illisible qu'on abandonne : on revient choisir. L'Atelier, lui, repart d'un terrain vide.
        if (!lu.etat && choix.quoi === 'pays') {
          await carte.effacer();
          continue;
        }
        copie = await jouer(lu.etat ?? etatInitial(1), await lesPlans(), { ecrire: lu.ecrire, annonces: lu.annonces, ...(lu.perdue && { perdue: true }) });
      }
    }
  } catch (e) {
    enPanne(e);
  }
}

/** Une graine différente à chaque pays ; `#graine=12` dans l'adresse en impose une, pour les essais. */
function graineNeuve(): number {
  const voulue = /graine=(\d+)/.exec(location.hash)?.[1];
  return voulue ? Number(voulue) : Date.now() % 2 ** 31;
}
