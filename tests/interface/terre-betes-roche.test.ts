import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { contexte } from '../../src/jeu/interface/actions';
import { ponter } from '../../src/jeu/interface/creux';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { deplacerOrdre, lireFile } from '../../src/jeu/interface/file';
import { raisonClaire } from '../../src/jeu/interface/raisons';
import { allumer } from '../../src/jeu/interface/morceaux';
import { bref, lireRoyaume } from '../../src/jeu/interface/royaume/donnees';
import { sansCaravane } from '../../src/jeu/interface/royaume/exemple';
import { brancherCarte, carteDe, nouvellePartieCarte } from '../../src/modele';
import { ID_JOUEUR, actionsRoche, attelage, commencer, faisable, ordonner } from '../../src/simulation';
import { telephone } from './outils';

let base: EtatJeu;
let o: { x: number; y: number };
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  const r = commencer(nouvellePartieCarte({ taille: 'petite', graine: 7 }));
  if (!r.ok) throw new Error(r.raison);
  base = allumer(sansCaravane(r.etat), true);
  o = { x: Math.floor(carteDe(base)!.depart.x) + 24, y: Math.floor(carteDe(base)!.depart.y) + 24 };
});
const pays = (e = base): ReturnType<typeof telephone> => {
  const t = telephone(e);
  Object.assign(t.s.camera.vue, { cx: o.x + 3, cy: o.y + 3, echelle: 24 });
  return t;
};
const boutons = (t: ReturnType<typeof pays>): string[] => contexte(t.s).actions.map((a) => a.libelle);

describe('creuser et combler', () => {
  const tracer = (t: ReturnType<typeof pays>): void => {
    t.s.prendreTerre('creuser');
    t.glisser([[o.x + 0.5, o.y + 0.5], [o.x + 5.5, o.y + 0.5]]);
  };
  it('la barre du pinceau : annuler, la largeur, la gomme, et ce que l’on fait', () => {
    const t = pays();
    t.s.prendreTerre('creuser');
    expect(boutons(t)).toEqual(['Renoncer', '2\u00a0m', 'Gomme', 'Creuser']);
    expect(contexte(t.s).actions.at(-1)!.inactif).toBe(true);
    t.s.revenir();
    expect([t.s.outil, t.s.tiroir, t.s.construire.section]).toEqual(['jardin', 'construire', 'terrain']);
    t.s.prendreTerre('agrandir');
    expect(boutons(t)).toEqual(['Renoncer', expect.stringMatching(/m$/), 'Gomme', 'Acheter']);
    t.s.prendreTerre('remblayer');
    expect(boutons(t).at(-1)).toBe('Combler');
  });
  it('un fossé tracé : le bandeau le dit, Valider ouvre un tracé, son petit menu l’efface', () => {
    const t = pays();
    tracer(t);
    expect(t.s.pinceau.apercu.resume).toMatch(/^Fossé : \d+.m²/);
    expect(new Set(t.s.pinceau.apercu.acceptees.map((c) => c.y)).size).toBe(2);
    t.s.validerPinceau();
    const { projets } = t.s.partie.etat.simulation!.terrassement!;
    expect(projets).toHaveLength(1);
    const c = projets[0]!.cases[0]!;
    t.s.changerOutil('agir');
    expect(t.s.recolte.sous({ x: c.x + 0.5, y: c.y + 0.5 }, 12)).toHaveProperty('point');
    const f = ficheDe(t.s.partie.etat, { point: { x: c.x + 0.5, y: c.y + 0.5 } })!;
    expect(f.titre).toMatch(/Canal|Fossé/);
    expect(f.lignes.map((l) => l.id)).toEqual(expect.arrayContaining(['creuser', 'effacer']));
    t.s.recolte.derouler({ point: { x: c.x + 0.5, y: c.y + 0.5 } }, o, { x: 200, y: 400 }, false);
    t.s.roulette.lancer('effacer');
    expect(t.s.partie.etat.simulation!.terrassement!.projets).toHaveLength(0);
  });
  it('la gomme efface un tracé déjà validé', () => {
    const t = pays();
    tracer(t);
    t.s.validerPinceau();
    t.s.prendreTerre('creuser');
    t.s.pinceau.gomme = true;
    t.glisser([[o.x + 0.5, o.y + 0.5], [o.x + 5.5, o.y + 0.5]]);
    expect(t.s.partie.etat.simulation!.terrassement!.projets).toHaveLength(0);
  });
  it('on ne bâtit pas sur un fossé ; un sol par-dessus demande son pont', () => {
    const s = base.simulation!;
    const fosses = Array.from({ length: 6 }, (_, i) => ({ x: o.x + 3, y: o.y + i, depuis: s.pas }));
    const e = { ...base, simulation: { ...s, terrassement: { ...s.terrassement!, fosses } } } as EtatJeu;
    expect(ficheDe(e, { point: { x: o.x + 3.5, y: o.y + 1.5 } })?.titre).toBe('Fossé');
    const t = pays(e);
    t.s.changerOutil('jardin');
    t.s.prendre({ genre: 'exterieur', type: 'hutte_branches', modele: 0, fixe: true });
    t.toucher(o.x + 3.5, o.y + 2);
    expect(t.s.partie.etat.exterieurs).toHaveLength(base.exterieurs.length);
    expect(ponter(e, { x: o.x, y: o.y + 2 }, { x: o.x + 7, y: o.y + 2 }, 'terre_battue', 2)).not.toBeNull();
    expect(ponter(e, { x: o.x, y: o.y + 9 }, { x: o.x + 7, y: o.y + 9 }, 'terre_battue', 2)).toBeNull();
  });
});

describe('l’âne et la charrette', () => {
  it('la bête se touche ; l’attacher ailleurs attend un toucher sur la carte', () => {
    const t = pays();
    t.s.changerOutil('agir');
    const b = attelage(base)!.betes[0]!;
    expect(t.s.recolte.sous(b, 12)).toEqual({ beteId: b.id });
    const f = ficheDe(base, { beteId: b.id })!;
    expect(f.titre).toBe(b.nom);
    expect(f.lignes.map((l) => l.id)).toEqual(expect.arrayContaining(['ventre', 'forces', 'bete-attacher', 'bete-abri', 'bete-foin', 'araire']));
    t.s.recolte.derouler({ beteId: b.id }, b, { x: 200, y: 400 }, false);
    t.s.roulette.lancer('bete-attacher');
    expect(t.s.recolte.pointage?.texte).toMatch(/Touche/);
    expect(t.s.revenir()).toBe(true);
    expect(t.s.recolte.pointage).toBeNull();
  });
  it('la charrette ne roule que par un ordre, qui a son nom dans la file', () => {
    const c = attelage(base)!.charrettes[0];
    expect(c).toBeTruthy();
    const f = ficheDe(base, { charretteId: c!.id })!;
    expect(f.lignes.map((l) => l.id)).toEqual(expect.arrayContaining(['conduire', 'charger', 'charger-la']));
    const r = ordonner(base, ID_JOUEUR, { genre: 'conduire', point: { x: c!.x + 6, y: c!.y } });
    if (!r.ok) throw new Error(r.raison);
    const l = lireFile(r.etat)!;
    expect([l.maintenant.suivi, ...l.ensuite].map((x) => x?.nom)).toContain('Conduire la charrette');
    const deux = ordonner(r.etat, ID_JOUEUR, { genre: 'aller', vers: o }, { file: true });
    if (!deux.ok) throw new Error(deux.raison);
    expect(deplacerOrdre(deux.etat, deux.etat.simulation!.personnes[0]!.ordres[1]!.id, -1).ok).toBe(true);
  });
  it('la page Réserves les montre', () => {
    expect(lireRoyaume(base)!.betes.map((b) => b.nom)).toContain('Charrette');
  });
});

it('la montagne : sonder est un ordre, ouvrir une mine rouvre le pinceau', () => {
  const { depart } = carteDe(base)!;
  let p: { x: number; y: number } | null = null;
  for (let r = 10; r < 200 && !p; r += 3) for (let k = 0; k < 48; k++) {
    const q = { x: depart.x + Math.cos((k * Math.PI) / 24) * r, y: depart.y + Math.sin((k * Math.PI) / 24) * r };
    if (actionsRoche(base, q).some((a) => a.id === 'galerie' && a.possible)) { p = q; break; }
  }
  expect(p).toBeTruthy();
  const t = pays();
  t.s.changerOutil('agir');
  expect(ficheDe(base, { roche: p! })!.lignes.map((l) => l.id)).toEqual(['roche-prospecter', 'roche-galerie', 'roche-carriere', 'roche-salle']);
  t.s.recolte.derouler({ roche: p! }, p!, { x: 200, y: 400 }, false);
  t.s.roulette.lancer('roche-galerie');
  expect([t.s.outil, t.s.pinceau.travail, t.s.pinceau.largeur]).toEqual(['terrain', 'galerie', 1]);
});

it('une grande fortune tient dans la barre du haut', () => {
  expect([12, 99_999, 120_500, 999_999, 1_000_000, 2_250_000].map((n) => bref(n).replace(/\s/g, ' '))).toEqual(['12', '99 999', '120 k', '999 k', '1 M', '2,2 M']);
});

describe('jamais plus de cinq boutons', () => {
  const peindre = (t: ReturnType<typeof pays>): void => t.glisser([[o.x + 0.5, o.y + 0.5], [o.x + 5.5, o.y + 0.5]]);
  it.each<[string, (t: ReturnType<typeof pays>) => void, string]>([
    ['Mur', (t) => t.s.prendreMur(), 'batir'],
    ['Mon terrain', (t) => t.s.prendreTerre('agrandir'), 'valider-zone'],
    ['Placer', (t) => t.s.placer({ genre: 'exterieur', type: 'chene', modele: 0 }), 'batir'],
    ['Pont', (t) => t.s.prendrePont('bois'), 'largeur-pont'],
    ['Sol à peindre', (t) => t.s.prendreSol('gravier'), 'gommer'],
    ['Sol, remplir', (t) => { t.s.prendreSol('gravier'); t.s.choisirTravailSol('remplir'); }, 'remplir'],
    ['Creuser, avec Valider', (t) => { t.s.prendreTerre('creuser'); peindre(t); }, 'valider-zone'],
    ['Mine, avec Valider', (t) => { t.s.prendreTerre('galerie'); peindre(t); t.s.pinceau.apercu = { ...t.s.pinceau.apercu, possible: true }; }, 'valider-zone'],
  ])('%s', (_nom, mener, visible) => {
    const t = pays();
    mener(t);
    const { actions } = contexte(t.s);
    expect(actions.length).toBeLessThanOrEqual(5);
    // Annuler à gauche, ce qui valide en rouge à droite.
    expect(actions.map((a) => a.id)).toContain(visible);
    expect([actions[0]!.id, actions.at(-1)!.principal]).toEqual(['annuler-ouvrage', true]);
  });
});

it('l’entrée d’une mine a son menu : continuer, y aller', () => {
  const c = { x: o.x, y: o.y, forme: 'galerie' as const, gisements: [] };
  const e = { ...base, simulation: { ...base.simulation!, montagne: { ...base.simulation!.montagne!, creusees: [c] } } } as unknown as EtatJeu;
  const t = pays(e);
  t.s.changerOutil('agir');
  expect(t.s.recolte.sous({ x: o.x + 0.5, y: o.y + 0.5 }, 12)).toHaveProperty('roche');
  const f = ficheDe(e, { roche: { x: o.x + 0.5, y: o.y + 0.5 } })!;
  expect([f.titre, ...f.lignes.map((l) => l.id)]).toEqual(['Mine', 'creuser', 'roche-suite', 'effondrer', 'ici']);
  // Sans les étages, le menu d'avant.
  const { filons: _filons, ...roche } = e.simulation!.montagne!;
  const avant = ficheDe({ ...e, simulation: { ...e.simulation!, montagne: roche } } as EtatJeu, { roche: { x: o.x + 0.5, y: o.y + 0.5 } })!;
  expect([avant.titre, ...avant.lignes.map((l) => l.id)]).toEqual(['Mine', 'roche-galerie', 'ici']);
});

it('sans modèle plus simple, on dit qui manque et ce que coûte sa leçon', () => {
  const { possible, raison } = faisable(base, { genre: 'exterieur', type: 'fumoir' });
  expect(possible).toBe(false);
  expect(raisonClaire(base, raison!)).toBe('Il faut un charpentier pour cet ouvrage : engage-en un, ou prends sa leçon (36 pièces).');
  expect(raisonClaire(base, 'Autre chose.')).toBe('Autre chose.');
});

it('ouvrir une page ferme le petit menu', () => {
  const t = pays();
  t.s.changerOutil('agir');
  t.s.recolte.derouler({ point: o }, o, { x: 200, y: 400 }, true);
  expect(t.s.roulette.ouverte).toBe(true);
  t.s.ouvrir(null);
  expect(t.s.roulette.ouverte).toBe(false);
});
