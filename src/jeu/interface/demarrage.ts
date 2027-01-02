import type { EtatJeu } from '../contrat';
import { cartePrete, chargerCarte, generateurPret } from '../moteur';
import { climatPour } from '../../carte';
import { type CollectionPays, type Magasin, type PlanPersonnel, brancherCarte, creerCollectionPays, etatInitial, magasinPartie, magasinPlans, supportsDisponibles } from '../../modele';
import { type Gardees, NOM_MAX, montrerAccueil, patienter, peindre } from './accueil';
import { habiller } from '../../catalogue/moment';
import { momentHorsJeu } from './apparence';
import { type Application, creerApplication } from './application';
import { type Copie, copierPartie, reprendrePartie } from './copie';
import { demander, fermerDialogue } from './dialogue';
import { bouton, h } from './dom';
import { noterIncident } from './incidents';
import { creerSecours, ilYA, sansLesGens, veiller } from './secours';
import { NOM_VILLAGE, creerVillage } from './essai/village';
import { Partie, lireInstantane, nomDeCopie, surveillerStockage, unirPlans } from './magasin';
import { mainsDeLaPage } from './mains';
import { motDuPays, retenirManques } from './manques';
import { pageDepassee } from './perimee';
import { chacunSonTour, disparus, partager } from './partage';
import { peupler } from './morceaux';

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

/** La partie s'est ouverte dans une autre fenêtre. `aussitot` : la reprendre sans rien demander. */
interface Ailleurs {
  reprendre(): Promise<Sortie | string>;
  atelier: boolean;
  aussitot?: boolean;
}
/** Ce qu'on rapporte d'une partie qu'on quitte : une partie collée à ouvrir, une partie passée à une autre fenêtre, ou rien. */
type Sortie = Copie | Ailleurs | null;

const ATELIER = 'partie';
const OCCUPEE = 'Cette partie est ouverte dans une autre fenêtre, qui la garde pour ne rien perdre. Va d’abord voir cette autre fenêtre.';

/** Conduit le joueur de l'écran de départ à sa partie, et retour. `montree` reçoit la partie ouverte, ou null à l'écran de départ. */
export async function demarrer(racine: HTMLElement, montree: (app: Application | null) => void): Promise<void> {
  let partie: Partie | null = null;
  let affichee = false;
  /** De quoi sortir d'une partie en panne ; null hors d'une partie. */
  let recours: { cle: string; reprendre(depuis: EtatJeu): void } | null = null;
  /** Jamais d'écran figé : on enregistre, on explique, et l'on propose toujours un chemin pour rouvrir. */
  const enPanne = (e: unknown): void => {
    console.error(e);
    noterIncident(String(e));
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
    const r = recours;
    void proposer(partie, r?.cle ?? null, sauve ? 'Ta partie est sauvegardée. Si recharger ne suffit pas, choisis un autre chemin.' : 'Recharge la page pour reprendre.', { texte: 'Recharger', faire: () => {
      try {
        location.reload();
      } catch {
        // Cadre qui interdit de recharger : le joueur le fera lui-même.
      }
    } }, !!r).then((depuis) => {
      if (!depuis) return;
      affichee = false;
      r!.reprendre(depuis);
    });
  };
  /**
   * L'écran d'incident. Rend l'état d'où repartir : la dernière version saine, ou les constructions seules ; null si le joueur a choisi
   * `sinon`. `abimee` : la partie telle qu'elle est, à copier.
   */
  const proposer = (abimee: Partie | null, cle: string | null, mot: string, sinon: { texte: string; faire(): void }, peutReprendre: boolean): Promise<EtatJeu | null> => new Promise((repondre) => {
    const finir = (v: EtatJeu | null): void => {
      voile.remove();
      repondre(v);
    };
    const sain = bouton('principal', () => {}, 'Revenir à la dernière version saine');
    const quand = h('span', 'sous', '');
    sain.append(quand);
    sain.hidden = true;
    const nus = abimee?.etat.simulation && peutReprendre ? bouton('', () => finir(sansLesGens(abimee.etat)), 'Garder mes constructions seulement', h('span', 'sous', 'Tes gens et tes réserves repartent de zéro.')) : null;
    const autre = bouton('principal', () => {
      sinon.faire();
      if (sinon.texte !== 'Recharger') finir(null);
    }, sinon.texte);
    const voile = h('div', 'voile incident', h('div', 'dialogue', h('h2', '', 'Quelque chose s’est mal passé.'), h('p', '', mot),
      h('div', 'choix colonne', autre, sain, nus, abimee && bouton('', () => void copierPartie(racine, abimee, true), 'Copier la partie'))));
    racine.append(voile);
    if (cle && peutReprendre) void secours.lire(cle).then((x) => {
      if (!x) return;
      quand.textContent = `Enregistrée ${ilYA(x.date)}.`;
      sain.hidden = false;
      sain.addEventListener('click', () => finir(x.etat));
    });
  });
  /** Un bouton qui échoue ne ferme pas la partie : elle continue. Beaucoup d'échecs de suite, c'est autre chose. */
  const recentes: number[] = [];
  const incident = (e: unknown): void => {
    const t = performance.now();
    recentes.push(t);
    if (!enJeu || affichee || recentes.filter((x) => t - x < 10_000).length >= 6) return enPanne(e);
    console.error(e);
    noterIncident(String(e));
    enCours?.session.avis('Cela n’a pas marché. Essaie autrement.', 'limite');
  };
  let enCours: Application | null = null;
  /** Pays où l'on joue : la seule fiche de la liste que cette page tient à jour. */
  let paysEnJeu: string | null = null;
  const mains = mainsDeLaPage(() => void plans.charger().then(({ valeur }) => { if (valeur) partie?.recevoirPlans(valeur); }));
  const bruts = supportsDisponibles();
  const supports = partager(bruts, mains, () => paysEnJeu);
  const secours = creerSecours(bruts);
  const atelier = magasinPartie({ supports });
  const pays = creerCollectionPays({ supports });
  const plans = magasinPlans({ supports });
  const plansPartages: Pick<typeof plans, 'sauver' | 'finir'> = {
    finir: plans.finir,
    async sauver(v) {
      const ok = await plans.sauver(v);
      mains.direPlans();
      return ok;
    },
  };
  /** Relit la liste des pays, qu'une autre fenêtre a pu changer. Toujours à son tour, et jamais pendant qu'on joue. */
  const relireListe = async (): ReturnType<typeof pays.charger> => {
    const r = await pays.charger();
    for (const id of await disparus(bruts, pays.lister().map((f) => f.id))) await pays.supprimer(id);
    return r;
  };
  const surLaListe = <T>(faire: () => Promise<T>): Promise<T> => chacunSonTour(async () => {
    await relireListe();
    return faire();
  });
  /** Renommer, copier ou supprimer un pays : une autre fenêtre où il serait ouvert l'enregistre et le ferme d'abord. */
  const enMain = async <T>(id: string, faire: () => Promise<T>): Promise<T | { ok: false; raison: string }> => {
    if (!(await mains.prendre(id))) return { ok: false, raison: OCCUPEE };
    try {
      return await surLaListe(faire);
    } finally {
      mains.rendre(id);
    }
  };
  /** Relire un pays demande sa carte : un ouvrier la fabrique d'abord, pour que la page ne se fige pas. */
  const deplier = async (id: string): Promise<void> => {
    const f = pays.lister().find((x) => x.id === id);
    if (f && !cartePrete(f)) await patienter(racine, 'Ton pays se déplie…', (avance) => chargerCarte(f, avance)).catch(() => {});
  };
  const paysAccueil: Pick<CollectionPays, 'lister' | 'renommer' | 'dupliquer' | 'supprimer'> = {
    lister: pays.lister,
    renommer: async (id, nom) => {
      await deplier(id);
      return enMain(id, () => pays.renommer(id, nom));
    },
    dupliquer: async (id) => {
      await deplier(id);
      return enMain(id, () => pays.dupliquer(id));
    },
    supprimer: async (id) => {
      const fait = await enMain(id, () => pays.supprimer(id));
      if (fait.ok) await secours.oublier(id);
      return fait;
    },
  };
  // Pendant une partie, Échap appartient au jeu ; ailleurs, il ferme la fenêtre ouverte.
  let enJeu = false;
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.isComposing && !enJeu && fermerDialogue()) e.preventDefault();
  });
  addEventListener('error', (e) => {
    // Avertissement sans gravité du navigateur, pas une erreur du jeu.
    if (!e.error && /ResizeObserver/.test(e.message)) return;
    incident(e.error ?? e.message);
  });
  addEventListener('unhandledrejection', (e) => incident(e.reason));

  const lesPlans = async (): Promise<readonly PlanPersonnel[]> => {
    if (partie && !partie.ecritureAutorisee) return partie.plans;
    // Une autre fenêtre a pu en garder d'autres : on relit toujours, après avoir écrit les nôtres.
    await plans.finir();
    return (await plans.charger()).valeur ?? partie?.plans ?? [];
  };

  /** Ouvre une partie, que cette page a déjà en main, et la rend quand le joueur en sort. `rouvrir` : la même, relue. */
  const jouer = async (etat: EtatJeu, rouvrir: (depuis?: EtatJeu) => Promise<Sortie | string>, o: { ecrire?: boolean; annonces?: string[]; perdue?: boolean; neuve?: boolean; plans?: readonly PlanPersonnel[]; caravaneRecue?: boolean; /** Reprise d'une copie de secours : elle remplace tout de suite la sauvegarde. */ reprise?: boolean } = {}): Promise<Sortie> => {
    const mesPlans = unirPlans(await lesPlans(), o.plans ?? []);
    const magasin = etat.carte ? pays : atelier;
    const cle = (etat.carte && pays.ouvert()?.id) || ATELIER;
    const sortie = await new Promise<Sortie>((sortir) => {
      const p = (partie = new Partie(etat, { partie: magasin, plans: plansPartages }));
      p.plans = mesPlans;
      p.ecritureAutorisee = o.ecrire ?? true;
      p.stockagePerdu = !!o.perdue || magasin.support() === 'memoire';
      p.neuve = !!o.neuve;
      p.caravaneRecue = !!o.caravaneRecue;
      p.nom = etat.carte ? (pays.ouvert()?.nom ?? null) : null;
      let sorti = false;
      const quitter = (copie: Sortie): void => {
        if (sorti) return;
        sorti = true;
        arreterVeille();
        recours = null;
        try {
          app?.detruire();
        } catch (e) {
          console.error(e);
        }
        // Une partie tombée en s'ouvrant a pu laisser des morceaux d'écran.
        racine.replaceChildren();
        enCours = null;
        enJeu = false;
        montree(null);
        sortir(copie);
      };
      let arreterVeille = (): void => {};
      recours = { cle, reprendre: (depuis) => quitter({ reprendre: () => rouvrir(depuis), atelier: !etat.carte, aussitot: true }) };
      let app: Application | null = null;
      try {
        app = creerApplication(racine, p, enPanne, { nom: p.nom, cle: etat.carte ? (pays.ouvert()?.id ?? 'pays') : 'atelier', accueil: () => quitter(null) });
      } catch (e) {
        return enPanne(e);
      }
      enCours = app;
      if (o.reprise) p.sauver();
      // Une version qui tourne bien est gardée de côté : si le pays ne s'ouvre plus un jour, on y revient.
      const { boucle } = app;
      arreterVeille = veiller(boucle.sante, () => p.aRanger, async (e, date) => { if (p.ecritureAutorisee && !p.stockagePerdu) await secours.garder(cle, e, date); });
      const annonces = o.annonces?.length || !p.stockagePerdu ? (o.annonces ?? []) : [NON_GARDEE];
      for (const a of annonces) app.annoncer(a);
      if (!p.stockagePerdu) surveillerStockage(p, magasin, app.annoncer);
      enJeu = true;
      montree(app);
      const ailleurs = (aussitot = false): void => quitter({ reprendre: rouvrir, atelier: !etat.carte, aussitot });
      // Rien ne s'écrit ici : une autre fenêtre peut l'ouvrir sans risque.
      if (!p.ecritureAutorisee) return mains.rendre(cle);
      mains.confier(cle, {
        async ceder() {
          p.finir();
          await magasin.finir();
          // La partie ne tient que dans cette page : la fermer la perdrait.
          if (p.stockagePerdu || magasin.support() === 'memoire') return false;
          ailleurs();
          return true;
        },
        perdue() {
          p.ecritureAutorisee = false;
          ailleurs();
        },
        revenue() {
          p.ecritureAutorisee = false;
          ailleurs(true);
        },
      });
      mains.verifier();
    });
    // La partie quittée a déjà rangé son dernier état ; le pays se referme, et une autre fenêtre peut le prendre.
    await (etat.carte ? pays.fermer() : atelier.finir());
    await plans.finir();
    paysEnJeu = null;
    mains.rendre(cle);
    // Ce que cette page en savait devient ancien.
    if (sortie && 'reprendre' in sortie) partie = null;
    return sortie;
  };
  /** La question ne se pose qu'une fois par page. */
  let prevenu = false;
  /** Ouvre un pays de la liste ; rend une phrase s'il ne s'ouvre pas. */
  const ouvrirPays = async (id: string, o: { neuve?: boolean; plans?: readonly PlanPersonnel[]; depuis?: EtatJeu; reprise?: boolean } = {}): Promise<Sortie | string> => {
    if (pageDepassee() && !prevenu) {
      prevenu = true;
      const recharger = await demander(racine, 'Le jeu a été mis à jour', 'Cette page est restée sur l’ancienne version : elle retirerait de ton pays ce qu’elle ne connaît pas. Recharge-la d’abord.', [{ texte: 'Ouvrir quand même', valeur: '' }, { texte: 'Recharger', valeur: 'oui', principal: true }], { obligatoire: true });
      if (recharger === 'oui') {
        location.reload();
        return 'La page se recharge.';
      }
    }
    const fiche = pays.lister().find((f) => f.id === id);
    /** Ce qui a pu être lu, au cas où la suite échoue. */
    let brut: EtatJeu | null = null;
    const r = await patienter(racine, 'Ton pays se déplie…', async (avance) => {
      if (fiche) { await chargerCarte(fiche, avance); retenirManques(fiche); }
      if (!(await mains.prendre(id))) return { ok: false as const, raison: OCCUPEE, prise: true };
      const lu = await surLaListe(() => pays.ouvrir(id));
      if (!lu.ok) {
        mains.rendre(id);
        return lu;
      }
      paysEnJeu = id;
      brut = o.depuis ?? lu.etat;
      return { ...lu, etat: peupler(brut) };
    }).catch((e: unknown) => {
      console.error(e);
      noterIncident(String(e));
      return { ok: false as const, raison: 'Ce pays n’a pas pu s’ouvrir.' };
    });
    if (r.ok) return jouer(r.etat, (depuis) => ouvrirPays(id, depuis && { depuis, reprise: true }), { ...o, caravaneRecue: !!r.etat.simulation?.caravane && !(brut as EtatJeu | null)?.simulation?.caravane, annonces: [r.avis, o.depuis ? undefined : r.reparations?.join(' ')].filter((x): x is string => !!x) });
    const lu = brut as EtatJeu | null;
    // Le jeu est tombé en panne en jouant, et la sauvegarde ordinaire ne se lit plus : la version saine est déjà choisie, on l'ouvre.
    const choisie = !lu && o.reprise ? o.depuis : undefined;
    // Occupé ailleurs, ou une copie de secours déjà essayée : rien d'autre à proposer.
    if ('prise' in r || !fiche || (o.reprise && !choisie)) return r.raison;
    if (!lu && !choisie && !(await secours.lire(id))) return r.raison;
    const depuis = choisie ?? (await proposer(lu && new Partie(lu), id, r.raison, { texte: 'Retour à l’accueil', faire() {} }, true));
    if (lu) {
      await pays.fermer();
      paysEnJeu = null;
      mains.rendre(id);
      return depuis ? ouvrirPays(id, { depuis, reprise: true }) : null;
    }
    // La sauvegarde ne se lit plus du tout : la copie de secours devient un pays à côté, sans rien effacer.
    if (!depuis) return null;
    const a = await surLaListe(() => pays.ajouter(depuis, nomDeCopie(fiche.nom, pays.lister().map((f) => f.nom))));
    return a.ok ? ouvrirPays(a.fiche.id) : a.raison;
  };
  const ouvrirAtelier = async (depuis?: EtatJeu): Promise<Sortie | string> => {
    const lu = await patienter(racine, 'L’atelier s’ouvre…', async () => (await mains.prendre(ATELIER)) && charger(racine, atelier));
    if (!lu) return OCCUPEE;
    return jouer(depuis ?? lu.etat ?? etatInitial(1), ouvrirAtelier, { reprise: !!depuis, ecrire: lu.ecrire, annonces: lu.annonces, ...(lu.perdue && { perdue: true }) });
  };
  /** Une copie d'avant ne porte pas son nom : c'est au joueur de le dire, jamais au jeu d'en inventer un. */
  const nommer = async (): Promise<string | null> => {
    for (;;) {
      const nom = await demander(racine, 'Quel nom pour ce pays ?', 'Cette copie ne contient pas le nom de ton pays.', [{ texte: 'Annuler', valeur: '' }, { texte: 'Garder ce nom', valeur: 'oui', principal: true }], { saisie: '', longueur: NOM_MAX });
      if (nom === null || nom.trim()) return nom?.trim() ?? null;
    }
  };
  /** Une partie collée : un pays rejoint la liste et s'ouvre ; un terrain va dans l'Atelier. */
  const recevoir = async (lu: Copie): Promise<Sortie | string> => {
    const siens = lu.plans ?? [];
    if (lu.etat.carte) {
      const nom = lu.nom ?? (await nommer());
      if (!nom) return null;
      const r = await surLaListe(() => pays.ajouter(lu.etat, nomDeCopie(nom, pays.lister().map((f) => f.nom))));
      return r.ok ? ouvrirPays(r.fiche.id, { plans: siens }) : r.raison;
    }
    if (!(await mains.prendre(ATELIER))) return OCCUPEE;
    const { valeur } = await atelier.charger();
    if (valeur && !new Partie(valeur).vide) {
      const sur = await demander(racine, 'Remplacer le terrain de l’Atelier ?', 'Le texte collé contient un terrain d’Atelier. Il prendra la place de celui qui s’y trouve.', [{ texte: 'Garder le mien', valeur: '' }, { texte: 'Remplacer', valeur: 'oui', principal: true }]);
      if (sur !== 'oui') {
        mains.rendre(ATELIER);
        return null;
      }
    }
    return jouer(lu.etat, ouvrirAtelier, { plans: siens });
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
    const lecture = peindre().then(() => chacunSonTour(relireListe));
    let suite: Sortie | string = null;
    /** Ce que la lecture a trouvé d'anormal ne se dit qu'une fois. */
    let premiere = true;
    if (garde) {
      await lecture;
      const { carte } = garde.etat;
      // La page a été republiée en pleine partie : on y revient, sans doubler le pays s'il est déjà dans la liste.
      const connu = carte && pays.lister().find((f) => f.graine === carte.graine && f.taille === carte.taille);
      suite = connu ? await ouvrirPays(connu.id, { depuis: garde.etat, plans: garde.plans ?? [] }) : carte ? await recevoir(garde) : (await mains.prendre(ATELIER)) ? await jouer(garde.etat, ouvrirAtelier, { plans: garde.plans ?? [] }) : OCCUPEE;
    }
    for (;;) {
      if (suite && typeof suite !== 'string' && 'reprendre' in suite) {
        const { reprendre, atelier: enAtelier, aussitot } = suite;
        const ici = aussitot || (await demander(racine, enAtelier ? 'L’Atelier est ouvert dans une autre fenêtre' : 'Ce pays est ouvert dans une autre fenêtre',
          'On joue dans une seule fenêtre à la fois, pour ne rien perdre. Continue là-bas, ou reprends ici avec la dernière version enregistrée.',
          [{ texte: 'Retour à l’accueil', valeur: '' }, { texte: 'Reprendre ici', valeur: 'oui', principal: true }], { obligatoire: true })) === 'oui';
        suite = ici ? await reprendre() : null;
        continue;
      }
      if (suite && typeof suite !== 'string') {
        suite = await recevoir(suite);
        continue;
      }
      const avis = suite ?? undefined;
      suite = null;
      racine.querySelector('#attente')?.remove();
      habiller(momentHorsJeu());
      const relecture = premiere ? undefined : surLaListe(async () => {});
      const gardees = lecture.then(async (r): Promise<Gardees> => {
        await relecture;
        const { valeur, erreur } = await atelier.charger();
        const refuse = !!erreur && (await rangementInterdit());
        return { atelier: erreur && !refuse ? 'abimee' : valeur && !new Partie(valeur).vide ? valeur : null, ...(premiere && r.avis && !refuse && { avis: r.avis }) };
      });
      const choix = await montrerAccueil(racine, { pays: paysAccueil, relire: () => surLaListe(async () => {}), gardees, graine: graineNeuve, manques: { mot: motDuPays, lire: async (f) => { await chargerCarte(f); retenirManques(f); } }, ...(avis && { avis }) });
      await gardees;
      premiere = false;
      if (choix.quoi === 'copie') {
        suite = await new Promise<Sortie>((oui) => reprendrePartie(racine, 'Un pays s’ajoutera à ta liste ; un terrain ira dans l’Atelier.', oui, () => oui(null)));
      } else if (choix.quoi === 'pays') {
        suite = await ouvrirPays(choix.id);
      } else if (choix.quoi === 'village') {
        const r = await patienter(racine, 'Le village se bâtit…', async (avance) => {
          const village = await creerVillage(avance, peindre);
          return surLaListe(() => pays.ajouter(village, NOM_VILLAGE));
        });
        suite = r.ok ? await ouvrirPays(r.fiche.id) : r.raison;
      } else if (choix.quoi === 'nouveau') {
        const { taille, graine, nom } = choix;
        const r = await patienter(racine, 'Ton pays se dessine…', async (avance) => {
          await chargerCarte({ graine, taille }, avance);
          retenirManques({ graine, taille });
          const cree = await surLaListe(() => pays.creer({ taille, graine, nom }));
          if (!cree.ok) return cree;
          await mains.prendre(cree.id);
          paysEnJeu = cree.id;
          return { ...cree, etat: peupler(cree.etat) };
        });
        suite = r.ok ? await jouer(r.etat, (depuis) => ouvrirPays(r.id, depuis && { depuis, reprise: true }), { neuve: true, ...(r.avis && { annonces: [r.avis] }) }) : r.raison;
      } else {
        suite = await ouvrirAtelier();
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
