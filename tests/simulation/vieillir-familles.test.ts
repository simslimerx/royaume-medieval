import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { domaine, familles, quandIlsAttendent } from '../../src/jeu/banc/domaine';
import { auJour, avecSim } from '../../src/jeu/banc/ferme';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { valeurDeLaMaison } from '../../src/simulation/avoir';
import { tenirMaisons } from '../../src/simulation/maisons-temps';
import { fermer, ouvrir } from '../../src/simulation/monde';
import { accorder } from '../../src/simulation/temps';
import { partirDIci, prixLaissee } from '../../src/simulation/village';
import { brancher } from './joueur';

/** Le lot 5 chez les autres : maisons louées, vendues, laissées et rachetées ; et cinquante ans de partie. */
brancher();
const ok = <T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> => { if (!r.ok) throw new Error((r as unknown as { raison: string }).raison); return r as Extract<T, { ok: true }>; };
const d = domaine();
const base = ok(S.activerDemeures(quandIlsAttendent(d.e))).etat;
const carre = (x: number, y: number, l: number, h: number): { x: number; y: number }[] => Array.from({ length: l * h }, (_, i) => ({ x: x + (i % l), y: y + Math.floor(i / l) }));
function minuits(e: EtatJeu, n: number): EtatJeu {
  for (let i = 0; i < n; i++) { const m = ouvrir(auJour(e, Math.floor(M.jourDe(e)) + 1, 0)); const la = m.etat.maisons; tenirMaisons(m); if (m.etat.maisons !== la) accorder(m, true); e = fermer(m); }
  return e;
}
const use = (e: EtatJeu, id: string, usure: number): EtatJeu => {
  const [jour, s] = [Math.floor(M.jourDe(e)), e.simulation!.demeures!];
  return avecSim(e, { demeures: { ...s, soins: [...s.soins.filter((x) => x.id !== id), { id, usure, soin: jour, attend: jour }] } });
};
/** Ils louent la maison vide du joueur. */
const loges = (): EtatJeu => {
  let e = ok(S.peindreTerre(base, { sorte: 'louer', cases: carre(d.o.x + 25, d.o.y + 1, 9, 8), prix: 100 })).etat;
  e = ok(S.accepterFamille(e, familles(e)[0]!.id)).etat;
  for (let i = 0; i < 24 * 40 && !familles(e)[0]!.compte; i++) e = S.avancer(e, 1);
  return e;
};
const usure = (e: EtatJeu, id: string): number => S.usureDeMaison(e, id);

describe('chez les familles', () => {
  const loue = loges();
  const id = d.vide;
  it('louée et usée : le loyer baisse, et l’écran montre ce qui est payé ; réparée, il revient', () => {
    const vue = (e: EtatJeu) => S.lireFamilles(e)!.familles[0]!;
    expect(vue(loue).loyer).toBe(100);
    const e = minuits(use(loue, id, 0.6), 1);
    expect(familles(e)[0]!.terre!.rabais).toBe(0.15);
    expect(vue(e).loyer).toBe(85);
    expect(ok(M.deserialiser(M.serialiser(e))).etat.simulation!.familles!.familles[0]!.terre!.rabais).toBe(0.15);
    expect(vue(minuits(use(e, id, 0), 1)).loyer).toBe(100);
  });
  it('elle tombe : les locataires s’en vont, la terre est libre, tout se relit', () => {
    const e = minuits(use(loue, id, 1 - 1e-7), 1);
    expect(familles(e).some((f) => f.terre?.maisonId === id)).toBe(false);
    expect(S.lireRuines(e).map((r) => r.id)).toEqual([id]);
    expect(S.lireFamilles(e)!.laissees).toEqual([]);
    const apres = S.avancer(ok(M.deserialiser(M.serialiser(e))).etat, 30);
    expect(S.lireRuines(apres)).toHaveLength(1);
  });
  it('vendue : la famille la tient, elle ne vieillit pas, et répare ce qu’elle reprend', () => {
    const vendue = avecSim(loue, { familles: { ...loue.simulation!.familles!, familles: familles(loue).map((f) => ({ ...f, terre: { ...f.terre!, vendue: true as const } })) } });
    expect(S.aReparer(use(vendue, id, 0.6)).find((r) => r.maisonId === id)?.murs).toBeUndefined();
    const e = minuits(use(vendue, id, 0.6), 60);
    expect(usure(e, id)).toBe(0);
  });
  it('laissée par une famille : elle vieillit, vaut moins, et garde son âge quand on la rachète', () => {
    // Ils ont acheté la terre et bâti : leur maison n'est pas dans la liste du joueur.
    const plan = { ...loue.maisons.find((h) => h.id === id)!, id: 'famille-9/maison-1', x: d.pre.x + 4, y: d.pre.y + 4 };
    const terre = { facon: 'vendue' as const, prix: 200, parcelle: { x: d.pre.x, y: d.pre.y, l: 12, h: 12 }, depuis: 0 };
    const l = { id: 'laissee-9', numero: 9, de: 'Brive', terre, maison: plan, meubles: [], exterieurs: [], traces: [], depuis: loue.simulation!.pas };
    let e = avecSim(loue, { pieces: 1e6, familles: { ...loue.simulation!.familles!, laissees: [l] } });
    const neuf = prixLaissee(e, l as never);
    e = minuits(e, 1);
    expect(usure(e, plan.id)).toBe(0);
    e = minuits(e, 40);
    expect(usure(e, plan.id)).toBeGreaterThan(0);
    const vieille = use(e, plan.id, 0.6);
    expect(prixLaissee(vieille, l as never)).toBeLessThan(prixLaissee(e, l as never));
    expect(prixLaissee(vieille, l as never)).toBeLessThan(neuf);
    const prix = prixLaissee(vieille, l as never);
    const r = ok(S.racheterMaison(vieille, l.id)).etat;
    expect(vieille.simulation!.pieces - r.simulation!.pieces).toBe(prix);
    const mienne = r.maisons.at(-1)!;
    expect(mienne.id).not.toBe(plan.id);
    expect(S.etatDeMaison(r, mienne.id)).toBe('usee');
    // Racheter puis revendre ne rapporte rien : elle compte pour ce qu'elle vaut, usée.
    expect(valeurDeLaMaison(r, mienne.id)).toBeLessThan(valeurDeLaMaison(use(r, mienne.id, 0), mienne.id));
    // Personne ne la reprend : elle tombe, et n'est plus à vendre.
    const tombee = minuits(use(e, plan.id, 1 - 1e-7), 1);
    expect(tombee.simulation!.familles!.laissees).toEqual([]);
    expect(S.lireRuines(tombee).map((x) => x.id)).toEqual([plan.id]);
  });
  it('une famille part sans payer l’impôt, d’une maison du joueur : elle y laisse des murs de son âge', () => {
    const m = ouvrir(use(loue, id, 0.4));
    partirDIci(m, m.sim.familles!.familles[0]! as never, 'renvoi');
    expect(usure(fermer(m), id)).toBe(0.4);
  });
  it('cinquante ans : la partie garde une taille sage, et l’image reste rapide', { timeout: 60_000 }, () => {
    const avant = M.serialiser(loue).length;
    const e = minuits(loue, 50 * 48);
    const s = e.simulation!.demeures!;
    expect(M.serialiser(e).length - avant).toBeLessThan(60_000);
    expect(s.incidents!.liste.length).toBeLessThan(20);
    const debut = performance.now();
    for (let i = 0; i < 20; i++) { const x = { ...e, simulation: { ...e.simulation! } }; S.aReparer(x); S.lireRuines(x); S.lireIncidents(x); }
    expect((performance.now() - debut) / 20).toBeLessThan(25);
  });
});
