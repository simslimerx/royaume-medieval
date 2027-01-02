import { MURS, SOLS } from '../../donnees/materiaux';
import { contourMaison, maisonDe } from '../../modele';
import { aire } from '../../modele/geometrie';
import { dansPolygone } from '../../modele/segments-graphe';
import type { Vec } from '../../rendu/contrat';
import { decaler } from '../../rendu/formes';
import { type ObjetScene } from '../../rendu/contrat';
import { creerApercuChamp } from '../../rendu/chantiers';
import { envPourHeure } from '../../rendu/env';
import { EPOUVANTAIL, casesProtegees } from './lectures';
import { COTE_DALLE } from '../contrat';
import { h } from './dom';
import { type ModeSol, mesuresSol, rondBrosse } from './outils/brosse';
import { dessinerReperes, reperesVisibles } from './reperes';
import type { PastilleDeLit } from './lits';
import { direAimants, enMetres } from './outils/suivi';
import { type ZoneDuNiveau, zoneDuNiveau } from './outils/zone';
import type { Session } from './session';

/**
 * Le calque de l'outil Mur, par-dessus la scène : le mur qu'on vise, ses repères et leur mot, les coins posés, la porte proposée.
 * Il montre aussi le trait de l'outil Sol, jusqu'à ce que le moteur ait peint le sol, et fait pulser le contour d'une maison dont le toit tarde à s'ouvrir.
 * Les repères des collets y sont aussi (`reperes.ts`) : par-dessus les arbres.
 */

/** Épaisseur d'un muret (m), pour celui qu'on vise. */
const EPAISSEUR_MURET = 0.24;
/** Débord d'un toit fermé autour des murs (m). */
const DEBORD_TOIT = 0.45;

const OR = '#f0c04a';
const CREME = '#fff6e0';
const SOMBRE = 'rgba(26,16,18,0.75)';
const ROUGE = '#e0523c';

/** De plus loin (px par mètre), les petits signes couvriraient la carte. */
const ECHELLE_TRAVAUX = 9;
const AUCUN: readonly never[] = [];

export interface Calque {
  element: HTMLCanvasElement;
  /** À chaque image ; ne redessine que si quelque chose a changé. */
  dessiner(): void;
}

/** `calme` : le joueur a demandé moins de mouvement. */
export function creerCalque(s: Session, calme = false): Calque {
  const element = h('canvas', 'calque');
  element.setAttribute('aria-hidden', 'true');
  const g = element.getContext('2d')!;
  let vu: unknown[] = [];
  let plein = false;
  let reperes: ReturnType<typeof reperesVisibles> = [];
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

  const chemin = (l: ZoneDuNiveau['contours']): void => { for (const c of l) { c.forEach((p, i) => { const q = ecran(p); if (i) g.lineTo(q.x, q.y); else g.moveTo(q.x, q.y); }); g.closePath(); } };
  const decouperZone = (z: ZoneDuNiveau, dedans: boolean): void => { g.beginPath(); if (!dedans) g.rect(-9999, -9999, 29999, 29999); chemin(z.contours); g.clip('evenodd'); };
  /** La zone à peindre d'un étage, à peine marquée : on voit où le sol s'arrêtera. */
  const montrerZone = (z: ZoneDuNiveau): void => {
    g.beginPath();
    chemin(z.contours);
    g.fillStyle = 'rgba(240,192,74,0.13)';
    g.fill();
    for (const c of z.contours) ligne(c, 'rgba(240,192,74,0.8)', 1.5, { ferme: true, tirets: [7, 6] });
  };
  /** Le trait de l'outil Sol : les cases qu'il changerait, celles qu'il laisse, et le rond du pinceau. */
  const peindreTrait = (zone: ZoneDuNiveau | null): void => {
    const { brosse: b, camera } = s;
    const c = COTE_DALLE * camera.vue.echelle;
    const cases = (liste: readonly { x: number; y: number; lieu?: string }[], teinte: string, alpha: number): void => {
      if (zone) {
        // À un étage : dedans, le trait s'arrête aux murs ; dehors, c'est un balcon, qui commence derrière eux.
        const dedansDe = (k: { x: number; y: number; lieu?: string }): boolean => zone.fermee || !!k.lieu || zone.fermes.some((q) => dansPolygone(q, { x: (k.x + 0.5) * COTE_DALLE, y: (k.y + 0.5) * COTE_DALLE }));
        const [dans, hors] = [liste.filter(dedansDe), liste.filter((k) => !dedansDe(k))];
        for (const [l, dedans] of [[dans, true], [hors, false]] as const) if (l.length) { g.save(); decouperZone(zone, dedans); remplir(l, teinte, alpha); g.restore(); }
      } else remplir(liste, teinte, alpha);
    };
    const remplir = (liste: readonly { x: number; y: number }[], teinte: string, alpha: number): void => {
      g.beginPath();
      for (const k of liste) { const q = ecran({ x: k.x * COTE_DALLE, y: k.y * COTE_DALLE }); g.rect(q.x, q.y, c + 0.5, c + 0.5); }
      g.globalAlpha = alpha;
      g.fillStyle = teinte;
      g.fill();
      g.globalAlpha = 1;
    };
    const trait = (mode: ModeSol, sol: string, liste: readonly { x: number; y: number }[]): void => (mode === 'gommer' ? cases(liste, '#4f7f34', 0.75) : cases(liste, SOLS[sol]?.teinte ?? OR, 0.85));
    for (const r of b.restes) trait(r.mode, r.sol, r.cases);
    if (s.main?.genre !== 'sol') return;
    if (b.devis) {
      cases(b.devis.refusees, ROUGE, 0.3);
      trait(b.mode, b.sol, b.devis.acceptees);
    }
    const bord = rondBrosse(b);
    if (!bord.length) return;
    ligne(bord, SOMBRE, 4, { ferme: true });
    ligne(bord, OR, 2, { ferme: true });
    if (b.devis && b.ici) etiquette({ x: b.ici.x, y: b.ici.y - b.largeur / 2 - camera.metres(16) }, mesuresSol(b.devis).join(' · '));
  };

  let champVu = -1;
  let champ: readonly ObjetScene[] = [];
  /** Le champ que l'on peint : cordeau et sillons promis, en rouge ce qui n'ira pas. */
  const peindreChamp = (dpr: number): void => {
    const { pinceau: p, camera } = s;
    if (p.version !== champVu) {
      champVu = p.version;
      champ = p.vide ? [] : creerApercuChamp(p.apercu.acceptees, 3, { culture: p.culture, refusees: p.apercu.refusees, valide: p.apercu.possible });
    }
    if (!champ.length) return;
    const o = ecran({ x: 0, y: 0 });
    const e = camera.vue.echelle;
    const env = envPourHeure(s.partie.etat.horloge.heure, { pxParM: e * dpr });
    g.save();
    g.transform(e, 0, 0, e, o.x, o.y);
    for (const x of champ) x.dessiner(g, env);
    g.restore();
  };
  /** L'épouvantail que l'on pose ou que l'on a choisi : le rond qu'il garde, et les cases de champ qu'il protège. */
  const epouvantail = (): Vec | null => {
    const { apercu } = s.guides;
    const { etat } = s.partie;
    if (apercu && s.main?.genre === 'exterieur' && s.main.type === EPOUVANTAIL.type) return apercu.exterieurs.find((x) => x.type === EPOUVANTAIL.type && !etat.exterieurs.includes(x)) ?? null;
    const c = s.selection.cible;
    return c?.genre === 'exterieur' ? ((apercu ?? etat).exterieurs.find((x) => x.id === c.exterieurId && x.type === EPOUVANTAIL.type) ?? null) : null;
  };
  const garder = (p: Vec): void => {
    const e = s.camera.vue.echelle;
    g.beginPath();
    for (const c of casesProtegees(s.partie.etat, p)) { const q = ecran(c); g.rect(q.x, q.y, e + 0.5, e + 0.5); }
    g.fillStyle = 'rgba(240,192,74,0.32)';
    g.fill();
    const q = ecran(p);
    for (const [c, ep, tirets] of [[SOMBRE, 4, []], [OR, 2, [8, 6]]] as const) {
      g.beginPath();
      g.arc(q.x, q.y, EPOUVANTAIL.rayon * e, 0, 7);
      g.setLineDash([...tirets]);
      g.lineWidth = ep;
      g.strokeStyle = c;
      g.stroke();
    }
    g.setLineDash([]);
  };

  const tracer = (zone: ZoneDuNiveau | null): void => {
    const { trace: t, camera } = s;
    const { visee: v, chaine } = t;
    const mur = s.main?.genre === 'mur';
    const sol = s.main?.genre === 'sol';
    const { points } = chaine;
    if (points.length > 1) ligne(points, 'rgba(240,192,74,0.55)', 2, { tirets: [2, 5], bout: 'round' });
    if (v) {
      const { point, aimants, longueur, ferme } = v.trait;
      const teinte = v.r.ok ? OR : ROUGE;
      for (const a of v.r.ok ? aimants : []) if (a.points.length > 1) ligne(a.points, a.sens === 'equerre' || a.sens === 'biais' ? 'rgba(240,192,74,0.5)' : OR, 1.5, { tirets: [6, 5] });
      if (v.depuis) {
        const ep = sol ? s.brosse.largeur * camera.vue.echelle : mur ? Math.max(5, (s.hauteur === 'muret' ? EPAISSEUR_MURET : (MURS[s.materiaux.mur ?? 'bois']?.epaisseur ?? 0.3)) * camera.vue.echelle) : 5;
        g.save();
        if (sol && zone && (zone.fermee || zone.fermes.some((q) => dansPolygone(q, v.depuis!)))) decouperZone(zone, true);
        g.globalAlpha = 0.75;
        // Des poteaux : une file de ronds, pas un mur.
        if (!sol) ligne([v.depuis, point], SOMBRE, mur && s.hauteur === 'poteaux' ? 4 : ep + 3, { bout: 'round' });
        ligne([v.depuis, point], v.r.ok ? (sol ? (SOLS[s.brosse.sol]?.teinte ?? OR) : mur ? (MURS[s.materiaux.mur ?? 'bois']?.teinte ?? OR) : OR) : ROUGE, ep, { bout: 'round', ...(mur && s.hauteur === 'poteaux' && { tirets: [0.1, 1.2 * camera.vue.echelle] }) });
        g.globalAlpha = 1;
        g.restore();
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
      const { etat } = s.partie;
      const mots = [...(sol && v.r.ok && (v.r.etat.ponts?.length ?? 0) > (etat.ponts?.length ?? 0) ? ['Pont'] : []), ...(longueur > 0.05 ? [enMetres(longueur)] : []), ...(v.r.ok ? direAimants([...(ferme ? ['premier' as const] : []), ...aimants.map((a) => a.sens)]) : [])];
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

  /** Là où va le personnage : un petit anneau posé au sol, tant qu'il marche. */
  const marquerBut = (p: Vec): void => {
    const q = ecran(p);
    const r = Math.max(6, Math.min(14, 0.35 * s.camera.vue.echelle));
    for (const [c, ep] of [[SOMBRE, 4.5], [OR, 2]] as const) {
      g.beginPath();
      g.arc(q.x, q.y, r, 0, 7);
      g.lineWidth = ep;
      g.strokeStyle = c;
      g.stroke();
    }
    rond(p, 2, CREME, SOMBRE);
  };

  /** Un travail demandé : un petit cadran sous la chose, qui se remplit sans la cacher. */
  const marquerTravail = (t: { x: number; y: number; part: number; rang?: number }): void => {
    const q = ecran(t);
    q.y += Math.max(14, 1.3 * s.camera.vue.echelle);
    g.beginPath();
    g.arc(q.x, q.y, 8, 0, 7);
    g.fillStyle = SOMBRE;
    g.fill();
    g.lineWidth = 2.5;
    g.strokeStyle = 'rgba(255,246,224,0.4)';
    g.stroke();
    if (t.rang) {
      // Sa place dans la file.
      g.font = '700 10px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = CREME;
      g.fillText(String(t.rang), q.x, q.y + 0.5);
    }
    if (!t.part) return;
    g.beginPath();
    g.arc(q.x, q.y, 8, -Math.PI / 2, -Math.PI / 2 + t.part * 2 * Math.PI);
    g.strokeStyle = OR;
    g.stroke();
  };
  /** Au pied d'un lit, l'initiale de qui y dort ; en pointillé tant qu'il est en chantier. */
  const marquerLit = (l: PastilleDeLit): void => {
    const q = ecran(l);
    g.beginPath();
    g.arc(q.x, q.y, 11, 0, 7);
    g.fillStyle = CREME;
    g.fill();
    g.lineWidth = 1.5;
    g.strokeStyle = SOMBRE;
    g.setLineDash(l.pale ? [3, 2.5] : []);
    g.stroke();
    g.setLineDash([]);
    g.font = '700 12px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = SOMBRE;
    g.fillText(l.initiale, q.x, q.y + 0.5);
  };
  return {
    element,
    dessiner() {
      const { vue, largeur, hauteur } = s.camera;
      const dpr = Math.min(3, devicePixelRatio || 1);
      const pouls = s.visite ? s.attente.pouls(performance.now(), calme) : [];
      const but = s.outil === 'agir' ? s.promeneur.repere() : null;
      const pres = s.camera.vue.echelle >= ECHELLE_TRAVAUX;
      const travaux = pres && s.outil === 'agir' ? s.recolte.travaux : AUCUN;
      const lits = pres && s.outil === 'agir' ? s.recolte.lits : AUCUN;
      const seme = s.outil === 'terrain' && s.pinceau.travail === 'champ';
      const garde = s.vit && !s.visite ? epouvantail() : null;
      const aMontrer = reperesVisibles(s);
      // La même liste tant que ce sont les mêmes : sinon, le calque se repeindrait à chaque image.
      if (aMontrer.length !== reperes.length || aMontrer.some((c, i) => c !== reperes[i])) reperes = aMontrer;
      const cle = [s.partie.niveau, s.partie.niveau && s.partie.version, reperes, travaux, lits, seme && s.pinceau.version, garde?.x, garde?.y, s.partie.etat.simulation?.parcelles, but?.x, but?.y, s.trace.version, vue.cx, vue.cy, vue.echelle, largeur, hauteur, dpr, s.camera.zone.y0, pouls.length, s.brosse.version, s.hauteur, s.materiaux, s.main?.genre];
      if (!pouls.length && cle.length === vu.length && cle.every((x, i) => x === vu[i])) return;
      vu = cle;
      const [l, ht] = [Math.round(largeur * dpr), Math.round(hauteur * dpr)];
      if (element.width !== l || element.height !== ht) [element.width, element.height] = [l, ht];
      const utile = reperes.length > 0 || !!but || travaux.length > 0 || lits.length > 0 || (seme && !s.pinceau.vide) || !!garde || pouls.length > 0 || s.brosse.restes.length > 0 || s.main?.genre === 'sol' || !!s.trace.visee || s.trace.coins > 0 || s.trace.questions.length > 0;
      if (!utile && !plein) return;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, l, ht);
      plein = utile;
      if (!utile) return;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (seme) peindreChamp(dpr);
      if (garde) garder(garde);
      dessinerReperes(g, s, reperes);
      lits.forEach(marquerLit);
      travaux.forEach(marquerTravail);
      if (but) marquerBut(but);
      const zone = zoneDuNiveau(s);
      if (zone) montrerZone(zone);
      peindreTrait(zone);
      pulser(pouls);
      tracer(zone);
    },
  };
}
