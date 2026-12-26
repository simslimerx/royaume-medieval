import type { EtatJeu } from '../jeu/contrat';
import { type PlanPersonnel, deserialiserPlans, serialiserPlans } from './plans';
import { type Lecture, type Perimee, deserialiser, serialiser } from './sauvegarde';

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
  /** Écriture immédiate, finie au retour de l'appel : la seule qui aboutit à coup sûr quand la page s'en va. Peut lever une erreur. */
  ecrireAussitot?(cle: string, texte: string): void;
  /** Clés rangées ici qui commencent par `debut` : de quoi retrouver des parties dont la liste est perdue. */
  cles?(debut: string): Promise<string[]>;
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
    cles: async (debut) => (await operer('readonly', (t) => t.getAllKeys())).filter((k): k is string => typeof k === 'string' && k.startsWith(debut)),
  };
}

export const supportLocal = (local: Storage): Support => ({
  nom: 'localStorage',
  lire: async (cle) => local.getItem(`${BASE}/${cle}`),
  ecrire: async (cle, texte) => local.setItem(`${BASE}/${cle}`, texte),
  supprimer: async (cle) => local.removeItem(`${BASE}/${cle}`),
  ecrireAussitot: (cle, texte) => local.setItem(`${BASE}/${cle}`, texte),
  cles: async (debut) => Array.from({ length: local.length }, (_, i) => local.key(i) ?? '').filter((k) => k.startsWith(`${BASE}/${debut}`)).map((k) => k.slice(BASE.length + 1)),
});

export function supportMemoire(): Support {
  const m = new Map<string, string>();
  return {
    nom: 'memoire',
    lire: async (cle) => m.get(cle) ?? null,
    ecrire: async (cle, texte) => void m.set(cle, texte),
    supprimer: async (cle) => void m.delete(cle),
    cles: async (debut) => [...m.keys()].filter((k) => k.startsWith(debut)),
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
export const avecPatience = <T>(p: Promise<T>): Promise<T> =>
  new Promise((oui, non) => {
    const minuteur = setTimeout(() => non(new Error('Le stockage ne répond pas')), PATIENCE_MS);
    p.then(oui, non).finally(() => clearTimeout(minuteur));
  });

export interface Magasin<T> {
  /**
   * Dernière valeur lisible, ou null s'il n'y en a pas. `erreur` dit ce qui n'a pas pu être lu ; elle peut
   * accompagner une valeur : la sauvegarde la plus récente est perdue, et c'est une plus ancienne qui est rendue.
   * `perimee` : tout a pu être lu, et il n'y a que des parties d'une ancienne carte. Rien n'est à sauver ici.
   */
  charger(): Promise<{ valeur: T | null; erreur?: string; reparations?: string[]; perimee?: Perimee }>;
  /**
   * Demande une sauvegarde, à chaque action validée. Une copie de secours est écrite AVANT le retour de l'appel
   * (sauf partie très lourde, voir `SECOURS_MAX`) : recharger la page aussitôt ne perd rien. L'écriture principale
   * est différée et groupée ; la promesse dit si elle a réussi. Inutile de l'attendre.
   */
  sauver(valeur: T): Promise<boolean>;
  /** Écrit tout de suite `valeur`, ou ce qui attend, secours compris quelle que soit la taille : quand la page se cache ou s'en va. */
  sauverMaintenant(valeur?: T): Promise<boolean>;
  /** Ancien nom de `sauverMaintenant()`. */
  finir(): Promise<boolean>;
  effacer(): Promise<void>;
  /** Où la dernière écriture a eu lieu (« memoire » : la partie sera perdue en fermant l'onglet, il faut le dire au joueur). */
  support(): Support['nom'] | null;
  /** Taille de la dernière version mise en forme, en caractères ; 0 avant la première. */
  taille(): number;
  /** Retire la copie de secours si le stockage principal en a une au moins aussi récente : quand on quitte cette partie pour une autre. */
  alleger(): Promise<void>;
}

/**
 * Taille (caractères) au-delà de laquelle la copie de secours n'est plus écrite à chaque action, mais seulement au
 * départ de la page : plus lourde, elle ferait sentir une secousse et risquerait de remplir le stockage local (5 Mo).
 */
export const SECOURS_MAX = 300_000;

/** Enveloppe d'une sauvegarde, ou null si le texte n'en est pas une. `efface` : trace d'un effacement. */
function ouvrirEnveloppe(texte: string): { date?: unknown; contenu?: unknown; efface?: unknown } | null {
  try {
    const v: unknown = JSON.parse(texte);
    return typeof v === 'object' ? v : null;
  } catch {
    return null;
  }
}

export type Decodage<T> = { ok: true; valeur: T; reparations?: string[] } | { ok: false; raison: string; perimee?: Perimee };

export function creerMagasin<T>(cle: string, coder: (v: T) => string, decoder: (s: string) => Decodage<T>, options: { supports?: Support[]; delaiMs?: number; secoursMax?: number } = {}): Magasin<T> {
  const supports = options.supports ?? supportsDisponibles();
  const delai = options.delaiMs ?? 300;
  const secoursMax = options.secoursMax ?? SECOURS_MAX;
  /** Le premier support capable d'écrire sur-le-champ. */
  const secours = supports.find((s) => s.ecrireAussitot);
  /** Une version à ranger. `texte` : déjà mise en forme ; `sauve` : la copie de secours est faite. */
  interface Version { valeur: T; date: number; texte?: string; sauve: boolean }
  let attente: Version | null = null;
  /** Version dont l'écriture principale est lancée, mais pas finie. */
  let enVol: Version | null = null;
  let tailleConnue = 0;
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

  /** La date ne recule jamais : elle désigne la copie la plus récente, dans quelque support qu'elle soit. */
  const nouvelle = (valeur: T): Version => ({ valeur, date: (numero = Math.max(numero + 1, Date.now())), sauve: false });
  const mettreEnForme = (v: Version): string => {
    v.texte ??= JSON.stringify({ date: v.date, contenu: coder(v.valeur) });
    tailleConnue = v.texte.length;
    return v.texte;
  };
  /** Copie de secours immédiate. Un échec (quota plein, accès refusé) n'empêche pas l'écriture principale. */
  const secourir = (v: Version, max = Infinity): void => {
    if (!secours?.ecrireAussitot || v.sauve || tailleConnue > max) return;
    try {
      const texte = mettreEnForme(v);
      if (texte.length > max) return;
      secours.ecrireAussitot(cle, texte);
      v.sauve = true;
    } catch { /* il reste l'écriture principale */ }
  };

  const ecrire = async (v: Version): Promise<boolean> => {
    let texte: string;
    try {
      texte = mettreEnForme(v);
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

  const lancer = (): Promise<boolean> => {
    if (minuteur) clearTimeout(minuteur);
    minuteur = null;
    if (!attente) return enFile(async () => true);
    const version = attente;
    enVol = version;
    const gens = demandeurs;
    attente = null;
    demandeurs = [];
    derniere = Date.now();
    return enFile(async () => {
      const ok = await ecrire(version);
      if (enVol === version) enVol = null;
      gens.forEach((g) => g(ok));
      return ok;
    });
  };

  const sauverMaintenant = (valeur?: T): Promise<boolean> => {
    if (valeur !== undefined) attente = nouvelle(valeur);
    // Une écriture principale en route n'aboutira peut-être pas : elle aussi doit avoir sa copie de secours.
    const derniere = attente ?? enVol;
    if (derniere) secourir(derniere);
    return lancer();
  };

  return {
    charger: () =>
      enFile(async () => {
        const copies: { date: number; contenu: string | null }[] = [];
        let erreur: string | undefined;
        let abimee: string | undefined;
        let secoursAbime = false;
        let perimee: Perimee | undefined;
        /** Une copie abîmée ou un support muet : on ne peut pas dire que tout est périmé. */
        let doute = false;
        for (const s of supports) {
          try {
            const texte = await avecPatience(s.lire(cle));
            if (texte === null) continue;
            const c = ouvrirEnveloppe(texte);
            const date = typeof c?.date === 'number' && Number.isSafeInteger(c.date) ? c.date : 0;
            if (c && typeof c.contenu === 'string') copies.push({ date, contenu: c.contenu });
            else if (c?.efface === true) copies.push({ date, contenu: null });
            // Une copie de secours illisible se tait : la copie principale suffit, et s'il n'y en a pas, on le dira plus bas.
            else if (s === secours && s !== supports[0]) secoursAbime = doute = true;
            else {
              doute = true;
              abimee ??= 'La sauvegarde est abîmée : elle est illisible.';
            }
          } catch {
            doute = true;
            // Support en panne (navigation privée…) : on ne sait pas s'il contenait quelque chose.
            erreur ??= 'La sauvegarde n’a pas pu être lue.';
          }
        }
        for (const c of copies.sort((a, b) => b.date - a.date)) {
          numero = Math.max(numero, c.date);
          // Effacée : les copies plus anciennes ne comptent plus.
          if (c.contenu === null) return { valeur: null };
          const d = decoder(c.contenu);
          if (d.ok) return { valeur: d.valeur, ...(abimee && { erreur: 'La dernière sauvegarde est illisible : une plus ancienne a été retrouvée.' }), ...(d.reparations?.length && { reparations: d.reparations }) };
          abimee ??= d.raison;
          if (d.perimee) perimee ??= d.perimee;
          else doute = true;
        }
        erreur = abimee ?? (secoursAbime ? 'La sauvegarde est abîmée : elle est illisible.' : erreur);
        return { valeur: null, ...(erreur && { erreur }), ...(perimee && !doute && { perimee }) };
      }),
    sauver: (valeur) =>
      new Promise((oui) => {
        attente = nouvelle(valeur);
        secourir(attente, secoursMax);
        demandeurs.push(oui);
        minuteur ??= setTimeout(() => void lancer(), Math.max(0, derniere + delai - Date.now()));
      }),
    sauverMaintenant,
    finir: () => sauverMaintenant(),
    effacer: () => {
      if (minuteur) clearTimeout(minuteur);
      minuteur = null;
      attente = null;
      demandeurs.forEach((g) => g(false));
      demandeurs = [];
      // Trace immédiate : même si la page s'en va avant la fin, l'ancienne partie ne revient pas.
      numero = Math.max(numero + 1, Date.now());
      const trace = JSON.stringify({ date: numero, efface: true });
      try {
        secours?.ecrireAussitot?.(cle, trace);
      } catch { /* l'effacement complet suit */ }
      return enFile(async () => {
        let toutEfface = true;
        for (const s of supports) {
          if (s === secours) continue;
          try {
            await avecPatience(s.supprimer(cle));
          } catch {
            toutEfface = false;
          }
        }
        // La trace ne part qu'une fois les autres copies parties, et seulement si rien de neuf ne l'a remplacée.
        try {
          if (secours && toutEfface && (await secours.lire(cle)) === trace) await secours.supprimer(cle);
        } catch { /* elle reste : sans conséquence */ }
      });
    },
    support: () => dernierSupport,
    taille: () => tailleConnue,
    alleger: () =>
      enFile(async () => {
        const principal = supports[0];
        if (!secours || !principal || principal === secours || attente) return;
        try {
          const [a, b] = await Promise.all([avecPatience(principal.lire(cle)), avecPatience(secours.lire(cle))]);
          const [da, db] = [a, b].map((x) => (x === null ? undefined : ouvrirEnveloppe(x)?.date));
          if (typeof da === 'number' && typeof db === 'number' && da >= db && !attente) await secours.supprimer(cle);
        } catch { /* dans le doute, on garde les deux */ }
      }),
  };
}

export interface OptionsMagasin {
  supports?: Support[];
  /** Écart minimal entre deux écritures principales (ms). */
  delaiMs?: number;
  /** Voir `SECOURS_MAX`. */
  secoursMax?: number;
}

const lirePartie = (s: string): Decodage<EtatJeu> => {
  const r: Lecture = deserialiser(s);
  return r.ok ? { ok: true, valeur: r.etat, reparations: r.reparations } : r;
};
/** Magasin de l'Atelier (et des parties de l'étape 1). */
export const magasinPartie = (options?: OptionsMagasin): Magasin<EtatJeu> => creerMagasin('partie', serialiser, lirePartie, options);
/** Magasin de la partie sur la carte : à part, on passe de l'une à l'autre sans rien perdre. Appeler `brancherCarte` avant de charger. */
export const magasinCarte = (options?: OptionsMagasin): Magasin<EtatJeu> => creerMagasin('carte', serialiser, lirePartie, options);

/** Magasin des plans personnels : à part, ils survivent à une nouvelle partie. */
export const magasinPlans = (options?: OptionsMagasin): Magasin<readonly PlanPersonnel[]> => creerMagasin('plans', serialiserPlans, deserialiserPlans, options);
