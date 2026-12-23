import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FINITIONS, type IdFinition } from '../src/donnees/finitions';
import { MEUBLES, listerMeubles } from '../src/donnees/meubles';
import { envPourHeure } from '../src/rendu/env';
import type { PlanMaison } from '../src/modele/plan';
import type { Lumiere, ObjetScene } from '../src/rendu/contrat';
import { clarte } from '../src/rendu/lumieres';
import { creerMaison } from '../src/rendu/maison';
import { creerMeuble } from '../src/rendu/meubles';

/** Relevé des appels aux fonctions d'étoffe, de literie et d'objets posés, avec leurs arguments (couleurs comprises). */
const { contenu, releverModule, ETOFFES } = vi.hoisted(() => {
  const contenu: string[] = [];
  const lisible = (_cle: string, v: unknown): unknown => (typeof v === 'function' ? 'f' : typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v);
  /** Enveloppe les fonctions nommées d'un module ; le premier argument, le contexte, n'est pas noté. */
  const releverModule = <M extends object>(module: M, noms?: readonly string[]): M =>
    Object.fromEntries(
      Object.entries(module).map(([nom, valeur]) => [
        nom,
        typeof valeur !== 'function' || (noms && !noms.includes(nom))
          ? valeur
          : (...args: unknown[]) => {
              contenu.push(`${nom} ${JSON.stringify(args.slice(1).map((a) => (a && typeof a === 'object' && 'fiche' in a ? 'plan' : a)), lisible)}`);
              return (valeur as (...a: unknown[]) => unknown)(...args);
            },
      ]),
    ) as M;
  const ETOFFES = ['velours', 'capitons', 'rideau', 'frange', 'gland', 'hermine', 'damas', 'galonner', 'marbre', 'bouquet', 'lys', 'couronneRoyale'];
  return { contenu, releverModule, ETOFFES };
});

vi.mock('../src/rendu/meubles/ornements', async (original) => releverModule(await original<object>(), ETOFFES));
vi.mock('../src/rendu/meubles/outils', async (original) => releverModule(await original<object>(), ['etoffe', 'coussin', 'couture', 'objetMeuble']));
vi.mock('../src/rendu/meubles/objets', async (original) => releverModule(await original<object>()));
vi.mock('../src/rendu/meubles/vaisselle', async (original) => releverModule(await original<object>()));
vi.mock('../src/rendu/meubles/papeterie', async (original) => releverModule(await original<object>()));
vi.mock('../src/rendu/meubles/luminaires', async (original) => releverModule(await original<object>(), ['candelabre']));

/** Contexte canvas factice : accepte tout, compte les remplissages, refuse les nombres invalides. */
function fauxContexte() {
  let remplissages = 0;
  const matrice = { a: 80, b: 0, c: 0, d: 80, e: 100, f: 100, inverse: () => ({ a: 1 / 80, b: 0, c: 0, d: 1 / 80, e: -1.25, f: -1.25 }) };
  const base: Record<string, unknown> = {
    canvas: { width: 400, height: 400 },
    globalAlpha: 1,
    getTransform: () => matrice,
    createLinearGradient: () => ({ addColorStop: () => undefined }),
    createRadialGradient: () => ({ addColorStop: () => undefined }),
    createPattern: () => ({ setTransform: () => undefined }),
    getImageData: (_x: number, _y: number, l: number, h: number) => ({ data: new Uint8ClampedArray(l * h * 4) }),
    fill: () => void remplissages++,
  };
  const ctx = new Proxy(base, {
    get: (cible, cle: string) =>
      cle in cible
        ? cible[cle]
        : (...args: unknown[]) => {
            for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`${cle} : nombre invalide`);
          },
    set: (cible, cle: string, valeur) => {
      cible[cle] = valeur;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, remplissages: () => remplissages };
}

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => fauxContexte().ctx }) });
  vi.stubGlobal('DOMMatrix', class {});
  vi.stubGlobal('Path2D', class { moveTo() {} lineTo() {} quadraticCurveTo() {} closePath() {} rect() {} addPath() {} });
});
afterAll(() => {
  vi.unstubAllGlobals();
});

describe('meubles', () => {
  const nuit = envPourHeure(23, { pxParM: 80 });

  for (const fiche of listerMeubles()) {
    fiche.modeles.forEach((nom, modele) => {
      it(`${fiche.nom}, ${nom} : se construit et se dessine`, () => {
        for (const graine of [1, 12, 377]) {
          const objets = creerMeuble(fiche.id, 2, 3, 0.4, { modele, graine });
          expect(objets.length).toBeGreaterThan(0);
          const { ctx, remplissages } = fauxContexte();
          for (const o of objets) {
            expect(o.couche).toBe(fiche.id === 'tapis' ? 'tapis' : fiche.suspendu ? 'exterieurHaut' : 'meuble');
            o.dessiner(ctx, nuit);
            o.dessinerOmbre?.(ctx, nuit);
          }
          expect(remplissages()).toBeGreaterThan(5);
          expect(objets.some((o) => (o.lumieres?.(nuit).length ?? 0) > 0)).toBe(fiche.lumiere);
        }
      });
    });
  }

  it('a une fiche cohérente pour chaque meuble', () => {
    for (const [id, f] of Object.entries(MEUBLES)) {
      expect(f.id).toBe(id);
      expect(f.modeles.length).toBeGreaterThanOrEqual(2);
      expect(new Set(f.modeles).size).toBe(f.modeles.length);
      expect(f.niveau).toBeGreaterThanOrEqual(1);
      expect(f.niveau).toBeLessThanOrEqual(9);
      expect(!!f.eclairage, id).toBe(f.lumiere);
    }
    expect(listerMeubles('lit').map((f) => f.id)).toEqual(['paillasse', 'lit_planches', 'lit_bois', 'lit_sculpte', 'lit_colonnes', 'lit_rideaux', 'lit_courtines', 'baldaquin', 'baldaquin_dore']);
  });

  it('fait monter chaque famille du niveau 1 au niveau 9, sans trou', () => {
    for (const c of ['lit', 'rangement', 'cuisson', 'table', 'siege', 'bureau', 'bain', 'lumiere'] as const) {
      const niveaux = new Set(listerMeubles(c).map((f) => f.niveau));
      for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9]) expect(niveaux.has(n), `${c}, niveau ${n}`).toBe(true);
    }
  });

  it('donne aux meubles des niveaux 5 à 9 une finition de leur niveau', () => {
    for (const f of Object.values(FINITIONS)) expect(f.id in FINITIONS && f.niveau >= 1 && f.niveau <= 9).toBe(true);
    for (const f of listerMeubles().filter((q) => q.niveau >= 5)) expect(FINITIONS[f.finition!]?.niveau, f.id).toBe(f.niveau);
  });

  it('range les finitions de la plus simple à la plus riche, dès les premiers niveaux', () => {
    expect(Object.keys(FINITIONS)).toEqual(['brut', 'huile', 'peint', 'verni', 'cire', 'sculpte', 'marquete', 'dore', 'serti']);
    const niveaux = Object.values(FINITIONS).map((f) => f.niveau);
    expect(niveaux).toEqual([...niveaux].sort((a, b) => a - b));
  });

  it('accepte toutes les finitions sur chaque meuble qui en porte une', () => {
    for (const f of listerMeubles().filter((q) => q.finition)) {
      for (const finition of Object.keys(FINITIONS) as IdFinition[]) {
        for (let modele = 0; modele < f.modeles.length; modele++) {
          const { ctx, remplissages } = fauxContexte();
          expect(() => creerMeuble(f.id, 0, 0, 0, { finition, modele }).forEach((o) => o.dessiner(ctx, nuit)), `${f.id}, ${finition}`).not.toThrow();
          expect(remplissages()).toBeGreaterThan(5);
        }
      }
    }
  }, 60_000);

  /** Tous les ordres donnés au contexte, dans l'ordre : deux dessins identiques donnent la même suite. */
  const tracer = (id: string, options: { modele: number; finition?: IdFinition }): string => {
    const suite: string[] = [];
    const propre = (v: unknown): unknown => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : typeof v === 'string' ? v : typeof v);
    const base = fauxContexte().ctx as unknown as Record<string, unknown>;
    const degrade = (): object => ({ addColorStop: (t: number, c: string) => suite.push(`stop ${propre(t)} ${c}`) });
    const ctx = new Proxy(base, {
      get: (cible, cle: string) => {
        if (cle === 'createLinearGradient' || cle === 'createRadialGradient') return degrade;
        const valeur = cible[cle];
        return typeof valeur !== 'function' ? valeur : (...args: unknown[]) => {
          suite.push(`${cle} ${JSON.stringify(args.map(propre))}`);
          return (valeur as (...a: unknown[]) => unknown)(...args);
        };
      },
      set: (cible, cle: string, valeur) => {
        cible[cle] = valeur;
        suite.push(`${cle} = ${String(propre(valeur))}`);
        return true;
      },
    }) as unknown as CanvasRenderingContext2D;
    for (const o of creerMeuble(id, 0, 0, 0, { ...options, graine: 21 })) {
      o.dessiner(ctx, nuit);
      o.dessinerOmbre?.(ctx, nuit);
    }
    return suite.join('\n');
  };

  it('garde le même dessin quand la finition offerte est celle de la fiche, ou quand rien n’est à embellir', () => {
    for (const f of listerMeubles().filter((q) => q.finition)) {
      for (let modele = 0; modele < f.modeles.length; modele++) {
        const defaut = tracer(f.id, { modele });
        expect(tracer(f.id, { modele, finition: f.finition }) === defaut, f.id).toBe(true);
        if (modele) continue;
        // Un niveau plus haut (ou plus bas, tout en haut de l'échelle), et le bois brut.
        const voisine = Object.values(FINITIONS).find((q) => q.niveau === (f.niveau < 9 ? f.niveau + 1 : 8))!.id as IdFinition;
        for (const finition of [voisine, 'brut'] as const) {
          expect(tracer(f.id, { modele, finition }) !== defaut, `${f.id}, ${finition}`).toBe(f.finitionVisible !== false);
        }
      }
    }
  }, 60_000);

  it('améliorer ne touche ni aux tissus, ni aux objets posés, ni à la forme', () => {
    let total = 0;
    for (const f of listerMeubles().filter((q) => q.finition)) {
      for (let modele = 0; modele < f.modeles.length; modele++) {
        const releve = (finition?: IdFinition): string[] => {
          contenu.length = 0;
          creerMeuble(f.id, 0, 0, 0, { modele, finition, graine: 21 }).forEach((o) => o.dessiner(fauxContexte().ctx, nuit));
          return [...contenu];
        };
        const origine = releve();
        total += origine.length;
        for (const finition of Object.keys(FINITIONS) as IdFinition[]) expect(releve(finition), `${f.id}, modèle ${modele}, ${finition}`).toEqual(origine);
      }
    }
    expect(total).toBeGreaterThan(500);
  }, 60_000);

  it('suspend les lustres : ombre détachée, qui garde les mêmes formes à toute heure', () => {
    const suspendus = listerMeubles().filter((f) => f.suspendu);
    expect(suspendus.map((f) => f.id)).toEqual(['lustre', 'lustre_diamants']);
    for (const f of suspendus) {
      const formes = [8, 13, 23].map((h) => {
        const { ctx, remplissages } = fauxContexte();
        creerMeuble(f.id, 0, 0, 0).forEach((o) => o.dessinerOmbre?.(ctx, envPourHeure(h)));
        return remplissages();
      });
      expect(new Set(formes).size).toBe(1);
    }
  });

  it('accepte un modèle hors limites, une taille de tapis libre, et refuse un type inconnu', () => {
    for (const modele of [-1, 7, 2.6]) expect(creerMeuble('chaise', 0, 0, 0, { modele })).toHaveLength(1);
    for (const modele of [0, 1, 2]) {
      for (const [l, h] of [[0.6, 0.4], [6, 1], [1, 5]] as const) {
        const { ctx } = fauxContexte();
        creerMeuble('tapis', 0, 0, 0, { modele, l, h, teinte: '#336699' }).forEach((o) => o.dessiner(ctx, nuit));
      }
    }
    expect(() => creerMeuble('licorne', 0, 0, 0)).toThrow('inconnu');
  });
});

describe('clarté des pièces', () => {
  const nuit = envPourHeure(23);
  const lumieresDe = (objets: ObjetScene[]): Lumiere[] => objets.flatMap((o) => o.lumieres?.(nuit) ?? []);
  const de = (...ids: string[]): ObjetScene[] => ids.flatMap((id) => creerMeuble(id, 2, 2, 0));
  const clair = (...ids: string[]): number => clarte(lumieresDe(de(...ids)), 20);

  it('suit la puissance des sources, sans dépasser 1', () => {
    expect(clair()).toBe(0);
    expect(clair('bougie')).toBeLessThan(0.25);
    expect(clair('bougie')).toBeLessThan(clair('lanterne'));
    expect(clair('lanterne')).toBeLessThanOrEqual(clair('foyer'));
    expect(clair('foyer')).toBeLessThan(clair('atre_pierre'));
    expect(clair('bougie')).toBeLessThan(clair('torche'));
    expect(clair('torche')).toBeLessThan(clair('chandelier'));
    expect(clair('four_pain')).toBeLessThan(clair('four_double'));
    expect(clair('four_double')).toBeLessThan(clair('atre_pierre'));
    for (const [a, b] of [['lanterne', 'lampe_huile'], ['chandelier', 'candelabre'], ['candelabre', 'torchere'], ['torchere', 'lustre'], ['lustre', 'lustre_diamants']] as const) expect(clair(a)).toBeLessThan(clair(b));
    expect(clair('atre_pierre', 'lanterne', 'lanterne')).toBeGreaterThan(0.85);
    expect(clair(...Array<string>(30).fill('atre_pierre'))).toBeLessThanOrEqual(1);
  });

  const plan: PlanMaison = {
    id: 't', x: 0, y: 0, angle: 0, toit: 'chaume', graine: 1,
    pieces: [{ id: 'p', contour: [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 5, y: 4 }, { x: 0, y: 4 }], sol: 'terre_battue', mur: 'bois' }],
    ouvertures: [{ id: 'f', type: 'fenetre', pieceId: 'p', cote: 0, position: 0.5, largeur: 0.8 }],
  };
  const maison = (veille: boolean, opaciteToit: number, ...ids: string[]): Lumiere[] =>
    lumieresDe(creerMaison(plan, { opaciteToit, piecesEclairees: veille ? ['p'] : [], meubles: { p: de(...ids) } }));
  const total = (l: Lumiere[]): number => l.reduce((s, x) => s + x.intensite, 0);

  it('sans source, ou sans personne pour veiller, la maison reste sombre', () => {
    expect(maison(true, 0, 'chaise')).toEqual([]);
    expect(maison(false, 0, 'atre_pierre')).toEqual([]);
  });

  it('la lueur des fenêtres suit la clarté, même sous un toit fermé', () => {
    const bougie = maison(true, 1, 'bougie');
    const atre = maison(true, 1, 'atre_pierre');
    expect(bougie.length).toBeGreaterThan(0);
    expect(total(atre)).toBeGreaterThan(total(bougie) * 2);
  });

  it('enferme toutes les lumières de la pièce', () => {
    for (const l of maison(true, 0, 'bougie', 'lanterne')) expect(l.decoupe).toBeDefined();
  });
});
