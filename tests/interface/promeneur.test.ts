import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { brancherCarte, carteDe, deserialiser, eauEn, lieuxDecouverts, nouvellePartieCarte, planToutFait, poserPlan, poserMur, serialiser } from '../../src/modele';
import { RAISONS_PROMENADE, destination, gens, placerJoueur } from '../../src/simulation';
import { maisonAVisiter } from '../../src/jeu/interface/outils/regarder';
import { CameraJeu } from '../../src/jeu/interface/camera';
import { telephone } from './outils';

let base: EtatJeu;
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  const r = placerJoueur(nouvellePartieCarte({ taille: 'petite', graine: 7 }));
  if (!r.ok) throw new Error(r.raison);
  base = r.etat;
});
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

type Tel = ReturnType<typeof telephone>;
const etat = (t: Tel) => t.s.partie.etat;
const lui = (t: Tel) => { const [g] = gens(etat(t)); return { x: g!.x, y: g!.y }; };
const ecart = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
/** La carte à 20 px par mètre, autour du personnage ; en Agir, sauf mention contraire. */
const pays = (e = base, outil: 'agir' | 'regarder' = 'agir'): Tel => {
  const t = telephone(e);
  t.s.changerOutil(outil);
  const p = lui(t);
  Object.assign(t.s.camera.vue, { cx: p.x, cy: p.y, echelle: 20 });
  return t;
};
const attendre = (t: Tel, secondes: number): void => { for (let i = 0; i < secondes * 20; i++) t.s.avancer(0.05); };
/** Un endroit dégagé à quelques mètres de lui. */
const pres = (t: Tel, dx = 4, dy = 3) => { const p = lui(t); return { x: Math.floor(p.x + dx) + 0.5, y: Math.floor(p.y + dy) + 0.5 }; };

describe('toucher le sol en Agir', () => {
  it('il s’y rend, un repère reste jusqu’à l’arrivée, et rien ne s’ajoute à Annuler', () => {
    const t = pays();
    const but = pres(t);
    t.toucher(but.x, but.y);
    expect([t.s.message, t.s.partie.peutAnnuler]).toEqual([null, false]);
    expect(ecart(t.s.promeneur.but()!, but)).toBeLessThan(0.6);
    const sauver = vi.spyOn(t.s.partie, 'sauver');
    attendre(t, 25);
    expect(t.s.promeneur.but()).toBeNull();
    expect(ecart(lui(t), but)).toBeLessThan(0.6);
    expect(sauver).toHaveBeenCalled();
    // Relu, il est au même endroit.
    const r = deserialiser(serialiser(etat(t)));
    if (!r.ok) throw new Error(r.raison);
    expect(r.reparations).toEqual([]);
    expect(ecart(lui(telephone(r.etat)), but)).toBeLessThan(0.6);
  });
  it('hors d’atteinte, il va au plus près et l’avis dit pourquoi et quoi faire', () => {
    const t = pays();
    const c = carteDe(base)!;
    const p = lui(t);
    // De l'eau profonde : six mètres d'eau de chaque côté.
    let eau: { x: number; y: number } | null = null;
    for (let y = 8; y < c.cote - 8; y++) for (let x = 8; x < c.cote - 8; x++) {
      const profonde = [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]].every(([dx, dy]) => eauEn(c, x + dx!, y + dy!) !== 'aucune');
      const q = { x: x + 0.5, y: y + 0.5 };
      if (profonde && (!eau || ecart(q, p) < ecart(eau, p))) eau = q;
    }
    Object.assign(t.s.camera.vue, { cx: eau!.x, cy: eau!.y });
    t.toucher(eau!.x, eau!.y);
    expect(Object.values(RAISONS_PROMENADE)).toContain(t.s.message!.texte);
  });
  it('le temps arrêté, il attend et on le dit', () => {
    const t = pays();
    t.s.partie.reglerVitesse(0);
    const [but, avant] = [pres(t), lui(t)];
    t.toucher(but.x, but.y);
    expect(t.s.message?.texte).toBe(RAISONS_PROMENADE.pause);
    attendre(t, 5);
    expect(ecart(lui(t), avant)).toBeLessThan(0.01);
    t.s.partie.reglerVitesse(1);
    attendre(t, 25);
    expect(ecart(lui(t), but)).toBeLessThan(0.6);
  });
  it('un double toucher recadre le terrain sans l’envoyer', () => {
    const t = pays();
    const [but, avant] = [pres(t), lui(t)];
    t.toucher(but.x, but.y);
    t.s.toucher(t.px(but.x, but.y), { double: true });
    expect(t.s.promeneur.but()).toBeNull();
    attendre(t, 3);
    expect(ecart(lui(t), avant)).toBeLessThan(0.3);
  });
  it('un tiroir ouvert se referme d’abord ; glisser bouge la carte', () => {
    const t = pays();
    const but = pres(t);
    t.s.ouvrir('menu');
    t.toucher(but.x, but.y);
    expect([t.s.tiroir, t.s.promeneur.but()]).toEqual([null, null]);
    t.glisser([[but.x, but.y], [but.x + 3, but.y]]);
    expect(t.s.promeneur.but()).toBeNull();
  });
});

describe('Regarder ne donne aucun ordre', () => {
  it('toucher le sol, un arbre ou un toit ne déplace personne et n’ouvre aucune carte', () => {
    const t = pays(base, 'regarder');
    const [p, avant] = [pres(t), etat(t).simulation];
    t.toucher(p.x, p.y);
    expect([t.s.promeneur.but(), t.s.tiroir, t.s.promeneur.repere()]).toEqual([null, null, null]);
    expect(etat(t).simulation).toBe(avant);
  });
  it('en quittant Construire, on revient en Agir, d’où que l’on vienne', () => {
    for (const mode of ['agir', 'regarder'] as const) {
      const t = pays(base, mode);
      t.s.changerOnglet('jardin');
      t.s.changerOnglet('batir');
      while (!t.s.visite) expect(t.s.revenir()).toBe(true);
      expect(t.s.outil).toBe('agir');
    }
  });
  it('on arrive en Regarder ; Agir se quitte d’un cran, et le conseil de chaque mode ne se dit qu’une fois', () => {
    const t = telephone(base);
    expect(t.s.outil).toBe('regarder');
    t.s.promeneur.conseils.regarder = () => 'Touche Agir pour commander ton personnage.';
    attendre(t, 4);
    expect(t.s.message?.texte).toMatch(/Agir/);
    t.s.changerOutil('agir');
    expect([t.s.peutRevenir, t.s.revenir(), t.s.outil]).toEqual([true, true, 'regarder']);
    attendre(t, 12);
    expect(t.s.message).toBeNull();
  });
});

describe('avec une maison', () => {
  /** Une chaumière près de lui, posée comme le joueur la poserait. */
  const maison = (outil: 'agir' | 'regarder' = 'agir') => {
    const p = gens(base)[0]!;
    for (let r = 7; r < 16; r++) for (let a = 0; a < 16; a++) {
      const e = poserPlan(base, planToutFait('chaumiere_simple')!, { x: p.x + r * Math.cos(a), y: p.y + r * Math.sin(a) });
      if (e.ok) { const t = pays(e.etat, outil); return { t, m: etat(t).maisons[0]! }; }
    }
    throw new Error('pas de place');
  };
  const milieu = (t: Tel) => { const b = t.s.boiteDe({ genre: 'maison', maisonId: etat(t).maisons[0]!.id })!; return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, b }; };
  it('toucher le toit l’ouvre ; toucher ensuite le sol y envoie le personnage ; un mur referme', () => {
    const { t, m } = maison();
    const c = milieu(t);
    t.toucher(c.x, c.y);
    expect([t.s.toits.has(m.id), t.s.promeneur.but()]).toEqual([true, null]);
    t.toucher(c.x, c.y);
    expect([t.s.toits.has(m.id), !!t.s.promeneur.but()]).toEqual([true, true]);
    const but = t.s.promeneur.but();
    t.toucher(c.x, c.b.y0 + 0.05);
    expect(t.s.promeneur.but()).toEqual(but);
    // Un mur, ou la porte qui s'y trouve, a répondu.
    expect(!t.s.toits.has(m.id) || !!etat(t).portes).toBe(true);
  });
  it('en Regarder, comme au chapitre 2 : le sol d’une maison ouverte la referme', () => {
    const { t, m } = maison('regarder');
    const b = milieu(t);
    t.toucher(b.x, b.y);
    expect(t.s.toits.has(m.id)).toBe(true);
    // Un sol libre, sans meuble.
    const libre = [0.5, 1, 1.5, 2, 2.5, 3].flatMap((d) => [{ x: b.x - d, y: b.y }, { x: b.x + d, y: b.y }, { x: b.x, y: b.y + d }]).find((q) => maisonAVisiter(t.s, q) === m.id)!;
    t.toucher(libre.x, libre.y);
    expect([t.s.toits.has(m.id), t.s.promeneur.but()]).toEqual([false, null]);
  });
  it('caché sous un toit fermé, « Moi » le propose, et ouvre ce toit', () => {
    const { t, m } = maison();
    const c = milieu(t);
    t.s.promeneur.aller({ x: c.x, y: c.y });
    attendre(t, 60);
    expect(gens(etat(t))[0]).toMatchObject({ lieu: 'dedans', maisonId: m.id });
    Object.assign(t.s.camera.vue, { cx: c.x, cy: c.y });
    attendre(t, 0.5);
    expect(t.s.promeneur.horsDeVue).toBe(true);
    t.s.promeneur.retrouver();
    attendre(t, 2);
    expect([t.s.toits.has(m.id), t.s.promeneur.horsDeVue]).toEqual([true, false]);
  });
});

describe('le reste du jeu ne change pas', () => {
  it('ni Annuler ni Refaire ne défont une marche', () => {
    const t = pays();
    const p = lui(t);
    const r = poserMur(etat(t), { x: p.x - 5, y: p.y - 5 }, { x: p.x - 2, y: p.y - 5 });
    if (!r.ok) throw new Error(r.raison);
    t.s.partie.valider(r.etat);
    const but = pres(t);
    t.toucher(but.x, but.y);
    attendre(t, 25);
    const la = lui(t);
    expect(ecart(la, but)).toBeLessThan(0.6);
    t.s.annuler();
    expect([etat(t).enceintes ?? [], ecart(lui(t), la) < 0.01]).toEqual([[], true]);
    t.s.refaire();
    expect([etat(t).enceintes!.length, ecart(lui(t), la) < 0.01]).toEqual([1, true]);
  });
  it('seuls les déplacements tournent : une journée entière sans faim, sans stock ni chantier, et bâtir reste immédiat', () => {
    const t = pays();
    const p = lui(t);
    const r = poserMur(etat(t), { x: p.x - 5, y: p.y - 5 }, { x: p.x - 2, y: p.y - 5 });
    if (!r.ok) throw new Error(r.raison);
    t.s.partie.valider(r.etat);
    const avant = etat(t).simulation!;
    t.s.partie.reglerVitesse(3);
    const jour = etat(t).horloge.jour ?? 0;
    for (let i = 0; i < 20000 && (etat(t).horloge.jour ?? 0) < jour + 2; i++) t.s.partie.avancer(0.5);
    expect(etat(t).horloge.jour).toBeGreaterThanOrEqual(jour + 2);
    const { seulement, stocks, taches, chantiers, pieces, lettres, personnes } = etat(t).simulation!;
    expect({ seulement, stocks, taches, chantiers, pieces, lettres }).toEqual({ seulement: 'deplacements', stocks: [], taches: [], chantiers: [], pieces: 0, lettres: [] });
    expect(personnes).toHaveLength(1);
    expect(personnes[0]).toEqual({ ...avant.personnes[0] });
    expect(etat(t).enceintes).toHaveLength(1);
  });
  it('en Atelier, il n’y a personne : toucher le sol ne fait rien', () => {
    const t = telephone();
    t.toucher(8, 8);
    attendre(t, 1);
    expect([t.s.promeneur.present, etat(t).simulation, t.s.message, destination(etat(t))]).toEqual([false, undefined, null, null]);
  });
});

it('sorti de l’écran, le bouton le propose ; « Moi » ramène la vue sur lui', () => {
  const t = pays();
  attendre(t, 0.5);
  expect(t.s.promeneur.horsDeVue).toBe(false);
  t.s.camera.vue.cx += 40;
  attendre(t, 0.5);
  expect(t.s.promeneur.horsDeVue).toBe(true);
  t.s.promeneur.retrouver();
  attendre(t, 2);
  expect(t.s.promeneur.horsDeVue).toBe(false);
  const [q, z, p] = [t.px(lui(t).x, lui(t).y), t.s.camera.zone, 30];
  expect([q.x > z.x0 + p, q.x < z.x1 - p, q.y > z.y0 + p, q.y < z.y1 - p]).toEqual([true, true, true, true]);
});

describe('la brume', () => {
  const aire = (e: EtatJeu): number => e.carte!.decouvert.lignes.reduce((n, l) => { for (let i = 0; i < l.length; i += 2) n += l[i + 1]! - l[i]!; return n; }, 0);
  /** Un pays où tout reste à découvrir, sauf un petit rond autour de lui : le premier pas en montre plus. */
  const embrume = (): EtatJeu => {
    const p = gens(base)[0]!;
    const { decouvert } = base.carte!;
    const k = base.terrain.largeur / decouvert.largeur;
    const lignes = decouvert.lignes.map((_, y) => (Math.abs(y * k - p.y) < 10 ? [Math.floor((p.x - 10) / k), Math.ceil((p.x + 10) / k)] : []));
    return { ...base, carte: { ...base.carte!, decouvert: { ...decouvert, lignes } } };
  };
  it('recule sous ses pas : le lieu trouvé s’annonce une fois, et la partie s’enregistre sans excès', () => {
    const lieu = lieuxDecouverts(base)[0]!;
    const e = embrume();
    // Il part à trente mètres d'un lieu, et s'en approche.
    const sim = e.simulation!;
    const debut = { x: lieu.x + 30, y: lieu.y };
    const ici = { ...e, simulation: { ...sim, personnes: [{ ...sim.personnes[0]!, ...debut }] }, carte: { ...e.carte!, decouvert: { ...e.carte!.decouvert, lignes: e.carte!.decouvert.lignes.map(() => []) } } };
    const t = pays(ici);
    const [vu, sauver] = [aire(etat(t)), vi.spyOn(t.s.partie, 'sauver')];
    const dits: string[] = [];
    for (let i = 0; i < 12; i++) {
      t.s.promeneur.aller({ x: lieu.x, y: lieu.y });
      const avant = sauver.mock.calls.length;
      for (let k = 0; k < 100; k++) {
        t.s.avancer(0.05);
        const m = t.s.message?.texte;
        if (m && m !== dits.at(-1)) dits.push(m);
      }
      expect(sauver.mock.calls.length - avant).toBeLessThanOrEqual(3);
    }
    expect(aire(etat(t))).toBeGreaterThan(vu);
    expect(sauver).toHaveBeenCalled();
    expect(dits.filter((x) => x.startsWith('Tu as découvert')).length).toBeGreaterThan(0);
    expect(new Set(dits.filter((x) => x.startsWith('Tu as découvert'))).size).toBe(dits.filter((x) => x.startsWith('Tu as découvert')).length);
    expect(t.s.partie.peutAnnuler).toBe(false);
  });
  it('un toucher dans la brume le mène au bord, et l’avis invite à toucher encore', () => {
    const t = pays(embrume());
    const p = lui(t);
    Object.assign(t.s.camera.vue, { cx: p.x + 14, cy: p.y });
    t.toucher(p.x + 18.5, p.y);
    // Un chemin long à trouver donne son avis un instant plus tard.
    for (let i = 0; i < 200 && !t.s.message; i++) t.s.avancer(0.05);
    expect(t.s.message?.texte).toBe(RAISONS_PROMENADE.brume);
    expect(t.s.promeneur.but()).not.toBeNull();
  });
  it('ne revient pas quand un geste commencé avant se termine', () => {
    const t = pays(embrume());
    const p = lui(t);
    const avant = etat(t);
    const r = poserMur(avant, { x: p.x - 3, y: p.y - 4 }, { x: p.x + 1, y: p.y - 4 });
    if (!r.ok) throw new Error(r.raison);
    t.s.promeneur.aller({ x: p.x + 6, y: p.y });
    attendre(t, 12);
    const vu = aire(etat(t));
    expect(vu).toBeGreaterThan(aire(avant));
    t.s.guides = { marques: [], apercu: r.etat };
    const montre = t.s.affichage().apercu!;
    expect([aire(montre), t.s.affichage().apercu!.carte === montre.carte]).toEqual([vu, true]);
    t.s.partie.valider(r.etat, avant);
    expect([aire(etat(t)), etat(t).enceintes!.length]).toEqual([vu, 1]);
    t.s.annuler();
    expect(aire(etat(t))).toBe(vu);
  });
});

it('à l’arrivée, la vue le sort de derrière un panneau ; bien en vue, elle ne bouge pas', () => {
  const t = pays();
  const { cx, cy } = t.s.camera.vue;
  t.s.camera.degager(lui(t), t.s.camera.zone);
  expect(t.s.camera.vue).toMatchObject({ cx, cy });
  const place = { ...t.s.camera.zone, y1: 300 };
  t.s.camera.degager(lui(t), place);
  const q = t.px(lui(t).x, lui(t).y);
  expect([q.y > place.y0 + 30, q.y < 270]).toEqual([true, true]);
});

it('à l’arrivée, un grand panneau ne pousse pas le terrain à soi derrière la barre du haut', () => {
  const c = new CameraJeu({ largeur: 600, hauteur: 600 }, () => ({ x0: 280, y0: 280, x1: 320, y1: 320 }));
  c.tailler(390, 844, { haut: 53, bas: 64, gauche: 0, droite: 0 });
  c.recadrerTerrain(false);
  c.degager({ x: 300, y: 300 }, { ...c.zone, y1: 294 });
  const [lui, haut] = [c.versEcran({ x: 300, y: 300 }), c.versEcran({ x: 280, y: 280 })];
  expect(lui.y).toBeLessThanOrEqual(264.01);
  expect(haut.y).toBeGreaterThanOrEqual(52.99);
});
