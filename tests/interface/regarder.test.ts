import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { contexte } from '../../src/jeu/interface/actions';
import { creerCommandes } from '../../src/jeu/interface/commandes';
import { Session } from '../../src/jeu/interface/session';
import { agrandirTerrain, boiteTerrain, brancherCarte, casesDuPinceau, creerTraceObjet, nouvellePartieCarte, poserExterieur } from '../../src/modele';
import { telephone } from './outils';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

type Telephone = ReturnType<typeof telephone>;
/** Deux maisons, un tapis et une table dans la première, un arbre et une pancarte dehors. */
function village(): Telephone {
  const t = telephone();
  const { s } = t;
  s.camera.recadrerTerrain(false);
  s.changerOnglet('batir');
  t.piece(4, 4, 9, 9);
  s.selection.choisir(null);
  t.piece(12, 4, 16, 8);
  s.selection.choisir(null);
  const poser = (m: Parameters<Session['prendre']>[0], x: number, y: number): void => { s.prendre(m); t.toucher(x, y); s.finirEcriture(true); s.prendre(null); };
  s.changerOnglet('meubler');
  poser({ genre: 'meuble', type: 'tapis', modele: 0, fixe: true }, 6.5, 7.6);
  poser({ genre: 'meuble', type: 'table_bois', modele: 0, fixe: true }, 6.5, 5.4);
  s.changerOnglet('jardin');
  poser({ genre: 'exterieur', type: 'chene', modele: 0, fixe: true }, 5, 15);
  poser({ genre: 'exterieur', type: 'pancarte_piquet', modele: 0, fixe: true }, 14, 14);
  s.changerOutil('regarder');
  return t;
}
const long = (t: Telephone, x: number, y: number, puis?: [number, number]): void => {
  const p = t.px(x, y);
  t.gestes.poser(50, p.x, p.y);
  vi.advanceTimersByTime(600);
  if (puis) { const q = t.px(...puis); t.gestes.bouger(50, q.x, q.y); }
  t.gestes.lever(50);
};
const ouverts = (t: Telephone): readonly string[] => t.s.affichage().toitsOuverts;

describe('Regarder : une visite, sans rien modifier', () => {
  it('toucher une maison ouvre son toit, le retoucher le referme ; chacune garde le sien', () => {
    const t = village();
    const [a, b] = t.s.partie.etat.maisons.map((m) => m.id);
    const pas = t.pas();
    expect(ouverts(t)).toEqual([]);
    t.toucher(8.5, 8.6);
    t.toucher(14, 6);
    expect(ouverts(t)).toEqual([a, b]);
    t.toucher(2, 18);
    expect(ouverts(t)).toEqual([a, b]);
    t.toucher(8.5, 8.6);
    expect(ouverts(t)).toEqual([b]);
    expect(t.s.selection.cible).toBeNull();
    expect(contexte(t.s).actions).toEqual([]);
    expect(t.s.affichage().marques).toEqual([]);
    expect(t.pas()).toBe(pas);
  });
  it('dans une maison ouverte, un meuble ne répond pas ; le tapis et le sol la referment', () => {
    const t = village();
    t.toucher(6.5, 5.4); // fermée : le toit couvre la table
    expect(ouverts(t)).toHaveLength(1);
    t.toucher(6.5, 5.4);
    expect(ouverts(t)).toHaveLength(1);
    t.toucher(6.5, 7.6);
    expect(ouverts(t)).toHaveLength(0);
  });
  it('un arbre planté, une clôture : rien ; glisser depuis eux bouge la carte', () => {
    const t = village();
    t.toucher(5, 15);
    expect(t.s.selection.cible).toBeNull();
    const x = t.s.camera.vue.cx;
    t.glisser([[5, 15], [3, 15]]);
    expect(t.s.camera.vue.cx).toBeCloseTo(x + 2, 4);
  });
  it('une pancarte écrite montre sa bulle, puis la referme', () => {
    const t = village();
    const id = t.s.partie.etat.exterieurs.find((e) => e.type === 'pancarte_piquet')!.id;
    t.toucher(14, 14);
    expect(t.s.lue).toBeNull(); // rien d'écrit : rien à lire
    t.s.ecrire({ genre: 'exterieur', exterieurId: id });
    t.s.apercuTexte('Pain frais');
    t.s.finirEcriture(true);
    t.s.changerOutil('regarder');
    t.toucher(14, 14);
    expect(t.s.lue).toEqual({ genre: 'exterieur', exterieurId: id });
    expect(t.s.affichage().marques).toHaveLength(1);
    t.toucher(14, 14);
    expect(t.s.lue).toBeNull();
  });
  it('les toits choisis se retrouvent en revenant de Construire, où tout est ouvert', () => {
    const t = village();
    t.toucher(14, 6);
    const choix = ouverts(t);
    t.s.changerOnglet('batir');
    expect(ouverts(t)).toHaveLength(2);
    t.s.changerOnglet('meubler');
    expect(ouverts(t)).toHaveLength(2);
    t.s.changerOutil('regarder');
    expect(ouverts(t)).toEqual(choix);
  });
  it('tout ouvrir, tout refermer', () => {
    const t = village();
    t.toucher(14, 6);
    t.s.basculerTousToits();
    expect(ouverts(t)).toHaveLength(2);
    t.s.basculerTousToits();
    expect(ouverts(t)).toHaveLength(0);
  });
});

describe('de la visite à la construction', () => {
  it('appui long : le bon onglet, avec la chose choisie, sans tiroir par-dessus', () => {
    const t = village();
    long(t, 8.5, 8.6);
    expect([t.s.outil, t.s.onglet, t.s.tiroir, t.s.selection.cible?.genre]).toEqual(['batir', 'batir', null, 'maison']);
    expect(contexte(t.s).actions.map((a) => a.id)).toEqual(['modifier', 'toit', 'tourner', 'dupliquer', 'mur', 'garder', 'battants', 'supprimer']);
    t.s.changerOutil('regarder');
    t.toucher(8.5, 8.6);
    long(t, 6.5, 5.4);
    expect([t.s.onglet, t.s.tiroir, t.s.selection.cible?.genre]).toEqual(['meubler', null, 'meuble']);
    t.s.changerOutil('regarder');
    long(t, 5, 15);
    expect([t.s.onglet, t.s.selection.cible?.genre]).toEqual(['jardin', 'exterieur']);
    t.s.changerOutil('regarder');
    long(t, 10.5, 18);
    expect(t.s.outil).toBe('regarder');
  });
  it('l’appui long ne déplace rien : le reste du geste bouge la carte', () => {
    const t = village();
    const avant = t.s.partie.etat;
    long(t, 8.5, 8.6, [11, 11]);
    expect(t.s.partie.etat.maisons).toBe(avant.maisons);
    // Une fois dans Construire, l'appui long prend la chose, même d'un autre onglet.
    long(t, 5, 15, [7, 15]);
    expect(t.s.onglet).toBe('jardin');
    expect(t.s.partie.etat.exterieurs[0]!.x).toBeCloseTo(avant.exterieurs[0]!.x + 2, 1);
  });
  it('double-clic à la souris : modifie, et laisse le toit comme il était ; au doigt, deux touchers restent deux touchers', () => {
    const t = village();
    const deux = (): void => { const p = t.px(8.5, 8.6); t.passer(2000); for (const id of [70, 71]) { t.gestes.poser(id, p.x, p.y); t.gestes.lever(id); t.passer(90); } };
    deux();
    expect([t.s.outil, t.s.toits.size]).toEqual(['regarder', 0]);
    t.s.souris = true;
    deux();
    expect([t.s.outil, t.s.toits.size, t.s.selection.cible?.genre]).toEqual(['batir', 0, 'maison']);
  });
  it('Entrée modifie ce qui est sous la souris', () => {
    const t = village();
    const rien = (): void => {};
    const c = creerCommandes(t.s, { catalogue: rien, aide: rien, diagnostic: rien, heure: rien, pointeur: () => t.px(5, 15), fermerCouche: () => false, abandonnerGeste: () => false });
    c['valider']!();
    expect([t.s.onglet, t.s.selection.cible?.genre]).toEqual(['jardin', 'exterieur']);
  });
});

it('dans un onglet, on ne choisit que ce qui en relève', () => {
  const t = village();
  t.s.changerOnglet('meubler');
  t.s.ouvrir(null);
  t.toucher(5, 15);
  expect(t.s.selection.cible).toBeNull();
  t.s.changerOnglet('jardin');
  t.s.ouvrir(null);
  t.toucher(6.5, 5.4);
  expect(t.s.selection.cible).toBeNull();
});

it('Jardin laisse les routes à l’onglet Routes, et l’inverse', () => {
  brancherCarte(generateur, climatPour);
  let etat = nouvellePartieCarte({ taille: 'petite', graine: 7 });
  const b = boiteTerrain(etat);
  const g = agrandirTerrain(etat, casesDuPinceau(etat, [{ x: b.x0, y: b.y0 }], 1));
  if (g.ok) etat = g.etat;
  const r = creerTraceObjet(etat, { type: 'route_terre', points: [{ x: b.x0 + 8, y: b.y0 + 20 }, { x: b.x0 + 28, y: b.y0 + 20 }] });
  if (!r.ok) throw new Error(r.raison);
  const p = poserExterieur(r.etat, { type: 'puits', point: { x: b.x0 + 18, y: b.y0 + 30 } });
  if (!p.ok) throw new Error(p.raison);
  const t = telephone(p.etat);
  t.s.camera.recadrerTerrain(false);
  const toucher = (dx: number, dy: number): string | undefined => { t.s.ouvrir(null); t.toucher(b.x0 + dx, b.y0 + dy); return t.s.selection.cible?.genre; };
  t.s.changerOnglet('jardin');
  expect(toucher(18, 20)).toBeUndefined();
  expect(toucher(18, 30)).toBe('exterieur');
  t.s.changerOnglet('routes');
  expect(t.s.selection.cible).toBeNull();
  expect(toucher(18, 30)).toBeUndefined();
  expect(toucher(18, 20)).toBe('trace');
});
