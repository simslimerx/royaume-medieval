import { D_ATELIER, TROPHEES } from '../../src/donnees/meubles';
import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { CACHES } from '../../src/jeu/interface/ajouts';
import { type Trouvable, aChercher, aplatir, chercher } from '../../src/jeu/interface/chercher';
import { sortesDe, versionsDe, RUBRIQUES } from '../../src/jeu/interface/meubler/rubriques';
import { allumer } from '../../src/jeu/interface/morceaux';
import { sansCaravane } from '../../src/jeu/interface/royaume/exemple';
import { choisirMateriau, entrees } from '../../src/jeu/interface/tiroirs/contenus';
import { brancherCarte, nouvellePartieCarte } from '../../src/modele';
import { commencer } from '../../src/simulation';
import { telephone } from './outils';

let base: EtatJeu;
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  const r = commencer(nouvellePartieCarte({ taille: 'petite', graine: 7 }));
  if (!r.ok) throw new Error(r.raison);
  const tout = allumer(sansCaravane(r.etat), true);
  // Au sommet des trente niveaux, tout ce qui existe se montre : la loupe a tout à trouver.
  base = { ...tout, simulation: { ...tout.simulation!, richesse: { ...tout.simulation!.richesse!, niveau: 30, rang: 6 } } };
});
const dans = (outil: 'batir' | 'meubler' | 'jardin' | 'terrain'): Trouvable[] => {
  const t = telephone(base);
  if (outil === 'batir') t.s.changerOutil('batir');
  else t.s.changerOnglet(outil);
  return aChercher(t.s);
};
const noms = (l: readonly Trouvable[]): string[] => l.map((x) => x.nom);

describe('la loupe des tiroirs', () => {
  it('les ateliers de l’élevage, par leur nom ou par ce qu’ils donnent', () => {
    const [meubles, jardin] = [dans('meubler'), dans('jardin')];
    expect(noms(chercher(meubles, 'rouet'))[0]).toBe('Rouet');
    for (const mot of ['egouttoir', 'fromages', 'lait']) expect(noms(chercher(meubles, mot)), mot).toContain('Égouttoir à fromage');
    for (const mot of ['chandelles', 'suif', 'bougies']) expect(noms(chercher(meubles, mot)), mot).toContain('Moule à chandelles');
    // La laine sert au rouet et aux mèches : une seule réponse pour la carte « Ateliers », qui ouvre les trois.
    for (const mot of ['laine', 'pelotes']) expect(chercher(meubles, mot).some((x) => x.sorte?.id === 'ateliers'), mot).toBe(true);
    for (const mot of ['tanneur', 'cuir', 'peaux']) expect(noms(chercher(jardin, mot)), mot).toContain('Cuve de tanneur');
    expect(noms(chercher(jardin, 'miel')).some((n) => /[Rr]uche/.test(n))).toBe(true);
  });
  it('un entrepôt et un transporteur se cherchent partout, et mènent à la page Royaume', () => {
    for (const mode of ['meubler', 'jardin', 'batir'] as const) for (const mot of ['entrepot', 'Entrepôt', 'transporteur']) expect(noms(chercher(dans(mode), mot))[0], `${mode}, ${mot}`).toBe(mot === 'transporteur' ? 'Transporteur' : 'Entrepôt');
  });
  it('sans accents ni majuscules, dès la première lettre, toutes rubriques confondues', () => {
    expect(aplatir('Épouvantail d’Œuf')).toBe('epouvantail d oeuf');
    const jardin = dans('jardin');
    expect(noms(chercher(jardin, 'EPOU'))[0]).toBe('Épouvantail');
    expect(new Set(jardin.map((x) => x.rubrique)).size).toBe(7);
    const p = chercher(jardin, 'p');
    expect(p.length).toBeGreaterThan(3);
    // Ce qui commence par la lettre vient d'abord.
    expect(aplatir(p[0]!.nom)).toMatch(/^p/);
    expect(new Set(p.map((x) => x.rubrique)).size).toBeGreaterThan(1);
  });
  it('par l’utilité : l’eau mène au puits, dormir au lit', () => {
    expect(noms(chercher(dans('jardin'), 'arroser'))).toContain('Puits');
    expect(noms(chercher(dans('meubler'), 'dort'))).toContain('Lit');
    expect(noms(chercher(dans('terrain'), 'etang'))).toEqual(['Creuser']);
  });
  it('les plus proches d’abord ; la sorte une seule fois, ses versions sont dans son petit menu', () => {
    const l = chercher(dans('meubler'), 'lit');
    expect(l[0]).toMatchObject({ nom: 'Lit', rubrique: 'Dormir', quoi: { quoi: 'sorte' } });
    expect(noms(l).filter((n) => /^Lit/.test(n))).toEqual(['Lit']);
    expect(noms(chercher(dans('meubler'), 'lit planches'))[0]).toMatch(/planches/);
  });
  it('« eau », « dormir », « champ », « chaise » : l’utilité passe avant le milieu d’un mot, et rien ne sort deux fois', () => {
    const eau = noms(chercher(dans('jardin'), 'eau'));
    // Le moulin à eau porte le mot dans son nom.
    expect(new Set(eau.slice(0, 4))).toEqual(new Set(['Moulin à eau', 'Puits', 'Abreuvoir', 'Fontaine']));
    for (const n of ['Bouleau', 'Panneau', 'Pancarte']) if (eau.includes(n)) expect(eau.indexOf(n), n).toBeGreaterThan(eau.indexOf('Puits'));
    expect(noms(chercher(dans('meubler'), 'dormir'))[0]).toBe('Lit');
    expect(noms(chercher(dans('terrain'), 'champ'))[0]).toBe('Champ');
    expect(noms(chercher(dans('jardin'), 'champ'))[0]).toBe('Champ');
    expect(noms(chercher(dans('meubler'), 'chaise')).filter((n) => n === 'Chaise')).toHaveLength(1);
    for (const [outil, mot] of [['meubler', 'chaise'], ['meubler', 'bois'], ['jardin', 'a'], ['batir', 'pierre']] as const) {
      const l = chercher(dans(outil), mot).map((x) => x.sorte?.id ?? x.cle);
      expect(new Set(l).size, mot).toBe(l.length);
    }
  });
  it('les outils et les plans se trouvent par leur nom ; à rang égal, le moins cher d’abord', () => {
    for (const [mot, nom] of [['creuser', 'Creuser'], ['agrandir', 'Agrandir'], ['combler', 'Combler']] as const) expect(noms(chercher(dans('terrain'), mot))[0]).toBe(nom);
    expect(noms(chercher(dans('batir'), 'mur'))[0]).toBe('Mur');
    expect(noms(chercher(dans('batir'), 'maison d’artisan'))[0]).toMatch(/^Maison d’artisan/);
    const prix = chercher(dans('jardin'), 'abeilles').map((x) => x.prix);
    expect(prix).toEqual([...prix].sort((a, b) => a - b));
  });
  it('une version par son nom se prend ; plusieurs qui répondent ouvrent leur petit menu', () => {
    const l = dans('batir');
    expect(chercher(l, 'colombages')[0]!.quoi.quoi).toBe('entree');
    expect(chercher(l, 'parquet')[0]).toMatchObject({ nom: 'Parquet ciré', quoi: { quoi: 'sorte' } });
    expect(chercher(l, 'parquet cire')[0]).toMatchObject({ nom: 'Parquet ciré', quoi: { quoi: 'entree' } });
  });
  it('vide, ou inconnu : rien', () => {
    for (const x of ['', '   ', 'zzzz']) expect(chercher(dans('batir'), x)).toEqual([]);
  });
  it('les mêmes objets que les tiroirs, ni plus ni moins : ce qui est caché ne se trouve pas', () => {
    const meubles = new Set(RUBRIQUES.flatMap((r) => sortesDe(r).flatMap((x) => versionsDe(x).map((e) => e.id))));
    const trouves = new Set(dans('meubler').flatMap((x) => (x.quoi.quoi === 'entree' ? [x.quoi.e.id] : [])));
    // Le trône est mis de côté jusqu'au chapitre 7 : ni la loupe ni les tiroirs ne le proposent.
    expect(meubles.delete('trone')).toBe(true);
    // Les trophées se rapportent de la chasse, la tapisserie sort de son métier : on ne les propose pas non plus.
    for (const x of [...TROPHEES, ...D_ATELIER]) expect(meubles.delete(x)).toBe(true);
    expect(trouves).toEqual(meubles);
    const sorte = RUBRIQUES[0]!.sortes[0]!;
    expect(versionsDe(sorte, new Set(['lit_planches'])).some((e) => e.id === 'lit_planches')).toBe(false);
    for (const outil of ['batir', 'meubler', 'jardin'] as const) for (const x of dans(outil)) if (x.quoi.quoi === 'entree') {
      expect(CACHES.has(x.quoi.e.id)).toBe(false);
      expect(entrees).toContainEqual(x.quoi.e);
    }
    const cles = dans('jardin').map((x) => x.cle);
    expect(new Set(cles).size).toBe(cles.length);
  });
  it('Bâtir : murs, sols, toits, portes, fenêtres et plans ; choisir met en main, ou change ce qui est choisi', () => {
    expect(new Set(dans('batir').map((x) => x.rubrique))).toEqual(new Set(['Bâtir', 'Murs', 'Sols', 'Toits', 'Portes', 'Fenêtres', 'Plans tout faits', 'Royaume']));
    const t = telephone();
    t.s.changerOutil('batir');
    const e = (id: string) => entrees.find((x) => x.id === id && x.source !== 'meuble')!;
    choisirMateriau(t.s, e('gravier'));
    expect([t.s.main?.genre, t.s.brosse.sol]).toEqual(['sol', 'gravier']);
    t.s.prendre(null);
    choisirMateriau(t.s, entrees.find((x) => x.source === 'mur' && x.id === 'pierre')!);
    expect([t.s.main?.genre, t.s.materiaux.mur]).toEqual(['mur', 'pierre']);
    t.piece(6, 7, 11, 11);
    choisirMateriau(t.s, entrees.find((x) => x.source === 'toit' && x.id === 'tuiles')!);
    expect(t.s.partie.etat.maisons[0]!.toit).toBe('tuiles');
  });
  it('le retour du téléphone referme la recherche avant le tiroir', () => {
    const t = telephone(base);
    t.s.changerOnglet('jardin');
    t.s.ouvrir('jardin');
    t.s.cherche = true;
    expect(t.s.revenir()).toBe(true);
    expect([t.s.cherche, t.s.tiroir]).toEqual([false, 'jardin']);
  });
});
