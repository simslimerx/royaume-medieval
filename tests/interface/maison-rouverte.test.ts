import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { contexte } from '../../src/jeu/interface/actions';
import { poseMonde } from '../../src/modele';
import { telephone } from './outils';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

type Tel = ReturnType<typeof telephone>;
const etat = (t: Tel) => t.s.partie.etat;
const faire = (t: Tel, id: string): void => { contexte(t.s).actions.find((x) => x.id === id)!.faire(); };
const place = (t: Tel, type: string) => { const p = poseMonde(etat(t), etat(t).meubles.find((m) => m.type === type)!); return [p.x, p.y].map((v) => Math.round(v * 10) / 10); };

/** Une maison de 6 × 5 m, un coffre et une table dedans, dont le mur de droite est supprimé. */
const rouverte = () => {
  const t = telephone();
  t.piece(5, 7, 11, 12);
  t.s.changerOutil('meubler');
  for (const [type, x, y] of [['coffre', 6.5, 8.5], ['table_bois', 9.5, 10]] as const) {
    t.s.prendre({ genre: 'meuble', type, modele: 0 });
    t.toucher(x, y);
  }
  t.s.changerOutil('batir');
  t.s.selection.choisir(null);
  t.toucher(11, 9.5);
  faire(t, 'supprimer');
  expect(etat(t).enceintes).toHaveLength(1);
  t.s.changerOutil('meubler');
  t.s.ouvrir(null);
  return t;
};

describe('une maison rouverte, en Meubler', () => {
  it('ses meubles se choisissent, se déplacent et sortent', () => {
    const t = rouverte();
    t.toucher(6.5, 8.5);
    expect(t.s.selection.cible?.genre).toBe('meuble');
    t.glisser([[6.5, 8.5], [6.5, 10.5]]);
    expect(place(t, 'coffre')).toEqual([6.5, 10.5]);
    t.glisser([[6.5, 10.5], [14, 10.5]]);
    expect(place(t, 'coffre')).toEqual([14, 10.5]);
  });
  it('refermée plus petite, ce qui ne tient plus reste dehors et l’avis le dit ; plus grande, tout y rentre', () => {
    const t = rouverte();
    t.murs([[8, 7], [8, 12]]);
    expect(etat(t).maisons).toHaveLength(1);
    expect(t.s.message?.texte).toBe('Un meuble est maintenant dehors, à côté de la maison.');
    const u = rouverte();
    u.murs([[11, 7], [14, 7], [14, 12], [11, 12]]);
    expect(etat(u).maisons[0]!.pieces).toHaveLength(1);
    expect(etat(u).meubles.every((m) => m.maisonId === etat(u).maisons[0]!.id)).toBe(true);
  });
  it('en Regarder, toucher ses meubles ne modifie rien', () => {
    const t = rouverte();
    t.s.changerOutil('regarder');
    const avant = etat(t);
    t.toucher(6.5, 8.5);
    expect([etat(t).meubles === avant.meubles, t.s.selection.cible]).toEqual([true, null]);
  });
});

describe('les pancartes et leur maison', () => {
  const avec = () => {
    const t = telephone();
    t.piece(6, 7, 11, 11);
    t.s.changerOutil('jardin');
    for (const x of [8.5, 14.5]) {
      t.s.prendre({ genre: 'exterieur', type: 'pancarte_piquet', modele: 0 });
      t.toucher(x, 11.7);
      t.s.finirEcriture(true);
    }
    t.s.nouvelleAction();
    return t;
  };
  const traits = (t: Tel) => t.s.affichage().marques.filter((m) => m.style === 'aimant' && m.points.length === 2 && Math.abs(m.points[1]!.y - 11) < 0.05);
  it('choisie, une pancarte montre le mur qu’elle suit ; loin de tout, rien', () => {
    const t = avec();
    const [pres, loin] = etat(t).exterieurs;
    t.s.selection.choisir({ genre: 'exterieur', exterieurId: pres!.id });
    expect(traits(t)).toHaveLength(1);
    t.s.selection.choisir({ genre: 'exterieur', exterieurId: loin!.id });
    expect(traits(t)).toHaveLength(0);
  });
  it('choisie, la maison éclaire ses pancartes, et les emmène', () => {
    const t = avec();
    t.s.passerEnMaison();
    t.s.selection.choisir({ genre: 'maison', maisonId: etat(t).maisons[0]!.id });
    expect(t.s.affichage().marques.filter((m) => m.style === 'fantome')).toHaveLength(1);
    const [avant] = etat(t).exterieurs;
    t.glisser([[8.5, 9], [8.5, 7.5]]);
    expect(etat(t).exterieurs[0]!.y).toBeCloseTo(avant!.y - 1.5, 1);
    expect(etat(t).exterieurs[1]!.y).toBeCloseTo(avant!.y, 1);
  });
});
