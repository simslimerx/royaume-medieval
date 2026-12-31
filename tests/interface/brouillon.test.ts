import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { contexte } from '../../src/jeu/interface/actions';
import { reporter } from '../../src/jeu/interface/brouillon';
import { allumer } from '../../src/jeu/interface/morceaux';
import { sansCaravane } from '../../src/jeu/interface/royaume/exemple';
import { brancherCarte, carteDe, nouvellePartieCarte } from '../../src/modele';
import { avancer, commencer } from '../../src/simulation';
import { telephone } from './outils';

/**
 * Rien de ce qui est tracé n'entre dans la partie avant « Bâtir ». Deux parties jumelles vivent les mêmes quarante-huit heures ; dans l'une on trace,
 * sans bâtir. À la fin, « Effacer le tracé » les rend pareilles, à l'unité près.
 */
type Tel = ReturnType<typeof telephone>;
let o: { x: number; y: number };
/** Le chantier d'une maison tracée la veille, et une maison finie. */
let bases: Record<'neuve' | 'batie', EtatJeu>;
beforeAll(() => {
  // La machine lente ne ralentit pas le jeu : les deux parties avancent exactement du même pas.
  vi.spyOn(performance, 'now').mockReturnValue(0);
  brancherCarte(generateur, climatPour);
  const r = commencer(nouvellePartieCarte({ taille: 'petite', graine: 7 }));
  if (!r.ok) throw new Error(r.raison);
  const e = allumer(sansCaravane(r.etat), true);
  o = { x: Math.floor(carteDe(e)!.depart.x) + 24, y: Math.floor(carteDe(e)!.depart.y) + 24 };
  const s = e.simulation!;
  const riche = { ...e, simulation: { ...s, stocks: s.stocks.map((x, i) => (i ? x : { ...x, contenu: { ...x.contenu, bois: 400, pierre: 300, paille: 400, clous: 200, planches: 200, argile: 200, graines_plants: 200, pain: 300 } })) } };
  const t = pays(riche);
  t.murs([[o.x, o.y], [o.x + 5, o.y], [o.x + 5, o.y + 4], [o.x, o.y + 4], [o.x, o.y]]);
  t.s.trace.repondre(true);
  t.bati();
  bases = { neuve: riche, batie: avancer(t.s.partie.etat, 24 * 12) };
  expect(bases.batie.simulation!.chantiers).toHaveLength(0);
}, 120000);
afterAll(() => void vi.restoreAllMocks());

const pays = (e: EtatJeu): Tel => {
  const t = telephone(e);
  Object.assign(t.s.camera.vue, { cx: o.x + 3, cy: o.y + 3, echelle: 24 });
  return t;
};
const avec = (e: EtatJeu, payants: boolean): EtatJeu => {
  const { ouvrages: _o, ...s } = e.simulation!;
  return { ...e, simulation: payants ? { ...s, ouvrages: { bouts: [], sols: [] } } : s };
};
/** Le joueur relance le temps, et deux jours passent. */
const deuxJours = (t: Tel): void => {
  t.s.partie.reglerVitesse(5);
  const h = (): number => (t.s.partie.etat.horloge.jour ?? 0) * 24 + t.s.partie.etat.horloge.heure;
  for (const debut = h(); h() - debut < 48;) t.s.partie.avancer(1);
};
const net = ({ compteur: _c, ...e }: EtatJeu): unknown => e;
const trait = (t: Tel, type: string, points: readonly [number, number][]): void => {
  t.s.ouvrirConstruire('clotures');
  t.s.prendre({ genre: 'trace', type, modele: 0 });
  t.s.tiroir = null;
  for (const [x, y] of points) t.toucher(o.x + x, o.y + y);
};
const mur = (t: Tel, points: readonly [number, number][], hauteur: 'muret' | null = null): void => {
  t.s.ouvrirConstruire('maison');
  t.s.hauteur = hauteur;
  t.murs(points.map(([x, y]) => [o.x + x, o.y + y]));
  t.s.tiroir = null;
  if (t.s.trace.questions.length) t.s.trace.repondre(false);
};
const CARRE: [number, number][] = [[0, 8], [5, 8], [5, 12], [0, 12], [0, 8]];
const TRACES: [string, 'neuve' | 'batie', (t: Tel) => void][] = [
  ['un mur ouvert', 'neuve', (t) => mur(t, CARRE.slice(0, 3))],
  ['une maison refermée', 'neuve', (t) => mur(t, CARRE)],
  ['une pièce ajoutée', 'batie', (t) => mur(t, [[5, 0], [9, 0], [9, 4], [5, 4]])],
  ['Agrandir', 'batie', (t) => {
    t.s.ouvrirConstruire('maison');
    t.s.selection.choisir({ genre: 'maison', maisonId: t.s.partie.etat.maisons[0]!.id });
    contexte(t.s).actions.find((a) => a.id === 'agrandir')!.faire();
    t.glisser([[o.x + 5, o.y + 2], [o.x + 8, o.y + 2]]);
  }],
  ['une clôture', 'neuve', (t) => trait(t, 'cloture_piquets', [[0, 0], [6, 0]])],
  ['une haie', 'neuve', (t) => trait(t, 'haie', [[0, 0], [6, 0]])],
  ['un rang de vigne', 'neuve', (t) => trait(t, 'rang_vigne', [[0, 0], [6, 0], [6, 5]])],
  ['un enclos', 'neuve', (t) => trait(t, 'cloture_piquets', CARRE)],
  ['un muret', 'neuve', (t) => mur(t, [[0, 8], [10, 8]], 'muret')],
  ['un sol, dans la maison', 'batie', (t) => { t.s.prendreSol('gravier'); t.glisser([[o.x + 1, o.y + 2], [o.x + 4, o.y + 2]]); }],
  ['un chemin', 'neuve', (t) => { t.s.prendreSol('gravier'); t.toucher(o.x, o.y + 6); t.toucher(o.x + 6, o.y + 6); }],
];

describe.each([[true], [false]])('ouvrages payants : %s', (payants) => {
  it.each(TRACES)('%s : deux jours sans « Bâtir », rien n’est commandé ; « Effacer » rend la partie exacte', (_nom, base, tracer) => {
    const [t, jumelle] = [pays(avec(bases[base], payants)), pays(avec(bases[base], payants))];
    const avant = t.s.partie.pas;
    tracer(t);
    expect(t.s.partie.enTrace).toBe(true);
    expect(t.s.construire.entame).toBe(true);
    for (const x of [t, jumelle]) deuxJours(x);
    // Le tracé se voit encore ; les gens, les réserves et les chantiers n'en savent rien.
    expect(t.s.partie.etat.simulation).toEqual(jumelle.s.partie.etat.simulation);
    // La page se fermerait là : c'est la partie sans le tracé qui serait gardée.
    const range = (x: Tel): unknown => { const { partie } = JSON.parse(x.s.partie.instantane()) as { partie: string }; const { compteur: _c, ...e } = JSON.parse(partie) as Record<string, unknown>; return e; };
    expect(range(t)).toEqual(range(jumelle));
    const { actions } = contexte(t.s);
    actions[0]!.faire();
    t.s.partie.reglerVitesse(1);
    jumelle.s.partie.reglerVitesse(1);
    expect(net(t.s.partie.etat)).toEqual(net(jumelle.s.partie.etat));
    expect([t.s.partie.pas, t.s.partie.enTrace]).toEqual([avant, false]);
  }, 60000);
  it.each(TRACES)('%s : « Bâtir » le commande', (nom, base, tracer) => {
    const [t, jumelle] = [pays(avec(bases[base], payants)), pays(avec(bases[base], payants))];
    tracer(t);
    const trace = t.s.partie.etat;
    contexte(t.s).actions.at(-1)!.faire();
    expect([t.s.partie.enTrace, t.s.tiroir]).toEqual([false, 'construire']);
    for (const k of ['maisons', 'enceintes', 'traces', 'dallages'] as const) expect(t.s.partie.etat[k], k).toEqual(trace[k]);
    // La vigne est toujours un chantier, même quand le reste au mètre est gratuit.
    if (!payants && nom !== 'un rang de vigne') return;
    for (const x of [t, jumelle]) deuxJours(x);
    // Cette fois la simulation s'en occupe : elle n'est plus celle de la jumelle.
    expect(t.s.partie.etat.simulation).not.toEqual(jumelle.s.partie.etat.simulation);
  }, 60000);
});

describe('quitter un tracé', () => {
  const parts: [string, (t: Tel) => void][] = [['le retour du téléphone, puis « Oui »', (t) => { t.s.revenir(); t.s.repondreAchat(true); }], ['aller en Agir', (t) => t.s.changerOutil('agir')], ['prendre un autre outil', (t) => t.s.placer({ genre: 'exterieur', type: 'chene', modele: 0 })], ['rouvrir le tiroir', (t) => t.s.ouvrirConstruire('arbres')]];
  it.each(parts)('%s : rien n’entre dans la partie, on le dit, et Refaire rend tout d’un coup', (_nom, partir) => {
    const t = pays(bases.neuve);
    mur(t, CARRE.slice(0, 4));
    const trace = t.s.partie.etat;
    partir(t);
    expect(t.s.partie.etat.enceintes ?? []).toEqual(bases.neuve.enceintes ?? []);
    expect(t.s.message?.texte).toMatch(/pas bâti.*Refaire/);
    t.s.partie.refaire();
    expect(t.s.partie.etat.enceintes).toEqual(trace.enceintes);
  });
  it.each([
    ['un mur', false, (t: Tel) => mur(t, CARRE.slice(0, 2))], ['deux murs', false, (t: Tel) => mur(t, CARRE.slice(0, 3))], ['trois murs', true, (t: Tel) => mur(t, CARRE.slice(0, 4))], ['une maison', true, (t: Tel) => mur(t, CARRE)],
    ['six mètres de haie', false, (t: Tel) => trait(t, 'haie', [[0, 0], [6, 0]])], ['vingt-quatre mètres de haie', true, (t: Tel) => trait(t, 'haie', [[0, 0], [12, 0], [12, 12]])],
    ['un bout de chemin', false, (t: Tel) => { t.s.prendreSol('gravier'); t.toucher(o.x, o.y + 6); t.toucher(o.x + 4, o.y + 6); }],
  ] as [string, boolean, (t: Tel) => void][])('%s : le retour demande avant (%s) ; le même geste encore y renonce', (_nom, gros, tracer) => {
    const t = pays(bases.neuve);
    tracer(t);
    const trace = t.s.partie.etat;
    t.s.revenir();
    expect([t.s.lireAchat()?.titre ?? null, t.s.partie.enTrace]).toEqual(gros ? ['Retirer ce tracé ?', true] : [null, false]);
    if (!gros) return void expect(t.s.message?.texte).toMatch(/pas bâti.*Refaire/);
    t.s.revenir();
    expect([t.s.lireAchat(), t.s.partie.etat === trace, !!t.s.main]).toEqual([null, true, true]);
    // Un coin de plus, et la question d'avant ne vaut plus.
    t.s.revenir();
    t.s.annuler();
    expect(t.s.lireAchat()).toBeNull();
    t.s.refaire();
    t.s.revenir();
    if (!t.s.lireAchat()) t.s.revenir();
    t.s.repondreAchat(true);
    expect([t.s.partie.enTrace, t.s.message?.texte]).toEqual([false, expect.stringMatching(/pas bâti.*Refaire/)]);
  });
  it('un Échap ne fait qu’une chose : non à la porte, puis la question, et la maison est toujours là', () => {
    const t = pays(bases.neuve);
    t.s.ouvrirConstruire('maison');
    t.murs(CARRE.map(([x, y]) => [o.x + x, o.y + y]));
    t.s.tiroir = null;
    expect(t.s.trace.questions.length).toBeGreaterThan(0);
    t.s.revenir();
    expect([t.s.trace.questions.length, t.s.lireAchat(), t.s.partie.etat.maisons.length]).toEqual([0, null, 1]);
    t.s.revenir();
    expect([t.s.lireAchat()?.titre, t.s.partie.etat.maisons.length]).toEqual(['Retirer ce tracé ?', 1]);
  });
  it('Annuler, en haut, pendant un tracé vide, défait ce qui était déjà bâti, pour de bon', () => {
    const t = pays(bases.neuve);
    t.s.placer({ genre: 'exterieur', type: 'chene', modele: 0 });
    t.batir(o.x, o.y);
    t.bati();
    const n = t.s.partie.etat.exterieurs.length;
    t.s.prendreMur();
    t.s.annuler();
    expect(t.s.partie.etat.exterieurs).toHaveLength(n - 1);
    t.murs([[o.x, o.y + 8], [o.x + 4, o.y + 8]]);
    t.s.construire.renoncer();
    expect([t.s.partie.etat.exterieurs.length, t.s.partie.etat.enceintes?.length ?? 0]).toEqual([n - 1, 0]);
  });
});

describe('ce qui se passe dans le monde pendant qu’on trace', () => {
  it('ce qui naît, change ou s’en va se voit ; ce que l’on trace reste', () => {
    const arbre = (id: string, x = 0) => ({ id, type: 'chene', x, y: 0, angle: 0, modele: 0, graine: 1 });
    const de = { exterieurs: [arbre('a'), arbre('b'), arbre('c')], compteur: 5 } as unknown as EtatJeu;
    const sur = { ...de, exterieurs: [...de.exterieurs, arbre('trace')], compteur: 6 } as EtatJeu;
    const vers = { ...de, exterieurs: [de.exterieurs[0]!, arbre('b', 9), arbre('d')], compteur: 7 } as EtatJeu;
    const r = reporter(de, vers, sur);
    expect(r.exterieurs.map((x) => [x.id, x.x])).toEqual([['a', 0], ['b', 9], ['trace', 0], ['d', 0]]);
    expect(r.compteur).toBe(7);
  });
  it('un ordre donné, une porte ouverte pendant le tracé restent après « Effacer »', () => {
    const t = pays(bases.neuve);
    mur(t, CARRE.slice(0, 3));
    const { etat } = t.s.partie;
    t.s.partie.vivre({ ...etat, portes: { x: { ouverte: true } } as unknown as NonNullable<EtatJeu['portes']>, simulation: { ...etat.simulation!, pieces: 77 } });
    t.s.construire.renoncer();
    expect([t.s.partie.etat.simulation!.pieces, Object.keys(t.s.partie.etat.portes ?? {}), t.s.partie.etat.enceintes?.length ?? 0]).toEqual([77, ['x'], 0]);
  });
});
