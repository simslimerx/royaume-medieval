import { describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { auJour, avecSim, engager, ferme, nourrir } from '../../src/jeu/banc/ferme';
import * as S from '../../src/simulation';
import { SANTE } from '../../src/simulation/donnees/besoins';
import { brancher } from './joueur';

/** L'hiver, avec de quoi se chauffer à portée : chacun s'en sert, sans que le joueur ait à y penser. */
brancher();
vi.setConfig({ testTimeout: 120_000 });
const HIVER = 40;
/** Heure par heure : la santé la plus basse, et les heures passées à bout de froid. */
function vivre(e: EtatJeu, heures: number, voir: (e: EtatJeu) => void = () => {}): { e: EtatJeu; sante: number; gelees: number } {
  let [sante, gelees] = [1, 0];
  for (let h = 0; h < heures; h++) {
    e = S.avancer(e, 1);
    voir(e);
    for (const p of e.simulation!.personnes) if (p.statut !== 'libre') { sante = Math.min(sante, p.sante); if (p.besoins.froid >= SANTE.bout) gelees++; }
  }
  return { e, sante, gelees };
}
const feu = (e: EtatJeu, bois: number): EtatJeu => avecSim(e, { stocks: e.simulation!.stocks.map((s) => (s.genre === 'foyer' ? { ...s, contenu: bois ? { bois } : {} } : s)) });
describe('l’hiver, avec un feu à portée', () => {
  it.each([1, 2, 3])('sans lit pour tous, on dort par terre près du feu, pas dans l’étable froide (ferme %i)', (graine) => {
    const f = ferme({ graine });
    let e = nourrir(f, auJour(f.e, HIVER, 8));
    for (const [i, m] of (['paysan', 'charpentier', 'transporteur', 'menuisier'] as const).entries()) e = engager(e, m, { x: f.o.x + f.l + 9 + i, y: f.o.y + 8 }, `ouvrier-${i}`);
    e = avecSim(feu(e, 8), { visiteurs: undefined as never });
    const etable = e.maisons.find((h) => !e.meubles.some((m) => m.maisonId === h.id && m.type === 'foyer'))!.id;
    const r = vivre(e, 72, (x) => { for (const p of x.simulation!.personnes) if (p.activite.genre === 'dormir') expect(p.activite.vers).not.toBe(etable); });
    expect(r.gelees).toBe(0);
    expect(r.sante).toBe(1);
  });
});
