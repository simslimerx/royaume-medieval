import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VERSION_ETAT } from '../../src/jeu/contrat';
import {
  PLANS, type Support, deserialiser, deserialiserPlans, enregistrerPlan, etatDeDemonstration, etatInitial, magasinPartie, magasinPlans, poseMonde, poserPlan, serialiser, serialiserPlans,
  supportIndexedDB, supportLocal, supportMemoire, supprimerPlan,
} from '../../src/modele';
import { placerOuvertures } from '../../src/modele/plan';
import { creerMaison } from '../../src/rendu/maison';
import { creerMeuble } from '../../src/rendu/meubles';
import { ok, p, refus, verifierInvariants, avecPieces, maison } from './outils';

const lire = (brut: unknown, ...suite: [Parameters<typeof deserialiser>[1]?, number?]) => deserialiser(typeof brut === 'string' ? brut : JSON.stringify(brut), ...suite);
const bon = (brut: unknown) => {
  const r = lire(brut);
  if (!r.ok) throw new Error(r.raison);
  return r;
};
const demo = () => JSON.parse(serialiser(etatDeDemonstration()));
/** La même partie, comme on l'écrivait avant les murs : des pièces, et rien d'autre. */
const vieilleDemo = () => ({
  ...demo(), version: 2,
  maisons: etatDeDemonstration().maisons.map(({ coins: _coins, murs: _murs, salles: _salles, ...m }) => ({ ...m, pieces: [...m.pieces], ouvertures: m.ouvertures.map(({ murId: _mur, surMur: _sur, ...o }) => o) }) as never),
}) as ReturnType<typeof demo>;

describe('sauvegarde', () => {
  it('aller-retour exact', () => {
    const e = etatDeDemonstration();
    const r = bon(serialiser(e));
    expect(r.etat).toEqual(e);
    expect(r.reparations).toEqual([]);
    expect(bon(serialiser(etatInitial(3))).etat).toEqual(etatInitial(3));
  });
  it('refuse proprement ce qui n’est pas une sauvegarde', () => {
    for (const s of ['', '{', 'null', '[]', '3', '{}', '{"version":1}', '{"version":"1"}', '{"version":1,"terrain":{},"maisons":3}']) {
      const r = lire(s);
      expect(r.ok, s).toBe(false);
      if (!r.ok) expect(r.raison).toMatch(/\.$/);
    }
    expect(lire({ ...demo(), version: 99 })).toMatchObject({ ok: false, raison: expect.stringContaining('plus récente') });
    expect(lire({ ...demo(), version: 0 })).toMatchObject({ ok: false, raison: expect.stringContaining('ancienne') });
  });
  it('répare : pièce impossible, meubles inconnus, doublons, maison perdue, heure folle', () => {
    // Une partie d'avant les murs : la démonstration, écrite en pièces.
    const b = vieilleDemo();
    b.maisons.push({ id: 'maison-1', pieces: [{ id: 'z', contour: [p(0, 0), p(1, 0), p('a' as never, 3)] }] });
    b.maisons[0].pieces.push({ ...b.maisons[0].pieces[0] });
    b.maisons[0].toit = 'or';
    b.maisons[0].ouvertures.push({ id: 'o', type: 'porte', pieceId: 'absente', cote: 0 });
    b.meubles.push({ id: 'q', type: 'meuble_inconnu', x: 1, y: 1 }, { ...b.meubles[0], maisonId: 'nulle-part', x: 50 }, null, 4);
    b.exterieurs.push({ id: 'e', type: 'haie', x: 1, y: 1 });
    b.traces.push({ id: 't', type: 'haie', trace: [p(0, 0), p(30, 0)] });
    b.horloge = { heure: 99, vitesse: 12 };
    delete b.compteur;
    const r = bon(b);
    verifierInvariants(r.etat);
    expect(r.reparations.length).toBeGreaterThan(4);
    expect(r.etat.maisons).toHaveLength(1);
    expect(maison(r.etat).toit).toBe('chaume');
    expect(r.etat.meubles).toHaveLength(etatDeDemonstration().meubles.length + 1);
    expect(r.etat.horloge).toEqual({ heure: 3, vitesse: 1 });
    expect(bon(serialiser(r.etat)).reparations).toEqual([]);
  });
  it('ne lève jamais d’erreur, même sur des données mutilées', { timeout: 60000 }, () => {
    const texte = serialiser(etatDeDemonstration());
    for (let i = 0; i < texte.length; i += 37) expect(() => deserialiser(texte.slice(0, i) + texte.slice(i + 11))).not.toThrow();
    const muter = (o: Record<string, unknown>, valeur: unknown): void => {
      for (const k of Object.keys(o)) {
        const avant = o[k];
        o[k] = valeur;
        const r = lire(racine);
        if (r.ok) verifierInvariants(r.etat, k);
        o[k] = avant;
        if (avant && typeof avant === 'object') muter(avant as Record<string, unknown>, valeur);
      }
    };
    let racine = demo();
    for (const v of [null, -7, 'x', []]) muter(racine, v);
    racine = vieilleDemo();
    for (const v of [null, -7, 'x', []]) muter(racine, v);
  });
  it('applique les migrations dans l’ordre', () => {
    const migrations = {
      [VERSION_ETAT]: (b: Record<string, unknown>) => ({ ...b, batiments: b['maisons'], maisons: undefined }),
      [VERSION_ETAT + 1]: (b: Record<string, unknown>) => ({ ...b, maisons: b['batiments'] }),
    };
    const r = lire(demo(), migrations, VERSION_ETAT + 2);
    expect(r).toMatchObject({ ok: true, etat: { version: VERSION_ETAT + 2, maisons: etatDeDemonstration().maisons } });
    expect(lire(demo(), { [VERSION_ETAT]: () => { throw new Error('oups'); } }, VERSION_ETAT + 1)).toMatchObject({ ok: false });
    expect(lire(demo(), {}, VERSION_ETAT + 1)).toMatchObject({ ok: false });
  });
});

/** IndexedDB réduite à ce que le module utilise. */
function fausseIndexedDB(): IDBFactory {
  const donnees = new Map<string, unknown>();
  const requete = (result?: unknown): Record<string, unknown> => ({ result });
  return {
    open: () => {
      const db = {
        createObjectStore: () => undefined, close: () => undefined,
        transaction: () => {
          const tx: Record<string, unknown> = {
            objectStore: () => ({
              get: (k: string) => requete(donnees.get(k)),
              put: (v: unknown, k: string) => requete(donnees.set(k, v)),
              delete: (k: string) => requete(donnees.delete(k)),
            }),
          };
          queueMicrotask(() => (tx['oncomplete'] as () => void)());
          return tx;
        },
      };
      const r = requete(db);
      queueMicrotask(() => { (r['onupgradeneeded'] as () => void)(); (r['onsuccess'] as () => void)(); });
      return r;
    },
  } as unknown as IDBFactory;
}
const fauxLocal = (): Storage => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) } as unknown as Storage;
};
const enPanne: Support = { nom: 'indexedDB', lire: () => Promise.reject(new Error('non')), ecrire: () => Promise.reject(new Error('non')), supprimer: () => Promise.reject(new Error('non')) };

describe('stockage', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const e = etatDeDemonstration();

  it.each([['IndexedDB', () => supportIndexedDB(fausseIndexedDB())], ['localStorage', () => supportLocal(fauxLocal())], ['mémoire', supportMemoire]])('écrit, relit et efface dans %s', async (_n, faire) => {
    const s = faire();
    const m = magasinPartie({ supports: [s] });
    expect(await m.charger()).toEqual({ valeur: null });
    const fini = m.sauver(e);
    await vi.runAllTimersAsync();
    expect(await fini).toBe(true);
    expect(m.support()).toBe(s.nom);
    expect((await magasinPartie({ supports: [s] }).charger()).valeur).toEqual(e);
    await m.effacer();
    expect((await m.charger()).valeur).toBeNull();
  });
  it('au plus une écriture toutes les 300 ms, et toujours la dernière valeur', async () => {
    const s = supportMemoire();
    const ecrire = vi.spyOn(s, 'ecrire');
    const m = magasinPartie({ supports: [s] });
    for (let i = 0; i < 60; i++) {
      void m.sauver({ ...e, horloge: { heure: i / 10, vitesse: 1 } });
      await vi.advanceTimersByTimeAsync(100);
    }
    await vi.advanceTimersByTimeAsync(2000);
    expect(ecrire.mock.calls.length).toBeLessThanOrEqual(22);
    expect((await m.charger()).valeur!.horloge.heure).toBeCloseTo(5.9);
    void m.sauver(e);
    await m.finir();
    expect((await m.charger()).valeur).toEqual(e);
  });
  it('se replie sur le support suivant, et relit la copie la plus récente', async () => {
    const [vieux, secours] = [supportMemoire(), supportMemoire()];
    const a = magasinPartie({ supports: [vieux] });
    void a.sauver(etatInitial());
    await a.finir();
    await vi.advanceTimersByTimeAsync(5000);
    const b = magasinPartie({ supports: [enPanne, secours] });
    void b.sauver(e);
    expect(await b.finir()).toBe(true);
    expect((await magasinPartie({ supports: [vieux, secours] }).charger()).valeur).toEqual(e);
    expect(await magasinPartie({ supports: [enPanne] }).charger()).toMatchObject({ valeur: null, erreur: expect.any(String) });
  });
  it('dit pourquoi une sauvegarde est illisible, sans lever d’erreur', async () => {
    const s = supportMemoire();
    await s.ecrire('partie', 'n’importe quoi');
    expect(await magasinPartie({ supports: [s] }).charger()).toMatchObject({ valeur: null, erreur: expect.any(String) });
  });
  it('un support muet ne bloque pas le jeu', async () => {
    const jamais = (): Promise<never> => new Promise(() => undefined);
    const m = magasinPartie({ supports: [{ nom: 'indexedDB', lire: jamais, ecrire: jamais, supprimer: jamais }, supportMemoire()] });
    const r = m.charger();
    await vi.advanceTimersByTimeAsync(5000);
    expect((await r).valeur).toBeNull();
  });
});

describe('plans', () => {
  it.each(PLANS.map((x) => [x.nom, x] as const))('%s : se pose complet, à n’importe quel angle', (_n, plan) => {
    for (const angle of [0, 0.6, -2]) {
      const e = ok(poserPlan(etatInitial(), plan, p(10, 10), angle)).etat;
      expect(e.maisons).toHaveLength(1);
      const m = maison(e);
      expect(m.pieces).toHaveLength(plan.maison.pieces.length);
      expect(placerOuvertures(m)).toHaveLength(plan.maison.ouvertures.length);
      expect(e.meubles).toHaveLength(plan.meubles.length);
      // Aucun meuble du plan n'a eu besoin d'être repoussé.
      e.meubles.forEach((q, i) => expect([q.x, q.y, q.maisonId]).toEqual([expect.closeTo(plan.meubles[i]!.x), expect.closeTo(plan.meubles[i]!.y), m.id]));
      for (const q of e.meubles) expect(creerMeuble(q.type, q.x, q.y, q.angle, q).length).toBeGreaterThan(0);
      expect(creerMaison(m).length).toBe(3);
      verifierInvariants(e);
    }
  });
  it('un plan qui dépasse rentre dans le terrain ; un plan sur une maison est refusé', () => {
    const e = ok(poserPlan(etatInitial(), PLANS[0]!, p(0, 25))).etat;
    verifierInvariants(e);
    refus(poserPlan(e, PLANS[1]!, p(2, 18)));
  });
  it('plan personnel : enregistrer, relire, poser, supprimer', () => {
    const e = etatDeDemonstration();
    refusPlan(enregistrerPlan([], e, 'x', 'Chez moi'));
    refusPlan(enregistrerPlan([], e, maison(e).id, '  '));
    const r = enregistrerPlan([], e, maison(e).id, ' Chez moi ');
    if (!r.ok) throw new Error(r.raison);
    expect(r.plans[0]).toMatchObject({ id: 'perso-1', nom: 'Chez moi', niveau: 2 });
    const lu = deserialiserPlans(serialiserPlans(r.plans));
    if (!lu.ok) throw new Error(lu.raison);
    expect(lu.valeur).toEqual(r.plans);
    const pose = ok(poserPlan(etatInitial(), lu.valeur[0]!, p(10, 10))).etat;
    expect(pose.meubles).toHaveLength(e.meubles.length);
    expect(poseMonde(pose, pose.meubles[0]!)).toBeDefined();
    expect(supprimerPlan(r.plans, 'perso-1')).toEqual([]);
  });
  it('un plan abîmé est écarté sans perdre les autres', () => {
    const r = deserialiserPlans(JSON.stringify({ version: 1, plans: [PLANS[0], { id: 'x' }, null, { ...PLANS[1], maison: { pieces: [], ouvertures: [], toit: 'chaume' } }] }));
    expect(r).toMatchObject({ ok: true, valeur: [{ id: PLANS[0]!.id }], reparations: [expect.any(String)] });
    expect(deserialiserPlans('{').ok).toBe(false);
  });
  it('les plans personnels se rangent à part de la partie', async () => {
    const s = supportMemoire();
    const [partie, plans] = [magasinPartie({ supports: [s] }), magasinPlans({ supports: [s] })];
    void plans.sauver(PLANS);
    await plans.finir();
    await partie.effacer();
    expect((await plans.charger()).valeur).toHaveLength(PLANS.length);
    expect(avecPieces([1, 1, 4, 4]).maisons).toHaveLength(1);
  });
});
const refusPlan = (r: { ok: boolean }): void => expect(r.ok).toBe(false);
