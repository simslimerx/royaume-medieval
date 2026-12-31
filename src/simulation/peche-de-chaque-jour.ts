import type { Vec } from '../rendu/contrat';
import type { Consigne, Personne } from './contrat';
import { COLLETS } from './donnees/peche';
import { type Designation, ajouterTache, preparer } from './designation';
import { trouverOu } from './lieux';
import { type Monde, raccourcir } from './monde';
import { bergeSous, refusDePecher } from './peche';
import { bonnePlace } from './pieges';
import { type Travail, estInaccessible, raisonBlocage, travailDe } from './travaux';
import { saitLeMetier } from './zone-de-travail';
import { dansLaZone } from './zone-peinte';

/** PÊCHER ET PIÉGER CHAQUE JOUR, pour qui l'a dans sa liste : il choisit lui-même sa berge et ses places, dans sa zone s'il en a une. Les fonds de la pêche et des collets, eux, ne changent pas. */

/** Un point qui convient dans sa zone, le plus près de lui ; sans zone, celui que l'on conseille au joueur. */
function ouAller(m: Monde, p: Personne, c: Consigne, bon: (q: Vec) => boolean, sinon: () => Vec | null): Vec | null {
  const { zone } = c;
  if (!zone) { const q = sinon(); return q && bon(q) ? q : null; }
  let mieux: Vec | null = null;
  let d = Infinity;
  for (let y = Math.floor(zone.y - zone.rayon); y <= zone.y + zone.rayon; y += 2) for (let x = Math.floor(zone.x - zone.rayon); x <= zone.x + zone.rayon; x += 2) {
    const q = { x: x + 0.5, y: y + 0.5 };
    const e = Math.hypot(q.x - p.x, q.y - p.y);
    if (e < d && dansLaZone(zone, q) && bon(q)) [mieux, d] = [q, e];
  }
  return mieux;
}
export function pecherOuPieger(m: Monde, p: Personne, c: Consigne): Travail | null {
  const s = m.sim.peche;
  if (!s || !c.travaux.some((g) => (g === 'pecher' || g === 'poser_collet' || g === 'relever_collet') && saitLeMetier(p, g))) return null;
  /** Déjà notée pour lui, il la reprend ; sinon il la note, et l'oublie aussitôt si elle ne peut pas se faire. */
  const prendre = (d: Designation): Travail | null => {
    const deja = m.sim.taches.find((t) => t.genre === d.genre && t.pour === p.id);
    const n = deja ? null : preparer(m.etat, d);
    if (n && 'raison' in n) return null;
    const cle = `t:${deja?.id ?? ajouterTache(m, n!, 2, p.id)}`;
    const t = travailDe(m, cle);
    if (t && !estInaccessible(m, cle) && !raisonBlocage(m, t, p.id)) return t;
    if (!deja) raccourcir(m.sim.taches, m.sim.taches.length - 1);
    return null;
  };
  if (c.travaux.includes('relever_collet')) {
    const pris = s.collets.find((x) => (x.prise || x.detendu) && (!c.zone || dansLaZone(c.zone, x)) && !m.sim.taches.some((t) => t.genre === 'relever_collet' && t.objetId === x.id && t.pour !== p.id));
    const t = pris && prendre({ genre: 'relever_collet', colletId: pris.id });
    if (t) return t;
  }
  // Chercher une place demande un peu de calcul : toutes les dix minutes suffit.
  const reprend = m.sim.taches.some((t) => t.pour === p.id && (t.genre === 'pecher' || t.genre === 'poser_collet'));
  if (!reprend && m.sim.pas % 10) return null;
  if (c.travaux.includes('poser_collet') && s.collets.length < COLLETS.max) {
    const loin = (q: Vec): boolean => bonnePlace(m.etat, q) && !s.collets.some((x) => Math.hypot(x.x - q.x, x.y - q.y) < COLLETS.foule.rayon / 2);
    const ou = ouAller(m, p, c, loin, () => trouverOu(m.etat, 'paille'));
    const t = ou || reprend ? prendre({ genre: 'poser_collet', point: ou ?? p }) : null;
    if (t) return t;
  }
  // Seulement dans sa zone : on lui a dit où.
  if (c.travaux.includes('pecher') && c.zone && !refusDePecher(m)) {
    const ou = ouAller(m, p, c, (q) => { const b = bergeSous(m.etat, q); return !!b && !(b.creusee && !b.creusee.poisson); }, () => null);
    if (ou || reprend) return prendre({ genre: 'pecher', point: ou ?? p });
  }
  return null;
}
