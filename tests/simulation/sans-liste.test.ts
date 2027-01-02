import { describe, expect, it } from 'vitest';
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
  // Le banc coche « Produire tout seul » à qui il engage : ici, on part de rien.
  const e = avecSim(unAtelier('metier_tisser').e, { fabrication: undefined });
  const lui = e.simulation!.personnes.find((p) => p.statut === 'solde')!;
  expect(tisse(e)).toBe(0);
  expect(tisse(ok(S.donnerConsignes(e, lui.id, [{ travaux: ['ouvrager'] }])).etat)).toBeGreaterThan(0);
  expect(tisse(ok(S.reglerFabrication(e, lui.id, true)).etat)).toBeGreaterThan(0);
});

describe('scier : ce que dit sa liste, et l’outil qui manque', () => {
  const pays = (bois: number, outils: 'hache' | 'aucun'): EtatJeu => {
    const D = domaine();
    const c = { x: D.o.x + 16, y: D.o.y + 13 };
    let e = sansSouci(vider({ ...D.e, horloge: { ...D.e.horloge, jour: 60, heure: 7, vitesse: 1 } }));
    e = engagerA(engagerA(e, 'paysan', c, 0), 'cuisinier', { x: c.x + 1, y: c.y }, 1);
    e = avecSim(e, { personnes: e.simulation!.personnes.map((q) => (q.contrat ? { ...q, contrat: { ...q.contrat, abrite: 1e9 } } : q)) });
    e = epandre(ok(S.activerOutils(e)).etat, 'bois', bois, { x: c.x, y: c.y + 2 });
    e = avecSim(e, { outils: { ...e.simulation!.outils!, liste: outils === 'aucun' ? [] : [{ id: 'hache-1', outil: 'hache', qualite: 'bois', usure: 0, reparations: 0 }] } });
    return ok(S.reglerEntrepot(e, `maison/${D.halle}`, 'planches', 60)).etat;
  };
  it('le bois qui reste est gardé, et un autre en coupe : il attend, en jaune, sans alerte', () => {
    for (const bois of [4, 11]) {
      let e = pays(bois, 'hache');
      const a = M.blocsVisibles(e, { x0: 0, y0: 0, x1: 200, y1: 200 }).flatMap(({ bx, by }) => M.sauvagesDuBloc(e, bx, by)).find((s) => s.sorte === 'arbre' && M.constructible(M.carteDe(e)!, Math.floor(s.x), Math.floor(s.y)))!;
      // Sur sa terre : ailleurs, personne n'y toucherait.
      e = rallier(e, a);
      e = ok(S.donnerConsignes(ok(S.donnerConsignes(e, 'ouvrier-0', [{ travaux: ['abattre'], zone: { x: a.x, y: a.y, rayon: 10 } }])).etat, 'ouvrier-1', [{ travaux: ['scier'] }])).etat;
      expect(S.sesTravaux(e, 'ouvrier-1')[0]).toEqual({ couleur: 'jaune', phrase: 'Attend du bois : Colin en coupe' });
      expect(S.alertes(e).filter((x) => x.id === 'liste:ouvrier-1')).toEqual([]);
    }
  });
  it('pas une hache au registre : celui qui a « scier » s’en taille une, et scie', () => {
    let e = ok(S.donnerConsignes(pays(30, 'aucun'), 'ouvrier-1', [{ travaux: ['scier'] }])).etat;
    e = S.avancer(e, 48);
    expect(e.simulation!.bilan.fabrique.planches ?? 0).toBeGreaterThan(0);
    expect(e.simulation!.outils!.liste.some((o) => o.outil === 'hache' && o.a === 'ouvrier-1')).toBe(true);
  });
  it('un arbre choisi, et personne qui coupe : le jeu dit quoi faire', () => {
    let e = pays(30, 'hache');
    const a = M.blocsVisibles(e, { x0: 0, y0: 0, x1: 200, y1: 200 }).flatMap(({ bx, by }) => M.sauvagesDuBloc(e, bx, by)).find((s) => s.sorte === 'arbre' && M.constructible(M.carteDe(e)!, Math.floor(s.x), Math.floor(s.y)))!;
    e = rallier(e, a);
    e = ok(S.designer(e, { genre: 'abattre', sauvageId: a.id })).etat;
    expect(S.alertes(e).find((x) => x.id === 'abattre')?.phrase).toBe('Un arbre attend d’être coupé, et personne n’a « Couper du bois » dans ses travaux : ajoute-le dans Gens.');
    e = ok(S.donnerConsignes(e, 'ouvrier-0', [{ travaux: ['abattre'] }])).etat;
    expect(S.alertes(e).some((x) => x.id === 'abattre')).toBe(false);
  });
});
