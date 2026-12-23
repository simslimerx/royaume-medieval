import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DUREE_JOUR_S, type EtatJeu, type Horloge } from '../../src/jeu/contrat';
import {
  type Support, aimanterAngle, aimanterExterieur, aimanterRotation, avancer, changerTexte, contoursMonde, creerPiece, deplacerArete, deplacerExterieur, deplacerMaison, deplacerSommet, deserialiser,
  etatInitial, facteurVitesse, insererSommet, magasinPartie, poserExterieur, poserMeuble, reglerHeure, reglerVitesse, serialiser, supportLocal, supportMemoire, tournerMaison,
} from '../../src/modele';
import { avecPieces, geler, maison, ok, p, refus } from './outils';

/** Un cas par point de la vérification du prototype. */

const local = (quota = Infinity) => {
  const m = new Map<string, string>();
  const s = {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => { if (v.length > quota) throw new Error('QuotaExceededError'); m.set(k, v); },
    removeItem: (k: string) => void m.delete(k),
  } as unknown as Storage;
  return { m, support: () => supportLocal(s) };
};
/** Stockage principal lent, dont les écritures en cours meurent avec la page. */
const lent = () => {
  const m = new Map<string, string>();
  const page = (): { support: Support; quitter(): void } => {
    let vivante = true;
    const attendre = (f: () => void) => new Promise<void>((oui) => setTimeout(() => { if (vivante) { f(); oui(); } }, 50));
    return {
      support: { nom: 'indexedDB', lire: async (k) => m.get(k) ?? null, ecrire: (k, t) => attendre(() => m.set(k, t)), supprimer: (k) => attendre(() => m.delete(k)) },
      quitter: () => { vivante = false; },
    };
  };
  return { m, page };
};
const CLE = 'royaume-medieval/partie';
const a = etatInitial(1);
const heure = (h: number): EtatJeu => ok(reglerHeure(a, h)).etat;

describe('G2 : aucune action validée n’est perdue', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const relire = async (idb: ReturnType<typeof lent>, loc: ReturnType<typeof local>) => {
    const r = magasinPartie({ supports: [idb.page().support, loc.support(), supportMemoire()] }).charger();
    await vi.advanceTimersByTimeAsync(5000);
    return r;
  };

  it('pancarte écrite puis page rechargée aussitôt : le texte est là', async () => {
    const [idb, loc] = [lent(), local()];
    const page = idb.page();
    const partie = magasinPartie({ supports: [page.support, loc.support()] });
    const pose = ok(poserExterieur(a, { type: 'panneau', point: p(5, 5) }));
    void partie.sauver(pose.etat);
    await vi.advanceTimersByTimeAsync(400);
    const ecrit = ok(changerTexte(pose.etat, pose.cible!, 'Au puits')).etat;
    void partie.sauver(ecrit); // aucun appel de départ de page : la page disparaît d'un coup
    page.quitter();
    expect(await relire(idb, loc)).toEqual({ valeur: ecrit });
    expect(idb.m.get('partie')).toContain('panneau');
    expect(idb.m.get('partie')).not.toContain('Au puits');
  });
  it('même au milieu d’une écriture principale, et même pour une grosse partie si la page prévient', async () => {
    const [idb, loc] = [lent(), local()];
    const page = idb.page();
    const partie = magasinPartie({ supports: [page.support, loc.support()], secoursMax: 10 });
    void partie.sauver(heure(3));
    await vi.advanceTimersByTimeAsync(10); // l'écriture principale est partie, pas arrivée
    expect(loc.m.size).toBe(0); // trop gros pour une copie à chaque action
    void partie.sauverMaintenant();
    page.quitter();
    expect((await relire(idb, loc)).valeur).toEqual(heure(3));
  });
  it('sauverMaintenant accepte la dernière valeur ; finir fait la même chose', async () => {
    for (const dernier of ['sauverMaintenant', 'finir'] as const) {
      const [idb, loc] = [lent(), local()];
      const page = idb.page();
      const partie = magasinPartie({ supports: [page.support, loc.support()], secoursMax: 10 });
      if (dernier === 'finir') void partie.sauver(heure(4));
      void (dernier === 'finir' ? partie.finir() : partie.sauverMaintenant(heure(4)));
      page.quitter();
      expect((await relire(idb, loc)).valeur).toEqual(heure(4));
    }
  });
  it('le stockage principal suit en moins d’une demi-seconde', async () => {
    const idb = lent();
    const partie = magasinPartie({ supports: [idb.page().support] });
    void partie.sauver(heure(1));
    await vi.advanceTimersByTimeAsync(20);
    void partie.sauver(heure(2));
    await vi.advanceTimersByTimeAsync(400);
    expect(idb.m.get('partie')).toContain('heure\\":2');
  });
  it('quota plein : l’action est quand même sauvée par le stockage principal', async () => {
    const [idb, loc] = [lent(), local(10)];
    const partie = magasinPartie({ supports: [idb.page().support, loc.support(), supportMemoire()] });
    const fini = partie.sauver(heure(5));
    void partie.sauverMaintenant();
    await vi.advanceTimersByTimeAsync(500);
    expect(await fini).toBe(true);
    expect(partie.support()).toBe('indexedDB');
    expect((await relire(idb, loc)).valeur).toEqual(heure(5));
  });
  it('tout refuse : repli en mémoire, signalé', async () => {
    const panne = (): Promise<never> => Promise.reject(new Error('refusé'));
    const partie = magasinPartie({ supports: [{ nom: 'indexedDB', lire: panne, ecrire: panne, supprimer: panne }, local(10).support(), supportMemoire()] });
    const fini = partie.sauver(heure(5));
    await vi.advanceTimersByTimeAsync(500);
    expect(await fini).toBe(true);
    expect(partie.support()).toBe('memoire');
  });
  it('la copie la plus récente gagne, dans les deux sens', async () => {
    const texte = (date: number, h: number): string => JSON.stringify({ date, contenu: serialiser(heure(h)) });
    for (const [di, dl, attendu] of [[100, 200, 8], [200, 100, 7]] as const) {
      const [idb, loc] = [lent(), local()];
      idb.m.set('partie', texte(di, 7));
      loc.m.set(CLE, texte(dl, 8));
      expect((await relire(idb, loc)).valeur!.horloge.heure).toBe(attendu);
    }
  });
  it('une horloge du téléphone qui recule ne fait pas gagner l’ancienne copie', async () => {
    const [idb, loc] = [lent(), local()];
    idb.m.set('partie', JSON.stringify({ date: Date.now() + 1e9, contenu: serialiser(heure(1)) }));
    const page = idb.page();
    const partie = magasinPartie({ supports: [page.support, loc.support()] });
    await partie.charger();
    void partie.sauver(heure(2));
    page.quitter();
    expect((await relire(idb, loc)).valeur).toEqual(heure(2));
  });
  it('une copie de secours corrompue est ignorée ; seule, elle est signalée', async () => {
    for (const abime of ['{"date":', 'null', '{"date":5}']) {
      const [idb, loc] = [lent(), local()];
      loc.m.set(CLE, abime);
      expect(await relire(idb, loc)).toMatchObject({ valeur: null, erreur: expect.any(String) });
      idb.m.set('partie', JSON.stringify({ date: 100, contenu: serialiser(a) }));
      expect(await relire(idb, loc)).toEqual({ valeur: a });
    }
  });
  it('une partie effacée ne revient pas, même si la page s’en va aussitôt', async () => {
    const [idb, loc] = [lent(), local()];
    idb.m.set('partie', JSON.stringify({ date: 100, contenu: serialiser(a) }));
    const page = idb.page();
    void magasinPartie({ supports: [page.support, loc.support()] }).effacer();
    page.quitter();
    expect(await relire(idb, loc)).toEqual({ valeur: null });
    const autre = magasinPartie({ supports: [idb.page().support, loc.support()] });
    const fini = autre.effacer();
    void autre.sauver(heure(6));
    await vi.advanceTimersByTimeAsync(500);
    await fini;
    expect((await relire(idb, loc)).valeur).toEqual(heure(6));
  });
});

describe('M2 : vitesses', () => {
  it.each([0, 1, 2, 3] as Horloge['vitesse'][])('la vitesse %i va exactement à son numéro', (v) => {
    expect(facteurVitesse(v)).toBe(v);
    const e = ok(reglerVitesse(heure(0), v)).etat;
    expect(avancer(e, DUREE_JOUR_S / 24).horloge.heure).toBeCloseTo(v);
  });
});

describe('M4 : phrases', () => {
  const PIECE = ['maison-1', 'piece-2'] as const;
  const e = avecPieces([2, 2, 7, 6]);
  const LARGE = 'Une pièce doit faire au moins 1 m de large.';
  const CREUX = 'Ce coin rentrerait dans la pièce : une pièce n’a pas de creux. Pour une maison en L, accole deux pièces.';
  it('une pièce écrasée est trop petite, jamais creuse', () => {
    for (const d of [-4.2, -4.5, -5, -9]) expect(ok(deplacerArete(e, ...PIECE, 1, d)).avis, `${d}`).toBe(LARGE);
    expect(refus(creerPiece(e, p(10, 10), p(10.4, 14))).raison).toBe(LARGE);
    expect(refus(creerPiece(e, p(10, 10), p(11.2, 11.3))).raison).toBe('Une pièce doit faire au moins 2 m².');
  });
  it('un coin rentrant dit quoi faire', () => {
    for (const q of [p(3, 3), p(4, 4), p(1, 1)]) expect(ok(deplacerSommet(e, ...PIECE, 2, q)).avis).toBe(CREUX);
    const milieu = ok(insererSommet(e, ...PIECE, 1)).etat;
    expect(ok(deplacerSommet(milieu, ...PIECE, 2, p(6, 4))).avis).toBe(CREUX);
  });
  it('une maison qui en pousse une autre : une seule phrase, le reste à part', () => {
    const r = ok(deplacerMaison(avecPieces([2, 2, 6, 6], [9, 2, 13, 6]), 'maison-1', p(5, 0)));
    expect(r.etat.maisons).toHaveLength(1);
    expect(r.avis).toBe('Les deux maisons n’en font plus qu’une, sous le même toit.');
    expect(r.autresAvis).toEqual(['Cette pièce chevaucherait la pièce voisine.']);
  });
});

describe('objets fixés au mur', () => {
  const e = geler(avecPieces([4, 4, 9, 8], [9, 4, 12, 8]));
  const o = { aimant: true, distance: 0.6 };
  it('se collent à la façade, tournés vers dehors', () => {
    for (const type of ['enseigne', 'lanterne_murale']) {
      for (const [q, attendu, angle] of [[p(6, 3.5), p(6, 3.865), Math.PI], [p(6, 8.4), p(6, 8.135), 0], [p(6, 7.7), p(6, 8.135), 0], [p(3.6, 6), p(3.865, 6), Math.PI / 2]] as const) {
        const r = aimanterExterieur(e, { type }, q, 1, o);
        expect(r.point).toEqual({ x: expect.closeTo(attendu.x), y: expect.closeTo(attendu.y) });
        // L'axe y de l'objet s'éloigne du mur.
        expect([-Math.sin(r.angle), Math.cos(r.angle)]).toEqual([expect.closeTo(-Math.sin(angle)), expect.closeTo(Math.cos(angle))]);
        const pose = ok(poserExterieur(e, { type, point: r.point, angle: r.angle })).etat;
        expect(pose.exterieurs[0]).toMatchObject(r.point);
        expect(ok(deplacerExterieur(pose, pose.exterieurs[0]!.id, r.point)).etat).toBe(pose);
        expect(deserialiser(serialiser(pose))).toEqual({ ok: true, etat: pose, reparations: [] });
      }
    }
  });
  it('ignorent les cloisons, les murs trop loin, l’aimant coupé et les autres objets', () => {
    for (const [type, q, op] of [['enseigne', p(9, 6), o], ['enseigne', p(6, 2), o], ['enseigne', p(6, 3.5), { ...o, aimant: false }], ['chene', p(6, 3.5), o], ['inconnu', p(6, 3.5), o]] as const) {
      expect(aimanterExterieur(e, { type }, q, 1, op)).toEqual({ point: q, angle: 1, aimants: [] });
    }
  });
  it('suivent le biais de la maison et ne bloquent pas son mur', () => {
    const f = ok(tournerMaison(avecPieces([6, 6, 11, 10]), 'maison-1', 0.4)).etat;
    const [c0, c1] = contoursMonde(maison(f))[0]!;
    const r = aimanterExterieur(f, { type: 'enseigne' }, p((c0!.x + c1!.x) / 2, (c0!.y + c1!.y) / 2), 0, o);
    expect(Math.abs(Math.sin(r.angle - 0.4))).toBeCloseTo(0);
    const pose = ok(poserExterieur(f, { type: 'enseigne', point: r.point, angle: r.angle, echelle: 1.5 })).etat;
    expect(ok(deplacerArete(pose, 'maison-1', 'piece-2', 0, 1)).bloque).toBeUndefined();
  });
});

describe('crans de rotation', () => {
  const deg = (d: number): number => (d * Math.PI) / 180;
  let e = ok(tournerMaison(avecPieces([4, 4, 9, 8]), 'maison-1', deg(20))).etat;
  e = ok(poserMeuble(e, { type: 'souche', point: p(6.5, 6), angle: deg(20) })).etat;
  e = ok(poserExterieur(e, { type: 'buisson', point: p(15, 15) })).etat;
  const meuble = { genre: 'meuble', meubleId: e.meubles[0]!.id } as const;
  const objet = { genre: 'exterieur', exterieurId: e.exterieurs[0]!.id } as const;
  it('meubles et objets : 15° par défaut, ou le pas demandé', () => {
    expect(aimanterRotation(e, objet, deg(31), { aimant: true }).delta).toBeCloseTo(deg(30));
    expect(aimanterRotation(e, objet, deg(31), { aimant: true }).aimants).toHaveLength(1);
    expect(aimanterRotation(e, objet, deg(37), { aimant: true })).toEqual({ delta: deg(37), aimants: [] });
    expect(aimanterRotation(e, objet, deg(31), { aimant: true, pas: deg(90) }).delta).toBe(deg(31));
    expect(aimanterRotation(e, objet, deg(31), { aimant: false }).delta).toBe(deg(31));
    expect(aimanterRotation(e, meuble, deg(46), { aimant: true }).delta).toBeCloseTo(deg(45)); // compté depuis les murs
    expect(aimanterRotation(e, { genre: 'meuble', meubleId: 'x' }, 1, { aimant: true }).delta).toBe(1);
  });
  it('maisons : 45° par défaut, pas au choix', () => {
    const m = { genre: 'maison', maisonId: 'maison-1' } as const;
    expect(aimanterRotation(e, m, deg(24), { aimant: true }).delta).toBeCloseTo(deg(25));
    expect(aimanterAngle(e, 'maison-1', deg(11), { aimant: true }).aimants).toEqual([]);
    expect(aimanterAngle(e, 'maison-1', deg(11), { aimant: true, pas: deg(15) }).delta).toBeCloseTo(deg(10));
  });
});
