import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import {
  type CollectionPays, PAYS_MAX, type Support, creerCollectionPays, deserialiser, etatInitial, magasinCarte, magasinPartie, modeDe, nomDePays, nouvellePartieCarte, reglerHeure, reglerJour,
  serialiser, supportLocal, supportMemoire,
} from '../../src/modele';
import { brancher } from './fausse-carte';
import { ok, p, tracerPiece } from './outils';

brancher();

/** Un navigateur : son stockage principal, son stockage local, et des pages qui se succèdent. */
function navigateur(options: { quota?: number; sansIdb?: boolean } = {}) {
  const idb = new Map<string, string>();
  const local = new Map<string, string>();
  const quota = options.quota ?? Infinity;
  const storage = {
    getItem: (k: string) => local.get(k) ?? null,
    setItem: (k: string, v: string) => { if (v.length > quota) throw new Error('QuotaExceededError'); local.set(k, v); },
    removeItem: (k: string) => void local.delete(k),
    key: (i: number) => [...local.keys()][i] ?? null,
    get length() { return local.size; },
  } as unknown as Storage;
  const page = () => {
    let vivante = true;
    const tour = <T>(f: () => T) => new Promise<T>((oui, non) => queueMicrotask(() => { if (!vivante) return; try { oui(f()); } catch (e) { non(e); } }));
    const principal: Support = {
      nom: 'indexedDB', lire: (k) => tour(() => idb.get(k) ?? null), ecrire: (k, t) => tour(() => { if (t.length > quota) throw new Error('plein'); idb.set(k, t); }),
      supprimer: (k) => tour(() => void idb.delete(k)), cles: (d) => tour(() => [...idb.keys()].filter((k) => k.startsWith(d))),
    };
    const supports = [...(options.sansIdb ? [] : [principal]), supportLocal(storage), supportMemoire()];
    return { supports, quitter: () => { vivante = false; } };
  };
  return { idb, local, page };
}
const ouvrirPage = async (n: ReturnType<typeof navigateur>) => {
  const page = n.page();
  const c = creerCollectionPays({ supports: page.supports, delaiMs: 0 });
  return { c, depart: await c.charger(), ...page };
};
const cree = async (c: CollectionPays, graine: number, nom?: string) => {
  const r = await c.creer({ taille: 'petite', graine, nom });
  if (!r.ok) throw new Error(r.raison);
  return r;
};
const heure = (e: EtatJeu, h: number): EtatJeu => ok(reglerHeure(e, h)).etat;
const bien = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => {
  if (!r.ok) throw new Error((r as unknown as { raison: string }).raison);
  return r as Extract<T, { ok: true }>;
};

describe('noms de pays', () => {
  it('jolis, stables et variés', () => {
    const noms = Array.from({ length: 300 }, (_, g) => nomDePays(g));
    expect(noms).toEqual(Array.from({ length: 300 }, (_, g) => nomDePays(g)));
    expect(new Set(noms).size).toBeGreaterThan(200);
    for (const n of noms) {
      expect(n.length).toBeLessThanOrEqual(40);
      expect(n).toMatch(/^[A-ZÉ]/);
      expect(n).not.toMatch(/ de [AEIOUÉ]/);
    }
  });
});

describe('plusieurs pays côte à côte', () => {
  let n: ReturnType<typeof navigateur>;
  beforeEach(() => { n = navigateur(); });

  it('créer, jouer, changer, revenir : chacun garde sa partie', async () => {
    const { c, depart } = await ouvrirPage(n);
    expect(depart).toEqual({ pays: [], dernier: null });
    expect(await c.reprendre()).toBeNull();
    const a = await cree(c, 1);
    const jouee = ok(reglerJour(heure(a.etat, 15), 40)).etat;
    expect(await c.sauver(jouee)).toBe(true);
    const b = await cree(c, 2, '  Mon  royaume ');
    expect(c.ouvert()!.nom).toBe('Mon royaume');
    expect(c.lister()).toHaveLength(2);
    expect(bien(await c.ouvrir(a.id)).etat).toEqual(jouee);
    expect(bien(await c.ouvrir(b.id)).etat).toEqual(b.etat);
    // Page suivante : le dernier ouvert est repris, et la liste se lit sans ouvrir personne.
    const page2 = await ouvrirPage(n);
    expect(page2.depart.dernier).toBe(b.id);
    expect(page2.depart.pays.find((f) => f.id === a.id)).toMatchObject({ nom: nomDePays(1), taille: 'petite', saison: 'hiver', jourDeSaison: 3, annee: 1, jour: 40, surface: 1600, maisons: 0, poids: expect.any(Number) });
    expect(bien((await page2.c.reprendre())!).id).toBe(b.id);
    expect(page2.c.poids()).toBeGreaterThan(500);
  });
  it('la fiche suit la partie', async () => {
    const { c } = await ouvrirPage(n);
    const a = await cree(c, 3);
    let e = a.etat;
    for (let x = 82; x < 116 && !e.maisons.length; x += 2) for (let y = 82; y < 116 && !e.maisons.length; y += 2) { const r = tracerPiece(e, p(x, y), p(x + 2, y + 2)); if (r.ok) e = r.etat; }
    await c.sauver(e);
    expect(c.ouvert()).toMatchObject({ maisons: 1 });
    expect(c.ouvert()!.dateJeu).toBeGreaterThan(1e12);
  });
  it('un état en retard d’un autre pays, ou de l’Atelier, n’écrase rien', async () => {
    const { c } = await ouvrirPage(n);
    const a = await cree(c, 1);
    const b = await cree(c, 2);
    expect(await c.sauver(heure(a.etat, 3))).toBe(false);
    expect(await c.sauverMaintenant(etatInitial())).toBe(false);
    expect(bien(await c.ouvrir(a.id)).etat).toEqual(a.etat);
    expect(bien(await c.ouvrir(b.id)).etat).toEqual(b.etat);
    await c.fermer();
    expect(c.ouvert()).toBeNull();
    expect(await c.sauver(b.etat)).toBe(false);
  });
  it('renommer, dupliquer, supprimer', async () => {
    const { c } = await ouvrirPage(n);
    const a = await cree(c, 1, 'Un');
    await cree(c, 2, 'Deux');
    expect(bien(await c.renommer(a.id, ' Aube\nclaire ')).fiche.nom).toBe('Aube claire');
    expect((await c.renommer(a.id, ' ')).ok).toBe(false);
    expect((await c.renommer(a.id, 'Deux')).ok).toBe(false);
    expect((await c.renommer('pays-99', 'X')).ok).toBe(false);
    const copie = bien(await c.dupliquer(a.id)).fiche;
    expect(copie.nom).toBe('Aube claire (copie)');
    expect(bien(await c.dupliquer(a.id)).fiche.nom).toBe('Aube claire (copie) 2');
    expect(bien(await c.ouvrir(copie.id)).etat).toEqual(a.etat);
    expect(await c.supprimer(copie.id)).toEqual({ ok: true });
    expect(c.ouvert()).toBeNull();
    expect((await c.ouvrir(copie.id)).ok).toBe(false);
    const { depart } = await ouvrirPage(n);
    expect(depart.pays.map((f) => f.nom).sort()).toEqual(['Aube claire', 'Aube claire (copie) 2', 'Deux']);
    expect([...n.idb.keys(), ...n.local.keys()].some((k) => k.includes(copie.id))).toBe(false);
  });
  it('huit pays au plus, avec une phrase claire ; un identifiant ne ressert jamais', async () => {
    const { c } = await ouvrirPage(n);
    for (let g = 0; g < PAYS_MAX; g++) await cree(c, g, 'Pareil');
    expect(new Set(c.lister().map((f) => f.nom)).size).toBe(PAYS_MAX);
    expect(await c.creer({ taille: 'petite', graine: 9 })).toEqual({ ok: false, raison: 'Tu as déjà 8 pays : supprimes-en un pour faire de la place.' });
    expect((await c.dupliquer(c.lister()[0]!.id)).ok).toBe(false);
    expect((await c.ajouter(nouvellePartieCarte({ taille: 'petite', graine: 9 }))).ok).toBe(false);
    const dernier = c.lister()[0]!.id;
    await c.supprimer(dernier);
    expect((await cree(c, 9)).id).not.toBe(dernier);
  });
  it('une partie collée s’ajoute sans rien écraser', async () => {
    const { c } = await ouvrirPage(n);
    const a = await cree(c, 1);
    const r = deserialiser(serialiser(heure(a.etat, 4)));
    if (!r.ok) throw new Error(r.raison);
    const { fiche } = bien(await c.ajouter(r.etat));
    expect(c.ouvert()!.id).toBe(a.id);
    expect(fiche.nom).toBe(`${nomDePays(1)} 2`);
    expect(bien(await c.ouvrir(fiche.id)).etat).toEqual(r.etat);
    expect((await c.ajouter(etatInitial())).ok).toBe(false);
  });
});

describe('sûreté', () => {
  it('page fermée d’un coup : la dernière action du pays ouvert est là', async () => {
    const n = navigateur();
    const { c, quitter } = await ouvrirPage(n);
    await cree(c, 1);
    const b = await cree(c, 2);
    void c.sauver(heure(b.etat, 6));
    quitter();
    const page2 = await ouvrirPage(n);
    expect(bien((await page2.c.reprendre())!).etat).toEqual(heure(b.etat, 6));
  });
  it('seul le pays ouvert occupe la place de la copie de secours', async () => {
    const n = navigateur();
    const { c } = await ouvrirPage(n);
    for (let g = 0; g < 5; g++) await cree(c, g);
    expect([...n.local.keys()].filter((k) => k.includes('/pays-'))).toEqual([`royaume-medieval/${c.ouvert()!.id}`]);
    expect([...n.idb.keys()].filter((k) => k.startsWith('pays-'))).toHaveLength(5);
    // Sans IndexedDB, au contraire, tout reste dans le stockage local.
    const m = navigateur({ sansIdb: true });
    const seul = (await ouvrirPage(m)).c;
    const a = await cree(seul, 1);
    await cree(seul, 2);
    expect(bien(await (await ouvrirPage(m)).c.ouvrir(a.id)).etat).toEqual(a.etat);
  });
  it('un pays abîmé n’emporte pas les autres', async () => {
    const n = navigateur();
    const { c } = await ouvrirPage(n);
    const a = await cree(c, 1);
    const b = await cree(c, 2);
    n.idb.set(a.id, '{"date":5,"contenu":"n’importe quoi"}');
    const page2 = await ouvrirPage(n);
    expect(page2.depart.pays).toHaveLength(2);
    bien((await page2.c.reprendre())!);
    const r = await page2.c.ouvrir(a.id);
    expect(r).toMatchObject({ ok: false, raison: expect.stringMatching(/\.$/) });
    expect(page2.c.ouvert()!.id).toBe(b.id);
    expect(await page2.c.sauver(heure(b.etat, 2))).toBe(true);
  });
  it('liste perdue ou abîmée : elle se refait avec les noms', async () => {
    for (const abimer of [(m: Map<string, string>) => [...m.keys()].filter((k) => k.endsWith('liste-pays')).forEach((k) => m.delete(k)), (m: Map<string, string>) => [...m.keys()].filter((k) => k.endsWith('liste-pays')).forEach((k) => m.set(k, 'abîmé'))]) {
      const n = navigateur();
      const { c } = await ouvrirPage(n);
      await cree(c, 1, 'Un');
      const b = await cree(c, 2);
      await c.renommer(b.id, 'Deux');
      abimer(n.idb);
      abimer(n.local);
      const page2 = await ouvrirPage(n);
      expect(page2.depart.pays.map((f) => f.nom).sort()).toEqual(['Deux', 'Un']);
      const neuf = await cree(page2.c, 3);
      expect(new Set(page2.c.lister().map((f) => f.id)).size).toBe(3);
      expect(bien(await page2.c.ouvrir(neuf.id)).etat).toEqual(neuf.etat);
    }
  });
  it('supprimé puis page fermée aussitôt : il ne revient pas', async () => {
    const n = navigateur();
    const { c, quitter } = await ouvrirPage(n);
    const a = await cree(c, 1);
    const b = await cree(c, 2);
    void c.supprimer(a.id);
    quitter();
    const page2 = await ouvrirPage(n);
    expect(page2.depart.pays.map((f) => f.id)).toEqual([b.id]);
    expect(n.idb.has(a.id)).toBe(false);
  });
  it('stockage plein ou refusé : le pays s’ouvre quand même, et on prévient', async () => {
    const n = navigateur({ quota: 400 });
    const { c } = await ouvrirPage(n);
    const r = await cree(c, 1);
    expect(r.avis).toContain('perdu en fermant la page');
    expect(c.support()).toBe('memoire');
    const autre = await cree(c, 2);
    expect(bien(await c.ouvrir(r.id)).etat).toEqual(r.etat);
    expect(bien(await c.ouvrir(autre.id)).etat).toEqual(autre.etat);
  });
});

describe('versions précédentes', () => {
  it('le pays unique devient le premier de la liste ; l’Atelier ne bouge pas', async () => {
    const n = navigateur();
    const { supports } = n.page();
    const ancien = heure(nouvellePartieCarte({ taille: 'petite', graine: 7 }), 13);
    await magasinCarte({ supports }).sauverMaintenant(ancien);
    await magasinPartie({ supports }).sauverMaintenant(etatInitial(4));
    const { c, depart } = await ouvrirPage(n);
    expect(depart.pays).toHaveLength(1);
    expect(depart.dernier).toBe(depart.pays[0]!.id);
    expect(depart.pays[0]!.nom).toBe(nomDePays(7));
    expect(bien((await c.reprendre())!).etat).toEqual(ancien);
    expect((await magasinCarte({ supports }).charger()).valeur).toBeNull();
    const atelier = (await magasinPartie({ supports }).charger()).valeur!;
    expect([modeDe(atelier), atelier.terrain.graine]).toEqual(['atelier', 4]);
    expect((await ouvrirPage(n)).depart.pays).toHaveLength(1);
  });
  it('page fermée au milieu de la reprise : pas de pays en double', async () => {
    const n = navigateur();
    const { supports } = n.page();
    const ancien = nouvellePartieCarte({ taille: 'petite', graine: 7 });
    await ouvrirPage(n).then(({ c }) => c.ajouter(ancien));
    await magasinCarte({ supports }).sauverMaintenant(ancien);
    expect((await ouvrirPage(n)).depart.pays).toHaveLength(1);
    expect((await magasinCarte({ supports }).charger()).valeur).toBeNull();
  });
  it('un ancien pays illisible est signalé et laissé en place', async () => {
    const n = navigateur();
    n.idb.set('carte', 'abîmé');
    const { depart } = await ouvrirPage(n);
    expect(depart).toMatchObject({ pays: [], avis: expect.stringMatching(/\.$/) });
    expect(n.idb.get('carte')).toBe('abîmé');
  });
});

it('sans rien pour ranger (vieux navigateur), la collection marche en mémoire', async () => {
  vi.stubGlobal('indexedDB', undefined);
  const c = creerCollectionPays();
  await c.charger();
  const a = await cree(c, 1);
  await cree(c, 2);
  expect(bien(await c.ouvrir(a.id)).etat).toEqual(a.etat);
  vi.unstubAllGlobals();
});

describe('la carte du jeu a changé', () => {
  type Nav = ReturnType<typeof navigateur>;
  /** Fait passer des sauvegardes (et la liste) à une autre version du générateur ; ou, pour la liste, retire la version. */
  const versionner = (n: Nav, cles: (k: string) => boolean, v: number) => {
    for (const m of [n.idb, n.local]) for (const [k, t] of m) if (cles(k)) m.set(k, t.replace(/(generateur\W+?)\d+/g, `$1${v}`));
  };
  const cle = (id: string) => (k: string) => k === id || k.endsWith(`/${id}`);
  const tout = (k: string) => !/partie|plans/.test(k);
  const clesPays = (n: Nav) => [...n.idb.keys(), ...n.local.keys()].filter((k) => /pays-\d|carte/.test(k));

  it('efface les anciens pays, le dit une fois, et laisse l’Atelier et les plans', async () => {
    const n = navigateur();
    const un = await ouvrirPage(n);
    await cree(un.c, 3, 'Brumeval');
    await cree(un.c, 4, 'Ormelande');
    await un.c.finir();
    await magasinPartie({ supports: un.supports }).sauverMaintenant(etatInitial());
    n.idb.set('plans', 'mes plans');
    versionner(n, tout, 1);
    const deux = await ouvrirPage(n);
    expect(deux.depart).toMatchObject({ pays: [], dernier: null, retires: { nombre: 2 } });
    expect([...deux.depart.retires!.noms].sort()).toEqual(['Brumeval', 'Ormelande']);
    expect(deux.depart.avis).toBeUndefined();
    expect(clesPays(n)).toEqual([]);
    expect((await magasinPartie({ supports: deux.supports }).charger()).valeur).toEqual(etatInitial());
    expect(n.idb.get('plans')).toBe('mes plans');
    const { id } = await cree(deux.c, 5);
    expect(id).toBe('pays-3');
    await deux.c.finir();
    const trois = await ouvrirPage(n);
    expect(trois.depart.retires).toBeUndefined();
    expect(trois.depart.pays).toHaveLength(1);
  });

  it('garde les pays d’aujourd’hui, même si la liste ne dit pas leur version', async () => {
    const n = navigateur();
    const un = await ouvrirPage(n);
    const a = await cree(un.c, 3, 'Ancien');
    const b = await cree(un.c, 4, 'Neuf');
    await un.c.finir();
    versionner(n, cle(a.id), 1);
    versionner(n, cle('liste-pays'), 1);
    const { c, depart } = await ouvrirPage(n);
    expect(depart.pays.map((f) => f.nom)).toEqual(['Neuf']);
    expect(depart.retires).toEqual({ nombre: 1, noms: ['Ancien'] });
    expect(bien((await c.reprendre())!).id).toBe(b.id);
  });

  it('retrouve et efface aussi un ancien pays absent de la liste, et l’ancien pays unique', async () => {
    const n = navigateur();
    const un = await ouvrirPage(n);
    await cree(un.c, 3, 'Perdu');
    await un.c.finir();
    await magasinCarte({ supports: un.supports }).sauverMaintenant(nouvellePartieCarte({ taille: 'petite', graine: 9 }));
    for (const m of [n.idb, n.local]) for (const k of [...m.keys()]) if (k.includes('liste')) m.delete(k);
    versionner(n, tout, 1);
    const { depart } = await ouvrirPage(n);
    expect(depart.retires).toEqual({ nombre: 2, noms: ['Perdu', nomDePays(9)] });
    expect(clesPays(n)).toEqual([]);
  });

  it('n’efface ni un pays plus récent, ni un pays abîmé, ni un pays mal lu', async () => {
    const n = navigateur();
    const un = await ouvrirPage(n);
    const ids = [await cree(un.c, 3), await cree(un.c, 4), await cree(un.c, 5)].map((r) => r.id);
    await un.c.finir();
    versionner(n, tout, 1);
    versionner(n, cle(ids[0]!), 99);
    n.idb.set(ids[1]!, 'charabia');
    // Le troisième : une ancienne copie de secours, et un stockage principal qui refuse de répondre.
    n.local.set(`royaume-medieval/${ids[2]!}`, n.idb.get(ids[2]!)!);
    const page = n.page();
    const [principal, ...autres] = page.supports;
    const lire = principal!.lire;
    const supports = [{ ...principal!, lire: (k: string) => (k === ids[2] ? Promise.reject(new Error('panne')) : lire(k)) }, ...autres];
    const depart = await creerCollectionPays({ supports, delaiMs: 0 }).charger();
    expect(depart.retires).toBeUndefined();
    expect(depart.pays).toHaveLength(3);
    for (const id of ids) expect(n.idb.has(id)).toBe(true);
  });

  it('refuse une partie collée d’une ancienne carte', () => {
    const texte = serialiser(nouvellePartieCarte({ taille: 'petite', graine: 3 })).replace(/"generateur":\d+/, '"generateur":1');
    expect(deserialiser(texte)).toMatchObject({ ok: false, raison: 'Cette partie utilise une carte que cette version du jeu ne sait plus dessiner.' });
  });
});

it('les pays d’avant les murs restent tous là, et s’ouvrent faits de murs', async () => {
  const n = navigateur();
  const un = await ouvrirPage(n);
  const { id, etat } = await cree(un.c, 3, 'Brumeval');
  const maison = ok(tracerPiece(etat, p(90, 90), p(95, 94))).etat;
  await un.c.sauverMaintenant(maison);
  await cree(un.c, 4, 'Ormelande');
  await un.c.finir();
  for (const m of [n.idb, n.local]) for (const [k, t] of m) if (/pays-\d/.test(k)) m.set(k, t.replace(/(version\W+?)3/, '$12'));
  const { c, depart } = await ouvrirPage(n);
  expect([depart.pays.map((f) => f.nom).sort(), depart.retires, depart.avis]).toEqual([['Brumeval', 'Ormelande'], undefined, undefined]);
  const r = bien(await c.ouvrir(id));
  expect(r.reparations ?? []).toEqual([]);
  expect(r.etat.maisons[0]).toMatchObject({ id: maison.maisons[0]!.id, murs: [{}, {}, {}, {}] });
});
