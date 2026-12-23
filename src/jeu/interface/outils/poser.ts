import { ficheExterieur } from '../../../donnees/exterieur';
import { MEUBLES } from '../../../donnees/meubles';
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
import { dansLeTerrain, verifierEmprise } from './emprise';
import { cadreMeuble } from './poignees';
import { Suivi } from './suivi';
import type { EnSerie, Essai, GesteOutil, Main } from './types';

/** Tout ce qu'on pose avec un objet « en main » : d'un toucher, ou en glissant jusqu'à la bonne place. */

const rayonMur = (s: Session): number => Math.min(1.2, Math.max(0.35, s.camera.metres(30)));

/** Angle d'un objet qui s'adosse à un mur, dos contre lui, ou 0. */
function angleAdosse(etat: EtatJeu, type: string, p: Vec): number {
  const f = ficheMobilier(type);
  if (!f || f.mode !== 'pose' || !f.contreMur) return 0;
  const m = murSous(etat, p, 2);
  return m && m.distance > 1e-3 ? Math.atan2(m.point.x - p.x, p.y - m.point.y) : 0;
}

/** L'objet reste en main, avec un autre modèle si le joueur n'en a pas choisi un. Une pancarte, elle, attend son texte. */
function apresPose(s: Session, m: Main): void {
  const c = s.selection.cible;
  if (c && porteUnTexte(s.partie.etat, c)) return s.ecrire(c);
  if (estEnSerie(m) && !m.fixe) s.main = { ...m, modele: (m.modele + 1) % nombreDeModeles(m) };
  s.version++;
}
export const estEnSerie = (m: Main | null): m is EnSerie => m?.genre === 'meuble' || m?.genre === 'exterieur' || m?.genre === 'trace';
const nombreDeModeles = (m: EnSerie): number => Math.max(1, (m.genre === 'meuble' ? MEUBLES[m.type]?.modeles : ficheExterieur(m.type)?.modeles)?.length ?? 1);

/** Le doigt est-il sur la chose qu'on vient de poser ? Un arbre se prend par le pied : sa couronne laisse planter à côté. */
function surPosee(s: Session, ecran: Vec): boolean {
  const { cible } = s.selection;
  if (!cible) return false;
  const { etat } = s.partie;
  const p = s.camera.versMonde(ecran);
  if (cible.genre === 'exterieur') {
    const e = etat.exterieurs.find((x) => x.id === cible.exterieurId);
    return !!e && Math.hypot(e.x - p.x, e.y - p.y) <= Math.max(0.35, s.camera.metres(16));
  }
  return quoiSous(etat, p, { tolerance: s.camera.metres(cible.genre === 'ouverture' ? 30 : 18), genres: [cible.genre], preferer: cible }).some((c) => memeCible(c, cible));
}

type Posable = Exclude<Main, { genre: 'materiau' | 'coin' }>;

function essai(s: Session, base: EtatJeu, m: Posable, p: Vec): Essai | null {
  switch (m.genre) {
    case 'trace':
      return null;
    case 'meuble': {
      const a = aimanterMeuble(base, m, p, m.angle ?? 0, { aimant: s.aimant, distance: 0.4 });
      const t = tailleMeuble(m);
      return { r: poserMeuble(base, { type: m.type, modele: m.modele, point: a.point, angle: a.angle }), aimants: a.aimants, fantomes: [cadreMeuble(p, t.l, t.h, a.angle)] };
    }
    case 'exterieur': {
      const f = ficheExterieur(m.type);
      const fantomes = [polygoneRegulier(p.x, p.y, f?.mode === 'pose' ? Math.min(f.rayon, 1) : 0.5, 20)];
      // Une enseigne ou une lanterne se vise sur le mur même ; le reste, touché dans une maison, n'a rien à y faire.
      const mural = ficheMobilier(m.type);
      if (pieceSous(base, p) && !(mural?.mode === 'pose' && mural.contreMur)) return { r: { ok: false, raison: f?.categorie === 'arbre' ? 'Un arbre se plante dehors, pas dans une maison.' : 'Cet objet se pose dehors, pas dans une maison.' }, fantomes };
      const angle = angleAdosse(base, m.type, p) || (m.angle ?? 0);
      const r = verifierEmprise(base, poserExterieur(base, { type: m.type, modele: m.modele, point: dansLeTerrain(base, { type: m.type, ...p, angle }), angle }));
      return { r, fantomes };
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
      if (m.genre === 'plan') {
        s.prendre(null);
        return s.passerEnMaison();
      }
      apresPose(s, m);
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
    if (r) apresPose(s, m);
  } });
}

/** Geste pour l'objet en main quand le doigt glisse ; null : la carte bouge. */
export function gestePoser(s: Session, m: Main, depart: Vec): GesteOutil | null {
  // Ce qu'on vient de poser s'ajuste tout de suite, sans lâcher l'objet.
  if (surPosee(s, depart)) return deplacer(s, s.selection.cible!, depart);
  if (m.genre === 'trace') return traceur(s, m, depart);
  if (m.genre === 'ouverture') return murSous(s.partie.etat, s.camera.versMonde(depart), rayonMur(s)) ? poseur(s, m) : null;
  if (m.genre === 'coin' || m.genre === 'materiau') return null;
  return poseur(s, m);
}

/** Toucher la carte avec un objet en main. Renvoie faux si le toucher n'était pas pour lui. */
export function toucherAvec(s: Session, m: Main, ecran: Vec): boolean {
  const { etat } = s.partie;
  const p = s.camera.versMonde(ecran);
  if (estEnSerie(m) && surPosee(s, ecran)) {
    const c = s.selection.cible;
    s.prendre(null);
    s.selection.choisir(c);
    return true;
  }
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
