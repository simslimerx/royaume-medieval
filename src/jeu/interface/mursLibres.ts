import { MURS, SOLS } from '../../donnees/materiaux';
import { type PlanMurs, estEnMurs, placerOuvertures, segmentsMur, versMonde } from '../../modele';
import type { Vec } from '../../rendu/contrat';
import { type Boite, boite } from '../../rendu/formes';
import type { EtatJeu } from '../contrat';

/**
 * Dessin simple des murs libres (`etat.enceintes`) : enclos, ruines, maisons rouvertes. Il sert au calque de l'interface tant que le
 * moteur ne les peint pas, et à la vignette des plans.
 */

export const EPAISSEUR_MURET = 0.24;

export interface VueSimple {
  versEcran(p: Vec): Vec;
  /** Pixels par mètre. */
  echelle: number;
  /** 0 le jour, 1 la nuit noire. */
  nuit: number;
  /** Ce qu'on voit, dans le monde ; absent : tout. */
  fenetre?: Boite;
  /** Contours des meubles : on les voit à travers le voile d'un sol en attente. */
  meubles?: () => readonly (readonly Vec[])[];
}

export function peindreMursLibres(g: CanvasRenderingContext2D, enceintes: EtatJeu['enceintes'], v: VueSimple): void {
  for (const m of enceintes ?? []) {
    if (!estEnMurs(m) || !m.coins.length) continue;
    const b = boite(m.coins.map((c) => versMonde(m, c)));
    const f = v.fenetre;
    if (f && (b.x1 < f.x0 - 1 || b.y1 < f.y0 - 1 || b.x0 > f.x1 + 1 || b.y0 > f.y1 + 1)) continue;
    // Le sol d'une maison rouverte attend, voilé de gris, avec ses meubles.
    for (const s of m.souvenirs ?? []) {
      g.beginPath();
      for (const c of [s.contour.map((p) => versMonde(m, p)), ...(v.meubles?.() ?? [])]) {
        c.map(v.versEcran).forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
        g.closePath();
      }
      g.save();
      g.clip('evenodd');
      g.beginPath();
      s.contour.map((p) => v.versEcran(versMonde(m, p))).forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
      g.closePath();
      for (const [alpha, teinte] of [[0.8, SOLS[s.sol]?.teinte ?? '#8d8478'], [0.3, '#77726c']] as const) {
        g.globalAlpha = alpha;
        g.fillStyle = teinte;
        g.fill();
      }
      g.restore();
    }
    peindre(g, m, v);
  }
}

function peindre(g: CanvasRenderingContext2D, m: PlanMurs, { versEcran, echelle: e, nuit }: VueSimple): void {
  const ligne = (points: readonly Vec[], couleur: string, ep: number, bout: CanvasLineCap = 'round'): void => {
    g.beginPath();
    points.forEach((p, i) => { const q = versEcran(p); if (i) g.lineTo(q.x, q.y); else g.moveTo(q.x, q.y); });
    g.lineCap = bout;
    g.lineWidth = ep;
    g.strokeStyle = couleur;
    g.stroke();
  };
  // Une rangée de poteaux qui n'abrite encore rien : des piquets, un tous les deux mètres au plus.
  const tous = segmentsMur(m);
  for (const x of tous) {
    if (x.genre !== 'poteaux') continue;
    const [a, b] = [versMonde(m, x.a), versMonde(m, x.b)];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2));
    ligne([a, b], 'rgba(40,24,16,0.35)', 2);
    const c = Math.max(6, 0.36 * e);
    for (let i = 0; i <= n; i++) {
      const q = versEcran({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n });
      g.fillStyle = 'rgba(40,24,16,0.9)';
      g.fillRect(q.x - c / 2 - 1, q.y - c / 2 - 1, c + 2, c + 2);
      g.fillStyle = MURS[x.mur]?.poteau.teinte ?? '#8a5a34';
      g.fillRect(q.x - c / 2, q.y - c / 2, c, c);
    }
  }
  const segments = tous.filter((x) => x.genre !== 'poteaux').map((x) => ({ x, p: [versMonde(m, x.a), versMonde(m, x.b)], ep: Math.max(3, (x.genre === 'muret' ? EPAISSEUR_MURET : (MURS[x.mur]?.epaisseur ?? 0.3)) * e) }));
  for (const { p, ep, x } of segments) ligne(p.map((q) => ({ x: q.x + (x.genre === 'muret' ? 0.05 : 0.14), y: q.y + (x.genre === 'muret' ? 0.08 : 0.2) })), 'rgba(20,12,8,0.28)', ep);
  for (const { p, ep } of segments) ligne(p, 'rgba(40,24,16,0.9)', ep + 2);
  for (const { x, p, ep } of segments) {
    ligne(p, MURS[x.mur]?.teinte ?? '#8a5a34', ep);
    // Un muret se voit de dessus : une arête claire au milieu.
    if (x.genre === 'muret') ligne(p, 'rgba(255,246,224,0.35)', Math.max(1, ep * 0.4));
  }
  for (const o of placerOuvertures(m)) {
    const { a, b } = o.segment;
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const u = { x: ((b.x - a.x) / l) * (o.largeur / 2), y: ((b.y - a.y) / l) * (o.largeur / 2) };
    const bouts = [versMonde(m, { x: o.centre.x - u.x, y: o.centre.y - u.y }), versMonde(m, { x: o.centre.x + u.x, y: o.centre.y + u.y })];
    const ep = Math.max(3, (MURS[o.segment.mur]?.epaisseur ?? 0.3) * e);
    ligne(bouts, o.ouverture.libre ? '#a98f68' : '#3a2418', ep + 1, 'butt');
    if (!o.ouverture.libre) ligne(bouts, o.ouverture.type === 'porte' ? '#9a5f2e' : '#a9cdd8', ep * 0.5, 'butt');
  }
  if (nuit > 0.02) for (const { p, ep } of segments) ligne(p, `rgba(14,18,44,${0.6 * nuit})`, ep + 2);
}
