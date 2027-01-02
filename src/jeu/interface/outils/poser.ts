import { demeureSous } from '../mine';
import { refuserCreux } from '../creux';
import { meublerDemeure, ressortirMeuble, versLEau } from '../lectures';
import { ficheExterieur } from '../../../donnees/exterieur';
import { MEUBLES } from '../../../donnees/meubles';
import {
  type ResultatDetaille, aimanterContours, aimanterMeuble, changerMateriauMur, dupliquerExterieur, dupliquerMaison, dupliquerMeuble, dupliquerTrace, changerMur, changerToit, contoursPlan, empriseObjet, lieuSous, memeCible, mursSous, pieceSous, porteUnTexte, poserExterieur, poserMeuble, poserOuvertureAuPoint, poserPlan,
  quoiSous, tailleMeuble,
} from '../../../modele';
import type { Vec } from '../../../rendu/contrat';
import { polygoneRegulier } from '../../../rendu/formes';
import type { EtatJeu } from '../../contrat';
import type { Session } from '../session';
import { pieceToutePrete } from '../caravane';
import { planComplet } from '../devis';
import { gesteSol, toucherSol } from './brosse';
import { decales, deplacer, essaiDeplacer } from './deplacer';
import { angleDe, appliquerRotation } from './tourner';
import { type Choisie, enChoisie } from '../selection';
import { estMural } from './mural';
import { apresHaut, essaiHaut } from '../construire/hauts';
import { cadreMeuble } from './poignees';
import { Suivi } from './suivi';
import { enChaine } from './tracer';
import type { EnSerie, Essai, GesteOutil, Main } from './types';

/** Tout ce qu'on pose avec un objet « en main » : d'un toucher, ou en glissant jusqu'à la bonne place. */

const rayonMur = (s: Session): number => Math.min(1.2, Math.max(0.35, s.camera.metres(30)));

/** L'objet reste en main, avec un autre modèle si le joueur n'en a pas choisi un. Une pancarte, elle, attend son texte. */
function apresPose(s: Session, m: Main, base: EtatJeu): void {
  const c = s.selection.cible;
  // Il sort de la réserve : il n'y en a qu'un, on ne continue pas avec un neuf.
  if (m.genre === 'meuble' && m.reserve !== undefined) {
    s.main = null;
    if (s.vit) s.avis('On va le chercher et le mettre à sa place.');
    s.version++;
    return;
  }
  // Le lit de la caravane : il n'y en a qu'un, on ne continue pas avec un lit à fabriquer.
  if (s.vit && m.genre === 'meuble' && pieceToutePrete(base, 'meuble', m.type)) {
    s.main = null;
    s.avis('Ton lit sortira tout monté de la caravane.');
    s.version++;
    return;
  }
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

export type Posable = Exclude<Main, { genre: 'materiau' | 'mur' | 'sol' | 'trace' | 'pont' }>;

/** Ce que l'on dit du moulin à eau pendant qu'on le pose ou qu'on le pousse. */
export const ROUE = { oui: 'La roue est dans l’eau.', non: 'La roue ne touche pas l’eau : approche le moulin d’une rivière ou d’un canal, il se tournera tout seul.' } as const;
function essai(s: Session, base: EtatJeu, m: Posable, p: Vec): Essai | null {
  switch (m.genre) {
    case 'copie': return essaiCopie(s, base, m, p);
    case 'meuble': {
      const a = aimanterMeuble(base, m, p, m.angle ?? 0, { aimant: s.aimant, distance: 0.4 });
      const t = tailleMeuble(m);
      return { r: m.reserve !== undefined ? sortir(base, m.reserve, m.type, a) : meubler(base, { type: m.type, modele: m.modele, point: a.point, angle: a.angle }), aimants: a.aimants, fantomes: [cadreMeuble(p, t.l, t.h, a.angle)] };
    }
    case 'exterieur': {
      const f = ficheExterieur(m.type);
      const angle = m.angle ?? 0;
      const fantomes = [empriseObjet({ type: m.type, ...p, angle }) ?? polygoneRegulier(p.x, p.y, f?.mode === 'pose' ? Math.min(f.rayon, 1) : 0.5, 20)];
      // Une enseigne ou une lanterne se vise sur le mur même ; le reste, touché dans une maison, n'a rien à y faire. Une halle, elle, est ouverte.
      const ou = estMural(m) ? 'dehors' : lieuSous(base, p);
      if (ou === 'halle' && f?.categorie === 'arbre') return { r: { ok: false, raison: 'Un arbre ne pousse pas sous un toit.' }, fantomes };
      if (ou === 'dedans') return { r: { ok: false, raison: f?.categorie === 'arbre' ? 'Un arbre se plante dehors, pas dans une maison.' : 'Cet objet se pose dehors, pas dans une maison.' }, fantomes };
      // La roue du moulin se tourne toute seule vers l'eau, si elle est à portée.
      const eau = versLEau(base, m.type, p, angle, (point, a) => refuserCreux(base, poserExterieur(base, { type: m.type, modele: m.modele, point, angle: a })).ok);
      const r = poserExterieur(base, { type: m.type, modele: m.modele, point: eau?.point ?? p, angle: eau?.angle ?? angle });
      // La pancarte d'un lieu, posée depuis son petit menu : trop loin de lui, elle ne se pose pas.
      const loin = r.ok ? s.nommer.refus(base, m.type, p) : null;
      if (loin) return { r: { ok: false, raison: loin }, fantomes };
      return { r: m.type === 'moulin_eau' && r.ok ? { ...r, avis: eau ? ROUE.oui : ROUE.non } : r, fantomes };
    }
    case 'haut': return essaiHaut(s, base, m, p);
    case 'ouverture':
      return { r: poserOuvertureAuPoint(base, m.type, p, rayonMur(s), undefined, m.libre ? undefined : m.style, m.libre) };
    case 'plan': {
      const c = contoursPlan(m.plan, p);
      const { d, aimants } = aimanterContours(base, c, { x: 0, y: 0 }, s.optionsAimant());
      return { r: poserPlan(base, planComplet(s, m.plan), { x: p.x + d.x, y: p.y + d.y }), aimants, fantomes: c };
    }
  }
}

/** Le milieu de ce que la chose couvre, murs libres compris (m). */
export function milieuDe(s: Session, etat: EtatJeu, c: Choisie): Vec | null {
  const b = s.boiteDe(c, etat);
  return b && { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
}
/** La même chose, à côté d'elle (`d` absent) ou décalée de `d`. */
export function dupliquer(etat: EtatJeu, c: Choisie, d?: Vec): ResultatDetaille {
  switch (c.genre) {
    case 'meuble': return dupliquerMeuble(etat, c.meubleId, d);
    case 'exterieur': return dupliquerExterieur(etat, c.exterieurId, d);
    case 'trace': return dupliquerTrace(etat, c.traceId, d);
    case 'maison': case 'piece': return dupliquerMaison(etat, c.maisonId, d);
    case 'ouverture': return { ok: false, raison: 'Une porte ne se copie pas.' };
  }
}
/** Ce qui vient de naître. Des murs libres se rendent par leur identifiant, pas par une cible. */
export function nouvelle(r: ResultatDetaille & { maisonId?: string }): Choisie | null {
  return !r.ok ? null : r.cible ? enChoisie(r.cible) : r.maisonId !== undefined ? { genre: 'maison', maisonId: r.maisonId } : null;
}
/** La chose naît là où l'on vise, tournée comme on l'a voulu, puis l'aimant la redresse. Tout se fait sur un état à côté : la partie n'en sait rien. */
function essaiCopie(s: Session, base: EtatJeu, m: Extract<Main, { genre: 'copie' }>, p: Vec): Essai | null {
  const milieu = milieuDe(s, base, m.de);
  if (!milieu) return null;
  const d = { x: p.x - milieu.x, y: p.y - milieu.y };
  const fantomes = decales(base, m.de, d);
  let r = dupliquer(base, m.de, d);
  const c = nouvelle(r);
  if (r.ok && c && m.angle) {
    r = appliquerRotation(r.etat, c, angleDe(r.etat, c), m.angle);
    if (r.ok && r.bloque) r = { ok: false, raison: 'Pas la place de la tourner ici.' };
  }
  if (!r.ok || !c) return { r, fantomes };
  if (!s.aimant) return { r: { ...r, cible: c }, fantomes };
  const a = essaiDeplacer(s, r.etat, c, { x: 0, y: 0 }, true);
  return a?.r.ok && !a.r.bloque ? { ...a, r: { ...a.r, cible: c }, fantomes } : { r: { ...r, cible: c }, fantomes };
}

/** Une demeure creusée dans la roche se meuble comme une maison, mais ce sont ses propres règles qui le disent. */
function meubler(base: EtatJeu, x: Omit<Parameters<typeof poserMeuble>[1], 'range'>): ReturnType<typeof poserMeuble> {
  return demeureSous(base, x.point) ? meublerDemeure(base, x) : poserMeuble(base, x);
}

/** Un meuble déjà fait quitte la réserve : ni devis, ni ouvrage. */
const sortir = (base: EtatJeu, reserve: string, type: string, { point, angle }: { point: Vec; angle: number }): ReturnType<typeof poserMeuble> => (demeureSous(base, point) ? meublerDemeure(base, { type, point, angle, reserve }) : ressortirMeuble(base, reserve, point, angle));

export function poseur(s: Session, m: Posable): Suivi {
  const base = s.partie.etat;
  return new Suivi(s, base, (doigt) => essai(s, base, m, s.camera.versMonde(doigt)), {
    creation: true,
    apres(r) {
      if (!r) return;
      // La copie est faite : elle reste choisie.
      if (m.genre === 'copie') return s.prendre(null);
      if (m.genre === 'haut') return apresHaut(s, m, r.cible && 'maisonId' in r.cible ? r.cible.maisonId : undefined);
      if (m.genre === 'plan') {
        s.prendre(null);
        return s.passerEnMaison();
      }
      apresPose(s, m, base);
    },
  });
}

/** Y a-t-il un mur à portée du doigt, de maison ou d'enclos ? */
const surUnMur = (s: Session, p: Vec): boolean => mursSous(s.partie.etat, p, { tolerance: rayonMur(s) }).length > 0;

/** Geste pour l'objet en main quand le doigt glisse ; null : la carte bouge. */
export function gestePoser(s: Session, m: Main, depart: Vec): GesteOutil | null {
  if (m.genre === 'sol') return gesteSol(s, depart);
  if (enChaine(m)) return s.trace.geste(depart);
  if (m.genre === 'pont') return s.pont?.geste(depart) ?? null;
  if (s.placement) return s.placement.geste(depart, s.duTiroirAuDoigt);
  // Ce qu'on vient de poser s'ajuste tout de suite, sans lâcher l'objet.
  if (surPosee(s, depart)) return deplacer(s, s.selection.cible!, depart);
  if (m.genre === 'ouverture') return surUnMur(s, s.camera.versMonde(depart)) ? poseur(s, m) : null;
  if (m.genre === 'materiau') return null;
  return poseur(s, m);
}

/** Toucher la carte avec un objet en main. Renvoie faux si le toucher n'était pas pour lui. */
export function toucherAvec(s: Session, m: Main, ecran: Vec): boolean {
  const { etat } = s.partie;
  const p = s.camera.versMonde(ecran);
  if (m.genre === 'sol') {
    toucherSol(s, ecran);
    return true;
  }
  if (enChaine(m)) {
    s.trace.toucher(ecran);
    return true;
  }
  if (m.genre === 'pont') {
    s.pont?.toucher(p);
    return true;
  }
  if (s.placement) {
    s.placement.viser(p);
    return true;
  }
  if (estEnSerie(m) && surPosee(s, ecran)) {
    const c = s.selection.cible;
    s.prendre(null);
    s.selection.choisir(c);
    return true;
  }
  switch (m.genre) {
    case 'materiau': {
      const lieu = pieceSous(etat, p);
      if (!lieu) {
        const [t] = m.source === 'mur' ? mursSous(etat, p, { tolerance: s.camera.metres(22) }) : [];
        if (t?.genre !== 'pan') return false;
        s.appliquer(changerMateriauMur(etat, t.maisonId, m.id, t.murId), false);
        return true;
      }
      const { maison, piece } = lieu;
      s.appliquer(m.source === 'toit' ? changerToit(etat, maison.id, m.id) : changerMur(etat, maison.id, piece.id, m.id), false);
      return true;
    }
    case 'ouverture': {
      const deja = mursSous(etat, p, { tolerance: s.camera.metres(22) })[0]?.genre === 'ouverture';
      if (deja || !surUnMur(s, p)) return false;
    }
  }
  const g = poseur(s, m);
  g.bouger(ecran);
  g.finir();
  return true;
}
