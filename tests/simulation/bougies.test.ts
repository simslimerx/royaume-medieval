import { expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { ALIX, unFoyer } from '../../src/jeu/banc/domaine';
import { deserialiser, serialiser } from '../../src/modele';
import * as S from '../../src/simulation';
import type { Personne } from '../../src/simulation/contrat';
import { rendreSesBougies } from '../../src/simulation/bougies';
import { toutEmporter } from '../../src/simulation/habits';
import { fermer, ouvrir } from '../../src/simulation/monde';
import { comparer, ecarts } from './comptes';
import { brancher } from './joueur';

/** Les bougies que l'on porte pour sa lanterne (`bougies.ts`) : où elles vont, et qu'aucune ne se perd, dans la vraie vie du domaine. */
brancher();
const allume = ((): EtatJeu => { const r = S.activerDemeures(unFoyer()); if (!r.ok) throw new Error(r.raison); return r.etat; })();
const avec = (e: EtatJeu, plus: object): EtatJeu => ({ ...e, simulation: { ...e.simulation!, ...plus } });
const siens = (e: EtatJeu): Personne[] => e.simulation!.personnes.filter((p) => p.statut !== 'libre');
const la = (e: EtatJeu): number => e.simulation!.stocks.reduce((n, s) => n + (s.contenu.bougies ?? 0), 0);
const sur = (e: EtatJeu): number => e.simulation!.personnes.reduce((n, p) => n + (p.bougies ?? 0), 0);
/** Chacun des siens a une lanterne simple, et `bougies` sur lui ; `reserve` bougies dans un tas près de la maison. Logés et nourris : on ne regarde que cela. */
function pays(reserve: number, bougies = 0, qui: (p: Personne) => boolean = () => true): EtatJeu {
  const m = allume.maisons[0]!;
  const l = siens(allume).filter(qui);
  const ranges = l.map((_, i) => ({ id: `occasion-90${i}`, type: 'lanterne', modele: 0, graine: 1, finition: 'brut' as const, qualite: 1, maisonId: m.id, depuis: 0 }));
  const stocks = allume.simulation!.stocks.map((s) => { const { bougies: _b, ...contenu } = s.contenu; return { ...s, contenu }; });
  return avec(allume, {
    ranges, stocks: [...stocks, ...(reserve ? [{ id: 'stock-99990', genre: 'sol' as const, x: m.x - 1, y: m.y - 1, contenu: { bougies: reserve } }] : [])],
    personnes: allume.simulation!.personnes.map((p) => { const i = l.indexOf(p); return { ...p, ...(p.contrat && { contrat: { ...p.contrat, abrite: 1e9 } }), ...(i >= 0 && { lumiere: ranges[i]!.id, ...(bougies && { bougies }) }) }; }),
  });
}
const joueur = (p: Personne): boolean => p.statut === 'joueur';
const employe = ALIX;
const un = (e: EtatJeu, id: string): Personne => e.simulation!.personnes.find((p) => p.id === id)!;
/** Avance quart d'heure par quart d'heure tant que ce n'est pas arrivé. */
function jusqua(e: EtatJeu, vrai: (e: EtatJeu) => boolean, heures = 24, pas = 0.25): EtatJeu {
  for (let h = 0; h < heures && !vrai(e); h += pas) e = S.avancer(e, pas);
  expect(vrai(e)).toBe(true);
  return e;
}

it('équipé d’une lanterne, chacun va chercher ses cinq bougies lui-même, et le compte est juste', () => {
  const e = pays(40);
  const avant = ecarts(e);
  expect(sur(S.avancer(e, 1 / 60))).toBe(0);
  const plein = jusqua(e, (x) => siens(x).every((p) => p.bougies === 5));
  expect(la(plein)).toBe(40 - 5 * siens(plein).length);
  comparer(avant, plein, 'le plein');
});
it('il ne retourne en chercher que lorsqu’il ne lui en reste qu’une, et prend ce qu’il y a', () => {
  const tranquille = S.avancer(pays(40, 2, (p) => p.id === employe), 12);
  expect([un(tranquille, employe).bougies, la(tranquille)]).toEqual([2, 40]);
  const e = jusqua(pays(40, 1, (p) => p.id === employe), (x) => un(x, employe).bougies === 5);
  expect(la(e)).toBe(36);
  const peu = jusqua(pays(2, 1, (p) => p.id === employe), (x) => la(x) === 0);
  expect(un(peu, employe).bougies).toBe(3);
});
it('réserve vide : il n’y va pas ; regarnie, il y retourne', () => {
  let e = pays(0, 0, (p) => p.id === employe);
  for (let i = 0; i < 24 * 12; i++) { e = S.avancer(e, 1 / 12); expect(un(e, employe).activite.genre).not.toBe('garnir'); }
  const m = e.maisons[0]!;
  const regarnie = avec(e, { stocks: [...e.simulation!.stocks, { id: 'stock-99991', genre: 'sol', x: m.x - 1, y: m.y - 1, contenu: { bougies: 3 } }] });
  const plein = jusqua(regarnie, (x) => un(x, employe).bougies === 3);
  expect(la(plein)).toBe(0);
});
it('enregistré au milieu du trajet, la suite est la même ; un ordre l’interrompt sans rien perdre', () => {
  const e = jusqua(pays(12), (x) => siens(x).some((p) => p.activite.genre === 'garnir' && p.chemin.length > 0), 24, 1 / 60);
  const qui = siens(e).find((p) => p.activite.genre === 'garnir')!;
  expect(la(e) + sur(e)).toBe(12);
  const r = deserialiser(serialiser(e));
  if (!r.ok) throw new Error(r.raison);
  expect(un(r.etat, qui.id).activite).toEqual(qui.activite);
  const relu = (x: EtatJeu): unknown => JSON.parse(serialiser(x));
  expect(relu(S.avancer(r.etat, 3))).toEqual(relu(S.avancer(e, 3)));
  const o = S.ordonner(e, qui.id, { genre: 'aller', vers: { x: qui.x + 2, y: qui.y } });
  if (!o.ok) throw new Error(o.raison);
  const suite = S.avancer(o.etat, 2);
  expect(la(suite) + sur(suite)).toBe(12);
});
it('ce qui est illisible est laissé', () => {
  const t = JSON.parse(serialiser(pays(0, 3, joueur))) as { simulation: { personnes: Record<string, unknown>[] } };
  const lu = (v: unknown): number | undefined => { t.simulation.personnes.forEach((p) => { p['bougies'] = v; }); const r = deserialiser(JSON.stringify(t)); return r.ok ? r.etat.simulation!.personnes[0]!.bougies : -1; };
  expect([3, 2.7, 99, 0, -2, 'trois', null].map(lu)).toEqual([3, 2, 5, undefined, undefined, undefined, undefined]);
});
it('renvoyé avec trois bougies sur lui : elles retournent en réserve ; ôter sa lanterne aussi, et s’éteindre ou se marier', () => {
  const e = pays(10, 3);
  const n = siens(e).length;
  const avant = ecarts(e);
  const r = S.renvoyer(e, employe);
  if (!r.ok) throw new Error(r.raison);
  expect([la(r.etat), un(r.etat, employe)?.bougies]).toEqual([13, undefined]);
  comparer(avant, r.etat, 'renvoyé');
  const o = S.oterLumiere(e, S.ID_JOUEUR);
  if (!o.ok) throw new Error(o.raison);
  expect([la(o.etat), un(o.etat, S.ID_JOUEUR).bougies, sur(o.etat)]).toEqual([13, undefined, 3 * n - 3]);
  const m = ouvrir(e);
  toutEmporter(m, employe);
  rendreSesBougies(m, employe, un(e, employe));
  expect(la(fermer(m))).toBe(13);
});
it('les bougies sur soi comptent dans l’avoir, comme en réserve', () => {
  const [dessus, range] = [pays(4, 5, joueur), pays(9, 0, joueur)];
  expect(S.avoirDe(dessus)).toEqual(S.avoirDe(range));
});
it('une année, chacun sa lanterne : chaque bougie est en réserve, sur quelqu’un, ou brûlée', { timeout: 120_000 }, () => {
  let e = pays(60);
  let compte = ecarts(e);
  let brulees = 0;
  for (let jour = 1; jour <= 48; jour++) {
    for (let k = 0; k < 24 * 4; k++) {
      const avant = e;
      e = S.avancer(e, 0.25);
      // Une lanterne qui se remplit d'un coup a pris une bougie.
      for (const p of siens(avant)) { const l = { id: p.lumiere!, type: 'lanterne' }; if (S.resteDeLanterne(e, l) > S.resteDeLanterne(avant, l)) brulees++; }
    }
    compte = comparer(compte, e, `jour ${jour}`);
    expect(la(e) + sur(e) + brulees).toBe(60);
  }
  expect(brulees).toBeGreaterThan(0);
});
it('une ancienne partie, ou le réglage éteint : personne ne porte de bougie', () => {
  const { demeures: _d, ...sim } = pays(40).simulation!;
  const e = S.avancer({ ...allume, simulation: sim } as EtatJeu, 24);
  expect([sur(e), la(e)]).toEqual([0, 40]);
});
