import { describe, expect, it, vi } from 'vitest';
import { paysDAteliers } from '../../src/jeu/banc/ateliers';
import { domaine } from '../../src/jeu/banc/domaine';
import { avecSim, batiTout, donner, engager } from '../../src/jeu/banc/ferme';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { brancher, ok } from './joueur';

/** Le choix du repas compte la marche jusqu'au feu ; et personne ne jeûne pour autant, quel que soit l'état du feu. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 180_000 });

describe('la marche jusqu’au feu', () => {
  it('le fondeur mange le pain d’à côté : il ne traverse pas la cour, deux heures durant, pour cuire de la farine', () => {
    for (const heure of [7, 8, 10]) {
      let { e } = paysDAteliers({ metiers: ['fondeur', 'tisserand'], matieres: { farine: 6, bois: 120, laine: 24, minerai_cuivre: 40, cuivre: 12, etain: 6, charbon_bois: 30 }, heure });
      let [porte, repas, faim] = [0, 0, 0];
      let avant = '';
      for (let i = 0; i < 3 * 1440; i++) {
        e = S.avancer(e, 1 / 60);
        const { activite: a, besoins } = e.simulation!.personnes.find((p) => p.vocation === 'fondeur')!;
        faim = Math.max(faim, besoins.faim);
        if (a.genre === 'manger' && a.etape === 'livrer') porte++;
        if (a.genre === 'manger' && a.etape === 'faire' && avant !== 'faire') repas++;
        avant = a.genre === 'manger' ? a.etape ?? '' : '';
      }
      expect(repas, `à ${heure} h`).toBeGreaterThanOrEqual(2);
      expect(faim, `à ${heure} h`).toBeLessThan(0.5);
      expect(porte, `minutes à porter son repas au feu, à ${heure} h`).toBe(0);
    }
  });
});

describe('feu loin, vide, enfermé ou absent : on mange toujours quelque chose', () => {
  type Tas = readonly (readonly ['pain' | 'farine' | 'legumes' | 'viande' | 'ble', number, number, number])[];
  const pays = (tas: Tas, feu: 'garni' | 'vide' | 'enfermé' | 'aucun'): EtatJeu => {
    const d = domaine({ graine: 1 });
    const p = (x: number, y: number): { x: number; y: number } => ({ x: d.o.x + x, y: d.o.y + y });
    const s = d.e.simulation!;
    let e = avecSim(d.e, { stocks: s.stocks.filter((x) => feu !== 'aucun' || x.genre !== 'foyer').map((x) => (x.genre === 'foyer' ? { ...x, contenu: feu === 'vide' ? {} : { bois: 8 } } : x)) });
    // Un mur sans portail autour de chacune des deux maisons qui ont un foyer.
    if (feu === 'enfermé') {
      for (const [x0, x1] of [[0.5, 8.5], [24.5, 33.5]] as const) e = ok(M.creerTraceObjet(e, { type: 'muret_pierre', points: [p(x0, 0.5), p(x1, 0.5), p(x1, 8.5), p(x0, 8.5), p(x0, 0.5)] })).etat;
      e = batiTout(e);
    }
    if (feu === 'garni') e = donner(e, 'bois', 60, p(12, 20));
    for (const [r, q, x, y] of tas) e = donner(e, r, q, p(x, y));
    (['paysan', 'bucheron', 'transporteur'] as const).forEach((metier, i) => { e = engager(e, metier, p(12 + i, 12)); });
    return e;
  };
  const cas: readonly (readonly [string, Tas, 'garni' | 'vide' | 'enfermé' | 'aucun'])[] = [
    ['un feu loin, du cru et du pain', [['pain', 40, 30, 28], ['legumes', 80, 12, 30], ['viande', 40, 20, 16], ['ble', 80, 9, 9]], 'garni'],
    ['un feu loin, rien que de la farine', [['farine', 160, 12, 30]], 'garni'],
    ['le feu vide et pas de bois, de la farine tout près, du pain au loin', [['farine', 80, 12, 14], ['pain', 80, 30, 28]], 'vide'],
    ['un feu enfermé, de la farine tout près, du pain au loin', [['farine', 80, 12, 14], ['pain', 80, 30, 28]], 'enfermé'],
    ['aucun feu, de la farine tout près, des légumes au loin', [['farine', 80, 12, 14], ['legumes', 200, 24, 30]], 'aucun'],
  ];
  it.each(cas)('%s', (_nom, tas, feu) => {
    let e = pays(tas, feu);
    const repas = new Map<string, number>();
    let cuits = 0;
    for (let i = 0; i < 5 * 1440; i++) {
      const avant = new Map(e.simulation!.personnes.map((p) => [p.id, p.besoins.faim]));
      e = S.avancer(e, 1 / 60);
      for (const p of e.simulation!.personnes) {
        if (p.statut === 'libre') continue;
        // Jamais à bout : au plus une nuit de sommeil après l'heure où la faim presse (0,4).
        expect(p.besoins.faim, `${p.id}, minute ${i}`).toBeLessThan(0.65);
        if (p.activite.genre === 'manger' && p.activite.etape === 'faire' && p.activite.cuit) cuits++;
        if (p.besoins.faim < avant.get(p.id)! - 0.05) repas.set(p.id, (repas.get(p.id) ?? 0) + 1);
      }
    }
    if (feu === 'enfermé') expect(cuits).toBe(0);
    for (const p of e.simulation!.personnes) if (p.statut !== 'libre') { expect(repas.get(p.id) ?? 0, p.id).toBeGreaterThanOrEqual(5); expect(p.sante ?? 1, p.id).toBeGreaterThan(0.95); }
  });
});
