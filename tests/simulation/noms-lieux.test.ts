import { describe, expect, it } from 'vitest';
import { carre, lieux } from '../../src/jeu/banc/lieux';
import type { EtatJeu } from '../../src/jeu/contrat';
import { unVillage } from '../../src/jeu/banc/village';
import { Partie } from '../../src/jeu/interface/magasin';
import { lireRoyaume } from '../../src/jeu/interface/royaume/donnees';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { brancher, ok } from './joueur';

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
  it('plantée dans une case semée, elle n’abîme rien', () => {
    const r = planter(L.e, 7.5, 21.5);
    const champ = (e: EtatJeu): S.Parcelle => e.simulation!.parcelles.find((x) => x.id === id(L.champ))!;
    const e = S.avancer({ ...r.e, simulation: { ...r.e.simulation!, faits: [...r.e.simulation!.faits!, { id: r.id, genre: 'exterieur', type: 'pancarte_piquet', ...p(7.5, 21.5), qualite: 1 }] } }, 2);
    expect(champ(e).cases).toHaveLength(48);
  });
  it('elle suit la halle que l’on déplace, tourne ou étire ; une enseigne veut toujours un vrai mur', () => {
    const r = planter(L.e, 9, 11.7);
    const h = id(L.halle1);
    for (const g of [M.deplacerMaison(r.e, h, { x: 2, y: 1 }), M.tournerMaison(r.e, h, Math.PI / 2)]) expect(S.lieuDeLaPancarte(ok(g).etat, r.id)).toBe(L.halle1);
    expect(M.poserExterieur(L.e, { type: 'enseigne', point: p(9, 11.2) }).ok).toBe(false);
  });
});
