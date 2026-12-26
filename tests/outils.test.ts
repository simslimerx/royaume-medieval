import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Env, ObjetScene } from '../src/rendu/contrat';
import { envPourHeure } from '../src/rendu/env';
import { DESSINS } from '../src/rendu/outils/dessins';
import { OBJETS_A_PART, OUTILS, QUALITES, type QualiteOutil, TYPES_OUTILS, type TypeOutil, creerMeuleAffuter, creerOutil, creerTrousse, garnirRatelier, iconeOutil, matiereDe } from '../src/rendu/outils';
import { palier } from '../src/rendu/outils/matieres';

/** Contexte factice : relève les gestes, refuse les nombres invalides. */
function gestes(o: readonly ObjetScene[], env: Env): string {
  return releve((ctx) => { for (const x of o) { x.dessinerOmbre?.(ctx, env); x.dessiner(ctx, env); } });
}
function releve(dessin: (ctx: CanvasRenderingContext2D) => void): string {
  const journal: string[] = [];
  const pile: number[] = [];
  const cible: Record<string, unknown> = { canvas: { width: 100, height: 100 }, globalAlpha: 1, getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }), save: () => void pile.push(1), restore: () => void pile.pop() };
  const degrade = { addColorStop: () => undefined, setTransform: () => undefined };
  const ctx = new Proxy(cible, {
    get: (c, cle: string) => cle in c ? c[cle] : (...args: unknown[]) => {
      for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`${cle} : ${args.join()}`);
      journal.push(`${cle}(${args.map((a) => (typeof a === 'number' ? a.toFixed(3) : typeof a)).join()})`);
      return /Gradient|Pattern/.test(cle) ? degrade : undefined;
    },
    set: (c, cle: string, val) => { c[cle] = val; if (typeof val === 'string') journal.push(`${cle}=${val}`); return true; },
  }) as unknown as CanvasRenderingContext2D;
  dessin(ctx);
  expect(pile).toHaveLength(0);
  return journal.join('|');
}
const jour = envPourHeure(14, { pxParM: 90, temps: 0 });
const nuit = envPourHeure(23, { pxParM: 90, temps: 0 });
const cinq = OUTILS.map((type) => ({ type, qualite: 'fer' as const }));

/** Toile factice : tout y est permis, rien n'y est peint, mais les nombres sont vérifiés. */
let icone = '';
class Toile {
  constructor(public width: number, public height: number) {}
  getContext(): CanvasRenderingContext2D {
    return new Proxy({ canvas: this, globalAlpha: 1 } as Record<string, unknown>, {
      get: (c, cle: string) => cle in c ? c[cle] : (...args: unknown[]) => {
        for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`${cle} : ${args.join()}`);
        icone += cle + args.map((a) => (typeof a === 'number' ? a.toFixed(3) : '')).join();
        if (cle === 'getTransform') return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
        if (/ImageData/.test(cle)) return { data: new Uint8ClampedArray(this.width * this.height * 4), width: this.width, height: this.height };
        return /Gradient|Pattern/.test(cle) ? { addColorStop: () => undefined, setTransform: () => undefined } : undefined;
      },
      set: (c, cle: string, val) => { c[cle] = val; if (typeof val === 'string') icone += val; return true; },
    }) as unknown as CanvasRenderingContext2D;
  }
}
beforeAll(() => {
  vi.stubGlobal('OffscreenCanvas', Toile);
  vi.stubGlobal('DOMMatrix', class {});
});
afterAll(() => void vi.unstubAllGlobals());

describe('outils', () => {
  it('tient en cinq outils et six objets à part', () => {
    expect(OUTILS).toEqual(['hache', 'pelle', 'faux', 'pioche', 'marteau']);
    expect(TYPES_OUTILS).toHaveLength(OUTILS.length + OBJETS_A_PART.length);
  });

  it.each(TYPES_OUTILS.map((t) => [t]))('%s : toutes qualités, usures et présentations se dessinent', (type: TypeOutil) => {
    for (const q of QUALITES) for (const usure of [0, 0.3, 0.6, 1]) for (const presentation of ['pose', 'appuye'] as const) for (const env of [jour, nuit]) {
      expect(gestes(creerOutil(type, q, { presentation, usure, graine: 7 }), env).length).toBeGreaterThan(200);
    }
    const g = (graine: number): string => gestes(creerOutil(type, 'fer', { usure: 1, graine }), jour);
    expect(g(7)).toBe(g(7));
  }, 60_000);

  it('montre la qualité et l’usure', () => {
    for (const type of TYPES_OUTILS) {
      const vus = new Set(QUALITES.map((q: QualiteOutil) => gestes(creerOutil(type, q), jour)));
      expect(vus.size).toBe(new Set(QUALITES.map((q) => matiereDe(type, q))).size);
    }
    for (const type of OUTILS) expect(new Set([0, 0.3, 0.6, 1].map((usure) => gestes(creerOutil(type, 'fer', { usure }), jour))).size).toBe(4);
    expect([0, 0.19, 0.2, 0.5, 0.85, 1].map(palier)).toEqual([0, 0, 1, 2, 3, 3]);
  }, 60_000);

  it('fait en bronze ce qui ne se trempe pas', () => {
    for (const type of OUTILS) expect(matiereDe(type, 'acier')).toBe('acier');
    expect(matiereDe('seau', 'acier')).toBe('bronze');
    expect(matiereDe('araire', 'acier')).toBe('acier');
  });

  it('va dehors par défaut, dans une pièce sur demande', () => {
    expect(creerOutil('hache', 'fer')[0]!.couche).toBe('exterieurBas');
    for (const type of TYPES_OUTILS) expect(creerOutil(type, 'fer', { couche: 'meuble' }).every((o) => o.couche === 'meuble')).toBe(true);
  });

  it('garnit le râtelier selon la liste', () => {
    const g = (l: Parameters<typeof garnirRatelier>[0]): string => gestes(garnirRatelier(l, { graine: 3 }), jour);
    const vide = g([]);
    expect(g(cinq).length).toBeGreaterThan(vide.length);
    expect(g(cinq)).not.toBe(g(cinq.slice(1)));
    // L'araire et la selle ne se pendent pas.
    expect(g([{ type: 'araire', qualite: 'fer' }, { type: 'selle', qualite: 'fer' }])).toBe(vide);
    expect(g(Array.from({ length: 40 }, () => cinq[0]!))).toBe(g(Array.from({ length: 12 }, () => cinq[0]!)));
    expect(garnirRatelier(cinq)[0]!.couche).toBe('meuble');
  });

  it('peint l’icône de chaque outil, de jour et de nuit, neuf ou usé', () => {
    for (const type of TYPES_OUTILS) for (const q of QUALITES) for (const [taille, nuit, usure] of [[32, 0, 0], [96, 1, 1]] as const) {
      const peindre = (): string => { icone = ''; releve((ctx) => iconeOutil(type, q)(ctx, taille, { x: 4, y: 6, nuit, usure })); return icone; };
      const a = peindre();
      expect(a.length).toBeGreaterThan(500);
      expect(peindre()).toBe(a);
    }
  }, 60_000);

  it('étale la trousse et dresse la meule', () => {
    for (const env of [jour, nuit]) {
      expect(gestes(creerTrousse(), env).length).toBeGreaterThan(gestes(creerTrousse({ outils: [] }), env).length);
      expect(gestes(creerMeuleAffuter({ graine: 2 }), env).length).toBeGreaterThan(200);
      expect(gestes(creerMeuleAffuter({ graine: 2, modele: 1 }), env)).not.toBe(gestes(creerMeuleAffuter({ graine: 2 }), env));
    }
  }, 60_000);

  it('dit juste l’encombrement', () => {
    for (const f of Object.values(DESSINS)) for (const [x0, y0, x1, y1] of [f.boite, f.boiteCourte]) {
      expect(x1).toBeGreaterThan(x0);
      expect(y1).toBeGreaterThan(y0);
    }
  });
});
