import { beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { type PaysAteliers, paysDAteliers } from '../../src/jeu/banc/ateliers';
import { batiTout } from '../../src/jeu/banc/ferme';
import { lireAtelier } from '../../src/jeu/interface/atelier';
import { brancherCarte, deserialiser, poserExterieur, serialiser } from '../../src/modele';
import * as S from '../../src/simulation';
import { verifierComptes } from './verifier';
import { avecSim } from './ferme';
import { ok, refus } from './joueur';

/** L'avis qui cherche un métier : il fait venir quelqu'un de ce métier, reste si on le refuse, et s'en va quand il est engagé. Réglages d'une vraie partie (`peupler`). */
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });
let p: PaysAteliers;
let e0: EtatJeu;
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  p = paysDAteliers();
  const poser = (e: EtatJeu, type: string, x: number, y: number): EtatJeu => ok(poserExterieur(e, { type, point: { x: p.o.x + x, y: p.o.y + y }, angle: 0 })).etat;
  // Un babillard, et deux huttes libres : quelqu'un peut venir.
  e0 = batiTout(poser(poser(poser(p.e, 'babillard', 14, 18), 'hutte_branches', 20, 17), 'hutte_branches', 20, 22));
});
const visiteur = (e: EtatJeu): S.Personne | undefined => e.simulation!.personnes.find((x) => x.venue && x.venue.etape !== 'repartir');
function jusqua(e: EtatJeu, quoi: (e: EtatJeu) => boolean, jours = 14): EtatJeu {
  for (let h = 0; h < jours * 24 && !quoi(e); h++) e = S.avancer(e, 1);
  expect(quoi(e)).toBe(true);
  return e;
}
const chercher = (e: EtatJeu, metier: 'fondeur' | 'boulanger' = 'fondeur'): EtatJeu => ok(S.chercherMetier(e, metier, p.ou['four_fondeur']!)).etat;
const cloue = (e: EtatJeu): boolean => !!e.simulation!.avis?.some((a) => a.cherche && a.etat === 'affiche');

describe('l’avis qui cherche un métier', () => {
  it('il se cloue, le prochain venu en est ; engagé, l’avis s’en va et la commande commence', () => {
    let e = ok(S.commanderOuvrage(chercher(e0), { objetId: p.ou['four_fondeur']!.id, recette: 'fer' })).etat;
    expect(S.attrait(e)?.pret).toBe(true);
    expect(refus(S.chercherMetier(e, 'fondeur', p.o))).toBe('Cet avis est déjà écrit.');
    expect(lireAtelier(e, p.ou['four_fondeur']!.id)!.sans).toMatchObject({ titre: 'L’avis est écrit', sous: 'Ton personnage va le clouer au babillard', geste: 'retirer' });
    const colle = avecSim(e, { avis: e.simulation!.avis!.map((a) => ({ ...a, etat: 'affiche' as const })) });
    expect(lireAtelier(colle, p.ou['four_fondeur']!.id)!.sans).toMatchObject({ titre: 'L’avis est cloué', sous: 'Un fondeur viendra' });
    e = jusqua(e, (x) => visiteur(x)?.venue?.etape === 'attendre');
    const v = visiteur(e)!;
    expect([v.vocation, v.metiers.fondeur! >= 1]).toEqual(['fondeur', true]);
    expect(lireAtelier(e, p.ou['four_fondeur']!.id)!.sans).toMatchObject({ titre: `${v.nom}, fondeur, cherche du travail`, geste: null });
    e = ok(S.engager({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((x) => (x.id === S.ID_JOUEUR ? { ...x, x: v.x + 1, y: v.y, chemin: [] } : x)) } }, v.id, { salaire: 0 })).etat;
    e = jusqua(e, (x) => x.simulation!.personnes.some((q) => q.id === v.id && q.statut === 'solde'), 1);
    expect(e.simulation!.avis?.some((a) => a.cherche)).toBe(false);
    e = jusqua(e, (x) => (x.simulation!.bilan.fabrique.fer ?? 0) >= 4, 6);
    verifierComptes(e);
  });
  it('refusé, ou las d’attendre, il repart ; l’avis reste, et un autre du métier viendra', () => {
    let e = jusqua(chercher(e0), cloue, 3);
    e = jusqua(e, (x) => !!visiteur(x));
    const premier = visiteur(e)!.id;
    e = jusqua(e, (x) => !x.simulation!.personnes.some((q) => q.id === premier), 6);
    expect(cloue(e)).toBe(true);
    e = jusqua(e, (x) => !!visiteur(x));
    expect(visiteur(e)).toMatchObject({ vocation: 'fondeur' });
    expect(visiteur(e)!.id).not.toBe(premier);
  });
  it('deux métiers cherchés passent à tour de rôle ; aucun ouvrier ne « prend » ces feuilles', () => {
    let e = chercher(chercher(e0), 'boulanger');
    e = jusqua(e, (x) => (x.simulation!.avis ?? []).every((a) => a.etat === 'affiche'), 3);
    const venus = new Set<string>();
    for (let j = 0; j < 20 * 24 && venus.size < 2; j++) { e = S.avancer(e, 1); const v = visiteur(e); if (v) venus.add(v.vocation); }
    expect([...venus].sort()).toEqual(['boulanger', 'fondeur']);
    expect(e.simulation!.avis!.every((a) => !a.pris.length)).toBe(true);
  });
  it('sans babillard, on dit d’en poser un ; il s’enregistre, se relit, et se retire', () => {
    expect(refus(S.chercherMetier(p.e, 'fondeur', p.o))).toBe('Pose un babillard.');
    expect(lireAtelier(p.e, p.ou['four_fondeur']!.id)!.sans).toMatchObject({ geste: 'poser', sous: 'Pose un babillard pour le faire venir' });
    const e = chercher(e0);
    const lu = deserialiser(serialiser(e)) as { ok: true; valeur?: EtatJeu; etat?: EtatJeu };
    expect((lu.valeur ?? lu.etat)!.simulation!.avis).toEqual(e.simulation!.avis);
    const [a] = S.babillard(e, e.simulation!.avis![0]!.babillardId).avis;
    expect(a).toMatchObject({ travaux: 'On cherche un fondeur', cherche: 'fondeur' });
    expect(ok(S.retirerAvis(e, a!.id)).etat.simulation!.avis).toEqual([]);
  });
});
