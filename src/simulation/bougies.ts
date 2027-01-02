import type { Motif } from './chemin';
import type { Activite, Personne } from './contrat';
import { stockHorsDAtteinte } from './atteindre';
import { libreLa, prendreLibre } from './cote';
import { BOUGIES_SUR_SOI } from './donnees/lanternes';
import { type Monde, noter, quantite, remplacer } from './monde';
import { abordStock, deposer, placePour, poserASol, stockDe } from './stocks';
import { peutSeServir } from './terres';
import { estInaccessible, reservePour } from './travaux';

/**
 * LES BOUGIES QUE L'ON PORTE SUR SOI, pour sa lanterne (`lanternes.ts`). `Personne.bougies` : combien, sans celle qui brûle ; absent : aucune.
 * Il ne lui en reste plus qu'une : entre deux ouvrages, il va faire le plein à la réserve la plus proche où il a le droit. Rien n'est pris avant d'y être : s'il
 * est dérangé en route, rien ne s'est perdu, et il y retourne plus tard. Plus rien en réserve : il n'y va pas.
 *
 * COMPTES, comme les habits : prises, elles quittent les réserves (`utilise`) ; rendues, elles y retournent (`rendu`). Brûler celle d'après ne compte donc plus rien.
 */
type Rejoindre = (m: Monde, p: Personne, but: ReturnType<typeof abordStock>) => { ou: 'la' | 'route' | 'impossible'; p: Personne; motif?: Motif };
/** Ce qu'il peut vraiment prendre : là où il a le droit, sans ce qui est mis de côté ; des bougies entières. */
export const bougiesPour = (m: Pick<Monde, 'etat' | 'sim'>, p: Personne): number => Math.floor(libreLa(m, 'bougies', (s) => peutSeServir(m as Monde, p, s, 'bougies')) + 1e-6);

/** La réserve où il va faire le plein ; null : il en a assez, ou il n'y en a plus. À n'appeler que pour qui a une lanterne. */
export function allerAuPlein(m: Monde, p: Personne): Activite | null {
  if ((p.bougies ?? 0) > BOUGIES_SUR_SOI.retour || bougiesPour(m, p) < 1) return null;
  let mieux: string | null = null;
  let d = Infinity;
  for (const s of m.sim.stocks) {
    if (s.genre === 'foyer' || quantite(s.contenu, 'bougies') < 1 - 1e-6) continue;
    const e = Math.hypot(s.x - p.x, s.y - p.y);
    if (e < d && peutSeServir(m, p, s, 'bougies') && !estInaccessible(m, s.id) && !stockHorsDAtteinte(m, s, p)) [mieux, d] = [s.id, e];
  }
  return mieux === null ? null : { genre: 'garnir', etape: 'aller', de: mieux };
}
/** Une minute de ce trajet. Arrivé, il en prend assez pour en avoir cinq, ou ce qu'il y a. `motif` : on n'y arrive pas. */
export function faireLePlein(m: Monde, p: Personne, rejoindre: Rejoindre): Personne | { motif: Motif | undefined } {
  const rien: Personne = { ...p, activite: { genre: 'oisif', etape: 'faire' }, chemin: [] };
  const s = stockDe(m, p.activite.de);
  const veut = BOUGIES_SUR_SOI.plein - (p.bougies ?? 0);
  if (!s || p.lumiere === undefined || veut < 1 || quantite(s.contenu, 'bougies') < 1 - 1e-6) return rien;
  const r = rejoindre(m, p, abordStock(m.etat, s));
  if (r.ou === 'impossible') return { motif: r.motif };
  if (r.ou === 'route') return r.p;
  const n = Math.min(veut, Math.floor(quantite(s.contenu, 'bougies') + 1e-6), bougiesPour(m, p));
  if (n < 1) return rien;
  noter(m, 'utilise', 'bougies', prendreLibre(m, 'bougies', n, undefined, (x) => x.id === s.id));
  return { ...rien, bougies: (p.bougies ?? 0) + n };
}
/** Il n'a plus de lanterne, s'en va ou s'éteint : ses bougies retournent en réserve, ou à terre près de `ou` si rien n'a de place. */
export function rendreSesBougies(m: Monde, id: string, ou: Pick<Personne, 'x' | 'y' | 'etage'>): void {
  const p = m.sim.personnes.find((x) => x.id === id);
  if (!p?.bougies) return;
  const { bougies, ...sans } = p;
  remplacer(m.sim.personnes, sans);
  noter(m, 'rendu', 'bougies', bougies);
  for (let n = bougies; n > 0;) {
    const s = reservePour(m, 'bougies', 1, ou);
    const k = s ? Math.min(n, Math.floor(placePour(m.etat, s, 'bougies') + 1e-6)) : 0;
    if (s && k >= 1) deposer(m, s, 'bougies', k); else { poserASol(m, 'bougies', n, ou.x, ou.y, ou.etage); return; }
    n -= k;
  }
}
