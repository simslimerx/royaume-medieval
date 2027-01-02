import { describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type Domaine, domaine } from '../../src/jeu/banc/domaine';
import { auJour, avecSim, donner, engager, ferme, nourrir } from '../../src/jeu/banc/ferme';
import * as M from '../../src/modele';
import { ajouterPlages } from '../../src/modele/masque';
import * as S from '../../src/simulation';
import { SANTE } from '../../src/simulation/donnees/besoins';
import { brancher, ok } from './joueur';

/** L'hiver, avec de quoi se chauffer à portée : chacun s'en sert, sans que le joueur ait à y penser. */
brancher();
vi.setConfig({ testTimeout: 120_000 });
const HIVER = 40;
const lui = (e: EtatJeu, id: string = S.ID_JOUEUR): S.Personne => e.simulation!.personnes.find((p) => p.id === id)!;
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
/** Le domaine en hiver : du pain, du bois, le feu de la maison garni, personne d'autre. */
function hiver(d: Domaine, heure: number, bois = 8): EtatJeu {
  const e = donner(donner(auJour(d.e, HIVER, heure), 'pain', 60, { x: d.o.x + 9, y: d.o.y + 5 }), 'bois', 60, { x: d.o.x + 9, y: d.o.y + 7 });
  return feu(avecSim(e, { visiteurs: undefined as never }), bois);
}
/** On l'envoie du doigt à cette distance ; le pays est déjà découvert, il ne s'arrête pas au bord de la brume. */
function envoyer(e0: EtatJeu, metres: number): { e: EtatJeu; but: { x: number; y: number } } {
  const { decouvert } = e0.carte!;
  const e = { ...e0, carte: { ...e0.carte!, decouvert: ajouterPlages(decouvert, new Map(Array.from({ length: decouvert.hauteur }, (_, y) => [y, [0, decouvert.largeur]]))) } };
  const p = lui(e);
  for (let k = 0; k < 32; k++) {
    const but = { x: p.x + Math.cos((k * Math.PI) / 16) * metres, y: p.y + Math.sin((k * Math.PI) / 16) * metres };
    const r = S.allerA(e, but);
    if (r.ok && lui(S.avancer((r as { etat: EtatJeu }).etat, 0.3)).chemin.length > 1) return { e: (r as { etat: EtatJeu }).etat, but };
  }
  throw new Error(`Rien à ${metres} m.`);
}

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

  it('en route le soir, il rentre dormir au chaud plutôt que dans la neige, repart le matin, et arrive', () => {
    const { e, but } = envoyer(hiver(domaine({ graine: 3, taille: 'grande' }), 17), 90);
    let [arrive, dehors] = [false, 0];
    // Arrivé, il repart à l'ouvrage au bout de quelques minutes : on regarde toutes les cinq minutes, pas toutes les heures.
    let [x, sante] = [e, 1];
    for (let i = 0; i < 96 * 12; i++) {
      x = S.avancer(x, 1 / 12);
      const p = lui(x);
      if (Math.hypot(p.x - but.x, p.y - but.y) < 6) arrive = true;
      if (p.activite.genre === 'dormir' && p.activite.etape === 'faire' && M.pieceSous(x, p) === null) dehors++;
      sante = Math.min(sante, p.sante);
    }
    expect(arrive).toBe(true);
    expect(dehors).toBe(0);
    expect(sante).toBeGreaterThan(0.9);
  });

  it.each([[2, 400], [3, 250], [3, 700]])('trop loin pour l’hiver, il renonce tant qu’il a la santé de rentrer, et le dit (pays %i, %i m)', (graine, metres) => {
    const phrases = new Set<string>();
    const r = vivre(envoyer(hiver(domaine({ graine, taille: 'grande' }), 17), metres).e, 168, (x) => { for (const a of S.alertes(x)) phrases.add(a.phrase); });
    expect(r.sante).toBeGreaterThan(0.25);
    expect([...phrases]).toContain('Trop froid pour aller si loin : retour près du feu.');
    // Rentré, il se remet : il ne repart pas geler.
    expect(lui(r.e).besoins.froid).toBeLessThan(0.8);
    expect(lui(r.e).sante).toBeGreaterThan(r.sante + 0.2);
  });

  it('transi loin de chez lui, il ne s’éloigne pas encore pour aller boire : il rentre', () => {
    const d = domaine({ graine: 3, taille: 'grande' });
    const e = hiver(d, 9);
    const chez = lui(e);
    // Là où l'eau la plus proche est du mauvais côté.
    let vus = 0;
    for (const metres of [130, 190, 250]) for (let k = 0; k < 24; k++) {
      const la = { x: chez.x + Math.cos((k * Math.PI) / 12) * metres, y: chez.y + Math.sin((k * Math.PI) / 12) * metres };
      const mis = (soif: number, froid: number): S.Personne => lui(S.avancer(avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, ...la, chemin: [], sante: 0.6, besoins: { faim: 0.1, sommeil: 0.1, repos: 0, froid, soif } } : p)) }), 0.2));
      const boit = mis(0.65, 0).activite;
      if (boit.genre !== 'boire' || !boit.lieu || Math.hypot(boit.lieu.x - la.x, boit.lieu.y - la.y) < 70 || Math.hypot(boit.lieu.x - chez.x, boit.lieu.y - chez.y) < metres + 20) continue;
      vus++;
      expect(mis(0.65, 1).activite.genre).toBe('se_chauffer');
      // À bout de soif, il boit d'abord.
      expect(mis(0.95, 1).activite.genre).toBe('boire');
    }
    expect(vus).toBeGreaterThan(0);
  });

  it.each([[3, false], [2, true]] as const)('rentré dormir près d’un foyer vide, il le garnit d’abord : au matin il est réchauffé (pays %i, en route : %s)', (graine, enRoute) => {
    const e0 = hiver(domaine({ graine, taille: 'grande' }), 21, 0);
    const las = avecSim(e0, { personnes: e0.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, besoins: { ...p.besoins, froid: 0.55, sommeil: 0.8, faim: 0.1 } } : p)) });
    const r = vivre(enRoute ? envoyer(las, 300).e : las, 9);
    expect(r.gelees).toBe(0);
    expect(lui(r.e).besoins.froid).toBeLessThan(0.3);
    expect(lui(r.e).besoins.sommeil).toBeLessThan(0.5);
  });
});
