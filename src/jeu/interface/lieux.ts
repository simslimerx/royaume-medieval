import { texteLibreDe } from '../../donnees/mobilier';
import { versMonde } from '../../modele/geometrie';
import { contourCible, contourMaison, pieceSous, porteUnNom } from '../../modele';
import type { Vec } from '../../rendu/contrat';
import type { Affichage, EtatJeu, ExterieurPose } from '../contrat';
import type { CibleAgir, Fiche, LigneFiche } from './fiches';
import { LETTRES_NOM, type Lieu, allerA, chantierDe, cleMaison, essayerNom, habitants, lieuDe, lieuDeLaPancarte, lieuxDe, nomDonne, nomSurPlace, pancarteDuLieu, regionEnclos, sorteDuLieu } from './lectures';
import { tourDesCases } from '../moteur/limites';

/**
 * « Pas de pancarte, pas de nom », dans les petits menus (chapitre 6). Une fiche (`fiches.ts`) dit ce que l'on peut faire d'une chose ; ici, on y ajoute, quand cette chose est
 * un lieu que l'on nomme, ce qui se lit en haut :
 *   sans pancarte : rien, et « Poser une pancarte » en première ligne ; une pancarte : « Halle » et la plume ; un nom : le nom, et « Halle » en petit dessous.
 * Sans élément de page.
 */
export interface LieuFiche {
  cle: string;
  /** Pas de pancarte : le petit menu n'a pas d'en-tête. */
  sans: boolean;
}

const pancarteTouchee = (etat: EtatJeu, c: CibleAgir): ExterieurPose | undefined => {
  if (!('chose' in c) || c.chose.genre !== 'exterieur') return undefined;
  const { exterieurId } = c.chose;
  const e = etat.exterieurs.find((x) => x.id === exterieurId);
  return e && porteUnNom(e.type) ? e : undefined;
};
/** La zone commune où est ce point. */
export const zoneSous = (etat: EtatJeu, p: Vec): Lieu | undefined => {
  const z = etat.simulation?.familles?.village?.zones?.find((q) => p.x >= q.x && p.x < q.x + q.l && p.y >= q.y && p.y < q.y + q.h);
  return z && lieuDe(etat, `zone/${z.id}`);
};
/** Le lieu dont parle cette cible ; undefined : ce n'en est pas un, ou il se bâtit encore. */
export function lieuDeLaCible(etat: EtatJeu, c: CibleAgir): Lieu | undefined {
  if ('maisonId' in c) return chantierDe(etat, c.maisonId) ? undefined : lieuDe(etat, cleMaison(c.maisonId));
  const objet = 'exterieurId' in c ? c.exterieurId : 'chose' in c && c.chose.genre === 'exterieur' ? c.chose.exterieurId : undefined;
  if (objet !== undefined) return chantierDe(etat, objet) ? undefined : lieuDe(etat, `objet/${objet}`);
  if ('enclosId' in c) return c.garder ? undefined : lieuDe(etat, `enclos/${c.enclosId}`);
  if ('parcelleId' in c) return lieuDe(etat, `champ/${c.parcelleId}`);
  return 'point' in c ? zoneSous(etat, c.point) : undefined;
}
/** Ce que l'on ouvre pour parler de ce lieu. */
export function cibleDuLieu(l: Lieu): CibleAgir {
  switch (l.genre) {
    case 'maison': case 'halle': return { maisonId: l.id };
    case 'atelier': return { exterieurId: l.id };
    case 'enclos': return { enclosId: l.id };
    case 'champ': return { parcelleId: l.id };
    case 'zone': return { point: { x: l.x, y: l.y } };
  }
}
/** « Herbe », « Sous-bois » : le sol d'une zone commune répond en son nom ; un collet, un canal, la rive gardent le leur. */
const SOLS_DE_ZONE = /^(Herbe|Sous-bois|Marais)$/;
/** Où est cet objet, en petit sous son titre : « La Place du Puits », « Halle ». */
function ouEst(etat: EtatJeu, c: CibleAgir): string[] {
  if (!('exterieurId' in c)) return [];
  const e = etat.exterieurs.find((x) => x.id === c.exterieurId);
  if (!e) return [];
  const maison = pieceSous(etat, e)?.maison.id;
  const chez = (maison === undefined ? undefined : lieuDe(etat, cleMaison(maison))) ?? zoneSous(etat, e);
  return chez ? [nomSurPlace(etat, chez.cle)] : [];
}

const POSER: Omit<LigneFiche, 'detail' | 'sous'> = { id: 'pancarte', nom: 'Poser une pancarte', bouton: 'Poser', sorte: 'proposee', geste: 'pancarte', suite: true };
/** La fiche de cette chose, avec ce qu'elle dit de son lieu. `f` : celle que le jeu donnerait ; null dans une zone commune où il n'y a rien à cueillir. */
export function avecLieu(etat: EtatJeu, c: CibleAgir, f: Fiche | null): Fiche | null {
  const p = pancarteTouchee(etat, c);
  if (p && f) {
    const cle = lieuDeLaPancarte(etat, p.id);
    return { ...f, titre: 'Pancarte', dessus: cle === undefined ? (p.texte ? [`« ${p.texte} »`] : []) : [nomDonne(etat, cle) ?? (p.texte ? `${nomSurPlace(etat, cle)}, « ${p.texte} »` : `${nomSurPlace(etat, cle)}, rien d’écrit`)] };
  }
  const l = lieuDeLaCible(etat, c);
  if (!l || (l.genre === 'zone' && f && !SOLS_DE_ZONE.test(f.titre))) return f && !f.materiaux ? { ...f, dessus: ouEst(etat, c) } : f;
  const base: Fiche | null = f ?? ('point' in c ? { titre: l.nu, details: null, lignes: [{ id: 'ici', nom: 'Aller ici', bouton: 'Y aller', detail: 'Il s’y rend, puis reprend ce qu’il faisait.', sorte: 'proposee', ordre: (e) => allerA(e, c.point) }] } : null);
  if (!base) return null;
  const nom = nomDonne(etat, l.cle);
  const sans = pancarteDuLieu(etat, l.cle) === undefined && nom === undefined;
  const eux = habitants(etat, l);
  // Une étable garde son mot ; un enclos, le sien, sans le numéro des listes.
  const nu = l.genre === 'maison' && base.titre !== 'Maison' ? base.titre : l.nu;
  const pour = `Pour nommer ${l.ce}`;
  return {
    ...base, titre: nom ?? nu, lieu: { cle: l.cle, sans },
    dessus: [...(nom === undefined ? [] : [nu]), ...(eux ? [`Les ${eux.nom} y vivent`] : []), ...ouEst(etat, c)],
    // Tout en bas de la fiche ; le petit menu la met en premier (`roulette.ts`).
    lignes: sans ? [...base.lignes, { ...POSER, detail: `${pour}. 3 bûches.`, sous: pour }] : base.lignes,
  };
}

/** Ce que dit le champ « Son nom » pendant que l'on écrit ; '' : rien à dire. */
export function avisDuNom(etat: EtatJeu, cle: string, texte: string): string {
  const { nom, pris } = essayerNom(etat, cle, texte);
  if (!nom) return nomDonne(etat, cle) === undefined ? '' : `Sans rien d’écrit, on lira de nouveau « ${lieuDe(etat, cle)?.nu ?? ''} ».`;
  if (pris !== undefined) return `${pris || 'Un autre lieu'} s’appelle déjà ainsi. Ici, on lira « ${nom} ».`;
  return texte.length >= LETTRES_NOM.lieu ? `${LETTRES_NOM.lieu} lettres au plus.` : '';
}
/** Ce qui attend dans le champ : le nom, ou le texte d'une pancarte d'avant (« Attention au chien »), qui ne devient le nom qu'en le gardant. */
export function texteDuChamp(etat: EtatJeu, cle: string): string {
  const nom = nomDonne(etat, cle);
  if (nom !== undefined) return nom;
  const l = lieuDe(etat, cle);
  const eux = l && habitants(etat, l);
  const texte = etat.exterieurs.find((e) => e.id === pancarteDuLieu(etat, cle))?.texte ?? '';
  return texte === `Les ${eux?.nom}` ? '' : texte.slice(0, LETTRES_NOM.lieu);
}

/** À la fin d'une question avant d'enlever ce lieu : « Le nom « Le Grand Potager » sera effacé. » '' : il n'en a pas. */
export const avecSonNom = (etat: EtatJeu, cle: string): string => { const n = nomDonne(etat, cle); return n === undefined ? '' : ` Le nom « ${n} » sera effacé.`; };
/** Les contours d'un lieu, pour l'entourer sur la carte. */
export function contoursDuLieu(etat: EtatJeu, l: Lieu): readonly (readonly Vec[])[] {
  const rect = (x: number, y: number, w: number, h: number): Vec[] => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
  switch (l.genre) {
    case 'maison': case 'halle': { const h = etat.maisons.find((m) => m.id === l.id) ?? etat.simulation?.familles?.familles.find((f) => f.id === l.chez)?.maison; return h ? contourMaison(h) : []; }
    case 'atelier': return [contourCible(etat, { genre: 'exterieur', exterieurId: l.id })?.points ?? []].filter((k) => k.length);
    case 'enclos': { const e = etat.simulation?.elevage?.enclos.find((x) => x.id === l.id); const b = e && regionEnclos(etat, e)?.boite; return b ? [rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0)] : []; }
    case 'champ': return tourDesCases(etat.simulation?.parcelles.find((x) => x.id === l.id)?.cases ?? []);
    case 'zone': { const z = etat.simulation?.familles?.village?.zones?.find((x) => x.id === l.id); return z ? [rect(z.x, z.y, z.l, z.h)] : []; }
  }
}
/** « près de la halle », « près du champ », « près de l’enclos » : où toucher le sol. */
export const pres = (l: Lieu): string => (l.article === 'le' ? `près du ${enPhrase(l.nu)}` : `près de ${l.article}${l.article === 'l’' ? '' : ' '}${enPhrase(l.nu)}`);
const enPhrase = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);
/** « La halle », « L’enclos » ; deux de même sorte : leur nom, ou leur numéro. */
export function boutonDuLieu(etat: EtatJeu, l: Lieu, tous: readonly Lieu[]): string {
  const nom = nomDonne(etat, l.cle);
  return nom ?? (tous.some((x) => x !== l && x.sorte === l.sorte) ? sorteDuLieu(etat, l.cle) : `${l.article === 'l’' ? 'L’' : `${l.article.charAt(0).toUpperCase()}${l.article.slice(1)} `}${enPhrase(l.nu)}`);
}

let surCarte: { cle: readonly unknown[]; noms: NonNullable<Affichage['noms']>; pancartes: ReadonlySet<string> } | null = null;
/** Les noms des lieux nommés, au-dessus de leur pancarte (`Affichage.noms`), et ces pancartes. Le même objet tant que ni un nom, ni une pancarte ne change. */
export function nomsSurLaCarte(etat: EtatJeu): { noms: NonNullable<Affichage['noms']>; pancartes: ReadonlySet<string> } {
  const s = etat.simulation;
  const cle = [s?.lieux, etat.exterieurs, etat.maisons, s?.parcelles, s?.elevage?.enclos, s?.familles?.familles, s?.familles?.laissees, s?.familles?.village?.zones];
  if (surCarte && cle.every((x, i) => x === surCarte!.cle[i])) return surCarte;
  const noms = Object.keys(s?.lieux?.pancartes ?? {}).length === 0 ? [] : [...lieuxDe(etat).values()].flatMap((l) => {
    const [id, texte] = [pancarteDuLieu(etat, l.cle), nomDonne(etat, l.cle)];
    if (id === undefined || texte === undefined) return [];
    const e = etat.exterieurs.find((x) => x.id === id) ?? [...(s?.familles?.familles ?? []), ...(s?.familles?.laissees ?? [])].flatMap((f) => f.exterieurs ?? []).find((x) => x.id === id);
    const t = e && texteLibreDe(e.type, e.modele);
    if (!t) return [];
    const k = e.echelle ?? 1;
    const a = e.angle + (t.angle ?? 0);
    return [{ id, texte, ...versMonde(e, { x: t.ancre.x * k, y: t.ancre.y * k }), haut: ((Math.abs(Math.sin(a)) * t.largeur + Math.abs(Math.cos(a)) * t.hauteur) / 2) * k }];
  });
  // Les gens bougent, pas les pancartes : même liste, même objet.
  const memes = surCarte && JSON.stringify(surCarte.noms) === JSON.stringify(noms);
  surCarte = memes ? { ...surCarte!, cle } : { cle, noms, pancartes: new Set(noms.map((n) => n.id)) };
  return surCarte;
}
