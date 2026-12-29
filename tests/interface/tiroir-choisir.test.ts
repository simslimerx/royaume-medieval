import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { Peintre } from '../../src/catalogue/peintre';
import { avecSim } from '../../src/jeu/banc/ferme';
import type { EtatJeu } from '../../src/jeu/contrat';
import { creerMenuMeubler } from '../../src/jeu/interface/meubler';
import { type Contenu, tiroirOutilMur, tiroirOutilSol } from '../../src/jeu/interface/tiroirs/contenus';
import { peupler } from '../../src/jeu/interface/morceaux';
import * as M from '../../src/modele';
import { type FauxElement, faussePage } from './faux-dom';
import { telephone } from './outils';

/** Dans Bâtir, toucher une carte la choisit : « pas capable de sélectionner le bois comme sol ». */
beforeAll(() => { M.brancherCarte(generateur, climatPour); for (const [k, v] of Object.entries({ ...faussePage(), innerWidth: 360, innerHeight: 740 })) vi.stubGlobal(k, v); });
afterAll(() => void vi.unstubAllGlobals());
/** Un pays neuf avec sa caravane, et ce qu'il faut de bûches. */
function neuf(bois: number, niveau = 1): EtatJeu {
  const e = peupler(M.nouvellePartieCarte({ taille: 'petite', graine: 7 }));
  const s = e.simulation!;
  return avecSim(e, { richesse: { ...s.richesse!, niveau, rang: Math.ceil(niveau / 5) }, stocks: s.stocks.map((x) => ({ ...x, contenu: { ...x.contenu, bois, planches: 0 } })) });
}
function ouvrir(etat: EtatJeu, quoi: typeof tiroirOutilSol) {
  const { s } = telephone(etat);
  const peintre = { poser: () => {}, oublier: () => {} } as unknown as Peintre;
  const menu = creerMenuMeubler(peintre, { etat: () => s.partie.etat }, {} as never);
  const versions = vi.spyOn(menu, 'versions').mockImplementation(() => {});
  const tiroir: Contenu = quoi(s, peintre);
  const carte = (cle: string): FauxElement => (tiroir.corps as unknown as FauxElement).tous().find((x) => x.dataset['cle'] === cle)!;
  const toucher = (cle: string): void => { carte(cle).click(); tiroir.rafraichir(); };
  return { s, versions, carte, toucher };
}
for (const bois of [49, 1]) it(`le sol de bois se choisit d’un seul toucher, avec ${bois} bûche(s)`, () => {
  const e = neuf(bois);
  expect(e.simulation!.caravane!.lot.plancher).toBeGreaterThan(0);
  const { s, versions, carte, toucher } = ouvrir(e, tiroirOutilSol);
  expect(s.brosse.sol).toBe('gravier');
  // Dehors, un sol se peint pour rien : ni la caravane ni un maçon n'ont à être nommés.
  for (const cle of ['b-sol-bois', 'b-sol-pierre', 'b-sol-terre']) expect(carte(cle).querySelector('.dispo')!.textContent, cle).toBe('Possible');
  toucher('b-sol-bois');
  expect(s.brosse.sol).toBe('bois');
  expect([carte('b-sol-bois'), carte('b-sol-allee')].map((x) => x.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
  expect(versions).not.toHaveBeenCalled();
  // Déjà choisie, elle ouvre ses détails.
  toucher('b-sol-bois');
  expect(versions).toHaveBeenCalledTimes(1);
  toucher('b-sol-pierre');
  expect(s.brosse.sol).toBe('pierre');
});
it('plusieurs versions : celle que montre la carte est prise aussitôt, et le petit menu propose les autres', () => {
  const { s, versions, carte, toucher } = ouvrir(neuf(49, 30), tiroirOutilSol);
  expect(Number(carte('b-sol-bois').querySelector('.combien')!.textContent)).toBeGreaterThan(1);
  toucher('b-sol-bois');
  expect(carte('b-sol-bois').getAttribute('aria-pressed')).toBe('true');
  expect(versions).toHaveBeenCalledTimes(1);
  expect(s.brosse.sol).not.toBe('gravier');
});
it('de même pour le mur à tracer ; ce que l’on ne sait pas faire se dit sur la carte, et s’explique au toucher', () => {
  const { s, carte, toucher } = ouvrir(neuf(49, 8), tiroirOutilMur);
  expect(carte('b-mur-pierre').querySelector('.dispo')!.textContent).toBe('Maçon');
  const dit = vi.spyOn(s, 'avis');
  toucher('b-mur-pierre');
  expect(s.materiaux.mur).toMatch(/^pierre/);
  expect(dit.mock.calls.map((x) => x[0]).join()).toMatch(/maçon/);
});
