import type { IdRessource } from '../../src/donnees/ressources';
import { coutRessource } from '../../src/economie';
import type { EtatJeu } from '../../src/jeu/contrat';
import type * as S from '../../src/simulation';
import { LECON } from '../../src/simulation/donnees/lecons';
import { ENTIERES } from '../../src/simulation/stocks';

/** Les comptes du monde, pour les trois essais permanents `conservation*.test.ts` : ce qui se porte et se range, les pièces, les greniers des familles. */
export type Compte = Record<string, number>;
export const ajouter = (n: Compte, c: object, signe = 1): void => { for (const [r, q] of Object.entries(c) as [string, number][]) n[r] = (n[r] ?? 0) + signe * q; };
/** Ce que le monde a de trop (ou de moins) par rapport à ce que le livre des comptes dit. Cela ne doit jamais bouger. */
export function ecarts(e: EtatJeu): Compte {
  const s = e.simulation!;
  const n: Compte = {};
  for (const x of s.stocks) ajouter(n, x.contenu);
  for (const p of s.personnes) ajouter(n, p.porte);
  for (const c of s.chantiers) ajouter(n, c.apporte);
  for (const f of s.fours?.fournees ?? []) ajouter(n, f.apporte);
  for (const r of s.demeures?.ruines ?? []) ajouter(n, r.reste ?? {});
  for (const p of s.parcelles) ajouter(n, { graines_plants: p.graines });
  for (const sorti of [s.bilan.mange, s.bilan.brule, s.bilan.utilise, s.bilan.use, s.bilan.perdu, s.bilan.vendu]) ajouter(n, sorti);
  for (const entre of [s.bilan.depart, s.bilan.recolte, s.bilan.fabrique, s.bilan.rendu, s.bilan.achete]) ajouter(n, entre, -1);
  return n;
}
export function comparer(avant: Compte, e: EtatJeu, ou: string): Compte {
  const la = ecarts(e);
  const fautes = [...new Set([...Object.keys(avant), ...Object.keys(la)])].map((r) => [r, (la[r] ?? 0) - (avant[r] ?? 0)] as const).filter(([, d]) => Math.abs(d) > 1e-5);
  if (fautes.length) throw new Error(`${ou} : ${fautes.map(([r, d]) => `${r} ${d > 0 ? `+${d.toFixed(3)} apparu de rien` : `${d.toFixed(3)} disparu`}`).join(' ; ')}`);
  const s = e.simulation!;
  for (const c of [...s.stocks.map((x) => x.contenu), ...s.personnes.map((p) => p.porte), ...s.chantiers.map((x) => x.apporte)]) for (const [r, q] of Object.entries(c)) {
    if (q < 0) throw new Error(`${ou} : ${r} négatif (${q})`);
    // Un outil est entier ou n'est pas : jamais un morceau ici et l'autre là.
    if (ENTIERES.has(r as IdRessource) && Math.abs(q - Math.round(q)) > 1e-6) throw new Error(`${ou} : ${r} coupé en morceaux (${q})`);
  }
  // Abandonné, un chantier ne se voit plus : ce qu'on y avait apporté doit être retombé à terre. Compté là, il serait juste sur le papier et perdu pour les gens.
  for (const c of s.chantiers) if (c.absent !== undefined) for (const [r, q] of Object.entries(c.apporte)) throw new Error(`${ou} : ${q} de ${r} cachés dans un chantier abandonné`);
  for (const x of s.elevage?.enclos ?? []) for (const t of x.troupes) if (!Number.isInteger(t.adultes)) throw new Error(`${ou} : ${t.espece} coupé en morceaux (${t.adultes})`);
  return la;
}
export const tenter = (e: EtatJeu, r: { ok: boolean }): EtatJeu => (r.ok ? (r as unknown as { etat: EtatJeu }).etat : e);

// ───────────── Les pièces ─────────────

type Installee = S.Famille & { compte: S.CompteFamille };
const familles = (e: EtatJeu): readonly S.Famille[] => e.simulation!.familles?.familles ?? [];
export const installees = (e: EtatJeu): Installee[] => familles(e).filter((f): f is Installee => f.etape === 'installee' && !!f.compte);
/**
 * Toutes les pièces du pays, moins ce que les livres du jeu disent être venu du dehors ou y être parti. Une famille ne compte que chez elle : son livre s'ouvre ce jour-là,
 * et ce qu'elle a versé comptant pour sa terre y est inscrit alors ; d'ici là, on le retire de la bourse du joueur.
 */
export function argent(e: EtatJeu): number {
  const s = e.simulation!;
  const l = s.familles?.village?.livre;
  const enRoute = familles(e).reduce((n, f) => n + (f.compte || f.terre?.prix === undefined ? 0 : f.terre.prix - (f.terre.du ?? 0)), 0);
  return s.pieces + installees(e).reduce((n, f) => n + f.bourse, 0) - enRoute - (l ? l.piecesVenues - l.piecesParties - l.piecesRachat : 0) - (s.prets ? s.prets.livre.recu - s.prets.livre.rendu : 0);
}
/** Ce que les gages, l'étal du marchand, une leçon et une annonce ont changé entre ces deux instants : le reste des pièces qui vont et viennent, compté sur ceux qui les paient ou les reçoivent. */
export function piecesConnues(a: EtatJeu, b: EtatJeu): number {
  const [s, t] = [a.simulation!, b.simulation!];
  let n = 0;
  for (const p of t.personnes) {
    const avant = s.personnes.find((x) => x.id === p.id);
    // Un gage est payé quand son jour avance ; à l'embauche, le premier l'est d'avance.
    if (p.contrat && avant?.contrat) n -= avant.contrat.salaire * Math.max(0, (p.contrat.payeJusqua - avant.contrat.payeJusqua) / 1440);
    if (p.etal && avant?.etal) n -= p.etal.bourse - avant.etal.bourse;
  }
  // Ce que le marchand rend de sa dette ne sort pas de sa bourse du jour.
  n += Math.max(0, (s.marchandDoit?.reste ?? 0) - (t.marchandDoit?.reste ?? 0));
  const [l, m] = [s.lecons?.enCours, t.lecons?.enCours];
  if (m && m.id !== l?.id) n -= m.pieces;
  // Finie, rien ne revient ; interrompue, ce qui n'a pas servi.
  if (l && !m && !t.lecons!.apprises.includes(l.metier)) n += t.lecons!.derniere?.rendu ?? Math.round(l.pieces * (1 - l.fait / LECON.heures));
  const [x, y] = [s.familles?.appel, t.familles?.appel];
  if (y && !x) n -= y.prix;
  if (x && !y && t.familles!.venues === s.familles!.venues) n += x.prix;
  return n;
}
export function comparerArgent(a: EtatJeu, b: EtatJeu, ou: string, autre = 0): void {
  const d = argent(b) - argent(a) - piecesConnues(a, b) - autre;
  if (Math.abs(d) > 1e-6) throw new Error(`${ou} : ${Math.abs(d).toFixed(3)} pièces ${d > 0 ? 'apparues de rien' : 'disparues'}`);
  for (const f of installees(b)) if (f.bourse < 0 || !Number.isInteger(f.bourse)) throw new Error(`${ou} : la bourse des ${f.nom} est de ${f.bourse}`);
  if (b.simulation!.pieces < -1e-9) throw new Error(`${ou} : la bourse du joueur est de ${b.simulation!.pieces}`);
}

// ───────────── Le grain et les vivres des familles ─────────────

/** Ce que tous les greniers ont de plus que ce que dit le grand livre. */
const greniers = (e: EtatJeu): number => {
  const l = e.simulation!.familles?.village?.livre;
  return installees(e).reduce((n, f) => n + f.compte.grenier + f.compte.cote, 0) - (l ? l.apporte + l.produit + l.recu + l.achete - l.mange - l.besoins - l.verse - l.emporte - l.perdu - l.vendu - l.bati : 0);
};
export function comparerGreniers(a: EtatJeu, b: EtatJeu, ou: string): void {
  const d = greniers(b) - greniers(a);
  if (Math.abs(d) > 1e-5) throw new Error(`${ou} : ${Math.abs(d).toFixed(4)} de grain et d’ouvrage ${d > 0 ? 'apparus de rien' : 'disparus'} dans les greniers`);
  for (const f of installees(b)) if (f.compte.grenier < -1e-9 || f.compte.cote < -1e-9) throw new Error(`${ou} : le grenier des ${f.nom} est de ${f.compte.grenier} et ${f.compte.cote}`);
}
/** Ce que ces choses valent, au prix du catalogue : c'est ainsi que les familles comptent. */
export const valeur = (c: S.Contenu): number => (Object.entries(c) as [IdRessource, number][]).reduce((n, [r, q]) => n + coutRessource(r) * q, 0);

// ───────────── Un village entier ─────────────

const etatVillage = (e: EtatJeu): S.EtatVillage => e.simulation!.familles!.village!;
/** Ce que l'étal du joueur a vendu aux familles depuis le début, au prix du catalogue. */
const etalVendu = (e: EtatJeu): number => (Object.entries(etatVillage(e).etal ?? {}) as [IdRessource, { vendu?: number }][]).reduce((n, [r, x]) => n + (x.vendu ?? 0) * coutRessource(r), 0);
/**
 * Les deux livres disent la même chose. `geste` : entre deux gestes du joueur, seuls le loyer et la part du meunier entrent ; l'étal sort, et ce qu'une famille qui n'a plus rien mange au commun (`au-commun.ts`). La farine laissée au moulin s'inscrit
 * chaque jour chez les familles, et n'arrive que par sacs entiers : la fraction en attente compte.
 */
export function comparerLesLivres(a: EtatJeu, b: EtatJeu, ou: string, geste: string | null): void {
  const [v, w] = [etatVillage(a), etatVillage(b)];
  const [l, m] = [v.livre, w.livre];
  const de = (quoi: 'achete' | 'vendu'): number => valeur(b.simulation!.bilan[quoi]) - valeur(a.simulation!.bilan[quoi]);
  const mouture = ((w.mouture ?? 0) - (v.mouture ?? 0)) * coutRessource('farine');
  const voulu = { achete: m.verse - l.verse - mouture + (geste === 'acheter' ? m.vendu - l.vendu : 0), vendu: (geste === null ? etalVendu(b) - etalVendu(a) : 0) + m.recu - l.recu };
  for (const quoi of ['achete', 'vendu'] as const) if (Math.abs(de(quoi) - voulu[quoi]) > 1e-5) throw new Error(`${ou} : ${quoi === 'achete' ? 'entré chez le joueur' : 'sorti de chez le joueur'} pour ${de(quoi).toFixed(3)}, et ${voulu[quoi].toFixed(3)} au livre des familles`);
}
/** Tout, d'un coup : après un geste (son nom), ou après un moment qui passe (null). */
export function verifierLeVillage(a: EtatJeu, b: EtatJeu, ou: string, geste: string | null): void {
  comparerArgent(a, b, ou);
  comparerGreniers(a, b, ou);
  comparer(ecarts(a), b, ou);
  if (a.simulation!.familles?.village && b.simulation!.familles?.village) comparerLesLivres(a, b, ou, geste);
}
