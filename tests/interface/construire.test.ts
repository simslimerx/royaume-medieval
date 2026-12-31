import { avecSim } from '../../src/jeu/banc/ferme';
import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { contexte } from '../../src/jeu/interface/actions';
import { menerVers } from '../../src/jeu/interface/construire/aFaire';
import { lireLigne } from '../../src/jeu/interface/construire/ligne';
import { modelesDe } from '../../src/jeu/interface/construire/modeles';
import { RECENTS_MAX, SECTIONS, ajouterRecent, sectionsDe } from '../../src/jeu/interface/construire/sections';
import { RUBRIQUES, RUBRIQUES_JARDIN } from '../../src/jeu/interface/meubler/rubriques';
import { allumer } from '../../src/jeu/interface/morceaux';
import { sansCaravane } from '../../src/jeu/interface/royaume/exemple';
import { brancherCarte, carteDe, nouvellePartieCarte } from '../../src/modele';
import { avancer, commencer } from '../../src/simulation';
import { telephone } from './outils';

let base: EtatJeu;
let o: { x: number; y: number };
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  const r = commencer(nouvellePartieCarte({ taille: 'petite', graine: 7 }));
  if (!r.ok) throw new Error(r.raison);
  base = allumer(sansCaravane(r.etat), true);
  o = { x: Math.floor(carteDe(base)!.depart.x) + 24, y: Math.floor(carteDe(base)!.depart.y) + 24 };
});
const pays = (): ReturnType<typeof telephone> => {
  const t = telephone(base);
  Object.assign(t.s.camera.vue, { cx: o.x + 3, cy: o.y + 3, echelle: 24 });
  return t;
};
const ligne = (t: ReturnType<typeof pays>): string => { const l = lireLigne(t.s); return l ? [l.nom, ...l.morceaux.map((m) => m.texte)].join(' ').replace(/\s/g, ' ') : ''; };

describe('les sections', () => {
  it('au plus dix-sept, dans l’ordre ; aucune vide, et chaque case a au moins un modèle', () => {
    const t = pays();
    const l = sectionsDe(base);
    expect(SECTIONS).toHaveLength(17);
    expect(l.map((x) => x.id)).toEqual(SECTIONS.filter((id) => l.some((x) => x.id === id)));
    for (const s of l) for (const c of s.cases) expect(modelesDe(t.s, c.quoi).length, `${s.nom}, ${c.nom}`).toBeGreaterThan(0);
    const cases = l.flatMap((s) => s.cases.map((c) => c.id));
    expect(new Set(cases).size).toBe(cases.length);
  });
  it('Récents : huit au plus, la dernière d’abord, une fois chacune', () => {
    const l = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'c'].reduce<string[]>((x, id) => ajouterRecent(x, id), []);
    expect(l).toEqual(['c', 'i', 'h', 'g', 'f', 'e', 'd', 'b']);
    expect(l).toHaveLength(RECENTS_MAX);
  });
  it('un bouton de Royaume ouvre la section, la liste, et la ligne conseillée', () => {
    const t = pays();
    menerVers(t.s, 'dormir', 'lit_planches');
    expect([t.s.tiroir, t.s.construire.section, t.s.construire.liste?.case?.id, t.s.construire.liste?.vise]).toEqual(['construire', 'dormir', 'lit', 'meuble/lit_planches']);
    menerVers(t.s, 'dormir');
    // Sans maison, c'est une hutte qu'il faut.
    expect(t.s.construire.liste?.vise).toMatch(/\/hutte_branches$/);
  });
});

describe('d’où l’on vient', () => {
  const liste = (t: ReturnType<typeof pays>): unknown[] => [t.s.main, t.s.tiroir, t.s.construire.liste?.case?.id, t.s.construire.liste?.vise];
  const fin = (t: ReturnType<typeof pays>, garder: boolean): void => { const { actions } = contexte(t.s); (garder ? actions.at(-1)! : actions[0]!).faire(); };
  /** La case, la ligne, et de quoi tracer avec. */
  const traces: [string, string, string, (t: ReturnType<typeof pays>) => void][] = [
    ['un mur', 'k-mur', 'mur/bois', (t) => { t.toucher(o.x, o.y); t.toucher(o.x + 4, o.y); }],
    ['un sol', 'k-sol', 'sol/gravier', (t) => t.glisser([[o.x, o.y], [o.x + 4, o.y]])],
    ['une clôture', 'd-cloture', 'exterieur/cloture_piquets', (t) => { t.toucher(o.x, o.y); t.toucher(o.x + 4, o.y); }],
    ['un canal', 't-creuser', 'travail/creuser', (t) => t.glisser([[o.x + 0.5, o.y + 0.5], [o.x + 5.5, o.y + 0.5]])],
    ['un champ', 'champ', 'culture/raves', (t) => t.glisser([[o.x + 0.5, o.y + 0.5], [o.x + 5.5, o.y + 0.5]])],
  ];
  for (const garder of [true, false]) it.each(traces)(`%s ${garder ? 'gardé' : 'effacé'} : la même liste, la même ligne`, (_nom, id, cle, tracer) => {
    const t = pays();
    t.s.ouvrirCase(t.s.construire.sections().flatMap((x) => x.cases).find((c) => c.id === id)!);
    t.choisir(cle);
    tracer(t);
    if (t.s.trace.questions.length) t.s.trace.repondre(false);
    fin(t, garder);
    expect(liste(t)).toEqual([null, 'construire', id, cle]);
  });
  it('une pancarte écrite, ou laissée sans texte, rend sa liste', () => {
    for (const garder of [true, false]) {
      const t = pays();
      t.s.construire.montrer({ source: 'mobilier', id: 'pancarte_piquet' });
      const id = t.s.construire.liste!.case!.id;
      t.choisir('mobilier/pancarte_piquet');
      t.batir(o.x, o.y);
      expect([!!t.s.ecriture, t.s.tiroir]).toEqual([true, null]);
      t.s.finirEcriture(garder);
      expect(liste(t)).toEqual([null, 'construire', id, 'mobilier/pancarte_piquet']);
      // Mais si l'on part ailleurs, rien ne revient.
      t.choisir('mobilier/pancarte_piquet');
      t.batir(o.x + 5, o.y);
      t.s.changerOutil('agir');
      expect([t.s.outil, t.s.tiroir]).toEqual(['agir', null]);
    }
  });
});

describe('un ouvrage', () => {
  it('la chose se montre avec son prix, « Bâtir » la commande, un toucher pose la suivante, « Terminer » rend la liste', () => {
    const t = pays();
    t.s.ouvrirConstruire('maison');
    t.s.placer({ genre: 'exterieur', type: 'hutte_branches', modele: 0 });
    t.s.placement!.viser({ x: o.x, y: o.y });
    const n = base.exterieurs.length;
    expect(t.s.partie.etat.exterieurs).toHaveLength(n);
    expect(ligne(t)).toMatch(/^Hutte de branches (\d+ \/ )?8$/);
    expect(contexte(t.s).actions.map((a) => a.libelle)).toEqual(['Retour', 'Tourner', 'Bâtir']);
    t.batir(o.x, o.y);
    expect([t.s.partie.etat.exterieurs.length, t.s.main?.genre, t.s.placement, t.s.tiroir]).toEqual([n + 1, 'exterieur', null, null]);
    expect(contexte(t.s).actions.map((a) => a.libelle)).toEqual(['Tourner', 'Terminer']);
    // Un toucher pose la suivante.
    t.toucher(o.x + 6, o.y);
    expect([t.s.partie.etat.exterieurs.length, ligne(t)]).toEqual([n + 2, expect.stringMatching(/^Hutte de branches/)]);
    contexte(t.s).actions.at(-1)!.faire();
    expect([t.s.main, t.s.tiroir, t.s.construire.section, t.s.construire.recents[0], t.s.construire.liste?.case?.id]).toEqual([null, 'construire', 'maison', 'd-hutte_branches', 'd-hutte_branches']);
  });
  it('« Retour » avant « Bâtir » : la liste revient sur sa ligne, avec son dessin, et rien ne traîne sur la carte', () => {
    const t = pays();
    t.s.construire.montrer({ source: 'exterieur', id: 'chene' });
    t.choisir('exterieur/chene', 1);
    t.s.placement!.viser({ x: o.x, y: o.y });
    contexte(t.s).actions[0]!.faire();
    expect([t.s.main, t.s.construire.liste?.vise, t.s.construire.liste?.look, t.s.guides.marques, t.s.guides.apercu]).toEqual([null, 'exterieur/chene', 1, [], undefined]);
  });
  describe('« Copier » ne commande rien avant « Bâtir »', () => {
    const faire = (t: ReturnType<typeof pays>, id: string): void => { contexte(t.s).actions.find((a) => a.id === id)!.faire(); };
    const jours = (t: ReturnType<typeof pays>, h: number): void => { t.s.partie.vivre(avancer(t.s.partie.etat, h)); t.s.placement!.suivre(0.7); };
    /** Une hutte bâtie, une clôture et une maison tracées ; et la réserve qu'il faut. */
    const chez = (): ReturnType<typeof pays> => {
      const t = pays();
      const s = base.simulation!;
      t.s.partie.vivre({ ...base, simulation: { ...s, stocks: s.stocks.map((x, i) => (i ? x : { ...x, contenu: { ...x.contenu, bois: 40 } })) } });
      return t;
    };
    const choses: [string, (t: ReturnType<typeof pays>) => void][] = [
      ['une hutte', (t) => { t.s.placer({ genre: 'exterieur', type: 'hutte_branches', modele: 0 }); t.batir(o.x, o.y); }],
      ['un meuble', (t) => { t.s.placer({ genre: 'meuble', type: 'chaise', modele: 0 }); t.batir(o.x, o.y); }],
      ['une clôture', (t) => { t.s.prendre({ genre: 'trace', type: 'cloture_piquets', modele: 0 }); for (const [x, y] of [[0, 0], [4, 0]] as const) t.toucher(o.x + x, o.y + y); t.s.construire.terminer(); }],
      ['une maison', (t) => { t.s.ouvrirConstruire('maison'); t.piece(o.x, o.y, o.x + 4, o.y + 4); }],
    ];
    const compte = (e: EtatJeu): number => e.exterieurs.length + e.meubles.length + e.traces.length + e.maisons.length;
    it.each(choses)('%s : un jour passe, la copie en main ; rien n’est livré, ni payé ; « Retour » rend tout', (_nom, poser) => {
      const t = chez();
      poser(t);
      const e = t.s.partie.etat;
      const de = e.maisons[0] ? { genre: 'maison' as const, maisonId: e.maisons[0].id } : e.traces.at(-1) ? { genre: 'trace' as const, traceId: e.traces.at(-1)!.id } : e.meubles.at(-1) ? { genre: 'meuble' as const, meubleId: e.meubles.at(-1)!.id } : { genre: 'exterieur' as const, exterieurId: e.exterieurs.at(-1)!.id };
      t.bati();
      t.s.tiroir = null;
      const avant = t.s.partie.etat;
      const [n, pas] = [compte(avant), t.s.partie.pas];
      t.s.selection.choisir(de);
      faire(t, 'dupliquer');
      expect(contexte(t.s).actions.map((a) => a.id)).toEqual(expect.arrayContaining(['annuler-ouvrage', 'batir']));
      jours(t, 24);
      // Exactement la journée que l'on aurait eue sans rien copier : ni chantier, ni matériau, ni heure de travail de plus.
      const seul = avancer(avant, 24);
      for (const quoi of ['simulation', 'maisons', 'meubles', 'exterieurs', 'traces'] as const) expect(t.s.partie.etat[quoi], quoi).toEqual(seul[quoi]);
      expect(t.s.partie.pas).toBe(pas);
      expect(ligne(t)).toMatch(/^Copie ./);
      faire(t, 'annuler-ouvrage');
      expect([compte(t.s.partie.etat), t.s.main, t.s.selection.cible]).toEqual([n, null, de]);
      // Et « Bâtir » la commande, une fois.
      faire(t, 'dupliquer');
      faire(t, 'batir');
      expect([compte(t.s.partie.etat), t.s.partie.pas, t.s.main]).toEqual([n + 1, pas + 1, null]);
      expect(t.s.selection.cible).not.toEqual(de);
      t.s.annuler();
      expect(compte(t.s.partie.etat)).toBe(n);
    });
    it('la copie se mène où l’on veut, et se tourne avant d’être bâtie', () => {
      const t = chez();
      choses[0]![1](t);
      t.bati();
      t.s.tiroir = null;
      const id = t.s.partie.etat.exterieurs.at(-1)!.id;
      t.s.selection.choisir({ genre: 'exterieur', exterieurId: id });
      faire(t, 'dupliquer');
      faire(t, 'tourner');
      t.toucher(o.x + 7, o.y + 3);
      expect(t.s.partie.etat.exterieurs.at(-1)!.id).toBe(id);
      faire(t, 'batir');
      const c = t.s.partie.etat.exterieurs.at(-1)!;
      expect([Math.round(c.x - o.x), Math.round(c.y - o.y)]).toEqual([7, 3]);
      expect(Math.abs(Math.sin(c.angle))).toBeCloseTo(1, 3);
    });
  });
  it('un chantier touché dit encore ce qu’il lui faut', () => {
    const t = pays();
    t.s.placer({ genre: 'exterieur', type: 'hutte_branches', modele: 0 });
    t.batir(o.x, o.y);
    t.bati();
    t.s.selection.choisir({ genre: 'exterieur', exterieurId: t.s.partie.etat.exterieurs.at(-1)!.id });
    expect(ligne(t)).toMatch(/^Hutte de branches (\d+ \/ )?8$/);
  });
  it('« Retour » avant de bâtir : rien n’a changé', () => {
    const t = pays();
    t.s.placer({ genre: 'exterieur', type: 'chene', modele: 0 });
    contexte(t.s).actions[0]!.faire();
    expect([t.s.partie.etat.exterieurs.length, t.s.main, t.pas()]).toEqual([base.exterieurs.length, null, 0]);
  });
  it('une clôture : la longueur et le prix grandissent ; « Effacer le tracé » défait tous ses coins', () => {
    const t = pays();
    t.s.prendre({ genre: 'trace', type: 'cloture_piquets', modele: 0 });
    for (const [x, y] of [[0, 0], [4, 0]] as const) t.toucher(o.x + x, o.y + y);
    expect(ligne(t)).toMatch(/ 4 m /);
    t.toucher(o.x + 4, o.y + 3);
    expect(ligne(t)).toMatch(/ 7 m /);
    expect(contexte(t.s).actions[0]!.libelle).toBe('Effacer le tracé');
    contexte(t.s).actions[0]!.faire();
    expect([t.s.partie.etat.traces.length, t.pas()]).toEqual([base.traces.length, 0]);
  });
});

describe('où l’on transforme', () => {
  it('Établis dedans, Ateliers dehors, côte à côte ; Sciage et Fumoir dans Ateliers, la Serre dans Champs', () => {
    const l = sectionsDe(pays().s.partie.etat);
    const cases = (id: string): string[] => l.find((x) => x.id === id)!.cases.map((c) => c.nom);
    const i = l.findIndex((x) => x.id === 'etablis');
    expect([l[i]!.nom, l[i + 1]!.nom]).toEqual(['Établis', 'Ateliers']);
    // Ce pays d'essai n'a pas encore tous les métiers : la liste entière se lit au rangement.
    expect(cases('etablis')).toEqual(expect.arrayContaining(['Enclume', 'Meule à bras']));
    expect(RUBRIQUES.find((r) => r.id === 'etablis')!.sortes.flatMap((x) => x.types).sort()).toEqual(['bureau_casiers', 'bureau_marbre', 'bureau_simple', 'cabinet_royal', 'comptoir', 'cuve_biere', 'ecritoire', 'egouttoir', 'enclume', 'etabli_orfevre', 'metier_tapisserie', 'metier_tisser', 'meule_bras', 'moule_chandelles', 'pupitre_copiste', 'rouet', 'secretaire', 'soufflet_forge', 'table_couture', 'table_ecriture', 'tablette']);
    expect(cases('ateliers')).toEqual(expect.arrayContaining(['Fours', 'Sciage', 'Fumoir']));
    expect(RUBRIQUES_JARDIN.find((r) => r.id === 'champs')!.sortes.map((x) => x.nom)).toEqual(expect.arrayContaining(['Serre', 'Vigne']));
    // Des objets du dehors, là où on les cherche.
    expect(l.some((x) => x.nom === 'Abris')).toBe(false);
    expect(cases('maison').slice(0, 2)).toEqual(['Maison', 'Hutte']);
    expect(cases('ranger').slice(-2)).toEqual(['Dépôts', 'Réserves']);
    const tous = l.filter((x) => x.id !== 'recents').flatMap((x) => x.cases.map((c) => c.id));
    expect(new Set(tous).size).toBe(tous.length);
    // Plus de « Travailler » : les bureaux et le soufflet aux Établis, le râtelier à outils à Ranger, celui des bêtes à Animaux.
    expect(l.some((x) => x.nom === 'Travailler')).toBe(false);
    expect(cases('etablis')).toEqual(expect.arrayContaining(['Bureau', 'Enclume', 'Soufflet de forge']));
    expect(cases('ranger')).toContain('Râtelier à outils');
    // Les bêtes : dehors d'abord, puis l'étable et la maison ; plus rien d'elles dans Champs ni Décorer.
    const riche = sectionsDe(avecSim(base, { richesse: { ...base.simulation!.richesse!, niveau: 12, rang: 3 } }));
    expect(riche.find((x) => x.id === 'betes')).toMatchObject({ nom: 'Animaux' });
    expect(riche.find((x) => x.id === 'betes')!.cases.map((c) => c.id)).toEqual(['d-basse-cour', 'd-abreuvoir', 'd-ruche', expect.stringMatching(/^(animaux|ratelier_foin)$/), expect.stringMatching(/^(animaux|ratelier_foin)$/)]);
    expect(riche.filter((x) => x.id === 'champs' || x.id === 'decorer').flatMap((x) => x.cases.map((c) => c.id)).filter((x) => /ruche|basse-cour|abreuvoir|animaux/.test(x))).toEqual([]);
  });
});

describe('un objet du dehors, dans une section du dedans', () => {
  it.each([['maison', 'd-hutte_branches'], ['ranger', 'd-depots'], ['ranger', 'd-reserves'], ['betes', 'd-basse-cour'], ['betes', 'd-abreuvoir'], ['betes', 'd-ruche']] as const)('%s, %s : l’outil du dehors en main, le temps court, et l’on revient à la section', (section, id) => {
    const t = pays();
    t.s.partie.reglerVitesse(1);
    t.s.ouvrirConstruire(section);
    expect(t.s.partie.etat.horloge.vitesse).toBe(section === 'maison' ? 0 : 1);
    t.s.construire.ouvrirCase(t.s.construire.sections().find((x) => x.id === section)!.cases.find((c) => c.id === id)!);
    t.choisir();
    expect([t.s.outil, t.s.partie.etat.horloge.vitesse]).toEqual(['jardin', 1]);
    t.batir(o.x, o.y);
    expect(t.s.partie.etat.exterieurs.length).toBeGreaterThan(base.exterieurs.length);
    t.s.revenir();
    expect([t.s.tiroir, t.s.construire.section, t.s.construire.liste]).toEqual(['construire', section, null]);
  });
  it.each([['ratelier_foin', 'ratelier_foin'], ['animaux', 'chat']] as const)('Animaux, %s : un meuble, dans une section du dehors ; l’outil des meubles en main, et l’on revient à Animaux', (id, type) => {
    const riche = avecSim(base, { richesse: { ...base.simulation!.richesse!, niveau: 12, rang: 3 } });
    const t = telephone(riche);
    t.s.ouvrirConstruire('betes');
    expect(t.s.outil).toBe('jardin');
    t.s.construire.ouvrirCase(t.s.construire.sections().find((x) => x.id === 'betes')!.cases.find((c) => c.id === id)!);
    t.choisir(`meuble/${type}`);
    expect([t.s.outil, t.s.main?.genre]).toEqual(['meubler', 'meuble']);
    t.s.revenir();
    expect([t.s.tiroir, t.s.construire.section, t.s.construire.liste?.case?.id]).toEqual(['construire', 'betes', id]);
  });
  it('« Poser » de Royaume mène à la bonne case', () => {
    const t = pays();
    menerVers(t.s, 'betes', 'poulailler');
    expect([t.s.construire.section, t.s.construire.liste?.case?.id]).toEqual(['betes', 'd-basse-cour']);
    menerVers(t.s, 'abris', 'bucher');
    expect([t.s.construire.section, t.s.construire.liste?.case?.id]).toEqual(['ranger', 'd-reserves']);
    menerVers(t.s, 'abris');
    expect(t.s.construire.section).toBe('ranger');
  });
});

describe('en Construire, personne ne répond', () => {
  const GENS = /on ne parle à personne/;
  /** Quelqu'un à cet endroit, sur l'herbe. */
  const avecGens = (): ReturnType<typeof pays> => {
    const s = base.simulation!;
    const t = telephone({ ...base, simulation: { ...s, personnes: s.personnes.map((p) => ({ ...p, x: o.x + 6, y: o.y + 6, chemin: [] })) } });
    Object.assign(t.s.camera.vue, { cx: o.x + 3, cy: o.y + 3, echelle: 24 });
    return t;
  };
  it('une personne : ni menu, ni Agir ; la bulle, une seule fois ; le tiroir reste', () => {
    const t = avecGens();
    const vus: string[] = [];
    t.s.premiereFois = (cle) => !vus.includes(cle) && !!vus.push(cle);
    t.s.ouvrirConstruire('champs');
    t.toucher(o.x + 6, o.y + 6);
    expect([t.s.tiroir, t.s.construire.section, t.s.visite, t.s.roulette.ouverte, t.s.familles.carte]).toEqual(['construire', 'champs', false, false, null]);
    expect(t.s.message?.texte).toMatch(GENS);
    t.toucher(o.x + 6, o.y + 6);
    expect([t.s.visite, t.s.message]).toEqual([false, null]);
    // L'herbe nue, elle, ramène en Agir.
    t.toucher(o.x + 1, o.y + 10);
    expect(t.s.outil).toBe('agir');
  });
  it('un petit menu ouvert se referme, et l’on reste en Construire', () => {
    const t = avecGens();
    t.s.placer({ genre: 'exterieur', type: 'chene', modele: 0 });
    t.batir(o.x, o.y);
    t.s.prendre(null);
    t.s.tiroir = null;
    t.toucher(o.x, o.y);
    expect(t.s.selection.cible?.genre).toBe('exterieur');
    t.toucher(o.x + 6, o.y + 6);
    expect([t.s.selection.cible, t.s.visite, t.s.tiroir]).toEqual([null, false, 'construire']);
  });
  it('debout sur un chemin : c’est le chemin qui répond ; un objet en main se pose à travers', () => {
    const t = avecGens();
    t.s.prendreSol('gravier');
    t.glisser([[o.x + 3, o.y + 6], [o.x + 9, o.y + 6]]);
    t.s.construire.terminer();
    t.s.ouvrirConstruire('champs');
    t.toucher(o.x + 6, o.y + 6);
    expect(t.s.solChoisi?.sol).toBe('gravier');
    const u = avecGens();
    u.s.placer({ genre: 'exterieur', type: 'marguerites', modele: 0 });
    u.toucher(o.x + 6, o.y + 6);
    u.s.batirIci();
    expect(u.s.partie.etat.exterieurs.length).toBeGreaterThan(base.exterieurs.length);
  });
  it('un tas à terre, un arbre hors de sa terre : rien ; en Agir, tout répond comme avant', () => {
    const s = base.simulation!;
    const t = telephone({ ...base, simulation: { ...s, stocks: s.stocks.map((x, i) => (i ? x : { ...x, x: o.x + 9, y: o.y + 9 })) } });
    Object.assign(t.s.camera.vue, { cx: o.x + 6, cy: o.y + 6, echelle: 24 });
    t.s.ouvrirConstruire('champs');
    t.toucher(o.x + 9, o.y + 9);
    expect([t.s.visite, t.s.message?.texte]).toEqual([false, expect.stringMatching(/cela ne répond pas/)]);
    t.s.changerOutil('agir');
    t.toucher(o.x + 9, o.y + 9);
    expect(t.s.message?.texte).toMatch(/à terre|Sac du départ/);
  });
  it('une fenêtre en main, touchée loin d’un mur : elle reste en main, et on dit où elle va', () => {
    const t = pays();
    t.s.ouvrirConstruire('maison');
    t.murs([[o.x, o.y], [o.x + 5, o.y], [o.x + 5, o.y + 4], [o.x, o.y + 4], [o.x, o.y]]);
    t.s.trace.repondre(false);
    t.s.construire.terminer();
    t.s.prendreOuverture('fenetre');
    t.batir(o.x + 2.5, o.y);
    expect([t.s.main?.genre, t.s.partie.etat.maisons[0]!.ouvertures.length]).toEqual(['ouverture', 1]);
    t.toucher(o.x + 12, o.y + 12);
    expect([t.s.main?.genre, t.s.visite, t.s.message?.texte]).toEqual(['ouverture', false, 'Elle va sur un mur : touche un mur.']);
  });
});

describe('l’échelle des retours', () => {
  type T = ReturnType<typeof pays>;
  const ou = (t: T): string => (t.s.visite ? 'Agir' : t.s.lireAchat() ? 'question' : t.s.main || t.s.placement ? 'en main' : t.s.tiroir !== 'construire' ? 'petit menu' : t.s.construire.liste ? `liste ${t.s.construire.section}` : `sections ${t.s.construire.section}`);
  const prendre = (t: T, section: Parameters<T['s']['ouvrirConstruire']>[0], id: string): void => {
    t.s.ouvrirConstruire(section);
    t.s.construire.ouvrirCase(t.s.construire.sections().find((x) => x.id === section)!.cases.find((c) => c.id === id)!);
    t.choisir();
  };
  const terminer = (t: T): void => { contexte(t.s).actions.at(-1)!.faire(); };
  const ETATS: [string, (t: T) => void, string[]][] = [
    ['les sections', (t) => t.s.ouvrirConstruire('champs'), ['sections champs', 'Agir']],
    ['une liste', (t) => { t.s.ouvrirConstruire('arbres'); t.s.construire.ouvrirCase(t.s.construire.sections().find((x) => x.id === 'arbres')!.cases[0]!); }, ['liste arbres', 'sections arbres', 'Agir']],
    ['un objet en main, rien de posé', (t) => prendre(t, 'arbres', 'd-chene'), ['en main', 'liste arbres', 'sections arbres', 'Agir']],
    ['un objet posé, le suivant en main', (t) => { prendre(t, 'arbres', 'd-chene'); t.batir(o.x, o.y); }, ['en main', 'sections arbres', 'Agir']],
    ['un objet posé, puis Terminer', (t) => { prendre(t, 'arbres', 'd-chene'); t.batir(o.x, o.y); terminer(t); }, ['liste arbres', 'sections arbres', 'Agir']],
    ['un petit tracé', (t) => { prendre(t, 'maison', 'k-mur'); t.toucher(o.x, o.y); t.toucher(o.x + 4, o.y); }, ['en main', 'liste maison', 'sections maison', 'Agir']],
    ['une maison bâtie', (t) => { prendre(t, 'maison', 'k-mur'); for (const [x, y] of [[0, 0], [5, 0], [5, 4], [0, 4], [0, 0]]) t.toucher(o.x + x!, o.y + y!); t.s.trace.repondre(false); terminer(t); }, ['liste maison', 'sections maison', 'Agir']],
    ['un petit menu', (t) => { prendre(t, 'arbres', 'd-chene'); t.batir(o.x, o.y); t.s.prendre(null); t.s.tiroir = null; t.s.selection.choisir({ genre: 'exterieur', exterieurId: t.s.partie.etat.exterieurs.at(-1)!.id }); }, ['petit menu', 'sections arbres', 'Agir']],
  ];
  it.each(ETATS)('%s', (_nom, preparer, echelle) => {
    const t = pays();
    preparer(t);
    const vu = [ou(t)];
    for (let i = 1; i < echelle.length; i++) { t.s.revenir(); vu.push(ou(t)); }
    expect(vu).toEqual(echelle);
  });
  it('un gros tracé demande d’abord ; ce qui est bâti reste bâti', () => {
    const t = pays();
    prendre(t, 'maison', 'k-mur');
    for (const [x, y] of [[0, 0], [5, 0], [5, 4], [0, 4]]) t.toucher(o.x + x!, o.y + y!);
    t.s.revenir();
    expect(ou(t)).toBe('question');
    const u = pays();
    prendre(u, 'arbres', 'd-chene');
    u.batir(o.x, o.y);
    const n = u.s.partie.etat.exterieurs.length;
    u.s.revenir();
    expect(u.s.partie.etat.exterieurs).toHaveLength(n);
  });
});
