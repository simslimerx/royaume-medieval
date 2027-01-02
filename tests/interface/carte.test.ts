import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import { consignePinceau, contexte } from '../../src/jeu/interface/actions';
import { direDate, texteDate, texteJour } from '../../src/jeu/interface/barre';
import { raccourcisDe } from '../../src/jeu/interface/clavier';
import { MARQUE, desserrer, serrer } from '../../src/jeu/interface/compression';
import { Partie, lireCopie } from '../../src/jeu/interface/magasin';
import { decouvertes, direDecouverte } from '../../src/jeu/interface/nature';
import { Session } from '../../src/jeu/interface/session';
import { PLANS, agrandirTerrain, blocsVisibles, boiteTerrain, brancherCarte, casesDuPinceau, climatDe, estAMoi, estBuisson, nouvellePartieCarte, reglerJour, sauvagesDuBloc, surfaceTerrain } from '../../src/modele';
import type { EtatJeu } from '../../src/jeu/contrat';
import type { Sauvage } from '../../src/carte/contrat';
import { lireLigne } from '../../src/jeu/interface/construire/ligne';
import { telephone } from './outils';

let etat: EtatJeu;
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  etat = nouvellePartieCarte({ taille: 'petite', graine: 7 });
});

/** Téléphone posé sur la carte, chez soi, à une échelle où l'on peut toucher. */
const surCarte = (e: EtatJeu = etat) => {
  const t = telephone(e);
  t.s.camera.recadrerTerrain(false);
  return t;
};
const faire = (s: Session, id: string): void => { contexte(s).actions.find((a) => a.id === id)!.faire(); };

describe('agrandir et rendre son terrain', () => {
  it('peindre ne change rien avant Valider ; Annuler reprend un trait, puis l’agrandissement entier', () => {
    const t = surCarte();
    const { s } = t;
    const b = boiteTerrain(etat);
    s.changerOutil('terrain');
    expect(consignePinceau(s)).toMatch(/Peins les cases/);
    // Rien n'est peint : le bouton rouge attend.
    expect(contexte(s).actions.find((a) => a.id === 'valider-zone')!.inactif).toBe(true);
    s.camera.recadrer({ x0: b.x0 - 8, y0: b.y0 - 8, x1: b.x1 + 8, y1: b.y1 + 8 }, { anime: false });
    t.glisser([[b.x0 + 5, b.y0 - 1], [b.x0 + 20, b.y0 - 1]]);
    const un = s.pinceau.apercu.acceptees.length;
    expect(un).toBeGreaterThan(30);
    t.glisser([[b.x0 + 5, b.y0 - 3], [b.x0 + 20, b.y0 - 3]]);
    expect(s.pinceau.apercu.acceptees.length).toBeGreaterThan(un);
    expect(s.pinceau.apercu.resume).toMatch(/\+\d+.m² · \d+.pièces, gratuit pour l’instant/);
    expect(lireLigne(s)).toMatchObject({ nom: 'Agrandir', morceaux: [{ texte: expect.stringMatching(/\d+.m²/) }, { texte: 'Gratuit' }] });
    expect(surfaceTerrain(s.partie.etat)).toBe(1600);
    expect(s.partie.peutAnnuler).toBe(false);
    expect(s.peutAnnuler).toBe(true);
    s.annuler();
    expect(s.pinceau.apercu.acceptees.length).toBe(un);
    faire(s, 'valider-zone');
    expect(surfaceTerrain(s.partie.etat)).toBe(1600 + un);
    expect(s.pinceau.vide).toBe(true);
    s.annuler();
    expect(surfaceTerrain(s.partie.etat)).toBe(1600);
    s.refaire();
    expect(surfaceTerrain(s.partie.etat)).toBe(1600 + un);
  });
  it('la gomme efface ; une zone sans lien avec chez soi est refusée, avec la phrase du modèle', () => {
    const t = surCarte();
    const { s } = t;
    const b = boiteTerrain(etat);
    s.changerOutil('terrain');
    s.camera.recadrer({ x0: b.x0 - 12, y0: b.y0 - 12, x1: b.x1 + 12, y1: b.y1 + 12 }, { anime: false });
    t.toucher(b.x0 + 10, b.y0 - 8);
    expect(s.pinceau.apercu).toMatchObject({ acceptees: [], possible: false });
    expect(s.pinceau.apercu.refusees.length).toBeGreaterThan(4);
    expect(s.message?.texte).toBe(s.pinceau.apercu.raison);
    faire(s, 'gomme');
    t.toucher(b.x0 + 10, b.y0 - 8);
    expect(s.pinceau.vide).toBe(true);
  });
  it('deux doigts posés aussitôt : c’était un zoom, rien n’est peint', () => {
    const t = surCarte();
    t.s.changerOutil('terrain');
    const e = t.s.camera.vue.echelle;
    t.deux({ x: 195, y: 380 }, 0, 1.6);
    expect(t.s.pinceau.vide).toBe(true);
    expect(t.s.camera.vue.echelle).toBeGreaterThan(e * 1.3);
  });
  it('rendre ce qui porte une maison est refusé, et la zone reste peinte', () => {
    const t = surCarte();
    const { s } = t;
    const b = boiteTerrain(etat);
    s.changerOutil('batir');
    t.piece(b.x0 + 1, b.y0 + 1, b.x0 + 7, b.y0 + 7);
    expect(s.partie.etat.maisons).toHaveLength(1);
    s.changerOutil('terrain');
    s.pinceau.choisirTravail('rendre');
    t.toucher(b.x0 + 2, b.y0 + 2);
    expect(s.pinceau.apercu.possible).toBe(false);
    faire(s, 'valider-zone');
    expect(surfaceTerrain(s.partie.etat)).toBe(1600);
    expect(s.pinceau.vide).toBe(false);
    s.pinceau.vider();
    t.toucher(b.x1 - 1, b.y1 - 1);
    faire(s, 'valider-zone');
    expect(surfaceTerrain(s.partie.etat)).toBeLessThan(1600);
  });
});

describe('nature sauvage', () => {
  /** Un sauvage de cette sorte, rejoint en agrandissant le terrain jusqu'à lui. */
  const rejoindre = (veut: (s: Sauvage) => boolean): { e: EtatJeu; x: Sauvage } => {
    const b = boiteTerrain(etat);
    const large = { x0: b.x0 - 45, y0: b.y0 - 45, x1: b.x1 + 45, y1: b.y1 + 45 };
    for (const { bx, by } of blocsVisibles(etat, large)) for (const x of sauvagesDuBloc(etat, bx, by)) {
      if (!veut(x)) continue;
      const r = agrandirTerrain(etat, casesDuPinceau(etat, [{ x: b.x0 + 20, y: b.y0 + 20 }, x], 3));
      if (r.ok && estAMoi(r.etat, x.x, x.y)) return { e: r.etat, x };
    }
    throw new Error('Rien de tel dans ce pays');
  };
  const approcher = (s: Session, x: Sauvage): void => s.camera.recadrer({ x0: x.x - 5, y0: x.y - 5, x1: x.x + 5, y1: x.y + 5 }, { anime: false });

  it('un arbre s’explique, sans bouton pour l’enlever', () => {
    const { e, x } = rejoindre((s) => s.sorte === 'arbre');
    const t = surCarte(e);
    approcher(t.s, x);
    t.toucher(x.x, x.y);
    expect(t.s.nature).toEqual({ genre: 'sauvage', sauvageId: x.id });
    expect(t.s.message?.texte).toMatch(/passe en Agir pour le couper/);
    expect(contexte(t.s).actions).toEqual([]);
    expect(t.s.affichage().marques.some((m) => m.style === 'selection')).toBe(true);
  });
  it('un buisson se coupe d’un bouton, ou au pinceau', () => {
    const { e, x } = rejoindre(estBuisson);
    const t = surCarte(e);
    approcher(t.s, x);
    t.toucher(x.x, x.y);
    // En visite, on ne coupe rien : on dit où le faire.
    expect(contexte(t.s).actions).toEqual([]);
    expect(t.s.message?.texte).toMatch(/Construire/);
    const p = t.px(x.x, x.y);
    expect(t.s.modifier(p)).toBe(true);
    expect([t.s.outil, t.s.pinceau.travail]).toEqual(['terrain', 'debroussailler']);
    t.s.changerOnglet('jardin');
    t.s.ouvrir(null);
    t.toucher(x.x, x.y);
    faire(t.s, 'couper');
    expect(t.s.partie.etat.carte!.sauvages).toEqual([{ id: x.id }]);
    expect(t.s.nature).toBeNull();
    t.s.annuler();
    t.s.changerOutil('terrain');
    t.s.pinceau.choisirTravail('debroussailler');
    t.toucher(x.x, x.y);
    expect(t.s.pinceau.apercu.resume).toMatch(/buissons? à couper/);
    t.s.validerPinceau();
    expect(t.s.partie.etat.carte!.sauvages.map((c) => c.id)).toContain(x.id);
  });
});

describe('se repérer', () => {
  it('« Maison » ramène chez soi en douceur, même de l’autre bout du pays', () => {
    const { s } = surCarte();
    const la = { ...s.camera.vue };
    s.camera.recadrer({ x0: 180, y0: 180, x1: 199, y1: 199 }, { anime: false });
    s.camera.recadrerTerrain();
    s.avancer(0.05);
    expect(Math.abs(s.camera.vue.cx - la.cx)).toBeGreaterThan(20);
    for (let i = 0; i < 90; i++) s.avancer(1 / 60);
    expect(s.camera.vue.cx).toBeCloseTo(la.cx, 1);
    expect(s.camera.vue.echelle).toBeCloseTo(la.echelle, 1);
  });
  it('annonce les lieux d’un pays neuf une seule fois ; une partie reprise n’en redit rien', () => {
    const p = new Partie(etat);
    p.neuve = true;
    const s = new Session(p);
    s.avancer(0.01);
    expect(s.message?.texte).toMatch(/^Tu as découvert /);
    const repris = new Session(new Partie(etat));
    repris.avancer(0.01);
    expect(repris.message).toBeNull();
    expect(decouvertes(etat).length).toBeGreaterThan(0);
    expect(decouvertes(etat)[0]!.ou).toMatch(/^À \d+ m vers l/);
    expect(direDecouverte(['ruines', 'source', 'grotte'])).toBe('Tu as découvert des ruines, une source et une grotte.');
  });
  it('dit la saison et le jour', () => {
    const jour = (n: number): string => { const r = reglerJour(etat, n); return r.ok ? texteJour(climatDe(r.etat)) : ''; };
    expect(jour(2)).toBe('Printemps, jour 3');
    expect(jour(12)).toBe('Été, jour 1');
    // Sous l'heure, sur téléphone aussi, avec l'année.
    expect(direDate({ saison: 'automne', jourDeSaison: 10, annee: 1 })).toBe('Automne, jour 10, année 1');
    // La date du jour ne s'écrit que d'une façon : hors de `barre.ts`, la forme longue est pour une lettre reçue.
    const sources = import.meta.glob<string>('../../src/jeu/interface/**/*.ts', { query: '?raw', import: 'default', eager: true });
    expect(Object.entries(sources).filter(([f, t]) => !/\/barre\.ts$/.test(f) && /\btexteJour\(/.test(t)).map(([f]) => f.split('/').at(-1))).toEqual(['donnees.ts']);
    expect([texteDate({ saison: 'automne', jourDeSaison: 10, annee: 1 }), texteDate({ saison: 'ete', jourDeSaison: 3, annee: 12 })]).toEqual(['Automne 10, an 1', 'Été 3, an 12']);
  });
  it('les touches de la carte n’existent pas en Atelier', () => {
    const neuf = { code: 'Digit9', key: '9', ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };
    expect(raccourcisDe(neuf, 'regarder')).toEqual([]);
    expect(raccourcisDe(neuf, 'regarder', true)[0]?.commande).toBe('onglet.terrain');
    const entree = { ...neuf, code: 'Enter', key: 'Enter' };
    expect(raccourcisDe(entree, 'terrain', true)[0]?.commande).toBe('valider-zone');
    expect(raccourcisDe(entree, 'jardin', true)[0]?.commande).toBe('valider');
  });
  it('un plan dessiné en Atelier se pose chez soi, pas ailleurs', () => {
    const t = surCarte();
    const b = boiteTerrain(etat);
    t.s.prendre({ genre: 'plan', plan: PLANS[0]! });
    t.toucher(b.x0 + 20, b.y0 + 20);
    expect(t.s.partie.etat.maisons).toHaveLength(1);
    t.s.annuler();
    t.s.camera.recadrer({ x0: b.x0 - 40, y0: b.y0, x1: b.x0, y1: b.y0 + 40 }, { anime: false });
    t.s.prendre({ genre: 'plan', plan: PLANS[0]! });
    t.toucher(b.x0 - 20, b.y0 + 20);
    expect(t.s.partie.etat.maisons).toHaveLength(0);
    expect(t.s.message?.ton).toBe('limite');
  });
});

describe('emporter sa partie', () => {
  it('le texte serré se relit, même coupé en lignes ; un ancien texte en clair aussi', async () => {
    const clair = new Partie(etat).instantane();
    const serre = await serrer(clair);
    expect(serre.startsWith(MARQUE)).toBe(true);
    expect(serre.length).toBeLessThan(clair.length);
    expect(await desserrer(` ${serre.replace(/(.{60})/g, '$1\n')} `)).toBe(clair);
    expect(lireCopie((await desserrer(clair))!)?.etat.carte?.possede).toEqual(etat.carte!.possede);
    expect(await desserrer(serre.slice(0, -40))).toBeNull();
  });
});
