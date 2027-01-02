import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Peintre } from '../../src/catalogue/peintre';
import { climatPour, generateur } from '../../src/carte';
import { domaine } from '../../src/jeu/banc/domaine';
import { AUBIN, avecEnReserve, enGage, unVoisinageRegardant, vetir } from '../../src/jeu/banc/habits';
import type { EtatJeu } from '../../src/jeu/contrat';
import { peupler } from '../../src/jeu/interface/morceaux';
import { aDeQuoiSHabiller, dansLOrdre, direAttente, nomCourt, quiAttend } from '../../src/jeu/interface/royaume/donnees-habits';
import { onTAttend } from '../../src/jeu/interface/royaume/jour';
import type { Commande } from '../../src/jeu/interface/royaume/outils';
import { creerPageRoyaume } from '../../src/jeu/interface/royaume/page';
import type { EcranRoyaume } from '../../src/jeu/interface/royaume/rubriques';
import { brancherCarte, deserialiser } from '../../src/modele';
import * as S from '../../src/simulation';
import { IDS_PORTABLES } from '../../src/simulation/donnees/habits';
import { type FauxElement, faussePage } from './faux-dom';

/** La page Équipement : les outils, les six places du personnage, comment on le reçoit ; « Équipement » dans Mes gens ; la ligne d'« Aujourd'hui ». */
vi.setConfig({ testTimeout: 120_000 });
const peintre = { poser: () => {}, oublier: () => {} } as unknown as Peintre;
let regardant: EtatJeu;
let garni: EtatJeu;
beforeAll(() => {
  for (const [k, v] of Object.entries(faussePage())) vi.stubGlobal(k, v);
  brancherCarte(generateur, climatPour);
  S.lecturesSeveres(true);
  regardant = unVoisinageRegardant(4);
  garni = avecEnReserve(regardant, { habits_metier: 2, habits_chauds: 1, capuchons: 1, manteaux: 1, bijoux_argent: 2 });
}, 120_000);
afterAll(() => void vi.unstubAllGlobals());

function ouvrir(depart: EtatJeu, ecran: EcranRoyaume) {
  const o = { etat: depart };
  const page = creerPageRoyaume(peintre, { niveaux: true, metiers: true, ferme: () => {}, montrer: () => {}, lire: () => {}, mener: () => {}, agir: (c: Commande) => { const r = c(o.etat); if (r.ok) o.etat = r.etat; return r; } });
  page.ouvrir(o.etat, ecran);
  const racine = page.element as unknown as FauxElement;
  const contenu = (): FauxElement => racine.tous().find((e) => e.className === 'contenu')!;
  const cle = (c: string): FauxElement | undefined => contenu().tous().find((e) => e.dataset['cle'] === c);
  const classe = (c: string): FauxElement[] => contenu().tous().filter((e) => e.className.split(' ').includes(c));
  const vu = (e: FauxElement): string => (e.className === 'voix-r' ? '' : e.enfants.map((x) => (typeof x === 'string' ? x : vu(x))).join(' '));
  return {
    page, racine, contenu, cle, classe, etat: () => o.etat, texte: (e = contenu()) => vu(e).replace(/[\s\u00a0\u202f]+/g, ' ').trim(),
    toucher(c: string) { const b = cle(c); if (!b) throw new Error(`rien à toucher : ${c}`); b.click(); page.suivre(o.etat, Infinity); },
    /** Les six places : leur nom, ce qu'elles disent, et ce qui les distingue. */
    places: () => contenu().tous().filter((e) => e.dataset['cle']?.startsWith('place/')).map((e) => [...e.tous().filter((x) => ['b', 'em'].includes(x.balise)).map((x) => x.textContent), ...['mal-r', 'vide-porte', 'appel-porte'].filter((c) => e.className.split(' ').includes(c))]),
    choix: () => contenu().tous().filter((e) => e.dataset['cle']?.startsWith('mettre/')).map((e) => [...e.tous().filter((x) => ['b', 'em'].includes(x.balise)).map((x) => x.textContent), e.getAttribute('aria-pressed')]),
    reponse: () => racine.tous().find((e) => e.className.split(' ').includes('reponse-r'))!,
  };
}
const porte = (e: EtatJeu, id: string = S.ID_JOUEUR): (string | undefined)[] => S.lirePlaces(e, id)!.places.map((p) => p.porte?.objet);

describe('la place « Lumière »', () => {
  const sousSols = (e: EtatJeu): EtatJeu => {
    const r = S.activerDemeures(e);
    if (!r.ok) throw new Error(r.raison);
    const lampe = (id: string, type: string) => ({ id, type, modele: 0, graine: 1, finition: 'brut' as const, qualite: 1, maisonId: e.maisons[0]?.id ?? 'x', depuis: 0 });
    return { ...r.etat, simulation: { ...r.etat.simulation!, ranges: [lampe('l1', 'lanterne'), lampe('l2', 'lanterne'), lampe('t1', 'torche')] } };
  };
  it('sans la mise à jour des maisons, elle n’existe pas', () => expect(ouvrir(garni, 'Équipement').places()).toHaveLength(6));
  it('la septième : vide, puis une lanterne de la réserve, puis rien', () => {
    const p = ouvrir(sousSols(garni), 'Équipement');
    const sept = (): unknown => p.places().at(-1);
    expect(p.places()).toHaveLength(7);
    expect(sept()).toEqual(['Lumière', '3 à mettre', 'vide-porte', 'appel-porte']);
    p.toucher(`place/${S.ID_JOUEUR}/lumiere`);
    expect(p.texte()).toMatch(/elle s’allume toute seule, dehors la nuit et au sous-sol/);
    p.toucher(`allumer/${S.ID_JOUEUR}/l1`);
    expect(sept()).toEqual(['Lumière', 'lanterne']);
    expect(p.etat().simulation!.personnes.find((q) => q.id === S.ID_JOUEUR)!.lumiere).toBe('l1');
    expect(p.cle(`quand/${S.ID_JOUEUR}/nuit`)!.getAttribute('aria-pressed')).toBe('true');
    p.toucher(`quand/${S.ID_JOUEUR}/bas`);
    expect(p.etat().simulation!.personnes.find((q) => q.id === S.ID_JOUEUR)!.lumiereEnBas).toBe(true);
    p.toucher(`allumer/${S.ID_JOUEUR}/l1`);
    expect(p.etat().simulation!.personnes.find((q) => q.id === S.ID_JOUEUR)!.lumiere).toBeUndefined();
  });
  it('ses bougies : sur lui, et en réserve ; 0 en rouge, et la tuile dit où elles sont', () => {
    const e = sousSols(garni);
    const avec = (sur: number, n: number): EtatJeu => ({ ...e, simulation: {
      ...e.simulation!, stocks: [...e.simulation!.stocks.map((s) => { const { bougies: _b, ...contenu } = s.contenu; return { ...s, contenu }; }), ...(n ? [{ id: 'stock-98', genre: 'sol' as const, x: 0, y: 0, contenu: { bougies: n } }] : [])],
      personnes: e.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, lumiere: 'l1', ...(sur && { bougies: sur }) } : p)),
    } });
    const voir = (x: EtatJeu): ReturnType<typeof ouvrir> => { const p = ouvrir(x, 'Équipement'); p.toucher(`place/${S.ID_JOUEUR}/lumiere`); return p; };
    const plein = voir(avec(3, 12));
    expect(plein.texte()).toMatch(/3 sur 5.*Sur toi.*En réserve.*12.*Bougies/s);
    expect(plein.cle(`bougies/${S.ID_JOUEUR}`)!.className).not.toMatch(/mal-r/);
    plein.toucher(`bougies/${S.ID_JOUEUR}`);
    expect(plein.texte()).toMatch(/Un tas à terre.*12 bougies.*marchand en vend.*moule à chandelles/s);
    const vide = voir(avec(0, 0));
    expect(vide.texte()).toMatch(/0 sur 5/);
    expect(vide.cle(`bougies/${S.ID_JOUEUR}`)!.className).toMatch(/mal-r/);
  });
  it('ni habit, ni bijou, ni lanterne : la place dit comment en avoir une', () => {
    const e = sousSols(domaine().e);
    const sans = { ...e, meubles: e.meubles.filter((m) => m.type !== 'lanterne' && m.type !== 'torche'), simulation: { ...e.simulation!, ranges: [] } };
    const p = ouvrir(sans, 'Équipement');
    p.toucher(`place/${S.ID_JOUEUR}/lumiere`);
    expect(p.texte()).toMatch(/Fabrique une lanterne dans Construire, puis prends-la ici/);
  });
});

describe('la page Équipement', () => {
  it('ni habit ni bijou dans la partie : les outils seuls, comme avant', () => {
    const { e } = domaine();
    expect(aDeQuoiSHabiller(e)).toBe(false);
    const p = ouvrir(e, 'Équipement');
    expect(p.places()).toEqual([]);
    expect(p.contenu().tous().filter((x) => x.balise === 'h2').at(-1)!.textContent).toBe('Pêche');
    expect(p.texte()).not.toMatch(/Habit|reçoit/);
    // Le premier que l'on range, même sans le mettre, ouvre la suite.
    expect(ouvrir(avecEnReserve(e, { capuchons: 1 }), 'Équipement').places()).toHaveLength(6);
  });
  it('six places, toujours les mêmes ; vides, « 1 à mettre » si l’on a de quoi', () => {
    const p = ouvrir(garni, 'Équipement');
    expect(p.places()).toEqual([
      ['Tête', '1 à mettre', 'vide-porte', 'appel-porte'], ['Cou', 'rien', 'vide-porte'], ['Habit', 'Paysan libre', 'mal-r'], ['Manteau', '1 à mettre', 'vide-porte', 'appel-porte'], ['Poignet', 'rien', 'vide-porte'], ['Doigt', '1 à mettre', 'vide-porte', 'appel-porte'],
    ]);
    expect(p.texte()).toContain('1 sur 6');
    expect(p.choix()).toEqual([]);
  });
  it('le choix s’ouvre après les six, jamais entre elles ; un seul à la fois', () => {
    const p = ouvrir(garni, 'Équipement');
    for (const place of ['tete', 'habit', 'doigt']) {
      p.toucher(`place/joueur/${place}`);
      const [grille] = p.classe('places-porte');
      const enfants = grille!.enfants as FauxElement[];
      expect(enfants.map((x) => x.dataset['cle'] ?? x.className)).toEqual([...['tete', 'cou', 'habit', 'manteau', 'poignet', 'doigt'].map((x) => `place/joueur/${x}`), 'cadre-r detail-std detail-porte']);
      expect(enfants.filter((x) => x.getAttribute('aria-expanded') === 'true').map((x) => x.dataset['cle'])).toEqual([`place/joueur/${place}`]);
    }
    p.toucher('place/joueur/doigt');
    expect(p.classe('detail-porte')).toEqual([]);
  });
  it('toucher met, toucher encore enlève ; l’autre retourne en réserve ; l’ordre du choix ne change pas', () => {
    const p = ouvrir(garni, 'Équipement');
    p.toucher('place/joueur/habit');
    expect(p.choix()).toEqual([['Paysan libre', 'mis', 'true'], ['Habit chaud', 'rangé', 'false'], ['Gens de métier', '2 rangés', 'false']]);
    p.toucher('mettre/joueur/habits_metier');
    expect(p.choix()).toEqual([['Paysan libre', 'rangé', 'false'], ['Habit chaud', 'rangé', 'false'], ['Gens de métier', 'mis', 'true']]);
    expect(porte(p.etat())[2]).toBe('habits_metier');
    p.toucher('mettre/joueur/habits_metier');
    expect(porte(p.etat())[2]).toBeUndefined();
    expect(S.quantiteDe(p.etat(), 'habits_metier')).toBe(2);
    expect(p.texte()).toContain('Touche pour mettre.');
    // Ce qui se voit déjà n'est dit qu'à la voix ; rien ne descend sous le doigt.
    expect([p.reponse().textContent.startsWith('Tu enlèves un habit de gens de métier'), p.reponse().className]).toEqual([true, 'reponse-r voix-r']);
  });
  it('les bras pleins et les refus se montrent', () => {
    const p = ouvrir(avecEnReserve(unVoisinageRegardant(4, false), { habits_metier: 1 }), 'Équipement');
    p.toucher('place/joueur/habit');
    p.toucher('mettre/joueur/habits_metier');
    expect([p.reponse().className, p.reponse().textContent]).toEqual(['reponse-r', expect.stringMatching(/dans tes bras/)]);
  });
  it('rien à mettre : « Rien en réserve », sans dire comment en faire', () => {
    const p = ouvrir(regardant, 'Équipement');
    p.toucher('place/joueur/cou');
    expect(p.texte(p.classe('detail-porte')[0])).toBe('Rien en réserve.');
    p.toucher('place/joueur/habit');
    expect(p.texte(p.classe('detail-porte')[0])).toBe('Rien d’autre. Touche pour enlever. Paysan libre mis');
    expect(p.texte(p.classe('places-porte')[0])).not.toMatch(/orfèvre|coudre|couture|fabri/i);
  });
  it('un bijou mis en gage paraît à sa place, avec un cadenas ; il ne se met pas, et la ligne mène au prêt', () => {
    const e = enGage(avecEnReserve(garni, { bijoux_collier_argent: 1 }), 'bijoux_collier_argent', 'bijoux_argent');
    const p = ouvrir(e, 'Équipement');
    expect([p.places()[1], p.places()[5]]).toEqual([['Cou', 'en gage', 'vide-porte'], ['Doigt', '1 à mettre', 'vide-porte', 'appel-porte']]);
    p.toucher('place/joueur/cou');
    expect(p.classe('pale-r').map((x) => x.getAttribute('aria-label'))).toEqual(['Un collier d’argent. En gage : on ne peut pas le porter avant d’avoir remboursé']);
    expect(p.texte(p.classe('detail-porte')[0])).toBe('Rien d’autre en réserve. Argent en gage En gage chez le prêteur Rembourse pour le porter Voir');
    expect(p.classe('cadenas-porte')).toHaveLength(1);
    expect(p.classe('choix-porte')[0]!.tous().some((x) => x.balise === 'button')).toBe(false);
    // Deux anneaux, un seul en gage : l'autre se met.
    p.toucher('place/joueur/doigt');
    expect(p.choix()).toEqual([['Argent', 'rangé', 'false']]);
    p.toucher('mettre/joueur/bijoux_argent');
    expect([porte(p.etat())[5], p.classe('cadenas-porte').length]).toEqual(['bijoux_argent', 1]);
    p.toucher('gage/joueur/voir');
    expect(p.cle('nom-de-page')!.textContent).toBe('Prêts');
  });
  it('comment on te reçoit : six catégories, la phrase rouge du refus, le froid et l’estime', () => {
    const p = ouvrir(garni, 'Équipement');
    expect(p.classe('recu-std')[0]!.getAttribute('aria-label')).toMatch(/^Gens de peu : bien reçu\. Paysans libres : bien reçu\. Gens de métier : plus cher, 5 %\. Bourgeoisie : refuse de te parler\./);
    expect(p.classe('toi-recu').map((x) => x.textContent)).toEqual(['Paysans libres']);
    expect(p.texte(p.classe('refuse-recu')[0])).toMatch(/^Les \S+ refusent de te parler\. Mets au moins un habit de gens de métier : tu en as un en réserve$/);
    expect(p.texte(p.classe('vaut-recu')[0])).toBe('Froid en moins : 15 % Estime : 0');
    p.toucher('place/joueur/habit');
    p.toucher('mettre/joueur/habits_metier');
    // On attend encore mieux : c'est dit, mais plus en rouge.
    expect(p.classe('refuse-recu')).toEqual([]);
    expect(p.texte(p.classe('attente-recu')[0])).toMatch(/attendent un habit de bourgeois : en attendant, 5 % plus cher$/);
    expect(p.places()[2]).toEqual(['Habit', 'Gens de métier']);
    p.toucher('place/joueur/doigt');
    p.toucher('mettre/joueur/bijoux_argent');
    expect(p.texte(p.classe('vaut-recu')[0])).toBe('Froid en moins : 15 % Estime : +0,1 par saison');
  });
  it('l’estime des bijoux ne dépasse pas ce que les règles comptent au plus', () => {
    let e = avecEnReserve(regardant, { bijoux_diamant: 1, bijoux_collier_lapis: 1, bijoux_bracelet_emeraude: 1, bijoux: 1 });
    for (const o of ['bijoux_diamant', 'bijoux_collier_lapis', 'bijoux_bracelet_emeraude', 'bijoux'] as const) { const r = S.mettreSurLui(e, S.ID_JOUEUR, o); if (!r.ok) throw new Error(r.raison); e = r.etat; }
    expect(S.lirePlaces(e, S.ID_JOUEUR)!.estime).toBeGreaterThan(0.1);
    const p = ouvrir(e, 'Équipement');
    expect(p.texte(p.classe('vaut-recu')[0])).toMatch(/Estime : \+1,2 par saison$/);
  });
  it('« À faire » ne parle que des outils ; le point rouge s’allume quand on te refuse', () => {
    const p = ouvrir(garni, 'Équipement');
    expect(p.cle('rangee/a-faire')).toBeUndefined();
    p.cle('nom-de-page')!.click();
    expect(p.racine.tous().find((x) => x.dataset['cle'] === 'ecran/Équipement')!.tous().some((x) => x.className === 'point-r')).toBe(true);
  });
});

describe('ce qui y mène', () => {
  it('« Aujourd’hui » : on te refuse, une ligne mène droit à l’habit ; bien vêtu, elle n’y est plus', () => {
    const p = ouvrir(garni, 'Aujourd’hui');
    expect(p.texte()).toMatch(/Les \S+ refusent de te parler Mets au moins un habit de gens de métier : tu en as un en réserve Voir/);
    p.toucher('jour/habit');
    expect(p.cle('place/joueur/habit')!.getAttribute('aria-expanded')).toBe('true');
    expect(ouvrir(vetir(garni, 3), 'Aujourd’hui').cle('jour/habit')).toBeUndefined();
  });
  it('on te refuse sans que tu aies rien à mettre : c’est dit quand même, et la page montre les six places', () => {
    const p = ouvrir(vetir(regardant, 0), 'Aujourd’hui');
    expect(aDeQuoiSHabiller(p.etat())).toBe(false);
    expect(p.texte()).toMatch(/Les \S+ refusent de te parler Mets au moins un habit de gens de métier : tu pourras en coudre un au niveau \d+ Voir/);
    p.toucher('jour/habit');
    expect(p.places().map((x) => x[1])).toEqual(Array(6).fill('rien'));
    expect(p.places()[2]).toContain('mal-r');
    expect(p.texte(p.classe('detail-porte')[0])).toBe('Rien en réserve.');
    expect(p.texte(p.classe('refuse-recu')[0])).toMatch(/\. Mets au moins un habit de gens de métier : tu pourras en coudre un au niveau \d+$/);
    // Au niveau où il se coud, la phrase change ; elle est toujours celle de la règle.
    const plus = { ...p.etat(), simulation: { ...p.etat().simulation!, richesse: { ...p.etat().simulation!.richesse!, niveau: 10 } } };
    const { remede } = S.lirePlaces(plus, S.ID_JOUEUR)!.accueil!.find((a) => a.cran === 4)!;
    expect(remede).toMatch(/à coudre à la table de couture\.$/);
    const q = ouvrir(plus, 'Équipement');
    expect(q.texte(q.classe('refuse-recu')[0])).toContain(remede!.replace(/\.$/, ''));
    // Au niveau 6, personne ne refuse encore : les outils seuls.
    const { richesse } = p.etat().simulation!;
    const tot = { ...p.etat(), simulation: { ...p.etat().simulation!, richesse: { ...richesse!, niveau: 6 } } };
    expect([ouvrir(tot, 'Équipement').places(), ouvrir(tot, 'Aujourd’hui').cle('jour/habit')]).toEqual([[], undefined]);
  });
  it('le seigneur aussi refuse : même remède, alors que la catégorie de ton rang n’est jamais refusée', () => {
    const { richesse, familles } = regardant.simulation!;
    const seul = { ...regardant, simulation: { ...regardant.simulation!, richesse: { ...richesse!, rang: 4, niveau: 16 }, familles: { ...familles!, familles: [] } } };
    const [s, ...autres] = quiAttend(vetir(seul, 1));
    expect([s!.nom, autres]).toEqual(['Le seigneur', []]);
    expect(s!.remede).toMatch(/^Mets au moins un habit de gens de métier/);
  });
  it('l’annonce de l’habit offert, dans une ancienne partie, y mène aussi', () => {
    const { parties } = JSON.parse(readFileSync(new URL('./parties-v6-000.json', import.meta.url), 'utf8')) as { parties: Record<string, string> };
    const r = deserialiser(parties['rang 4']!);
    if (!r.ok) throw new Error(r.raison);
    const e = peupler(r.etat);
    const a = S.alertes(e).find((x) => x.id === 'tenue')!;
    expect(onTAttend([a])).toMatchObject([{ phrase: { court: 'Les gens regardent maintenant ton habit. Le tien est offert', entier: a.phrase }, vers: 'Équipement', bouton: 'Voir' }]);
    expect(ouvrir(e, 'Équipement').places().map((x) => x[1])).toEqual(['rien', 'rien', 'Bourgeois', 'Fourrure', 'rien', 'rien']);
  });
  it('« Équipement » dans la fiche de chacun : ses outils, et les mêmes six places ; la tienne mène à la page', () => {
    const p = ouvrir(garni, 'Gens');
    p.cle(`gens-fiche/${AUBIN}`)!.click();
    // Tout de suite, sans attendre la prochaine lecture.
    expect(p.cle(`equipement/${AUBIN}`)!.textContent).toBe('Équipement');
    p.toucher(`equipement/${AUBIN}`);
    expect(p.places().map((x) => x[0])).toEqual(['Tête', 'Cou', 'Habit', 'Manteau', 'Poignet', 'Doigt']);
    p.toucher(`place/${AUBIN}/doigt`);
    p.toucher(`mettre/${AUBIN}/bijoux_argent`);
    p.toucher(`place/${AUBIN}/habit`);
    p.toucher(`mettre/${AUBIN}/habits_chauds`);
    expect(porte(p.etat(), AUBIN)).toEqual([undefined, undefined, 'habits_chauds', undefined, undefined, 'bijoux_argent']);
    expect(porte(p.etat())[2]).toBe('habits_paysan');
    // Ouvert, il montre déjà l'habit ; refermé, sa fiche le dit. Ainsi rien ne bouge sous le doigt.
    expect(p.texte(p.classe('faits-std')[0])).not.toContain('Habit');
    p.toucher(`equipement/${AUBIN}`);
    expect(p.texte(p.classe('faits-std')[0])).toMatch(/Habit Habit chaud$/);
    p.toucher(`equipement/${AUBIN}`);
    // Le salaire et le renvoi se referment l'un l'autre avec lui.
    p.toucher(`reste/${AUBIN}`);
    p.toucher(`renvoyer/${AUBIN}`);
    expect(p.places()).toEqual([]);
    p.toucher(`gens-fiche/${S.ID_JOUEUR}`);
    p.toucher(`equipement/${S.ID_JOUEUR}`);
    expect(p.cle('nom-de-page')!.textContent).toBe('Équipement');
  });
  it('sans habit ni bijou dans la partie, « Équipement » n’a que ses outils, et pas de ligne « Habit »', () => {
    const p = ouvrir(vetir(regardant, 0), 'Gens');
    p.toucher(`gens-fiche/${AUBIN}`);
    p.toucher(`equipement/${AUBIN}`);
    expect(p.texte()).toContain('prend seul un outil libre');
    expect(p.places()).toEqual([]);
    expect(p.texte(p.classe('faits-std')[0])).not.toContain('Habit');
  });
});

describe('les mots', () => {
  it('chaque chose qui se porte a un nom court, et une seule place dans l’ordre', () => {
    expect(IDS_PORTABLES.map((o) => { const { nom, matiere } = nomCourt(o); return matiere ? `${nom} ${matiere}` : nom; }).sort()).toEqual([
      'Argent', 'Argent', 'Argent', 'Bourgeois', 'Capuchon', 'Chapeau', 'Chaperon', 'Couronne émeraude', 'Cuivre', 'Cuivre', 'Diadème diamant', 'Diadème lapis-lazuli', 'Fourrure', 'Gens de métier', 'Habit chaud', 'Haute noblesse', 'Lapis-lazuli', 'Lapis-lazuli', 'Or', 'Or', 'Paysan libre', 'Petite noblesse', 'Vêtements', 'Émeraude', 'Émeraude',
    ]);
    expect([...IDS_PORTABLES].reverse().sort(dansLOrdre)).toEqual([...IDS_PORTABLES].sort(dansLOrdre));
  });
  it('un, deux ou beaucoup : une seule phrase, avec l’habit qui convient à tous', () => {
    const a = (nom: string, refuse: boolean, habit: 'habits_metier' | 'beaux_habits', plusieurs = true) => ({ nom, plusieurs, habit, prix: 0.05, ...(refuse && { remede: `Mets ${habit}.` }) });
    expect(direAttente([])).toBeNull();
    expect(direAttente([a('Le seigneur', true, 'habits_metier', false)])!.phrase).toBe('Le seigneur refuse de te parler. Mets habits_metier');
    expect(direAttente([a('Les Huet', true, 'habits_metier'), a('Les Noël', true, 'beaux_habits'), a('Les Caron', false, 'beaux_habits')])).toMatchObject({ refuse: true, titre: 'Les Huet et les Noël refusent de te parler', sous: 'Mets beaux_habits' });
    expect(direAttente(['Huet', 'Noël', 'Caron', 'Blin'].map((n) => a(`Les ${n}`, false, 'beaux_habits')))!.phrase).toBe('Les Huet, les Noël et 2 autres attendent un habit de bourgeois : en attendant, 5 % plus cher');
  });
  it('une partie d’avant la règle : personne n’attend rien', () => {
    const { tenue: _t, ...roles } = garni.simulation!.roles!;
    expect(quiAttend({ ...garni, simulation: { ...garni.simulation!, roles } })).toEqual([]);
  });
});
