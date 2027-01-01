import { describe, expect, it } from 'vitest';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import type { EtatJeu } from '../../src/jeu/contrat';
import { domaine, familles, jusqua, quandIlsAttendent } from '../../src/jeu/banc/domaine';
import { auRang, regler } from '../../src/jeu/banc/village';
import { avecSim } from '../../src/jeu/banc/ferme';
import { ouvrir } from '../../src/simulation/monde';
import { perteDuToit } from '../../src/simulation/avoir';
import { partirDIci, prixLaissee, reprendre } from '../../src/simulation/village';
import { JOURS_SAISON } from '../../src/carte/contrat';
import { brancher } from './joueur';
import { verifierLeVillage } from './comptes';
import { chanceDeLoyer, chanceDeVente, loyerAuPlus } from '../../src/simulation/acceptation';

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
    const cher = riche(peindre(attente, 'vendre', pre(12, 10), auPlus * 3), 9000);
    expect(offre(cher)).toMatchObject({ chance: 0, non: 'Le prix est trop haut.' });
    expect(non(S.accepterFamille(cher, famille(cher).id))).toBe('Le prix est trop haut.');
    expect(offre(riche(peindre(attente, 'vendre', pre(12, 10), auPlus), 10))).toMatchObject({ chance: 0, non: expect.stringMatching(/le tiers du prix/) });
    expect(offre(peindre(attente, 'louer', pre(12, 10), 900))).toMatchObject({ chance: 0, non: 'Le loyer est trop haut pour eux.' });
  });
  it('repeindre la même zone ne rejoue pas le sort', () => {
    const e = peindre(attente, 'louer', pre(12, 10), 200);
    const part = (x: EtatJeu): boolean => { const q = ok(S.accepterFamille(x, famille(x).id)).etat; return !familles(q)[0]?.terre; };
    const reponses = new Set<string>();
    for (let n = 1; n <= 24; n++) {
      const un = (x: EtatJeu): EtatJeu => avecSim(x, { familles: { ...x.simulation!.familles!, familles: familles(x).map((f) => ({ ...f, numero: n })) } });
      let encore = un(e);
      for (let k = 0; k < 3; k++) encore = peindre(ok(S.effacerTerre(encore, zone(encore).id)).etat, 'louer', pre(12, 10), 200);
      expect(zone(encore).id).not.toBe(zone(e).id);
      expect(part(encore), `famille ${n}`).toBe(part(un(e)));
      reponses.add(String(part(encore)));
    }
    expect(reponses.size).toBe(2);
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
  it('moins que ce qu’ils ont payé : ils refusent toujours, et s’en souviennent douze jours', () => {
    const v = rachat(batie);
    expect([v.plancher - 1, v.plancher, v.conseille].map((n) => S.chanceDeRachat(n, v)).map((x, k, l) => x >= (l[k - 1] ?? 0))).toEqual([true, true, true]);
    const e = ok(S.racheterTerre(batie, famille(batie).id, v.plancher - 1)).etat;
    expect(e.simulation!.pieces).toBe(batie.simulation!.pieces);
    expect(famille(e).terre!.facon).toBe('vendue');
    expect(rachat(e).attendre).toBe(12);
    expect(non(S.racheterTerre(avecSim(e, { pieces: 99999 }), famille(e).id, 20000))).toMatch(/redemande dans 12 jours/);
  });
  it('ils acceptent : la terre et leur maison sont à moi, ils restent et me louent, et ce qu’ils devaient est retiré', () => {
    const v = rachat(batie);
    const e = ok(S.racheterTerre(batie, famille(batie).id, v.conseille * 2)).etat;
    const paye = v.conseille * 2 - v.du;
    expect(batie.simulation!.pieces - e.simulation!.pieces).toBe(paye);
    expect(famille(e).bourse - famille(batie).bourse).toBe(paye);
    expect(e.maisons.length).toBe(batie.maisons.length + 1);
    const maisonId = e.maisons.at(-1)!.id;
    expect(famille(e)).toMatchObject({ etape: 'installee', terre: { facon: 'maison', maisonId, loyer: v.loyer } });
    expect([famille(e).maison, famille(e).terre!.vendue, famille(e).terre!.du, famille(e).terre!.convenu]).toEqual([undefined, undefined, undefined, undefined]);
    expect(e.simulation!.familles!.laissees ?? []).toEqual([]);
    expect(zone(e)).toMatchObject({ sorte: 'louer', famille: famille(e).id, prix: v.loyer });
    expect(zone(e).leurMaison).toBeUndefined();
    expect(S.lesZones(e)!.some((z) => z.sorte === 'vendre')).toBe(false);
    expect(S.lireFamilles(e)!.familles[0]!.rachat).toBeUndefined();
    // Je change les murs, pas leurs affaires ; et la vie continue, comptes justes.
    expect(S.empieteChezEux(e, batir({ x: d.pre.x + 11, y: d.pre.y + 9 })(e))).toMatch(/affaires/);
    verifierLeVillage(batie, e, 'rachat', 'racheter');
    let q = e;
    for (let k = 0; k < 20; k++) { const avant = q; q = S.avancer(q, 24); verifierLeVillage(avant, q, `jour ${k}`, null); }
    expect(famille(q).etape).toBe('installee');
    expect(famille(q).compte!.part).toBeUndefined();
    const lu = M.deserialiser(M.serialiser(q));
    expect(lu.ok && familles(lu.etat)[0]!.terre).toEqual(famille(q).terre);
    // Libre, la maison se loue à une autre.
    const parti = S.avancer(jusqua(regler(q, { part: { pas: q.simulation!.pas, cause: 'renvoi' } }), (x) => !familles(x).some((y) => y.terre), 48), 1);
    expect(parti.simulation!.familles!.laissees ?? []).toEqual([]);
    expect(zone(parti).famille).toBeUndefined();
  });
  it('vendues avant les zones, à la main : la parcelle, et ma maison, se rachètent aussi', () => {
    for (const poser of [(e: EtatJeu) => S.installerFamille(e, famille(e).id, 'vendue', { x: d.pre.x, y: d.pre.y, l: 14, h: 12 }), (e: EtatJeu) => S.logerFamille(e, famille(e).id, d.vide, true)]) {
      const e = avecSim(installee(ok(poser(riche(attente, 2000))).etat), { pieces: 99999 });
      const v = rachat(e);
      expect(v.conseille).toBeGreaterThanOrEqual(v.plancher);
      const q = ok(S.racheterTerre(e, famille(e).id, v.conseille * 2)).etat;
      expect(famille(q).terre).toMatchObject({ facon: 'maison', loyer: v.loyer });
      expect(zone(q)).toMatchObject({ famille: famille(q).id });
      verifierLeVillage(e, q, 'rachat', 'racheter');
      S.avancer(q, 30);
    }
  });
  it('vendue au plus cher puis rachetée aussitôt, comptant ou à crédit : pas une pièce de gagnée', () => {
    const { auPlus } = S.conseilPrix(attente, 'vendre', zone(peindre(attente, 'vendre', autourDeLaVide), 'vendre').masque);
    for (const bourse of [Math.ceil(auPlus / 3) + 20, 9000]) {
      const avant = riche(peindre(attente, 'vendre', autourDeLaVide, auPlus), bourse);
      const pris = ok(S.accepterFamille(avant, famille(avant).id)).etat;
      const recu = pris.simulation!.pieces - avant.simulation!.pieces;
      const e = avecSim(installee(pris), { pieces: 99999 });
      // Assez haut pour qu'ils disent oui, et jamais au-dessous de ce qu'ils ont payé.
      expect(rachat(e).plancher).toBeGreaterThanOrEqual(auPlus);
      const q = ok(S.racheterTerre(e, famille(e).id, rachat(e).conseille)).etat;
      expect(famille(q).terre!.facon).toBe('maison');
      expect(famille(q).terre!.vendue).toBeUndefined();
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

describe('la jauge d’acceptation', () => {
  const modeste = { gains: 900, aisance: 1 };
  const aisee = { gains: 1310, aisance: 3 };
  it('les repères : presque toujours au prix conseillé, une fois sur dix à la limite, jamais au-delà ; les plus aisés supportent plus', () => {
    expect([90, 225, 260].map((n) => Math.round(100 * chanceDeLoyer(n, modeste)))).toEqual([95, 10, 0]);
    expect(chanceDeLoyer(225, aisee)).toBeGreaterThan(0.8);
    expect([1000, 1300, 1400].map((n) => Math.round(100 * chanceDeVente(n, 1000, 1)))).toEqual([90, 10, 0]);
    expect(chanceDeVente(1300, 1000, 3)).toBeGreaterThan(0.3);
    for (const x of [modeste, aisee]) for (let n = 1; n < 600; n++) expect(chanceDeLoyer(n + 1, x)).toBeLessThanOrEqual(chanceDeLoyer(n, x));
  });
  /** Ce que répond cette famille à chaque loyer. */
  const repond = (e: EtatJeu, prix: number): boolean | null => { const r = S.accepterFamille(e, famille(e).id, { prix }); return r.ok ? !!famille(r.etat).terre : null; };
  it('le sort est écrit d’avance : un seul seuil, le même après rechargement ; refusé, ils reprennent la route et la zone reste libre', () => {
    const e = peindre(attente, 'louer', pre(12, 10));
    const o = offre(e) as S.OffreDeZone;
    const reponses = Array.from({ length: Math.floor((o.max - 1) / 10) }, (_, i) => repond(e, 1 + i * 10));
    const n = reponses.indexOf(false);
    expect(n).toBeGreaterThan(0);
    expect(reponses.slice(n).every((x) => x !== true)).toBe(true);
    const lu = M.deserialiser(M.serialiser(e));
    expect(lu.ok && repond(lu.etat, 1 + n * 10)).toBe(false);
    const parti = ok(S.accepterFamille(e, famille(e).id, { prix: 1 + n * 10 }));
    expect(parti.avis).toMatch(/reprennent la route : ce loyer est trop haut/);
    expect(famille(parti.etat).etape).toBe('repart');
    expect(zone(parti.etat).famille).toBeUndefined();
    expect(non(S.accepterFamille(e, famille(e).id, { prix: 0 }))).toMatch(/Choisis un prix/);
  });
  it('une autre zone, à un autre prix : c’est elle qu’ils prennent', () => {
    const e = peindre(peindre(attente, 'louer', pre(12, 10), 90), 'louer', autourDeLaVide, 90);
    const o = offre(e) as S.OffreDeZone;
    expect(o.zones).toHaveLength(2);
    const autre = S.offreProposee(e, famille(e).id, { zoneId: o.zones[1]!, prix: 60 })!;
    expect(autre).toMatchObject({ zoneId: o.zones[1], prix: 60 });
    expect(autre.chance).toBeGreaterThan(o.chance);
    const q = ok(S.accepterFamille(e, famille(e).id, { zoneId: o.zones[1]!, prix: 5 })).etat;
    expect(S.lesZones(q)!.find((z) => z.famille === famille(q).id)).toMatchObject({ id: o.zones[1], prix: 5 });
    expect(non(S.accepterFamille(e, famille(e).id, { zoneId: 'terre-x' }))).toMatch(/plus libre/);
  });
  it('changer le loyer : baisser passe toujours, monter une fois par saison ; refusé, ils s’en vont et le pays en parle', () => {
    const louee = installee(ok(S.accepterFamille(peindre(attente, 'louer', autourDeLaVide, 60), famille(attente).id)).etat);
    const { id } = famille(louee);
    const bail = (e: EtatJeu): S.VueLoyer => S.lireFamilles(e)!.familles[0]!.bail!;
    expect(bail(louee)).toMatchObject({ actuel: 60, monte: false });
    const monte = ok(S.changerLoyer(louee, id, 62)).etat;
    expect(famille(monte).terre).toMatchObject({ loyer: 62 });
    expect(zone(monte).prix).toBe(62);
    expect(non(S.changerLoyer(monte, id, 64))).toMatch(/cette saison/);
    // Baisser puis remonter ne donne pas une hausse de plus.
    const baisse = ok(S.changerLoyer(monte, id, 20)).etat;
    expect(non(S.changerLoyer(baisse, id, 30))).toMatch(/cette saison/);
    expect(baisse.simulation!.pieces).toBe(louee.simulation!.pieces);
    const lu = M.deserialiser(M.serialiser(baisse));
    expect(lu.ok && familles(lu.etat)[0]!.terre).toEqual(famille(baisse).terre);
    expect(bail(S.avancer(baisse, 24 * 15)).monte).toBe(false);
    const trop = ok(S.changerLoyer(louee, id, loyerAuPlus(bail(louee).moyens)));
    expect(trop.avis).toMatch(/à la fin de la saison/);
    // Ils restent, à l'ancien loyer, jusqu'au premier matin de la saison d'après ; rien ne s'y rejoue.
    expect(famille(trop.etat)).toMatchObject({ etape: 'installee', terre: { loyer: 60 }, compte: { part: { cause: 'loyer' } } });
    expect(non(S.changerLoyer(trop.etat, id, 40))).toMatch(/s’en vont déjà/);
    // Renvoyés, un loyer impossible ne les fait pas partir plus tôt.
    expect(non(S.changerLoyer(ok(S.renvoyerFamille(louee, id)).etat, id, loyerAuPlus(bail(louee).moyens)))).toMatch(/déjà dit de partir/);
    const jours = JOURS_SAISON[M.climatDe(trop.etat).saison] - M.climatDe(trop.etat).jourDeSaison;
    const veille = S.avancer(trop.etat, jours * 24);
    expect(M.climatDe(veille).saison).toBe(M.climatDe(trop.etat).saison);
    expect(famille(veille).terre).toBeDefined();
    const parti = S.avancer(veille, 24 + 8);
    expect(M.climatDe(parti).saison).not.toBe(M.climatDe(veille).saison);
    expect(familles(parti).some((f) => f.id === id && f.etape === 'installee')).toBe(false);
    const v = (e: EtatJeu): S.EtatVillage => e.simulation!.familles!.village!;
    expect(v(trop.etat).estime).toBeLessThan(v(louee).estime);
    expect(v(trop.etat).reputation).toBeLessThan(v(louee).reputation);
    expect(S.lireFamilles(installee(ok(S.accepterFamille(riche(peindre(attente, 'vendre', pre(12, 10))), famille(attente).id)).etat))!.familles[0]!.bail).toBeUndefined();
  });
  it('chassée, elle emporte ses biens ; sa maison reste, abîmée ou mise à terre ; l’estime perd 9 points', () => {
    const batie = installee(ok(S.accepterFamille(peindre(attente, 'louer', pre(12, 10), 60), famille(attente).id)).etat);
    expect(famille(batie).meubles!.length).toBeGreaterThan(0);
    const vus = new Map<string, number>();
    for (let n = 1; n <= 60; n++) {
      const e = avecSim(batie, { familles: { ...batie.simulation!.familles!, familles: familles(batie).map((f) => ({ ...f, numero: n })) } });
      const chasser = (): EtatJeu => { const m = ouvrir(e); partirDIci(m, familles(e)[0] as never, 'loyer'); return { ...m.etat, simulation: m.sim as never }; };
      const q = chasser();
      const l = q.simulation!.familles!.laissees?.[0];
      const dit = q.simulation!.familles!.village!.partis!.at(-1)!.maison ?? 'intacte';
      vus.set(dit, (vus.get(dit) ?? 0) + 1);
      // Le sort est écrit : recharger n'y change rien.
      expect(chasser().simulation!.familles!.village!.partis).toEqual(q.simulation!.familles!.village!.partis);
      if (dit === 'a_terre') { expect(l).toBeUndefined(); continue; }
      expect(l!.meubles).toEqual([]);
      expect(l!.abimee).toBe(dit === 'abimee' ? 0.5 : undefined);
      const lu = M.deserialiser(M.serialiser(q));
      expect(lu.ok && lu.etat.simulation!.familles!.laissees![0]!.abimee).toBe(l!.abimee);
    }
    expect([...vus.keys()].sort()).toEqual(['a_terre', 'abimee', 'intacte']);
    expect(vus.get('intacte')!).toBeGreaterThan(vus.get('a_terre')!);
    const { id } = famille(batie);
    const avant = batie.simulation!.familles!.village?.estime ?? 50;
    const trop = ok(S.changerLoyer(batie, id, S.lireFamilles(batie)!.familles[0]!.bail!.max)).etat;
    expect(trop.simulation!.familles!.village!.estime).toBeCloseTo(avant - 9, 6);
    // Une seule fois : on ne renvoie pas ceux qui s'en vont déjà.
    expect(non(S.renvoyerFamille(trop, id))).toMatch(/s’en vont déjà/);
    expect(S.lireFamilles(trop)!.familles[0]!.compte!.renvoyable).toBe(false);
  });
  it('partie à cause des impôts, sa maison est toujours en mauvais état, et se rachète à son plein prix', () => {
    const batie = installee(ok(S.accepterFamille(peindre(attente, 'louer', pre(12, 10), 60), famille(attente).id)).etat);
    for (let n = 1; n <= 12; n++) {
      const m = ouvrir(batie);
      partirDIci(m, { ...famille(batie), numero: n } as never, 'impots');
      expect(m.sim.familles!.laissees![0]).toMatchObject({ chassee: true, abimee: 0.5 });
    }
  });
  it('ta maison vendue à crédit : on ne rachète que la part qu’ils avaient payée', () => {
    const avant = riche(peindre(attente, 'vendre', autourDeLaVide, 800), 9000);
    const e = installee(ok(S.accepterFamille(avant, famille(avant).id)).etat);
    const prix = (du: number): number => {
      const m = ouvrir(e);
      partirDIci(m, { ...famille(e), terre: { ...famille(e).terre!, prix: 800, convenu: 800, du } } as never, 'impots');
      const q = { ...m.etat, simulation: m.sim as never } as EtatJeu;
      const l = q.simulation!.familles!.laissees!.at(-1)!;
      const lu = M.deserialiser(M.serialiser(q));
      expect(lu.ok && lu.etat.simulation!.familles!.laissees!.at(-1)!.payee).toBe(l.payee);
      return prixLaissee(q, l);
    };
    const [tout, moitie] = [prix(0), prix(400)];
    expect(tout).toBeGreaterThanOrEqual(800);
    expect(moitie).toBeGreaterThanOrEqual(400);
    expect(moitie).toBeLessThanOrEqual(Math.ceil(tout / 2));
  });
  it('abîmée, elle se rachète à son plein prix, moins ce que son toit a perdu', () => {
    const batie = installee(ok(S.accepterFamille(peindre(attente, 'louer', pre(12, 10), 60), famille(attente).id)).etat);
    const m = ouvrir(batie);
    for (let n = 1; !m.sim.familles!.laissees?.length || m.sim.familles!.laissees[0]!.abimee === undefined; n++) { m.sim.familles = { ...batie.simulation!.familles!, laissees: [] }; partirDIci(m, { ...famille(batie), numero: n } as never, 'loyer'); }
    const { abimee, ...intacte } = m.sim.familles!.laissees[0]!;
    const e = { ...m.etat, simulation: m.sim as never } as EtatJeu;
    const [moins, perdu] = [prixLaissee(e, intacte) - prixLaissee(e, { ...intacte, abimee: abimee! }), perteDuToit(intacte.maison, 1, abimee!)];
    // À son plein prix : ce que le toit a perdu s'en retire, rien de plus ; et deux fois ce qu'en demanderait une famille partie d'elle-même.
    expect(Math.abs(moins - perdu)).toBeLessThanOrEqual(1);
    const { chassee, ...partie } = intacte;
    expect(chassee).toBe(true);
    expect(Math.abs(prixLaissee(e, intacte) - 2 * prixLaissee(e, partie))).toBeLessThanOrEqual(1);
    const lu = M.deserialiser(M.serialiser(e));
    expect(lu.ok && lu.etat.simulation!.familles!.laissees![0]!.chassee).toBe(true);
    // Racheter puis revendre ne rapporte plus : elle ne vaut pas plus que ce qu'on la paie, sa terre est déjà au joueur.
    const unAn = { ...e, simulation: { ...e.simulation!, pas: e.simulation!.pas + 48 * 1440 } };
    expect(prixLaissee(unAn, intacte)).toBeGreaterThan(prixLaissee(unAn, partie) * 2);
  });
  it('un loyer haut, mais accepté, ne fâche pas une famille aisée', () => {
    const e0 = peindre(attente, 'louer', autourDeLaVide, 60);
    const e1 = avecSim(e0, { familles: { ...e0.simulation!.familles!, familles: familles(e0).map((f) => ({ ...f, metier: 'forgeron' as const, bourse: 300 })) } });
    let e = auRang(regler(installee(ok(S.accepterFamille(e1, famille(e1).id)).etat), { libre: 0, depuis: 0 }), 2, 6);
    const loyer = Math.round(S.lireFamilles(e)!.familles[0]!.bail!.max * 0.8);
    e = avecSim(e, { familles: { ...e.simulation!.familles!, familles: familles(e).map((f) => ({ ...f, terre: { ...f.terre!, loyer } })) } });
    for (let k = 0; k < 60; k++) e = S.avancer(e, 24);
    expect(famille(e).compte!.colere).toBe(0);
    expect(famille(e).compte!.part?.cause).not.toBe('impots');
    expect(famille(e).compte!.faim).toBe(0);
  });
});
