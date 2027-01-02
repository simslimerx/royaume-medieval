import { GRENIER, appuiDe, batiDe, contourMur, distanceMur, mursSous, poigneesMurs } from '../../../modele';
import { rendreOutils } from '../../../modele/balcon-pose';
import { vueOutils } from '../../../modele/chantier-etages';
import { distance, projeter } from '../../../modele/geometrie';
import type { Niveau } from '../../../modele/plan';
import type { Vec } from '../../../rendu/contrat';
import type { CibleMur, EtatJeu } from '../../contrat';
import type { Session } from '../session';
import { essaiCoin, essaiPan } from './poignees';
import { Suivi } from './suivi';
import type { GesteOutil } from './types';

/**
 * Tirer les poteaux d'un balcon depuis l'étage : ils sont au niveau du dessous, c'est là que le geste agit, et le plancher d'ici les suit. En bas, ce
 * sont des murs comme les autres (`poignees.ts`).
 */
export interface PrisePoteau { cible: CibleMur; point: Vec }
/** Portée d'un poteau sous le doigt (px). */
const PORTEE = 26;
const TOLERANCE = 0.01;

/** La partie où les poteaux du balcon choisi sont le bas ; null : aucun balcon n'est choisi. */
function dessousDe(s: Session, reel: EtatJeu): { etat: EtatJeu; a: number; maisonId: string } | null {
  const { niveau: n } = s.partie;
  const c = s.hautChoisi;
  const m = c?.pan && reel.maisons.find((h) => h.id === c.maisonId);
  if (!m || s.visite || s.main || n <= 0 || n === GRENIER) return null;
  const a = appuiDe(m, n);
  return { etat: a ? vueOutils(reel, a) : reel, a, maisonId: m.id };
}
const poteau = (etat: EtatJeu, c: CibleMur): boolean => {
  const murs = batiDe(etat, c.maisonId)?.murs ?? [];
  return c.genre === 'pan' ? murs.find((x) => x.id === c.murId)?.genre === 'poteaux' : c.genre === 'coin' && murs.filter((x) => x.a === c.coinId || x.b === c.coinId).every((x) => x.genre === 'poteaux');
};
/** Les ronds à montrer autour du balcon choisi : ses coins, et le milieu de ses rangées. */
export function rondsDesPoteaux(s: Session): Vec[] {
  const d = dessousDe(s, s.partie.reel);
  return d ? poigneesMurs(d.etat, d.maisonId).filter((p) => poteau(d.etat, p.cible) && (p.longueur ?? 9) * s.camera.vue.echelle > 58).map((p) => p.point) : [];
}
/** Le poteau ou la rangée sous le doigt (px), si son balcon est choisi. */
export function attraperPoteau(s: Session, doigt: Vec): PrisePoteau | null {
  const d = dessousDe(s, s.partie.reel);
  if (!d) return null;
  const p = s.camera.versMonde(doigt);
  for (const t of mursSous(d.etat, p, { tolerance: s.camera.metres(PORTEE), toitsOuverts: [d.maisonId], maisonId: d.maisonId })) {
    if ((t.genre !== 'coin' && t.genre !== 'pan') || !poteau(d.etat, t)) continue;
    const c = contourMur(d.etat, t)?.points;
    const point = c && (t.genre === 'coin' ? c[0]! : projeter(p, c[0]!, c[1]!).point);
    if (point && distance(point, p) <= s.camera.metres(PORTEE) + TOLERANCE) return { cible: t, point };
  }
  return null;
}
export function tirerPoteau(s: Session, { cible, point }: PrisePoteau, depart: Vec): GesteOutil {
  const base = s.partie.etat;
  const { reel } = s.partie;
  const d = dessousDe(s, reel)!;
  const p0 = s.camera.versMonde(depart);
  return new Suivi(s, base, (doigt) => {
    const q = s.camera.versMonde(doigt);
    const vise = { x: q.x + point.x - p0.x, y: q.y + point.y - p0.y };
    const e = cible.genre === 'coin' ? essaiCoin(s, d.etat, cible, vise, s.aimant, true) : cible.genre === 'pan' ? essaiPan(s, d.etat, cible, distanceMur(d.etat, cible.maisonId, cible.murId, vise)) : null;
    if (!e) return null;
    const { r } = e;
    return { ...e, r: r.ok ? s.partie.surLeTout(() => { if (!d.a) return r; const x = rendreOutils(reel, d.a as Niveau, r.etat); return x.ok ? { ...r, etat: x.etat } : x; }, base) : r };
  }, { garder: true, apres: () => { s.hautChoisi = null; } });
}
