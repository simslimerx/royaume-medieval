import { expect, it, vi } from 'vitest';
import { JOURS_ANNEE } from '../../src/carte/contrat';
import type { IdRessource } from '../../src/donnees/ressources';
import { auRang } from '../../src/jeu/banc/village';
import type { EtatJeu } from '../../src/jeu/contrat';
import { lireAtelier } from '../../src/jeu/interface/atelier';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { auJour, avecSim, donner, engager, ferme, nourrir } from './ferme';
import { brancher, ok, pret } from './joueur';
import { verifierComptes } from './verifier';

/** Le raisin va au pressoir dès le premier panier : dix-sept mètres de vigne font une cuvée, et ce qui reste attend l'année suivante. */
brancher();
S.lecturesSeveres(true);
vi.setConfig({ testTimeout: 240_000 });

const bilan = (e: EtatJeu, k: 'recolte' | 'perdu' | 'utilise' | 'fabrique', r: IdRessource): number => e.simulation!.bilan[k][r] ?? 0;
const ou = (e: EtatJeu): number => { const s = e.simulation!; return [...s.stocks.map((x) => x.contenu), ...s.personnes.map((p) => p.porte), ...s.fours!.fournees.map((f) => f.apporte)].reduce((n, x) => n + (x.raisin ?? 0), 0); };
const pressoirDe = (e: EtatJeu): string => e.exterieurs.find((o) => o.type === 'pressoir')!.id;
const cuvee = (e: EtatJeu) => S.lireFours(e)!.fours.find((f) => f.objetId === pressoirDe(e))!.fournee;

/** Le matin du premier jour de l'automne : `l` mètres de vigne mûre et taillée, un pressoir et des tonneaux bâtis, au niveau 17. */
function vendange(l: number, qui: 'vigneron' | 'seul', graine = 1): { e: EtatJeu; c: { x: number; y: number } } {
  const f = ferme({ graine });
  const c = { x: f.o.x + f.l + 7, y: f.o.y + 9 };
  let e = auRang(nourrir(f, pret(f.e)), 4, 17);
  const [x, y] = [f.o.x + 1, f.o.y + 6];
  for (let i = 0; l > 17 * i; i++) e = ok(M.creerTraceObjet(e, { type: 'rang_vigne', points: [{ x, y: y + 2 * i }, { x: x + Math.min(17, l - 17 * i), y: y + 2 * i }] })).etat;
  e = ok(M.poserExterieur(e, { type: 'pressoir', point: { x: f.o.x + 5, y: f.o.y + f.h + 4 } })).etat;
  e = pret(ok(M.poserMeuble(e, { type: 'tonneau', point: { x: f.o.x + f.l + 7.8, y: f.o.y + 4.9 }, angle: 0 })).etat);
  const taille = e.traces.filter((t) => t.type === 'rang_vigne').map((t) => ({ a: t.trace[0]!, b: t.trace[1]! }));
  e = auJour(avecSim(e, { treilles: { an: 1, taille, vendange: [] } }), JOURS_ANNEE + 23);
  e = donner(donner(e, 'pain', 60, c), 'bois', 60, c);
  if (qui === 'vigneron') e = engager(e, 'vigneron', { x: c.x + 1, y: c.y });
  return { e: avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.contrat ? { ...p, contrat: { ...p.contrat, abrite: 1e9 } } : p)) }), c };
}
const CAS = [17, 18, 20, 24, 32].flatMap((l) => (['vigneron', 'seul'] as const).map((qui) => [l, qui, 1] as const));
/** Ce que le jeu promet, sur sept pays : dix-huit mètres avec un vigneron, dix-neuf seul. */
const PROMIS = [1, 2, 3, 4, 6, 8, 9].flatMap((graine) => [[18, 'vigneron', graine], [19, 'seul', graine]] as const).filter(([l, , graine]) => graine > 1 || l === 19);
it.each([...CAS, ...PROMIS])('%i mètres, %s, pays %i : ce que l’on presse la première année, et la seconde ; pas une grappe de créée ni d’oubliée', (l, qui, graine) => {
  const { e: e0, c } = vendange(l, qui, graine);
  let e = e0;
  const vins: number[] = [];
  for (let j = 0; j < JOURS_ANNEE + 20; j++) {
    // Seul, le joueur dit seulement de tailler et de vendanger : jamais de presser.
    if (qui === 'seul') for (const t of e.traces) if (S.lireRang(e, t.id)?.travail && !e.simulation!.personnes.some((p) => p.ordres.some((o) => o.cle === `f:${t.id}`))) { const r = S.ordonner(e, S.ID_JOUEUR, { genre: 'cueillir', exterieurId: t.id }); if (r.ok) e = r.etat; }
    e = S.avancer(j % 4 ? e : donner(donner(e, 'pain', 24, c), 'bois', 12, c), 24);
    verifierComptes(e);
    // Tout panier cueilli est pressé, perdu, dans le pressoir, à terre ou dans les bras.
    expect(bilan(e, 'utilise', 'raisin') + bilan(e, 'perdu', 'raisin') + ou(e)).toBeCloseTo(bilan(e, 'recolte', 'raisin'), 4);
    if (j !== 19 && j !== JOURS_ANNEE + 19) continue;
    vins.push(bilan(e, 'fabrique', 'vin'));
    // Ce qui n'a pas fait une cuvée attend, se dit dans la fiche, et n'est pas une alerte de toute l'année.
    if (cuvee(e)) expect(cuvee(e)).toMatchObject({ etape: 'charger', raison: expect.stringMatching(/^Le raisin attend dans ton pressoir, sans se perdre : il en manque encore \d+ paniers? de raisin, que la prochaine vendange apportera\./) });
    // À l'écran : la phrase entière en haut de la fenêtre, et rien en rouge.
    if (cuvee(e)) expect(lireAtelier(e, pressoirDe(e))).toMatchObject({ note: cuvee(e)!.raison, ouvrage: { mal: false, etat: 'Attend la prochaine vendange' } });
    expect(cuvee(e)?.raison?.includes(S.CONSEIL_VIGNE) ?? false).toBe(!!cuvee(e) && l < (qui === 'seul' ? 19 : 18));
    expect(S.alertes(e).filter((x) => /raisin|pressoir/.test(x.phrase))).toEqual([]);
  }
  expect(bilan(e, 'recolte', 'raisin')).toBeCloseTo(2 * l, 4);
  // Seul sur dix-sept mètres, il cueille puis porte : il manque un demi-panier la première année, et la vendange suivante complète la cuvée.
  // Seul sur dix-huit mètres, rien n'est promis : les deux cuvées se font dans quatre pays sur sept, sinon l'une attend la vendange suivante.
  // Dix-sept mètres avec un vigneron, sous le minimum annoncé, non plus : la seconde manque si tous deux cueillent sans que personne porte (un pays sur sept).
  if (l === 18 && qui === 'seul') expect(vins[1]).toBeGreaterThanOrEqual(8);
  else if (l === 17 && qui === 'vigneron') { expect(vins[0]).toBe(8); expect(vins[1]).toBeGreaterThanOrEqual(8); }
  else expect(vins).toEqual(l === 17 && qui === 'seul' ? [0, 8] : [8, 16]);
});

it('le pressoir à qui l’on a dit d’attendre ne prend rien de lui-même', () => {
  let { e } = vendange(17, 'vigneron');
  e = S.avancer(ok(S.reglerAtelier(e, pressoirDe(e), false)).etat, 24 * 6);
  expect(bilan(e, 'recolte', 'raisin')).toBeCloseTo(17, 4);
  expect(cuvee(e)).toBeUndefined();
});
it('commandé avant la vendange, le pressoir le dit ; un rang trop court aussi, tant que la promesse n’est pas tenue : dix-huit mètres avec un vigneron, dix-neuf seul', () => {
  const { e } = vendange(17, 'seul');
  const f = ok(S.lancerFournee(e, { objetId: pressoirDe(e), recette: 'vin' })).etat;
  expect(cuvee(f)!.raison).toBe(`Il manque 16 paniers de raisin : la prochaine vendange les apportera. ${S.CONSEIL_VIGNE}`);
  const dit = (x: EtatJeu): string => S.lireRang(x, x.traces.find((t) => t.type === 'rang_vigne')!.id)!.dit;
  expect(dit(e)).toContain(S.CONSEIL_VIGNE);
  expect(dit(vendange(18, 'seul').e)).toContain(S.CONSEIL_VIGNE);
  expect(dit(vendange(19, 'seul').e)).not.toContain('Pour presser');
  expect(dit(vendange(17, 'vigneron').e)).toContain(S.CONSEIL_VIGNE);
  expect(dit(vendange(18, 'vigneron').e)).not.toContain('Pour presser');
});
