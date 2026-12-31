import { describe, expect, it } from 'vitest';
import { aChercher, chercher } from '../../src/jeu/interface/chercher';
import { lireSorte } from '../../src/jeu/interface/meubler/donnees';
import { creerExemple } from '../../src/jeu/interface/meubler/exemple';
import { PORTILLON, RUBRIQUES_BATIR, prixNeuf, sorte, sorteBatir, sorteDuMeuble, sortesDe, utiliteBatir, versionsDe } from '../../src/jeu/interface/meubler/rubriques';
import { entrees } from '../../src/jeu/interface/tiroirs/contenus';
import { typeDuStyle } from '../../src/modele';
import { telephone } from './outils';

/** Ce qui se choisissait dans les tiroirs de Bâtir en version 4.043 : rien ne doit devenir introuvable. */
const AVANT = {
  sols: 'terre_battue gravier bois pierre brique paves parquet carreaux damier carreaux_emailles parquet_panneaux dalles_cabochons marbre parquet_marquete mosaique_lapis parquet_royal marbre_couleurs',
  murs: 'bois torchis colombages pierre brique pierre_taille marbre',
  toits: 'chaume bardeaux lauzes tuiles tuiles_brunes ardoise tuiles_vernissees plomb cuivre toit_dore',
  portes: 'porte_planches porte_cloutee porte_chene porte_double porte_ferree portillon_lattes portillon_barreaux grille_forgee',
  fenetres: 'volet_bois toile_ciree fenetre_croisillons fenetre_losanges fenetre_saillie vitrail',
} as const;
const rubriques = Object.values(RUBRIQUES_BATIR);

describe('le tiroir Bâtir : une carte par sorte', () => {
  it('chaque matière et chaque modèle d’avant, une fois et une seule', () => {
    for (const r of rubriques) {
      const la = sortesDe(r).flatMap((s) => versionsDe(s).map((e) => e.id));
      expect([...la].sort(), r.id).toEqual(AVANT[r.id as keyof typeof AVANT].split(' ').sort());
      expect(sortesDe(r).some((s) => s.nom === 'Autres')).toBe(false);
      expect(new Set(sortesDe(r).map((s) => s.nom)).size).toBe(sortesDe(r).length);
    }
    // Et tout ce que portent les données : une matière neuve ne peut pas s'oublier.
    const donnees = entrees.filter((e) => ['sol', 'mur', 'toit', 'ouverture'].includes(e.source)).map((e) => e.cle).sort();
    expect(rubriques.flatMap((r) => sortesDe(r).flatMap((s) => versionsDe(s).map((e) => e.cle))).sort()).toEqual(donnees);
  });
  it('du moins cher au plus cher, et chaque fiche est bien de sa matière', () => {
    for (const s of rubriques.flatMap((r) => sortesDe(r))) {
      const prix = versionsDe(s).map((e) => prixNeuf(e.id, false, s.batir));
      expect(prix, s.id).toEqual([...prix].sort((a, b) => a - b));
      expect(prix[0], s.id).toBeGreaterThan(0);
      for (const e of versionsDe(s)) expect([e.source, utiliteBatir(s.batir!, e.id).length > 10]).toEqual([s.batir, true]);
    }
  });
  it('« bois » est un sol, un mur… et jamais un meuble ; les portillons restent à part', () => {
    expect([sorteBatir('sol', 'bois')?.id, sorteBatir('mur', 'bois')?.id, sorteDuMeuble('bois')]).toEqual(['b-sol-bois', 'b-mur-bois', undefined]);
    expect(versionsDe(sorte(PORTILLON)!).map((e) => e.id)).toEqual(['portillon_lattes', 'portillon_barreaux', 'grille_forgee']);
    for (const id of ['portes', 'fenetres'] as const) for (const s of RUBRIQUES_BATIR[id].sortes) for (const t of s.types) expect(typeDuStyle(t)).toBe(id === 'portes' ? 'porte' : 'fenetre');
  });
  it('dit ce que l’on peut faire, comme pour un meuble', () => {
    const v = lireSorte(creerExemple('installe'), sorte('b-toit-chaume')!);
    expect(v.meilleur).toMatchObject({ type: 'chaume', dispo: { ton: 'bon' } });
    expect(lireSorte(creerExemple('atelier'), sorte('b-sol-bois')!).versions.every((x) => x.dispo.texte === 'Possible')).toBe(true);
  });
});

describe('la loupe dans Bâtir', () => {
  const t = telephone();
  t.s.changerOutil('batir');
  const l = aChercher(t.s);
  it('trouve un mur et un sol, par la sorte ou par le nom entier', () => {
    expect(chercher(l, 'pierre').filter((x) => x.sorte?.batir).map((x) => x.sorte?.batir)).toEqual(expect.arrayContaining(['mur', 'sol', 'toit']));
    expect(chercher(l, 'colombages')[0]).toMatchObject({ rubrique: 'Maison', quoi: { quoi: 'entree', case: { nom: 'Mur' } } });
    expect(chercher(l, 'parquet cire')[0]).toMatchObject({ nom: 'Parquet ciré', rubrique: 'Maison' });
    expect(new Set(l.map((x) => x.cle)).size).toBe(l.length);
  });
  it('toutes les fiches d’avant s’y trouvent par leur nom', () => {
    for (const e of entrees.filter((x) => ['sol', 'mur', 'toit', 'ouverture'].includes(x.source))) expect(chercher(l, e.nom).some((x) => x.cle === `${e.source}/${e.id}` || (x.sorte?.batir === e.source && x.sorte.types.includes(e.id))), e.nom).toBe(true);
  });
  it('Murs, Sol et Toit du petit menu changent ce qui est choisi, avec le prix de toute la chose', () => {
    t.piece(6, 7, 11, 11);
    for (const [quoi, id] of [['mur', 'colombages'], ['sol', 'parquet'], ['toit', 'ardoise']] as const) {
      t.s.construire.changer(quoi);
      expect(t.s.construire.liste!.change!.mot).toBe('Changer');
      t.choisir(`${quoi}/${id}`);
    }
    const [m] = t.s.partie.etat.maisons;
    expect([m!.toit, m!.pieces[0]!.sol, m!.pieces[0]!.mur]).toEqual(['ardoise', 'parquet', 'colombages']);
  });
});
