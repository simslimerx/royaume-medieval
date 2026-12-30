import { expect, it, vi } from 'vitest';
import { domaine } from '../../src/jeu/banc/domaine';
import { auJour, donner, engager } from '../../src/jeu/banc/ferme';
import * as M from '../../src/modele';
import { creerAlea } from '../../src/rendu/alea';
import * as S from '../../src/simulation';
import { gesteAuHasard } from './au-hasard';
import { tenter } from './comptes';
import { type Annee, bonJoueur, brancher, nouvelle, ok } from './joueur';

/**
 * Un joueur errant, à l'entrée de l'hiver : il envoie les gens à cent, trois cents ou quatre cents mètres, au hasard. Du pain et du bois au village.
 * Pays 24 : le feu est à cent trente mètres à vol d'oiseau, à deux cent cinquante par le vrai chemin. Pays 30 : l'hiver ferme le gué derrière lui.
 */
brancher();
vi.setConfig({ testTimeout: 120_000 });
it.each([24, 30])('la rivière entre lui et son feu : il compte le vrai chemin, et rentre (pays %i)', (graine) => {
  const a = creerAlea(7000 + graine);
  const d = domaine({ graine, taille: 'grande' });
  const { o } = d;
  const { cote } = M.carteDe(d.e)!;
  const dans = (v: number): number => Math.min(cote - 2, Math.max(1, v));
  const la = { x: o.x + 12, y: o.y + 9 };
  let e = auJour(engager(donner(donner(d.e, 'pain', 240, la), 'bois', 140, { x: la.x + 2, y: la.y }), 'paysan', { x: la.x, y: la.y + 2 }, 'ouvrier-0'), 34, 8);
  for (let h = 0; h < 9 * 24; h++) {
    if (e.horloge.heure >= 5 && e.horloge.heure < 6) {
      if (S.joursDeNourriture(e) < 8) e = donner(e, 'pain', 40, la);
      if (S.quantiteDe(e, 'bois') < 20) e = donner(e, 'bois', 60, { x: la.x + 2, y: la.y });
    }
    if (a.chance(0.08)) {
      const r = a.choix([80, 150, 300, 400]);
      const t = a.entre(0, 6.28);
      const but = { x: dans(o.x + 20 + r * Math.cos(t)), y: dans(o.y + 20 + r * Math.sin(t)) };
      e = a.chance(0.5) ? tenter(e, S.allerA(e, but)) : tenter(e, S.ordonner(e, a.choix(e.simulation!.personnes.filter((p) => p.statut === 'joueur' || p.statut === 'solde')).id, { genre: 'aller', vers: but }, { file: false }));
    }
    e = S.avancer(e, 1);
    for (const p of e.simulation!.personnes) if (p.statut !== 'libre') expect(p.sante, `${p.id}, jour ${(h / 24).toFixed(1)}`).toBeGreaterThan(0.25);
  }
});

/** Pays neuf 5 : la cruche vide et l'hiver. La soif l'envoyait remplir la cruche, le froid le ramenait au feu deux mètres plus loin, et ainsi de suite : 196 heures à bout de soif, du bois et du pain plein la cour. */
it('transi et assoiffé, il finit de se chauffer puis va boire, au lieu d’aller sans fin de l’un à l’autre', () => {
  const a = creerAlea(7005);
  let e = ok(S.activerSoif(nouvelle(5))).etat;
  const { depart } = M.carteDe(e)!;
  const agir = bonJoueur();
  const annee = { journal: [] as string[] } as Annee;
  let [suite, pire] = [0, 0];
  for (let h = 0; h < 48 * 24; h++) {
    if (a.chance(0.12)) e = gesteAuHasard(e, a, { x: depart.x - 20, y: depart.y - 20 });
    if (Math.floor(e.horloge.heure) % 3 === 0) e = agir(e, annee);
    e = S.avancer(e, 1);
    const p = e.simulation!.personnes.find((x) => x.id === S.ID_JOUEUR)!;
    suite = (p.besoins.soif ?? 0) >= 0.97 ? suite + 1 : 0;
    pire = Math.max(pire, suite);
    expect(p.sante, `jour ${(h / 24).toFixed(1)}`).toBeGreaterThan(0.25);
  }
  expect(pire).toBeLessThan(12);
});
