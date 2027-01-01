import { describe, expect, it } from 'vitest';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import type { EtatJeu } from '../../src/jeu/contrat';
import { domaine, familles, jusqua, quandIlsAttendent } from '../../src/jeu/banc/domaine';
import { auRang, regler } from '../../src/jeu/banc/village';
import { avecSim } from '../../src/jeu/banc/ferme';
import { ouvrir } from '../../src/simulation/monde';
import { prixLaissee, reprendre } from '../../src/simulation/village';
import { brancher } from './joueur';

/** LOUER ET VENDRE une terre peinte (étape 6 des zones). */
const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => { expect((r as { raison?: string }).raison ?? '').toBe(''); return r as Extract<T, { ok: true }>; };
const non = (r: S.ResultatTache): string => (r.ok ? 'accepté' : r.raison);
const carre = (x: number, y: number, l: number, h: number): { x: number; y: number }[] => Array.from({ length: l * h }, (_, i) => ({ x: x + (i % l), y: y + Math.floor(i / l) }));
brancher();
const d = domaine();
const arrivee = quandIlsAttendent(d.e);
/** Ils attendent, et rien ne traîne par terre. */
const attente = avecSim(arrivee, { stocks: arrivee.simulation!.stocks.filter((s) => s.genre !== 'sol') });
const famille = (e: EtatJeu): S.Famille => familles(e)[0]!;
const offre = (e: EtatJeu): S.VueFamille['offre'] => S.lireFamilles(e)!.familles[0]!.offre;
const peindre = (e: EtatJeu, sorte: 'louer' | 'vendre', cases: { x: number; y: number }[], prix?: number): EtatJeu => ok(S.peindreTerre(e, { sorte, cases, ...(prix !== undefined && { prix }) })).etat;
const zone = (e: EtatJeu, sorte = 'louer'): S.Zone => S.lesZones(e)!.find((z) => z.sorte === sorte)!;
const riche = (e: EtatJeu, bourse = 600): EtatJeu => avecSim(e, { familles: { ...e.simulation!.familles!, familles: familles(e).map((f) => ({ ...f, bourse })) } });
/** La maison vide et ses alentours. */
const autourDeLaVide = carre(d.o.x + 25, d.o.y + 1, 9, 8);
const pre = (l: number, h: number): { x: number; y: number }[] => carre(d.pre.x, d.pre.y, l, h);
const installee = (e: EtatJeu): EtatJeu => jusqua(e, (x) => !!famille(x).compte, 24 * 40);
const batir = (p: { x: number; y: number }) => (e: EtatJeu): EtatJeu => ok(M.poserExterieur(e, { type: 'puits', point: p })).etat;

describe('une famille prend une zone peinte', () => {
  it('sans zone, elle dit ce qu’il faut peindre ; avec une zone à son goût, ce qu’elle demande', () => {
    expect(offre(attente)).toEqual({ raison: expect.stringMatching(/Peins une zone à louer ou à vendre/) });
    const e = peindre(attente, 'louer', pre(12, 10), 80);
    expect(offre(e)).toMatchObject({ sorte: 'louer', prix: 80, surface: 120, maison: false });
    expect(non(S.accepterFamille(attente, famille(attente).id))).toMatch(/Peins d’abord/);
  });
  it('à louer : elle bâtit sur la forme peinte, la zone est prise, et personne d’autre n’y touche', () => {
    // Un L : le grand rectangle reçoit la maison, le bout qui dépasse reste à eux.
    const forme = [...carre(d.pre.x, d.pre.y, 9, 14), ...carre(d.pre.x + 9, d.pre.y, 6, 5)];
    const e = ok(S.accepterFamille(peindre(attente, 'louer', forme, 90), famille(attente).id)).etat;
    const f = famille(e);
    expect(f.terre).toMatchObject({ facon: 'loue', loyer: 90, parcelle: { x: d.pre.x, y: d.pre.y, l: 9, h: 14 } });
    expect(zone(e)).toMatchObject({ famille: f.id, leurMaison: true });
    expect(non(S.peindreTerre(e, { sorte: 'commune', cases: forme }))).toMatch(/louée|pas à toi/);
    expect(non(S.effacerTerre(e, zone(e).id))).toMatch(/louée/);
    // Dans leur jardin, hors du rectangle : rien ne se bâtit.
    expect(S.empieteChezEux(e, batir({ x: d.pre.x + 12, y: d.pre.y + 2 })(e))).toMatch(/tu ne peux rien y changer/);
    expect(S.empieteChezEux(e, batir({ x: d.pre.x + 25, y: d.pre.y + 2 })(e))).toBeNull();
    // Ni chemin, ni champ ; et toucher ce bout de jardin ouvre leur carte.
    const sol = ok(M.peindreSol(e, carre(2 * (d.pre.x + 11), 2 * (d.pre.y + 1), 2, 2), 'gravier')).etat;
    expect(S.empieteChezEux(e, sol)).toMatch(/tu ne peux rien y changer/);
    expect(S.familleEn(e, d.pre.x + 12.5, d.pre.y + 2.5)?.id).toBe(f.id);
    expect(S.lireFamilles(e)!.familles[0]!.terre).toBe(`Terre louée, ${forme.length} m²`);
  });
  it('une petite zone leur suffit : sept mètres sur sept ; plus étroit, personne ne vient', () => {
    const e = ok(S.accepterFamille(peindre(attente, 'louer', pre(7, 7)), famille(attente).id)).etat;
    expect(famille(e).terre!.parcelle).toMatchObject({ l: 7, h: 7 });
    expect(offre(peindre(attente, 'louer', pre(16, 6)))).toEqual({ raison: expect.stringMatching(/7 m sur 7/) });
  });
  it('une zone immense : la maison et sa clôture gardent une taille de famille, le reste est à eux', () => {
    const e = ok(S.accepterFamille(peindre(attente, 'louer', carre(d.pre.x, d.pre.y + 6, 30, 14)), famille(attente).id)).etat;
    const p = famille(e).terre!.parcelle!;
    expect(p.l * p.h).toBeLessThanOrEqual(famille(e).surface * 2);
    expect(S.empieteChezEux(e, batir({ x: d.pre.x + 29, y: d.pre.y + 19 })(e))).toMatch(/ont bâti ici/);
  });
  it('à vendre : le tiers tout de suite, au prix du joueur ; trop cher, ils le disent', () => {
    const e0 = riche(peindre(attente, 'vendre', pre(12, 10)));
    const { conseille, auPlus } = S.conseilPrix(e0, 'vendre', zone(e0, 'vendre').masque);
    expect(auPlus).toBeGreaterThan(conseille);
    const e1 = riche(peindre(attente, 'vendre', pre(12, 10), auPlus));
    const e = ok(S.accepterFamille(e1, famille(e1).id)).etat;
    expect(famille(e).terre).toMatchObject({ facon: 'vendue', prix: auPlus });
    expect(e.simulation!.pieces - e1.simulation!.pieces).toBe(famille(e1).bourse - famille(e).bourse);
    expect(zone(e, 'vendre').famille).toBe(famille(e).id);
    expect(offre(riche(peindre(attente, 'vendre', pre(12, 10), auPlus + 1)))).toEqual({ raison: 'Le prix est trop haut.' });
    expect(offre(riche(peindre(attente, 'vendre', pre(12, 10), auPlus), 10))).toEqual({ raison: expect.stringMatching(/le tiers du prix/) });
    expect(offre(peindre(attente, 'louer', pre(12, 10), 900))).toEqual({ raison: 'Le loyer est trop haut pour eux.' });
  });
  it('ma maison est dans la zone : ils y vivent, sans rien bâtir', () => {
    const e = ok(S.accepterFamille(peindre(attente, 'louer', autourDeLaVide, 100), famille(attente).id)).etat;
    expect(famille(e).terre).toMatchObject({ facon: 'maison', maisonId: d.vide, loyer: 100 });
    expect(zone(e).leurMaison).toBeUndefined();
  });
  it('ce qui est à moi ne se donne pas avec la terre', () => {
    const dit = (sorte: 'louer' | 'vendre', cases: { x: number; y: number }[], e = attente): unknown => (offre(peindre(e, sorte, cases)) as { raison: string }).raison;
    expect(dit('louer', carre(d.o.x + 1, d.o.y + 1, 9, 8))).toMatch(/C’est là que tu dors/);
    expect(dit('louer', carre(d.o.x + 25, d.o.y + 1, 4, 8))).toMatch(/à moitié/);
    const garni = avecSim(attente, { stocks: [...attente.simulation!.stocks, { id: 'sol-950', genre: 'sol', x: d.pre.x + 3, y: d.pre.y + 3, contenu: { pain: 5 } }] });
    expect(dit('louer', pre(12, 10), garni)).toMatch(/affaires/);
  });
  it('sans zones peintes dans le pays, rien ne change : la parcelle se trace à la main', () => {
    const { terres: _t, ...sim } = attente.simulation!;
    const e = { ...attente, simulation: sim } as EtatJeu;
    expect(offre(e)).toBeUndefined();
    const q = ok(S.installerFamille(e, famille(e).id, 'loue', { x: d.pre.x, y: d.pre.y, l: 14, h: 12 })).etat;
    expect(famille(q).terre!.loyer).toBeUndefined();
  });
  it('une famille d’avant les zones garde sa parcelle : rien ne se peint dessus, rien ne lui est pris', () => {
    const e = ok(S.installerFamille(riche(attente), famille(attente).id, 'vendue', { x: d.pre.x, y: d.pre.y, l: 14, h: 12 }));
    const q = S.avancer(e.etat, 3);
    expect(S.lesZones(q)!.some((z) => z.famille)).toBe(false);
    const r = ok(S.peindreTerre(q, { sorte: 'louer', cases: pre(20, 12) })).etat;
    expect(M.surfaceTerrain).toBeDefined();
    expect(zone(r).masque.lignes[d.pre.y]).toEqual([d.pre.x + 14, d.pre.x + 20]);
    expect(S.lireFamilles(q)!.familles[0]!.rachat).toBeUndefined();
  });
});

describe('chez eux, ensuite', () => {
  const louee = installee(ok(S.accepterFamille(peindre(attente, 'louer', autourDeLaVide, 100), famille(attente).id)).etat);
  it('louée dans ma maison : je change les murs, jamais leurs meubles', () => {
    const lit = louee.meubles.find((m) => m.maisonId === d.vide)!;
    expect(S.empieteChezEux(louee, { ...louee, meubles: louee.meubles.filter((m) => m !== lit) })).toMatch(/pas les meubles/);
    expect(S.empieteChezEux(louee, { ...louee, meubles: louee.meubles.map((m) => (m === lit ? { ...m, x: m.x + 0.2 } : m)) })).toMatch(/pas les meubles/);
    const perce = ok(M.poserOuvertureAuPoint(louee, 'fenetre', { x: d.o.x + 26, y: d.o.y + 4.5 }, 1)).etat;
    expect(S.empieteChezEux(louee, perce)).toBeNull();
    expect(S.empieteChezEux(louee, batir({ x: d.o.x + 33, y: d.o.y + 7 })(louee))).toMatch(/affaires/);
    expect(S.allerA(louee, { x: d.o.x + 29, y: d.o.y + 4 }).ok).toBe(true);
  });
  it('le loyer convenu est celui qu’ils paient, à l’année', () => {
    const e = auRang(regler(louee, { libre: 0, depuis: 0 }), 2, 6);
    const c = S.lireFamilles(e)!.familles[0]!;
    expect(c.loyer).toBe(100);
    expect(Math.abs(c.compte!.parAn - 100)).toBeLessThanOrEqual(1);
    // Et la page Impôts n'y change rien.
    const q = ok(S.reglerImpots(e, { loyer: 40 })).etat;
    expect(Math.abs(S.lireFamilles(q)!.familles[0]!.compte!.parAn - 100)).toBeLessThanOrEqual(1);
  });
  it('partie, elle libère la zone, qui reste à louer', () => {
    const e = regler(louee, { part: { pas: louee.simulation!.pas, cause: 'renvoi' } });
    const q = jusqua(e, (x) => !familles(x).some((f) => f.terre), 48);
    const r = S.avancer(q, 1);
    expect(zone(r)).toMatchObject({ sorte: 'louer', prix: 100 });
    expect(zone(r).famille).toBeUndefined();
  });
  it('tout se relit : loyer, zone prise, refus', () => {
    const r = M.deserialiser(M.serialiser(louee));
    expect(r.ok && familles(r.etat)[0]!.terre).toEqual(famille(louee).terre);
    expect(r.ok && r.etat.simulation!.terres).toEqual(louee.simulation!.terres);
  });
});

describe('racheter une terre vendue', () => {
  const vendre = (cases: { x: number; y: number }[]): EtatJeu => { const e = riche(peindre(attente, 'vendre', cases)); return installee(ok(S.accepterFamille(e, famille(e).id)).etat); };
  const rachat = (e: EtatJeu): S.VueRachat => S.lireFamilles(e)!.familles[0]!.rachat!;
  const batie = vendre(pre(12, 10));
  it('vendue : rien à y changer', () => {
    expect(S.empieteChezEux(batie, batir({ x: d.pre.x + 11, y: d.pre.y + 9 })(batie))).toMatch(/C’est la terre|aux/);
  });
  it('moins que le prix conseillé : ils refusent, et s’en souviennent douze jours', () => {
    const v = rachat(batie);
    const e = ok(S.racheterTerre(batie, famille(batie).id, v.conseille - 1)).etat;
    expect(e.simulation!.pieces).toBe(batie.simulation!.pieces);
    expect(rachat(e).attendre).toBe(12);
    expect(non(S.racheterTerre(e, famille(e).id, 9999999))).toMatch(/Il te manque|redemande/);
    expect(non(S.racheterTerre(e, famille(e).id, v.conseille))).toMatch(/redemande dans 12 jours/);
  });
  it('au prix conseillé : la terre et leur maison sont à moi, ils s’en vont, et ce qu’ils devaient est retiré', () => {
    const v = rachat(batie);
    const r = ok(S.racheterTerre(batie, famille(batie).id, v.conseille));
    const e = r.etat;
    expect(batie.simulation!.pieces - e.simulation!.pieces).toBe(Math.max(0, v.conseille - v.du));
    expect(e.maisons.length).toBe(batie.maisons.length + 1);
    expect(famille(e)).toMatchObject({ etape: 'repart' });
    expect(famille(e).terre).toBeUndefined();
    expect(e.simulation!.familles!.laissees ?? []).toEqual([]);
    expect(zone(e, 'vendre').famille).toBeUndefined();
    expect(e.simulation!.familles!.village!.reputation).toBe(batie.simulation!.familles!.village!.reputation);
    expect(S.empieteChezEux(e, batir({ x: d.pre.x + 11, y: d.pre.y + 9 })(e))).toBeNull();
    S.avancer(e, 30);
  });
  it('vendue au plus cher puis rachetée aussitôt, comptant ou à crédit : pas une pièce de gagnée', () => {
    const { auPlus } = S.conseilPrix(attente, 'vendre', zone(peindre(attente, 'vendre', autourDeLaVide), 'vendre').masque);
    for (const bourse of [Math.ceil(auPlus / 3) + 20, 9000]) {
      const avant = riche(peindre(attente, 'vendre', autourDeLaVide, auPlus), bourse);
      const pris = ok(S.accepterFamille(avant, famille(avant).id)).etat;
      const recu = pris.simulation!.pieces - avant.simulation!.pieces;
      const e = avecSim(installee(pris), { pieces: 99999 });
      const q = ok(S.racheterTerre(e, famille(e).id, rachat(e).conseille)).etat;
      expect(recu + (famille(pris).terre!.du ?? 0)).toBe(auPlus);
      expect(99999 - q.simulation!.pieces + Math.ceil(famille(e).terre!.du ?? 0)).toBeGreaterThanOrEqual(auPlus);
    }
  });
  it('partie d’elle-même, sa maison ne se reprend pas au rabais : pas de gain à la faire fuir', () => {
    const { auPlus } = S.conseilPrix(attente, 'vendre', zone(peindre(attente, 'vendre', autourDeLaVide), 'vendre').masque);
    const avant = riche(peindre(attente, 'vendre', autourDeLaVide, auPlus), 9000);
    const e = installee(ok(S.accepterFamille(avant, famille(avant).id)).etat);
    // Chassée par l'impôt, au rang 5, elle part ainsi ; ici, le départ est noté à la main, sans retour possible.
    const q = jusqua(regler(e, { part: { pas: e.simulation!.pas, cause: 'renvoi' } }), (x) => !!x.simulation!.familles!.laissees?.length, 24 * 20);
    const l = S.lireFamilles(q)!.laissees[0]!;
    expect(l.prix).toBe(auPlus);
    // Attendre qu'elle s'abîme n'y change rien.
    expect(S.lireFamilles({ ...q, simulation: { ...q.simulation!, pas: q.simulation!.pas + 48 * 1440 } })!.laissees[0]!.prix).toBe(auPlus);
    // Une autre famille la reprend, puis s'en va : le prix reste attaché à la maison.
    const m = ouvrir(q);
    const autre = { ...famille(e), id: 'famille-77', numero: 77, nom: 'Picard', bourse: 50 };
    const chezPicard = reprendre(m, autre, q.simulation!.familles!.laissees![0]!, { x: d.pre.x, y: d.pre.y })!;
    expect(chezPicard.terre).toMatchObject({ convenu: auPlus });
    expect(chezPicard.terre!.prix).toBeUndefined();
    expect(prixLaissee(q, { ...q.simulation!.familles!.laissees![0]!, terre: chezPicard.terre! })).toBe(auPlus);
    const r = M.deserialiser(M.serialiser(q));
    expect(r.ok && S.lireFamilles(r.etat)!.laissees[0]!.prix).toBe(l.prix);
  });
  it('un meuble choisi, pas encore posé : la maison ne se donne pas ; enlevé, elle se donne aussitôt', () => {
    const e = riche(peindre(attente, 'louer', autourDeLaVide, 80));
    const h = e.maisons.find((x) => x.id === d.vide)!;
    const avec = ok(M.poserMeuble(e, { type: 'coffre', point: { x: h.x + 1, y: h.y + 1.5 } })).etat as EtatJeu;
    expect(non(S.accepterFamille(avec, famille(avec).id))).toMatch(/meuble n’y est pas encore posé/);
    expect(S.accepterFamille({ ...avec, meubles: e.meubles }, famille(avec).id).ok).toBe(true);
  });
  it('louée avec ma maison : elle ne s’enlève pas tant qu’ils y vivent', () => {
    const e = riche(peindre(attente, 'louer', autourDeLaVide, 80));
    const l = installee(ok(S.accepterFamille(e, famille(e).id)).etat);
    expect(S.empieteChezEux(l, { ...l, maisons: l.maisons.filter((h) => h.id !== famille(l).terre!.maisonId) })).toMatch(/vivent|maison/);
  });
  it('ma maison vendue : je n’y entre plus ; rachetée, elle est de nouveau à moi', () => {
    const e = vendre(autourDeLaVide);
    expect(non(S.allerA(e, { x: d.o.x + 29, y: d.o.y + 4 }) as S.ResultatTache)).toMatch(/on n’entre pas/);
    expect(S.allerA(e, { x: d.o.x + 33, y: d.o.y + 8 }).ok).toBe(true);
    const q = ok(S.racheterTerre(avecSim(e, { pieces: 99999 }), famille(e).id, rachat(e).conseille)).etat;
    expect(q.maisons.length).toBe(e.maisons.length);
    expect(S.allerA(q, { x: d.o.x + 29, y: d.o.y + 4 }).ok).toBe(true);
  });
});
