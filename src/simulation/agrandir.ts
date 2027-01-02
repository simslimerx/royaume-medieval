import { avecNiveaux } from './etages-maisons';
import type { EtatJeu } from '../jeu/contrat';
import { type PlanMaison, type PlanMurs, estEnMurs } from '../modele/plan';
import { boiteMaison } from '../modele/etat';
import { sansHauts } from '../modele/etages-maison';
import { fondre } from '../modele/murs';
import { accorder } from '../modele/pont';
import { suivreMurs } from '../modele/raccrocher';
import { batiMaisonDe } from './bati';
import { planDe } from './chantiers';
import type { BatiMaison } from './contrat';
import { venantDe } from './monde';

/**
 * Une maison que l'on agrandit ou que l'on change. Le plan du joueur dit ce qu'il veut, `BatiMaison.debout` ce qui tient encore debout : la
 * maison telle qu'elle était finie pour la dernière fois. Tant que les travaux durent, on habite, on dessine et l'on contourne celle-là ; la
 * rallonge n'est qu'un chantier à ciel ouvert.
 */

const reste = (h: PlanMaison, b: BatiMaison, etape?: (e: string) => boolean): boolean => [...planDe(h).values()].some((p) => (!etape || etape(p.etape)) && p.quantite - (b.postes[p.cle] ?? 0) > 0.01);
const MURS: ReadonlySet<string> = new Set(['piquets', 'fondations', 'murs_bas', 'murs']);
const duMur = (e: string): boolean => MURS.has(e);

const perce = (h: PlanMaison): boolean => h.ouvertures.some((o) => o.type === 'porte');
const jamais = (): never => { throw new Error('Un plan déjà fini ne demande aucun identifiant neuf.'); };
const reunis = (l: readonly PlanMurs[]): PlanMaison => accorder(fondre(l), jamais);
/** Ce plan, dans le repère de `h` : ses meubles y sont comptés. Il garde de `h` son nom et ses habitudes. */
function dansSonRepere(debout: PlanMaison, h: PlanMaison): PlanMaison {
  const { habitude: _a, habitudeVolets: _b, proprietaire: _c, ...nu } = debout;
  const commun = { id: h.id, x: h.x, y: h.y, angle: h.angle, ...(h.habitude && { habitude: h.habitude }), ...(h.habitudeVolets && { habitudeVolets: h.habitudeVolets }), ...(h.proprietaire !== undefined && { proprietaire: h.proprietaire }) };
  if (debout.x === h.x && debout.y === h.y && debout.angle === h.angle) return { ...nu, ...commun };
  if (!estEnMurs(debout) || !estEnMurs(h)) return h;
  const { dalles: _d, souvenirs: _s, ...cadre } = sansHauts(h);
  return reunis([{ ...cadre, toit: debout.toit, graine: debout.graine, coins: [], murs: [], salles: [], ouvertures: [], pieces: [] }, debout]);
}
/** Des maisons finies que l'on réunit par des travaux : elles tiennent toutes debout. */
export function deboutEnsemble(l: readonly (PlanMaison | undefined)[]): PlanMaison | undefined {
  const [un, ...autres] = l.filter((p) => p !== undefined);
  if (!un) return undefined;
  const la = new Set(un.pieces.map((p) => p.id));
  const neuves = autres.filter((p) => !p.pieces.some((q) => la.has(q.id)));
  if (!neuves.length) return un;
  try {
    return [un, ...neuves].every(estEnMurs) ? reunis([un, ...neuves] as PlanMurs[]) : un;
  } catch {
    return un;
  }
}

interface Travaux { h: PlanMaison; debout: PlanMaison; /** Les nouveaux murs sont levés : ils arrêtent. Ou l'ancienne maison n'avait pas de porte : on passe par la première dès qu'elle est tracée, car qui y est enfermé ne pourrait pas la bâtir. */ leves: boolean }
const vus = new WeakMap<BatiMaison, { h: PlanMaison; r: Travaux | null }>();
/** Les travaux d'une maison déjà finie une fois ; null s'il n'y en a pas (finie, première construction, ou agrandie avant que l'on ne retienne ce plan). */
export function travauxDe(h: PlanMaison, b: BatiMaison | undefined): Travaux | null {
  if (!b?.debout || b.debout === h) return null;
  const vu = vus.get(b);
  if (vu?.h === h) return vu.r;
  let r: Travaux | null = null;
  if (reste(h, b)) {
    try {
      const avant = planDe(b.debout);
      const nouveaux = [...planDe(h).values()].some((p) => p.etape === 'murs' && p.quantite - (avant.get(p.cle)?.quantite ?? 0) > 0.01);
      r = { h, debout: dansSonRepere(b.debout, h), leves: (nouveaux && !reste(h, b, duMur)) || (!perce(b.debout) && perce(h)) };
    } catch {
      r = null; // un plan que l'on ne sait plus lire : la maison se montre entière
    }
  }
  vus.set(b, { h, r });
  return r;
}
/** Quand tout est bâti, la maison debout est celle du plan : rien à retenir de plus dans une sauvegarde. */
export const estAchevee = (h: PlanMaison, b: BatiMaison): boolean => !reste(h, b);

type Vues = { [K in 'habiter' | 'marcher']: readonly PlanMaison[] };
const listes = new WeakMap<readonly PlanMaison[], WeakMap<object, Vues>>();
function vuesDe(etat: EtatJeu): Vues | null {
  const { maisons, simulation } = etat;
  const batis = simulation?.batis;
  if (!batis || !maisons.length) return null;
  let par = listes.get(maisons);
  if (!par) listes.set(maisons, (par = new WeakMap()));
  let r = par.get(batis);
  if (!r) {
    const t = maisons.map((h) => travauxDe(h, batiMaisonDe(etat, h.id)));
    r = {
      habiter: t.some((x) => x) ? maisons.map((h, i) => t[i]?.debout ?? h) : maisons,
      marcher: t.some((x) => x && !x.leves) ? maisons.map((h, i) => { const x = t[i]; return x && !x.leves ? x.debout : h; }) : maisons,
    };
    par.set(batis, r);
  }
  return r;
}
const derniers = { habiter: new WeakMap<EtatJeu, EtatJeu>(), marcher: new WeakMap<EtatJeu, EtatJeu>() };
function voir(etat: EtatJeu, quoi: keyof Vues): EtatJeu {
  const maisons = vuesDe(etat)?.[quoi];
  if (!maisons || maisons === etat.maisons) return etat;
  let r = derniers[quoi].get(etat);
  if (!r || r.maisons !== maisons) derniers[quoi].set(etat, (r = { ...etat, maisons } as EtatJeu));
  return r;
}
/** Où l'on est chez soi, au chaud et au sec : les maisons telles qu'elles tiennent debout. */
export const etatDebout = (etat: EtatJeu): EtatJeu => voir(etat, 'habiter');
/** Pour la marche : les murs neufs arrêtent dès qu'ils sont levés. */
export const etatMarche = (etat: EtatJeu): EtatJeu => voir(etat, 'marcher');
/** La maison debout de ce nom ; `h` elle-même hors travaux. */
export const maisonDebout = (etat: EtatJeu, h: PlanMaison): PlanMaison => travauxDe(h, batiMaisonDe(etat, h.id))?.debout ?? h;

let muraux: { de: readonly unknown[]; meubles: EtatJeu['meubles'] } | null = null;
/**
 * Un trophée, une torche accrochés à un mur que l'on tire : le plan les met déjà sur le mur neuf, mais tant que les travaux durent ils tiennent à
 * l'ancien, à la même hauteur du mur. Rien n'est écrit : à la fin, le mur neuf est là et ils y sont.
 */
function auxVieuxMurs(vu: EtatJeu, voulu: EtatJeu): EtatJeu {
  const de = [vu.maisons, voulu.maisons, vu.meubles, vu.enceintes];
  if (!muraux || muraux.de.some((x, i) => x !== de[i])) {
    const travaux = vu.maisons.filter((h) => !voulu.maisons.includes(h));
    const boites = travaux.map((h) => boiteMaison(h));
    const zone = { x0: Math.min(...boites.map((b) => b.x0)), y0: Math.min(...boites.map((b) => b.y0)), x1: Math.max(...boites.map((b) => b.x1)), y1: Math.max(...boites.map((b) => b.y1)) };
    muraux = { de, meubles: travaux.length ? suivreMurs(voulu, vu, travaux, zone).meubles : vu.meubles };
  }
  if (muraux.meubles === vu.meubles) return vu;
  let r = raccroches.get(vu);
  if (r?.meubles !== muraux.meubles) raccroches.set(vu, (r = { ...vu, meubles: muraux.meubles } as EtatJeu));
  return r!;
}
const raccroches = new WeakMap<EtatJeu, EtatJeu>();
/** Pour le dessin. Les lectures de la vue rendue restent celles de l'état reçu. */
export function pourDessin(etat: EtatJeu): EtatJeu {
  const r = etatDebout(etat);
  return r === etat ? etat : venantDe(auxVieuxMurs(r, etat), etat);
}
let apercus: { apercu: EtatJeu; la: unknown; r: EtatJeu } | null = null;
/** L'aperçu d'un geste : la maison qu'on retouche s'y voit comme on la veut, les autres comme elles sont. */
export function apercuPourDessin(apercu: EtatJeu, etat: EtatJeu): EtatJeu {
  if (apercu === etat) return pourDessin(etat);
  const la = etatDebout(etat).maisons;
  if (la === etat.maisons) return apercu;
  if (apercus?.apercu !== apercu || apercus.la !== la) {
    const maisons = apercu.maisons === etat.maisons ? la : apercu.maisons.map((h) => { const i = etat.maisons.indexOf(h); return i < 0 ? h : la[i]!; });
    apercus = { apercu, la, r: venantDe(auxVieuxMurs({ ...apercu, maisons } as EtatJeu, apercu), apercu) };
  }
  return apercus.r;
}
/** Au chargement : une maison achevée tient debout telle qu'on la voit. Celle qu'on trouve en travaux sans ce plan reste comme elle était. */
export function retenirDebout(etat: EtatJeu): EtatJeu {
  const s = etat.simulation;
  if (!s?.batis?.length) return etat;
  const plans = new Map(avecNiveaux(etat.maisons).map((h) => [h.id, h]));
  const batis = s.batis.map((b) => { const h = plans.get(b.id); return h && !b.debout && estAchevee(h, b) ? { ...b, debout: h } : b; });
  return batis.some((b, i) => b !== s.batis![i]) ? { ...etat, simulation: { ...s, batis } } : etat;
}
