import { describe, expect, it, vi } from 'vitest';
import { MEUBLES } from '../../src/donnees/meubles';
import type { IdMetier } from '../../src/donnees/metiers';
import type { IdRessource } from '../../src/donnees/ressources';
import type { EtatJeu } from '../../src/jeu/contrat';
import { ficheDe } from '../../src/jeu/interface/fiches';
import { assezPour, commander, lireAtelier } from '../../src/jeu/interface/atelier';
import { ficheMinerale } from '../../src/jeu/interface/fours';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { sauvagesPres } from '../../src/modele/monde';
import { ATELIERS, type IdAtelier, IDS_RECETTES_FOUR, RECETTES_FOUR, type RecetteFour } from '../../src/simulation/donnees/fours';
import { avecSim, donner, engager, ferme, nourrir } from '../simulation/ferme';
import { brancher, ok, pret } from '../simulation/joueur';

/** Toucher un atelier ouvre toujours sa fiche : tous, avec et sans l'artisan du métier, vides ou garnis, arrêtés ou au travail. */
brancher();
vi.setConfig({ testTimeout: 120_000 });
const f = ferme({ graine: 1 });
const logis = { x: f.o.x + f.l + 7, y: f.o.y + 1 };
/** Dehors, loin des toits ; un puits d'un côté, un canal de l'autre. */
const la = { x: f.o.x + f.l + 9, y: f.o.y + 24 };
const TYPES = Object.keys(ATELIERS) as IdAtelier[];
/** Ce que l'atelier propose : pas les façons d'avant, gardées pour finir ce qui est commencé (`ancienne`, tenues par `montures.test.ts`). */
/** Les lingots d'or attendent la mise à jour des maisons : `tests/simulation/lingots.test.ts`. */
const recettes = (type: IdAtelier) => IDS_RECETTES_FOUR.filter((id) => RECETTES_FOUR[id].atelier === type && !(RECETTES_FOUR[id] as RecetteFour).ancienne && !(RECETTES_FOUR[id] as RecetteFour).maisons);

/** Plus un arbre autour : il prendrait le vent du moulin, ou la place. */
function sansArbres(e: EtatJeu, p: { x: number; y: number }): EtatJeu {
  const l = sauvagesPres(e, { x0: p.x - 17, y0: p.y - 17, x1: p.x + 17, y1: p.y + 17 }).map((s) => ({ id: s.id }));
  return { ...e, carte: { ...e.carte!, sauvages: [...e.carte!.sauvages.filter((x) => !l.some((y) => y.id === x.id)), ...l] }, exterieurs: e.exterieurs.filter((x) => !/chene|bouleau|sapin|hetre|pin|saule|pommier|cerisier|olivier|arbre/.test(x.type)) };
}
const auPlusHaut = (e: EtatJeu): EtatJeu => { const x = ok(S.activerNiveaux(e)).etat; return avecSim(x, { richesse: { ...x.simulation!.richesse!, rang: 6, niveau: 30 } }); };
/** Cet atelier, posé et bâti là où il peut servir : au logis près du feu, ou dehors, l'eau à côté et sans un arbre. */
function avecAtelier(type: IdAtelier): { e: EtatJeu; id: string } {
  const dedans = ATELIERS[type].dedans || type === 'enclume';
  const seul = dedans ? ok(M.poserMeuble(f.e, { type, point: { x: logis.x + 3.6, y: logis.y + 3.6 }, angle: 0 })).etat : ok(M.poserExterieur(sansArbres(f.e, la), { type, point: la })).etat;
  const puits = type === 'cuve_tanneur' ? ok(M.poserExterieur(seul, { type: 'puits', point: { x: la.x - 6, y: la.y } })).etat : seul;
  const canaux = Array.from({ length: 7 }, (_, i) => ({ x: Math.floor(la.x + 2.2), y: Math.floor(la.y) - 3 + i, depuis: 0 }));
  const mouille = type === 'moulin_eau' ? avecSim(puits, { terrassement: { canaux, fosses: [], remblais: [], projets: [], deblais: 0 } } as Partial<S.Simulation>) : puits;
  const prete = ok(S.activerFours(nourrir(f, pret(mouille)))).etat;
  // Chaque bijou s'ouvre à son niveau : au plus haut, l'établi les montre tous.
  const e = recettes(type).some((r) => (RECETTES_FOUR[r] as RecetteFour).ouvre) ? auPlusHaut(prete) : prete;
  return { e, id: [...e.exterieurs, ...e.meubles].find((x) => x.type === type)!.id };
}
const garnir = (e: EtatJeu, type: IdAtelier): EtatJeu =>
  recettes(type).flatMap((id) => { const r: RecetteFour = RECETTES_FOUR[id]; return [...Object.entries(r.materiaux), ...(r.chaleur ? [['charbon_bois', r.chaleur]] : [])] as [IdRessource, number][]; })
    .reduce((x, [r, q], i) => donner(x, r, q * 2, { x: logis.x + 7 + (i % 3), y: logis.y + 3 + i }), e);

/** Écrits ici à la main : un atelier de plus qui se refuserait doit se remarquer. */
const SEUL_LE_METIER: readonly IdAtelier[] = ['four_fondeur', 'pupitre_copiste', 'etabli_orfevre'];
describe.each(TYPES)('%s', (type) => {
  const { e: vide, id } = avecAtelier(type);
  const metiers = [...new Set(recettes(type).flatMap((r): readonly IdMetier[] => RECETTES_FOUR[r].metiers))];
  it('sa fiche s’ouvre, avec et sans l’artisan du métier', () => {
    for (const depart of [vide, garnir(vide, type)]) for (const qui of [null, ...metiers]) {
      const e = qui ? engager(depart, qui, { x: logis.x + 8, y: logis.y + 9 }) : depart;
      const arrete = avecSim(e, { fours: { ...e.simulation!.fours!, arretes: [id] } });
      for (const x of [e, arrete]) {
        const v = lireAtelier(x, id);
        expect(v?.nom, `${type}, ${qui ?? 'personne'}`).toBe(ATELIERS[type].nom);
        expect(ficheMinerale(x, id)?.titre).toBe(v!.nom);
        // Toutes ses choses, chacune avec toutes ses matières, même quand personne ne saurait les faire.
        const choses = v!.sections.flatMap((s) => s.choses);
        expect(choses.map((c) => c.recette).sort()).toEqual([...recettes(type)].sort());
        for (const c of choses) { const r: RecetteFour = RECETTES_FOUR[c.recette as keyof typeof RECETTES_FOUR]; expect(c.matieres).toHaveLength(Object.keys(r.materiaux).length + (r.chaleur ? 1 : 0)); expect(c.valeur).toBeGreaterThan(0); if (depart !== vide) expect(assezPour(c, 1), `${type}, ${c.recette}`).toBe(true); }
        expect(v!.probleme, type).toBeNull();
        expect(JSON.stringify(v)).not.toMatch(/undefined|NaN/);
      }
      // Et une fois commandé : il commence, ou il attend sa matière ou son artisan ; jamais refusé.
      for (const recette of recettes(type)) {
        const r = commander(e, id, recette, 1);
        expect(r.ok, `${type}, ${recette}, ${qui ?? 'personne'} : ${r.ok ? '' : r.raison}`).toBe(true);
        if (!r.ok) continue;
        const v = lireAtelier(r.etat, id)!;
        // Trois ateliers attendent leur artisan : le four de fondeur, le pupitre du copiste et l'établi d'orfèvre (`metierObligatoire`).
        const sait = !SEUL_LE_METIER.includes(type) || (!!qui && (qui !== 'forgeron' || recette === 'acier'));
        if (sait && depart !== vide) expect(v.ouvrage, `${type}, ${recette}`).not.toBeNull();
        if (v.ouvrage) expect(v.ouvrage.recette).toBe(recette);
        else expect(v.suite).toMatchObject([{ recette, attend: true }]);
      }
    }
  });
});

it('l’enclume sans forgeron : ce qui manque, ce que l’on en tire, et ce qu’en tirerait un forgeron', () => {
  const { e, id } = avecAtelier('enclume');
  const lire = (x: EtatJeu) => { const v = lireAtelier(x, id)!; return { v, clous: v.sections[0]!.choses[0]! }; };
  const seul = lire(e);
  expect(seul.v).toMatchObject({ dit: 'Toi, à défaut d’un forgeron', sans: { titre: 'Un forgeron ferait mieux', sous: '12 poignées de clous au lieu de 9, et plus vite' } });
  expect(seul.clous).toMatchObject({ recette: 'clous', matieres: [{ ressource: 'fer', faut: 2 }, { ressource: 'charbon_bois', faut: 4 }], sort: { quantite: 9 } });
  expect(assezPour(seul.clous, 1)).toBe(false);
  const avec = lire(engager(garnir(e, 'enclume'), 'forgeron', { x: logis.x + 8, y: logis.y + 9 }));
  expect(avec.v.sans).toBeNull();
  expect(avec.clous).toMatchObject({ sort: { quantite: 12 }, qui: { nom: 'Aubin', titre: 'forgeron' } });
});

it('les autres meubles, du soufflet de forge au four à pain : toucher l’un d’eux ne lève aucune erreur', () => {
  const autres = Object.keys(MEUBLES).filter((x) => !Object.hasOwn(ATELIERS, x));
  expect(autres).toEqual(expect.arrayContaining(['soufflet_forge', 'four_pain', 'foyer']));
  const poses = autres.map((type) => ({ id: `essai-${type}`, type, x: logis.x + 3.6, y: logis.y + 3.6, angle: 0, modele: 0, graine: 1, maisonId: f.e.maisons.at(-1)!.id }));
  const e = pret({ ...f.e, meubles: [...f.e.meubles, ...poses] });
  for (const m of poses) expect(() => { ficheMinerale(e, m.id); ficheDe(e, { meubleId: m.id }); }, m.type).not.toThrow();
});
