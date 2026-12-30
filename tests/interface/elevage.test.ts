import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { basseCour, ficheBasseCour, ficheEnclos, fichePre } from '../../src/jeu/interface/elevage';
import type { Fiche } from '../../src/jeu/interface/fiches';
import { peupler } from '../../src/jeu/interface/morceaux';
import { BasseCour } from '../../src/jeu/moteur/basse-cour';
import * as M from '../../src/modele';
import { carreauxDuPre } from '../../src/rendu/elevage/pre';
import * as S from '../../src/simulation';
import { brancher, ok, pret, rect } from '../simulation/joueur';
import { telephone } from './outils';

/** L'élevage à l'écran : ses petits menus, sa page, et les volailles que l'on voit marcher. */
vi.setConfig({ testTimeout: 120_000 });
type P = { x: number; y: number };
let vide: EtatJeu;
let o: P;
beforeAll(() => {
  brancher();
  let e = peupler(M.nouvellePartieCarte({ taille: 'petite', graine: 1 }));
  const d = M.carteDe(e)!.depart;
  o = { x: Math.floor(d.x) + 8, y: Math.floor(d.y) + 6 };
  e = ok(M.creerTraceObjet(e, { type: 'cloture_piquets', points: [o, { x: o.x + 10, y: o.y }, { x: o.x + 10, y: o.y + 8 }, { x: o.x, y: o.y + 8 }, o] })).etat;
  e = ok(M.poserPortail(e, { traceId: e.traces.at(-1)!.id, ou: { x: o.x + 5, y: o.y + 8 } })).etat;
  e = pret(ok(M.poserExterieur(e, { type: 'poulailler', point: { x: o.x + 3, y: o.y + 2 }, angle: 0 })).etat);
  vide = ok(S.creerEnclos(e, { x: o.x + 5, y: o.y + 5 })).etat;
});
const avec = (e: EtatJeu, troupes: S.Troupe[]): EtatJeu => ({ ...e, simulation: { ...e.simulation!, elevage: { ...e.simulation!.elevage!, enclos: e.simulation!.elevage!.enclos.map((x) => ({ ...x, troupes })) } } });
const poules = (n: number, p: Partial<S.Troupe> = {}): S.Troupe => ({ espece: 'poule', adultes: n, faim: 0, etat: 1, ...p });
const id = (e: EtatJeu): string => e.simulation!.elevage!.enclos[0]!.id;
const lignes = (f: Fiche | null): string[] => f!.lignes.map((l) => l.id);
const aHeure = (e: EtatJeu, heure: number): EtatJeu => ({ ...e, horloge: { ...e.horloge, heure } });

describe('les petits menus', () => {
  it('un tas posé dans l’enclos se touche : lui d’abord, l’enclos ensuite', () => {
    const p = { x: o.x + 7, y: o.y + 5.5 };
    const t = telephone({ ...vide, simulation: { ...vide.simulation!, stocks: [...vide.simulation!.stocks, { id: 'sol-essai', genre: 'sol', ...p, contenu: { legumes: 4 } }] } });
    Object.assign(t.s.camera.vue, { cx: p.x, cy: p.y, echelle: 30 });
    expect(t.s.recolte.sous(p, 6)).toEqual({ tasId: 'sol-essai', dessous: { enclosId: id(vide) } });
    expect(t.s.recolte.sous({ x: p.x - 1.5, y: p.y }, 6)).toEqual({ enclosId: id(vide) });
  });
  it('un enclos vide dit ce qu’il peut loger, et se retire ; peuplé, il ne se retire plus', () => {
    const f = ficheEnclos(vide, id(vide))!;
    expect(JSON.stringify(f)).toMatch(/20 poules/);
    expect(lignes(f)).toContain('enclos-retirer');
    const e = avec(vide, [poules(4)]);
    expect(lignes(ficheEnclos(e, id(e)))).toEqual(expect.arrayContaining(['tous-les-jours', 'garder-poule']));
    expect(lignes(ficheEnclos(e, id(e)))).not.toContain('enclos-retirer');
  });
  it('« S’en occuper chaque jour » se met et s’enlève de la même ligne', () => {
    let e = avec(vide, [poules(4)]);
    const toucher = (): void => { e = ok(ficheEnclos(e, id(e))!.lignes.find((l) => l.id === 'tous-les-jours')!.ordre!(e)).etat; };
    toucher();
    expect(e.simulation!.elevage!.enclos[0]!.tousLesJours).toBe(true);
    toucher();
    expect(e.simulation!.elevage!.enclos[0]!.tousLesJours).toBeFalsy();
  });
  it('Royaume, Biens : une ligne par sorte de bête, et le pré', () => {
    let e = avec(vide, [poules(4), { espece: 'oie', adultes: 2, faim: 0, etat: 1 }]);
    e = ok(S.creerPre(e, rect(o.x + 12, o.y, 6, 5))).etat;
    expect(basseCour(e).map((l) => l.nom)).toEqual(['4 poules', '2 oies', 'Pré à foin, 30 m²']);
    expect(fichePre(e, e.simulation!.elevage!.pres[0]!.id)!.titre).toBe('Pré à foin');
    // Le foin perdu ne se rattrape pas : la question se pose avant.
    expect(fichePre(e, e.simulation!.elevage!.pres[0]!.id)!.lignes.find((l) => l.id === 'pre-enlever')!.question).toMatchObject({ titre: 'Ne plus garder ce pré en foin ?', texte: expect.stringMatching(/ne s’annule pas/) });
    const p = e.exterieurs.find((x) => x.type === 'poulailler')!;
    expect(ficheBasseCour(e, p, {})).not.toBeNull();
  });
});

describe('les volailles que l’on voit', () => {
  const RIEN: ReadonlySet<string> = new Set();
  const jouer = (e: EtatJeu, c: BasseCour, de: number, s: number, ouverts = RIEN) => { let l = c.betes(e, de, ouverts, () => true); for (let t = de + 0.1; t < de + s; t += 0.1) l = c.betes(e, t, ouverts, () => true); return l; };
  it('autant qu’il y en a, un seul coq, jamais hors de la clôture ni dans le poulailler', () => {
    const e = aHeure(avec(vide, [poules(9, { petits: [{ nombre: 3, depuis: 0 }] })]), 11);
    const c = new BasseCour();
    const r = S.regionEnclos(e, e.simulation!.elevage!.enclos[0]!)!;
    for (let t = 0; t < 90; t += 0.1) {
      const l = c.betes(e, t, RIEN, () => true);
      expect(l).toHaveLength(12);
      for (const b of l) expect(b.ou.x > r.boite.x0 && b.ou.x < r.boite.x1 && b.ou.y > r.boite.y0 && b.ou.y < r.boite.y1, `${b.cle} à ${t}`).toBe(true);
    }
    expect(new Set(c.betes(e, 90, RIEN, () => true).map((b) => b.longueur)).size).toBe(3);
  });
  it('le soir elles rentrent, sauf celles qui n’ont pas de place ; toit ouvert, on les voit perchées ; le matin elles ressortent', () => {
    const e = avec(vide, [poules(10)]);
    const c = new BasseCour();
    jouer(aHeure(e, 11), c, 0, 5);
    const soir = aHeure(e, 21.5);
    expect(jouer(soir, c, 5, 90)).toHaveLength(2);
    const abri = e.exterieurs.find((x) => x.type === 'poulailler')!.id;
    const vues = c.betes(soir, 95, new Set([abri]), () => true);
    expect(vues).toHaveLength(10);
    expect(vues.filter((b) => b.couche === 'air')).toHaveLength(8);
    expect(jouer(aHeure(e, 11), c, 95, 3)).toHaveLength(10);
  });
  it('un enclos que l’on ne voit pas ne coûte rien, et regarder ne change pas la partie', () => {
    const e = avec(vide, [poules(9)]);
    const avant = JSON.stringify(e.simulation!.elevage);
    const c = new BasseCour();
    expect(c.betes(e, 0, RIEN, () => false)).toEqual([]);
    jouer(e, c, 0, 5);
    expect(JSON.stringify(e.simulation!.elevage)).toBe(avant);
  });
});

it('un carreau de pré ne se repeint que si l’on y a travaillé, et deux voisins ne se recouvrent pas', () => {
  const cases = rect(0, 0, 16, 8);
  const [a, b] = [carreauxDuPre(cases, 'pousse', 1, 0), carreauxDuPre(cases, 'pousse', 1, 4 / 128)];
  expect(a).toHaveLength(2);
  expect(a.filter((x, i) => x.cle !== b[i]!.cle)).toHaveLength(1);
  expect(a[0]!.sujet.place.x1).toBe(a[1]!.sujet.place.x0);
});
