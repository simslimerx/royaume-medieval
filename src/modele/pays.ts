import type { Saison, TailleCarte } from '../carte/contrat';
import { COTE_CARTE, SAISONS, VERSION_GENERATEUR } from '../carte/contrat';
import type { EtatJeu } from '../jeu/contrat';
import { creerAlea } from '../rendu/alea';
import { climatDe, jourDe } from './horloge';
import { deserialiser, serialiser } from './sauvegarde';
import { type Decodage, type Magasin, type OptionsMagasin, avecPatience, creerMagasin, magasinCarte, supportsDisponibles } from './stockage';
import { nouvellePartieCarte, surfaceTerrain } from './territoire';
import { nettoyerTexte } from './texte';

/**
 * Les pays du joueur : plusieurs parties sur la carte, gardées côte à côte. L'Atelier reste à part (`magasinPartie`).
 * Chaque pays a sa propre sauvegarde : l'une peut s'abîmer sans toucher les autres. La liste, elle, se refait à partir d'eux.
 */

/** Nombre de pays gardés. Un très gros pays pèse environ 1 Mo : huit tiennent partout. */
export const PAYS_MAX = 8;
const NOM_MAX = 40;

/** Ce qu'on montre d'un pays dans la liste, sans l'ouvrir. */
export interface FichePays {
  id: string;
  nom: string;
  graine: number;
  taille: TailleCarte;
  saison: Saison;
  jourDeSaison: number;
  annee: number;
  /** Jours écoulés depuis le début. */
  jour: number;
  /** Surface possédée, en m². */
  surface: number;
  maisons: number;
  /** Dernière fois qu'on y a joué (ms, comme `Date.now()`). */
  dateJeu: number;
  /** Place prise par la sauvegarde, en caractères (environ des octets). */
  poids: number;
  /** Version de la carte quand on l'a vu pour la dernière fois ; absente des listes d'avant. */
  generateur?: number;
}

/** Pays effacés parce que la carte du jeu a changé : à dire une fois au joueur, ils ne reviendront pas au chargement suivant. */
export interface PaysRetires {
  nombre: number;
  noms: readonly string[];
}

type Refus = { ok: false; raison: string };
/** `avis` : le pays est ouvert, mais quelque chose est à dire au joueur (sauvegarde ancienne retrouvée, stockage plein…). */
export type OuverturePays = { ok: true; id: string; etat: EtatJeu; avis?: string; reparations?: string[] } | Refus;
export type AjoutPays = { ok: true; fiche: FichePays; avis?: string } | Refus;

export interface CollectionPays {
  /**
   * À appeler une fois, avant tout le reste. Reprend au passage le pays unique des versions précédentes, et efface
   * les pays d'une ancienne carte (`retires`, absent s'il n'y en a pas).
   */
  charger(): Promise<{ pays: readonly FichePays[]; dernier: string | null; avis?: string; retires?: PaysRetires }>;
  /** Les pays, du dernier joué au plus ancien. */
  lister(): readonly FichePays[];
  /** Pays ouvert en ce moment, ou null. */
  ouvert(): FichePays | null;
  /** Rouvre le dernier pays joué ; null s'il n'y en a aucun. */
  reprendre(): Promise<OuverturePays | null>;
  ouvrir(id: string): Promise<OuverturePays>;
  /** Crée un pays et l'ouvre. */
  creer(options: { taille: TailleCarte; graine: number; nom?: string }): Promise<OuverturePays>;
  /** Range une partie venue d'ailleurs (partie collée) à côté des autres, sans l'ouvrir. */
  ajouter(etat: EtatJeu, nom?: string): Promise<AjoutPays>;
  dupliquer(id: string): Promise<AjoutPays>;
  renommer(id: string, nom: string): Promise<AjoutPays>;
  /** Supprime pour de bon : à l'interface de demander confirmation. */
  supprimer(id: string): Promise<{ ok: true } | Refus>;
  /** Range le pays ouvert et le ferme : retour à l'Atelier, ou à la liste. */
  fermer(): Promise<void>;
  /** Comme un magasin, pour le pays ouvert. Un état qui n'est pas le sien est ignoré. */
  sauver(etat: EtatJeu): Promise<boolean>;
  sauverMaintenant(etat?: EtatJeu): Promise<boolean>;
  finir(): Promise<boolean>;
  support(): ReturnType<Magasin<EtatJeu>['support']>;
  /** Place prise par tous les pays, en caractères. */
  poids(): number;
}

// ───────────────────────────── Noms ─────────────────────────────

const DEBUTS = ['Aube', 'Brume', 'Chante', 'Clair', 'Haute', 'Hurle', 'Lys', 'Noir', 'Orme', 'Sombre', 'Vau', 'Verte', 'Blanche', 'Corne', 'Épine', 'Roche', 'Belle', 'Franche', 'Aigue', 'Sauve'];
const FINS = ['bourg', 'combe', 'fontaine', 'garde', 'lande', 'loire', 'marche', 'mer', 'pierre', 'rive', 'roche', 'terre', 'vigne', 'val', 'mont', 'lune'];
const TITRES = ['Comté', 'Duché', 'Baronnie', 'Marche', 'Terres', 'Pays', 'Seigneurie'];

/** Nom de pays tiré de la graine : toujours le même pour la même carte. */
export function nomDePays(graine: number): string {
  const a = creerAlea(graine * 7 + 3);
  const debut = a.choix(DEBUTS);
  const lieu = debut + a.choix(FINS.filter((f) => f !== debut.toLowerCase()));
  return a.chance(0.35) ? lieu : `${a.choix(TITRES)} ${/^[AEIOUÉH]/.test(lieu) && !/^H/.test(lieu) ? 'd’' : 'de '}${lieu}`;
}

const nettoyer = (nom: string | undefined): string => nettoyerTexte(nom ?? '', NOM_MAX);
/** Le nom, suivi d'un numéro s'il est déjà pris. */
function libre(nom: string, pris: ReadonlySet<string>): string {
  if (!pris.has(nom)) return nom;
  for (let n = 2; ; n++) {
    const suite = ` ${n}`;
    const essai = nettoyerTexte(nom, NOM_MAX - suite.length) + suite;
    if (!pris.has(essai)) return essai;
  }
}

// ───────────────────────────── Rangement ─────────────────────────────

const PREFIXE = 'pays-';
const LISTE = 'liste-pays';

interface Pays {
  nom: string;
  etat: EtatJeu;
}
interface Liste {
  pays: readonly FichePays[];
  dernier: string | null;
  /** Prochain numéro : un identifiant ne ressert jamais. */
  suite: number;
}

const COMPLET = `Tu as déjà ${PAYS_MAX} pays : supprimes-en un pour faire de la place.`;
const INCONNU = 'Ce pays n’existe plus.';
const PAS_UNE_CARTE = 'Cette partie vient de l’Atelier : elle ne va pas dans la liste des pays.';
const PLEIN = 'Le navigateur n’a plus de place, ou refuse d’enregistrer : ce pays sera perdu en fermant la page.';

// Le nom voyage avec le pays, sur la première ligne : si la liste se perd, il n'est pas perdu.
const coder = ({ nom, etat }: Pays): string => `${JSON.stringify(nom)}\n${serialiser(etat)}`;
function decoder(texte: string): Decodage<Pays> {
  const fin = texte.indexOf('\n');
  let nom = '';
  try {
    const v: unknown = JSON.parse(texte.slice(0, Math.max(0, fin)));
    if (typeof v === 'string') nom = nettoyer(v);
  } catch { /* le nom se retrouve par la graine */ }
  const r = deserialiser(texte.slice(fin + 1));
  if (!r.ok) return { ...r, ...(r.perimee && { perimee: { ...r.perimee, ...(nom && { nom }) } }) };
  if (!r.etat.carte) return { ok: false, raison: PAS_UNE_CARTE };
  return { ok: true, valeur: { nom: nom || nomDePays(r.etat.carte.graine), etat: r.etat }, reparations: r.reparations };
}

const nombre = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
function decoderListe(texte: string): Decodage<Liste> {
  const illisible = { ok: false, raison: 'La liste des pays est illisible.' } as const;
  try {
    const b = JSON.parse(texte) as { pays?: unknown; dernier?: unknown; suite?: unknown } | null;
    if (!b || !Array.isArray(b.pays)) return illisible;
    const pays = (b.pays as (Partial<FichePays> | null)[]).flatMap((f): FichePays[] => {
      if (!f || typeof f.id !== 'string' || !f.id.startsWith(PREFIXE) || typeof f.taille !== 'string' || !Object.hasOwn(COTE_CARTE, f.taille)) return [];
      return [{
        id: f.id, nom: nettoyer(typeof f.nom === 'string' ? f.nom : '') || nomDePays(nombre(f.graine)), graine: typeof f.graine === 'number' ? f.graine : 0, taille: f.taille,
        saison: SAISONS.find((s) => s === f.saison) ?? 'printemps', jourDeSaison: nombre(f.jourDeSaison), annee: nombre(f.annee), jour: nombre(f.jour), surface: nombre(f.surface),
        maisons: nombre(f.maisons), dateJeu: nombre(f.dateJeu), poids: nombre(f.poids), ...(typeof f.generateur === 'number' && { generateur: f.generateur }),
      }];
    });
    return { ok: true, valeur: { pays, dernier: typeof b.dernier === 'string' ? b.dernier : null, suite: nombre(b.suite) } };
  } catch {
    return illisible;
  }
}

function resumer(id: string, nom: string, etat: EtatJeu, dateJeu: number, poids: number): FichePays {
  const { saison, jourDeSaison, annee } = climatDe(etat);
  return { id, nom, graine: etat.carte!.graine, taille: etat.carte!.taille, saison, jourDeSaison, annee, jour: Math.floor(jourDe(etat)), surface: surfaceTerrain(etat), maisons: etat.maisons.length, dateJeu, poids, generateur: etat.carte!.generateur };
}

/** Les pays gardés dans ce navigateur. Une seule collection par page ; appeler `brancherCarte` puis `charger` d'abord. */
export function creerCollectionPays(options: OptionsMagasin = {}): CollectionPays {
  const supports = options.supports ?? supportsDisponibles();
  const reglages = { ...options, supports };
  const magasins = new Map<string, Magasin<Pays>>();
  const magasin = (id: string): Magasin<Pays> => {
    let m = magasins.get(id);
    if (!m) magasins.set(id, (m = creerMagasin(id, coder, decoder, reglages)));
    return m;
  };
  const rangementListe = creerMagasin<Liste>(LISTE, (v) => JSON.stringify(v), decoderListe, reglages);

  let liste: Liste = { pays: [], dernier: null, suite: 1 };
  /** Pays ouvert, et son état le plus récent connu ici. */
  let courant: { id: string; etat: EtatJeu } | null = null;

  const ficheDe = (id: string): FichePays | undefined => liste.pays.find((f) => f.id === id);
  const noter = (l: Partial<Liste>): void => {
    liste = { ...liste, ...l };
    void rangementListe.sauver(liste);
  };
  const mettreFiche = (f: FichePays, l: Partial<Liste> = {}): FichePays => {
    noter({ pays: [f, ...liste.pays.filter((x) => x.id !== f.id)].sort((a, b) => b.dateJeu - a.dateJeu), ...l });
    return f;
  };
  const nomLibre = (nom: string | undefined, graine: number, sauf?: string): string => libre(nettoyer(nom) || nomDePays(graine), new Set(liste.pays.filter((f) => f.id !== sauf).map((f) => f.nom)));
  const perdu = (id: string): boolean => magasin(id).support() === 'memoire';

  /** Écrit une partie dans un nouvel emplacement et l'ajoute à la liste. */
  const ranger = async (etat: EtatJeu, nom: string): Promise<{ fiche: FichePays; avis?: string }> => {
    const id = `${PREFIXE}${liste.suite}`;
    liste = { ...liste, suite: liste.suite + 1 };
    const fini = magasin(id).sauverMaintenant({ nom, etat });
    const fiche = mettreFiche(resumer(id, nom, etat, Date.now(), magasin(id).taille()));
    const ecrit = await fini;
    return { fiche, ...((!ecrit || perdu(id)) && { avis: PLEIN }) };
  };

  /** Finit d'écrire le pays ouvert, puis libère sa copie de secours : elle ne sert qu'au pays où l'on joue. */
  const quitter = async (): Promise<void> => {
    if (!courant) return;
    const m = magasin(courant.id);
    courant = null;
    await m.sauverMaintenant();
    await m.alleger();
  };

  const ouvrir = async (id: string): Promise<OuverturePays> => {
    if (!ficheDe(id)) return { ok: false, raison: INCONNU };
    if (courant?.id === id) return { ok: true, id, etat: courant.etat };
    const r = await magasin(id).charger();
    // L'ancien pays reste ouvert tant que le nouveau n'est pas lu.
    if (!r.valeur) return { ok: false, raison: r.erreur ?? 'La sauvegarde de ce pays est introuvable.' };
    const fiche = ficheDe(id);
    if (!fiche) return { ok: false, raison: INCONNU };
    await quitter();
    const { etat } = r.valeur;
    courant = { id, etat };
    mettreFiche(resumer(id, fiche.nom, etat, Date.now(), magasin(id).taille() || fiche.poids), { dernier: id });
    return { ok: true, id, etat, ...(r.erreur && { avis: r.erreur }), ...(r.reparations && { reparations: r.reparations }) };
  };

  /** Noms des pays effacés par ce chargement. */
  const retires: string[] = [];
  /** Efface les pays d'une ancienne carte. Seule leur sauvegarde fait foi ; on ne relit que ceux dont la liste ne garantit pas la version. */
  const retirerPerimes = async (): Promise<void> => {
    for (const f of liste.pays) {
      if (f.generateur === VERSION_GENERATEUR) continue;
      const r = await magasin(f.id).charger();
      if (r.valeur) noter({ pays: liste.pays.map((x) => (x.id === f.id ? { ...x, generateur: VERSION_GENERATEUR } : x)) });
      if (!r.perimee) continue;
      retires.push(f.nom);
      const efface = magasin(f.id).effacer();
      liste = { ...liste, pays: liste.pays.filter((x) => x.id !== f.id) };
      await Promise.all([efface, rangementListe.sauverMaintenant(liste)]);
    }
  };

  /** Pays présents dans le stockage mais absents de la liste : liste perdue, ou page fermée au mauvais moment. */
  const retrouver = async (): Promise<number> => {
    const cles = new Set<string>();
    for (const s of supports) {
      try {
        for (const k of s.cles ? await avecPatience(s.cles(PREFIXE)) : []) cles.add(k);
      } catch { /* support en panne : on se contente des autres */ }
    }
    let retrouves = 0;
    for (const id of [...cles].sort()) {
      const n = Number(id.slice(PREFIXE.length));
      if (Number.isSafeInteger(n)) liste = { ...liste, suite: Math.max(liste.suite, n + 1) };
      if (ficheDe(id)) continue;
      const m = magasin(id);
      const r = await m.charger();
      if (r.valeur) {
        mettreFiche(resumer(id, nomLibre(r.valeur.nom, r.valeur.etat.carte!.graine), r.valeur.etat, Date.now(), coder(r.valeur).length));
        retrouves++;
        // Un effacement interrompu : on le termine. Un pays illisible, lui, est laissé en place.
      } else if (r.perimee || !r.erreur) {
        if (r.perimee) retires.push(r.perimee.nom ?? nomDePays(r.perimee.graine));
        await m.effacer();
      }
    }
    return retrouves;
  };

  /** Le pays unique d'avant devient un pays de la liste ; on ne l'efface de son ancienne place qu'une fois bien rangé. */
  const migrer = async (): Promise<string | undefined> => {
    const ancien = magasinCarte(reglages);
    const r = await ancien.charger();
    if (r.perimee) {
      retires.push(nomDePays(r.perimee.graine));
      return void (await ancien.effacer());
    }
    if (!r.valeur) return r.erreur;
    if (!r.valeur.carte) return undefined;
    // Déjà rangé la dernière fois, mais la page s'est fermée avant l'effacement : il ne reste qu'à effacer.
    const texte = serialiser(r.valeur);
    for (const f of liste.pays) {
      if (f.graine !== r.valeur.carte.graine || f.taille !== r.valeur.carte.taille) continue;
      const double = (await magasin(f.id).charger()).valeur;
      if (double && serialiser(double.etat) === texte) return void (await ancien.effacer());
    }
    const { fiche, avis } = await ranger(r.valeur, nomLibre(undefined, r.valeur.carte.graine));
    if (avis) return avis;
    noter({ dernier: liste.dernier ?? fiche.id });
    await rangementListe.sauverMaintenant();
    await ancien.effacer();
    return r.erreur;
  };

  /** L'état appartient-il au pays ouvert ? Un appel en retard, après un changement de pays, ne doit rien écraser. */
  const estLeSien = (etat: EtatJeu): boolean => {
    const f = courant && ficheDe(courant.id);
    return !!f && etat.carte?.graine === f.graine && etat.carte.taille === f.taille;
  };
  const suivre = (etat: EtatJeu): Pays | null => {
    if (!courant || !estLeSien(etat)) return null;
    courant = { id: courant.id, etat };
    return { nom: ficheDe(courant.id)!.nom, etat };
  };
  const actualiser = (): void => {
    if (!courant) return;
    const f = ficheDe(courant.id)!;
    mettreFiche(resumer(f.id, f.nom, courant.etat, Date.now(), magasin(f.id).taille() || f.poids));
  };

  const sauverMaintenant = (etat?: EtatJeu): Promise<boolean> => {
    if (!courant) return Promise.resolve(false);
    const { id } = courant;
    const v = etat && suivre(etat);
    if (etat && !v) return Promise.resolve(false);
    const fini = magasin(id).sauverMaintenant(v ?? undefined);
    actualiser();
    void rangementListe.sauverMaintenant();
    return fini;
  };

  return {
    charger: async () => {
      const r = await rangementListe.charger();
      if (r.valeur) liste = { ...r.valeur, pays: [...r.valeur.pays].sort((a, b) => b.dateJeu - a.dateJeu) };
      await retirerPerimes();
      const retrouves = await retrouver();
      const migration = await migrer();
      const perdue = r.erreur && (retrouves ? 'La liste des pays était abîmée : elle a été refaite.' : r.valeur ? undefined : r.erreur);
      if (liste.dernier && !ficheDe(liste.dernier)) noter({ dernier: null });
      const dernier = liste.dernier ?? liste.pays[0]?.id ?? null;
      const avis = migration ?? perdue;
      return { pays: liste.pays, dernier, ...(avis && { avis }), ...(retires.length && { retires: { nombre: retires.length, noms: retires } }) };
    },
    lister: () => liste.pays,
    ouvert: () => (courant && ficheDe(courant.id)) ?? null,
    reprendre: async () => {
      const id = liste.dernier ?? liste.pays[0]?.id;
      return id ? ouvrir(id) : null;
    },
    ouvrir,
    creer: async ({ taille, graine, nom }) => {
      if (liste.pays.length >= PAYS_MAX) return { ok: false, raison: COMPLET };
      const etat = nouvellePartieCarte({ taille, graine });
      const { fiche, avis } = await ranger(etat, nomLibre(nom, graine));
      await quitter();
      courant = { id: fiche.id, etat };
      noter({ dernier: fiche.id });
      return { ok: true, id: fiche.id, etat, ...(avis && { avis }) };
    },
    ajouter: async (etat, nom) => {
      if (!etat.carte) return { ok: false, raison: PAS_UNE_CARTE };
      if (liste.pays.length >= PAYS_MAX) return { ok: false, raison: COMPLET };
      const r = await ranger(etat, nomLibre(nom, etat.carte.graine));
      await magasin(r.fiche.id).alleger();
      return { ok: true, ...r };
    },
    dupliquer: async (id) => {
      const f = ficheDe(id);
      if (!f) return { ok: false, raison: INCONNU };
      if (liste.pays.length >= PAYS_MAX) return { ok: false, raison: COMPLET };
      const lu = courant?.id === id ? { valeur: { etat: courant.etat } } : await magasin(id).charger();
      if (!lu.valeur) return { ok: false, raison: ('erreur' in lu && lu.erreur) || 'La sauvegarde de ce pays est introuvable.' };
      const suffixe = ' (copie)';
      const r = await ranger(lu.valeur.etat, nomLibre(nettoyerTexte(f.nom, NOM_MAX - suffixe.length) + suffixe, f.graine));
      await magasin(r.fiche.id).alleger();
      return { ok: true, ...r };
    },
    renommer: async (id, nom) => {
      const f = ficheDe(id);
      if (!f) return { ok: false, raison: INCONNU };
      const propre = nettoyer(nom);
      if (!propre) return { ok: false, raison: 'Donne un nom à ce pays.' };
      if (propre === f.nom) return { ok: true, fiche: f };
      if (liste.pays.some((x) => x.id !== id && x.nom === propre)) return { ok: false, raison: 'Un autre pays porte déjà ce nom.' };
      const fiche = mettreFiche({ ...f, nom: propre });
      // Le nom suit dans la sauvegarde du pays ; s'il est illisible, la liste suffit.
      const m = magasin(id);
      const etat = courant?.id === id ? courant.etat : (await m.charger()).valeur?.etat;
      if (etat && ficheDe(id)?.nom === propre) await m.sauverMaintenant({ nom: propre, etat: courant?.id === id ? courant.etat : etat });
      if (courant?.id !== id) await m.alleger();
      return { ok: true, fiche };
    },
    supprimer: async (id) => {
      if (!ficheDe(id)) return { ok: false, raison: INCONNU };
      if (courant?.id === id) courant = null;
      // L'effacement et la liste s'écrivent d'abord sur-le-champ : même si la page s'en va, le pays ne revient pas.
      const efface = magasin(id).effacer();
      liste = { ...liste, pays: liste.pays.filter((f) => f.id !== id), dernier: liste.dernier === id ? null : liste.dernier };
      const note = rangementListe.sauverMaintenant(liste);
      await Promise.all([efface, note]);
      return { ok: true };
    },
    fermer: quitter,
    sauver: (etat) => {
      const v = suivre(etat);
      if (!v || !courant) return Promise.resolve(false);
      const fini = magasin(courant.id).sauver(v);
      actualiser();
      return fini;
    },
    sauverMaintenant,
    finir: () => sauverMaintenant(),
    support: () => (courant ? magasin(courant.id).support() : null),
    poids: () => liste.pays.reduce((s, f) => s + f.poids, 0),
  };
}
