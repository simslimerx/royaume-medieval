import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as ajouts from '../../src/jeu/interface/ajouts';
import { allumer, peupler } from '../../src/jeu/interface/morceaux';
import { catalogue } from '../../src/jeu/interface/tiroirs/contenus';
import { entreesDe } from '../../src/catalogue/index';
import { brancherCarte, deserialiser, nouvellePartieCarte, serialiser } from '../../src/modele';
import * as S from '../../src/simulation';
import type { Contenu } from '../../src/simulation';
import { coutSurPlace, grilleDe } from '../../src/simulation/grille';

/**
 * L'allumage général du premier lot du chapitre 4. Consigne du créateur : « on fait le maximum pour éviter d'avoir des impacts ». Tout ce qui est
 * nouveau arrive dans un pays déjà commencé, et rien ne s'y perd.
 */
const lireFichier = (nom: string): { parties: Record<string, string>; apres48h?: Record<string, string> } => JSON.parse(readFileSync(new URL(nom, import.meta.url), 'utf8'));
const v043 = lireFichier('./parties-v4-043.json');
/** Le niveau que l'avoir de chacune vaut, le jour où on la rouvre. */
const NIVEAUX: Record<string, number> = {
  '3.038 : debut': 1, '3.038 : campement': 1, '3.038 : hameau': 1, '3.038 : village': 1, '3.038 : caravane': 1, '3.038 : caravane, douze jours': 1,
  '3.042 : pays neuf, dix jours': 1, '3.042 : mine, demeure et cuisinier': 4, '3.042 : village, trois jours de plus': 1, '3.042 : caravane, quinze jours': 1,
  '4.043 : bonne année, soixante jours': 2, '4.043 : mine et demeure, vingt jours de plus': 4,
};
const parties = ([['3.038', lireFichier('./parties-v3-038.json')], ['3.042', lireFichier('./parties-v3-042.json')], ['4.043', v043]] as const).flatMap(([v, f]) => Object.entries(f.parties).map(([k, t]): [string, string] => [`${v} : ${k}`, t]));
const ok = (r: { ok: true; etat: EtatJeu } | { ok: false; raison: string }): EtatJeu => { if (!r.ok) throw new Error(r.raison); return r.etat; };
const relire = (texte: string): EtatJeu => { const e = ok(deserialiser(texte)); return e.simulation?.montagne?.aRendre ? ok(S.placerJoueur(e)) : e; };
/** Ce qui est entré moins ce qui est là ou sorti : ne doit pas bouger, même dans une partie d'essai retouchée à la main. */
function ecarts(e: EtatJeu): Record<string, number> {
  const s = e.simulation!;
  const r: Record<string, number> = {};
  const compter = (c: Contenu, k: number): void => { for (const [x, q] of Object.entries(c)) r[x] = (r[x] ?? 0) + k * q!; };
  for (const c of [s.bilan.depart, s.bilan.recolte, s.bilan.fabrique, s.bilan.rendu, s.bilan.achete]) compter(c, 1);
  for (const c of [...s.stocks.map((x) => x.contenu), ...s.personnes.map((p) => p.porte), { graines_plants: s.parcelles.reduce((t, p) => t + p.graines, 0) }, ...s.chantiers.map((c) => c.apporte), ...(s.fours?.fournees ?? []).map((f) => f.apporte), s.bilan.mange, s.bilan.brule, s.bilan.utilise, s.bilan.use, s.bilan.perdu, s.bilan.vendu]) compter(c, -1);
  return Object.fromEntries(Object.entries(r).filter(([, q]) => Math.abs(q) > 1e-4).map(([k, q]) => [k, Math.round(q * 1000) / 1000]));
}
/** La santé la plus basse des siens, pendant ces jours. */
function vivre(e0: EtatJeu, jours: number): { e: EtatJeu; sante: number; soif: number } {
  let [e, sante, soif] = [e0, 1, 0];
  for (let h = 0; h < jours * 24; h += 6) {
    e = S.avancer(e, 6);
    for (const p of e.simulation!.personnes) {
      if (p.visite || p.statut === 'libre') continue;
      [sante, soif] = [Math.min(sante, p.sante), Math.max(soif, p.besoins.soif ?? 0)];
      expect(coutSurPlace(grilleDe(e, undefined, p.etage), p), `${p.nom} tient debout`).toBeGreaterThan(0);
    }
    expect(S.alertes(e).filter((a) => a.id.startsWith('enferme'))).toEqual([]);
  }
  return { e, sante, soif };
}
beforeAll(() => brancherCarte(generateur, climatPour));

it('les six morceaux sont allumés d’eux-mêmes, dans un pays neuf ; mithril, runite et la tempête visible restent éteints', () => {
  expect([ajouts.NIVEAUX_BRANCHES, ajouts.ETAGES_BRANCHES, ajouts.FOURS_BRANCHES, ajouts.SOIF_BRANCHEE, ajouts.METIERS_BRANCHES, ajouts.SENTIERS_BRANCHES]).toEqual(Array(6).fill(true));
  const e = peupler(nouvellePartieCarte({ taille: 'petite', graine: 7 }));
  expect([S.lireRichesse(e), S.lireEtages(e), S.lireFours(e), S.lireSoif(e), S.lireSentiers(e)].map((x) => x !== null)).toEqual(Array(5).fill(true));
  expect(e.simulation!.metiersNouveaux).toBe(true);
  expect(S.lireRichesse(e)).toMatchObject({ niveau: 1, rang: 1 });
  expect(JSON.stringify(e.simulation)).not.toMatch(/mithril|runite/);
  expect(JSON.stringify(catalogue.sections.flatMap(entreesDe).map((x) => [x.id, x.nom]))).not.toMatch(/mithril|runite/i);
  expect(allumer(e)).toBe(e);
  // Le moyen propre d'éteindre, pour les essais : le pays d'avant le chapitre 4.
  const { richesse, soif, fours, sentiers, metiersNouveaux } = peupler(nouvellePartieCarte({ taille: 'petite', graine: 7 }), false).simulation!;
  expect([richesse, soif, fours, sentiers, metiersNouveaux]).toEqual(Array(5).fill(undefined));
});

describe.each(parties)('une partie déjà commencée, %s', (nom, texte) => {
  it('s’ouvre avec tout ce qui est nouveau, et rien ne s’y perd', { timeout: 120_000 }, () => {
    const avant = relire(texte);
    const e = peupler(avant);
    const [a, b] = [avant.simulation!, e.simulation!];
    for (const quoi of ['maisons', 'enceintes', 'meubles', 'exterieurs', 'traces', 'dallages', 'ponts', 'horloge', 'carte'] as const) expect(e[quoi], quoi).toEqual(avant[quoi]);
    const gens = (l: typeof a.personnes) => l.map(({ id, nom: n, statut, x, y, ordres, porte, contrat }) => ({ id, n, statut, x, y, ordres, porte, contrat }));
    expect(gens(b.personnes)).toEqual(gens(a.personnes));
    // Chacun garde ce qu'il sait ; le cuisinier que l'on avait nommé apprend en plus son vrai métier.
    for (const p of a.personnes) expect(b.personnes.find((q) => q.id === p.id)!.metiers, p.nom).toMatchObject(p.metiers);
    for (const quoi of ['faits', 'terrainOffert'] as const) expect(b[quoi], quoi).toEqual(a[quoi]);
    // La réserve de meubles s'ouvre : vide, ou telle qu'elle était.
    expect(b.ranges).toEqual(a.ranges ?? []);
    expect([b.taches, b.lettres, b.caravane, b.pieces, b.pas]).toEqual([a.taches, a.lettres, a.caravane, a.pieces, a.pas]);
    expect(b.parcelles.map((p) => [p.id, p.culture, p.phase, p.croissance, p.cases])).toEqual(a.parcelles.map((p) => [p.id, p.culture, p.phase, p.croissance, p.cases]));
    expect(b.chantiers.map((c) => [c.id, c.fait, c.apporte])).toEqual(a.chantiers.map((c) => [c.id, c.fait, c.apporte]));
    expect([b.montagne?.creusees.length ?? 0, b.montagne?.projets.length ?? 0]).toEqual([a.montagne?.creusees.length ?? 0, a.montagne?.projets.length ?? 0]);
    const [i0, i1] = [S.inventaire(avant), S.inventaire(e)];
    for (const [r, q] of Object.entries(i0)) expect(i1[r as keyof typeof i1] ?? 0, r).toBeGreaterThanOrEqual(q! - 1e-6);
    // Au niveau que son avoir vaut ; personne n'a soif, ni pendant les premiers jours.
    const r = S.lireRichesse(e)!;
    expect([r.niveau, r.niveau]).toEqual([NIVEAUX[nom], S.niveauPour(S.avoirDe(e).total)]);
    for (const p of b.personnes) expect(p.besoins.soif ?? 0).toBe(0);
    expect(S.alertes(e).filter((x) => /^(soif|eau_absente)/.test(x.id) && x.niveau === 'grave')).toEqual([]);
    expect(JSON.stringify(b)).not.toMatch(/mithril|runite/);
    // Rouverte une seconde fois : la même.
    const garde = relire(serialiser(e));
    expect(garde.simulation).toEqual(JSON.parse(JSON.stringify(e.simulation)));
    expect(peupler(garde).simulation).toEqual(garde.simulation);
  });
  it('vit trente jours de plus : rien ne se crée ni ne se perd, personne n’est coincé, et l’on ne s’y porte pas plus mal qu’avant', { timeout: 300_000 }, () => {
    const depart = peupler(relire(texte));
    const [avant, apres] = [vivre(peupler(relire(texte), false), 30), vivre(depart, 30)];
    expect(ecarts(apres.e)).toEqual(ecarts(depart));
    // Personne ne joue ces trente jours : certaines avaient déjà faim. On compare au même pays, chapitre 4 éteint.
    expect(apres.sante).toBeGreaterThan(avant.sante - 0.15);
    expect(apres.soif).toBeLessThan(0.95);
    expect(apres.e.meubles.length).toBeGreaterThanOrEqual(depart.meubles.length);
    expect(apres.e.maisons).toHaveLength(depart.maisons.length);
    expect(serialiser(apres.e).length).toBeLessThan(40_000);
  });
});

/**
 * « bonne année, soixante jours » a changé une fois, exprès (29 décembre) : sa récolte se posait sur un épouvantail commandé, minute après minute, en
 * deux cents tas de miettes qui se perdaient. Elle fait maintenant un seul tas.
 * Refaites le même jour, pour une réponse du créateur : la récolte se pose à côté du champ (`depot.ts`). Posée au milieu, elles redonnent les anciennes empreintes.
 * « mine et demeure, vingt jours de plus » refaite le 30 décembre : un champ de vingt mètres carrés n'occupe plus qu'une personne (`CHAMP.parBras`).
 * Les deux refaites le 31 décembre : à pied aussi, on prend le chemin s'il existe. Cette préférence éteinte, elles redonnent les anciennes empreintes.
 */
// Empreintes `apres48h` refaites le 1er janvier : « employés, zones et propriété » (la preuve est dans `tests/simulation/ma-famille-identite.test.ts`). Aubin y a maintenant son propre outil.
it.each(Object.keys(v043.apres48h!))('chapitre 4 éteint, c’est la version 4.043 au détail près : %s', { timeout: 120_000 }, (nom) => {
  const { version: _version, ...reste } = JSON.parse(serialiser(S.avancer(relire(v043.parties[nom]!), 48))) as Record<string, unknown>;
  expect(createHash('sha256').update(JSON.stringify(reste)).digest('hex')).toBe(v043.apres48h![nom]);
});
