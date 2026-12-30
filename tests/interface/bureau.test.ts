import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { Sauvage } from '../../src/carte/contrat';
import type { EtatJeu } from '../../src/jeu/contrat';
import { autourDe, enBureau, poserACote, reglerBureau } from '../../src/jeu/interface/bureau';
import { Clavier } from '../../src/jeu/interface/ecouteClavier';
import { creerCommandes } from '../../src/jeu/interface/commandes';
import { blocsVisibles, brancherCarte, carteDe, estAMoi, nouvellePartieCarte, sauvagesDuBloc } from '../../src/modele';
import { commencerRecolte, gens } from '../../src/simulation';
import { telephone } from './outils';

const ZONE = { x0: 0, y0: 50, x1: 1256, y1: 768 };
const ZERO = { catalogue() {}, aide() {}, royaume() {}, diagnostic() {}, heure() {}, pointeur: () => null, fermerCouche: () => false, abandonnerGeste: () => false };

describe('la fenêtre d’une chose, à côté d’elle', () => {
  it('se met à droite, ou à gauche quand la colonne est trop près', () => {
    expect(poserACote(autourDe({ x: 600, y: 400 }, { x0: 580, y0: 380, x1: 620, y1: 420 }), 236, 300, ZONE)).toEqual({ x: 632, y: 356 });
    expect(poserACote(autourDe({ x: 1200, y: 400 }, { x0: 1180, y0: 380, x1: 1220, y1: 420 }), 236, 300, ZONE).x).toBe(1200 - 20 - 12 - 236);
  });
  it('ne sort jamais de la carte visible et ne couvre pas la chose, où que l’on clique', () => {
    for (let x = 0; x <= ZONE.x1; x += 40) for (let y = 50; y <= 768; y += 40) {
      const p = poserACote(autourDe({ x, y }, { x0: x - 20, y0: y - 20, x1: x + 20, y1: y + 20 }), 236, 340, ZONE);
      expect(p.x >= 0 && p.x + 236 <= ZONE.x1 && p.y >= ZONE.y0 && p.y + 340 <= ZONE.y1, `${x},${y}`).toBe(true);
      expect(x > p.x && x < p.x + 236, `${x},${y}`).toBe(false);
    }
  });
  it('à côté d’un grand champ, elle reste près du point cliqué', () => {
    expect(poserACote(autourDe({ x: 500, y: 400 }, { x0: 100, y0: 100, x1: 900, y1: 700 }), 236, 300, ZONE).x).toBe(582);
  });
});

describe('ce qui passe en présentation d’ordinateur', () => {
  const ecran = (l: number, h: number): void => {
    vi.stubGlobal('document', { documentElement: { classList: { toggle() {} } } });
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: l > h && [...q.matchAll(/\((min-width|min-height): (\d+)px\)/g)].every(([, quoi, n]) => (quoi === 'min-width' ? l : h) >= Number(n)) }));
  };
  afterEach(() => { reglerBureau(null); vi.unstubAllGlobals(); });
  it.each([[1024, 768], [1366, 768], [1920, 1080]])('%i × %i à la souris : oui ; au doigt : non', (l, h) => {
    ecran(l, h);
    expect([reglerBureau('clavier'), enBureau()]).toEqual([true, true]);
    expect([reglerBureau('doigt'), enBureau()]).toEqual([false, false]);
  });
  // Même avec un clavier branché : un téléphone couché n'a pas la hauteur.
  it.each([[844, 390], [932, 430], [390, 844], [768, 1024]])('%i × %i : jamais', (l, h) => {
    ecran(l, h);
    expect(reglerBureau('clavier')).toBe(false);
  });
});

describe('à l’ordinateur', () => {
  let base: EtatJeu;
  let arbre: Sauvage;
  beforeAll(() => {
    brancherCarte(generateur, climatPour);
    const r = commencerRecolte(nouvellePartieCarte({ taille: 'moyenne', graine: 7 }));
    if (!r.ok) throw new Error(r.raison);
    base = r.etat;
    const { x, y } = carteDe(base)!.depart;
    arbre = blocsVisibles(base, { x0: x, y0: y, x1: x + 40, y1: y + 40 }).flatMap(({ bx, by }) => sauvagesDuBloc(base, bx, by)).find((s) => s.sorte === 'arbre' && estAMoi(base, s.x, s.y))!;
  });
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const poste = () => {
    const t = telephone(base);
    Object.assign(t.s, { souris: true, bureau: true });
    t.s.camera.flottant = true;
    t.s.camera.tailler(1366, 768, { haut: 50, bas: 0, gauche: 0, droite: 110 });
    return { ...t, c: creerCommandes(t.s, ZERO), sur: (p: { x: number; y: number }) => void Object.assign(t.s.camera.vue, { cx: p.x, cy: p.y, echelle: 26 }) };
  };

  it('en Agir, un clic simple sur un arbre ouvre sa fenêtre ; un clic à côté la ferme sans envoyer personne', () => {
    const t = poste();
    t.s.changerOutil('agir');
    t.sur(arbre);
    t.toucher(arbre.x, arbre.y);
    expect(t.s.roulette.ouverte).toBe(true);
    const { place } = t.s.roulette;
    expect(place.x).toBeGreaterThan(t.px(arbre.x, arbre.y).x);
    t.toucher(arbre.x - 8, arbre.y - 8);
    expect([t.s.roulette.ouverte, t.s.promeneur.but()]).toEqual([false, null]);
  });
  it('un clic sur le sol envoie toujours le personnage', () => {
    const t = poste();
    t.s.changerOutil('agir');
    const [g] = gens(base);
    t.sur(g!);
    t.toucher(g!.x + 3, g!.y + 3);
    expect([!!t.s.promeneur.but(), t.s.roulette.ouverte]).toEqual([true, false]);
  });
  it('Construire ouvre le dernier onglet, puis le referme sans quitter Construire', () => {
    const t = poste();
    t.c['construire']!();
    expect([t.s.outil, t.s.tiroir, t.s.actionsOutil]).toEqual(['batir', null, true]);
    t.c['construire']!();
    expect([t.s.outil, t.s.tiroir, t.s.actionsOutil]).toEqual(['batir', null, false]);
    t.c['onglet.meubler']!();
    t.c['construire']!();
    expect([t.s.outil, t.s.tiroir]).toEqual(['meubler', null]);
    t.c['construire']!();
    expect([t.s.outil, t.s.tiroir]).toEqual(['meubler', 'meubles']);
  });
  it('Royaume ouvert à côté : 1, 9, 2, 7 et M répondent ; pas dans un champ, ni sous une question, ni les autres touches', () => {
    const t = poste();
    const faits: string[] = [];
    const clavier = new Clavier(t.s, new Proxy({}, { get: (_, id) => () => void faits.push(String(id)) }) as ReturnType<typeof creerCommandes>);
    const touche = (code: string, key: string, plus = {}) => clavier.appuyer({ code, key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false }, { champ: false, commande: null, couche: true, panneau: true, ...plus });
    const cinq = [['Digit1', '1'], ['Digit9', '9'], ['Digit2', '2'], ['Digit7', '7'], ['KeyM', 'm']] as const;
    expect(cinq.map(([c, k]) => touche(c, k))).toEqual([true, true, true, true, true]);
    expect(faits).toEqual(['outil.regarder', 'outil.agir', 'construire', 'royaume', 'menu']);
    faits.length = 0;
    for (const [c, k] of cinq) expect(touche(c, k, { champ: true })).toBe(false);
    for (const [c, k] of cinq.filter(([c]) => c !== 'Digit7')) expect(touche(c, k, { panneau: false })).toBe(false);
    expect([touche('KeyB', 'b'), touche('KeyA', 'q')]).toEqual([false, false]);
    expect(faits).toEqual([]);
  });
  it('ce qui a une fenêtre ouverte reste entouré, puis ne l’est plus', () => {
    const t = poste();
    t.s.changerOutil('agir');
    t.sur(arbre);
    const entoure = () => t.s.affichage().marques.filter((k) => k.style === 'selection').length;
    expect(entoure()).toBe(0);
    t.toucher(arbre.x, arbre.y);
    expect(entoure()).toBe(1);
    t.s.roulette.fermer();
    expect(entoure()).toBe(0);
  });
  it('la carte va jusqu’au bord droit de l’écran, sous la colonne', () => {
    const t = poste();
    t.s.camera.vue.echelle = 26;
    t.s.camera.deplacer(-1e6, 0);
    expect(t.s.camera.versEcran({ x: base.terrain.largeur, y: 0 }).x).toBeCloseTo(1366, 0);
  });
});
