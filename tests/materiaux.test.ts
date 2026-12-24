import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { MURS, SOLS, TOITS } from '../src/donnees/materiaux';
import { FENETRES, OUVERTURES, PORTES, PORTILLONS } from '../src/donnees/ouvertures';
import { type Ouverture, type PlanMaison, noeudsMur, placerOuvertures, segmentsMur } from '../src/modele/plan';
import { envPourHeure } from '../src/rendu/env';
import type { Lumiere, ObjetScene, Vec } from '../src/rendu/contrat';
import { type EtatOuverture, type OptionsMaison, creerMaison, creerVantaux } from '../src/rendu/maison';
import { tracerMurs } from '../src/rendu/maison/murs';
import { battants, pose } from '../src/rendu/maison/vantaux';
import { coeur, rentrer } from '../src/rendu/maison/textures-riches';
import { creerMeuble } from '../src/rendu/meubles';

/** Refuse les nombres invalides, comme le ferait un œil devant un dessin troué. */
const verifier = (cle: string, args: unknown[]): void => {
  for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`${cle} : nombre invalide`);
};
class Chemin {
  constructor() {
    return new Proxy(this, { get: (_, cle: string) => (...args: unknown[]) => verifier(cle, args) });
  }
}

/** Contexte canvas factice : accepte tout, compte et note les remplissages. */
function fauxContexte(px = 48) {
  const couleurs: string[] = [];
  const base: Record<string, unknown> = {
    canvas: { width: 900, height: 900 },
    globalAlpha: 1,
    getTransform: () => ({ a: px, b: 0, c: 0, d: px, e: 0, f: 0, inverse: () => ({ a: 1 / px, b: 0, c: 0, d: 1 / px, e: 0, f: 0 }) }),
    createLinearGradient: () => ({ addColorStop: () => undefined }),
    createRadialGradient: () => ({ addColorStop: () => undefined }),
    createPattern: () => ({ setTransform: () => undefined }),
    getImageData: (_x: number, _y: number, l: number, h: number) => ({ data: new Uint8ClampedArray(l * h * 4) }),
    fill: () => void couleurs.push(String(base['fillStyle'])),
  };
  const ctx = new Proxy(base, {
    get: (cible, cle: string) => (cle in cible ? cible[cle] : (...args: unknown[]) => verifier(cle, args)),
    set: (cible, cle: string, valeur) => {
      cible[cle] = valeur;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, couleurs };
}

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => fauxContexte().ctx }) });
  vi.stubGlobal('DOMMatrix', class {});
  vi.stubGlobal('Path2D', Chemin);
});
afterAll(() => {
  vi.unstubAllGlobals();
});

const v = (...pts: [number, number][]): Vec[] => pts.map(([x, y]) => ({ x, y }));
const FORMES: Record<string, Vec[]> = {
  rectangle: v([1, 1], [6, 1], [6, 5], [1, 5]),
  'pans coupés': v([1, 1], [4, 1], [5.5, 2.5], [5.5, 5], [1.2, 5], [1, 4.8]),
  biais: v([1.3, 1], [5.4, 2], [4.9, 5.6], [1, 4.5]),
  réduit: v([1, 1], [2.2, 1], [2.2, 2.2], [1, 2.2]),
};
const NUIT = envPourHeure(23, { pxParM: 48 });
const maison = (contour: Vec[], o: { sol?: string; mur?: string; toit?: string; ouvertures?: Ouverture[] }, opaciteToit: number): ObjetScene[] => {
  const plan: PlanMaison = {
    id: 'm', x: 0, y: 0, angle: 0, toit: o.toit ?? 'chaume', graine: 5,
    pieces: [{ id: 's', contour, sol: o.sol ?? 'bois', mur: o.mur ?? 'bois' }], ouvertures: o.ouvertures ?? [],
  };
  return creerMaison(plan, { opaciteToit, piecesEclairees: ['s'], meubles: { s: creerMeuble('lanterne', 2, 2, 0, { graine: 1 }) } });
};
const couche = (objets: ObjetScene[], nom: string): ObjetScene => objets.find((o) => o.couche === nom)!;
const dessin = (o: ObjetScene, px = 48): string[] => {
  const { ctx, couleurs } = fauxContexte(px);
  o.dessiner(ctx, NUIT);
  o.dessinerOmbre?.(ctx, NUIT);
  return couleurs;
};

describe('données des matériaux et des ouvertures', () => {
  for (const [nom, liste, ordre] of [
    ['sols', SOLS, 'terre_battue gravier bois pierre brique paves parquet carreaux damier carreaux_emailles parquet_panneaux dalles_cabochons marbre parquet_marquete mosaique_lapis parquet_royal marbre_couleurs'],
    ['murs', MURS, 'bois torchis colombages pierre brique pierre_taille marbre'],
    ['toits', TOITS, 'chaume bardeaux lauzes tuiles tuiles_brunes ardoise tuiles_vernissees plomb cuivre toit_dore'],
    ['portes', PORTES, 'porte_planches porte_cloutee porte_chene porte_double porte_ferree'],
    ['portillons', PORTILLONS, 'portillon_lattes portillon_barreaux grille_forgee'],
    ['fenêtres', FENETRES, 'volet_bois toile_ciree fenetre_croisillons fenetre_losanges fenetre_saillie vitrail'],
  ] as const) {
    it(`${nom} : ids uniques, rangés par niveau de 1 à 9`, () => {
      const fiches = (Object.values(liste) as { id: string; nom: string; niveau: number }[]).sort((a, b) => a.niveau - b.niveau);
      expect(fiches.map((m) => m.id)).toEqual(ordre.split(' '));
      expect(new Set(fiches.map((m) => m.nom)).size).toBe(fiches.length);
      const niveaux = fiches.map((m) => m.niveau);
      expect(niveaux[0]).toBe(1);
      expect(niveaux.every((n) => Number.isInteger(n) && n <= 9)).toBe(true);
    });
  }
  it('sols et toits montent jusqu’au niveau royal', () => {
    expect(SOLS['mosaique_lapis']!.niveau).toBe(9);
    expect(TOITS['toit_dore']!.niveau).toBe(9);
  });
  it('la part de lumière d’une fenêtre reste entre 0 et 1', () => {
    for (const f of Object.values(FENETRES)) {
      expect(f.lueur.part).toBeGreaterThan(0);
      expect(f.lueur.part).toBeLessThanOrEqual(1);
    }
  });
});

describe('chaque matériau se dessine dans toutes les formes de pièce', () => {
  for (const [forme, contour] of Object.entries(FORMES)) {
    it.each(Object.keys(SOLS))(`${forme}, sol %s`, (sol) => {
      for (const px of [24, 80]) {
        const nb = dessin(couche(maison(contour, { sol }, 0), 'plancher'), px).length;
        expect(nb).toBeGreaterThan(5);
        expect(nb).toBeLessThan(4000);
      }
    });
    it.each(Object.keys(MURS))(`${forme}, mur %s`, (mur) => {
      expect(dessin(couche(maison(contour, { mur }, 0), 'mur')).length).toBeGreaterThan(20);
    });
    it.each(Object.keys(TOITS))(`${forme}, toit %s`, (toit) => {
      expect(dessin(couche(maison(contour, { toit }, 1), 'toit')).length).toBeGreaterThan(8);
    });
  }
});

describe('parquet royal', () => {
  const traits = (sol: string, heure: number): Set<string> => {
    const { ctx } = fauxContexte();
    const vus = new Set<string>();
    const espion = new Proxy(ctx, { set: (cible, cle, valeur) => (cle === 'strokeStyle' && vus.add(String(valeur)), Reflect.set(cible, cle, valeur)) });
    couche(maison(FORMES['rectangle']!, { sol }, 0), 'plancher').dessiner(espion, envPourHeure(heure, { pxParM: 48 }));
    return vus;
  };
  it('seuls ses filets d’or changent la nuit', () => {
    expect(traits('parquet_royal', 23)).not.toEqual(traits('parquet_royal', 13));
    for (const sol of ['parquet_panneaux', 'parquet_marquete', 'dalles_cabochons', 'marbre_couleurs']) expect(traits(sol, 23)).toEqual(traits(sol, 13));
  });
});

describe('géométrie des sols centrés', () => {
  it('le cœur est à égale distance des murs, au milieu d’une pièce allongée', () => {
    const { c, r } = coeur(v([0, 0], [8, 0], [8, 4], [0, 4]));
    expect(c.x).toBeCloseTo(4, 1);
    expect(c.y).toBeCloseTo(2, 1);
    expect(r).toBeCloseTo(2, 1);
  });
  it('une bordure plus large qu’un pan coupé le fait disparaître sans se croiser', () => {
    const p = rentrer(v([0, 0], [3.8, 0], [4, 0.2], [4, 4], [0, 4]), 0.5);
    expect(p.length).toBeGreaterThanOrEqual(4);
    for (const q of p) {
      expect(q.x).toBeGreaterThanOrEqual(0.499);
      expect(q.x).toBeLessThanOrEqual(3.501);
    }
    expect(rentrer(v([0, 0], [1, 0], [1, 1], [0, 1]), 0.6)).toEqual([]);
  });
});

describe('portes et fenêtres', () => {
  const avec = (style: string | undefined, type: Ouverture['type'], mur = 'pierre', opacite = 0): ObjetScene[] => {
    const o: Ouverture = { id: 'o', type, pieceId: 's', cote: 2, position: 0.5, largeur: 1.2 };
    if (style !== undefined) o.style = style;
    return maison(FORMES['rectangle']!, { mur, ouvertures: [o] }, opacite);
  };
  it.each(Object.values(OUVERTURES).map((o) => [o.nom, o] as const))('%s : va avec tous les murs, toit ouvert ou fermé', (_, s) => {
    for (const mur of Object.keys(MURS)) {
      for (const opacite of [0, 0.5, 1]) for (const o of avec(s.id, s.type, mur, opacite)) dessin(o);
    }
  });
  it('sans style, avec un style inconnu ou d’un autre type, le dessin d’origine reste', () => {
    for (const nom of ['mur', 'plancher']) {
      const fenetre = dessin(couche(avec(undefined, 'fenetre'), nom));
      expect(dessin(couche(avec('fenetre_croisillons', 'fenetre'), nom))).toEqual(fenetre);
      expect(dessin(couche(avec('inconnu', 'fenetre'), nom))).toEqual(fenetre);
      expect(dessin(couche(avec('porte_double', 'fenetre'), nom))).toEqual(fenetre);
      expect(dessin(couche(avec('constructor', 'porte'), nom))).toEqual(dessin(couche(avec(undefined, 'porte'), nom)));
    }
    expect(dessin(couche(avec('vitrail', 'fenetre'), 'mur'))).not.toEqual(dessin(couche(avec(undefined, 'fenetre'), 'mur')));
  });
  const dehors = (style: string, type: Ouverture['type'] = 'fenetre'): Lumiere[] => couche(avec(style, type), 'mur').lumieres!(NUIT).filter((l) => !l.remplit);
  const force = (l: Lumiere[]): number => l.reduce((s, x) => s + x.intensite, 0);
  it('la lueur du dehors est pondérée par le modèle', () => {
    const entiere = force(dehors('fenetre_croisillons'));
    expect(entiere).toBeGreaterThan(0);
    for (const s of ['toile_ciree', 'fenetre_losanges', 'volet_bois']) expect(force(dehors(s))).toBeCloseTo(entiere * FENETRES[s]!.lueur.part, 4);
    expect(force(dehors('porte_double', 'porte'))).toBeCloseTo(entiere, 4);
  });
  it('le vitrail projette ses couleurs', () => {
    expect(new Set(dehors('vitrail').map((l) => l.couleur))).toEqual(new Set(FENETRES['vitrail']!.lueur.teintes));
  });
  it('une pièce sans lumière n’éclaire pas dehors', () => {
    const plan: PlanMaison = {
      id: 'm', x: 0, y: 0, angle: 0, toit: 'chaume', graine: 5, pieces: [{ id: 's', contour: FORMES['rectangle']!, sol: 'bois', mur: 'marbre' }],
      ouvertures: Object.values(FENETRES).slice(3).map((f, i) => ({ id: f.id, type: 'fenetre', pieceId: 's', cote: i, position: 0.5, largeur: 1, style: f.id })),
    };
    const lumieres = creerMaison(plan, { opaciteToit: 0, piecesEclairees: ['s'] }).flatMap((o) => o.lumieres?.(NUIT) ?? []);
    expect(force(lumieres)).toBe(0);
  });
});

describe('portes et volets qui bougent', () => {
  const plan = (style: string | undefined, type: Ouverture['type'] = 'porte', largeur = 1.2, cote = 2): PlanMaison => ({
    id: 'm', x: 0, y: 0, angle: 0, toit: 'chaume', graine: 5, pieces: [{ id: 's', contour: FORMES['rectangle']!, sol: 'bois', mur: 'pierre' }],
    ouvertures: [{ id: 'o', type, pieceId: 's', cote, position: 0.5, largeur, ...(style && { style }) }],
  });
  const faire = (p: PlanMaison, etat?: EtatOuverture, o: OptionsMaison = {}): ObjetScene =>
    couche(creerMaison(p, { opaciteToit: 0, piecesEclairees: ['s'], meubles: { s: creerMeuble('lanterne', 2, 2, 0, { graine: 1 }) }, ...(etat && { etats: { o: etat } }), ...o }), 'mur');
  /** Tous les appels au contexte, avec leurs nombres : deux dessins égaux ont le même journal. */
  const journal = (o: ObjetScene): string[] => {
    const { ctx } = fauxContexte();
    const vus: string[] = [];
    const espion = new Proxy(ctx, {
      get: (cible, cle) => {
        const v = Reflect.get(cible, cle) as unknown;
        return typeof v === 'function' ? (...a: unknown[]) => (vus.push(`${String(cle)} ${a.filter((x) => typeof x === 'number').join()}`), (v as (...a: unknown[]) => unknown)(...a)) : v;
      },
    });
    o.dessiner(espion, NUIT);
    o.dessinerOmbre?.(espion, NUIT);
    return vus;
  };
  const sortie = (o: ObjetScene): number => o.lumieres!(NUIT).filter((l) => !l.remplit).reduce((s, l) => s + l.intensite, 0);
  const styles = [undefined, ...Object.keys(PORTES), ...Object.keys(PORTILLONS)];

  it.each(styles)('porte %s : 0,5 est le dessin par défaut, et toute valeur se dessine', (style) => {
    const defaut = journal(faire(plan(style)));
    expect(journal(faire(plan(style), { ouverture: 0.5 }))).toEqual(defaut);
    for (const ouverture of [0, 0.01, 0.25, 0.75, 1]) for (const barree of [false, true]) expect(journal(faire(plan(style), { ouverture, barree }))).not.toEqual(defaut);
  });
  it.each(styles)('porte %s : la barre ne se voit que porte fermée', (style) => {
    expect(journal(faire(plan(style), { ouverture: 0, barree: true }))).not.toEqual(journal(faire(plan(style), { ouverture: 0 })));
    expect(journal(faire(plan(style), { ouverture: 0.4, barree: true }))).toEqual(journal(faire(plan(style), { ouverture: 0.4 })));
  });
  it('le battant tourne sans à-coup, du mur jusqu’au mur s’il y a la place, sinon d’équerre', () => {
    for (const [largeur, max] of [[1.2, (172 * Math.PI) / 180], [3.5, Math.PI / 2]] as const) {
      const p = plan('porte_double', 'porte', largeur);
      const segments = segmentsMur(p);
      const ouvertures = placerOuvertures(p, segments);
      const o = ouvertures[0]!;
      const m = tracerMurs(segments, noeudsMur(segments), ouvertures)[segments.indexOf(o.segment)]!;
      for (const b of battants(m, o, PORTES['porte_double'], 5)) {
        const poses = Array.from({ length: 101 }, (_, i) => pose(m, o, b, { ouverture: i / 100 }));
        expect(poses[0]!.angle).toBe(0);
        expect(poses[100]!.angle).toBeCloseTo(max, 6);
        poses.slice(1).forEach((q, i) => {
          expect(q.angle).toBeGreaterThan(poses[i]!.angle);
          expect(q.angle - poses[i]!.angle).toBeLessThan(0.08);
          expect(Math.abs(q.y - poses[i]!.y)).toBeLessThan(0.03);
        });
      }
    }
  });
  it('fermé, plus de lumière dehors ; à la position par défaut, autant qu’avant', () => {
    for (const opaciteToit of [0, 1]) {
      for (const [p, defaut] of [[plan('porte_chene'), 0.5], [plan('volet_bois', 'fenetre'), 1]] as const) {
        const avant = sortie(faire(p, undefined, { opaciteToit }));
        expect(avant).toBeGreaterThan(0);
        expect(sortie(faire(p, { ouverture: 0 }, { opaciteToit }))).toBe(0);
        expect(sortie(faire(p, { ouverture: defaut / 2 }, { opaciteToit }))).toBeCloseTo(avant / 2, 6);
        expect(sortie(faire(p, { ouverture: defaut }, { opaciteToit }))).toBe(avant);
      }
    }
  });
  it('seule la fenêtre à volet réagit', () => {
    for (const style of Object.keys(FENETRES)) {
      const egal = JSON.stringify(journal(faire(plan(style, 'fenetre'), { ouverture: 0 }))) === JSON.stringify(journal(faire(plan(style, 'fenetre'))));
      expect(egal).toBe(style !== 'volet_bois');
    }
    expect(journal(faire(plan('volet_bois', 'fenetre'), { ouverture: 1 }))).toEqual(journal(faire(plan('volet_bois', 'fenetre'))));
  });
  it('battants à part : murs sans battants + `creerVantaux` = le dessin entier', () => {
    const dessins = (o: ObjetScene): number => journal({ couche: 'mur', dessiner: o.dessiner.bind(o) }).filter((x) => /^(fill|stroke) /.test(x)).length;
    for (const [p, etat] of [[plan('porte_double'), { ouverture: 0, barree: true }], [plan('volet_bois', 'fenetre'), { ouverture: 0.3 }]] as const) {
      const seuls = creerVantaux(p, { o: etat }, ['o']);
      expect(dessins(seuls)).toBeGreaterThan(0);
      expect(dessins(faire(p, etat, { vantaux: false })) + dessins(seuls)).toBe(dessins(faire(p, etat)));
      expect(dessins(creerVantaux(p, {}, []))).toBe(0);
    }
  });
});
