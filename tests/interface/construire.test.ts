import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { contexte } from '../../src/jeu/interface/actions';
import { menerVers } from '../../src/jeu/interface/construire/aFaire';
import { lireLigne } from '../../src/jeu/interface/construire/ligne';
import { modelesDe } from '../../src/jeu/interface/construire/modeles';
import { RECENTS_MAX, SECTIONS, ajouterRecent, sectionsDe } from '../../src/jeu/interface/construire/sections';
import { allumer } from '../../src/jeu/interface/morceaux';
import { sansCaravane } from '../../src/jeu/interface/royaume/exemple';
import { brancherCarte, carteDe, nouvellePartieCarte } from '../../src/modele';
import { commencer } from '../../src/simulation';
import { telephone } from './outils';

let base: EtatJeu;
let o: { x: number; y: number };
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  const r = commencer(nouvellePartieCarte({ taille: 'petite', graine: 7 }));
  if (!r.ok) throw new Error(r.raison);
  base = allumer(sansCaravane(r.etat), true);
  o = { x: Math.floor(carteDe(base)!.depart.x) + 24, y: Math.floor(carteDe(base)!.depart.y) + 24 };
});
const pays = (): ReturnType<typeof telephone> => {
  const t = telephone(base);
  Object.assign(t.s.camera.vue, { cx: o.x + 3, cy: o.y + 3, echelle: 24 });
  return t;
};
const ligne = (t: ReturnType<typeof pays>): string => { const l = lireLigne(t.s); return l ? [l.nom, ...l.morceaux.map((m) => m.texte)].join(' ').replace(/\s/g, ' ') : ''; };

describe('les sections', () => {
  it('au plus dix-sept, dans l’ordre ; aucune vide, et chaque case a au moins un modèle', () => {
    const t = pays();
    const l = sectionsDe(base);
    expect(SECTIONS).toHaveLength(17);
    expect(l.map((x) => x.id)).toEqual(SECTIONS.filter((id) => l.some((x) => x.id === id)));
    for (const s of l) for (const c of s.cases) expect(modelesDe(t.s, c.quoi).length, `${s.nom}, ${c.nom}`).toBeGreaterThan(0);
    const cases = l.flatMap((s) => s.cases.map((c) => c.id));
    expect(new Set(cases).size).toBe(cases.length);
  });
  it('Récents : huit au plus, la dernière d’abord, une fois chacune', () => {
    const l = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'c'].reduce<string[]>((x, id) => ajouterRecent(x, id), []);
    expect(l).toEqual(['c', 'i', 'h', 'g', 'f', 'e', 'd', 'b']);
    expect(l).toHaveLength(RECENTS_MAX);
  });
  it('un bouton de Royaume ouvre la section, la liste, et la ligne conseillée', () => {
    const t = pays();
    menerVers(t.s, 'dormir', 'lit_planches');
    expect([t.s.tiroir, t.s.construire.section, t.s.construire.liste?.case?.id, t.s.construire.liste?.vise]).toEqual(['construire', 'dormir', 'lit', 'meuble/lit_planches']);
    menerVers(t.s, 'dormir');
    // Sans maison, c'est une hutte qu'il faut.
    expect(t.s.construire.liste?.vise).toMatch(/\/hutte_branches$/);
  });
});

describe('un ouvrage', () => {
  it('la chose se montre avec son prix, « Bâtir » la commande et rend la liste, sur la même ligne', () => {
    const t = pays();
    t.s.ouvrirConstruire('abris');
    t.s.placer({ genre: 'exterieur', type: 'hutte_branches', modele: 0 });
    t.s.placement!.viser({ x: o.x, y: o.y });
    const n = base.exterieurs.length;
    expect(t.s.partie.etat.exterieurs).toHaveLength(n);
    expect(ligne(t)).toMatch(/^Hutte de branches (\d+ \/ )?8$/);
    expect(contexte(t.s).actions.map((a) => a.libelle)).toEqual(['Renoncer', 'Tourner', 'Bâtir']);
    t.batir(o.x, o.y);
    expect([t.s.partie.etat.exterieurs.length, t.s.main, t.s.placement, t.s.tiroir, t.s.construire.section, t.s.construire.recents[0]]).toEqual([n + 1, null, null, 'construire', 'abris', 'd-hutte_branches']);
    // Le même, d'un toucher : il se propose à côté du premier.
    t.choisir();
    expect([(t.s.main as { type?: string }).type, t.s.tiroir]).toEqual(['hutte_branches', null]);
    for (let i = 0; i < 4; i++) t.s.placement!.suivre(0.1);
    expect(t.s.placement!.bon).toBe(true);
    const ecart = Math.hypot(t.s.placement!.ou!.x - o.x, t.s.placement!.ou!.y - o.y);
    expect(ecart).toBeGreaterThan(1);
    expect(ecart).toBeLessThan(8);
    contexte(t.s).actions[0]!.faire();
    expect([t.s.construire.liste?.case?.id, t.s.guides.marques, t.s.guides.cible ?? null, t.s.guides.apercu]).toEqual(['d-hutte_branches', [], null, undefined]);
  });
  it('des arbres de suite, sans choisir de dessin : chacun a le sien ; un dessin choisi reste', () => {
    const t = pays();
    const planter = (look: number | null): number => { t.choisir('exterieur/chene', look); t.batir(o.x + t.s.partie.etat.exterieurs.length * 4 - 8, o.y); return t.s.partie.etat.exterieurs.at(-1)!.modele; };
    t.s.construire.montrer({ source: 'exterieur', id: 'chene' });
    const [a, b, c] = [planter(null), planter(null), planter(null)];
    expect(new Set([a, b, c]).size).toBe(3);
    expect([planter(1), planter(1), t.s.construire.liste?.look]).toEqual([1, 1, 1]);
  });
  it('un chantier touché dit encore ce qu’il lui faut', () => {
    const t = pays();
    t.s.placer({ genre: 'exterieur', type: 'hutte_branches', modele: 0 });
    t.batir(o.x, o.y);
    t.s.tiroir = null;
    t.s.construire.reculer();
    t.s.tiroir = null;
    t.s.selection.choisir({ genre: 'exterieur', exterieurId: t.s.partie.etat.exterieurs.at(-1)!.id });
    expect(ligne(t)).toMatch(/^Hutte de branches (\d+ \/ )?8$/);
  });
  it('« Renoncer » avant de bâtir : rien n’a changé', () => {
    const t = pays();
    t.s.placer({ genre: 'exterieur', type: 'chene', modele: 0 });
    contexte(t.s).actions[0]!.faire();
    expect([t.s.partie.etat.exterieurs.length, t.s.main, t.pas()]).toEqual([base.exterieurs.length, null, 0]);
  });
  it('une clôture : la longueur et le prix grandissent ; « Effacer le tracé » défait tous ses coins', () => {
    const t = pays();
    t.s.prendre({ genre: 'trace', type: 'cloture_piquets', modele: 0 });
    for (const [x, y] of [[0, 0], [4, 0]] as const) t.toucher(o.x + x, o.y + y);
    expect(ligne(t)).toMatch(/ 4 m /);
    t.toucher(o.x + 4, o.y + 3);
    expect(ligne(t)).toMatch(/ 7 m /);
    expect(contexte(t.s).actions[0]!.libelle).toBe('Effacer le tracé');
    contexte(t.s).actions[0]!.faire();
    expect([t.s.partie.etat.traces.length, t.pas()]).toEqual([base.traces.length, 0]);
  });
});
