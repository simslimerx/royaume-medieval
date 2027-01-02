import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type Gardien, creerMains } from '../../src/jeu/interface/mains';
import { chacunSonTour, disparus, fusionnerListe, partager } from '../../src/jeu/interface/partage';
import { Partie, lireCopie, nomDeCopie } from '../../src/jeu/interface/magasin';
import { type Support, creerMagasin, etatInitial, supportLocal } from '../../src/modele';

/** Un navigateur, et ses fenêtres : stockages communs, canal entre elles. `figee` : elle n'entend plus rien. */
function navigateur() {
  const idb = new Map<string, string>();
  const local = new Map<string, string>();
  const storage = {
    getItem: (k: string) => local.get(k) ?? null, setItem: (k: string, v: string) => void local.set(k, v), removeItem: (k: string) => void local.delete(k),
    key: (i: number) => [...local.keys()][i] ?? null, get length() { return local.size; },
  } as unknown as Storage;
  const canaux: { onmessage: ((e: MessageEvent) => void) | null; figee: boolean }[] = [];
  const fenetre = (moi: string) => {
    const canal = {
      onmessage: null as ((e: MessageEvent) => void) | null, figee: false,
      postMessage: (data: unknown) => { for (const c of canaux) if (c !== canal && !c.figee) setTimeout(() => c.onmessage?.({ data } as MessageEvent), 1); },
    };
    canaux.push(canal);
    const plansChanges = vi.fn();
    const mains = creerMains({ local: storage, canal: canal as unknown as BroadcastChannel, moi, plansChanges });
    const principal: Support = { nom: 'indexedDB', lire: async (k) => idb.get(k) ?? null, ecrire: async (k, t) => void idb.set(k, t), supprimer: async (k) => void idb.delete(k), cles: async (d) => [...idb.keys()].filter((k) => k.startsWith(d)) };
    const supports = partager([principal, supportLocal(storage)], mains, () => null);
    const magasin = creerMagasin<string>('pays-1', (v) => v, (valeur) => ({ ok: true, valeur }), { supports, delaiMs: 300 });
    return { mains, canal, magasin, plansChanges };
  };
  return { idb, local, storage, fenetre };
}
const gardien = (g: Partial<Gardien> = {}): Gardien => ({ ceder: async () => true, perdue: () => {}, revenue: () => {}, ...g });

describe('une seule fenêtre a la main', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('la première enregistre et rend avant que la seconde ne lise', async () => {
    const n = navigateur();
    const [a, b] = [n.fenetre('a'), n.fenetre('b')];
    expect(await a.mains.prendre('pays-1')).toBe(true);
    void a.magasin.sauver('maison');
    a.mains.confier('pays-1', gardien({
      async ceder() {
        await a.magasin.finir();
        a.mains.rendre('pays-1');
        return true;
      },
    }));
    const prise = b.mains.prendre('pays-1');
    await vi.advanceTimersByTimeAsync(200);
    expect(await prise).toBe(true);
    expect((await b.magasin.charger()).valeur).toBe('maison');
    expect(a.mains.peutEcrire('pays-1')).toBe(false);
  });

  it('une fenêtre figée perd la main, et n’écrase rien à son réveil', async () => {
    const n = navigateur();
    const [a, b] = [n.fenetre('a'), n.fenetre('b')];
    const perdue = vi.fn();
    await a.mains.prendre('pays-1');
    a.mains.confier('pays-1', gardien({ perdue }));
    await a.magasin.sauverMaintenant('ancien');
    a.canal.figee = true;
    const prise = b.mains.prendre('pays-1');
    await vi.advanceTimersByTimeAsync(3000);
    expect(await prise).toBe(true);
    await b.magasin.sauverMaintenant('neuf');
    // La seconde ferme : même sans jeton, la première reste ancienne.
    b.mains.rendre('pays-1');
    await a.magasin.sauverMaintenant('ancien, au réveil');
    await vi.advanceTimersByTimeAsync(10);
    expect(perdue).toHaveBeenCalledTimes(1);
    expect((await n.fenetre('c').magasin.charger()).valeur).toBe('neuf');
    // Reprise : elle écrit de nouveau.
    expect(await a.mains.prendre('pays-1')).toBe(true);
    expect(a.mains.peutEcrire('pays-1')).toBe(true);
  });

  it('une partie qui ne tient que dans sa page ne se laisse pas prendre', async () => {
    const n = navigateur();
    const [a, b] = [n.fenetre('a'), n.fenetre('b')];
    await a.mains.prendre('partie');
    a.mains.confier('partie', gardien({ ceder: async () => false }));
    const prise = b.mains.prendre('partie');
    await vi.advanceTimersByTimeAsync(500);
    expect(await prise).toBe(false);
    expect(a.mains.peutEcrire('partie')).toBe(true);
  });

  it('page partie puis revenue : sa partie est à relire', async () => {
    const { mains } = navigateur().fenetre('a');
    const revenue = vi.fn();
    await mains.prendre('pays-1');
    mains.confier('pays-1', gardien({ revenue }));
    mains.partir();
    // Une écriture lancée en partant aboutit.
    expect(mains.peutEcrire('pays-1')).toBe(true);
    mains.revenir();
    expect(revenue).toHaveBeenCalledTimes(1);
  });

  it('sans stockage ni canal, on joue comme avant ; les plans se signalent', async () => {
    const seule = creerMains({ local: null, canal: null });
    expect(await seule.prendre('partie')).toBe(true);
    expect(seule.peutEcrire('partie')).toBe(true);
    const n = navigateur();
    const [a, b] = [n.fenetre('a'), n.fenetre('b')];
    a.mains.direPlans();
    await vi.advanceTimersByTimeAsync(5);
    expect([a.plansChanges.mock.calls.length, b.plansChanges.mock.calls.length]).toEqual([0, 1]);
  });
});

describe('la liste des pays, commune aux fenêtres', () => {
  const texte = (date: number, pays: { id: string; nom: string }[], suite = 3, dernier: string | null = null) => JSON.stringify({ date, contenu: JSON.stringify({ pays, dernier, suite }) });
  const lu = (t: string) => JSON.parse((JSON.parse(t) as { contenu: string }).contenu) as unknown;

  it('seule la fiche du pays ouvert change ; ni pays neuf ni nouveau nom ne se perd', () => {
    const r = fusionnerListe(texte(9, [{ id: 'pays-1', nom: 'Un' }, { id: 'pays-2', nom: 'Neuf nom' }, { id: 'pays-3', nom: 'Trois' }], 4), texte(5, [{ id: 'pays-1', nom: 'Un, joué' }, { id: 'pays-2', nom: 'Deux' }], 3, 'pays-1'), 'pays-1');
    expect(lu(r)).toEqual({ pays: [{ id: 'pays-1', nom: 'Un, joué' }, { id: 'pays-2', nom: 'Neuf nom' }, { id: 'pays-3', nom: 'Trois' }], dernier: 'pays-1', suite: 4 });
    expect((JSON.parse(r) as { date: number }).date).toBe(10);
    expect(fusionnerListe('abîmé', texte(5, []), 'pays-1')).toBe(texte(5, []));
  });

  it('l’écriture principale suit la copie complétée', async () => {
    const { idb, storage } = navigateur();
    const principal: Support = { nom: 'indexedDB', lire: async () => null, ecrire: async (k, t) => void idb.set(k, t), supprimer: async () => {} };
    const s = partager([principal, supportLocal(storage)], { peutEcrire: () => true }, () => 'pays-1', (k) => storage.getItem(`royaume-medieval/${k}`));
    storage.setItem('royaume-medieval/liste-pays', texte(9, [{ id: 'pays-1', nom: 'Un' }, { id: 'pays-2', nom: 'Deux' }]));
    const mienne = texte(10, [{ id: 'pays-1', nom: 'Un' }]);
    s[1]!.ecrireAussitot!('liste-pays', mienne);
    await s[0]!.ecrire('liste-pays', mienne);
    expect((lu(idb.get('liste-pays')!) as { pays: unknown[] }).pays).toHaveLength(2);
  });

  it('un pays supprimé ailleurs se repère ; un stockage muet ne fait rien supprimer', async () => {
    const s = (cles: Support['cles']): Support => ({ nom: 'indexedDB', lire: async () => null, ecrire: async () => {}, supprimer: async () => {}, cles });
    expect(await disparus([s(async () => ['pays-1'])], ['pays-1', 'pays-2'])).toEqual(['pays-2']);
    expect(await disparus([s(async () => { throw new Error('panne'); })], ['pays-1'])).toEqual([]);
  });

  it('chacun son tour : une erreur du travail remonte, et il ne se fait qu’une fois', async () => {
    const faire = vi.fn(async () => { throw new Error('raté'); });
    await expect(chacunSonTour(faire)).rejects.toThrow('raté');
    expect(faire).toHaveBeenCalledTimes(1);
  });
});

describe('le nom voyage avec la partie copiée', () => {
  it('gardé tel quel, ou suivi de « (copie) » s’il est déjà pris', () => {
    const p = new Partie(etatInitial(1));
    expect(lireCopie(p.instantane())).not.toHaveProperty('nom');
    p.nom = 'Un';
    expect(lireCopie(p.instantane())?.nom).toBe('Un');
    expect(nomDeCopie('Un', ['Deux'])).toBe('Un');
    expect(nomDeCopie('Un', ['Un'])).toBe('Un (copie)');
    expect(nomDeCopie('x'.repeat(40), ['x'.repeat(40)])).toHaveLength(40);
  });
});
