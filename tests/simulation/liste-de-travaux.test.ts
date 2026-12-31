import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { avecSim, donner } from '../../src/jeu/banc/ferme';
import { domaine, engagerA, epandre, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { brancher, ok } from './joueur';

/** Transformer une ressource : seulement qui l'a dans sa liste, ou qui produit tout seul (décision du créateur, 31 décembre). */
brancher();
const D = domaine();
const HALLE = `maison/${D.halle}`;
const [COLIN, AUBIN] = ['ouvrier-0', 'ouvrier-1'];
const p = (x: number, y: number): { x: number; y: number } => ({ x: D.o.x + x, y: D.o.y + y });
/** Deux ouvriers, du bois, et douze planches à garder. */
function depart(): EtatJeu {
  let e = sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, jour: 60, heure: 7, vitesse: 1 } }));
  e = donner(e, 'outils', 8, p(10, 13));
  e = engagerA(engagerA(e, 'paysan', p(16, 13), 0), 'cuisinier', p(17, 13), 1);
  e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.contrat ? { ...q, contrat: { ...q.contrat, abrite: 1e9 } } : q)) });
  return ok(S.reglerEntrepot(epandre(e, 'bois', 40, p(16, 14), 24), HALLE, 'planches', 12)).etat;
}
const planches = (e: EtatJeu): number => e.simulation!.bilan.fabrique.planches ?? 0;
const ligne = (e: EtatJeu): S.LigneEntrepot => S.lireEntrepot(e, HALLE)!.lignes.find((l) => l.ressource === 'planches')!;
const confier = (e: EtatJeu, id: string, travaux: readonly S.GenreTravail[]): EtatJeu => ok(S.donnerConsignes(e, id, [{ travaux }])).etat;
/** Avance, et dit qui a scié. */
function scieurs(e: EtatJeu, heures: number): { e: EtatJeu; qui: ReadonlySet<string> } {
  const qui = new Set<string>();
  for (let i = 0; i < heures * 4; i++) { e = S.avancer(e, 1 / 4); for (const q of e.simulation!.personnes) if (q.activite.cle?.[0] === 'q') qui.add(q.id); }
  return { e, qui };
}

describe('sans liste, personne ne transforme', () => {
  it('le bois reste du bois, et le jeu dit quoi faire', () => {
    const e = depart();
    expect(ligne(e).phrase).toBe('Colin saurait faire les planches : ajoute « Scier des planches » à ses travaux, dans Gens.');
    const r = scieurs(e, 30);
    expect([planches(r.e), r.qui.size]).toEqual([0, 0]);
  });
  it('« Scier des planches » dans sa liste : lui, et lui seul', () => {
    const r = scieurs(confier(depart(), AUBIN, ['scier']), 48);
    expect(planches(r.e)).toBeGreaterThanOrEqual(12);
    expect([...r.qui]).toEqual([AUBIN]);
  });
  it('même s’il ne prend rien de lui-même', () => {
    const r = scieurs(ok(S.reglerAutonomie(confier(depart(), COLIN, ['scier']), COLIN, false)).etat, 48);
    expect(planches(r.e)).toBeGreaterThanOrEqual(12);
  });
  it('« Produire tout seul » : il scie sans qu’on le lui confie', () => {
    const r = scieurs(ok(S.reglerFabrication(depart(), COLIN, true)).etat, 48);
    expect(planches(r.e)).toBeGreaterThanOrEqual(12);
    expect([...r.qui]).toEqual([COLIN]);
  });
  it('une partie d’avant se rouvre : plus personne ne fabrique sans qu’on le demande', () => {
    const e = depart();
    const brut = JSON.parse(M.serialiser(e)) as { simulation?: Record<string, unknown> } & Record<string, unknown>;
    const avec = JSON.stringify(brut).replace('"entrepots":', `"fabrication":{"joueur":true,"sauf":["${AUBIN}"]},"entrepots":`);
    const lu = M.deserialiser(avec);
    expect(lu.ok && lu.etat.simulation!.fabrication).toEqual({ joueur: true });
  });
});

describe('les planches d’un chantier', () => {
  const chantier = (): EtatJeu => {
    const e = depart();
    return ok(S.reglerEntrepot(ok(M.poserExterieur(e, { type: 'aire_couverte', point: p(24, 22) })).etat, HALLE, 'planches', 0)).etat;
  };
  it('un employé sans liste ne les scie pas ; celui qui en est chargé, oui', () => {
    expect(scieurs(chantier(), 30).qui.size).toBe(0);
    const r = scieurs(confier(chantier(), COLIN, ['scier']), 30);
    expect([...r.qui]).toEqual([COLIN]);
  });
});
