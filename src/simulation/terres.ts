import { RAISONS_TERRAIN, sousSolDessous } from '../modele/sous-sol-terrain';
import type { Alerte } from './alertes';
import type { EtatJeu, Masque } from '../jeu/contrat';
import { contoursMonde } from '../modele';
import { contientCase, memeLigne } from '../modele/masque';
import type { Vec } from '../rendu/contrat';
import { boite } from '../rendu/formes';
import { maisonsPrises } from './familles-union';
import type { GenreTravail, Personne, Stock, Terre } from './contrat';
import type { IdRessource } from '../donnees/ressources';
import { ID_JOUEUR } from './donnees/depart';
import { tenirLesPrises } from './louer-vendre';
import { type Monde, nouvelId } from './monde';
import { type ResultatTache, commander } from './taches';
import { dansLaZone } from './zone-peinte';
import { type Droits, type SorteZone, type Zone, droits, effacerZone, laisserLaMaison, peindreZone, zoneDe, zonesDeDepart } from './zones';
import type { CasePeinte } from './zone-peinte';

/**
 * À QUI SONT LES CHOSES, dans le vrai pays : les zones que le joueur peint (`zones.ts` dit les règles, ici on les garde et on les applique).
 * Dans l'état, une zone est une suite de rangées, comme une zone de travail ; ici on la relit en masque. Sans `simulation.terres`, rien ne
 * change : tout est à tous, comme avant.
 */

type Lu = { readonly carte?: EtatJeu['carte']; readonly simulation?: { readonly terres?: NonNullable<EtatJeu['simulation']>['terres'] } };
const lues = new WeakMap<readonly Terre[], Zone[]>();
const VIDE: readonly number[] = [];
function enMasque(t: Terre, l: number, h: number): Masque {
  const lignes: (readonly number[])[] = Array.from({ length: h }, () => VIDE);
  for (const [y, ...r] of t.cases) if (y! < h) lignes[y!] = r;
  return { largeur: l, hauteur: h, lignes };
}
const enCases = (m: Masque): Terre['cases'] => m.lignes.flatMap((l, y) => (l.length ? [[y, ...l]] : []));
function zonesDe(liste: readonly Terre[], possede: Masque): readonly Zone[] {
  let z = lues.get(liste);
  if (!z) lues.set(liste, (z = liste.map(({ cases: _c, ...t }, i) => ({ ...t, masque: enMasque(liste[i]!, possede.largeur, possede.hauteur) }))));
  return z;
}
const enTerres = (zones: readonly Zone[]): Terre[] => zones.map(({ masque, ...z }) => ({ ...z, cases: enCases(masque) }));
/** Les zones du pays ; null : on n'en a pas (partie d'avant, ou réglage éteint). */
export const lesZones = (etat: Lu): readonly Zone[] | null => (etat.simulation?.terres && etat.carte ? zonesDe(etat.simulation.terres.liste, etat.carte.possede) : null);
export const zonesDuMonde = (m: Pick<Monde, 'etat' | 'sim'>): readonly Zone[] | null => (m.sim.terres && m.etat.carte ? zonesDe(m.sim.terres.liste, m.etat.carte.possede) : null);
/** Garde ces zones dans le pays. */
export const ecrireZones = (m: Monde, zones: readonly Zone[]): void => void (m.sim.terres = { ...m.sim.terres!, liste: enTerres(zones) });

// ───────────── Qui a le droit ─────────────

/** Dehors, au-delà de son terrain, la terre n'est à personne : ce que le chasseur ou le mineur y laisse se rapporte comme avant. */
const chezLui = (m: Pick<Monde, 'etat'>, p: Vec): boolean => contientCase(m.etat.carte!.possede, Math.floor(p.x), Math.floor(p.y));
const TOUT: Droits = { servir: true, batir: true, entrer: true };
/** Le joueur, et les siens : sa famille a tout ce qu'il a. */
const estLui = (p: Pick<Personne, 'statut' | 'vie' | 'contrat'>): boolean => p.statut === 'joueur' || (p.statut === 'solde' && !p.contrat);
export function droitsDe(m: Pick<Monde, 'etat' | 'sim'>, p: Personne, ou: Vec): Droits {
  const zones = zonesDuMonde(m);
  return zones && (chezLui(m, ou) || zoneDe(zones, ou)) ? droits(zones, estLui(p) ? { genre: 'joueur' } : { genre: 'employe', id: p.id }, ou) : TOUT;
}
/** Par terre, le bois mort, le foin et les petites pierres sont à tout le monde, partout (décision du créateur). */
const PAR_TERRE: ReadonlySet<IdRessource> = new Set(['bois', 'pierre', 'paille', 'fourrage']);
export const estATous = (s: Pick<Stock, 'genre'>, r?: IdRessource): boolean => s.genre === 'sol' && r !== undefined && PAR_TERRE.has(r);
/** Peut-il se servir dans cette réserve, ou à cet atelier ? */
export const peutSeServir = (m: Pick<Monde, 'etat' | 'sim'>, p: Personne, s: Vec & { genre?: Stock['genre'] }, r?: IdRessource): boolean =>
  !m.sim.terres || (s.genre !== undefined && estATous({ genre: s.genre }, r)) || droitsDe(m, p, s).servir;
/** Ce qu'il prend autour de son ouvrage (le feu, le fumoir, deux bûches pour un outil) : là où il peut se servir, ou dans la zone où on lui a confié cet ouvrage. `p` absent : la question se pose pour tous. */
export const prendAutour = (m: Pick<Monde, 'etat' | 'sim'>, p: Personne | undefined, s: Stock, r: IdRessource | undefined, genre: GenreTravail): boolean =>
  !m.sim.terres || !p || p.statut === 'joueur' || peutSeServir(m, p, s, r) || p.consignes.some((c) => c.zone && c.travaux.includes(genre) && dansLaZone(c.zone, s));
/** Au joueur seul, ou à quelqu'un d'autre : ses employés ne s'y servent pas. Ce qu'on prend pour l'ouvrage de tous se prend d'abord ailleurs. */
export function estPrive(m: Pick<Monde, 'etat' | 'sim'>, s: Vec & { genre?: Stock['genre'] }, r?: IdRessource): boolean {
  const zones = zonesDuMonde(m);
  return !!zones && chezLui(m, s) && !(s.genre !== undefined && estATous({ genre: s.genre }, r)) && zoneDe(zones, s)?.sorte !== 'commune';
}
/** Terre d'une famille : plus rien n'y est au joueur. */
export const estPrise = (m: Pick<Monde, 'etat' | 'sim'>, s: Vec): boolean => { const zones = zonesDuMonde(m); return !!zones && zoneDe(zones, s)?.famille !== undefined; };

// ───────────── Le pays s'en charge ─────────────

/** RÉGLAGE. À l'ouverture de tout pays, neuf ou ancien. Tout le terrain est commun ; dans un pays neuf, la première maison en sortira et sera à lui. */
export const activerTerres = (etat0: EtatJeu): ResultatTache =>
  !etat0.carte || !etat0.simulation || etat0.simulation.terres ? { ok: true, etat: etat0 } : commander(etat0, (m) => {
    const neuf = m.sim.pas === 0 && !m.etat.maisons.length;
    m.sim.terres = { liste: enTerres(zonesDeDepart('terre-depart', m.etat.carte!.possede)), ...(!neuf && { maison: true as const }) };
  });
/** Les cases d'une maison, murs compris. */
function casesDe(m: Monde, maisonId: string): Masque {
  const h = m.etat.maisons.find((x) => x.id === maisonId)!;
  const { largeur, hauteur } = m.etat.carte!.possede;
  const lignes: number[][] = Array.from({ length: hauteur }, () => []);
  for (const c of contoursMonde(h)) {
    const b = boite(c);
    for (let y = Math.max(0, Math.floor(b.y0)); y < Math.min(hauteur, Math.ceil(b.y1)); y++) {
      const [a, z] = [Math.max(0, Math.floor(b.x0)), Math.min(largeur, Math.ceil(b.x1))];
      const l = lignes[y]!;
      if (a >= z) continue;
      // Deux pièces côte à côte se rejoignent.
      const plages = [...Array.from({ length: l.length / 2 }, (_, i) => [l[2 * i]!, l[2 * i + 1]!] as const), [a, z] as const].sort((p, q) => p[0] - q[0]);
      const r: number[] = [];
      for (const [p, q] of plages) if (r.length && p <= r[r.length - 1]!) r[r.length - 1] = Math.max(r[r.length - 1]!, q); else r.push(p, q);
      lignes[y] = r;
    }
  }
  return { largeur, hauteur, lignes };
}
/** Une fois par heure : la première maison du joueur devient à lui ; la zone de quelqu'un qui est parti s'en va avec lui. */
export function tenirTerres(m: Monde): void {
  if (!m.sim.terres || !m.etat.carte) return;
  tenirLesPrises(m);
  const { terres } = m.sim;
  if (terres.liste.some((t) => t.a !== undefined && t.a !== ID_JOUEUR && !m.sim.personnes.some((p) => p.id === t.a && p.statut !== 'libre'))) {
    m.sim.terres = { ...terres, liste: terres.liste.filter((t) => t.a === undefined || t.a === ID_JOUEUR || m.sim.personnes.some((p) => p.id === t.a && p.statut !== 'libre')) };
  }
  if (m.sim.terres!.maison) return;
  const h = m.etat.maisons.find((x) => !m.sim.chantiers.some((c) => c.id === x.id) && !maisonsPrises(m.etat).has(x.id));
  if (!h) return;
  ecrireZones(m, laisserLaMaison(zonesDuMonde(m)!, nouvelId(m, 'terre'), casesDe(m, h.id), ID_JOUEUR));
  m.sim.terres = { ...m.sim.terres!, maison: true };
}

/** Une réserve ou un atelier sur une terre dont on n'a rien dit : ses employés n'y touchent pas, et le joueur ne peut pas le deviner. */
export function alertesDesTerres(m: Monde): Alerte[] {
  const zones = zonesDuMonde(m);
  if (!zones || !m.sim.personnes.some((p) => p.contrat && p.statut === 'solde')) return [];
  const s = m.sim.stocks.find((x) => x.genre === 'reserve' && x.objetId !== undefined && contientCase(m.etat.carte!.possede, Math.floor(x.x), Math.floor(x.y)) && !zoneDe(zones, x));
  return s ? [{ id: 'terre_sans_zone', niveau: 'info', phrase: 'Une de tes réserves n’est dans aucune zone : tes employés n’y touchent pas. Pour la partager, peins-la en zone commune : Construire, Zones.', ou: { x: s.x, y: s.y } }] : [];
}

// ───────────── Peindre ─────────────

export interface DemandeDeTerre { id?: string; sorte: SorteZone; cases: readonly CasePeinte[]; /** À qui, pour une zone personnelle. */ a?: string; prix?: number }
/** Peint ou repeint une zone. Ce qui n'est pas à toi, ou qui est à une famille, ne se peint pas. */
export const peindreTerre = (etat: EtatJeu, d: DemandeDeTerre): ResultatTache =>
  commander(etat, (m) => {
    const zones = zonesDuMonde(m);
    if (!zones) return { raison: 'Les zones ne servent pas encore ici.' };
    const { possede } = m.etat.carte!;
    const dues = [...(m.sim.familles?.familles ?? []), ...(m.sim.familles?.laissees ?? [])].flatMap((f) => (f.terre?.parcelle ? [f.terre.parcelle] : []));
    // Une maison où vit une famille sans zone, d'avant les zones, ne se peint pas davantage.
    const prises = [...maisonsPrises(m.etat)].filter((id) => m.etat.maisons.some((h) => h.id === id)).map((id) => casesDe(m, id));
    const bonnes = d.cases.filter((c) => contientCase(possede, c.x, c.y) && !dues.some((q) => c.x >= q.x && c.x < q.x + q.l && c.y >= q.y && c.y < q.y + q.h) && !prises.some((q) => contientCase(q, c.x, c.y)));
    // Ni à louer, ni à vendre : on ne donne pas ce qui est au-dessus de son sous-sol.
    if (d.sorte === 'louer' || d.sorte === 'vendre') { const libres = bonnes.filter((c) => !sousSolDessous(m.etat, c.x, c.y)); if (bonnes.length && !libres.length) return { raison: RAISONS_TERRAIN.donner }; bonnes.splice(0, bonnes.length, ...libres); }
    if (!bonnes.length) return { raison: d.cases.length ? 'Cette terre n’est pas à toi.' : 'Peins au moins une case.' };
    if (d.a !== undefined && !m.sim.personnes.some((p) => p.id === d.a && p.statut !== 'libre')) return { raison: 'Cette personne ne travaille pas pour toi.' };
    const par = new Map<number, number[]>();
    for (const { x, y } of [...bonnes].sort((p, q) => p.y - q.y || p.x - q.x)) { const l = par.get(y) ?? []; if (l.length && l[l.length - 1]! >= x) l[l.length - 1] = Math.max(l[l.length - 1]!, x + 1); else l.push(x, x + 1); par.set(y, l); }
    const avant = zones.find((z) => z.id === d.id);
    const geste = enMasque({ id: '', sorte: d.sorte, cases: [...par].map(([y, l]) => [y, ...l]) }, possede.largeur, possede.hauteur);
    const a = d.sorte === 'personnelle' ? d.a ?? avant?.a : undefined;
    const prix = d.sorte === 'louer' || d.sorte === 'vendre' ? d.prix ?? avant?.prix : undefined;
    const r = peindreZone(zones, { id: avant?.id ?? nouvelId(m, 'terre'), sorte: d.sorte, ...(a !== undefined && { a }), ...(prix !== undefined && { prix: Math.max(0, Math.round(prix)) }) }, geste);
    if ('raison' in r) return r;
    ecrireZones(m, r.zones);
    return undefined;
  });
export const effacerTerre = (etat: EtatJeu, id: string): ResultatTache =>
  commander(etat, (m) => {
    const r = effacerZone(zonesDuMonde(m) ?? [], id);
    if ('raison' in r) return r;
    ecrireZones(m, r.zones);
    return { avis: 'Cette terre n’est plus qu’à toi.' };
  });
/** Relit une sauvegarde ; rien de lisible : absent, et `activerTerres` recommence. */
export function relireTerres(v: unknown, relireCases: (v: unknown) => { cases?: Terre['cases'] } | null): NonNullable<EtatJeu['simulation']>['terres'] {
  if (typeof v !== 'object' || v === null || !Array.isArray((v as { liste?: unknown }).liste)) return undefined;
  const { liste, maison } = v as { liste: unknown[]; maison?: unknown };
  const vus = new Set<string>();
  return {
    liste: liste.flatMap((b): Terre[] => {
      if (typeof b !== 'object' || b === null) return [];
      const { id, sorte, a, prix, famille, leurMaison, cases } = b as Record<string, unknown>;
      const c = relireCases(cases)?.cases;
      if (typeof id !== 'string' || !id || vus.has(id) || !c || !['commune', 'personnelle', 'louer', 'vendre'].includes(sorte as string)) return [];
      vus.add(id);
      return [{ id, sorte: sorte as SorteZone, cases: c, ...(typeof a === 'string' && { a }), ...(typeof prix === 'number' && prix >= 0 && { prix }), ...(typeof famille === 'string' && { famille }), ...(leurMaison === true && { leurMaison: true as const }) }];
    }),
    ...(maison === true && { maison: true as const }),
  };
}
export const memesCases = (a: Terre, b: Terre): boolean => a.cases.length === b.cases.length && a.cases.every((l, i) => memeLigne(l, b.cases[i]!));
