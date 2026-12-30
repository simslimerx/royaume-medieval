import { describe, expect, it, vi } from 'vitest';
import type { IdRessource } from '../../src/donnees/ressources';
import { coutRessource } from '../../src/economie';
import type { EtatJeu } from '../../src/jeu/contrat';
import { batiTout } from '../../src/jeu/banc/ferme';
import { domaine, familles, uneVieilleFamille } from '../../src/jeu/banc/domaine';
import { auDebutDe, auRang, regler, unVillage, uneVille, village } from '../../src/jeu/banc/village';
import * as M from '../../src/modele';
import { type Alea, creerAlea } from '../../src/rendu/alea';
import * as S from '../../src/simulation';
import { ACHATS } from '../../src/simulation/donnees/attelage';
import { FONDER } from '../../src/simulation/donnees/familles';
import { TOIT } from '../../src/simulation/donnees/village';
import { VILLAGE_NEUF } from '../../src/simulation/familles-etat';
import { comparer, comparerArgent, comparerGreniers, ecarts, installees, tenter, valeur } from './comptes';
import { avecSim, donner, engager } from './ferme';
import { brancher, ok } from './joueur';

/**
 * ESSAI PERMANENT, suite de `conservation.test.ts` : l'argent, le grain et les vivres des familles. Après chaque geste et chaque tiers de journée :
 * 1. pièces du joueur, des familles et du marchand : elles ne changent que par le grand livre, un prêt, un gage ou une leçon ;
 * 2. greniers des familles : ils ne changent que par le grand livre ;
 * 3. ce qui passe d'un grenier à la réserve du joueur, ou l'inverse, vaut la même chose des deux côtés ;
 * 4. les réserves du joueur : comme dans les autres essais.
 */
brancher();
vi.setConfig({ testTimeout: 120_000 });
const D = domaine();
const pieces = (e: EtatJeu): number => e.simulation!.pieces;
const avecPieces = (e: EtatJeu, n: number): EtatJeu => avecSim(e, { pieces: n });
/** Ce que l'étal du joueur a vendu aux familles depuis le début, au prix du catalogue. */
const etalVendu = (e: EtatJeu): number => (Object.entries(village(e).etal ?? {}) as [IdRessource, { vendu?: number }][]).reduce((n, [r, x]) => n + (x.vendu ?? 0) * coutRessource(r), 0);
/** 3. Les deux livres disent la même chose. `geste` : entre deux gestes du joueur, seuls le loyer entre et l'étal sort. */
function comparerLesLivres(a: EtatJeu, b: EtatJeu, ou: string, geste: string | null): void {
  const [l, m] = [village(a).livre, village(b).livre];
  const de = (quoi: 'achete' | 'vendu'): number => valeur(b.simulation!.bilan[quoi]) - valeur(a.simulation!.bilan[quoi]);
  const voulu = { achete: m.verse - l.verse + (geste === 'acheter' ? m.vendu - l.vendu : 0), vendu: geste === null ? etalVendu(b) - etalVendu(a) : m.recu - l.recu };
  for (const quoi of ['achete', 'vendu'] as const) if (Math.abs(de(quoi) - voulu[quoi]) > 1e-5) throw new Error(`${ou} : ${quoi === 'achete' ? 'entré chez le joueur' : 'sorti de chez le joueur'} pour ${de(quoi).toFixed(3)}, et ${voulu[quoi].toFixed(3)} au livre des familles`);
}
/** Tout, d'un coup : après un geste (son nom), ou après un moment qui passe (null). */
function verifier(a: EtatJeu, b: EtatJeu, ou: string, geste: string | null): void {
  comparerArgent(a, b, ou);
  comparerGreniers(a, b, ou);
  comparer(ecarts(a), b, ou);
  if (a.simulation!.familles?.village && b.simulation!.familles?.village) comparerLesLivres(a, b, ou, geste);
}
const avancer = (e: EtatJeu, heures: number, ou: string): EtatJeu => { const b = S.avancer(e, heures); verifier(e, b, ou, null); return b; };
const faire = (e: EtatJeu, r: { ok: boolean }, ou: string, geste = 'geste'): EtatJeu => { const b = tenter(e, r); verifier(e, b, ou, geste); return b; };
/** Une place pour cette famille, louée ou vendue ; null : il n'y en a plus. */
function installer(e: EtatJeu, id: string, facon: 'loue' | 'vendue'): S.ResultatTache | null {
  for (const [l, h] of [[10, 8], [12, 10], [20, 16]] as const) for (let y = D.pre.y - 4; y < D.pre.y + 24; y++) for (let x = D.pre.x; x < D.pre.x + 25; x++) {
    const p = { x, y, l, h };
    if (!S.trierParcelle(e, id, p)?.valide) continue;
    const r = S.installerFamille(e, id, facon, p);
    if (r.ok) return r;
  }
  return null;
}

const COURANTS: readonly IdRessource[] = ['pain', 'legumes', 'bois', 'poterie', 'tissu', 'farine', 'biere'];
type Geste = (e: EtatJeu, a: Alea) => S.ResultatTache | null;
const chez = (e: EtatJeu, a: Alea): string => { const l = installees(e); return l.length ? a.choix(l).id : ''; };
const GESTES: Readonly<Record<string, Geste>> = {
  acheter: (e, a) => { const l = S.lireAuVillage(e)?.offres.filter((o) => o.quantite > 0 && o.famille !== 'boutique') ?? []; if (!l.length) return null; const o = a.choix(l); return S.acheterAuVillage(e, o.famille, o.ressource, a.entier(1, Math.min(6, o.quantite))); },
  etal: (e, a) => S.reglerEtal(e, a.choix(COURANTS), a.chance(0.85) ? { prix: a.entre(0.7, 1.1), garde: a.entier(0, 20) } : null),
  commander: (e, a) => S.commanderMeuble(e, a.choix(['table_bois', 'armoire', 'banc_bois', 'coffre'])),
  bras: (e, a) => S.repondreBras(e, a.chance(0.8)),
  rappeler: (e) => S.rappelerBras(e),
  donner: (e, a) => S.donnerVivres(e, chez(e, a)),
  offrir: (e, a) => S.offrirCadeau(e, chez(e, a)),
  toit: (e, a) => S.reparerLeurToit(e, chez(e, a)),
  impots: (e, a) => S.reglerImpots(e, { loyer: a.entier(0, 40), taille: a.entier(0, 15) }),
  grace: (e) => S.faireGrace(e),
  renvoyer: (e, a) => (installees(e).length > 3 ? S.renvoyerFamille(e, chez(e, a)) : null),
  preter: (e, a) => S.repondreEmprunt(e, a.chance(0.85)),
  effacer: (e) => { const f = installees(e).find((x) => x.compte.dette?.a === 'toi'); return f ? S.effacerDette(e, f.id) : null; },
  racheter: (e) => { const l = e.simulation!.familles!.laissees?.[0]; return l ? S.racheterMaison(e, l.id) : null; },
  accueillir: (e, a) => { const f = familles(e).find((x) => x.etape === 'attend'); return !f ? null : a.chance(0.2) ? S.refuserFamille(e, f.id) : a.chance(0.4) ? S.logerFamille(e, f.id, D.vide, a.chance(0.5)) : installer(e, f.id, a.chance(0.5) ? 'loue' : 'vendue'); },
  payer: (e, a) => { const l = e.simulation!.personnes.filter((p) => p.contrat?.salaire); return l.length ? S.payer(e, a.choix(l).id, a.entier(1, 3)) : null; },
  renvoyer_ouvrier: (e, a) => { const l = e.simulation!.personnes.filter((p) => p.contrat?.salaire); return l.length > 1 && a.chance(0.3) ? S.renvoyer(e, a.choix(l).id) : null; },
};
/** Combien de fois chaque geste a vraiment été fait, toutes graines ensemble : un geste toujours refusé ne vérifierait rien. */
const faits: Record<string, number> = {};
const jouees = new Set<number>();

describe('l’argent et les greniers des familles', () => {
  const GRAINES = [1, 2, 3, 4] as const;
  it.each(GRAINES)('un village où l’on achète, prête, donne, renvoie, rachète et embauche (graine %i)', (graine) => {
    const a = creerAlea(1000 + graine);
    jouees.add(graine);
    let e = auDebutDe(unVillage(6), graine % 2 ? 'ordinaire' : 'disette');
    e = auRang(e, a.entier(3, 5), 24);
    // Des greniers presque vides et des bourses maigres : c'est là que l'on emprunte, que l'on demande et que l'on s'en va.
    if (graine % 2 === 0) e = regler(e, { grenier: 12, cote: 0 }, { bourse: 20 });
    // Un toit qui fuit chez l'une, une dette envers le joueur chez l'autre.
    const [une, autre] = installees(e);
    e = regler(e, { toit: TOIT.fuit }, {}, une!.id);
    e = regler(e, { dette: { a: 'toi', capital: 50, prete: 50, courus: 0, maj: e.simulation!.pas, depuis: e.simulation!.pas } }, {}, autre!.id);
    for (const [i, m] of (['potier', 'paysan', 'menuisier'] as const).entries()) e = engager(e, m, { x: D.o.x + 9 + i, y: D.o.y + 9 });
    const { pas } = e.simulation!;
    // L'un d'eux est là depuis assez longtemps pour vouloir une terre.
    e = avecSim(e, { pieces: 900, personnes: e.simulation!.personnes.map((p, i) => (p.contrat ? { ...p, contrat: { salaire: a.entier(2, 5), payeJusqua: pas + 1440, depuis: p.id === 'ouvrier-potier' ? pas - (FONDER.jours - 1) * 1440 : pas, abrite: 1e9 } } : { ...p, x: D.o.x + 9 + i, y: D.o.y + 10 })) });
    for (const [i, r] of ([...COURANTS, 'paille'] as const).entries()) e = donner(e, r, a.entier(20, 90), { x: D.o.x + 8 + 2 * i, y: D.o.y + 11 });
    e = ok(S.activerMobilier(e)).etat;
    for (let jour = 1; jour <= 20; jour++) for (let k = 0; k < 3; k++) {
      const ou = `village, graine ${graine}, jour ${jour}`;
      for (let g = 0; g < 2; g++) {
        // Quelqu'un attend une réponse : on lui répond une fois sur deux.
        const v = village(e);
        const presses = [...(familles(e).some((f) => f.etape === 'attend') ? ['accueillir'] : []), ...(v.emprunt ? ['preter'] : []), ...(v.bras ? [v.bras.etape === 'la' ? 'rappeler' : 'bras'] : []), ...(e.simulation!.familles!.laissees?.length ? ['racheter'] : []), ...(installees(e).some((f) => f.compte.toit >= TOIT.fuit) ? ['toit'] : [])];
        const nom = a.choix(presses.length && a.chance(0.5) ? presses : Object.keys(GESTES));
        // La bourse à sec, de temps en temps : gages en retard, prêts refusés.
        if (a.chance(0.04)) e = avecPieces(e, a.entier(0, 30)); else if (pieces(e) < 200 && a.chance(0.3)) e = avecPieces(e, 900);
        const r = GESTES[nom]!(e, a);
        if (!r?.ok) continue;
        faits[nom] = (faits[nom] ?? 0) + 1;
        e = faire(e, r, `${ou}, ${nom}`, nom);
      }
      e = avancer(e, 8, ou);
      // Qui attend une terre a parfois de quoi la payer, tout de suite ou à crédit : sa bourse ne compte qu'une fois chez elle.
      e = avecSim(e, { familles: { ...e.simulation!.familles!, familles: familles(e).map((f) => (f.etape === 'attend' && !f.fondateur ? { ...f, bourse: a.entier(40, 900) } : f)) } });
    }
  });
  it('chaque geste a été fait au moins une fois', () => {
    // Une graine jouée seule (`-t`) ne dit rien des autres.
    if (jouees.size === GRAINES.length) expect(Object.keys(GESTES).filter((g) => !faits[g])).toEqual([]);
  });
});

/** Passe le temps par morceaux de tant d'heures, comptes compris, jusqu'à ce que ce soit vrai. */
function jusqua(e: EtatJeu, vrai: (e: EtatJeu) => boolean, jours: number, ou: string, pas = 6): EtatJeu {
  for (let h = 0; h < jours * 24 && !vrai(e); h += pas) e = avancer(e, pas, ou);
  expect(vrai(e), ou).toBe(true);
  return e;
}
/** La vieille famille, avec de la place au village et personne d'autre en route. */
const vieille = (): EtatJeu => { const e = auRang(uneVieilleFamille(), 2, 8); return avecSim(e, { pieces: 1000, familles: { ...e.simulation!.familles!, prochaine: Number.MAX_SAFE_INTEGER, familles: [], village: VILLAGE_NEUF } }); };
const enAttente = (e: EtatJeu): S.Famille | undefined => familles(e).find((f) => f.etape === 'attend');

describe('l’argent de ta famille', () => {
  it('une terre donnée à un enfant : refusée ou sans réponse, l’aide revient ; acceptée, elle est dans sa bourse', () => {
    const e = vieille();
    const d = faire(e, S.donnerUneTerre(e, 'enfant-2', 150), 'terre donnée');
    expect(pieces(e) - pieces(d)).toBe(150);
    expect(pieces(faire(d, S.refuserFamille(d, enAttente(d)!.id), 'terre refusée'))).toBe(pieces(e));
    expect(pieces(jusqua(d, (x) => !enAttente(x), 6, 'terre sans réponse'))).toBe(pieces(e));
    const f = enAttente(d)!;
    const chez = jusqua(faire(d, installer(d, f.id, 'loue')!, 'terre acceptée'), (x) => installees(x).length > 0, 30, 'terre bâtie', 24);
    expect(installees(chez)[0]!.bourse).toBe(150);
  });
  it('une terre, puis une dot avant la réponse : l’aide pour la terre revient, elle ne se perd pas', () => {
    const e = vieille();
    let x = faire(e, S.donnerUneTerre(e, 'enfant-2', 150), 'terre donnée');
    x = faire(x, S.doter(x, 'enfant-2', 80), 'dot');
    x = jusqua(x, (y) => !enAttente(y), 6, 'après la dot');
    expect(pieces(x)).toBe(pieces(e) - 80);
    // Et s'il prend ta suite avant la réponse, il la retrouve dans la bourse de la maison.
    let y = faire(e, S.donnerUneTerre(e, 'enfant-2', 150), 'terre donnée');
    y = faire(y, S.choisirHeritier(y, 'enfant-2'), 'héritier');
    y = jusqua(faire(y, S.passerLaMain(y), 'main passée'), (z) => !enAttente(z), 6, 'après la main passée');
    expect(pieces(y)).toBe(pieces(e));
  });
  it('passer la main au milieu d’une leçon : seul ce qui n’a pas servi est rendu', () => {
    let e = vieille();
    // L'aînée des filles sait un métier que l'on ne connaît pas.
    e = avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === 'enfant-2' ? { ...p, metiers: { ...p.metiers, forgeron: 1 } } : p)) });
    let x = faire(e, S.prendreLecon(e, 'enfant-2', 'forgeron'), 'leçon');
    x = jusqua(x, (y) => (y.simulation!.lecons?.enCours?.fait ?? 0) > 3, 3, 'leçon commencée', 0.5);
    const { pieces: prix, fait } = x.simulation!.lecons!.enCours!;
    const y = faire(x, S.passerLaMain(x), 'main passée pendant une leçon');
    expect(pieces(y) - pieces(x)).toBe(Math.round(prix * (1 - fait / 8)));
  });
  it('noces avec une fille du village : sa dot passe d’une bourse à l’autre', () => {
    let e = auDebutDe(unVillage(1), 'ordinaire');
    const f = installees(e)[0]!;
    const { pas } = e.simulation!;
    const promise = `${f.id}/9`;
    e = avecSim(e, { lignee: { enfants: [], nes: 0, livre: [], cours: { [promise]: { barre: 95, maj: pas } } }, familles: { ...e.simulation!.familles!, prochaine: Number.MAX_SAFE_INTEGER, familles: [{ ...f, bourse: 260, membres: [...f.membres, { id: promise, nom: 'Mahaut', sexe: 'femme', ne: pas - 21 * 48 * 1440, parents: [f.membres[0]!.id], metier: 'paysan' }] }] } });
    e = ok(M.poserMeuble(e, { type: 'paillasse', point: { x: D.o.x + 6.2, y: D.o.y + 5.4 }, angle: 0 })).etat;
    e = donner(batiTout(e), 'pain', 200, { x: D.o.x + 9, y: D.o.y + 9 });
    let x = faire(e, S.demanderEnMariage(e, promise), 'demande');
    x = jusqua(x, (y) => y.simulation!.personnes.some((p) => p.parente?.conjoint === S.ID_JOUEUR), 10, 'noces', 1);
    expect(x.simulation!.lignee!.livre.at(-1)!.n).toBeGreaterThanOrEqual(50);
    expect(installees(x)[0]!.membres.some((m) => m.id === promise)).toBe(false);
  });
});

describe('chez le marchand, et chez le seigneur', () => {
  /** Le marchand tient son étal ; de quoi payer, loger et nourrir des bêtes. */
  const auMarche = (): EtatJeu => {
    let e = jusqua(avecPieces(donner(D.e, 'pain', 200, { x: D.o.x + 9, y: D.o.y + 9 }), 900), (x) => x.simulation!.personnes.some((p) => p.etal?.etape === 'tenir'), 20, 'marchand', 3);
    for (const i of [0, 1, 2]) e = donner(e, 'fourrage', 90, { x: D.o.x + 12 + 3 * i, y: D.o.y + 12 });
    return avecPieces(e, 2000);
  };
  const bourse = (e: EtatJeu): number => e.simulation!.personnes.find((p) => p.etal)!.etal!.bourse;
  it('un âne, un cheval, une charrette : leur prix entre dans sa bourse, et il peut t’en acheter davantage', () => {
    const e = auMarche();
    let x = e;
    for (const [quoi, geste] of [['ane', (y: EtatJeu) => S.acheterBete(y, 'ane')], ['cheval', S.acheterCheval], ['charrette', S.acheterCharrette]] as const) {
      const b = faire(x, ok(geste(x)), quoi, 'geste');
      expect(pieces(x) - pieces(b), quoi).toBe(ACHATS.prix[quoi]);
      expect(bourse(b) - bourse(x), quoi).toBe(ACHATS.prix[quoi]);
      x = b;
    }
    // Un lot que sa bourse du matin ne pouvait pas payer.
    const etal = x.simulation!.personnes.find((p) => p.etal)!;
    const pres = (y: EtatJeu, n: number): EtatJeu => donner(avecSim(y, { personnes: y.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, x: etal.x + 2, y: etal.y + 2, chemin: [] } : p)) }), 'tissu', n, { x: etal.x + 3, y: etal.y + 3 });
    let n = 5;
    while (S.echanger(pres(e, n), { tissu: n }, {}).ok) n += 5;
    expect((S.echanger(pres(e, n), { tissu: n }, {}) as { raison: string }).raison).toMatch(/dans sa bourse/);
    const riche = pres(x, n);
    const vendu = ok(S.echanger(riche, { tissu: n }, {})).etat;
    comparerArgent(riche, vendu, 'vente');
    expect(pieces(vendu) - pieces(riche)).toBe(bourse(riche) - bourse(vendu));
  });
  it('du terrain : le seigneur prend le prix annoncé, ni plus ni moins', () => {
    const e = avecSim(D.e, { pieces: 900, terrainOffert: 0 });
    // Une bande de trois mètres, juste au-delà de ce que l'on a.
    const y0 = Math.floor(D.o.y) + 15;
    let x0 = Math.floor(D.o.x) + 10;
    while (M.estAMoi(e, x0, y0)) x0--;
    const bord = Array.from({ length: 30 }, (_, i) => ({ x: x0 - (i % 3), y: y0 + Math.floor(i / 3) })).filter((c) => !M.estAMoi(e, c.x, c.y));
    const d = S.devisAchat(e, bord);
    expect(d.pieces).toBeGreaterThan(0);
    const b = ok(S.acheterTerrain(e, bord)).etat;
    comparerArgent(e, b, 'terrain', -d.pieces);
    expect(pieces(b)).toBe(900 - d.pieces);
    comparer(ecarts(e), b, 'terrain');
    comparerGreniers(e, b, 'terrain');
  });
});

describe('emprunter, rendre, être saisi', () => {
  it.each(['rendu', 'saisi'] as const)('un prêt %s : chaque pièce vient du prêteur ou lui revient', (fin) => {
    let e = auRang(auDebutDe(unVillage(1), 'ordinaire'), 3, 12);
    e = avecSim(e, { familles: { ...e.simulation!.familles!, prochaine: Number.MAX_SAFE_INTEGER } });
    e = ok(S.activerRoles(ok(S.activerMobilier(e)).etat)).etat;
    // Une terre et la maison vide : de quoi être saisi d'une maison que l'on rachète ensuite.
    const maison = S.lirePrets(e)!.gages.find((g) => g.genre === 'maison')!;
    e = avecPieces(e, 100);
    e = faire(e, S.emprunter(e, 'suzerain', Math.floor(maison.valeur * 0.8), [maison.cle]), 'emprunt');
    e = jusqua(e, (x) => !!x.simulation!.prets!.liste.length, 5, 'lettre');
    const id = e.simulation!.prets!.liste[0]!.id;
    e = faire(e, S.rendrePret(e, id, 40), 'une part rendue');
    e = faire(e, S.prolongerPret(e, id), 'plus de temps');
    if (fin === 'rendu') { e = avancer(avecPieces(e, 3000), 24, 'intérêts'); e = faire(e, S.rendrePret(e, id, 3000), 'tout rendu'); expect(e.simulation!.prets!.liste).toEqual([]); return; }
    for (let j = 0; j < 70 && e.simulation!.prets!.liste.length; j++) e = avancer(avecPieces(e, 25), 24, `endetté, jour ${j}`);
    const l = e.simulation!.familles!.laissees!.find((x) => x.saisie)!;
    e = avecPieces(e, 4000);
    faire(e, S.racheterMaison(e, l.id), 'rachat au prêteur');
  });
  it.each([
    ['un seul diamant', { diamant: 1 }],
    ['de tout, du moins cher au plus cher', { diamant: 2, tissu: 4, poterie: 3, laine: 5 }],
    ['presque rien', { poterie: 2 }],
  ] as const)('saisi jusque dans les marchandises (%s) : ce qui part vaut la dette, ni plus ni moins', (_quoi, biens) => {
    let e = auRang(auDebutDe(unVillage(1), 'ordinaire'), 3, 12);
    e = avecSim(e, { familles: { ...e.simulation!.familles!, prochaine: Number.MAX_SAFE_INTEGER } });
    e = ok(S.activerRoles(ok(S.activerMobilier(e)).etat)).etat;
    const maison = S.lirePrets(e)!.gages.find((g) => g.genre === 'maison')!;
    // Personne ne range : un diamant mis au coffre ne se saisirait plus.
    e = avecPieces(ok(S.reglerImportance(e, 'ranger', 0)).etat, 100);
    e = faire(e, S.emprunter(e, 'suzerain', Math.floor(maison.valeur), [maison.cle]), 'emprunt');
    e = jusqua(e, (x) => !!x.simulation!.prets!.liste.length, 5, 'lettre');
    for (const [r, q] of Object.entries(biens) as [IdRessource, number][]) e = donner(e, r, q, { x: D.o.x + 9, y: D.o.y + 9 });
    while (S.lirePrets(e)!.prets[0]!.jours) e = avancer(avecPieces(e, 25), 6, 'endetté');
    let a = e;
    while (S.lirePrets(e)!.prets.length) {
      a = e;
      e = S.avancer(e, 1);
      // Tout, sauf les livres des familles : elles ne sont pour rien dans ce qu'un prêteur emporte.
      comparerArgent(a, e, 'saisie');
      comparerGreniers(a, e, 'saisie');
      comparer(ecarts(a), e, 'saisie');
    }
    const [s, t] = [a.simulation!, e.simulation!];
    const pris = valeur(t.bilan.vendu) - valeur(s.bilan.vendu);
    const rendu = t.prets!.livre.recu - s.prets!.livre.recu;
    const poche = t.prets!.livre.rendu - s.prets!.livre.rendu;
    const l = t.familles!.laissees!.find((x) => x.saisie)!;
    const du = S.lirePrets(a)!.prets[0]!.du;
    const saisissable = valeur(biens);
    // La bourse, la maison et les marchandises, moins ce qu'il rend : toute la dette, ou tout ce qu'il y avait à prendre. À une pièce près : il compte en pièces entières.
    const paye = poche + l.terre.prix! + pris - rendu;
    if (saisissable < du - poche - l.terre.prix!) { expect(pris).toBeCloseTo(saisissable, 6); expect(rendu).toBe(0); expect(paye).toBeLessThan(du); } else expect(Math.abs(paye - du)).toBeLessThanOrEqual(2);
    expect(pieces(e)).toBe(pieces(a) - poche + rendu);
  });
});

describe('une ville', () => {
  it('trente-cinq familles pendant un an : pas une pièce, pas un grain de trop', () => {
    let e = uneVille(auDebutDe(unVillage(6), 'ordinaire'), 35);
    expect(installees(e).length).toBe(35);
    e = ok(S.reglerEtal(donner(e, 'pain', 600, { x: D.o.x + 12, y: D.o.y + 9 }), 'pain', { prix: 0.8, garde: 100 })).etat;
    const avant = village(e).livre;
    for (let jour = 1; jour <= 48; jour++) e = avancer(e, 24, `ville, jour ${jour}`);
    const l = village(e).livre;
    // Rien de tout cela n'est resté à zéro : l'essai a bien vu passer ce qu'il compte.
    for (const k of ['produit', 'mange', 'besoins', 'vendu', 'achete', 'bati', 'piecesVenues', 'piecesParties', 'piecesVersees', 'echange'] as const) expect(l[k] - avant[k], k).toBeGreaterThan(0);
  });
});
