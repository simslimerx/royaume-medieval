import { describe, expect, it } from 'vitest';
import { chercher, ecritureDe, entreesDe, estDecor, familleDe, listerCatalogue, montrees, rangerCatalogue } from '../src/catalogue';
import { ameliorerOuAcheter, coutsDe, embellissementsDe, joursDePaysan, prixEnClair } from '../src/catalogue/couts';
import { TEMOIN_PRIX, chercherFinitions, coutFinition, listerFinitions } from '../src/catalogue/finitions';
import { chercherRessources, capaciteDe, fabricationsDe, indexerUsages, listerRessources, postesDe, postesEnClair, produitsDe, rangementsDe, ressource } from '../src/catalogue/ressources';
import { accordsDe, genreConnu, joursLisibles, quantiteLisible, travailLisible } from '../src/catalogue/mots';
import { FINITIONS } from '../src/donnees/finitions';
import { METIERS } from '../src/donnees/metiers';
import { MEUBLES } from '../src/donnees/meubles';
import { MOBILIER } from '../src/donnees/mobilier';
import { NIVEAUX } from '../src/donnees/niveaux';
import { COPRODUCTIONS, IDS_BIJOUX, RECETTES_EXTERIEUR, RECETTES_FINITIONS, RECETTES_GARNITURES_ROYALES, RECETTES_MEUBLES, RECETTES_MURS, RECETTES_OUVERTURES, RECETTES_SOLS, RECETTES_TOITS, SORTES_BIJOUX, TRANSFORMATIONS } from '../src/donnees/recettes';
import { type IdRessource, RESSOURCES } from '../src/donnees/ressources';
import { AIDES } from '../src/simulation/donnees/metiers';
import { coutBijou, coutExterieur, coutGarnitureRoyale, coutMeuble, coutRecette, coutRessource, devisMaison, recetteMeuble } from '../src/economie';

const catalogue = rangerCatalogue(listerCatalogue());
const entrees = catalogue.sections.flatMap(entreesDe);
const e = (cle: string) => entrees.find((x) => x.cle === cle)!;
const ressources = listerRessources().flatMap((g) => g.entrees);
const usagesDe = indexerUsages(entrees);
/** Tout, sauf ce que rien ne donne encore. */
const visibles = (Object.keys(RESSOURCES) as IdRessource[]).filter((id) => !RESSOURCES[id].attend);

describe('coûts du catalogue', () => {
  it('donne à chaque fiche un prix, celui de l’économie', () => {
    for (const x of entrees) {
      const couts = coutsDe(x);
      expect(couts, x.cle).toHaveLength(x.source === 'mur' ? 2 : 1);
      for (const a of couts) {
        expect(a.cout.total, x.cle).toBeGreaterThan(0);
        expect(a.cout, x.cle).toEqual(coutRecette(a.recette));
      }
      const total = couts[0]!.cout.total;
      if (x.source === 'meuble' && x.id !== 'tapis') expect(total, x.cle).toBe(coutMeuble(x.id).total);
      if (x.source === 'exterieur' || x.source === 'mobilier') expect(total, x.cle).toBe(coutExterieur(x.id).total);
    }
    expect(coutsDe(e('meuble-tapis'))[0]).toMatchObject({ par: 'par m²', cout: { total: coutMeuble('tapis', { l: 1, h: 1 }).total } });
    expect(coutsDe(e('exterieur-haie'))[0]!.par).toBe('par mètre');
  });

  it('compte murs, sols, toits, portes et fenêtres comme le devis d’une maison', () => {
    const carre = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }];
    for (const [i, mur] of entrees.filter((x) => x.source === 'mur').entries()) {
      const choisir = (source: string): string => { const l = entrees.filter((x) => x.source === source); return l[i % l.length]!.id; };
      const [sol, toit] = [choisir('sol'), choisir('toit')];
      const { postes } = devisMaison({ pieces: [{ id: 'p', contour: carre, sol, mur: mur.id }], toit, ouvertures: [{ id: 'o', type: 'porte', pieceId: 'p', cote: 0, position: 0.5, largeur: 1, style: 'porte_chene' }] });
      const unitaire = (poste: string): number => { const p = postes.find((x) => x.poste === poste)!; return p.total / p.quantite; };
      expect(coutsDe(mur)[0]!.cout.total).toBeCloseTo(unitaire('mur'));
      expect(coutsDe(e(`sol-${sol}`))[0]!.cout.total).toBeCloseTo(unitaire('sol'));
      expect(coutsDe(e(`toit-${toit}`))[0]!.cout.total).toBeCloseTo(unitaire('toit'));
      expect(coutsDe(e('ouverture-porte_chene'))[0]!.cout.total).toBeCloseTo(unitaire('porte'));
    }
  });

  it('ne laisse aucune recette sans fiche', () => {
    const attendues = { mur: RECETTES_MURS, sol: RECETTES_SOLS, toit: RECETTES_TOITS, ouverture: RECETTES_OUVERTURES, meuble: RECETTES_MEUBLES };
    for (const [source, recettes] of Object.entries(attendues)) for (const id of Object.keys(recettes)) expect(e(`${source}-${id}`), id).toBeDefined();
    // Les recettes de route attendent la relecture des vieilles parties : on n'en pose plus.
    for (const id of Object.keys(RECETTES_EXTERIEUR).filter((x) => !x.startsWith('route_'))) expect(e(`exterieur-${id}`) ?? e(`mobilier-${id}`), id).toBeDefined();
  });

  it('écrit les prix et les durées à la française', () => {
    expect(prixEnClair(1320).replace(/\s/g, ' ')).toBe('1 320 pièces');
    expect(prixEnClair(7.5).replace(/\s/g, ' ')).toBe('7,5 pièces');
    expect(prixEnClair(0.5).replace(/\s/g, ' ')).toBe('0,5 pièce');
    expect(prixEnClair(1.96).replace(/\s/g, ' ')).toBe('2 pièces');
    expect(joursDePaysan(216)).toBe('environ 22 jours de paysan');
    expect(joursDePaysan(5)).toBe('moins d’un jour de paysan');
    expect(joursDePaysan(12)).toBe('environ 1 jour de paysan');
  });

  it('compare améliorer et acheter pour chaque meuble qui a une suite', () => {
    for (const x of entrees.filter((y) => y.source === 'meuble')) {
      const choix = ameliorerOuAcheter(catalogue, x);
      if (estDecor(x)) {
        // Le décor s'embellit parfois, mais « le suivant » n'aurait pas de sens.
        expect(choix?.acheter, x.cle).toBeUndefined();
        expect(!!choix?.ameliorer, x.cle).toBe(!!MEUBLES[x.id]!.finition && MEUBLES[x.id]!.finitionVisible !== false && x.niveau! < 9 && recetteMeuble(x.id).ouvrage !== undefined);
        continue;
      }
      if (familleDe(catalogue, x).at(-1)!.niveau === x.niveau) {
        expect(choix, x.cle).toBeUndefined();
        continue;
      }
      expect(choix!.acheter!.e.niveau, x.cle).toBe(x.niveau! + 1);
      expect(choix!.acheter!.prix).toBe(coutMeuble(choix!.acheter!.e.id).total);
      // Rien à améliorer sur un pot caché, des sacs ou une jarre.
      expect(!!choix!.ameliorer, x.cle).toBe(recetteMeuble(x.id).ouvrage !== undefined && MEUBLES[x.id]?.finitionVisible !== false);
      if (choix!.ameliorer) {
        expect(!!choix!.ameliorer.garniture, x.cle).toBe(MEUBLES[x.id]!.amelioration === 'garniture');
        expect(FINITIONS[choix!.ameliorer.finition].niveau).toBe(x.niveau! + 1);
        // La phrase « améliorer coûte moins cher » de la fiche en dépend.
        expect(choix!.ameliorer.prix, x.cle).toBeLessThan(choix!.acheter!.prix);
      }
    }
    expect(ameliorerOuAcheter(catalogue, e('mur-bois'))).toBeUndefined();
  });
});

describe('meubles royaux', () => {
  it('montre leurs embellissements, cran par cran', () => {
    for (const [id, crans] of Object.entries(RECETTES_GARNITURES_ROYALES)) {
      const liste = embellissementsDe(e(`meuble-${id}`));
      expect(liste.map((c) => c.nom)).toEqual(crans.map((c) => c.nom));
      expect(liste.reduce((s, c) => s + c.prix, 0)).toBeCloseTo(coutGarnitureRoyale(id, crans.length).total);
    }
    expect(embellissementsDe(e('meuble-lit_bois'))).toEqual([]);
  });
});

describe('finitions du catalogue', () => {
  it('montre les neuf, une par niveau, dans l’ordre', () => {
    const liste = listerFinitions();
    expect(liste.map((f) => f.id).sort()).toEqual(Object.keys(FINITIONS).sort());
    expect(liste.map((f) => f.niveau)).toEqual(NIVEAUX.map((n) => n.numero));
  });

  it('chiffre chacune pour le meuble témoin, sauf le bois brut', () => {
    expect(coutFinition('brut')).toBeUndefined();
    for (const { id } of listerFinitions()) {
      if (id === 'brut') continue;
      const a = coutFinition(id)!;
      expect(a.cout.total).toBeCloseTo(coutRecette(RECETTES_FINITIONS[id]).total * recetteMeuble(TEMOIN_PRIX).ouvrage!);
      expect(coutRecette(a.recette).total).toBeCloseTo(a.cout.total);
    }
  });

  it('prend pour témoin un meuble de taille moyenne', () => {
    const ouvrages = Object.keys(MEUBLES).flatMap((id) => recetteMeuble(id).ouvrage ?? []).sort((a, b) => a - b);
    const milieu = ouvrages[ouvrages.length >> 1]!;
    expect(Math.abs(recetteMeuble(TEMOIN_PRIX).ouvrage! - milieu) / milieu).toBeLessThan(0.2);
  });
});

describe('mots du catalogue', () => {
  it('connaît le genre de chaque ressource', () => {
    for (const r of ressources) expect(genreConnu(r.id), `${r.id} : genre à ajouter dans src/catalogue/mots.ts`).toBe(true);
    expect(accordsDe('or')).toMatchObject({ sujet: 'il', objet: 'le', utilise: 'l’utilise' });
    expect(accordsDe('peaux')).toMatchObject({ sujet: 'elles', objet: 'les', utilise: 'les utilise' });
    expect(accordsDe('planches').accorder('débloqué')).toBe('débloquées');
  });

  it('écrit des quantités faciles à lire', () => {
    expect(quantiteLisible('planches', 4)).toBe('4 planches');
    expect(quantiteLisible('bois', 2.5)).toBe('2,5 bûches');
    expect(quantiteLisible('graines_plants', 2.2)).toBe('environ 2 lots de graines et plants');
    expect(quantiteLisible('diamant', 0.55)).toBe('environ une moitié de diamant');
    expect(quantiteLisible('emeraude', 0.5)).toBe('une moitié d’émeraude');
    expect(quantiteLisible('emeraude', 0.95)).toBe('environ 1 émeraude');
    expect(quantiteLisible('verre', 0.1)).toBe('un peu de verre');
    expect(joursLisibles(0.25)).toBe('¼ de jour');
    expect(joursLisibles(0.1)).toBe('quelques heures');
    expect(joursLisibles(12.1)).toBe('environ 12 jours');
    expect(travailLisible({ materiaux: {}, jours: 7.7, metier: 'ebeniste' })).toBe('environ 7,5 jours d’ébéniste');
  });
});

describe('ressources du catalogue', () => {
  it('les contient toutes, chacune une fois, avec tout ce que sa fiche affiche ; sauf ce que rien ne donne encore', () => {
    expect(ressources.map((r) => r.id).sort()).toEqual([...visibles].sort());
    // Le mithril et la runite n'y viennent jamais, même demandés.
    expect(listerRessources(() => true).flatMap((g) => g.entrees)).toHaveLength(visibles.length);
    expect(ressources.map((r) => r.id)).toEqual(expect.arrayContaining(['minerai_fer', 'lapis_brut', 'charbon_bois']));
    expect(new Set(ressources.map((r) => r.nom)).size).toBe(ressources.length);
    for (const r of ressources) {
      expect(r.origine, r.id).toBeTruthy();
      expect(r.valeur, r.id).toBe(coutRessource(r.id));
      // Récoltée, achetée ou fabriquée : jamais sans explication.
      expect(fabricationsDe(r.id).length > 0 || !!r.metier || r.groupe === 'importee', r.id).toBe(true);
    }
  });

  it('signale les huit ressources de départ', () => {
    expect(ressources.filter((r) => r.depart).map((r) => r.id).sort()).toEqual(['argile', 'ble', 'bois', 'graines_plants', 'legumes', 'osier', 'paille', 'pierre']);
  });

  it('explique ce qui s’obtient ensemble, et toutes les sortes de bijoux', () => {
    const moisson = fabricationsDe('paille')[0]!;
    expect(moisson.titre).toBe('La moisson');
    expect(moisson.note).toContain('La moisson donne 4 gerbes de blé et 4 bottes de paille.');
    expect(moisson.note!.replace(/\s/g, ' ')).toContain('blé 80 % et paille 20 %');
    expect(moisson.aussi!.map((r) => r.id)).toEqual(['ble']);
    expect(IDS_BIJOUX.map((r) => fabricationsDe(r).map((f) => f.cout.total))).toEqual((Object.keys(SORTES_BIJOUX) as (keyof typeof SORTES_BIJOUX)[]).map((s) => [coutBijou(s).total]));
    // Les serres à poser d'abord ont chacune leur fiche.
    for (const id of fabricationsDe('legumes_serre')[0]!.objets!) expect(e(`mobilier-${id}`), id).toBeDefined();
    // Chaque recette est montrée par ce qu'elle produit.
    for (const id of Object.keys(TRANSFORMATIONS) as IdRessource[]) expect(fabricationsDe(id).length, id).toBeGreaterThan(0);
    for (const c of Object.values(COPRODUCTIONS)) for (const id of Object.keys(c.produits) as IdRessource[]) expect(fabricationsDe(id)[0]!.titre).toBe(c.nom);
  });

  it('montre chaque métier dans une recette ou une récolte', () => {
    const recettes = [...entrees.flatMap(coutsDe), ...listerFinitions().flatMap((f) => coutFinition(f.id) ?? []), ...ressources.flatMap((r) => fabricationsDe(r.id))];
    const vus = new Set([...recettes.map((a) => METIERS[a.recette.metier].nom), ...ressources.flatMap((r) => r.metier?.toLowerCase() ?? [])]);
    // Un métier du chapitre 4 aide à un ouvrage existant (`AIDES`), ou attend le sien.
    for (const m of Object.values(METIERS)) if (!m.attend && !Object.hasOwn(AIDES, m.id)) expect(vus, m.id).toContain(m.nom);
  });

  it('retrouve dans « à quoi elle sert » toutes les recettes qui l’utilisent', () => {
    for (const x of entrees) for (const a of coutsDe(x)) for (const id of Object.keys(a.recette.materiaux) as IdRessource[]) {
      const u = usagesDe(id);
      expect([...u.meubles, ...u.construction, ...u.dehors].filter((y) => y === x), `${id} pour ${x.cle}`).toHaveLength(1);
    }
    expect(usagesDe('paille').meubles.map((x) => x.id)).toContain('paillasse');
    expect(usagesDe('bois').ressources.map((x) => x.r.id)).toContain('planches');
    expect(usagesDe('verre').ressources.map((x) => x.r.nom)).toContain('Légumes de serre');
    expect(usagesDe('verre').dehors.map((x) => x.id)).toEqual(expect.arrayContaining(['petite_serre', 'grande_serre']));
    expect(usagesDe('diamant').ressources.map((x) => x.r.nom)).toEqual(['Bijoux au diamant']);
    expect(usagesDe('bois_precieux').finitions.map((f) => f.id)).toEqual(['marquete']);
  });

  it('dit ce que gardent les trésors et les réserves, et où ranger chaque ressource', () => {
    const gardiens = entrees.filter((x) => capaciteDe(x));
    expect(gardiens.map((x) => x.id).sort()).toEqual([...Object.values(MEUBLES).filter((m) => m.capacite).map((m) => m.id), ...Object.entries(MOBILIER).filter(([, f]) => 'capacite' in f).map(([id]) => id)].sort());
    expect(capaciteDe(e('meuble-coffre_fort'))).toEqual({ or: 10000 });
    const saloir = capaciteDe(e('meuble-saloir'))!;
    expect('ressources' in saloir && saloir.ressources.map((r) => r.nom)).toEqual(['Viande', 'Poisson', 'Poisson fumé', 'Sel']);
    // Le garde-manger accepte aussi le poisson frais (décision du 26 décembre).
    const gm = capaciteDe(e('meuble-garde_manger'));
    expect(gm).toMatchObject({ quantite: 40, groupes: ['toute la nourriture'], ressources: [{ id: 'poisson' }, { id: 'oeufs' }] });
    expect(rangementsDe('sel', entrees).map((x) => x.e.id)).toEqual(['tonneau', 'saloir', 'mortier_bronze', 'cellier', 'nef_or']);
    // Le garde-manger prend toute la nourriture, viande comprise.
    expect(rangementsDe('viande', entrees).map((x) => x.e.id).sort()).toEqual(['cave_voutee', 'cellier', 'crochets_cheminee', 'fumoir', 'garde_manger', 'saloir', 'tonneau']);
    expect(rangementsDe('marbre', entrees).map((x) => x.e.id)).toEqual(['tas_pierres']);
    expect(rangementsDe('or', entrees).map((x) => x.e.id)).toEqual(['coffre', 'ecrin_gemmes', 'armoire_joyaux']);
    // Le minerai, les pierres brutes et le charbon de bois se montrent : la mine et les meules les donnent.
    const parc = capaciteDe(e('mobilier-parc_minerai'))!;
    expect('ressources' in parc && parc.ressources.map((r) => r.id)).toEqual(expect.arrayContaining(['charbon', 'minerai_fer', 'diamant_brut']));
  });

  it('dit combien de personnes cuisinent à un plan de travail', () => {
    expect(postesEnClair(1)).toBe('Une personne peut y cuisiner.');
    expect(postesEnClair(2)).toBe('Deux personnes peuvent y cuisiner en même temps.');
    for (const x of entrees.filter((y) => MEUBLES[y.id]?.categorie === 'preparation' && y.source === 'meuble')) expect(postesDe(x), x.id).toBeGreaterThan(0);
    expect(postesDe(e('meuble-lit_bois'))).toBeUndefined();
  });

  it('relie les ruches et les serres à ce qu’elles donnent', () => {
    expect(produitsDe(e('mobilier-ruche_paille')).map((r) => r.id)).toEqual(['cire', 'miel']);
    expect(produitsDe(e('mobilier-petite_serre')).map((r) => r.id)).toEqual(['legumes_serre']);
    expect(produitsDe(e('mobilier-grande_serre')).map((r) => r.id)).toEqual(['legumes_serre']);
    expect(produitsDe(e('mobilier-puits'))).toEqual([]);
  });

  it('supporte une recette qui manque', () => {
    const lire = indexerUsages(entrees, (x) => (x.id === 'coffre' ? [] : coutsDe(x)));
    expect(lire('planches').meubles.map((x) => x.id)).not.toContain('coffre');
  });

  it('n’a que des adresses simples, uniques, et des liens qui mènent quelque part', () => {
    const ancres = [...entrees.map((x) => x.ancre), ...ressources.map((r) => r.ancre), ...listerFinitions().map((f) => f.ancre), ...catalogue.sections.map((s) => s.id), 'accueil', 'finitions', 'ressources', 'niveaux', 'recherche'];
    for (const a of ancres) expect(a).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(new Set(ancres).size).toBe(ancres.length);
    const recettes = [...entrees.flatMap(coutsDe), ...ressources.flatMap((r) => fabricationsDe(r.id))];
    for (const a of recettes) for (const id of Object.keys(a.recette.materiaux) as IdRessource[]) expect(ancres, id).toContain(ressource(id).ancre);
  });
});

describe('recherche et pancartes', () => {
  it('trouve ressources et finitions', () => {
    const res = (t: string): string[] => chercherRessources(t).map((r) => r.nom);
    expect(res('étain')).toEqual(['Minerai d’étain', 'Étain']);
    expect(res('PAILLE')).toEqual(['Paille']);
    expect(res('bois')).toEqual(['Bois', 'Charbon de bois', 'Bois précieux']);
    expect(res('serre')).toEqual(['Légumes de serre']);
    expect(res('bijou au diamant')).toEqual(['Bijoux au diamant']);
    expect(res('bijou')).toEqual(['Anneaux d’argent', 'Bijoux au lapis-lazuli', 'Bijoux à l’émeraude', 'Bijoux au diamant']);
    expect(res('')).toHaveLength(visibles.length);
    expect(chercherFinitions('marqueté').map((f) => f.id)).toEqual(['marquete']);
    expect(chercherFinitions('pierres').map((f) => f.id)).toEqual(['serti']);
    expect(chercher(catalogue, 'étain').flatMap((r) => r.trouvailles.map((t) => t.e.id))).toContain('baignoire_etain');
  });

  it('groupe toutes les pancartes sans rien perdre ni changer le catalogue du jeu', () => {
    const base = listerCatalogue();
    expect(entrees.map((x) => x.cle).sort()).toEqual(base.sections.flatMap(entreesDe).map((x) => x.cle).sort());
    expect(base.sections.find((s) => s.id === 'mobilier')!.groupes).toHaveLength(1);
    const groupe = catalogue.sections.find((s) => s.id === 'mobilier')!.groupes.find((g) => g.titre === 'Pancartes')!;
    const attendues = Object.entries(MOBILIER).filter(([, f]) => 'texteLibre' in f).map(([id]) => id);
    expect(montrees(groupe).map((x) => x.id).sort()).toEqual(attendues.sort());
    for (const x of montrees(groupe)) expect([30, 40, 60], x.id).toContain(ecritureDe(x)!.longueurMax);
  });
});
