import { describe, expect, it } from 'vitest';
import { D_ATELIER, MEUBLES } from '../../src/donnees/meubles';
import { peupler } from '../../src/jeu/interface/morceaux';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { estPoulie } from '../../src/modele/poulies';
import * as S from '../../src/simulation';
import { BAINS, BEAUTE, SEL, VEILLEE } from '../../src/simulation/donnees/roles';
import { tracerPiece } from '../modele/outils';
import { brancher, ok, pret } from './joueur';
import { verifierComptes } from './verifier';

/**
 * PERSONNE NE PLANTE, QUEL QUE SOIT SON LIT. `Personne.lit` n'est pas toujours un meuble : c'est aussi une hutte (un objet du dehors), un lit que l'on a
 * rangé ou retiré depuis (rien ne l'efface), ou rien du tout. Le pays est celui du joueur : `nouvellePartieCarte`, puis `peupler`, tout allumé.
 */
brancher();
S.lecturesSeveres(true);
const moi = (e: EtatJeu): S.Personne => e.simulation!.personnes[0]!;
const changer = (e: EtatJeu, o: Partial<S.Personne>): EtatJeu => ({ ...e, simulation: { ...e.simulation!, personnes: e.simulation!.personnes.map((p, i) => (i ? p : { ...p, ...o })) } });
const a = (e: EtatJeu, heure: number): EtatJeu => ({ ...e, horloge: { ...e.horloge, heure } });
const id = (e: EtatJeu, type: string): string => [...e.meubles, ...e.exterieurs].find((f) => f.type === type)!.id;
type Pose = readonly [type: string, x: number, y: number];

const neuf = peupler(M.nouvellePartieCarte({ taille: 'petite', graine: 1 }));
const d = M.carteDe(neuf)!.depart;
const [L, H] = [14, 10];
/** Le premier endroit de son terrain où une grande maison tient, sans rien abattre. */
const o = ((): { x: number; y: number } => {
  for (let y = 1; y < 38 - H; y++) for (let x = 1; x < 38 - L; x++) if (tracerPiece(neuf, { x: d.x + x, y: d.y + y }, { x: d.x + x + L, y: d.y + y + H }).ok) return { x: d.x + x, y: d.y + y };
  throw new Error('nulle part');
})();
/** Une hutte bâtie, où il a vraiment dormi : c'est le jeu qui en a fait son lit. */
const campeur = ((): EtatJeu => {
  let e = a(pret(ok(M.poserExterieur(neuf, { type: 'hutte_branches', point: { x: d.x + 6, y: d.y + 30 } })).etat), 22);
  e = changer(e, { x: d.x + 6, y: d.y + 33, ordres: [], besoins: { ...moi(e).besoins, sommeil: 0.9, faim: 0 } });
  for (let i = 0; i < 12 && moi(e).lit === undefined; i++) e = S.avancer(e, 0.25);
  return e;
})();
const hutte = id(campeur, 'hutte_branches');
/** Une grande maison couverte, avec son feu et ces meubles ; il s'y tient, sans ordre. */
function maison(meubles: readonly Pose[]): EtatJeu {
  let e = ok(tracerPiece(campeur, o, { x: o.x + L, y: o.y + H })).etat;
  e = ok(M.poserOuvertureAuPoint(e, 'porte', { x: o.x + L / 2, y: o.y + H }, 1, undefined, 'porte_planches')).etat;
  for (const [type, x, y] of meubles) e = ok(M.poserMeuble(e, { type, point: { x: o.x + x, y: o.y + y }, angle: 0 })).etat;
  return changer(pret(e), { x: o.x + L / 2, y: o.y + H - 1.5, ordres: [], autonome: false, chemin: [], activite: { genre: 'oisif', etape: 'faire' }, moral: 0.5 });
}

describe('la harpe et la hutte', () => {
  it('il dort dans une hutte, et se trouve dans une maison où il y a une harpe à 19 h', () => {
    const e = maison([['harpe', 7, 6]]);
    expect(moi(e).lit).toBe(hutte);
    const apres = S.avancer(a(e, 18.5), 1);
    // La veillée est pour qui se tient là, comme l'étude (`chezElle`).
    expect(apres.simulation!.roles!.veillee?.maisons).toEqual([e.maisons[0]!.id]);
    expect(moi(apres).moral).toBeCloseTo(moi(S.avancer(a(maison([]), 18.5), 1)).moral + VEILLEE.instruments.harpe!, 6);
  });
});

/** Tout meuble qui a un rôle : lits, tables, sièges, bains, bureaux, musique, cachettes, sel, et les beaux objets. */
const A_ROLE = Object.entries(MEUBLES).filter(([type, f]) => ['lit', 'table', 'siege', 'bureau'].includes(f.categorie) || Object.hasOwn(BAINS, type) || Object.hasOwn(VEILLEE.instruments, type) || SEL.types.includes(type as never) || (f.capacite && 'or' in f.capacite) || f.niveau >= BEAUTE.niveau).map(([type]) => type);
/** Autant de maisons qu'il en faut pour les poser tous (une suffit aujourd'hui), une harpe et un bain dans chacune. */
const maisons = ((): { e: EtatJeu; types: string[] }[] => {
  const r: { e: EtatJeu; types: string[] }[] = [];
  let reste = A_ROLE;
  while (reste.length) {
    let e = maison([['harpe', 7, 6], ['paillasse', 1, 1.4], ['baquet', 3, 1.2]]);
    const types: string[] = [];
    // Une poulie ne s'accroche que dehors, au mur : on la cherche au pied de celui du bas.
    for (const type of reste) pose: for (let y = estPoulie({ type }) ? H : 0.4; y < (estPoulie({ type }) ? H + 2 : H - 2); y += estPoulie({ type }) ? 0.1 : 0.6) for (let x = 0.4; x < L; x += 0.6) {
      // Une tapisserie ne se commence pas sur place : elle sort de la réserve, déjà faite.
      const p = M.poserMeuble(e, { type, point: { x: o.x + x, y: o.y + y }, angle: 0, ...(D_ATELIER.has(type) && { range: true as const }) });
      if (p.ok) { e = p.etat; types.push(type); break pose; }
    }
    if (!types.length) throw new Error(`rien ne se pose : ${reste.join()}`);
    reste = reste.filter((t) => !types.includes(t));
    r.push({ e: pret(e), types });
  }
  return r;
})();
const dehors = { x: d.x + 12, y: d.y + 34 };
/** Toutes les sortes de lit que `Personne.lit` peut nommer. */
const LITS: Readonly<Record<string, (e: EtatJeu) => EtatJeu>> = {
  'une hutte': (e) => changer(e, { lit: hutte }),
  'un lit de la maison': (e) => changer(e, { lit: id(e, 'paillasse') }),
  'une paillasse dehors': (e) => { const p = pret(ok(M.poserMeuble(e, { type: 'paillasse', point: dehors, angle: 0 })).etat); return changer(p, { lit: p.meubles.at(-1)!.id }); },
  'un lit retiré depuis': (e) => { const lit = id(e, 'paillasse'); return changer(ok(M.supprimerMeuble(e, lit)).etat, { lit }); },
  'une hutte retirée depuis': (e) => changer(ok(M.supprimerExterieur(e, hutte)).etat, { lit: hutte }),
  'la caravane': (e) => changer(e, { lit: 'caravane' }),
  'aucun lit': (e) => { const { lit: _lit, ...p } = moi(e); return { ...e, simulation: { ...e.simulation!, personnes: [p, ...e.simulation!.personnes.slice(1)] } }; },
};

describe('personne ne plante, quel que soit son lit', () => {
  it('chaque meuble à rôle est posé quelque part', () => {
    expect(new Set(maisons.flatMap((x) => x.types)).size).toBe(A_ROLE.length);
    expect(A_ROLE.length).toBeGreaterThan(40);
  });
  for (const [nom, donner] of Object.entries(LITS)) it(`${nom} : à toute heure, dans une maison meublée de chaque meuble à rôle`, () => {
    let veillees = 0;
    for (const { e: e0 } of maisons) {
      const e = donner(e0);
      const { x, y } = moi(e);
      const la = (h: number, b: Partial<S.Personne['besoins']>): EtatJeu => changer(a(e, h), { x, y, besoins: { ...moi(e).besoins, ...b } });
      for (let h = 0; h < 24; h++) {
        // Ce qui se fait une fois par heure tombe à la minute qui suit, et il est encore là : ni faim ni sommeil ne l'ont fait sortir.
        const f = la(h + 0.5, { faim: 0, sommeil: 0 });
        const s = f.simulation!;
        const sonne = S.avancer({ ...f, simulation: { ...s, pas: s.pas + 59 - (s.pas % 60) } }, 2 / 60);
        expect(M.pieceSous(sonne, moi(sonne))?.maison.id).toBe(e.maisons[0]!.id);
        veillees += sonne.simulation!.roles!.veillee ? 1 : 0;
        // Puis une heure à sa guise, affamé ou épuisé : manger à table, se laver, se coucher.
        for (const g of [sonne, S.avancer(la(h, { faim: 0.6, sommeil: 0.2 }), 1), S.avancer(la(h, { faim: 0, sommeil: 0.9 }), 1)]) {
          expect(S.gens(g).length).toBeGreaterThan(0);
          S.alertes(g);
        }
      }
      verifierComptes(S.avancer(changer(e, { autonome: true }), 48));
    }
    // La musique a bien joué devant lui, une fois par maison ; qui a son lit ailleurs, ou n'en a jamais eu, n'y est pas chez lui.
    expect(veillees).toBe(nom === 'une paillasse dehors' || nom === 'aucun lit' ? 0 : maisons.length);
  });
});
