import { estDehors, versDehors } from './sous-sols';
import type { IdRessource } from '../donnees/ressources';
import type { Vec } from '../rendu/contrat';
import { longueurAPied, portage, prendSorte } from './attelage';
import { grainesVoulues, semable } from './champs';
import { resteAApporter } from './chantiers';
import type { Contenu, Personne, Stock } from './contrat';
import { CAPACITE_PORTAGE, FROIDEUR_FEU } from './donnees/besoins';
import { ENTREPOTS, MATIERES_FRAGILES, RAMASSAGE, RECOLTES } from './donnees/entrepots';
import { PERTE_A_DIRE } from './donnees/rangement';
import { AVEC_ARTICLE, FRAGILES } from './donnees/ressources';
import { DISTANCE_REFERENCE, PERTE_AU_SOL } from './donnees/travaux';
import { aDegager, aRemplir, allees, chargeProbable, deLaCle, enRouteVers, enStock, entrepotDe, entrepotQuiManque, libreDans, lieuDuStockId, manqueA, placeOuverte, porteLesDepots, transitEnPassant, tropDe, vaPrendre } from './entrepots';
import { pieceSous } from '../modele';
import { tasDesBetes } from './elevage';
import { maisonsPrises } from './familles-union';
import { attentesDesFours } from './fours';
import { nomDuChantier } from './libelles';
import { MINUTES_JOUR, type Monde, RIEN, changer, entrees, estVide, froideur, memoire, quantite, version } from './monde';
import { perteDe } from './rangement';
import { abordStock, chargeDe, conteneursDe, contenancePour, estNourriture, poidsDe, prendre, sansCouper, stockDe, tasEtFeux, tientDansLeSac } from './stocks';
import { tasAtteignable } from './tas';
import { type Travail, auTravail, estInaccessible, foyersUtiles, reservePour, travailDe } from './travaux';

/**
 * Ce qui traîne par terre, et ceux dont c'est le métier de le ramasser. Un tas a une PART LIBRE : ce qu'il contient, moins ce qui est promis à quelqu'un
 * en chemin, à un chantier, à une fournée, à un champ, à un feu ou aux bêtes. Aucune promesse n'est enregistrée : on les relit à chaque choix dans ce que chacun fait,
 * si bien qu'aucune ne reste bloquée après un départ, un sommeil ou un rechargement.
 *
 * Une tournée : ce qui a décidé du voyage d'abord, puis ce qui est par terre à quelques mètres, s'il reste de la place dans les bras et une place où le
 * poser. Dans une réserve, on ne prend que ce qui est demandé. Seuls y passent les transporteurs, ceux qui remplissent un entrepôt, et
 * le personnage du joueur quand il range de lui-même.
 */

// ───────────── Ce qui est promis ─────────────

export interface Promesse { parts: ReadonlyMap<IdRessource, number>; /** « Gardé pour le chantier : maison. » */ phrase?: string }
const petit = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
/** Ce que des gens apportent déjà à cet ouvrage. */
export const allerVers = (m: Monde, id: string, r: IdRessource): number => (allees(m).vers.get(id) ?? []).reduce((n, q) => {
  const a = q.activite;
  return n + quantite(q.porte, r) + (a.etape === 'aller' && a.ressource === r ? chargeProbable(m, q, r) : 0);
}, 0);
const promessesVues = memoire<ReadonlyMap<string, Promesse>>();
/** Ce que chaque tas doit garder pour un ouvrage tout proche. Ne se calcule que lorsqu'un porteur choisit. */
export const promesses = (m: Monde): ReadonlyMap<string, Promesse> => promessesVues([m.sim.stocks, version(m.sim.stocks), m.sim.personnes, version(m.sim.personnes), m.sim.chantiers, version(m.sim.chantiers), m.sim.parcelles, version(m.sim.parcelles), m.sim.fours, m.sim.elevage, m.sim.attelage, m.sim.avancees, m.sim.importances, m.sim.inaccessibles, m.sim.pas, m.etat], () => {
  const res = new Map<string, { parts: Map<IdRessource, number>; phrase?: string }>();
  const tas = m.sim.stocks.filter((s) => s.genre === 'sol' && !s.charrette && !estVide(s.contenu));
  if (!tas.length) return res;
  // Tas par ressource : ce qui n'est nulle part à terre ne se promet pas, et ne coûte rien.
  const avec = new Map<IdRessource, Stock[]>();
  for (const s of tas) for (const [r, q] of entrees(s.contenu)) if (q > RIEN) { const l = avec.get(r); if (l) l.push(s); else avec.set(r, [s]); }
  /** Retient `q` dans les tas les plus proches de cet endroit. */
  const retenir = (ou: Vec, r: IdRessource, q: number, phrase: string): void => {
    let reste = q;
    if (reste <= RIEN) return;
    for (const { s } of (avec.get(r) ?? []).map((s) => ({ s, d: Math.hypot(s.x - ou.x, s.y - ou.y) })).filter((x) => x.d <= RAMASSAGE.retenue).sort((a, b) => a.d - b.d)) {
      let p = res.get(s.id);
      const n = Math.min(reste, quantite(s.contenu, r) - (p?.parts.get(r) ?? 0));
      if (n <= RIEN) continue;
      if (!p) res.set(s.id, (p = { parts: new Map(), phrase }));
      p.parts.set(r, (p.parts.get(r) ?? 0) + n);
      if ((reste -= n) <= RIEN) return;
    }
  };
  const { importances, avancees } = m.sim;
  for (const c of m.sim.chantiers) {
    if (!tas.some((s) => Math.hypot(s.x - c.x, s.y - c.y) <= RAMASSAGE.retenue)) continue;
    // En pause, ou en dernier : passé un jour, son tas finit au sec, et le chantier viendra l'y prendre.
    const attend = c.priorite === 1 || importances.batir === 0 || importances.apporter_materiaux === 0;
    if (attend && m.sim.pas - (avancees?.[c.id]?.pas ?? m.sim.pas) >= RAMASSAGE.pause * MINUTES_JOUR) continue;
    for (const [r, q] of entrees(resteAApporter(m.etat, c))) if (avec.has(r)) retenir(c, r, q - allerVers(m, c.id, r), `Gardé pour le chantier : ${petit(nomDuChantier(m.etat, c))}.`);
  }
  for (const f of attentesDesFours(m)) for (const [r, q] of f.manque) if (avec.has(r)) retenir(f, r, q - allerVers(m, f.id, r), 'Gardé pour l’atelier d’à côté.');
  if (avec.has('graines_plants')) for (const p of m.sim.parcelles) if (p.phase === 'bechee' && semable(p, m.jour)) retenir(p, 'graines_plants', grainesVoulues(p) - p.graines - allerVers(m, p.id, 'graines_plants'), 'Gardé pour semer.');
  if (avec.has('bois') && !m.sim.seulement && froideur(m) >= FROIDEUR_FEU) for (const s of foyersUtiles(m)) retenir(s, 'bois', CAPACITE_PORTAGE - allerVers(m, s.id, 'bois'), 'Gardé pour le feu.');
  if (m.sim.elevage && (['ble', 'fourrage', 'paille'] as const).some((r) => avec.has(r))) for (const [id, quoi] of tasDesBetes(m)) for (const r of quoi) {
    const q = quantite(stockDe(m, id)?.contenu ?? {}, r);
    if (q > RIEN) res.set(id, { phrase: 'Tes bêtes y mangent.', parts: new Map([...(res.get(id)?.parts ?? []), [r, q]]) });
  }
  return res;
});
/** Ce que quelqu'un d'autre vient déjà chercher là, ou que le joueur lui a dit d'y prendre. */
function reserveParLesGens(m: Monde, s: Stock, r: IdRessource, sauf?: string): { q: number; qui?: Personne } {
  let q = 0;
  let qui: Personne | undefined;
  for (const x of allees(m).de.get(s.id) ?? []) {
    if (x.id === sauf) continue;
    const vient = vaPrendre(x.activite, s.id, r);
    if (!vient && !x.ordres.some((o) => o.genre === 'porter' && o.de === s.id && o.ressource === r)) continue;
    q += vient ? chargeProbable(m, x, r) : CAPACITE_PORTAGE / poidsDe(r);
    qui ??= x;
  }
  return { q, ...(qui && { qui }) };
}
/** La part de ce tas dont personne n'attend rien. */
export const partLibre = (m: Monde, s: Stock, r: IdRessource, sauf?: string): number =>
  sansCouper(r, Math.max(0, quantite(s.contenu, r) - (promesses(m).get(s.id)?.parts.get(r) ?? 0) - reserveParLesGens(m, s, r, sauf).q));
/** À qui ce tas est promis, en une phrase ; null : à personne. */
export function phrasePromise(m: Monde, s: Stock): string | null {
  if (s.genre !== 'sol') return null;
  for (const [r] of entrees(s.contenu)) { const { qui } = reserveParLesGens(m, s, r); if (qui) return `${qui.statut === 'joueur' ? 'Ton personnage' : qui.nom} vient le chercher.`; }
  return promesses(m).get(s.id)?.phrase ?? null;
}

// ───────────── Où poser, et dans quel ordre ─────────────

/** Où porter cela : l'entrepôt à qui il en manque, sinon la réserve ordinaire. */
export function arrivee(m: Monde, r: IdRessource, q: number, p: Vec, sauf?: string): Stock | null {
  const droit = entrepotQuiManque(m, r, p, sauf) ?? reservePour(m, r, q, p, !!m.sim.entrepots?.some((e) => e.transit));
  // Chacun laisse au dépôt de transit ce qu'il porte, même plus loin que le vrai (décision du créateur) ; celui qui remplit les dépôts va tout droit.
  const qui = sauf === undefined ? undefined : m.sim.personnes.find((x) => x.id === sauf);
  return (qui && porteLesDepots(qui) ? null : transitEnPassant(m, r, p, qui?.statut === 'joueur')) ?? droit;
}
const [pertesVues, pertesCommunes] = [memoire<Map<string, number>>(), memoire<Map<string, number>>()];
/** Part de ce tas qui se perd chaque jour. */
function perte(m: Monde, s: Stock, r: IdRessource): number {
  if (s.baluchon || (!estNourriture(r) && !FRAGILES.includes(r) && !MATIERES_FRAGILES.includes(r))) return 0;
  if (!m.sim.cuisine) return estNourriture(r) || FRAGILES.includes(r) ? PERTE_AU_SOL : 0;
  const de = [m.sim.stocks, version(m.sim.stocks), conteneursDe(m.etat), m.etat.maisons, m.climat, m.sim.cuisine, m.etat.simulation?.batis];
  // Le grain et les légumes se gardent selon ce dont ils sont faits, ce que les gens portent compris.
  const par = r === 'ble' || r === 'legumes' ? pertesCommunes([...de, m.sim.personnes, version(m.sim.personnes)], () => new Map()) : pertesVues(de, () => new Map());
  const cle = `${s.id}/${r}`;
  let p = par.get(cle);
  if (p === undefined) par.set(cle, (p = perteDe(m, s, r)));
  return p;
}
/** Quelqu'un ramasse encore là : on attend une charge pleine, ou la fin de sa récolte. */
const onYRamasse = (m: Monde, s: Stock, sauf: string): boolean => allees(m).ouvriers.some((q) => q.id !== sauf && Math.hypot(q.x - s.x, q.y - s.y) <= RAMASSAGE.recolte && RECOLTES.includes(travailDe(m, q.activite.cle)?.genre ?? 'ranger'));

/** Le tas à ranger d'abord : la plus grosse perte par jour, au plus près ; puis les autres matières fragiles ; puis le reste, le plus proche. `presse` : des vivres s'y perdent pour de bon. */
export function tasAPrendre(m: Monde, p: Personne, loin = Infinity): { t: Travail; presse: boolean } | null {
  if (m.sim.importances.ranger === 0) return null;
  const liste: { s: Stock; r: IdRessource; q: number; classe: number; note: number; presse: boolean }[] = [];
  // Dans une maison à soi où vit une famille, le personnage n'entre pas de lui-même ramasser.
  const prises = p.statut === 'joueur' ? maisonsPrises(m.etat) : null;
  for (const s of tasEtFeux(m)) {
    if (prises?.size && s.genre === 'sol' && prises.has(pieceSous(m.etat, s)?.maison.id ?? '')) continue;
    if (s.genre !== 'sol' || s.charrette || Math.hypot(s.x - p.x, s.y - p.y) > loin || estInaccessible(m, s.id) || estInaccessible(m, `g:${s.id}`)) continue;
    const libres = entrees(s.contenu).flatMap(([r]) => { const q = s.baluchon && tientDansLeSac(r) ? 0 : partLibre(m, s, r, p.id); return q > 0.01 ? [[r, q] as const] : []; });
    if (!libres.length || (libres.reduce((n, [r, q]) => n + q * poidsDe(r), 0) < CAPACITE_PORTAGE && onYRamasse(m, s, p.id))) continue;
    const marche = 1 + Math.hypot(s.x - p.x, s.y - p.y) / DISTANCE_REFERENCE;
    for (const [r, q] of libres) {
      const parJour = q * perte(m, s, r);
      const classe = estNourriture(r) && parJour > 0 ? 0 : MATIERES_FRAGILES.includes(r) || parJour > 0 ? 1 : 2;
      liste.push({ s, r, q, classe, note: (classe === 2 ? 1 : parJour || q * PERTE_AU_SOL) / marche, presse: classe === 0 && parJour > PERTE_A_DIRE });
    }
  }
  liste.sort((a, b) => a.classe - b.classe || b.note - a.note);
  // Sans place ici, il n'y en a nulle part : on ne le redemande pas pour chaque tas.
  const refuses = new Set<IdRessource>();
  for (const { s, r, q, presse } of liste) {
    if ((refuses.has(r) && !versDehors(m, s)) || !tasAtteignable(m, s)) continue;
    const vers = arrivee(m, r, q, s, p.id);
    if (!vers) {
      const dehors = versDehors(m, s);
      if (dehors) return { presse, t: { cle: `g:${s.id}`, genre: 'ranger', priorite: 2, x: s.x, y: s.y, portee: 1.25, heures: 0, fait: 0, ensemble: 99, transport: { ressource: r, de: s.id, vers: dehors }, etage: s.etage! } };
      if (q >= 0.5) refuses.add(r);
      continue;
    }
    if (vers.id === s.id || Math.hypot(vers.x - s.x, vers.y - s.y) > ENTREPOTS.loin) continue;
    return { presse, t: { cle: `g:${s.id}`, genre: 'ranger', priorite: 2, x: s.x, y: s.y, portee: 1.25, heures: 0, fait: 0, ensemble: 99, transport: { ressource: r, de: s.id, vers: vers.id }, ...(s.etage !== undefined && { etage: s.etage }) } };
  }
  return null;
}
/** Une chose par terre a-t-elle sa place quelque part ? Se demande avant de relire toutes les promesses : un oisif cherche toutes les cinq minutes. */
function aUnePlace(m: Monde, p: Personne): boolean {
  const vues = new Set<IdRessource>();
  for (const s of tasEtFeux(m)) if (s.genre === 'sol' && !s.charrette) for (const [r, q] of entrees(s.contenu)) {
    if (versDehors(m, s)) return true;
    if (vues.has(r) || (s.baluchon && tientDansLeSac(r))) continue;
    if (arrivee(m, r, q, p, p.id)) return true;
    if (q >= 0.5) vues.add(r);
  }
  return false;
}
/** Le personnage du joueur qui n'a plus rien d'autre à faire range ce qui traîne, sans qu'aucune quantité soit réglée : le même tas qu'un transporteur prendrait, mais pas à l'autre bout du pays. Décoché : jamais. */
export const rangerAuRepos = (m: Monde, p: Personne): Travail | null => (p.statut === 'joueur' && p.autonome && m.sim.rangeSeul !== false && aUnePlace(m, p) ? tasAPrendre(m, p, ENTREPOTS.loin)?.t ?? null : null);
/** Range-t-il de lui-même, sans qu'un ordre permanent le lui dise ? */
const rangeDeLuiMeme = (p: Personne): boolean => p.statut === 'joueur' && !p.consignes.some((c) => c.travaux.includes('ranger'));
/** Le transporteur, et le charretier dès qu'une quantité est réglée. */
export const estPorteur = (m: Pick<Monde, 'sim'>, p: Personne): boolean => p.statut === 'solde' && (p.vocation === 'transporteur' || (p.vocation === 'charretier' && !!m.sim.entrepots));
/** Un ouvrier qui prend vite ce que le joueur commande : il travaille de lui-même, et ce n'est ni un transporteur, qui range d'abord, parfois des jours, ni quelqu'un que sa liste occupe ailleurs. */
export const sYMet = (m: Pick<Monde, 'sim'>, p: Personne): boolean => p.statut === 'solde' && p.autonome && !estPorteur(m, p) && (!p.consignes.length || p.consignes.some((c) => c.travaux.includes('conserver')));
/** Ce que fait un porteur de lui-même : un entrepôt vide, des vivres qui se perdent, les entrepôts entamés, ce qui traîne, ce qui est de trop, puis les derniers manques. Un feu qui baisse par grand froid passe avant. */
export function travailDuPorteur(m: Monde, p: Personne): Travail | null {
  if (!p.autonome || !estPorteur(m, p)) return null;
  if (!m.sim.seulement && froideur(m) >= FROIDEUR_FEU) for (const s of foyersUtiles(m)) {
    const t = travailDe(m, `b:${s.id}`);
    if (t?.transport && auTravail(m, t.cle, p.id) < 1 && !estInaccessible(m, t.cle)) return t;
  }
  const vide = aRemplir(m, p, 'presse');
  if (vide) return vide;
  const tas = tasAPrendre(m, p);
  return (tas?.presse ? tas.t : null) ?? aRemplir(m, p, 'entame') ?? tas?.t ?? aDegager(m, p) ?? aRemplir(m, p, 'reste');
}

// ───────────── La tournée ─────────────

/** Fait-il une tournée ? Il remplit un entrepôt, c'est son métier de ranger, ou c'est le personnage du joueur qui n'a rien d'autre à faire. Un ordre « Tout ranger » reste comme il est. */
export const enTournee = (m: Pick<Monde, 'sim'>, p: Personne): boolean => {
  const { cle, ordre, vers } = p.activite;
  if (estDehors(vers)) return false;
  return !!cle?.startsWith('m:') || (!!cle?.startsWith('g:') && ordre === undefined && (estPorteur(m, p) || rangeDeLuiMeme(p)));
};
/** Ce qui a décidé du voyage : la ressource de l'entrepôt, ou ce qu'il est venu ranger. */
const principal = (p: Personne): IdRessource => { const c = deLaCle(p.activite.cle); return c && c.ressource !== '*' ? c.ressource : p.activite.puis?.ressource ?? p.activite.ressource!; };
/** Combien il peut encore en prendre, avec une place où le poser. `promise` : la place que la charge principale prendra encore là où elle va. */
function voulu(m: Monde, p: Personne, porte: Contenu, r: IdRessource, ou: Vec, promise = 0): number {
  const a = p.activite;
  const premier = r === principal(p);
  const vers = (premier ? stockDe(m, a.vers) : undefined) ?? arrivee(m, r, 1, ou, p.id);
  if (!vers) return 0;
  // Ce qu'il porte déjà et qui ira au même endroit y prendra sa place.
  const pris = entrees(porte).reduce((n, [x, q]) => n + ((vers.baluchon ? tientDansLeSac(x) : contenancePour(m.etat, vers, x) !== null) ? q : 0), 0);
  const c = deLaCle(a.cle);
  const la = lieuDuStockId(m.etat, vers.id);
  // Un « au plus », ou un trop-plein qu'il ne faut pas laisser à terre : ce que d'autres y apportent a déjà pris sa place.
  const attendu = la && (c?.trop || entrepotDe(m, la)?.regles[r]?.max !== undefined) ? enRouteVers(m, la, r, p.id).quantite : 0;
  const place = placeOuverte(m, vers, r) - pris - attendu - (!premier && vers.id === a.vers ? promise : 0);
  if (premier && c?.trop) return Math.max(0, Math.min(place, tropDe(m, c.id, r, p.id)));
  const l = premier && c ? la : undefined;
  // Jamais plus que ce qui manque : une bûche ne se coupe pas pour autant.
  return Math.max(0, l ? Math.min(place, Math.ceil(manqueA(m, l, r, p.id) - quantite(porte, r) - 1e-6)) : place);
}
const peutPrendre = (p: Personne, porte: Contenu, r: IdRessource): boolean => (p.mene ? prendSorte(p, porte, r) : Object.hasOwn(porte, r) || Object.keys(porte).length < RAMASSAGE.sortes);
/** Les tas à côté de celui-ci, au même étage. */
const autour = (m: Monde, s: Stock): Stock[] => tasEtFeux(m).filter((t) => t.id !== s.id && t.genre === 'sol' && !t.charrette && t.etage === s.etage && Math.hypot(t.x - s.x, t.y - s.y) <= RAMASSAGE.surPlace && !estInaccessible(m, t.id) && !estInaccessible(m, `g:${t.id}`) && tasAtteignable(m, t));
/** D'abord ce qui manque à un entrepôt, puis ce qui se perd le plus vite, puis le plus gros. */
const rangDe = (m: Monde, s: Stock, r: IdRessource, q: number, sauf: string): number => (entrepotQuiManque(m, r, s, sauf) ? 1e6 : 0) + perte(m, s, r) * 1e3 + Math.min(q, 99) / 1e3;

/** Va-t-il droit au but ? L'entrepôt qui l'attend est vide, ou passe avant les autres. */
function pressant(m: Monde, p: Personne): boolean {
  const c = deLaCle(p.activite.cle);
  const l = c && !c.trop && p.activite.vers !== undefined ? lieuDuStockId(m.etat, p.activite.vers) : undefined;
  const e = l && entrepotDe(m, l);
  return !!e && c!.ressource !== '*' && (e.priorite === 3 || enStock(m, l, c!.ressource) <= RIEN);
}
/** Un détour permis : ni plus de tant de mètres, ni plus de cette part du trajet. */
const detourPermis = (trajet: number): number => Math.min(RAMASSAGE.detour, trajet * RAMASSAGE.partDetour);
/** Un tas sur la route de `de` à `vers` : d'abord ce qui manque ou se gâte, puis le plus petit détour. `va` : ce qu'on y prend a-t-il sa place là où l'on va ? Le tri se fait à vol d'oiseau ; seul celui que l'on retient demande un vrai chemin, et l'on y renonce s'il est trop long (une rivière, un mur). */
function surLaRoute(m: Monde, p: Personne, porte: Contenu, de: Vec & { id?: string }, vers: Stock, libre: number, va: (ou: Stock) => boolean, promise = 0): { de: string; ressource: IdRessource } | null {
  const droit = Math.hypot(vers.x - de.x, vers.y - de.y);
  const max = detourPermis(droit);
  const premier = principal(p);
  let mieux: { t: Stock; r: IdRessource; n: number } | null = null;
  for (const t of tasEtFeux(m)) {
    if (t.genre !== 'sol' || t.charrette || t.etage !== undefined || t.id === de.id || t.id === vers.id) continue;
    const plus = Math.hypot(t.x - de.x, t.y - de.y) + Math.hypot(t.x - vers.x, t.y - vers.y) - droit;
    if (plus > max || estInaccessible(m, t.id) || estInaccessible(m, `g:${t.id}`) || !tasAtteignable(m, t)) continue;
    for (const [r, la] of entrees(t.contenu)) {
      if ((t.baluchon && tientDansLeSac(r)) || !peutPrendre(p, porte, r)) continue;
      const q = sansCouper(r, Math.min(partLibre(m, t, r, p.id), libre / poidsDe(r)));
      if (q * poidsDe(r) < RAMASSAGE.arret || Math.min(q, voulu(m, p, porte, r, t, promise)) * poidsDe(r) < RAMASSAGE.arret) continue;
      const ou = r === premier ? stockDe(m, p.activite.vers) : arrivee(m, r, 1, t, p.id);
      if (!ou || !va(ou)) continue;
      const n = rangDe(m, t, r, la, p.id) - plus / 1e3;
      if (!mieux || n > mieux.n) mieux = { t, r, n };
    }
  }
  if (!mieux) return null;
  const [au, but] = [abordStock(m.etat, mieux.t), abordStock(m.etat, vers)];
  const trajet = longueurAPied(m, p, de, but);
  const [aller, suite] = trajet === null ? [null, null] : [longueurAPied(m, p, de, au), longueurAPied(m, p, mieux.t, but)];
  return trajet !== null && aller !== null && suite !== null && aller + suite - trajet <= detourPermis(trajet) ? { de: mieux.t.id, ressource: mieux.r } : null;
}
/** Une fois chargé ici, un tas sur le chemin du rangement. Rangé à l'autre bout du pays, ce ne serait plus « en passant ». */
function enChemin(m: Monde, p: Personne, porte: Contenu, s: Stock, libre: number): { de: string; ressource: IdRessource } | null {
  const vers = stockDe(m, p.activite.vers);
  if (!vers || s.etage !== undefined || vers.etage !== undefined || (p.activite.arrets ?? 0) >= RAMASSAGE.arrets || pressant(m, p)) return null;
  return surLaRoute(m, p, porte, s, vers, libre, (ou) => Math.hypot(ou.x - vers.x, ou.y - vers.y) <= RAMASSAGE.detour);
}
/** Place que prendra la charge qui a décidé du voyage, une fois arrivé à ce stock (charge). */
function chargePrincipale(m: Monde, p: Personne, s: Stock | undefined): number {
  const r = principal(p);
  return s ? Math.min(portage(m, p), Math.min(libreDans(m, s, r, p.id).q, voulu(m, p, p.porte, r, s)) * poidsDe(r)) : 0;
}
/** À l'aller, les mains vides : un tas sur sa route qui se range LÀ OÙ IL IRA ENSUITE, s'il garde la place de sa charge principale. */
export function aLAller(m: Monde, p: Personne, s: Stock): { de: string; ressource: IdRessource } | null {
  const vers = stockDe(m, p.activite.vers);
  if (!vers || !estVide(p.porte) || p.etage !== undefined || s.etage !== undefined || vers.etage !== undefined || Math.hypot(s.x - p.x, s.y - p.y) <= RAMASSAGE.surPlace || pressant(m, p)) return null;
  const promise = chargePrincipale(m, p, s);
  const libre = portage(m, p) - promise;
  if (libre < RAMASSAGE.arret) return null;
  const lieu = lieuDuStockId(m.etat, vers.id);
  return surLaRoute(m, p, p.porte, { x: p.x, y: p.y }, s, libre, (ou) => ou.id === vers.id || (!!lieu && lieuDuStockId(m.etat, ou.id) === lieu), promise / poidsDe(principal(p)));
}
/** Ce qu'il prend à ce tas en passant : jamais la place de sa charge principale, qui l'attend plus loin. */
export function auPassage(m: Monde, p: Personne, s: Stock): Contenu {
  const { ressource, puis } = p.activite;
  const r = ressource!;
  const promise = chargePrincipale(m, p, stockDe(m, puis!.de));
  const q = sansCouper(r, Math.min(libreDans(m, s, r, p.id).q, (portage(m, p) - chargeDe(p.porte) - promise) / poidsDe(r), voulu(m, p, p.porte, r, s, promise / poidsDe(principal(p)))));
  if (q <= RIEN || !peutPrendre(p, p.porte, r)) return p.porte;
  prendre(m, s, r, q);
  return changer(p.porte, r, q);
}

/** Prend dans ce stock ce que la tournée y veut, et dit où aller ensuite. Null : il n'y a plus rien à y prendre pour lui. */
export function charger(m: Monde, p: Personne, s: Stock): { porte: Contenu; suite?: { de: string; ressource: IdRessource; arrets?: number } } | null {
  const [a, premier] = [p.activite, principal(p)];
  let { porte } = p;
  let libre = portage(m, p) - chargeDe(porte);
  const avant = porte;
  const prendreDe = (r: IdRessource, max: number, promise = 0): void => {
    const la = stockDe(m, s.id);
    if (!la || !peutPrendre(p, porte, r)) return;
    const q = sansCouper(r, Math.min(libreDans(m, la, r, p.id).q, max / poidsDe(r), voulu(m, p, porte, r, s, promise)));
    if (q <= RIEN) return;
    prendre(m, la, r, q);
    porte = changer(porte, r, q);
    libre -= q * poidsDe(r);
  };
  prendreDe(a.ressource!, libre);
  const voisins = autour(m, s);
  // La charge qui a décidé du voyage a sa place garantie : on la complète aux tas d'à côté avant de rien ajouter.
  const encore = Math.min(voulu(m, p, porte, premier, s), Math.max(0, libre) / poidsDe(premier));
  const proches = voisins.map((t) => ({ t, q: partLibre(m, t, premier, p.id) })).filter((x) => x.q > RIEN);
  const gardee = Math.min(encore, proches.reduce((n, x) => n + x.q, 0)) * poidsDe(premier);
  if (s.genre === 'sol') {
    const reste = stockDe(m, s.id);
    const autres = entrees(reste?.contenu ?? {}).filter(([r]) => r !== a.ressource && !(s.baluchon && tientDansLeSac(r))).map(([r, q]) => ({ r, n: rangDe(m, s, r, q, p.id) })).sort((x, y) => y.n - x.n);
    for (const { r } of autres) if (libre - gardee > RIEN) prendreDe(r, libre - gardee, gardee / poidsDe(premier));
  }
  if (porte === avant && estVide(porte)) return null;
  const loin = (t: Stock): number => Math.hypot(t.x - s.x, t.y - s.y);
  if (gardee >= RAMASSAGE.arret) return { porte, suite: { de: proches.sort((x, y) => loin(x.t) - loin(y.t))[0]!.t.id, ressource: premier } };
  if (libre < RAMASSAGE.arret) return { porte };
  let mieux: { t: Stock; r: IdRessource; n: number } | null = null;
  for (const t of voisins) for (const [r, la] of entrees(t.contenu)) {
    if ((t.baluchon && tientDansLeSac(r)) || !peutPrendre(p, porte, r)) continue;
    const q = sansCouper(r, Math.min(partLibre(m, t, r, p.id), libre / poidsDe(r)));
    if (q * poidsDe(r) < RAMASSAGE.arret || Math.min(q, voulu(m, p, porte, r, t)) * poidsDe(r) < RAMASSAGE.arret) continue;
    const n = rangDe(m, t, r, la, p.id) - loin(t) / 1e3;
    if (!mieux || n > mieux.n) mieux = { t, r, n };
  }
  if (mieux) return { porte, suite: { de: mieux.t.id, ressource: mieux.r } };
  const passe = enChemin(m, p, porte, s, libre);
  return passe ? { porte, suite: { ...passe, arrets: (a.arrets ?? 0) + 1 } } : { porte };
}
/** Tout ce que cette tournée aurait à porter d'ici, en charges d'homme : faut-il une bête ? */
export function chargesDeTournee(m: Monde, p: Personne, s: Stock): number {
  const premier = principal(p);
  const ici = [s, ...autour(m, s)];
  let n = 0;
  const vus = new Set<IdRessource>();
  for (const x of ici) for (const [r] of entrees(x.contenu)) {
    if (vus.has(r) || (x.genre !== 'sol' && r !== premier)) continue;
    vus.add(r);
    const q = ici.reduce((k, y) => k + (y.genre === 'sol' || r === premier ? libreDans(m, y, r, p.id).q : 0), 0);
    n += Math.min(q, voulu(m, p, p.porte, r, s)) * poidsDe(r);
  }
  return n / CAPACITE_PORTAGE;
}
/** Vaut-il encore la peine d'aller à ce tas ou à cette réserve ? */
export const resteAPrendre = (m: Monde, p: Personne, s: Stock): boolean => {
  const r = p.activite.ressource!;
  return Math.min(libreDans(m, s, r, p.id).q, voulu(m, p, p.porte, r, s)) > RIEN;
};
/** Les bras pleins, où aller d'abord : l'entrepôt à qui il en manque, puis le plus proche. `garde` : ses vivres de route, qu'il ne pose pas. Null : nulle part. */
export function livraison(m: Monde, p: Personne, garde: (r: IdRessource, s: Stock | null) => boolean): { ressource: IdRessource; vers: string } | null {
  let mieux: { ressource: IdRessource; vers: string; n: number } | null = null;
  for (const [r, q] of entrees(p.porte)) {
    const manque = (porteLesDepots(p) ? null : transitEnPassant(m, r, p, p.statut === 'joueur')) ?? entrepotQuiManque(m, r, p, p.id);
    const s = manque ?? reservePour(m, r, q, p);
    if (garde(r, s) || !s) continue;
    const n = (manque ? 0 : 1e6) + Math.hypot(s.x - p.x, s.y - p.y);
    if (!mieux || n < mieux.n) mieux = { ressource: r, vers: s.id, n };
  }
  return mieux && { ressource: mieux.ressource, vers: mieux.vers };
}

// ───────────── En une phrase ─────────────

/** « du bois », « des fruits ». */
export const partitif = (r: IdRessource): string => { const a = AVEC_ARTICLE[r]; return a.startsWith('le ') ? `du ${a.slice(3)}` : a.startsWith('les ') ? `des ${a.slice(4)}` : `de ${a}`; };
