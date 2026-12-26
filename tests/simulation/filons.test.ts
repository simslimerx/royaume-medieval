import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { RESSOURCES } from '../../src/donnees/ressources';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { ETAGES_MINE, FILONS_MINE } from '../../src/simulation/donnees/montagne';
import { JOURS_ANNEE } from '../../src/carte/contrat';
import { filonDeLaCase, poche } from '../../src/simulation/filons';
import { blocDe } from '../../src/simulation/roche';
import { brancher, ok } from './joueur';
import { allume, auPied, chacunASaPlace, galerie, joueur, jusqua, metier, mine, miner, profonde, relue } from './mine-outils';
import { verifierComptes } from './verifier';

brancher();
const ETAGES = [-1, -2, -3, -4, -5] as const;
const blocs = Array.from({ length: 6400 }, (_, i) => `${i % 80},${Math.floor(i / 80)}`);
/** Un filon posé pour l'essai, dans le bloc de cette case. */
const avecFilon = (e: EtatJeu, c: { x: number; y: number }, etage: number, ressource: string, reste: number): EtatJeu => miner(e, { filons: [...mine(e).filons!, { bloc: blocDe(c), etage, ressource: ressource as 'charbon', reste }] });
const extraits = (e: EtatJeu, r: string): number => (e.simulation!.bilan.recolte as Record<string, number>)[r] ?? 0;

describe('le tirage', () => {
  it('les cinq tailles, et chaque minerai pas plus haut que son étage', () => {
    const { e } = profonde();
    expect(ETAGES.map((n) => ETAGES_MINE[n]!.poche)).toEqual([60, 120, 300, 800, 2000]);
    for (const n of ETAGES) {
      const l = blocs.flatMap((b) => poche(e, n, b) ?? []);
      expect(l.length / blocs.length).toBeGreaterThan(0.09);
      expect(l.length / blocs.length).toBeLessThan(0.15);
      expect(new Set(l.map((x) => x.taille))).toEqual(new Set([ETAGES_MINE[n]!.poche]));
      const vus = new Set(l.map((x) => x.ressource));
      expect(vus).toEqual(new Set(FILONS_MINE.filter((q) => q.des >= n).map((q) => q.ressource)));
      const siens = l.filter((x) => FILONS_MINE.find((q) => q.ressource === x.ressource)!.des === n).length / l.length;
      expect(siens).toBeGreaterThan(0.5);
    }
  });
  it('toujours le même pour le même pays, un autre à chaque étage et après un effondrement', () => {
    const { e } = profonde();
    const lire = (x: EtatJeu, n: number): string => blocs.map((b) => poche(x, n, b)?.ressource ?? '').join();
    expect(lire(e, -2)).toBe(lire(relue(e), -2));
    expect(lire(e, -4)).not.toBe(lire(e, -5));
    const tombe = miner(e, { tirages: Object.fromEntries(blocs.map((b) => [`-2/${b}`, 1])) });
    expect(lire(tombe, -2)).not.toBe(lire(e, -2));
    expect(lire(tombe, -3)).toBe(lire(e, -3));
  });
  it('mithril et runite n’existent pas tant que les légendes sont éteintes ; allumées, rien d’autre ne bouge', () => {
    const { e } = profonde();
    const noms = (x: EtatJeu, n: number): (string | null)[] => blocs.map((b) => poche(x, n, b)?.ressource ?? null);
    for (const n of ETAGES) expect(noms(e, n).join()).not.toMatch(/mithril|runite/);
    const l = ok(S.activerLegendes(e)).etat;
    for (const n of [-1, -2, -3]) expect(noms(l, n)).toEqual(noms(e, n));
    for (const n of [-4, -5]) {
      const [avant, apres] = [noms(e, n), noms(l, n)];
      const neufs = apres.filter((r) => r && /mithril|runite/.test(r)).length;
      expect(neufs).toBeGreaterThan(10);
      expect(neufs).toBeLessThan(100);
      apres.forEach((r, i) => { if (!r || !/mithril|runite/.test(r)) expect(r).toBe(avant[i]); });
    }
  });
});

describe('au premier étage, les gisements de la carte', () => {
  it('le charbon et le fer y restent ; l’or inconnu descend, l’or déjà trouvé reste, en une poche de 60', () => {
    const l = auPied();
    const c = M.carteDe(l.e)!;
    const vrais = c.gisements;
    const p = { x: l.case_(4).x + 0.5, y: l.case_(4).y + 0.5 };
    const seul = (ressource: string, connus: number[]): EtatJeu => {
      (c as { gisements: unknown }).gisements = [{ ressource, x: p.x, y: p.y, rayon: 5, richesse: 0.8 }];
      return allume(miner(l.e, { connus, creusees: galerie(l, 1, 6) }));
    };
    try {
      const inconnu = seul('or', []);
      expect(mine(inconnu)).toMatchObject({ gardes: [], filons: [] });
      expect(filonDeLaCase(inconnu, 'galerie', l.case_(3), -1, [])?.ressource).not.toBe('minerai_or');
      const garde = seul('or', [0]);
      expect(mine(garde).gardes).toEqual([0]);
      expect(mine(garde).filons).toHaveLength(1);
      expect(mine(garde).filons![0]).toMatchObject({ etage: -1, ressource: 'minerai_or', reste: 60 });
      expect(S.filons(garde).map((f) => f.ressource)).toEqual(['or']);
      const fer = seul('fer', [0]);
      expect(mine(fer).filons!.length).toBeGreaterThan(1);
      for (const f of mine(fer).filons!) expect(f).toMatchObject({ ressource: 'minerai_fer', reste: 60 });
      expect(filonDeLaCase(seul('fer', []), 'galerie', l.case_(3), -1, [])).toEqual({ ressource: 'minerai_fer', taille: 60 });
      // Effondré, le gisement n'y est plus.
      const b = blocDe(l.case_(4));
      const tombe = miner(fer, { tirages: { [`-1/${b}`]: 1 } });
      expect(S.filons(tombe)).toEqual([]);
    } finally { (c as { gisements: unknown }).gisements = vrais; }
  });
  it('creuser ne donne plus que de la pierre : le minerai se frappe', () => {
    const l = auPied();
    const c = M.carteDe(l.e)!;
    const vrais = c.gisements;
    try {
      (c as { gisements: unknown }).gisements = [{ ressource: 'fer', x: l.case_(3).x + 0.5, y: l.case_(3).y + 0.5, rayon: 4, richesse: 0.8 }];
      let e = ok(S.reglerImportance(allume(l.e), 'extraire', 0)).etat;
      e = ok(S.creuser(e, 'galerie', galerie(l, 1, 4))).etat;
      e = jusqua(e, (x) => !x.simulation!.chantiers.length);
      expect(extraits(e, 'fer')).toBe(0);
      expect(extraits(e, 'pierre')).toBe(8);
      expect(mine(e).filons!.length).toBeGreaterThan(0);
      verifierComptes(e);
    } finally { (c as { gisements: unknown }).gisements = vrais; }
  }, 60_000);
});

describe('frapper', () => {
  it('une poche de 60 donne 60 morceaux, un par coup, puis plus rien ; la galerie reste', () => {
    const l = auPied();
    let e = avecFilon(miner(allume(l.e), { creusees: galerie(l, 1, 6) }), l.case_(6), -1, 'minerai_fer', 60);
    let avant = 0;
    for (let h = 0; h < 24 * 25 && mine(e).filons![0]!.reste > 0; h++) {
      e = S.avancer(e, 1);
      const n = extraits(e, 'minerai_fer');
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(avant);
      expect(n + Math.ceil(mine(e).filons![0]!.reste - 1e-6)).toBe(60);
      avant = n;
    }
    expect(avant).toBe(60);
    expect(mine(e).filons).toEqual([expect.objectContaining({ reste: 0 })]);
    e = S.avancer(e, 48);
    expect(extraits(e, 'minerai_fer')).toBe(60);
    expect(S.lireEtages(e)!.etages[0]!.filons).toEqual([]);
    expect(S.lireEtages(e)!.etages[0]!.galeries).toHaveLength(6);
    verifierComptes(e);
  }, 90_000);

  it('dix coups par jour pour un mineur seul au premier étage, et moins au fond', () => {
    const l = profonde();
    const jours = 12;
    const vus: Record<number, number> = {};
    for (const n of ETAGES) {
      const r = FILONS_MINE.find((q) => q.des === n && q.ressource !== 'charbon')!.ressource;
      let e = avecFilon(metier(l.e, { mineur: 1 }), l.case_(n === -1 ? 4 : 7), n, r, 2000);
      e = S.avancer(e, 24 * jours);
      vus[n] = extraits(e, r) / jours;
      chacunASaPlace(e);
      verifierComptes(e);
      if (process.env['MESURE']) console.log(`étage ${n} : ${vus[n]!.toFixed(1)} ${r} par jour, ${Math.round(vus[n]! * JOURS_ANNEE * RESSOURCES[r].valeur!)} pièces par an`);
    }
    for (const n of ETAGES) {
      expect(vus[n]!, `étage ${n}`).toBeGreaterThan(ETAGES_MINE[n]!.coups * 0.9);
      expect(vus[n]!, `étage ${n}`).toBeLessThan(ETAGES_MINE[n]!.coups * 1.1);
    }
  }, 120_000);

  it('l’argent demande un mineur ; le fer, non ; et frapper ne rend pas mineur', () => {
    const l = profonde();
    const argent = avecFilon(l.e, l.case_(7), -3, 'minerai_argent', 300);
    expect(S.lireEtages(argent)!.etages[2]!.filons[0]).toMatchObject({ ressource: 'minerai_argent', reste: 300, taille: 300, raison: expect.stringMatching(/mineur/) });
    const id = S.lireEtages(argent)!.etages[2]!.filons[0]!.id;
    expect(S.exploiterFilon(argent, S.ID_JOUEUR, id)).toMatchObject({ ok: false });
    expect(S.alertes(argent).some((a) => /mineur pour ce filon/.test(a.phrase))).toBe(true);
    expect(extraits(S.avancer(argent, 24), 'minerai_argent')).toBe(0);
    let fer = avecFilon(l.e, l.case_(7), -3, 'minerai_fer', 300);
    fer = ok(S.exploiterFilon(fer, S.ID_JOUEUR, S.lireEtages(fer)!.etages[2]!.filons[0]!.id)).etat;
    fer = jusqua(fer, (x) => extraits(x, 'minerai_fer') >= 3, 3);
    expect(joueur(fer)).toMatchObject({ etage: -3 });
    expect(joueur(fer).metiers.mineur).toBeUndefined();
  }, 60_000);
});
