import { expect, it, vi } from 'vitest';
import { DUREE_JOUR_S, type EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { POSES } from '../../src/rendu/personnages/poses';
import * as S from '../../src/simulation';
import { objetPorte } from '../../src/simulation/dessin';
import { COLLETS } from '../../src/simulation/donnees/peche';
import { ECHELLE, MONTEE } from '../../src/simulation/donnees/postes';
import { periodesSeches } from '../../src/simulation/eau';
import { trouverBerge } from '../../src/simulation/peche';
import { brancher, depart, nouvelle, ok, pret } from './joueur';
import { tracerPiece } from '../modele/outils';

brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 120_000 });
type Vu = { pose: string; objet: unknown; qualite: unknown; g: S.Gens };
/** Ce que le joueur montre, minute après minute. */
const montrer = (e: EtatJeu, heures: number, finir: (e: EtatJeu) => boolean = () => false): { e: EtatJeu; vus: Vu[] } => {
  const vus: Vu[] = [];
  for (let i = 0; i < heures * 60 && !finir(e); i++) {
    e = S.avancer(e, 1 / 60);
    const g = S.gens(e).find((x) => x.id === S.ID_JOUEUR)!;
    vus.push({ pose: g.dessin.pose!, objet: g.dessin.objetPorte, qualite: g.dessin.qualiteOutil, g });
  }
  return { e, vus };
};

it('à l’échelle, deux barreaux durent ce que dure un cycle du dessin', () => {
  const cycles = ECHELLE.haut / 0.6;
  const secondes = (MONTEE * DUREE_JOUR_S) / 1440;
  expect(secondes / cycles).toBeCloseTo(POSES.grimper_echelle.duree, 1);
});

it('la bête prise au collet se voit dans les bras, pas la viande seule', () => {
  expect(objetPorte(COLLETS.donne)).toBe('lapin');
  expect(objetPorte({ poisson: 1 })).toBe('poissons');
  expect(objetPorte({ viande: 2 })).not.toBe('lapin');
});

it('il noue sa ligne près de l’osier, puis pêche à la ligne au bord de l’eau', () => {
  let e = ok(S.activerPeche(depart(2))).etat;
  const s = e.simulation!;
  e = { ...e, simulation: { ...s, stocks: s.stocks.map((x) => (x.baluchon ? { ...x, contenu: { ...x.contenu, osier: 6 } } : x)) } };
  e = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'pecher', point: trouverBerge(e)!.pied })).etat;
  const { vus } = montrer(e, 8);
  const poses = vus.filter((v) => v.g.travail === 'pecher' && v.g.pose === 'travaille').map((v) => v.pose);
  expect(poses).toContain('cueillir');
  expect(poses).toContain('pecher_ligne');
  expect(poses.lastIndexOf('cueillir')).toBeLessThan(poses.indexOf('pecher_ligne'));
});

it('réparer un toit : il pose des bottes ; et l’outil en main a sa matière', () => {
  let e = nouvelle(1);
  const d = M.carteDe(e)!.depart;
  const o = { x: d.x + 24, y: d.y + 10 };
  e = ok(tracerPiece(e, o, { x: o.x + 4, y: o.y + 3 }, { mur: 'bois', toit: 'chaume', sol: 'terre_battue' })).etat;
  e = pret(ok(M.poserOuvertureAuPoint(e, 'porte', { x: o.x + 2, y: o.y + 3 }, 1, undefined, 'porte_planches')).etat);
  e = ok(S.activerUsure(e)).etat;
  const u = e.simulation!.usure!;
  e = { ...e, simulation: { ...e.simulation!, usure: { ...u, toits: u.toits.map((t) => ({ ...t, etat: 0.4, trous: 2 })) } } };
  const ordre = (x: EtatJeu) => ok(S.ordonner(x, S.ID_JOUEUR, S.aReparer(x)[0]!.demande)).etat;
  const eteint = montrer(ordre(e), 4).vus;
  expect(eteint.some((v) => v.pose === 'couvrir_toit')).toBe(true);
  expect(eteint.every((v) => v.qualite === undefined)).toBe(true);
  const { vus } = montrer(ordre(ok(S.activerOutils(e)).etat), 4);
  const poses = vus.filter((v) => v.pose === 'couvrir_toit');
  expect(poses.length).toBeGreaterThan(20);
  expect(poses.every((v) => v.qualite === 'bois' && v.g.outil?.outil === 'marteau')).toBe(true);
});

it('arroser : le seau va vide à l’eau et revient plein', () => {
  // Un pays et un jour de la deuxième année où il fait sec.
  const graine = Array.from({ length: 40 }, (_, g) => g + 1).find((g) => periodesSeches(g, 1).some((x) => x.debut % 48 >= 12 && x.debut % 48 < 26))!;
  const jour = periodesSeches(graine, 1).find((x) => x.debut % 48 >= 12 && x.debut % 48 < 26)!.debut;
  let e = ok(S.activerCultures(nouvelle(graine))).etat;
  const d = M.carteDe(e)!.depart;
  e = pret(ok(M.poserExterieur(e, { type: 'puits', point: { x: d.x + 20, y: d.y + 22 } })).etat);
  e = { ...e, horloge: { ...e.horloge, jour, heure: 8 }, simulation: { ...e.simulation!, pas: e.simulation!.pas + 40 * 1440 } };
  const [x, y] = [d.x + 10, d.y + 24];
  e = ok(S.creerChamp(e, [{ x, y }, { x: x + 6, y }, { x: x + 6, y: y + 6 }, { x, y: y + 6 }], 'choux')).etat;
  e = { ...e, simulation: { ...e.simulation!, parcelles: e.simulation!.parcelles.map((p) => ({ ...p, phase: 'pousse', croissance: 0.1 })), personnes: e.simulation!.personnes.map((p) => ({ ...p, x: x + 3, y: y + 3 })) } };
  e = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'arroser', parcelleId: e.simulation!.parcelles[0]!.id })).etat;
  const { vus } = montrer(e, 6, (x) => !!S.champs(x)[0]!.arrose);
  const l = vus.filter((v) => v.g.travail === 'arroser');
  const objets = l.filter((v) => v.pose === 'porter').map((v) => v.objet);
  expect(new Set(objets)).toEqual(new Set(['seau_vide', 'seau']));
  expect(objets[0]).toBe('seau_vide');
  expect(l.some((v) => v.pose === 'arroser')).toBe(true);
});
