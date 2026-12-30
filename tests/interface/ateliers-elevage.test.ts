import { RUCHES } from '../../src/simulation/donnees/elevage';
import { describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { CACHES } from '../../src/jeu/interface/ajouts';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { ficheMinerale } from '../../src/jeu/interface/fours';
import { lireFile } from '../../src/jeu/interface/file';
import { origineMinerale } from '../../src/jeu/interface/royaume/donnees';
import { utiliteDe, utiliteDehors } from '../../src/jeu/interface/utilite';
import { ouvrageDe } from '../../src/jeu/moteur/vie';
import * as M from '../../src/modele';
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
    const vide = ficheMinerale(e, id(e, 'rouet'))!;
    expect(vide.lignes[0]!.detail).toMatch(/Il manque 8 toisons de laine/);
    const f = ficheMinerale(garni, id(garni, 'rouet'))!;
    expect(f.lignes.map((l) => l.id)).toEqual(['cuire-fil', 'seul', 'ici']);
    expect(f.lignes[0]!.detail).toBe('8 toisons de laine : 8 pelotes de fil, en 9 h de travail. 10 avec une fileuse.');
    expect(f.lignes[1]).toMatchObject({ sorte: 'etat', nom: 'Avec une fileuse', court: 'donne 10 pelotes de fil' });
    const lance = ok(f.lignes[0]!.ordre!(garni) as { ok: true; etat: EtatJeu }).etat;
    const g = ficheMinerale(lance, id(lance, 'rouet'))!;
    expect(g.lignes.map((l) => l.id)).toEqual(['mener', 'priorite', 'encore', 'annuler', 'seul', 'ici']);
    for (const x of [vide, f, g]) expect(JSON.stringify(x)).not.toMatch(/fournée|au feu|cuit\b|allum/i);
  });
  it('avec une fileuse à soi : elle s’y met seule, et l’on peut dire d’attendre', () => {
    const { e: e0, c } = pays();
    const e = engager(e0, 'fileuse', { x: c.x + 2.5, y: c.y + 7 });
    const l = ficheMinerale(e, id(e, 'rouet'))!.lignes.find((x) => x.id === 'seul')!;
    expect([l.nom, l.sorte]).toEqual(['Attendre mes ordres', 'proposee']);
    const non = ok(l.ordre!(e) as { ok: true; etat: EtatJeu }).etat;
    expect(ficheMinerale(non, id(e, 'rouet'))!.lignes.find((x) => x.id === 'seul')!.nom).toBe('Laisser faire sans ordre');
  });
  it('l’égouttoir : on lit ce qu’il reste, et ce que l’on voit dedans suit', () => {
    const { e: e0, c } = pays();
    let e = donner(e0, 'lait', 9, { x: c.x + 7, y: c.y + 3 });
    e = ok(S.lancerFournee(e, { objetId: id(e, 'egouttoir'), recette: 'fromage' })).etat;
    const v = (x: EtatJeu): S.VueFour => S.lireFours(x)!.fours.find((f) => f.type === 'egouttoir')!;
    for (let h = 0; h < 72 && v(e).etat !== 'cuire'; h++) e = S.avancer(e, 1);
    expect(ouvrageDe(v(e))).toMatchObject({ atelier: 'cuire', contenu: 'fromage' });
    const f = ficheMinerale(e, id(e, 'egouttoir'))!;
    expect(f.avance!.texte).toMatch(/^Fromage : il s’égoutte, encore/);
    expect(f.lignes.find((l) => l.id === 'attente')).toMatchObject({ sorte: 'etat', nom: 'Il s’égoutte' });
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
    const l = ficheMinerale(garni, id(garni, 'rouet'))!.lignes[0]!;
    const lance = ok(l.ordre!(garni) as { ok: true; etat: EtatJeu }).etat;
    const f = S.lireFours(lance)!.fours.find((x) => x.type === 'rouet')!.fournee!;
    const { heures } = mesurer(ok(S.menerFournee(lance, f.id)).etat, new RegExp(f.id));
    const dit = lues(/en (\d+ h)/.exec(l.detail)![1]!);
    expect(dit, `${l.detail} ; mesuré ${heures}`).toBeGreaterThan(7);
    const avec = engager(garni, 'fileuse', { x: c.x + 2.5, y: c.y + 7 });
    expect(lues(/en (\d+ h)/.exec(ficheMinerale(avec, id(avec, 'rouet'))!.lignes[0]!.detail)![1]!)).toBeLessThan(dit);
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
