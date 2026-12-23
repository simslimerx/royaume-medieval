import { describe, expect, it } from 'vitest';
import { COTE_BLOC_SAUVAGES, ESPECES, ESSENCES, animauxDuBloc, distanceDepart, genererCarte, lieuEn, sauvagesDuBloc, solEn, type AnimalSauvage, type Sauvage } from '../../src/carte';
import { SERREMENT } from '../../src/carte/sauvages';
import { EXTERIEUR } from '../../src/donnees/exterieur';
import { ROCHERS } from '../../src/donnees/nature';
import { S, sauvagesAutour } from './outils-carte';

const cartes = [genererCarte(1, 'petite'), genererCarte(4, 'petite'), genererCarte(6, 'petite'), genererCarte(2, 'moyenne')];
const fiche = (s: Sauvage): { rayon: number; modeles: number } => {
  if (s.type in ROCHERS) {
    const f = ROCHERS[s.type as keyof typeof ROCHERS];
    return { rayon: f.modeles[s.modele]!.rayon, modeles: f.modeles.length };
  }
  const f = EXTERIEUR[s.type as keyof typeof EXTERIEUR];
  if (f?.mode !== 'pose') throw new Error(`type inconnu : ${s.type}`);
  return { rayon: f.rayon, modeles: f.modeles.length };
};

describe.each(cartes.map((c) => [`${c.taille} ${c.graine}`, c] as const))('sauvages de la carte %s', (_, carte) => {
  const tous = sauvagesAutour(carte, 0, 0, carte.cote, carte.cote);

  it('identiques à chaque calcul, chacun dans son bloc, sous un nom unique', () => {
    expect(sauvagesDuBloc(carte, 2, 3)).toEqual(sauvagesDuBloc(genererCarte(carte.graine, carte.taille), 2, 3));
    expect(new Set(tous.map((s) => s.id)).size).toBe(tous.length);
    for (const s of tous) {
      const [, bx, by] = s.id.split(':').map(Number);
      expect([Math.floor(s.x / COTE_BLOC_SAUVAGES), Math.floor(s.y / COTE_BLOC_SAUVAGES)]).toEqual([bx, by]);
      expect(s.modele).toBeLessThan(fiche(s).modeles);
    }
    expect(sauvagesDuBloc(carte, -1, 0)).toEqual([]);
    expect(sauvagesDuBloc(carte, 0, 99)).toEqual([]);
  });

  it('rien dans l’eau, dans un lieu ni sur le départ', () => {
    for (const s of tous) {
      expect(solEn(carte, s.x, s.y)).not.toBe('eau');
      expect(lieuEn(carte, s.x, s.y)).toBeUndefined();
      expect(distanceDepart(carte, s.x, s.y)).toBeGreaterThanOrEqual(fiche(s).rayon * s.echelle);
    }
  });

  it('pas de chevauchement grossier, y compris d’un bloc à l’autre', () => {
    const cases = new Map<string, Sauvage[]>();
    for (const s of tous) {
      const cle = `${Math.floor(s.x / 6)}:${Math.floor(s.y / 6)}`;
      cases.set(cle, [...(cases.get(cle) ?? []), s]);
    }
    for (const a of tous) {
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          for (const b of cases.get(`${Math.floor(a.x / 6) + di}:${Math.floor(a.y / 6) + dj}`) ?? []) {
            if (a === b) continue;
            const place = (fiche(a).rayon * a.echelle + fiche(b).rayon * b.echelle) * SERREMENT;
            if (Math.hypot(a.x - b.x, a.y - b.y) < place - 1e-9) throw new Error(`${a.id} (${a.type}) et ${b.id} (${b.type}) se chevauchent`);
          }
        }
      }
    }
  });

  it('forêt dense, plaine clairsemée', () => {
    const densite = (sol: 'foret' | 'plaine'): number => tous.filter((s) => solEn(carte, s.x, s.y) === sol).length / carte.sols.reduce((n, v) => n + (v === S(sol) ? 1 : 0), 0);
    expect(densite('foret')).toBeGreaterThan(0.045);
    expect(densite('plaine')).toBeLessThan(0.012);
  });

  it('la montagne est surtout de la roche nue', () => {
    const roche = carte.sols.reduce((n, v) => n + (v === S('montagne') ? 1 : 0), 0);
    const rochers = tous.filter((s) => s.sorte === 'rocher' && solEn(carte, s.x, s.y) === 'montagne').length;
    expect(rochers / roche).toBeLessThan(0.012); // moins d'un pour 80 m²
    expect(rochers).toBeGreaterThan(2);
  });

  it('animaux peu nombreux, chacun dans son milieu, jamais sur le départ', () => {
    const animaux: AnimalSauvage[] = [];
    for (let by = 0; by * COTE_BLOC_SAUVAGES < carte.cote; by++) for (let bx = 0; bx * COTE_BLOC_SAUVAGES < carte.cote; bx++) animaux.push(...animauxDuBloc(carte, bx, by));
    expect(animaux.length).toBeGreaterThan(5);
    expect(animaux.length).toBeLessThan((carte.cote / COTE_BLOC_SAUVAGES + 1) ** 2 * 2);
    expect(new Set(animaux.map((a) => a.id)).size).toBe(animaux.length);
    for (const a of animaux) {
      expect(ESPECES).toContain(a.espece);
      expect(distanceDepart(carte, a.x, a.y)).toBeGreaterThan(a.domaine);
      expect(a.nombre).toBeGreaterThan(0);
      const eau = solEn(carte, a.x, a.y) === 'eau';
      if (a.espece === 'poisson' || a.espece === 'canard') expect(eau).toBe(true);
      else if (a.espece !== 'oiseau') expect(eau).toBe(false);
    }
  });
});

it('les arbres suivent l’essence de la case', () => {
  const compte = ESSENCES.map(() => new Map<string, number>());
  for (const graine of [1, 2, 3, 5]) {
    const carte = genererCarte(graine, 'moyenne');
    for (const s of sauvagesAutour(carte, 0, 0, 500, 500)) {
      const i = Math.floor(s.y) * carte.cote + Math.floor(s.x);
      if (s.sorte !== 'arbre' || carte.sols[i] !== S('foret')) continue;
      const c = compte[carte.varietes[i]!]!;
      c.set(s.type, (c.get(s.type) ?? 0) + 1);
    }
  }
  const part = (essence: (typeof ESSENCES)[number], ...types: string[]): number => {
    const c = compte[ESSENCES.indexOf(essence)]!;
    return types.reduce((n, t) => n + (c.get(t) ?? 0), 0) / [...c.values()].reduce((a, b) => a + b, 0);
  };
  expect(part('feuillus', 'hetre', 'chene')).toBeGreaterThan(0.85);
  expect(part('feuillus', 'hetre')).toBeGreaterThan(0.25);
  expect(part('feuillus', 'chene')).toBeGreaterThan(0.2);
  expect(part('coniferes', 'sapin', 'pin')).toBeGreaterThan(0.85);
  expect(part('coniferes', 'pin')).toBeGreaterThan(0.15);
  expect(part('bouleaux', 'bouleau')).toBeGreaterThan(0.8);
  expect(part('vieille_foret', 'chene', 'hetre')).toBeGreaterThan(0.8);
});
