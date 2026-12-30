import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PLANS } from '../../src/donnees/plans';
import type { PlanMaison } from '../../src/modele/plan';
import { creerMaisonEnChantier } from '../../src/rendu/chantiers';
import { type AVenir, coucher, devantOuverture, empriseCouchee } from '../../src/rendu/chantiers/reperes';
import { contient } from '../../src/modele/geometrie';
import { noeudsMur, placerOuvertures, segmentsMur } from '../../src/modele/plan';
import { tracerMurs } from '../../src/rendu/maison/murs';
import { FENETRES, OUVERTURES } from '../../src/donnees/ouvertures';
import { enregistrerOmbre } from '../../src/jeu/moteur/enregistreur';
import type { ObjetScene } from '../../src/rendu/contrat';
import { envPourHeure } from '../../src/rendu/env';
import { direAPoser } from '../../src/jeu/interface/fiches';

const OUVERTURES_LIBRES = OUVERTURES as Record<string, unknown>;
/** Contexte canvas factice : accepte tout, et note les couleurs dont on remplit. */
function fauxContexte(px = 24): { ctx: CanvasRenderingContext2D; couleurs: string[] } {
  const couleurs: string[] = [];
  const degrade = { addColorStop: () => undefined };
  const base: Record<string, unknown> = {
    canvas: { width: 900, height: 900 }, globalAlpha: 1,
    getTransform: () => ({ a: px, b: 0, c: 0, d: px, e: 0, f: 0, inverse: () => ({ a: 1 / px, b: 0, c: 0, d: 1 / px, e: 0, f: 0 }) }),
    createLinearGradient: () => degrade, createRadialGradient: () => degrade, createPattern: () => ({ setTransform: () => undefined }),
    getImageData: (_x: number, _y: number, l: number, h: number) => ({ data: new Uint8ClampedArray(l * h * 4) }),
    fill: () => void couleurs.push(String(base['fillStyle'])),
  };
  const ctx = new Proxy(base, { get: (c, cle: string) => (cle in c ? c[cle] : () => undefined), set: (c, cle: string, v) => ((c[cle] = v), true) });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, couleurs };
}
beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => fauxContexte().ctx }) });
  vi.stubGlobal('DOMMatrix', class {});
  vi.stubGlobal('Path2D', class { constructor() { return new Proxy(this, { get: () => () => undefined }); } });
});
afterAll(() => vi.unstubAllGlobals());

const plan = (id: string, mur?: string): PlanMaison => {
  const m = PLANS.find((p) => p.id === id)!.maison;
  return { id, x: 0, y: 0, angle: 0.3, graine: 8, ...m, ...(mur && { pieces: m.pieces.map((q) => ({ ...q, mur })) }) } as PlanMaison;
};
const rien = { fondations: 0, murs: 0, charpente: 0, toit: 0, ouvertures: 0, sols: 0, portes: 0, fenetres: 0 };
/** Ce que l'on peint au sol et dans les murs : les couleurs, dans l'ordre. */
function peindre(p: PlanMaison, a: object): string[] {
  const { ctx, couleurs } = fauxContexte();
  for (const o of creerMaisonEnChantier(p, { ...rien, ...a }, { abords: false })) if (o.couche !== 'toit') o.dessiner(ctx, envPourHeure(20, { pxParM: 24 }));
  return couleurs;
}
const sansOuverture = (p: PlanMaison): PlanMaison => ({ ...p, ouvertures: [] });
const placees = (p: PlanMaison): AVenir[] => {
  const segments = segmentsMur(p);
  const o = placerOuvertures(p, segments);
  const murs = tracerMurs(segments, noeudsMur(segments), o);
  return o.map((q, i) => ({ o: q, m: murs.find((m) => m.segment === q.segment)!, pose: 0, graine: 8 + i * 17 }));
};

describe('ce qui annonce les ouvertures d’un chantier', () => {
  const p = plan('maison_artisan', 'bois');
  it('se voit du tracé au toit, et la menuiserie arrive avec les murs', () => {
    const de = (a: object): number => peindre(p, a).length - peindre(sansOuverture(p), a).length;
    const trace = de({});
    expect(trace).toBeGreaterThan(20);
    expect(de({ fondations: 1 })).toBe(trace);
    for (const a of [{ murs: 0.05 }, { murs: 0.5 }]) expect(de({ fondations: 1, ...a })).toBeGreaterThan(trace * 1.5);
  });
  it('quitte le sol quand l’ouverture est posée : les portes, puis les fenêtres', () => {
    const base = { fondations: 1, murs: 1, charpente: 1, toit: 1 };
    const sol = (a: object): number => { const { ctx, couleurs } = fauxContexte(); for (const o of creerMaisonEnChantier(p, { ...rien, ...base, ...a }, { abords: false })) if (o.couche === 'sol') o.dessiner(ctx, envPourHeure(13, { pxParM: 24 })); return couleurs.length; };
    const [rienPose, portes, tout] = [sol({}), sol({ portes: 1, ouvertures: 0.5 }), sol({ portes: 1, fenetres: 1, ouvertures: 1 })];
    expect(portes).toBeLessThan(rienPose);
    expect(tout).toBeLessThan(portes);
  });
  it('à terre, chaque modèle a son dessin, et en changer change l’image', () => {
    const vus = new Map<string, string>();
    const base = plan('chaumiere_simple');
    for (const m of Object.values(OUVERTURES)) {
      const q = { ...base, ouvertures: base.ouvertures.map((o) => (o.type === m.type ? { ...o, style: m.id } : o)) };
      const image = peindre(q, { fondations: 1, murs: 0.3 }).join();
      expect([...vus].filter(([id, x]) => x === image && OUVERTURES[id]!.type === m.type).map(([id]) => id), m.id).toEqual([]);
      vus.set(m.id, image);
    }
    expect(vus.size).toBe(14);
  });
  it('un modèle à venir, à garniture inconnue, se dessine d’après ses données', () => {
    const o = FENETRES as Record<string, unknown>;
    o['essai_neuf'] = { ...FENETRES['fenetre_croisillons'], id: 'essai_neuf', garniture: 'jamais_vue', verre: '#123456' };
    OUVERTURES_LIBRES['essai_neuf'] = o['essai_neuf'];
    try {
      const base = plan('chaumiere_simple');
      expect(peindre({ ...base, ouvertures: base.ouvertures.map((x) => (x.type === 'fenetre' ? { ...x, style: 'essai_neuf' } : x)) }, { fondations: 1, murs: 0.3 })).toContain('#123456');
    } finally { delete o['essai_neuf']; delete OUVERTURES_LIBRES['essai_neuf']; }
  });
  for (const m of PLANS) it(`${m.nom} : la porte attend à côté, l’entrée reste libre`, () => {
    const q = plan(m.id);
    const liste = placees(q);
    const places = coucher(liste, q.pieces.map((x) => x.contour));
    for (const a of liste) {
      const c = places.get(a);
      if (a.o.ouverture.type !== 'porte' || !c) continue;
      const f = empriseCouchee(a, c);
      expect(f.every((k) => Number.isFinite(k.x + k.y))).toBe(true);
      // Dehors : hors des murs. Et le milieu de l'entrée n'est jamais dessous.
      if (a.o.segment.type === 'exterieur') expect(f.some((k) => q.pieces.some((x) => contient(x.contour, k))), a.o.ouverture.id).toBe(false);
      if (!c.devant) expect(contient(f, devantOuverture(a).reduce((s, k) => ({ x: s.x + k.x / 4, y: s.y + k.y / 4 }), { x: 0, y: 0 }))).toBe(false);
    }
    expect(liste.filter((a) => places.get(a)?.devant).map((a) => a.o.ouverture.id), 'portes restées devant').toEqual([]);
    const { maillage } = enregistrerOmbre(creerMaisonEnChantier(q, { ...rien, fondations: 1, murs: 0.5 }), envPourHeure(15));
    expect(maillage?.sommets.every(Number.isFinite)).toBe(true);
  });
});

describe('ce qu’il reste à poser, dans le petit menu', () => {
  const o = (id: string, type: 'porte' | 'fenetre', plus = {}): PlanMaison['ouvertures'][number] => ({ id, type, pieceId: 's', cote: 0, position: 0.5, largeur: 1, ...plus });
  const dire = (ouvertures: PlanMaison['ouvertures'], portes = 0, fenetres = 0, debout?: PlanMaison['ouvertures']): string =>
    direAPoser({ ouvertures }, { dessin: { ...rien, portes, fenetres }, ...(debout && { rallonge: { plan: { ouvertures } as PlanMaison, debout: { ouvertures: debout } as PlanMaison } }) }).replace('\u00a0', ' ');
  const [p, q, f, g] = [o('p', 'porte'), o('q', 'porte'), o('f', 'fenetre'), o('g', 'fenetre')];
  it('compte, accorde, et se tait quand tout est posé', () => {
    expect(dire([p, f, g])).toBe('1 porte et 2 fenêtres à poser');
    expect(dire([p, q, f])).toBe('2 portes et 1 fenêtre à poser');
    expect(dire([p])).toBe('1 porte à poser');
    expect(dire([p, f, g], 1, 0)).toBe('2 fenêtres à poser');
    expect(dire([p, f, g], 1, 0.6)).toBe('1 fenêtre à poser');
    expect(dire([p, f, g], 1, 1)).toBe('');
    expect(dire([])).toBe('');
  });
  it('ne compte ni un passage sans battant, ni ce qui était là avant d’agrandir', () => {
    expect(dire([p, o('x', 'porte', { libre: true })])).toBe('1 porte à poser');
    expect(dire([p, q, f, g], 0, 0, [p, f])).toBe('1 porte et 1 fenêtre à poser');
    expect(dire([p, { ...f, style: 'vitrail' }], 1, 0, [p, f])).toBe('1 fenêtre à poser');
  });
});
