import type { EtatJeu } from '../contrat';
import { chargerCarte, generateurPret } from '../moteur';
import { climatPour } from '../../carte';
import { type Magasin, type PlanPersonnel, brancherCarte, creerCollectionPays, etatInitial, magasinPartie, magasinPlans } from '../../modele';
import { type Gardees, montrerAccueil, patienter, peindre } from './accueil';
import { type Application, creerApplication } from './application';
import { type Copie, reprendrePartie } from './copie';
import { demander } from './dialogue';
import { bouton, h } from './dom';
import { NOM_VILLAGE, creerVillage } from './essai/village';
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

/** Ce qu'on rapporte d'une partie qu'on quitte : une partie collée à ouvrir, ou rien. */
type Sortie = Copie | null;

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
      const support = partie && (partie.etat.carte ? pays : atelier).support();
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
  const pays = creerCollectionPays();
  const plans = magasinPlans();
  addEventListener('error', (e) => {
    // Avertissement sans gravité du navigateur, pas une erreur du jeu.
    if (!e.error && /ResizeObserver/.test(e.message)) return;
    enPanne(e.error ?? e.message);
  });
  addEventListener('unhandledrejection', (e) => enPanne(e.reason));

  const lesPlans = async (): Promise<readonly PlanPersonnel[]> => partie?.plans ?? (await plans.charger()).valeur ?? [];

  /** Ouvre une partie, et rend la main quand le joueur en sort. */
  const jouer = async (etat: EtatJeu, o: { ecrire?: boolean; annonces?: string[]; perdue?: boolean; neuve?: boolean; plans?: readonly PlanPersonnel[] } = {}): Promise<Sortie> => {
    const mesPlans = unirPlans(await lesPlans(), o.plans ?? []);
    const magasin = etat.carte ? pays : atelier;
    const sortie = await new Promise<Sortie>((sortir) => {
      const p = (partie = new Partie(etat, { partie: magasin, plans }));
      p.plans = mesPlans;
      p.ecritureAutorisee = o.ecrire ?? true;
      p.stockagePerdu = !!o.perdue || magasin.support() === 'memoire';
      p.neuve = !!o.neuve;
      const quitter = (copie: Sortie): void => {
        app.detruire();
        montree(null);
        sortir(copie);
      };
      const app = creerApplication(racine, p, enPanne, { nom: etat.carte ? (pays.ouvert()?.nom ?? null) : null, cle: etat.carte ? (pays.ouvert()?.id ?? 'pays') : 'atelier', accueil: () => quitter(null), ouvrir: quitter });
      const annonces = o.annonces?.length || !p.stockagePerdu ? (o.annonces ?? []) : [NON_GARDEE];
      for (const a of annonces) app.annoncer(a);
      if (!p.stockagePerdu) surveillerStockage(p, magasin, app.annoncer);
      montree(app);
    });
    // La partie quittée a déjà rangé son dernier état ; le pays se referme.
    if (etat.carte) await pays.fermer();
    return sortie;
  };
  /** Ouvre un pays de la liste ; rend une phrase s'il ne s'ouvre pas. */
  const ouvrirPays = async (id: string, o: { neuve?: boolean; plans?: readonly PlanPersonnel[]; depuis?: EtatJeu } = {}): Promise<Sortie | string> => {
    const fiche = pays.lister().find((f) => f.id === id);
    const r = await patienter(racine, 'Ton pays se déplie…', async (avance) => {
      if (fiche) await chargerCarte(fiche, avance);
      return pays.ouvrir(id);
    });
    if (!r.ok) return r.raison;
    return jouer(o.depuis ?? r.etat, { ...o, annonces: [r.avis, r.reparations?.join(' ')].filter((x): x is string => !!x) });
  };
  /** Une partie collée : un pays rejoint la liste et s'ouvre ; un terrain va dans l'Atelier. */
  const recevoir = async (lu: Copie): Promise<Sortie | string> => {
    const siens = lu.plans ?? [];
    if (lu.etat.carte) {
      const r = await pays.ajouter(lu.etat);
      return r.ok ? ouvrirPays(r.fiche.id, { plans: siens }) : r.raison;
    }
    const { valeur } = await atelier.charger();
    if (valeur && !new Partie(valeur).vide) {
      const sur = await demander(racine, 'Remplacer le terrain de l’Atelier ?', 'Le texte collé contient un terrain d’Atelier. Il prendra la place de celui qui s’y trouve.', [{ texte: 'Garder le mien', valeur: '' }, { texte: 'Remplacer', valeur: 'oui', principal: true }]);
      if (sur !== 'oui') return null;
    }
    return jouer(lu.etat, { plans: siens });
  };

  try {
    brancherCarte(generateurPret, climatPour);
    const garde = lireInstantane(hot()?.data);
    try {
      hot()?.snapshot?.(() => partie?.instantane() ?? '');
    } catch {
      // Page hébergée ailleurs : la sauvegarde ordinaire suffit.
    }
    /** Lecture des pays : une seule fois, tout de suite. */
    const lecture = peindre().then(() => pays.charger());
    let suite: Sortie | string = null;
    /** Ce que la lecture a trouvé d'anormal ne se dit qu'une fois. */
    let premiere = true;
    if (garde) {
      await lecture;
      const { carte } = garde.etat;
      // La page a été republiée en pleine partie : on y revient, sans doubler le pays s'il est déjà dans la liste.
      const connu = carte && pays.lister().find((f) => f.graine === carte.graine && f.taille === carte.taille);
      suite = connu ? await ouvrirPays(connu.id, { depuis: garde.etat, plans: garde.plans ?? [] }) : carte ? await recevoir(garde) : await jouer(garde.etat, { plans: garde.plans ?? [] });
    }
    for (;;) {
      if (suite && typeof suite !== 'string') {
        suite = await recevoir(suite);
        continue;
      }
      const avis = suite ?? undefined;
      suite = null;
      racine.querySelector('#attente')?.remove();
      const gardees = lecture.then(async (r): Promise<Gardees> => {
        const { valeur, erreur } = await atelier.charger();
        const refuse = !!erreur && (await rangementInterdit());
        return { atelier: erreur && !refuse ? 'abimee' : valeur && !new Partie(valeur).vide ? valeur : null, ...(premiere && r.avis && !refuse && { avis: r.avis }) };
      });
      const choix = await montrerAccueil(racine, { pays, gardees, graine: graineNeuve, ...(avis && { avis }) });
      await gardees;
      premiere = false;
      if (choix.quoi === 'copie') {
        suite = await new Promise<Sortie>((oui) => reprendrePartie(racine, 'Un pays s’ajoutera à ta liste ; un terrain ira dans l’Atelier.', oui, () => oui(null)));
      } else if (choix.quoi === 'pays') {
        suite = await ouvrirPays(choix.id);
      } else if (choix.quoi === 'village') {
        const r = await patienter(racine, 'Le village se bâtit…', async (avance) => pays.ajouter(await creerVillage(avance, peindre), NOM_VILLAGE));
        suite = r.ok ? await ouvrirPays(r.fiche.id) : r.raison;
      } else if (choix.quoi === 'nouveau') {
        const { taille, graine, nom } = choix;
        const r = await patienter(racine, 'Ton pays se dessine…', async (avance) => {
          await chargerCarte({ graine, taille }, avance);
          return pays.creer({ taille, graine, nom });
        });
        suite = r.ok ? await jouer(r.etat, { neuve: true, ...(r.avis && { annonces: [r.avis] }) }) : r.raison;
      } else {
        const lu = await patienter(racine, 'L’atelier s’ouvre…', () => charger(racine, atelier));
        suite = await jouer(lu.etat ?? etatInitial(1), { ecrire: lu.ecrire, annonces: lu.annonces, ...(lu.perdue && { perdue: true }) });
      }
    }
  } catch (e) {
    enPanne(e);
  }
}

/** Une graine différente à chaque pays ; `#graine=12` dans l'adresse en impose une, pour les essais. */
let graines = 0;
function graineNeuve(): number {
  const voulue = /graine=(\d+)/.exec(location.hash)?.[1];
  return voulue ? Number(voulue) + graines++ : Date.now() % 2 ** 31;
}
