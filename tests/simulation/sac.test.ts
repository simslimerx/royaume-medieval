import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { lireFile } from '../../src/jeu/interface/file';
import { sacSous } from '../../src/jeu/interface/sac';
import { Recolte } from '../../src/jeu/moteur/recolte';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { DANS, deposer, maisonAuLit } from './feu-dedans';
import { nouvelle, ok, phrases, pret, refus, vivresDAvant } from './joueur';

S.lecturesSeveres(true);
const SAC = 'sol-1';
const sac = (e: EtatJeu) => e.simulation!.stocks.find((s) => s.id === SAC)!;
const lui = (e: EtatJeu) => S.gens(e).find((g) => g.id === S.ID_JOUEUR)!;
const deplacer = (e: EtatJeu, point: { x: number; y: number }): EtatJeu => ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'deplacer_sac', sacId: SAC, point })).etat;
const finir = (e: EtatJeu, chaque: (e: EtatJeu) => void = () => {}): EtatJeu => {
  for (let k = 0; k < 600 && e.simulation!.personnes[0]!.ordres.length; k++) { e = S.avancer(e, 1 / 60); chaque(e); }
  expect(e.simulation!.personnes[0]!.ordres).toEqual([]);
  return e;
};
const vider = (e: EtatJeu): EtatJeu => ({ ...e, simulation: { ...e.simulation!, stocks: e.simulation!.stocks.map((s) => (s.id === SAC ? { ...s, contenu: {} } : s)) } });

describe('déplacer le sac du départ', { timeout: 120_000 }, () => {
  const { e: depart, coin, lit } = maisonAuLit();
  const but = { x: coin.x + 1.2, y: coin.y + 1.2 };
  it('d’un seul voyage, sur l’épaule, entier ; il reste une réserve dans la maison', () => {
    const avant = sac(depart);
    const vues = new Set<string>();
    let porte = 0;
    const e = finir(deplacer(depart, but), (f) => {
      const g = lui(f);
      vues.add(g.phrase);
      if (!S.stocks(f).find((s) => s.id === SAC)!.porte) return;
      porte++;
      if (g.dessin.pose === 'porter') expect(g.dessin.objetPorte).toBe('baluchon');
      const r = new Recolte();
      r.suivre(f, 1e6);
      expect(r.liste.some((q) => q.pose.id === `r:${SAC}`)).toBe(false);
    });
    expect(porte).toBeGreaterThan(3);
    expect([...vues]).toEqual(expect.arrayContaining(['Va chercher le sac', 'Porte le sac']));
    expect(sac(e)).toMatchObject({ x: but.x, y: but.y, baluchon: true, genre: 'sol' });
    expect(sac(e).contenu).toEqual(avant.contenu);
    expect(S.joursDeNourriture(e)).toBeCloseTo(S.joursDeNourriture(depart), 5);
    // On y mange : le pain vient de lui.
    const f = S.avancer({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => ({ ...p, besoins: { ...p.besoins, faim: 0.8 } })) } }, 1);
    expect(sac(f).contenu.pain!).toBeLessThan(sac(e).contenu.pain!);
  });
  it('jamais sur le lit, sur un mur ni dans la porte', () => {
    for (const p of [lit, { x: coin.x + 0.1, y: coin.y + 2 }, { x: coin.x + 1.2, y: coin.y + DANS.h - 0.2 }]) {
      const s = sac(finir(deplacer(depart, p)));
      expect(Math.abs(s.x - lit.x) < 0.8 && Math.abs(s.y - lit.y) < 1.25, `${s.x},${s.y}`).toBe(false);
      expect(s.x > coin.x + 0.6 && s.x < coin.x + DANS.l - 0.6 && s.y > coin.y + 0.6 && s.y < coin.y + DANS.h - 0.6).toBe(true);
    }
  });
  it('dérangé en route, il le pose à ses pieds, puis le reprend ; une partie enregistrée en chemin reprend pareil', () => {
    let e = deplacer(depart, but);
    while (!S.stocks(e).find((s) => s.id === SAC)!.porte) e = S.avancer(e, 1 / 60);
    e = S.avancer(e, 3 / 60);
    const relue = ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
    expect(relue.simulation).toEqual(e.simulation);
    expect(finir(relue).simulation).toEqual(finir(e).simulation);
    const faim: EtatJeu = { ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p) => ({ ...p, besoins: { ...p.besoins, faim: 0.95 } })) } };
    const f = S.avancer(faim, 1 / 60);
    expect(S.stocks(f).find((s) => s.id === SAC)!.porte).toBeUndefined();
    expect(Math.hypot(sac(f).x - lui(f).x, sac(f).y - lui(f).y)).toBeLessThan(2);
    expect(sac(finir(f))).toMatchObject(but);
    // Arrêté pour de bon, le sac reste là, et sert.
    const g = S.avancer(ok(S.annulerOrdres(e, S.ID_JOUEUR)).etat, 0.1);
    expect(sac(g).contenu).toEqual(sac(depart).contenu);
  });
  it('vide, il reste dans la maison ; on ne le replie qu’avec un vrai rangement', () => {
    const vide = vider(finir(deplacer(depart, but)));
    const plusTard = S.avancer(vide, 30);
    expect(sac(plusTard)).toMatchObject({ x: but.x, y: but.y });
    // On peut y remettre des vivres : le tas laissé à côté y va.
    expect(refus(S.retirerLeSac(vide, SAC))).toMatch(/vrai rangement/);
    expect(refus(S.retirerLeSac(depart, SAC))).toMatch(/pas vide/);
    const garni = pret(ok(M.poserMeuble(vide, { type: 'huche_pain', point: { x: coin.x + 4, y: coin.y + 3.3 }, angle: 0 })).etat);
    expect(JSON.stringify(ficheDe(garni, { sacId: SAC }))).toContain('Replier le sac');
    const sans = ok(S.retirerLeSac(garni, SAC)).etat;
    expect(sac(sans)).toBeUndefined();
    expect(S.avancer(sans, 24).simulation!.stocks.some((s) => s.id === SAC)).toBe(false);
    let e = deposer(vide, 'pierre', 1, { x: coin.x + 3.8, y: coin.y + 3 });
    e = { ...e, simulation: { ...e.simulation!, stocks: [...e.simulation!.stocks, { id: 'sol-pain', genre: 'sol', x: coin.x - 3, y: coin.y + 2, contenu: { pain: 6 } }] } };
    expect(sac(S.avancer(ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'ranger' })).etat, 3)).contenu.pain ?? 0).toBeGreaterThan(3);
  });
  it('à l’écran : on le touche, on le nomme, on le voit dans la file ; pas la bâche', () => {
    const s = sac(depart);
    expect(sacSous(depart, { x: s.x + 0.3, y: s.y })).toEqual({ sacId: SAC });
    expect(JSON.stringify(ficheDe(depart, { sacId: SAC }))).toContain('Déplacer');
    expect(lireFile(deplacer(depart, but))!.ensuite.concat(lireFile(deplacer(depart, but))!.maintenant.suivi ?? []).map((l) => l.nom)).toContain('Déplacer : le sac');
    const bache: EtatJeu = { ...depart, simulation: { ...depart.simulation!, stocks: depart.simulation!.stocks.map((x) => (x.id === SAC ? { ...x, id: 'bache-9' } : x)) } };
    expect(sacSous(bache, s)).toBeNull();
    expect(refus(S.ordonner(bache, S.ID_JOUEUR, { genre: 'deplacer_sac', sacId: 'bache-9', point: but }))).toMatch(/plus là/);
    expect(phrases(finir(deplacer(depart, but))).some((p) => /pris sous un mur/.test(p))).toBe(false);
  });
});

describe('les vivres du départ, doublés le 29 décembre', () => {
  it('un pays neuf : deux fois plus à manger, tout tient dans le sac, et rien ne s’y gâte', () => {
    const e = nouvelle(1);
    expect(sac(e).contenu).toEqual({ outils: 3, pain: 28, fromage: 4, legumes: 6, graines_plants: 8, bois: 40, pierre: 15, paille: 32 });
    expect(e.simulation!.pieces).toBe(30);
    expect(S.joursDeNourriture(e)).toBeCloseTo(24.8, 5);
    const v = S.stocks(e).find((s) => s.id === SAC)!;
    // 46 unités de vivres et de graines, et toujours 13 de libres.
    expect(v.capacite).toBe(59);
    const relue = ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat;
    expect(relue.simulation).toEqual(e.simulation);
    expect(S.avancer(e, 24 * 10).simulation!.bilan.perdu.pain ?? 0).toBe(0);
  });
  it('une partie commencée avant garde ses vivres et son sac de 40', () => {
    const e = vivresDAvant(nouvelle(1));
    expect(S.stocks(e).find((s) => s.id === SAC)!.capacite).toBe(40);
    expect(S.stocks(ok(M.deserialiser(M.serialiser(e)) as { ok: true; etat: EtatJeu }).etat).find((s) => s.id === SAC)).toMatchObject({ capacite: 40, contenu: { pain: 14 } });
  });
});
