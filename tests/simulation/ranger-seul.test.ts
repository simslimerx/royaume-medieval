import { describe, expect, it } from 'vitest';
import type { IdRessource } from '../../src/donnees/ressources';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type P, avecSim, donner } from '../../src/jeu/banc/ferme';
import { domaine, epandre, garnir, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import { lireFile } from '../../src/jeu/interface/file';
import { reglerRangementAuto } from '../../src/jeu/interface/lectures';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { nouvellePersonne } from '../../src/simulation/gens';
import { type Annee, bonJoueur, brancher, nouvelle, ok, pret, toucherPour } from './joueur';
import { verifierComptes } from './verifier';

/** Le personnage du joueur range ce qui traîne quand il n'a rien d'autre à faire (demande du créateur), et une case l'en empêche. */
brancher();
S.lecturesSeveres(true);
const D = domaine();
const p = (x: number, y: number): P => ({ x: D.o.x + x, y: D.o.y + y });
const moi = (e: EtatJeu): S.Personne => e.simulation!.personnes.find((q) => q.statut === 'joueur')!;
const placer = (e: EtatJeu, q: Partial<S.Personne>): EtatJeu => avecSim(e, { personnes: e.simulation!.personnes.map((x) => (x.statut === 'joueur' ? { ...x, ...q } : x)) });
/** Seul, rassasié, à huit heures, au milieu de son domaine ; rien n'est réglé nulle part. */
const depart = (): EtatJeu => placer(sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, heure: 8, vitesse: 1 } })), { autonome: true, ...p(18, 16), chemin: [], activite: { genre: 'oisif', etape: 'faire' } });
const parTerre = (e: EtatJeu, r: IdRessource): number => e.simulation!.stocks.reduce((n, s) => n + (s.genre === 'sol' ? s.contenu[r] ?? 0 : 0), 0);
const range = (e: EtatJeu, objets: readonly string[], r: IdRessource): number => e.simulation!.stocks.reduce((n, s) => n + (s.objetId !== undefined && objets.includes(s.objetId) ? s.contenu[r] ?? 0 : 0), 0);
function suivre(e: EtatJeu, minutes: number, voir: (e: EtatJeu) => void | boolean = () => undefined): EtatJeu {
  for (let k = 0; k < minutes; k++) { e = S.avancer(e, 1 / 60); if (voir(e) === true) break; }
  return e;
}
const phraseDeMoi = (e: EtatJeu): string => S.gens(e).find((g) => g.id === S.ID_JOUEUR)!.phrase;

describe('le personnage du joueur, sans rien à faire', () => {
  it('range les bûches au bûcher, sans qu’aucune quantité soit réglée, et cela se lit', () => {
    let e = epandre(depart(), 'bois', 12, p(18, 12));
    expect(e.simulation!.entrepots).toBeUndefined();
    const phrases = new Set<string>();
    e = suivre(e, 600, (x) => { phrases.add(phraseDeMoi(x)); });
    expect(parTerre(e, 'bois')).toBe(0);
    expect(range(e, D.buchers, 'bois')).toBe(12);
    expect(phrases).toContain('Va ranger le bois');
    expect(phrases).toContain('Range le bois à la halle');
    verifierComptes(e);
    // Tout est rangé : il ne touche plus à rien, et rien ne passe d'un rangement à l'autre.
    const contenus = e.simulation!.stocks.map((s) => s.contenu);
    e = suivre(e, 240, (x) => { expect(moi(x).activite.genre).not.toBe('porter'); });
    expect(e.simulation!.stocks.map((s) => s.contenu)).toEqual(contenus);
  });
  it('sans bûcher libre, il ne fait rien, et l’alerte dit quoi poser', () => {
    let e = D.buchers.reduce((x, id) => garnir(x, id, 'bois', S.reserveDe(x, id)!.capacite!), depart());
    e = epandre(e, 'bois', 6, p(18, 12));
    e = suivre(e, 120, (x) => { expect(moi(x).activite.genre).not.toBe('porter'); });
    expect(parTerre(e, 'bois')).toBe(6);
    expect(S.alertes(e).some((a) => /^Plus de place pour le bois : pose encore un bûcher/.test(a.phrase))).toBe(true);
  });
  it('les baies d’abord, puis le bois, même plus près', () => {
    let e = donner(donner(depart(), 'bois', 4, p(18, 14)), 'fruits', 3, p(26, 18));
    let premier: string | undefined;
    e = suivre(e, 400, (x) => { premier ??= moi(x).activite.ressource; });
    expect(premier).toBe('fruits');
    expect(parTerre(e, 'fruits') + parTerre(e, 'bois')).toBe(0);
    verifierComptes(e);
  });
  it('ce qu’un chantier attend reste à côté de lui', () => {
    let e = ok(M.poserExterieur(depart(), { type: 'puits', point: p(30, 20) })).etat;
    e = suivre(e, 1);
    const c = e.simulation!.chantiers[0]!;
    // On remet le chantier à plus tard : son tas l'attend quand même.
    const voulu = S.devisChantier(e, c.id)!.materiaux.find((l) => l.ressource === 'pierre')!.reste;
    e = donner(ok(S.reglerImportance(ok(S.reglerImportance(e, 'batir', 0)).etat, 'apporter_materiaux', 0)).etat, 'pierre', voulu, p(27, 20));
    e = suivre(e, 200);
    expect(parTerre(e, 'pierre')).toBe(voulu);
  });
  it('un ordre l’interrompt aussitôt', () => {
    let e = epandre(depart(), 'bois', 12, p(18, 12));
    e = suivre(e, 60, (x) => moi(x).activite.genre === 'porter');
    expect(moi(e).activite.genre).toBe('porter');
    e = suivre(ok(S.allerA(e, p(34, 26))).etat, 1);
    expect(moi(e).activite.genre).toBe('se_deplacer');
    verifierComptes(e);
  });
  it('un travail désigné passe avant', () => {
    let e = epandre(depart(), 'bois', 12, p(18, 12));
    e = toucherPour(e, 'bois')!;
    e = suivre(e, 10);
    expect(moi(e).activite.cle?.[0]).toBe('t');
  });
  it('décoché, il ne range rien, même des œufs ; recoché, il reprend', () => {
    let e = donner(epandre(depart(), 'bois', 8, p(18, 12)), 'oeufs', 3, p(20, 18));
    expect(lireFile(e)!.range).toBe(true);
    e = ok(reglerRangementAuto(e, false)).etat;
    // La case se garde avec la partie.
    e = (M.deserialiser(M.serialiser(e)) as { etat: EtatJeu }).etat;
    expect(e.simulation!.rangeSeul).toBe(false);
    e = suivre(e, 200, (x) => { expect(moi(x).activite.genre).not.toBe('porter'); });
    expect(lireFile(e)!.range).toBe(false);
    expect(parTerre(e, 'bois')).toBe(8);
    e = ok(reglerRangementAuto(e, true)).etat;
    expect(e.simulation!.rangeSeul).toBeUndefined();
    e = suivre(e, 600);
    expect(parTerre(e, 'bois') + parTerre(e, 'oeufs')).toBe(0);
  });
  it('avec des quantités réglées, il respecte le « au plus »', () => {
    let e = ok(S.limiterEntrepot(epandre(depart(), 'bois', 24, p(18, 12)), `maison/${D.halle}`, 'bois', 8)).etat;
    e = suivre(e, 700);
    expect(range(e, D.buchers, 'bois')).toBe(8);
    expect(parTerre(e, 'bois')).toBe(16);
    verifierComptes(e);
  });
  it('un ouvrier oisif range aussi, sans réglage', () => {
    let e = placer(epandre(depart(), 'bois', 8, p(18, 12)), { autonome: false });
    e = avecSim(e, { personnes: [...e.simulation!.personnes, { ...nouvellePersonne({ id: 'paysan', nom: 'Colin', statut: 'solde', vocation: 'paysan', metiers: { paysan: 1 }, ...p(20, 16) }), contrat: { salaire: 0, payeJusqua: 1e9, depuis: 0, abrite: 0 } }] });
    e = suivre(e, 500);
    expect(parTerre(e, 'bois')).toBe(0);
  });
});

describe('dix jours, seul, minute par minute', () => {
  /** Le bon joueur : son champ, sa maison ; un puits en plus. `actif` : la case est cochée. */
  function vivre(actif: boolean): { e: EtatJeu; sante: number; sacs: Map<string, number>; genres: Map<string, number>; ranges: number } {
    let e = nouvelle(1);
    if (!actif) e = ok(reglerRangementAuto(e, false)).etat;
    const d = M.carteDe(e)!.depart;
    const poser = (type: string): void => {
      for (let k = 0; k < 200; k++) { const r = M.poserExterieur(e, { type, point: { x: d.x + (6 + k / 12) * Math.cos(k), y: d.y + (6 + k / 12) * Math.sin(k) } }); if (r.ok) { e = r.etat; return; } }
      throw new Error(type);
    };
    // De quoi ranger, déjà bâti, et des choses partout ; le puits, lui, reste à creuser.
    for (const type of ['bucher', 'tas_pierres', 'meule_foin']) poser(type);
    e = pret(e);
    for (const [r, q] of [['bois', 6], ['pierre', 5], ['paille', 8], ['fruits', 3]] as const) for (let i = 0; i < 2; i++) e = donner(e, r, q, { x: d.x + 3 + i * 2, y: d.y + 5 });
    poser('puits');
    const a: Annee = { etat: e, journal: [], santeMin: 1, alertes: new Map(), jourAbri: null, jourHutte: null, jourFoyer: null };
    const bon = bonJoueur();
    const [sacs, genres] = [new Map<string, number>(), new Map<string, number>()];
    const plus = (m: Map<string, number>, k: string): void => void m.set(k, (m.get(k) ?? 0) + 1);
    let [sante, ranges] = [1, 0];
    e = bon(e, a);
    for (let k = 1; k <= 14400; k++) {
      const avant = moi(e);
      e = S.avancer(e, 1 / 60);
      const q = moi(e);
      plus(genres, q.activite.genre === 'travailler' ? `travailler/${q.activite.cle?.[0]}` : q.activite.genre);
      // Un voyage de rangement commence : d'où, vers où, et quoi. Toujours d'un tas.
      if (q.activite.cle?.startsWith('g:') && q.activite.etape === 'aller' && avant.activite.genre !== 'porter') {
        expect(e.simulation!.stocks.find((s) => s.id === q.activite.de)?.genre).toBe('sol');
        plus(sacs, `${q.activite.de}/${q.activite.ressource}`);
        ranges++;
      }
      sante = Math.min(sante, q.sante);
      if (k % 60 === 0) verifierComptes(e, `minute ${k}`);
      // Un matin sur trois : il a des heures à lui.
      if (Math.abs(e.horloge.heure - 5) < 0.01 && Math.floor(M.jourDe(e)) % 3 === 0) e = bon(e, a);
    }
    return { e, sante, sacs, genres, ranges };
  }
  it('il mange, dort, cultive et bâtit comme avant ; rien ne se perd ni ne tourne en rond', () => {
    const [avec, sans] = [vivre(true), vivre(false)];
    for (const x of [avec, sans]) { expect(x.sante).toBeGreaterThan(0.95); expect(x.genres.get('dormir')).toBeGreaterThan(5000); expect(x.genres.get('manger')).toBeGreaterThan(400); }
    const s = (x: typeof avec): S.Simulation => x.e.simulation!;
    expect(s(avec).parcelles.map((q) => q.phase)).toEqual(s(sans).parcelles.map((q) => q.phase));
    expect(s(avec).chantiers.map((c) => [c.id, c.etape])).toEqual(s(sans).chantiers.map((c) => [c.id, c.etape]));
    expect(sans.ranges).toBe(0);
    expect(avec.ranges).toBeGreaterThan(0);
    // Un tas se vide en quelques voyages : personne n'y retourne sans fin.
    expect(Math.max(...avec.sacs.values())).toBeLessThan(6);
  }, 240_000);
});
