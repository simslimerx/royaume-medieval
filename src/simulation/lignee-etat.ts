import { type IdMetier, METIERS } from '../donnees/metiers';
import { type IdBijou, estBijou } from '../donnees/recettes';
import type { Vec } from '../rendu/contrat';
import { GOUTS, type Gout } from './donnees/familles';
import { type IdPorte, IDS_PORTABLES } from './donnees/habits';
import { DESSINS_FANION, type DessinFanion, TEINTES, type Teinte } from './donnees/lignee';
import type { Membre, Sexe, TrajetFamille } from './familles-etat';

/**
 * Ce que l'état retient de la famille du joueur, et sa relecture (chapitre 5, partie B). `simulation.lignee` n'existe qu'après un premier geste du joueur
 * (se promener, offrir, inviter, nommer sa maison) : sans lui, rien n'est écrit et rien ne tourne. Un pays où l'on reste seul se joue donc exactement
 * comme avant. L'âge de chacun se LIT alors par une formule (`ages.ts`) ; il ne s'écrit que le jour où une famille se fonde.
 */

/** Ce que l'on sait de la vie d'une personne (`Personne.vie`). */
/** Un rhume, une petite fièvre : `reste`, en jours, sans aucun soin. */
export interface Mal { readonly sorte: 'rhume' | 'fievre'; readonly depuis: number; readonly reste: number }
export interface Vie {
  readonly mal?: Mal;
  /** Heures passées à geler cet hiver ; le dernier hiver où l'on fut malade. */
  readonly gele?: number;
  readonly hiver?: number;
  /** Pas de sa naissance, souvent négatif. Absent : son âge est une formule et ne pèse sur rien. */
  readonly ne?: number;
  /** Absent : d'après son prénom. */
  readonly sexe?: Sexe;
  /** La graine de son visage. Absent : d'après son identifiant, comme toujours. */
  readonly visage?: number;
  /** Son ouvrage et sa marche, en parts, et son appétit, d'après son âge. Absent : 1. Tenus chaque nuit. */
  readonly ouvrage?: number;
  readonly marche?: number;
  readonly faim?: number;
  /** Doué pour ce métier. */
  readonly doue?: IdMetier;
  /** Le métier qu'il apprend, de douze à dix-huit ans. */
  readonly apprend?: IdMetier;
  readonly adopte?: true;
  /** Elle attend un enfant, ou vient d'en avoir un : rien que des travaux doux jusqu'à ce pas. */
  readonly repos?: number;
  /** Il ou elle aime. */
  readonly aime?: Gout;
  /** Il se repose, nourri et logé : rien que des travaux doux. */
  readonly retraite?: true;
  /** Pas de la fin de sa vie, fixé un an d'avance. */
  readonly fin?: number;
}
/** Quelqu'un de ta famille qui n'est plus dans la maison : éteint, parti se marier, ou établi sur sa terre. Sa page reste. */
export interface Ancien {
  readonly id: string;
  readonly nom: string;
  readonly sexe: Sexe;
  readonly ne: number;
  readonly fin: number;
  readonly sort: 'mort' | 'parti' | 'etabli';
  readonly metier: IdMetier;
  readonly visage: number;
  readonly parents?: readonly string[];
  readonly conjoint?: string;
  readonly enfants?: readonly string[];
  /** Maisons debout le jour où il s'en est allé, s'il a mené la maison. */
  readonly maisons?: number;
}
/** Un enfant de moins de huit ans. Ensuite, il entre dans `personnes` sous le même identifiant. */
export interface Enfant extends Membre {
  readonly visage: number;
  readonly doue?: IdMetier;
  readonly adopte?: true;
  /** On a demandé son prénom au joueur, et il n'a pas encore répondu. */
  readonly aNommer?: true;
}
/** Une cour : la barre, de 0 à 100, telle qu'elle était au pas `maj`. */
export interface Cour { readonly barre: number; readonly maj: number; readonly promene?: number; readonly offert?: number; readonly refus?: number }
/** Une promenade : l'autre attend jusqu'à `rejoint`, puis marche le long de `points` ; tout finit au pas `fin`. */
export interface Promenade { readonly avec: string; readonly depuis: number; readonly rejoint: number; readonly fin: number; readonly points: readonly Vec[] }
/** Quelqu'un venu par lettre. `vient`, `la`, `repart`. */
export interface Invite { readonly membre: Membre; readonly aime: Gout; readonly dot: number; readonly etape: 'vient' | 'la' | 'repart'; readonly depuis: number; readonly trajet: TrajetFamille; /** De la cour, où il se tient le jour, à la pièce où il dort. */ readonly coin: readonly Vec[] }
export type Moment = 'mariage' | 'naissance' | 'adoption' | 'aide' | 'apprend' | 'metier' | 'niveau' | 'maison' | 'puits' | 'mine' | 'four' | 'nom' | 'fete' | 'passage' | 'fin' | 'dot' | 'terre' | 'couleurs' | 'parure';
/** Un grand moment. `qui` : identifiants ; `nom`, `mot`, `n` : ce qu'il faut pour l'écrire, tel que c'était ce jour-là. */
export interface Ligne { readonly pas: number; readonly quoi: Moment; readonly qui?: readonly string[]; readonly nom?: string; readonly mot?: string; readonly n?: number; /** Donné en dot. */ readonly bijou?: IdBijou; /** Ce qu'il portait, parti avec lui. */ readonly emporte?: readonly IdPorte[] }
/** Deux teintes et un dessin. */
export interface Couleurs { readonly a: Teinte; readonly b: Teinte; readonly dessin: DessinFanion }
export interface LigneVillage { readonly pas: number; readonly quoi: 'naissance' | 'mariage' | 'fin' | 'part' | 'reprise'; readonly nom: string; readonly famille: string }
export interface EtatLignee {
  /** « Brive » : ta maison s'appelle « Maison de Brive ». */
  readonly nom?: string;
  readonly cours?: Readonly<Record<string, Cour>>;
  readonly promenade?: Promenade;
  /** Au bout de la promenade, il ou elle rentre à pied, d'ici, reprendre sa journée. */
  readonly rentre?: { readonly avec: string; readonly pas: number; readonly de: Vec };
  readonly noces?: { readonly avec: string; readonly pas: number; /** Reculées faute de vivres. */ readonly reculees?: true; /** Le vin que le joueur veut y servir. Absent : aucun. */ readonly vin?: 'ordinaire' | 'meilleur' };
  /** Le jour des noces, passé : on danse encore ce soir-là. */
  readonly fete?: { readonly avec: string; readonly pas: number };
  readonly conjoint?: string;
  readonly mariage?: number;
  readonly invite?: Invite;
  /** Années où l'on a répondu à la lettre d'un parti. */
  readonly partis?: Readonly<Record<string, 'invite' | 'refuse'>>;
  /** Un enfant est souhaité, et naîtra à ce pas. */
  readonly naissance?: { readonly pas: number; readonly depuis: number };
  /** Un enfant adopté est en route, et arrive à ce pas. */
  readonly adoption?: number;
  readonly enfants: readonly Enfant[];
  /** Combien sont déjà nés ou venus : leur identifiant. */
  readonly nes: number;
  /** Leurs chemins de tous les jours, comme ceux d'une famille ; et la maison d'où ils partent. */
  readonly chemins?: Readonly<Record<string, readonly Vec[]>>;
  readonly maisonId?: string;
  /** Jours de suite où les petits ont manqué. */
  readonly faim?: number;
  readonly livre: readonly Ligne[];
  /** Les couleurs de ta maison. */
  readonly couleurs?: Couleurs;
  /** Ce qui arrive dans les autres foyers. */
  readonly village?: readonly LigneVillage[];
  /** Celui que tu as choisi pour prendre ta suite, ou « neveu ». */
  readonly heritier?: string;
  /** Ceux qui ont mené la maison avant toi, du premier au dernier. */
  readonly generations?: readonly string[];
  readonly anciens?: readonly Ancien[];
  /** Ce que tes aïeux savaient en maîtres : tu l'apprends deux fois plus vite. */
  readonly savoir?: readonly IdMetier[];
  /** Pas depuis lequel tu es veuf ou veuve. */
  readonly veuf?: number;
  /** La dernière fois que la main est passée ; `deces` : dans la nuit, et non par ton choix. */
  readonly passage?: { readonly pas: number; readonly de: string; readonly nom: string; readonly vers: string; readonly deces?: true };
  readonly adieu?: { readonly pas: number; readonly id: string };
  readonly deuil?: number;
  /** Pierres du souvenir, par objet posé : de qui elles parlent. */
  readonly pierres?: Readonly<Record<string, string>>;
  readonly pierreVoulue?: string;
  /** Ce que la chronique a déjà vu bâti. */
  readonly vu?: { readonly niveau: number; readonly maisons: readonly string[]; readonly puits: number; readonly mine: boolean; readonly fours: number };
}
export const SANS_LIGNEE: EtatLignee = { enfants: [], nes: 0, livre: [] };
/** Un conjoint ou un enfant : les âges comptent, et les règles qui en dépendent tournent. */
export const familleFondee = (l: EtatLignee | undefined): l is EtatLignee => !!l && (l.conjoint !== undefined || l.nes > 0);

type Brut = Readonly<Record<string, unknown>>;
const estObjet = (v: unknown): v is Brut => typeof v === 'object' && v !== null && !Array.isArray(v);
const fini = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const texte = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const liste = (v: unknown): Brut[] => (Array.isArray(v) ? v.filter(estObjet) : []);
const point = (v: unknown): v is Vec => estObjet(v) && fini(v['x']) && fini(v['y']);
const points = (v: unknown): Vec[] => (Array.isArray(v) ? v.filter(point).map((p) => ({ x: p.x, y: p.y })) : []);
const metier = (v: unknown): IdMetier | null => (typeof v === 'string' && Object.hasOwn(METIERS, v) ? (v as IdMetier) : null);
const gout = (v: unknown): Gout | null => (typeof v === 'string' && Object.hasOwn(GOUTS, v) ? (v as Gout) : null);
const sexe = (v: unknown): Sexe | null => (v === 'homme' || v === 'femme' ? v : null);
const part = (v: unknown): v is number => fini(v) && v > 0 && v <= 1;

export function relireVie(v: unknown): Vie | undefined {
  if (!estObjet(v)) return undefined;
  const [s, d, a, g] = [sexe(v['sexe']), metier(v['doue']), metier(v['apprend']), gout(v['aime'])];
  const r: Vie = {
    ...(fini(v['ne']) && { ne: v['ne'] }), ...(s && { sexe: s }), ...(fini(v['visage']) && { visage: v['visage'] }), ...(part(v['ouvrage']) && { ouvrage: v['ouvrage'] }), ...(part(v['marche']) && { marche: v['marche'] }), ...(part(v['faim']) && { faim: v['faim'] }),
    ...(d && { doue: d }), ...(a && { apprend: a }), ...(v['adopte'] === true && { adopte: true as const }), ...(fini(v['repos']) && { repos: v['repos'] }), ...(g && { aime: g }), ...(v['retraite'] === true && { retraite: true as const }), ...(fini(v['gele']) && { gele: v['gele'] }), ...(fini(v['hiver']) && { hiver: v['hiver'] }), ...((x) => (estObjet(x) && fini(x['reste']) && fini(x['depuis']) ? { mal: { sorte: x['sorte'] === 'fievre' ? ('fievre' as const) : ('rhume' as const), depuis: x['depuis'], reste: Math.min(5, x['reste']) } } : {}))(v['mal']), ...(fini(v['fin']) && { fin: v['fin'] }),
  };
  return Object.keys(r).length ? r : undefined;
}
function membre(b: unknown): Membre | null {
  if (!estObjet(b)) return null;
  const [id, nom, m] = [texte(b['id']), texte(b['nom']), metier(b['metier'])];
  if (!id || !nom || !fini(b['ne'])) return null;
  const parents = Array.isArray(b['parents']) ? b['parents'].filter((x): x is string => typeof x === 'string') : [];
  return { id, nom, sexe: sexe(b['sexe']) ?? 'homme', ne: b['ne'], ...(parents.length && { parents }), ...(m && { metier: m }) };
}
const MOMENTS: readonly unknown[] = ['mariage', 'naissance', 'adoption', 'aide', 'apprend', 'metier', 'niveau', 'maison', 'puits', 'mine', 'four', 'nom', 'fete', 'passage', 'fin', 'dot', 'terre', 'couleurs', 'parure'] satisfies Moment[];
/** Relit une sauvegarde. Ce qui est illisible est laissé, jamais d'erreur. */
export function relireLignee(v: unknown): EtatLignee | undefined {
  if (!estObjet(v)) return undefined;
  const enfants = liste(v['enfants']).flatMap((b): Enfant[] => {
    const m = membre(b);
    const d = metier(b['doue']);
    return m ? [{ ...m, visage: fini(b['visage']) ? b['visage'] : 1, ...(d && { doue: d }), ...(b['adopte'] === true && { adopte: true as const }), ...(b['aNommer'] === true && { aNommer: true as const }) }] : [];
  });
  const cours = estObjet(v['cours']) ? Object.fromEntries(Object.entries(v['cours']).flatMap(([k, c]): [string, Cour][] => (estObjet(c) && fini(c['barre']) && fini(c['maj']) ? [[k, { barre: Math.max(0, Math.min(100, c['barre'])), maj: c['maj'], ...(fini(c['promene']) && { promene: c['promene'] }), ...(fini(c['offert']) && { offert: c['offert'] }), ...(fini(c['refus']) && { refus: c['refus'] }) }]] : []))) : null;
  const [p, n, f, i, na, ch, vu] = [v['promenade'], v['noces'], v['fete'], v['invite'], v['naissance'], v['chemins'], v['vu']];
  const im = estObjet(i) ? membre(i['membre']) : null;
  const it = estObjet(i) && estObjet(i['trajet']) ? i['trajet'] : null;
  const textes = (x: unknown): string[] => (Array.isArray(x) ? x.filter((y): y is string => typeof y === 'string') : []);
  const anciens = liste(v['anciens']).flatMap((b): Ancien[] => {
    const a = membre(b);
    return a && fini(b['fin']) ? [{ id: a.id, nom: a.nom, sexe: a.sexe, ne: a.ne, fin: b['fin'], sort: b['sort'] === 'parti' || b['sort'] === 'etabli' ? b['sort'] : 'mort', metier: a.metier ?? 'paysan', visage: fini(b['visage']) ? b['visage'] : 1, ...(a.parents && { parents: a.parents }), ...(texte(b['conjoint']) && { conjoint: texte(b['conjoint'])! }), ...(textes(b['enfants']).length && { enfants: textes(b['enfants']) }), ...(fini(b['maisons']) && { maisons: b['maisons'] }) }] : [];
  });
  const [pa, ad, pi] = [v['passage'], v['adieu'], v['pierres']];
  const savoir = textes(v['savoir']).flatMap((x) => metier(x) ?? []);
  const etapes = ['vient', 'la', 'repart'] as const;
  const partis = estObjet(v['partis']) ? Object.fromEntries(Object.entries(v['partis']).filter((x): x is [string, 'invite' | 'refuse'] => x[1] === 'invite' || x[1] === 'refuse')) : null;
  return {
    ...(texte(v['nom']) && { nom: texte(v['nom'])! }), ...(cours && { cours }),
    ...(estObjet(p) && texte(p['avec']) && fini(p['depuis']) && fini(p['rejoint']) && fini(p['fin']) && points(p['points']).length > 0 && { promenade: { avec: texte(p['avec'])!, depuis: p['depuis'], rejoint: p['rejoint'], fin: p['fin'], points: points(p['points']) } }),
    ...((r) => (estObjet(r) && texte(r['avec']) && fini(r['pas']) && point(r['de']) ? { rentre: { avec: texte(r['avec'])!, pas: r['pas'], de: { x: r['de'].x, y: r['de'].y } } } : {}))(v['rentre']),
    ...(estObjet(n) && texte(n['avec']) && fini(n['pas']) && { noces: { avec: texte(n['avec'])!, pas: n['pas'], ...(n['reculees'] === true && { reculees: true as const }), ...((n['vin'] === 'ordinaire' || n['vin'] === 'meilleur') && { vin: n['vin'] as 'ordinaire' | 'meilleur' }) } }),
    ...(estObjet(f) && texte(f['avec']) && fini(f['pas']) && { fete: { avec: texte(f['avec'])!, pas: f['pas'] } }),
    ...(texte(v['conjoint']) && { conjoint: texte(v['conjoint'])! }), ...(fini(v['mariage']) && { mariage: v['mariage'] }),
    ...(estObjet(i) && im && it && points(it['points']).length > 1 && fini(it['depuis']) && fini(it['fin']) && { invite: { membre: im, aime: gout(i['aime']) ?? 'fleurs', dot: fini(i['dot']) ? Math.max(0, i['dot']) : 0, etape: etapes.find((x) => x === i['etape']) ?? 'repart', depuis: fini(i['depuis']) ? i['depuis'] : it['fin'], trajet: { points: points(it['points']), depuis: it['depuis'], fin: it['fin'] }, coin: points(i['coin']).length ? points(i['coin']) : points(it['points']).slice(-1) } }),
    ...(partis && { partis }), ...(estObjet(na) && fini(na['pas']) && fini(na['depuis']) && { naissance: { pas: na['pas'], depuis: na['depuis'] } }), ...(fini(v['adoption']) && { adoption: v['adoption'] }),
    enfants, nes: Math.max(enfants.length, Number.isSafeInteger(v['nes']) ? (v['nes'] as number) : 0),
    ...(estObjet(ch) && { chemins: Object.fromEntries(Object.entries(ch).map(([k, x]) => [k, points(x)] as const).filter(([, x]) => x.length)) }), ...(texte(v['maisonId']) && { maisonId: texte(v['maisonId'])! }), ...(fini(v['faim']) && { faim: Math.max(0, v['faim']) }),
    livre: liste(v['livre']).flatMap((x): Ligne[] => (fini(x['pas']) && MOMENTS.includes(x['quoi']) ? [{ pas: x['pas'], quoi: x['quoi'] as Moment, ...(Array.isArray(x['qui']) && { qui: x['qui'].filter((q): q is string => typeof q === 'string') }), ...(texte(x['nom']) && { nom: texte(x['nom'])! }), ...(texte(x['mot']) && { mot: texte(x['mot'])! }), ...(fini(x['n']) && { n: x['n'] }), ...(estBijou(x['bijou']) && { bijou: x['bijou'] }), ...((l) => (l.length ? { emporte: l } : {}))(IDS_PORTABLES.filter((o) => Array.isArray(x['emporte']) && x['emporte'].includes(o))) }] : [])),
    ...(texte(v['heritier']) && { heritier: texte(v['heritier'])! }), ...(textes(v['generations']).length && { generations: textes(v['generations']) }), ...(anciens.length && { anciens }), ...(savoir.length && { savoir }), ...(fini(v['veuf']) && { veuf: v['veuf'] }), ...(fini(v['deuil']) && { deuil: v['deuil'] }),
    ...(estObjet(pa) && fini(pa['pas']) && texte(pa['de']) && { passage: { pas: pa['pas'], de: texte(pa['de'])!, nom: texte(pa['nom']) ?? 'L’ancien', vers: texte(pa['vers']) ?? '', ...(pa['deces'] === true && { deces: true as const }) } }), ...(estObjet(ad) && fini(ad['pas']) && texte(ad['id']) && { adieu: { pas: ad['pas'], id: texte(ad['id'])! } }),
    ...(estObjet(pi) && { pierres: Object.fromEntries(Object.entries(pi).filter((x): x is [string, string] => typeof x[1] === 'string')) }), ...(texte(v['pierreVoulue']) && { pierreVoulue: texte(v['pierreVoulue'])! }),
    ...((c) => (estObjet(c) && Object.hasOwn(TEINTES, String(c['a'])) && Object.hasOwn(TEINTES, String(c['b'])) ? { couleurs: { a: c['a'] as Teinte, b: c['b'] as Teinte, dessin: Object.hasOwn(DESSINS_FANION, String(c['dessin'])) ? (c['dessin'] as DessinFanion) : 'moities' } } : {}))(v['couleurs']),
    ...(Array.isArray(v['village']) && { village: liste(v['village']).flatMap((x): LigneVillage[] => (fini(x['pas']) && texte(x['nom']) && texte(x['famille']) && ['naissance', 'mariage', 'fin', 'part', 'reprise'].includes(x['quoi'] as string) ? [{ pas: x['pas'], quoi: x['quoi'] as LigneVillage['quoi'], nom: texte(x['nom'])!, famille: texte(x['famille'])! }] : [])) }),
    ...(estObjet(vu) && { vu: { niveau: fini(vu['niveau']) ? vu['niveau'] : 0, maisons: Array.isArray(vu['maisons']) ? vu['maisons'].filter((x): x is string => typeof x === 'string') : [], puits: fini(vu['puits']) ? vu['puits'] : 0, mine: vu['mine'] === true, fours: fini(vu['fours']) ? vu['fours'] : 0 } }),
  };
}
