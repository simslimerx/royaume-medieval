import { describe, expect, it } from 'vitest';
import { ficheExterieur } from '../../src/donnees/exterieur';
import { MEUBLES } from '../../src/donnees/meubles';
import { RECETTES_EXTERIEUR } from '../../src/donnees/recettes';
import type { EtatJeu } from '../../src/jeu/contrat';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { lireFile } from '../../src/jeu/interface/file';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { ABRIS, RECETTES_OBJETS } from '../../src/simulation/donnees/chantiers';
import { nomEtape, phraseOuvrage } from '../../src/simulation/libelles';
import { avec, brancher, ok } from './joueur';

/** Signalé par le créateur : « Bâtir : bouleau », trois fois, et « Travaille à un ouvrage ». */
brancher();
S.lecturesSeveres(true);
const vide = M.etatInitial();
const dehors = (type: string) => ({ id: 'x', genre: 'exterieur' as const, type });

describe('le verbe suit la nature de l’ouvrage', () => {
  it('dans une liste, et dans une phrase', () => {
    const dit = (c: Parameters<typeof S.direOuvrage>[1]): [string, string] => [S.direOuvrage(vide, c), phraseOuvrage(vide, c, 'batir')];
    expect(dit(dehors('bouleau'))).toEqual(['Planter : bouleau', 'plante un bouleau']);
    expect(dit(dehors('roses'))).toEqual(['Planter : roses', 'plante des roses']);
    expect(dit(dehors('lavande'))).toEqual(['Planter : lavande', 'plante de la lavande']);
    expect(dit({ id: 'x', genre: 'trace', type: 'trace/haie' })).toEqual(['Planter : haie', 'plante une haie']);
    expect(dit({ id: 'x', genre: 'trace', type: 'haie' })).toEqual(['Planter : haie', 'plante une haie']);
    expect(dit(dehors('puits'))).toEqual(['Creuser : puits', 'creuse un puits']);
    expect(dit({ id: 'x', genre: 'roche', type: 'roche/galerie' })).toEqual(['Creuser : galerie de mine', 'creuse une galerie de mine']);
    expect(dit(dehors('epouvantail'))).toEqual(['Bâtir : épouvantail', 'bâtit un épouvantail']);
    expect(dit(dehors('hutte_branches'))).toEqual(['Bâtir : hutte de branches', 'bâtit une hutte de branches']);
    expect(dit({ id: 'x', genre: 'meuble', type: 'foyer' })).toEqual(['Bâtir : foyer', 'bâtit un foyer']);
    expect(dit({ id: 'x', genre: 'mur', type: 'mur/mur/bois' })[1]).toBe('bâtit un mur');
    expect(dit({ id: 'x', genre: 'maison' })).toEqual(['Bâtir : maison', 'bâtit une maison']);
    expect(phraseOuvrage(vide, dehors('bouleau'), 'apporter_materiaux')).toBe('porte de quoi planter un bouleau');
    expect(phraseOuvrage(vide, { id: 'x', genre: 'meuble', type: 'table_bois' }, 'poser')).toBe('met en place une table en bois');
    expect(nomEtape({ ...dehors('bouleau'), etape: 'ouvrage' })).toBe('Plantation');
    expect(nomEtape({ id: 'x', genre: 'maison', etape: 'murs' } as never)).not.toBe('Plantation');
  });
  it('tout arbre, haie ou fleur se plante, et aucun meuble', () => {
    for (const t of Object.keys(RECETTES_EXTERIEUR)) {
      const f = ficheExterieur(t)!;
      if ((f.categorie === 'arbre' || f.categorie === 'fleurs' || t === 'haie') && t !== 'rocher') expect([t, S.actionDe({ genre: f.mode === 'trace' ? 'trace' : 'exterieur', type: t })]).toEqual([t, 'planter']);
    }
    for (const t of Object.keys(MEUBLES)) expect(S.actionDe({ genre: 'meuble', type: t }), t).not.toBe('planter');
  });
  it('chaque chose du jeu a le bon article', () => {
    const masculins = new Set(('abreuvoir appentis arbre âtre babillard bac bain balai baldaquin banc baquet bas bassin billot bouleau brasero bûcher buffet buisson bureau buste cabinet canapé candélabre casier cerisier chandelier chat chaudron ' +
      'chêne chien coffre comptoir écriteau écrin égouttoir épouvantail étal évier fauteuil fourneau four foyer fumoir garde grenier guéridon hêtre instrument kiosque lampadaire lit lustre massif métier miroir mortier moule muret office olivier ' +
      'panier panneau parc pin plan pommier portrait pot potager poulailler puits rang râtelier rayonnage rocher rouet rucher saloir sapin saule séchoir seau secrétaire soufflet tabouret tapis tas tonneau trésor trône trophée vaisselier vase').split(' '));
    const types = new Set([...Object.keys(RECETTES_EXTERIEUR), ...Object.keys(ABRIS), ...Object.keys(RECETTES_OBJETS)]);
    const noms = [...Object.values(MEUBLES).map((f) => f.nom), ...[...types].flatMap((t) => ficheExterieur(t)?.nom ?? [])];
    // Un nouveau nom ? Range son premier mot ici, ou parmi les féminins et les pluriels de `libelles.ts`.
    const inconnus = noms.filter((n) => S.avecUn(n).startsWith('un ') && !masculins.has(n.toLowerCase().split(/[ -]/)[0]!));
    expect(inconnus).toEqual([]);
    expect(noms.filter((n) => !S.avecUn(n).startsWith('un ') && masculins.has(n.toLowerCase().split(/[ -]/)[0]!))).toEqual([]);
  });
});

describe('à l’écran', { timeout: 60_000 }, () => {
  it('trois bouleaux à planter se plantent, et la ligne du moment nomme l’ouvrage', () => {
    const { e: depart, d } = avec();
    let e: EtatJeu = depart;
    const ids: string[] = [];
    for (const i of [0, 1, 2]) {
      e = ok(M.poserExterieur(e, { type: 'bouleau', point: { x: d.x + 14 + i * 5, y: d.y + 12 } })).etat;
      ids.push(e.exterieurs.at(-1)!.id);
    }
    const s = e.simulation!;
    e = { ...e, simulation: { ...s, stocks: s.stocks.map((x, i) => (i ? x : { ...x, contenu: { ...x.contenu, bois: 40, graines_plants: 40 } })) } };
    e = S.avancer(e, 0.02);
    // Le bouton de sa fiche, tant qu'on ne l'a pas demandé.
    expect(JSON.stringify(ficheDe(e, { exterieurId: ids[2]! }))).toContain('Planter');
    for (const id of ids) e = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'chantier', chantierId: id }, { file: true })).etat;
    const f = lireFile(e)!;
    expect([...(f.maintenant.suivi ? [f.maintenant.suivi] : []), ...f.ensuite].map((l) => l.nom)).toEqual(Array(3).fill('Planter : bouleau'));
    const vues = new Set<string>();
    for (let k = 0; k < 200 && !vues.has('Plante un bouleau'); k++) {
      e = S.avancer(e, 0.05);
      vues.add(S.gens(e).find((g) => g.id === S.ID_JOUEUR)!.phrase);
    }
    expect([...vues]).toContain('Porte de quoi planter un bouleau');
    expect([...vues]).toContain('Plante un bouleau');
    expect([...vues].some((p) => /ouvrage|chantier/.test(p))).toBe(false);
  });
});
