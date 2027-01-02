import { afterAll, describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import type { Vec } from '../../src/rendu/contrat';
import * as S from '../../src/simulation';
import { type Motif, chercherChemin, longueurChemin } from '../../src/simulation/chemin';
import { coutEn, grilleDe, rondsPres, tuileNumero, voieLibre } from '../../src/simulation/grille';
import { deserialiser, serialiser } from '../../src/modele';
import { MARCHE } from '../../src/simulation/donnees/travaux';
import { allure, ralentiNeige } from '../../src/simulation/gens';
import { RIVIERE, brancher, climat, generateur } from '../modele/fausse-carte';
import { SOLS } from '../../src/donnees/materiaux';
import { chemin } from '../modele/outils';
import { ok, pret, nouvelle } from './joueur';
import { verifierPas } from './verifier';

// Le terrain de départ est un pré nu : arbres et rochers ne sont qu'autour.
const nu = (): void => M.brancherCarte({
  ...generateur,
  sauvagesDuBloc: (c, x, y) => generateur.sauvagesDuBloc(c, x, y).filter((s) => s.x < c.depart.x - 2 || s.x > c.depart.x + 42 || s.y < c.depart.y - 2 || s.y > c.depart.y + 42),
}, climat);
nu();
afterAll(brancher);
const neuve = (): { e: EtatJeu; d: Vec } => {
  const e = nouvelle(3);
  return { e, d: M.carteDe(e)!.depart };
};
const p = (d: Vec, x: number, y: number): Vec => ({ x: d.x + x, y: d.y + y });
type Trait = readonly [number, number, number, number];
const tracer = (e: EtatJeu, d: Vec, traits: readonly Trait[], genre?: 'muret' | 'poteaux'): EtatJeu =>
  traits.reduce((s, [a, b, x, y]) => ok(M.poserMur(s, p(d, a, b), p(d, x, y), { ...(genre && { genre }) })).etat, e);
const boucle = (pts: readonly (readonly [number, number])[]): Trait[] => pts.map((a, i) => [...a, ...pts[(i + 1) % pts.length]!] as unknown as Trait);
const percer = (e: EtatJeu, x: Vec, libre = false): { e: EtatJeu; id: string } => {
  const avant = new Set(M.batis(e).flatMap((m) => m.ouvertures.map((q) => q.id)));
  const suite = ok(M.poserOuvertureAuPoint(e, 'porte', x, 0.6, undefined, undefined, libre)).etat;
  return { e: suite, id: M.batis(suite).flatMap((m) => m.ouvertures).find((q) => !avant.has(q.id))!.id };
};
const aller = (e: EtatJeu, a: Vec, b: Vec, passe: () => boolean = () => true, neige = 0) => chercherChemin(grilleDe(e), a, { ...b, portee: 0.8 }, passe, neige);
function sain(e: EtatJeu, a: Vec, r: { points: Vec[] | null; motif?: Motif }): Vec[] {
  expect(r.points, r.motif).not.toBeNull();
  const g = grilleDe(e);
  let q = a;
  for (const x of r.points!) {
    expect(voieLibre(g, q, x, true), 'mur traversé').toBe(true);
    expect(coutEn(g, x)).toBeGreaterThan(0);
    q = x;
  }
  return r.points!;
}
const passePar = (a: Vec, pts: readonly Vec[], c: Vec, r: number): boolean => {
  let q = a;
  for (const x of pts) {
    for (let k = 0; k <= 40; k++) if (Math.hypot(q.x + ((x.x - q.x) * k) / 40 - c.x, q.y + ((x.y - q.y) * k) / 40 - c.y) < r) return true;
    q = x;
  }
  return false;
};
const avecDuMonde = (e: EtatJeu, ou: readonly Vec[], statut: 'solde' | 'libre' = 'solde'): EtatJeu => {
  const moi = e.simulation!.personnes[0]!;
  return { ...e, simulation: { ...e.simulation!, personnes: [moi, ...ou.map((v, i) => ({ ...moi, id: `g${i}`, nom: `G${i}`, statut, ordres: [], consignes: [], autonome: false, x: v.x, y: v.y }))] } };
};
const envoyer = (e: EtatJeu, id: string, lieu: Vec): EtatJeu => ({
  ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((q) => (q.id === id ? { ...q, ordres: [{ id: `o-${id}-${e.simulation!.pas}`, donnePar: id, transmis: true, genre: 'aller' as const, lieu }] } : q)) },
});
const lui = (e: EtatJeu, id: string) => e.simulation!.personnes.find((q) => q.id === id)!;

describe('ce qui arrête et ce qui laisse passer', () => {
  it('sort d’un labyrinthe de murs par le bon côté', () => {
    let { e, d } = neuve();
    e = tracer(e, d, [[10, 10, 26, 10], [26, 10, 26, 26], [26, 26, 10, 26], [10, 26, 10, 13], [13, 13, 23, 13], [23, 13, 23, 23], [23, 23, 13, 23], [13, 23, 13, 16]]);
    e = pret(e);
    const [a, b] = [p(d, 5.5, 18.5), p(d, 18.5, 18.5)];
    const pts = sain(e, a, aller(e, a, b));
    expect(longueurChemin(a, pts)).toBeGreaterThan(13);
    expect(passePar(a, pts, p(d, 10, 11.5), 1.6)).toBe(true);
    expect(passePar(a, pts, p(d, 13, 14.5), 1.6)).toBe(true);
  });

  it('maison en L : on entre par la porte, et on passe d’une salle à l’autre par la porte intérieure', () => {
    let { e, d } = neuve();
    e = tracer(e, d, [...boucle([[10, 10], [20, 10], [20, 15], [15, 15], [15, 20], [10, 20]]), [10, 15, 15, 15]]);
    let interieure = '';
    ({ e } = percer(e, p(d, 18, 15)));
    const a = p(d, 24.5, 24.5);
    const fond = p(d, 12.5, 18.5);
    expect(aller(pret(e), a, fond)).toMatchObject({ points: null, motif: 'murs' });
    ({ e, id: interieure } = percer(e, p(d, 12.5, 15)));
    e = pret(e);
    const pts = sain(e, a, aller(e, a, fond));
    expect(passePar(a, pts, p(d, 18, 15), 0.4)).toBe(true);
    expect(passePar(a, pts, p(d, 12.5, 15), 0.4)).toBe(true);
    expect(interieure).not.toBe('');
  });

  it('une halle et des poteaux se traversent, et le chemin garde son prix dessous', () => {
    let { e, d } = neuve();
    e = tracer(e, d, boucle([[12, 12], [20, 12], [20, 20], [12, 20]]), 'poteaux');
    e = pret(e);
    expect(M.lieuSous(e, p(d, 16, 16))).toBe('halle');
    const [a, b] = [p(d, 8.5, 16.5), p(d, 24.5, 16.5)];
    expect(longueurChemin(a, sain(e, a, aller(e, a, b)))).toBeLessThan(18);
    e = pret(chemin(e, [p(d, 8, 16.5), p(d, 25, 16.5)]));
    expect(coutEn(grilleDe(e), p(d, 16.5, 16.5))).toBeCloseTo(0.6);
  });

  it('un muret arrête ; un portillon ou un passage laisse passer', () => {
    const { e: e0, d } = neuve();
    const clos = tracer(e0, d, boucle([[12, 12], [20, 12], [20, 20], [12, 20]]), 'muret');
    const [a, b] = [p(d, 7.5, 16.5), p(d, 16.5, 16.5)];
    expect(aller(pret(clos), a, b)).toMatchObject({ points: null, motif: 'murs' });
    for (const o of [false, true]) {
      const e = pret(percer(clos, p(d, 12, 16), o).e);
      expect(passePar(a, sain(e, a, aller(e, a, b)), p(d, 12, 16), 0.6)).toBe(true);
    }
  });

  it('une clôture arrête ; un chemin qui la traverse y met un portail, barré ou non', () => {
    let { e, d } = neuve();
    e = pret(ok(M.creerTraceObjet(e, { type: 'cloture_piquets', points: [[12, 12], [20, 12], [20, 20], [12, 20], [12, 12]].map(([x, y]) => p(d, x!, y!)) })).etat);
    const [a, b] = [p(d, 7.5, 16.5), p(d, 16.5, 16.5)];
    expect(aller(e, a, b)).toMatchObject({ points: null, motif: 'cloture' });
    e = pret(chemin(e, [p(d, 7, 16.5), p(d, 15, 16.5)]));
    expect(passePar(a, sain(e, a, aller(e, a, b)), p(d, 12, 16.5), 0.6)).toBe(true);
    const id = e.traces[0]!.portails![0]!.id;
    const barre = avecDuMonde(ok(M.barrerPorte(e, id)).etat, [a], 'libre');
    const pour = (qui: string) => chercherChemin(grilleDe(barre), a, { ...b, portee: 1 }, (porte) => M.REGLES_PORTES.peutPasser(barre, qui, porte, 12));
    expect(pour('g0')).toMatchObject({ points: null, motif: 'barree' });
    expect(pour('joueur').points).not.toBeNull();
    // Il le franchit pour de bon.
    let f = envoyer(avecDuMonde(e, [a]), 'g0', b);
    let arrive = false;
    for (let i = 0; i < 180 && !arrive; i++) arrive = Math.hypot(lui((f = S.avancer(f, 1 / 60)), 'g0').x - b.x, lui(f, 'g0').y - b.y) < 2;
    expect(arrive).toBe(true);
  });

  it('une île : la raison parle d’un pont', () => {
    const { e, d } = neuve();
    const r = aller(e, p(d, 38.5, 25.5), p(d, RIVIERE.x + RIVIERE.l + 3.5, 25.5));
    expect(r).toMatchObject({ points: null, motif: 'eau' });
  });

  it('contourne les meubles, et frôle les troncs sans les traverser', () => {
    let { e, d } = neuve();
    e = tracer(e, d, boucle([[12, 12], [20, 12], [20, 20], [12, 20]]));
    e = ok(M.poserMeuble(e, { type: 'table_bois', point: p(d, 16, 16) })).etat;
    e = pret(e);
    const [a, b] = [p(d, 13.5, 16.1), p(d, 18.5, 16.1)];
    expect(passePar(a, sain(e, a, aller(e, a, b)), p(d, 16, 16), 0.25)).toBe(false);
    // Dehors, à travers les arbres du pays.
    const g = grilleDe(e);
    const [u, v] = [p(d, 5.5, 32.5), p(d, 5.5, 75.5)];
    const pts = sain(e, u, aller(e, u, v));
    let q = u;
    let traverses = 0;
    for (const x of pts) {
      for (const o of rondsPres(g, { x0: Math.min(q.x, x.x), y0: Math.min(q.y, x.y), x1: Math.max(q.x, x.x), y1: Math.max(q.y, x.y) })) {
        const l = Math.hypot(x.x - q.x, x.y - q.y) || 1;
        const t = Math.max(0, Math.min(1, ((o.x - q.x) * (x.x - q.x) + (o.y - q.y) * (x.y - q.y)) / (l * l)));
        if (Math.hypot(q.x + (x.x - q.x) * t - o.x, q.y + (x.y - q.y) * t - o.y) < o.r * 0.9) traverses++;
      }
      q = x;
    }
    expect(traverses).toBe(0);
  });

  it('pavés, terre battue, herbe, champ, forêt, neige, marécage : du plus facile au plus dur', () => {
    const { pave, plaine, champ, foret, humide } = MARCHE;
    const c = [SOLS.paves!.marche, pave, plaine, champ, foret, 1 * ralentiNeige(1, 1), humide];
    expect([...c].sort((a, b) => a - b)).toEqual(c);
  });
});

describe('portes', () => {
  it('barrée : fermée aux autres, avec sa raison ; ouverte à qui habite là', () => {
    let { e, d } = neuve();
    let id = '';
    e = tracer(e, d, boucle([[12, 12], [20, 12], [20, 20], [12, 20]]));
    ({ e, id } = percer(e, p(d, 12, 16)));
    e = pret(e);
    e = ok(M.barrerPorte(e, id)).etat;
    e = avecDuMonde(e, [p(d, 7.5, 16.5)], 'solde');
    const b = p(d, 16.5, 16.5);
    let f = S.avancer(envoyer(e, 'g0', b), 0.1);
    expect(lui(f, 'g0').refus?.phrase).toBe('Aucun chemin : la porte est barrée.');
    for (let i = 0; i < 60; i++) expect(M.lieuSous((f = S.avancer(f, 1 / 60)), lui(f, 'g0'))).toBe('dehors');
    f = envoyer(e, 'joueur', b);
    let entre = false;
    for (let i = 0; i < 180 && !entre; i++) entre = M.lieuSous((f = S.avancer(f, 1 / 60)), lui(f, 'joueur')) === 'dedans';
    expect(entre).toBe(true);
  });

  it('à plusieurs, on passe l’un après l’autre et personne ne reste coincé', () => {
    let { e, d } = neuve();
    e = tracer(e, d, boucle([[12, 12], [22, 12], [22, 22], [12, 22]]));
    e = pret(percer(e, p(d, 12, 17)).e);
    e = { ...e, horloge: { ...e.horloge, heure: 9 } };
    e = avecDuMonde(e, Array.from({ length: 6 }, (_, i) => p(d, 5.5, 13.5 + i)));
    e = M.batis(e).reduce((s, m) => m.ouvertures.reduce((t, o) => ok(M.debarrerPorte(t, o.id)).etat, s), e);
    for (let i = 0; i < 6; i++) e = envoyer(e, `g${i}`, p(d, 15.5 + (i % 3) * 2, 15.5 + Math.floor(i / 3) * 3));
    const entres = new Set<string>();
    for (let i = 0; i < 240; i++) {
      const avant = e;
      e = S.avancer(e, 1 / 60);
      verifierPas(avant, e);
      for (const q of e.simulation!.personnes) if (M.lieuSous(e, q) === 'dedans' && q.id.startsWith('g')) entres.add(q.id);
    }
    expect(entres.size).toBe(6);
  });
});

describe('en marche', () => {
  it('un mur bâti en travers du trajet : on en cherche un autre', () => {
    let { e, d } = neuve();
    e = avecDuMonde(e, [p(d, 5.5, 20.5)]);
    e = S.avancer(envoyer(e, 'g0', p(d, 30.5, 20.5)), 0.2);
    expect(lui(e, 'g0').chemin.length).toBeGreaterThan(0);
    e = pret(tracer(e, d, [[18, 12, 18, 30]]));
    for (let i = 0; i < 150; i++) {
      const avant = e;
      e = S.avancer(e, 1 / 60);
      verifierPas(avant, e);
    }
    expect(Math.hypot(lui(e, 'g0').x - d.x - 30.5, lui(e, 'g0').y - d.y - 20.5)).toBeLessThan(2.5);
  });

  it('chargé, fatigué ou dans la neige, on va moins vite', () => {
    const { e } = neuve();
    const q = e.simulation!.personnes[0]!;
    const frais = { ...q, besoins: { ...q.besoins, repos: 0, sommeil: 0, faim: 0, froid: 0 } };
    expect(allure({ ...frais, porte: { bois: 4 } })).toBeLessThan(allure(frais));
    expect(allure({ ...frais, besoins: { ...frais.besoins, repos: 1, sommeil: 1 } })).toBeLessThan(allure(frais));
    expect(allure({ ...frais, besoins: { ...frais.besoins, froid: 1 } })).toBeLessThan(allure(frais));
    expect(ralentiNeige(1, 1)).toBeGreaterThan(ralentiNeige(1, 0.6));
  });

  it('deux personnes qui se croisent s’écartent à l’affichage, sans saut', () => {
    let { e, d } = neuve();
    e = avecDuMonde(e, [p(d, 5.5, 20.5), p(d, 15.5, 20.5)]);
    e = envoyer(envoyer(e, 'g0', p(d, 15.5, 20.5)), 'g1', p(d, 5.5, 20.5));
    let plusPres = Infinity;
    let avant = S.gens(e);
    for (let i = 0; i < 400; i++) {
      e = S.avancer(e, 1 / 600);
      const g = S.gens(e);
      const [a, b] = [g.find((q) => q.id === 'g0')!, g.find((q) => q.id === 'g1')!];
      if (a.pose === 'marche' && b.pose === 'marche') plusPres = Math.min(plusPres, Math.hypot(a.x - b.x, a.y - b.y));
      for (const q of g) {
        const w = avant.find((r) => r.id === q.id)!;
        expect(Math.hypot(q.x - w.x, q.y - w.y)).toBeLessThan(0.25);
      }
      avant = g;
    }
    expect(plusPres).toBeGreaterThan(0.45);
  });

  it('le dessin : pose, phase bornée et même apparence d’une image à l’autre', () => {
    let { e, d } = neuve();
    e = envoyer(avecDuMonde(e, [p(d, 5.5, 20.5)]), 'g0', p(d, 25.5, 20.5));
    e = S.avancer(e, 0.1);
    const g = S.gens(e).find((q) => q.id === 'g0')!;
    expect(g.dessin.pose).toBe('marcher');
    expect(Math.abs(g.angle)).toBeLessThan(0.3);
    const suite = S.gens(S.avancer(e, 1 / 200)).find((q) => q.id === 'g0')!;
    expect(suite.personne).toBe(g.personne);
    expect(suite.dessin.phase).not.toBe(g.dessin.phase);
    expect(suite.dessin.phase! >= 0 && suite.dessin.phase! < 1).toBe(true);
  });
});

describe('traces', () => {
  it('des pas dans la neige, gardés à la relecture ; des trajets répétés y font un sentier', () => {
    let { e, d } = neuve();
    const hiver = Array.from({ length: 96 }, (_, j) => j).find((j) => climat(j).neige > 0.8)!;
    const s = e.simulation!;
    e = { ...e, horloge: { ...e.horloge, jour: hiver, heure: 9 }, simulation: s };
    e = avecDuMonde(e, [p(d, 5.5, 20.5)]);
    for (let k = 0; k < 4; k++) e = S.avancer(envoyer(e, 'g0', p(d, k % 2 ? 5.5 : 20.5, 20.5)), 1.5);
    const t = S.traces(e);
    const piste = t.pistes.find((x) => x.chemin.some((q) => Math.abs(q.y - d.y - 20.5) < 2))!;
    expect(piste.age).toHaveLength(piste.chemin.length);
    expect(piste.age.every((a) => a >= 0 && a <= 1)).toBe(true);
    expect(t.sentiers.some((x) => x.nombre >= 2)).toBe(true);
    const relu = deserialiser(serialiser(e));
    expect(relu.ok && S.traces((relu as { valeur?: EtatJeu; etat?: EtatJeu }).valeur ?? (relu as { etat: EtatJeu }).etat)).toEqual(t);
  });
});

describe('une foule', () => {
  const lancer = (): EtatJeu => {
    let { e, d } = neuve();
    e = tracer(e, d, [...boucle([[10, 10], [20, 10], [20, 15], [15, 15], [15, 20], [10, 20]]), [26, 6, 26, 30]]);
    e = tracer(e, d, boucle([[28, 28], [34, 28], [34, 34], [28, 34]]), 'poteaux');
    e = pret(percer(e, p(d, 18, 15), true).e);
    return avecDuMonde(e, Array.from({ length: 60 }, (_, i) => p(d, 2.5 + (i % 10) * 0.7, 24.5 + Math.floor(i / 10))));
  };
  const but = (d: Vec, i: number, k: number): Vec => [p(d, 12.5, 12.5), p(d, 31, 31), p(d, 36.5, 12.5), p(d, 4.5, 34.5), p(d, 17.5, 26.5)][(i * 3 + k * 7) % 5]!;
  it('60 marcheurs, 10 000 minutes : personne ne se bloque ni ne traverse un mur', { timeout: 300000 }, () => {
    let e = lancer();
    const d = M.carteDe(e)!.depart;
    const arrets = new Map<string, number>();
    const tours = new Map<string, number>();
    let pire = 0;
    for (let t = 0; t < 10_000; t++) {
      const s = e.simulation!;
      e = { ...e, simulation: { ...s, personnes: s.personnes.map((q, i) => {
        // On ne regarde que la marche : ni faim ni sommeil.
        const sain = { ...q, sante: 1, besoins: { faim: 0, sommeil: 0, froid: 0, repos: 0 } as typeof q.besoins };
        if (q.statut === 'joueur' || q.visite || q.etal || q.venue || q.ordres.length || q.activite.genre === 'se_deplacer') return sain;
        const k = (tours.get(q.id) ?? 0) + 1;
        tours.set(q.id, k);
        return { ...sain, ordres: [{ id: `o${q.id}-${k}`, donnePar: q.id, transmis: true, genre: 'aller' as const, lieu: but(d, i, k) }] };
      }) } };
      const avant = e;
      e = S.avancer(e, 1 / 60);
      if (t % 25 === 0) verifierPas(avant, e, `au pas ${t}`);
      for (const q of e.simulation!.personnes) {
        const w = lui(avant, q.id);
        const n = w && q.ordres.length && w.x === q.x && w.y === q.y ? (arrets.get(q.id) ?? 0) + 1 : 0;
        arrets.set(q.id, n);
        pire = Math.max(pire, n);
      }
    }
    expect(pire).toBeLessThan(60);
    for (let i = 0; i < 60; i++) expect(tours.get(`g${i}`)!, `g${i}`).toBeGreaterThan(40);
    // En été, rien ne se tasse : les sentiers sont ceux de la neige.
    expect(e.simulation!.trajets).toBeUndefined();
  });

  it('même départ, même foule ; et le découpage du temps ne change rien', () => {
    const d = M.carteDe(lancer())!.depart;
    const partir = (): EtatJeu => Array.from({ length: 60 }, (_, i) => i).reduce((s, i) => envoyer(s, `g${i}`, but(d, i, 1)), lancer());
    const un = S.avancer(partir(), 2);
    let deux = partir();
    for (let i = 0; i < 8; i++) deux = S.avancer(deux, 0.25);
    expect(deux.simulation).toEqual(un.simulation);
    expect(S.avancer(partir(), 2).simulation).toEqual(un.simulation);
  });
});

describe('le cache', () => {
  it('un mur posé loin ne refait pas les tuiles d’ici', () => {
    const { e, d } = neuve();
    const [a, b] = [p(d, 5.5, 30.5), p(d, 9.5, 35.5)];
    aller(e, a, b);
    const g = grilleDe(e);
    const k = Math.floor(a.y / 32) * g.nb + Math.floor(a.x / 32);
    const t = tuileNumero(g, k);
    const f = pret(tracer(e, d, [[36, 2, 36, 8]]));
    aller(f, a, b);
    const h = grilleDe(f);
    expect(h).not.toBe(g);
    coutEn(h, a);
    expect(tuileNumero(h, k)).toBe(t);
  });
});

describe('enfermé par une clôture basse, sans portail', () => {
  const enclos = (type: string): EtatJeu => {
    const { e, d } = neuve();
    const s = e.simulation!;
    const [x, y] = [d.x + 28.3, d.y + 28.3];
    const la = { ...e, simulation: { ...s, personnes: s.personnes.map((q) => ({ ...q, x: x + 3.2, y: y + 3.2, chemin: [], besoins: { ...q.besoins, faim: 0.6 } })) } };
    return ok(M.creerTraceObjet(la, { type, points: [{ x, y }, { x: x + 6, y }, { x: x + 6, y: y + 6 }, { x, y: y + 6 }], ferme: true })).etat;
  };
  it('il l’enjambe pour aller manger, et le geste se voit ; le temps se découpe et se relit sans rien changer', () => {
    let e = enclos('cloture_piquets');
    const suite = S.avancer(e, 6);
    let vu = false;
    let avant = 0;
    for (let i = 0; i < 360; i++) {
      e = S.avancer(e, 1 / 60);
      if (i % 40 === 0 || (e.simulation!.personnes[0]!.enjambe && i % 3 === 0)) e = ok(deserialiser(serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
      const { pose, phase = 0 } = S.gens(e)[0]!.dessin;
      if (pose === 'enjamber') expect(phase).toBeGreaterThanOrEqual(avant);
      if (pose === 'enjamber') [vu, avant] = [true, phase];
    }
    expect(vu).toBe(true);
    expect(e.simulation!.personnes[0]!.besoins.faim).toBeLessThan(0.3);
    expect(e.simulation!.personnes).toEqual(suite.simulation!.personnes);
  });
  it('une palissade ne s’enjambe pas : il doit l’ouvrir et la refermer, une heure d’ouvrage', () => {
    let e = enclos('palissade');
    const { traces } = e;
    let ouvre = 0;
    for (let m = 0; m < 6 * 60; m++) {
      e = S.avancer(e, 1 / 60);
      const p = e.simulation!.personnes[0]!;
      expect(p.enjambe).toBeUndefined();
      if (p.activite.genre === 'se_frayer' && p.activite.etape === 'faire') ouvre++;
    }
    expect(ouvre).toBeGreaterThanOrEqual(59);
    expect(e.traces).toBe(traces);
    expect(e.simulation!.personnes[0]!.besoins.faim).toBeLessThan(0.4);
  });
});
