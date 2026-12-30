import { describe, expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { domaine } from '../../src/jeu/banc/domaine';
import { avecSim, batiTout, donner } from '../../src/jeu/banc/ferme';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { brancher, ok, refus } from './joueur';

/** Une aire de dépôt posée devant l'unique porte : on mourait de faim chez soi, à vingt mètres du pain, et rien ne le disait. */
brancher();
const D = domaine();
const maison = D.e.maisons.find((h) => h.id === D.maison)!;
/** Le milieu de la porte, au bas d'une pièce de cinq mètres sur cinq. */
const porte = { x: D.o.x + 4.5, y: D.o.y + 7 };
const poser = (e: EtatJeu, type: string, dx: number, dy: number) => M.poserExterieur(e, { type, point: { x: porte.x + dx, y: porte.y + dy } });
const lui = (e: EtatJeu): S.Personne => e.simulation!.personnes.find((p) => p.id === S.ID_JOUEUR)!;
const chezLui = (e: EtatJeu, faim: number): EtatJeu => avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, x: porte.x, y: porte.y - 2.5, chemin: [], besoins: { ...p.besoins, faim } } : p)) });

describe('la porte d’une maison', () => {
  it('ne se bouche pas : l’objet qui ne laisserait pas sortir est refusé, à côté il se pose', () => {
    expect(maison.ouvertures.filter((o) => o.type === 'porte')).toHaveLength(1);
    for (const type of ['aire_depot', 'grenier_pilotis']) expect(refus(poser(D.e, type, 0.9, 1.7) as S.ResultatTache)).toMatch(/porte/);
    expect(poser(D.e, 'aire_depot', 0.9, 4.5).ok).toBe(true);
    expect(poser(D.e, 'aire_depot', 5, 1.7).ok).toBe(true);
    // Une petite chose à côté du seuil n'empêche personne de passer.
    expect(poser(D.e, 'lanterne_jardin', 1.4, 0.6).ok).toBe(true);
  });
  it('une seconde porte reste libre : on peut condamner la première', () => {
    const e = ok(M.poserOuvertureAuPoint(D.e, 'porte', { x: D.o.x + 7, y: D.o.y + 4.5 }, 1)).etat;
    expect(poser(e, 'aire_depot', 0.9, 1.7).ok).toBe(true);
  });
  it('déplacer un objet ne la bouche pas non plus', () => {
    const e = ok(poser(D.e, 'aire_depot', 0.9, 6)).etat;
    const r = M.deplacerExterieur(e, e.exterieurs.at(-1)!.id, { x: porte.x + 0.9, y: porte.y + 1.7 });
    expect(r.ok && r.bloque).toBe(true);
    // Il s'arrête où l'on peut encore sortir.
    const la = donner(batiTout((r as { etat: EtatJeu }).etat), 'pain', 30, { x: porte.x + 5, y: porte.y + 6 });
    expect(lui(S.avancer(chezLui(la, 0.6), 6)).besoins.faim).toBeLessThan(0.4);
  });
  it('dans une partie d’avant, où elle l’est déjà, une alerte grave dit pourquoi il ne mange pas ; la chose ôtée, il y va', () => {
    // Elle y est depuis une version qui l'acceptait.
    const la = ok(poser(D.e, 'aire_depot', 0.9, 8)).etat;
    const id = la.exterieurs.at(-1)!.id;
    let e = donner(batiTout({ ...la, exterieurs: la.exterieurs.map((x) => (x.id === id ? { ...x, x: porte.x + 0.9, y: porte.y + 1.7 } : x)) }), 'pain', 30, { x: porte.x + 5, y: porte.y + 6 });
    expect(S.alertes(chezLui(e, 0)).some((a) => a.id.startsWith('enferme:'))).toBe(false);
    e = S.avancer(chezLui(e, 0.6), 2);
    expect(lui(e).besoins.faim).toBeGreaterThan(0.6);
    expect(S.alertes(e).find((a) => a.id.startsWith('enferme:'))).toMatchObject({ niveau: 'grave', ou: { x: porte.x + 0.9, y: porte.y + 1.7 }, phrase: 'Tu es enfermé : quelque chose bouche la sortie. Déplace ce qui est devant la porte.' });
    const libre = S.avancer(ok(M.supprimerExterieur(e, id)).etat, 6);
    expect(lui(libre).besoins.faim).toBeLessThan(0.4);
    expect(S.alertes(libre).some((a) => a.id.startsWith('enferme:'))).toBe(false);
  });
  it('fermée par une palissade en U, l’alerte ne parle pas d’un objet : elle mène devant la porte', () => {
    const [x, y] = [porte.x, porte.y];
    const pose = donner(D.e, 'pain', 30, { x: x + 5, y: y + 9 });
    const u = [{ x: x - 2, y: y + 0.1 }, { x: x - 2, y: y + 3 }, { x: x + 2, y: y + 3 }, { x: x + 2, y: y + 0.1 }];
    const e = S.avancer(chezLui(batiTout(ok(M.creerTraceObjet(pose, { type: 'palissade', points: u })).etat), 0.6), 1);
    const a = S.alertes(e).find((q) => q.id.startsWith('enferme:'));
    expect(a).toMatchObject({ niveau: 'grave', phrase: 'Tu es enfermé : des murs ou une clôture ferment la sortie. Ouvre un passage devant la porte.' });
    expect(Math.hypot(a!.ou!.x - x, a!.ou!.y - y)).toBeLessThan(1);
  });
});
