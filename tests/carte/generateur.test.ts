import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  COTE_CARTE, COTE_DEPART, EAUX, ESSENCES, ROCHES, SOLS, TYPES_LIEU, constructible, distanceDepart, distanceEau, genererCarte, lieuEn, resumerZone, solEn,
  type Carte, type TailleCarte,
} from '../../src/carte';
import { fabriquer, type Fabrication } from '../../src/carte/generateur';
import { angleDe, cosinus, sinus } from '../../src/carte/outils';
import { BANDE_DEPART } from '../../src/carte/sauvages';
import { ressource } from './ressource';
import { S, TAILLES, abords, rayonDe, sauvagesAutour, seCoupent } from './outils-carte';

// Des dizaines de pays à fabriquer : large délai, pour une machine chargée.
vi.setConfig({ testTimeout: 60_000 });

const empreinte = (c: Carte): string => {
  const h = createHash('sha256');
  for (const t of [c.sols, c.eaux, c.relief, c.varietes]) h.update(t);
  // Les sauvages comptent aussi : l'état du jeu retient par leur identifiant ceux qu'on a enlevés.
  const { x, y } = c.depart;
  const sauvages = [...sauvagesAutour(c, 0, 0, 200, 200), ...sauvagesAutour(c, x, y, x + COTE_DEPART, y + COTE_DEPART)];
  return h.update(JSON.stringify([c.depart, c.lieux, c.gisements, sauvages])).digest('hex').slice(0, 16);
};
const NOMBRE_GRAINES: Record<TailleCarte, number> = { petite: 40, moyenne: 10, grande: 4, immense: 2 };
const cartes = new Map<TailleCarte, Fabrication[]>();
/** Les pays d'essai, fabriqués une seule fois. */
const lot = (taille: TailleCarte): Fabrication[] => {
  if (!cartes.has(taille)) cartes.set(taille, Array.from({ length: NOMBRE_GRAINES[taille] }, (_, k) => fabriquer(k * 37 + 1, taille)));
  return cartes.get(taille)!;
};

describe('reproductible', () => {
  /**
   * Sommes de contrôle : si l'une change, les parties enregistrées changeraient de pays.
   * Remonter alors VERSION_GENERATEUR (contrat) avant d'écrire la nouvelle valeur ici.
   */
  it.each([
    [1, 'petite', '318cecdf1d60a61c'],
    [2, 'moyenne', '5d9c63f12ee1e7eb'],
    [3, 'grande', '381c2279878dd426'],
  ] as const)('graine %i, %s', (graine, taille, attendue) => {
    const carte = genererCarte(graine, taille);
    expect(empreinte(genererCarte(graine, taille))).toBe(empreinte(carte));
    expect(empreinte(carte)).toBe(attendue);
  });

  it('ne se sert que de calculs identiques d’un navigateur à l’autre', () => {
    const dossier = new URL('../../src/carte/', import.meta.url);
    for (const f of readdirSync(dossier)) {
      const code = readFileSync(new URL(f, dossier), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '');
      expect(code, f).not.toMatch(/Math\.(random|sin|cos|tan|atan2?|asin|acos|pow|exp|log\w*|hypot|cbrt|sinh|cosh|tanh)\b|\*\*|Date/);
    }
  });

  it('deux graines donnent deux pays', () => {
    const vues = new Set(lot('petite').map((f) => createHash('sha256').update(f.carte.sols).digest('hex')));
    expect(vues.size).toBe(NOMBRE_GRAINES.petite);
  });

  it('cosinus, sinus et angle maison sont justes', () => {
    for (let a = -9; a < 9; a += 0.07) {
      expect(cosinus(a)).toBeCloseTo(Math.cos(a), 5);
      expect(sinus(a)).toBeCloseTo(Math.sin(a), 5);
      expect(angleDe(Math.cos(a), Math.sin(a))).toBeCloseTo(Math.atan2(Math.sin(a), Math.cos(a)), 3);
    }
  });
});

describe.each(TAILLES)('carte %s', (taille) => {
  it('tableaux cohérents', () => {
    for (const { carte: c } of lot(taille)) {
      expect(c.cote).toBe(COTE_CARTE[taille]);
      let faux = 0;
      for (let i = 0; i < c.cote * c.cote; i++) {
        const s = SOLS[c.sols[i]!];
        if ((s === 'eau') !== c.eaux[i]! > 0 || c.eaux[i]! >= EAUX.length) faux++;
        const max = s === 'foret' ? ESSENCES.length : s === 'montagne' ? ROCHES.length : 1;
        if (c.varietes[i]! >= max) faux++;
      }
      expect(faux).toBe(0);
      for (const t of [c.sols, c.eaux, c.relief, c.varietes]) expect(t.length).toBe(c.cote * c.cote);
    }
  });

  it('le terrain de départ est constructible, dégagé, et entouré de bois, de pierre et de plaine', () => {
    for (const { carte: c } of lot(taille)) {
      const { x, y } = c.depart;
      expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true);
      for (let j = 0; j < COTE_DEPART; j++) for (let i = 0; i < COTE_DEPART; i++) if (!constructible(c, x + i, y + j)) throw new Error(`graine ${c.graine} : départ bouché`);
      expect(Math.abs(x + 20 - c.cote / 2) + Math.abs(y + 20 - c.cote / 2)).toBeLessThan(c.cote * 0.42);
      const a = abords(c);
      const ou = `graine ${c.graine}`;
      expect(a.foret, ou).toBeGreaterThan(350);
      expect(a.arbres, ou).toBeGreaterThan(15);
      expect(a.rochers, ou).toBeGreaterThanOrEqual(5);
      expect(a.plaineLibre, ou).toBeGreaterThan(2500);
    }
  });

  it('de quoi se servir chez soi : quelques arbres et pierres au bord du terrain, le milieu tout nu', () => {
    for (const { carte: c } of lot(taille)) {
      const { x, y } = c.depart;
      const ou = `graine ${c.graine}`;
      const chezMoi = sauvagesAutour(c, x, y, x + COTE_DEPART, y + COTE_DEPART).filter((s) => distanceDepart(c, s.x, s.y) === 0);
      const des = (sorte: string) => chezMoi.filter((s) => s.sorte === sorte);
      expect(des('arbre').length, ou).toBeGreaterThanOrEqual(6);
      expect(des('arbre').length, ou).toBeLessThanOrEqual(10);
      expect(des('buisson').length, ou).toBeGreaterThanOrEqual(1);
      expect(des('rocher').length, ou).toBeGreaterThanOrEqual(3);
      expect(des('rocher').length, ou).toBeLessThanOrEqual(5);
      // Feuillage compris, rien ne dépasse dans le carré central de 27 m.
      for (const s of chezMoi) expect(Math.min(s.x - x, s.y - y, x + COTE_DEPART - s.x, y + COTE_DEPART - s.y) + rayonDe(s), `${ou} ${s.type}`).toBeLessThanOrEqual(BANDE_DEPART + 1e-9);
      // Pas tous dans le même coin.
      const etendue = Math.max(...des('arbre').flatMap((a) => des('arbre').map((b) => Math.hypot(a.x - b.x, a.y - b.y))));
      expect(etendue, ou).toBeGreaterThan(18);
    }
  });

  it('de quoi ramasser à moins de 40 m : un pré, des buissons, un bois ou un coteau, et la rive ou le marais', () => {
    for (const { carte: c } of lot(taille)) {
      const { x, y } = c.depart;
      const ou = `graine ${c.graine}`;
      const n = { plaine: 0, foret: 0, coteau: 0, humide: 0, rive: 0, montagne: 0, eau: 0 };
      for (let j = Math.max(0, y - 40); j < Math.min(c.cote, y + 80); j++) {
        for (let i = Math.max(0, x - 40); i < Math.min(c.cote, x + 80); i++) {
          const d = distanceDepart(c, i + 0.5, j + 0.5);
          if (d > 0 && d < 40) n[solEn(c, i, j)]++;
        }
      }
      expect(n.plaine, ou).toBeGreaterThan(2000);
      expect(n.foret + n.coteau, ou).toBeGreaterThan(500);
      if (c.sols.includes(S('eau'))) expect(n.rive, ou).toBeGreaterThanOrEqual(55);
      else expect(n.humide, ou).toBeGreaterThan(150);
      const buissons = sauvagesAutour(c, x - 40, y - 40, x + 80, y + 80).filter((s) => s.type === 'buisson' && distanceDepart(c, s.x, s.y) > 0 && distanceDepart(c, s.x, s.y) < 40);
      expect(buissons.length, ou).toBeGreaterThanOrEqual(4);
    }
  });

  it('l’eau, quand il y en a, est à portée du départ', () => {
    for (const { carte: c } of lot(taille)) {
      if (!c.sols.includes(S('eau'))) continue;
      expect(distanceEau(c, c.depart.x + 20, c.depart.y + 20), `graine ${c.graine}`).toBeLessThan(taille === 'petite' ? 120 : 250);
    }
  });

  it('les rivières descendent sans remonter ni se couper', () => {
    for (const { carte: c, pays } of lot(taille)) {
      const segments: { r: number; k: number; a: { x: number; y: number }; b: { x: number; y: number } }[] = [];
      for (const [q, r] of pays.rivieres.entries()) {
        for (let k = 1; k < r.niveaux.length; k++) if (r.niveaux[k]! > r.niveaux[k - 1]! + 1e-6) throw new Error(`graine ${c.graine} : la rivière remonte`);
        expect(r.niveaux[0]!).toBeGreaterThan(r.niveaux[r.niveaux.length - 1]!);
        expect(solEn(c, r.xs[0]!, r.ys[0]!)).toBe('eau');
        for (let k = 0; k + 3 < r.xs.length; k += 3) segments.push({ r: q, k, a: { x: r.xs[k]!, y: r.ys[k]! }, b: { x: r.xs[k + 3]!, y: r.ys[k + 3]! } });
      }
      for (let i = 0; i < segments.length; i++) {
        for (let j = i + 2; j < segments.length; j++) {
          const [s, t] = [segments[i]!, segments[j]!];
          if (Math.abs(s.a.x - t.a.x) > 7 || Math.abs(s.a.y - t.a.y) > 7) continue;
          // Au confluent, l'affluent touche sa rivière : on ignore ses derniers mètres.
          if (s.r !== t.r && t.k > pays.rivieres[t.r]!.xs.length - 16) continue;
          if (seCoupent(s.a, s.b, t.a, t.b)) throw new Error(`graine ${c.graine} : lits croisés en ${s.a.x}, ${s.a.y}`);
        }
      }
    }
  });

  it('gisements selon le sol', () => {
    for (const { carte: c } of lot(taille)) {
      const trouves = new Set<string>();
      for (const g of c.gisements) {
        const sol = solEn(c, g.x, g.y);
        expect(['montagne', 'rive', 'humide']).toContain(sol);
        expect(ressource(g.ressource), g.ressource).toBeDefined();
        if (sol === 'montagne') expect(ressource(g.ressource)!.terrain).toBe('montagne');
        else expect(['argile', 'sable', 'sel']).toContain(g.ressource);
        expect(g.richesse).toBeGreaterThan(0);
        expect(g.richesse).toBeLessThanOrEqual(1);
        trouves.add(g.ressource);
      }
      for (const r of ['pierre', 'fer', 'charbon', 'cuivre']) expect(trouves, `graine ${c.graine}`).toContain(r);
      expect(trouves, `graine ${c.graine}`).toContain('argile');
    }
  });

  it('lieux espacés, bien placés, loin du départ', () => {
    const [min, max] = { petite: [4, 6], moyenne: [10, 16], grande: [25, 40], immense: [73, 110] }[taille] as [number, number];
    for (const { carte: c } of lot(taille)) {
      expect(c.lieux.length, `graine ${c.graine}`).toBeGreaterThanOrEqual(min);
      expect(c.lieux.length).toBeLessThanOrEqual(max);
      expect(new Set(c.lieux.map((l) => l.id)).size).toBe(c.lieux.length);
      for (const l of c.lieux) {
        expect(TYPES_LIEU).toContain(l.type);
        expect(distanceDepart(c, l.x, l.y)).toBeGreaterThan(l.rayon + 10);
        expect(lieuEn(c, l.x, l.y)).toBe(l);
        if (l.type === 'cascade' || l.type === 'vieux_pont') expect(c.eaux[Math.floor(l.y) * c.cote + Math.floor(l.x)]).toBe(EAUX.indexOf('riviere'));
        else expect(solEn(c, l.x, l.y)).not.toBe('eau');
        for (const m of c.lieux) if (m !== l) expect(Math.hypot(l.x - m.x, l.y - m.y)).toBeGreaterThan(l.rayon + m.rayon + 5);
      }
    }
  });
});

it('à l’angle 0 une cascade tombe vers le bas de l’écran et un pont se traverse de gauche à droite', () => {
  let vus = 0;
  for (const { carte: c, pays } of lot('moyenne')) {
    for (const l of c.lieux) {
      if (l.type !== 'cascade' && l.type !== 'vieux_pont') continue;
      for (const r of pays.rivieres) {
        const k = r.xs.findIndex((x, i) => x === l.x && r.ys[i] === l.y);
        if (k < 5 || k + 5 >= r.xs.length) continue;
        const [dx, dy] = [r.xs[k + 5]! - r.xs[k - 5]!, r.ys[k + 5]! - r.ys[k - 5]!];
        const n = Math.hypot(dx, dy);
        // Le courant dans le repère du dessin : (0, 1) pour la cascade, (0, ±1) pour le pont.
        const v = (-dx * Math.sin(l.angle) + dy * Math.cos(l.angle)) / n;
        expect(l.type === 'cascade' ? v : Math.abs(v)).toBeGreaterThan(0.99);
        vus++;
        break;
      }
    }
  }
  expect(vus).toBeGreaterThan(12);
});

describe('variété des pays', () => {
  it('toutes les eaux, et parfois aucune', () => {
    const vues = new Set<number>();
    let sec = 0;
    for (const { carte: c } of lot('petite')) {
      const ici = new Set(c.eaux);
      ici.forEach((e) => vues.add(e));
      if (ici.size === 1) sec++;
    }
    expect([...vues].sort()).toEqual([0, 1, 2, 3]);
    expect(sec).toBeGreaterThan(0);
    expect(sec).toBeLessThan(15);
  });

  it('toutes les essences et toutes les roches se rencontrent ; la vieille forêt reste rare', () => {
    const essences = new Array<number>(ESSENCES.length).fill(0);
    const roches = new Array<number>(ROCHES.length).fill(0);
    for (const { carte: c } of [...lot('moyenne'), ...lot('grande')]) {
      for (let i = 0; i < c.sols.length; i++) {
        if (c.sols[i] === S('foret')) essences[c.varietes[i]!]!++;
        else if (c.sols[i] === S('montagne')) roches[c.varietes[i]!]!++;
      }
    }
    const total = essences.reduce((a, b) => a + b);
    for (const e of essences) expect(e / total).toBeGreaterThan(0.03);
    expect(essences[ESSENCES.indexOf('vieille_foret')]! / total).toBeLessThan(0.2);
    for (const r of roches) expect(r).toBeGreaterThan(0);
  });
});

it('résumé d’une zone', () => {
  const c = genererCarte(1, 'petite');
  const i = c.depart.y * c.cote + c.depart.x;
  const r = resumerZone(c, [i, i + 1, -4]);
  expect(r).toMatchObject({ cases: 2, constructibles: 2, distanceDepart: 0 });
  expect(r.sols.plaine).toBe(2);
  expect(r.distanceEau).toBe(Math.min(distanceEau(c, c.depart.x, c.depart.y), distanceEau(c, c.depart.x + 1, c.depart.y)));
  expect(constructible(c, -1, 5)).toBe(false);
});
