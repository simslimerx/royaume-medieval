import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Peintre } from '../../src/catalogue/peintre';
import { climatPour, generateur } from '../../src/carte';
import { unConservoir } from '../../src/jeu/banc/ateliers';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as A from '../../src/jeu/interface/atelier';
import { brancherCarte } from '../../src/modele';
import * as S from '../../src/simulation';
import { verifierComptes } from '../simulation/verifier';
import { FauxElement, faussePage } from './faux-dom';
import { telephone } from './outils';

/** Le fumoir et le séchoir, dans la fenêtre des ateliers : ce que l'on y touche fait bien ce qui est écrit, et ce qui diffère se dit. */
vi.setConfig({ testTimeout: 60_000 });
beforeAll(() => { brancherCarte(generateur, climatPour); for (const [k, x] of Object.entries(faussePage())) vi.stubGlobal(k, x); });
afterAll(() => vi.unstubAllGlobals());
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
