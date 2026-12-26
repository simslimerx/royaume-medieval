import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour } from '../src/carte/saisons';
import { ficheExterieur } from '../src/donnees/exterieur';
import { SOLS } from '../src/donnees/materiaux';
import type { Masque, TracePose } from '../src/jeu/contrat';
import { enregistrerOmbre } from '../src/jeu/moteur/enregistreur';
import type { ObjetScene } from '../src/rendu/contrat';
import { envPourHeure } from '../src/rendu/env';
import { type MorceauBati, cleBati, creerBattant, creerPont, creerTrace, partPortail } from '../src/rendu/exterieur';
import { faites, manques } from '../src/rendu/exterieur/au-metre';
import { creerDallages } from '../src/rendu/exterieur/dallages';
import type { Troncon } from '../src/simulation/ouvrages';
import { type Voulu, familleDe, pontVoulu, traceVoulue } from '../src/simulation/troncons';

let journal: string[] = [];
const noter = (cle: string, args: unknown[]): void => {
  for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`${cle} : nombre invalide`);
  journal.push(`${cle}(${args.map((a) => (typeof a === 'number' ? a.toFixed(3) : typeof a === 'string' ? a : '·')).join()})`);
};
class Chemin {
  constructor() {
    return new Proxy(this, { get: (_, cle: string) => (...args: unknown[]) => noter(cle, args) });
  }
}
function contexte(): CanvasRenderingContext2D {
  const px = 40;
  const base: Record<string, unknown> = {
    canvas: { width: 1200, height: 1200 }, globalAlpha: 1,
    getTransform: () => ({ a: px, b: 0, c: 0, d: px, e: 200, f: 200, inverse: () => ({ a: 1 / px, b: 0, c: 0, d: 1 / px, e: -200 / px, f: -200 / px }) }),
    createLinearGradient: () => ({ addColorStop: () => undefined }), createRadialGradient: () => ({ addColorStop: () => undefined }),
    createPattern: () => ({ setTransform: () => undefined }),
    getImageData: (_x: number, _y: number, l: number, h: number) => ({ data: new Uint8ClampedArray(l * h * 4) }),
  };
  return new Proxy(base, { get: (c, cle: string) => (cle in c ? c[cle] : (...a: unknown[]) => noter(cle, a)), set: (c, cle: string, v) => ((c[cle] = v), true) }) as unknown as CanvasRenderingContext2D;
}
const dessin = (objets: readonly ObjetScene[], hiver = false): string[] => {
  const ctx = contexte();
  const env = envPourHeure(hiver ? 23 : 14, { pxParM: 40, ...(hiver ? { climat: climatPour(41) } : {}) });
  // Certains chemins se préparent au premier dessin.
  for (let i = 0; i < 2; i++) {
    journal = [];
    for (const o of objets) o.dessiner(ctx, env);
  }
  return journal;
};
const ombre = (objets: readonly ObjetScene[]): number => {
  const { maillage, tampons } = enregistrerOmbre(objets, envPourHeure(15));
  return (maillage?.sommets.length ?? 0) + tampons.length;
};

/** Les `m` premiers mètres sont faits, comme les règles les rendent. */
const avance = (voulus: readonly Voulu[], m: number, etat: 'fait' | 'pousse' = 'fait'): MorceauBati[] => voulus.flatMap((v) => {
  const l = Math.hypot(v.b.x - v.a.x, v.b.y - v.a.y);
  const q = Math.max(0, Math.min(l, m));
  m -= l;
  const famille = familleDe(v.cle);
  if (famille === 'portail') return [{ famille, a: v.a, b: v.b, de: v.de, etat: q >= l ? 'fait' : q > 0 ? 'en_cours' : 'a_faire', part: q / l }];
  const at = (t: number) => ({ x: v.a.x + ((v.b.x - v.a.x) * t) / l, y: v.a.y + ((v.b.y - v.a.y) * t) / l });
  const n = q >= l ? l : Math.floor(q);
  const fin = Math.min(l, q > n ? n + 1 : n);
  return ([[0, n, etat, etat === 'fait' ? 1 : 0.4], [n, fin, 'en_cours', q - n], [fin, l, 'a_faire', 0]] as const).filter(([a, b]) => b > a).map(([a, b, e, part]) => ({ famille, a: at(a), b: at(b), de: v.de + a, etat: e, part }));
});

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => contexte() }) });
  vi.stubGlobal('DOMMatrix', class {});
  vi.stubGlobal('Path2D', Chemin);
});
afterAll(() => {
  vi.unstubAllGlobals();
});

describe('ce qui se bâtit au mètre', () => {
  it('prend les tronçons des règles tels quels', () => {
    const t: Troncon = { famille: 'trace', type: 'palissade', a: { x: 0, y: 0 }, b: { x: 1, y: 0 }, de: 0, etat: 'fait', part: 1 };
    const m: MorceauBati = t;
    expect(cleBati([m])).not.toBe('');
    expect(cleBati(null)).toBe('');
  });
  it('la clé ne change que par quarts de morceau', () => {
    const [v] = pontVoulu({ id: 'p', a: { x: 0, y: 0 }, b: { x: 5, y: 0 }, largeur: 2, sol: 'gravier', graine: 1 });
    const cles = Array.from({ length: 100 }, (_, i) => cleBati(avance([v!], 2 + i / 100)));
    expect(new Set(cles).size).toBeLessThanOrEqual(5);
  });
  it('le morceau en cours part de ce qui est déjà fait, d’un côté ou de l’autre', () => {
    const m = (de: number, l: number, etat: MorceauBati['etat'], part: number): MorceauBati => ({ famille: 'pont', a: { x: 0, y: 0 }, b: { x: l, y: 0 }, de, etat, part });
    expect(faites([m(0, 2, 'fait', 1), m(2, 1, 'en_cours', 0.5), m(3, 2, 'a_faire', 0)], ['pont'])).toEqual([{ de: 0, a: 2.5 }]);
    expect(faites([m(0, 2, 'a_faire', 0), m(2, 1, 'en_cours', 0.5), m(3, 2, 'fait', 1)], ['pont'])).toEqual([{ de: 2.5, a: 5 }]);
    expect(manques([{ de: 1, a: 2 }], 5)).toEqual([{ de: 0, a: 1 }, { de: 2, a: 5 }]);
  });
  it('clôtures, haies et portails, à tous les stades, ouvertes ou en boucle', () => {
    for (const type of ['cloture_piquets', 'muret_pierre', 'haie', 'palissade', 'cloture_tressee', 'grille_fer']) for (const ferme of [false, true]) for (let modele = 0; modele < ficheExterieur(type)!.modeles.length; modele++) {
      const t: TracePose = { id: 't', type, trace: [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 5 }], modele, graine: 5, ferme, portails: [{ id: 'p', ou: 3, largeur: 1.6, modele: 1 }] };
      const o = { graine: 5, modele, ferme, portails: t.portails };
      for (const m of [0, 1.5, 3, 4.2, 8]) {
        const bati = avance(traceVoulue(t), m, type === 'haie' && m > 4 ? 'pousse' : 'fait');
        const objets = creerTrace(type, t.trace, { ...o, bati });
        expect(dessin(objets).length).toBeGreaterThan(5);
        dessin(objets, true);
        expect(ombre(objets) > 0, `${type} ${m}`).toBe(m > 0);
      }
      // Sans chantier, rien ne change.
      if (!modele) expect(dessin(creerTrace(type, t.trace, { ...o, bati: null })).join('\n') === dessin(creerTrace(type, t.trace, o)).join('\n')).toBe(true);
    }
  }, 120_000);
  it('un portail : les poteaux, puis les vantaux', () => {
    const c = { type: 'palissade', modele: 0, graine: 5 };
    const tailles = [0.1, 0.5, 0.8, 1].map((p) => ombre([creerBattant(c, 0, { x: 0, y: 0 }, { x: 2, y: 0 }, { ouverture: 0 }, p)]));
    expect(tailles[0]).toBe(0);
    expect(tailles[1]).toBeGreaterThan(0);
    expect(tailles[2]).toBeGreaterThan(tailles[1]!);
    expect(tailles[3]).toBe(tailles[2]);
    const t: TracePose = { id: 't', type: 'palissade', trace: [{ x: 0, y: 0 }, { x: 8, y: 0 }], modele: 0, graine: 1, ferme: false, portails: [{ id: 'p', ou: 4, largeur: 2, modele: 0 }] };
    expect([0, 4, 8].map((m) => partPortail(avance(traceVoulue(t), m), t.portails![0]!))).toEqual([0, 0.5, 1]);
    expect(partPortail(null, t.portails![0]!)).toBe(1);
  });
  it('les ponts, sur tous les sols, jusqu’au dernier mètre', () => {
    for (const sol of Object.keys(SOLS)) {
      const p = { id: 'p', a: { x: 0, y: 0 }, b: { x: 6, y: 2 }, largeur: 1.5, sol, graine: 3 };
      for (const m of [0, 2.4, 6.4, 9, 12.4]) {
        const o = creerPont(p, { bati: avance(pontVoulu(p), m) });
        dessin(o);
        dessin(o, true);
        expect(ombre(o) > 0, `${sol} ${m}`).toBe(m > 7);
      }
    }
  }, 60_000);
  it('les sols : posés et prévus ; sans rien de prévu, le dessin de toujours', () => {
    const masque = (x0: number, x1: number): Masque => ({ largeur: 30, hauteur: 12, lignes: Array.from({ length: 12 }, (_, y) => (y > 3 && y < 8 ? [x0, x1] : [])) });
    for (const sol of Object.keys(SOLS)) for (const hiver of [false, true]) {
      const pose = { sol, graine: 4, cases: masque(2, 12) };
      const prevu = { sol, graine: 4, cases: masque(12, 24), prevu: true as const };
      const [seul, deux, rien] = [[pose], [pose, prevu], [prevu]].map((l) => dessin(creerDallages(l), hiver).length) as [number, number, number];
      expect(rien).toBeGreaterThan(20);
      expect(deux).toBeGreaterThan(seul);
    }
    // Un ancien sol reste sous le tracé du nouveau.
    expect(dessin(creerDallages([{ sol: 'gravier', graine: 4, cases: masque(2, 12) }, { sol: 'paves', graine: 4, cases: masque(2, 12), prevu: true }])).length).toBeGreaterThan(20);
  }, 60_000);
});
