import { describe, expect, it } from 'vitest';
import { explicationDe } from '../../src/catalogue/complet';
import { coutsDe } from '../../src/catalogue/couts';
import { MOBILIER } from '../../src/donnees/mobilier';
import { recetteExterieur } from '../../src/economie';
import { RAYONS_JARDIN, entrees } from '../../src/jeu/interface/tiroirs/contenus';
import { creerExterieur } from '../../src/rendu/exterieur';
import { ABRIS } from '../../src/simulation/donnees/chantiers';
import type { Climat } from '../../src/carte/contrat';
import { PLANS } from '../../src/donnees/plans';
import { enregistrerOmbre } from '../../src/jeu/moteur/enregistreur';
import type { PlanMaison } from '../../src/modele/plan';
import { versMurs } from '../../src/modele/pont';
import {
  CULTURES_DESSINEES, ESSENCES_ABATTUES, OUTILS_DESSINES, TAS, avancementDe, avancementGlobal, creerArbreCouche, creerArbreEntame, creerBabillard, creerBaluchon, creerBranchages, creerChamp,
  creerEchafaudage, creerEchelle, creerEtabli, creerFagots, creerFeuDeCamp, creerGerbes, creerHutte, creerLettre, creerMaisonEnChantier, creerOutil, creerRocherExploite, creerSacGraines, creerSiege, creerSouche, creerStere, creerTas, creerMenuiseries, etapeEnCours, etapesChantier, partPortes,
} from '../../src/rendu/chantiers';
import { contoursCases } from '../../src/rendu/chantiers/champs';
import type { ObjetScene } from '../../src/rendu/contrat';
import { envPourHeure } from '../../src/rendu/env';
import { aire } from '../../src/rendu/formes';
import { RESSOURCES } from '../../src/donnees/ressources';
import { ETAPES_MAISON } from '../../src/simulation/donnees/chantiers';

const HIVER: Climat = { saison: 'hiver', jourDeSaison: 5, annee: 1, poids: { printemps: 0, ete: 0, automne: 0.2, hiver: 0.8 }, neige: 0.7, gel: 0.5 };

/** Le moteur déduit la hauteur de chaque point d'ombre de trois soleils : il refuse toute ombre qui ne s'y prête pas. */
function verifier(objets: ObjetScene[], ombre = true, climats: readonly (Climat | undefined)[] = [undefined, HIVER]): void {
  expect(objets.length).toBeGreaterThan(0);
  for (const climat of climats) {
    const { maillage, tampons } = enregistrerOmbre(objets, envPourHeure(15, { climat }));
    if (ombre) expect((maillage?.sommets.length ?? 0) + tampons.length).toBeGreaterThan(0);
    expect(maillage?.sommets.every(Number.isFinite) ?? true).toBe(true);
  }
}
const plan = (id: string): PlanMaison => ({ id, x: 3, y: 2, angle: 0.3, graine: 8, ...PLANS.find((p) => p.id === id)!.maison }) as PlanMaison;
const CASES = [{ x: 4, y: 2 }, { x: 5, y: 2 }, { x: 4, y: 3 }, { x: 5, y: 3 }, { x: 5, y: 4 }, { x: 6, y: 4 }];

describe('maison en chantier', () => {
  it('enchaîne les étapes de la simulation, sans retour en arrière', () => {
    let avant = avancementGlobal(0);
    expect(Object.keys(avant)).toEqual([...ETAPES_MAISON]);
    for (let t = 0.02; t <= 1.0001; t += 0.02) {
      const a = avancementGlobal(t);
      for (const e of ETAPES_MAISON) expect(a[e]).toBeGreaterThanOrEqual(avant[e]);
      ETAPES_MAISON.slice(1).forEach((e, i) => expect(a[e] === 0 || a[ETAPES_MAISON[i]!] === 1).toBe(true));
      avant = a;
    }
    expect(Object.values(avancementGlobal(1)).every((k) => k === 1)).toBe(true);
  });

  it('montre dix étapes, dans l’ordre des postes de la simulation', () => {
    const p = plan('maison_artisan');
    const k = partPortes(p);
    expect(k).toBeCloseTo(3 / 8);
    const etapes = etapesChantier(k);
    expect(etapes.length).toBe(10);
    expect(etapes.map((e) => ETAPES_MAISON.indexOf(e.etape)).every((n, i, l) => i === 0 || n >= l[i - 1]!)).toBe(true);
    for (const e of etapes) expect(etapeEnCours(avancementGlobal((e.numero - 0.5) / 10, k), k).numero).toBe(e.numero);
    // Une étape sans portes, ou sans fenêtres, se saute.
    expect(etapeEnCours(avancementGlobal(0.75, 0), 0).numero).toBe(9);
  });

  it('lit l’avancement dans les postes de la simulation', () => {
    const voulu = [{ cle: 'murs/mur/bois', etape: 'murs', quantite: 20 }, { cle: 'fondations/mur/bois', etape: 'fondations', quantite: 20 }, { cle: 'toit/toit/chaume', etape: 'toit', quantite: 10 }];
    const a = avancementDe(voulu, { 'fondations/mur/bois': 20, 'murs/mur/bois': 10 }, { etape: 'murs', fait: 3, total: 6 });
    expect(a.fondations).toBe(1);
    expect(a.murs).toBeCloseTo(0.75);
    expect(a.toit).toBe(0);
  });

  it('sépare la pose des portes et celle des fenêtres, dans l’ordre que l’on veut', () => {
    const voulu = [{ cle: 'toit/toit/chaume', etape: 'toit', quantite: 10 }, { cle: 'ouvertures/porte/a', etape: 'ouvertures', quantite: 1 }, { cle: 'ouvertures/fenetre/b', etape: 'ouvertures', quantite: 2 }];
    const bati = { 'toit/toit/chaume': 10 };
    // Un seul travail, comme aujourd'hui.
    expect(avancementDe(voulu, bati, { etape: 'ouvertures', fait: 1, total: 2 })).toMatchObject({ ouvertures: 0.5 });
    expect(avancementDe(voulu, bati, { etape: 'ouvertures', fait: 1, total: 2 }).portes).toBeUndefined();
    // Deux travaux.
    const a = avancementDe(voulu, { ...bati, 'ouvertures/porte/a': 1 }, { etape: 'fenetres', fait: 1, total: 4 });
    expect([a.portes, a.fenetres, a.ouvertures]).toEqual([1, 0.25, 0.5]);
    const plein = { fondations: 1, murs: 1, charpente: 1, toit: 1, ouvertures: 0.5, sols: 0 };
    expect(etapeEnCours({ ...plein, portes: 0.2, fenetres: 0 }).numero).toBe(8);
    expect(etapeEnCours({ ...plein, portes: 1, fenetres: 0.5 }).numero).toBe(9);
    expect(etapeEnCours({ ...plein, portes: 0, fenetres: 1 }).numero).toBe(8);
    for (const [portes, fenetres] of [[0, 1], [1, 0], [0.5, 0.5], [1, 1]] as const) verifier(creerMaisonEnChantier(plan('maison_artisan'), { ...plein, portes, fenetres }));
  });

  it('n’échafaude que la pierre', () => {
    const en = (mur: string): PlanMaison => ({ ...plan('chaumiere_simple'), pieces: plan('chaumiere_simple').pieces.map((q) => ({ ...q, mur })) });
    // Mêmes tas de part et d'autre (deux matériaux de mur) : seul l'échafaudage fait la différence.
    const [p, pierre] = [en('colombages'), en('pierre')];
    const abords = (m: PlanMaison): number => creerMaisonEnChantier(m, 0.35).length - creerMaisonEnChantier(m, 0.35, { abords: false }).length;
    expect(abords(pierre)).toBe(abords(p) + 1);
  });

  for (const id of PLANS.map((p) => p.id)) {
    it(`${id} : chaque moment se dessine, ombres comprises`, () => {
      for (const t of [0, 0.04, 0.13, 0.25, 0.4, 0.55, 0.7, 0.85, 0.93, 0.98, 1]) verifier(creerMaisonEnChantier(plan(id), t));
    });
  }

  it('bâtit aussi une maison faite de murs tracés', () => {
    let n = 0;
    const m = versMurs(plan('maison_artisan'), (p) => `${p}-${++n}`)!;
    expect(m.murs.length).toBeGreaterThan(4);
    for (const t of [0.1, 0.3, 0.6, 0.8, 0.97]) verifier(creerMaisonEnChantier(m, t));
  });

  it('peut se passer de ses abords', () => {
    expect(creerMaisonEnChantier(plan('chaumiere_simple'), 0.5, { abords: false }).length).toBeLessThan(creerMaisonEnChantier(plan('chaumiere_simple'), 0.5).length);
  });
});

describe('champs', () => {
  it('trouve le contour d’un groupe de cases', () => {
    const c = contoursCases(CASES);
    expect(c.length).toBe(1);
    expect(Math.abs(aire(c[0]!))).toBeCloseTo(CASES.length);
    // Un trou au milieu donne un second contour.
    const anneau = [0, 1, 2].flatMap((x) => [0, 1, 2].map((y) => ({ x, y }))).filter((p) => p.x !== 1 || p.y !== 1);
    expect(contoursCases(anneau).length).toBe(2);
  });
  for (const culture of CULTURES_DESSINEES) {
    it(`${culture} : tous les stades`, () => {
      for (const phase of ['friche', 'bechee', 'pousse', 'mure', 'moisson'] as const) {
        for (const fait of [0, 0.5, 1]) verifier(creerChamp(CASES, { culture, phase, fait, croissance: fait, herbes: 0.4 }, 5), false);
      }
      expect(creerChamp([], { culture, phase: 'mure' }, 5)).toEqual([]);
    });
  }
});

describe('bois, pierre et campement', () => {
  it('abat chaque essence, de l’entaille à la vieille souche', () => {
    // L'ombre d'un arbre nu demande un vrai canevas (`Path2D`) : ici, l'été seulement.
    const ete = [undefined];
    for (const e of [...ESSENCES_ABATTUES, 'pommier']) {
      verifier(creerArbreEntame(e, 0.5, { graine: 4 }), true, ete);
      for (const [ebranche, debite] of [[0, 0], [0.5, 0], [1, 0], [1, 0.5], [1, 1]] as const) verifier(creerArbreCouche(e, { graine: 4, ebranche, debite }), true, ete);
      for (const age of [0, 0.5, 1]) verifier(creerSouche(e, age, 4));
      verifier(creerBranchages(e, 1, 4));
    }
    verifier(creerFagots(3, 2));
    verifier(creerStere(0.6, 2));
  });
  it('exploite un rocher jusqu’au bout', () => {
    for (const k of [0, 0.1, 0.4, 0.8]) verifier(creerRocherExploite(k, { graine: 4 }));
    verifier(creerRocherExploite(1, { graine: 4 }));
  });
  it('nomme ses tas comme les ressources du jeu', () => {
    for (const t of TAS) {
      expect(Object.hasOwn(RESSOURCES, t), t).toBe(true);
      verifier(creerTas(t, 3, 0.5));
      expect(creerTas(t, 3, 0)).toEqual([]);
    }
  });
  it('la hutte finie est exactement la fin de son chantier, et sa recette celle des règles', () => {
    expect(recetteExterieur('hutte_branches')).toEqual({ par: 'objet', ...ABRIS.hutte_branches!.recette });
    const f = MOBILIER.hutte_branches;
    f.modeles.forEach((_, modele) => {
      const dessins = [creerExterieur('hutte_branches', 0, 0, 0, { graine: 7, modele }), creerHutte(7, { modele, avancement: 1 })];
      expect(dessins[0]!.map((o) => o.couche)).toEqual(dessins[1]!.map((o) => o.couche));
      const ombre = (l: ObjetScene[]): unknown => enregistrerOmbre(l, envPourHeure(15)).maillage?.sommets;
      expect(ombre(dessins[0]!)).toEqual(ombre(dessins[1]!));
      verifier(dessins[0]!);
    });
    // Tiroir du jeu et page : elle y est d'elle-même, à la place du mobilier.
    expect(entrees.filter((e) => e.id === 'hutte_branches' && RAYONS_JARDIN.find((r) => r.titre === 'Mobilier urbain')!.prend(e))).toHaveLength(1);
    const e = entrees.find((x) => x.id === 'hutte_branches')!;
    expect(coutsDe(e)[0]!.recette.materiaux).toEqual(ABRIS.hutte_branches!.recette.materiaux);
    expect(explicationDe(e)).toMatch(/premier abri.*Une seule personne/);
  });

  it('dresse la hutte, et n’éclaire que si le feu brûle', () => {
    for (const avancement of [0.2, 0.6, 1]) verifier(creerHutte(3, { avancement }));
    const lumieres = (etat: 'eteint' | 'braises' | 'allume'): number => creerFeuDeCamp(3, { etat }).flatMap((o) => o.lumieres?.(envPourHeure(23)) ?? []).reduce((s, l) => s + l.rayon * l.intensite, 0);
    expect(lumieres('eteint')).toBe(0);
    expect(lumieres('braises')).toBeGreaterThan(0);
    expect(lumieres('allume')).toBeGreaterThan(lumieres('braises') * 2);
  });
  it('dessine le petit matériel', () => {
    for (const n of [0, 1, 3, 6, 10, 30]) verifier(creerBabillard(3, { avis: n }));
    for (const t of OUTILS_DESSINES) for (const matiere of ['bois', 'fer'] as const) {
      verifier(creerOutil(t, 3, { matiere }), false);
      verifier(creerOutil(t, 3, { matiere, appuye: true }));
    }
    for (const o of [creerBaluchon(2), creerSacGraines('ble', 2), creerLettre(2), creerLettre(2, true), creerSiege(2), creerEtabli(2), creerEchelle(2), creerEchafaudage(4, 2), creerMenuiseries(1, 2, 3), creerMenuiseries(0, 1, 3), ...(['gerbes', 'moyette', 'meule'] as const).map((s) => creerGerbes(s, 2))]) verifier(o);
  });
});
