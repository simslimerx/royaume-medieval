import { RUCHES } from '../../src/simulation/donnees/elevage';
import { describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { CACHES } from '../../src/jeu/interface/ajouts';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { commander, lireAtelier } from '../../src/jeu/interface/atelier';
import { lireFile } from '../../src/jeu/interface/file';
import { origineMinerale } from '../../src/jeu/interface/royaume/donnees';
import { utiliteDe, utiliteDehors } from '../../src/jeu/interface/utilite';
import { ouvrageDe } from '../../src/jeu/moteur/vie';
import * as M from '../../src/modele';
import { quiProduisent } from '../../src/jeu/banc/entrepots';
import * as S from '../../src/simulation';
import { brancher, ok, pret, refus } from '../simulation/joueur';
import { auJour, donner, engager, ferme, nourrir } from '../simulation/ferme';
import { verifierComptes } from '../simulation/verifier';

/** Ce que l'écran dit des ateliers de l'élevage et des ruches. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 300_000 });

function pays(): { e: EtatJeu; c: { x: number; y: number } } {
  const f = ferme();
  const c = { x: f.o.x + f.l + 7, y: f.o.y + 1 };
  let e = ok(M.poserMeuble(f.e, { type: 'rouet', point: { x: c.x + 1.4, y: c.y + 3.2 }, angle: 0 })).etat;
  e = ok(M.poserMeuble(e, { type: 'egouttoir', point: { x: c.x + 4, y: c.y + 4.5 }, angle: Math.PI })).etat;
  for (const [type, y] of [['ruche_paille', 14], ['marguerites', 17]] as const) e = ok(M.poserExterieur(e, { type, point: { x: f.o.x + f.l + 5, y: f.o.y + y } })).etat;
  return { e: S.avancer(nourrir(f, pret(e)), 1), c };
}
const id = (e: EtatJeu, type: string): string => [...e.exterieurs, ...e.meubles].find((x) => x.type === type)!.id;

describe('la fiche d’un atelier', () => {
  it('dit ce qu’il faut, ce qui en sort, et avec qui l’on en tirerait plus ; jamais un mot de feu ni de fournée', () => {
    const { e, c } = pays();
    const garni = donner(e, 'laine', 20, { x: c.x + 7, y: c.y + 3 });
    const fil = (x: EtatJeu) => { const v = lireAtelier(x, id(x, 'rouet'))!; return { v, c: v.sections[0]!.choses[0]! }; };
    const vide = fil(e);
    expect(vide.c.matieres).toEqual([{ ressource: 'laine', nom: 'Laine', faut: 8, a: 0 }]);
    const f = fil(garni);
    expect(f.v).toMatchObject({ seul: null, sans: { titre: 'Une fileuse ferait mieux', sous: '10 pelotes de fil au lieu de 8, et plus vite' } });
    expect(f.c).toMatchObject({ temps: '9 h', sort: { quantite: 8 }, matieres: [{ a: 20 }] });
    const g = fil(ok(commander(garni, f.v.objetId, 'fil', 1) as { ok: true; etat: EtatJeu }).etat);
    expect(g.v.ouvrage).toMatchObject({ nom: 'Fil de laine', etat: 'On apporte les matières', mener: true, presse: false, annulable: true });
    for (const x of [vide, f, g]) expect(JSON.stringify(x)).not.toMatch(/fournée|au feu|cuit\b|allum/i);
  });
  it('avec une fileuse à soi : elle s’y met seule, et l’on peut dire d’attendre', () => {
    const { e: e0, c } = pays();
    const e = quiProduisent(engager(e0, 'fileuse', { x: c.x + 2.5, y: c.y + 7 }));
    const seul = (x: EtatJeu) => lireAtelier(x, id(e, 'rouet'))!.seul;
    expect(seul(e)).toEqual({ nom: 'Aubin', actif: true });
    expect(seul(ok(S.reglerAtelier(e, id(e, 'rouet'), false)).etat)).toEqual({ nom: 'Aubin', actif: false });
  });
  it('l’égouttoir : on lit ce qu’il reste, et ce que l’on voit dedans suit', () => {
    const { e: e0, c } = pays();
    let e = donner(e0, 'lait', 9, { x: c.x + 7, y: c.y + 3 });
    e = ok(S.lancerFournee(e, { objetId: id(e, 'egouttoir'), recette: 'fromage' })).etat;
    const v = (x: EtatJeu): S.VueFour => S.lireFours(x)!.fours.find((f) => f.type === 'egouttoir')!;
    for (let h = 0; h < 72 && v(e).etat !== 'cuire'; h++) e = S.avancer(e, 1);
    expect(ouvrageDe(v(e))).toMatchObject({ atelier: 'cuire', contenu: 'fromage' });
    expect(lireAtelier(e, id(e, 'egouttoir'))!.ouvrage).toMatchObject({ nom: 'Fromage', etat: expect.stringMatching('Se fait tout seul'), annulable: false });
    expect(refus(S.annulerFournee(e, v(e).fournee!.id))).toBe('C’est commencé : il faut attendre la fin.');
  });
  it('enlevé pendant qu’on le garnit : ce qu’il contenait revient', () => {
    const { e: e0, c } = pays();
    let e = donner(e0, 'lait', 4, { x: c.x + 7, y: c.y + 3 });
    e = ok(S.lancerFournee(e, { objetId: id(e, 'egouttoir'), recette: 'fromage' })).etat;
    for (let h = 0; h < 24 && !((e.simulation!.fours!.fournees[0]!.apporte.lait ?? 0) >= 3.5); h++) e = S.avancer(e, 1);
    e = S.avancer({ ...e, meubles: e.meubles.filter((x) => x.type !== 'egouttoir') }, 12);
    expect(e.simulation!.fours!.fournees).toEqual([]);
    expect(S.quantiteDe(e, 'lait') + (e.simulation!.bilan.mange.lait ?? 0) + (e.simulation!.bilan.perdu.lait ?? 0)).toBeCloseTo(4, 5);
    verifierComptes(e);
  });
});

describe('la ruche', () => {
  it('dit ce qu’elle attend, puis se récolte d’un toucher', () => {
    const { e } = pays();
    const f = (x: EtatJeu) => ficheDe(x, { exterieurId: id(x, 'ruche_paille') })!;
    expect(f(e).infos![0]!.texte).toMatch(/abeilles s’y installent/);
    const plein = auJour(e, 24);
    expect(f(plein).lignes[0]).toMatchObject({ nom: 'Récolter la ruche', sorte: 'proposee' });
    expect(JSON.stringify(f(plein).infos)).toMatch(/Un apiculteur en tire 1 pain de cire et 2 pots de miel/);
    const va = ok(f(plein).lignes[0]!.ordre!(plein) as { ok: true; etat: EtatJeu }).etat;
    expect(f(va).lignes[0]!.bouton).toBe('Arrêter');
    expect(JSON.stringify(lireFile(va))).toMatch(/Récolter une ruche/);
  });
});

describe('le temps annoncé est celui de qui ira', () => {
  /** Heures passées à l'ouvrage, sans la marche ni les pauses : ce que la simulation compte vraiment. */
  const mesurer = (depart: EtatJeu, cle: RegExp, qui = S.ID_JOUEUR): { heures: number; e: EtatJeu } => {
    let [e, minutes] = [depart, 0];
    let vue = false;
    for (let k = 0; k < 3 * 1440; k++) {
      const p = e.simulation!.personnes.find((x) => x.id === qui)!;
      const la = cle.test(p.activite.cle ?? '') && p.activite.etape === 'faire';
      if (la) minutes++;
      vue ||= la;
      if (vue && !e.simulation!.personnes.some((x) => cle.test(x.activite.cle ?? '') || x.ordres.some((o) => cle.test(o.cle ?? '')))) break;
      e = S.avancer(e, 1 / 60);
    }
    return { heures: minutes / 60, e };
  };
  const lues = (t: string): number => { const [, h = '0', m = '0'] = /(\d+) h(?: (\d+))?/.exec(t) ?? []; return +h + +m / 60 || +(/(\d+) minutes?/.exec(t)?.[1] ?? 0) / 60; };
  it('la ruche : le temps, et ce qu’il en rapporte, même avec un apiculteur à son service', () => {
    const { e, c } = pays();
    const plein = auJour(engager(e, 'apiculteur', { x: c.x + 30, y: c.y + 7 }), 24);
    const ruche = { exterieurId: id(plein, 'ruche_paille') };
    const l = ficheDe(plein, ruche)!.lignes[0]!;
    const { sans } = RUCHES['ruche_paille']!;
    expect(l.sous).toMatch(new RegExp(`^${sans.cire} pains? de cire, ${sans.miel} pots? de miel, `));
    const avant = plein.simulation!.bilan.recolte;
    const va = ok(l.ordre!(plein) as { ok: true; etat: EtatJeu }).etat;
    const { heures, e: fin } = mesurer(va, /ruche/);
    expect((fin.simulation!.bilan.recolte.miel ?? 0) - (avant.miel ?? 0)).toBe(sans.miel);
    expect(Math.abs(lues(l.sous!) / heures - 1), `${l.sous} ; mesuré ${heures}`).toBeLessThan(0.15);
  });
  it('le fil : ton personnage, puis une fileuse', () => {
    const { e, c } = pays();
    const garni = donner(e, 'laine', 20, { x: c.x + 7, y: c.y + 3 });
    const temps = (x: EtatJeu): number => lues(lireAtelier(x, id(x, 'rouet'))!.sections[0]!.choses[0]!.temps);
    const lance = ok(commander(garni, id(garni, 'rouet'), 'fil', 1) as { ok: true; etat: EtatJeu }).etat;
    const f = S.lireFours(lance)!.fours.find((x) => x.type === 'rouet')!.fournee!;
    const { heures } = mesurer(ok(S.menerFournee(lance, f.id)).etat, new RegExp(f.id));
    const dit = temps(garni);
    expect(dit, `mesuré ${heures}`).toBeGreaterThan(7);
    expect(temps(engager(garni, 'fileuse', { x: c.x + 2.5, y: c.y + 7 }))).toBeLessThan(dit);
    expect(Math.abs(dit / heures - 1), `${dit} ; mesuré ${heures}`).toBeLessThan(0.15);
  });
});

describe('Construire et les notices', () => {
  it('rien n’est caché, et chacun dit à quoi il sert', () => {
    for (const t of ['cuve_tanneur', 'rouet', 'egouttoir', 'moule_chandelles']) expect(CACHES.has(t)).toBe(false);
    for (const t of ['rouet', 'egouttoir', 'moule_chandelles']) expect(utiliteDe(t).length).toBeGreaterThan(40);
    expect(utiliteDehors('ruche_paille')).toMatch(/fleurs à moins de 30 m/);
    expect([origineMinerale('fil'), origineMinerale('cuir')]).toEqual(['Rouet', 'Cuve de tanneur, ou acheté au marchand ambulant']);
  });
});
