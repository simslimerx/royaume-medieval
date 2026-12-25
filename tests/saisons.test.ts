import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Climat, Saison } from '../src/carte/contrat';
import { climatPour } from '../src/carte/saisons';
import { type DefExterieur, EXTERIEUR } from '../src/donnees/exterieur';
import { TOITS } from '../src/donnees/materiaux';
import { type DefMobilier, MOBILIER } from '../src/donnees/mobilier';
import { enregistrerOmbre } from '../src/jeu/moteur/enregistreur';
import type { ObjetScene, Vec } from '../src/rendu/contrat';
import { envPourHeure } from '../src/rendu/env';
import { creerExterieur, creerTrace } from '../src/rendu/exterieur';
import { CADUC, presenceRamure } from '../src/rendu/exterieur/feuillage';
import { type Etat, etatDe, etatPropre, fondre, pousse } from '../src/rendu/exterieur/saisons';
import { creerMaison } from '../src/rendu/maison';

// Beaucoup de dessins par test : sur une machine chargée, cinq secondes ne suffisent pas.
vi.setConfig({ testTimeout: 60_000 });

const climat = (poids: Partial<Record<Saison, number>>, neige = 0, gel = neige): Climat => ({
  saison: 'hiver', jourDeSaison: 1, annee: 1, poids: { printemps: 0, ete: 0, automne: 0, hiver: 0, ...poids }, neige, gel,
});
const HIVER = climat({ hiver: 1 }, 1);
const FONTE = climat({ hiver: 0.5, printemps: 0.5 }, 0.4);
const AUTOMNE = climat({ automne: 0.7, hiver: 0.3 }, 0.05);

/** Journal de tout ce qu'un dessin demande au canevas ; refuse les nombres invalides et les rayons négatifs. */
let journal: string[] = [];
const noter = (cle: string, args: unknown[]): void => {
  for (const a of args) if (typeof a === 'number' && !Number.isFinite(a)) throw new Error(`${cle} : nombre invalide`);
  if ((cle === 'arc' && (args[2] as number) < 0) || (cle === 'ellipse' && ((args[2] as number) < 0 || (args[3] as number) < 0))) throw new Error(`${cle} : rayon négatif`);
  journal.push(`${cle}(${args.map((a) => (typeof a === 'number' ? a.toFixed(5) : typeof a === 'string' ? a : '·')).join()})`);
};
class Chemin {
  constructor() {
    return new Proxy(this, { get: (_, cle: string) => (...args: unknown[]) => noter(cle, args) });
  }
}
function contexte(): CanvasRenderingContext2D {
  const px = 48;
  const base: Record<string, unknown> = {
    canvas: { width: 600, height: 600 },
    globalAlpha: 1,
    getTransform: () => ({ a: px, b: 0, c: 0, d: px, e: 300, f: 300, inverse: () => ({ a: 1 / px, b: 0, c: 0, d: 1 / px, e: -300 / px, f: -300 / px }) }),
    createLinearGradient: () => ({ addColorStop: () => undefined }),
    createRadialGradient: () => ({ addColorStop: () => undefined }),
    createPattern: () => ({ setTransform: () => undefined }),
    getImageData: (_x: number, _y: number, l: number, h: number) => ({ data: new Uint8ClampedArray(l * h * 4) }),
  };
  return new Proxy(base, {
    get: (cible, cle: string) => (cle in cible ? cible[cle] : (...args: unknown[]) => noter(cle, args)),
    set: (cible, cle: string, valeur) => {
      cible[cle] = valeur;
      journal.push(`${cle}=${typeof valeur === 'object' ? '·' : String(valeur)}`);
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}
const dessin = (objets: readonly ObjetScene[], c?: Climat, heure = 14): string[] => {
  journal = [];
  const ctx = contexte();
  const env = envPourHeure(heure, { pxParM: 48, climat: c });
  for (const o of objets) o.dessiner(ctx, env);
  return journal;
};

beforeAll(() => {
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => contexte() }) });
  vi.stubGlobal('DOMMatrix', class {});
  vi.stubGlobal('Path2D', Chemin);
});
afterAll(() => {
  vi.unstubAllGlobals();
});

const LIGNE: Vec[] = [{ x: 0, y: 0 }, { x: 3, y: 0 }, { x: 3, y: 2 }];
const tous = Object.entries<DefExterieur | DefMobilier>({ ...EXTERIEUR, ...MOBILIER });
const creer = (id: string, fiche: DefExterieur | DefMobilier, modele: number): ObjetScene[] =>
  fiche.mode === 'pose' ? creerExterieur(id, 0, 0, 0.3, { graine: 5, modele }) : creerTrace(id, LIGNE, { graine: 5, modele });
const maison = (toit: string): ObjetScene =>
  creerMaison(
    { id: 'm', x: 0, y: 0, angle: 0, toit, graine: 5, pieces: [{ id: 's', contour: [{ x: 1, y: 1 }, { x: 6, y: 1 }, { x: 6, y: 5 }, { x: 1, y: 5 }], sol: 'bois', mur: 'bois' }], ouvertures: [] },
    { opaciteToit: 1, cheminees: [{ x: 2, y: 2, fume: true }] },
  ).find((o) => o.couche === 'toit')!;

describe('état des saisons', () => {
  const t = (p: number, e: number, a: number, h: number): Etat => ({ p, e, a, h, neige: 0.5, gel: 0 });

  it("ne change rien sans climat, ni en plein été", () => {
    expect(etatDe(envPourHeure(12))).toBeNull();
    expect('climat' in envPourHeure(12)).toBe(false);
    expect(etatDe(envPourHeure(12, { climat: climat({ ete: 1 }) }))).toBeNull();
    expect(etatDe(envPourHeure(12, { climat: climat({ ete: 1 }, 0, 0.5) }))).not.toBeNull();
  });

  it('décale chaque plante pendant les passages, jamais dans une saison pure', () => {
    const milieux = Array.from({ length: 60 }, (_, g) => etatPropre(t(0, 0, 0.5, 0.5), g).h);
    expect(Math.min(...milieux)).toBeLessThan(0.3);
    expect(Math.max(...milieux)).toBeGreaterThan(0.7);
    for (let g = 0; g < 20; g++) {
      const q = etatPropre(t(0, 0, 0, 1), g);
      expect([q.p, q.e, q.a, q.h]).toEqual([0, 0, 0, 1]);
      const r = etatPropre(t(0.2, 0.3, 0.1, 0.4), g);
      expect(r.p + r.e + r.a + r.h).toBeCloseTo(1, 9);
    }
  });

  it('avance sans saut', () => {
    for (const u of [0, 0.3, 0.99]) {
      expect(pousse(0, u)).toBe(0);
      expect(pousse(1, u)).toBe(1);
      for (let i = 0; i < 400; i++) expect(Math.abs(pousse((i + 1) / 400, u) - pousse(i / 400, u))).toBeLessThan(0.02);
    }
    for (let i = 0; i < 200; i++) {
      const [a, b] = [i, i + 1].map((k) => fondre(etatPropre(t(0, 0, 1 - k / 200, k / 200), 7), [0, 1, 0.8, 0]));
      expect(Math.abs(a! - b!)).toBeLessThan(0.03);
    }
  });
});

describe('carrefours de routes', () => {
  const ROUTES = ['route_terre', 'route_gravier', 'route_pavee'] as const;
  const EST: Vec[] = [{ x: 0, y: 0 }, { x: 24, y: 0.4 }];
  const voisin = (type: string, trace: Vec[]) => ({ type, trace, modele: 0, graine: 9 });
  const NORD: Vec[] = [{ x: 12, y: -10 }, { x: 11.6, y: 10 }];

  it('laisse une route seule exactement comme avant, même si une autre passe au loin', () => {
    for (const type of ROUTES) {
      const seule = creerTrace(type, EST, { graine: 5, modele: 0 });
      dessin(seule);
      const avant = dessin(seule);
      const loin = [voisin('route_pavee', [{ x: 0, y: 7 }, { x: 24, y: 7 }]), voisin('haie', NORD)];
      expect(dessin(creerTrace(type, EST, { graine: 5, modele: 0, voisins: loin })), type).toEqual(avant);
    }
  });

  it('mêle toutes les sortes deux à deux, en croix, en T et bout à bout, été comme hiver', () => {
    const cas: Vec[][] = [NORD, [{ x: 12, y: 0 }, { x: 13, y: 10 }], [{ x: 24, y: 0.4 }, { x: 40, y: 3 }], [{ x: 2, y: -6 }, { x: 22, y: 6 }]];
    for (const type of ROUTES) for (const autre of ROUTES) for (const trace of cas) {
      const o = creerTrace(type, EST, { graine: 5, modele: 0, voisins: [voisin(autre, trace)] });
      expect(o.map((q) => q.couche)[0]).toBe('sol');
      const avant = dessin(creerTrace(type, EST, { graine: 5, modele: 0 }));
      expect(dessin(o), `${type} ${autre}`).not.toEqual(avant);
      dessin(o, HIVER, 23);
    }
  }, 60_000);

  it('peint un long tracé par portions sans rien changer à sa forme', () => {
    const o = [0, 0.5].map((debut) => creerTrace('route_terre', EST, { graine: 5, modele: 0, portion: { debut, fin: debut + 0.5 }, voisins: [voisin('route_pavee', NORD)] }));
    for (const q of o) expect(dessin(q).length).toBeGreaterThan(100);
    expect(creerTrace('route_terre', EST, { graine: 5, portion: { debut: 0.4, fin: 0.4 } })).toEqual([]);
  });
});

describe('couronnes', () => {
  const ARBRES = Object.entries<DefExterieur>(EXTERIEUR).filter(([, f]) => f.categorie === 'arbre');

  it('ne montrent aucune écorce claire tant que la neige ne tombe pas', () => {
    const clair = (l: string): boolean => {
      const n = l.startsWith('fillStyle=') ? (l.match(/#[0-9a-f]{6}$/i) ? [1, 3, 5].map((i) => parseInt(l.slice(-7).slice(i, i + 2), 16)) : (l.match(/rgb\(([\d,]+)\)/)?.[1]?.split(',').map(Number) ?? [])) : [];
      // Presque blanc et sans couleur : une écorce de craie, pas une fleur rosée ni une feuille.
      return n.length === 3 && Math.min(...n) > 196 && Math.max(...n) - Math.min(...n) < 30;
    };
    for (const type of ['chene', 'hetre', 'bouleau', 'saule', 'olivier', 'pin']) for (let modele = 0; modele < ficheModeles(type); modele++) {
      const o = creerExterieur(type, 0, 0, 0, { graine: 5, modele });
      for (const c of [undefined, climatPour(0), climatPour(6), climatPour(20), climatPour(28)]) expect(dessin(o, c).filter(clair), `${type} ${modele}`).toEqual([]);
    }
  });

  it('sont pleines dès le premier matin et tout le premier printemps', () => {
    for (let jour = 0; jour <= 6; jour++) for (let graine = 0; graine < 30; graine++) {
      const t = etatPropre(etatDe(envPourHeure(12, { climat: climatPour(jour) }))!, graine);
      expect(fondre(t, CADUC.densite)).toBe(1);
    }
    expect([presenceRamure(1), presenceRamure(0.86), presenceRamure(0)]).toEqual([0, 0, 1]);
  });

  const ficheModeles = (id: string): number => ARBRES.find(([k]) => k === id)![1].modeles.length;
});

describe('dessins au fil des saisons', () => {
  for (const [id, fiche] of tous) {
    it(`${id} : inchangé en été, valide le reste de l'année`, () => {
      fiche.modeles.forEach((_, modele) => {
        const objets = creer(id, fiche, modele);
        dessin(objets); // chemins préparés une fois pour toutes
        const ete = dessin(objets);
        expect(dessin(objets, climat({ ete: 1 })), `${id} ${modele}`).toEqual(ete);
        for (const [c, h] of [[climat({ printemps: 1 }), 14], [AUTOMNE, 23], [FONTE, 14]] as const) dessin(objets, c, h);
        expect(dessin(objets, HIVER, 23), `${id} ${modele}`).not.toEqual(ete);
        // Les saisons ne laissent pas de trace : l'été revient à l'identique (une fois les motifs en cache repeints).
        dessin(objets);
        expect(dessin(objets), `${id} ${modele}`).toEqual(ete);
      });
    }, 30_000);
  }

  it('projette toute l’année des ombres que le moteur du jeu sait rejouer', () => {
    for (const [id, fiche] of tous) {
      fiche.modeles.forEach((_, modele) => {
        for (const c of [AUTOMNE, FONTE, HIVER]) {
          const { maillage } = enregistrerOmbre(creer(id, fiche, modele), envPourHeure(15, { climat: c }));
          expect(maillage?.sommets.every(Number.isFinite) ?? true, `${id} ${modele}`).toBe(true);
        }
      });
    }
  });

  for (const toit of Object.keys(TOITS)) {
    it(`couvre de neige le toit « ${toit} », et le rend intact`, () => {
      const o = maison(toit);
      dessin([o]);
      const ete = dessin([o]);
      expect(dessin([o], climat({ ete: 1 }))).toEqual(ete);
      for (const c of [AUTOMNE, FONTE, HIVER]) for (const h of [14, 23]) expect(dessin([o], c, h).length).toBeGreaterThan(ete.length);
      dessin([o]);
      expect(dessin([o])).toEqual(ete);
    }, 30_000);
  }
});
