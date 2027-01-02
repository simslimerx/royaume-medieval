import { battantSous, contourMaison, maisonDe, memeCible, mursSous, pieceSous, portailSous, quoiSous, texteDe } from '../../../modele';
import { distancePolygone } from '../../../modele/geometrie';
import type { Vec } from '../../../rendu/contrat';
import type { Cible } from '../../contrat';
import { aSesOuvertures, pourDessin } from '../lectures';
import type { Session } from '../session';
import { aPlat } from './emprise';
import type { Outil } from './types';

/**
 * Regarder : on visite, rien ne se modifie ni ne se choisit. Toucher une porte, un portail ou des volets les ouvre ou les ferme ; toucher
 * le reste de la maison ouvre ou referme son toit. Dans une maison
 * ouverte, un meuble ne répond pas : c'est le sol libre (tapis compris) ou un mur qui referme.
 * Agir garde ces touchers, sauf un : dans une maison ouverte, seuls les murs referment, car toucher le sol y envoie le personnage du
 * joueur (`promeneur.ts`). Arbres, rochers et buissons y ouvrent leur petite carte (`../recolte.ts`).
 */

/** Pancarte sous le doigt : on veut lire son texte. */
function pancarteSous(s: Session, p: Vec, portee: number): Cible | null {
  const { etat } = s.partie;
  return quoiSous(etat, p, { tolerance: s.camera.metres(portee), genres: ['exterieur', 'trace'] }).find((c) => !!texteDe(etat, c)) ?? null;
}

/** Maison dont ce toucher ouvrirait ou refermerait le toit, ou null. */
export function maisonAVisiter(s: Session, p: Vec): string | null {
  const { etat } = s.partie;
  const dedans = pieceSous(etat, p);
  if (dedans) {
    const { id } = dedans.maison;
    if (!s.toits.has(id)) return id;
    // Le personnage peut marcher sur ce sol : ce sont les murs qui referment.
    if (s.outil === 'agir') return mursSous(etat, p, { tolerance: s.camera.metres(12), maisonId: id }).length ? id : null;
    const meuble = quoiSous(etat, p, { tolerance: 0, genres: ['meuble'] }).some((c) => c.genre === 'meuble' && !aPlat(etat.meubles.find((m) => m.id === c.meubleId)?.type ?? ''));
    return meuble ? null : id;
  }
  // Un peu à côté du mur : l'épaisseur d'un doigt.
  const portee = s.camera.metres(12);
  const [c] = quoiSous(etat, p, { tolerance: portee, genres: ['maison'] });
  const m = c?.genre === 'maison' ? maisonDe(etat, c.maisonId) : null;
  return m && contourMaison(m).some((k) => distancePolygone(k, p) <= portee) ? m.id : null;
}

/** En deçà (px par mètre), une porte d'un mètre est trop petite pour un doigt : le toucher va au toit. */
export const ECHELLE_PORTE = 16;
/** Porte, ou fenêtre à volets, sous le doigt ; celles du dehors répondent aussi sous un toit fermé. */
export const battantEn = (s: Session, p: Vec): Extract<Cible, { genre: 'ouverture' }> | null => {
  if (s.camera.vue.echelle < ECHELLE_PORTE) return null;
  // Ce qui tient debout : la porte d'une maison ou d'une rallonge en chantier n'est encore qu'un trait. Le doigt y parle du chantier.
  const etat = pourDessin(s.partie.etat);
  const c = battantSous(etat, p, { tolerance: s.camera.metres(16), toitsOuverts: [...s.toits] });
  const h = c && etat.maisons.find((x) => x.id === c.maisonId);
  const o = h?.ouvertures.find((x) => x.id === c!.ouvertureId);
  return h && o && aSesOuvertures(etat, h, o.type === 'porte' ? 'porte' : 'fenetre') ? c : null;
};

/** Portail d'une clôture sous le doigt : il s'ouvre et se ferme comme une porte. */
export const portailEn = (s: Session, p: Vec): { portailId: string; traceId: string } | null =>
  s.camera.vue.echelle < ECHELLE_PORTE ? null : portailSous(s.partie.etat, p, s.camera.metres(16));

export const regarder: Outil = {
  viser(s, ecran) {
    const p = s.camera.versMonde(ecran);
    const battant = battantEn(s, p);
    if (battant) return battant;
    const portail = portailEn(s, p);
    if (portail) return { genre: 'trace', traceId: portail.traceId };
    const id = maisonAVisiter(s, p);
    return id ? { genre: 'maison', maisonId: id } : pancarteSous(s, p, 14);
  },
  toucher(s, ecran) {
    const p = s.camera.versMonde(ecran);
    // Une enseigne accrochée à la façade se lit avant d'ouvrir la maison.
    const battant = battantEn(s, p);
    const portail = battant ? null : portailEn(s, p);
    const pancarte = pancarteSous(s, p, 6) ?? (battant || portail || maisonAVisiter(s, p) ? null : pancarteSous(s, p, 22));
    if (pancarte) {
      s.lue = s.lue && memeCible(s.lue, pancarte) ? null : pancarte;
      return;
    }
    s.lue = null;
    if (battant) return s.basculerPorte(battant.ouvertureId);
    if (portail) return s.basculerPorte(portail.portailId);
    const id = maisonAVisiter(s, p);
    if (id) s.basculerToitDe(id);
  },
  saisir: () => null,
};
