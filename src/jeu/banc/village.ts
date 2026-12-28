import type { EtatJeu } from '../contrat';
import * as M from '../../modele';
import * as S from '../../simulation';
import { type P, avecSim, donner } from './ferme';
import { type Domaine, domaine, familles, jusqua, quandIlsAttendent } from './domaine';

/**
 * Un village tout installé, pour les essais des lots A3 à A5 (`tests/`, `scripts/essai-jeu.mjs`) : une famille chez elle, ou six. Le jeu lui-même ne s'en sert pas.
 */
export const village = (e: EtatJeu): S.EtatVillage => e.simulation!.familles!.village!;
/** Change une famille installée, et son compte. */
export const regler = (e: EtatJeu, compte: Partial<S.CompteFamille>, f: Partial<S.Famille> = {}, id?: string): EtatJeu =>
  avecSim(e, { familles: { ...e.simulation!.familles!, familles: familles(e).map((x) => (x.compte && (id === undefined || x.id === id) ? { ...x, ...f, compte: { ...x.compte, ...compte } } : x)) } });
/** Paysan libre (rang 2) et plus, au niveau qu'il faut. */
export const auRang = (e: EtatJeu, rang: number, niveau = rang * 5 - 4): EtatJeu => avecSim(e, { richesse: { ...e.simulation!.richesse!, rang, niveau } });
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
