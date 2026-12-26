import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fabriquer, solBrillant } from '../../src/jeu/moteur/atelier';
import { objetsDecroches } from '../../src/modele';
import { repartir } from '../../src/jeu/moteur/placement';
import { FERME, clePlan, poseBattant, poseExterieur, poseMaison, poseMeuble, poseMurs } from '../../src/jeu/moteur/sujets';
import { type GenreMur, type PlanMurs, SANS_SOL } from '../../src/modele/plan';
import { accorder } from '../../src/modele/pont';
import { ETAT_MURS } from '../../src/jeu/banc/scene-murs';

/** Un canevas qui accepte tout : on vérifie que l'image se fabrique, pas ce qu'elle montre. */
const contexte = (l: number, h: number): unknown => {
  const o: Record<string, unknown> = {
    canvas: { width: l, height: h },
    getTransform: () => ({ a: 32, b: 0, c: 0, d: 32, e: 0, f: 0, inverse: () => ({ a: 1 / 32, b: 0, c: 0, d: 1 / 32, e: 0, f: 0 }) }),
    getImageData: (_x: number, _y: number, w: number, k: number) => ({ data: new Uint8ClampedArray(w * k * 4) }),
    createImageData: (w: number, k: number) => ({ data: new Uint8ClampedArray(w * k * 4) }),
  };
  return new Proxy(o, { get: (q, cle: string) => (cle in q ? q[cle] : /Gradient|Pattern/.test(cle) ? () => ({ addColorStop() {}, setTransform() {} }) : () => undefined), set: (q, cle: string, v) => ((q[cle] = v), true) });
};
beforeEach(() => {
  vi.stubGlobal('OffscreenCanvas', class { constructor(public width: number, public height: number) {} getContext(): unknown { return contexte(this.width, this.height); } });
  vi.stubGlobal('DOMMatrix', class {});
  vi.stubGlobal('Path2D', class { constructor() { return new Proxy(this, { get: () => () => undefined }); } });
});
afterEach(() => vi.unstubAllGlobals());

/** Une pièce, ou une pièce et sa galerie : `murs` = [coin, coin, genre]. */
function bati(coins: [number, number][], murs: [number, number, GenreMur?][]): PlanMurs {
  let n = 0;
  const id = (g: string): string => `${g}-${++n}`;
  return accorder({
    id: 'm', x: 0, y: 0, angle: 0, graine: 5, toit: 'chaume', pieces: [], ouvertures: [], salles: [],
    coins: coins.map(([x, y], i) => ({ id: `c${i}`, x, y })), murs: murs.map(([a, b, genre], i) => ({ id: `m${i}`, a: `c${a}`, b: `c${b}`, materiau: 'bois', ...(genre && { genre }) })),
  }, id, null, SANS_SOL);
}
const HALLE = bati([[0, 0], [6, 0], [6, 4], [0, 4]], [[0, 1, 'poteaux'], [1, 2, 'poteaux'], [2, 3, 'poteaux'], [3, 0, 'poteaux']]);
const GALERIE = bati([[0, 0], [6, 0], [6, 4], [0, 4], [6, 6], [0, 6]], [[0, 1], [1, 2], [2, 3], [3, 0], [2, 4, 'poteaux'], [4, 5, 'poteaux'], [5, 3, 'poteaux']]);

describe('halles et galeries, sans sol', () => {
  it('un sol vide ne luit pas', () => expect(solBrillant(SANS_SOL)).toBe(false));

  it.each([['une halle', HALLE], ['une maison et sa galerie', GALERIE]] as const)('%s se fabrique, toit fermé ou ouvert, de jour et de nuit', (_, plan) => {
    expect(plan.pieces.some((p) => p.sol === SANS_SOL)).toBe(true);
    const pose = poseMaison(plan, plan.pieces.map(() => 0));
    const { fiche, images } = fabriquer({ type: 'fiche', cle: pose.cle, sujet: pose.sujet, palier: 32, variantes: ['jour', 'nuit'], deja: [] });
    expect(new Set(fiche!.parties.map((p) => p.couche))).toEqual(new Set(['plancher', 'mur', 'toit']));
    expect(images.length).toBeGreaterThan(0);
  });

  it('changer un mur en poteaux, ou bouger un coin, change l’image de la maison', () => {
    const cles = [GALERIE, { ...GALERIE, murs: GALERIE.murs.map((m) => (m.id === 'm0' ? { ...m, genre: 'muret' as const } : m)) }, { ...GALERIE, coins: GALERIE.coins.map((c) => (c.id === 'c4' ? { ...c, y: 7 } : c)) }].map((p) => clePlan(p).cle);
    expect(new Set(cles).size).toBe(3);
  });
});

describe('murs libres', () => {
  const [enclos, muret, , ouverte] = ETAT_MURS.enceintes!;
  const fabrique = (pose: ReturnType<typeof poseMurs>) => fabriquer({ type: 'fiche', cle: pose.cle, sujet: pose.sujet, palier: 32, variantes: ['jour', 'nuit'], deja: [] });

  it.each(ETAT_MURS.enceintes!.map((p) => [p.id, p] as const))('%s se fabrique sans toit, avec son ombre', (_, plan) => {
    const { fiche } = fabrique(poseMurs(plan, {}));
    expect(fiche!.parties.map((p) => p.couche)).toEqual(['plancher', 'mur']);
    expect(fiche!.ombres.some((o) => o.maillage!.hauteurMax > 0.5)).toBe(true);
    for (const o of plan.ouvertures) if (!o.libre) expect(fabrique(poseBattant(plan, o.id, FERME)).images.length).toBeGreaterThan(0);
  });
  it('ouvrir une porte ne refait que son battant ; ouvrir un portillon, l’ombre du muret aussi', () => {
    const ouvert = { ouverture: 1, barree: false };
    expect(poseMurs(ouverte!, { 'ouverte-o0': ouvert }).cle).toBe(poseMurs(ouverte!, {}).cle);
    expect(poseMurs(muret!, { 'muret-o0': ouvert }).cle).not.toBe(poseMurs(muret!, {}).cle);
    expect(poseBattant(ouverte!, 'ouverte-o0', ouvert).cle).not.toBe(poseBattant(ouverte!, 'ouverte-o0', FERME).cle);
  });
  it('une porte de maison change la lumière qui sort, sans faire passer la maison pour un chantier', () => {
    const plan = ETAT_MURS.maisons[0]!;
    const etats = (ouverture: number) => ({ 'coude-o0': { ouverture, barree: false }, 'coude-o1': { ouverture: 0, barree: false } });
    const [fermee, ouverte] = [0, 1].map((v) => poseMaison(plan, plan.pieces.map(() => 9), etats(v)));
    expect(ouverte!.cle).not.toBe(fermee!.cle);
    expect(ouverte!.fixe).toBe(fermee!.fixe);
    const lueurs = (p: typeof fermee) => fabriquer({ type: 'fiche', cle: p!.cle, sujet: p!.sujet, palier: 32, variantes: ['jour'], deja: [] }).fiche!;
    expect(lueurs(fermee).lumieresFermees).toHaveLength(0);
    expect(lueurs(fermee).pastilles).toHaveLength(0);
    expect(lueurs(ouverte).lumieresFermees.length).toBeGreaterThan(0);
  });
  it('un objet décroché change d’image et n’éclaire plus', () => {
    const decroches = objetsDecroches(ETAT_MURS);
    expect([...decroches].sort()).toEqual(['ens', 'lan2', 'torche']);
    const lumieres = (p: ReturnType<typeof poseMeuble>) => fabriquer({ type: 'fiche', cle: p.cle, sujet: p.sujet, palier: 32, variantes: ['jour'], deja: [] }).fiche!.lumieres.length;
    const lan = ETAT_MURS.exterieurs.find((e) => e.id === 'lan2')!;
    expect(lumieres(poseExterieur(lan))).toBeGreaterThan(0);
    expect(lumieres(poseExterieur(lan, 12, true))).toBe(0);
    const { places } = repartir(ETAT_MURS, decroches);
    const torche = places.find((p) => p.meuble.id === 'torche')!;
    expect(lumieres(poseMeuble(torche))).toBe(0);
    expect(lumieres(poseMeuble({ ...torche, decroche: false }))).toBeGreaterThan(0);
  });
  it('peindre un sol dans une pièce change l’image de la maison', () => {
    const plan = ETAT_MURS.maisons[0]!;
    const peint = (x: number) => clePlan({ ...plan, dalles: [{ sol: 'pierre', x, y: 0, cases: { largeur: 2, hauteur: 1, lignes: [[0, 2]] } }] }).cle;
    expect(new Set([clePlan(plan).cle, peint(0), peint(3)]).size).toBe(3);
  });
  it('matériau, genre et sol en attente changent l’image', () => {
    const cles = [enclos!, { ...enclos!, murs: enclos!.murs!.map((m) => ({ ...m, materiau: 'pierre' })) }, { ...enclos!, murs: enclos!.murs!.map((m) => ({ ...m, genre: 'muret' as const })) }, { ...enclos!, souvenirs: ouverte!.souvenirs }].map((p) => poseMurs(p, {}).cle);
    expect(new Set(cles).size).toBe(4);
  });
});
