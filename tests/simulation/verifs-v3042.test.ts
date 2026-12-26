import { describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { MOBILIER } from '../../src/donnees/mobilier';
import type { IdRessource } from '../../src/donnees/ressources';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { DEBUT_HIVER } from '../../src/simulation/provisions';
import { FEU_DE_TOIT } from '../../src/simulation/donnees/usure';
import { abordStock, accepte, capaciteDe } from '../../src/simulation/stocks';
import { ouvrir } from '../../src/simulation/monde';
import { ouPrendre, trouverBerge } from '../../src/simulation/peche';
import { feuPrevu } from '../../src/simulation/usure';
import { tousLesTravaux } from '../../src/simulation/travaux';
import { tracerPiece } from '../modele/outils';
import { brancher, depart, nouvelle, ok, phrases, pret, rect, refus } from './joueur';
import { verifierComptes } from './verifier';

/** Les défauts trouvés dans la v3.042, chacun rejoué. */

brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 300_000 });
type Pt = { x: number; y: number };
const relue = (e: EtatJeu): EtatJeu => ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
const avecSim = (e: EtatJeu, s: Partial<S.Simulation>): EtatJeu => ({ ...e, simulation: { ...e.simulation!, ...s } });
const lui = (e: EtatJeu) => e.simulation!.personnes[0]!;
const maison = (e: EtatJeu, o: Pt): EtatJeu => {
  const r = ok(tracerPiece(e, o, { x: o.x + 4, y: o.y + 3 }, { mur: 'bois', toit: 'chaume', sol: 'terre_battue' })).etat;
  return ok(M.poserOuvertureAuPoint(r, 'porte', { x: o.x + 2, y: o.y + 3 }, 1, undefined, 'porte_planches')).etat;
};
/** Tout ce qu'on a de cette ressource, mis dans une réserve posée là ; rien ailleurs. */
const rentrer = (e0: EtatJeu, type: string, r: IdRessource, q: number, ou: Pt): EtatJeu => {
  const e = pret(ok(M.poserExterieur(e0, { type, point: ou })).etat);
  const objet = e.exterieurs.at(-1)!.id;
  const s = e.simulation!;
  const avant = s.stocks.reduce((n, x) => n + (x.contenu[r] ?? 0), 0);
  return avecSim(e, {
    stocks: s.stocks.map((x) => { const { [r]: _r, ...c } = x.contenu; return { ...x, contenu: x.objetId === objet ? { ...c, [r]: q } : c }; }),
    bilan: { ...s.bilan, depart: { ...s.bilan.depart, [r]: (s.bilan.depart[r] ?? 0) + q - avant } },
  });
};
const jusqua = (e: EtatJeu, heures: number, fini: (e: EtatJeu) => boolean): EtatJeu => { for (let i = 0; i < heures * 4 && !fini(e); i++) e = S.avancer(e, 0.25); return e; };
/** Les réserves du dehors qui gardent cette ressource. */
const gardent = (r: IdRessource): string[] => Object.keys(MOBILIER).filter((t) => ((c) => !!c && accepte(c, r))(capaciteDe(t)));

describe('G1 : prendre un matériau au bord d’une vraie réserve', () => {
  const bati = (): { e: EtatJeu; d: Pt } => {
    const e = nouvelle(1);
    const d = M.carteDe(e)!.depart;
    return { e: ok(S.activerUsure(pret(maison(e, { x: d.x + 24, y: d.y + 10 })))).etat, d };
  };
  it.each(gardent('paille'))('réparer le toit, la paille dans : %s', (type) => {
    const { e: e0, d } = bati();
    let e = rentrer(e0, type, 'paille', 12, { x: d.x + 16, y: d.y + 14 });
    e = avecSim(e, { usure: { ...e.simulation!.usure!, toits: e.simulation!.usure!.toits.map((t) => ({ ...t, etat: 0.2, trous: 2 })) } });
    const h = e.maisons[0]!.id;
    e = ok(S.ordonner(e, S.ID_JOUEUR, S.aReparer(e)[0]!.demande)).etat;
    e = jusqua(e, 40, (x) => S.etatToit(x, h)!.etat > 0.9);
    expect(S.etatToit(e, h)!.palier).toBe('neuf');
    expect(lui(e).refus).toBeUndefined();
    verifierComptes(e);
  });
  it.each(gardent('bois'))('redresser une clôture, le bois dans : %s', (type) => {
    const { e: e0, d } = bati();
    let e = pret(ok(M.creerTraceObjet(e0, { type: 'cloture_piquets', points: [{ x: d.x + 4, y: d.y + 34 }, { x: d.x + 14, y: d.y + 34 }] })).etat);
    const { id } = e.traces.at(-1)!;
    e = rentrer(e, type, 'bois', 20, { x: d.x + 12, y: d.y + 26 });
    e = avecSim(e, { usure: { ...e.simulation!.usure!, clotures: [{ id, etat: 0.2 }] } });
    e = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'reparer', traceId: id })).etat;
    e = jusqua(e, 40, (x) => S.etatCloture(x, id) > 0.9);
    expect(S.etatCloture(e, id)).toBeGreaterThan(0.9);
  });
  it('la meule est hors d’atteinte : il prend la paille ailleurs', () => {
    const { e: e0, d } = bati();
    let e = rentrer(e0, 'meule_foin', 'paille', 12, { x: d.x + 18, y: d.y + 18 });
    const c = [[14, 14], [22, 14], [22, 22], [14, 22], [14, 14]].map(([x, y]) => ({ x: d.x + x!, y: d.y + y! }));
    for (let i = 0; i < 4; i++) e = pret(ok(M.poserMur(e, c[i]!, c[i + 1]!)).etat);
    e = avecSim(e, { stocks: e.simulation!.stocks.map((s) => (s.baluchon ? { ...s, x: d.x + 5, y: d.y + 5, contenu: { ...s.contenu, paille: 12 } } : s)), personnes: [{ ...lui(e), x: d.x + 6, y: d.y + 6 }] });
    e = avecSim(e, { usure: { ...e.simulation!.usure!, toits: e.simulation!.usure!.toits.map((t) => ({ ...t, etat: 0.2 })) } });
    const h = e.maisons[0]!.id;
    e = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'reparer', maisonId: h })).etat;
    const meule = e.simulation!.stocks.find((s) => s.objetId === e.exterieurs.at(-1)!.id)!.id;
    e = jusqua(e, 60, (x) => S.etatToit(x, h)!.etat > 0.9);
    // Il l'a essayée, puis s'en est détourné ; l'ordre n'est pas perdu.
    expect(Object.keys(e.simulation!.inaccessibles)).toEqual([meule]);
    expect(lui(e).refus).toBeUndefined();
    expect(S.etatToit(e, h)!.palier).toBe('neuf');
  });
  it.each(gardent('osier'))('faire sa ligne et nouer ses collets, l’osier dans : %s', (type) => {
    const e0 = ok(S.activerPeche(depart(2))).etat;
    const d = M.carteDe(e0)!.depart;
    const e = rentrer(rentrer(e0, type, 'osier', 6, { x: d.x + 12, y: d.y + 12 }), 'bucher', 'bois', 20, { x: d.x + 24, y: d.y + 24 });
    const ligne = jusqua(ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'pecher', point: trouverBerge(e)!.pied })).etat, 24, (x) => !!x.simulation!.peche!.ligne);
    expect(ligne.simulation!.peche!.ligne).toBeDefined();
    const o = { x: d.x + 20, y: d.y + 20 };
    const herbe = M.blocsVisibles(e, { x0: o.x - 60, y0: o.y - 60, x1: o.x + 60, y1: o.y + 60 }).flatMap(({ bx, by }) => M.sauvagesDuBloc(e, bx, by)).flatMap((s) => S.actionsSur(e, { sauvageId: s.id }).filter((a) => a.nom === 'Poser un collet' && a.possible))[0]!;
    const collet = jusqua(ok(S.ordonner(e, S.ID_JOUEUR, herbe.demande)).etat, 24, (x) => x.simulation!.peche!.prets > 0);
    expect(collet.simulation!.peche!.prets).toBeGreaterThan(0);
  });
  it.each(gardent('bois'))('tailler un outil près du bois rangé dans : %s', (type) => {
    const e0 = nouvelle(1);
    const d = M.carteDe(e0)!.depart;
    let e = rentrer(e0, type, 'bois', 12, { x: d.x + 14, y: d.y + 14 });
    e = avecSim(e, { stocks: e.simulation!.stocks.map((s) => { const { outils: _o, ...c } = s.contenu; return { ...s, contenu: c }; }) });
    expect(S.quantiteDe(e, 'outils')).toBe(0);
    e = jusqua(e, 30, (x) => S.quantiteDe(x, 'outils') > 0);
    expect(S.quantiteDe(e, 'outils')).toBe(1);
  });
  it('il y a bien de quoi essayer', () => expect([gardent('bois'), gardent('paille')].every((l) => l.length > 0)).toBe(true));
  it('la portée est toujours celle du bord de la réserve', () => {
    for (const r of ['bois', 'paille', 'osier'] as const) for (const type of gardent(r)) {
      const e0 = nouvelle(1);
      const d = M.carteDe(e0)!.depart;
      const m = ouvrir(rentrer(e0, type, r, 5, { x: d.x + 14, y: d.y + 14 }));
      const ou = ouPrendre(m, { [r]: 1 }, d)!;
      expect(ou, type).toMatchObject(abordStock(m.etat, m.sim.stocks.find((s) => s.id === ou.source)!));
    }
  });
});

describe('G4 : le lit de la caravane', () => {
  it.each([5, 1, 7])('posé quand le toit est là, il est en place le jour même, champ ou pas (pays %i)', (g) => {
    let e = depart(g);
    const d = M.carteDe(e)!.depart;
    const o = { x: d.x + 8, y: d.y + 8 };
    e = maison(e, o);
    e = ok(S.creerChamp(e, rect(d.x + 20, d.y + 20, 13, 13), 'legumes')).etat;
    e = jusqua(e, 24 * 8, (x) => S.estCouverte(x, x.maisons[0]!));
    // On le pose quand il est déjà aux champs.
    e = jusqua(e, 24 * 3, (x) => tousLesTravaux(ouvrir(x)).some((t) => t.cle === lui(x).activite.cle && t.presse));
    e = ok(M.poserMeuble(e, { type: 'lit_planches', point: { x: o.x + 1, y: o.y + 1.6 } })).etat;
    const lit = e.meubles.at(-1)!.id;
    const pose = M.jourDe(e);
    e = jusqua(e, 24 * 8, (x) => S.estFait(x, lit));
    expect(S.estFait(e, lit)).toBe(true);
    expect(M.jourDe(e) - pose).toBeLessThan(1);
  });
});

describe('G5 : charger la charrette', () => {
  const pays = (): { e: EtatJeu; d: Pt; sac: S.Stock } => {
    const e0 = nouvelle(1);
    const d = M.carteDe(e0)!.depart;
    const e = ok(S.activerAttelage(pret(maison(e0, { x: d.x + 24, y: d.y + 10 })))).etat;
    return { e, d, sac: e.simulation!.stocks.find((s) => s.baluchon)! };
  };
  const charger = (e: EtatJeu, point: Pt): EtatJeu => jusqua(ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'charger', point })).etat, 20, (x) => !lui(x).ordres.length);
  const surElle = (e: EtatJeu): S.Contenu => Object.assign({}, ...e.simulation!.stocks.filter((s) => s.charrette).map((s) => s.contenu), lui(e).mene ? lui(e).porte : {}) as S.Contenu;
  it('du sac du départ : le bois part, les vivres et les graines restent au sec', () => {
    const { e: e0, sac } = pays();
    const e = charger(e0, sac);
    expect(lui(e).refus).toBeUndefined();
    expect(surElle(e).bois).toBeGreaterThan(20);
    const reste = e.simulation!.stocks.find((s) => s.id === sac.id)!.contenu;
    expect(reste.graines_plants).toBe(sac.contenu.graines_plants);
    expect(Object.keys(surElle(e))).not.toContain('graines_plants');
    expect(relue(e).simulation).toEqual(e.simulation);
    verifierComptes(e);
  });
  it('d’un bûcher touché, et rien d’autre autour', () => {
    const { e: e0, d } = pays();
    const ou = { x: d.x + 14, y: d.y + 24 };
    const e1 = rentrer(e0, 'bucher', 'bois', 20, ou);
    const e = charger(e1, ou);
    expect(lui(e).refus).toBeUndefined();
    expect(surElle(e)).toEqual({ bois: 20 });
    verifierComptes(e);
  });
  it('d’un coffre dans la maison : la charrette attend devant la porte', () => {
    const { e: e0, d } = pays();
    let e = pret(ok(M.poserMeuble(e0, { type: 'caisse', point: { x: d.x + 25, y: d.y + 11 } })).etat);
    const k = e.simulation!.stocks.find((s) => s.objetId === e.meubles.at(-1)!.id)!;
    const sim = e.simulation!;
    e = avecSim(e, { stocks: sim.stocks.map((s) => (s.id === k.id ? { ...s, contenu: { paille: 8 } } : s)), bilan: { ...sim.bilan, recolte: { ...sim.bilan.recolte, paille: 8 } } });
    e = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'charger', point: { x: k.x, y: k.y } })).etat;
    e = jusqua(e, 20, (x) => { if (lui(x).mene?.avec === 'charrette') expect(M.lieuSous(x, S.attelage(x)!.charrette!)).toBe('dehors'); return !lui(x).ordres.length; });
    expect(lui(e).refus).toBeUndefined();
    expect(surElle(e)).toEqual({ paille: 8 });
    verifierComptes(e);
  });
  it('un refus dit pourquoi', () => {
    const { e, d } = pays();
    const vide = pret(ok(M.poserExterieur(e, { type: 'bucher', point: { x: d.x + 14, y: d.y + 34 } })).etat);
    const demander = (x: EtatJeu, point: Pt): string => refus(S.ordonner(x, S.ID_JOUEUR, { genre: 'charger', point }));
    expect(demander(vide, { x: d.x + 14, y: d.y + 34 })).toBe('Cette réserve est vide : il n’y a rien à y charger.');
    expect(demander(e, { x: d.x + 5.5, y: d.y + 35.5 })).toBe('Il n’y a rien à charger ici : touche un tas, ton sac ou une réserve.');
    const foyer = pret(ok(M.poserMeuble(e, { type: 'foyer', point: { x: d.x + 27, y: d.y + 11 } })).etat);
    expect(demander(foyer, { x: d.x + 27, y: d.y + 11 })).toBe('Ce bois est gardé pour le feu : touche plutôt un tas, ton sac ou une réserve.');
  });
});

describe('M3 : le feu réveille la maison et les voisins', () => {
  it('ils dormaient : tous accourent, et l’annonce dit vrai ; un voisin lointain dort', () => {
    const graine = Array.from({ length: 50 }, (_, i) => i + 1).find((g) => feuPrevu(g, 2) !== null)!;
    const jour = feuPrevu(graine, 2)!;
    let e = nouvelle(graine);
    const d = M.carteDe(e)!.depart;
    e = maison(e, { x: d.x + 24, y: d.y + 10 });
    for (const [type, x, y] of [['foyer', 27.2, 10.7], ['paillasse', 24.8, 11.2]] as const) e = ok(M.poserMeuble(e, { type, point: { x: d.x + x, y: d.y + y }, angle: 0 })).etat;
    e = ok(S.activerUsure(pret(e))).etat;
    const s = e.simulation!;
    const autre = (id: string, x: number, y: number): S.Personne => ({ ...s.personnes[0]!, id, nom: id, statut: 'solde', x: d.x + x, y: d.y + y, activite: { genre: 'dormir', etape: 'faire' }, besoins: { faim: 0, froid: 0, repos: 0, sommeil: 0.8 } });
    const chez = { ...s.personnes[0]!, x: d.x + 25.9, y: d.y + 11.6, activite: { genre: 'dormir' as const, etape: 'faire' as const }, besoins: { faim: 0, froid: 0, repos: 0, sommeil: 0.8 } };
    e = avecSim(e, { pas: 21_600, personnes: [chez, autre('voisin', 26, 18), autre('loin', 5, 38)], stocks: s.stocks.map((x) => (x.genre === 'foyer' ? { ...x, contenu: { bois: 8 } } : x)) });
    e = { ...e, horloge: { ...e.horloge, jour: jour + 3, heure: 0.5 } };
    e = jusqua(e, 6, (x) => !!S.feuDeToit(x));
    expect(S.feuDeToit(e)!.gens).toEqual([S.ID_JOUEUR, 'voisin']);
    expect(phrases(e).some((p) => /accourt/.test(p))).toBe(true);
    e = S.avancer(e, 1 / 60);
    expect(e.simulation!.personnes.map((p) => p.activite.genre)).toEqual(['travailler', 'travailler', 'dormir']);
    expect(relue(e).simulation).toEqual(e.simulation);
    e = jusqua(e, 0.5, (x) => lui(x).activite.etape === 'faire');
    const vu = S.gens(e)[0]!;
    expect(vu.phrase).toBe('Éteint le feu à pleins seaux');
    expect(vu.dessin).toMatchObject({ pose: 'arroser' });
    expect(phrases(e)).toContain('Une étincelle a pris dans le toit ! On l’éteint déjà, à pleins seaux.');
    const { minutes } = e.simulation!.usure!.feu!;
    expect(minutes).toBeLessThan(FEU_DE_TOIT.minutes);
    // Éteint : chacun retourne se coucher.
    e = S.avancer(e, 1.5);
    expect(S.feuDeToit(e)!.eteint).toBe(true);
    expect(lui(e).activite.genre).toBe('dormir');
  });
});

describe('G2 : prévenir qu’il n’y a pas de feu, bien avant l’hiver', () => {
  const couvert = (jour: number, extra: (e: EtatJeu, d: Pt) => EtatJeu = (e) => e): EtatJeu => {
    const e = nouvelle(1);
    const d = M.carteDe(e)!.depart;
    const r = extra(pret(maison(e, { x: d.x + 24, y: d.y + 10 })), d);
    return { ...r, horloge: { ...r.horloge, jour, heure: 10 } };
  };
  const feu = (e: EtatJeu) => S.alertes(e).find((a) => a.id === 'feu' || a.id === 'cuire');
  it('dès le toit posé, avec de quoi poser un foyer ; pressant avant le froid ; muet une fois posé', () => {
    const e = couvert(3);
    const bouton = { type: 'foyer', nom: 'Poser un foyer', maisonId: e.maisons[0]!.id };
    expect(feu(e)!.poser).toEqual(bouton);
    const sansGrain = (j: number): EtatJeu => ((x) => avecSim(x, { stocks: x.simulation!.stocks.map((s) => ({ ...s, contenu: { bois: 40 } })) }))(couvert(j));
    expect(S.alertes(sansGrain(3)).find((a) => a.id === 'feu')).toMatchObject({ niveau: 'info', poser: bouton });
    expect(S.alertes(sansGrain(DEBUT_HIVER - 18)).find((a) => a.id === 'feu')).toMatchObject({ niveau: 'attention', poser: bouton });
    expect(S.alertes(sansGrain(DEBUT_HIVER - 11)).find((a) => a.id === 'feu')).toMatchObject({ niveau: 'grave', poser: bouton });
    expect(S.alertes(sansGrain(DEBUT_HIVER + 2)).find((a) => a.id === 'feu')).toMatchObject({ niveau: 'grave', phrase: 'C’est l’hiver et ta maison n’a pas de feu : pose un foyer.', poser: bouton });
    const pose = ok(M.poserMeuble(sansGrain(3), { type: bouton.type, point: { x: M.carteDe(e)!.depart.x + 26, y: M.carteDe(e)!.depart.y + 11 } })).etat;
    expect(S.alertes(pose).some((a) => a.poser)).toBe(false);
  });
  it('sans feu tout l’hiver, la santé ne tombe jamais en silence', () => {
    let e = avecSim(couvert(DEBUT_HIVER), {});
    const s = e.simulation!;
    e = avecSim(e, { bilan: { ...s.bilan, recolte: { ...s.bilan.recolte, pain: 60 } }, stocks: s.stocks.map((x) => (x.baluchon ? { ...x, contenu: { ...x.contenu, pain: (x.contenu.pain ?? 0) + 60 } } : x)) });
    let bas = 1;
    for (let i = 0; i < 24 * 9; i++) {
      e = S.avancer(e, 1);
      const p = lui(e);
      bas = Math.min(bas, p.sante);
      if (p.sante < 0.5) expect(S.alertes(e).some((a) => a.id === `sante:${p.id}`), `santé ${p.sante}`).toBe(true);
      const a = S.alertes(e).find((x) => x.id === `sante:${p.id}` && /le froid/.test(x.phrase));
      if (a) expect(a).toMatchObject({ niveau: 'grave', poser: { type: 'foyer' } });
    }
    expect(bas).toBeLessThan(0.5);
  });
});

describe('deux personnes au même endroit', () => {
  /** Un dormeur couché juste là où l'on prend, et quelqu'un derrière lui, qui doit s'y tenir. */
  const devant = (activite: (tas: string, vers: string) => Partial<S.Personne>): { e: EtatJeu; tas: string; vers: string } => {
    const e0 = nouvelle(1);
    const d = M.carteDe(e0)!.depart;
    let e = pret(ok(M.poserExterieur(e0, { type: 'bucher', point: { x: d.x + 30, y: d.y + 30 } })).etat);
    const vers = `k:${e.exterieurs.at(-1)!.id}`;
    const s = e.simulation!;
    const tas = { id: 'vivres', genre: 'sol' as const, x: d.x + 12.5, y: d.y + 30.5, contenu: { pain: 30, bois: 6 } };
    e = avecSim(e, { stocks: [...s.stocks.filter((x) => !x.baluchon), tas], personnes: [s.personnes[0]!] });
    e = { ...e, horloge: { ...e.horloge, heure: 13 } };
    // Là où il s'arrête quand il est seul : c'est là que l'autre dort.
    const affame: S.Personne = { ...s.personnes[0]!, id: 'suivant', nom: 'Aubin', statut: 'solde', x: d.x + 20.5, y: d.y + 30.5, besoins: { faim: 0.6, sommeil: 0, froid: 0, repos: 0 }, ...activite(tas.id, vers) };
    let seul = avecSim(e, { personnes: [{ ...affame, statut: 'joueur', id: S.ID_JOUEUR }] });
    seul = jusquaMinute(seul, (x) => !lui(x).chemin.length && Math.hypot(lui(x).x - tas.x, lui(x).y - tas.y) < 1.3);
    const dormeur: S.Personne = { ...s.personnes[0]!, x: lui(seul).x, y: lui(seul).y, activite: { genre: 'dormir', etape: 'faire' }, besoins: { faim: 0, sommeil: 1, froid: 0, repos: 0 } };
    return { e: avecSim(e, { personnes: [dormeur, affame] }), tas: tas.id, vers };
  };
  const jusquaMinute = (e: EtatJeu, fini: (e: EtatJeu) => boolean): EtatJeu => { for (let i = 0; i < 240 && !(i > 2 && fini(e)); i++) e = S.avancer(e, 1 / 60); return e; };
  it('un dormeur devant les vivres n’affame pas le suivant', () => {
    const { e: e0, tas } = devant((t) => ({ activite: { genre: 'manger', etape: 'aller', de: t } }));
    const e = jusquaMinute(e0, (x) => x.simulation!.personnes[1]!.besoins.faim < 0.3);
    expect(e.simulation!.personnes[1]!.besoins.faim).toBeLessThan(0.3);
    expect(e.simulation!.stocks.find((s) => s.id === tas)!.contenu.pain).toBeLessThan(30);
    expect(e.simulation!.personnes[0]!.activite.genre).toBe('dormir');
  });
  it('ni n’arrête celui qui vient y prendre du bois', () => {
    const { e: e0 } = devant((t, v) => ({ besoins: { faim: 0, sommeil: 0, froid: 0, repos: 0 }, activite: { genre: 'porter', etape: 'aller', de: t, vers: v, ressource: 'bois' } }));
    const e = jusquaMinute(e0, (x) => !!x.simulation!.personnes[1]!.porte.bois);
    expect(e.simulation!.personnes[1]!.porte.bois).toBeGreaterThan(0);
  });
});
