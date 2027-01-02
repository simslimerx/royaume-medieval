import { vivresDAvant } from '../simulation/joueur';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { type EtatJeu, VERSION_ETAT } from '../../src/jeu/contrat';
import { ETAGES_BRANCHES, FOURS_BRANCHES, METIERS_BRANCHES, NIVEAUX_BRANCHES, SENTIERS_BRANCHES, SOIF_BRANCHEE } from '../../src/jeu/interface/ajouts';
import { peupler } from '../../src/jeu/interface/morceaux';
import { brancherCarte, deserialiser, nouvellePartieCarte, serialiser } from '../../src/modele';
import { ID_JOUEUR, avancer, gens, inventaire, lireEtages, lireFours, lireRichesse, lireSentiers, lireSoif, pieces, placerJoueur } from '../../src/simulation';
import type { Simulation } from '../../src/simulation/contrat';

/**
 * Le socle du chapitre 4. Le format passe de 4 à 5 sans que rien se perde ; tout est allumé par défaut depuis l'allumage général, et un pays
 * peuplé sans le chapitre 4 (`peupler(etat, false)`) reste EXACTEMENT celui de la version 3.042. Si une correction voulue du chapitre 3 change ces empreintes, on les refait en le disant ; un morceau du chapitre 4, jamais.
 * Refaite avec le code de la version corrective (419e015) : l'empreinte de « mine, demeure et cuisinier ». Les trois autres n'ont pas bougé.
 */
type Brut = Record<string, unknown>;
const lireFichier = (nom: string): { parties: Record<string, string>; apres48h?: Record<string, string> } => JSON.parse(readFileSync(new URL(nom, import.meta.url), 'utf8'));
const [v038, v042] = [lireFichier('./parties-v3-038.json'), lireFichier('./parties-v3-042.json')];
const parties = Object.entries({ ...Object.fromEntries(Object.entries(v038.parties).map(([k, v]) => [`3.038 : ${k}`, v])), ...Object.fromEntries(Object.entries(v042.parties).map(([k, v]) => [`3.042 : ${k}`, v])) });
const relire = (texte: string): { etat: EtatJeu; reparations: string[] } => {
  const r = deserialiser(texte);
  if (!r.ok) throw new Error(r.raison);
  // Le modèle écarte à la relecture, et le dit, un meuble posé dans la roche ; la simulation le remet aussitôt. Déjà vrai en 3.042.
  const roche = !!r.etat.simulation?.montagne?.aRendre;
  const lu = roche ? placerJoueur(r.etat) : r;
  if (!lu.ok) throw new Error(lu.raison);
  return { etat: lu.etat, reparations: r.reparations.filter((x) => !roche || x !== 'Un meuble en travers d’un mur a été retiré.') };
};
const sansVersion = (texte: string): Brut => { const { version: _version, ...reste } = JSON.parse(texte) as Brut; return reste; };
/** Ce que le socle a ajouté, et qui n'est écrit que par un réglage allumé. */
function champsNouveaux(e: EtatJeu): string[] {
  const s = JSON.parse(JSON.stringify(e.simulation)) as Simulation;
  const a = (o: object | undefined, ou: string, cles: readonly string[]): string[] => (o ? cles.filter((k) => Object.hasOwn(o, k)).map((k) => `${ou}.${k}`) : []);
  return [
    ...a(s, 'simulation', ['richesse', 'soif', 'fours', 'sentiers', 'metiersNouveaux']), ...a(s.montagne, 'montagne', ['puits', 'filons', 'tirages', 'gardes', 'revision', 'effondrement']),
    ...(s.montagne ? [...s.montagne.creusees, ...s.montagne.projets].flatMap((c) => a(c, 'roche', ['etage', 'puits'])) : []), ...s.stocks.flatMap((x) => a(x, 'stock', ['etage'])),
    ...s.personnes.flatMap((p) => [...a(p, 'personne', ['etage', 'echelle', 'heures', 'tenue']), ...a(p.besoins, 'besoins', ['soif'])]),
  ];
}
beforeAll(() => brancherCarte(generateur, climatPour));

it('tout le chapitre 4 est allumé', () => {
  expect([NIVEAUX_BRANCHES, ETAGES_BRANCHES, FOURS_BRANCHES, SOIF_BRANCHEE, METIERS_BRANCHES, SENTIERS_BRANCHES]).toEqual(Array(6).fill(true));
  expect(VERSION_ETAT).toBe(6);
});

describe.each(parties)('une partie du format 4, %s', (_nom, texte) => {
  it('s’ouvre au format 6 sans réparation, et rien ne s’y perd', () => {
    expect((JSON.parse(texte) as Brut)['version']).toBe(4);
    const { etat, reparations } = relire(texte);
    expect(reparations).toEqual([]);
    expect(etat.version).toBe(6);
    const garde = serialiser(etat);
    expect((JSON.parse(garde) as Brut)['version']).toBe(6);
    // Champ pour champ, à la version près.
    expect(sansVersion(garde)).toEqual(sansVersion(texte));
    expect(champsNouveaux(etat)).toEqual([]);
  });
  it('reçoit ce qui est allumé et vit 48 heures de plus', { timeout: 120_000 }, () => {
    const { etat: avant } = relire(texte);
    const e = peupler(avant);
    for (const quoi of ['maisons', 'enceintes', 'meubles', 'exterieurs', 'traces', 'dallages', 'ponts', 'horloge', 'carte'] as const) expect(e[quoi], quoi).toEqual(avant[quoi]);
    const [i0, i1] = [inventaire(avant), inventaire(e)];
    for (const [r, q] of Object.entries(i0)) expect(i1[r as keyof typeof i1] ?? 0, r).toBeGreaterThanOrEqual(q! - 1e-6);
    expect(pieces(e)).toBe(pieces(avant));
    expect(e.simulation!.montagne!.creusees).toEqual(avant.simulation!.montagne?.creusees ?? []);
    // Les six morceaux sont là.
    expect([lireRichesse, lireEtages, lireFours, lireSoif, lireSentiers].map((f) => f(e) !== null)).toEqual(Array(5).fill(true));
    expect(champsNouveaux(e)).toEqual(expect.arrayContaining(['simulation.richesse', 'simulation.soif', 'simulation.fours', 'simulation.sentiers', 'simulation.metiersNouveaux', 'montagne.filons']));
    const plusTard = avancer(relire(serialiser(e)).etat, 48);
    expect(plusTard.simulation!.pas).toBe(e.simulation!.pas + 48 * 60);
    expect(gens(plusTard).some((g) => g.id === ID_JOUEUR)).toBe(true);
    expect([plusTard.maisons.length, plusTard.meubles.length]).toEqual([e.maisons.length, e.meubles.length]);
    expect([lireRichesse, lireEtages, lireFours, lireSoif, lireSentiers].map((f) => f(plusTard) !== null)).toEqual(Array(5).fill(true));
  });
  it('sans le chapitre 4, rien de nouveau ne s’y écrit', { timeout: 120_000 }, () => {
    const plusTard = avancer(peupler(relire(texte).etat, false), 48);
    expect(champsNouveaux(plusTard)).toEqual([]);
    expect([lireRichesse, lireEtages, lireFours, lireSoif, lireSentiers].map((f) => f(plusTard))).toEqual(Array(5).fill(null));
  });
});

// Deux empreintes refaites le 31 décembre : à pied aussi, on prend le chemin s'il existe. Cette préférence éteinte, elles redonnent les anciennes.
describe('éteint, c’est la version 3.042 au détail près', () => {
  // Empreintes `apres48h` refaites le 1er janvier : « employés, zones et propriété » (la preuve est dans `tests/simulation/ma-famille-identite.test.ts`). Aubin y a maintenant son propre outil.
  it.each(Object.keys(v042.apres48h!))('%s : 48 heures plus tard, le même pays', { timeout: 120_000 }, (nom) => {
    // Depuis, il range de lui-même ce qui traîne : la case décochée, il vit comme avant.
    const avant = relire(v042.parties[nom]!).etat;
    const plusTard = avancer({ ...avant, simulation: { ...avant.simulation!, rangeSeul: false } }, 48);
    const { rangeSeul: _case, ...simulation } = plusTard.simulation!;
    const e = { ...plusTard, simulation };
    expect(createHash('sha256').update(JSON.stringify(sansVersion(serialiser(e)))).digest('hex')).toBe(v042.apres48h![nom]);
  });
  it('un pays neuf joué dix jours s’enregistre pareil, sans un seul champ nouveau', { timeout: 120_000 }, () => {
    const e = avancer(vivresDAvant(peupler(nouvellePartieCarte({ taille: 'petite', graine: 7 }), false)), 240);
    expect(champsNouveaux(e)).toEqual([]);
    expect(sansVersion(serialiser(e))).toEqual(sansVersion(v042.parties['pays neuf, dix jours']!));
  });
});

describe('les champs nouveaux', () => {
  const mine = 'mine, demeure et cuisinier';
  /** La mine de la version 3.042, avec tout ce que les morceaux écriront un jour. */
  function rempli(): EtatJeu {
    const { etat } = relire(v042.parties[mine]!);
    const s = etat.simulation!;
    const m = s.montagne!;
    const c = m.creusees[0]!;
    return { ...etat, simulation: {
      ...s, numero: 9002,
      personnes: s.personnes.map((p, i) => (i ? p : { ...p, besoins: { ...p.besoins, soif: 0.3 }, heures: { mineur: 41.5, charbonnier: 2 }, tenue: 'charbonnier' as const })),
      stocks: [...s.stocks, { id: 'sol-9001', genre: 'sol' as const, x: c.x + 0.5, y: c.y + 0.5, contenu: { minerai_fer: 7, charbon_bois: 3 }, etage: -2 }],
      montagne: {
        ...m, creusees: [...m.creusees, { ...c, etage: -2 }], projets: [...m.projets, { id: 'roche-9002', forme: 'galerie' as const, cases: [{ x: c.x, y: c.y }], etage: -2, puits: true as const }], puits: [{ x: c.x, y: c.y, de: -1 }],
        filons: [{ bloc: '3,4', etage: -2, ressource: 'minerai_cuivre' as const, reste: 119 }], tirages: { '-1/3,4': 2 }, gardes: [1, 5], revision: 3, effondrement: { x: c.x, y: c.y, fait: 1.5 },
      },
      richesse: { niveau: 6, rang: 2, refus: { rang: 3, pas: 12 }, sousDepuis: 40, fetes: [5, 6], annonce: { niveau: 6, pas: 100, office: true as const }, terres: { depart: 1600, achetees: { surface: 30, payees: 117 }, recues: [{ surface: 200, pas: 900 }] } },
      soif: { depuis: 10, repit: 14_410, cruches: { 'meuble-1': 8 }, outres: { [ID_JOUEUR]: 0 }, ouvrage: { pour: ID_JOUEUR, fait: 1 } },
      fours: { fournees: [{ id: 'fournee-1', objetId: 'objet-1', recette: 'charbon_bois', etape: 'cuire' as const, priorite: 3 as const, apporte: { bois: 6 }, fait: 2, allume: 50, main: 1.05, encore: 2 }], tri: { voulus: { diamant: 1 }, fait: 0.5 } },
      sentiers: { cases: [120, 6.5, 121, 20], jour: [120, 2] },
      metiersNouveaux: true as const,
    } };
  }
  it('se relisent tous, à l’identique', () => {
    const e = rempli();
    const { etat, reparations } = relire(serialiser(e));
    expect(reparations).toEqual([]);
    expect(etat.simulation).toEqual(e.simulation);
    expect(etat.meubles).toEqual(e.meubles);
    expect(champsNouveaux(etat).length).toBeGreaterThan(15);
  });
  it('illisibles, ils sont laissés, et le reste du pays demeure', () => {
    const brut = JSON.parse(v042.parties[mine]!) as { simulation: Brut & { montagne: Brut; personnes: Brut[]; stocks: Brut[] } };
    const s = brut.simulation;
    const abime = (o: Brut): string => JSON.stringify({ ...brut, simulation: { ...s, ...o } });
    for (const v of [null, 3, 'x', [], [null], { fournees: [{ id: 1 }], cases: [1.5, 2, 3], jour: 'x', niveau: 'x', terres: 4, cruches: [1], tri: 7 }]) {
      const { etat, reparations } = relire(abime({ richesse: v, soif: v, fours: v, sentiers: v, metiersNouveaux: v, montagne: { ...s.montagne, puits: v, filons: v, tirages: v, gardes: v, revision: v, effondrement: v }, personnes: s.personnes.map((p) => ({ ...p, etage: v, echelle: v, heures: v, tenue: v })), stocks: s.stocks.map((x) => ({ ...x, etage: v })) }));
      expect(reparations).toEqual([]);
      expect(etat.simulation!.montagne!.creusees).toEqual(s.montagne['creusees']);
      expect(etat.simulation!.personnes.map((p) => [p.id, p.etage, p.tenue])).toEqual(s.personnes.map((p) => [p['id'], undefined, undefined]));
      expect(() => serialiser(etat)).not.toThrow();
    }
  });
});
