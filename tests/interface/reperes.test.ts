import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { lireFile } from '../../src/jeu/interface/file';
import { allumer } from '../../src/jeu/interface/morceaux';
import { collectionDeReperes, repereSous } from '../../src/jeu/interface/reperes';
import { sansCaravane } from '../../src/jeu/interface/royaume/exemple';
import { brancherCarte, carteDe, nouvellePartieCarte } from '../../src/modele';
import { sauvagesPres } from '../../src/modele/monde';
import { commencer } from '../../src/simulation';
import { telephone } from './outils';

let base: EtatJeu;
let arbre: { x: number; y: number };
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  const r = commencer(nouvellePartieCarte({ taille: 'petite', graine: 7 }));
  if (!r.ok) throw new Error(r.raison);
  base = allumer(sansCaravane(r.etat), true);
  const d = carteDe(base)!.depart;
  const loin = (s: { x: number; y: number }): number => Math.hypot(s.x - d.x, s.y - d.y);
  arbre = sauvagesPres(base, { x0: d.x - 60, y0: d.y - 60, x1: d.x + 60, y1: d.y + 60 }, 3).filter((s) => s.sorte === 'arbre' && loin(s) > 12).sort((a, b) => loin(a) - loin(b))[0]!;
});
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

type Etat = 'tendu' | 'pris' | 'detendu';
/** Un collet au pied de cet arbre, sous ses feuilles. */
function pays(etat: Etat, outil: 'regarder' | 'agir', echelle = 24): ReturnType<typeof telephone> & { c: { x: number; y: number } } {
  const c = { x: arbre.x + 1, y: arbre.y - 0.6 };
  const sim = base.simulation!;
  const collet = { id: 'collet-1', ...c, depuis: 0, usure: 0, ...(etat === 'pris' && { prise: { espece: 'lapin' as const, pas: sim.pas } }), ...(etat === 'detendu' && { detendu: true as const }) };
  const t = telephone({ ...base, simulation: { ...sim, peche: { ...sim.peche!, collets: [collet] } } });
  Object.assign(t.s.camera.vue, { cx: c.x, cy: c.y, echelle });
  t.s.changerOutil(outil);
  return { ...t, c };
}
const mots = (t: ReturnType<typeof telephone>): string[] => t.s.roulette.tous.map((x) => x.nom);
/** La tête du piquet, là où l'on vise. */
const tete = (t: ReturnType<typeof pays>): [number, number] => [t.c.x, t.c.y - 0.3 - t.s.camera.metres(20)];

describe('le repère d’un collet', () => {
  for (const [etat, mot] of [['tendu', 'Enlever le collet'], ['pris', 'Relever le collet'], ['detendu', 'Remettre le collet']] as const) for (const outil of ['regarder', 'agir'] as const) {
    it(`${etat}, en ${outil} : le toucher ouvre son menu, même sous un arbre`, () => {
      const t = pays(etat, outil);
      t.toucher(...tete(t));
      expect(t.s.roulette.ouverte).toBe(true);
      expect(t.s.roulette.titre).toBe('Collet');
      expect(mots(t)).toContain(mot);
      expect(mots(t).join()).not.toMatch(/Reprendre|Retendre/);
      expect(t.s.outil).toBe(outil);
      // Le menu commande vraiment, dans les deux modes.
      t.s.roulette.lancer('collet');
      expect(t.s.partie.etat.simulation!.taches.some((x) => x.genre === 'relever_collet')).toBe(true);
      expect(t.s.outil).toBe(outil);
    });
  }
  it('le doigt tenu l’ouvre aussi, en Regarder comme en Agir', () => {
    for (const outil of ['regarder', 'agir'] as const) {
      const t = pays('tendu', outil);
      const p = t.px(...tete(t));
      t.gestes.poser(50, p.x, p.y);
      vi.advanceTimersByTime(600);
      expect(t.s.roulette.titre).toBe('Collet');
      t.gestes.lever(50, p.x, p.y);
    }
  });
  it.each(['tendu', 'pris', 'detendu'] as const)('%s, touché depuis Construire : on passe en Agir et son menu s’ouvre, du premier coup', (etat) => {
    for (const menu of [false, true]) {
      const t = pays(etat, 'agir');
      t.s.ouvrirConstruire('champs');
      if (menu) { t.s.tiroir = null; t.s.nature = { genre: 'sauvage', sauvageId: 'x' } as never; }
      t.toucher(...tete(t));
      expect([t.s.outil, t.s.tiroir, t.s.roulette.ouverte, t.s.roulette.titre]).toEqual(['agir', null, true, 'Collet']);
    }
  });
  it('vue de loin, il répond encore', () => {
    const t = pays('tendu', 'agir', 4);
    t.toucher(...tete(t));
    expect(mots(t)).toContain('Enlever le collet');
  });
  it('en Regarder, un rond l’entoure ; pas en Agir, et rien du tout en Construire', () => {
    expect(pays('tendu', 'regarder').s.affichage().marques.filter((m) => m.style === 'fantome')).toHaveLength(1);
    expect(pays('tendu', 'agir').s.affichage().marques).toEqual([]);
    const t = pays('tendu', 'regarder');
    t.s.changerOnglet('jardin');
    expect(collectionDeReperes(t.s)).toEqual([]);
  });
  it('à côté, il ne répond pas ; quelqu’un de plus près du doigt passe avant lui', () => {
    const t = pays('tendu', 'agir');
    const p = t.px(...tete(t));
    expect(repereSous(t.s, { x: p.x + 20, y: p.y })?.id).toBe('collet-1');
    expect(repereSous(t.s, { x: p.x + 26, y: p.y })).toBeNull();
    const doigt = { x: p.x + 20, y: p.y };
    expect(repereSous(t.s, doigt, [t.s.camera.versMonde({ x: p.x + 25, y: p.y })])).toBeNull();
  });
  it('la file redit les mots du menu', () => {
    const t = pays('tendu', 'agir');
    t.toucher(...tete(t));
    t.s.roulette.lancer('collet');
    const f = lireFile(t.s.partie.etat)!;
    expect([f.maintenant.nom, f.maintenant.suivi?.nom, ...f.ensuite.map((l) => l.nom)]).toContain('Enlever le collet');
  });
});
