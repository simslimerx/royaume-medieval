import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { allumer, peupler } from '../../src/jeu/interface/morceaux';
import { lireRoyaume } from '../../src/jeu/interface/royaume/donnees';
import { brancherCarte, deserialiser, serialiser } from '../../src/modele';
import { ID_JOUEUR, attelage, avancer, culturesActives, gens, inventaire, outils, peche, pieces, roche, terrassementActif } from '../../src/simulation';

/** Consigne du créateur : « on fait le maximum pour éviter d'avoir des impacts ». De vraies sauvegardes d'avant reçoivent tout ce qui est nouveau, et ne perdent rien. */
const { parties } = JSON.parse(readFileSync(new URL('./parties-v3-038.json', import.meta.url), 'utf8')) as { parties: Record<string, string> };
const relire = (texte: string): { etat: EtatJeu; reparations?: string[] } => {
  const r = deserialiser(texte) as { ok: true; valeur?: EtatJeu; etat?: EtatJeu; reparations?: string[] } | { ok: false; raison: string };
  if (!r.ok) throw new Error(r.raison);
  return { etat: (r.valeur ?? r.etat)!, ...(r.reparations && { reparations: r.reparations }) };
};
beforeAll(() => brancherCarte(generateur, climatPour));

describe.each(Object.keys(parties))('une partie de la version 3.038 : %s', (nom) => {
  it('s’ouvre sans réparation, garde tout, et reçoit les morceaux nouveaux', { timeout: 60_000 }, () => {
    const { etat: avant, reparations } = relire(parties[nom]!);
    expect(reparations ?? []).toEqual([]);
    const e = peupler(avant);
    const [a, b] = [avant.simulation!, e.simulation!];
    // Ce qui est bâti, posé, tracé, et l'heure qu'il est.
    for (const quoi of ['maisons', 'enceintes', 'meubles', 'exterieurs', 'traces', 'dallages', 'ponts', 'horloge', 'carte'] as const) expect(e[quoi], quoi).toEqual(avant[quoi]);
    // Les gens, leurs ordres, leur contrat ; les travaux, les chantiers, les lettres, la caravane.
    expect(b.personnes).toEqual(expect.arrayContaining(a.personnes.map((p) => expect.objectContaining({ id: p.id, nom: p.nom, statut: p.statut, x: p.x, y: p.y, besoins: p.besoins, ordres: p.ordres }))));
    expect(b.personnes).toHaveLength(a.personnes.length);
    expect(b.taches).toEqual(a.taches);
    expect(b.chantiers.map((c) => c.id)).toEqual(a.chantiers.map((c) => c.id));
    expect(b.lettres).toEqual(a.lettres);
    expect(b.caravane).toEqual(a.caravane);
    expect(b.pas).toBe(a.pas);
    // Les champs : même place, même culture, même pousse.
    const champ = (p: EtatJeu['simulation'] extends infer S ? NonNullable<S> extends { parcelles: readonly (infer P)[] } ? P : never : never): unknown => ({ id: p.id, culture: p.culture, phase: p.phase, croissance: p.croissance, cases: p.cases });
    expect(b.parcelles.map(champ)).toEqual(a.parcelles.map(champ));
    // Pas une bûche de moins, pas une pièce de moins.
    const [i0, i1] = [inventaire(avant), inventaire(e)];
    for (const [r, q] of Object.entries(i0)) expect(i1[r as keyof typeof i1] ?? 0, r).toBeGreaterThanOrEqual(q! - 1e-6);
    expect(pieces(e)).toBe(pieces(avant));
    // Et tout ce qui est nouveau est là ; les légendes, non.
    expect([culturesActives(e), !!peche(e), !!outils(e), !!b.usure, terrassementActif(e), !!attelage(e), !!roche(e)]).toEqual(Array(7).fill(true));
    expect(JSON.stringify(b)).not.toMatch(/mithril|runite/);
  });
  it('se rouvre pareille, s’enregistre, et continue de vivre', { timeout: 120_000 }, () => {
    const e = peupler(relire(parties[nom]!).etat);
    expect(allumer(e)).toBe(e);
    const { etat: garde, reparations } = relire(serialiser(e));
    expect(reparations ?? []).toEqual([]);
    expect(garde.simulation).toEqual(JSON.parse(JSON.stringify(e.simulation)));
    const plusTard = avancer(garde, 48);
    expect(gens(plusTard).some((g) => g.id === ID_JOUEUR)).toBe(true);
    expect(plusTard.maisons).toHaveLength(e.maisons.length);
    expect(plusTard.meubles).toHaveLength(e.meubles.length);
    expect(lireRoyaume(plusTard)!.outils).not.toBeNull();
  });
});
