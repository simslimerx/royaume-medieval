import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { contexte } from '../../src/jeu/interface/actions';
import { creerCommandes } from '../../src/jeu/interface/commandes';
import { prises, vuePrise } from '../../src/jeu/interface/outils/poignees';
import { batiDe, bordsOuverture, contourMur, contoursMonde } from '../../src/modele';
import { telephone } from './outils';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

type Tel = ReturnType<typeof telephone>;
const actions = (t: Tel): string[] => contexte(t.s).actions.map((x) => x.id);
const faire = (t: Tel, id: string): void => {
  const a = contexte(t.s).actions.find((x) => x.id === id);
  if (!a) throw new Error(`pas de bouton ${id} : ${actions(t).join()}`);
  a.faire();
};
const etat = (t: Tel) => t.s.partie.etat;
const maison = () => {
  const t = telephone();
  t.piece(6, 7, 11, 11);
  t.s.selection.choisir(null);
  return t;
};
/** Trois murs d'un enclos ouvert, en bas du terrain. */
const libres = () => {
  const t = telephone();
  t.murs([[6, 13], [11, 13], [11, 9], [6, 9]]);
  t.s.terminer();
  t.s.terminer();
  return t;
};
const coins = (t: Tel, i = 0) => {
  const m = [...etat(t).maisons, ...(etat(t).enceintes ?? [])][i]!;
  return m.coins!.map((c) => contourMur(etat(t), { genre: 'coin', maisonId: m.id, coinId: c.id })!.points[0]!).map((p) => [p.x, p.y].map((v) => Math.round(v * 100) / 100));
};

describe('un mur libre', () => {
  it('se choisit et se supprime', () => {
    const t = libres();
    t.toucher(8.5, 13);
    expect(t.s.selection.partie?.genre).toBe('pan');
    expect(contexte(t.s)).toMatchObject({ titre: 'Murs de bois', sous: '5 m' });
    faire(t, 'supprimer');
    expect(etat(t).enceintes![0]!.murs).toHaveLength(2);
    t.toucher(11, 11);
    faire(t, 'supprimer');
    t.toucher(8.5, 9);
    faire(t, 'supprimer');
    expect([etat(t).enceintes ?? [], t.s.selection.cible]).toEqual([[], null]);
  });

  it('son coin et ses murs se tirent une fois choisis, avec les aimants', () => {
    const t = libres();
    t.toucher(8.5, 13);
    t.glisser([[8.5, 13], [8.6, 14.04]], () => expect(t.s.affichage().marques.some((m) => /m$/.test(m.texte ?? ''))).toBe(true));
    expect(coins(t)).toContainEqual([11, 14]);
    expect(t.s.selection.partie?.genre).toBe('pan');
    t.toucher(11, 14);
    expect(t.s.selection.partie?.genre).toBe('coin');
    t.glisser([[11, 14], [12.03, 14.02]]);
    expect(coins(t)).toContainEqual([12, 14]);
    expect(t.pas()).toBe(5);
  });

  it('un doigt qui hésite avant de tirer tire bien le coin, pas tout l’enclos', () => {
    const t = libres();
    t.toucher(11, 13);
    const [a, b] = [t.px(11, 13), t.px(12, 14)];
    t.gestes.poser(80, a.x, a.y);
    vi.advanceTimersByTime(700);
    t.gestes.bouger(80, b.x, b.y);
    t.gestes.lever(80);
    expect(coins(t)).toContainEqual([12, 14]);
    expect(coins(t)).toContainEqual([6, 13]);
  });

  it('se bouge, se tourne, se copie et se garde comme plan, d’un bloc', () => {
    const t = libres();
    t.toucher(8.5, 13);
    faire(t, 'tous-murs');
    expect(contexte(t.s).titre).toBe('Murs libres');
    faire(t, 'entiere');
    expect(t.s.maisonEntiere).toBe(true);
    t.glisser([[8.5, 11], [8.5, 14.02]]);
    expect(coins(t).every(([, y]) => y! >= 12 - 1e-6)).toBe(true);
    faire(t, 'tourner');
    expect(Math.abs(etat(t).enceintes![0]!.angle)).toBeGreaterThan(1.5);
    faire(t, 'batir');
    t.s.selection.choisir({ genre: 'maison', maisonId: etat(t).enceintes![0]!.id });
    faire(t, 'dupliquer');
    expect(etat(t).enceintes).toHaveLength(1);
    faire(t, 'batir');
    expect(etat(t).enceintes).toHaveLength(2);
    expect(t.s.selection.cible).toEqual({ genre: 'maison', maisonId: etat(t).enceintes![1]!.id });
    expect(t.s.partie.enregistrerPlan(etat(t).enceintes![0]!.id, 'Cour')).toBeNull();
    const u = telephone();
    u.s.prendre({ genre: 'plan', plan: t.s.partie.plans[0]! });
    u.toucher(10, 10);
    expect(etat(u).enceintes![0]!.murs).toHaveLength(3);
    expect([u.s.main, u.s.selection.cible?.genre]).toEqual([null, 'maison']);
  });

  it('un appui long en Regarder ouvre Construire dessus', () => {
    const t = libres();
    t.s.changerOutil('regarder');
    const p = t.px(8.5, 13);
    t.gestes.poser(70, p.x, p.y);
    vi.advanceTimersByTime(600);
    t.gestes.lever(70);
    expect([t.s.outil, t.s.selection.cible?.genre]).toEqual(['batir', 'maison']);
  });
});

describe('un mur de maison', () => {
  it('sans rien de choisi, glisser sur un mur ne fait que bouger la carte', () => {
    const t = maison();
    const avant = etat(t);
    t.glisser([[11, 9], [12, 9]]);
    expect(etat(t).maisons).toBe(avant.maisons);
  });

  it('couper choisit le coin neuf, prêt à tirer', () => {
    const t = maison();
    t.toucher(11, 9);
    faire(t, 'couper');
    expect(t.s.selection.partie?.genre).toBe('coin');
    t.glisser([[11, 9], [12.02, 9.02]]);
    expect(coins(t)).toContainEqual([12, 9]);
    expect(etat(t).maisons[0]!.murs).toHaveLength(5);
  });

  it('matériau de ce mur seulement, et muret qui rouvre puis referme', () => {
    const t = maison();
    t.toucher(11, 9);
    faire(t, 'en-muret');
    expect(t.s.message?.texte).toBe('Cette maison n’est plus fermée.');
    expect([etat(t).maisons.length, etat(t).enceintes!.length, t.s.selection.partie?.genre]).toEqual([0, 1, 'pan']);
    expect(actions(t)).not.toContain('fenetre');
    faire(t, 'en-plein');
    expect(etat(t).maisons).toHaveLength(1);
  });

  it('supprimer un mur rouvre la maison ; on propose une porte à la fermeture', () => {
    const t = maison();
    const { id } = etat(t).maisons[0]!;
    t.toucher(11, 9);
    faire(t, 'supprimer');
    expect(t.s.message?.texte).toBe('Cette maison n’est plus fermée.');
    // Le tiroir revient ; la maison, touchée, dit qu'elle est ouverte.
    expect([t.s.selection.cible, t.s.tiroir]).toEqual([null, 'construire']);
    t.s.selection.choisir({ genre: 'maison', maisonId: id });
    expect(contexte(t.s).titre).toBe('Maison ouverte');
    // Repartir d'un coin choisi.
    t.toucher(11, 7);
    faire(t, 'mur');
    expect(t.s.trace.coins).toBe(1);
    t.toucher(11, 11);
    expect(etat(t).maisons.map((m) => m.id)).toEqual([id]);
    expect(contexte(t.s).titre).toBe('Ajouter une porte ici ?');
  });

  it('une cloison supprimée réunit les pièces ; choisir une pièce en L la prend entière', () => {
    const t = maison();
    t.murs([[8.5, 7], [8.5, 11]]);
    faire(t, 'sans-porte');
    t.s.terminer();
    t.toucher(8.5, 9);
    faire(t, 'supprimer');
    expect(etat(t).maisons[0]!.salles).toHaveLength(1);
  });

  it('au clavier, Alt et les flèches bougent le coin ou le mur choisi', () => {
    const t = maison();
    const c = creerCommandes(t.s, { catalogue() {}, aide() {}, royaume() {}, diagnostic() {}, heure() {}, pointeur: () => null, fermerCouche: () => false, abandonnerGeste: () => false, repondre: () => false, alerte() {} });
    t.toucher(11, 9);
    c['decaler.Right']!();
    expect(Math.max(...contoursMonde(etat(t).maisons[0]!)[0]!.map((p) => p.x))).toBeCloseTo(11.5, 6);
    t.toucher(11.5, 11);
    c['decaler.Down']!();
    expect(coins(t)).toContainEqual([11.5, 11.5]);
    expect(t.s.selection.partie?.genre).toBe('coin');
  });
});

describe('portes, fenêtres et passages', () => {
  const avec = (type: 'porte' | 'fenetre') => {
    const t = maison();
    t.toucher(8.5, 11);
    faire(t, type);
    t.choisir();
    return t;
  };
  const o = (t: Tel) => [...etat(t).maisons, ...(etat(t).enceintes ?? [])][0]!.ouvertures[0]!;
  const milieu = (t: Tel) => { const m = etat(t).maisons[0]!; const b = bordsOuverture(etat(t), m.id, o(t).id)!; return (b.a.x + b.b.x) / 2; };

  it('se pose au milieu du mur choisi, glisse le long de lui et y reste', () => {
    const t = avec('fenetre');
    expect(t.s.selection.cible?.genre).toBe('ouverture');
    expect(milieu(t)).toBeCloseTo(8.5, 1);
    const id = o(t).murId;
    t.glisser([[8.5, 11], [9.5, 11.6]]);
    expect(milieu(t)).toBeCloseTo(9.5, 1);
    expect(o(t).murId).toBe(id);
    // Emmenée franchement ailleurs, elle change de mur.
    t.glisser([[9.5, 11], [11, 9]]);
    expect(o(t).murId).not.toBe(id);
  });

  it('un rond de chaque côté règle la largeur, et la limite se dit', () => {
    const t = avec('fenetre');
    const large = o(t).largeur;
    const q = prises(t.s, etat(t), t.s.selection.cible!).filter((x) => x.genre === 'bord').sort((a, b) => b.point.x - a.point.x)[0]!;
    const v = vuePrise(q);
    t.glisser([[v.x, v.y], [v.x + 0.28, v.y]]);
    expect(o(t).largeur).toBeCloseTo(large + 0.28, 1);
    expect(t.s.selection.cible?.genre).toBe('ouverture');
    const r = prises(t.s, etat(t), t.s.selection.cible!).filter((x) => x.genre === 'bord').sort((a, b) => b.point.x - a.point.x)[0]!;
    const w = vuePrise(r);
    t.glisser([[w.x, w.y], [w.x + 3, w.y]], () => expect(t.s.message?.ton).toBe('limite'));
  });

  it('même vue de loin, le milieu glisse et les ronds règlent la largeur', () => {
    const t = avec('fenetre');
    t.s.camera.recadrerTerrain(false);
    const large = o(t).largeur;
    t.glisser([[8.5, 11], [7.5, 11]]);
    expect([o(t).largeur, Math.round(milieu(t) * 10) / 10]).toEqual([large, 7.5]);
  });

  it('porte et passage : l’un devient l’autre', () => {
    const t = avec('porte');
    expect(actions(t)).toContain('barrer');
    faire(t, 'libre');
    expect(o(t).libre).toBe(true);
    expect(actions(t)).not.toContain('barrer');
    expect(contexte(t.s).titre).toMatch(/^Passage/);
    faire(t, 'libre');
    expect(o(t).libre).toBeUndefined();
  });

  it('un passage en main se pose sur un muret d’enclos', () => {
    const t = telephone();
    t.s.hauteur = 'muret';
    t.murs([[6, 9], [11, 9], [11, 13], [6, 13], [6, 9]]);
    t.s.terminer();
    t.s.prendre({ genre: 'ouverture', type: 'porte', libre: true });
    t.toucher(8.5, 9);
    expect(etat(t).enceintes![0]!.ouvertures).toMatchObject([{ type: 'porte', libre: true }]);
    t.s.prendre({ genre: 'ouverture', type: 'fenetre' });
    t.toucher(8.5, 13);
    expect(etat(t).enceintes![0]!.ouvertures).toHaveLength(1);
    expect(t.s.message?.ton).toBe('limite');
  });
});

it('un muret reçoit un portillon, sans changer la porte des maisons', () => {
  const t = telephone();
  t.s.hauteur = 'muret';
  t.murs([[6, 9], [11, 9], [11, 13], [6, 13], [6, 9]]);
  t.bati();
  t.toucher(8.5, 9);
  faire(t, 'porte');
  t.choisir();
  expect(etat(t).enceintes![0]!.ouvertures[0]!.style).toBe('portillon_lattes');
  expect(contexte(t.s).titre).toMatch(/^Portillon de lattes/);
  expect(t.s.styles.porte).toBe('porte_planches');
  // En main, il est refusé par un mur plein, avec sa phrase.
  t.s.hauteur = null;
  const u = maison();
  u.s.prendre({ genre: 'ouverture', type: 'porte', style: 'portillon_lattes' });
  u.toucher(8.5, 7);
  expect([etat(u).maisons[0]!.ouvertures.length, u.s.message?.texte]).toEqual([0, 'Un portillon se pose dans un muret.']);
});

describe('courbes à main levée', () => {
  const avec = () => {
    const t = telephone();
    t.s.changerOutil('jardin');
    t.s.prendre({ genre: 'trace', type: 'cloture_piquets', modele: 0, fixe: true });
    return t;
  };
  const arc = (cx: number, cy: number, r: number, de: number, a: number): [number, number][] => Array.from({ length: 13 }, (_, i) => { const u = de + ((a - de) * i) / 12; return [cx + Math.cos(u) * r, cy + Math.sin(u) * r]; });

  it('glisser sans lever dessine une courbe, en un seul pas ; toucher ensuite la prolonge tout droit', () => {
    const t = avec();
    t.glisser(arc(9, 13, 4, Math.PI, 2 * Math.PI), () => expect(t.s.affichage().apercu?.traces).toHaveLength(1));
    const n = etat(t).traces[0]!.trace.length;
    expect(n).toBeGreaterThan(8);
    expect(t.pas()).toBe(1);
    t.toucher(13, 16);
    expect(etat(t).traces).toHaveLength(1);
    expect(etat(t).traces[0]!.trace).toHaveLength(n + 1);
    t.s.annuler();
    expect(etat(t).traces[0]!.trace).toHaveLength(n);
  });

  it('après des coins, une courbe partie du dernier coin s’ajoute au même tracé', () => {
    const t = avec();
    t.toucher(5, 13);
    t.toucher(5, 11);
    t.glisser(arc(8, 11, 3, Math.PI, 2 * Math.PI));
    expect(etat(t).traces).toHaveLength(1);
    expect(etat(t).traces[0]!.trace.length).toBeGreaterThan(6);
    t.toucher(11, 13);
    t.toucher(5, 13);
    expect([etat(t).traces.length, etat(t).traces[0]!.ferme]).toEqual([1, true]);
  });

  it('partie d’ailleurs, elle commence une autre clôture ; un tremblement ne pose qu’un coin', () => {
    const t = avec();
    t.glisser([[4, 13], [9, 13]]);
    t.glisser([[4, 16], [9, 16]]);
    expect(etat(t).traces).toHaveLength(2);
    t.s.terminer();
    t.glisser([[14, 14], [14.25, 14.1]]);
    expect([etat(t).traces.length, t.s.trace.coins]).toEqual([2, 1]);
  });

  it('la souris vise encore d’un coin à l’autre, et l’appui glissé dessine', () => {
    const t = avec();
    t.s.souris = true;
    t.toucher(5, 13);
    t.s.survoler(t.px(9, 13));
    expect(t.s.trace.visee?.trait.longueur).toBeCloseTo(4, 1);
  });
});

it('une maison réunie à une autre garde le mur choisi', () => {
  const t = maison();
  t.piece(13, 7, 16, 11);
  t.s.selection.choisir(null);
  t.toucher(11, 9);
  t.glisser([[11, 9], [13.02, 9]]);
  expect(etat(t).maisons).toHaveLength(1);
  const { cible } = t.s.selection;
  expect(cible && 'maisonId' in cible && batiDe(etat(t), cible.maisonId)).toBeTruthy();
});
