import { expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import { METIERS } from '../../src/donnees/metiers';
import type { IdRessource } from '../../src/donnees/ressources';
import { coutRessource } from '../../src/economie';
import * as S from '../../src/simulation';
import { ELEVAGE, SURNOMBRE } from '../../src/simulation/donnees/elevage';
import { brancher } from './joueur';
import { auJour, avecSim, enclos, engager, ferme, nourrir, regler, troupe } from './ferme';

/**
 * Dix ans avec 1, 5 puis 20 bêtes, un éleveur seul et sans un ordre. On compte ce que le troupeau rapporte vraiment : ce qui est ramassé, au prix du jeu, et les bêtes
 * vendues à moitié prix ; moins le foin et la paille mangés, au prix du jeu aussi. Une journée d'artisan, dans les prix du jeu, vaut son salaire.
 */
brancher();
vi.setConfig({ testTimeout: 1_800_000 });
const ANS = 10;
const PRODUITS: readonly IdRessource[] = ['lait', 'laine', 'viande', 'peaux', 'suif'];
/** Du foin plein les meules, et des gens reposés et nourris : l'essai ne porte ni sur les champs, ni sur la cuisine. */
function ravitailler(e: EtatJeu): EtatJeu {
  const s = e.simulation!;
  let foin = 0;
  const meules = new Set(e.exterieurs.filter((x) => x.type === 'meule_foin').map((x) => x.id));
  const stocks = s.stocks.map((x) => {
    if (!x.objetId || !meules.has(x.objetId)) return x;
    const q = Math.max(0, 40 - Object.values(x.contenu).reduce((n, k) => n + k!, 0));
    foin += q;
    return { ...x, contenu: { ...x.contenu, fourrage: (x.contenu.fourrage ?? 0) + q } };
  });
  const personnes = s.personnes.map((p) => ({ ...p, sante: 1, moral: 1, besoins: { ...p.besoins, faim: 0, froid: 0, repos: 0, ...(p.besoins.soif !== undefined && { soif: 0 }) } }));
  return avecSim(e, { personnes, stocks, bilan: { ...s.bilan, recolte: { ...s.bilan.recolte, fourrage: (s.bilan.recolte.fourrage ?? 0) + foin } } });
}
interface Compte { tetes: number; parJour: number; heures: number; produits: number; nourriture: number; malades: number; petits: number }
function dixAns(troupes: S.Troupe[], gardes: NonNullable<S.Enclos['gardes']>, l: number, h: number, etable: number): Compte {
  const f = ferme({ l, h, etable, taille: 'moyenne' });
  let e = engager(regler(f.e, { troupes, gardes, surplus: 'cuisine' }), 'eleveur', { x: f.milieu.x, y: f.milieu.y });
  // Ni marchand ni passants : on ne mesure que l'enclos.
  e = avecSim(e, { visiteurs: undefined as never });
  let [tetes, malades, petits, jours] = [0, 0, 0, 0];
  const avant = e.simulation!.bilan;
  let ne = 0;
  for (let j = 0; j < ANS * 48; j += 2) {
    e = ravitailler(e);
    // Ce qui traîne à terre a été compté : on le range d'un coup, sans quoi dix ans de lait encombreraient l'essai.
    if (j % 12 === 0) e = nourrir(f, avecSim(e, { stocks: e.simulation!.stocks.filter((x) => x.genre !== 'sol') }), 60);
    expect(e.simulation!.personnes.some((p) => p.id === 'ouvrier-eleveur'), `l’éleveur est parti, jour ${j}`).toBe(true);
    e = S.avancer(e, 48);
    const c = enclos(e);
    tetes += c.troupes.reduce((n, t) => n + t.adultes + (t.petits ?? []).reduce((k, p) => k + p.nombre, 0), 0);
    if (process.env.TRACE && c.troupes.some((t) => t.etat < 0.99)) console.info(j, S.lireElevage(e)!.enclos[0]!.betailDehors, JSON.stringify(c.troupes.map((t) => [t.espece, t.adultes, t.petits, +t.faim.toFixed(2), +t.etat.toFixed(2), t.malade])), c.pature.toFixed(1), e.simulation!.stocks.filter((x) => x.contenu.fourrage).map((x) => x.contenu.fourrage!.toFixed(0)).join());
    jours++;
    if (c.troupes.some((t) => t.malade !== undefined)) malades++;
    const n = c.troupes.reduce((k, t) => k + (t.petits ?? []).reduce((m, p) => m + p.nombre, 0), 0);
    if (n > ne) petits += n - ne;
    ne = n;
  }
  const { bilan } = e.simulation!;
  const valeur = (r: IdRessource, k: 'recolte' | 'mange'): number => ((bilan[k][r] ?? 0) - (avant[k][r] ?? 0)) * coutRessource(r);
  const produits = PRODUITS.reduce((n, r) => n + valeur(r, 'recolte'), 0);
  const nourriture = valeur('fourrage', 'mange') + valeur('paille', 'mange');
  const heures = Object.entries(e.simulation!.personnes.find((p) => p.id === 'ouvrier-eleveur')?.heures ?? {}).reduce((n, [k, x]) => n + (k === 'eleveur' ? x : 0), 0);
  return { tetes: tetes / jours, parJour: (produits - nourriture) / (ANS * 48), heures: heures / (ANS * 48), produits: produits / ANS, nourriture: nourriture / ANS, malades, petits };
}
it('dix ans avec 1, 5 puis 20 bêtes : jamais plus du double d’un autre artisan, et jamais une bête perdue', () => {
  const artisans = Object.values(METIERS).filter((m) => !m.attend && m.id !== 'eleveur').map((m) => m.salaire);
  const moyen = artisans.reduce((n, x) => n + x, 0) / artisans.length;
  const cas = {
    une: dixAns([troupe('vache', 1)], { vache: 1 }, 16, 14, 7),
    cinq: dixAns([troupe('vache', 1), troupe('mouton', 4)], { vache: 1, mouton: 4 }, 20, 20, 7),
    vingt: dixAns([troupe('vache', 6), troupe('mouton', 14)], { vache: 6, mouton: 14 }, 34, 34, 14),
  };
  for (const [nom, c] of Object.entries(cas)) console.info(nom, Object.fromEntries(Object.entries(c).map(([k, x]) => [k, Math.round(x * 100) / 100])));
  console.info('artisan moyen', moyen, 'prix de vente', SURNOMBRE.part, ELEVAGE.vache.prix);
  expect(cas.une.parJour).toBeGreaterThan(0);
  expect(cas.cinq.parJour).toBeGreaterThan(cas.une.parJour);
  expect(cas.vingt.parJour).toBeGreaterThan(cas.cinq.parJour);
  for (const c of Object.values(cas)) expect(c.parJour).toBeLessThanOrEqual(2 * moyen);
  expect([cas.une.tetes >= 1, cas.cinq.tetes >= 5, cas.vingt.tetes >= 20]).toEqual([true, true, true]);
});
