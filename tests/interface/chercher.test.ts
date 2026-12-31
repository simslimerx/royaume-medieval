import { D_ATELIER, TROPHEES } from '../../src/donnees/meubles';
import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { CACHES } from '../../src/jeu/interface/ajouts';
import { type Trouvable, aChercher, aplatir, chercher } from '../../src/jeu/interface/chercher';
import { sortesDe, versionsDe, RUBRIQUES } from '../../src/jeu/interface/meubler/rubriques';
import { allumer } from '../../src/jeu/interface/morceaux';
import { sansCaravane } from '../../src/jeu/interface/royaume/exemple';
import { entrees } from '../../src/jeu/interface/tiroirs/contenus';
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
/** Une seule loupe, pour toutes les sections. */
const tout = (): Trouvable[] => aChercher(telephone(base).s);
const noms = (l: readonly Trouvable[]): string[] => l.map((x) => x.nom);

describe('la loupe des tiroirs', () => {
  it('les ateliers de l’élevage, par leur nom ou par ce qu’ils donnent', () => {
    const [meubles, jardin] = [tout(), tout()];
    expect(noms(chercher(meubles, 'rouet'))[0]).toBe('Rouet');
    for (const mot of ['egouttoir', 'fromages', 'lait']) expect(noms(chercher(meubles, mot)), mot).toContain('Égouttoir à fromage');
    for (const mot of ['chandelles', 'suif', 'bougies']) expect(noms(chercher(meubles, mot)), mot).toContain('Moule à chandelles');
    // La laine sert au rouet et aux mèches : une seule réponse pour la carte « Ateliers », qui ouvre les trois.
    for (const mot of ['laine', 'pelotes']) expect(chercher(meubles, mot).some((x) => x.sorte?.id === 'ateliers'), mot).toBe(true);
    for (const mot of ['tanneur', 'cuir', 'peaux']) expect(noms(chercher(jardin, mot)), mot).toEqual(expect.arrayContaining([expect.stringMatching(/Tannerie|Cuve de tanneur/)]));
    expect(noms(chercher(jardin, 'miel')).some((n) => /[Rr]uche/.test(n))).toBe(true);
  });
  it('un entrepôt et un transporteur se cherchent ici, et mènent à la page Royaume', () => {
    for (const mot of ['entrepot', 'Entrepôt', 'transporteur']) expect(noms(chercher(tout(), mot))[0], mot).toBe(mot === 'transporteur' ? 'Transporteur' : 'Entrepôt');
  });
  it('sans accents ni majuscules, dès la première lettre, toutes rubriques confondues', () => {
    expect(aplatir('Épouvantail d’Œuf')).toBe('epouvantail d oeuf');
    const jardin = tout();
    expect(noms(chercher(jardin, 'EPOU'))[0]).toBe('Épouvantail');
    expect(new Set(jardin.map((x) => x.rubrique)).size).toBeGreaterThan(14);
    const p = chercher(jardin, 'p');
    expect(p.length).toBeGreaterThan(3);
    // Ce qui commence par la lettre vient d'abord.
    expect(aplatir(p[0]!.nom)).toMatch(/^p/);
    expect(new Set(p.map((x) => x.rubrique)).size).toBeGreaterThan(1);
  });
  it('par l’utilité : l’eau mène au puits, dormir au lit', () => {
    expect(noms(chercher(tout(), 'arroser'))).toContain('Puits');
    expect(noms(chercher(tout(), 'dort'))).toContain('Lit');
    expect(noms(chercher(tout(), 'etang'))).toEqual(['Creuser']);
  });
  it('les plus proches d’abord ; la sorte une seule fois, ses modèles sont dans sa liste', () => {
    const l = chercher(tout(), 'lit');
    expect(l[0]).toMatchObject({ nom: 'Lit', rubrique: 'Dormir', quoi: { quoi: 'case', case: { section: 'dormir' } } });
    expect(noms(l).filter((n) => /^Lit/.test(n))).toEqual(['Lit']);
    expect(noms(chercher(tout(), 'lit planches'))[0]).toMatch(/planches/);
  });
  it('« eau », « dormir », « champ », « chaise » : l’utilité passe avant le milieu d’un mot, et rien ne sort deux fois', () => {
    const eau = noms(chercher(tout(), 'eau'));
    // Le moulin à eau porte le mot dans son nom.
    for (const n of ['Moulin à eau', 'Puits', 'Abreuvoir', 'Fontaine']) expect(eau, n).toContain(n);
    expect(eau[0]).toBe('Moulin à eau');
    for (const n of ['Bouleau', 'Panneau', 'Pancarte']) if (eau.includes(n)) expect(eau.indexOf(n), n).toBeGreaterThan(eau.indexOf('Puits'));
    expect(noms(chercher(tout(), 'dormir'))[0]).toBe('Lit');
    expect(noms(chercher(tout(), 'champ'))[0]).toBe('Champ');
    expect(noms(chercher(tout(), 'chaise')).filter((n) => n === 'Chaise')).toHaveLength(1);
    for (const mot of ['chaise', 'bois', 'a', 'pierre']) {
      const l = chercher(tout(), mot).map((x) => x.sorte?.id ?? x.cle);
      expect(new Set(l).size, mot).toBe(l.length);
    }
  });
  it('les outils et les plans se trouvent par leur nom ; à rang égal, le moins cher d’abord', () => {
    for (const [mot, nom] of [['creuser', 'Creuser'], ['agrandir', 'Agrandir'], ['combler', 'Combler']] as const) expect(noms(chercher(tout(), mot))[0]).toBe(nom);
    expect(noms(chercher(tout(), 'mur'))[0]).toBe('Mur');
    expect(noms(chercher(tout(), 'maison d’artisan'))[0]).toMatch(/^Maison d’artisan/);
    const prix = chercher(tout(), 'abeilles').map((x) => x.prix);
    expect(prix).toEqual([...prix].sort((a, b) => a - b));
  });
  it('un modèle par son nom ouvre sa liste, sur lui ; plusieurs qui répondent, la liste où ils sont', () => {
    const l = tout();
    expect(chercher(l, 'colombages')[0]!.quoi.quoi).toBe('entree');
    expect(chercher(l, 'parquet')[0]).toMatchObject({ nom: 'Parquet ciré', quoi: { quoi: 'case', case: { nom: 'Sol' } } });
    expect(chercher(l, 'parquet cire')[0]).toMatchObject({ nom: 'Parquet ciré', quoi: { quoi: 'entree' } });
  });
  it('vide, ou inconnu : rien', () => {
    for (const x of ['', '   ', 'zzzz']) expect(chercher(tout(), x)).toEqual([]);
  });
  it('les mêmes objets que les tiroirs, ni plus ni moins : ce qui est caché ne se trouve pas', () => {
    const meubles = new Set(RUBRIQUES.flatMap((r) => sortesDe(r).flatMap((x) => versionsDe(x).map((e) => e.id))));
    const trouves = new Set(tout().flatMap((x) => (x.quoi.quoi === 'entree' && x.quoi.e.source === 'meuble' ? [x.quoi.e.id] : [])));
    // Le trône est mis de côté jusqu'au chapitre 7 : ni la loupe ni les tiroirs ne le proposent.
    expect(meubles.delete('trone')).toBe(true);
    // Les trophées se rapportent de la chasse, la tapisserie sort de son métier : on ne les propose pas non plus.
    for (const x of [...TROPHEES, ...D_ATELIER]) expect(meubles.delete(x)).toBe(true);
    expect(trouves).toEqual(meubles);
    const sorte = RUBRIQUES[0]!.sortes[0]!;
    expect(versionsDe(sorte, new Set(['lit_planches'])).some((e) => e.id === 'lit_planches')).toBe(false);
    for (const x of tout()) if (x.quoi.quoi === 'entree') {
      expect(CACHES.has(x.quoi.e.id)).toBe(false);
      expect(entrees).toContainEqual(x.quoi.e);
    }
    const cles = tout().map((x) => x.cle);
    expect(new Set(cles).size).toBe(cles.length);
  });
  it('toutes les sections, et rien d’autre ; toucher un résultat ouvre sa liste, sur sa ligne', () => {
    const t = telephone(base);
    const l = aChercher(t.s);
    expect(new Set(l.map((x) => x.rubrique))).toEqual(new Set([...t.s.construire.sections().map((x) => x.nom).filter((n) => n !== 'Récents'), 'Royaume']));
    const x = chercher(l, 'colombages')[0]!.quoi;
    if (x.quoi !== 'entree') throw new Error(x.quoi);
    t.s.ouvrirCase(x.case, `${x.e.source}/${x.e.id}`);
    expect([t.s.construire.section, t.s.tiroir, t.s.construire.liste]).toMatchObject(['maison', 'construire', { vise: 'mur/colombages' }]);
    t.choisir();
    expect([t.s.main?.genre, t.s.materiaux.mur]).toEqual(['mur', 'colombages']);
  });
  it('le retour du téléphone referme la recherche avant le tiroir', () => {
    const t = telephone(base);
    t.s.ouvrirConstruire('arbres');
    t.s.cherche = true;
    expect(t.s.revenir()).toBe(true);
    expect([t.s.cherche, t.s.tiroir]).toEqual([false, 'construire']);
  });
});
