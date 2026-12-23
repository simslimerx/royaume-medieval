import type { EtatJeu } from '../jeu/contrat';
import { type PlanPersonnel, deserialiserPlans, serialiserPlans } from './plans';
import { type Lecture, deserialiser, serialiser } from './sauvegarde';

/**
 * Rangement des sauvegardes : IndexedDB, sinon localStorage, sinon la mémoire de l'onglet.
 * Seul module du modèle qui touche au navigateur. Rien ici ne lève d'erreur vers l'appelant.
 */

/** Un endroit où ranger des textes. Chaque fonction peut échouer : on passe alors au suivant. */
export interface Support {
  nom: 'indexedDB' | 'localStorage' | 'memoire';
  lire(cle: string): Promise<string | null>;
  ecrire(cle: string, texte: string): Promise<void>;
  supprimer(cle: string): Promise<void>;
}

const BASE = 'royaume-medieval';
const TABLE = 'sauvegardes';

export function supportIndexedDB(usine: IDBFactory): Support {
  let base: Promise<IDBDatabase> | null = null;
  const ouvrir = (): Promise<IDBDatabase> => {
    base ??= new Promise<IDBDatabase>((oui, non) => {
      const r = usine.open(BASE, 1);
      r.onupgradeneeded = () => void r.result.createObjectStore(TABLE);
      r.onsuccess = () => {
        r.result.onversionchange = () => { r.result.close(); base = null; };
        oui(r.result);
      };
      r.onerror = () => non(r.error);
      r.onblocked = () => non(new Error('IndexedDB occupée'));
    }).catch((e: unknown) => { base = null; throw e; });
    return base;
  };
  const operer = async <T>(mode: IDBTransactionMode, faire: (t: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const db = await ouvrir();
    return new Promise<T>((oui, non) => {
      const tx = db.transaction(TABLE, mode);
      const r = faire(tx.objectStore(TABLE));
      // On attend la fin de la transaction : l'écriture est alors vraiment sur le disque.
      tx.oncomplete = () => oui(r.result);
      tx.onerror = () => non(tx.error);
      tx.onabort = () => non(tx.error);
    });
  };
  return {
    nom: 'indexedDB',
    lire: async (cle) => {
      const v: unknown = await operer('readonly', (t) => t.get(cle));
      return typeof v === 'string' ? v : null;
    },
    ecrire: async (cle, texte) => void (await operer('readwrite', (t) => t.put(texte, cle))),
    supprimer: async (cle) => void (await operer('readwrite', (t) => t.delete(cle))),
  };
}

export const supportLocal = (local: Storage): Support => ({
  nom: 'localStorage',
  lire: async (cle) => local.getItem(`${BASE}/${cle}`),
  ecrire: async (cle, texte) => local.setItem(`${BASE}/${cle}`, texte),
  supprimer: async (cle) => local.removeItem(`${BASE}/${cle}`),
});

export function supportMemoire(): Support {
  const m = new Map<string, string>();
  return {
    nom: 'memoire',
    lire: async (cle) => m.get(cle) ?? null,
    ecrire: async (cle, texte) => void m.set(cle, texte),
    supprimer: async (cle) => void m.delete(cle),
  };
}

/** Ce que ce navigateur permet, du meilleur au dernier recours. Le simple accès à ces objets peut lever une erreur (navigation privée). */
export function supportsDisponibles(): Support[] {
  const res: Support[] = [];
  try {
    if (globalThis.indexedDB) res.push(supportIndexedDB(globalThis.indexedDB));
  } catch { /* interdit ici */ }
  try {
    if (globalThis.localStorage) res.push(supportLocal(globalThis.localStorage));
  } catch { /* interdit ici */ }
  return [...res, supportMemoire()];
}

/** Au-delà, un support qui ne répond pas est considéré comme en panne (certains navigateurs laissent IndexedDB muette). */
const PATIENCE_MS = 4000;
const avecPatience = <T>(p: Promise<T>): Promise<T> =>
  new Promise((oui, non) => {
    const minuteur = setTimeout(() => non(new Error('Le stockage ne répond pas')), PATIENCE_MS);
    p.then(oui, non).finally(() => clearTimeout(minuteur));
  });

export interface Magasin<T> {
  /**
   * Dernière valeur lisible, ou null s'il n'y en a pas. `erreur` dit ce qui n'a pas pu être lu ; elle peut
   * accompagner une valeur : la sauvegarde la plus récente est perdue, et c'est une plus ancienne qui est rendue.
   */
  charger(): Promise<{ valeur: T | null; erreur?: string; reparations?: string[] }>;
  /** Demande une sauvegarde. L'écriture est différée et groupée ; la promesse dit si elle a réussi. Inutile de l'attendre. */
  sauver(valeur: T): Promise<boolean>;
  /** Écrit tout de suite ce qui attend : à appeler quand la page se cache. */
  finir(): Promise<boolean>;
  effacer(): Promise<void>;
  /** Où la dernière écriture a eu lieu (« memoire » : la partie sera perdue en fermant l'onglet, il faut le dire au joueur). */
  support(): Support['nom'] | null;
}

/** Enveloppe d'une sauvegarde, ou null si le texte n'en est pas une. */
function ouvrirEnveloppe(texte: string): { date?: unknown; contenu?: unknown } | null {
  try {
    const v: unknown = JSON.parse(texte);
    return typeof v === 'object' ? v : null;
  } catch {
    return null;
  }
}

type Decodage<T> = { ok: true; valeur: T; reparations?: string[] } | { ok: false; raison: string };

export function creerMagasin<T>(cle: string, coder: (v: T) => string, decoder: (s: string) => Decodage<T>, options: { supports?: Support[]; delaiMs?: number } = {}): Magasin<T> {
  const supports = options.supports ?? supportsDisponibles();
  const delai = options.delaiMs ?? 2000;
  let attente: { valeur: T } | null = null;
  let minuteur: ReturnType<typeof setTimeout> | null = null;
  let demandeurs: ((ok: boolean) => void)[] = [];
  let derniere = -Infinity;
  let numero = 0;
  let dernierSupport: Support['nom'] | null = null;
  // Les opérations passent une par une : une lecture ou un effacement ne croise jamais une écriture.
  let file: Promise<unknown> = Promise.resolve();
  const enFile = <R>(f: () => Promise<R>): Promise<R> => {
    const r = file.then(f, f);
    file = r.catch(() => undefined);
    return r;
  };

  const ecrire = async (valeur: T): Promise<boolean> => {
    let texte: string;
    try {
      // La date départage deux copies restées dans des supports différents.
      numero = Math.max(numero + 1, Date.now());
      texte = JSON.stringify({ date: numero, contenu: coder(valeur) });
    } catch {
      return false;
    }
    for (const s of supports) {
      try {
        await avecPatience(s.ecrire(cle, texte));
        dernierSupport = s.nom;
        return true;
      } catch { /* support suivant */ }
    }
    return false;
  };

  const finir = (): Promise<boolean> => {
    if (minuteur) clearTimeout(minuteur);
    minuteur = null;
    if (!attente) return enFile(async () => true);
    const { valeur } = attente;
    const gens = demandeurs;
    attente = null;
    demandeurs = [];
    derniere = Date.now();
    return enFile(async () => {
      const ok = await ecrire(valeur);
      gens.forEach((g) => g(ok));
      return ok;
    });
  };

  return {
    charger: () =>
      enFile(async () => {
        const copies: { date: number; contenu: string }[] = [];
        let erreur: string | undefined;
        let abimee: string | undefined;
        for (const s of supports) {
          try {
            const texte = await avecPatience(s.lire(cle));
            if (texte === null) continue;
            const c = ouvrirEnveloppe(texte);
            if (c && typeof c.contenu === 'string') copies.push({ date: typeof c.date === 'number' ? c.date : 0, contenu: c.contenu });
            else abimee ??= 'La sauvegarde est abîmée : elle est illisible.';
          } catch {
            // Support en panne (navigation privée…) : on ne sait pas s'il contenait quelque chose.
            erreur ??= 'La sauvegarde n’a pas pu être lue.';
          }
        }
        for (const c of copies.sort((a, b) => b.date - a.date)) {
          numero = Math.max(numero, c.date);
          const d = decoder(c.contenu);
          if (d.ok) return { valeur: d.valeur, ...(abimee && { erreur: `${abimee} Une sauvegarde plus ancienne a été retrouvée.` }), ...(d.reparations?.length && { reparations: d.reparations }) };
          abimee ??= d.raison;
        }
        erreur = abimee ?? erreur;
        return { valeur: null, ...(erreur && { erreur }) };
      }),
    sauver: (valeur) =>
      new Promise((oui) => {
        attente = { valeur };
        demandeurs.push(oui);
        minuteur ??= setTimeout(() => void finir(), Math.max(0, derniere + delai - Date.now()));
      }),
    finir,
    effacer: () => {
      if (minuteur) clearTimeout(minuteur);
      minuteur = null;
      attente = null;
      demandeurs.forEach((g) => g(false));
      demandeurs = [];
      return enFile(async () => {
        for (const s of supports) {
          try {
            await avecPatience(s.supprimer(cle));
          } catch { /* rien à effacer là */ }
        }
      });
    },
    support: () => dernierSupport,
  };
}

/** Magasin de la partie en cours. */
export const magasinPartie = (options?: { supports?: Support[]; delaiMs?: number }): Magasin<EtatJeu> =>
  creerMagasin('partie', serialiser, (s): Decodage<EtatJeu> => {
    const r: Lecture = deserialiser(s);
    return r.ok ? { ok: true, valeur: r.etat, reparations: r.reparations } : r;
  }, options);

/** Magasin des plans personnels : à part, ils survivent à une nouvelle partie. */
export const magasinPlans = (options?: { supports?: Support[]; delaiMs?: number }): Magasin<readonly PlanPersonnel[]> => creerMagasin('plans', serialiserPlans, deserialiserPlans, options);
