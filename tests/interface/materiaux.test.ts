import { direMorceau } from '../../src/jeu/interface/construire/vueLigne';
import { besoin } from '../../src/jeu/interface/outils/pinceau';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { IdRessource } from '../../src/donnees/ressources';
import type { EtatJeu } from '../../src/jeu/contrat';
import { abregerPhrase, compte, direAttente, direMateriau, infosMateriaux, lireMateriau, materiauxDe, tonDe } from '../../src/jeu/interface/materiaux';
import { brancherCarte, carteDe, nouvellePartieCarte } from '../../src/modele';
import { commencer, commencerRecolte } from '../../src/simulation';
import type { Contenu, Personne } from '../../src/simulation/contrat';
import { telephone } from './outils';

let base: EtatJeu;
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  const neuf = commencerRecolte(nouvellePartieCarte({ taille: 'moyenne', graine: 7 }));
  if (!neuf.ok) throw new Error(neuf.raison);
  const r = commencer(neuf.etat);
  if (!r.ok) throw new Error(r.raison);
  base = r.etat;
});
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const avec = (contenu: Contenu, plus: Partial<Personne> = {}): EtatJeu => {
  const s = base.simulation!;
  return { ...base, simulation: { ...s, stocks: s.stocks.map((x, i) => ({ ...x, contenu: i ? {} : contenu })), personnes: s.personnes.map((p, i) => ({ ...p, porte: {}, ...(i ? {} : plus) })) } };
};
const chantier = (...l: [IdRessource, number, number][]) => ({ id: 'puits', gens: 0, materiaux: l.map(([ressource, apporte, voulu]) => ({ ressource, voulu, apporte })) });
const lire = (e: EtatJeu, c: ReturnType<typeof chantier>) => materiauxDe(e, c).map((m) => [compte(m), direMateriau(m), tonDe(m), m.manque]);

describe('les matériaux d’un chantier', () => {
  it('sur place, en réserve, en partie seulement, ou nulle part', () => {
    const c = chantier(['pierre', 20, 20], ['bois', 2, 6], ['planches', 0, 5], ['paille', 1, 4]);
    expect(lire(avec({ bois: 9, planches: 2 }), c)).toEqual([
      ['20/20', 'sur place', 'bon', 0], ['2/6', 'en réserve', 'attente', 0], ['0/5', 'il en manque 3', 'manque', 3], ['1/4', 'il en manque 3', 'manque', 3],
    ]);
  });
  it('la voix dit le compte entier, et ce qui manque', () => {
    expect(materiauxDe(avec({ bois: 9 }), chantier(['pierre', 20, 20], ['bois', 2, 6], ['fer', 0, 1])).map(lireMateriau)).toEqual(['Pierre : 20, sur place', 'Bois : 2 sur 6, en réserve', 'Fer : 0 sur 1, il en manque 1']);
  });
  it('la ligne au-dessus de la barre aussi dit ce que l’on a, ce qu’il faut et ce qui manque', () => {
    const m = besoin(avec({ bois: 12 }), 'bois', 35);
    expect(m).toMatchObject({ texte: '12\u00a0/\u00a035', ton: 'manque', la: 12, faut: 35 });
    expect(direMorceau(m)).toBe('Bois : 12 sur 35, il en manque 23');
    expect(besoin(avec({ bois: 40 }), 'bois', 35)).toEqual({ texte: '35', ressource: 'bois' });
  });
  it('en route dès que quelqu’un s’en charge pour ce chantier, pas pour un autre', () => {
    const porter = (cle: string): Partial<Personne> => ({ porte: { pierre: 4 }, activite: { genre: 'porter', etape: 'livrer', cle, ressource: 'pierre' } });
    expect(lire(avec({}, porter('a:puits')), chantier(['pierre', 6, 10]))).toEqual([['6/10', 'en route', 'attente', 0]]);
    expect(lire(avec({}, porter('a:autre')), chantier(['pierre', 6, 10]))).toEqual([['6/10', 'en réserve', 'attente', 0]]);
  });
  it('arrondit sans mentir : un bout de bûche manque encore', () => {
    expect(lire(avec({}), chantier(['bois', 5.7, 6]))).toEqual([['5/6', 'il en manque 1', 'manque', 1]]);
    expect(lire(avec({}), chantier(['bois', 5.4, 5.4]))).toEqual([['6/6', 'sur place', 'bon', 0]]);
  });
  it('la phrase dit combien, et la piste que le jeu connaît ; rien quand rien ne manque', () => {
    const dire = (e: EtatJeu, c: ReturnType<typeof chantier>, raison?: string) => direAttente(e, { ...c, ...(raison && { raison }) }, materiauxDe(e, c));
    expect(dire(avec({ pierre: 9 }), chantier(['pierre', 6, 10]))).toBeNull();
    expect(dire(avec({}), chantier(['pierre', 6, 10]))).toEqual({ phrase: 'Il manque 4 blocs de pierre : casse un rocher ou ramasse des pierres.', court: 'Il manque 4 blocs de pierre : casse un rocher.' });
    expect(dire(avec({}), chantier(['pierre', 6, 10], ['bois', 0, 6]))!.court).toBe('Il manque 4 blocs de pierre et 6 bûches. Pierre : casse un rocher. Bois : abats un arbre.');
    // Trois choses à trouver : toutes nommées, et pas seulement le rocher.
    expect(dire(avec({}), chantier(['pierre', 0, 5], ['planches', 0, 6], ['fer', 0, 1]))!.court).toBe('Il manque 5 blocs de pierre, 6 planches et 1 barre de fer. Pierre : casse un rocher. Planches : abats un arbre, il les scie lui-même.');
    expect(dire(avec({}), chantier(['planches', 0, 3]))!.court).toBe('Il manque 3 planches : abats un arbre, il les scie lui-même.');
    // Une autre raison de la simulation passe devant.
    expect(dire(avec({}), chantier(['pierre', 6, 10]), 'Il faut un maçon pour cet ouvrage : engage-en un, ou prends sa leçon.')!.court).toBe('Il faut un maçon pour cet ouvrage : engage-en un.');
  });
  it('« Détails » a les mêmes nombres et les mêmes mots', () => {
    expect(infosMateriaux(materiauxDe(avec({ bois: 9 }), chantier(['bois', 2, 6])))).toEqual([{ texte: '6 bûches', ressource: 'bois', etat: '2/6, en réserve', ton: 'attente' }]);
  });
  it('abrège à la première piste', () => {
    expect(abregerPhrase('Il faut un toit.')).toBe('Il faut un toit.');
    expect(abregerPhrase('Le bois est gardé pour ton feu : abats un arbre, ou mets cet ouvrage en priorité.')).toBe('Le bois est gardé pour ton feu : abats un arbre.');
  });
});

describe('le petit menu d’un chantier', () => {
  const ouvrir = (contenu: Contenu) => {
    const t = telephone(avec({ ...contenu }));
    const { x, y } = carteDe(base)!.depart;
    const p = { x: x + 14, y: y + 14 };
    t.s.changerOnglet('jardin');
    t.s.prendre({ genre: 'exterieur', type: 'hutte_branches', modele: 0 });
    Object.assign(t.s.camera.vue, { cx: p.x, cy: p.y, echelle: 20 });
    t.toucher(p.x, p.y);
    t.s.terminer();
    t.s.changerOutil('agir');
    t.s.toucherLong(t.px(p.x, p.y));
    return t.s;
  };
  it('a ses matériaux en cases, sans phrase pour ce qui manque ; ses actions n’ont que leur nom', () => {
    const { roulette: riche } = ouvrir({ bois: 40 });
    expect([riche.materiaux.map(compte), riche.retient]).toEqual([['0/8'], '']);
    expect(riche.place.suite).toBe(58 + 8);
    const { roulette: pauvre } = ouvrir({});
    // Ce qui manque se lit dans la case ; la phrase reste dans « Détails ».
    expect([pauvre.materiaux[0]!.manque, pauvre.retient]).toEqual([8, '']);
    expect(pauvre.dits).toHaveLength(1);
    expect(pauvre.place.suite).toBe(58 + 8);
    expect(pauvre.place.l).toBe(236);
  });
  it('les matériaux ne se touchent pas ; les boutons gardent leur place', () => {
    const s = ouvrir({});
    const { x, y, tete, suite } = s.roulette.place;
    const doigt = (p: { x: number; y: number }): number => { const g = s.roulette.geste({ x: 0, y: 0 }); g.bouger!(p); return s.roulette.index; };
    expect(doigt({ x: x + 190, y: y + tete - suite + 8 })).toBe(-1);
    expect(doigt({ x: x + 20, y: y + tete + 10 })).toBe(0);
  });
});
