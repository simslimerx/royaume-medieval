import { describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { ombresDesAppuis } from '../../src/jeu/moteur/appuis';
import { CacheBorne } from '../../src/jeu/moteur/cache';
import { figuresAttelage, lancer, placeAuPiquet } from '../../src/jeu/moteur/attelages';
import { ETAPES } from '../../src/jeu/moteur/etapes';
import type { Passant } from '../../src/jeu/moteur/foule';
import { Fouille, MONTAGNE } from '../../src/jeu/moteur/fouilles';
import { cleFouilles } from '../../src/jeu/moteur/fouilles-dessin';
import { poseHalte } from '../../src/jeu/moteur/halte';
import { Recolte } from '../../src/jeu/moteur/recolte';
import { envDuJeu } from '../../src/jeu/moteur/heure';
import { Ciel, assombrir } from '../../src/jeu/moteur/ciel';
import { poseMeuble, posesTraces } from '../../src/jeu/moteur/sujets';
import { Vie, toitFini } from '../../src/jeu/moteur/vie';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';

M.brancherCarte(generateur, climatPour);
const ok = (r: { ok: boolean; etat?: EtatJeu; raison?: string }): EtatJeu => { if (!r.ok) throw new Error(r.raison); return r.etat!; };
const neuf = ok(S.commencer(M.nouvellePartieCarte({ taille: 'petite', graine: 1 })));
const carte = M.carteDe(neuf)!;
const avecSim = (e: EtatJeu, s: object): EtatJeu => ({ ...e, simulation: { ...e.simulation!, ...s } });
const ete = ETAPES[4]!;

describe('réglages éteints', () => {
  it('rien à lire, rien à montrer', () => {
    const f = new Fouille();
    expect(f.suivre(neuf, [MONTAGNE], undefined)).toBe(false);
    expect(f.vue).toBeNull();
    const [r, v] = [new Recolte(), new Vie()];
    r.suivre(neuf, 0);
    v.suivre(neuf, 0, 0);
    expect(r.gardes.size).toBe(0);
    expect(v.toits.size).toBe(0);
    expect(v.abords.some((q) => q.pose.id.startsWith('r:collet'))).toBe(false);
    expect(S.attelage(neuf)).toBeNull();
    const gens: readonly Passant[] = S.gens(neuf);
    expect(lancer(gens, S.lignesTendues(neuf), 3)).toEqual({ gens, fils: [] });
  });
  it('un meuble sans rien de plus garde son ancienne clé', () => {
    const p = { meuble: { id: 'a', type: 'jarre', maisonId: null, x: 0, y: 0, angle: 0, modele: 0, graine: 1 }, maison: null, pieceId: null, x: 0, y: 0, angle: 0 };
    const [nu, plein] = [poseMeuble(p), poseMeuble(p, undefined, { plein: 0.5 })];
    expect(nu.cle).not.toMatch(/\|p/);
    expect(plein.cle).toBe(`${nu.cle}|p0.5`);
    // Se remplir n'est pas un geste du joueur.
    expect(plein.fixe).toBe(nu.cle);
  });
});

describe('attelage', () => {
  const e = ok(S.activerAttelage(neuf));
  const a = S.attelage(e)!;
  const ids = (f: readonly { id: string }[]): string[] => f.map((q) => q.id.replace(/\/.*/, ''));
  it('au repos : la longe, puis la bête', () => {
    expect(ids(figuresAttelage(a, 5, 1, ete))).toEqual(['longe', 'bete']);
  });
  it('attelée : la bête, les brancards, le chariot, les roues ; à l’arrêt, plus de roues ; un pas de plus ne repeint que la bête et les roues', () => {
    const c = { id: 'c1', x: 10, y: 10, angle: 0, bete: 'ane' as const, roule: true, braquage: 0.2, chemin: 3, charge: [{ ressource: 'bois', quantite: 20 }], plein: 40, part: 0.5 };
    const vue = (o: object) => figuresAttelage({ ...a, betes: [{ ...a.betes[0]!, dessin: 'attele' }], charrettes: [{ ...c, ...o }] }, 5, 1, ete);
    expect(ids(vue({}))).toEqual(['attelee', 'brancards', 'chariot', 'roues']);
    expect(ids(vue({ roule: false }))).toEqual(['attelee', 'brancards', 'chariot']);
    expect(ids(vue({ bete: null }))).toEqual(['chariot']);
    const [avant, apres] = [vue({}), vue({ chemin: 3.12, x: 10.12 })];
    expect(apres.map((q, i) => q.cle === avant[i]!.cle)).toEqual([false, true, true, false]);
    // Même en marche depuis longtemps, il n'y a que quelques images à peindre.
    const cles = new Set(Array.from({ length: 400 }, (_, i) => vue({ chemin: i * 0.07 })).flat().map((q) => q.cle));
    expect(cles.size).toBeLessThanOrEqual(12 + 1 + 1 + 3);
  });
});

describe('plusieurs charrettes', () => {
  it('chacune avec sa bête ; les dételées passent dessous ; une bête malade est couchée', () => {
    const e = ok(S.activerAttelage(neuf));
    const a = S.attelage(e)!;
    const c = { x: 10, y: 10, angle: 0, roule: true, braquage: 0, chemin: 1, charge: [], plein: 1, part: 0 };
    const f = figuresAttelage({ ...a, betes: [], charrettes: [{ ...c, id: 'c1', bete: 'ane', beteId: 'b1' }, { ...c, id: 'c2', bete: null, roule: false }, { ...c, id: 'c3', bete: 'cheval', beteId: 'b3' }] }, 5, 1, ete);
    expect(f.map((q) => q.id)).toEqual(['chariot/c2', ...['c1', 'c3'].flatMap((k) => ['attelee', 'brancards', 'chariot', 'roues'].map((n) => `${n}/${k}`))]);
    const { attelage: at } = e.simulation!;
    const malade = S.attelage(avecSim(e, { attelage: { ...at!, betes: at!.betes.map((b) => ({ ...b, malade: 0 })) } }))!;
    expect(figuresAttelage(malade, 5, 1, ete).find((q) => q.id.startsWith('bete/'))!.cle).toContain('|couche|');
  });
});

describe('creuser', () => {
  const canal = [0, 1, 2, 3].map((k) => ({ x: 60 + k, y: 60, depuis: 0 }));
  const e = avecSim(neuf, { terrassement: { canaux: canal, fosses: [], remblais: [], projets: [], deblais: 0 } });
  it('seules les tuiles voisines changent de clé, et rien ne se relit au calme', () => {
    const f = new Fouille();
    expect(f.suivre(e, [], undefined)).toBe(true);
    expect(f.suivre(e, [], undefined)).toBe(false);
    const cle = (x: number, y: number, loin = false): string => cleFouilles(carte, f.vue!, { x0: x, y0: y, x1: x + 8, y1: y + 8 }, loin);
    expect(cle(56, 56)).not.toBe('');
    expect(cle(56, 56, true)).not.toBe('');
    expect(cle(120, 120)).toBe('');
    const de = cle(56, 56);
    f.suivre(avecSim(e, { terrassement: { ...e.simulation!.terrassement!, canaux: [...canal, { x: 64, y: 60, depuis: 0 }] } }), [], undefined);
    expect(cle(56, 56)).not.toBe(de);
  });
  it('la montagne fermée cache qui y est ; elle s’ouvre par son nom, ou quand le joueur y entre', () => {
    const roc = ok(S.activerMontagne(neuf));
    const m = avecSim(roc, { montagne: { ...roc.simulation!.montagne!, creusees: [{ x: 5, y: 5, forme: 'galerie' }] } });
    const f = new Fouille();
    f.suivre(m, [], { x: 50, y: 50 });
    expect(f.cache({ x: 5.4, y: 5.6 })).toBe(true);
    expect(f.cache({ x: 6.4, y: 5.6 })).toBe(false);
    f.suivre(m, [MONTAGNE], { x: 50, y: 50 });
    expect(f.cache({ x: 5.4, y: 5.6 })).toBe(false);
    f.suivre(m, [], { x: 5.5, y: 5.5 });
    expect(f.vue!.ouvert).toBe(true);
  });
});

it('halte réduite : une autre image que la halte entière', () => {
  expect(poseHalte({ id: 'm', x: 0, y: 0 }).cle).not.toBe(poseHalte({ id: 'm', x: 0, y: 0, reduite: true }).cle);
});
it('collets : chacun à sa place, dans son état', () => {
  const p = ok(S.activerPeche(neuf));
  const v = new Vie();
  v.suivre(avecSim(p, { peche: { ...p.simulation!.peche!, collets: [{ id: 'c1', x: 50, y: 50, depuis: 0, usure: 0, prise: { espece: 'lievre', pas: 0 } }] } }), 0, 0);
  expect(v.abords.find((q) => q.pose.id === 'r:collet/c1')?.pose.sujet).toMatchObject({ quoi: 'collet', type: 'lievre', modele: 1 });
});

describe('usure', () => {
  const vieille = { id: 't1', type: 'cloture_piquets', modele: 0, graine: 1, ferme: false, trace: [{ x: 50, y: 50 }, { x: 60, y: 50 }] };
  const e = { ...neuf, traces: [vieille, { ...vieille, id: 't2', trace: [{ x: 50, y: 70 }, { x: 60, y: 70 }] }] };
  const use = ok(S.activerUsure(e));
  const lire = (u: object): Vie => { const v = new Vie(); v.suivre(avecSim(use, { usure: { ...use.simulation!.usure!, ...u } }), 0, 0); return v; };
  it('tout est neuf : mêmes poses qu’avant', () => {
    const v = lire({});
    expect([v.clotures.size, v.couches.size, v.toits.size, v.feu]).toEqual([0, 0, 0, null]);
    expect(posesTraces(e.traces, v.clotures)[0]!.pose.cle).toBe(posesTraces(e.traces)[0]!.pose.cle);
  });
  it('une clôture ne se repeint qu’à ses paliers ; un bout couché ne va qu’à la sienne', () => {
    const cle = (etat: number, degats: object[] = []): string[] => posesTraces(e.traces, lire({ clotures: [{ id: 't1', etat }], degats }).clotures).map((q) => q.pose.cle);
    expect(cle(0.7)[0]).toBe(cle(0.6)[0]);
    expect(cle(0.4)[0]).not.toBe(cle(0.6)[0]);
    const d = { id: 'd', genre: 'cloture', type: 'cloture_piquets', a: { x: 52, y: 50 }, b: { x: 55, y: 50 }, depuis: 0 };
    expect(cle(1, [d])[0]).toMatch(/\|C2,0 5,0/);
    expect(cle(1, [d])[1]).toBe(cle(1)[1]);
  });
  it('un toit : usé, en réparation, refait puis fondu dans le reste', () => {
    const plan = { id: 'essai-m', x: 50, y: 50, pieces: [{ id: 'p', contour: [{ x: -3, y: -3 }, { x: 3, y: -3 }, { x: 3, y: 3 }, { x: -3, y: 3 }] }], ouvertures: [] };
    const avecToit = (o: object, jours: number): EtatJeu => { const x = avecSim({ ...use, maisons: [plan as never] }, { usure: { ...use.simulation!.usure!, toits: [{ id: 'essai-m', pieces: ['p'], type: 'chaume', etat: 1, trous: 0, ...o }] } }); return { ...x, horloge: { ...x.horloge, jour: jours, heure: 0 } }; };
    const v = new Vie();
    const lu = (o: object, jours: number, t: number) => { v.suivre(avecToit(o, jours), t, 0); return v.toits.get('essai-m'); };
    expect(lu({}, 1, 0)).toBeUndefined();
    expect(lu({ trous: 2, brule: true }, 1, 1000)).toEqual({ palier: 'neuf', trous: 2, brule: true });
    expect(lu({}, 2, 2000)).toMatchObject({ palier: 'neuf', trous: 2, reparation: 1, frais: 1 });
    expect(lu({}, 4, 3000)).toMatchObject({ frais: 0.5 });
    expect(lu({}, 6.1, 4000)).toBeUndefined();
  });
  it('sans la météo, la tempête ne se voit pas : ni teinte, ni pluie ; avec elle, si', () => {
    const { depuis: _depuis, ...u } = use.simulation!.usure!;
    const sous = (jour: number, meteo?: object): EtatJeu => ({ ...avecSim(use, { usure: { ...u, depuis: -1e6 }, ...(meteo && { meteo: meteo as never }) }), horloge: { ...use.horloge, jour, heure: 18 } });
    const jour = Array.from({ length: 400 }, (_, j) => j).find((j) => S.tempete(sous(j))?.phase === 'en_cours')!;
    expect(jour).toBeDefined();
    const ciel = (meteo?: object): Ciel => { const o = new Ciel(); for (let t = 1; t < 5000; t += 50) o.suivre(sous(jour, meteo), t, 0); return o; };
    expect([ciel().force, ciel().bouge, ciel().voile.sombre]).toEqual([0, false, 0]);
    const o = ciel({ depuis: 0 });
    expect([o.temps, o.force > 0.5, o.bouge]).toEqual(['tempete', true, true]);
  });
  it('la tempête assombrit sans rien changer à force nulle', () => {
    const jour = envDuJeu(12);
    expect(assombrir(jour, { sombre: 0, ombre: 0 })).toBe(jour);
    expect(assombrir(jour, { sombre: 1, ombre: 1 }).ombre.force).toBeLessThan(jour.ombre.force / 4);
  });
});

describe('sur le toit d’une maison qu’on bâtit', () => {
  it('l’ombre de l’échelle part de son pied, sur la ligne de l’échelle, et monte vers le mur', () => {
    const [f] = ombresDesAppuis('m', { echelle: { pied: { x: 10, y: 12 }, tete: { x: 10, y: 10.1 } } });
    expect(f!.angle).toBeCloseTo(Math.PI / 2);
    expect(f!.x).toBeCloseTo(10);
    // À l'arrière (contre le mur) elle est haute, au pied elle touche terre.
    expect(f!.ombre![0]).toBeGreaterThan(1.2);
    expect(Math.abs(f!.ombre![1])).toBeLessThan(0.15);
    expect(ombresDesAppuis('m', {})).toEqual([]);
  });
  it('le toit se voit au travers tant que pans et faîtage ne sont pas finis, jamais après', () => {
    const d = { fondations: 1, murs: 1, charpente: 1, toit: 1, ouvertures: 0.5, sols: 0, portes: 1, fenetres: 0.5 };
    expect(toitFini(d)).toBe(false);
    expect(toitFini({ ...d, fenetres: 0.9 })).toBe(true);
    expect(toitFini({ ...d, toit: 0.8, fenetres: 1 })).toBe(false);
  });
});
describe('mémoire d’images', () => {
  it('compte ce que l’image en cours a lu', () => {
    const c = new CacheBorne<string>(10);
    c.ecrire('a', 'a', 4, 1);
    c.ecrire('b', 'b', 5, 1);
    c.lire('b', 2);
    expect(c.poidsServi(2)).toBe(5);
    expect(c.poidsServi(1)).toBe(9);
  });
});

describe('la bête à son piquet', () => {
  const mur = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }];
  it('au large : longe entière ; près de la caravane : courte, et un pas à l’écart ; dans son abri : rien ne change', () => {
    expect(placeAuPiquet({ x: 9, y: 2 }, [mur])).toEqual({ piquet: { x: 9, y: 2 } });
    const pres = placeAuPiquet({ x: 5.2, y: 2 }, [mur]);
    expect(pres.longueur).toBeLessThan(2);
    expect(pres.piquet.x).toBeCloseTo(5.65);
    expect(placeAuPiquet({ x: 2, y: 2 }, [mur])).toEqual({ piquet: { x: 2, y: 2 } });
  });
});
