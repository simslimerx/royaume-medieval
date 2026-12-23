import { describe, expect, it } from 'vitest';
import { type DefExterieur, EXTERIEUR, ficheExterieur } from '../src/donnees/exterieur';
import { NIVEAUX } from '../src/donnees/niveaux';
import { enregistrerOmbre } from '../src/jeu/moteur/enregistreur';
import type { Vec } from '../src/rendu/contrat';
import { envPourHeure } from '../src/rendu/env';
import { creerExterieur, creerTrace } from '../src/rendu/exterieur';
import { repartir, troncons } from '../src/rendu/exterieur/parcours';
import { adoucirTrace } from '../src/rendu/exterieur/routes';

const LIGNE: Vec[] = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }, { x: 5, y: 3.2 }, { x: 6, y: 3.6 }];
const CARRE: Vec[] = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }];
const fiches = Object.entries<DefExterieur>(EXTERIEUR);

describe('catalogue extérieur', () => {
  for (const [id, fiche] of fiches) {
    fiche.modeles.forEach(({ nom }, modele) => {
      it(`construit ${id}, modèle « ${nom} »`, () => {
        const listes =
          fiche.mode === 'pose'
            ? [creerExterieur(id, 2, 3, 0.4, { graine: 5, modele })]
            : [creerTrace(id, LIGNE, { graine: 5, modele }), creerTrace(id, CARRE, { graine: 5, modele, ferme: true })];
        for (const objets of listes) {
          expect(objets.length).toBeGreaterThan(0);
          const lumieres = objets.flatMap((o) => o.lumieres?.(envPourHeure(23)) ?? []);
          expect(lumieres.length > 0).toBe(!!fiche.lumiere);
          // Une borne basse éclaire un peu moins loin, un grand candélabre un peu plus.
          for (const l of lumieres) {
            expect(l.rayon).toBeGreaterThanOrEqual(fiche.lumiere!.rayon * 0.75);
            expect(l.rayon).toBeLessThanOrEqual(fiche.lumiere!.rayon * 1.25);
          }
        }
      });
    });
  }

  it('donne à chaque objet assez de modèles nommés différemment, et un niveau connu', () => {
    for (const [id, fiche] of fiches) {
      const noms = fiche.modeles.map((m) => m.nom);
      expect(noms.length, id).toBeGreaterThanOrEqual(2);
      expect(new Set(noms).size, id).toBe(noms.length);
      expect(NIVEAUX.some((n) => n.numero === fiche.niveau), id).toBe(true);
    }
    expect(EXTERIEUR.lampadaire.modeles.length).toBe(6);
  });

  // Le moteur du jeu déduit la hauteur de chaque point d'ombre de trois soleils différents : il refuse toute ombre qui ne s'y prête pas.
  it('projette des ombres que le moteur du jeu sait rejouer', () => {
    for (const [id, fiche] of fiches) {
      fiche.modeles.forEach((_, modele) => {
        const objets = fiche.mode === 'pose' ? creerExterieur(id, 2, 3, 0.4, { graine: 5, modele }) : creerTrace(id, LIGNE, { graine: 5, modele });
        const { maillage, tampons } = enregistrerOmbre(objets, envPourHeure(15));
        // Une route est à plat : elle ne porte pas d'ombre.
        if (fiche.hauteur) expect((maillage?.sommets.length ?? 0) + tampons.length, `${id} ${modele}`).toBeGreaterThan(0);
        expect(maillage?.sommets.every(Number.isFinite) ?? true, `${id} ${modele}`).toBe(true);
      });
    }
  });

  it('garde la place et les modèles des arbres dont dépend la carte, les nouveaux venant à la suite', () => {
    const place = (id: 'chene' | 'bouleau' | 'sapin' | 'saule' | 'buisson'): [number, number] => [EXTERIEUR[id].rayon, EXTERIEUR[id].modeles.length];
    expect([place('chene'), place('bouleau'), place('sapin'), place('saule'), place('buisson')]).toEqual([[2.5, 3], [1.9, 3], [1.6, 3], [2.8, 2], [0.75, 3]]);
    expect(Object.keys(EXTERIEUR).slice(-6)).toEqual(['rang_vigne', 'hetre', 'pin', 'route_terre', 'route_gravier', 'route_pavee']);
  });

  it('peint les routes en deux couches, les pavés par-dessus le reste, et arrondit leurs angles sans bouger leurs bouts', () => {
    for (const [id, dessus] of [['route_terre', 'plancher'], ['route_gravier', 'plancher'], ['route_pavee', 'tapis']] as const) {
      expect(EXTERIEUR[id].route && EXTERIEUR[id].largeur >= 3 && EXTERIEUR[id].largeur <= 4).toBe(true);
      expect(creerTrace(id, LIGNE, { graine: 5, modele: 0 }).map((o) => o.couche)).toEqual(['sol', dessus]);
    }
    const doux = adoucirTrace(CARRE.slice(0, 3), 2, false);
    expect(doux[0]).toEqual(CARRE[0]);
    expect(doux[doux.length - 1]).toEqual(CARRE[2]);
    const coin = Math.min(...doux.map((p) => Math.hypot(p.x - 4, p.y)));
    expect(coin).toBeGreaterThan(0.5);
    expect(coin).toBeLessThan(1);
  });

  it('refuse un identifiant inconnu ou du mauvais mode', () => {
    expect(ficheExterieur('toString')).toBeUndefined();
    expect(() => creerExterieur('haie', 0, 0, 0)).toThrow();
    expect(() => creerTrace('chene', LIGNE)).toThrow();
  });

  it('ne construit rien pour un simple toucher', () => {
    expect(creerTrace('haie', [{ x: 1, y: 1 }, { x: 1, y: 1 }])).toEqual([]);
    expect(creerTrace('haie', [])).toEqual([]);
  });
});

describe('répartition des poteaux', () => {
  it('met un poteau à chaque coin et à chaque bout, à écart régulier', () => {
    const p = repartir(troncons(LIGNE.slice(0, 3), false), 1.25, false);
    for (const c of LIGNE.slice(0, 3)) expect(p.some((q) => Math.hypot(q.x - c.x, q.y - c.y) < 1e-6)).toBe(true);
    for (let i = 1; i < p.length; i++) {
      const d = Math.hypot(p[i]!.x - p[i - 1]!.x, p[i]!.y - p[i - 1]!.y);
      expect(d).toBeGreaterThan(0.8);
      expect(d).toBeLessThan(1.9);
    }
  });

  it('ferme une boucle sans poteau en double', () => {
    const p = repartir(troncons(CARRE, true), 1, true);
    expect(p.length).toBe(16);
    p.forEach((q, i) => p.slice(i + 1).forEach((r) => expect(Math.hypot(q.x - r.x, q.y - r.y)).toBeGreaterThan(0.5)));
  });
});
