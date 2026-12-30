import { beforeAll, describe, expect, it, vi } from 'vitest';
import { climatPour, generateur } from '../../src/carte';
import type { EtatJeu } from '../../src/jeu/contrat';
import { batiTout } from '../../src/jeu/banc/ferme';
import { domaine, familles } from '../../src/jeu/banc/domaine';
import { auDebutDe, auRang, regler, unVillage, village } from '../../src/jeu/banc/village';
import * as M from '../../src/modele';
import * as S from '../../src/simulation';
import { avecSim, donner, engager } from './ferme';
import { ok, refus } from './joueur';
import { verifierComptes } from './verifier';

/** Prêts (A9), métiers d'argent (A10), l'ouvrier qui fonde une famille. Méthode : un vrai domaine, de vrais meubles ; toutes les pièces comptées, prêteurs compris. */
beforeAll(() => { M.brancherCarte(generateur, climatPour); S.lecturesSeveres(true); });
vi.setConfig({ testTimeout: 600_000 });
const relu = (e: EtatJeu): EtatJeu => { const r = M.deserialiser(M.serialiser(e)); if (!r.ok) throw new Error(r.raison); expect(r.reparations).toEqual([]); return r.etat; };
const jours = (e: EtatJeu, n: number, fini: (e: EtatJeu) => boolean = () => false): { e: EtatJeu; j: number } => { let q = e; let j = 0; for (; j < n && !fini(q); j++) q = S.avancer(q, 24); return { e: q, j }; };
const seuls = (e: EtatJeu): EtatJeu => avecSim(e, { familles: { ...e.simulation!.familles!, prochaine: Number.MAX_SAFE_INTEGER } });
const avecPieces = (e: EtatJeu, pieces: number): EtatJeu => avecSim(e, { pieces });
/** Un domaine de paysan libre, avec trois beaux meubles dans la première maison, et rien d'autre en route. */
function chezMoi(rang = 3, niveau = 12): EtatJeu {
  let e = auRang(seuls(domaine().e), rang, niveau);
  const h = e.maisons[0]!;
  let n = 0;
  for (const type of ['armoire', 'table_bois', 'armoire']) for (let y = 0.6; y < 8 && n < 3; y += 0.3) for (let x = 0.6; x < 8; x += 0.3) {
    const r = M.poserMeuble(e, { type, point: { x: h.x + x, y: h.y + y }, angle: 0 });
    if (r.ok && r.etat.meubles.at(-1)!.maisonId) { e = r.etat; n++; y = 99; break; }
  }
  expect(n).toBeGreaterThanOrEqual(2);
  return avecPieces(ok(S.activerMobilier(batiTout(e))).etat, 100);
}
const prets = (e: EtatJeu): S.VuePrets => S.lirePrets(e)!;
const gage = (e: EtatJeu, genre: string): S.VueGage => prets(e).gages.find((g) => g.genre === genre)!;

describe('emprunter', () => {
  it('chaque prêteur a son rang, sa somme et son délai ; la garantie doit valoir la somme', () => {
    const e = chezMoi();
    const p = Object.fromEntries(prets(e).preteurs.map((x) => [x.id, x]));
    expect([p.marchand!.reste, p.suzerain!.reste, p.banquier!.reste]).toEqual([400, 1500, null]);
    expect(p.marchand!.raison).toMatch(/quand il est là/);
    expect([p.suzerain!.raison, p.banquier!.raison, p.suzerain!.lettre]).toEqual([undefined, undefined, 3]);
    expect(prets(auRang(e, 1, 4)).preteurs.find((x) => x.id === 'suzerain')!.raison).toMatch(/paysans libres/);
    const g = gage(e, 'meuble');
    expect(refus(S.emprunter(e, 'suzerain', 100, []))).toMatch(/garantie/);
    expect(refus(S.emprunter(e, 'suzerain', g.valeur + 1, [g.cle]))).toMatch(/ne vaut que/);
    expect(refus(S.emprunter(e, 'suzerain', 1600, [g.cle]))).toMatch(/ne prête que/);
    expect(S.devisPret(e, 'suzerain', 100, [g.cle])).toMatchObject({ interets: 10, total: 110 });
  });
  it('ni le dernier lit, ni le feu, ni la maison où l’on dort ne se mettent en gage', () => {
    const e = chezMoi();
    const l = prets(e).gages;
    expect(l.length).toBeGreaterThan(2);
    const types = l.filter((g) => g.genre === 'meuble').map((g) => e.meubles.find((m) => `meuble/${m.id}` === g.cle)!.type);
    expect(types.some((t) => /foyer|atre|four/.test(t))).toBe(false);
    const dort = e.simulation!.personnes[0]!.lit;
    expect(l.some((g) => g.cle === `meuble/${dort}`)).toBe(false);
    for (const g of l.filter((x) => x.genre === 'terre')) expect(g.valeur).toBeGreaterThan(24);
  });
  it('par lettre, trois jours ; rendre à temps coûte un dixième, plus tôt moins ; le niveau ne saute pas', () => {
    const e = chezMoi();
    const g = gage(e, 'meuble');
    let q = ok(S.emprunter(e, 'suzerain', 100, [g.cle])).etat;
    expect([q.simulation!.pieces, prets(q).prets[0]!.attend]).toEqual([100, 3]);
    q = jours(q, 3).e;
    expect(q.simulation!.pieces).toBe(200);
    expect(S.avoirDe(q).total).toBeLessThanOrEqual(S.avoirDe(jours(e, 3).e).total + 0.5);
    expect(relu(q)).toEqual(q);
    expect(refus(S.vendreMeuble(q, g.cle.slice(7)))).toMatch(/marchand|garantie/);
    const moins = { ...q, meubles: q.meubles.filter((m) => `meuble/${m.id}` !== g.cle) };
    expect(S.toucheAuGage(q, moins)).toMatch(/garantie d’un prêt/);
    expect(S.toucheAuGage(q, { ...q, meubles: q.meubles.filter((m) => m.id === g.cle.slice(7)) })).toBeNull();
    const mi = jours(q, 24).e;
    expect(prets(mi).prets[0]!.du).toBe(105);
    // Une partie d'abord, puis le reste.
    const [id] = [prets(mi).prets[0]!.id];
    const part = ok(S.rendrePret(avecPieces(mi, 200), id, 55)).etat;
    expect([part.simulation!.pieces, prets(part).prets[0]!.du]).toEqual([145, 50]);
    const fin = ok(S.rendrePret(part, id, 50)).etat;
    expect([fin.simulation!.pieces, prets(fin).prets.length, prets(fin).gages.some((x) => x.cle === g.cle)]).toEqual([95, 0, true]);
    expect(fin.simulation!.prets!.livre).toEqual({ recu: 100, rendu: 105 });
  });
  it('douze, six et un jour avant, on prévient ; plus de temps contre un vingtième, deux fois ; le jour dit, il prend dans la bourse si elle suffit', () => {
    const e = chezMoi();
    const q = jours(ok(S.emprunter(e, 'suzerain', 100, [gage(e, 'meuble').cle])).etat, 3).e;
    const dits = new Map<string, number>();
    const pauvre = avecPieces(q, 20);
    let x = pauvre;
    for (let j = 0; j < 47; j++) { x = avecPieces(S.avancer(x, 24), 20); for (const a of S.alertes(x)) if (a.id.startsWith('pret:') && !dits.has(a.id)) { dits.set(a.id, prets(x).prets[0]!.jours); expect(a.phrase).toMatch(/Ta dette de \d+ pièces/); } }
    expect([...dits.values()]).toEqual([12, 6, 1]);
    const id = prets(x).prets[0]!.id;
    let plus = ok(S.prolongerPret(x, id)).etat;
    expect([prets(plus).prets[0]!.jours, prets(plus).prets[0]!.du - prets(x).prets[0]!.du]).toEqual([13, 5]);
    plus = ok(S.prolongerPret(plus, id)).etat;
    expect(refus(S.prolongerPret(plus, id))).toMatch(/deux fois/);
    const paye = jours(avecPieces(x, 500), 3).e;
    expect(prets(paye).prets).toEqual([]);
    expect(500 - paye.simulation!.pieces).toBeGreaterThanOrEqual(109);
    expect(500 - paye.simulation!.pieces).toBeLessThanOrEqual(111);
  });
  it('pas rendu : il prend la garantie, rend ce qu’elle valait de trop, et ne prête plus pendant un an', () => {
    const e = chezMoi();
    for (const genre of ['meuble', 'terre']) {
      const g = gage(e, genre);
      const somme = Math.max(20, Math.floor(g.valeur * 0.6));
      let q = jours(ok(S.emprunter(e, 'suzerain', somme, [g.cle])).etat, 3).e;
      const surface = (x: EtatJeu): number => x.carte!.possede.lignes.reduce((n, l) => { for (let i = 0; i < l.length; i += 2) n += l[i + 1]! - l[i]!; return n; }, 0);
      const terre = surface(q);
      q = avecPieces(q, 0);
      for (let j = 0; j < 50 && prets(q).prets.length; j++) q = S.avancer(q, 24);
      expect(prets(q).prets, genre).toEqual([]);
      expect(S.alertes(q).some((a) => /a pris/.test(a.phrase))).toBe(true);
      const attendu = g.valeur - Math.ceil(somme * 1.1);
      expect(Math.abs(q.simulation!.pieces - attendu), genre).toBeLessThanOrEqual(2);
      if (genre === 'meuble') expect(q.meubles.some((m) => `meuble/${m.id}` === g.cle)).toBe(false);
      else expect(terre - surface(q)).toBe(g.rect!.l * g.rect!.h);
      expect(prets(q).preteurs.find((p) => p.id === 'suzerain')!.raison).toMatch(/ne prêtera plus/);
      expect(relu(q)).toEqual(q);
      verifierComptes(q);
    }
  });
  it('une maison vide saisie est à racheter à son prix ; le marchand prête à son étal, tout de suite', () => {
    const v = seuls(auDebutDe(unVillage(1), 'ordinaire'));
    const g = prets(auRang(v, 3, 12)).gages.find((x) => x.genre === 'maison');
    if (g) {
      let q = jours(ok(S.emprunter(auRang(v, 3, 12), 'suzerain', 100, [g.cle])).etat, 3).e;
      const rep = village(q).reputation;
      q = avecPieces(q, 0);
      for (let j = 0; j < 50 && prets(q).prets.length; j++) q = avecPieces(S.avancer(q, 24), Math.min(0, q.simulation!.pieces));
      const l = S.lireLaissees(q).find((x) => x.maisonId === g.cle.slice(7))!;
      expect(Math.abs(l.prix - g.valeur) / g.valeur).toBeLessThan(0.1);
      expect(village(q).reputation).toBeLessThan(rep);
    }
    let m = v;
    for (let k = 0; k < 24 * 40 && !(m.simulation!.personnes.some((p) => p.etal?.etape === 'tenir')); k++) m = S.avancer(m, 1);
    const la = m.simulation!.personnes.find((p) => p.etal)!;
    m = avecSim(m, { personnes: m.simulation!.personnes.map((p) => (p.id === S.ID_JOUEUR ? { ...p, x: la.x + 1, y: la.y + 1, chemin: [] } : p)) });
    const t = prets(m).gages.find((x) => x.genre === 'terre')!;
    const r = ok(S.emprunter(m, 'marchand', 30, [t.cle]));
    expect(r.etat.simulation!.pieces - m.simulation!.pieces).toBe(30);
    expect(refus(S.emprunter(m, 'marchand', 401, [t.cle]))).toMatch(/ne prête que 400/);
  });
});

describe('les familles empruntent', () => {
  const affame = (e: EtatJeu): EtatJeu => regler(e, { grenier: 30, repere: 30, cote: 0 }, { bourse: 5 });
  it('bourgeois, on te demande ; elles rendent peu à peu avec un dixième ; effacer vaut un cadeau', () => {
    let e = affame(auRang(seuls(auDebutDe(unVillage(1), 'ordinaire')), 4, 16));
    e = jours(e, 3, (x) => !!village(x).emprunt).e;
    const { somme } = village(e).emprunt!;
    expect(somme).toBeGreaterThanOrEqual(30);
    expect(somme).toBeLessThanOrEqual(90);
    expect(S.alertes(e).find((a) => a.id.startsWith('famille_emprunt:'))!.phrase).toMatch(/Nous prêterais-tu/);
    expect(ok(S.repondreEmprunt(e, false)).etat.simulation!.pieces).toBe(e.simulation!.pieces);
    const p = ok(S.repondreEmprunt(e, true)).etat;
    expect(e.simulation!.pieces - p.simulation!.pieces).toBe(somme);
    expect(relu(p)).toEqual(p);
    const { e: q, j } = jours(p, 200, (x) => !familles(x)[0]?.compte?.dette);
    console.info(`prêté ${somme} pièces à une famille affamée : rendu en ${j} jours`);
    expect(j).toBeGreaterThan(20);
    expect(j).toBeLessThan(140);
    expect(q.simulation!.familles!.familles[0]!.compte).toBeDefined();
    const efface = ok(S.effacerDette(p, 'famille-1')).etat;
    expect(familles(efface)[0]!.compte!.dette).toBeUndefined();
    expect(village(efface).estime).toBeGreaterThanOrEqual(village(p).estime);
  });
  it('des pièces et plus de pain : elle achète du grain ; toutes les pièces se retrouvent', () => {
    const e = regler(seuls(auDebutDe(unVillage(1), 'ordinaire')), { grenier: 30, repere: 30, cote: 0 }, { bourse: 200 });
    const total = (x: EtatJeu): number => x.simulation!.pieces + familles(x).reduce((s, f) => s + f.bourse, 0) - village(x).livre.piecesVenues + village(x).livre.piecesParties;
    const q = jours(e, 6).e;
    expect(total(q)).toBeCloseTo(total(e), 6);
    expect(familles(q)[0]!.compte!.faim).toBe(0);
    expect(familles(q)[0]!.bourse).toBeLessThan(200);
  });
  it('trop longtemps endettée : elle vend un meuble, puis annonce son départ, avec sa cause', () => {
    const e = seuls(auDebutDe(unVillage(1), 'ordinaire'));
    const { pas } = e.simulation!;
    let q = regler(e, { dette: { a: 'marchand', capital: 5000, prete: 5000, courus: 0, maj: pas, depuis: pas - 59 * 1440 } });
    const cause = (x: EtatJeu): string | undefined => familles(x)[0]?.compte?.part?.cause;
    q = jours(q, 100, (x) => cause(x) === 'dette').e;
    expect(familles(q)[0]!.compte!.dette!.vendu).toBe(true);
    expect(S.alertes(q).some((a) => /ne peuvent plus rendre leur dette/.test(a.phrase))).toBe(true);
  });
});

describe('boutiquier, barbier, banquier', () => {
  const avec = (metier: S.Famille['metier']): [EtatJeu, EtatJeu] => { const e = seuls(auDebutDe(unVillage(6), 'ordinaire')); const l = familles(e); const der = l.at(-1)!.id; return [e, avecSim(e, { familles: { ...e.simulation!.familles!, familles: l.map((f) => (f.id === der ? { ...f, metier } : f)) } })]; };
  it('le boutiquier : des prix deux fois moins loin de la valeur, et ce que personne ne fait ici', () => {
    const [sans, la] = avec('boutiquier').map((e) => jours(e, 8).e) as [EtatJeu, EtatJeu];
    const pain = (e: EtatJeu): number => S.lireAuVillage(e)!.offres.find((o) => o.ressource === 'pain')!.part;
    expect(Math.abs(pain(la) - 1)).toBeLessThan(Math.abs(pain(sans) - 1) * 0.65);
    const biere = S.lireAuVillage(la)!.offres.find((o) => o.ressource === 'biere')!;
    expect([biere.famille, biere.dit]).toEqual(['boutique', 'venu du dehors']);
    expect(S.lireAuVillage(sans)!.offres.some((o) => o.ressource === 'biere')).toBe(false);
    const r = ok(S.acheterAuVillage(la, 'boutique', 'biere', 3)).etat;
    expect(S.quantiteDe(r, 'biere') - S.quantiteDe(la, 'biere')).toBe(3);
    const total = (x: EtatJeu): number => x.simulation!.pieces + familles(x).reduce((s, f) => s + f.bourse, 0) - village(x).livre.piecesVenues + village(x).livre.piecesParties;
    expect(total(r)).toBeCloseTo(total(la), 6);
    const un = jours(la, 48).e;
    expect(total(un)).toBeCloseTo(total(la), 6);
  });
  it('le barbier : deux points de bonheur à moins de cent mètres', () => {
    const [sans, la] = avec('barbier').map((e) => jours(e, 2).e) as [EtatJeu, EtatJeu];
    const cause = (e: EtatJeu): unknown => S.lireFamilles(e)!.familles[0]!.compte!.causes.find((c) => /barbier/.test(c.quoi));
    expect([cause(sans), cause(la)]).toEqual([undefined, { quoi: 'Le barbier est tout près', points: 2 }]);
  });
  it('un banquier au village prête tout de suite ; les trois métiers ne sont plus gris, et se présentent quand il y a un village', () => {
    const [sans, la] = avec('banquier').map((e) => auRang(e, 3, 12)) as [EtatJeu, EtatJeu];
    const t = prets(la).gages.find((g) => g.genre === 'terre')!;
    expect([S.devisPret(sans, 'banquier', 20, [t.cle])!.lettre, S.devisPret(la, 'banquier', 20, [t.cle])!.lettre]).toEqual([3, 0]);
    expect(ok(S.emprunter(la, 'banquier', 20, [t.cle])).etat.simulation!.pieces).toBe(la.simulation!.pieces + 20);
    expect(S.lireFamilles(la)!.annonces.map((a) => a.metier)).toEqual(expect.arrayContaining(['boutiquier', 'barbier', 'banquier']));
  });
});

describe('un ouvrier fonde une famille', () => {
  const vieux = (rang = 3): EtatJeu => {
    const d = domaine();
    let e = engager(auRang(jours(seuls(auDebutDe(unVillage(1), 'ordinaire')), 42).e, rang, 12), 'potier', { x: d.o.x + 10, y: d.o.y + 8 });
    e = donner(e, 'pain', 100, { x: d.o.x + 11, y: d.o.y + 9 });
    return avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.contrat ? { ...p, contrat: { ...p.contrat, depuis: e.simulation!.pas - 97 * 1440 } } : p)) });
  };
  const demande = (e: EtatJeu): S.Famille | undefined => familles(e).find((f) => f.fondateur);
  it('après deux ans, il demande ; oui : tu perds un ouvrier et gagnes un voisin ; non : il reste, et attend un an', () => {
    const e = jours(vieux(), 3, (x) => !!demande(x)).e;
    const f = demande(e)!;
    const p = e.simulation!.personnes.find((x) => x.id === f.fondateur)!;
    expect([f.metier, f.membres.length, f.membres[0]!.nom]).toEqual(['potier', 2, p.nom]);
    expect(S.alertes(e).find((a) => a.id === `famille:${f.id}`)!.phrase).toMatch(/voudrait fonder une famille/);
    expect(S.gens(e).filter((g) => g.famille === f.id)).toEqual([]);
    expect(M.serialiser(relu(e))).toEqual(M.serialiser(relu(relu(e))));
    expect(demande(relu(e))).toEqual(JSON.parse(JSON.stringify(f)));
    const non = jours(ok(S.refuserFamille(e, f.id)).etat, 5).e;
    expect([demande(non), non.simulation!.personnes.some((x) => x.id === p.id)]).toEqual([undefined, true]);
    const { pre } = domaine();
    let r: EtatJeu | null = null;
    for (let y = pre.y - 4; y < pre.y + 24 && !r; y++) for (let x = pre.x; x < pre.x + 25 && !r; x++) { const c = { x, y, l: 12, h: 10 }; if (S.trierParcelle(e, f.id, c)?.valide) r = ok(S.installerFamille(e, f.id, 'loue', c)).etat; }
    expect(r!.simulation!.personnes.some((x) => x.id === p.id)).toBe(false);
    verifierComptes(r!);
    const chez = jours(r!, 20, (x) => !!familles(x).find((y) => y.id === f.id)?.compte).e;
    expect(familles(chez).find((y) => y.id === f.id)!.etape).toBe('installee');
  });
  it('sans une famille installée, jamais : ces parties-là ne changent pas', () => {
    const d = domaine();
    let e = engager(auRang(seuls(d.e), 3, 12), 'potier', { x: d.o.x + 10, y: d.o.y + 8 });
    e = avecSim(e, { personnes: e.simulation!.personnes.map((p) => (p.contrat ? { ...p, contrat: { ...p.contrat, depuis: -200 * 1440 } } : p)) });
    expect(demande(jours(e, 6).e)).toBeUndefined();
  });
});

describe('le trésor et le coffre', () => {
  /** Un prêt mal rendu : la garantie ne vaut que la somme, sans les intérêts ; soixante coupons, dont le coffre ne garde qu'une part ; une cachette. */
  const endette = (roles: boolean, coupons = 60): EtatJeu => {
    let e = chezMoi();
    const h = e.maisons[0]!;
    for (const type of ['cassette', 'coffre']) pose: for (let y = 0.4; y < 9; y += 0.2) for (let x = 0.4; x < 9; x += 0.2) {
      const r = M.poserMeuble(e, { type, point: { x: h.x + x, y: h.y + y }, angle: 0 });
      if (r.ok && r.etat.meubles.at(-1)!.maisonId) { e = r.etat; break pose; }
    }
    e = batiTout(e);
    expect(e.meubles.slice(-2).map((x) => x.type)).toEqual(['cassette', 'coffre']);
    e = ok(S.activerRoles(e)).etat;
    if (!roles) { const { roles: _roles, ...s } = e.simulation!; e = { ...e, simulation: s }; }
    const g = prets(e).gages.filter((x) => x.genre === 'meuble').sort((a, b) => b.valeur - a.valeur)[0]!;
    e = ok(S.emprunter(e, 'suzerain', Math.floor(g.valeur), [g.cle])).etat;
    for (let i = 0; i < 10 && !e.simulation!.prets!.liste.length; i++) e = S.avancer(e, 24);
    expect(e.simulation!.prets!.liste.length).toBe(1);
    e = avecPieces(e, 30);
    return coupons ? donner(e, 'tissu', coupons, { x: h.x - 3, y: h.y - 3 }) : e;
  };
  const fin = (e: EtatJeu): EtatJeu => { let q = e; for (let j = 0; j < 60 && prets(q).prets.length; j++) q = S.avancer(q, 24); expect(prets(q).prets).toEqual([]); return q; };
  const tissu = (e: EtatJeu): number => e.simulation!.bilan.vendu.tissu ?? 0;
  it('la cachette garde les pièces, et le reste de la dette se prend en marchandises, jamais en vivres', () => {
    const e = endette(true);
    // La page le dit, pour ce prêt comme pour le prochain.
    expect([prets(e).marchandises, prets(e).prets[0]!.marchandises]).toEqual([true, true]);
    const vivres = (x: EtatJeu): number => (x.simulation!.bilan.vendu.pain ?? 0) + (x.simulation!.bilan.vendu.ble ?? 0);
    const q = fin(e);
    // Les petits frais des jours passés (impôts) peuvent en prendre quelques-unes, pas le prêteur.
    expect(q.simulation!.pieces).toBeGreaterThan(20);
    expect(tissu(q)).toBeGreaterThan(tissu(e));
    expect(vivres(q)).toBe(vivres(e));
    expect(S.alertes(q).find((a) => /a pris/.test(a.phrase))!.phrase).toMatch(/tissu/);
    expect(relu(q)).toEqual(q);
    verifierComptes(q);
  });
  it('il prend d’abord ce qui vaut le moins, s’arrête dès que c’est couvert, et rend ce qu’il a pris de trop', () => {
    // Personne ne range : un diamant mis au coffre ne se saisirait plus.
    const avecDiamant = (coupons: number): EtatJeu => { const e = ok(S.reglerImportance(endette(true, coupons), 'ranger', 0)).etat; const h = e.maisons[0]!; return donner(e, 'diamant', 1, { x: h.x - 3, y: h.y - 3 }); };
    // Assez de tissu : le diamant reste. Sans tissu : le diamant part, et la différence revient.
    const riche = fin(avecDiamant(60));
    expect(riche.simulation!.bilan.vendu.diamant ?? 0).toBe(0);
    expect(tissu(riche)).toBeGreaterThan(0);
    let q = avecDiamant(0);
    let avant = q;
    for (let h = 0; h < 60 * 24 && prets(q).prets.length; h++) { avant = q; q = S.avancer(q, 1); }
    expect(q.simulation!.bilan.vendu.diamant).toBe(1);
    // Ce qui restait dû après la bourse et la garantie n'était qu'une part du diamant : les pièces rendues le disent.
    const rendu = q.simulation!.prets!.livre.recu - avant.simulation!.prets!.livre.recu;
    expect(rendu).toBeGreaterThan(200);
    expect(rendu).toBeLessThan(350);
    expect(S.alertes(q).find((a) => /a pris/.test(a.phrase))!.phrase).toMatch(new RegExp(`1 diamant, et te rend ${rendu} pièces`));
    verifierComptes(q);
  });
  it('sans les rôles, ou pour un prêt demandé avant eux : la bourse, la garantie, et rien d’autre', () => {
    // Le village peut acheter du tissu entre-temps : c'est la phrase de la saisie qui dit ce qui a été pris.
    const e = endette(false);
    for (const x of [e, ok(S.activerRoles(e)).etat]) {
      expect(prets(x).prets[0]!.marchandises).toBeUndefined();
      const dit = S.alertes(fin(x)).find((a) => /a pris/.test(a.phrase))!.phrase;
      expect(dit).toMatch(/armoire/i);
      expect(dit).not.toMatch(/tissu/);
    }
  });
});
