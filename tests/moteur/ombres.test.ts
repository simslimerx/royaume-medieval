import { describe, expect, it } from 'vitest';
import { MEUBLES } from '../../src/donnees/meubles';
import { EXTERIEUR } from '../../src/donnees/exterieur';
import { MOBILIER } from '../../src/donnees/mobilier';
import { ETAT_ESSAI } from '../../src/jeu/banc/scene-essai';
import { enregistrerOmbre, enregistrerPastilles, trianguler } from '../../src/jeu/moteur/enregistreur';
import { envPourHeure } from '../../src/rendu/env';
import { creerExterieur, creerTrace } from '../../src/rendu/exterieur';
import { aire } from '../../src/rendu/formes';
import { creerMaison } from '../../src/rendu/maison';
import { creerMeuble } from '../../src/rendu/meubles';

const env = envPourHeure(13);

describe('enregistrement des ombres', () => {
  // Garde-fou : un futur objet dont l'ombre ne suit pas « point + hauteur × soleil » est refusé ici, pas chez le joueur.
  it.each(Object.values(MEUBLES).flatMap((f) => f.modeles.map((_, m) => [f.id, m] as const)))('comprend le meuble %s, modèle %i', (id, modele) => {
    const { maillage, tampons } = enregistrerOmbre(creerMeuble(id, 0, 0, 0.4, { graine: 3, modele }), env);
    for (const v of maillage?.sommets ?? []) expect(Number.isFinite(v)).toBe(true);
    for (const t of tampons) expect(t.haut).toBeGreaterThan(t.bas);
  });

  it.each(Object.entries({ ...EXTERIEUR, ...MOBILIER }).flatMap(([id, f]) => f.modeles.map((_, m) => [id, m] as const)))("comprend l'objet d'extérieur %s, modèle %i", (id, modele) => {
    const f = { ...EXTERIEUR, ...MOBILIER }[id as keyof typeof EXTERIEUR];
    const objets = f.mode === 'pose' ? creerExterieur(id, 0, 0, 0.7, { graine: 5, modele, echelle: 0.8 }) : creerTrace(id, [{ x: 0, y: 0 }, { x: 2, y: 0.4 }, { x: 4, y: 2 }], { graine: 5, modele });
    const { maillage, tampons } = enregistrerOmbre(objets, env);
    // Ce qui est à plat au sol (une route) n'a pas d'ombre ; tout le reste en a une.
    if (f.hauteur > 0) expect((maillage?.sommets.length ?? 0) + tampons.length).toBeGreaterThan(0);
    else expect((maillage?.sommets.length ?? 0) + tampons.length).toBe(0);
    expect(Math.max(maillage?.hauteurMax ?? 0, ...tampons.map((t) => t.haut))).toBeLessThanOrEqual(f.hauteur * 1.1 + 1.1); // un treuil, un jet d'eau dépassent la hauteur de la fiche
  });

  it('sépare dehors et dedans pour une maison', () => {
    const plan = { ...ETAT_ESSAI.maisons[1]!, x: 0, y: 0 };
    const mur = creerMaison(plan, { opaciteToit: 0 }).filter((o) => o.couche === 'mur');
    const { maillage } = enregistrerOmbre(mur, env);
    expect(maillage!.libres).toBe(0);
    expect(maillage!.hors).toBeGreaterThan(0);
    expect(maillage!.dedans).toBeGreaterThan(0);
    // Une surface de pochoir par pièce, égale à l'intérieur des pièces.
    let s = 0;
    const p = maillage!.pochoir;
    for (let i = 0; i < p.length; i += 9) s += Math.abs((p[i + 3]! - p[i]!) * (p[i + 7]! - p[i + 1]!) - (p[i + 6]! - p[i]!) * (p[i + 4]! - p[i + 1]!)) / 2;
    const total = plan.pieces.reduce((q, r) => q + Math.abs(aire(r.contour)), 0);
    expect(s).toBeGreaterThan(total * 0.8);
    expect(s).toBeLessThan(total);
  });

  it('retrouve les fenêtres qui luisent sous un toit fermé', () => {
    const plan = { ...ETAT_ESSAI.maisons[1]!, x: 0, y: 0 };
    const lampe = { couche: 'meuble' as const, dessiner() {}, lumieres: () => [{ x: 0, y: 0, rayon: 4, couleur: '#fff', intensite: 1 }] };
    const mur = creerMaison(plan, { opaciteToit: 1, piecesEclairees: ['salle'], meubles: { salle: [lampe] } }).find((o) => o.couche === 'mur')!;
    expect(enregistrerPastilles(mur, envPourHeure(0)).length).toBeGreaterThanOrEqual(3 * 2);
  });
});

describe('trianguler', () => {
  it('couvre exactement un polygone en creux', () => {
    const l = [[0, 0], [4, 0], [4, 1], [1, 1], [1, 3], [0, 3]].map(([x, y]) => ({ x: x!, y: y! }));
    for (const poly of [l, [...l].reverse()]) {
      const t = trianguler(poly);
      expect(t).toHaveLength((l.length - 2) * 3);
      let s = 0;
      for (let i = 0; i < t.length; i += 3) s += Math.abs(aire([poly[t[i]!]!, poly[t[i + 1]!]!, poly[t[i + 2]!]!]));
      expect(s).toBeCloseTo(6, 9);
    }
  });
});
