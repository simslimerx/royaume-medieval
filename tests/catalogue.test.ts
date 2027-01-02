import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chercher, entreesDe, familleDe, catalogueEnLigne, filtrerCatalogue, listerCatalogue, memeNiveau, montrees, rangerCatalogue, texteNiveau, texteTaille } from '../src/catalogue';
import { EAUX, ESSENCES, ROCHES, SAISONS, SOLS as SOLS_CARTE } from '../src/carte/contrat';
import { catalogueComplet, explicationDe } from '../src/catalogue/complet';
import { PONTS, allureDe, cloturePortail } from '../src/catalogue/chemins';
import { coutsDe, tarifsDe } from '../src/catalogue/couts';
import { coutRecette } from '../src/economie';
import { ajouterNature, sorteNature } from '../src/catalogue/nature';
import { changeAvecSaisons, climatDe } from '../src/catalogue/saisons';
import { EXTERIEUR } from '../src/donnees/exterieur';
import { MURS, SOLS, TOITS } from '../src/donnees/materiaux';
import { MEUBLES, MEUBLES_MAISONS } from '../src/donnees/meubles';
import { MOBILIER } from '../src/donnees/mobilier';
import { ANIMAUX, LIEUX, ROCHERS } from '../src/donnees/nature';
import { NIVEAUX } from '../src/donnees/niveaux';
import { FENETRES, OUVERTURES, PORTES, PORTILLONS } from '../src/donnees/ouvertures';

const SOURCES = { murs: MURS, sols: SOLS, toits: TOITS, ouvertures: OUVERTURES, meubles: MEUBLES, exterieur: EXTERIEUR, mobilier: MOBILIER };
const catalogue = listerCatalogue();
const entrees = catalogue.sections.flatMap(entreesDe);
const CLOTURES = [...Object.entries(EXTERIEUR), ...Object.entries(MOBILIER)].filter(([, f]) => f.categorie === 'cloture').sort(([, a], [, b]) => a.niveau - b.niveau).map(([id]) => id);

describe('catalogue', () => {
  it('contient chaque id de chaque fichier de données exactement une fois', () => {
    const attendus = [
      ...Object.keys(MURS).map((id) => `mur-${id}`),
      ...Object.keys(SOLS).map((id) => `sol-${id}`),
      ...Object.keys(TOITS).map((id) => `toit-${id}`),
      ...[...Object.keys(PORTES), ...Object.keys(PORTILLONS), ...Object.keys(FENETRES)].map((id) => `ouverture-${id}`),
      ...Object.keys(MEUBLES).map((id) => `meuble-${id}`),
      // Les anciennes routes restent dans les données, pas dans ce qui se pose.
      ...Object.keys(EXTERIEUR).filter((id) => !id.startsWith('route_')).map((id) => `exterieur-${id}`),
      ...Object.keys(MOBILIER).map((id) => `mobilier-${id}`),
    ];
    expect(entrees.map((e) => e.cle).sort()).toEqual(attendus.sort());
    expect(catalogue.nbElements).toBe(attendus.length);
  });

  it('lit tous les fichiers de données (un nouveau fichier doit être branché dans le catalogue)', () => {
    const elements = ['exterieur.ts', 'materiaux.ts', 'meubles.ts', 'mobilier.ts', 'nature.ts', 'ouvertures.ts'];
    // Vérifiés un à un dans catalogue-couts.test.ts : onglets Finitions et Ressources, prix de chaque fiche, métiers dans les recettes.
    const economie = ['finitions.ts', 'metiers.ts', 'recettes.ts', 'ressources.ts'];
    // Rien à montrer de plus : niveaux (l'échelle, qui a son onglet) et plans tout faits (ils assemblent des éléments déjà au catalogue).
    // L'échelle des matériaux se lit dans docs/COUTS.md ; le mithril et la runite doivent rester invisibles (legendes.test.ts).
    // La croissance règle la taille et l'eau d'arbres déjà au catalogue : elle n'ajoute aucun élément.
    const sansFiche = ['niveaux.ts', 'plans.ts', 'richesse.ts', 'legendes.ts', 'cases.ts', 'croissance.ts'];
    expect(readdirSync('src/donnees').sort()).toEqual([...elements, ...economie, ...sansFiche].sort());
  });

  it('nomme chaque élément et chaque modèle', () => {
    expect(catalogue.signalements).toEqual([]);
    for (const e of entrees) {
      expect(e.nom, e.cle).toBeTruthy();
      expect(e.modeles.length, e.cle).toBeGreaterThan(0);
      for (const m of e.modeles) expect(m, e.cle).toBeTruthy();
    }
  });

  it("range les sections dans l'ordre demandé", () => {
    expect(catalogue.sections.map((s) => s.titre)).toEqual([
      'Murs', 'Sols', 'Toits', 'Portes et fenêtres', 'Meubles', 'Arbres et plantes', 'Mobilier urbain', 'Clôtures', 'Lumières',
    ]);
  });

  it('montre une ligne ajoutée aux données, même dans une catégorie inconnue, et signale ce qui manque', () => {
    const c = listerCatalogue({
      ...SOURCES,
      meubles: { ...MEUBLES, meuble_essai: { ...MEUBLES.chaise!, id: 'meuble_essai', nom: '', categorie: 'apparat' as never } },
      exterieur: { ...EXTERIEUR, mare: { ...EXTERIEUR.buisson, nom: 'Mare', categorie: 'eau' as never } },
    });
    const cles = c.sections.flatMap(entreesDe).map((e) => e.cle);
    expect(cles).toContain('meuble-meuble_essai');
    expect(cles).toContain('exterieur-mare');
    expect(c.nbElements).toBe(catalogue.nbElements + 2);
    expect(c.signalements).toHaveLength(3);
  });

  it('écrit les tailles en français', () => {
    expect(texteTaille({ forme: 'rectangle', l: 1.2, h: 2 })).toBe('1,2 × 2 m');
    expect(texteTaille({ forme: 'rond', diametre: 0.6, bras: 0.62 })).toBe('Pied de 0,6 m, bras de 0,62 m');
  });

  it("place chaque élément sur l'échelle des neuf niveaux", () => {
    expect(NIVEAUX.map((n) => n.numero)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(new Set(NIVEAUX.map((n) => n.id)).size).toBe(9);
    for (const e of entrees) expect(NIVEAUX.map((n) => n.numero), e.cle).toContain(e.niveau);
    expect(texteNiveau(3)).toBe('Niveau 3 · Artisan');
  });

  it('filtre par niveau sans rien perdre ni laisser de section vide', () => {
    const parNiveau = NIVEAUX.map((n) => filtrerCatalogue(catalogue, n.numero));
    expect(parNiveau.reduce((s, c) => s + c.nbElements, 0)).toBe(catalogue.nbElements);
    for (const [i, c] of parNiveau.entries()) {
      for (const s of c.sections) for (const g of s.groupes) expect(g.entrees.length).toBeGreaterThan(0);
      for (const e of c.sections.flatMap(entreesDe)) expect(e.niveau).toBe(NIVEAUX[i]!.numero);
    }
    expect(filtrerCatalogue(catalogue).nbElements).toBe(catalogue.nbElements);
  });

  it('donne à chaque fiche une adresse simple et unique', () => {
    const ancres = [...entrees.map((e) => e.ancre), ...catalogue.sections.map((s) => s.id), ...NIVEAUX.map((n) => `niveau-${n.numero}`), 'accueil', 'niveaux', 'recherche'];
    for (const a of ancres) expect(a).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(new Set(ancres).size).toBe(ancres.length);
  });

  it('range les meubles par famille', () => {
    // Une famille par catégorie des données, titrée et jamais mélangée : une nouvelle s'ajoute sans toucher à ce test.
    const groupes = catalogue.sections.find((s) => s.id === 'meubles')!.groupes;
    const categories = groupes.map((g) => [...new Set(g.entrees.map((e) => MEUBLES[e.id]!.categorie))]);
    for (const [i, c] of categories.entries()) expect(c, groupes[i]!.titre).toHaveLength(1);
    expect(categories.flat().sort()).toEqual([...new Set(Object.values(MEUBLES).map((m) => m.categorie))].sort());
    const titres = groupes.map((g) => g.titre!);
    expect(new Set(titres).size).toBe(titres.length);
    // L'ordre voulu, pour les familles présentes.
    const ordre = ['Lits', 'Rangements', 'Trésor', 'Réserves', 'Cuisson', 'Plans de travail', 'Tables', 'Sièges', 'Bureaux', 'Bougies et lanternes', 'Bain', 'Plantes et décor'];
    expect(titres.filter((t) => ordre.includes(t))).toEqual(ordre.filter((t) => titres.includes(t)));
  });

  const noms = (texte: string): string[] => chercher(catalogue, texte).flatMap((r) => r.trouvailles.map((t) => t.e.nom));
  it('cherche sans accents ni majuscules, dans les noms et les modèles', () => {
    expect(noms('CHENE')).toEqual(expect.arrayContaining(['Porte de chêne', 'Chêne']));
    expect(noms('âtre')).toContain('Âtre en pierre');
    expect(noms('tuiles')).toEqual(expect.arrayContaining(['Tuiles plates brunes', 'Tuiles rouges', 'Tuiles vernissées']));
    expect(noms('lits')).toEqual(expect.arrayContaining(['Lit de planches', 'Lit en bois', 'Lit sculpté']));
    // Toute la famille, même sans le mot « lit » dans le nom ; les noms exacts viennent d'abord.
    const lits = Object.values(MEUBLES).filter((m) => m.categorie === 'lit').map((m) => m.nom);
    expect(noms('lit')).toEqual(expect.arrayContaining(lits));
    for (const nom of noms('lit')) expect(lits).toContain(nom);
    expect(noms('lit')[0]).toMatch(/\bLit\b/);
    expect(noms('puits')).toContain('Puits');
    expect(noms('vitrail')).toContain('Vitrail');
    expect(noms('dragon')).toEqual([]);
    expect(noms('  ')).toHaveLength(catalogue.nbElements);
    const pommes = chercher(catalogue, 'pomme')[0]!.trouvailles[0]!;
    expect(pommes.e.modeles[pommes.modele!]).toContain('pommes');
  });

  it('trouve animaux, ruches, serres, parquets et marbres', () => {
    expect(noms('chat')[0]).toBe('Chat');
    expect(noms('chien')[0]).toBe('Chien');
    expect(noms('ruche')).toEqual(expect.arrayContaining(['Ruche de paille', 'Ruche en tronc', 'Rucher de planches']));
    expect(noms('serre')).toEqual(expect.arrayContaining(['Petite serre', 'Grande serre']));
    expect(noms('parquet')).toEqual(expect.arrayContaining(['Parquet ciré', 'Parquet à panneaux', 'Parquet marqueté', 'Parquet royal']));
    expect(noms('marbre')).toEqual(expect.arrayContaining(['Marbre', 'Marbre de couleurs', 'Table en marbre']));
  });

  it('ajoute la nature sauvage à la page, pas à ce qui se pose', () => {
    const page = ajouterNature(catalogue);
    const sauvages = entreesDe(page.sections.at(-1)!);
    expect(sauvages.map((x) => x.id).sort()).toEqual([...Object.keys(ROCHERS), ...Object.keys(LIEUX), ...Object.keys(ANIMAUX)].sort());
    expect(page.nbElements).toBe(catalogue.nbElements + sauvages.length);
    expect(page.sections.flatMap(entreesDe)).toHaveLength(page.nbElements);
    expect(entrees.some((x) => x.source === 'nature')).toBe(false);
    for (const x of sauvages) {
      expect(sorteNature(x), x.cle).toBeDefined();
      expect(coutsDe(x), x.cle).toEqual([]);
      expect(x.modeles.every(Boolean), x.cle).toBe(true);
    }
    const trouve = (t: string) => chercher(page, t).flatMap((r) => r.trouvailles.map((y) => y.e.nom));
    for (const [mot, nom] of [['cerf', 'Cerf'], ['ruines', 'Ruines'], ['grotte', 'Grotte'], ['hêtre', 'Hêtre'], ['pin', 'Pin']]) expect(trouve(mot!), mot).toContain(nom);
    expect(trouve('animal')).toEqual(expect.arrayContaining(['Chat', 'Renard']));
  });

  it('montre les terrains de la carte et les structures de l’outil Mur, sans rien compter deux fois', () => {
    const page = catalogueComplet();
    const tout = page.sections.flatMap(entreesDe);
    expect(tout).toHaveLength(page.nbElements);
    expect(new Set(tout.map((x) => x.ancre)).size).toBe(tout.length);
    for (const x of tout) expect(x.ancre).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    const ids = (s: string) => tout.filter((x) => x.source === s).map((x) => x.id);
    expect(ids('terrain')).toEqual([...SOLS_CARTE.filter((s) => !['foret', 'montagne', 'eau'].includes(s)), ...EAUX.slice(1), ...ESSENCES, ...ROCHES]);
    expect(ids('structure')).toEqual(['muret', 'poteaux', 'passage', 'pont', ...CLOTURES.map((id) => `portail_${id}`)]);
    for (const x of tout.filter((y) => ['terrain', 'structure', 'nature'].includes(y.source))) {
      expect(explicationDe(x), x.cle).toBeTruthy();
      if (x.source !== 'structure') expect(coutsDe(x), x.cle).toEqual([]);
    }
    // Rien de ce qui se construit n'est sans prix : matériaux ou travail, un métier, un total.
    for (const x of tout.filter((y) => !['terrain', 'nature'].includes(y.source))) {
      expect(coutsDe(x).length, `${x.cle} : prix manquant`).toBeGreaterThan(0);
      for (const a of coutsDe(x)) {
        expect(a.cout.total, x.cle).toBeGreaterThan(0);
        expect(a.recette.jours, x.cle).toBeGreaterThan(0);
        expect(a.cout, x.cle).toEqual(coutRecette(a.recette));
      }
    }
    // Un prix par matière : tous les murs, tous les sols ; un par dessin pour les portails.
    const matieres = (id: string) => { const x = tout.find((y) => y.cle === `structure-${id}`)!; return (id === 'pont' ? 0 : coutsDe(x).length) + tarifsDe(x)!.lignes.length; };
    expect([matieres('muret'), matieres('poteaux'), matieres('pont')]).toEqual([Object.keys(MURS).length, Object.keys(MURS).length, Object.keys(SOLS).length]);
    for (const x of tout.filter((y) => cloturePortail(y))) expect(coutsDe(x).map((a) => a.titre), x.cle).toEqual(x.modeles);
    for (const x of tout) for (const l of tarifsDe(x)?.lignes ?? []) expect(tout.some((y) => y.ancre === l.ancre), l.ancre).toBe(true);
    expect(ids('ouverture')).toEqual(expect.arrayContaining(Object.keys(PORTILLONS)));
    expect(ids('sol')).toEqual(expect.arrayContaining(['gravier', 'paves']));
    const trouve = (t: string) => chercher(page, t).flatMap((r) => r.trouvailles.map((y) => y.e.nom));
    for (const [mot, nom] of [['herbe', 'Plaine'], ['sable', 'Rive et côte'], ['marais', 'Terrain humide'], ['forêt', 'Bois de bouleaux'], ['roche', 'Montagne d’ardoise'], ['mer', 'Océan'], ['halle', 'Rangée de poteaux et halle'], ['muret', 'Muret'], ['portillon', 'Grille de fer forgé'], ['passage', 'Passage sans porte'], ['pavés', 'Pavés de pierre'], ['gravier', 'Gravier']]) expect(trouve(mot!), mot).toContain(nom);
  });

  it('n’a plus de routes : les sols servent de chemins, avec pont et portails', () => {
    const page = catalogueComplet();
    const titres = (id: string) => page.sections.find((s) => s.id === id)!.groupes.map((g) => g.titre);
    expect(page.sections.some((s) => s.id === 'routes')).toBe(false);
    expect(titres('sols')).toEqual(['Tous les sols', 'Pont']);
    expect(titres('clotures').at(-1)).toBe('Portails');
    for (const mot of ['route', 'chemin', 'rue', 'allée']) {
      const trouves = chercher(page, mot).flatMap((r) => r.trouvailles.map((t) => t.e));
      expect(trouves.filter((x) => x.source === 'sol').map((x) => x.id).sort(), mot).toEqual(Object.keys(SOLS).sort());
      expect(trouves.some((x) => x.id.startsWith('route_')), mot).toBe(false);
    }
    expect(['terre_battue', 'gravier', 'paves'].map((id) => allureDe(SOLS[id]!))).toEqual(['assez vite', 'assez vite', 'vite']);
    expect(allureDe({ marche: 1 })).toBe('comme dans l’herbe');
    for (const p of PONTS) expect(SOLS[p.sol], p.nom).toBeDefined();
    const portails = page.sections.flatMap(entreesDe).filter((x) => cloturePortail(x));
    // Un nom par dessin : un « Dessin 1 » signale une clôture nouvelle à nommer dans `chemins.ts`.
    expect(portails.length).toBeGreaterThanOrEqual(6);
    for (const x of portails) for (const m of x.modeles) expect(m, x.cle).not.toMatch(/^Dessin/);
  });

  it('montre le cœur de chaque saison', () => {
    for (const s of SAISONS) expect(climatDe(s)).toMatchObject({ saison: s, poids: { [s]: 1 } });
    expect(climatDe('hiver').neige).toBe(1);
    expect(climatDe('ete').neige).toBe(0);
    const ids = entrees.filter(changeAvecSaisons).map((x) => x.id);
    expect(ids).toEqual(expect.arrayContaining(['chene', 'hetre', 'pin', 'potager', 'chaume', 'ardoise']));
    expect(ids).not.toContain('banc_jardin');
  });

  it('range la page sans rien perdre', () => {
    const page = rangerCatalogue(catalogue);
    expect(page.sections.flatMap(entreesDe).map((x) => x.cle).sort()).toEqual(entrees.map((x) => x.cle).sort());
    const titres = (id: string) => page.sections.find((s) => s.id === id)!.groupes.map((g) => g.titre);
    expect(titres('mobilier')).toEqual(['Places et jardins', 'Ruches et serres', 'Réserves du dehors', 'Pancartes']);
    expect(titres('meubles').slice(-2)).toEqual(['Plantes et décor', 'Animaux de la maison']);
  });

  it('relie une fiche à sa famille et à son niveau', () => {
    const e = (cle: string) => entrees.find((x) => x.cle === cle)!;
    const famille = (cle: string) => familleDe(catalogue, e(cle)).map((x) => x.nom);
    expect(famille('meuble-paillasse').slice(0, 5)).toEqual(['Paillasse', 'Grande paillasse', 'Lit de planches', 'Lit en bois', 'Lit sculpté']);
    expect(famille('toit-tuiles')[0]).toBe('Chaume');
    expect(famille('toit-tuiles').at(-1)).toBe('Ardoise et or');
    expect(famille('ouverture-vitrail')).toEqual(Object.values(FENETRES).map((f) => f.nom));
    for (const x of entrees) {
      const niveaux = familleDe(catalogue, x).map((y) => y.niveau!);
      expect(niveaux, x.cle).toEqual([...niveaux].sort((a, b) => a - b));
    }
    expect(memeNiveau(catalogue, e('meuble-paillasse')).map((x) => x.niveau)).not.toContain(2);
    expect(memeNiveau(catalogue, e('meuble-paillasse')).map((x) => x.cle)).not.toContain('meuble-paillasse');
  });

  it('range à part ce qui se trace, et rappelle les lumières qui sont aussi ailleurs', () => {
    const section = (id: string) => catalogue.sections.find((x) => x.id === id)!;
    const traces = [...Object.entries(EXTERIEUR), ...Object.entries(MOBILIER)].filter(([id, f]) => f.mode === 'trace' && !id.startsWith('route_')).map(([id]) => id);
    expect(section('clotures').groupes.flatMap(montrees).map((x) => x.id).sort()).toEqual(traces.sort());
    const lumieres = section('lumieres').groupes.flatMap(montrees);
    expect(lumieres.map((x) => x.cle).sort()).toEqual(entrees.filter((x) => x.eclaireLaNuit).map((x) => x.cle).sort());
  });
});

it('les pages publiques ne montrent pas les meubles d’une mise à jour qui n’est pas en ligne', () => {
  const [tout, montre] = [catalogueComplet(), catalogueEnLigne(catalogueComplet())].map((c) => c.sections.flatMap(entreesDe).map((e) => e.cle));
  expect(tout!.filter((x) => !montre!.includes(x)).sort()).toEqual([...MEUBLES_MAISONS].map((id) => `meuble-${id}`).sort());
  // Groupe par groupe, rappels compris : rien d'autre ne manque, et l'ordre est le même.
  const lire = (c: ReturnType<typeof catalogueComplet>): unknown => c.sections.map((s) => [s.titre, s.groupes.map((g) => [g.titre, g.entrees.map((e) => e.cle).filter((k) => !MEUBLES_MAISONS.has(k.replace('meuble-', ''))), (g.rappels ?? []).map((e) => e.cle)])]);
  expect(lire(catalogueEnLigne(catalogueComplet()))).toEqual(lire(catalogueComplet()));
  expect(JSON.stringify(lire(catalogueEnLigne(catalogueComplet())))).toContain('Dans la maison aussi');
});
