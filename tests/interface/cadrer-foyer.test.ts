import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { PLANS, brancherCarte, nouvellePartieCarte, poserPlan } from '../../src/modele';
import { commencer } from '../../src/simulation';
import { telephone } from './outils';

let base: EtatJeu;
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  const r = commencer(nouvellePartieCarte({ taille: 'petite', graine: 7 }));
  if (!r.ok) throw new Error(r.raison);
  const { x, y } = r.etat.simulation!.personnes[0]!;
  for (const plan of PLANS) for (const [dx, dy] of [[9, 9], [-9, 9], [9, -9], [-9, -9]] as const) {
    const p = poserPlan(r.etat, plan, { x: x + dx, y: y + dy });
    if (p.ok && p.etat.maisons.length) return void (base = p.etat);
  }
  throw new Error('pas de place pour une maison');
});

describe('« Poser un foyer » amène sur la maison', () => {
  it.each([['debout', 390, 844, { haut: 56, bas: 68, gauche: 0, droite: 0 }], ['couché', 844, 390, { haut: 56, bas: 0, gauche: 0, droite: 74 }]] as const)('d’un coin perdu ou de très loin, elle est entière et au milieu de la place libre, téléphone %s', (_nom, l, h, marges) => {
    for (const depart of ['loin', 'dezoome', 'trop pres'] as const) {
      const t = telephone(base);
      const { camera } = t.s;
      camera.tailler(l, h, marges);
      const b = t.s.boiteDe({ genre: 'maison', maisonId: base.maisons[0]!.id })!;
      const echelle = depart === 'dezoome' ? camera.echelleMin : depart === 'loin' ? 24 : 120;
      Object.assign(camera.vue, { cx: b.x0 - (depart === 'loin' ? 12 : 0), cy: b.y1 + (depart === 'loin' ? 14 : 0), echelle });
      const avant = { ...camera.vue };
      t.s.prendreFoyer('foyer', base.maisons[0]!.id);
      // En douceur : rien ne saute à la première image.
      expect(camera.vue).toEqual(avant);
      for (let i = 0; i < 200; i++) camera.avancer(0.05);
      const [p, q] = [camera.versEcran({ x: b.x0, y: b.y0 }), camera.versEcran({ x: b.x1, y: b.y1 })];
      // Sous le bandeau du foyer et sous Annuler, au-dessus de la barre.
      expect(p.x).toBeGreaterThanOrEqual(12);
      expect(q.x).toBeLessThanOrEqual(l - marges.droite - 12);
      expect(p.y).toBeGreaterThanOrEqual(126);
      expect(q.y).toBeLessThanOrEqual(h - marges.bas - 8);
      expect(Math.abs((p.x + q.x) / 2 - (l - marges.droite) / 2)).toBeLessThan(2);
      expect(camera.vue.echelle).toBeGreaterThanOrEqual(l > h ? 14 : 24);
      expect(camera.vue.echelle).toBeLessThanOrEqual(64);
    }
  });
});
