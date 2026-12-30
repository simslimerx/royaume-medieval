import { describe, expect, it } from 'vitest';
import { batiTout } from '../../src/jeu/banc/ferme';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { CHARGE_PLEINE, EMPRISE_CARAVANE, EMPRISE_CHARIOT, PLACE_DECHARGE } from '../../src/rendu/chantiers';
import { EMPRISE, MONTAGE } from '../../src/simulation/donnees/caravane';
import { brancher, depart, jours, ok, phrases } from './joueur';
import { verifierComptes } from './verifier';
import { tracerPiece } from '../modele/outils';

brancher();
type Pt = { x: number; y: number };
const avec = (graine = 1): { e: EtatJeu; d: Pt } => { const e = depart(graine); return { e, d: M.carteDe(e)!.depart }; };
const relue = (e: EtatJeu): EtatJeu => ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
/** Une maison de la caravane, de l × h m, porte et deux volets. */
const maison = (e: EtatJeu, d: Pt, l = 4, h = 3, o: Pt = { x: d.x + 8, y: d.y + 8 }): EtatJeu => {
  let r = ok(tracerPiece(e, o, { x: o.x + l, y: o.y + h }, { mur: 'bois', toit: 'chaume', sol: 'bois' })).etat;
  r = ok(M.poserOuvertureAuPoint(r, 'porte', { x: o.x + l / 2, y: o.y + h }, 1, undefined, 'porte_planches')).etat;
  for (const x of [1, l - 1]) r = ok(M.poserOuvertureAuPoint(r, 'fenetre', { x: o.x + x, y: o.y }, 1, undefined, 'volet_bois')).etat;
  return r;
};
const jusqua = (e: EtatJeu, fini: (e: EtatJeu) => boolean, max = 12): EtatJeu => { for (let i = 0; i < max * 8 && !fini(e); i++) e = S.avancer(e, 3); return e; };

describe('la caravane du départ', () => {
  it('les règles et le dessin parlent de la même caravane', () => {
    expect(EMPRISE.caravane).toEqual(EMPRISE_CARAVANE);
    expect(EMPRISE.chariot).toEqual(EMPRISE_CHARIOT);
    expect(PLACE_DECHARGE).toMatchObject(EMPRISE.decharge);
    expect(Object.keys(S.caravane(depart(1))!.plein).sort()).toEqual(Object.keys(CHARGE_PLEINE).sort());
  });
  it.each(Array.from({ length: 20 }, (_, i) => i + 1))('elle attend près de lui, chargée, sur sa terre ; le baluchon ne change pas (pays %i)', (g) => {
    const { e } = avec(g);
    const c = S.caravane(e)!;
    expect(c.reste).toEqual({ murs: 16, plancher: 14, toit: 14, portes: 1, fenetres: 2, lits: 1 });
    expect(c.plein).toEqual(c.reste);
    const j = e.simulation!.personnes[0]!;
    expect(Math.hypot(c.x - j.x, c.y - j.y)).toBeLessThan(15);
    // Rien sous elle, ni sous son âne : ni eau, ni arbre, et c'est sa terre.
    const b = { x0: c.x + EMPRISE.caravane.x0, y0: c.y + EMPRISE.caravane.y0, x1: c.x + EMPRISE.caravane.x1, y1: c.y + EMPRISE.caravane.y1 };
    for (const [x, y] of [[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1], [c.x, c.y]] as const) expect(M.estAMoi(e, x, y)).toBe(true);
    expect(S.quantiteDe(e, 'bois')).toBe(43);
    expect(S.chantiers(e)).toEqual([]);
    expect(relue(e).simulation).toEqual(e.simulation);
    expect(relue(e).exterieurs).toEqual(e.exterieurs);
  });
  it('la maison conseillée est celle du lot, sans un seul matériau, montée en deux ou trois jours, lit compris', { timeout: 60_000 }, () => {
    const { e: e0, d } = avec();
    const m = S.maisonConseillee(e0);
    expect(m).toMatchObject({ l: 4, h: 3, fenetres: 2, materiaux: [] });
    expect(m.jours).toBeLessThan(3);
    expect(phrases(e0).some((p) => /Ta caravane porte une maison en pièces/.test(p))).toBe(true);
    let e = maison(e0, d);
    const h = e.maisons[0]!;
    const devis = S.devisTrace(e0, h)!;
    expect(devis.materiaux.every((x) => x.voulu < 0.01)).toBe(true);
    expect(devis.phrase).toBe('Pris dans la caravane : 14 m de mur, 12 m² de plancher, 12 m² de toit, la porte, 2 fenêtres.');
    expect(S.caravane(e)!.reste).toEqual({ murs: 2, plancher: 2, toit: 2, portes: 0, fenetres: 0, lits: 1 });
    e = ok(M.poserMeuble(e, { type: 'lit_planches', point: { x: d.x + 9, y: d.y + 9.6 } })).etat;
    const vues = new Set<string>();
    let toit = 0;
    for (let i = 0; i < 24 * 6 && S.chantiers(e).length; i++) {
      e = S.avancer(e, 1);
      const c = S.chantierDe(e, h.id);
      if (c) { vues.add(c.etape); expect(c.materiaux).toEqual([]); expect(c.avancement).toBeLessThanOrEqual(1); }
      if (!toit && S.estCouverte(e, h)) toit = M.jourDe(e);
    }
    expect(toit).toBeGreaterThan(0);
    expect(toit).toBeLessThan(3);
    expect(vues.size).toBeGreaterThan(5);
    expect(S.chantiers(e)).toEqual([]);
    expect(M.jourDe(e)).toBeLessThan(4.5);
    expect(S.faitDe(e, e.meubles[0]!.id)).toMatchObject({ offert: true });
    expect(S.caravane(e)!.reste.lits).toBe(0);
    expect(e.simulation!.bilan.utilise).toEqual({});
    expect(S.couchages(e)).toBe(1);
    expect(relue(e).simulation).toEqual(e.simulation);
    verifierComptes(e);
  });
  it('plus grande que le lot, elle ne demande des matériaux que pour ce qui dépasse', () => {
    const { e: e0, d } = avec();
    const e = maison(e0, d, 5, 4);
    const v = S.devisTrace(e0, e.maisons[0]!)!;
    expect(v.caravane).toEqual({ mur: 16, plancher: 14, toit: 14, porte: 1, fenetre: 2 });
    // 18 m de mur : deux de plus, à quatre bûches le mètre ; le toit et le plancher, six mètres carrés de plus ; le plancher se cheville, faute de clous.
    expect(v.materiaux.find((x) => x.ressource === 'pierre')!.voulu).toBeCloseTo(2, 5);
    expect(v.materiaux.find((x) => x.ressource === 'bois')!.voulu).toBeCloseTo(2 * 4 + 6 * 0.5 + 6 * 0.25, 5);
    expect(v.materiaux.find((x) => x.ressource === 'planches')!.voulu).toBeCloseTo(6 * 4, 5);
    expect(v.phrase).toMatch(/^Pris dans la caravane : 16 m de mur.*En plus : /);
    expect(S.devisChantier(e, e.maisons[0]!.id)!.materiaux.find((x) => x.ressource === 'pierre')!.voulu).toBeCloseTo(2, 5);
  });
  it('un autre matériau ne se prend pas dans la caravane', () => {
    const { e: e0, d } = avec();
    const r = ok(tracerPiece(e0, { x: d.x + 8, y: d.y + 8 }, { x: d.x + 12, y: d.y + 11 }, { mur: 'pierre', toit: 'chaume', sol: 'terre_battue' })).etat;
    expect(S.devisTrace(e0, r.maisons[0]!)!.caravane).toEqual({ toit: 12 });
  });
  it('effacer rend les pièces, bâties ou non, et jamais des bûches ; elles resservent', () => {
    const { e: e0, d } = avec();
    let e = jusqua(maison(e0, d), (x) => !S.chantiers(x).length && x.maisons.length > 0 && M.jourDe(x) > 1);
    e = ok(M.supprimerMaison(e, e.maisons[0]!.id)).etat;
    e = S.avancer(e, 12);
    expect(e.simulation!.bilan.rendu).toEqual({});
    expect(S.caravane(e)!.reste).toEqual(S.caravane(e0)!.plein);
    e = maison(e, d, 4, 3, { x: d.x + 14, y: d.y + 5 });
    expect(S.devisTrace(e, e.maisons[0]!)!.materiaux.every((x) => x.voulu < 0.01)).toBe(true);
    // Un lit effacé retourne aussi dans la caravane.
    const lit = ok(M.poserMeuble(e, { type: 'lit_planches', point: { x: d.x + 15, y: d.y + 6.6 } })).etat;
    const pose = S.avancer(lit, 1);
    expect(S.caravane(pose)!.reste.lits).toBe(0);
    const sans = S.avancer(ok(M.supprimerMeuble(pose, pose.meubles[0]!.id)).etat, 12);
    expect(S.caravane(sans)!.reste.lits).toBe(1);
    expect(sans.simulation!.bilan.rendu).toEqual({});
  });
  it('agrandir plus tard se sert de ce qui reste, sans refaire le reste', () => {
    const { e: e0, d } = avec();
    let e = jusqua(maison(e0, d, 3, 3), (x) => !S.chantiers(x).length && M.jourDe(x) > 1);
    expect(S.caravane(e)!.reste).toMatchObject({ murs: 4, plancher: 5, toit: 5 });
    e = ok(tracerPiece(e, { x: d.x + 11, y: d.y + 8 }, { x: d.x + 12, y: d.y + 11 }, { mur: 'bois', toit: 'chaume', sol: 'bois' })).etat;
    const v = S.chantierDe(S.avancer(e, 0.05), e.maisons[0]!.id)!;
    expect(v.transforme).toBe(true);
    expect(S.caravane(e)!.reste.murs).toBeLessThan(4);
  });
  it('au sec sous la bâche : elle garde la nourriture, pas le bois', () => {
    const { e } = avec();
    const s = S.stocks(e).find((x) => x.objetId === 'caravane')!;
    expect(s.capacite).toBe(60);
    const f = jours(e, 2);
    expect(S.stocks(f).find((x) => x.objetId === 'caravane')!.contenu.bois).toBeUndefined();
  });
  it('un pays d’avant la reçoit une seule fois à l’ouverture, s’il n’a pas de toit', () => {
    const { e: e0, d } = avec();
    const { caravane: _caravane, ...sans } = e0.simulation!;
    const ancien: EtatJeu = { ...e0, exterieurs: [], simulation: { ...sans, faits: [], stocks: sans.stocks.filter((x) => x.objetId !== 'caravane') } };
    const ouvert = ok(S.placerJoueur(ancien)).etat;
    expect(S.caravane(ouvert)!.reste).toEqual(S.caravane(e0)!.plein);
    expect(ok(S.placerJoueur(ouvert)).etat).toBe(ouvert);
    const toit = jusqua(maison(e0, d), (x) => S.estCouverte(x, x.maisons[0]!));
    const { caravane: _c, ...s2 } = toit.simulation!;
    expect(ok(S.placerJoueur({ ...toit, simulation: s2 })).etat.simulation!.caravane).toBeUndefined();
  });
  it('le temps se découpe et la partie se relit sans rien changer', () => {
    const { e: e0, d } = avec(2);
    const e = maison(e0, d, 5, 3);
    const grand = S.avancer(e, 40);
    let petit = e;
    for (let i = 0; i < 80; i++) petit = S.avancer(i % 17 === 5 ? relue(petit) : petit, 0.5);
    expect(petit.simulation).toEqual(grand.simulation);
    expect(MONTAGE).toBeLessThan(0.5);
  });
});

describe('ce qui vient de la caravane, et ce qui la dépasse', () => {
  const lit = { genre: 'meuble', type: 'lit_planches' } as const;
  it('tant qu’il en reste, la caravane donne : ni prix, ni métier ; ensuite, ce qu’il faut vraiment', () => {
    const { e, d } = avec();
    for (const o of [lit, { genre: 'porte', type: 'porte_planches' }, { genre: 'fenetre', type: 'volet_bois' }, { genre: 'sol', type: 'bois' }, { genre: 'toit', type: 'chaume' }, { genre: 'mur', type: 'bois' }] as const) {
      expect(S.faisable(e, o)).toMatchObject({ possible: true, note: 'Dans ta caravane, déjà fait.' });
      expect(S.devisOuvrage(e, o)).toMatchObject({ materiaux: [], caravane: 1, note: 'Dans ta caravane, déjà fait.' });
    }
    // Trois volets : deux viennent d'elle.
    const trois = S.devisOuvrage(e, { genre: 'fenetre', type: 'volet_bois' }, 3)!;
    expect(trois.caravane).toBe(2);
    expect(trois.materiaux.find((x) => x.ressource === 'bois')!.voulu).toBeCloseTo(2, 5);
    // Vingt mètres carrés de plancher : six à scier.
    expect(S.devisOuvrage(e, { genre: 'sol', type: 'bois' }, 20)!.sciage).toMatchObject({ planches: 24, bois: 16 });
    // Le lit posé, temps arrêté : il attend d'être porté, rien à fabriquer.
    const pose = ok(M.poserMeuble(e, { type: 'lit_planches', point: { x: d.x + 12, y: d.y + 12 } })).etat;
    expect(S.devisChantier(pose, pose.meubles[0]!.id)!.materiaux).toEqual([]);
    expect(S.faisable(pose, lit)).toMatchObject({ possible: false, alternative: { type: 'paillasse' } });
    // Un chantier neuf que l'écran imagine pour chiffrer : même réponse.
    const s = pose.simulation!;
    const imagine: EtatJeu = { ...pose, simulation: { ...s, chantiers: [{ id: pose.meubles[0]!.id, genre: 'meuble', etape: 'ouvrage', fait: 0, total: 0, apporte: {}, priorite: 2, x: 0, y: 0, soin: 0, heures: 0 }] } };
    expect(S.devisChantier(imagine, pose.meubles[0]!.id)!.materiaux).toEqual([]);
  });
  it('une fois la maison couverte, le jeu dit de poser le lit, et se tait ensuite', () => {
    const { e: e0, d } = avec();
    expect(S.alertes(e0).some((a) => a.id === 'poser_lit')).toBe(false);
    const e = jusqua(maison(e0, d), (x) => S.estCouverte(x, x.maisons[0]!));
    expect(S.alertes(e).find((a) => a.id === 'poser_lit')).toMatchObject({ phrase: 'Ta maison a un toit : pose ton lit, il t’attend tout monté dans ta caravane.', ou: { x: S.caravane(e)!.x } });
    const pose = ok(M.poserMeuble(e, { type: 'lit_planches', point: { x: d.x + 9, y: d.y + 9.6 } })).etat;
    expect(S.alertes(pose).some((a) => a.id === 'poser_lit')).toBe(false);
  });
  it('sous une halle seule, couverte, on dort comme dehors : le jeu ne dit pas que la maison a un toit', () => {
    const { e: e0, d } = avec();
    const [x, y] = [d.x + 8, d.y + 8];
    const coins = [[0, 0], [4, 0], [4, 3], [0, 3], [0, 0]].map(([a, b]) => ({ x: x + a!, y: y + b! }));
    let e = e0;
    for (let i = 1; i < coins.length; i++) e = ok(M.poserMur(e, coins[i - 1]!, coins[i]!, { genre: 'poteaux' })).etat;
    const h = e.maisons[0]!;
    expect([e.maisons.length, h.pieces.every((p) => M.estHalle(h, p.id))]).toEqual([1, true]);
    e = batiTout(e);
    expect(S.estCouverte(e, e.maisons[0]!)).toBe(true);
    expect(S.alertes(e).some((a) => a.id === 'poser_lit')).toBe(false);
  });
  it('un plancher plus grand que le lot : on scie, ou l’on change de sol d’un geste, et la maison se finit', { timeout: 60_000 }, () => {
    const { e: e0, d } = avec();
    const trace = maison(e0, d, 5, 3);
    const h = trace.maisons[0]!;
    // Avant même de bâtir, le conseil est là : il manque un mètre carré, quatre planches.
    expect(S.alternatives(trace, h.id)).toEqual([expect.objectContaining({ poste: 'sol', de: 'bois', vers: 'terre_battue', bloque: false, bouton: 'Mettre un sol en terre battue', phrase: 'Il reste 4 planches à scier, environ 1 jour : un sol en terre battue se fait sans planches.' })]);
    expect([S.solConseille(e0, 12), S.solConseille(e0, 15)]).toEqual(['bois', 'terre_battue']);
    const scie = jusqua(trace, (x) => !S.chantiers(x).length, 12);
    expect(S.chantiers(scie)).toEqual([]);
    expect(scie.simulation!.bilan.fabrique.planches).toBeGreaterThanOrEqual(4);
    expect(scie.maisons[0]!.pieces[0]!.sol).toBe('bois');
    verifierComptes(scie);
    const change = ok(S.choisirAlternative(trace, S.alternatives(trace, h.id)[0]!)).etat;
    expect(change.maisons[0]!.pieces.map((p) => p.sol)).toEqual(['terre_battue']);
    expect(S.alternatives(change, h.id)).toEqual([]);
    expect(S.caravane(change)!.reste.plancher).toBe(14);
    const fini = jusqua(change, (x) => !S.chantiers(x).length, 12);
    expect(S.chantiers(fini)).toEqual([]);
    expect(fini.simulation!.bilan.fabrique.planches).toBeUndefined();
    verifierComptes(fini);
  });
  it('un matériau hors de portée : la phrase nomme ce qu’on peut avoir, et le bouton le met', () => {
    const { e: e0, d } = avec();
    let e = ok(tracerPiece(e0, { x: d.x + 8, y: d.y + 8 }, { x: d.x + 12, y: d.y + 11 }, { mur: 'pierre', toit: 'tuiles', sol: 'paves' })).etat;
    e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: d.x + 10, y: d.y + 11 }, 1, undefined, 'porte_chene')).etat;
    e = ok(M.poserOuvertureAuPoint(e, 'fenetre', { x: d.x + 9, y: d.y + 8 }, 1, undefined, 'fenetre_croisillons')).etat;
    const l = S.alternatives(e, e.maisons[0]!.id);
    expect(l.map((a) => a.poste).sort()).toEqual(['fenetre', 'mur', 'porte', 'sol', 'toit']);
    expect(l.every((a) => a.bloque)).toBe(true);
    expect(l.find((a) => a.poste === 'mur')!.phrase).toBe('Il faut un maçon pour cet ouvrage : seul, choisis plutôt des murs de bois.');
    for (const a of l) e = ok(S.choisirAlternative(e, a)).etat;
    expect(S.alternatives(e, e.maisons[0]!.id)).toEqual([]);
    expect(S.devisTrace(e, e.maisons[0]!)!.materiaux.filter((x) => x.voulu > 0.01)).toEqual([]);
  });
});
