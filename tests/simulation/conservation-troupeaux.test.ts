import { describe, expect, it, vi } from 'vitest';
import type { EtatJeu } from '../../src/jeu/contrat';
import * as M from '../../src/modele';
import { type Alea, creerAlea } from '../../src/rendu/alea';
import * as S from '../../src/simulation';
import { BETES, SOINS } from '../../src/simulation/donnees/attelage';
import { ELEVAGE, ESPECES, PRE, SURNOMBRE } from '../../src/simulation/donnees/elevage';
import { comparer, comparerArgent, ecarts, tenter } from './comptes';
import { type Ferme, auJour, autreEnclos, avecSim, batiTout, donner, el, engager, ferme, nourrir, regler, remplir, troupe } from './ferme';
import { chargesDeFumier } from '../../src/simulation/lots';
import { brancher, ok } from './joueur';

/**
 * ESSAI PERMANENT, suite de `conservation.test.ts` : les troupeaux. Heure par heure, pour chaque sorte de bête :
 * 1. têtes d'avant + naissances − vendues − abattues − prises par le renard = têtes d'après, toujours entières ;
 * 2. chaque bête vendue l'est à son prix, pris dans la bourse du marchand ; chaque bête abattue donne sa viande, sa peau, son suif, une fois ;
 * 3. œufs, lait et laine ne dépassent jamais ce que ces bêtes-là peuvent donner, et ce qui attend d'être ramassé ne s'évanouit pas ; le foin vient des prés, et il n'en est pas mangé plus que la faim des bêtes ;
 * 4. le fumier : le tas ne grossit que de ce que ces bêtes-là en font, et ne maigrit que de ce qu'un champ a reçu ;
 * 5. les réserves : comme dans les autres essais. L'âne, le cheval et les charrettes sont toujours là, une fois chacun.
 */
brancher();
vi.setConfig({ testTimeout: 120_000 });
type Tetes = Record<S.EspeceElevage, number>;
const ZERO = (): Tetes => Object.fromEntries(ESPECES.map((x) => [x, 0])) as Tetes;
const petits = (t: S.Troupe): number => (t.petits ?? []).reduce((n, p) => n + p.nombre, 0);
const tetes = (e: EtatJeu): Tetes => { const n = ZERO(); for (const c of el(e).enclos) for (const t of c.troupes) n[t.espece] += t.adultes + petits(t); return n; };
const recolte = (e: EtatJeu, r: keyof S.Contenu): number => e.simulation!.bilan.recolte[r] ?? 0;
const enAttente = (e: EtatJeu, r: keyof S.Contenu): number => el(e).enclos.reduce((n, c) => n + (c.attente[r] ?? 0), 0);
const prixVendu = (x: S.EspeceElevage): number => Math.floor(ELEVAGE[x].prix * SURNOMBRE.part);
const attelage = (e: EtatJeu): string => { const a = e.simulation!.attelage!; return [...a.betes, ...a.charrettes].map((x) => x.id).sort().join(); };
/** Ce que l'on a vu passer, pour savoir que l'essai a bien vérifié quelque chose. */
interface Vu { nees: number; vendues: number; abattues: number; renard: number; lait: number; oeufs: number; tondus: number; laine: number; foin: number; mange: number; fumier: number; epandu: number; gestes: Record<string, number> }
const RIEN = (): Vu => ({ nees: 0, vendues: 0, abattues: 0, renard: 0, lait: 0, oeufs: 0, tondus: 0, laine: 0, foin: 0, mange: 0, fumier: 0, epandu: 0, gestes: {} });

/** Une heure passe. */
function uneHeure(a: EtatJeu, ou: string, vu: Vu): EtatJeu {
  const b = S.avancer(a, 1);
  const faute = (quoi: string): never => { throw new Error(`${ou} : ${quoi}`); };
  comparer(ecarts(a), b, ou);
  comparerArgent(a, b, ou);
  if (attelage(a) !== attelage(b)) faute(`bêtes de trait et charrettes : ${attelage(a)}, puis ${attelage(b)}`);
  const recente = (pas: number): boolean => pas > a.simulation!.pas;
  const [avant, apres, nees, parties] = [tetes(a), tetes(b), ZERO(), ZERO()];
  const attendu = { viande: 0, peaux: 0, suif: 0, pieces: 0 };
  let maigres = false;
  for (const c of el(b).enclos) {
    for (const t of c.troupes) {
      if (![t.adultes, petits(t), t.males ?? 0].every((n) => Number.isInteger(n) && n >= 0) || (t.males ?? 0) > t.adultes) faute(`${t.espece} : ${t.adultes} grandes, ${petits(t)} petits, ${t.males} mâles`);
      for (const p of t.petits ?? []) if (recente(p.depuis)) {
        nees[t.espece] += p.nombre;
        const meres = el(a).enclos.find((x) => x.id === c.id)!.troupes.find((x) => x.espece === t.espece)!.adultes;
        if (p.nombre > Math.max(1, (meres / 2) * (ELEVAGE[t.espece].naissance.parCouple ?? 1))) faute(`${p.nombre} ${ELEVAGE[t.espece].petits} pour ${meres} grandes bêtes`);
      }
    }
    const n = c.nouvelle;
    if (n && n.quoi !== 'naissance' && recente(n.pas)) for (const x of [n, ...(n.aussi ?? [])]) {
      parties[x.espece] += x.nombre;
      if (n.quoi === 'vente') { vu.vendues += x.nombre; attendu.pieces += x.nombre * prixVendu(x.espece); } else if (n.quoi === 'renard') vu.renard += x.nombre; else {
        vu.abattues += x.nombre;
        const t = el(a).enclos.find((y) => y.id === c.id)!.troupes.find((y) => y.espece === x.espece)!;
        if (t.etat < 0.62) maigres = true;
        for (const r of ['viande', 'peaux', 'suif'] as const) attendu[r] += x.nombre * (ELEVAGE[x.espece].boucherie[r] ?? 0);
      }
    }
  }
  for (const x of ESPECES) if (avant[x] + nees[x] - parties[x] !== apres[x]) faute(`${ELEVAGE[x].noms} : ${avant[x]}, ${nees[x]} nés, ${parties[x]} partis, et il y en a ${apres[x]}`);
  vu.nees += Object.values(nees).reduce((n, x) => n + x, 0);
  if (Math.abs(b.simulation!.pieces - a.simulation!.pieces - attendu.pieces) > 1e-6) faute(`${b.simulation!.pieces - a.simulation!.pieces} pièces pour des bêtes à ${attendu.pieces}`);
  for (const r of ['viande', 'peaux', 'suif'] as const) {
    const d = recolte(b, r) - recolte(a, r);
    // Une bête maigre donne moitié moins de viande ; un homme du métier en tire un tiers de plus. Rien d'autre, et rien entre les deux.
    const parts = r === 'viande' ? [1, 4 / 3, ...(maigres ? [0.5, 2 / 3] : [])] : [1];
    if (!parts.some((x) => Math.abs(d - x * attendu[r]) < 1e-6)) faute(`${r} : ${d} pour des bêtes qui en donnent ${attendu[r]}`);
  }
  // Ce que ces bêtes-là peuvent donner en une heure, au mieux ; et jamais moins que rien.
  for (const [r, cle] of [['lait', 'lait'], ['oeufs', 'oeufs']] as const) {
    const d = recolte(b, r) - recolte(a, r) + enAttente(b, r) - enAttente(a, r);
    // Un poussin qui vient de grandir pond dès cette heure-là : le plus grand des deux troupeaux.
    const max = Math.max(...[a, b].map((x) => el(x).enclos.flatMap((c) => c.troupes).reduce((n, t) => { const j = ELEVAGE[t.espece].parJour; return n + (j?.ressource === r ? (t.adultes * Math.max(...Object.values(j.quantite))) / 24 : 0); }, 0)));
    if (d < -1e-6 || d > max * 1.001 + 1e-6) faute(`${r} : ${d.toFixed(4)} en une heure, pour ${max.toFixed(4)} au mieux`);
    vu[cle] += d;
  }
  // La toison : deux par mouton tondu, comptées quand le troupeau est fini.
  vu.laine += recolte(b, 'laine') - recolte(a, 'laine');
  for (const c of el(b).enclos) for (const t of c.troupes) if (t.espece === 'mouton' && t.tondu !== undefined && recente(t.tondu)) vu.tondus += t.adultes + parties.mouton;
  // Le foin : botte après botte, d'un pré qui séchait.
  const bottes = el(a).pres.reduce((n, p) => { const q = el(b).pres.find((x) => x.id === p.id); return n + (q?.phase === 'pousse' && p.phase !== 'pousse' ? p.cases.length * PRE.botte : 0); }, 0);
  const foin = recolte(b, 'fourrage') - recolte(a, 'fourrage');
  if (foin > bottes + 1e-6 || (bottes > 0 && foin <= 0)) faute(`${foin} bottes de foin, d’un pré qui en donne ${bottes}`);
  vu.foin += foin;
  const mange = (e: EtatJeu): number => e.simulation!.bilan.mange.fourrage ?? 0;
  // Un petit qui vient de grandir mange dès cette heure-là comme un grand.
  // L'âne affamé se rattrape d'un coup, puis mange encore sa part de l'heure.
  const mangeurs = (x: EtatJeu, espece: S.EspeceElevage): number => el(x).enclos.flatMap((c) => c.troupes).reduce((n, t) => n + (t.espece === espece ? t.adultes + petits(t) / 2 : 0), 0);
  const faim = ESPECES.reduce((n, x) => n + ((Math.max(mangeurs(a, x), mangeurs(b, x)) + nees[x]) * ELEVAGE[x].herbe) / 24, 0) + b.simulation!.attelage!.betes.reduce((n, x) => n + BETES[x.espece].bottes / (24 * SOINS.faim) + BETES[x.espece].bottes / 24, 0);
  if (mange(b) - mange(a) > faim + 1e-6) faute(`${mange(b) - mange(a)} bottes mangées, pour ${faim} de faim`);
  vu.mange += mange(b) - mange(a);
  // Le fumier : charge après charge, du tas au champ.
  const tas = (e: EtatJeu): number => el(e).enclos.reduce((n, c) => n + (c.fumier ?? 0), 0);
  // Un petit champ se moissonne et se fume de nouveau dans la même heure.
  const refume = (p: S.Parcelle): boolean => p.phase === 'friche' && p.origine === 'moisson' && recente(p.depuis);
  const epandu = b.simulation!.parcelles.reduce((n, p) => n + (p.fume && (!a.simulation!.parcelles.find((x) => x.id === p.id)?.fume || refume(p)) ? chargesDeFumier(p.surface) : 0), 0);
  const fait = tas(b) - tas(a) + epandu;
  const auPlus = Math.max(...[a, b].map((x) => el(x).enclos.flatMap((c) => c.troupes).reduce((n, t) => n + ((ELEVAGE[t.espece].fumier ?? 0) * (t.adultes + petits(t) / 2)) / 24, 0)));
  if (fait < -1e-6 || fait > auPlus * 1.001 + 1e-6) faute(`${fait.toFixed(4)} charge de fumier en une heure, pour ${auPlus.toFixed(4)} au mieux`);
  vu.fumier += fait;
  vu.epandu += epandu;
  return b;
}

/** Le joueur près du marchand, s'il tient son étal : c'est là que tout s'achète et se vend. */
const marchand = (e: EtatJeu): S.Personne | undefined => e.simulation!.personnes.find((p) => p.etal?.etape === 'tenir');
const pres = (e: EtatJeu): EtatJeu => { const v = marchand(e); return v ? avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, x: v.x + 1, y: v.y + 1, chemin: [] } : p)) }) : e; };
/** Un geste, et ce qu'il change aux têtes et aux pièces ; rien d'autre ne bouge. */
function geste(e0: EtatJeu, a: Alea, f: Ferme, ou: string, vu: Vu): EtatJeu {
  const e = pres(e0);
  const c = a.choix(el(e).enclos);
  const espece = a.choix(c.troupes.length ? c.troupes.map((t) => t.espece) : (['mouton'] as const));
  const ane = a.choix(e.simulation!.attelage!.betes).id;
  const tas = e.simulation!.stocks.filter((s) => s.genre !== 'foyer' && Object.keys(s.contenu).length);
  const la = { x: f.o.x + a.entier(-3, f.l + 8), y: f.o.y + a.entier(-3, f.h + 3) };
  const autre = a.choix(ESPECES);
  const table: Record<string, () => { r: { ok: boolean }; tetes?: [S.EspeceElevage, number]; pieces?: number }> = {
    boucher: () => ({ r: S.menerBoucher(e, c.id, espece, a.chance(0.8) ? 1 : -1) }),
    regler: () => ({ r: S.reglerEnclos(e, c.id, { garder: { [espece]: a.chance(0.3) ? null : a.entier(2, 8) }, surplus: a.choix(['eleveur', 'eleveur', 'cuisine', 'naissances'] as const) }) }),
    garder: () => ({ r: S.garderBetes(e, el(e).enclos.find((x) => x.depart)?.id ?? c.id) }),
    acheter: () => { const petit = autre === 'cochon' && a.chance(0.5); const n = a.entier(1, 3); return { r: S.acheterVolaille(e, autre, n, undefined, petit), tetes: [autre, n], pieces: -n * (petit ? ELEVAGE.cochon.prixPetit! : ELEVAGE[autre].prix) }; },
    vendre: () => ({ r: S.vendreVolaille(e, c.id, espece), tetes: [espece, -1], pieces: prixVendu(espece) }),
    piquet: () => ({ r: S.placerPiquet(e, ane, la) }),
    confier: () => ({ r: S.confier(e, 'ouvrier-transporteur', { bete: ane }) }),
    reprendre: () => ({ r: S.reprendre(e, 'ouvrier-transporteur', 'bete') }),
    charger: () => ({ r: S.ordonner(e, S.ID_JOUEUR, { genre: 'charger', point: tas.length ? a.choix(tas) : la }, { file: a.chance(0.5) }) }),
    conduire: () => ({ r: S.ordonner(e, S.ID_JOUEUR, { genre: 'conduire', point: la }, { file: a.chance(0.5) }) }),
    oublier: () => ({ r: S.annulerOrdres(e, S.ID_JOUEUR) }),
    fumer: () => { const l = e.simulation!.parcelles; return { r: l.length ? S.fumerChamp(e, a.choix(l).id, a.chance(0.85)) : { ok: false } }; },
  };
  const nom = a.choix([...Object.keys(table), ...(marchand(e) ? ['acheter', 'acheter', 'vendre', 'vendre'] : []), ...(el(e).enclos.some((x) => x.depart) && a.chance(0.3) ? ['garder', 'garder'] : [])]);
  const g = table[nom]!();
  if (!g.r.ok) return e;
  vu.gestes[nom] = (vu.gestes[nom] ?? 0) + 1;
  const b = tenter(e, g.r);
  comparer(ecarts(e), b, `${ou}, ${nom}`);
  // L'argent d'une bête passe tout entier d'une bourse à l'autre : `comparerArgent` le voit chez le marchand.
  comparerArgent(e, b, `${ou}, ${nom}`);
  if (b.simulation!.pieces - e.simulation!.pieces !== (g.pieces ?? 0)) throw new Error(`${ou}, ${nom} : ${b.simulation!.pieces - e.simulation!.pieces} pièces au lieu de ${g.pieces ?? 0}`);
  const [t, u] = [tetes(e), tetes(b)];
  for (const x of ESPECES) if (u[x] - t[x] !== (g.tetes?.[0] === x ? g.tetes[1] : 0)) throw new Error(`${ou}, ${nom} : ${ELEVAGE[x].noms}, ${t[x]} puis ${u[x]}`);
  return b;
}

/** Nourris, reposés, au chaud, toujours : cet essai ne porte que sur les bêtes. Leur pain, lui, reste compté. */
const enForme = (e: EtatJeu): EtatJeu => avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.statut === 'libre' ? p : { ...p, sante: 1, moral: 1, besoins: { ...p.besoins, faim: 0, froid: 0, repos: 0, sommeil: 0, ...(p.besoins.soif !== undefined && { soif: 0 }) } })) });
/** Deux enclos, une étable et son râtelier, deux meules, une mangeoire garnie, un pré à foin, un poulailler, l'âne et sa charrette, et ceux qui s'en occupent. */
function base(jour: number, a: Alea): { f: Ferme; e: EtatJeu } {
  const f = ferme();
  const o = { x: f.o.x + 2, y: f.o.y + f.h + 3 };
  let e = autreEnclos(f.e, o, 12, 10);
  e = ok(M.poserExterieur(e, { type: 'mangeoire', point: { x: o.x + 3, y: o.y + 2 } })).etat;
  e = batiTout(ok(M.poserExterieur(e, { type: 'poulailler', point: { x: o.x + 9, y: o.y + 3 } })).etat);
  e = regler(e, { troupes: [troupe('mouton', a.entier(4, 7)), troupe('vache', 2), troupe('chevre', 2), troupe('cochon', 2)], pature: 40, gardes: { mouton: 5, cochon: 3 } });
  e = regler(e, { troupes: [troupe('poule', a.entier(7, 11), { petits: [{ nombre: 3, depuis: (jour - 9) * 1440 }] }), troupe('oie', 3)], pature: 20, gardes: { poule: 6 } }, 1);
  for (const [i, m] of (['eleveur', 'berger', 'boucher', 'transporteur', 'paysan'] as const).entries()) e = engager(e, m, { x: f.milieu.x + i, y: f.milieu.y + 3 });
  e = donner(remplir(remplir(e, 'meule_foin', 'fourrage', 50), 'mangeoire', 'ble', 3), 'ble', 40, { x: o.x + 6, y: o.y + 6 });
  e = nourrir(f, donner(e, 'paille', 20, { x: f.o.x + f.l + 3, y: f.o.y + 12 }), 200);
  const pre = Array.from({ length: 30 }, (_, i) => ({ x: f.o.x + f.l + 4 + (i % 6), y: f.o.y + 14 + Math.floor(i / 6) }));
  e = ok(S.creerPre(avecSim(auJour(e, jour), { pieces: 1500 }), pre)).etat;
  // Deux petits champs à fumer, et les graines pour les semer.
  for (const x of [f.o.x - 6, f.o.x - 2]) e = ok(S.creerChamp(donner(e, 'graines_plants', 10, { x: f.o.x + 9, y: f.o.y + f.h + 1.5 }), Array.from({ length: 12 }, (_, i) => ({ x: x + (i % 3), y: f.o.y + f.h + 4 + Math.floor(i / 3) })), 'pois')).etat;
  e = regler(e, { fumier: 6 });
  return { f, e: avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.contrat ? { ...p, contrat: { ...p.contrat, abrite: 1e9 } } : p)) }) };
}
const somme: Vu = RIEN();

describe('les troupeaux : pas une bête, pas une botte, pas une toison de trop', () => {
  // De la fin de l'hiver aux naissances et à la tonte ; le foin de l'été ; les départs des premiers froids.
  const CAS = [[1, 46, 20], [2, 46, 20], [3, 17, 14], [4, 32, 12]] as const;
  const joues = new Set<number>();
  it.each(CAS)('naissances, soins, tonte, foin, marché, boucher et attelage (graine %i, du jour %i, %i jours)', (graine, jour, jours) => {
    const a = creerAlea(2000 + graine);
    const b = base(jour, a);
    let { e } = b;
    const vu = RIEN();
    for (let h = 0; h < jours * 24; h++) {
      const ou = `troupeaux, graine ${graine}, jour ${Math.floor(h / 24) + 1}, ${h % 24} h`;
      if (h % 6 === 0) e = enForme(e);
      if (a.chance(marchand(e) ? 0.6 : 0.12)) e = geste(e, a, b.f, ou, vu);
      e = uneHeure(e, ou, vu);
    }
    // Bien nourris, chaque mouton tondu a donné ses deux toisons ; celles que l'on coupe encore ne sont pas comptées.
    if (el(e).enclos.every((c) => c.tonte === undefined)) expect(vu.laine).toBeCloseTo(vu.tondus * 2, 6);
    for (const [k, n] of Object.entries(vu)) if (k !== 'gestes') (somme as unknown as Record<string, number>)[k]! += n as number;
    for (const [k, n] of Object.entries(vu.gestes)) somme.gestes[k] = (somme.gestes[k] ?? 0) + n;
    joues.add(graine);
  });
  /** Les quatre saisons d'un bout à l'autre : les bêtes nées au printemps grandissent, sont tondues, vendues ou abattues, et le foin de l'été se mange l'hiver. `ANNEES=20,21` en joue d'autres. */
  it.each((process.env.ANNEES?.split(',').map(Number) ?? [11, 12]).map((g) => [g, [0, 14, 40][g % 3]!] as const))('une année entière (graine %i, du jour %i)', (graine, jour) => {
    const a = creerAlea(2000 + graine);
    const b = base(jour + 48, a);
    let { e } = b;
    const vu = RIEN();
    for (let h = 0; h < 50 * 24; h++) {
      const ou = `troupeaux, un an, graine ${graine}, jour ${Math.floor(h / 24) + 1}, ${h % 24} h`;
      if (h % 6 === 0) e = enForme(e);
      // Du pain et du foin pour l'année : l'essai compte ce qui s'en va, il ne cherche pas à en manquer.
      if (h % (24 * 8) === 0) e = donner(donner(e, 'pain', 40, { x: b.f.o.x + b.f.l + 9.5, y: b.f.o.y + 4.6 }), 'fourrage', 60, { x: b.f.o.x + b.f.l + 3, y: b.f.o.y + 10 });
      if (a.chance(marchand(e) ? 0.5 : 0.05)) e = geste(e, a, b.f, ou, vu);
      e = uneHeure(e, ou, vu);
    }
    for (const k of ['lait', 'oeufs', 'laine', 'foin', 'mange', 'fumier'] as const) expect(vu[k], k).toBeGreaterThan(0);
  });
  it('deux enclos dont on ôte la clôture commune : le fumier des deux, une toison par an, des petits une fois', () => {
    const f = ferme();
    let e = batiTout(ok(M.creerTraceObjet(f.e, { type: 'cloture_piquets', points: [{ x: f.o.x, y: f.o.y + 10 }, { x: f.o.x + f.l, y: f.o.y + 10 }] })).etat);
    const cloture = e.traces.at(-1)!.id;
    e = ok(S.creerEnclos(e, { x: f.milieu.x, y: el(e).enclos[0]!.y < f.o.y + 10 ? f.o.y + 15 : f.o.y + 5 })).etat;
    // Le neuvième jour du printemps : les petits sont nés des deux côtés, et un seul des deux troupeaux est tondu ; de l'autre, une bête sur quatre.
    e = nourrir(f, engager(auJour(e, 9, 6), 'eleveur', f.milieu));
    const { pas } = e.simulation!;
    e = regler(e, { troupes: [troupe('mouton', 4, { petits: [{ nombre: 1, depuis: pas - 1440 }] })], fumier: 10, tonte: 0.5 });
    e = regler(e, { troupes: [troupe('mouton', 3, { mue: 1, tondu: pas - 60, nees: 1, petits: [{ nombre: 1, depuis: pas - 1440 }] })], fumier: 12 }, 1);
    const avant = tetes(e).mouton;
    e = ok(M.supprimerTrace(e, cloture)).etat;
    const b = S.avancer(e, 1);
    expect(el(b).enclos.length).toBe(1);
    expect(el(b).enclos[0]!.fumier).toBeCloseTo(22, 1);
    let x = b;
    for (let h = 0; h < 72; h++) x = uneHeure(x, `enclos réunis, heure ${h}`, RIEN());
    expect(recolte(x, 'laine')).toBeCloseTo(3 * 2, 6);
    expect(tetes(x).mouton).toBe(avant);
  });
  /** Un enclos coupé en deux par une clôture, un troupeau de chaque côté ; puis la clôture ôtée, et une heure passe. */
  const deux = (): { f: Ferme; e: EtatJeu; cloture: string } => {
    const f = ferme();
    const e = batiTout(ok(M.creerTraceObjet(f.e, { type: 'cloture_piquets', points: [{ x: f.o.x, y: f.o.y + 10 }, { x: f.o.x + f.l, y: f.o.y + 10 }] })).etat);
    const cloture = e.traces.at(-1)!.id;
    const autre = ok(S.creerEnclos(e, { x: f.milieu.x, y: el(e).enclos[0]!.y < f.o.y + 10 ? f.o.y + 15 : f.o.y + 5 })).etat;
    // L'été : ni naissance, ni tonte.
    return { f, e: nourrir(f, engager(auJour(autre, 17, 9), 'eleveur', f.milieu)), cloture };
  };
  const reunis = (a: Partial<S.Enclos>, b: Partial<S.Enclos>): EtatJeu => {
    const { e, cloture } = deux();
    const x = S.avancer(ok(M.supprimerTrace(regler(regler(e, a), b, 1), cloture)).etat, 1);
    expect(el(x).enclos.length).toBe(1);
    return x;
  };
  it('deux enclos réunis : les nombres à garder s’ajoutent, et aucune bête n’est vendue pour autant', () => {
    let x = reunis({ troupes: [troupe('mouton', 2)], gardes: { mouton: 2 } }, { troupes: [troupe('mouton', 8)], gardes: { mouton: 8 } });
    for (let h = 0; h < 14 * 24; h++) { if (h % 6 === 0) x = enForme(x); x = uneHeure(x, `nombres à garder, heure ${h}`, RIEN()); }
    expect(tetes(x).mouton).toBe(10);
    expect(el(x).enclos[0]!.gardes).toEqual({ mouton: 10 });
  });
  it('un seul côté réglé : son nombre, plus les bêtes venues de l’autre, petits compris', () => {
    const petits = [{ nombre: 2, depuis: 16 * 1440 }];
    const [regle, libre] = [{ troupes: [troupe('mouton', 4)], gardes: { mouton: 3, oie: 4 } }, { troupes: [troupe('mouton', 5, { petits }), troupe('chevre', 3)] }];
    for (const x of [reunis(regle, libre), reunis(libre, regle)]) expect(el(x).enclos[0]!.gardes).toEqual({ mouton: 10, oie: 4 });
    expect(el(reunis(libre, libre)).enclos[0]!.gardes).toBeUndefined();
    // De l'autre côté, le surplus ne se vendait pas : il ne se vend pas davantage ici.
    expect(el(reunis(regle, { troupes: [troupe('mouton', 6)], gardes: { mouton: 2 }, surplus: 'naissances' })).enclos[0]!.gardes).toEqual({ mouton: 9, oie: 4 });
  });
  it('deux enclos réunis : ce qui part demain et ce qu’attend le boucher restent dits, des deux côtés', () => {
    const depart = (mouton: number): S.Enclos['depart'] => ({ jour: 18, quoi: 'vente', betes: { mouton } });
    const cote = (n: number): Partial<S.Enclos> => ({ troupes: [troupe('mouton', 6)], gardes: { mouton: 6 - n }, depart: depart(n) });
    expect(el(reunis(cote(1), cote(2))).enclos[0]!.depart).toEqual(depart(3));
    expect(el(reunis({ troupes: [troupe('mouton', 4)] }, cote(2))).enclos[0]!.depart).toEqual(depart(2));
    // Celles du boucher ne comptent pas parmi les bêtes gardées : oubliées, elles seraient de trop, et vendues.
    const x = reunis({ troupes: [troupe('mouton', 5)], gardes: { mouton: 4 }, abattre: { mouton: 1 } }, { troupes: [troupe('mouton', 6)], gardes: { mouton: 4 }, abattre: { mouton: 2 } });
    expect(el(x).enclos[0]).toMatchObject({ gardes: { mouton: 8 }, abattre: { mouton: 3 } });
  });
  it('un enclos coupé en deux : le troupeau et ses nombres à garder restent ensemble, rien ne se vend', () => {
    const f = ferme();
    let e = regler(f.e, { troupes: [troupe('mouton', 10)], gardes: { mouton: 10 } });
    e = batiTout(ok(M.creerTraceObjet(e, { type: 'cloture_piquets', points: [{ x: f.o.x, y: f.o.y + 10 }, { x: f.o.x + f.l, y: f.o.y + 10 }] })).etat);
    e = ok(S.creerEnclos(e, { x: f.milieu.x, y: el(e).enclos[0]!.y < f.o.y + 10 ? f.o.y + 15 : f.o.y + 5 })).etat;
    let x = nourrir(f, engager(auJour(e, 17, 9), 'eleveur', f.milieu));
    for (let h = 0; h < 14 * 24; h++) { if (h % 6 === 0) x = enForme(x); x = uneHeure(x, `enclos coupé, heure ${h}`, RIEN()); }
    expect(el(x).enclos.map((c) => [c.troupes.map((t) => t.adultes), c.gardes])).toEqual([[[10], { mouton: 10 }], [[], undefined]]);
  });
  it('tout cela est vraiment arrivé', () => {
    // Une graine jouée seule (`-t`) ne dit rien des autres.
    if (joues.size < CAS.length) return;
    for (const [k, n] of Object.entries(somme)) if (k !== 'gestes') expect(n, k).toBeGreaterThan(0);
    for (const g of ['boucher', 'regler', 'garder', 'acheter', 'vendre', 'piquet', 'confier', 'reprendre', 'charger', 'conduire', 'fumer']) expect(somme.gestes[g] ?? 0, g).toBeGreaterThan(0);
  });
});
