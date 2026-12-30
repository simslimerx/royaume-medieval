import { describe, expect, it } from 'vitest';
import { MEUBLES } from '../../src/donnees/meubles';
import { SOLS } from '../../src/donnees/materiaux';
import { consigne, contexte } from '../../src/jeu/interface/actions';
import { tournerDe } from '../../src/jeu/interface/edition';
import { estMural } from '../../src/jeu/interface/outils/mural';
import { prises } from '../../src/jeu/interface/outils/poignees';
import type { Session } from '../../src/jeu/interface/session';
import { estRoute } from '../../src/modele';
import { CULTURES_BRANCHEES, OUTILS_BRANCHES } from '../../src/jeu/interface/ajouts';
import { RUBRIQUES_JARDIN, entreeDehors, sortesDe, versionsDe } from '../../src/jeu/interface/meubler/rubriques';
import { catalogue, enMain, entrees } from '../../src/jeu/interface/tiroirs/contenus';
import { poseMonde } from '../../src/modele';
import { telephone } from './outils';

const appuyer = (s: Session, id: string): void => { contexte(s).actions.find((a) => a.id === id)!.faire(); };
const avecPiece = () => {
  const t = telephone();
  t.s.changerOutil('batir');
  t.piece(6, 7, 11, 11);
  return t;
};

describe('nouveaux contenus dans les tiroirs', () => {
  it('les sols sont tous là, du plus modeste au plus riche', () => {
    const sols = entrees.filter((e) => e.source === 'sol');
    expect(sols.map((e) => e.id).sort()).toEqual(Object.keys(SOLS).sort());
    for (const id of ['parquet_panneaux', 'dalles_cabochons', 'parquet_marquete', 'parquet_royal', 'marbre_couleurs']) expect(sols.map((e) => e.id)).toContain(id);
    const niveaux = sols.map((e) => e.niveau!);
    expect(niveaux).toEqual([...niveaux].sort((a, b) => a - b));
  });
  // Ce qui se posait depuis le Jardin avant ses rubriques d'aujourd'hui (version 3.042) : rien ne doit devenir introuvable.
  const AVANT = `hutte_branches chene bouleau sapin hetre pin saule pommier cerisier olivier arbre_bleu buisson fougere herbes_hautes roseaux rocher potager bac_fleurs marguerites coquelicots massif_fleurs roses lavande tulipes
    tournesols banc_jardin tonneaux_caisses babillard epouvantail meule_affuter puits abreuvoir charrette etal enseigne fontaine statue kiosque horloge_publique ruche_paille ruche_tronc rucher_planches petite_serre grande_serre bucher
    meule_foin tas_pierres tas_sable fumoir grenier_pilotis panneau pancarte_piquet pancarte_poteaux ecriteau_suspendu ardoise_chevalet pierre_gravee plaque_bronze banderole torche_jardin brasero lanterne_jardin lampadaire
    lanterne_murale guirlande_lanternes cloture_piquets palissade cloture_tressee muret_pierre haie grille_fer bordure_fleurs rang_vigne fanions`.split(/\s+/);
  it('Jardin : six rubriques, une carte par sorte, chaque objet une fois et une seule, aucun perdu', () => {
    expect(RUBRIQUES_JARDIN.map((r) => r.nom)).toEqual(['Abris', 'Champs', 'Arbres', 'Végétation', 'Clôtures', 'Village']);
    const la = RUBRIQUES_JARDIN.flatMap((r) => sortesDe(r).flatMap((s) => versionsDe(s).map((e) => e.id)));
    expect(new Set(la).size).toBe(la.length);
    expect(AVANT.filter((x) => !la.includes(x))).toEqual([]);
    const posables = entrees.filter((x) => (x.source === 'exterieur' || x.source === 'mobilier') && !estRoute(x.id)).map((e) => e.id);
    expect([...la].sort()).toEqual([...posables].sort());
    // Rien ne tombe dans « Autres », sauf ce qui attend sa place dans le nouveau Construire (chapitre 6) ; et chaque carte a un nom court à elle.
    const cartes = RUBRIQUES_JARDIN.flatMap((r) => sortesDe(r));
    expect(cartes.filter((s) => s.nom === 'Autres').flatMap((s) => s.types)).toEqual(['four_verrier']);
    expect(new Set(cartes.map((s) => s.nom)).size).toBe(cartes.length);
    // Du plus simple au plus riche.
    for (const s of cartes) { const n = versionsDe(s).map((e) => e.niveau ?? 0); expect(n, s.id).toEqual([...n].sort((a, b) => a - b)); }
  });
  it('un objet du dehors vient en main comme avant : un arbre, une clôture à tracer, son modèle', () => {
    expect(enMain(entreeDehors('pommier')!)).toMatchObject({ genre: 'exterieur', type: 'pommier' });
    expect(enMain(entreeDehors('haie')!, 1)).toMatchObject({ genre: 'trace', type: 'haie', modele: 1, fixe: true });
  });
});

describe('peau de bête', () => {
  it('on y pose une table, et chacun se saisit ; non choisie, elle laisse bouger la carte', () => {
    const t = avecPiece();
    const { s } = t;
    s.changerOutil('meubler');
    s.prendre({ genre: 'meuble', type: 'peau_bete', modele: 0, fixe: true });
    t.toucher(8.5, 9);
    s.prendre({ genre: 'meuble', type: 'table_banquet', modele: 0, fixe: true });
    t.toucher(8.5, 9);
    s.prendre(null);
    s.selection.choisir(null);
    const [peau, table] = s.partie.etat.meubles;
    expect(s.partie.etat.meubles).toHaveLength(2);
    expect(MEUBLES['table_banquet']!.l * MEUBLES['table_banquet']!.h).toBeGreaterThan(MEUBLES['peau_bete']!.l * MEUBLES['peau_bete']!.h);
    // La table est plus grande que la peau : c'est quand même elle qu'on touche.
    t.toucher(8.5, 9);
    expect(s.selection.cible).toEqual({ genre: 'meuble', meubleId: table!.id });
    t.glisser([[8.5, 9], [8.5, 10.3]]);
    s.selection.choisir(null);
    // Le bord de la peau dépasse : un glissement bouge la carte, un toucher la choisit, puis elle se déplace.
    const cx = s.camera.vue.cx;
    t.glisser([[8.5, 8.5], [8.9, 8.5]]);
    expect(s.camera.vue.cx).not.toBe(cx);
    t.toucher(8.5, 8.5);
    expect(s.selection.cible).toEqual({ genre: 'meuble', meubleId: peau!.id });
    t.glisser([[8.5, 8.5], [7.7, 8.5]]);
    expect(poseMonde(s.partie.etat, s.partie.etat.meubles[0]!).x).toBeCloseTo(7.7, 1);
  });
  it('un trophée s’accroche au mur, dos contre lui', () => {
    const t = avecPiece();
    t.s.changerOutil('meubler');
    t.s.prendre({ genre: 'meuble', type: 'trophee_chasse', modele: 0 });
    t.toucher(8, 7.55);
    t.s.prendre(null);
    const m = poseMonde(t.s.partie.etat, t.s.partie.etat.meubles[0]!);
    expect(m.angle).toBeCloseTo(0, 5);
    expect(m.y - MEUBLES['trophee_chasse']!.h / 2 - 7).toBeLessThan(0.25);
    // Le mur décide de son sens : ni bouton, ni rond pour le tourner, et la touche le dit.
    const { s } = t;
    expect(contexte(s).actions.map((a) => a.id)).not.toContain('tourner');
    expect(prises(s, s.partie.etat, s.selection.cible!)).toEqual([]);
    tournerDe(s, 1);
    expect(s.message?.texte).toBe('Cet objet est accroché au mur : il ne tourne pas.');
    expect(poseMonde(s.partie.etat, s.partie.etat.meubles[0]!).angle).toBeCloseTo(0, 5);
  });
  it('un trophée au milieu de la pièce est refusé, avec la raison', () => {
    const t = avecPiece();
    t.s.changerOutil('meubler');
    t.s.prendre({ genre: 'meuble', type: 'trophee_chasse', modele: 0 });
    expect(consigne(t.s.main!)).toMatch(/touche un mur/);
    t.toucher(8.5, 9);
    expect(t.s.partie.etat.meubles).toHaveLength(0);
    expect(t.s.message?.texte).toMatch(/mur/);
  });
  it('une lanterne murale s’accroche à la façade ; en main, un grand objet montre son rectangle quand il est refusé', () => {
    const t = avecPiece();
    t.s.changerOutil('jardin');
    const murale = entrees.find((e) => (e.source === 'exterieur' || e.source === 'mobilier') && estMural({ genre: 'exterieur', type: e.id, modele: 0 }))!;
    t.s.prendre({ genre: 'exterieur', type: murale.id, modele: 0, fixe: true });
    t.toucher(8.5, 11.2);
    expect(t.s.partie.etat.exterieurs).toHaveLength(1);
    expect(contexte(t.s).actions.map((a) => a.id)).not.toContain('tourner');
    t.s.prendre({ genre: 'exterieur', type: 'grande_serre', modele: 0, fixe: true });
    let fantomes: number[] = [];
    t.glisser([[8.2, 9], [8.5, 9]], () => { fantomes = t.s.guides.marques.filter((m) => m.style === 'erreur').map((m) => m.points.length); });
    expect(fantomes).toContain(4);
  });
});

describe('grande serre de 6 × 3,6 m', () => {
  const poser = (x: number, y: number, piece = false) => {
    const t = piece ? avecPiece() : telephone();
    t.s.camera.recadrerTerrain(false);
    t.s.changerOutil('jardin');
    t.s.prendre({ genre: 'exterieur', type: 'grande_serre', modele: 0, fixe: true });
    t.toucher(x, y);
    t.s.prendre(null);
    return t;
  };
  it('au bord, elle rentre en entier dans le terrain', () => {
    const { s } = poser(0.6, 0.6);
    expect(s.partie.etat.exterieurs[0]).toMatchObject({ x: expect.closeTo(3, 5), y: expect.closeTo(1.8, 5) });
  });
  it('sur une maison ou à moitié dedans, elle est refusée', () => {
    for (const [x, y] of [[8.5, 9], [13, 9]] as const) {
      const { s } = poser(x, y, true);
      expect(s.partie.etat.exterieurs, `${x}`).toHaveLength(0);
      expect(s.message?.texte ?? 'maison').toMatch(/maison/);
    }
    expect(poser(14.3, 9, true).s.partie.etat.exterieurs).toHaveLength(1);
  });
  it('tourne au milieu, pas contre le bord ; se déplace, se duplique, s’annule', () => {
    const t = poser(9, 9);
    const angle = (): number => t.s.partie.etat.exterieurs[0]!.angle;
    appuyer(t.s, 'tourner');
    expect(angle()).toBeCloseTo(Math.PI / 2, 5);
    t.glisser([[9, 9], [9, 25]]);
    expect(t.s.partie.etat.exterieurs[0]!.y).toBeCloseTo(17, 1);
    t.s.annuler();
    t.s.annuler();
    expect(angle()).toBe(0);
    t.s.refaire();
    expect(angle()).toBeCloseTo(Math.PI / 2, 5);
    const bord = poser(9, 1);
    appuyer(bord.s, 'tourner');
    expect(bord.s.partie.etat.exterieurs[0]!.angle).toBe(0);
    expect(bord.s.message?.texte).toBe('Cet objet sort du terrain.');
  });
});

it('les bulles de pancarte laissent la place aux ronds d’une maison choisie', () => {
  const t = avecPiece();
  expect(t.s.affichage().etiquettes).toBe('jamais');
  t.s.selection.choisir(null);
  expect(t.s.affichage().etiquettes).toBeUndefined();
});

it('ce dont les règles attendent encore ne se montre ni dans les tiroirs, ni dans le catalogue du jeu', () => {
  const tiroirs = entrees.map((e) => e.id);
  const page = catalogue.sections.flatMap((s) => s.groupes).flatMap((g) => [...g.entrees, ...(g.rappels ?? [])]).map((e) => e.id);
  for (const id of ['meule_affuter', 'sechoir_herbes', 'crochets_cheminee', 'cave_voutee', 'fumoir']) {
    const montre = id === 'meule_affuter' ? OUTILS_BRANCHES : CULTURES_BRANCHEES;
    expect([id, tiroirs.includes(id), page.includes(id)]).toEqual([id, montre, montre]);
  }
  expect(tiroirs).toEqual(expect.arrayContaining(['babillard', 'lit_planches']));
});
