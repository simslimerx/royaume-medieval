import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Peintre } from '../../src/catalogue/peintre';
import { climatPour, generateur } from '../../src/carte';
import { CONSERVOIRS, TOUS_LES_ATELIERS, unAtelier, unConservoir } from '../../src/jeu/banc/ateliers';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as A from '../../src/jeu/interface/atelier';
import { TRANSFORMATIONS } from '../../src/donnees/recettes';
import { brancherCarte } from '../../src/modele';
import * as S from '../../src/simulation';
import { RECETTES_FOUR } from '../../src/simulation/donnees/fours';
import { FauxElement, faussePage } from './faux-dom';
import { ok } from '../simulation/joueur';
import { telephone } from './outils';

/**
 * UN SEUL GABARIT (demande du créateur, 30 décembre) : la fenêtre de CHAQUE atelier a les mêmes blocs, dans le même ordre, avec les mêmes icônes.
 * La liste vient des règles : un atelier ajouté demain est vérifié ici sans rien écrire.
 */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
beforeAll(() => { brancherCarte(generateur, climatPour); for (const [k, x] of Object.entries(faussePage())) vi.stubGlobal(k, x); });
afterAll(() => vi.unstubAllGlobals());

const enfants = (x: FauxElement): FauxElement[] => x.enfants.filter((y): y is FauxElement => typeof y !== 'string');
const classe = (x: FauxElement): string => x.className;
const avec = (x: FauxElement, c: string): FauxElement[] => x.tous().filter((y) => classe(y).split(' ').includes(c));
const idees = (x: FauxElement): string[] => x.tous().map((y) => y.dataset['idee']).filter((y): y is string => !!y);
/** Le contenu sans ses valeurs : la suite des classes et des icônes. */
const forme = (x: FauxElement): string => {
  const dedans = enfants(x).map(forme);
  // Le nombre de matières est le seul écart permis ; chacune s'écrit pareil.
  if (x.balise === 'canvas') return 'image';
  return `${x.balise}.${classe(x).split(' ').filter((c) => !/^(clair|non|oui|pale-atelier|doux|petit)$/.test(c)).join('.')}${x.dataset['idee'] ? `#${x.dataset['idee']}` : ''}(${(/mats-atelier|cases-atelier/.test(classe(x)) ? [...new Set(dedans.map((d) => d.replace('small.()', '').replace(/,\)/, ')')))] : dedans).join(',')})`;
};

async function fenetre(e: EtatJeu, x: { id: string; p: { x: number; y: number } }) {
  const { tiroirAtelier } = await import('../../src/jeu/interface/tiroirs/atelier');
  const t = telephone(e);
  t.s.changerOutil('agir');
  t.s.recolte.ouvrir(e.meubles.some((m) => m.id === x.id) ? { meubleId: x.id } : { exterieurId: x.id }, x.p);
  const c = tiroirAtelier(t.s, { poser() {}, oublier() {} } as unknown as Peintre, { ranger: () => {}, babillard: () => {} });
  c.rafraichir();
  const corps = c.corps as unknown as FauxElement;
  return { t, corps, bouton: (cle: string) => corps.tous().find((b) => b.balise === 'button' && b.dataset['cle'] === cle) };
}

/** Le fumoir et le séchoir aussi : « la même fenêtre que les autres ». Rien ne s'y apporte d'avance, c'est le seul mot qui change. */
const TOUS = [...TOUS_LES_ATELIERS, ...CONSERVOIRS] as const;
const estConservoir = (type: string): type is (typeof CONSERVOIRS)[number] => (CONSERVOIRS as readonly string[]).includes(type);
const un = (type: (typeof TOUS)[number], o: { artisan?: boolean; garni?: boolean } = {}): ReturnType<typeof unAtelier> => (estConservoir(type) ? unConservoir(type, o) : unAtelier(type, o));
const vues = new Map<string, { repos: string; ligne: string; detail: string; cours: string }>();
describe.each(TOUS)('%s', (type) => {
  it('mêmes blocs, même ordre, mêmes icônes : au repos, dépliée, un ouvrage en cours, avec et sans artisan', async () => {
    const x = un(type);
    const v = A.lireAtelier(x.e, x.id)!;
    const premiere = v.sections[0]!.choses[0]!;
    const f = await fenetre(x.e, x);
    const [tete, corps] = enfants(f.corps) as [FauxElement, FauxElement];
    // L'en-tête : l'image de l'atelier, son nom, l'artisan.
    expect(enfants(tete).map((y) => y.balise)).toEqual(['canvas', 'div']);
    expect([classe(enfants(tete)[0]!), idees(tete)]).toEqual(['vignette', ['artisan']]);
    expect(tete.textContent).toBe(`${v.nom}Aubin, ${v.qui!.titre}`);
    // Le corps : l'ouvrage en cours, les sections, « sans ordre », Aller et Modifier.
    // Son titre à lui, toujours en premier ; l'établi, dont tout se range par endroit, le montre au-dessus de « Tête ».
    expect(corps.tous().find((y) => y.balise === 'h2')!.textContent).toBe(A.TITRES[type]);
    expect(enfants(corps).map((y) => y.balise)).toEqual(['div', ...(v.sections[0]!.titre === v.titre ? [] : ['h2']), ...v.sections.map(() => 'section'), 'div', ...(S.lieuDe(x.e, `objet/${x.id}`) ? ['button'] : []), 'div']);
    // Dehors, c'est un lieu que l'on nomme : une ligne de plus, la même pour tous ceux-là.
    expect(f.bouton('pancarte')?.textContent).toBe(S.lieuDe(x.e, `objet/${x.id}`) ? 'Poser une pancartePour nommer cet atelier' : undefined);
    expect(classe(enfants(corps).at(-1)!)).toBe('pied-atelier');
    expect(avec(corps, 'seul-atelier')).toHaveLength(1);
    expect(corps.textContent).toMatch(/^Rien en coursChoisis dessous/);
    // Chaque ligne : image, nom et quantité, matières, durée, artisan, bouton ; et toujours le même mot.
    const lignes = avec(corps, 'chose-atelier');
    expect(lignes).toHaveLength(v.sections.flatMap((s) => s.choses).length);
    for (const l of lignes) {
      expect(enfants(l).map((y) => y.balise)).toEqual(['span', 'button', 'button']);
      expect(enfants(enfants(l)[1]!).map((y) => classe(y))).toEqual(['', 'mats-atelier', 'infos-atelier']);
      expect(idees(l)).toEqual(['duree', 'artisan']);
      // « image ×4 », sans nom : la voix, elle, dit « 4 barres de fer ».
      const donne = avec(l, 'donne-atelier')[0]!;
      expect(enfants(donne).map((y) => y.balise)).toEqual(['canvas', 'b']);
      expect(donne.textContent).toMatch(/^×[\d\u202f]+$/);
      expect(donne.getAttribute('aria-label')).toMatch(/^\S+ \S/);
      // Les matières de même, ou « 0 / 16 » quand il en manque.
      for (const m of enfants(avec(l, 'mats-atelier')[0]!)) {
        expect(enfants(m)[0]!.balise).toBe('canvas');
        expect(m.textContent).toMatch(classe(m) === 'oui' ? /^×[\d\u202f]+$/ : /^[\d\u202f]+\u00a0\/\u00a0[\d\u202f]+$/);
        expect(m.getAttribute('aria-label')).toMatch(/, tu en as \d/);
      }
      expect(enfants(l)[2]!.textContent).toBe('Commander');
    }
    const repos = enfants(corps).filter((y) => y.balise === 'div').map((y) => forme(y)).join('|');

    f.bouton(`chose/${premiere.recette}`)!.click();
    const d = avec(f.corps, 'detail-atelier')[0]!;
    expect(d.textContent).toMatch(/Aubin.* de travail.*Toujours en garder/s);
    // Les cases, qui le fera, combien et Commander, garder : toujours, et dans cet ordre.
    const blocs = enfants(d).map((y) => classe(y)).filter((c) => /cases-atelier|qui-atelier|acte-atelier|garde-atelier/.test(c));
    expect(blocs).toEqual(['cases-atelier', 'qui-atelier', 'acte-atelier', 'ligne-r garde-atelier']);

    const lance = ok(A.commander(x.e, x.id, premiere.recette, 1)).etat;
    const g = await fenetre(lance, x);
    g.bouton('ouvrage/cours')!.click();
    const cours = avec(g.corps, 'cours-atelier')[0]!;
    expect(idees(cours)).toEqual(['attente', 'duree', 'artisan']);
    expect(cours.textContent).toMatch(estConservoir(type) ? /Tout est là, à son tour/ : /On apporte les matières/);
    expect(['cours/mener', 'cours/priorite', 'cours/annuler'].map((cle) => g.bouton(cle)?.textContent)).toEqual(['M’en occuper', 'Priorité', 'Y renoncer']);
    vues.set(type, { repos, ligne: forme(lignes[0]!), detail: blocs.join(), cours: forme(cours) });

    // Sans personne du métier : le même message, à la même place, au-dessus de l'ouvrage.
    const seul = un(type, { artisan: false, garni: false });
    const s = await fenetre(seul.e, seul);
    const m = avec(s.corps, 'message-atelier');
    // (Un jardinier de fortune n'a besoin de personne : pas de message alors.)
    expect(m).toHaveLength(A.lireAtelier(seul.e, seul.id)!.sans ? 1 : 0);
    if (m[0]) {
      expect(idees(m[0])).toEqual(['artisan']);
      expect(enfants(enfants(s.corps)[1]!)[0]!.tous()).toContain(m[0]);
    }
  });
});
it('tous identiques, d’un atelier à l’autre', () => {
  expect(vues.size).toBe(TOUS.length);
  for (const cle of ['repos', 'ligne', 'detail', 'cours'] as const) expect([...new Set([...vues.values()].map((x) => x[cle]))], cle).toHaveLength(1);
});
it('l’état d’un ouvrage se dit avec les mêmes mots partout, du premier voyage à la sortie', async () => {
  const S = await import('../../src/simulation');
  const mots = new Set<string>();
  const durees = new Set<string>();
  for (const type of TOUS) {
    const x = un(type);
    let e = ok(A.commander(x.e, x.id, A.lireAtelier(x.e, x.id)!.sections[0]!.choses[0]!.recette, 1)).etat;
    for (let h = 0; h < 48; h++) {
      const o = A.lireAtelier(e, x.id)!.ouvrage;
      if (o && !o.mal) { mots.add(o.etat); durees.add(o.temps.replace(/\d+/, 'n')); }
      e = S.avancer(e, 1);
    }
  }
  expect([...mots].filter((m) => !['On apporte les matières', 'Au travail', 'Tout est là, à son tour', 'Se fait tout seul', 'Fini, il reste à le sortir'].includes(m))).toEqual([]);
  expect(mots.size).toBeGreaterThanOrEqual(4);
  expect([...durees].filter((d) => !/^(n h|(un jour|n jours)( et demi)?)$/.test(d))).toEqual([]);
});

it('l’établi d’orfèvre range chaque bijou là où il se porte : aucun ne reste sous le titre commun', () => {
  // Les formes, telles que les données les écrivent ; et tout ce que l'établi sait faire, dès qu'il est là.
  const table = TRANSFORMATIONS as unknown as Record<string, { forme?: string }>;
  const avant = table['bijoux'];
  try {
    for (const [forme, ou] of [['anneau', 'Doigt'], ['bracelet', 'Poignet'], ['collier', 'Cou'], ['diademe', 'Tête'], ['couronne', 'Tête']] as const) {
      table['bijoux'] = { ...avant, forme };
      expect(A.sectionDe('bijou_essai', 'bijoux')).toBe(ou);
    }
  } finally { table['bijoux'] = avant!; }
  const etabli = Object.entries(RECETTES_FOUR as unknown as Record<string, { atelier: string; produit: { ressource: 'bijoux' } }>).filter(([, r]) => r.atelier === 'etabli_orfevre');
  expect(etabli.filter(([id, r]) => A.sectionDe(id, r.produit.ressource) === '').map(([id]) => id)).toEqual([]);
});

it('un atelier dont rien n’est encore à notre niveau s’ouvre quand même, et le dit à la place des lignes', async () => {
  const table = RECETTES_FOUR as unknown as Record<string, { ouvre?: string }>;
  const avant = table['clous']!;
  const S = await import('../../src/simulation');
  table['clous'] = { ...avant, ouvre: S.ouvertesAuNiveau(25).find((x) => !x.conseil)!.id };
  try {
    for (const artisan of [true, false]) {
      const x = unAtelier('enclume', { artisan });
      const e = { ...x.e, simulation: { ...x.e.simulation!, richesse: { ...x.e.simulation!.richesse!, niveau: 1 } } };
      const f = await fenetre(e, x);
      expect(f.corps.textContent).toMatch(/Enclume.*Rien en cours.*À forger.*Rien pour le moment.*Travaille sans ordre/s);
    }
  } finally { table['clous'] = avant; }
});

it('chaque atelier a son titre, et tous la même forme : « À » et un verbe', () => {
  for (const type of TOUS) expect(Object.hasOwn(A.TITRES, type), type).toBe(true);
  for (const [type, titre] of Object.entries(A.TITRES)) expect(titre, type).toMatch(/^À \p{Ll}+(er|re|ir)$/u);
});
it('« Commander » est le seul mot pour demander un ouvrage : ni la fenêtre, ni l’aide, ni une annonce ne disent « Lancer »', async () => {
  const { readFileSync } = await import('node:fs');
  // Les textes lus par le joueur, dans ce qui parle des ateliers : on enlève les commentaires, on garde ce qui est entre guillemets et contient une espace ou une majuscule.
  for (const f of ['atelier.ts', 'conserves.ts', 'tiroirs/atelier.ts', 'fours.ts', 'minerai.ts', 'aide.ts']) {
    const code = readFileSync(new URL(`../../src/jeu/interface/${f}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const dits = [...code.matchAll(/(['`])((?:(?!\1)[^\\\n])*)\1/g)].map((m) => m[2]!).filter((t) => /^[A-ZÀÉ]| /.test(t));
    expect(dits.filter((t) => /\blancer\b|\blancée?s?\b|\ble lance\b|\ben route\b.*atelier/i.test(t)), f).toEqual([]);
  }
});
