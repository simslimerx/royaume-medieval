import { describe, expect, it, vi } from 'vitest';
import { AZERTY, type Appui, QWERTY, RACCOURCIS, type Raccourci, type Touche, apprise, nomTouche, probable, raccourcisDe, toucheDe } from '../../src/jeu/interface/clavier';
import { creerCommandes } from '../../src/jeu/interface/commandes';
import { Clavier } from '../../src/jeu/interface/ecouteClavier';
import { readFileSync, readdirSync } from 'node:fs';
import { reglerBureau } from '../../src/jeu/interface/bureau';
import { DetecteurMode, auClicDroit, modeProbable, selonMode } from '../../src/jeu/interface/mode';
import { prises, vuePrise } from '../../src/jeu/interface/outils/poignees';
import { Rouleau } from '../../src/jeu/interface/souris';
import { poseMonde } from '../../src/modele';
import { telephone } from './outils';

const LIBRE = { champ: false, commande: null, couche: false } as const;

/** Un joueur au clavier AZERTY : on donne la position et ce que la touche écrit. */
const ordinateur = () => {
  const t = telephone();
  const journal: string[] = [];
  let couche = false;
  const commandes = creerCommandes(t.s, {
    catalogue: () => journal.push('catalogue'), aide: () => journal.push('aide'), royaume: () => {}, diagnostic: () => journal.push('diagnostic'), heure: () => journal.push('heure'),
    pointeur: () => t.px(9, 9), fermerCouche: () => couche && ((couche = false), true), abandonnerGeste: () => t.gestes.abandonner(), repondre: () => false, alerte: () => journal.push('alerte'),
  });
  const clavier = new Clavier(t.s, commandes);
  const touche = (key: string, plus: Partial<Appui & { repeat: boolean }> = {}, situation: Parameters<Clavier['appuyer']>[1] = LIBRE): boolean =>
    clavier.appuyer({ key, code: plus.code ?? (/^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : key), ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...plus }, situation);
  return { ...t, journal, commandes, clavier, touche, couvrir: () => { couche = true; } };
};
const avecPiece = () => {
  const o = ordinateur();
  o.s.changerOutil('batir');
  o.piece(6, 7, 11, 11);
  return o;
};
const avecChaise = () => {
  const o = avecPiece();
  o.s.changerOutil('meubler');
  o.s.prendre({ genre: 'meuble', type: 'chaise', modele: 0 });
  o.toucher(8, 9);
  o.bati();
  return o;
};

describe('mode de jeu', () => {
  it('part de l’appareil', () => {
    expect(modeProbable((r) => r.includes('hover'))).toBe('clavier');
    expect(modeProbable((r) => r === '(pointer: coarse)')).toBe('doigt');
    expect(modeProbable(() => false)).toBe('doigt');
  });
  it('suit ce que le joueur utilise, sans croire la souris imitée après un toucher', () => {
    let t = 0;
    const vus: string[] = [];
    const d = new DetecteurMode('doigt', (m) => vus.push(m), () => t);
    d.pose('touch');
    d.bouge('mouse', 10, 10);
    d.bouge('mouse', 40, 10);
    d.pose('mouse');
    expect(d.mode).toBe('doigt');
    t = 2000;
    d.bouge('mouse', 10, 10);
    d.bouge('mouse', 10, 10); // un événement sans mouvement ne prouve rien
    expect(d.mode).toBe('doigt');
    d.bouge('mouse', 30, 10);
    expect(d.mode).toBe('clavier');
    d.pose('touch');
    expect(d.mode).toBe('doigt');
    d.touche('', false); // clavier à l'écran
    d.touche('KeyA', true); // dans un champ
    expect(d.mode).toBe('doigt');
    d.touche('KeyA', false);
    expect(vus).toEqual(['clavier', 'doigt', 'clavier']);
  });
  it('les phrases parlent de souris ou de doigt', () => {
    const p = 'Chêne en main : touche le terrain pour planter.';
    expect(selonMode(p, 'doigt')).toBe('Chêne en main\u00a0: touche le terrain pour planter.');
    expect(selonMode(p, 'clavier')).toBe('Chêne en main\u00a0: clique pour planter.');
    expect(selonMode('Touche un mur pour y poser une porte.', 'clavier')).toBe('Clique sur un mur pour y poser une porte.');
    expect(selonMode('Garde le doigt posé et glisse pour tracer.', 'clavier')).not.toMatch(/doigt/);
  });
  it('dans la présentation d’ordinateur, un clic simple suffit, sauf sur l’herbe, une porte, une maison ou une galerie', () => {
    vi.stubGlobal('document', { documentElement: { classList: { toggle() {} } } });
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    reglerBureau('clavier');
    const dire = (t: string): string => selonMode(t, 'clavier');
    expect(dire('Tiens le doigt sur un arbre pour choisir quoi faire.')).toBe('Clique sur un arbre pour choisir quoi faire.');
    expect(dire('Tiens de nouveau le doigt sur l’arbre.')).toBe('Clique de nouveau sur l’arbre.');
    expect(dire('En Agir, tiens le doigt dessus, puis « Les cases ».')).toMatch(/^En Agir, clique dessus, puis/);
    expect(dire('pêche à la ligne en tenant le doigt sur la berge')).toBe('pêche à la ligne en cliquant sur la berge');
    expect(dire('pose un collet en tenant le doigt sur des herbes hautes')).toBe('pose un collet d’un clic droit sur des herbes hautes');
    expect(dire('Pour l’envoyer ici, tiens le doigt sur le sol.')).toBe('Pour l’envoyer ici, fais un clic droit sur le sol.');
    expect(dire('En Agir, tiens le doigt sur l’herbe dedans.')).toBe('En Agir, fais un clic droit sur l’herbe dedans.');
    expect(selonMode('Tiens le doigt sur un arbre.', 'doigt')).toBe('Tiens le doigt sur un arbre.');
    reglerBureau(null);
    vi.unstubAllGlobals();
    expect(dire('Tiens le doigt sur un arbre.')).toBe('Fais un clic droit sur un arbre.');
  });
  it('« tiens le doigt » devient un clic droit, partout où ce conseil est écrit', () => {
    expect(selonMode('Il fait ce que tu lui as demandé. Pour l’envoyer ici, tiens le doigt sur le sol.', 'clavier')).toBe('Il fait ce que tu lui as demandé. Pour l’envoyer ici, fais un clic droit sur le sol.');
    expect(selonMode('Touche le sol pour l’y envoyer. Tiens le doigt sur un arbre pour choisir quoi faire.', 'clavier')).toBe('Clique sur le sol pour l’y envoyer. Fais un clic droit sur un arbre pour choisir quoi faire.');
    expect(selonMode('Tiens de nouveau le doigt sur l’arbre.', 'clavier')).toBe('Fais de nouveau un clic droit sur l’arbre.');
    const lire = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? lire(`${d}/${f.name}`) : /\.ts$/.test(f.name) ? [`${d}/${f.name}`] : []));
    // L'aide a deux pages, une par façon de jouer : la sienne garde ses mots.
    const phrases = ['src/jeu/interface', 'src/simulation'].flatMap(lire).filter((f) => !/\/(aide|mode)\.ts$/.test(f))
      .flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/(['`])((?:(?!\1)[^\n\\]|\\.)*?(?:[Tt]iens|tenant|garde)(?: ensuite| de nouveau)? le doigt(?:(?!\1)[^\n])*)\1/g)].map((x) => x[2]!));
    expect(phrases.length).toBeGreaterThan(12);
    for (const p of phrases) {
      expect(auClicDroit(p), p).not.toMatch(/doigt/);
      expect(selonMode(p, 'doigt')).toMatch(/doigt/);
    }
  });
});

describe('table des raccourcis', () => {
  it('chaque raccourci mène à une commande qui existe', () => {
    const { commandes } = ordinateur();
    for (const r of RACCOURCIS.filter((x) => !x.ou)) expect(commandes[r.commande], r.commande).toBeTypeOf('function');
  });
  it('aucune touche ne sert deux fois au même endroit', () => {
    const signe = (x: Touche): string => JSON.stringify([x.code, x.cle, !!x.ctrl, !!x.maj, !!x.alt]);
    // Deux lignes peuvent partager une touche si chacune a sa condition, ou si l'une est propre à un outil : la première qui convient sert.
    const memes = (r: Raccourci, q: Raccourci): boolean => r.ou === q.ou && r.outil === q.outil && r.quand === q.quand;
    for (const r of RACCOURCIS) for (const q of RACCOURCIS) if (r !== q && memes(r, q)) for (const x of r.touches) expect(q.touches.map(signe), `${r.commande} et ${q.commande}`).not.toContain(signe(x));
    // Et rien de général n'est caché par un outil, sauf Entrée sur un terrain et Tab.
    const caches = RACCOURCIS.filter((r) => !r.ou && !r.outil && !r.quand).flatMap((r) => r.touches.filter((x) => RACCOURCIS.some((q) => !q.ou && q.outil && !q.quand && q.touches.some((y) => signe(y) === signe(x)))).map(() => r.commande));
    expect(caches).toEqual(['valider']);
  });
  it('les lettres lues par ce qu’elles écrivent ne tombent jamais sur ZQSD ni WASD', () => {
    for (const r of RACCOURCIS) for (const x of r.touches) if (x.cle && !x.ctrl) expect('zqsdwa').not.toContain(x.cle);
  });
  it('ne prend rien au navigateur, ne demande ni Alt, ni AltGr, ni le pavé numérique', () => {
    // Fermer, ouvrir, recharger, chercher, l'adresse, les favoris, l'historique, imprimer, enregistrer, la page précédente, le zoom de la page.
    const reserves = [...'wtnrflhdjpsogeukab0123456789'].map((k) => `ctrl+${k}`);
    for (const r of RACCOURCIS) {
      for (const x of r.touches) {
        expect(!!x.alt, r.commande).toBe(false);
        if (x.ctrl) expect(reserves, r.commande).not.toContain(`ctrl+${x.cle ?? x.code}`);
        expect(['f3', 'f5', 'f6', 'f7', 'f11', 'f12'], r.commande).not.toContain(x.cle);
      }
      expect(r.touches.some((x) => !x.code?.startsWith('Numpad')), r.commande).toBe(true);
    }
    const o = ordinateur();
    for (const [key, plus] of [['r', { ctrlKey: true }], ['t', { ctrlKey: true }], ['w', { ctrlKey: true }], ['l', { ctrlKey: true }], ['f', { ctrlKey: true }], ['d', { ctrlKey: true }], ['c', { ctrlKey: true }], ['F5', {}], ['+', { ctrlKey: true, code: 'Equal' }], ['-', { ctrlKey: true, code: 'Minus' }], ['Tab', { ctrlKey: true }], ['1', { ctrlKey: true, code: 'Digit1' }], ['ArrowLeft', { altKey: true }], ['Home', { altKey: true }]] as const) expect(o.touche(key, plus), key).toBe(false);
  });
  it('ce qui bâtit, copie, enlève ou répond ne se répète pas quand la touche reste enfoncée', () => {
    for (const id of ['valider', 'valider-zone', 'supprimer', 'dupliquer', 'choix.faire', 'echapper', 'porte', 'fenetre', 'couper', 'entiere']) expect(RACCOURCIS.find((r) => r.commande === id)!.repete, id).toBeUndefined();
    const o = avecChaise();
    o.s.selection.choisir({ genre: 'meuble', meubleId: o.s.partie.etat.meubles[0]!.id });
    expect(o.touche('Delete', { repeat: true })).toBe(true);
    expect(o.s.partie.etat.meubles).toHaveLength(1);
  });
  it('à côté de Royaume : le temps, les modes et la carte répondent ; ce qui bâtit ou enlève, jamais', () => {
    const l = RACCOURCIS.filter((r) => r.partout).map((r) => r.commande);
    for (const id of ['pause', 'vitesse.1', 'vitesse.10', 'outil.agir', 'construire', 'zoom.plus', 'moi', 'alerte', 'echapper']) expect(l).toContain(id);
    for (const id of ['valider', 'supprimer', 'dupliquer', 'annuler', 'refaire', 'outil.mur', 'porte', 'tourner', 'onglet.batir']) expect(l).not.toContain(id);
    const o = ordinateur();
    const panneau = { ...LIBRE, couche: true, panneau: true };
    expect(o.touche('3', { code: 'Digit3' }, panneau)).toBe(true);
    expect(o.s.partie.etat.horloge.vitesse).toBe(3);
    expect(o.touche('b', {}, panneau)).toBe(false);
    // Les flèches tournent les pages de Royaume ; ZQSD bouge la carte à côté.
    expect(o.touche('ArrowLeft', {}, panneau)).toBe(false);
    expect(o.touche('q', { code: 'KeyA' }, panneau)).toBe(true);
    o.clavier.toutRelacher();
  });
  it('les flèches de Royaume et des petits menus sont dans la même table, et n’en sortent pas', () => {
    const appui = (code: string): Appui => ({ code, key: code, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false });
    const de = (code: string, ou?: Raccourci['ou']) => raccourcisDe(appui(code), 'agir', true, ou).map((r) => r.commande);
    expect([de('ArrowLeft'), de('ArrowLeft', 'royaume'), de('ArrowLeft', 'petitMenu')]).toEqual([['carte.gauche'], ['royaume.precedente'], ['choix.precedent']]);
    expect([de('Enter', 'petitMenu'), de('Escape', 'petitMenu'), de('Space', 'petitMenu')]).toEqual([['choix.faire'], ['choix.fermer'], []]);
  });
  it('devine le clavier d’après la langue, puis d’après ce que l’on écrit', () => {
    expect([probable('fr-FR'), probable('fr'), probable('fr-CA'), probable('en-US')]).toEqual([AZERTY, AZERTY, QWERTY, QWERTY]);
    const appui = (key: string, code: string, plus = {}): Appui => ({ code, key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...plus });
    expect(apprise(appui('z', 'KeyW'), QWERTY)).toBe(AZERTY);
    expect(apprise(appui('a', 'KeyA'), AZERTY)).toBe(QWERTY);
    expect(apprise(appui('z', 'KeyW'), AZERTY)).toBeNull();
    expect(apprise(appui('z', 'KeyZ', { ctrlKey: true }), AZERTY)).toBeNull();
  });
  it('écrit la lettre gravée si on la connaît, sinon la française', () => {
    expect(toucheDe('carte.haut')).toBe('Z');
    expect(toucheDe('carte.haut', new Map([['KeyW', 'w']]))).toBe('W');
    expect(nomTouche({ cle: 'z', ctrl: true, maj: true })).toBe('Ctrl+Maj+Z');
    expect(toucheDe('annuler', null, true)).toBe('Cmd+Z');
  });
});

describe('raccourcis', () => {
  it('modes par lettre, sections de Construire par position : la rangée des chiffres d’un clavier AZERTY', () => {
    const o = ordinateur();
    for (const [key, code, outil] of [['c', 'KeyC', 'batir'], ['-', 'Digit6', 'batir'], ['è', 'Digit7', 'meubler'], ['_', 'Digit8', 'jardin'], ['v', 'KeyV', 'regarder'], ['c', 'KeyC', 'jardin']] as const) {
      expect(o.touche(key, { code })).toBe(true);
      expect(o.s.outil).toBe(outil);
    }
    o.touche('C', { shiftKey: true });
    for (const [key, code, v] of [['&', 'Digit1', 1], ['é', 'Digit2', 2], ['"', 'Digit3', 3], ["'", 'Digit4', 5], ['(', 'Digit5', 10]] as const) {
      o.touche(key, { code });
      expect(o.s.partie.etat.horloge.vitesse).toBe(v);
    }
    o.touche('?', { shiftKey: true, code: 'KeyM' });
    o.touche('F1');
    o.touche('h');
    expect(o.journal).toEqual(['catalogue', 'aide', 'aide', 'heure']);
    o.touche('m');
    expect(o.s.tiroir).toBe('menu');
  });

  it('la carte avance tant que la touche est tenue, puis s’arrête', () => {
    const o = ordinateur();
    const { cx, cy } = o.s.camera.vue;
    o.touche('z', { code: 'KeyW' });
    o.touche('d', { code: 'KeyD' });
    for (let i = 0; i < 20; i++) o.s.avancer(1 / 60);
    expect(o.s.camera.vue.cy).toBeLessThan(cy);
    expect(o.s.camera.vue.cx).toBeGreaterThan(cx);
    o.clavier.relacher('KeyW');
    o.clavier.relacher('KeyD');
    for (let i = 0; i < 60; i++) o.s.avancer(1 / 60);
    const arret = { ...o.s.camera.vue };
    for (let i = 0; i < 10; i++) o.s.avancer(1 / 60);
    expect(o.s.camera.vue).toEqual(arret);
  });

  it('zoome, recadre, coupe l’aimant', () => {
    const o = avecPiece();
    const e = o.s.camera.vue.echelle;
    o.touche('+', { shiftKey: true, code: 'Equal' });
    for (let i = 0; i < 40; i++) o.s.avancer(1 / 60);
    expect(o.s.camera.vue.echelle).toBeGreaterThan(e * 1.2);
    // Sur un clavier français, le « - » du haut est la touche 6 : on s'éloigne avec la touche d'à côté du « + ».
    const pres = o.s.camera.vue.echelle;
    o.touche(')', { code: 'Minus' });
    for (let i = 0; i < 40; i++) o.s.avancer(1 / 60);
    expect(o.s.camera.vue.echelle).toBeLessThan(pres);
    o.touche('J', { shiftKey: true });
    for (let i = 0; i < 40; i++) o.s.avancer(1 / 60);
    expect(o.s.camera.vue.echelle).toBeCloseTo(o.s.camera.echelleMin, 4);
    o.touche('f');
    for (let i = 0; i < 40; i++) o.s.avancer(1 / 60);
    expect(o.s.camera.vue.echelle).toBeGreaterThan(30);
    o.touche('k');
    expect(o.s.aimant).toBe(false);
  });

  it('tourne, change de modèle, duplique, décale, supprime, annule et refait', () => {
    const o = avecChaise();
    const chaise = () => o.s.partie.etat.meubles[0]!;
    o.touche('t');
    expect(chaise().angle).toBeCloseTo(Math.PI / 12, 6);
    o.touche('T', { shiftKey: true });
    expect(chaise().angle).toBeCloseTo(0, 6);
    o.touche('u');
    expect(chaise().angle).toBeCloseTo(Math.PI / 2, 6);
    const m = chaise().modele;
    expect(o.touche('Tab')).toBe(true);
    expect(chaise().modele).not.toBe(m);
    o.touche('Tab', { shiftKey: true });
    expect(chaise().modele).toBe(m);
    const x = poseMonde(o.s.partie.etat, chaise()).x;
    o.touche('ArrowRight', { shiftKey: true });
    expect(poseMonde(o.s.partie.etat, chaise()).x).toBeCloseTo(x + 0.5, 5);
    o.touche('ArrowRight', { ctrlKey: true, shiftKey: true });
    expect(poseMonde(o.s.partie.etat, chaise()).x).toBeCloseTo(x + 0.55, 5);
    o.touche('c', { ctrlKey: true });
    expect([o.s.main?.genre, o.s.partie.etat.meubles.length]).toEqual(['copie', 1]);
    // Suppr renonce à la copie que l'on tient ; gardée, puis choisie, elle s'enlève.
    o.touche('Delete');
    expect(o.s.partie.etat.meubles).toHaveLength(1);
    expect(o.s.main).toBeNull();
    o.touche('c', { ctrlKey: true });
    o.touche('Enter');
    expect([o.s.main, o.s.partie.etat.meubles.length]).toEqual([null, 2]);
    const copie = o.s.selection.cible!;
    o.s.selection.choisir(copie);
    o.touche('Delete');
    expect(o.s.partie.etat.meubles).toHaveLength(1);
    o.touche('z', { ctrlKey: true, code: 'KeyW' });
    expect(o.s.partie.etat.meubles).toHaveLength(2);
    o.touche('y', { ctrlKey: true });
    expect(o.s.partie.etat.meubles).toHaveLength(1);
    o.touche('z', { metaKey: true, code: 'KeyW' });
    o.touche('Z', { ctrlKey: true, shiftKey: true, code: 'KeyW' });
    expect(o.s.partie.etat.meubles).toHaveLength(1);
  });

  it('en Bâtir : porte, fenêtre, couper un mur, tracer ; ailleurs ces lettres ne font rien', () => {
    const o = avecPiece();
    o.touche('p');
    expect(o.s.main).toMatchObject({ genre: 'ouverture', type: 'porte' });
    o.touche('n');
    expect(o.s.main).toMatchObject({ genre: 'ouverture', type: 'fenetre' });
    o.touche('Escape');
    o.toucher(11, 9);
    expect(o.s.selection.partie?.genre).toBe('pan');
    o.touche('y');
    expect([o.s.selection.partie?.genre, o.s.partie.etat.maisons[0]!.murs!.length]).toEqual(['coin', 5]);
    o.touche('b');
    expect([o.s.main, o.s.tiroir]).toEqual([{ genre: 'mur' }, null]);
    o.s.changerOutil('regarder');
    expect(o.touche('p')).toBe(false);
  });

  it('I montre et cache le toit de la maison choisie', () => {
    const o = avecPiece();
    const id = o.s.partie.etat.maisons[0]!.id;
    expect(o.s.toitsOuverts()).toEqual([id]);
    o.touche('i');
    expect(o.s.toitsOuverts()).toEqual([]);
    o.touche('i');
    expect(o.s.toitsOuverts()).toEqual([id]);
  });

  it('Entrée pose l’objet en main sous la souris', () => {
    const o = ordinateur();
    o.s.prendre({ genre: 'exterieur', type: 'chene', modele: 0 });
    o.touche('Enter');
    expect(o.s.partie.etat.exterieurs[0]).toMatchObject({ x: expect.closeTo(9, 4), y: expect.closeTo(9, 4) });
  });

  it('Espace : pause et reprise, sauf si elle a servi à bouger la carte', () => {
    const o = ordinateur();
    const v = () => o.s.partie.etat.horloge.vitesse;
    o.touche('.', { code: 'Period' });
    expect(v()).toBe(2);
    const espace = (): void => { o.touche(' ', { code: 'Space' }); o.clavier.relacher('Space'); };
    espace();
    expect(v()).toBe(0);
    espace();
    expect(v()).toBe(2);
    o.touche(' ', { code: 'Space' });
    expect(o.s.espaceTenue).toBe(true);
    o.s.espaceServie = true;
    o.clavier.relacher('Space');
    expect(v()).toBe(2);
    o.touche(',', { code: 'Comma' });
    expect(v()).toBe(1);
  });

  it('Échap recule d’un niveau par appui', () => {
    const o = avecPiece();
    o.s.changerOutil('jardin');
    o.s.prendre({ genre: 'exterieur', type: 'chene', modele: 0 });
    o.toucher(4, 14);
    const [a, b] = [o.px(9, 14), o.px(13, 14)];
    o.gestes.poser(90, a.x, a.y);
    o.gestes.bouger(90, b.x, b.y);
    expect(o.s.geste).not.toBeNull();
    o.couvrir();
    o.touche('Escape', {}, { ...LIBRE, couche: true }); // une vue par-dessus d'abord
    expect(o.s.geste).not.toBeNull();
    o.touche('Escape'); // le geste
    expect(o.s.geste).toBeNull();
    expect(o.s.partie.etat.exterieurs).toHaveLength(1);
    expect(o.s.main).not.toBeNull();
    o.gestes.lever(90);
    expect(o.s.partie.etat.exterieurs).toHaveLength(1);
    o.touche('Escape'); // l'objet en main
    expect(o.s.main).toBeNull();
    expect(o.s.selection.cible).toBeNull();
    expect([o.s.tiroir, o.s.construire.liste?.case?.id]).toEqual(['construire', 'd-chene']);
    o.touche('Escape'); // la liste d'où il vient
    expect([o.s.tiroir, o.s.construire.liste]).toEqual(['construire', null]);
    o.touche('Escape'); // le tiroir
    expect(o.s.tiroir).toBeNull();
    expect(o.s.outil).toBe('regarder');
    o.touche('Escape'); // plus rien : le menu
    expect(o.s.tiroir).toBe('menu');
  });

  it('rien n’agit pendant qu’on écrit, ni sous une vue ; Tab et Espace gardent leur rôle sur un bouton', () => {
    const o = avecChaise();
    o.s.selection.choisir({ genre: 'meuble', meubleId: o.s.partie.etat.meubles[0]!.id });
    for (const k of ['r', 'Delete', 'm', 'Escape', 'Enter', 'Tab']) expect(o.touche(k, {}, { ...LIBRE, champ: true })).toBe(false);
    for (const k of ['r', 'Delete', 'm']) expect(o.touche(k, {}, { ...LIBRE, couche: true })).toBe(false);
    expect(o.s.partie.etat.meubles[0]!.angle).toBe(0);
    for (const [k, code] of [['Tab', 'Tab'], [' ', 'Space'], ['Enter', 'Enter']] as const) expect(o.touche(k, { code }, { ...LIBRE, commande: 'bouton' })).toBe(false);
    expect(o.touche('ArrowLeft', {}, { ...LIBRE, commande: 'curseur' })).toBe(false);
    o.s.selection.choisir(null);
    expect(o.touche('Tab')).toBe(false);
  });
});

describe('molette', () => {
  const m = { deltaX: 0, deltaY: -120, ctrlKey: false, shiftKey: false, altKey: false, crantee: true };
  const attendre = (o: ReturnType<typeof ordinateur>): void => { for (let i = 0; i < 60; i++) o.s.avancer(1 / 60); };
  it('zoome autour du pointeur ; le pavé tactile déplace, ou zoome en pinçant', () => {
    const o = ordinateur();
    const r = new Rouleau(o.s);
    const p = { x: 120, y: 300 };
    const [e, sous] = [o.s.camera.vue.echelle, o.s.camera.versMonde(p)];
    r.rouler(m, p);
    attendre(o);
    expect(o.s.camera.vue.echelle).toBeGreaterThan(e);
    expect(o.s.camera.versMonde(p).x).toBeCloseTo(sous.x, 4);
    const { cx, echelle } = o.s.camera.vue;
    r.rouler({ ...m, deltaX: 30, deltaY: 4, crantee: false }, p);
    expect(o.s.camera.vue.cx).toBeGreaterThan(cx);
    expect(o.s.camera.vue.echelle).toBe(echelle);
    r.rouler({ ...m, deltaY: 8, ctrlKey: true, crantee: false }, p);
    attendre(o);
    expect(o.s.camera.vue.echelle).toBeLessThan(echelle);
  });
  it('avec Maj, tourne la chose choisie de 15 degrés, et de 1 avec Alt', () => {
    const o = avecChaise();
    const r = new Rouleau(o.s);
    r.rouler({ ...m, deltaY: 120, shiftKey: true }, { x: 0, y: 0 });
    expect(o.s.partie.etat.meubles[0]!.angle).toBeCloseTo(Math.PI / 12, 6);
    r.rouler({ ...m, shiftKey: true, altKey: true }, { x: 0, y: 0 });
    expect(o.s.partie.etat.meubles[0]!.angle).toBeCloseTo((14 * Math.PI) / 180, 6);
  });
});

it('le survol annonce ce qu’un clic choisirait, sans rien choisir', () => {
  const o = avecChaise();
  o.s.selection.choisir(null);
  expect(o.s.survoler(o.px(8, 9))).toBe('pointer');
  expect(o.s.selection.cible).toBeNull();
  expect(o.s.affichage().marques.some((x) => x.style === 'fantome')).toBe(true);
  o.s.changerOutil('batir');
  expect(o.s.survoler(o.px(4, 14))).toBe('grab');
  o.s.prendreMur();
  expect(o.s.survoler(o.px(4, 14))).toBe('crosshair');
  o.bati();
  o.toucher(8.5, 8);
  const q = prises(o.s, o.s.partie.etat, o.s.selection.cible!).find((x) => x.genre === 'pan' && Math.abs(x.point.x - 11) < 0.01)!;
  const v = vuePrise(q);
  expect(o.s.survoler(o.px(v.x, v.y))).toBe('ew-resize');
  o.s.survoler(null);
  expect(o.s.affichage().marques.some((x) => x.style === 'fantome')).toBe(false);
});
