import { expect, it } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { avecSim } from '../../src/jeu/banc/ferme';
import { unAtelier } from '../../src/jeu/banc/ateliers';
import { domaine, engagerA, epandre, sansSouci, vider } from '../../src/jeu/banc/entrepots';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { brancher, ok, rallier } from './joueur';

/** Sans liste, on ne coupe ni ne transforme (décision du créateur). Montages du vérificateur indépendant. */
brancher();
function abatteurs(consignes: Readonly<Record<string, readonly S.GenreTravail[]>>, heures = 72): ReadonlySet<string> {
  const D = domaine();
  const c = { x: D.o.x + 24, y: D.o.y + 22 };
  let e = sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, jour: 60, heure: 7, vitesse: 1 } }));
  e = engagerA(engagerA(e, 'paysan', { x: c.x - 6, y: c.y - 6 }, 0), 'cuisinier', { x: c.x - 4, y: c.y - 6 }, 1);
  e = epandre(ok(S.activerOutils(e)).etat, 'bois', 12, { x: c.x - 8, y: c.y - 8 });
  e = ok(S.reglerEntrepot(e, `maison/${D.halle}`, 'bois', 40)).etat;
  const loin = (s: { x: number; y: number }): number => Math.hypot(s.x - c.x, s.y - c.y);
  const arbres = M.blocsVisibles(e, { x0: c.x - 60, y0: c.y - 60, x1: c.x + 60, y1: c.y + 60 }).flatMap(({ bx, by }) => M.sauvagesDuBloc(e, bx, by)).filter((s) => s.sorte === 'arbre' && M.constructible(M.carteDe(e)!, Math.floor(s.x), Math.floor(s.y))).sort((a, b) => loin(a) - loin(b)).slice(0, 8);
  for (const a of arbres) e = rallier(e, a);
  for (const [id, travaux] of Object.entries(consignes)) e = ok(S.donnerConsignes(e, id, [{ travaux, ...(travaux.includes('abattre') && { zone: { x: arbres[0]!.x, y: arbres[0]!.y, rayon: 25 } }) }])).etat;
  const abat = new Set<string>();
  for (let i = 0; i < heures * 2; i++) { e = S.avancer(e, 0.5); for (const p of e.simulation!.personnes) if (e.simulation!.taches.some((t) => t.genre === 'abattre' && p.activite.cle === `t:${t.id}`)) abat.add(p.nom); }
  return abat;
}
it('l’arbre choisi par un autre dans sa zone n’est pas pour lui', () => {
  expect([...abatteurs({ 'ouvrier-0': ['abattre'] })]).toEqual(['Colin']);
});
it('ni pour celui dont la liste ne dit que « scier »', () => {
  expect([...abatteurs({ 'ouvrier-0': ['abattre'], 'ouvrier-1': ['scier'] })]).toEqual(['Colin']);
});
const tisse = (e0: EtatJeu): number => {
  let e: EtatJeu = { ...e0, horloge: { ...e0.horloge, vitesse: 1 } };
  e = avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.statut === 'joueur' ? { ...p, autonome: false } : p)) });
  return S.avancer(e, 30).simulation!.bilan.fabrique.tissu ?? 0;
};
it('un tisserand ne tisse que si on le lui a confié, ou s’il produit tout seul', () => {
  const { e } = unAtelier('metier_tisser');
  const lui = e.simulation!.personnes.find((p) => p.statut === 'solde')!;
  expect(tisse(e)).toBe(0);
  expect(tisse(ok(S.donnerConsignes(e, lui.id, [{ travaux: ['ouvrager'] }])).etat)).toBeGreaterThan(0);
  expect(tisse(ok(S.reglerFabrication(e, lui.id, true)).etat)).toBeGreaterThan(0);
});
