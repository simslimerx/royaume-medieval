import { creerCommandes } from '../../src/jeu/interface/commandes';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listerCatalogue, entreesDe } from '../../src/catalogue/index';
import { MEUBLES } from '../../src/donnees/meubles';
import { QUART, tournerDe } from '../../src/jeu/interface/edition';
import { contexte } from '../../src/jeu/interface/actions';
import { Partie, lireInstantane, surveillerStockage } from '../../src/jeu/interface/magasin';
import { prixDe } from '../../src/jeu/interface/prix';
import { rayonsMeubles } from '../../src/jeu/interface/tiroirs/contenus';
import { Session } from '../../src/jeu/interface/session';
import type { EtatJeu } from '../../src/jeu/contrat';
import { poseMonde } from '../../src/modele';
import { telephone } from './outils';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const CENTRE = { x: 195, y: 400 };
const avecPiece = () => {
  const t = telephone();
  t.s.changerOutil('batir');
  t.piece(6, 7, 11, 11);
  return t;
};
const angle = (s: Session): number => s.partie.etat.maisons[0]!.angle;
const appuyer = (s: Session, id: string): void => { contexte(s).actions.find((a) => a.id === id)!.faire(); };

describe('deux doigts sur une chose choisie', () => {
  it('tourner en s’écartant un peu : la chose tourne, la carte ne bouge pas', () => {
    const t = avecPiece();
    const vue = { ...t.s.camera.vue };
    t.deux(CENTRE, 0.8, 1.25);
    expect(angle(t.s)).toBeCloseTo(Math.PI / 4, 5);
    expect(t.s.camera.vue).toEqual(vue);
  });
  it('s’écarter en tournant un peu : la carte zoome, la chose ne tourne pas', () => {
    const t = avecPiece();
    const e = t.s.camera.vue.echelle;
    t.deux(CENTRE, 0.25, 2);
    expect(angle(t.s)).toBe(0);
    expect(t.s.camera.vue.echelle / e).toBeGreaterThan(1.8);
    expect(t.pas()).toBe(4);
  });
  it('l’intention reconnue ne change plus jusqu’au lever des doigts', () => {
    const t = avecPiece();
    const { gestes } = t;
    const doigts = (a: number, r: number): void => {
      gestes.bouger(1, CENTRE.x + Math.cos(a) * r, CENTRE.y + Math.sin(a) * r);
      gestes.bouger(2, CENTRE.x - Math.cos(a) * r, CENTRE.y - Math.sin(a) * r);
    };
    gestes.poser(1, CENTRE.x + 60, CENTRE.y);
    gestes.poser(2, CENTRE.x - 60, CENTRE.y);
    for (let k = 1; k <= 10; k++) doigts(0, 60 + k * 4);
    const e = t.s.camera.vue.echelle;
    for (let k = 1; k <= 20; k++) doigts(k * 0.08, 100);
    expect(angle(t.s)).toBe(0);
    expect(t.s.guides.apercu).toBeUndefined();
    gestes.lever(1);
    gestes.lever(2);
    // Et dans l'autre sens : une fois qu'on tourne, écarter ne zoome plus.
    gestes.poser(1, CENTRE.x + 60, CENTRE.y);
    gestes.poser(2, CENTRE.x - 60, CENTRE.y);
    for (let k = 1; k <= 10; k++) doigts(k * 0.05, 60);
    expect(t.s.affichage().marques.some((m) => /°$/.test(m.texte ?? ''))).toBe(true);
    for (let k = 1; k <= 10; k++) doigts(0.5, 60 + k * 10);
    gestes.lever(1);
    gestes.lever(2);
    expect(t.s.camera.vue.echelle).toBeCloseTo(e, 6);
    expect(angle(t.s)).toBeCloseTo(Math.PI / 6, 5);
  });
});

describe('l’objet reste en main', () => {
  it('cinq arbres d’affilée : cinq pas, modèles et graines différents d’un voisin à l’autre', () => {
    const t = telephone();
    t.s.changerOutil('jardin');
    t.s.prendre({ genre: 'exterieur', type: 'chene', modele: 0 });
    for (let i = 0; i < 5; i++) t.toucher(4 + i * 2, 9);
    const arbres = t.s.partie.etat.exterieurs;
    expect(arbres).toHaveLength(5);
    arbres.slice(1).forEach((a, i) => expect([a.modele, a.graine]).not.toEqual([arbres[i]!.modele, arbres[i]!.graine]));
    arbres.slice(1).forEach((a, i) => expect(a.modele).not.toBe(arbres[i]!.modele));
    expect(new Set(arbres.map((a) => a.graine)).size).toBe(5);
    expect(t.pas()).toBe(5);
    t.s.terminer();
    expect(t.s.main).toBeNull();
    t.toucher(8, 14);
    expect(t.s.partie.etat.exterieurs).toHaveLength(5);
  });

  it('le tiroir se referme quand on y prend un objet, et revient avec « Terminer », sur la même ligne', () => {
    const t = telephone();
    t.s.ouvrirConstruire('arbres');
    t.s.placer({ genre: 'exterieur', type: 'chene', modele: 0 });
    expect(t.s.tiroir).toBeNull();
    t.batir(6, 9);
    // Ensuite, un toucher par arbre.
    t.toucher(12, 9);
    t.toucher(9, 14);
    expect([t.s.main?.genre, t.s.partie.etat.exterieurs.length, new Set(t.s.partie.etat.exterieurs.map((e) => e.modele)).size]).toEqual(['exterieur', 3, 3]);
    appuyer(t.s, 'terminer');
    expect([t.s.main, t.s.tiroir, t.s.construire.section, t.s.construire.liste?.case?.id, t.s.partie.etat.exterieurs.length]).toEqual([null, 'construire', 'arbres', 'd-chene', 3]);
    expect(t.s.construire.recents).toEqual(['d-chene']);
  });

  it('un modèle choisi par le joueur est gardé', () => {
    const t = telephone();
    t.s.prendre({ genre: 'exterieur', type: 'chene', modele: 2, fixe: true });
    t.toucher(6, 9);
    t.toucher(10, 9);
    expect(t.s.partie.etat.exterieurs.map((e) => e.modele)).toEqual([2, 2]);
  });

  it('toucher ce qu’on vient de poser le choisit et lâche l’objet ; le tirer l’ajuste sans lâcher', () => {
    const t = avecPiece();
    t.s.changerOutil('meubler');
    t.s.prendre({ genre: 'meuble', type: 'chaise', modele: 0 });
    t.toucher(8, 9);
    t.glisser([[8, 9], [9, 9]]);
    expect(t.s.partie.etat.meubles).toHaveLength(1);
    expect(poseMonde(t.s.partie.etat, t.s.partie.etat.meubles[0]!).x).toBeCloseTo(9, 2);
    expect(t.s.main).not.toBeNull();
    t.toucher(9, 9);
    expect(t.s.main).toBeNull();
    expect(t.s.selection.cible).toEqual({ genre: 'meuble', meubleId: t.s.partie.etat.meubles[0]!.id });
    expect(t.s.partie.etat.meubles).toHaveLength(1);
  });

  it('« Tourner » tourne le dernier posé et les suivants', () => {
    const t = avecPiece();
    t.s.changerOutil('meubler');
    t.s.prendre({ genre: 'meuble', type: 'chaise', modele: 0 });
    t.toucher(8, 9);
    tournerDe(t.s, QUART);
    t.toucher(9.5, 9);
    for (const m of t.s.partie.etat.meubles) expect(m.angle).toBeCloseTo(Math.PI / 2, 5);
  });

  it('deux clôtures d’affilée ; changer d’outil lâche ; une pancarte ne reste pas en main', () => {
    const t = telephone();
    t.s.changerOutil('jardin');
    t.s.prendre({ genre: 'trace', type: 'haie', modele: 0 });
    t.glisser([[4, 13], [9, 13]]);
    t.s.terminer();
    t.glisser([[4, 15], [9, 15]]);
    expect(t.s.partie.etat.traces).toHaveLength(2);
    t.s.changerOutil('meubler');
    expect(t.s.main).toBeNull();
    t.s.changerOutil('jardin');
    t.s.prendre({ genre: 'exterieur', type: 'pancarte_piquet', modele: 0 });
    t.toucher(9, 9);
    expect(t.s.main).toBeNull();
    expect(t.s.ecriture).not.toBeNull();
  });
});

describe('le temps pendant la construction', () => {
  const heure = (s: Session): number => s.partie.etat.horloge.heure;
  it('s’arrête en Bâtir et reprend à sa vitesse d’avant', () => {
    const { s } = telephone();
    s.partie.reglerVitesse(2);
    s.changerOutil('batir');
    const h = heure(s);
    s.avancer(5);
    expect(heure(s)).toBe(h);
    expect(s.partie.enChantier).toBe(true);
    s.partie.reglerHeure(20);
    expect(heure(s)).toBe(20);
    s.changerOutil('regarder');
    expect(s.partie.etat.horloge.vitesse).toBe(2);
    expect(s.partie.enChantier).toBe(false);
  });
  it('le joueur peut le relancer ; son choix reste en sortant', () => {
    const { s } = telephone();
    s.changerOutil('batir');
    s.partie.reglerVitesse(3);
    s.passerEnMaison();
    expect(s.partie.etat.horloge.vitesse).toBe(3);
    expect(s.partie.enChantier).toBe(false);
    expect(lireInstantane(s.partie.instantane())?.etat.horloge.vitesse).toBe(3);
    s.changerOutil('jardin');
    expect(s.partie.etat.horloge.vitesse).toBe(3);
    // Et une pause remise à la main reste une pause.
    s.changerOutil('batir');
    s.partie.basculerPause();
    s.partie.basculerPause();
    s.changerOutil('regarder');
    expect(s.partie.etat.horloge.vitesse).toBe(0);
  });
  it('une pause voulue avant la construction reste une pause', () => {
    const { s } = telephone();
    s.partie.reglerVitesse(0);
    s.changerOutil('batir');
    expect(s.partie.enChantier).toBe(false);
    s.changerOutil('regarder');
    expect(s.partie.etat.horloge.vitesse).toBe(0);
  });
  it('après une pause, le temps reprend à la vitesse d’avant, quoi qui l’ait arrêté : bouton, touche, construction', () => {
    const { s } = telephone();
    const c = creerCommandes(s, { catalogue() {}, aide() {}, royaume() {}, diagnostic() {}, heure() {}, pointeur: () => null, fermerCouche: () => false, abandonnerGeste: () => false, repondre: () => false, alerte() {} });
    const v = (): number => s.partie.etat.horloge.vitesse;
    const retenues: number[] = [];
    s.partie.pauseRetenue = (x) => retenues.push(x);
    for (const [x, suivante] of [[1, 2], [2, 3], [3, 5], [5, 10], [10, 1]] as const) {
      s.partie.reglerVitesse(x);
      c['arreterTemps']!();
      expect(v()).toBe(0);
      // Tenir encore : toujours en pause.
      c['arreterTemps']!();
      expect([v(), s.partie.vitesseAvantPause]).toEqual([0, x]);
      c['basculerVitesse']!();
      expect(v()).toBe(x);
      // Le toucher, lui, passe à la suivante, sans jamais s'arrêter en pause.
      c['basculerVitesse']!();
      expect(v()).toBe(suivante);
    }
    expect(retenues).toEqual([1, 2, 3, 5, 10]);
    s.partie.reglerVitesse(5);
    s.changerOutil('batir');
    expect(s.partie.enChantier).toBe(true);
    c['arreterTemps']!();
    expect([v(), s.partie.enChantier]).toEqual([0, true]);
    c['basculerVitesse']!();
    expect(v()).toBe(5);
    s.partie.retenirVitesse(7);
    expect(s.partie.vitesseAvantPause).toBe(5);
  });
  it('la pause de la construction n’est pas enregistrée : au retour, le temps passe', () => {
    const { s } = telephone();
    s.changerOutil('batir');
    expect(lireInstantane(s.partie.instantane())?.etat.horloge.vitesse).toBe(1);
  });
});

describe('sauvegarde', () => {
  const rangement = (support: 'indexedDB' | 'memoire' = 'indexedDB') => {
    const ecrits: EtatJeu[] = [];
    let present: 'indexedDB' | 'memoire' = support;
    return {
      ecrits, tomber: () => { present = 'memoire'; },
      partie: { sauver: async (e: EtatJeu) => { ecrits.push(e); return true; }, finir: async () => true, support: () => present },
      plans: { sauver: async () => true, finir: async () => true },
    };
  };

  it('le texte en cours d’écriture est validé et enregistré quand la page se cache', () => {
    const r = rangement();
    const s = new Session(new Partie(undefined, r));
    s.camera.tailler(390, 844, { haut: 56, bas: 130, gauche: 0, droite: 0 });
    s.prendre({ genre: 'exterieur', type: 'pancarte_piquet', modele: 0 });
    s.toucher({ x: 195, y: 400 }, { double: false });
    s.apercuTexte('Pain frais');
    expect(r.ecrits.at(-1)?.exterieurs[0]?.texte).toBeUndefined();
    s.quitterPage();
    expect(s.ecriture).toBeNull();
    expect(r.ecrits.at(-1)?.exterieurs[0]?.texte).toBe('Pain frais');
  });

  it('prévient une seule fois quand le stockage lâche', () => {
    const r = rangement();
    const partie = new Partie(undefined, r);
    const dits: string[] = [];
    surveillerStockage(partie, r.partie, (x) => dits.push(x));
    partie.reglerHeure(5);
    vi.advanceTimersByTime(3000);
    expect(dits).toEqual([]);
    r.tomber();
    partie.reglerHeure(6);
    partie.reglerHeure(7);
    vi.advanceTimersByTime(3000);
    partie.reglerHeure(8);
    vi.advanceTimersByTime(3000);
    expect(dits).toHaveLength(1);
    expect(dits[0]).toMatch(/perdue/);
  });
});

it('le petit menu montre tout, sans « Plus », et ce qui efface vient en dernier', () => {
  const t = avecPiece();
  for (const [x, y] of [[8.5, 9], [6, 7], [8.5, 7]] as const) {
    t.toucher(x, y);
    const { actions } = contexte(t.s);
    expect(actions.length).toBeGreaterThan(1);
    expect(actions.map((a) => a.libelle)).not.toContain('Plus');
    const rouges = actions.map((a) => !!a.danger);
    expect(rouges).toEqual([...rouges].sort((a, b) => Number(a) - Number(b)));
    t.s.ouvrirConstruire();
  }
});

it('un prix manquant ne casse rien : la fiche se montre sans encadré', () => {
  const fiches = listerCatalogue().sections.flatMap(entreesDe);
  for (const e of fiches) expect(() => prixDe(e)).not.toThrow();
  expect(prixDe(fiches.find((e) => e.id === 'chene')!).length).toBeGreaterThan(0);
  expect(prixDe({ ...fiches[0]!, id: 'inconnu', cle: 'mur-inconnu' })).toEqual([]);
});

it('chaque famille de meubles des données a son onglet', () => {
  const familles = new Set(Object.values(MEUBLES).map((f) => f.categorie));
  const rayons = rayonsMeubles();
  expect(new Set(rayons.map(([c]) => c))).toEqual(familles);
  expect(rayons.map(([, t]) => t)).toEqual(expect.arrayContaining(['Lits', 'Trésor', 'Réserves']));
});
