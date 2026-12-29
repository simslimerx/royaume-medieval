import { describe, expect, it, vi } from 'vitest';
import { RESSOURCES_DE_CASE } from '../../src/donnees/cases';
import type { IdRessource } from '../../src/donnees/ressources';
import { paysDeChasse } from '../../src/jeu/banc/chasse';
import { sousLeCiel } from '../../src/jeu/banc/ciel';
import { domaine as leDomaine, familles, quandIlsAttendent } from '../../src/jeu/banc/domaine';
import { domaine, engagerA, epandre, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import { type P, avecSim, batiTout, donner } from '../../src/jeu/banc/ferme';
import type { EtatJeu } from '../../src/jeu/contrat';
import { lireMeuble } from '../../src/jeu/interface/meubler/lecture';
import { entreeDehors, entreeMeuble } from '../../src/jeu/interface/meubler/rubriques';
import { usageDe, utiliteDehors } from '../../src/jeu/interface/utilite';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { phraseSansPlace, placePour } from '../../src/simulation/stocks';
import { brancher, ok } from './joueur';

/** Les rangements à cases avec les familles, la chasse, la météo et la moisson. */
brancher();
vi.setConfig({ testTimeout: 200_000 });
const D = domaine();
const p = (x: number, y: number): P => ({ x: D.o.x + x, y: D.o.y + y });
const moi = (e: EtatJeu): S.Personne => e.simulation!.personnes.find((q) => q.statut === 'joueur')!;
const stock = (e: EtatJeu, id: string) => e.simulation!.stocks.find((s) => s.objetId === id)!;
const parTerre = (e: EtatJeu, r: IdRessource): number => e.simulation!.stocks.reduce((n, s) => n + (s.genre === 'sol' ? s.contenu[r] ?? 0 : 0), 0);
const poser = (e: EtatJeu, type: string, q: P): { e: EtatJeu; id: string } => { const r = ok(M.poserExterieur(e, { type, point: q })).etat; return { e: batiTout(r), id: r.exterieurs.find((x) => !e.exterieurs.some((y) => y.id === x.id))!.id }; };
const depart = (): EtatJeu => { const e = sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, jour: 30, heure: 8, vitesse: 1 } })); return avecSim(e, { pas: 30 * 1440 + 480, personnes: e.simulation!.personnes.map((q) => (q.statut === 'joueur' ? { ...q, ...p(20, 14), chemin: [], autonome: true, activite: { genre: 'oisif', etape: 'faire' } } : q)) }); };

describe('ce qu’une case garde', () => {
  it('fourrures, tuiles, chaux, verre, marbre poli, bois précieux, lin et fil : une aire les prend tous', () => {
    const { e, id } = poser(depart(), 'aire_depot', p(34, 16));
    for (const r of ['fourrures', 'peaux', 'plumes', 'viande', 'tuiles', 'chaux', 'verre', 'marbre_poli', 'bois_precieux', 'lin', 'fil'] as IdRessource[]) {
      expect(RESSOURCES_DE_CASE, r).toContain(r);
      expect(placePour(e, stock(e, id), r), r).toBeGreaterThan(0);
    }
    expect(S.lireChoixDeCase(donner(e, 'fourrures', 2, p(30, 20)))).toContain('fourrures');
  });
  it('les peaux et les fourrures de la chasse y vont toutes seules', () => {
    const { e, logis } = paysDeChasse({ jour: 20 });
    let a: { e: EtatJeu; id: string } | null = null;
    for (let d = 4; d < 14 && !a; d++) for (const [dx, dy] of [[d, 0], [0, d], [-d, 0], [0, -d]] as const) { const r = M.poserExterieur(e, { type: 'aire_depot', point: { x: logis.x + dx, y: logis.y + dy } }); if (r.ok && !a) a = { e: batiTout(r.etat), id: r.etat.exterieurs.at(-1)!.id }; }
    let x = donner(a!.e, 'fourrures', 3, { x: logis.x + 1, y: logis.y + 2 });
    x = avecSim(x, { personnes: x.simulation!.personnes.map((q) => ({ ...q, autonome: true })) });
    for (let h = 0; h < 24 && parTerre(x, 'fourrures') > 0; h++) x = S.avancer(x, 1);
    expect(stock(x, a!.id).contenu.fourrures).toBeCloseTo(3, 6);
  });
  it('le conseil reste le plus juste : un bûcher pour le bois, un tas de pierres pour la pierre', () => {
    const { e } = poser(depart(), 'aire_depot', p(34, 16));
    expect(phraseSansPlace(e, e.simulation!.stocks, 'bois')).toMatch(/bûcher/);
    expect(phraseSansPlace(e, e.simulation!.stocks, 'pierre')).toMatch(/tas de pierres/);
    expect(phraseSansPlace(e, e.simulation!.stocks, 'paille')).toMatch(/meule de foin/);
    expect(phraseSansPlace(e, e.simulation!.stocks, 'fourrures')).toMatch(/perche à peaux/);
    expect(phraseSansPlace(e, e.simulation!.stocks, 'tuiles')).toMatch(/aire de dépôt/);
  });
  it('le petit « i » compte par case, et la notice dit le reste', () => {
    const e = depart();
    expect(lireMeuble(e, entreeDehors('aire_depot')!).rangement.phrase).toBe('10 cases de 40, une seule sorte par case :');
    expect(lireMeuble(e, entreeMeuble('casier_bois')!).rangement.phrase).toMatch(/^Une case de \d+, d’une seule sorte à la fois :$/);
    expect(lireMeuble(e, entreeMeuble('rangee_bois')!).rangement.phrase).toMatch(/^5 cases de \d+, une seule sorte par case :$/);
    expect(usageDe('aire_depot', true)).toMatch(/^Dix cases à ciel ouvert/);
    for (const t of ['casier_bois', 'rangee_pierre', 'casier_marbre']) expect(usageDe(t).length, t).toBeGreaterThan(20);
    expect(utiliteDehors('aire_depot')).not.toMatch(/Met à l’abri/);
  });
});

describe('chez une famille', () => {
  /** Une famille attend ; dans la maison vide, un casier où dorment douze pierres. */
  function loger(): { apres: EtatJeu; casier: string } {
    const d = leDomaine();
    let e = quandIlsAttendent(d.e);
    const h = e.maisons.find((x) => x.id === d.vide)!;
    let casier = '';
    for (let x = 27; x < 32 && !casier; x += 0.25) for (const y of [3, 4.5, 5.8]) { const r = M.poserMeuble(e, { type: 'casier_bois', point: { x: d.o.x + x, y: d.o.y + y }, angle: 0 }); if (r.ok && !casier && r.etat.meubles.at(-1)!.maisonId === h.id) { casier = r.etat.meubles.at(-1)!.id; e = batiTout(r.etat); } }
    expect(casier).not.toBe('');
    e = avecSim(S.avancer(e, 1 / 60), {});
    const s = e.simulation!;
    e = avecSim(e, { stocks: s.stocks.map((x) => (x.objetId === casier ? { ...x, contenu: { pierre: 12 } } : x)), bilan: { ...s.bilan, recolte: { ...s.bilan.recolte, pierre: (s.bilan.recolte.pierre ?? 0) + 12 } } });
    const r = ok(S.logerFamille(e, familles(e)[0]!.id, h.id));
    return { apres: r.etat, casier };
  }
  it('elle s’installe : ce que gardait le casier y reste, et plus rien n’y va ni n’en sort', () => {
    const { apres, casier } = loger();
    expect(stock(apres, casier).contenu).toEqual({ pierre: 12 });
    expect([...S.lireEntrepots(apres)].some((l) => JSON.stringify(l).includes(casier))).toBe(false);
    // Le joueur au repos, puis un transporteur.
    let e = epandre(sansSouci(engagerA(apres, 'transporteur', { x: apres.exterieurs[0]!.x, y: apres.exterieurs[0]!.y + 3 })), 'bois', 10, { x: moi(apres).x + 2, y: moi(apres).y });
    e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.statut === 'joueur' ? { ...q, autonome: true } : q)) });
    for (let h = 0; h < 48; h++) { e = S.avancer(e, 1); expect(stock(e, casier).contenu).toEqual({ pierre: 12 }); }
  });
});

describe('le foin et la moisson', () => {
  it('le foin rentré va sous une aire couverte, et la récolte ne tombe pas sur l’aire', () => {
    const { etats, pre } = sousLeCiel();
    let e = etats['veille']!;
    const q = e.simulation!.elevage!.pres.find((x) => x.id === pre)!;
    let a: string | null = null;
    for (let d = 3; d < 16 && !a; d++) for (const [dx, dy] of [[0, d], [d, 0], [0, -d], [-d, 0]] as const) { const r = M.poserExterieur(e, { type: 'aire_couverte', point: { x: q.x + dx, y: q.y + dy } }); if (r.ok && !a) { a = r.etat.exterieurs.at(-1)!.id; e = batiTout(r.etat); } }
    expect(a).not.toBeNull();
    // La meule est pleine : il ne reste que l'aire.
    const meule = e.exterieurs.find((x) => x.type === 'meule_foin')!;
    e = avecSim(e, { stocks: e.simulation!.stocks.map((s) => (s.objetId === meule.id ? { ...s, contenu: { fourrage: S.reserveDe(e, meule.id)!.capacite! } } : s)), personnes: e.simulation!.personnes.map((x) => ({ ...x, autonome: true })) });
    e = S.avancer(e, 36);
    expect(stock(e, a!).contenu.fourrage ?? 0).toBeGreaterThan(0);
  });
  it('une aire contre le champ : le tas se pose à côté des deux', () => {
    let e = donner(depart(), 'outils', 5, p(30, 30));
    const cases = Array.from({ length: 30 }, (_, i) => ({ x: D.o.x + 32 + (i % 6), y: D.o.y + 16 + Math.floor(i / 6) }));
    e = ok(S.creerChamp(e, cases, 'legumes')).etat;
    const c = e.simulation!.parcelles[0]!;
    const haut = Math.min(...c.cases.map((x) => x.y));
    const a = poser(e, 'aire_depot', { x: c.x, y: haut - 2.4 });
    e = avecSim(a.e, { rangeSeul: false, parcelles: a.e.simulation!.parcelles.map((x) => ({ ...x, phase: 'mure' as const, croissance: 1, soin: 1, fait: 0, depuis: a.e.simulation!.pas })) });
    for (let h = 0; h < 40 && e.simulation!.parcelles[0]!.phase === 'mure'; h++) e = S.avancer(e, 1);
    const l = e.simulation!.stocks.filter((s) => s.genre === 'sol' && (s.contenu.legumes ?? 0) > 0);
    expect(l.length).toBeGreaterThan(0);
    const o = e.exterieurs.find((x) => x.id === a.id)!;
    for (const s of l) {
      expect(Math.abs(s.x - o.x) < 2.8 && Math.abs(s.y - o.y) < 1.6, `${s.x},${s.y}`).toBe(false);
      expect(c.cases.some((k) => k.x === Math.floor(s.x) && k.y === Math.floor(s.y))).toBe(false);
    }
  });
});

describe('les branches d’un arbre planté', () => {
  const bouleau = (e: EtatJeu): { e: EtatJeu; id: string } => { const r = poser(e, 'bouleau', p(40, 22)); return r; };
  it('ramassées, elles vont d’elles-mêmes dans l’aire de dépôt', () => {
    const a = poser(depart(), 'aire_depot', p(34, 16));
    const b = bouleau(a.e);
    // Les bûchers sont pleins : il ne reste que l'aire.
    let e = avecSim(b.e, { stocks: b.e.simulation!.stocks.map((s) => (D.buchers.includes(s.objetId ?? '') ? { ...s, contenu: { bois: S.reserveDe(b.e, s.objetId!)!.capacite! } } : s)) });
    const d = S.actionsSur(e, { exterieurId: b.id }).find((x) => /branches/.test(x.nom))!;
    e = ok(S.ordonner(e, S.ID_JOUEUR, d.demande)).etat;
    for (let h = 0; h < 24 && !(stock(e, a.id).contenu.bois ?? 0); h++) e = S.avancer(e, 1);
    expect(stock(e, a.id).contenu.bois).toBeGreaterThan(0);
  });
  it('l’arbre du jardin d’une famille ne donne rien au joueur, et ne montre pas de branches', () => {
    const b = bouleau(depart());
    const sien = b.e.exterieurs.find((x) => x.id === b.id)!;
    expect(S.commeSauvage(b.e, sien)).not.toBeNull();
    const leur = { ...sien, id: 'famille-1/arbre' };
    const vu = { ...b.e, exterieurs: [...b.e.exterieurs, leur], simulation: { ...b.e.simulation!, faits: [...(b.e.simulation!.faits ?? []), { id: leur.id, genre: 'exterieur' as const, type: leur.type, x: leur.x, y: leur.y, qualite: 1 }] } };
    expect(S.commeSauvage(vu, leur)).toBeNull();
    expect(S.actionsSur(b.e, { exterieurId: leur.id })).toEqual([]);
  });
});
