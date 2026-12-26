import { beforeAll, describe, expect, it } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { CACHES } from '../../src/jeu/interface/ajouts';
import { deplacerOrdre, lireFile } from '../../src/jeu/interface/file';
import { ficheMinerale } from '../../src/jeu/interface/fours';
import { sortesOffertes } from '../../src/jeu/interface/meubler/donnees';
import { RUBRIQUES, sorteDehors, versionsDe } from '../../src/jeu/interface/meubler/rubriques';
import { allumer } from '../../src/jeu/interface/morceaux';
import { sansCaravane } from '../../src/jeu/interface/royaume/exemple';
import { lireRoyaume } from '../../src/jeu/interface/royaume/donnees';
import { brancherCarte, carteDe, nouvellePartieCarte, poserExterieur, poserMeuble } from '../../src/modele';
import * as S from '../../src/simulation';
import { ok } from '../simulation/joueur';
import { type AuPied, metier, miner, profonde, retouche, riche } from '../simulation/mine-outils';
import { blocDe } from '../../src/simulation/roche';
import { telephone } from './outils';

/** Les raccords entre les écrans du premier lot du chapitre 4, faits chacun de leur côté. */
let l: AuPied;
let e: EtatJeu;
beforeAll(() => {
  brancherCarte(generateur, climatPour);
  l = profonde(-3);
  e = miner(allumer(l.e), { filons: [{ bloc: blocDe(l.case_(7)), etage: -2, ressource: 'minerai_fer', reste: 120 }, { bloc: blocDe(l.case_(8)), etage: -3, ressource: 'minerai_argent', reste: 300 }] });
});
const MOI = S.ID_JOUEUR;
const soif = (x: EtatJeu, v: number): EtatJeu => retouche(x, { personnes: x.simulation!.personnes.map((p) => (p.id === MOI ? { ...p, besoins: { ...p.besoins, soif: v } } : p)) });
const cles = (x: EtatJeu): (string | undefined)[] => x.simulation!.personnes.find((p) => p.id === MOI)!.ordres.map((o) => o.cle);

describe('« Ce que je fais » connaît les travaux nouveaux', () => {
  it('chacun a son nom et son dessin', () => {
    const f = S.lireEtages(e)!.etages.flatMap((x) => x.filons)[0];
    const ordres = ['d:soif/boire/joueur', 'd:soif/plein/joueur', 'd:soif/cruche/caravane', 'd:soif/outre/joueur', 'd:etage/effondrer', ...(f ? [`d:etage/${f.id}`] : []), 'd:four/tri'].map((cle, i) => ({ id: `o${i}`, donnePar: MOI, transmis: true, genre: 'travailler' as const, cle: cle.replace('joueur', MOI) }));
    const file = lireFile(retouche(e, { personnes: e.simulation!.personnes.map((p) => (p.id === MOI ? { ...p, ordres } : p)) }))!;
    const lignes = [...(file.maintenant.suivi ? [file.maintenant.suivi] : []), ...file.ensuite];
    expect(lignes.slice(0, 5).map((x) => [x.nom, x.icone])).toEqual([['Boire', 'goutte'], ['Remplir son outre', 'goutte'], ['Remplir la cruche', 'goutte'], ['Coudre une outre', 'goutte'], ['Faire effondrer la mine', 'pioche']]);
    expect(f).toBeDefined();
    expect(lignes[5]!.nom).toMatch(/^Piocher : /);
    expect(lignes[6]!.nom).toBe('Dégrossir des pierres');
    expect(lignes.map((x) => x.nom)).not.toContain('Un travail');
  });
  it('ils changent de place dans la file, sans se perdre', () => {
    let x = metier(soif(e, 0.6), { mineur: 1, fondeur: 1 });
    const filons = S.lireEtages(x)!.etages.flatMap((q) => q.filons).slice(0, 2);
    for (const f of filons) x = ok(S.exploiterFilon(x, MOI, f.id)).etat;
    x = ok(S.boireMaintenant(x)).etat;
    const avant = cles(x);
    expect(avant).toEqual([`d:soif/boire/${MOI}`, ...filons.map((f) => `d:etage/${f.id}`)]);
    expect(lireFile(x)!.mobile).toBe(true);
    const id = x.simulation!.personnes.find((p) => p.id === MOI)!.ordres.at(-1)!.id;
    expect(cles(ok(deplacerOrdre(x, id, -1)).etat)).toEqual([avant[0], avant[2], avant[1]]);
  });
  it('il boit : cela se dit, et ses ordres reprennent', () => {
    const f = S.lireEtages(e)!.etages.flatMap((x) => x.filons)[0]!;
    const x = ok(S.exploiterFilon(metier(e, { mineur: 1 }), MOI, f.id)).etat;
    const boit = retouche(x, { personnes: x.simulation!.personnes.map((p) => (p.id === MOI ? { ...p, activite: { genre: 'boire' as const, etape: 'faire' as const, reste: 5 } } : p)) });
    expect(lireFile(boit)!.maintenant).toMatchObject({ icone: 'goutte', avant: 'Il boit, puis il reprend tes ordres.' });
  });
});

it('la page Royaume montre l’eau de chacun ; sans la soif, elle n’en dit rien', () => {
  expect(lireRoyaume(soif(e, 0.7))!.habitants[0]).toMatchObject({ jauges: { eau: 0.3 }, etat: 'A soif' });
  const { soif: _soif, ...sans } = e.simulation!;
  expect(lireRoyaume({ ...e, simulation: sans } as EtatJeu)!.habitants[0]!.jauges.eau).toBeUndefined();
});

it('la réponse à une annonce se dit, même si une autre bulle est déjà là', () => {
  const t = telephone(e);
  t.s.changerOutil('agir');
  t.s.avis('Une phrase d’avant.');
  t.s.recolte.offre = { cle: 'x', texte: 'Fais-le ?', bouton: 'Oui', dit: 'C’est demandé.', ordre: (x) => ({ ok: true, etat: { ...x } }) };
  t.s.recolte.repondreOffre(true);
  expect(t.s.message?.texte).toBe('C’est demandé.');
  // Un refus garde la dernière phrase : la sienne.
  t.s.recolte.offre = { cle: 'y', texte: 'Fais-le ?', bouton: 'Oui', dit: 'C’est demandé.', ordre: () => ({ ok: false, raison: 'Cela ne se peut pas.' }) };
  t.s.recolte.repondreOffre(true);
  expect(t.s.message?.texte).toBe('Cela ne se peut pas.');
});

it('le râtelier à barres et l’écrin : on les pose, ils se remplissent, leur fiche le dit', { timeout: 120_000 }, () => {
  const d = carteDe(e)!.depart;
  let x = e;
  const ids: Record<string, string> = {};
  for (const type of ['ratelier_barres', 'ecrin_gemmes']) {
    let pose = false;
    for (let k = 0; k < 120 && !pose; k++) {
      const r = poserMeuble(x, { type, point: { x: d.x + 6.5 + (k % 12) * 2, y: d.y + 6.5 + Math.floor(k / 12) * 2 }, modele: 0, angle: 0 });
      if (!r.ok) continue;
      const m = r.etat.meubles.find((q) => !x.meubles.some((v) => v.id === q.id))!;
      ids[type] = m.id;
      x = retouche(r.etat, { faits: [...x.simulation!.faits!, { id: m.id, genre: 'meuble', type, x: m.x, y: m.y, qualite: 1 }] });
      pose = true;
    }
    expect(pose, type).toBe(true);
  }
  x = S.avancer(x, 0.05);
  expect(ficheMinerale(x, ids['ratelier_barres']!)).toMatchObject({ titre: 'Râtelier à barres', infos: [{ texte: 'Rien dedans pour le moment.' }], avance: { texte: '0 sur 60' } });
  x = riche(x, { fer: 6, bronze: 3, diamant: 2, diamant_brut: 25 });
  for (let h = 0; h < 24 * 8 && (x.simulation!.stocks.find((s) => s.objetId === ids['ecrin_gemmes'])?.contenu.diamant_brut ?? 0) < 25; h++) x = S.avancer(x, 1);
  for (let h = 0; h < 24 * 4 && (x.simulation!.stocks.find((s) => s.objetId === ids['ratelier_barres'])?.contenu.fer ?? 0) < 6; h++) x = S.avancer(x, 1);
  expect(ficheMinerale(x, ids['ratelier_barres']!)!.infos).toEqual(expect.arrayContaining([{ ressource: 'fer', texte: 'Fer', etat: `${6 + (S.inventaire(e).fer ?? 0)}` }, { ressource: 'bronze', texte: 'Bronze', etat: '3' }]));
  const ecrin = ficheMinerale(x, ids['ecrin_gemmes']!)!;
  expect(ecrin.titre).toBe('Écrin à gemmes');
  expect(ecrin.infos).toEqual(expect.arrayContaining([expect.objectContaining({ ressource: 'diamant_brut', etat: '25' })]));
  expect(ecrin.lignes.map((q) => q.id)).toContain('tri-diamant');
});

it('le puits de fortune suit la soif, pas les fours', () => {
  expect(CACHES.has('puits_fortune')).toBe(false);
  const puits = sorteDehors('puits_fortune')!;
  expect(versionsDe(puits).map((v) => v.id)).toEqual(['puits_fortune', 'puits']);
  // Bâti avec la soif seule, sans les fours : on y boit, on y remplit son outre.
  const { fours: _fours, ...sans } = e.simulation!;
  const x = { ...e, simulation: sans } as EtatJeu;
  const d = carteDe(x)!.depart;
  const r = ok(poserExterieur(x, { type: 'puits_fortune', point: { x: d.x + 8.5, y: d.y + 8.5 }, modele: 0, angle: 0 })).etat;
  const p = r.exterieurs.at(-1)!;
  const fait = retouche(r, { faits: [...r.simulation!.faits!, { id: p.id, genre: 'exterieur', type: p.type, x: p.x, y: p.y, qualite: 1 }] });
  const t = telephone(soif(fait, 0.6));
  t.s.recolte.ouvrir({ exterieurId: p.id }, p);
  expect(t.s.recolte.lire()!.lignes.map((q) => q.id)).toContain('boire');
});

describe('ce que l’on lit en premier', () => {
  it('le lit tout monté de la caravane passe avant la baignoire, moins chère', () => {
    const neuf = allumer(ok(S.commencer(nouvellePartieCarte({ taille: 'petite', graine: 7 }))).etat);
    const dormir = RUBRIQUES.find((r) => r.sortes.some((s) => s.id === 'lit'))!;
    expect(sortesOffertes(neuf, dormir)[0]!.id).toBe('lit');
    expect(sortesOffertes(sansCaravane(neuf), dormir)[0]!.id).not.toBe('lit');
  });
});
