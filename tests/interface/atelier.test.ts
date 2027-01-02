import { beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type PaysAteliers, paysDAteliers } from '../../src/jeu/banc/ateliers';
import { quiProduisent } from '../../src/jeu/banc/entrepots';
import * as A from '../../src/jeu/interface/atelier';
import { brancherCarte } from '../../src/modele';
import * as S from '../../src/simulation';
import type { Peintre } from '../../src/catalogue/peintre';
import { FauxElement, faussePage } from './faux-dom';
import { ok } from '../simulation/joueur';
import { telephone } from './outils';

/** La fenêtre d'un atelier, avec les réglages d'une vraie partie (`peupler`). */
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
/** Le banc coche « Produire tout seul » à qui il engage ; ici, personne ne l'a. */
const sansConfier = (e: EtatJeu): EtatJeu => { const { fabrication: _f, ...simulation } = e.simulation!; return { ...e, simulation }; };
let seul: PaysAteliers;
let garni: PaysAteliers;
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  seul = paysDAteliers();
  garni = paysDAteliers({ metiers: ['boulanger', 'tisserand', 'forgeron'] });
});
const id = (type: string): string => seul.ou[type]!.id;
const lire = (e: EtatJeu, type: string): A.VueAtelier => A.lireAtelier(e, id(type))!;
const chose = (v: A.VueAtelier, recette: string): A.ChoseVue => v.sections.flatMap((s) => s.choses).find((c) => c.recette === recette)!;

describe('ce qu’elle dit', () => {
  it('sans artisan : les matières, le temps, qui le fera, et ce qu’un homme du métier ferait de mieux', () => {
    const v = lire(seul.e, 'four_banal');
    expect(v).toMatchObject({ nom: 'Four du village', dit: 'Toi, à défaut d’un boulanger', probleme: null, ouvrage: null, seul: null, sans: { titre: 'Un boulanger ferait mieux', sous: '20 miches de pain au lieu de 16, et plus vite' } });
    expect(chose(v, 'pain')).toMatchObject({ temps: expect.stringMatching(/^\d+ h$/), detail: expect.stringMatching(/^\d+ h de travail, puis 8 h d’attente$/), par: 'Toi', matieres: [{ ressource: 'farine', faut: 2, a: 6 }, { ressource: 'bois', faut: 2 }], qui: { toi: true, sait: false } });
    expect(chose(v, 'pain').empeche).toBeUndefined();
  });
  it('un métier obligatoire qui manque : les matières restent lisibles, et l’on dit qui il faut', () => {
    const v = lire(seul.e, 'four_fondeur');
    expect(v).toMatchObject({ dit: 'Personne', qui: null, sans: { titre: 'Pas de fondeur chez toi' }, probleme: null });
    expect(chose(v, 'fer')).toMatchObject({ qui: null, mains: [], par: 'un fondeur', matieres: [{ ressource: 'minerai_fer', faut: 12, a: 30 }, { ressource: 'charbon_bois', faut: 3, a: 20 }] });
    expect(v.sections.map((s) => s.titre)).toEqual(['À fondre', 'Alliages']);
  });
  it('avec l’artisan : son nom, son métier, l’interrupteur ; l’enclume, elle, attend toujours un ordre', () => {
    expect(lire(quiProduisent(garni.e), 'metier_tisser')).toMatchObject({ dit: 'Aubin, tisserand', sans: null, seul: { nom: 'Aubin', actif: true } });
    // Sans qu'on le lui ait confié, il ne s'y met pas, et la fenêtre dit quoi faire.
    expect(lire(sansConfier(garni.e), 'metier_tisser')).toMatchObject({ seul: null, pasSeul: 'Ajoute-le aux travaux d’Aubin, dans Gens' });
    expect(lire(garni.e, 'enclume')).toMatchObject({ dit: 'Aubin, forgeron', seul: null, pasSeul: 'Ici, toujours sur ton ordre' });
  });
  it('les durées : en heures jusqu’à vingt, puis en jours de dix heures', () => {
    expect([1.2, 7, 12.5, 19.4, 20, 25, 60].map(A.dureeTravail)).toEqual(['1 h', '7 h', '13 h', '20 h', '2 jours', '2 jours et demi', '6 jours']);
    expect([8, 24, 48, 96].map(A.dureeAttente)).toEqual(['8 h', 'un jour', '2 jours', '4 jours']);
    // Tout compris : fer, fer au bas fourneau, clous, cuir, tapisserie.
    expect([[3, 12], [5.5, 24], [10, 0], [5, 96], [60, 0]].map(([t, a]) => A.dureeTotale(t!, a!))).toEqual(['15 h', 'un jour et demi', '10 h', '4 jours et demi', '6 jours']);
  });
  it('au-dessus du niveau, la ligne n’existe pas ; un ouvrage déjà lancé reste montré', () => {
    const e = ok(S.lancerFournee(garni.e, { objetId: id('metier_tisser'), recette: 'tissu_laine' })).etat;
    const haut = { ...S.RECETTES_FOUR.tissu_laine } as { ouvre?: string };
    const table = S.RECETTES_FOUR as unknown as Record<string, unknown>;
    const avant = table['tissu_laine'];
    // Une recette fermée par son niveau, comme les bijoux.
    table['tissu_laine'] = { ...haut, ouvre: S.ouvertesAuNiveau(25).find((x) => !x.conseil)!.id };
    try {
      const bas = { ...e, simulation: { ...e.simulation!, richesse: { ...e.simulation!.richesse!, niveau: 2 } } } as EtatJeu;
      const v = A.lireAtelier(bas, id('metier_tisser'))!;
      const la = v.sections.flatMap((s) => s.choses.map((c) => c.recette));
      expect(la).toEqual(expect.arrayContaining(['tissu_fil', 'tissu_lin']));
      expect(la).not.toContain('tissu_laine');
      expect(v.ouvrage?.nom).toBe('Tissu de laine');
    } finally { table['tissu_laine'] = avant; }
  });
});

describe('commander', () => {
  it('trois d’un coup, puis autre chose à la suite ; neuf de chaque au plus ; oublier et renoncer', () => {
    const o = id('metier_tisser');
    const v0 = A.lireAtelier(garni.e, o)!;
    const e = ok(A.commander(garni.e, o, 'tissu_laine', 3)).etat;
    const v = A.lireAtelier(e, o)!;
    expect([v.ouvrage?.nom, v.ouvrage?.fois, v.suite, A.encorePossible(v, 'tissu_laine')]).toEqual(['Tissu de laine', 3, [], 6]);
    expect(A.lireAtelier(ok(A.commander(e, o, 'tissu_laine', 2)).etat, o)!).toMatchObject({ ouvrage: { fois: 5 }, suite: [] });
    expect(A.direCommande(v0, v, chose(v0, 'tissu_laine'), 3)).toBe('Aubin s’y met, 3 fois.');
    // Du fil, il en manque : il attend, et laisse passer le reste.
    const f = ok(A.commander(e, o, 'tissu_fil', 1)).etat;
    const w = A.lireAtelier(f, o)!;
    expect(w.suite.at(-1)).toMatchObject({ nom: 'Tissu de fil', etat: 'Attend : fil de laine', attend: true });
    expect(A.direCommande(v, w, chose(v, 'tissu_fil'), 1)).toBe('C’est noté : il attendra ce qui manque.');
    expect(A.commander(f, o, 'tissu_laine', 7)).toEqual({ ok: false, raison: 'Neuf de chaque, au plus.' });
    expect(A.lireAtelier(ok(A.derniere(f, w.ouvrage!)).etat, o)!.ouvrage!.fois).toBe(1);
    const g = ok(A.oublier(f, w.suite[0]!)).etat;
    expect(A.lireAtelier(g, o)!.suite).toEqual([]);
    expect(A.lireAtelier(ok(A.renoncer(g, v.ouvrage!.id)).etat, o)!).toMatchObject({ ouvrage: null, suite: [] });
  });
  it('sans artisan, on commande d’avance ; avec lui et toi, on choisit qui', () => {
    const o = id('four_fondeur');
    const v = lire(seul.e, 'four_fondeur');
    const w = A.lireAtelier(ok(A.commander(seul.e, o, 'fer', 1)).etat, o)!;
    expect(w).toMatchObject({ ouvrage: null, suite: [{ nom: 'Fer', etat: 'En attente d’un fondeur', attend: true }] });
    expect(A.direCommande(v, w, chose(v, 'fer'), 1)).toBe('C’est noté : un fondeur s’y mettra en arrivant.');
    const c = chose(lire(garni.e, 'four_banal'), 'pain');
    expect(c.mains.map((q) => [q.nom, q.quantite])).toEqual([['Aubin', 20], ['Toi', 16]]);
    const pain = ok(A.commander(garni.e, id('four_banal'), 'pain', 2, S.ID_JOUEUR)).etat;
    expect(S.lireFours(pain)!.fours.find((f) => f.objetId === id('four_banal'))!.fournee).toMatchObject({ pour: S.ID_JOUEUR, fois: 2 });
  });
  it('la valeur des matières dit s’il faut demander « Oui »', () => {
    expect(chose(lire(garni.e, 'metier_tisser'), 'tissu_laine').valeur).toBeGreaterThan(0);
    expect(chose(lire(garni.e, 'four_fondeur'), 'bronze').valeur).toBeGreaterThanOrEqual(100);
  });
});

describe('toujours en garder', () => {
  const garde = (e: EtatJeu, type = 'metier_tisser', recette = 'tissu_laine'): A.VueGarde => { const v = lire(e, type); return A.lireGarde(e, v, chose(v, recette))!; };
  it('règle le rangement le plus proche, le même réglage que Réserves', () => {
    const g = garde(garni.e);
    expect(g).toMatchObject({ garder: 0, lieux: 0, pas: 4 });
    const e = ok(A.reglerGarde(garni.e, g, g.ici!.garder + g.pas)).etat;
    expect(garde(e)).toMatchObject({ garder: 4, lieux: 1, ici: { cle: g.ici!.cle, garder: 4 } });
    expect(S.lireEntrepot(e, g.ici!.cle)!.lignes).toEqual([expect.objectContaining({ ressource: 'tissu', garder: 4 })]);
    expect(garde(ok(A.reglerGarde(e, garde(e), 0)).etat)).toMatchObject({ garder: 0, lieux: 0 });
  });
  it('réglé dans deux rangements : la somme se lit, le plus proche change', () => {
    const lieux = S.lireEntrepots(garni.e).filter((l) => S.lireEntrepot(garni.e, l.cle)!.autres.some((x) => x.ressource === 'tissu'));
    expect(lieux.length).toBeGreaterThanOrEqual(2);
    const e = lieux.slice(0, 2).reduce((x, l) => ok(S.reglerEntrepot(x, l.cle, 'tissu', 10)).etat, garni.e);
    const g = garde(e);
    expect(g).toMatchObject({ garder: 20, lieux: 2, ici: { garder: 10 } });
    const f = ok(A.reglerGarde(e, g, 15)).etat;
    expect(garde(f).garder).toBe(25);
  });
  it('dit pourquoi rien ne se fera : l’atelier attend tes ordres, ou toi seul peux le faire', () => {
    const e = ok(S.reglerAtelier(quiProduisent(garni.e), id('metier_tisser'), false)).etat;
    expect(garde(e).empeche).toMatch(/tant qu’Aubin attend tes ordres/);
    expect(garde(seul.e).empeche).toMatch(/Fabriquer ce qui manque/);
    expect(garde(sansConfier(garni.e)).empeche).toBe('Ce travail n’est pas dans la liste d’Aubin : ajoute-le dans Gens');
    const aubin = garni.e.simulation!.personnes.find((q) => q.vocation === 'tisserand')!.id;
    const [confie, seulement] = [{ ...garni.e, simulation: { ...garni.e.simulation!, personnes: garni.e.simulation!.personnes.map((q) => (q.id === aubin ? { ...q, consignes: [{ travaux: ['ouvrager' as const] }] } : q)) } }, ok(S.reglerFabrication(garni.e, aubin, true)).etat];
    for (const e of [confie, seulement]) expect(garde(e).empeche).toBeUndefined();
  });
  it('n’est pas proposé pour une tapisserie', () => {
    const v = lire(garni.e, 'metier_tapisserie');
    expect(A.lireGarde(garni.e, v, chose(v, 'tapisserie'))).toBeNull();
  });
});

describe('à l’écran', () => {
  function devant(e: EtatJeu, type: string) {
    const t = telephone(e);
    t.s.changerOutil('agir');
    t.s.toits.add(seul.maison);
    const p = seul.ou[type]!;
    t.s.camera.recadrer({ x0: p.x - 4, y0: p.y - 4, x1: p.x + 4, y1: p.y + 4 }, { anime: false });
    t.s.partie.vivre({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((q) => ({ ...q, x: p.x + 6, y: p.y + 7, chemin: [] })) } });
    return { ...t, p };
  }
  it('toucher ou tenir le doigt ouvre la même fenêtre, sans petit menu ; le foyer garde le sien', () => {
    for (const type of ['four_banal', 'enclume', 'metier_tisser']) {
      const t = devant(seul.e, type);
      t.toucher(t.p.x, t.p.y);
      expect([type, t.s.tiroir, t.s.recolte.atelier]).toEqual([type, 'recolte', id(type)]);
      const u = devant(seul.e, type);
      expect(u.s.derouler(u.px(u.p.x, u.p.y))).toBe(true);
      expect([type, u.s.tiroir, u.s.recolte.atelier, u.s.roulette.ouverte]).toEqual([type, 'recolte', id(type), false]);
    }
    const f = devant(seul.e, 'foyer');
    f.s.derouler(f.px(f.p.x, f.p.y));
    expect([f.s.tiroir, f.s.roulette.ouverte]).toEqual([null, true]);
  });
  it('se dessine, déplie une chose, compte, demande « Oui » dès cent pièces, et commande', async () => {
    for (const [k, x] of Object.entries(faussePage())) vi.stubGlobal(k, x);
    const { tiroirAtelier } = await import('../../src/jeu/interface/tiroirs/atelier');
    const e = paysDAteliers({ metiers: ['fondeur', 'tisserand'] }).e;
    const t = devant(e, 'four_fondeur');
    t.s.recolte.ouvrir({ exterieurId: id('four_fondeur') }, t.p);
    const c = tiroirAtelier(t.s, { poser() {}, oublier() {} } as unknown as Peintre, { ranger() {}, babillard() {} });
    c.rafraichir();
    const corps = c.corps as unknown as FauxElement;
    const bouton = (cle: string): FauxElement => corps.tous().find((x) => x.balise === 'button' && x.dataset['cle'] === cle)!;
    expect(corps.textContent).toMatch(/Four de fondeur.*Aubin, fondeur.*Rien en cours.*À fondre.*Fer.*Alliages.*Bronze/s);
    // Bronze : il manque du cuivre, que ce four sait faire ; les deux valent plus de cent pièces.
    const four = () => S.lireFours(t.s.partie.etat)!.fours.find((f) => f.objetId === id('four_fondeur'))!;
    expect(corps.textContent).toMatch(/Il faut 5\u00a0barres de cuivre\u00a0: les faire d’abord/);
    bouton('deux/bronze').click();
    expect(corps.textContent).toMatch(/Commander les deux.\?.*pièces de matières/s);
    expect([four().fournee, four().file]).toEqual([undefined, []]);
    bouton('oui/deux/bronze').click();
    expect(four()).toMatchObject({ fournee: { recette: 'cuivre', fois: 2, afin: 'Bronze' }, file: [{ recette: 'bronze', phrase: 'Après le cuivre' }] });
    expect(corps.textContent).toMatch(/Cuivre, 2.fois.*pour.: bronze.*Bronze.*Après le cuivre/s);
    // Oublier l'un et l'autre, puis du fer, deux fois d'un coup.
    const attend = four().file[0]!;
    bouton(`suite/${attend.id}`).click();
    bouton(`suite/${attend.id}/oublier`).click();
    bouton('ouvrage/cours').click();
    bouton('cours/annuler').click();
    // Du plomb : il n'y en a pas le minerai. Commandé, il attend.
    bouton('commander/plomb').click();
    expect(t.s.message?.texte).toBe('C’est noté : il attendra ce qui manque.');
    bouton(`suite/${four().file[0]!.id}`).click();
    bouton(`suite/${four().file[0]!.id}/oublier`).click();
    bouton('chose/fer').click();
    bouton('combien/+').click();
    expect(corps.textContent).toMatch(/Commander 2/);
    bouton('commander-n/fer').click();
    const v = A.lireAtelier(t.s.partie.etat, id('four_fondeur'))!;
    expect([v.ouvrage?.recette, v.ouvrage?.fois]).toEqual(['fer', 2]);
    vi.unstubAllGlobals();
  });
});
