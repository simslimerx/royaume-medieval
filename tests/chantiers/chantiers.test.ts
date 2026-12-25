import { describe, expect, it } from 'vitest';
import { explicationDe } from '../../src/catalogue/complet';
import { coutsDe } from '../../src/catalogue/couts';
import { MOBILIER } from '../../src/donnees/mobilier';
import { recetteExterieur } from '../../src/economie';
import { entreesDe, listerCatalogue } from '../../src/catalogue';
import { RAYONS_JARDIN, entrees } from '../../src/jeu/interface/tiroirs/contenus';
import { creerExterieur } from '../../src/rendu/exterieur';
import { ABRIS, RECETTES_OBJETS } from '../../src/simulation/donnees/chantiers';
import { BABILLARD } from '../../src/simulation/donnees/vocations';
import { EPOUVANTAIL } from '../../src/simulation/donnees/travaux';
import type { Climat } from '../../src/carte/contrat';
import { PLANS } from '../../src/donnees/plans';
import { enregistrerOmbre } from '../../src/jeu/moteur/enregistreur';
import type { PlanMaison } from '../../src/modele/plan';
import { versMurs } from '../../src/modele/pont';
import {
  CULTURES_DESSINEES, ESSENCES_ABATTUES, OUTILS_DESSINES, TAS, avancementDe, avancementGlobal, creerArbreCouche, creerArbreEntame, creerBabillard, creerBaluchon, creerBranchages, creerChamp,
  creerEchafaudage, creerEchelle, creerEtabli, creerFagots, creerFeuDeCamp, creerGerbes, creerHutte, creerLettre, creerMaisonEnChantier, creerOutil, creerRocherExploite, creerSacGraines, creerSiege, creerSouche, creerStere, creerTas, creerMenuiseries, CHARGES_MAX, chargeDUnVoyage, creerTasAuSol, creerTerreNue, creerBaiesDeBuisson, creerBranchesAuSol, creerPierresAuSol, piecesQuiRestent, paliersDeTas, quantiteDuPalier, estTas, sorteDeTas, tailleDeTas, etapeEnCours, etapesChantier, partPortes,
} from '../../src/rendu/chantiers';
import { type VueChamp, carreauxDuChamp, creerApercuChamp, creerBornage, creerCarreau, etatDuChamp, vignetteCulture } from '../../src/rendu/chantiers';
import { EMPRISE_HALTE, MARQUES_BABILLARD, PLACE_CLIENT, PLACE_MARCHAND, creerHalteMarchand, marqueDe } from '../../src/rendu/chantiers';
import { CHARGE_PLEINE, EMPRISE_CARAVANE, cleCaravane, creerCaravane, piecesDeCaravane } from '../../src/rendu/chantiers';
import { ETATS_COLLET, ETATS_LIGNE, VIGNETTES_PECHE, creerCollet, creerFilDePeche, creerGibier, creerLigne, creerPoissons, creerTrouDansLaGlace, optionsDuCollet, vignettePeche } from '../../src/rendu/chantiers';
import { PILLEURS, creerPilleurs, positionPilleur } from '../../src/rendu/chantiers';
import { creerEpouvantail } from '../../src/rendu/mobilier/epouvantail';
import { contoursCases } from '../../src/rendu/chantiers/champs';
import type { ObjetScene } from '../../src/rendu/contrat';
import { envPourHeure } from '../../src/rendu/env';
import { aire } from '../../src/rendu/formes';
import { RESSOURCES } from '../../src/donnees/ressources';
import { creerAlea } from '../../src/rendu/alea';
import { TEINTES_ROCHE } from '../../src/rendu/nature/roche';
import { teinteDeRocher } from '../../src/rendu/nature/rochers';
import { RAMASSAGE } from '../../src/simulation/donnees/travaux';
import { CAPACITE_PORTAGE } from '../../src/simulation/donnees/besoins';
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

  it('peut garder ses abords sans les tas inventés', () => {
    const p = plan('chaumiere_simple');
    for (const t of [0.15, 0.35, 0.6, 0.75, 0.9]) {
      const [tout, sansTas, rien] = [{}, { tas: false }, { abords: false }].map((o) => creerMaisonEnChantier(p, t, o).length) as [number, number, number];
      expect(sansTas).toBeLessThan(tout);
      expect(creerMaisonEnChantier(p, t, { tas: true })).toHaveLength(tout);
      // L'échelle, l'établi ou les menuiseries sont toujours là.
      if (t > 0.3 && t < 0.9) expect(sansTas).toBeGreaterThan(rien);
    }
    const ombre = (tas?: boolean): number => enregistrerOmbre(creerRocherExploite(0.5, { graine: 5, tas }), envPourHeure(15)).maillage!.sommets.length;
    expect(ombre(false)).toBeLessThan(ombre());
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

describe('babillard, touffes fauchées et marchand', () => {
  const ombre = (o: ObjetScene[]): number[] => [...enregistrerOmbre(o, envPourHeure(15)).maillage!.sommets];

  it('le babillard a sa fiche, la recette des règles et ses feuilles', () => {
    expect(BABILLARD.type in MOBILIER).toBe(true);
    expect(recetteExterieur('babillard')).toEqual({ par: 'objet', ...RECETTES_OBJETS.babillard });
    for (const modele of [0, 1]) for (const feuilles of [undefined, 0, 8, [{ id: 'avis-1', permanent: true, presse: false }]]) verifier(creerExterieur('babillard', 0, 0, 0, { graine: 3, modele, feuilles }));
    expect(new Set(Array.from({ length: 200 }, (_, g) => marqueDe(g))).size).toBe(MARQUES_BABILLARD.length);
    // Le tiroir peut le cacher tant que les ouvriers attendent : on lit le catalogue entier.
    const fiche = listerCatalogue().sections.flatMap(entreesDe).find((e) => e.id === 'babillard')!;
    expect(explicationDe(fiche)).toMatch(/tes gens viennent les lire/);
    expect(RAYONS_JARDIN.find((r) => r.titre === 'Mobilier urbain')!.prend(fiche)).toBe(true);
  });

  it('une touffe fauchée raccourcit peu à peu ; sans l’option, rien ne change', () => {
    for (const type of ['herbes_hautes', 'fougere', 'roseaux']) for (const modele of [0, 1]) {
      const de = (fauchee?: number): number[] => ombre(creerExterieur(type, 0, 0, 0, { graine: 9, modele, fauchee }));
      expect(de(0)).toEqual(de());
      const tailles = [0, 0.25, 0.5, 0.75, 1].map((f) => de(f).length);
      expect(tailles).toEqual([...tailles].sort((a, b) => b - a));
      expect(tailles[4]).toBeLessThan(tailles[0]!);
    }
  });

  it('la halte du marchand tient dans son emprise, marchand et client compris', () => {
    for (const temps of [undefined, 3, 40]) verifier(creerHalteMarchand(3, { temps }));
    for (const p of [PLACE_MARCHAND, PLACE_CLIENT]) expect(p.x > EMPRISE_HALTE.x0 && p.x < EMPRISE_HALTE.x1 && p.y > EMPRISE_HALTE.y0 && p.y < EMPRISE_HALTE.y1).toBe(true);
  });
});

describe('caravane du départ', () => {
  const VIDE = { murs: 0, plancher: 0, toit: 0, portes: 0, fenetres: 0, lits: 0 };

  it('se dessine pleine, entamée et vide, dans son emprise', () => {
    for (const reste of [undefined, { murs: 7.5, toit: 3, lits: 0 }, VIDE]) for (const ane of [true, false]) verifier(creerCaravane(5, { reste, ane }));
    expect(creerCaravane(5, { reste: VIDE, ane: false })).toHaveLength(1);
    expect(EMPRISE_CARAVANE.x1 - EMPRISE_CARAVANE.x0).toBeGreaterThan(3);
  });

  it('les pièces partent une à une, la dernière à zéro seulement', () => {
    for (const k of ['murs', 'plancher', 'toit'] as const) {
      const vues = Array.from({ length: 201 }, (_, i) => piecesDeCaravane({ [k]: CHARGE_PLEINE[k] * (1 - i / 200) })[k]);
      for (let i = 1; i < vues.length; i++) expect([0, 1]).toContain(vues[i - 1]! - vues[i]!);
      expect(vues[0]).toBe(piecesDeCaravane()[k]);
      expect(vues[199]).toBe(1);
      expect(vues[200]).toBe(0);
    }
    expect(piecesDeCaravane(VIDE)).toEqual(VIDE);
    expect(cleCaravane({ murs: 15.9 })).toBe(cleCaravane());
    expect(cleCaravane({ lits: 0 })).not.toBe(cleCaravane());
    // Une charge de départ sans plancher, ou un reste plus grand que prévu, ne casse rien.
    expect(piecesDeCaravane({ murs: 99, plancher: 3 }, { ...CHARGE_PLEINE, plancher: 0 })).toMatchObject({ murs: 8, plancher: 0 });
  });
});

describe('retouches du chantier', () => {
  const dessous = (o: ObjetScene[]): number[] => [...enregistrerOmbre(o, envPourHeure(17)).maillage!.sommets];

  it('des volets de bois à la place des vitres, sans rien changer d’autre', () => {
    for (const volets of [undefined, false, true, 1, 9]) for (const [p, f] of [[1, 2], [0, 4], [1, 0]] as const) verifier(creerMenuiseries(p, f, 3, { volets }));
    expect(dessous(creerMenuiseries(1, 2, 3, { volets: true }))).toEqual(dessous(creerMenuiseries(1, 2, 3)));
    expect(creerMenuiseries(0, 0, 3, { volets: true })).toEqual([]);
  });

  it('la caravane vide ne porte plus l’ombre de ses arceaux', () => {
    // Rien au-delà de la caisse et de la bâche roulée : l'arceau arrière projetait à 1,95 m de haut.
    const env = envPourHeure(17);
    const vide = creerCaravane(3, { ane: false, reste: { murs: 0, plancher: 0, toit: 0, portes: 0, fenetres: 0, lits: 0 } });
    const { maillage } = enregistrerOmbre(vide, env);
    const s = maillage!.sommets;
    const arriere = Array.from({ length: s.length / 3 }, (_, i) => [s[i * 3 + 1]!, s[i * 3 + 2]!] as const).filter(([y]) => y > 1.2);
    expect(arriere.length).toBeGreaterThan(0);
    expect(Math.max(...arriere.map(([, h]) => h))).toBeLessThan(1);
  });
});

describe('pêche et collets', () => {
  it('collets, lignes, prises et trou de glace, dans tous leurs états', () => {
    for (const etat of ETATS_COLLET) for (const espece of ['lapin', 'lievre'] as const) verifier(creerCollet(5, { etat, espece }));
    for (const etat of ETATS_LIGNE) for (const temps of [undefined, 3.3]) {
      verifier(creerLigne(5, { etat, temps }));
      verifier(creerFilDePeche(5, { etat, temps, de: { x: 1, y: 0 }, vers: { x: 2, y: 1 } }), false);
      verifier(creerTrouDansLaGlace(5, { ligne: etat, temps }));
    }
    for (const ouvert of [0, 0.5, 1]) verifier(creerTrouDansLaGlace(5, { ouvert }), false);
    for (const pose of ['herbe', 'jonc', 'panier'] as const) for (const nombre of [1, 3, 40]) verifier(creerPoissons(5, { nombre, pose }));
    for (const espece of ['lapin', 'lievre'] as const) verifier(creerGibier(5, { espece, nombre: 9 }));
    expect([...creerPoissons(5, { nombre: 0 }), ...creerGibier(5, { nombre: 0 })]).toEqual([]);
    for (const q of VIGNETTES_PECHE) expect(vignettePeche(q)).toHaveLength(1);
  });

  it('un poisson de plus ne déplace pas les autres, et les règles choisissent l’état du collet', () => {
    const ombre = (o: ObjetScene[]): number[] => [...enregistrerOmbre(o, envPourHeure(15)).maillage!.sommets];
    for (const pose of ['herbe', 'jonc'] as const) for (let n = 1; n < 5; n++) {
      const avant = ombre(creerPoissons(7, { nombre: n, pose }));
      expect(ombre(creerPoissons(7, { nombre: n + 1, pose })).slice(0, avant.length)).toEqual(avant);
    }
    expect(optionsDuCollet({})).toEqual({ etat: 'tendu' });
    expect(optionsDuCollet({ prise: { espece: 'lievre' } })).toEqual({ etat: 'pris', espece: 'lievre' });
    expect(['poisson', 'poisson_fume', 'viande'].map(sorteDeTas)).toEqual(['poissons', 'poissons', 'viandes']);
  });
});

describe('épouvantail et pilleurs', () => {
  const ou = Array.from({ length: 30 }, (_, i) => ({ x: (i % 6) + 0.5, y: Math.floor(i / 6) + 0.5 }));

  it('a sa fiche, la recette des règles et une ombre, même quand il se balance', () => {
    expect(recetteExterieur('epouvantail')).toEqual({ par: 'objet', ...RECETTES_OBJETS.epouvantail });
    expect(EPOUVANTAIL.type in MOBILIER).toBe(true);
    MOBILIER.epouvantail.modeles.forEach((_, modele) => {
      verifier(creerExterieur('epouvantail', 2, 2, 0.3, { graine: 5, modele }));
      verifier(creerEpouvantail({ graine: 5, modele, usure: 0.5, nuance: (c) => c }, 0.06));
    });
    expect(explicationDe(entrees.find((e) => e.id === 'epouvantail')!)).toMatch(/oiseaux des champs/);
  });

  it('les oiseaux restent près de leur case, sans saut, puis s’en vont', () => {
    for (const espece of ['corneille', 'moineau'] as const) for (let i = 0; i < 4; i++) {
      let avant = positionPilleur(ou, 3, i, 0, { espece });
      for (let t = 0.05; t < 20; t += 0.05) {
        const p = positionPilleur(ou, 3, i, t, { espece });
        expect(Math.hypot(p.x - avant.x, p.y - avant.y)).toBeLessThan(0.35);
        expect(p.x > -1.1 && p.x < 7.1 && p.y > -1.1 && p.y < 6.1).toBe(true);
        avant = p;
      }
      const loin = positionPilleur(ou, 3, i, 20, { espece, envol: 0.99 });
      expect(Math.hypot(loin.x - avant.x, loin.y - avant.y)).toBeGreaterThan(12);
      expect(positionPilleur(ou, 3, i, 20, { espece, arrivee: 1 })).toEqual(positionPilleur(ou, 3, i, 20, { espece }));
    }
    verifier(creerPilleurs(ou, 3, 5, { envol: 0.4 }));
    expect(creerPilleurs(ou, 3, 5)).toHaveLength(5);
    expect(creerPilleurs(ou, 3, 5, { quoi: 'mure' }).every((o) => o.couche === 'exterieurHaut')).toBe(true);
    for (const vide of [creerPilleurs([], 3, 5), creerPilleurs(ou, 3, 5, { envol: 1 }), creerPilleurs(ou, 3, 5, { arrivee: 0 })]) expect(vide).toEqual([]);
    expect(PILLEURS.corneille.longueur).toBeGreaterThan(PILLEURS.moineau.longueur);
  });

  it('un champ pillé se repeint, un champ intact garde ses clés', () => {
    const v: VueChamp = { culture: 'ble', phase: 'pousse', croissance: 0.05, herbes: 0 };
    const cles = (x: VueChamp): string[] => carreauxDuChamp(CASES, etatDuChamp(x), 5).map((c) => c.cle);
    expect(cles({ ...v, pille: 0 })).toEqual(cles(v));
    expect(cles({ ...v, pille: 1 })).not.toEqual(cles(v));
  });
});

describe('champs par carreaux', () => {
  // En L, à cheval sur plusieurs carreaux, dans l'ordre du travail : un aller, un retour.
  const GRAND = Array.from({ length: 19 }, (_, y) => Array.from({ length: 21 }, (_, x) => ({ x: (y % 2 ? 20 - x : x) + 5, y: y + 6 }))).flat().filter((c) => c.x < 14 || c.y > 12);
  const vue = (v: Partial<VueChamp>): VueChamp => ({ culture: 'ble', phase: 'mure', croissance: 1, herbes: 0, ...v });
  const cles = (v: VueChamp, cases = GRAND): string[] => carreauxDuChamp(cases, etatDuChamp(v), 5).map((c) => c.cle);

  it('peint chaque mètre carré une seule fois, bord compris', () => {
    const vus = new Map<string, number>();
    for (const { sujet } of carreauxDuChamp(GRAND, etatDuChamp(vue({})), 5)) for (const p of sujet.places) for (let y = p.y0; y < Math.floor(p.y1); y++) for (let x = p.x0; x < Math.floor(p.x1); x++) vus.set(`${x},${y}`, (vus.get(`${x},${y}`) ?? 0) + 1);
    expect([...vus.values()].every((n) => n === 1)).toBe(true);
    for (const c of GRAND) for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) expect(vus.get(`${c.x + dx},${c.y + dy}`), `${c.x + dx},${c.y + dy}`).toBe(1);
  });

  it('ne repeint que les carreaux touchés par la case travaillée', () => {
    const a = (n: number): string[] => cles(vue({ travail: { genre: 'recolter', avancement: n / GRAND.length } }));
    const tout = a(0).length;
    expect(tout).toBeGreaterThan(6);
    expect(new Set(a(0)).size).toBe(tout);
    for (let n = 1; n < GRAND.length; n += 7) {
      const avant = new Set(a(n - 1));
      const neuves = a(n).filter((c) => !avant.has(c)).length;
      expect(neuves).toBeGreaterThan(0);
      expect(neuves).toBeLessThanOrEqual(4);
    }
    // Rien ne change entre deux paliers ; tout change au suivant.
    expect(cles(vue({ phase: 'pousse', croissance: 0.5 }))).toEqual(cles(vue({ phase: 'pousse', croissance: 0.52 })));
    expect(cles(vue({ phase: 'pousse', croissance: 0.6 }))).not.toEqual(cles(vue({ phase: 'pousse', croissance: 0.5 })));
  });

  it('dit l’état que donnent les règles, et se passe à un ouvrier', () => {
    expect(etatDuChamp(vue({ phase: 'friche', travail: { genre: 'becher', avancement: 0.3 } }))).toEqual({ culture: 'ble', phase: 'friche', fait: 0.3 });
    expect(etatDuChamp(vue({ phase: 'bechee', travail: { genre: 'apporter_graines', avancement: 0 } })).fait).toBe(0);
    expect(etatDuChamp(vue({ phase: 'pousse', croissance: 0.4, herbes: 0.6, travail: { genre: 'desherber', avancement: 0.5 } }))).toMatchObject({ desherbe: 0.5, herbes: 0.6 });
    expect(carreauxDuChamp([], etatDuChamp(vue({})), 5)).toEqual([]);
    for (const { sujet } of carreauxDuChamp(GRAND, etatDuChamp(vue({})), 5)) {
      expect(JSON.parse(JSON.stringify(sujet))).toEqual(sujet);
      verifier(creerCarreau(sujet), false);
    }
  });

  it('la soif et l’arrosage : quatre crans, case par case, rien sans eux', () => {
    const pousse = vue({ phase: 'pousse', croissance: 0.5 });
    expect(etatDuChamp({ ...pousse, soif: 0, arrose: false })).toEqual(etatDuChamp(pousse));
    expect(cles({ ...pousse, soif: 0, arrose: false })).toEqual(cles(pousse));
    expect(new Set(Array.from({ length: 101 }, (_, i) => cles({ ...pousse, soif: i / 100 })[0])).size).toBe(5);
    expect(etatDuChamp({ ...pousse, soif: 0.7, travail: { genre: 'arroser', avancement: 0.5 } })).toMatchObject({ soif: 0.7, arrose: 0.5 });
    expect(etatDuChamp({ ...pousse, arrose: true }).arrose).toBe(1);
    // Une friche n'a pas soif.
    expect(cles(vue({ phase: 'friche', soif: 1, arrose: true }))).toEqual(cles(vue({ phase: 'friche' })));
    const seau = (n: number): string[] => cles({ ...pousse, soif: 1, travail: { genre: 'arroser', avancement: n / GRAND.length } });
    for (let n = 1; n < GRAND.length; n += 23) {
      const avant = new Set(seau(n - 1));
      const neuves = seau(n).filter((c) => !avant.has(c)).length;
      expect(neuves).toBeGreaterThan(0);
      expect(neuves).toBeLessThanOrEqual(4);
    }
    for (const { sujet } of carreauxDuChamp(GRAND, etatDuChamp({ ...pousse, soif: 1, arrose: true }), 5)) {
      expect(JSON.parse(JSON.stringify(sujet))).toEqual(sujet);
      verifier(creerCarreau(sujet), false);
    }
  });

  it('chaque culture a sa clé, son tracé, son tas et sa vignette', () => {
    const vues = CULTURES_DESSINEES.map((culture) => cles(vue({ culture }))[0]);
    expect(new Set(vues).size).toBe(CULTURES_DESSINEES.length);
    expect(cles(vue({ culture: 'ble', espece: 'seigle' }))).toEqual(cles(vue({ culture: 'seigle' })));
    for (const culture of CULTURES_DESSINEES) {
      verifier(creerApercuChamp(GRAND, 3, { culture }));
      expect(vignetteCulture(culture)).toHaveLength(1);
      if (culture === 'chanvre') continue;
      expect(sorteDeTas(culture), culture).not.toBe('divers');
      verifier(creerTasAuSol(culture, 3 * chargeDUnVoyage(culture), 5));
    }
  });

  it('borne et annonce le tracé', () => {
    verifier(creerBornage(GRAND, 3));
    verifier(creerApercuChamp(GRAND, 3, { culture: 'legumes', refusees: [{ x: 1, y: 1 }], valide: false }));
    expect(creerApercuChamp([], 3)).toEqual([]);
  });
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
    // Tiroir du jeu et page : elle y est d'elle-même, dans l'onglet « Abris ».
    expect(entrees.filter((e) => e.id === 'hutte_branches' && RAYONS_JARDIN.find((r) => r.titre === 'Abris')!.prend(e))).toHaveLength(1);
    const e = entrees.find((x) => x.id === 'hutte_branches')!;
    expect(coutsDe(e)[0]!.recette.materiaux).toEqual(ABRIS.hutte_branches!.recette.materiaux);
    expect(explicationDe(e)).toMatch(/premier abri.*Une seule personne/);
  });

  it('pose un petit tas à terre pour chaque ressource, en trois tailles', () => {
    expect([1, 4, 5, 14, 15, 200].map(tailleDeTas)).toEqual([1, 1, 2, 2, 3, 3]);
    expect(['fruits', 'legumes', 'ble', 'fourrage', 'farine', 'outils', 'inconnue'].map(sorteDeTas)).toEqual(['fruits', 'legumes', 'gerbes', 'foin', 'sacs', 'divers', 'divers']);
    for (const r of [...Object.keys(RESSOURCES), 'inconnue']) for (const q of [0.5, 9, 40]) verifier(creerTasAuSol(r, q, 5));
    for (const r of ['fruits', 'bois', 'toString']) expect(creerTasAuSol(r, 0, 5)).toEqual([]);
    expect(estTas('fruits')).toBe(false);
  });

  it('fait grandir le tas d’un élément à chaque charge, sans bouger les autres', () => {
    expect([chargeDUnVoyage('bois'), chargeDUnVoyage('ble'), chargeDUnVoyage('toString')]).toEqual([4, 8, 4].map((n) => (n * CAPACITE_PORTAGE) / 4));
    const ombre = (r: string, n: number): number[] => [...enregistrerOmbre(creerTasAuSol(r, n * chargeDUnVoyage(r), 5), envPourHeure(15)).maillage!.sommets];
    for (const r of [...Object.keys(RESSOURCES), 'inconnue']) {
      // Chaque palier se retrouve à partir de sa quantité, et le nombre ne redescend jamais.
      for (let p = 0; p <= CHARGES_MAX * 3; p++) expect(paliersDeTas(r, quantiteDuPalier(r, p)), `${r} ${p}`).toBe(p);
      expect(paliersDeTas(r, 1e6)).toBe(CHARGES_MAX * 3);
    }
    for (const r of ['bois', 'pierre', 'ble', 'fruits', 'outils']) {
      let avant = ombre(r, 1);
      for (let n = 2; n <= CHARGES_MAX; n++) {
        const s = ombre(r, n);
        expect(s.length, `${r} ${n}`).toBeGreaterThan(avant.length);
        expect(s.slice(0, avant.length)).toEqual(avant);
        avant = s;
      }
      // Au-delà du plafond, plus rien ne change.
      expect(ombre(r, 40)).toEqual(avant);
    }
    expect([0, -1, NaN].map((q) => paliersDeTas('bois', q))).toEqual([0, 0, 0]);
    expect(paliersDeTas('bois', 0.01)).toBe(1);
  });

  it('montre autant de branches, de pierres et de baies que les règles en donnent', () => {
    for (const r of ['bois', 'pierre', 'fruits'] as const) {
      const nb = RAMASSAGE[r];
      for (let n = 0; n <= nb; n++) expect(piecesQuiRestent(r, n / nb)).toBe(n);
      expect([piecesQuiRestent(r, 5), piecesQuiRestent(r, -1)]).toEqual([nb, 0]);
    }
    const rocher = { id: 's:1:2:3', modele: 2 };
    for (const reste of [1, 0.5, 0.2]) {
      const objets = [...ESSENCES_ABATTUES, 'pommier'].flatMap((essence) => creerBranchesAuSol(3, { reste, essence, rayon: 2 }));
      objets.push(...creerPierresAuSol(3, { reste, rocher }), ...creerBaiesDeBuisson(3, { reste }));
      expect(objets).toHaveLength(ESSENCES_ABATTUES.length + 3);
      // Des milliers sur la carte : ni ombre portée, ni lumière.
      expect(objets.every((o) => !o.dessinerOmbre && !o.lumieres)).toBe(true);
    }
    for (const creer of [creerBranchesAuSol, creerPierresAuSol, creerBaiesDeBuisson]) expect(creer(3, { reste: 0 })).toEqual([]);
  });

  it('les petites pierres ont la teinte de leur rocher', () => {
    const alea = creerAlea(12 + 2 * 71);
    alea.entre(0.92, 1.05);
    expect(teinteDeRocher(2, 12)).toBe(alea.choix(TEINTES_ROCHE));
  });

  it('referme la terre nue avec le temps, sans jamais projeter d’ombre', () => {
    for (const reste of [1, 0.4, 0.05]) for (const rayon of [0.2, 0.6, 5]) {
      const o = creerTerreNue(4, { reste, rayon });
      expect(o.map((q) => q.couche)).toEqual(['sol']);
      expect(o[0]!.dessinerOmbre).toBeUndefined();
    }
    expect(creerTerreNue(4, { reste: 0 })).toEqual([]);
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
