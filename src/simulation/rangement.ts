import { MEUBLES } from '../donnees/meubles';
import { MOBILIER } from '../donnees/mobilier';
import { RESSOURCES, type IdRessource } from '../donnees/ressources';
import { lieuSous, pieceSous } from '../modele';
import type { Vec } from '../rendu/contrat';
import { estCouverte } from './bati';
import { faisable } from './chantiers';
import type { IdCulture, Stock } from './contrat';
import { CARAVANE } from './donnees/caravane';
import { PLAT_SE_GARDE } from './donnees/cuisine';
import { TOUTES_CULTURES } from './donnees/cultures';
import { AU_FRAIS, type FicheRangement, GEL_GARDE, type LieuGarde, MIETTES, NOMS_LIEUX, PERTE_A_DIRE, PLAT_AU_GARDE_MANGER, RANGEMENT, SALE, TENUE } from './donnees/rangement';
import { AVEC_ARTICLE, RESERVES_ARTICLE } from './donnees/ressources';
import { type Commune, GRAINS, LEGUMES, communeDe, compterGarde, gardeDe, sortir } from './garde-manger';
import { type Monde, changer, entrees, estVide, noter, quantite, remplacer, retirer, total } from './monde';
import { capaciteDe, conteneursDe, placePour } from './stocks';

/**
 * Ranger, c'est garder. Rien n'oblige à le faire : le sac et la caravane du départ tiennent tout au sec, et un tas se mange d'abord. Mais par
 * terre, dehors, la pluie et les bêtes prennent leur part chaque jour ; sous un toit c'est mieux, dans le bon meuble bien mieux encore.
 */

const typeDe = (m: Pick<Monde, 'etat'>, s: Stock): string | undefined => conteneursDe(m.etat).get(s.id)?.type;
/** Sous le toit de quelqu'un ? */
function sousUnToit(m: Pick<Monde, 'etat'>, p: Vec): boolean {
  const h = m.etat.maisons.length && lieuSous(m.etat, p) === 'dedans' ? pieceSous(m.etat, p)?.maison : undefined;
  return !!h && estCouverte(m.etat, h);
}
export function lieuDuStock(m: Pick<Monde, 'etat'>, s: Stock): LieuGarde {
  if (s.genre === 'sol') return s.baluchon ? 'depart' : sousUnToit(m, s) ? 'abri' : 'dehors';
  const type = typeDe(m, s);
  return type === CARAVANE.id ? 'depart' : type && AU_FRAIS.includes(type) ? 'frais' : 'meuble';
}
/** Jours où cette denrée se garde là ; l'infini si rien ne s'y perd. Le frais, lui, se perd même dans le sac du départ. */
export function dureeDe(r: IdRessource, lieu: LieuGarde, type?: string): number {
  const f = RANGEMENT[r];
  if (!f) return Infinity;
  if (lieu === 'depart') return GEL_GARDE.quoi.includes(r) ? f.durees.abri : Infinity;
  return (type && SALE[type]?.[r]) || f.durees[lieu];
}
/** De quoi est faite cette réserve commune : pour chaque culture, sa part et sa tenue. */
function tenues(m: Monde, r: Commune): { culture: IdCulture; part: number; tenue: number }[] {
  const garde = gardeDe(m);
  const l = [r, ...(r === 'ble' ? GRAINS : LEGUMES)].flatMap((c) => (garde[c as IdCulture] ? [{ culture: c as IdCulture, q: garde[c as IdCulture]! }] : []));
  const somme = l.reduce((s, x) => s + x.q, 0) || 1;
  return l.map((x) => ({ culture: x.culture, part: x.q / somme, tenue: TENUE[x.culture] ?? 1 }));
}
/** Part perdue chaque jour. */
function perteDe(m: Monde, s: Stock, r: IdRessource): number {
  const j = dureeDe(r, lieuDuStock(m, s), typeDe(m, s));
  if (!Number.isFinite(j)) return 0;
  const force = m.climat.gel > GEL_GARDE.gel && GEL_GARDE.quoi.includes(r) ? GEL_GARDE.part : 1;
  const tenue = r === 'ble' || r === 'legumes' ? tenues(m, r).reduce((n, x) => n + x.part / x.tenue, 0) || 1 : 1;
  return Math.min(1, (force * tenue) / j);
}
/** Une fois par jour, à la place de `gater` : ce qui est mal rangé se perd plus vite. */
export function conserver(m: Monde): void {
  compterGarde(m);
  const communes: Record<Commune, number> = { ble: 0, legumes: 0 };
  // Les parts se lisent avant de rien ôter : l'ordre des tas ne change pas le résultat.
  const pertes = m.sim.stocks.filter((s) => s.genre !== 'foyer').map((s) => ({ id: s.id, l: entrees(s.contenu).flatMap(([r, q]) => ((p) => (p > 0 ? [[r, q < MIETTES ? q : q * p] as const] : []))(perteDe(m, s, r))) }));
  const parts = { ble: tenues(m, 'ble'), legumes: tenues(m, 'legumes') };
  for (const { id, l } of pertes) {
    if (!l.length) continue;
    const s = m.sim.stocks.find((x) => x.id === id)!;
    let { contenu } = s;
    for (const [r, q] of l) {
      contenu = changer(contenu, r, -q);
      noter(m, 'perdu', r, q);
      if (r === 'ble' || r === 'legumes') communes[r] += q;
    }
    if (s.genre === 'sol' && !s.baluchon && estVide(contenu)) retirer(m.sim.stocks, s.id);
    else remplacer(m.sim.stocks, { ...s, contenu });
  }
  for (const r of ['ble', 'legumes'] as const) {
    const somme = parts[r].reduce((n, x) => n + x.part / x.tenue, 0);
    for (const x of parts[r]) sortir(m, r, (communes[r] * x.part) / x.tenue / somme, x.culture === r ? 'autre' : x.culture);
  }
}
/** Où porter une denrée : la réserve la plus proche, mais on marche un peu plus pour un meuble où elle se garde mieux. Multiplie la distance. Réglage éteint : 1. */
export function attraitDuRangement(m: Pick<Monde, 'etat' | 'sim'>, s: Stock, r: IdRessource): number {
  const f = m.sim.cuisine && RANGEMENT[r];
  if (!f) return 1;
  const lieu = lieuDuStock(m, s);
  const j = lieu === 'depart' ? f.durees.abri : dureeDe(r, lieu, typeDe(m, s));
  return Math.max(0.4, Math.min(3, f.durees.meuble / j));
}
/** Heures où ce plat se garde : plus longtemps s'il y a un garde-manger à côté du feu. */
export const heuresDuPlat = (m: Monde, p: Vec): number =>
  m.sim.stocks.some((s) => s.genre === 'reserve' && PLAT_AU_GARDE_MANGER.types.includes(typeDe(m, s) ?? '') && Math.hypot(s.x - p.x, s.y - p.y) <= PLAT_AU_GARDE_MANGER.rayon) ? PLAT_AU_GARDE_MANGER.heures : PLAT_SE_GARDE;

// ───────────── Pour l'écran et le dessin ─────────────

/** « deux saisons », « 24 jours »… */
export function dureeEnClair(j: number): string {
  if (!Number.isFinite(j)) return 'autant qu’on veut';
  if (j >= 48) { const n = Math.round(j / 48); return n >= 8 ? 'des années' : `${n} an${n > 1 ? 's' : ''}`; }
  return `${Math.round(j)} jour${j >= 2 ? 's' : ''}`;
}
/** Par huitièmes, comme les dessins : vide seulement à 0, plein seulement à 1. */
const huitieme = (p: number): number => (p <= 0 ? 0 : p >= 1 ? 1 : Math.max(1, Math.min(7, Math.round(p * 8))) / 8);
const nomDe = (type: string | undefined): string => (type === CARAVANE.id ? 'Caravane' : type && Object.hasOwn(MEUBLES, type) ? MEUBLES[type]!.nom : (MOBILIER as Readonly<Record<string, { nom: string }>>)[type ?? '']?.nom ?? 'Tas');

export interface DenreeRangee {
  ressource: IdRessource;
  nom: string;
  quantite: number;
  /** Jours où elle se garde ici, et en clair (« 2 ans ») ; absent : elle ne se perd pas. */
  jours?: number;
  garde: string;
  /** Ce qui s'en perd chaque jour. */
  parJour: number;
}
export interface VueReserve {
  stockId: string;
  /** Meuble ou objet ; absent : un tas à terre. */
  objetId?: string;
  nom: string;
  lieu: LieuGarde;
  /** « par terre, dehors ». */
  ou: string;
  x: number;
  y: number;
  occupe: number;
  /** Absent pour un tas. */
  capacite?: number;
  /** 0..1 par huitièmes, à donner au dessin (`plein`). Un tas : 1. */
  plein: number;
  /** De la plus abondante à la plus rare. `principale` : celle que le dessin montre. */
  contenu: readonly DenreeRangee[];
  principale?: IdRessource;
}
function denree(m: Monde, s: Stock, r: IdRessource, q: number): DenreeRangee {
  const p = m.sim.cuisine ? perteDe(m, s, r) : 0;
  return { ressource: r, nom: RESSOURCES[r].nom, quantite: q, ...(p > 0 && { jours: 1 / p }), garde: dureeEnClair(p > 0 ? 1 / p : Infinity), parJour: q * p };
}
export function vueReserve(m: Monde, s: Stock): VueReserve {
  const type = typeDe(m, s);
  const lieu = lieuDuStock(m, s);
  const capacite = type ? capaciteDe(type)?.quantite : undefined;
  const occupe = total(s.contenu);
  const contenu = entrees(s.contenu).sort((a, b) => b[1] - a[1]).map(([r, q]) => denree(m, s, r, q));
  return {
    stockId: s.id, ...(s.objetId !== undefined && { objetId: s.objetId }), nom: s.baluchon ? 'Sac du départ' : nomDe(type), lieu, ou: NOMS_LIEUX[lieu], x: s.x, y: s.y, occupe, ...(capacite !== undefined && { capacite }),
    plein: capacite ? huitieme(occupe / capacite) : occupe > 0 ? 1 : 0, contenu, ...(contenu[0] && { principale: contenu[0].ressource }),
  };
}
export interface LieuReserves {
  /** Maison, ou `dehors`. */
  id: string;
  nom: string;
  reserves: readonly VueReserve[];
}
/** La page Réserves, lieu par lieu : chaque maison, puis dehors. Les feux n'y sont pas. */
export function reservesParLieu(m: Monde): LieuReserves[] {
  const maisonDe = (s: Stock): string => conteneursDe(m.etat).get(s.id)?.maisonId ?? (lieuSous(m.etat, s) === 'dedans' ? pieceSous(m.etat, s)?.maison.id : undefined) ?? 'dehors';
  const par = new Map<string, VueReserve[]>();
  for (const s of m.sim.stocks) if (s.genre !== 'foyer') par.set(maisonDe(s), [...(par.get(maisonDe(s)) ?? []), vueReserve(m, s)]);
  const rang = (id: string): number => { const i = m.etat.maisons.findIndex((h) => h.id === id); return id === 'dehors' ? 1e6 : i < 0 ? 1e5 : i; };
  return [...par].sort((a, b) => rang(a[0]) - rang(b[0])).map(([id, reserves]) => ({ id, nom: id === 'dehors' ? 'Dehors' : rang(id) === 1e5 ? 'Dans la montagne' : m.etat.maisons.length > 1 ? `Maison ${rang(id) + 1}` : 'Chez toi', reserves }));
}

export interface SePerd {
  ressource: IdRessource;
  nom: string;
  /** Ce qui est mal rangé, et ce qui s'en perd chaque jour. */
  quantite: number;
  parJour: number;
  ou: Vec;
  /** Meuble à fabriquer, s'il y en a un que l'on sache faire ; ou un meuble déjà posé qui a de la place. */
  conseil?: { type: string; nom: string; deja?: true };
  /** « Tes raves se perdent un peu, par terre : fabrique une caisse, elles s'y gardent 2 ans. » */
  phrase: string;
}
/** Le meuble à conseiller : que l'on sache faire, et assez grand pour la moitié de ce qui traîne ; sinon le plus grand qu'on sache faire. */
function meublePour(m: Monde, f: FicheRangement, q: number): string | undefined {
  const bons = f.meubles.filter((t) => faisable(m.etat, { genre: Object.hasOwn(MEUBLES, t) ? 'meuble' : 'exterieur', type: t }).possible);
  return bons.find((t) => capaciteDe(t)!.quantite >= q / 2) ?? bons.sort((a, b) => capaciteDe(b)!.quantite - capaciteDe(a)!.quantite)[0];
}
const PLURIELS: ReadonlySet<IdRessource> = new Set(['legumes', 'legumes_serre', 'fruits', 'graines_plants']);
/** Ce qui se perd en ce moment, le plus gros d'abord, et quoi faire. Vide quand le réglage est éteint. */
export function seGate(m: Monde): SePerd[] {
  if (!m.sim.cuisine) return [];
  const par = new Map<IdRessource, { q: number; p: number; ou: Vec; pire: number }>();
  for (const s of m.sim.stocks) {
    if (s.genre === 'foyer') continue;
    for (const [r, q] of entrees(s.contenu)) {
      const [f, lieu] = [RANGEMENT[r], lieuDuStock(m, s)];
      const frais = GEL_GARDE.quoi.includes(r);
      if (!f || (lieu !== 'dehors' && lieu !== 'abri' && !(frais && lieu === 'depart'))) continue;
      const p = q * perteDe(m, s, r);
      const x = par.get(r) ?? { q: 0, p: 0, ou: s, pire: 0 };
      par.set(r, { q: x.q + q, p: x.p + p, ou: p > x.pire ? { x: s.x, y: s.y } : x.ou, pire: Math.max(p, x.pire) });
    }
  }
  return [...par].sort((a, b) => b[1].p - a[1].p).map(([ressource, { q, p, ou }]) => {
    const f = RANGEMENT[ressource]!;
    const pose = m.sim.stocks.find((s) => s.genre === 'reserve' && lieuDuStock(m, s) !== 'depart' && placePour(m.etat, s, ressource) >= 1);
    const type = pose ? typeDe(m, pose) : meublePour(m, f, q);
    const pluriel = PLURIELS.has(ressource);
    const nom = AVEC_ARTICLE[ressource];
    const sujet = `${nom.charAt(0).toUpperCase()}${nom.slice(1)}`;
    const j = type ? dureeDe(ressource, AU_FRAIS.includes(type) ? 'frais' : 'meuble', type) : 0;
    const meuble = type ? (RESERVES_ARTICLE[type] ?? nomDe(type).toLowerCase()) : '';
    const phrase = GEL_GARDE.quoi.includes(ressource) && !type ? `${sujet} ne se garde pas : mange-${'viande' === ressource ? 'la' : 'le'} d’abord.`
      : pose ? `${sujet} ${pluriel ? 'attendent' : 'attend'} par terre : on va ${pluriel ? 'les' : 'l’'}${pluriel ? ' ' : ''}apporter dans ${meuble}.`
      : type ? `${sujet} ${pluriel ? 'se perdent' : 'se perd'} un peu, par terre : fabrique ${meuble}, pour garder cela ${dureeEnClair(j)}.`
      : `${sujet} ${pluriel ? 'se perdent' : 'se perd'} un peu, par terre : rien ne presse, sers-t’en d’abord.`;
    return { ressource, nom: RESSOURCES[ressource].nom, quantite: q, parJour: p, ou, ...(type && { conseil: { type, nom: nomDe(type), ...(pose && { deja: true as const }) } }), phrase };
  });
}
/** L'alerte douce : une seule, et seulement quand quelque chose se perd pour de bon sans que personne n'y puisse rien. */
export const alerteRangement = (m: Monde): SePerd | null => seGate(m).find((x) => x.parJour >= PERTE_A_DIRE && !x.conseil?.deja && x.ressource !== 'paille') ?? null;
/** Une denrée dont on s'occupe ici : les autres alertes n'en parlent pas. */
export const estGardee = (r: IdRessource | undefined): boolean => r !== undefined && RANGEMENT[r] !== undefined;

export interface LigneRangement {
  /** Ressource, ou culture qui se range avec elle. */
  id: IdRessource | IdCulture;
  nom: string;
  ressource: IdRessource;
  meubles: readonly { type: string; nom: string; niveau: number; place: number; jours: number; garde: string }[];
  /** Jours par lieu, et en clair. */
  durees: Readonly<Record<Exclude<LieuGarde, 'depart'>, { jours: number; garde: string }>>;
}
/** Quoi se range où, et pour combien de temps : la table entière, cultures comprises. */
export function tableRangement(): LigneRangement[] {
  const ligne = (id: IdRessource | IdCulture, ressource: IdRessource, nom: string, k: number): LigneRangement => {
    const f = RANGEMENT[ressource]!;
    const d = (j: number): { jours: number; garde: string } => ({ jours: j * k, garde: dureeEnClair(j * k) });
    const fiche = (t: string): { niveau: number } => MEUBLES[t] ?? (MOBILIER as Readonly<Record<string, { niveau: number }>>)[t]!;
    return {
      id, nom, ressource, durees: { dehors: d(f.durees.dehors), abri: d(f.durees.abri), meuble: d(f.durees.meuble), frais: d(f.durees.frais) },
      meubles: f.meubles.map((type) => ({ type, nom: nomDe(type), niveau: fiche(type).niveau, place: capaciteDe(type)!.quantite, ...d(dureeDe(ressource, AU_FRAIS.includes(type) ? 'frais' : 'meuble', type)) })),
    };
  };
  return (Object.keys(RANGEMENT) as IdRessource[]).flatMap((r) => [
    ligne(r, r, RESSOURCES[r].nom, 1),
    ...(r === 'ble' || r === 'legumes' ? [...LEGUMES, ...GRAINS].filter((c) => communeDe(c) === r).map((c) => ligne(c, r, TOUTES_CULTURES[c].nom, TENUE[c] ?? 1)) : []),
  ]);
}
/** Où est rangée une denrée : la plus grosse quantité d'abord. */
export const ouEstRangee = (m: Monde, r: IdRessource): VueReserve[] => m.sim.stocks.filter((s) => s.genre !== 'foyer' && quantite(s.contenu, r) > 0).sort((a, b) => quantite(b.contenu, r) - quantite(a.contenu, r)).map((s) => vueReserve(m, s));
