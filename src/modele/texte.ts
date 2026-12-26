import { ficheExterieur } from '../donnees/exterieur';
import { type Cible, type EtatJeu, type ExterieurPose, LONGUEUR_TEXTE_MAX, type TracePose } from '../jeu/contrat';
import { INTROUVABLE, type ResultatDetaille, echec, surPlace } from './resultat';

/** Écrire sur une pancarte ou une banderole. C'est le texte du joueur : on le nettoie, on ne le juge pas. */

/** Un tracé qui peut porter un texte (banderole). */
export interface TraceEcrite extends TracePose {
  texte?: string;
}

export const PAS_DE_TEXTE = 'On ne peut pas écrire sur cet objet.';

/** Longueur permise pour ce type d'objet, ou 0 s'il ne porte pas de texte. */
export function longueurTexte(type: string): number {
  // Lecture tolérante : `texteLibre` n'est déclaré que sur certaines fiches.
  const libre = (ficheExterieur(type) as { texteLibre?: { longueurMax?: unknown } } | undefined)?.texteLibre;
  if (!libre) return 0;
  const max = libre.longueurMax;
  return typeof max === 'number' && max > 0 ? Math.min(LONGUEUR_TEXTE_MAX, Math.floor(max)) : LONGUEUR_TEXTE_MAX;
}

/** Découpe en caractères tels qu'on les voit : un accent ou un émoji composé reste entier. */
function* caracteres(texte: string): Iterable<string> {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    for (const { segment } of new Intl.Segmenter('fr', { granularity: 'grapheme' }).segment(texte)) yield segment;
    return;
  }
  // Vieux navigateurs : accents, variantes, teintes de peau et émojis joints restent collés à ce qui précède.
  yield* texte.match(/\P{M}[\p{M}\u{1F3FB}-\u{1F3FF}]*(?:\u200D\P{M}[\p{M}\u{1F3FB}-\u{1F3FF}]*)*/gu) ?? [];
}

/** Blancs, retours à la ligne, caractères de contrôle, moitiés de caractère, marques invisibles et de sens de lecture. */
const A_REMPLACER = /[\s\p{Cc}\p{Cs}\u200B\u200E\u200F\u202A-\u202E\u2060\u2066-\u2069]+/gu;

/** Texte sur une ligne, sans blancs inutiles, long de `max` au plus (`String.length`, comme le `maxlength` d'un champ). */
export function nettoyerTexte(brut: string, max = LONGUEUR_TEXTE_MAX): string {
  const net = brut.normalize('NFC').replace(A_REMPLACER, ' ').trim();
  if (net.length <= max) return net;
  let res = '';
  for (const c of caracteres(net)) {
    if (res.length + c.length > max) break;
    res += c;
  }
  return res.trimEnd();
}

/** Texte à ranger dans un nouvel objet de ce type : `{}` s'il est vide ou si l'objet n'en porte pas. */
export function champTexte(type: string, brut: unknown): { texte?: string } {
  const max = longueurTexte(type);
  const texte = max && typeof brut === 'string' ? nettoyerTexte(brut, max) : '';
  return texte ? { texte } : {};
}

/** À la pose : a-t-on demandé d'écrire sur un objet qui ne le permet pas ? */
export const texteRefuse = (type: string, texte: string | undefined): boolean => !!texte && !!nettoyerTexte(texte) && !longueurTexte(type);

function chercher(etat: EtatJeu, cible: Cible): ExterieurPose | TraceEcrite | undefined {
  if (cible.genre === 'exterieur') return etat.exterieurs.find((e) => e.id === cible.exterieurId);
  return cible.genre === 'trace' ? etat.traces.find((t) => t.id === cible.traceId) : undefined;
}

/** Peut-on écrire sur cette chose ? */
export function porteUnTexte(etat: EtatJeu, cible: Cible): boolean {
  const o = chercher(etat, cible);
  return !!o && longueurTexte(o.type) > 0;
}

/** Texte écrit sur cette chose, ou `undefined`. */
export const texteDe = (etat: EtatJeu, cible: Cible): string | undefined => chercher(etat, cible)?.texte;

/** Écrit sur une pancarte ou une banderole. Un texte vide l'efface. */
export function changerTexte(etat: EtatJeu, cible: Cible, texte: string): ResultatDetaille {
  if (cible.genre !== 'exterieur' && cible.genre !== 'trace') return echec(PAS_DE_TEXTE);
  const o = chercher(etat, cible);
  if (!o) return echec(INTROUVABLE[cible.genre]);
  if (!longueurTexte(o.type)) return echec(PAS_DE_TEXTE);
  const champ = champTexte(o.type, texte);
  if (champ.texte === o.texte) return surPlace(etat, cible);
  const ecrire = <T extends { id: string; texte?: string }>(x: T): T => {
    if (x.id !== o.id) return x;
    const { texte: _ancien, ...nu } = x;
    return { ...nu, ...champ } as T;
  };
  const suite = cible.genre === 'exterieur' ? { exterieurs: etat.exterieurs.map(ecrire) } : { traces: etat.traces.map((t) => ecrire<TraceEcrite>(t)) };
  return { ok: true, etat: { ...etat, ...suite }, cible };
}
