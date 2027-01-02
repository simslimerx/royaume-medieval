import { IDS_DU_LOT } from '../../src/donnees/richesses-meubles';
import { describe, expect, it } from 'vitest';
import { MEUBLES } from '../../src/donnees/meubles';
import { MURS, SOLS, TOITS } from '../../src/donnees/materiaux';
import { FENETRES, PORTES, PORTILLONS } from '../../src/donnees/ouvertures';
import { METIERS } from '../../src/donnees/metiers';
import { PLANS } from '../../src/donnees/plans';
import { RECETTES_MURS, RECETTES_OUVERTURES, RECETTES_SOLS, RECETTES_TOITS, TRANSFORMATIONS, COPRODUCTIONS, type Recette } from '../../src/donnees/recettes';
import { coutExterieur, coutMeuble, coutRecette, coutRessource, devisMaison, recetteExterieur, recetteMeuble, valeurDemolition } from '../../src/economie';
import { exterieurs, meubles, niveauRequis } from './outils';

/** Prix exprimé en jours de salaire d'un paysan. */
const enJours = (total: number): number => total / METIERS.paysan.salaire;
const maison = (id: string): number => devisMaison(PLANS.find((p) => p.id === id)!.maison).total;

describe('équilibre des meubles', () => {
  it('dans une famille, le coût monte strictement avec le niveau', () => {
    // Les sept meubles neufs suivent le choix du créateur : deux, quatre et huit fois le simple, à leurs propres niveaux.
    const anciens = meubles.filter((m) => !IDS_DU_LOT.includes(m.id));
    for (const a of anciens) for (const b of anciens) {
      if (a.famille === b.famille && a.famille !== 'decor' && a.niveau < b.niveau) expect(coutMeuble(b.id).total, `${b.id} doit coûter plus que ${a.id}`).toBeGreaterThan(coutMeuble(a.id).total);
    }
  });

  it('le décor réunit des objets sans lien : seul le moins cher de chaque niveau monte', () => {
    const decors = meubles.filter((m) => m.famille === 'decor');
    const minima = [...new Set(decors.map((m) => m.niveau))].sort((a, b) => a - b).map((n) => Math.min(...decors.filter((m) => m.niveau === n).map((m) => coutMeuble(m.id).total)));
    expect(minima).toHaveLength(9);
    minima.forEach((c, i) => { if (i) expect(c, `niveau ${i + 1}`).toBeGreaterThan(minima[i - 1]!); });
    const [chat, chien, tabouret] = ['chat', 'chien', 'tabouret'].map((id) => coutMeuble(id).total);
    expect(chat).toBeLessThan(chien!);
    expect(chien).toBeLessThan(tabouret!);
  });

  it('un meuble ne demande aucune ressource débloquée après son niveau', () => {
    for (const m of meubles) expect(niveauRequis(recetteMeuble(m.id).materiaux), m.id).toBeLessThanOrEqual(m.niveau);
  });

  it('un meuble de trésor vaut bien moins que l’or qu’il garde : 15 % au plus dès le niveau 3, 20 % avant', () => {
    const tresors = Object.values(MEUBLES).filter((m) => m.categorie === 'tresor');
    expect(tresors).toHaveLength(9);
    for (const m of tresors) {
      if (!m.capacite || !('or' in m.capacite)) throw new Error(`${m.id} : capacité absente`);
      expect(coutMeuble(m.id).total / m.capacite.or, m.id).toBeLessThanOrEqual(m.niveau > 2 ? 0.15 : 0.2);
    }
  });

  it('un paysan s’offre une paillasse en trois jours environ, un lit en bois en trois semaines', () => {
    expect(enJours(coutMeuble('paillasse').total)).toBeGreaterThanOrEqual(2);
    expect(enJours(coutMeuble('paillasse').total)).toBeLessThanOrEqual(4);
    expect(enJours(coutMeuble('lit_bois').total)).toBeGreaterThanOrEqual(18);
    expect(enJours(coutMeuble('lit_bois').total)).toBeLessThanOrEqual(25);
  });

  it('un meuble royal est hors de portée d’un artisan, sans être absurde : de six mois à deux ans de son salaire', () => {
    for (const m of meubles.filter((x) => x.niveau === 9)) {
      const jours = coutMeuble(m.id).total / METIERS.menuisier.salaire;
      expect(jours, m.id).toBeGreaterThan(180);
      expect(jours, m.id).toBeLessThan(730);
    }
  });

  it('à un même niveau, l’écart du moins cher au plus cher reste raisonnable', () => {
    for (const niveau of new Set(meubles.map((m) => m.niveau))) {
      const c = meubles.filter((m) => m.niveau === niveau).map((m) => coutMeuble(m.id).total);
      expect(Math.max(...c) / Math.min(...c), `niveau ${niveau}`).toBeLessThan(15);
    }
  });
});

describe('équilibre de l’extérieur', () => {
  it('un objet ne demande aucune ressource débloquée après son niveau', () => {
    for (const e of exterieurs) expect(niveauRequis(recetteExterieur(e.id).materiaux), e.id).toBeLessThanOrEqual(e.niveau);
  });

  it('à un même niveau, l’écart entre objets posés, ou entre objets tracés, reste sous 100', () => {
    for (const niveau of new Set(exterieurs.map((e) => e.niveau))) for (const par of ['objet', 'metre']) {
      const c = exterieurs.filter((e) => e.niveau === niveau && recetteExterieur(e.id).par === par).map((e) => coutExterieur(e.id).total);
      if (c.length) expect(Math.max(...c) / Math.min(...c), `niveau ${niveau}, par ${par}`).toBeLessThan(100);
    }
  });
});

describe('équilibre des routes', () => {
  it('coûtent plus cher en montant de niveau ; la terre battue est surtout du travail, la pavée surtout de la pierre taillée', () => {
    const [terre, gravier, pavee] = ['route_terre', 'route_gravier', 'route_pavee'].map((id) => coutExterieur(id));
    expect(gravier!.total).toBeGreaterThan(terre!.total);
    expect(pavee!.total).toBeGreaterThan(gravier!.total);
    expect(terre!.mainDoeuvre / terre!.total).toBeGreaterThan(0.7);
    expect(pavee!.coutMateriaux).toBeGreaterThan(pavee!.mainDoeuvre);
    // Vingt mètres de terre battue : une dizaine de jours de paysan, à la portée du premier niveau.
    expect(enJours(20 * terre!.total)).toBeLessThan(15);
  });
});

describe('équilibre des maisons', () => {
  const croit = (fiches: Readonly<Record<string, { id: string; niveau: number }>>, recettes: Readonly<Record<string, Recette>>): void => {
    for (const a of Object.values(fiches)) {
      expect(niveauRequis(recettes[a.id]!.materiaux), a.id).toBeLessThanOrEqual(a.niveau);
      for (const b of Object.values(fiches)) if (a.niveau < b.niveau) expect(coutRecette(recettes[b.id]!).total, `${b.id} / ${a.id}`).toBeGreaterThan(coutRecette(recettes[a.id]!).total);
    }
  };

  it('murs, sols et toits coûtent plus cher en montant de niveau, avec des ressources déjà débloquées', () => {
    croit(MURS, Object.fromEntries(Object.entries(RECETTES_MURS).map(([id, r]) => [id, r.exterieur])));
    croit(MURS, Object.fromEntries(Object.entries(RECETTES_MURS).map(([id, r]) => [id, r.cloison])));
    croit(SOLS, RECETTES_SOLS);
    croit(TOITS, RECETTES_TOITS);
    for (const [id, r] of Object.entries(RECETTES_MURS)) expect(coutRecette(r.cloison).total, id).toBeLessThan(coutRecette(r.exterieur).total);
  });

  it('portes et fenêtres aussi, chacune dans sa famille', () => {
    for (const f of [PORTES, PORTILLONS, FENETRES]) croit(f, RECETTES_OUVERTURES);
    // À niveau égal, un portillon coûte moins cher qu'une porte de maison.
    for (const p of Object.values(PORTILLONS)) for (const q of Object.values(PORTES)) if (p.niveau === q.niveau) expect(coutRecette(RECETTES_OUVERTURES[p.id]!).total, p.id).toBeLessThan(coutRecette(RECETTES_OUVERTURES[q.id]!).total);
  });

  it('aucun gain à construire pour démolir, ni à fabriquer pour revendre au coût', () => {
    const chantiers = [...Object.values(RECETTES_MURS).flatMap((m) => [m.exterieur, m.cloison]), ...Object.values(RECETTES_SOLS), ...Object.values(RECETTES_TOITS), ...Object.values(RECETTES_OUVERTURES)].map((r) => coutRecette(r));
    for (const c of [...chantiers, coutExterieur('petite_serre'), coutExterieur('grande_serre'), ...PLANS.map((p) => devisMaison(p.maison))]) expect(valeurDemolition(c).valeur).toBeLessThan(c.total);
    const ventes = [
      ...Object.entries(TRANSFORMATIONS).map(([id, t]): [Recette, number] => [t, t.produit * coutRessource(id as 'bois')]),
      ...Object.values(COPRODUCTIONS).map((c): [Recette, number] => [c, Object.entries(c.produits).reduce((s, [id, p]) => s + p.quantite * coutRessource(id as 'bois'), 0)]),
    ];
    for (const [r, vente] of ventes) expect(vente).toBeCloseTo(coutRecette(r).total);
  });

  it('une chaumière vide vaut environ deux mois de salaire de paysan', () => {
    expect(enJours(maison('chaumiere_simple'))).toBeGreaterThanOrEqual(45);
    expect(enJours(maison('chaumiere_simple'))).toBeLessThanOrEqual(75);
  });

  it('la chaumière double coûte plus que la simple', () => {
    expect(maison('chaumiere_double')).toBeGreaterThan(maison('chaumiere_simple'));
  });

  it('garde les écarts validés : maison d’artisan ≈ 7 chaumières, mur de marbre ≈ 19 murs de bois', () => {
    const artisan = maison('maison_artisan') / maison('chaumiere_simple');
    expect(artisan).toBeGreaterThanOrEqual(6.5);
    expect(artisan).toBeLessThanOrEqual(7.5);
    const marbre = coutRecette(RECETTES_MURS.marbre!.exterieur).total / coutRecette(RECETTES_MURS.bois!.exterieur).total;
    expect(marbre).toBeGreaterThanOrEqual(18);
    expect(marbre).toBeLessThanOrEqual(20);
  });

  it('une famille de paysans mange avec une partie d’un salaire', () => {
    expect(2 * coutRessource('pain') + coutRessource('legumes')).toBeLessThan(METIERS.paysan.salaire);
  });
});
