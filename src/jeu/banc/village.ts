import type { EtatJeu } from '../contrat';
import * as M from '../../modele';
import { constructible, sauvagesPres } from '../../modele/monde';
import type { Famille } from '../../simulation';
import * as S from '../../simulation';
import { HABIT_DU_CRAN } from '../../simulation/donnees/habits';
import { type P, avecSim, donner } from './ferme';
import { type Domaine, domaine, familles, jusqua, quandIlsAttendent } from './domaine';

/**
 * Un village tout installé, pour les essais des lots A3 à A5 (`tests/`, `scripts/essai-jeu.mjs`) : une famille chez elle, ou six. Le jeu lui-même ne s'en sert pas.
 */
export const village = (e: EtatJeu): S.EtatVillage => e.simulation!.familles!.village!;
/** Change une famille installée, et son compte. */
export const regler = (e: EtatJeu, compte: Partial<S.CompteFamille>, f: Partial<S.Famille> = {}, id?: string): EtatJeu =>
  avecSim(e, { familles: { ...e.simulation!.familles!, familles: familles(e).map((x) => (x.compte && (id === undefined || x.id === id) ? { ...x, ...f, compte: { ...x.compte, ...compte } } : x)) } });
/** Paysan libre (rang 2) et plus, au niveau qu'il faut, et dans l'habit de ce rang, comme à l'ouverture d'une partie déjà commencée. */
export const auRang = (e: EtatJeu, rang: number, niveau = rang * 5 - 4): EtatJeu => {
  const { richesse, roles } = e.simulation!;
  return avecSim(e, { richesse: { ...richesse!, rang, niveau }, ...(roles?.tenue && { roles: { ...roles, habits: { ...roles.habits, [S.ID_JOUEUR]: HABIT_DU_CRAN[rang - 1]! } } }) });
};
/** Le même village, tant de jours plus tard ou plus tôt, sans rien y jouer : pour tomber dans une bonne année, ou dans une disette. */
export function decaler(e: EtatJeu, jours: number): EtatJeu {
  const d = jours * 1440;
  const s = e.simulation!;
  return { ...avecSim(e, { pas: s.pas + d, familles: { ...s.familles!, ...(s.familles!.prochaine !== undefined && { prochaine: s.familles!.prochaine + d }), familles: familles(e).map((f) => ({ ...f, depuis: f.depuis + d, ...(f.compte && { compte: { ...f.compte, depuis: f.compte.depuis + d } }) })) } }), horloge: { ...e.horloge, jour: (e.horloge.jour ?? 0) + jours } };
}
/** Le premier jour d'été de la première année de cette sorte. */
export function auDebutDe(e: EtatJeu, sorte: ReturnType<typeof S.anneeDe>): EtatJeu {
  const { graine } = M.carteDe(e)!;
  let a = 1;
  while (S.anneeDe(graine, a * 48 + 13) !== sorte) a++;
  return decaler(e, a * 48 + 12 - Math.floor(e.horloge.jour ?? 0));
}
function installer(e: EtatJeu, d: Domaine, metier: S.Famille['metier'], facon: 'loue' | 'vendue'): EtatJeu {
  let q = quandIlsAttendent(e);
  const f = familles(q).find((x) => x.etape === 'attend')!;
  q = avecSim(q, { familles: { ...q.simulation!.familles!, familles: familles(q).map((x) => (x.id === f.id ? { ...x, metier, surface: 90 } : x)) } });
  for (let y = d.pre.y - 4; y < d.pre.y + 22; y++) for (let x = d.pre.x; x < d.pre.x + 25; x++) {
    const p = { x, y, l: 10, h: 8 };
    if (!S.trierParcelle(q, f.id, p)?.valide) continue;
    const r = S.installerFamille(q, f.id, facon, p);
    if (r.ok) return r.etat;
  }
  throw new Error('Plus de place pour une famille.');
}
const connus = new Map<string, EtatJeu>();
const METIERS = ['paysan', 'boulanger', 'potier', 'menuisier', 'paysan', 'tisserand'] as const;
/** `nombre` familles chez elles, un compte neuf, paysan libre depuis assez longtemps pour lever le loyer ; des vivres pour le joueur. */
export function unVillage(nombre = 1, facon: 'loue' | 'vendue' = 'loue'): EtatJeu {
  const cle = `${nombre}/${facon}`;
  const connu = connus.get(cle);
  if (connu) return connu;
  const d = domaine();
  let e = donner(d.e, 'pain', 800, { x: d.o.x + 12, y: d.o.y + 9 } as P);
  if (nombre > 1) e = auRang(e, 3, 12);
  for (let k = 0; k < nombre; k++) e = installer(e, d, METIERS[k % METIERS.length]!, facon);
  e = jusqua(e, (x) => familles(x).filter((f) => f.terre).every((f) => f.compte), 24 * 60);
  e = auRang(e, nombre > 1 ? 3 : 2, nombre > 1 ? 12 : 6);
  // Tout le monde au même point, et personne d'autre en route.
  e = avecSim(e, { familles: { ...e.simulation!.familles!, familles: familles(e).filter((f) => f.compte).map((f) => { const { libre: _l, ...c } = f.compte!; return { ...f, compte: c }; }) } });
  connus.set(cle, e);
  return e;
}

/** Une ville : les familles de `e`, recopiées tout autour sur de la terre ferme, maisons, cours et trajets compris, jusqu'à `nombre`. Les arbres sauvages y sont coupés. */
export function uneVille(e: EtatJeu, nombre: number): EtatJeu {
  const l = familles(e).filter((f) => f.compte && f.terre?.parcelle);
  const [x0, y0] = [Math.min(...l.map((f) => f.terre!.parcelle!.x)), Math.min(...l.map((f) => f.terre!.parcelle!.y))];
  const [x1, y1] = [Math.max(...l.map((f) => f.terre!.parcelle!.x + f.terre!.parcelle!.l)), Math.max(...l.map((f) => f.terre!.parcelle!.y + f.terre!.parcelle!.h))];
  const [pasX, pasY] = [x1 - x0 + 4, y1 - y0 + 4];
  const carte = M.carteDe(e)!;
  const { cote } = carte;
  // Du plus près au plus loin, en tournant autour du premier quartier.
  const quartiers = Array.from({ length: 169 }, (_, i) => ({ i: (i % 13) - 6, j: Math.floor(i / 13) - 6 })).filter((q) => q.i || q.j).sort((a, b) => Math.hypot(a.i * pasX, a.j * pasY) - Math.hypot(b.i * pasX, b.j * pasY));
  const ville: Famille[] = [...l];
  const decale = (f: Famille, k: number, dx: number, dy: number): Famille => {
    const g = JSON.parse(JSON.stringify(f).replaceAll(`${f.id}/`, `famille-${k}/`).replaceAll(`"${f.id}"`, `"famille-${k}"`)) as Famille;
    const d = <T extends { x: number; y: number }>(p: T): T => ({ ...p, x: p.x + dx, y: p.y + dy });
    return { ...g, numero: k, nom: `${f.nom} ${k}`, terre: { ...g.terre!, parcelle: d(g.terre!.parcelle!) }, maison: d(g.maison!), exterieurs: (g.exterieurs ?? []).map(d), meubles: (g.meubles ?? []).map((m) => (m.maisonId === null ? d(m) : m)), traces: (g.traces ?? []).map((t) => ({ ...t, trace: t.trace.map(d) })), ...(g.chemins && { chemins: Object.fromEntries(Object.entries(g.chemins).map(([c, p]) => [c, p!.map(d)])) }) } as Famille;
  };
  let k = Math.max(...familles(e).map((f) => f.numero));
  for (const q of quartiers) for (const f of l) {
    if (ville.length >= nombre) break;
    const [p, dx, dy] = [f.terre!.parcelle!, q.i * pasX, q.j * pasY];
    const r = { x: p.x + dx, y: p.y + dy, l: p.l, h: p.h };
    if (r.x < 2 || r.y < 2 || r.x + r.l > cote - 2 || r.y + r.h > cote - 2) continue;
    if (Array.from({ length: r.l * r.h }, (_, i) => ({ x: r.x + (i % r.l), y: r.y + Math.floor(i / r.l) })).some((c) => !constructible(carte, c.x, c.y))) continue;
    ville.push(decale(f, ++k, dx, dy));
  }
  const pris = ville.map((f) => f.terre!.parcelle!);
  const libre = (x: { x: number; y: number }): boolean => !pris.some((p) => x.x > p.x - 1.5 && x.x < p.x + p.l + 1.5 && x.y > p.y - 1.5 && x.y < p.y + p.h + 1.5);
  const arbres = pris.flatMap((p) => sauvagesPres(e, { x0: p.x - 1, y0: p.y - 1, x1: p.x + p.l + 1, y1: p.y + p.h + 1 }));
  const vus = new Set(e.carte!.sauvages.map((x) => x.id));
  const coupes = [...new Map(arbres.filter((a) => !vus.has(a.id)).map((a) => [a.id, { id: a.id }])).values()];
  return { ...e, exterieurs: e.exterieurs.filter(libre), carte: { ...e.carte!, sauvages: [...e.carte!.sauvages, ...coupes] }, simulation: { ...e.simulation!, familles: { ...e.simulation!.familles!, prochaine: Number.MAX_SAFE_INTEGER, venues: k, familles: ville } } };
}
