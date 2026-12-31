import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { Recolte } from '../../src/jeu/moteur/recolte';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { boisAVenir, boisDonne, foisRestantes } from '../../src/simulation/entames';
import { fermer, ouvrir } from '../../src/simulation/monde';
import { travailDe } from '../../src/simulation/travaux';
import { brancher, nouvelle, ok, pret, proches, rallier } from './joueur';
import { verifierComptes } from './verifier';

brancher();
const J = S.ID_JOUEUR;
const bois = (e: EtatJeu): number => S.quantiteDe(e, 'bois');
const recolte = (e: EtatJeu): number => e.simulation!.bilan.recolte.bois ?? 0;
type Arbre = { sauvageId: string } | { exterieurId: string };
const couper = (e: EtatJeu, a: Arbre) => S.actionsSur(e, a).find((x) => x.id === 'couper');
const ordonne = (e: EtatJeu, a: Arbre): EtatJeu => ok(S.ordonner(e, J, { genre: 'abattre', ...a })).etat;
const jusqua = (e: EtatJeu, fini: (e: EtatJeu) => boolean): EtatJeu => {
  for (let i = 0; i < 24 * 60 * 6; i++) { if (fini(e)) return e; e = S.avancer(e, 1 / 60); }
  throw new Error('jamais fini');
};
const arrete = (e: EtatJeu, a: Arbre): EtatJeu => ok(S.annulerTache(e, couper(e, a)!.tacheId!)).etat;
const relu = (e: EtatJeu): EtatJeu => { const r = M.deserialiser(M.serialiser(e)); if (!r.ok) throw new Error(r.raison); expect(r.reparations).toEqual([]); expect(r.etat.simulation).toEqual(e.simulation); return r.etat; };
function sauvage(): { e: EtatJeu; a: { sauvageId: string } } {
  const e = nouvelle(1);
  const s = proches(e, 'arbre', 1)[0]!;
  return { e: rallier(e, s), a: { sauvageId: s.id } };
}
function plante(type: string): { e: EtatJeu; a: { exterieurId: string } } {
  let e = nouvelle(1);
  const d = M.carteDe(e)!.depart;
  for (let i = 6; i < 34; i++) { const r = M.poserExterieur(e, { type, point: { x: d.x + i, y: d.y + 20 } }); if (r.ok) { e = pret(r.etat); return { e, a: { exterieurId: e.exterieurs.at(-1)!.id } }; } }
  throw new Error('pas de place');
}
const debout = (e: EtatJeu, a: Arbre): boolean => ('sauvageId' in a ? !!M.sauvageDe(e, a.sauvageId) : e.exterieurs.some((x) => x.id === a.exterieurId));

describe('un arbre donne son bois en trois temps', () => {
  it('trois parts égales à une bûche près, et la somme est le total exact, quel qu’il soit', () => {
    for (let n = 1; n <= 80; n++) {
      const [a, b, c] = [boisDonne(n, 1 / 3), boisDonne(n, 2 / 3), boisDonne(n, 1)];
      expect(c).toBe(n);
      const parts = [a, b - a, c - b];
      expect(Math.max(...parts) - Math.min(...parts), String(n)).toBeLessThanOrEqual(1);
      expect(boisDonne(n, 0.33)).toBe(0);
    }
    expect([foisRestantes(27, 0), foisRestantes(27, 9), foisRestantes(27, 18), foisRestantes(27, 27)]).toEqual([3, 2, 1, 0]);
  });

  it.each([['sauvage', sauvage], ['planté', () => plante('chene')]] as const)('%s : trois arrivées, le total annoncé, et plus rien en mémoire à la fin', (_nom, faire) => {
    const { e: e0, a } = faire();
    const total = couper(e0, a)!.donne[0]![1];
    expect(couper(e0, a)).toMatchObject({ fois: 3 });
    let e = ordonne(e0, a);
    const vus: number[] = [];
    let avant = recolte(e);
    e = jusqua(e, (x) => { const n = recolte(x); if (n !== avant) { vus.push(n - avant); avant = n; } return !debout(x, a); });
    expect(vus).toHaveLength(3);
    expect(vus.reduce((s, n) => s + n, 0)).toBe(total);
    expect(e.simulation!.entames).toBeUndefined();
    verifierComptes(e);
  });

  it.each([['sauvage', sauvage], ['planté', () => plante('chene')]] as const)('%s : arrêter et redemander sans cesse, en rechargeant, ne donne pas une bûche de plus', { timeout: 120_000 }, (_nom, faire) => {
    const { e: e0, a } = faire();
    const total = couper(e0, a)!.donne[0]![1];
    let e = ordonne(e0, a);
    const depart = recolte(e);
    let arrets = 0;
    for (let n = depart; debout(e, a); ) {
      e = jusqua(e, (x) => recolte(x) > n || !debout(x, a));
      n = recolte(e);
      for (let k = 0; k < 3 && debout(e, a); k++) {
        e = relu(arrete(e, a));
        arrets++;
        expect(couper(e, a)!.donne[0]![1]).toBe(total - (n - depart));
        e = ordonne(e, a);
        expect(recolte(e)).toBe(n);
        e = S.avancer(e, 1 / 12);
        if (recolte(e) > n) n = recolte(e);
      }
    }
    expect(arrets).toBe(6);
    expect(recolte(e) - depart).toBe(total);
    verifierComptes(e);
  });

  it('arrêté encore debout, il se remet comme avant ; déjà tombé, il reste couché et garde l’ouvrage fait', () => {
    const { e: e0, a } = sauvage();
    let e = jusqua(ordonne(e0, a), (x) => (couper(x, a)!.avancement ?? 0) > 0.2);
    let f = arrete(e, a);
    expect([recolte(f) - recolte(e0), S.arbresLaisses(f), f.simulation!.entames]).toEqual([0, [], undefined]);
    e = jusqua(e, (x) => (couper(x, a)!.avancement ?? 0) > 0.5);
    expect(S.arbresLaisses(e)).toEqual([]);
    const fait = couper(e, a)!.avancement!;
    f = arrete(e, a);
    expect(S.arbresLaisses(f)).toMatchObject([{ id: a.sauvageId, abattage: { debout: false, entaille: 1, debite: 0 } }]);
    expect(couper(f, a)).toMatchObject({ possible: true, fois: 2 });
    expect(couper(f, a)!.heures).toBeLessThan(couper(e0, a)!.heures * 0.6);
    // À l'écran : l'arbre debout est caché, un tronc couché le remplace.
    const dessin = new Recolte();
    dessin.suivre(f, 0);
    expect(dessin.liste.filter((x) => x.cache === a.sauvageId)).toHaveLength(1);
    f = ordonne(f, a);
    expect(couper(f, a)!.avancement).toBeCloseTo(fait);
    expect(S.arbresLaisses(f)).toEqual([]);
  });

  it('un arbre planté tombé, enlevé puis ramené par Annuler, n’a pas repoussé ; et un fruitier couché ne porte plus', () => {
    const { e: e0, a } = plante('pommier');
    const total = couper(e0, a)!.donne[0]![1];
    let e = jusqua(ordonne(e0, a), (x) => recolte(x) > recolte(e0));
    const pris = recolte(e) - recolte(e0);
    e = arrete(e, a);
    const h = M.annuler(M.pousser(M.creerHistorique(e), S.avancer(ok(M.supprimerExterieur(e, a.exterieurId)).etat, 1)));
    expect(debout(h.present, a)).toBe(true);
    expect(couper(h.present, a)!.donne[0]![1]).toBe(total - pris);
    // À l'automne, planté depuis des années.
    const mur = (x: EtatJeu): EtatJeu => ({ ...x, horloge: { ...x.horloge, jour: 48 * 3 + 28 }, simulation: { ...x.simulation!, fruitiers: [{ id: a.exterieurId, depuis: -48 * 1440 * 3, fait: 0, cueilli: -1 }] } });
    const cueillir = (x: EtatJeu): boolean => travailDe(ouvrir(mur(x)), `f:${a.exterieurId}`) !== null;
    expect([cueillir(e0), cueillir(e)]).toEqual([true, false]);
  });

  it.each([0.2, 0.5, 0.8])('un arbre planté enlevé pendant qu’on l’abat (à %s) : l’abattage s’arrête, le bois donné reste, le reste n’arrive pas', (part) => {
    const { e: e0, a } = plante('chene');
    const total = couper(e0, a)!.donne[0]![1];
    const e = jusqua(ordonne(e0, a), (x) => (couper(x, a)!.avancement ?? 0) >= part);
    const pris = recolte(e) - recolte(e0);
    expect(pris).toBe(boisDonne(total, part));
    const h = M.pousser(M.creerHistorique(e), ok(M.supprimerExterieur(e, a.exterieurId)).etat);
    const minute = S.avancer(h.present, 1 / 60);
    expect(minute.simulation!.taches.some((t) => t.genre === 'abattre')).toBe(false);
    const apres = S.avancer(minute, 48);
    expect(recolte(apres) - recolte(e0)).toBe(pris);
    expect(S.marquesAuSol(apres)).toEqual(S.marquesAuSol(e0));
    verifierComptes(apres);
    // Annuler le ramène : il ne donne que ce qu'il n'avait pas donné.
    const ramene = M.annuler(M.passerLeTemps(h, apres)).present;
    if (pris) expect(couper(ramene, a)!.donne[0]![1]).toBe(total - pris);
    // Il n'avait encore rien donné, et n'est plus en terre depuis deux jours : à replanter d'abord, comme tout arbre que l'on vient de poser.
    else expect(S.ordonner(ramene, S.ID_JOUEUR, { genre: 'abattre', exterieurId: a.exterieurId })).toMatchObject({ ok: false, raison: 'Cet arbre n’est pas encore planté.' });
    // Rouvrir la partie : plus rien à annuler, plus rien à retenir de lui.
    const r = M.deserialiser(M.serialiser(apres));
    expect(r.ok && [r.reparations, r.etat.simulation!.entames]).toEqual([[], undefined]);
  });

  it('rouvrir la partie garde l’arbre planté laissé couché, et l’arbre sauvage', () => {
    for (const { e: e0, a } of [plante('chene'), sauvage()]) {
      const e = relu(arrete(jusqua(ordonne(e0, a), (x) => recolte(x) > recolte(e0)), a));
      expect(e.simulation!.entames).toHaveLength(1);
    }
  });

  it('ce qu’il a déjà donné ne compte plus dans le bois à venir', () => {
    const { e: e0, a } = sauvage();
    const e = jusqua(ordonne(e0, a), (x) => recolte(x) > recolte(e0));
    const m = ouvrir(e);
    const t = m.sim.taches.find((x) => x.genre === 'abattre')!;
    expect(boisAVenir(m.sim, t)).toBe(t.produit.bois! - (recolte(e) - recolte(e0)));
    fermer(m);
    expect(bois(e)).toBeGreaterThan(bois(e0));
  });

  it('un champ abîmé dans la sauvegarde ne casse rien', () => {
    const { e } = sauvage();
    const brut = JSON.parse(M.serialiser(e)) as Record<string, unknown>;
    const mettre = (o: unknown): boolean => { if (typeof o !== 'object' || !o) return false; if ('taches' in o && 'personnes' in o) { (o as Record<string, unknown>)['entames'] = [null, { id: 3 }, { id: 's:0:0:1', heures: 0, bois: 9 }, { id: 's:0:0:2', heures: 12, fait: 99, bois: 9, donne: 50 }]; return true; } return Object.values(o).some(mettre); };
    expect(mettre(brut)).toBe(true);
    const r = M.deserialiser(JSON.stringify(brut));
    expect(r.ok && r.etat.simulation!.entames).toEqual([{ id: 's:0:0:2', heures: 12, fait: 12, bois: 9, donne: 9 }]);
  });
});
