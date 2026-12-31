import { describe, expect, it } from 'vitest';
import type { IdRessource } from '../../src/donnees/ressources';
import { coutRessource } from '../../src/economie';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { PALIERS, RECETTES_CUISINE } from '../../src/simulation/donnees/cuisine';
import { ORDRE_CULTURES, TOUTES_CULTURES } from '../../src/simulation/donnees/cultures';
import { NOURRITURE } from '../../src/simulation/donnees/ressources';
import { composer } from '../../src/simulation/gens';
import { ouvrir } from '../../src/simulation/monde';
import { cultureVivriere, listerCultures } from '../../src/simulation/cultures';
import { avec, brancher, ok, rect } from './joueur';

/** Le riz (chapitre 6) : « juste une nourriture de plus ». Une culture comme les autres, sans avantage. */
brancher();
S.lecturesSeveres(true);
const { riz, ble } = TOUTES_CULTURES;
/** Rations d'un mètre carré de bonne terre, cuites au feu. */
const rations = (c: { recolte: object }): number => (Object.entries(c.recolte) as [IdRessource, number][]).reduce((s, [r, q]) => s + q * (NOURRITURE[r]?.cuit ?? 0), 0);
const heures = (c: typeof riz): number => Object.values(c.heures).reduce((s, h) => s + h, 0);

describe('le riz', () => {
  it('ne vaut pas mieux que le reste : moins de vivres que les légumes, moins de valeur par heure qu’un légume, et la même semence rendue', () => {
    expect(rations(riz)).toBeLessThan(rations(TOUTES_CULTURES.legumes));
    // Moulu et cuit, le blé nourrit davantage : quatre gerbes font dix miches d'une demi-ration.
    expect(rations(riz)).toBeLessThan((ble.recolte.ble! / 4) * 10 * NOURRITURE.pain!.cru);
    const parHeure = (c: typeof riz): number => (Object.entries(c.recolte) as [IdRessource, number][]).filter(([r]) => r !== 'graines_plants').reduce((s, [r, q]) => s + q * coutRessource(r), 0) / heures(c);
    expect(parHeure(riz)).toBeLessThan(parHeure(TOUTES_CULTURES.legumes));
    expect(riz.recolte.graines_plants).toBe(ble.recolte.graines_plants);
    expect([RECETTES_CUISINE.riz_legumes.palier, PALIERS[2].atouts.ouvrage]).toEqual([2, 0]);
  });
  it('aime l’eau : la terre humide avant toutes, et la soif le gêne plus que le blé', () => {
    expect(Math.max(...Object.values(riz.sols))).toBe(riz.sols.humide);
    expect(riz.soif).toBeGreaterThan(ble.soif);
    expect([riz.sols.montagne, riz.sols.eau]).toEqual([0, 0]);
  });
  it('se choisit dans la liste, jamais conseillé d’office, et n’existe pas dans une partie sans les cultures nouvelles', () => {
    expect(ORDRE_CULTURES).toContain('riz');
    const { e, d } = avec();
    expect(listerCultures(ouvrir(e)).map((c) => c.id)).not.toContain('riz');
    expect(S.creerChamp(e, rect(d.x + 10, d.y + 24, 5, 5), 'riz').ok).toBe(false);
    const n = ok(S.activerCultures(e)).etat;
    expect(ok(S.creerChamp(n, rect(d.x + 10, d.y + 24, 5, 5), 'riz')).etat.simulation!.parcelles[0]!.culture).toBe('riz');
    for (let jour = 0; jour < 48; jour += 3) {
      const m = ouvrir({ ...n, horloge: { ...n.horloge, jour }, simulation: { ...n.simulation!, pas: jour * 1440 + 480 } });
      expect(cultureVivriere(m)).not.toBe('riz');
      expect(S.cultureConseillee({ ...n, horloge: { ...n.horloge, jour } }).culture).not.toBe('riz');
    }
  });
  it('varie le repas, et la partie se relit', () => {
    expect(composer({ riz: 4, legumes: 4 }, 1, true, [])).toMatchObject({ riz: expect.any(Number) });
    const { e, d } = avec();
    const n = ok(S.creerChamp(ok(S.activerCultures(e)).etat, rect(d.x + 10, d.y + 24, 5, 5), 'riz')).etat;
    const r = M.deserialiser(M.serialiser(n));
    expect(r.ok && r.etat.simulation!.parcelles).toEqual(n.simulation!.parcelles);
  });
});
