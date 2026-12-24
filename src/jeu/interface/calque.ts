import { MURS, SOLS } from '../../donnees/materiaux';
import { contourMaison, lieuSous, maisonDe, solPeintEn } from '../../modele';
import { aire } from '../../modele/geometrie';
import type { Vec } from '../../rendu/contrat';
import { decaler } from '../../rendu/formes';
import { type Affichage, COTE_DALLE, type Marque } from '../contrat';
import { PeintreDallages } from './dallages';
import { h } from './dom';
import { mesuresSol, rondBrosse } from './outils/brosse';
import { direAimants, enMetres } from './outils/suivi';
import type { Session } from './session';

/**
 * Le calque de l'outil Mur, par-dessus la scène : le mur qu'on vise, ses repères et leur mot, les coins posés, la porte proposée.
 * Il fait pulser le contour d'une maison dont le toit tarde à s'ouvrir, et dessine le sol peint dehors (`etat.dallages`) tant que le
 * moteur ne le peint pas lui-même.
 */

/** À mettre à faux dès que le moteur peint `etat.dallages`. */
const DALLAGES_ICI = true;

/** Épaisseur d'un muret (m), pour celui qu'on vise. */
const EPAISSEUR_MURET = 0.24;
/** Débord d'un toit fermé autour des murs (m). */
const DEBORD_TOIT = 0.45;

const OR = '#f0c04a';
const CREME = '#fff6e0';
const SOMBRE = 'rgba(26,16,18,0.75)';
const ROUGE = '#e0523c';

export interface Calque {
  element: HTMLCanvasElement;
  /** À chaque image ; ne redessine que si quelque chose a changé. `nuit` : 0 le jour, 1 la nuit noire. */
  dessiner(nuit: number, affichage: Affichage): void;
}

/** `calme` : le joueur a demandé moins de mouvement. */
export function creerCalque(s: Session, calme = false): Calque {
  const element = h('canvas', 'calque');
  element.setAttribute('aria-hidden', 'true');
  const g = element.getContext('2d')!;
  let vu: unknown[] = [];
  let plein = false;
  const sols = new PeintreDallages();
  const numeros = new WeakMap<object, number>();
  let prochain = 0;
  /** Un numéro par liste : elle change de référence quand son contenu change. */
  const numero = (x: object): number => {
    if (!numeros.has(x)) numeros.set(x, ++prochain);
    return numeros.get(x)!;
  };

  const ecran = (p: Vec): Vec => s.camera.versEcran(p);
  const ligne = (points: readonly Vec[], couleur: string, ep: number, o: { ferme?: boolean; tirets?: number[]; bout?: CanvasLineCap } = {}): void => {
    g.beginPath();
    points.forEach((p, i) => { const q = ecran(p); if (i) g.lineTo(q.x, q.y); else g.moveTo(q.x, q.y); });
    if (o.ferme) g.closePath();
    g.lineCap = o.bout ?? 'butt';
    g.lineJoin = 'round';
    g.setLineDash(o.tirets ?? []);
    g.lineWidth = ep;
    g.strokeStyle = couleur;
    g.stroke();
    g.setLineDash([]);
  };
  const rond = (p: Vec, r: number, fond: string, bord: string): void => {
    const q = ecran(p);
    g.beginPath();
    g.arc(q.x, q.y, r, 0, 7);
    g.fillStyle = fond;
    g.fill();
    g.lineWidth = 2;
    g.strokeStyle = bord;
    g.stroke();
  };
  /** Une étiquette au-dessus du point, ou dessous s'il n'y a pas la place ; jamais hors de la zone libre. `depuis` : le trait qui en vient ne doit pas être caché. */
  const etiquette = (p: Vec, texte: string, couleur = CREME, depuis: Vec | null = null): void => {
    const q = ecran(p);
    const z = s.camera.zone;
    g.font = '600 14px system-ui, sans-serif';
    const l = g.measureText(texte).width + 20;
    const d = depuis && ecran(depuis);
    // Un trait qui descend : le mot se met à côté de lui, du côté où il y a la place.
    const cote = d && d.y < q.y - 20 && Math.abs(d.x - q.x) < l ? (q.x + l + 26 < z.x1 ? 1 : -1) * (l / 2 + 20) : 0;
    const x = Math.max(z.x0 + 6 + l / 2, Math.min(z.x1 - 6 - l / 2, q.x + cote));
    const y = q.y - 40 < z.y0 + 14 ? q.y + 34 : q.y - 34;
    g.beginPath();
    g.roundRect(x - l / 2, y - 14, l, 28, 14);
    g.fillStyle = 'rgba(38,26,22,0.92)';
    g.fill();
    g.fillStyle = couleur;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(texte, x, y + 1);
  };

  /** Le contour et les ronds de la chose choisie, redessinés par-dessus le sol peint, que le moteur ne connaît pas ; les textes, eux, se voient déjà. */
  const marques = (liste: readonly Marque[]): void => {
    for (const m of liste) {
      const teinte = m.style === 'erreur' ? ROUGE : OR;
      if (m.points.length > 1) {
        const fin = m.style === 'aimant' || m.style === 'fantome';
        ligne(m.points, SOMBRE, fin ? 3 : 5, { ferme: !!m.ferme });
        ligne(m.points, teinte, fin ? 1.5 : 2.5, { ferme: !!m.ferme });
      } else if (m.points[0]) rond(m.points[0], m.style === 'poigneeActive' ? 10 : m.style === 'poignee' ? 7 : 3.5, m.style === 'poignee' ? CREME : teinte, SOMBRE);
    }
  };

  /** L'intérieur se prépare : un contour doré, autour du toit, qui monte et redescend. */
  const pulser = (liste: readonly { id: string; force: number }[]): void => {
    for (const { id, force } of liste) {
      const m = maisonDe(s.partie.etat, id);
      for (const c of m ? contourMaison(m) : []) {
        const bord = decaler(c, Math.sign(aire(c)) * DEBORD_TOIT);
        g.globalAlpha = 0.35 * force;
        ligne(bord, OR, 12, { ferme: true });
        g.globalAlpha = force;
        ligne(bord, OR, 3, { ferme: true });
      }
    }
    g.globalAlpha = 1;
  };

  /** Le trait de l'outil Sol : les cases qu'il changerait, celles qu'il laisse, et le rond du pinceau. */
  const peindreTrait = (): void => {
    const { brosse: b, camera } = s;
    if (s.main?.genre !== 'sol') return;
    const c = COTE_DALLE * camera.vue.echelle;
    const cases = (liste: readonly { x: number; y: number }[], teinte: string, alpha: number): void => {
      g.beginPath();
      for (const k of liste) { const q = ecran({ x: k.x * COTE_DALLE, y: k.y * COTE_DALLE }); g.rect(q.x, q.y, c + 0.5, c + 0.5); }
      g.globalAlpha = alpha;
      g.fillStyle = teinte;
      g.fill();
      g.globalAlpha = 1;
    };
    if (b.devis) {
      cases(b.devis.refusees, ROUGE, 0.3);
      if (b.mode === 'gommer') cases(b.devis.acceptees, '#4f7f34', 0.75);
      else cases(b.devis.acceptees, SOLS[b.sol]?.teinte ?? OR, 0.85);
    }
    const bord = rondBrosse(b);
    if (!bord.length) return;
    ligne(bord, SOMBRE, 4, { ferme: true });
    ligne(bord, OR, 2, { ferme: true });
    if (b.devis && b.ici) etiquette({ x: b.ici.x, y: b.ici.y - b.largeur / 2 - camera.metres(16) }, mesuresSol(b.devis).join(' · '));
  };

  const tracer = (): void => {
    const { trace: t, camera } = s;
    const { visee: v, chaine } = t;
    const mur = s.main?.genre === 'mur';
    const { points } = chaine;
    if (points.length > 1) ligne(points, 'rgba(240,192,74,0.55)', 2, { tirets: [2, 5], bout: 'round' });
    if (v) {
      const { point, aimants, longueur, ferme } = v.trait;
      const teinte = v.r.ok ? OR : ROUGE;
      for (const a of v.r.ok ? aimants : []) if (a.points.length > 1) ligne(a.points, a.sens === 'equerre' || a.sens === 'biais' ? 'rgba(240,192,74,0.5)' : OR, 1.5, { tirets: [6, 5] });
      if (v.depuis) {
        const ep = mur ? Math.max(5, (s.hauteur === 'muret' ? EPAISSEUR_MURET : (MURS[s.materiaux.mur ?? 'bois']?.epaisseur ?? 0.3)) * camera.vue.echelle) : 5;
        g.globalAlpha = 0.75;
        // Des poteaux : une file de ronds, pas un mur.
        ligne([v.depuis, point], SOMBRE, mur && s.hauteur === 'poteaux' ? 4 : ep + 3, { bout: 'round' });
        ligne([v.depuis, point], v.r.ok ? (mur ? (MURS[s.materiaux.mur ?? 'bois']?.teinte ?? OR) : OR) : ROUGE, ep, { bout: 'round', ...(mur && s.hauteur === 'poteaux' && { tirets: [0.1, 1.2 * camera.vue.echelle] }) });
        g.globalAlpha = 1;
        ligne([v.depuis, point], v.r.ok ? CREME : '#ffd9cf', 1.5);
      }
      if (!v.r.ok && v.r.zone && v.r.zone.length > 1) ligne(v.r.zone, ROUGE, 3, { ferme: v.r.zone.length > 2 });
      // Une croix fine : le milieu reste libre, on voit ce qu'on vise.
      const q = ecran(point);
      for (const [c, ep] of [[SOMBRE, 4], [teinte, 2]] as const) {
        g.beginPath();
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) { g.moveTo(q.x + dx * 6, q.y + dy * 6); g.lineTo(q.x + dx * 17, q.y + dy * 17); }
        g.lineWidth = ep;
        g.lineCap = 'round';
        g.strokeStyle = c;
        g.stroke();
      }
      const mots = [...(longueur > 0.05 ? [enMetres(longueur)] : []), ...(v.r.ok ? direAimants([...(ferme ? ['premier' as const] : []), ...aimants.map((a) => a.sens)]) : [])];
      if (mots.length) etiquette(point, mots.join(' · '), v.r.ok ? CREME : '#ffb8a8', v.depuis);
    }
    points.forEach((p, i) => { if (i === points.length - 1) rond(p, 6.5, OR, SOMBRE); else if (i) rond(p, 4, CREME, SOMBRE); });
    // Le premier coin s'agrandit dès qu'il peut fermer la forme.
    if (points.length > 2) {
      const q = ecran(points[0]!);
      g.beginPath();
      g.arc(q.x, q.y, 15, 0, 7);
      g.fillStyle = 'rgba(240,192,74,0.28)';
      g.fill();
      rond(points[0]!, 7.5, CREME, '#a3261c');
    } else if (points.length === 2) rond(points[0]!, 4, CREME, SOMBRE);
    const porte = t.placeDePorte();
    if (porte) {
      const q = ecran(porte);
      g.beginPath();
      g.arc(q.x, q.y, 24, 0, 7);
      g.fillStyle = 'rgba(240,192,74,0.35)';
      g.fill();
      rond(porte, 9, OR, SOMBRE);
      etiquette({ x: porte.x, y: porte.y - camera.metres(6) }, 'Porte');
    }
  };

  return {
    element,
    dessiner(nuit, affichage) {
      const { vue, largeur, hauteur } = s.camera;
      const dpr = Math.min(3, devicePixelRatio || 1);
      const etat = s.guides.apercu ?? s.partie.etat;
      const dalles = DALLAGES_ICI ? etat.dallages : undefined;
      const pouls = s.outil === 'regarder' ? s.attente.pouls(performance.now(), calme) : [];
      const cle = [dalles && affichage.marques.length > 0 && affichage.marques, dalles && etat.meubles, s.trace.version, vue.cx, vue.cy, vue.echelle, largeur, hauteur, dpr, Math.round(nuit * 20), s.camera.zone.y0, dalles, dalles && [etat.exterieurs, etat.maisons, etat.enceintes ?? etat.maisons, etat.traces].map(numero).join(), dalles && affichage.toitsOuverts.join(), pouls.length, s.brosse.version, s.hauteur, s.materiaux, s.main?.genre];
      if (!sols.enAttente && !pouls.length && cle.length === vu.length && cle.every((x, i) => x === vu[i])) return;
      vu = cle;
      const [l, ht] = [Math.round(largeur * dpr), Math.round(hauteur * dpr)];
      if (element.width !== l || element.height !== ht) [element.width, element.height] = [l, ht];
      const utile = !!dalles || pouls.length > 0 || s.main?.genre === 'sol' || !!s.trace.visee || s.trace.coins > 0 || s.trace.questions.length > 0;
      if (!utile && !plein) return;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, l, ht);
      plein = utile;
      if (!utile) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const [a, b] = [s.camera.versMonde({ x: 0, y: 0 }), s.camera.versMonde({ x: largeur, y: hauteur })];
      sols.enAttente = false;
      if (dalles) {
        sols.peindre(g, etat, { versEcran: ecran, echelle: vue.echelle, finesse: dpr, fenetre: { x0: a.x, y0: a.y, x1: b.x, y1: b.y }, toitsOuverts: affichage.toitsOuverts, nuit });
        // Le moteur a dessiné la sélection dessous : elle revient par-dessus le sol.
        marques(affichage.marques.filter((m) => m.points.some((p) => solPeintEn(etat, p) && lieuSous(etat, p) !== 'dedans')));
      }
      peindreTrait();
      pulser(pouls);
      tracer();
    },
  };
}
