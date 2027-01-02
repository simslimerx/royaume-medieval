import { describe, expect, it } from 'vitest';
import type { Affichage, EtatJeu } from '../../src/jeu/contrat';
import { MoteurGl } from '../../src/jeu/moteur/moteur';
import { ETAT_ESSAI } from '../../src/jeu/banc/scene-essai';

/** Ce que le moteur décide de redessiner quand on regarde sans toucher, sans carte graphique : seules les questions de `aRedessiner` comptent. */
const AFFICHAGE = { grille: false, pasGrille: 1, toitsOuverts: [], marques: [] } as unknown as Affichage;
const CLAIR = { sombre: 0, ombre: 0 };
const CAMERA = { cx: 0, cy: 0, echelle: 30 };
function moteur(plus: object = {}) {
  const m = Object.assign(Object.create(MoteurGl.prototype), {
    chantier: { livrees: 0, proches: 0, attendues: 0, enAttente: 0 }, cadence: { blocs: 20 }, activite: -1e6, arriveeA: -1e6, groupeA: null, echangeA: null, net: true, nuit: 0, scene: null,
    monde: { loin: 0, bouge: false, brume: {}, ancienne: { a: -1e6 }, attenteDepuis: null }, jeu: { blocs: new Map() }, ciel: { voile: CLAIR }, voileVu: CLAIR, envDessine: { heure: 13 }, etageVise: -3, etageMontre: -3,
    heureDesVolets: () => false, naissent: () => false, ...plus,
  });
  const demander = (t: number, etat: EtatJeu = ETAT_ESSAI, heure = 13): boolean => m.aRedessiner(etat, heure, CAMERA, AFFICHAGE, t);
  demander(0);
  Object.assign(m, { activite: -1e6, entierA: 0, dessineA: 0, flammesA: 0 });
  return { m, demander };
}

describe('au repos, on ne redessine que ce qui change', () => {
  it('une livraison préparée d’avance se range sans redessiner ; attendue à l’écran ou au bord, elle redessine', () => {
    const { m, demander } = moteur();
    expect([demander(400), m.rangeSeul]).toEqual([false, false]);
    m.chantier.livrees = 1;
    expect([demander(400), m.rangeSeul]).toEqual([false, true]);
    m.chantier.proches = 1;
    expect([demander(400), m.rangeSeul]).toEqual([true, false]);
    // Dès qu'il n'y en a plus, plus rien à ranger.
    Object.assign(m.chantier, { livrees: 0, proches: 0 });
    expect([demander(400), m.rangeSeul]).toEqual([false, false]);
  });
  it('la ranger garde la suite : la scène n’est revue qu’après la dernière', () => {
    const { m } = moteur();
    const faits: string[] = [];
    Object.assign(m, { image: 1, aRefaire: false, recevoir: () => m.chantier.enAttente === 0 });
    Object.assign(m.chantier, { enAttente: 2, distribuer: () => faits.push('distribuer'), travaillerIci: () => faits.push('ici') });
    m.rangerDAvance(400);
    expect([m.aRefaire, m.image, faits]).toEqual([false, 2, ['distribuer', 'ici']]);
    m.chantier.enAttente = 0;
    m.rangerDAvance(416);
    expect(m.aRefaire).toBe(true);
  });
  it('au fond, en pause, les lampes respirent dans leur coin sans que l’image entière revienne ; le jeu en marche la reprend', () => {
    const { m, demander } = moteur({ vivant: true });
    m.dessineA = 950;
    expect(demander(1000)).toBe(false);
    m.dessineA = 900;
    expect([demander(1000), m.gensSeuls]).toEqual([true, true]);
    // Juste après un geste, l'image entière revient encore, jusqu'à celle qui suit le retour au calme.
    Object.assign(m, { activite: -500 });
    expect([demander(1000), m.gensSeuls]).toEqual([true, false]);
    Object.assign(m, { activite: -1e6 });
    // Le jeu avance : à la cadence d'avant, l'image entière revient de temps en temps.
    expect([demander(1000, { ...ETAT_ESSAI }), m.gensSeuls]).toEqual([true, false]);
    // Dehors, rien ne change non plus.
    const dehors = moteur({ vivant: true, etageVise: 0, etageMontre: 0 });
    dehors.m.dessineA = 900;
    expect([dehors.demander(1000), dehors.m.gensSeuls]).toEqual([true, false]);
  });
});
