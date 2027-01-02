import { IDS_DU_LOT, estUneLanterne } from '../src/donnees/richesses-meubles';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FINITIONS, type IdFinition } from '../src/donnees/finitions';
import { PROFONDEUR_PLAN, MEUBLES, listerMeubles, PEAUX_AU_SOL, TROPHEES } from '../src/donnees/meubles';
import { RECETTES_MEUBLES } from '../src/donnees/recettes';
import { GROUPES, RESSOURCES } from '../src/donnees/ressources';
import { envPourHeure } from '../src/rendu/env';
import type { PlanMaison } from '../src/modele/plan';
import type { Lumiere, ObjetScene } from '../src/rendu/contrat';
import { clarte } from '../src/rendu/lumieres';
import { creerMaison } from '../src/rendu/maison';
import { creerMeuble } from '../src/rendu/meubles';
import { FORGE } from '../src/simulation/donnees/outils';
import { accepte, capaciteDe, estFeu } from '../src/simulation/stocks';

const METAUX = ['garde_feu', 'chaudron_cuivre', 'mortier_bronze', 'pichets_etain', 'vaisselier_etain', 'evier_gres', 'coutellerie_acier', 'miroir_argent', 'gueridon_marbre', 'cheminee_calcaire', 'aiguiere_argent', 'nef_or'];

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
    createImageData: (l: number, h: number) => ({ data: new Uint8ClampedArray(l * h * 4) }),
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
            expect(o.couche).toBe((fiche.id === 'tapis' || PEAUX_AU_SOL.has(fiche.id)) ? 'tapis' : fiche.suspendu ? 'exterieurHaut' : 'meuble');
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
      // Un trophée est tel qu'on l'a rapporté : un seul modèle.
      expect(f.modeles.length).toBeGreaterThanOrEqual(TROPHEES.has(id) || (IDS_DU_LOT.includes(id) && !estUneLanterne(id)) ? 1 : 2); // Les meubles neufs ont un dessin par richesse.
      expect(new Set(f.modeles).size).toBe(f.modeles.length);
      expect(f.niveau).toBeGreaterThanOrEqual(1);
      expect(f.niveau).toBeLessThanOrEqual(9);
      expect(!!f.eclairage, id).toBe(f.lumiere);
    }
    expect(listerMeubles('lit').map((f) => f.id).filter((id) => !IDS_DU_LOT.includes(id))).toEqual(['paillasse', 'grande_paillasse', 'lit_planches', 'lit_bois', 'lit_sculpte', 'lit_colonnes', 'lit_rideaux', 'lit_courtines', 'baldaquin', 'baldaquin_dore']);
  });

  it('fait monter chaque famille du niveau 1 au niveau 9, sans trou', () => {
    for (const c of ['lit', 'rangement', 'cuisson', 'table', 'siege', 'bureau', 'bain', 'lumiere', 'preparation'] as const) {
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
  const tracer = (id: string, options: { modele: number; finition?: IdFinition; garniture?: number }, ombre = true): string => {
    const suite: string[] = [];
    const propre = (v: unknown): unknown => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : typeof v === 'string' ? v : typeof v);
    const base = fauxContexte().ctx as unknown as Record<string, unknown>;
    // Comme un vrai contexte : `restore` rend l'opacité d'avant `save`.
    const opacites: unknown[] = [];
    const degrade = (): object => ({ addColorStop: (t: number, c: string) => suite.push(`stop ${propre(t)} ${c}`) });
    const ctx = new Proxy(base, {
      get: (cible, cle: string) => {
        if (cle === 'createLinearGradient' || cle === 'createRadialGradient') return degrade;
        const valeur = cible[cle];
        return typeof valeur !== 'function' ? valeur : (...args: unknown[]) => {
          suite.push(`${cle} ${JSON.stringify(args.map(propre))}`);
          if (cle === 'save') opacites.push(cible.globalAlpha);
          else if (cle === 'restore') cible.globalAlpha = opacites.pop() ?? 1;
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
      if (ombre) o.dessinerOmbre?.(ctx, nuit);
    }
    return suite.join('\n');
  };

  const garnis = listerMeubles().filter((q) => q.amelioration === 'garniture');
  const batis = listerMeubles().filter((q) => q.finition && q.amelioration !== 'garniture');

  it('garde le même dessin quand la finition offerte est celle de la fiche', () => {
    for (const f of listerMeubles().filter((q) => q.finition)) {
      for (let modele = 0; modele < f.modeles.length; modele++) {
        const defaut = tracer(f.id, { modele });
        expect(tracer(f.id, { modele, finition: f.finition }) === defaut, f.id).toBe(true);
        if (modele) continue;
        // Un niveau plus haut (ou plus bas, tout en haut de l'échelle), et le bois brut.
        const voisine = Object.values(FINITIONS).find((q) => q.niveau === (f.niveau < 9 ? f.niveau + 1 : 8))!;
        const change = (q: { niveau: number }): boolean => f.finitionVisible !== false && (f.amelioration !== 'garniture' || q.niveau > f.niveau);
        for (const q of [voisine, FINITIONS.brut]) expect(tracer(f.id, { modele, finition: q.id as IdFinition }) !== defaut, `${f.id}, ${q.id}`).toBe(change(q));
      }
    }
  }, 60_000);

  it('améliorer le bâti ne touche ni aux tissus, ni aux objets posés, ni à la forme', () => {
    let total = 0;
    for (const f of batis) {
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
    expect(total).toBeGreaterThan(400);
  }, 60_000);

  it('une garniture ajoute au dessin de base sans rien lui retirer, et de plus en plus', () => {
    expect(garnis).toHaveLength(18);
    for (const f of garnis) {
      for (let modele = 0; modele < f.modeles.length; modele++) {
        const base = tracer(f.id, { modele, garniture: 0 }, false);
        expect(tracer(f.id, { modele }, false) === base, f.id).toBe(true);
        // Le dessin de base, sans la mise en place du meuble dans le monde : il doit se retrouver d'un seul tenant.
        const corps = base.slice(base.indexOf('scale [1,1]') + 11, base.lastIndexOf('restore []'));
        let avant = base.length;
        for (const garniture of [1, 2, 3, 4]) {
          const garni = tracer(f.id, { modele, garniture }, false);
          expect(garni.includes(corps), `${f.id}, cran ${garniture}`).toBe(true);
          expect(garni.length, `${f.id}, cran ${garniture}`).toBeGreaterThan(avant);
          avant = garni.length;
        }
      }
    }
    // Une finition plus riche donne le cran correspondant ; jamais de garniture pour une finition égale ou plus simple.
    expect(tracer('fourneau_brique', { modele: 0, finition: 'dore' }) === tracer('fourneau_brique', { modele: 0, garniture: 3 })).toBe(true);
    expect(tracer('bain_pierre', { modele: 0, finition: 'cire' }) === tracer('bain_pierre', { modele: 0 })).toBe(true);
    const lumiere = (garniture: number): unknown => creerMeuble('candelabre', 0, 0, 0, { garniture }).flatMap((o) => o.lumieres?.(nuit) ?? []);
    expect(lumiere(4)).toEqual(lumiere(0));
  }, 60_000);

  it('donne une capacité à chaque trésor et à chaque réserve', () => {
    const tresors = listerMeubles().filter((f) => f.categorie === 'tresor').sort((a, b) => a.niveau - b.niveau);
    expect(tresors.map((f) => f.niveau)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const or = tresors.map((f) => (f.capacite && 'or' in f.capacite ? f.capacite.or : 0));
    or.forEach((n, i) => expect(n, tresors[i]!.id).toBeGreaterThan(i ? or[i - 1]! : 0));
    const reserves = listerMeubles().filter((f) => f.categorie === 'reserve');
    expect(reserves).toHaveLength(28);
    // Les rangements des minéraux et le râtelier de l'étable gardent pour de bon, mais ne s'améliorent pas : rangés parmi les décors, comme l'enclume.
    const mineraux = listerMeubles().filter((f) => ['ratelier_barres', 'ratelier_foin', 'ecrin_gemmes'].includes(f.id));
    expect(mineraux.map((f) => f.categorie)).toEqual(['decor', 'decor', 'decor']);
    for (const f of [...reserves, ...mineraux]) {
      const c = f.capacite;
      if (!c || !('quantite' in c)) throw new Error(`${f.id} : capacité de réserve absente`);
      expect(c.quantite, f.id).toBeGreaterThan(0);
      expect(c.ressources.length + (c.groupes?.length ?? 0), f.id).toBeGreaterThan(0);
      for (const r of c.ressources) expect(RESSOURCES[r], `${f.id}, ${r}`).toBeDefined();
      for (const g of c.groupes ?? []) expect(GROUPES[g], `${f.id}, ${g}`).toBeDefined();
    }
    // Les casiers, et les meubles des métaux qui gardent aussi un peu de quelque chose, sans être des réserves.
    for (const f of listerMeubles()) expect(!!f.capacite, f.id).toBe(f.categorie === 'tresor' || f.categorie === 'reserve' || f.categorie === 'rangement' || f.id.startsWith('banc_coffre') || mineraux.includes(f) || !!(f.capacite && 'cases' in f.capacite) || (METAUX.includes(f.id) && f.id !== 'cheminee_calcaire'));
  });

  it('donne à chaque meuble des métaux une utilité que les règles tiennent déjà', () => {
    expect(listerMeubles().filter((f) => f.utilite).map((f) => f.id)).toEqual(expect.arrayContaining(METAUX));
    for (const id of METAUX) {
      const f = MEUBLES[id]!;
      expect(f.utilite, id).toMatch(/^[A-ZÀ-Ü].*\.$/);
      expect(f.effets?.length, id).toBeGreaterThan(0);
      for (const e of f.effets!) expect(e.valeur > 0 && (e.genre === 'support' ? Number.isInteger(e.valeur) : e.valeur <= 0.5), `${id}, ${e.genre}`).toBe(true);
      // Ce que lit la simulation : une réserve qui accepte ce que la phrase annonce, ou un vrai feu, qui garde des bûches.
      const garde = capaciteDe(id)!;
      expect(garde.quantite, id).toBeGreaterThan(0);
      for (const r of f.capacite && 'quantite' in f.capacite ? f.capacite.ressources : (['bois'] as const)) expect(accepte(garde, r), `${id}, ${r}`).toBe(true);
    }
    expect(METAUX.filter(estFeu)).toEqual(['cheminee_calcaire']);
    for (const feu of ['garni', 'vide'] as const) expect(creerMeuble('cheminee_calcaire', 0, 0, 0, { feu }).some((o) => o.lumieres), feu).toBe(false);
  });

  it('donne au joueur de quoi monter sa forge, aux recettes attendues par les règles', () => {
    for (const { type, recette } of FORGE.pieces) {
      expect(MEUBLES[type]?.utilite, type).toMatch(/^Avec un foyer.*forger tes outils\.$/);
      expect(RECETTES_MEUBLES[type], type).toEqual(recette);
    }
  });

  it('compte les postes de chaque plan de travail, tous dos au mur', () => {
    const plans = listerMeubles('preparation').sort((a, b) => a.niveau - b.niveau);
    let avant = 1;
    for (const f of plans) {
      const postes = f.usage?.postes ?? 0;
      expect(Number.isInteger(postes) && postes >= avant, f.id).toBe(true);
      expect(f.contreMur, f.id).toBe(true);
      // Tous de la même profondeur : ils s'alignent même quand on mélange les niveaux.
      expect(f.h, f.id).toBe(PROFONDEUR_PLAN);
      avant = postes;
    }
    for (const f of listerMeubles()) expect(!!f.usage, f.id).toBe(f.categorie === 'preparation');
  });

  it('suspend les lustres et les crochets de cheminée : ombre détachée, qui garde les mêmes formes à toute heure', () => {
    const suspendus = listerMeubles().filter((f) => f.suspendu);
    expect(suspendus.map((f) => f.id)).toEqual(['cordes_viande', 'barre_viande', 'crochets_cheminee', 'couronne_viande', 'poulie', 'poulie_bon', 'poulie_beau', 'poulie_superbe', 'lustre', 'lustre_diamants']);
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
