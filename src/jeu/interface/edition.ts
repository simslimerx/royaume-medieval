import { ficheExterieur } from '../../donnees/exterieur';
import { MEUBLES } from '../../donnees/meubles';
import { changerExterieur, changerMeuble, changerPortail, changerTrace, contourMur, distanceMur, glisserPortail, MODELES_PORTAIL } from '../../modele';
import type { Vec } from '../../rendu/contrat';
import { essaiDeplacer } from './outils/deplacer';
import { estAccroche, estMural } from './outils/mural';
import { essaiCoin, essaiPan } from './outils/poignees';
import { estEnSerie } from './outils/poser';
import { angleDe, appliquerRotation } from './outils/tourner';
import type { EnSerie } from './outils/types';
import { portailDe, seTourne } from './selection';
import type { Session } from './session';

/** Changements sur la chose choisie ou en main, communs aux boutons, au clavier et à la molette. */

export const QUART = Math.PI / 2;

/** Noms des modèles d'un objet qui reste en main. */
export const modelesDe = (m: EnSerie): readonly string[] => (m.genre === 'meuble' ? (MEUBLES[m.type]?.modeles ?? []) : (ficheExterieur(m.type)?.modeles.map((x) => x.nom) ?? []));

/** Tourne la chose choisie ; avec un objet en main, tourne le dernier posé et les suivants. Faux si rien ne tourne. */
export function tournerDe(s: Session, delta: number): boolean {
  const { etat } = s.partie;
  const c = s.selection.cible;
  const { main } = s;
  if (main ? estEnSerie(main) && estMural(main) : c && estAccroche(etat, c)) {
    s.avis('Cet objet est accroché au mur : il ne tourne pas.', 'limite');
    return true;
  }
  const pose = !!c && seTourne(etat, c);
  if (main?.genre === 'copie') {
    if (!seTourne(etat, main.de)) return false;
    s.main = { ...main, angle: (main.angle ?? 0) + delta };
    s.version++;
    return true;
  }
  if (main?.genre === 'haut') {
    if (main.quoi !== 'liaison') return false;
    s.main = { ...main, angle: (main.angle ?? 0) + delta };
    s.version++;
    return true;
  }
  if (main) {
    if (main.genre !== 'meuble' && main.genre !== 'exterieur') return false;
    const angle = (pose ? angleDe(etat, c) : (main.angle ?? 0)) + delta;
    if (pose) s.appliquer(appliquerRotation(etat, c, angleDe(etat, c), delta));
    else if (!s.placement) s.avis('Les prochains seront tournés.');
    s.main = { ...main, angle };
    s.version++;
    return true;
  }
  if (c && !pose && c.genre === 'piece') s.avis('Cette pièce est collée à d’autres : le bouton Tourner fait tourner toute la maison.');
  if (!pose) return false;
  const r = appliquerRotation(etat, c, angleDe(etat, c), delta);
  // Un bouton tourne en entier ou pas du tout : l'arrêt en chemin n'a de sens que sous le doigt.
  if (r.ok && r.bloque) {
    const maison = c.genre === 'maison' || c.genre === 'piece';
    const raison = maison && /terrain/.test(r.avis ?? '') ? 'La maison sortirait du terrain.' : (r.avis ?? 'Il n’y a pas la place de tourner.');
    s.appliquer({ ok: false, raison });
    return true;
  }
  return s.appliquer(r);
}

/** Modèle suivant (`sens` 1) ou précédent (-1) de la chose choisie ou en main. Faux si elle n'en a pas. */
export function changerModele(s: Session, sens: 1 | -1): boolean {
  const autre = (n: number, m: number): number => (m + sens + n) % n;
  if (s.main) {
    if (!estEnSerie(s.main)) return false;
    const n = modelesDe(s.main).length;
    if (n < 2) return false;
    s.main = { ...s.main, modele: autre(n, s.main.modele), fixe: true };
    s.version++;
    return true;
  }
  const { etat } = s.partie;
  const c = s.selection.cible;
  if (c?.genre === 'meuble') {
    const m = etat.meubles.find((x) => x.id === c.meubleId);
    const n = MEUBLES[m?.type ?? '']?.modeles.length ?? 0;
    return !!m && n > 1 && s.appliquer(changerMeuble(etat, m.id, { modele: autre(n, m.modele) }));
  }
  if (c?.genre === 'exterieur') {
    const e = etat.exterieurs.find((x) => x.id === c.exterieurId);
    const n = ficheExterieur(e?.type ?? '')?.modeles.length ?? 0;
    return !!e && n > 1 && s.appliquer(changerExterieur(etat, e.id, { modele: autre(n, e.modele) }));
  }
  const portail = portailDe(etat, s.selection.portail);
  if (portail) return s.appliquer(changerPortail(etat, portail.portail.id, { modele: autre(MODELES_PORTAIL, portail.portail.modele) }), false);
  if (c?.genre === 'trace') {
    const t = etat.traces.find((x) => x.id === c.traceId);
    const n = ficheExterieur(t?.type ?? '')?.modeles.length ?? 0;
    return !!t && n > 1 && s.appliquer(changerTrace(etat, t.id, { modele: autre(n, t.modele) }));
  }
  return false;
}

/** Déplace la chose choisie de `d` mètres, sans aimant : c'est le réglage fin. */
export function decalerDe(s: Session, d: Vec): boolean {
  const { partie } = s.selection;
  if (partie) {
    const { etat } = s.partie;
    const p = contourMur(etat, partie)?.points[0];
    if (!p) return false;
    const vers = { x: p.x + d.x, y: p.y + d.y };
    const { r } = partie.genre === 'coin' ? essaiCoin(s, etat, partie, vers, false) : essaiPan(s, etat, partie, distanceMur(etat, partie.maisonId, partie.murId, vers), false);
    return s.appliquer(r, false);
  }
  const portail = portailDe(s.partie.etat, s.selection.portail);
  if (portail) {
    const { a, b } = portail;
    return s.appliquer(glisserPortail(s.partie.etat, portail.portail.id, { x: (a.x + b.x) / 2 + d.x, y: (a.y + b.y) / 2 + d.y }), false);
  }
  const c = s.selection.cible;
  const e = c && essaiDeplacer(s, s.partie.etat, c, d, false);
  return !!e && s.appliquer(e.r);
}
