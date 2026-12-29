import { describe, expect, it, vi } from 'vitest';
import { PALIERS } from '../../src/donnees/cases';
import { METIERS } from '../../src/donnees/metiers';
import { MEUBLES } from '../../src/donnees/meubles';
import { RECETTES_MEUBLES } from '../../src/donnees/recettes';
import type { IdRessource } from '../../src/donnees/ressources';
import { coutMeuble } from '../../src/economie';
import type { EtatJeu } from '../../src/jeu/contrat';
import { ficheDe } from '../../src/jeu/interface/fiches';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { EQUIPEMENTS_CHASSE } from '../../src/simulation/donnees/chasse';
import { NIVEAUX_OBJETS } from '../../src/simulation/donnees/niveaux-objets';
import { lieuDuType } from '../../src/simulation/donnees/rangement';
import { dureeDe } from '../../src/simulation/rangement';
import { phraseSansPlace } from '../../src/simulation/stocks';
import { avecSim, batiTout, donner, ferme } from './ferme';
import { brancher, ok } from './joueur';
import { verifierComptes } from './verifier';

/** De la perche du premier chasseur à l'armoire d'apparat : quatre paliers, au même endroit, sans rien en sortir. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 120_000 });
const GAMME = ['perche_peaux', 'armoire_peaux', 'armoire_etoffes', 'armoire_apparat'] as const;
const MATIERES: readonly IdRessource[] = ['peaux', 'cuir', 'fourrures', 'laine', 'lin', 'fil', 'tissu', 'plumes', 'teinture', 'cire', 'vetements', 'tapis'];
const l = ferme({ graine: 1 });
const c = { x: l.o.x + l.l + 7, y: l.o.y + 1 };
/** Le logis de la ferme, avec ce rangement au mur du fond, et un maître de chaque métier. */
function avec(type: string): { e: EtatJeu; id: string } {
  let e = ok(M.poserMeuble(l.e, { type, point: { x: c.x + 2.5, y: c.y + 3.2 }, angle: 0 })).etat;
  const id = e.meubles.at(-1)!.id;
  e = batiTout(e);
  return { e: avecSim(e, { richesse: undefined, personnes: e.simulation!.personnes.map((p) => ({ ...p, metiers: Object.fromEntries(Object.keys(METIERS).map((x) => [x, 2])) })) }), id };
}
const dedans = (e: EtatJeu, id: string): S.Stock => e.simulation!.stocks.find((s) => s.objetId === id)!;

describe('la gamme', () => {
  it('chacun prend toutes les peaux et les étoffes, en garde plus que le précédent, et coûte plus ; même emprise', () => {
    GAMME.forEach((type, i) => {
      for (const r of MATIERES) expect(S.accepte(S.capaciteDe(type)!, r), `${type} ${r}`).toBe(true);
      const avant = GAMME[i - 1];
      if (!avant) return;
      expect(PALIERS[avant]).toBe(type);
      expect(S.capaciteDe(type)!.quantite).toBeGreaterThan(S.capaciteDe(avant)!.quantite);
      expect(coutMeuble(type).total).toBeGreaterThan(coutMeuble(avant).total);
      expect([MEUBLES[type]!.l, MEUBLES[type]!.h]).toEqual([MEUBLES[avant]!.l, MEUBLES[avant]!.h]);
    });
    expect(PALIERS['armoire_apparat']).toBeUndefined();
  });
  it('la perche vient avec la fronde, l’armoire de planches peu après l’arc', () => {
    expect(NIVEAUX_OBJETS.meuble['perche_peaux']!.niveau).toBeLessThanOrEqual(EQUIPEMENTS_CHASSE.fronde.niveau);
    expect(NIVEAUX_OBJETS.meuble['armoire_peaux']!.niveau).toBeLessThanOrEqual(EQUIPEMENTS_CHASSE.arc.niveau + 2);
    // Du bois brut : ni métier, ni clou.
    expect(Object.keys(RECETTES_MEUBLES['perche_peaux']!.materiaux).sort()).toEqual(['bois', 'osier']);
  });
  it('le tissu s’y garde de mieux en mieux', () => {
    const d = GAMME.map((type) => dureeDe('tissu', lieuDuType(type), type));
    expect(d).toEqual([...d].sort((a, b) => a - b));
    expect(new Set(d).size).toBe(4);
  });
  it('sans rangement, le jeu conseille la perche à qui a des peaux', () => {
    for (const r of ['peaux', 'fourrures', 'cuir', 'laine', 'plumes'] as const) expect(phraseSansPlace(l.e, l.e.simulation!.stocks, r), r).toMatch(/perche à peaux/);
  });
});
/** Des choses déjà dedans, comptées comme récoltées. */
function donnerDedans(e: EtatJeu, id: string, r: IdRessource, q: number): EtatJeu {
  const s = e.simulation!;
  const la = s.stocks.some((x) => x.objetId === id);
  const stocks = la ? s.stocks : [...s.stocks, { id: `k:${id}`, genre: 'reserve' as const, objetId: id, x: 0, y: 0, contenu: {} }];
  return avecSim(e, { stocks: stocks.map((x) => (x.objetId === id ? { ...x, contenu: { ...x.contenu, [r]: (x.contenu[r] ?? 0) + q } } : x)), bilan: { ...s.bilan, recolte: { ...s.bilan.recolte, [r]: (s.bilan.recolte[r] ?? 0) + q } } });
}

describe('les peaux de la chasse', () => {
  it('posées par terre, elles vont d’elles-mêmes à la perche', () => {
    const { e: e0, id } = avec('perche_peaux');
    let e = donner(donner(e0, 'peaux', 4, { x: c.x + 2, y: c.y + 7 }), 'pain', 30, { x: c.x + 3, y: c.y + 7 });
    e = avecSim(e, { personnes: e.simulation!.personnes.map((p) => ({ ...p, autonome: true })) });
    for (let h = 0; h < 30 && (dedans(e, id)?.contenu.peaux ?? 0) < 4; h++) e = S.avancer(e, 1);
    expect(dedans(e, id).contenu.peaux).toBe(4);
    verifierComptes(e);
  });
});

describe('améliorer sur place', () => {
  it.each([[GAMME[0], GAMME[1]], [GAMME[1], GAMME[2]], [GAMME[2], GAMME[3]]])('%s devient %s : rien n’en sort', (de, vers) => {
    const { e: e0, id } = avec(de);
    let e = donnerDedans(e0, id, 'peaux', 7);
    const v = S.lireAmelioration(e, id)!;
    expect(v).toMatchObject({ type: vers, par: S.capaciteDe(vers)!.quantite });
    for (const [i, [r, q]] of (Object.entries(v.materiaux) as [IdRessource, number][]).entries()) e = donner(e, r, q, { x: c.x + 1 + i, y: c.y + 7 });
    e = donner(donner(e, 'pain', 90, { x: c.x, y: c.y + 8 }), 'bois', 60, { x: c.x + 5, y: c.y + 8 });
    const fiche = ficheDe(e, { meubleId: id });
    const ligne = fiche?.lignes.find((x) => x.id === 'ameliorer');
    expect(ligne?.detail).toMatch(new RegExp(`^${v.par} en tout\\. Il faut .*Le contenu reste en place ; les matériaux du chantier peuvent y être pris\\.$`));
    e = ok(S.ameliorerDepot(e, id)).etat;
    e = ok(S.ordonner(e, S.ID_JOUEUR, { genre: 'chantier', chantierId: id })).etat;
    for (let j = 0; j < 70 && e.meubles.find((m) => m.id === id)!.type === de; j++) {
      e = S.avancer(e, 24);
      expect(dedans(e, id).contenu.peaux).toBeGreaterThanOrEqual(7);
      if (!e.simulation!.personnes[0]!.ordres.length && e.simulation!.chantiers.some((x) => x.id === id)) { const r = S.ordonner(e, S.ID_JOUEUR, { genre: 'chantier', chantierId: id }); if (r.ok) e = r.etat; }
    }
    expect(e.meubles.find((m) => m.id === id)!.type).toBe(vers);
    expect(S.finitionDe(e, { id, type: vers })).toBe(MEUBLES[vers]!.finition ?? 'brut');
    const r = M.deserialiser(M.serialiser(e));
    expect(r.ok && [r.reparations, r.etat.meubles.find((m) => m.id === id)!.type]).toEqual([[], vers]);
    verifierComptes(e);
  });
});
