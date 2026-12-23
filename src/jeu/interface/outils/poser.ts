import { ficheExterieur } from '../../../donnees/exterieur';
import { ficheMobilier } from '../../../donnees/mobilier';
import {
  aimanterContours, aimanterMeuble, changerMur, changerSol, changerToit, contoursPlan, couperCoin, creerTraceObjet, memeCible, murSous, pieceSous, porteUnTexte, poserExterieur, poserMeuble, poserOuvertureAuPoint, poserPlan,
  quoiSous, tailleMeuble,
} from '../../../modele';
import type { Vec } from '../../../rendu/contrat';
import { polygoneRegulier } from '../../../rendu/formes';
import type { EtatJeu } from '../../contrat';
import type { Session } from '../session';
import { deplacer } from './deplacer';
import { cadreMeuble } from './poignees';
import { Suivi } from './suivi';
import type { Essai, GesteOutil, Main } from './types';

/** Tout ce qu'on pose avec un objet « en main » : d'un toucher, ou en glissant jusqu'à la bonne place. */

const rayonMur = (s: Session): number => Math.min(1.2, Math.max(0.35, s.camera.metres(30)));

/** Angle d'un objet qui s'adosse à un mur, dos contre lui, ou 0. */
function angleAdosse(etat: EtatJeu, type: string, p: Vec): number {
  const f = ficheMobilier(type);
  if (!f || f.mode !== 'pose' || !f.contreMur) return 0;
  const m = murSous(etat, p, 2);
  return m && m.distance > 1e-3 ? Math.atan2(m.point.x - p.x, p.y - m.point.y) : 0;
}

/** Une pancarte tout juste posée attend son texte. */
function ecrireSiPancarte(s: Session): void {
  const c = s.selection.cible;
  if (c && porteUnTexte(s.partie.etat, c)) s.ecrire(c);
}

type Posable = Extract<Main, { genre: 'meuble' | 'exterieur' | 'ouverture' | 'plan' }>;

function essai(s: Session, base: EtatJeu, m: Posable, p: Vec): Essai {
  switch (m.genre) {
    case 'meuble': {
      const a = aimanterMeuble(base, m, p, 0, { aimant: s.aimant, distance: 0.4 });
      const t = tailleMeuble(m);
      return { r: poserMeuble(base, { type: m.type, modele: m.modele, point: a.point, angle: a.angle }), aimants: a.aimants, fantomes: [cadreMeuble(p, t.l, t.h, a.angle)] };
    }
    case 'exterieur': {
      const f = ficheExterieur(m.type);
      const r = poserExterieur(base, { type: m.type, modele: m.modele, point: p, angle: angleAdosse(base, m.type, p) });
      return { r, fantomes: [polygoneRegulier(p.x, p.y, f?.mode === 'pose' ? f.rayon : 0.5, 20)] };
    }
    case 'ouverture':
      return { r: poserOuvertureAuPoint(base, m.type, p, rayonMur(s), undefined, m.style) };
    case 'plan': {
      const c = contoursPlan(m.plan, p);
      const { d, aimants } = aimanterContours(base, c, { x: 0, y: 0 }, s.optionsAimant());
      return { r: poserPlan(base, m.plan, { x: p.x + d.x, y: p.y + d.y }), aimants, fantomes: c };
    }
  }
}

function poseur(s: Session, m: Posable): Suivi {
  const base = s.partie.etat;
  return new Suivi(s, base, (doigt) => essai(s, base, m, s.camera.versMonde(doigt)), {
    creation: true,
    apres(r) {
      if (!r) return;
      // Portes et fenêtres vont souvent par plusieurs : elles restent en main.
      if (m.genre !== 'ouverture') s.prendre(null);
      if (m.genre === 'plan') s.passerEnMaison();
      ecrireSiPancarte(s);
    },
  });
}

/** Tracé qui suit le doigt : clôture, haie, muret… */
function traceur(s: Session, m: Extract<Main, { genre: 'trace' }>, depart: Vec): GesteOutil {
  const base = s.partie.etat;
  const points: Vec[] = [s.camera.versMonde(depart)];
  return new Suivi(s, base, (doigt) => {
    const p = s.camera.versMonde(doigt);
    const der = points[points.length - 1]!;
    if (Math.hypot(p.x - der.x, p.y - der.y) > 0.04) points.push(p);
    const r = creerTraceObjet(base, { type: m.type, modele: m.modele, points });
    const debut = !r.ok && points.length < 12 && Math.hypot(p.x - points[0]!.x, p.y - points[0]!.y) < 0.8;
    return { r, discret: debut, marques: [{ style: r.ok || debut ? 'fantome' : 'erreur', points: [...points] }] };
  }, { creation: true, apres(r) {
    if (!r) return;
    s.prendre(null);
    ecrireSiPancarte(s);
  } });
}

/** Geste pour l'objet en main quand le doigt glisse ; null : la carte bouge. */
export function gestePoser(s: Session, m: Main, depart: Vec): GesteOutil | null {
  if (m.genre === 'trace') return traceur(s, m, depart);
  if (m.genre === 'ouverture') {
    // Celle qu'on vient de poser se fait glisser le long de son mur.
    const { cible } = s.selection;
    if (cible?.genre === 'ouverture' && quoiSous(s.partie.etat, s.camera.versMonde(depart), { tolerance: s.camera.metres(30), genres: ['ouverture'], preferer: cible }).some((c) => memeCible(c, cible))) return deplacer(s, cible, depart);
  }
  if (m.genre === 'ouverture') return murSous(s.partie.etat, s.camera.versMonde(depart), rayonMur(s)) ? poseur(s, m) : null;
  if (m.genre === 'coin' || m.genre === 'materiau') return null;
  return poseur(s, m);
}

/** Toucher la carte avec un objet en main. Renvoie faux si le toucher n'était pas pour lui. */
export function toucherAvec(s: Session, m: Main, ecran: Vec): boolean {
  const { etat } = s.partie;
  const p = s.camera.versMonde(ecran);
  switch (m.genre) {
    case 'trace':
      s.avis('Garde le doigt posé et glisse pour tracer.');
      return true;
    case 'coin': {
      const [c] = quoiSous(etat, p, { tolerance: s.camera.metres(30), genres: ['sommet'], preferer: s.selection.cible });
      if (c?.genre !== 'sommet') s.avis('Touche le coin à couper.');
      else if (s.appliquer(couperCoin(etat, c.maisonId, c.pieceId, c.index))) s.prendre(null);
      return true;
    }
    case 'materiau': {
      const lieu = pieceSous(etat, p);
      if (!lieu) return false;
      const { maison, piece } = lieu;
      s.appliquer(m.source === 'toit' ? changerToit(etat, maison.id, m.id) : m.source === 'sol' ? changerSol(etat, maison.id, piece.id, m.id) : changerMur(etat, maison.id, piece.id, m.id), false);
      return true;
    }
    case 'ouverture': {
      const deja = quoiSous(etat, p, { tolerance: s.camera.metres(22), genres: ['ouverture'] })[0];
      if (deja || !murSous(etat, p, rayonMur(s))) return false;
    }
  }
  const g = poseur(s, m);
  g.bouger(ecran);
  g.finir();
  return true;
}
