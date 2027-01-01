import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Peintre } from '../../src/catalogue/peintre';
import { climatPour, generateur } from '../../src/carte';
import { unConservoir } from '../../src/jeu/banc/ateliers';
import { batiTout, engager } from '../../src/jeu/banc/ferme';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as A from '../../src/jeu/interface/atelier';
import { renonce } from '../../src/jeu/interface/conserves';
import { brancherCarte, deserialiser, poserExterieur, serialiser } from '../../src/modele';
import * as S from '../../src/simulation';
import { verifierComptes } from '../simulation/verifier';
import { FauxElement, faussePage } from './faux-dom';
import { telephone } from './outils';

/** Le fumoir et le séchoir, dans la fenêtre des ateliers : ce que l'on y touche fait bien ce qui est écrit, et ce qui diffère se dit. */
vi.setConfig({ testTimeout: 60_000 });
beforeAll(() => { brancherCarte(generateur, climatPour); for (const [k, x] of Object.entries(faussePage())) vi.stubGlobal(k, x); });
afterAll(() => vi.unstubAllGlobals());
const ok = (r: S.ResultatTache): EtatJeu => { if (!r.ok) throw new Error(r.raison); return r.etat; };
async function ouvrir(e: EtatJeu, x: { id: string; p: { x: number; y: number } }) {
  const { tiroirAtelier } = await import('../../src/jeu/interface/tiroirs/atelier');
  const t = telephone(e);
  t.s.changerOutil('agir');
  t.s.recolte.nommer(e.meubles.some((m) => m.id === x.id) ? { meubleId: x.id } : { exterieurId: x.id }, x.p);
  const c = tiroirAtelier(t.s, { poser() {}, oublier() {} } as unknown as Peintre, { ranger: () => {}, babillard: () => {} });
  c.rafraichir();
  const corps = c.corps as unknown as FauxElement;
  const toucher = (cle: string): void => { const b = corps.tous().find((y) => y.balise === 'button' && y.dataset['cle'] === cle); if (!b) throw new Error(`pas de bouton ${cle} : ${corps.textContent}`); b.click(); c.rafraichir(); };
  return { t, toucher, etat: () => t.s.partie.etat, texte: () => corps.textContent!.replace(/[\u00a0\u202f]/g, ' ') };
}
const file = (e: EtatJeu) => (e.simulation!.cuisine!.conserves ?? []).map((o) => [o.quoi, o.combien]);

describe('le fumoir', () => {
  it('le toucher ouvre la fenêtre ; elle dit ce qui diffère, et ce qu’il y a dedans', async () => {
    const x = unConservoir('fumoir');
    const f = await ouvrir(x.e, x);
    expect(f.t.s.recolte.atelier).toBe(x.id);
    expect(f.texte()).toMatch(/^FumoirAubin, saunier.*À fumer/);
    f.toucher('chose/conserve/poisson');
    expect(f.texte()).toMatch(/Rien à apporter d’avance : on prend ce qu’il y a à moins de 40 mètres, 6 au plus à la fois\. Cela reste ici, à l’abri : rien encore, 0 sur \d+ places\./);
    expect(f.texte()).toMatch(/Toujours en garder(Tu en as 0|Aucun rangement)/);
    f.toucher('chose/conserve/viande');
    expect(f.texte()).toMatch(/Toujours en garderSe fait seulement sur commande/);
  });
  it('commander, la suite, plus tôt, priorité, m’en occuper, oublier, y renoncer : tout répond, rien ne se perd', async () => {
    const x = unConservoir('fumoir');
    const f = await ouvrir(x.e, x);
    f.toucher('commander/conserve/poisson');
    expect(file(f.etat())).toEqual([['poisson', 1]]);
    f.toucher('commander/conserve/viande');
    f.toucher('commander/conserve/poisson');
    expect(file(f.etat())).toEqual([['poisson', 1], ['viande', 1], ['poisson', 1]]);
    f.toucher('ouvrage/cours');
    f.toucher('cours/priorite');
    expect(f.etat().simulation!.cuisine!.conserves![0]!.presse).toBe(true);
    f.toucher('cours/mener');
    expect(f.etat().simulation!.personnes[0]!.ordres.some((o) => o.cle === `x:k:${x.id}`)).toBe(true);
    f.toucher('rangee/suite');
    const [, , dernier] = f.etat().simulation!.cuisine!.conserves!;
    f.toucher(`suite/${dernier!.id}`);
    f.toucher(`suite/${dernier!.id}/tot`);
    expect(file(f.etat())).toEqual([['poisson', 1], ['poisson', 1], ['viande', 1]]);
    f.toucher(`suite/${dernier!.id}/oublier`);
    expect(file(f.etat())).toEqual([['poisson', 1], ['viande', 1]]);
    const apres = S.avancer(f.etat(), 6);
    expect(S.stockDeLObjet(apres, x.id)!.contenu.poisson_fume).toBeGreaterThan(5);
    verifierComptes(apres);
    f.toucher('ouvrage/cours');
    f.toucher('cours/annuler');
    expect(file(f.etat())).toEqual([['viande', 1]]);
  });
  it('rien autour : la ligne est pâle, on peut commander, et cela attend ; un ouvrier y vient toujours de lui-même', async () => {
    const x = unConservoir('fumoir', { garni: false });
    const v = A.lireAtelier(x.e, x.id)!;
    expect(v.sections[0]!.choses.map((c) => [c.nom, A.assezPour(c, 1)])).toEqual([['Poisson fumé', false], ['Viande fumée', false]]);
    expect([v.toujours, v.pasSeul]).toEqual([true, 'Tes gens fument d’eux-mêmes, toi sur ton ordre']);
    const f = await ouvrir(x.e, x);
    f.toucher('commander/conserve/poisson');
    expect(f.texte()).toMatch(/Rien en cours.*En attente.*Attend : il n’y a pas de poisson frais à fumer près d’ici/s);
  });
});
it('le séchoir : des herbes, comptées en bottes', async () => {
  const x = unConservoir('sechoir_herbes');
  const [c] = A.lireAtelier(x.e, x.id)!.sections[0]!.choses;
  expect([c!.nom, A.direSortie(c!.sort), c!.matieres.map((m) => [m.nom, m.faut, m.a])]).toEqual(['Herbes séchées', '5 bottes d’herbes', [['Herbes', 5, 9]]]);
  const f = await ouvrir(x.e, x);
  f.toucher('commander/conserve/herbes');
  const apres = S.avancer(f.etat(), 4);
  expect(S.stockDeLObjet(apres, x.id)!.contenu.legumes).toBeCloseTo(5, 5);
  verifierComptes(apres);
});

describe('« Y renoncer » au fumoir arrête pour de bon', () => {
  const pendu = (e: EtatJeu, id: string): number => { const c = S.stockDeLObjet(e, id)!.contenu; return (c.poisson_fume ?? 0) + (c.viande ?? 0); };
  const relue = (e: EtatJeu): EtatJeu => { const r = deserialiser(serialiser(e)); if (!r.ok) throw new Error(r.raison); return r.etat; };
  const cle = (id: string): string => `x:k:${id}`;
  it.each([['sans « M’en occuper »', false], ['après « M’en occuper »', true]])('seul, %s : rien ne se fume plus', async (_, mener) => {
    const x = unConservoir('fumoir', { artisan: false });
    const avant = await ouvrir(x.e, x);
    avant.toucher('commander/conserve/poisson');
    avant.toucher('ouvrage/cours');
    if (mener) avant.toucher('cours/mener');
    let la = avant.etat();
    for (let k = 0; k < 48 && !(la.simulation!.cuisine!.fournees?.[`k:${x.id}`]); k++) la = S.avancer(la, 0.25);
    const f = await ouvrir(la, x);
    f.toucher('ouvrage/cours');
    expect(f.etat().simulation!.personnes[0]!.activite.cle).toBe(cle(x.id));
    f.toucher('cours/annuler');
    const moi = f.etat().simulation!.personnes[0]!;
    expect([moi.activite.cle, moi.ordres.length, f.etat().simulation!.cuisine!.fournees?.[`k:${x.id}`]]).toEqual([undefined, 0, undefined]);
    expect(f.texte()).toMatch(/Rien en cours/);
    for (const e of [f.etat(), relue(f.etat())]) { const apres = S.avancer(e, 8); expect(pendu(apres, x.id)).toBe(0); verifierComptes(apres); }
  });
  it('« M’en occuper » s’arrête avec la commande : une fournée demandée, une fournée faite, même relue en route', async () => {
    const x = unConservoir('fumoir', { artisan: false });
    const f = await ouvrir(x.e, x);
    f.toucher('commander/conserve/poisson');
    f.toucher('ouvrage/cours');
    f.toucher('cours/mener');
    for (const e of [f.etat(), relue(S.avancer(f.etat(), 1))]) {
      const apres = S.avancer(e, 12);
      expect(S.stockDeLObjet(apres, x.id)!.contenu).toEqual({ poisson_fume: 6 });
      expect(apres.simulation!.personnes[0]!.ordres).toEqual([]);
    }
  });
  it('renoncer à la première : il passe à la suivante, et s’arrête après elle', async () => {
    const x = unConservoir('fumoir', { artisan: false });
    const f = await ouvrir(x.e, x);
    f.toucher('commander/conserve/poisson');
    f.toucher('commander/conserve/viande');
    f.toucher('ouvrage/cours');
    f.toucher('cours/mener');
    f.toucher('cours/annuler');
    expect(S.stockDeLObjet(S.avancer(f.etat(), 12), x.id)!.contenu).toEqual({ viande: 4 });
  });
  it('avec un saunier : c’est lui qui s’y met, jamais toi ; et la phrase dit qu’il fume toujours de lui-même', async () => {
    for (const h of [0, 4, 6, 8, 10, 12]) {
      const x = unConservoir('fumoir');
      let e = ok(S.commanderConserve(S.avancer(x.e, h), { objetId: x.id, quoi: 'poisson' }));
      for (let k = 0; k < 24; k++) { e = S.avancer(e, 0.5); expect(e.simulation!.personnes[0]!.activite.cle, `${h} h, ${k}`).not.toBe(cle(x.id)); }
      expect(pendu(e, x.id), `${h} h`).toBeGreaterThan(5);
    }
    const y = unConservoir('fumoir');
    let e = ok(S.commanderConserve(y.e, { objetId: y.id, quoi: 'poisson', pour: S.ID_JOUEUR }));
    e = S.avancer(e, 1);
    expect(e.simulation!.personnes[0]!.activite.cle, 'choisi, tu y vas').toBe(cle(y.id));
    expect(renonce({ type: 'fumoir', toujours: true })).toBe('Ce n’est plus commandé. Tes gens fument toujours d’eux-mêmes.');
  });
  it.each(['fumoir', 'sechoir_herbes'] as const)('%s : l’ouvrier qui ne prend pas ce qui attend, choisi ou non, laisse la commande au joueur', (type) => {
    const x = unConservoir(type);
    const lui = x.e.simulation!.personnes.find((p) => p.statut === 'solde')!.id;
    for (const pour of [undefined, lui]) {
      let e = ok(S.reglerAutonomie(x.e, lui, false));
      e = ok(S.commanderConserve(e, { objetId: x.id, quoi: type === 'fumoir' ? 'poisson' : 'herbes', ...(pour !== undefined && { pour }) }));
      expect(S.lireConserves(e, x.id)!.cours!.ordre!.pour, 'la fenêtre ne nomme pas celui qui n’ira pas').toBeUndefined();
      e = S.avancer(e, 24);
      expect(e.simulation!.cuisine!.conserves, String(pour)).toBeUndefined();
      verifierComptes(e);
    }
  });
  it('un ordre donné avant toute commande fume tout, comme avant ; « Y renoncer » l’arrête aussi', () => {
    const x = unConservoir('fumoir', { artisan: false });
    const e = ok(S.ordonner(x.e, S.ID_JOUEUR, { genre: 'conserver', objetId: x.id }, { file: false }));
    expect(e.simulation!.personnes[0]!.ordres[0]!.commande).toBeUndefined();
    expect(pendu(S.avancer(e, 24), x.id), 'tout, à un reste gâté près').toBeGreaterThan(17);
    const c = ok(S.commanderConserve(e, { objetId: x.id, quoi: 'poisson' }));
    const n = ok(S.oublierConserve(c, c.simulation!.cuisine!.conserves![0]!.id));
    expect(pendu(S.avancer(n, 24), x.id)).toBe(0);
  });
  it.each(['fumoir', 'sechoir_herbes'] as const)('%s : un transporteur range d’abord, des jours durant ; la fenêtre dit « Toi », et c’est toi qui le fais, le jour même', (type) => {
    const x = unConservoir(type, { artisan: false });
    // Deux dépôts, là où il y a de la place autour.
    let [e, n] = [x.e, 0];
    for (let d = 4; d < 16 && n < 2; d += 2) for (let a = 0; a < 8 && n < 2; a++) {
      const r = poserExterieur(e, { type: 'aire_depot', point: { x: x.p.x + d * Math.cos((a * Math.PI) / 4), y: x.p.y + d * Math.sin((a * Math.PI) / 4) }, angle: 0 });
      if (r.ok) [e, n] = [r.etat, n + 1];
    }
    expect(n).toBe(2);
    e = engager(batiTout(e), 'transporteur', { x: x.p.x + 5, y: x.p.y + 7 });
    const v = A.lireAtelier(e, x.id)!;
    expect([v.qui?.nom, v.sections[0]!.choses[0]!.mains.map((q) => q.nom)]).toEqual(['Toi', ['Toi']]);
    e = S.avancer(ok(S.commanderConserve(e, { objetId: x.id, quoi: type === 'fumoir' ? 'poisson' : 'herbes' })), 16);
    expect(e.simulation!.cuisine!.conserves).toBeUndefined();
    verifierComptes(e);
  });
});
