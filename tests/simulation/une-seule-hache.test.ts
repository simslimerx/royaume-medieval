import { expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { avecSim, batiTout } from '../../src/jeu/banc/ferme';
import { domaine, engagerA, garnir, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { brancher, ok, rallier } from './joueur';
import { verifierComptes } from './verifier';

/**
 * Le défaut rencontré par le créateur : trois personnes, une hache, soixante planches à garder. Le cuisinier sciait tout le bois et gardait la
 * hache ; le paysan, chargé de couper, attendait sans que rien ne le dise. Montage fabriqué, aucune donnée d'une vraie partie.
 */
brancher();
const D = domaine();
const [PAYSAN, CUISINIER] = ['ouvrier-0', 'ouvrier-1'];
const p = (x: number, y: number): { x: number; y: number } => ({ x: D.o.x + x, y: D.o.y + y });
function depart(): { e: EtatJeu; zone: { x: number; y: number; rayon: number } } {
  let e = sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, jour: 60, heure: 7, vitesse: 1 } }));
  e = engagerA(engagerA(e, 'paysan', p(18, 16), 0), 'cuisinier', p(20, 16), 1);
  e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.contrat ? { ...q, contrat: { ...q.contrat, abrite: 1e9 } } : q)) });
  e = batiTout(ok(M.poserExterieur(e, { type: 'aire_couverte', point: p(24, 22) })).etat);
  const aire = e.exterieurs.at(-1)!.id;
  e = ok(S.activerOutils(e)).etat;
  e = avecSim(e, { outils: { ...e.simulation!.outils!, liste: (['hache', 'pelle', 'faux', 'pioche', 'marteau'] as const).map((outil, i) => ({ id: `essai-${i}`, outil, qualite: 'bois' as const, usure: 0, reparations: 0 })) } });
  for (const [r, q] of [['bois', 12], ['planches', 4], ['pierre', 7]] as const) e = garnir(e, aire, r, q);
  e = garnir(e, D.caisse, 'outils', 5);
  e = ok(S.reglerEntrepot(e, `objet/${aire}`, 'planches', 60)).etat;
  const c = p(24, 22);
  const loin = (s: { x: number; y: number }): number => Math.hypot(s.x - c.x, s.y - c.y);
  const arbres = M.blocsVisibles(e, { x0: c.x - 45, y0: c.y - 45, x1: c.x + 45, y1: c.y + 45 }).flatMap(({ bx, by }) => M.sauvagesDuBloc(e, bx, by)).filter((s) => s.sorte === 'arbre' && M.constructible(M.carteDe(e)!, Math.floor(s.x), Math.floor(s.y))).sort((a, b) => loin(a) - loin(b)).slice(0, 8);
  for (const a of arbres) e = rallier(e, a);
  return { e, zone: { x: arbres[0]!.x, y: arbres[0]!.y, rayon: 25 } };
}
it('le paysan coupe, le cuisinier scie : chacun sa hache, et les planches montent', () => {
  const d = depart();
  let e = ok(S.donnerConsignes(ok(S.donnerConsignes(d.e, PAYSAN, [{ travaux: ['abattre', 'ranger'], zone: d.zone }])).etat, CUISINIER, [{ travaux: ['scier'] }])).etat;
  const fait = new Map<string, Set<string>>([[PAYSAN, new Set()], [CUISINIER, new Set()]]);
  for (let i = 0; i < 24 * 4; i++) {
    e = S.avancer(e, 1);
    verifierComptes(e);
    for (const q of e.simulation!.personnes) if (q.activite.genre === 'travailler' && q.activite.cle) fait.get(q.id)?.add(q.activite.cle[0]!);
  }
  expect(fait.get(PAYSAN)!.has('t')).toBe(true);
  expect(fait.get(PAYSAN)!.has('q')).toBe(false);
  expect(fait.get(CUISINIER)!.has('q')).toBe(true);
  expect(new Set(e.simulation!.outils!.liste.filter((o) => o.outil === 'hache').map((o) => o.a))).toEqual(new Set([undefined, PAYSAN, CUISINIER]));
  expect(e.simulation!.bilan.fabrique.planches ?? 0).toBeGreaterThan(20);
});
it('sans liste, personne ne scie ni ne coupe, et le jeu dit quoi faire', () => {
  let { e } = depart();
  for (let i = 0; i < 40; i++) { e = S.avancer(e, 1); expect(e.simulation!.personnes.some((q) => q.statut === 'solde' && q.activite.cle?.[0] === 'q')).toBe(false); }
  expect(S.alertes(e).find((a) => a.id === 'entrepots')?.cause).toBeDefined();
});
