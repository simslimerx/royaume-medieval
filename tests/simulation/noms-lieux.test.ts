import { describe, expect, it } from 'vitest';
import { carre, lieux } from '../../src/jeu/banc/lieux';
import type { EtatJeu } from '../../src/jeu/contrat';
import { domaine, familles, jusqua, quandIlsAttendent } from '../../src/jeu/banc/domaine';
import { avecSim, regler as reglerEnclos } from '../../src/jeu/banc/ferme';
import { unVillage } from '../../src/jeu/banc/village';
import { allumer } from '../../src/jeu/interface/morceaux';
import { Partie } from '../../src/jeu/interface/magasin';
import { lireRoyaume } from '../../src/jeu/interface/royaume/donnees';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { ecarts } from './comptes';
import { brancher, ok, refus } from './joueur';

brancher();
S.lecturesSeveres(true);
const L = lieux();
const p = (x: number, y: number): { x: number; y: number } => ({ x: L.o.x + x, y: L.o.y + y });
const id = (cle: string): string => cle.slice(cle.indexOf('/') + 1);
const nom = (e: EtatJeu, cle: string): string => S.nomDuLieu(e, cle);
/** Comme dans le jeu : un geste du joueur passe par `Partie`. */
const demolir = (e: EtatJeu, cle: string): Partie => { const q = new Partie(e); q.valider(ok(M.supprimerMaison(q.etat, id(cle))).etat); return q; };
const relu = (e: EtatJeu): EtatJeu => { const r = M.deserialiser(M.serialiser(e)); if (!r.ok) throw new Error(r.raison); return r.etat; };

describe('le numéro d’un lieu (défaut 1, décisions 5 et 19)', () => {
  it('se compte par sorte, et le même se lit partout', () => {
    expect([L.halle1, L.halle2, L.maison1, L.maison2].map((c) => nom(L.e, c))).toEqual(['Halle 1', 'Halle 2', 'Maison 1', 'Maison 2']);
    // Réserves, Maisons, Quantités à garder : une seule fonction.
    expect(S.reserves(L.e).map((x) => x.nom)).toContain('Halle 1');
    expect(S.lireEntrepots(L.e).map((x) => x.nom)).toContain('Halle 1');
    expect(lireRoyaume(L.e)!.logements.map((x) => x.nom)).toEqual(['Maison 1', 'Maison 2']);
  });
  it('ne paraît pas quand un lieu est seul de sa sorte, ni sur le lieu lui-même', () => {
    expect([L.four, L.enclos, L.champ, L.zone].map((c) => nom(L.e, c))).toEqual(['Four du village', 'Enclos', 'Champ de blé', 'Zone commune']);
    expect([L.halle1, L.maison2].map((c) => S.nomSurPlace(L.e, c))).toEqual(['Halle', 'Maison']);
    expect(S.leLieu(L.e, L.halle2)).toBe('la halle 2');
    expect(S.leLieu(L.e, L.enclos)).toBe('l’enclos');
  });
  it('un lieu démoli ne change pas celui des autres, et « Annuler » rend tout', () => {
    const q = demolir(L.e, L.halle1);
    expect(nom(q.etat, L.halle2)).toBe('Halle 2');
    expect(nom(relu(S.avancer(q.etat, 10)), L.halle2)).toBe('Halle 2');
    q.annuler();
    expect([nom(q.etat, L.halle1), nom(q.etat, L.halle2)]).toEqual(['Halle 1', 'Halle 2']);
    q.refaire();
    expect(nom(q.etat, L.halle2)).toBe('Halle 2');
  });
  it('le numéro du dernier démoli ne ressert pas', () => {
    const q = demolir(L.e, L.halle2);
    expect(nom(q.etat, L.halle1)).toBe('Halle 1');
    let e = q.etat;
    const c = [p(30, 4), p(38, 4), p(38, 10), p(30, 10), p(30, 4)];
    for (let i = 1; i < c.length; i++) e = ok(M.poserMur(e, c[i - 1]!, c[i]!, { genre: 'poteaux' })).etat;
    expect(nom(e, S.cleMaison(M.pieceSous(e, p(34, 7))!.maison.id))).toBe('Halle 3');
  });
  it('un champ, une zone, un enclos retirés non plus', () => {
    let e = ok(S.creerChamp(L.e, carre(p(4, 28), 6, 5), 'legumes')).etat;
    const second = `champ/${e.simulation!.parcelles.at(-1)!.id}`;
    expect([nom(e, L.champ), nom(e, second)]).toEqual(['Champ de blé 1', 'Champ de légumes 2']);
    e = ok(S.supprimerChamp(e, id(L.champ))).etat;
    expect(nom(e, second)).toBe('Champ de légumes 2');
    e = ok(S.creerZoneCommune(e, { ...p(48, 24), l: 6, h: 6 })).etat;
    expect(nom(e, 'zone/zone-2')).toBe('Zone commune 2');
    e = ok(S.retirerZoneCommune(e, 'zone-2')).etat;
    // Défaut 6 : l'identifiant ne ressert pas non plus.
    e = relu(ok(S.creerZoneCommune(e, { ...p(48, 24), l: 6, h: 6 })).etat);
    expect(e.simulation!.familles!.village!.zones!.map((z) => z.id)).toEqual(['zone-1', 'zone-3']);
    expect(nom(e, 'zone/zone-3')).toBe('Zone commune 3');
  });
  it('tant que rien ne s’en va, la partie ne retient rien de plus', () => {
    expect(L.e.simulation!.lieux).toBeUndefined();
    expect(S.avancer(L.e, 30).simulation!.lieux).toBeUndefined();
  });
  it('seul de sa sorte, il s’en va sans laisser de numéro', () => {
    const q = new Partie(L.e);
    q.valider(ok(M.supprimerExterieur(q.etat, id(L.four))).etat);
    expect(q.etat.simulation!.lieux).toBeUndefined();
  });
});

const planter = (e: EtatJeu, x: number, y: number, type = 'pancarte_piquet', texte?: string): { e: EtatJeu; id: string } => { const r = ok(M.poserExterieur(e, { type, point: p(x, y), ...(texte && { texte }) })).etat; return { e: r, id: r.exterieurs.at(-1)!.id }; };
const lieuEn = (x: number, y: number, type?: string): string | undefined => { const r = planter(L.e, x, y, type); return S.lieuDeLaPancarte(r.e, r.id); };

describe('à quel lieu est une pancarte (décisions 8, 16, 20)', () => {
  it.each([
    ['devant une halle, sur ses poteaux', 'halle1', 9, 11.7], ['sous la halle, contre un côté', 'halle1', 9, 10.4], ['devant un mur de la maison', 'maison1', 18, 19.7],
    ['dans l’enclos', 'enclos', 40, 30], ['contre la clôture, dehors', 'enclos', 40, 23.3], ['dans le champ', 'champ', 7.5, 21.5], ['au bord du champ', 'champ', 12.7, 21], ['dans la zone', 'zone', 20, 28], ['à côté du four', 'four', 48.4, 7],
  ] as const)('%s', (_, lieu, x, y) => expect(lieuEn(x, y)).toBe(L[lieu]));
  it.each([['une halle', 9, 13], ['une maison', 20, 21], ['un enclos', 40, 21.8], ['un champ', 14.4, 21], ['un four', 50.5, 7], ['une zone', 20, 33]] as const)('trop loin d’%s, elle n’est à rien', (_, x, y) => expect(lieuEn(x, y)).toBeUndefined());
  it('toutes celles qui portent un texte', () => {
    for (const type of ['pancarte_poteaux', 'ardoise_chevalet', 'pierre_gravee', 'plaque_bronze'].filter((t) => M.porteUnNom(t))) expect(lieuEn(9, 12.1, type), type).toBe(L.halle1);
    expect([M.porteUnNom('pancarte_piquet'), M.porteUnNom('enseigne'), M.porteUnNom('puits')]).toEqual([true, false, false]);
  });
  it('un atelier sous une halle ou dans une maison n’est pas un lieu : c’est le bâtiment', () => {
    const e = ok(M.poserExterieur(L.e, { type: 'meule_affuter', point: p(34, 7) })).etat;
    expect(S.lieuxDe(e).has(`objet/${e.exterieurs.at(-1)!.id}`)).toBe(false);
  });
  it('un lieu, une pancarte : la seconde reste un texte libre', () => {
    const un = planter(L.e, 9, 11.7);
    const deux = planter(un.e, 6, 11.7);
    expect([S.pancarteDuLieu(deux.e, L.halle1), S.lieuDeLaPancarte(deux.e, deux.id)]).toEqual([un.id, undefined]);
    // La première enlevée, la seconde prend sa place.
    expect(S.pancarteDuLieu(ok(M.supprimerExterieur(deux.e, un.id)).etat, L.halle1)).toBe(deux.id);
  });
  it('à portée de plusieurs lieux, le jeu demande, et la réponse se garde', () => {
    // Une zone commune qui passe devant la halle 2.
    const e = ok(S.creerZoneCommune(L.e, { ...p(30, 10), l: 6, h: 4 })).etat;
    const r = planter(e, 33, 10.8);
    expect([S.lieuDeLaPancarte(r.e, r.id), S.lieuxPossibles(r.e, r.id)]).toEqual([undefined, [L.halle2, 'zone/zone-2']]);
    const dit = ok(S.rattacherPancarte(r.e, r.id, 'zone/zone-2')).etat;
    expect([S.lieuDeLaPancarte(dit, r.id), S.lieuxPossibles(dit, r.id)]).toEqual(['zone/zone-2', []]);
    expect(S.lieuDeLaPancarte(relu(S.avancer(dit, 30)), r.id)).toBe('zone/zone-2');
    // Un lieu qui a déjà la sienne n'est plus proposé.
    expect(S.lieuDeLaPancarte(planter(dit, 35, 10.8).e, planter(dit, 35, 10.8).id)).toBe(L.halle2);
    expect(S.rattacherPancarte(r.e, r.id, L.champ)).toMatchObject({ ok: false });
  });
  it('dite d’un lieu, elle le reste quand un autre vient l’entourer', () => {
    const r = planter(L.e, 33, 10.8);
    const e = ok(S.creerZoneCommune(ok(S.rattacherPancarte(r.e, r.id, L.halle2)).etat, { ...p(30, 10), l: 6, h: 4 })).etat;
    expect(S.lieuDeLaPancarte(e, r.id)).toBe(L.halle2);
  });
  it('une famille sur sa terre a la sienne dès le premier jour, loin de ses murs', () => {
    const e = unVillage();
    const f = e.simulation!.familles!.familles[0]!;
    expect(S.lieuDeLaPancarte(e, `${f.id}/pancarte`)).toBe(S.cleMaison(f.maison!.id));
    expect(nom(e, S.cleMaison(f.maison!.id))).toBe(`Maison des ${f.nom}`);
  });
  it('plantée dans un champ, elle prend sa case, comme tout objet ; le champ garde sa pancarte et son nom', () => {
    const r = planter(L.e, 7.5, 21.5);
    const champ = (e: EtatJeu): S.Parcelle => e.simulation!.parcelles.find((x) => x.id === id(L.champ))!;
    const e = S.avancer({ ...ok(S.nommerLieu(r.e, L.champ, 'Le Grand Potager')).etat, simulation: { ...ok(S.nommerLieu(r.e, L.champ, 'Le Grand Potager')).etat.simulation!, faits: [...r.e.simulation!.faits!, { id: r.id, genre: 'exterieur', type: 'pancarte_piquet', ...p(7.5, 21.5), qualite: 1 }] } }, 2);
    expect(champ(e).cases).toHaveLength(47);
    expect(nom(e, L.champ)).toBe('Le Grand Potager');
  });
  it('elle suit la halle que l’on déplace, tourne ou étire ; une enseigne veut toujours un vrai mur', () => {
    const r = planter(L.e, 9, 11.7);
    const h = id(L.halle1);
    for (const g of [M.deplacerMaison(r.e, h, { x: 2, y: 1 }), M.tournerMaison(r.e, h, Math.PI / 2)]) expect(S.lieuDeLaPancarte(ok(g).etat, r.id)).toBe(L.halle1);
    expect(M.poserExterieur(L.e, { type: 'enseigne', point: p(9, 11.2) }).ok).toBe(false);
  });
});

/** Une pancarte devant ce lieu, et ce nom dessus. */
const PLACES: Record<string, [number, number]> = { halle1: [9, 11.7], halle2: [34, 10.7], maison1: [18, 19.7], maison2: [32, 19.7], four: [48.4, 7], enclos: [36, 30], champ: [7.5, 21.5], zone: [20, 28] };
type Cle = Exclude<keyof typeof L, 'e' | 'o'>;
const nommer = (e: EtatJeu, quoi: Cle, texte: string): EtatJeu => ok(S.nommerLieu(planter(e, ...PLACES[quoi]!).e, L[quoi], texte)).etat;
const pancarte = (e: EtatJeu, cle: string): string => S.pancarteDuLieu(e, cle)!;

describe('nommer (décisions 3, 8, 9, 14)', () => {
  it('pas de pancarte, pas de nom', () => {
    for (const k of Object.keys(PLACES) as Cle[]) expect(refus(S.nommerLieu(L.e, L[k], 'Un nom')), k).toBe('Pose d’abord une pancarte : sans elle, ce lieu n’a pas de nom.');
  });
  it('chaque sorte de lieu se nomme, et le nom se lit partout, dès la pose', () => {
    for (const k of Object.keys(PLACES) as Cle[]) {
      const e = nommer(L.e, k, '  La   Belle Affaire ');
      expect([nom(e, L[k]), S.nomSurPlace(e, L[k])], k).toEqual(['La Belle Affaire', 'La Belle Affaire']);
      expect(e.exterieurs.find((x) => x.id === pancarte(e, L[k]))!.texte).toBe('La Belle Affaire');
      expect(relu(e).simulation!.lieux).toEqual(e.simulation!.lieux);
    }
    const e = nommer(nommer(L.e, 'halle1', 'La Grande Halle'), 'enclos', 'Le Clos des Moutons');
    expect(S.reserves(e).map((x) => x.nom)).toContain('La Grande Halle');
    expect(S.lireElevage(e)!.enclos[0]!.nom).toBe('Le Clos des Moutons');
    expect(nom(e, L.halle2)).toBe('Halle 2');
  });
  it('vingt-quatre lettres au plus, sans blancs inutiles', () => {
    expect(nom(nommer(L.e, 'halle1', 'La Halle du Vieux Chemin de Pierre'), L.halle1)).toBe('La Halle du Vieux Chemin');
  });
  it('le même nom est permis : le jeu ajoute « 2 », et le dit avant', () => {
    const e = nommer(L.e, 'halle2', 'La Grande Halle');
    expect(S.essayerNom(e, L.halle1, 'la grande halle')).toEqual({ nom: 'la grande halle 2', pris: 'Halle 2' });
    expect(S.essayerNom(e, L.halle2, 'La Grande Halle')).toEqual({ nom: 'La Grande Halle' });
    const deux = nommer(e, 'halle1', 'La Grande Halle');
    expect([nom(deux, L.halle1), nom(deux, L.halle2)]).toEqual(['La Grande Halle 2', 'La Grande Halle']);
    // « Halle 2 » est à l'autre, même sans nom.
    expect(S.essayerNom(L.e, L.halle1, 'Halle 2')).toEqual({ nom: 'Halle 2 2', pris: '' });
  });
  it('un numéro déjà pris comme nom se saute, et ne revient pas quand ce nom s’en va', () => {
    const e = nommer(L.e, 'halle1', 'Halle 3');
    const q = new Partie(e);
    q.valider(ok(M.dupliquerMaison(e, id(L.halle2), { x: -14, y: 0 })).etat);
    const trois = S.cleMaison(q.etat.maisons.at(-1)!.id);
    expect([L.halle1, L.halle2, trois].map((c) => nom(q.etat, c))).toEqual(['Halle 3', 'Halle 2', 'Halle 4']);
    q.vivre(ok(S.nommerLieu(q.etat, L.halle1, '')).etat);
    expect([L.halle1, L.halle2, trois].map((c) => nom(q.etat, c))).toEqual(['Halle 1', 'Halle 2', 'Halle 4']);
    expect(nom(relu(q.etat), trois)).toBe('Halle 4');
  });
  it('un nom ne change jamais le numéro d’un autre lieu', () => {
    const e = nommer(L.e, 'halle1', 'Le Vieux Bois');
    expect(S.essayerNom(e, L.halle2, 'Halle 1')).toEqual({ nom: 'Halle 1 2', pris: 'Halle 1' });
    const deux = ok(S.creerChamp(L.e, carre(p(4, 27), 6, 4), 'legumes'));
    const [a, b] = [L.champ, `champ/${deux.parcelleId}`];
    const avant = [S.sorteDuLieu(deux.etat, a), S.sorteDuLieu(deux.etat, b)];
    const f = nommer(deux.etat, 'halle1', 'Champ 2');
    expect([S.sorteDuLieu(f, a), S.sorteDuLieu(f, b)]).toEqual(avant);
  });
  it('vide : le nom s’en va, la pancarte reste', () => {
    const e = nommer(L.e, 'halle1', 'La Grande Halle');
    const r = ok(S.nommerLieu(e, L.halle1, '   '));
    expect([r.avis, nom(r.etat, L.halle1), S.nomSurPlace(r.etat, L.halle1), pancarte(r.etat, L.halle1)]).toEqual(['Plus de nom : on lit de nouveau « Halle ».', 'Halle 1', 'Halle', pancarte(e, L.halle1)]);
  });
  it('dans une phrase, le petit mot s’accorde', () => {
    const dire = (t: string): string => S.aCeLieu(nommer(L.e, 'halle1', t), L.halle1);
    expect(['La Grande Halle', 'Le Vieux Logis', 'Les Tilleuls', 'L’Aire', 'Bellevue', 'Lapinière'].map(dire)).toEqual([' à la Grande Halle', ' au Vieux Logis', ' aux Tilleuls', ' à l’Aire', ' : Bellevue', ' : Lapinière']);
    expect([L.halle1, L.four, L.enclos, L.champ].map((c) => S.aCeLieu(L.e, c))).toEqual([' à la halle 1', ' au four du village', ' à l’enclos', ' au champ de blé']);
  });
  it('une pancarte déjà écrite ne nomme rien d’office (décision 12)', () => {
    const r = planter(L.e, 9, 11.7, 'pancarte_piquet', 'Attention au chien');
    expect([S.nomDonne(r.e, L.halle1), nom(r.e, L.halle1)]).toEqual([undefined, 'Halle 1']);
  });
});

describe('effacer (décisions 9 et 17)', () => {
  const e = nommer(L.e, 'halle1', 'La Grande Halle');
  const perdus = (a: EtatJeu, b: EtatJeu): [string, boolean][] => S.nomsPerdus(a, b).map((x) => [x.nom, x.partie]);
  it('enlever la pancarte efface le nom ; « Annuler » le rend ; une autre ne le ramène pas', () => {
    const q = new Partie(e);
    const sans = ok(M.supprimerExterieur(e, pancarte(e, L.halle1))).etat;
    expect(perdus(e, sans)).toEqual([['La Grande Halle', true]]);
    q.valider(sans);
    expect(nom(q.etat, L.halle1)).toBe('Halle 1');
    expect('lieux' in q.etat.simulation!).toBe('lieux' in L.e.simulation!);
    expect(S.nomDonne(planter(q.etat, 9, 11.7).e, L.halle1)).toBeUndefined();
    q.annuler();
    expect(nom(q.etat, L.halle1)).toBe('La Grande Halle');
  });
  it('l’éloigner vaut l’enlever ; la pousser un peu, non', () => {
    const id0 = pancarte(e, L.halle1);
    expect(perdus(e, ok(M.deplacerExterieur(e, id0, p(9, 14))).etat)).toEqual([['La Grande Halle', false]]);
    expect(perdus(e, ok(M.deplacerExterieur(e, id0, p(7, 11.7))).etat)).toEqual([]);
  });
  it('ôtée, le nom est perdu pour de bon : ramenée, elle est nue, et la partie enregistrée ne le garde pas', () => {
    const id0 = pancarte(e, L.halle1);
    const q = new Partie(e);
    q.valider(ok(M.deplacerExterieur(e, id0, p(9, 14))).etat);
    expect(M.serialiser(q.etat)).not.toContain('La Grande Halle');
    q.valider(ok(M.deplacerExterieur(q.etat, id0, p(9, 11.7))).etat);
    expect([pancarte(q.etat, L.halle1), S.nomDonne(q.etat, L.halle1), q.etat.exterieurs.find((x) => x.id === id0)!.texte]).toEqual([id0, undefined, undefined]);
    // La pousser un peu ne perd rien.
    const r = new Partie(e);
    r.valider(ok(M.deplacerExterieur(e, id0, p(7, 11.7))).etat);
    expect(nom(r.etat, L.halle1)).toBe('La Grande Halle');
  });
  it('« Annuler » et « Refaire » : le nom part et revient avec sa pancarte, sans jamais rester dans la partie', () => {
    for (const geste of [ok(M.supprimerExterieur(e, pancarte(e, L.halle1))).etat, ok(M.deplacerExterieur(e, pancarte(e, L.halle1), p(9, 14))).etat, ok(M.supprimerMaison(e, id(L.halle1))).etat]) {
      const q = new Partie(e);
      q.valider(geste);
      for (let k = 0; k < 2; k++) {
        expect(JSON.stringify(q.etat.simulation!.lieux ?? {})).not.toContain('La Grande Halle');
        q.annuler();
        expect(nom(q.etat, L.halle1)).toBe('La Grande Halle');
        q.refaire();
      }
    }
  });
  it('« Annuler » un geste d’avant le nom : la pancarte garde ce qui y est écrit', () => {
    const r = planter(L.e, 9, 11.7);
    const q = new Partie(r.e);
    const texte = (): string | undefined => q.etat.exterieurs.find((x) => x.id === r.id)!.texte;
    q.valider(ok(M.poserExterieur(q.etat, { type: 'buisson', point: p(25, 21) })).etat);
    q.vivre(ok(S.nommerLieu(q.etat, L.halle1, 'La Grande Halle')).etat);
    q.annuler();
    expect([nom(q.etat, L.halle1), texte()]).toEqual(['La Grande Halle', 'La Grande Halle']);
    q.vivre(ok(S.nommerLieu(q.etat, L.halle1, 'Le Vieux Bois')).etat);
    q.refaire();
    expect([nom(q.etat, L.halle1), texte()]).toEqual(['Le Vieux Bois', 'Le Vieux Bois']);
    q.vivre(ok(S.nommerLieu(q.etat, L.halle1, '')).etat);
    q.annuler();
    expect([S.nomDonne(q.etat, L.halle1), texte()]).toEqual([undefined, undefined]);
  });
  it('« Annuler » ne rend ni un nom que le joueur a vidé, ni un nom pris entre-temps', () => {
    const q = new Partie(e);
    q.valider(planter(q.etat, 25, 21).e);
    q.vivre(ok(S.nommerLieu(q.etat, L.halle1, '')).etat);
    q.annuler();
    expect(S.nomDonne(q.etat, L.halle1)).toBeUndefined();
    const r = new Partie(planter(e, 34, 10.7).e);
    r.valider(ok(M.supprimerExterieur(r.etat, pancarte(r.etat, L.halle1))).etat);
    r.vivre(ok(S.nommerLieu(r.etat, L.halle2, 'La Grande Halle')).etat);
    r.annuler();
    expect([nom(r.etat, L.halle2), nom(r.etat, L.halle1)]).toEqual(['La Grande Halle', 'La Grande Halle 2']);
  });
  it('une zone ou un champ enlevés, puis refaits au même endroit, même après un rechargement : sans nom', () => {
    const place = (e0: EtatJeu) => e0.simulation!.familles!.village!.zones![0]!;
    const { x, y, l, h } = place(L.e);
    let z = nommer(L.e, 'zone', 'La Place du Puits');
    z = relu(ok(S.retirerZoneCommune(z, place(z).id)).etat);
    expect(JSON.stringify(z.simulation!.lieux ?? {})).not.toContain('La Place du Puits');
    z = ok(S.creerZoneCommune(z, { x, y, l, h })).etat;
    expect(S.nomDonne(z, `zone/${place(z).id}`)).toBeUndefined();
    let c = nommer(L.e, 'champ', 'Le Grand Potager');
    c = relu(ok(S.supprimerChamp(c, id(L.champ))).etat);
    expect(JSON.stringify(c.simulation!.lieux ?? {})).not.toContain('Le Grand Potager');
    const r = ok(S.creerChamp(c, carre(p(4, 18), 8, 6), 'ble'));
    expect(S.nomDonne(r.etat, `champ/${r.parcelleId}`)).toBeUndefined();
  });
  it('une clôture ouverte puis relevée garde le nom de l’enclos ; l’enclos défait le perd', () => {
    const c = nommer(L.e, 'enclos', 'Le Clos du Bas');
    const ouvert = { ...c, traces: c.traces.map((t) => ({ ...t, ferme: false, trace: t.trace.slice(0, 3), portails: undefined })) } as unknown as EtatJeu;
    expect(nom({ ...S.avancer(ouvert, 1), traces: c.traces }, L.enclos)).toBe('Le Clos du Bas');
    expect(JSON.stringify(ok(S.retirerEnclos(c, id(L.enclos))).etat.simulation!.lieux ?? {})).not.toContain('Le Clos du Bas');
  });
  it('un mur ôté puis remis : rien à demander, et la maison ou la halle garde son nom, même rechargée entre les deux', () => {
    for (const [qui, dit] of [['maison1', 'Le Vieux Logis'], ['halle1', 'La Grande Halle']] as const) {
      const c = nommer(L.e, qui, dit);
      const h = c.maisons.find((x) => x.id === id(L[qui]))!;
      for (const mur of h.murs!) {
        const sans = ok(M.supprimerMur(c, h.id, mur.id)).etat;
        expect(perdus(c, sans)).toEqual([]);
        const q = new Partie(c);
        q.valider(sans);
        // Laissé ainsi, le nom dort : ni un autre lieu ne le prend, ni le temps ne l'efface.
        const dort = relu(S.avancer(q.etat, 3));
        expect(S.lieuDe(dort, L[qui])).toBeUndefined();
        expect(S.essayerNom(dort, L.halle2, dit).nom).toBe(`${dit} 2`);
        const [a, b] = [mur.a, mur.b].map((k) => M.versMonde(h, h.coins!.find((x) => x.id === k)!));
        const remis = ok(M.poserMur(dort, a!, b!, qui === 'halle1' ? { genre: 'poteaux' } : {})).etat;
        expect(perdus(dort, remis)).toEqual([]);
        expect(nom(S.avancer(remis, 1), L[qui])).toBe(dit);
      }
    }
  });
  it('pendant que le mur manque, ôter la pancarte ou les derniers murs demande « Oui », et le nom est perdu', () => {
    const c = nommer(L.e, 'halle1', 'La Grande Halle');
    const h = c.maisons.find((x) => x.id === id(L.halle1))!;
    const dort = ok(M.supprimerMur(c, h.id, h.murs![0]!.id)).etat;
    for (const [geste, partie] of [[ok(M.supprimerExterieur(dort, pancarte(c, L.halle1))).etat, true], [ok(M.deplacerExterieur(dort, pancarte(c, L.halle1), p(9, 14))).etat, false], [ok(M.supprimerMaison(dort, h.id)).etat, false]] as const) {
      expect(perdus(dort, geste)).toEqual([['La Grande Halle', partie]]);
      const q = new Partie(dort);
      q.valider(geste);
      expect(JSON.stringify(q.etat.simulation!.lieux ?? {})).not.toContain('La Grande Halle');
      q.annuler();
      expect(JSON.stringify(q.etat.simulation!.lieux)).toContain('La Grande Halle');
    }
  });
  it('bâtir une halle par-dessus un four nommé demande « Oui »', () => {
    const c = nommer(L.e, 'four', 'Le Four Banal');
    const coins = [p(43, 4), p(50, 4), p(50, 11), p(43, 11), p(43, 4)];
    let e2 = c;
    const dits: number[] = [];
    for (let i = 1; i < coins.length; i++) { const r = ok(M.poserMur(e2, coins[i - 1]!, coins[i]!, { genre: 'poteaux' })).etat; dits.push(perdus(e2, r).length); e2 = r; }
    expect(dits).toEqual([0, 0, 0, 1]);
  });
  it('ôter la clôture commune de deux enclos nommés demande « Oui » ; un seul nommé, rien ne se perd', () => {
    let c = ok(M.creerTraceObjet(L.e, { type: 'cloture_piquets', points: [p(46, 24), p(52, 24), p(52, 36), p(46, 36)] })).etat;
    c = ok(M.poserPortail(c, { traceId: c.traces.at(-1)!.id, ou: p(52, 30) })).etat;
    c = nommer(ok(S.creerEnclos(c, p(49, 30))).etat, 'enclos', 'Le Grand Clos');
    const petit = `enclos/${c.simulation!.elevage!.enclos.at(-1)!.id}`;
    const uni = (x: EtatJeu): EtatJeu => ({ ...x, traces: x.traces.map((t, i) => (i === x.traces.length - 1 ? t : { ...t, ferme: false, trace: [p(46, 24), p(34, 24), p(34, 36), p(46, 36)], portails: undefined })) }) as unknown as EtatJeu;
    expect(perdus(c, uni(c))).toEqual([]);
    const deux = ok(S.nommerLieu(planter(c, 49, 32).e, petit, 'Le Petit Clos')).etat;
    expect(S.nomsPerdus(deux, uni(deux))).toMatchObject([{ nom: 'Le Petit Clos', disparu: true }]);
    const q = new Partie(deux);
    q.valider(uni(deux));
    const apres = S.avancer(q.etat, 2);
    expect(nom(apres, L.enclos)).toBe('Le Grand Clos');
    expect(JSON.stringify(apres.simulation!.lieux)).not.toContain('Le Petit Clos');
  });
  it('sans nom, rien à demander', () => {
    const r = planter(L.e, 9, 11.7);
    expect(perdus(r.e, ok(M.supprimerExterieur(r.e, r.id)).etat)).toEqual([]);
  });
  it('démolir : le nom part avec le lieu et redevient libre, la pancarte reste, « Annuler » remet les deux', () => {
    // Aucune perte silencieuse : l'interface pose sa question.
    expect(S.nomsPerdus(e, ok(M.supprimerMaison(e, id(L.halle1))).etat)).toMatchObject([{ nom: 'La Grande Halle', partie: false, disparu: true }]);
    const q = demolir(e, L.halle1);
    expect(q.etat.exterieurs.some((x) => x.texte === 'La Grande Halle')).toBe(true);
    expect(S.essayerNom(q.etat, L.halle2, 'La Grande Halle')).toEqual({ nom: 'La Grande Halle' });
    q.annuler();
    expect(nom(q.etat, L.halle1)).toBe('La Grande Halle');
  });
  it('un chemin peint sur le bord du champ, là où est la pancarte, demande « Oui »', () => {
    const c = ok(S.nommerLieu(planter(L.e, 12.7, 21).e, L.champ, 'Le Grand Potager')).etat;
    const peint = ok(M.peindreSol(c, M.casesPinceauSol(c, [p(11, 18.5), p(11, 23.5)], 2), 'gravier')).etat;
    expect(perdus(c, peint)).toEqual([['Le Grand Potager', false]]);
    expect(perdus(c, ok(M.peindreSol(c, M.casesPinceauSol(c, [p(5, 18.5), p(5, 23.5)], 2), 'gravier')).etat)).toEqual([]);
  });
  it('ouvrir la clôture ne détache pas la pancarte qui est dans l’enclos', () => {
    const c = nommer(L.e, 'enclos', 'Le Clos du Bas');
    const ouvert = { ...c, traces: c.traces.map((t) => ({ ...t, ferme: false, trace: t.trace.slice(0, 3), portails: undefined })) } as unknown as EtatJeu;
    expect(perdus(c, ouvert)).toEqual([]);
  });
  it('copier une maison ne copie pas son nom, mais le texte de sa pancarte', () => {
    const c = nommer(L.e, 'maison2', 'Le Vieux Logis');
    const r = ok(M.dupliquerMaison(c, id(L.maison2), { x: 12, y: 0 })).etat;
    const copie = S.cleMaison(r.maisons.at(-1)!.id);
    expect([nom(r, copie), r.exterieurs.find((x) => x.id === pancarte(r, copie))?.texte]).toEqual(['Maison 3', 'Le Vieux Logis']);
  });
});

describe('ce qui se coupe ou se réunit (décision 17)', () => {
  const champs = (e: EtatJeu): readonly S.Parcelle[] => e.simulation!.parcelles;
  it('deux champs réunis gardent le nom du plus grand', () => {
    let e = ok(S.creerChamp(L.e, carre(p(4, 26), 8, 9), 'ble')).etat;
    const grand = `champ/${champs(e).at(-1)!.id}`;
    e = ok(S.nommerLieu(planter(nommer(e, 'champ', 'Le Petit'), 8, 30).e, grand, 'Le Grand')).etat;
    expect([nom(e, L.champ), nom(e, grand)]).toEqual(['Le Petit', 'Le Grand']);
    e = ok(S.creerChamp(e, carre(p(4, 24), 8, 2), 'ble')).etat;
    expect(champs(e).filter((x) => x.exterieurId === undefined)).toHaveLength(1);
    expect(nom(e, `champ/${champs(e)[0]!.id}`)).toBe('Le Grand');
  });
  it('un champ coupé laisse le nom au morceau qui a la pancarte', () => {
    const e = nommer(L.e, 'champ', 'Le Carré');
    // La pancarte est en (7,5 ; 21,5) : le chemin laisse à gauche le petit morceau, avec elle.
    const f = ok(M.peindreSol(e, M.casesPinceauSol(e, [p(9, 17), p(9, 25)], 1), 'gravier')).etat;
    const g = S.avancer(ok(M.deplacerExterieur(f, pancarte(e, L.champ), p(11.5, 21.5))).etat, 2);
    expect(champs(g)).toHaveLength(2);
    const [a, b] = champs(g).map((c) => ({ cle: `champ/${c.id}`, droite: c.x > p(9, 0).x }));
    expect(nom(g, (a!.droite ? a! : b!).cle)).toBe('Le Carré');
    expect(nom(g, (a!.droite ? b! : a!).cle)).toMatch(/^Champ de blé \d$/);
  });
  it('deux enclos réunis aussi', () => {
    // Un second enclos collé à droite du premier, plus petit ; puis on ôte la clôture commune.
    let e = ok(M.creerTraceObjet(L.e, { type: 'cloture_piquets', points: [p(46, 24), p(52, 24), p(52, 36), p(46, 36)] })).etat;
    e = ok(M.poserPortail(e, { traceId: e.traces.at(-1)!.id, ou: p(52, 30) })).etat;
    e = ok(S.creerEnclos(e, p(49, 30))).etat;
    const petit = `enclos/${e.simulation!.elevage!.enclos.at(-1)!.id}`;
    e = ok(S.nommerLieu(planter(nommer(e, 'enclos', 'Le Grand Clos'), 49, 32).e, petit, 'Le Petit Clos')).etat;
    const uni = { ...e, traces: e.traces.map((t, i) => (i === e.traces.length - 1 ? t : { ...t, ferme: false, trace: [p(46, 24), p(34, 24), p(34, 36), p(46, 36)], portails: undefined })) } as unknown as EtatJeu;
    const apres = S.avancer(uni, 2);
    expect(apres.simulation!.elevage!.enclos).toHaveLength(1);
    expect(nom(apres, `enclos/${apres.simulation!.elevage!.enclos[0]!.id}`)).toBe('Le Grand Clos');
  });
});

describe('les gens et leur maison (décisions 6, 10, 13, 15)', () => {
  const D = domaine();
  const attend = quandIlsAttendent(D.e);
  const f0 = familles(attend).find((f) => f.etape === 'attend')!;
  const loge = jusqua(ok(S.logerFamille(attend, f0.id, D.vide)).etat, (e) => familles(e).some((f) => f.id === f0.id && f.etape === 'installee'));
  const VIDE = S.cleMaison(D.vide);
  const devant = (e: EtatJeu): EtatJeu => ok(M.poserExterieur(e, { type: 'pancarte_piquet', point: { x: D.o.x + 27, y: D.o.y + 7.7 } })).etat;
  it('logée sans pancarte : leur nom reste, on ne le change pas, et leur maison n’en a pas', () => {
    expect(nom(loge, VIDE)).toBe('Maison 2');
    expect(refus(S.nommerFamille(loge, f0.id, 'Durand'))).toMatch(/pancarte/);
    expect(familles(loge).find((f) => f.id === f0.id)!.nom).toBe(f0.nom);
  });
  it('avec une pancarte, on nomme les deux, chacun de son côté', () => {
    let e = ok(S.nommerFamille(devant(loge), f0.id, 'Durand')).etat;
    expect([familles(e).find((f) => f.id === f0.id)!.nom, e.exterieurs.at(-1)!.texte, nom(e, VIDE)]).toEqual(['Durand', 'Les Durand', 'Maison 2']);
    e = ok(S.nommerLieu(e, VIDE, 'La Maison du Gué')).etat;
    e = ok(S.nommerFamille(e, f0.id, 'Petit')).etat;
    expect([nom(e, VIDE), e.exterieurs.at(-1)!.texte]).toEqual(['La Maison du Gué', 'La Maison du Gué']);
    // Sans nom de nouveau, la pancarte redit qui vit là.
    expect(ok(S.nommerLieu(e, VIDE, '')).etat.exterieurs.at(-1)!.texte).toBe('Les Petit');
  });
  it('la chronique garde le nom du jour où ils se sont installés (défaut 5)', () => {
    const lignes = (e: EtatJeu): string[] => S.lireChronique(e)!.village.map((l) => l.texte);
    const avant = lignes(loge);
    expect(avant.some((t) => t.startsWith(`Les ${f0.nom} s’installent`))).toBe(true);
    expect(lignes(relu(ok(S.nommerFamille(ok(S.nommerFamille(devant(loge), f0.id, 'Durand')).etat, f0.id, 'Petit')).etat))).toEqual(avant);
  });
  const village = unVillage();
  const chez = village.simulation!.familles!.familles[0]!;
  const LEUR = S.cleMaison(chez.maison!.id);
  const nommee = ok(S.nommerLieu(village, LEUR, 'La Boulange')).etat;
  const partir = (e: EtatJeu): EtatJeu => jusqua(avecSim(e, { familles: { ...e.simulation!.familles!, familles: familles(e).map((f) => (f.compte ? { ...f, compte: { ...f.compte, part: { pas: e.simulation!.pas, cause: 'malheur' as const } } } : f)) } }), (x) => !!x.simulation!.familles!.laissees?.length, 48);
  const texte = (l: readonly { texte?: string }[] | undefined): string | undefined => l?.find((x) => x.texte !== undefined)?.texte;
  it('sur leur terre, leur maison se nomme dès le premier jour, et leur pancarte porte ce nom', () => {
    expect(texte(familles(nommee)[0]!.exterieurs)).toBe('La Boulange');
    expect(texte(familles(ok(S.nommerFamille(nommee, chez.id, 'Petit')).etat)[0]!.exterieurs)).toBe('La Boulange');
    expect(texte(familles(ok(S.nommerFamille(village, chez.id, 'Petit')).etat)[0]!.exterieurs)).toBe('Les Petit');
  });
  it('ils partent : la maison garde son nom, et sa pancarte ; sans nom, « À vendre »', () => {
    const e = partir(nommee);
    const l = e.simulation!.familles!.laissees![0]!;
    expect([nom(e, LEUR), texte(l.exterieurs)]).toEqual(['La Boulange', 'La Boulange']);
    expect(texte(partir(village).simulation!.familles!.laissees![0]!.exterieurs)).toBe('À vendre');
  });
  it('on la rachète : le nom vient avec elle, sur une pancarte contre ses murs ; sans nom, rien de plus', () => {
    const e = partir(nommee);
    const avant = ecarts(e);
    const r = ok(S.racheterMaison(avecSim(e, { pieces: 90_000 }), e.simulation!.familles!.laissees![0]!.id)).etat;
    const cle = S.cleMaison(r.maisons.at(-1)!.id);
    expect([nom(r, cle), nom(relu(S.avancer(r, 12)), cle)]).toEqual(['La Boulange', 'La Boulange']);
    expect(ecarts(r)).toEqual(avant);
    const nu = partir(village);
    const s = ok(S.racheterMaison(avecSim(nu, { pieces: 90_000 }), nu.simulation!.familles!.laissees![0]!.id)).etat;
    expect(S.pancarteDuLieu(s, S.cleMaison(s.maisons.at(-1)!.id))).toBeUndefined();
  });
  it('ancienne partie : une pancarte offerte à la famille déjà logée, une seule fois, sans créer une bûche (décision 21)', () => {
    // Logée avant les pancartes : la partie n'en sait rien.
    const { lieux: _lieux, ...s } = loge.simulation!;
    const ancienne: EtatJeu = { ...loge, simulation: s };
    const e = allumer(ancienne);
    const p0 = S.pancarteDuLieu(e, VIDE)!;
    expect(e.exterieurs.find((x) => x.id === p0)).toMatchObject({ type: 'pancarte_piquet', texte: `Les ${f0.nom}` });
    expect([S.nomDonne(e, VIDE), ecarts(e), S.inventaire(e)]).toEqual([undefined, ecarts(ancienne), S.inventaire(ancienne)]);
    expect(S.nommerFamille(e, f0.id, 'Durand').ok).toBe(true);
    // Enlevée, elle ne rend rien, et ne revient pas à l'ouverture suivante.
    const sans = S.avancer(ok(M.supprimerExterieur(e, p0)).etat, 10);
    expect(ecarts(sans)).toEqual(ecarts(S.avancer(e, 10)));
    expect(S.pancarteDuLieu(allumer(relu(sans)), VIDE)).toBeUndefined();
    // Logée depuis : rien d'offert.
    expect(allumer(loge)).toBe(loge);
  });
  it('ancienne partie : un enclos déjà nommé garde son nom, avec sa pancarte', () => {
    const e = allumer(reglerEnclos(L.e, { nom: 'Le Clos de Blanchette au Grand Jarret' }));
    expect(nom(e, L.enclos)).toBe('Le Clos de Blanchette au Grand Jarret');
    expect([e.exterieurs.length - L.e.exterieurs.length, e.simulation!.elevage!.enclos[0]!.nom, allumer(e)]).toEqual([1, undefined, e]);
    expect(allumer(L.e)).toBe(L.e);
  });
});
