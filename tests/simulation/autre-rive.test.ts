import { describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { domaine } from '../../src/jeu/banc/domaine';
import { auJour, avecSim, engager } from '../../src/jeu/banc/ferme';
import { remedier } from '../../src/jeu/interface/vivres';
import * as S from '../../src/simulation';
import { chercherChemin } from '../../src/simulation/chemin';
import { grilleDe } from '../../src/simulation/grille';
import { brancher, ok } from './joueur';

/** L'hiver ferme les gués. Trois jours avant, on prévient qui serait coupé de son feu, et un bouton le fait rentrer (décision du créateur). */
brancher();
vi.setConfig({ testTimeout: 120_000 });
const D = domaine({ graine: 30, taille: 'grande' });
const LUI = 'ouvrier-0';
const de = (e: EtatJeu) => e.simulation!.personnes.find((p) => p.id === LUI)!;
/** De l'autre côté de l'eau : à pied sec, aucun chemin ; par le gué, il y en a un. */
const base = engager(D.e, 'paysan', { x: D.o.x + 12, y: D.o.y + 11 }, LUI);
const chez = base.simulation!.stocks.find((s) => s.genre === 'foyer')!;
const rive = ((): { x: number; y: number } => {
  const g = grilleDe(base);
  for (const r of [70, 90, 110, 130, 150]) for (let k = 0; k < 32; k++) {
    const p = { x: chez.x + Math.cos((k * Math.PI) / 16) * r, y: chez.y + Math.sin((k * Math.PI) / 16) * r };
    const va = (gues: boolean) => chercherChemin(g, p, { x: chez.x, y: chez.y, portee: 1.8 }, () => true, 0, { gues, loin: true });
    if (va(false).motif === 'gue' && va(true).points) return p;
  }
  throw new Error('pas d’autre rive');
})();
/** Le jour `jour` de l'année (l'hiver commence au 38), à midi, là-bas. */
const la = (jour: number, ou = rive): EtatJeu => {
  const e = auJour(base, jour, 12);
  return avecSim(e, { visiteurs: undefined as never, personnes: e.simulation!.personnes.map((p) => (p.id === LUI ? { ...p, ...ou, chemin: [], autonome: false } : p)) });
};
const alerte = (e: EtatJeu) => S.alertes(e).find((a) => a.id === `gue:${LUI}`);

describe('de l’autre côté du gué, l’hiver qui vient', () => {
  it('prévenu trois jours avant, pas plus tôt, et plus une fois l’hiver là', () => {
    expect([33, 34, 35, 36, 37, 38, 40].map((j) => alerte(la(j))?.phrase.replace(/^.*: /, '') ?? null)).toEqual([null, null, 'l’hiver le ferme dans 3 jours.', 'l’hiver le ferme dans 2 jours.', 'l’hiver le ferme demain.', null, null]);
    expect(alerte(la(36))).toMatchObject({ niveau: 'attention', remede: { genre: 'passer_le_gue', personneId: LUI } });
  });
  it('de ce côté-ci, rien à dire', () => {
    expect(alerte(la(36, { x: chez.x + 3, y: chez.y + 3 }))).toBeUndefined();
  });
  it('le bouton le fait rentrer, même hors de portée de voix, avant que le gué ne ferme', () => {
    const r = ok(remedier(la(35), alerte(la(35))!.remede!) as { ok: true; etat: EtatJeu });
    let e = r.etat;
    let rentre = -1;
    for (let h = 1; h <= 60 && rentre < 0; h++) { e = S.avancer(e, 1); if (Math.hypot(de(e).x - chez.x, de(e).y - chez.y) < 20) rentre = h; }
    expect(rentre).toBeGreaterThan(0);
    expect(alerte(e)).toBeUndefined();
  });
});
