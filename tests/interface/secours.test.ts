import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as lectures from '../../src/jeu/interface/lectures';
import { creerSecours, sansLesGens, veiller, ENSUITE, PREMIER } from '../../src/jeu/interface/secours';
import { lireRoyaume } from '../../src/jeu/interface/royaume/donnees';
import { type Support, brancherCarte, deserialiser, nouvellePartieCarte, serialiser, supportMemoire } from '../../src/modele';
import { avancer, commencer } from '../../src/simulation';
import { telephone } from './outils';

let sain: EtatJeu;
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  const r = commencer(nouvellePartieCarte({ taille: 'petite', graine: 7 }));
  if (!r.ok) throw new Error(r.raison);
  sain = r.etat;
});
beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

/** Un état dont les règles ne peuvent plus rien lire. */
const casse = (e: EtatJeu): EtatJeu => ({ ...e, simulation: { ...e.simulation!, personnes: [{ ...e.simulation!.personnes[0]!, besoins: undefined as never, activite: undefined as never }], stocks: [undefined as never] } });
const disque = (): Support => ({ ...supportMemoire(), nom: 'indexedDB' });

describe('un pays reste toujours ouvrable', () => {
  it('une lecture qui échoue rend une rubrique vide, et se compte', () => {
    const e = casse(sain);
    expect(lectures.gens(e)).toEqual([]);
    expect(lectures.alertes(e)).toEqual([]);
    expect(lectures.inventaire(e)).toEqual({});
    const avant = lectures.lecturesRatees();
    const rate = lectures.sure('essai', (_x: number): string[] => { throw new Error('abîmé'); }, []);
    expect(rate(1)).toEqual([]);
    expect(lectures.lecturesRatees()).toBe(avant + 1);
    expect(lectures.ordonner(e, 'joueur', { genre: 'manger' }).ok).toBe(false);
    expect(() => lireRoyaume(e)).not.toThrow();
  });
  it('l’interface tient debout sur un état abîmé, en Regarder comme en Agir', () => {
    const t = telephone(casse(sain));
    t.s.partie.reglerVitesse(0);
    expect(() => {
      for (const o of ['regarder', 'agir', 'batir', 'jardin'] as const) {
        t.s.changerOutil(o);
        t.s.recolte.suivre(1);
        t.s.promeneur.suivre(1);
        t.toucher(20, 20);
        t.s.affichage();
      }
    }).not.toThrow();
  });
  it('sans les gens, le même pays repart avec ses constructions', () => {
    const r = commencer(sansLesGens(casse(sain)));
    expect(r.ok && r.etat.simulation!.personnes.length).toBe(1);
    if (r.ok) expect(() => avancer(r.etat, 24)).not.toThrow();
  });
  it('la copie de secours se garde, se relit, et ne remplace pas une bonne par une illisible', async () => {
    const s = creerSecours([disque(), supportMemoire()]);
    expect(await s.lire('p1')).toBeNull();
    expect(await s.garder('p1', sain)).toBe(true);
    const lu = (await s.lire('p1'))!;
    const attendu = deserialiser(serialiser(sain));
    expect(attendu.ok && lu.etat).toEqual(attendu.ok && attendu.etat);
    const cercle = { ...sain } as EtatJeu & { soi?: unknown };
    Object.defineProperty(cercle, 'maisons', { get() { throw new Error('abîmé'); }, enumerable: true });
    expect(await s.garder('p1', cercle)).toBe(false);
    expect(await s.lire('p1')).not.toBeNull();
    await s.oublier('p1');
    expect(await s.lire('p1')).toBeNull();
  });
  it('un stockage plein ou interdit ne casse rien', async () => {
    const plein: Support = { ...disque(), ecrire: () => Promise.reject(new Error('plein')), lire: () => Promise.reject(new Error('interdit')) };
    const s = creerSecours([plein]);
    expect(await s.garder('p1', sain)).toBe(false);
    expect(await s.lire('p1')).toBeNull();
  });
  it('on ne garde que ce qui tourne : ni sans image, ni après une faute', async () => {
    vi.useFakeTimers();
    const sante = { images: 0, fautes: 0 };
    const garder = vi.fn(async () => {});
    let etat = sain;
    const arreter = veiller(() => ({ ...sante }), () => etat, garder);
    vi.advanceTimersByTime(PREMIER + 1);
    expect(garder).not.toHaveBeenCalled();
    Object.assign(sante, { images: 300, fautes: 2 });
    vi.advanceTimersByTime(PREMIER);
    expect(garder).not.toHaveBeenCalled();
    // Maintenant il tourne pour de bon : une image toutes les vingt millisecondes.
    const dessin = setInterval(() => { sante.images++; }, 20);
    await vi.advanceTimersByTimeAsync(PREMIER + 1000);
    expect(garder).toHaveBeenCalledTimes(1);
    const tourner = (): Promise<unknown> => vi.advanceTimersByTimeAsync(ENSUITE + 1000);
    // Rien n'a bougé : rien à garder. Une heure de jeu, ou une construction, et la copie suit.
    await tourner();
    expect(garder).toHaveBeenCalledTimes(1);
    etat = { ...etat, horloge: { ...etat.horloge, heure: etat.horloge.heure + 1 } };
    await tourner();
    expect(garder).toHaveBeenCalledTimes(2);
    etat = { ...etat, meubles: [...etat.meubles] };
    await tourner();
    expect(garder).toHaveBeenCalledTimes(3);
    arreter();
    etat = { ...etat, meubles: [...etat.meubles] };
    await vi.advanceTimersByTimeAsync(PREMIER * 100);
    expect(garder).toHaveBeenCalledTimes(3);
    clearInterval(dessin);
  });
  it('abîmé juste avant le contrôle, avant l’image qui le montre : la bonne copie reste', async () => {
    vi.useFakeTimers();
    const sante = { images: 0, fautes: 0 };
    let etat = sain;
    const casse = { ...sain, exterieurs: null } as unknown as EtatJeu;
    const gardes: EtatJeu[] = [];
    // Chaque image dessine l'état du moment ; abîmé, elle compte une faute.
    const dessin = setInterval(() => { sante.images++; if (!etat.exterieurs) sante.fautes++; }, 20);
    /** Le contrôle lit l'état ; c'est à cet instant-là qu'il s'abîme. */
    let casserIci = false;
    const arreter = veiller(() => ({ ...sante }), () => { if (casserIci) [etat, casserIci] = [casse, false]; return etat; }, async (e) => { gardes.push(e); });
    await vi.advanceTimersByTimeAsync(PREMIER + 1000);
    expect(gardes).toEqual([sain]);
    casserIci = true;
    await vi.advanceTimersByTimeAsync(ENSUITE * 3);
    expect(etat).toBe(casse);
    expect(gardes).toEqual([sain]);
    // Remis d'aplomb, et bâti depuis : il se garde de nouveau.
    etat = { ...sain, meubles: [...sain.meubles] };
    await vi.advanceTimersByTimeAsync(PREMIER * 3);
    expect(gardes).toEqual([sain, etat]);
    clearInterval(dessin);
    arreter();
  });
  it('une copie est datée de l’instant où l’état est pris, même si elle s’écrit plus tard', async () => {
    vi.useFakeTimers();
    let ecrire = (): void => {};
    vi.stubGlobal('requestIdleCallback', (f: () => void) => { ecrire = f; });
    const sante = { images: 0, fautes: 0 };
    const s = creerSecours([{ ...supportMemoire(), nom: 'indexedDB' } as Support]);
    const arreter = veiller(() => ({ ...sante }), () => sain, async (e, date) => { await s.garder('p1', e, date); });
    sante.images = 300;
    vi.advanceTimersByTime(PREMIER);
    const prise = Date.now();
    // Deux images de plus sans faute : il a fait ses preuves, et attend que la page ait un moment.
    sante.images = 302;
    vi.advanceTimersByTime(900);
    vi.useRealTimers();
    ecrire();
    await vi.waitFor(async () => expect((await s.lire('p1'))?.date).toBe(prise));
    arreter();
    vi.unstubAllGlobals();
  });
});

it('la copie de secours ne garde ni la pause de Construire, ni un tracé pas encore bâti', () => {
  const t = telephone();
  t.s.partie.reglerVitesse(1);
  t.s.changerOutil('batir');
  expect(t.s.partie.etat.horloge.vitesse).toBe(0);
  t.murs([[4, 4], [8, 4]]);
  expect(t.s.partie.enTrace).toBe(true);
  expect(t.s.partie.aRanger.horloge.vitesse).toBe(1);
  expect(t.s.partie.aRanger.enceintes ?? []).toHaveLength(0);
});
