import { describe, expect, it } from 'vitest';
import { contourNet, decouper, facesDe } from '../../src/modele/faces';
import { aire, centreDeGravite, distance, projeter } from '../../src/modele/geometrie';
import { type Graphe, type Numeroteur, composantes, normaliserMurs, panDe } from '../../src/modele/graphe';
import { type GenreMur, type Ouverture, type PlanMurs, SANS_SOL, estConvexe, placerOuvertures, segmentsMur } from '../../src/modele/plan';
import { accorder } from '../../src/modele/pont';
import { contourSalle, dansPolygone } from '../../src/modele/segments-graphe';
import { creerAlea } from '../../src/rendu/alea';
import type { Vec } from '../../src/rendu/contrat';
import { geler, p } from './outils';

const compteur = (n = 100): Numeroteur => (genre) => `${genre}-${++n}`;
type Trait = [number, number, number, number, ({ materiau?: string; genre?: GenreMur } | undefined)?];
/** Un tracé brut : chaque trait a ses deux coins à lui, comme si rien n'était encore relié. */
function brut(traits: readonly Trait[], id: Numeroteur): Graphe {
  const coins: Graphe['coins'][number][] = [];
  const murs = traits.map(([x0, y0, x1, y1, o]) => {
    const [a, b] = [{ id: id('coin'), x: x0, y: y0 }, { id: id('coin'), x: x1, y: y1 }];
    coins.push(a, b);
    return { id: id('mur'), a: a.id, b: b.id, materiau: o?.materiau ?? 'bois', ...(o?.genre && { genre: o.genre }) };
  });
  return { coins, murs, ouvertures: [] };
}
const vide = (g: Graphe): PlanMurs => ({ id: 'm', x: 0, y: 0, angle: 0, toit: 'chaume', graine: 1, pieces: [], salles: [], ...g, ouvertures: [...g.ouvertures] });
const batir = (traits: readonly Trait[], id = compteur()): PlanMurs => geler(accorder(vide(brut(traits, id)), id));
/** Ajoute des traits à une maison. */
const ajouter = (m: PlanMurs, traits: readonly Trait[], id: Numeroteur): PlanMurs => {
  const g = brut(traits, id);
  return geler(accorder({ ...m, coins: [...m.coins, ...g.coins], murs: [...m.murs, ...g.murs] }, id, m));
};
const boucle = (...pts: [number, number][]): Trait[] => pts.map(([x, y], i) => [x, y, ...pts[(i + 1) % pts.length]!]);
const rect = (x0: number, y0: number, x1: number, y1: number): Trait[] => boucle([x0, y0], [x1, y0], [x1, y1], [x0, y1]);
const somme = (ps: readonly (readonly Vec[])[]): number => ps.reduce((s, c) => s + Math.abs(aire(c)), 0);
const salleEn = (m: PlanMurs, x: number, y: number) => m.salles.find((s) => dansPolygone(contourSalle(m, s), p(x, y)));

/** Ce qui doit être vrai après chaque changement. */
function verifier(m: PlanMurs, contexte = ''): void {
  const coins = new Map(m.coins.map((c) => [c.id, c]));
  const murs = m.murs.map((x) => ({ x, a: coins.get(x.a)!, b: coins.get(x.b)! }));
  const ids = [...m.coins, ...m.murs, ...m.salles, ...m.ouvertures].map((x) => x.id);
  expect(new Set(ids).size, contexte).toBe(ids.length);
  m.coins.forEach((c, i) => {
    for (const d of m.coins.slice(i + 1)) expect(distance(c, d), `coins ${contexte}`).toBeGreaterThan(0.05);
    for (const { x, a, b } of murs) if (x.a !== c.id && x.b !== c.id) expect(projeter(c, a, b).d, `coin sur un mur ${contexte}`).toBeGreaterThan(1e-9);
    expect(murs.some(({ x }) => x.a === c.id || x.b === c.id), contexte).toBe(true);
  });
  murs.forEach(({ a, b }, i) => {
    for (const n of murs.slice(i + 1)) {
      const cote = (q: Vec, r: Vec, v: Vec): number => (r.x - q.x) * (v.y - q.y) - (r.y - q.y) * (v.x - q.x);
      const e = 1e-7;
      const croise = cote(a, b, n.a) * cote(a, b, n.b) < -e && cote(n.a, n.b, a) * cote(n.a, n.b, b) < -e;
      expect(croise, `murs qui se croisent ${contexte}`).toBe(false);
    }
  });
  for (const s of m.salles) {
    const contour = contourSalle(m, s);
    const pieces = m.pieces.filter((q) => (q.salle ?? q.id) === s.id);
    if (s.cour) expect(pieces, contexte).toEqual([]);
    else {
      expect(pieces[0]!.id, contexte).toBe(s.id);
      for (const q of pieces) expect(estConvexe(q.contour), `pièce convexe ${contexte}`).toBe(true);
      expect(somme(pieces.map((q) => q.contour)), `surface ${contexte}`).toBeCloseTo(aire(contour), 3);
    }
  }
  const segments = segmentsMur(m);
  expect(segments.map((s) => s.murId).sort(), contexte).toEqual(m.murs.map((x) => x.id).sort());
  for (const s of segments) if (s.type === 'exterieur') {
    const salle = contourSalle(m, m.salles.find((x) => x.id === s.piece)!);
    const c = p((s.a.x + s.b.x) / 2, (s.a.y + s.b.y) / 2);
    expect(dansPolygone(salle, p(c.x - s.normale.x * 1e-4, c.y - s.normale.y * 1e-4)), `normale vers dehors ${contexte}`).toBe(true);
  }
}

describe('remettre le graphe d’aplomb', () => {
  it('relie les bouts, coupe en T et en croix, retire les doublons', () => {
    const id = compteur();
    const g = normaliserMurs(brut([...rect(0, 0, 6, 4), [3, 0.03, 3, 4], [-1, 2, 7, 2], [0, 0, 6, 0]], id), id);
    // Quatre angles, deux T, deux T et une croix au milieu, deux bouts dehors.
    expect(g.coins).toHaveLength(11);
    expect(g.murs).toHaveLength(14);
    // Le mur touché est resté droit : c'est la cloison qui est venue sur lui.
    expect(g.coins.filter((c) => Math.abs(c.x - 3) < 0.01).map((c) => c.y).sort()).toEqual([0, 2, 4]);
  });

  it('le plus long morceau garde l’identifiant, et les ouvertures suivent leur place', () => {
    const id = compteur();
    const g = brut([[0, 0, 10, 0], [7, 0, 7, 3]], id);
    const mur = g.murs[0]!.id;
    const o = (oid: string, surMur: number): Ouverture => ({ id: oid, type: 'porte', pieceId: '', cote: 0, position: 0, largeur: 1, murId: mur, surMur });
    const n = normaliserMurs({ ...g, ouvertures: [o('o1', 0.35), o('o2', 0.85)] }, id);
    expect(n.ouvertures[0]).toMatchObject({ murId: mur });
    expect(n.ouvertures[0]!.surMur).toBeCloseTo(0.5);
    expect(n.ouvertures[1]!.murId).not.toBe(mur);
    expect(n.ouvertures[1]!.surMur).toBeCloseTo(0.5);
    // On retire la cloison : les deux moitiés se recollent et tout revient.
    const r = normaliserMurs({ ...n, murs: n.murs.filter((m) => m.id !== g.murs[1]!.id) }, id);
    expect(r.murs).toHaveLength(1);
    expect(r.murs[0]!.id).toBe(mur);
    expect(r.ouvertures.map((x) => Math.round(x.surMur! * 100))).toEqual([35, 85]);
    expect(r.coins).toHaveLength(2);
  });

  it('ne recolle ni deux matériaux, ni un muret, ni un coin voulu', () => {
    const essai = (o: Trait[4], voulu = false) => {
      const id = compteur();
      const g = brut([[0, 0, 5, 0], [5, 0, 9, 0, o]], id);
      return normaliserMurs({ ...g, coins: g.coins.map((c) => (voulu && c.x === 5 ? { ...c, voulu: true as const } : c)) }, id).murs.length;
    };
    expect([essai(undefined), essai({ materiau: 'pierre' }), essai({ genre: 'muret' }), essai(undefined, true)]).toEqual([1, 2, 2, 2]);
  });

  it('un graphe d’aplomb ne change plus', () => {
    const m = batir([...rect(0, 0, 6, 4), [3, 0, 3, 4]]);
    const encore = normaliserMurs(m, compteur(900));
    expect(encore).toEqual({ coins: m.coins, murs: m.murs, ouvertures: [] });
  });

  it('sépare les groupes qui ne se touchent pas', () => {
    const id = compteur();
    const g = composantes(normaliserMurs(brut([[20, 0, 22, 0], ...rect(0, 0, 4, 4)], id), id));
    expect(g.map((x) => [x.coins.length, x.murs.length])).toEqual([[4, 4], [2, 1]]);
  });

  it('un pan va d’un vrai angle à l’autre, par-dessus les cloisons', () => {
    const m = batir([...rect(0, 0, 9, 4), [3, 0, 3, 4], [6, 0, 6, 4]]);
    const haut = segmentsMur(m).filter((s) => s.a.y === 0 && s.b.y === 0).map((s) => s.murId!);
    expect(haut).toHaveLength(3);
    for (const x of haut) expect(panDe(m, x).sort()).toEqual([...haut].sort());
    const coupe = { ...m, coins: m.coins.map((c) => (c.x === 3 && c.y === 0 ? { ...c, voulu: true as const } : c)) };
    expect(haut.map((x) => panDe(coupe, x).length).sort()).toEqual([1, 2, 2]);
  });
});

describe('formes fermées', () => {
  it.each<[string, Trait[], number, number, number]>([
    // nom, murs, salles, surface, pièces convexes
    ['carré', rect(0, 0, 4, 4), 1, 16, 1],
    ['en L', boucle([0, 0], [4, 0], [4, 5], [9, 5], [9, 9], [0, 9]), 1, 56, 2],
    ['en T', boucle([0, 0], [10, 0], [10, 4], [7, 4], [7, 9], [3, 9], [3, 4], [0, 4]), 1, 60, 2],
    ['en U', boucle([0, 0], [3, 0], [3, 5], [7, 5], [7, 0], [10, 0], [10, 8], [0, 8]), 1, 60, 3],
    ['de biais', boucle([0, 0], [5, 0], [9, 4], [6, 7], [5, 5], [0, 4]), 1, 0, 0],
    ['deux pièces', [...rect(0, 0, 8, 4), [5, 0, 5, 4]], 2, 32, 2],
    ['demi-cloison', [...rect(0, 0, 8, 4), [5, 0, 5, 2]], 1, 32, 1],
    ['ouverte', rect(0, 0, 4, 4).slice(1), 0, 0, 0],
    ['anneau relié', [...rect(0, 0, 9, 9), ...rect(3, 3, 6, 6), [0, 3, 3, 3]], 2, 81, 5],
    ['muret pour clôture', rect(0, 0, 4, 4).map((t, i): Trait => [t[0], t[1], t[2], t[3], i ? undefined : { genre: 'muret' }]), 0, 0, 0],
    ['halle', rect(0, 0, 4, 4).map((t): Trait => [t[0], t[1], t[2], t[3], { genre: 'poteaux' }]), 1, 16, 1],
  ])('%s', (_, traits, salles, surface, pieces) => {
    // Dans tous les sens, et de travers : le résultat ne dépend pas de la façon de tracer.
    for (const angle of [0, 0.4, 2]) for (const envers of [false, true]) {
      const t = traits.map(([a, b, c, d, o]): Trait => {
        const q = [[a, b], [c, d]].map(([x, y]) => [x! * Math.cos(angle) - y! * Math.sin(angle), x! * Math.sin(angle) + y! * Math.cos(angle)] as const);
        if (envers) q.reverse();
        return [...q[0]!, ...q[1]!, o];
      });
      const m = batir(envers ? t.reverse() : t);
      verifier(m);
      expect(m.salles).toHaveLength(salles);
      if (surface) expect(somme(m.pieces.map((x) => x.contour))).toBeCloseTo(surface, 6);
      if (pieces) expect(m.pieces).toHaveLength(pieces);
    }
  });

  it('coupe toujours dans le prolongement d’un mur', () => {
    const l = [p(0, 0), p(4, 0), p(5, 5), p(9, 6), p(9, 10), p(0, 9)];
    const morceaux = decouper(l);
    expect(morceaux).toHaveLength(2);
    const neuf = morceaux.flat().find((q) => !l.some((c) => distance(c, q) < 1e-6))!;
    const surProlongement = ([a, b]: Vec[]): boolean => Math.abs((b!.x - a!.x) * (neuf.y - a!.y) - (b!.y - a!.y) * (neuf.x - a!.x)) < 1e-6;
    expect([[l[1]!, l[2]!], [l[3]!, l[2]!]].some(surProlongement)).toBe(true);
  });

  it('un mur qui avance dans la pièce est une cloison des deux côtés ; un mur seul est libre', () => {
    const m = batir([...rect(0, 0, 8, 4), [5, 0, 5, 2], [8, 4, 12, 4], [9, 4, 9, 7, { genre: 'muret' }]]);
    const [salle] = m.salles;
    const types = segmentsMur(m).filter((s) => s.type !== 'exterieur').map(({ type, piece, autre, genre }) => ({ type, piece, autre, genre }));
    expect(types).toContainEqual({ type: 'cloison', piece: salle!.id, autre: salle!.id, genre: undefined });
    expect(types.filter((s) => s.type === 'libre')).toHaveLength(3);
    expect(types.filter((s) => s.genre === 'muret')).toEqual([{ type: 'libre', piece: '', autre: undefined, genre: 'muret' }]);
    expect(facesDe(m.coins, m.murs)).toHaveLength(1);
  });

  it('une cour n’a pas de pièce, et ses murs deviennent extérieurs', () => {
    const m = batir([...rect(0, 0, 8, 4), [5, 0, 5, 4]]);
    const cour = salleEn(m, 6, 2)!.id;
    const id = compteur(500);
    const n = accorder({ ...m, salles: m.salles.map((s) => (s.id === cour ? { ...s, cour: true as const } : s)) }, id);
    verifier(n);
    expect(n.pieces).toHaveLength(1);
    expect(segmentsMur(n).map((s) => s.type).sort()).toEqual([...Array(4).fill('exterieur'), ...Array(3).fill('libre')]);
    // Elle reste une cour quand on l'agrandit.
    const coin = (x: number) => n.coins.map((c) => (c.x === 8 ? { ...c, x } : c));
    expect(accorder({ ...n, coins: coin(11) }, id, n).salles.find((s) => s.id === cour)!.cour).toBe(true);
  });
});

describe('les salles gardent leur identité', () => {
  const peindre = (m: PlanMurs, x: number, y: number, sol: string): PlanMurs => {
    const s = salleEn(m, x, y)!.id;
    return accorder({ ...m, salles: m.salles.map((q) => (q.id === s ? { ...q, sol } : q)) }, compteur(800));
  };

  it('coupée en deux : la plus grande part garde l’identifiant, l’autre copie le sol', () => {
    const id = compteur();
    const m = peindre(batir(rect(0, 0, 9, 4), id), 1, 1, 'pierre');
    const n = ajouter(m, [[3, 0, 3, 4]], id);
    verifier(n);
    expect(salleEn(n, 6, 2)!.id).toBe(m.salles[0]!.id);
    expect(salleEn(n, 1, 2)!.id).not.toBe(m.salles[0]!.id);
    expect(n.salles.map((s) => s.sol)).toEqual(['pierre', 'pierre']);
  });

  it('réunies : la plus grande garde identifiant et sol', () => {
    const id = compteur();
    let m = batir([...rect(0, 0, 9, 4), [3, 0, 3, 4]], id);
    m = peindre(peindre(m, 1, 1, 'pierre'), 6, 1, 'bois');
    const grande = salleEn(m, 6, 1)!.id;
    const cloison = segmentsMur(m).find((s) => s.type === 'cloison')!.murId;
    const n = accorder({ ...m, murs: m.murs.filter((x) => x.id !== cloison) }, id, m);
    expect(n.salles).toMatchObject([{ id: grande, sol: 'bois' }]);
    expect(n.murs).toHaveLength(4);
  });

  it('un coin tiré très loin ne change pas l’identité', () => {
    const id = compteur();
    const m = batir([...rect(0, 0, 9, 4), [3, 0, 3, 4]], id);
    // La cloison file de x = 3 à x = 8,5 : la petite salle recouvre presque toute l'ancienne grande.
    const n = accorder({ ...m, coins: m.coins.map((c) => (c.x === 3 ? { ...c, x: 8.5 } : c)) }, id, m);
    verifier(n);
    expect([salleEn(n, 5, 2)!.id, salleEn(n, 8.8, 2)!.id]).toEqual([salleEn(m, 1, 2)!.id, salleEn(m, 6, 2)!.id]);
  });

  it('un toit sur poteaux n’a pas de sol, une pièce neuve est en terre battue', () => {
    const id = compteur();
    const m = batir(rect(0, 0, 5, 4), id);
    const n = ajouter(m, [[5, 0, 8, 0, { genre: 'poteaux' }], [8, 0, 8, 4, { genre: 'poteaux' }], [8, 4, 5, 4, { genre: 'poteaux' }]], id);
    expect([salleEn(n, 1, 1)!.sol, salleEn(n, 7, 1)!.sol]).toEqual(['terre_battue', SANS_SOL]);
  });
});

describe('murs au hasard', () => {
  it.each([1, 2, 3, 4, 5])('cent tracés, tirages et suppressions à la suite (série %i)', { timeout: 60000 }, (serie) => {
    const a = creerAlea(serie);
    for (let maison = 0; maison < 100; maison++) {
      const id = compteur();
      const demi = (): number => Math.round(a.entre(0, 12) * 2) / 2;
      const au = (): number => (a.chance(0.6) ? demi() : a.entre(0, 12));
      let m = batir(rect(0, 0, 4 + demi(), 4 + demi()), id);
      for (let k = 0; k < 6; k++) {
        const contexte = `série ${serie}, maison ${maison}, pas ${k}`;
        const quoi = a.suivant();
        if (quoi < 0.6 || m.murs.length < 5) m = ajouter(m, [[au(), au(), au(), au(), { genre: a.chance(0.15) ? 'muret' : undefined, materiau: a.choix(['bois', 'pierre']) }]], id);
        else if (quoi < 0.8) {
          const c = a.choix(m.coins);
          m = accorder({ ...m, coins: m.coins.map((x) => (x === c ? { ...x, x: x.x + a.entre(-1, 1), y: x.y + a.entre(-1, 1) } : x)) }, id, m);
        } else {
          const pan = new Set(panDe(m, a.choix(m.murs).id));
          m = accorder({ ...m, murs: m.murs.filter((x) => !pan.has(x.id)) }, id, m);
        }
        const mur = a.choix(m.murs);
        m = geler(accorder({ ...m, ouvertures: [...m.ouvertures, { id: `ouverture-${maison}-${k}`, type: 'porte', pieceId: '', cote: 0, position: 0, largeur: 0.9, murId: mur.id, surMur: a.suivant() }] }, id, m));
        verifier(m, contexte);
        const coins = new Map(m.coins.map((c) => [c.id, c]));
        for (const o of m.ouvertures) {
          if (!o.pieceId) continue;
          // Le côté calculé pour les lecteurs d'aujourd'hui désigne bien le même endroit.
          const x = m.murs.find((n) => n.id === o.murId)!;
          const [c, d] = [coins.get(x.a)!, coins.get(x.b)!];
          const q = m.pieces.find((n) => n.id === o.pieceId)!.contour;
          const [e, f] = [q[o.cote]!, q[(o.cote + 1) % q.length]!];
          expect(distance(p(c.x + (d.x - c.x) * o.surMur!, c.y + (d.y - c.y) * o.surMur!), p(e.x + (f.x - e.x) * o.position, e.y + (f.y - e.y) * o.position)), contexte).toBeLessThan(0.051);
        }
        for (const o of placerOuvertures(m)) expect(o.s - o.largeur / 2, contexte).toBeGreaterThan(0.31);
      }
    }
  });

  it('la découpe d’une salle la recouvre exactement, sans chevauchement', () => {
    const a = creerAlea(9);
    for (let k = 0; k < 300; k++) {
      // Une étoile : jamais croisée, souvent très creusée.
      const n = a.entier(4, 12);
      const c = Array.from({ length: n }, (_, i) => ({ x: Math.cos((i / n) * 6.283) * a.entre(1, 6), y: Math.sin((i / n) * 6.283) * a.entre(1, 6) })).map((q, i, l) => {
        const r = Math.hypot(q.x, q.y);
        return { x: Math.cos((i / l.length) * 6.283) * r, y: Math.sin((i / l.length) * 6.283) * r };
      });
      const m = decouper(c);
      expect(m.every(estConvexe), `étoile ${k}`).toBe(true);
      expect(somme(m), `étoile ${k}`).toBeCloseTo(Math.abs(aire(c)), 6);
      for (const q of m) expect(dansPolygone(c, centreDeGravite([q])), `étoile ${k}`).toBe(true);
    }
  });

  it('contourNet garde un coin voulu et un vrai angle', () => {
    const coins = [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 2, y: 0 }, { id: 'c', x: 4, y: 0, voulu: true as const }, { id: 'd', x: 6, y: 0 }, { id: 'e', x: 6, y: 4 }];
    expect(contourNet(coins).map((c) => c.id)).toEqual(['a', 'c', 'd', 'e']);
  });
});
