import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Peintre } from '../../src/catalogue/peintre';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type Domaine, domaine, engagerA, epandre, garnir, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import { batiTout } from '../../src/jeu/banc/ferme';
import { cranMoins, cranPlus, direTenues, premierCran } from '../../src/jeu/interface/entrepots';
import { Ecartees } from '../../src/jeu/interface/ecartees';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { lireFile, oublierOrdre } from '../../src/jeu/interface/file';
import type { Commande } from '../../src/jeu/interface/royaume/outils';
import { type PageRoyaume, creerPageRoyaume } from '../../src/jeu/interface/royaume/page';
import { peupler } from '../../src/jeu/interface/morceaux';
import { brancherCarte, nouvellePartieCarte, poserExterieur } from '../../src/modele';
import * as S from '../../src/simulation';
import { CHARIOT } from '../../src/simulation/donnees/attelage';
import { type FauxElement, faussePage } from './faux-dom';

/** L'écran « Quantités à garder » : ce que l'on touche, et ce que l'on lit. */
let D: Domaine;
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  S.lecturesSeveres(true);
  for (const [n, v] of Object.entries(faussePage())) vi.stubGlobal(n, v);
  D = domaine();
});
afterAll(() => vi.unstubAllGlobals());
const ok = (r: S.ResultatTache): EtatJeu => { if (!r.ok) throw new Error(r.raison); return r.etat; };
const depart = (): EtatJeu => sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, heure: 8, vitesse: 1 } }));
const HALLE = (): string => `maison/${D.halle}`;
const peintre = { poser: () => {}, oublier: () => {} } as unknown as Peintre;
function ouvrir(depart: EtatJeu, sujet?: string) {
  const o = { etat: depart, page: null as unknown as PageRoyaume };
  o.page = creerPageRoyaume(peintre, { niveaux: true, metiers: true, ferme: () => {}, montrer: () => {}, lire: () => {}, agir: (c: Commande) => { const r = c(o.etat); if (r.ok) o.etat = r.etat; return r; } });
  o.page.ouvrir(o.etat, 'Réserves', sujet === undefined ? undefined : { ecran: 'entrepot', id: sujet });
  const racine = (): FauxElement => o.page.element as unknown as FauxElement;
  const contenu = (): FauxElement => racine().tous().find((e) => e.className === 'contenu')!;
  const bouton = (cle: string): FauxElement => { const b = contenu().tous().find((e) => e.dataset['cle'] === `entrepot/${cle}`); if (!b) throw new Error(`Pas de bouton « ${cle} »`); return b; };
  return { contenu, bouton, etat: () => o.etat, page: o.page, texte: () => contenu().textContent, toucher(cle: string) { bouton(cle).click(); o.page.suivre(o.etat, Infinity); },
    /** « Rangements », « Quantités à garder » : repliés quand on arrive sur la page. */
    deplier(cle: string) { contenu().tous().find((e) => e.dataset['cle'] === `rangee/${cle}`)!.click(); }, dit: () => racine().tous().find((e) => e.className.startsWith('reponse-r'))!.textContent };
}
const regle = (e: EtatJeu, r: 'bois' | 'planches' | 'fruits' = 'bois'): number | undefined => e.simulation!.entrepots?.[0]?.regles[r]?.garder;

describe('les crans', () => {
  it('montent et descendent, bornés à la place réelle', () => {
    expect([0, 5, 7, 20, 60, 78].map((n) => cranPlus(n, 80))).toEqual([5, 10, 10, 40, 80, 80]);
    expect([80, 78, 40, 7, 5, 0].map(cranMoins)).toEqual([60, 60, 20, 5, 0, 0]);
    expect(cranPlus(80, 80)).toBe(80);
    expect([premierCran(0, 40), premierCran(7.6, 40), premierCran(33, 36), premierCran(3, 2)]).toEqual([5, 10, 36, 2]);
  });
  it('« 3 quantités sur 4 tenues »', () => {
    expect([[0, 0], [1, 0], [1, 1], [4, 3], [4, 4], [2, 1]].map(([reglees, tenues]) => direTenues({ reglees: reglees!, tenues: tenues! }))).toEqual(['Rien de réglé', 'Aucune quantité tenue sur 1', 'La quantité est tenue', '3 quantités sur 4 tenues', '4 quantités tenues', '1 quantité sur 2 tenue']);
  });
});

describe('le petit menu d’Agir', () => {
  const ligne = (e: EtatJeu, c: Parameters<typeof ficheDe>[1]) => ficheDe(e, c)!.lignes.find((l) => l.id === 'quantites');
  it('un meuble sous la halle, la halle et un grenier dehors mènent au bon lieu', () => {
    const e = ok(S.reglerEntrepot(depart(), HALLE(), 'bois', 40));
    expect(ligne(e, { exterieurId: D.buchers[0]! })).toMatchObject({ nom: 'Quantités à garder', court: '0 sur 1', page: { onglet: 'Réserves', sujet: { ecran: 'entrepot', id: HALLE() } } });
    expect(ligne(e, { meubleId: D.caisse })!.page!.sujet!.id).toBe(HALLE());
    expect(ficheDe(e, { maisonId: D.halle })!.titre).toBe('Halle');
    expect(ligne(e, { maisonId: D.halle })!.page!.sujet!.id).toBe(HALLE());
    expect(ligne(e, { exterieurId: D.grenier })).toMatchObject({ page: { sujet: { id: `objet/${D.grenier}` } } });
    expect(ligne(e, { exterieurId: D.grenier })!.court).toBeUndefined();
  });
});

describe('l’alerte', () => {
  it('reste affichée tant qu’elle dure ; écartée, elle se lit encore dans Royaume, Aujourd’hui, et mène au lieu', () => {
    const e = S.avancer(ok(S.reglerEntrepot(depart(), HALLE(), 'bois', 40)), 26);
    const [a] = S.alertes(e).filter((x) => x.id === 'entrepots');
    const ecartees = new Ecartees();
    ecartees.ecarter(a!, e.simulation!.pas);
    const apres = S.avancer(e, 24);
    ecartees.suivre(S.alertes(apres), apres.simulation!.pas);
    expect(ecartees.a('entrepots')).toBe(true);
    const p = ouvrir(e);
    p.page.ouvrir(e, 'Aujourd’hui');
    expect(p.texte()).toContain(a!.phrase.replace(/ :/g, '\u00a0:').slice(0, 5));
    p.contenu().tous().find((x) => x.dataset['cle'] === 'manque/entrepots')!.click();
    expect(p.texte()).toMatch(/^HalleVoirPlace prise/);
  });
});

describe('confier', () => {
  const equipe = (): EtatJeu => engagerA(engagerA(depart(), 'transporteur', { x: D.o.x + 20, y: D.o.y + 14 }), 'paysan', { x: D.o.x + 22, y: D.o.y + 14 }, 1);
  const lignes = (e: EtatJeu, c: Parameters<typeof ficheDe>[1]) => ficheDe(e, c)!.lignes;
  const l = (e: EtatJeu, c: Parameters<typeof ficheDe>[1], id: string) => lignes(e, c).find((x) => x.id === id);
  const faire = (e: EtatJeu, c: Parameters<typeof ficheDe>[1], id: string): EtatJeu => ok(l(e, c, id)!.ordre!(e) as S.ResultatTache);
  const lui = { confier: 'ouvrier-0' } as const;
  it('une ligne dans sa fiche, qui dit avec quoi il porte ; rien chez un autre métier', () => {
    const e = equipe();
    expect(l(e, { personneId: 'ouvrier-0' }, 'confier')).toMatchObject({ nom: 'Avec quoi porter', petit: 'à pied', vers: lui });
    expect(l(e, { personneId: 'ouvrier-1' }, 'confier')).toBeUndefined();
    expect(ficheDe(e, lui)!.infos![0]!.texte).toBe('Rien ne lui est confié.');
  });
  it('confier l’âne, puis le reprendre, de chez lui ou de la fiche de l’âne', () => {
    const [ane] = equipe().simulation!.attelage!.betes;
    let e = faire(equipe(), lui, `confier-${ane!.id}`);
    expect(e.simulation!.personnes.find((p) => p.id === 'ouvrier-0')!.confie).toEqual({ bete: ane!.id });
    expect(ficheDe(e, lui)!.infos![0]!.texte).toBe(`${ane!.nom}.`);
    expect(l(e, { beteId: ane!.id }, 'reprendre')!.nom).toBe('Reprendre à Colin');
    e = faire(e, { beteId: ane!.id }, 'reprendre');
    expect(l(e, { beteId: ane!.id }, 'confier-ouvrier-0')!.nom).toBe('Confier à Colin');
    e = faire(faire(e, { beteId: ane!.id }, 'confier-ouvrier-0'), lui, `reprendre-${ane!.id}`);
    expect(e.simulation!.personnes.find((p) => p.id === 'ouvrier-0')!.confie).toBeUndefined();
  });
  it('la charrette vient avec une bête, et l’écran le dit ; pleine de la maison, elle attend', () => {
    const base = equipe();
    const a = base.simulation!.attelage!;
    const e = { ...base, simulation: { ...base.simulation!, attelage: { ...a, charrettes: [{ id: 'charrette-900', x: D.o.x + 26, y: D.o.y + 26, angle: 0 }] } } };
    expect(l(e, lui, 'confier-charrette-900')).toMatchObject({ sorte: 'proposee', petit: `avec ${a.betes[0]!.nom}` });
    const c = faire(e, lui, 'confier-charrette-900');
    expect(ficheDe(c, lui)!.infos![0]!.texte).toBe(`${a.betes[0]!.nom} et la charrette.`);
    expect(l(c, lui, 'reprendre-charrette-900')!.nom).toBe('Reprendre la charrette');
    expect(l(c, { charretteId: 'charrette-900' }, 'reprendre')!.nom).toBe('Reprendre à Colin');
  });
  it('la charrette de la caravane se lit aussi : on la confie une fois vide, et sinon on dit pourquoi', () => {
    const base = equipe();
    const a = base.simulation!.attelage!;
    const cle = `confier-${CHARIOT}`;
    const e = { ...base, simulation: { ...base.simulation!, attelage: { ...a, charrettes: [{ id: CHARIOT, x: D.o.x + 26, y: D.o.y + 26, angle: 0 }] } } };
    // Tant que la caravane est posée, la carte ne dessine pas la charrette à part.
    expect(S.attelage(e)!.charrettes.length).toBe(e.exterieurs.some((x) => x.id === e.simulation!.caravane?.objetId) ? 0 : 1);
    const r = S.confier(e, 'ouvrier-0', { charrette: CHARIOT });
    expect(l(e, lui, cle)).toMatchObject(r.ok ? { nom: 'Lui confier la charrette', sorte: 'proposee' } : { sorte: 'refusee', detail: r.raison });
    const neuf = engagerA(peupler(nouvellePartieCarte({ taille: 'petite', graine: 1 })), 'transporteur', { x: 0, y: 0 });
    expect(S.attelage(neuf)!.charrettes).toEqual([]);
    expect(l(neuf, lui, cle)).toMatchObject({ sorte: 'refusee', court: 'Pas encore', detail: expect.stringMatching(/porte encore les pièces de ta maison/) });
  });
  it('la brouette se commande là, et l’on dit ce qu’il manque', () => {
    expect(l(equipe(), lui, 'brouette')).toMatchObject({ sorte: 'refusee', court: 'Il manque', detail: 'Pour une brouette, il faut cinq planches et deux bûches.' });
    const e = faire(garnir(garnir(equipe(), D.buchers[0]!, 'planches', 5), D.buchers[0]!, 'bois', 2), lui, 'brouette');
    expect(l(e, lui, 'brouette')).toMatchObject({ sorte: 'etat', court: '0 %' });
  });
});

describe('la page', () => {
  it('une ligne par lieu, repliée, et l’écran s’ouvre d’un toucher', () => {
    const p = ouvrir(ok(S.reglerEntrepot(depart(), HALLE(), 'bois', 40)));
    expect(p.texte()).toContain('Quantités à garder1 réglée');
    expect(p.texte()).not.toMatch(/0 quantité|quantité tenue sur 1/);
    p.deplier('garder');
    expect(p.texte()).toContain('HalleAucune quantité tenue sur 1Régler');
    p.toucher(HALLE());
    expect(p.texte()).toMatch(/^HalleVoirPlace prise/);
    expect(p.texte()).toContain('Bois0\u00a0/\u00a040');
    expect(p.bouton('nom/bois').getAttribute('aria-label')).toContain('0 sur 40 à garder');
    expect(p.page.reculer()).toBe(true);
    expect(p.texte()).not.toMatch(/^HalleVoirPlace prise/);
  });
  it('régler, monter, descendre jusqu’à zéro', () => {
    const p = ouvrir(garnir(depart(), D.buchers[0]!, 'bois', 23), HALLE());
    expect(p.texte()).toContain('Rien de réglé. Choisis ce que tu veux toujours avoir ici.');
    p.deplier('lieu-ajouter');
    expect(p.bouton('ajout/bois').textContent).toBe('Bois, 23');
    p.toucher('ajout/bois');
    // La rangée se referme d'elle-même.
    expect(() => p.bouton('ajout/pierre')).toThrow();
    expect(regle(p.etat())).toBe(40);
    p.toucher('plus/bois');
    expect(regle(p.etat())).toBe(60);
    expect(p.texte()).toContain('Bois23\u00a0/\u00a060');
    for (const attendu of [40, 20, 10, 5, undefined]) { p.toucher('moins/bois'); expect(regle(p.etat())).toBe(attendu); }
    expect(p.etat().simulation!.entrepots).toBeUndefined();
  });
  it('« Garder ce qu’il y a aujourd’hui », puis « Le remplir maintenant »', () => {
    const plein = garnir(garnir(depart(), D.buchers[0]!, 'bois', 23), D.caisse, 'fruits', 6);
    const p = ouvrir(plein, HALLE());
    p.toucher('aujourdhui');
    expect([regle(p.etat()), regle(p.etat(), 'fruits')]).toEqual([23, 6]);
    expect(p.texte()).toMatch(/Fruits6−\+Bois23−\+/);
    expect(() => p.bouton('remplir')).toThrow();
    p.toucher('plus/bois');
    expect(regle(p.etat())).toBe(40);
    // Rien nulle part : la réponse le dit.
    p.toucher('remplir');
    expect(p.dit()).toMatch(/plus nulle part/);
    const q = ouvrir(epandre(p.etat(), 'bois', 12, { x: D.o.x + 24, y: D.o.y + 20 }), HALLE());
    q.toucher('remplir');
    expect(q.dit()).toBe('Ton personnage s’en charge.');
    const f = lireFile(q.etat())!;
    expect([f.maintenant.suivi ?? f.ensuite[0]].map((l) => l!.nom)).toEqual(['Remplir : halle']);
    // Et cela s'oublie comme un autre ordre.
    const o = oublierOrdre(q.etat(), q.etat().simulation!.personnes[0]!.ordres[0]!.id);
    expect(o.ok && o.etat.simulation!.personnes[0]!.ordres).toEqual([]);
  });
  it('une phrase dit ce qui manque, ou qui l’apporte ; un tas promis se dit aussi', () => {
    let e = ok(S.reglerEntrepot(engagerA(epandre(depart(), 'bois', 12, { x: D.o.x + 24, y: D.o.y + 20 }), 'transporteur', { x: D.o.x + 22, y: D.o.y + 18 }), HALLE(), 'bois', 40));
    const dit = (): string => { const p = ouvrir(e, HALLE()); p.toucher('nom/bois'); expect(p.bouton('nom/bois').getAttribute('aria-expanded')).toBe('true'); return p.texte(); };
    expect(dit()).toMatch(/Colin est occupé\s: il y viendra\./);
    e = S.avancer(e, 3 / 60);
    expect(dit()).toContain('Colin en apporte 4.');
    const p = ouvrir(e);
    p.deplier('rangements');
    expect(p.texte()).toContain('Colin vient le chercher.');
  });
  it('« Au plus » se déplie, se baisse au cran, et s’enlève', () => {
    const p = ouvrir(ok(S.reglerEntrepot(garnir(depart(), D.buchers[0]!, 'bois', 30), HALLE(), 'bois', 20)), HALLE());
    const max = (): number | undefined => p.etat().simulation!.entrepots![0]!.regles.bois!.max;
    p.toucher('nom/bois');
    expect(p.texte()).toContain('Au plusSans limiteLimiter');
    expect(() => p.bouton('moins/max/bois')).toThrow();
    // La limite part de ce qu'il y a : rien ne s'en va tant qu'on ne la baisse pas.
    p.toucher('limiter/bois');
    expect(max()).toBe(30);
    expect(p.texte()).toContain('Le reste va ailleurs');
    p.toucher('moins/max/bois');
    p.toucher('moins/max/bois');
    expect(max()).toBe(10);
    // Il ramène la quantité à garder avec lui, et l'écran dit ce qui est de trop.
    expect(p.bouton('nom/bois').getAttribute('aria-label')).toContain('30 sur 10 à garder, 10 au plus');
    expect(p.texte()).toContain('Il y en a 20 de trop');
    p.toucher('sans/bois');
    expect([max(), regle(p.etat())]).toEqual([undefined, 10]);
    // « Retirer » enlève la quantité et la limite ; ce qui est là reste là.
    p.toucher('limiter/bois');
    p.toucher('retirer/bois');
    expect(p.etat().simulation!.entrepots).toBeUndefined();
    expect(p.texte()).toContain('Place prise : 30 sur');
  });
  it('« En premier », et la ligne du lieu le dit', () => {
    const p = ouvrir(depart(), HALLE());
    expect(() => p.bouton('priorite/3')).toThrow();
    p.deplier('lieu-ajouter');
    p.toucher('ajout/bois');
    p.deplier('lieu-ordre');
    p.toucher('priorite/3');
    expect(p.etat().simulation!.entrepots![0]!.priorite).toBe(3);
    p.page.reculer();
    p.deplier('garder');
    expect(p.texte()).toContain('En premier. Aucune quantité tenue sur 1');
    p.toucher(HALLE());
    p.deplier('lieu-ordre');
    p.toucher('priorite/2');
    expect(p.etat().simulation!.entrepots![0]!.priorite).toBeUndefined();
  });
  it('ce que le joueur doit régler se lit tout de suite ; ce qui viendra tout seul reste replié', () => {
    const vide = ouvrir(ok(S.reglerEntrepot(depart(), HALLE(), 'bois', 40)), HALLE());
    const phrase = S.lireEntrepot(vide.etat(), HALLE())!.lignes[0]!;
    expect([phrase.enRoute, phrase.attente]).toEqual([undefined, undefined]);
    expect(vide.texte()).toContain(phrase.phrase!.split(' : ')[0]!);
    const occupe = ok(S.reglerEntrepot(engagerA(epandre(depart(), 'bois', 12, { x: D.o.x + 24, y: D.o.y + 20 }), 'transporteur', { x: D.o.x + 22, y: D.o.y + 18 }), HALLE(), 'bois', 40));
    expect(ouvrir(occupe, HALLE()).texte()).not.toContain('Colin');
  });
  it('un rangement à cases, par ressource : donner, rendre, et la ligne dit ce qui n’est pas encore vide', () => {
    const aire = batiTout(ok(poserExterieur(depart(), { type: 'aire_depot', point: { x: D.o.x + 30, y: D.o.y + 12 } }) as S.ResultatTache));
    const id = aire.exterieurs.at(-1)!.id;
    const p = ouvrir(garnir(vider(aire), id, 'bois', 72), `objet/${id}`);
    expect(p.texte()).toContain('10 cases, 8 libresBois72 sur 80−2+Donner une case8 libres');
    // Remplies toutes seules : il n'y a rien à reprendre.
    expect(p.bouton('moins/cases/0/bois').disabled).toBe(true);
    p.toucher('plus/cases/0/bois');
    expect(p.texte()).toContain('Bois72 sur 120−3+');
    p.toucher('moins/cases/0/bois');
    expect(p.texte()).toContain('Bois72 sur 80−2+');
    p.toucher('moins/cases/0/bois');
    expect(p.dit()).toBe('Une case sera libre quand elle sera vide.');
    expect(p.texte()).toContain('Bois72 sur 80Une case sera libre quand elle sera vide−2+');
    p.deplier('lieu-case/0');
    p.toucher('donner/0/pierre');
    expect(p.texte()).toContain('10 cases, 7 libres');
    // Reprise, elle n'attend plus.
    p.toucher('plus/cases/0/bois');
    expect(p.texte()).not.toContain('Une case sera libre');
    expect(S.stocks(p.etat()).find((x) => x.objetId === id)!.contenu).toEqual({ bois: 72 });
  });
  it('un lieu disparu ramène à la page', () => {
    const p = ouvrir(depart(), 'maison/inconnue');
    expect(p.texte()).toContain('Quantités à garder');
    expect(p.texte()).not.toContain('Rien de réglé. Choisis');
  });
});
