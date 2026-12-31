import { ficheExterieur } from '../donnees/exterieur';
import type { EtatJeu, ExterieurPose } from '../jeu/contrat';
import { PORTEE_PANCARTE, bordPancarte, cotesDuBati, ecartAuBati, estAMoi, pieceSous, porteUnNom, toutEnHalle } from '../modele';
import { numeros } from '../modele/etat';
import { distance, distancePolygone } from '../modele/geometrie';
import { objetsAutour, parIdentifiant } from '../modele/index-spatial';
import { solDehorsEn } from '../modele/dallage';
import { empriseObjet, fauteExterieur, rayonPied } from '../modele/regles';
import { nettoyerTexte } from '../modele/texte';
import type { Vec } from '../rendu/contrat';
import { inscrireOffert } from './chantiers';
import { dansLaRegion, enclosQuiA, regionDe } from './clos';
import { nomDuChamp } from './cultures';
import { ELEVAGE } from './donnees/elevage';
import { ATELIERS_DEHORS, LETTRES, OFFERTE, PORTEE } from './donnees/noms-lieux';
import type { Enclos } from './elevage-etat';
import type { Famille } from './familles-etat';
import { occupants } from './familles-union';
import { batiDe } from './grille';
import type { EtatLieux, LienPancarte } from './noms-lieux-etat';
import { type Monde, memoire, version } from './monde';
import { type ResultatTache, commander } from './taches';

/**
 * Les lieux que l'on nomme : maisons, halles, ateliers seuls dehors, enclos, champs, zones communes. TOUT ce qui dit le nom d'un lieu passe par ici : le petit
 * menu, Royaume, les messages, la voix.
 *
 * Sur le lieu lui-même, on dit ce que c'est, sans numéro (`nomSurPlace` : « Halle »). Dans une liste ou un message, il faut dire lequel (`nomDuLieu` :
 * « Halle 2 ») : le numéro ne paraît que s'il y a, ou s'il y a eu, plusieurs lieux de même sorte. Il ne change jamais (`suivreNumeros`).
 */

export type GenreLieu = 'maison' | 'halle' | 'atelier' | 'enclos' | 'champ' | 'zone';
export interface Lieu extends Vec {
  /** « maison/<id> » (halles comprises), « objet/<id> », « enclos/<id> », « champ/<id> », « zone/<id> ». */
  readonly cle: string;
  readonly genre: GenreLieu;
  /** L'identifiant de la chose elle-même. */
  readonly id: string;
  /** Ce qui se compte ensemble : « halle », « four_banal »… '' : jamais de numéro. */
  readonly sorte: string;
  /** Ce que c'est, sans numéro : « Halle », « Champ de blé », « Maison des Huet ». */
  readonly nu: string;
  /** « la halle », « l’enclos ». */
  readonly article: 'la' | 'le' | 'l’';
  /** « cette halle », « ce four » : pour le montrer. */
  readonly ce: string;
  /** La maison qu'une famille a bâtie sur sa terre : son identifiant. */
  readonly chez?: string;
}
export const cleMaison = (id: string): string => `maison/${id}`;

const enTete = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
const enPhrase = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1);
/** « de blé », « d’orge ». */
const deNu = (t: string): string => `${/^[aeiouyhéèêâ]/i.test(t) ? 'd’' : 'de '}${enPhrase(t)}`;
const nuDeLEnclos = (e: Enclos): string => (e.troupes.length === 1 ? `Enclos des ${ELEVAGE[e.troupes[0]!.espece].noms}` : 'Enclos');
/** « le Bas fourneau » : au masculin, sauf ces mots. */
const AU_FEMININ = /^(Meule|Cuve|Petite|Grande)/;

const tous = memoire<ReadonlyMap<string, Lieu>>();
const ateliers = memoire<readonly ExterieurPose[]>();
/** Les ateliers seuls dehors : sous une halle ou dans une maison, c'est le bâtiment que l'on nomme. */
const ateliersDe = (etat: EtatJeu): readonly ExterieurPose[] => ateliers([etat.maisons, etat.exterieurs], () => etat.exterieurs.filter((e) => Object.hasOwn(ATELIERS_DEHORS, e.type) && !pieceSous(etat, e)));
/** Un champ qui pousse, un enclos où l'on mange changent à chaque minute, pas ce qu'ils sont : la même liste ressert, et tout ce qui s'en déduit avec elle. */
let derniere: ReadonlyMap<string, Lieu> = new Map();
const pareille = (l: readonly Lieu[]): boolean => {
  if (l.length !== derniere.size) return false;
  let i = 0;
  for (const a of derniere.values()) { const b = l[i++]!; if (a.cle !== b.cle || a.genre !== b.genre || a.sorte !== b.sorte || a.nu !== b.nu || a.x !== b.x || a.y !== b.y || a.chez !== b.chez) return false; }
  return true;
};
/** Tous les lieux de la partie, dans l'ordre des listes : bâtiments, ateliers, enclos, champs, zones, puis les maisons des familles. Gardés tant que rien ne change. */
export function lieuxDe(etat: EtatJeu): ReadonlyMap<string, Lieu> {
  const s = etat.simulation;
  const l = occupants(etat);
  return tous([etat.maisons, etat.exterieurs, s?.elevage?.enclos, s?.parcelles, s?.parcelles && version(s.parcelles), s?.familles?.village?.zones, l], () => {
    const res: Lieu[] = [];
    for (const h of etat.maisons) if (h.pieces.length) {
      const halle = toutEnHalle(h);
      res.push({ cle: cleMaison(h.id), genre: halle ? 'halle' : 'maison', id: h.id, sorte: halle ? 'halle' : 'maison', nu: halle ? 'Halle' : 'Maison', article: 'la', ce: halle ? 'cette halle' : 'cette maison', x: h.x, y: h.y });
    }
    for (const e of ateliersDe(etat)) {
      const ce = ATELIERS_DEHORS[e.type]!;
      const nu = ficheExterieur(e.type)?.nom ?? 'Atelier';
      res.push({ cle: `objet/${e.id}`, genre: 'atelier', id: e.id, sorte: e.type, nu, article: AU_FEMININ.test(nu) ? 'la' : 'le', ce, x: e.x, y: e.y });
    }
    for (const e of s?.elevage?.enclos ?? []) res.push({ cle: `enclos/${e.id}`, genre: 'enclos', id: e.id, sorte: 'enclos', nu: nuDeLEnclos(e), article: 'l’', ce: 'cet enclos', x: e.x, y: e.y });
    for (const p of s?.parcelles ?? []) if (p.exterieurId === undefined) res.push({ cle: `champ/${p.id}`, genre: 'champ', id: p.id, sorte: 'champ', nu: `Champ ${deNu(nomDuChamp(p))}`, article: 'le', ce: 'ce champ', x: p.x, y: p.y });
    for (const z of s?.familles?.village?.zones ?? []) res.push({ cle: `zone/${z.id}`, genre: 'zone', id: z.id, sorte: 'zone', nu: 'Zone commune', article: 'la', ce: 'cette zone', x: z.x + z.l / 2, y: z.y + z.h / 2 });
    // Sur sa terre, la maison d'une famille dit à qui elle est : jamais de numéro. Logée dans une maison du joueur, c'est cette maison-là, plus haut.
    for (const f of l) if (f.maison && f.terre?.facon !== 'maison') res.push({ cle: cleMaison(f.maison.id), genre: 'maison', id: f.maison.id, sorte: '', nu: `Maison ${deFamille(f)}`, article: 'la', ce: 'leur maison', x: f.maison.x, y: f.maison.y, chez: f.id });
    return pareille(res) ? derniere : (derniere = new Map(res.map((x) => [x.cle, x])));
  });
}
const deFamille = (f: Pick<Famille, 'nom'>): string => `des ${f.nom}`;
export const lieuDe = (etat: EtatJeu, cle: string): Lieu | undefined => lieuxDe(etat).get(cle);

// ───────────── Les numéros ─────────────

interface Numeros { readonly de: ReadonlyMap<string, number>; /** Les sortes dont le numéro se montre. */ readonly montres: ReadonlySet<string>; readonly derniers: ReadonlyMap<string, number>; /** Celles où un numéro s'est sauté. */ readonly sautes: ReadonlySet<string> }
const cleNumero = (l: Lieu): string => `${l.sorte}/${l.id}`;
const numerotes = memoire<Numeros>();
/** Le numéro de chaque lieu : celui qui est écrit ; sinon son rang dans la liste, ou, une fois qu'un lieu de sa sorte s'en est allé, le suivant du dernier donné. */
function numerosDe(etat: EtatJeu): Numeros {
  const lieux = lieuxDe(etat);
  const ecrits = etat.simulation?.lieux;
  const enclos = etat.simulation?.elevage?.enclos;
  return numerotes([lieux, ecrits?.numeros, ecrits?.derniers, ecrits?.pancartes, enclos], () => compter([...lieux.values()], ecrits, nomsEcrits(etat)));
}
/** Tous les noms que le joueur a écrits. */
const nomsEcrits = (etat: EtatJeu): string[] => [...Object.values(etat.simulation?.lieux?.pancartes ?? {}), ...(etat.simulation?.elevage?.enclos ?? [])].flatMap((x) => x.nom ?? []);
/** Ce nom est-il celui que l'on lirait pour le lieu `n` de cette sorte ? « Halle 3 ». Un enclos, un champ : quelles que soient les bêtes ou la culture, qui changent. */
const prend = (nom: string, l: Lieu, n: number): boolean => { const [t, nu] = [nom.toLocaleLowerCase('fr'), l.nu.toLocaleLowerCase('fr')]; return l.genre === 'champ' || l.genre === 'enclos' ? t.startsWith(nu.split(' ')[0]!) && t.endsWith(` ${n}`) : t === `${nu} ${n}`; };
function compter(lieux: readonly Lieu[], ecrits: EtatLieux | undefined, noms: readonly string[]): Numeros {
  const derniers = new Map(Object.entries(ecrits?.derniers ?? {}));
  const de = new Map<string, number>();
  const combien = new Map<string, number>();
  const sautes = new Set<string>();
  for (const l of lieux) {
    if (!l.sorte) continue;
    let n = ecrits?.numeros?.[cleNumero(l)] ?? 0;
    if (!n) {
      n = (derniers.get(l.sorte) ?? 0) + 1;
      // Un numéro déjà pris comme nom se saute : jamais deux « Halle 3 ».
      while (noms.some((x) => prend(x, l, n))) { n++; sautes.add(l.sorte); }
    }
    combien.set(l.sorte, (combien.get(l.sorte) ?? 0) + 1);
    de.set(l.cle, n);
    if (n > (derniers.get(l.sorte) ?? 0)) derniers.set(l.sorte, n);
  }
  // Il se montre dès qu'il y en a deux, ou qu'il y en a eu deux.
  return { de, montres: new Set([...derniers.keys()].filter((s) => (combien.get(s) ?? 0) > 1 || (ecrits?.derniers?.[s] ?? 0) > 1)), derniers, sautes };
}
/** Le numéro d'un lieu ; null s'il ne se montre pas. */
export function numeroDuLieu(etat: EtatJeu, l: Lieu): number | null {
  const n = numerosDe(etat);
  return n.montres.has(l.sorte) ? n.de.get(l.cle)! : null;
}
const memesIds = (a: readonly { id: string }[] | undefined, b: readonly { id: string }[] | undefined): boolean => a === b || ((a?.length ?? 0) === (b?.length ?? 0) && (a ?? []).every((x, i) => x.id === b![i]!.id));
/**
 * Un lieu s'en va : les autres gardent leur numéro (décision 5). Rend `apres`, où sont écrits les numéros que l'on lisait `avant`, si l'un d'eux changeait sans
 * cela ou si le dernier donné pouvait resservir ; sinon `apres` lui-même. À appeler après un geste du joueur, une commande, et quand le temps passe.
 */
export function suivreNumeros(avant: EtatJeu, apres: EtatJeu): EtatJeu {
  const [s, t] = [avant.simulation, apres.simulation];
  if (!t || avant === apres || (avant.maisons === apres.maisons && avant.exterieurs === apres.exterieurs && memesIds(s?.parcelles, t.parcelles) && memesIds(s?.elevage?.enclos, t.elevage?.enclos) && s?.familles?.village?.zones === t.familles?.village?.zones && s?.lieux?.pancartes === t.lieux?.pancartes)) return apres;
  const [vus, lieux] = [numerosDe(avant), lieuxDe(apres)];
  const neufs = compter([...lieux.values()], t.lieux, nomsEcrits(apres));
  // Un numéro sauté s'écrit : le nom qui l'a fait sauter peut s'en aller, lui reste.
  const change = new Set<string>([...neufs.sautes].filter((s) => neufs.montres.has(s)));
  for (const l of lieuxDe(avant).values()) {
    // Seul de sa sorte, il n'a jamais montré son numéro : le suivant peut le prendre.
    if (!vus.montres.has(l.sorte)) continue;
    const ici = lieux.get(l.cle);
    if (ici?.sorte !== l.sorte ? t.lieux?.numeros?.[cleNumero(l)] === undefined : neufs.de.get(l.cle) !== vus.de.get(l.cle)) change.add(l.sorte);
  }
  if (!change.size) return apres;
  const numeros = { ...t.lieux?.numeros };
  const derniers = { ...t.lieux?.derniers };
  for (const l of lieuxDe(avant).values()) if (change.has(l.sorte) && vus.montres.has(l.sorte)) numeros[cleNumero(l)] = vus.de.get(l.cle)!;
  for (const l of lieux.values()) if (neufs.sautes.has(l.sorte) && change.has(l.sorte)) numeros[cleNumero(l)] ??= neufs.de.get(l.cle)!;
  for (const x of change) derniers[x] = Math.max(derniers[x] ?? 0, vus.montres.has(x) ? vus.derniers.get(x)! : 0, ...[...lieux.values()].map((l) => (l.sorte === x ? numeros[cleNumero(l)] ?? 0 : 0)));
  return { ...apres, simulation: { ...t, lieux: { ...t.lieux, numeros, derniers } } };
}

// ───────────── Les pancartes ─────────────

type Pancarte = ExterieurPose;
const versCase = (p: Vec, c: Vec): number => Math.hypot(Math.max(c.x - p.x, 0, p.x - c.x - 1), Math.max(c.y - p.y, 0, p.y - c.y - 1));
/** Tout autour d'un point, par quarts de mètre : de quoi savoir si l'enclos est à moins de tant, par-dessus sa clôture. */
const TOURS = 16;
/** La moitié de l'épaisseur d'une clôture, et d'une case de `regionDe`. */
const CLOTURE = 0.25;
/**
 * De cette pancarte au lieu (m) ; null : elle n'est pas à sa portée. C'est la seule fonction qui dise où il faut la planter : contre un côté d'une maison ou d'une halle, contre
 * la clôture ou dedans, au bord du champ ou dedans, dans la zone, à côté de l'atelier. Celle d'une famille, sur sa terre, est la sienne où qu'elle soit.
 */
export function ecartAuLieu(etat: EtatJeu, l: Lieu, e: Pancarte): number | null {
  const dans = (d: number, max: number): number | null => (d <= max + 1e-6 ? Math.max(0, d) : null);
  const s = etat.simulation;
  switch (l.genre) {
    case 'maison': case 'halle': {
      const h = l.chez === undefined ? parIdentifiant(etat.maisons).get(l.id) : null;
      return h ? dans(ecartAuBati(h, e), PORTEE_PANCARTE) : null;
    }
    case 'enclos': {
      const x = s?.elevage?.enclos.find((q) => q.id === l.id);
      if (!x || Math.hypot(e.x - x.x, e.y - x.y) > 80) return null;
      // Dedans ; la clôture ouverte par une tempête, ce qui est là reste à lui.
      if (enclosQuiA(etat, [x], e)) return 0;
      const r = regionDe(etat, x);
      if (!r.ferme) return null;
      for (let d = 0.25; d <= PORTEE.enclos + CLOTURE + bordPancarte(e); d += 0.1) for (let k = 0; k < TOURS; k++) {
        const a = (k * 2 * Math.PI) / TOURS;
        if (dansLaRegion(r, { x: e.x + d * Math.cos(a), y: e.y + d * Math.sin(a) })) return Math.max(0, d - CLOTURE - bordPancarte(e));
      }
      return null;
    }
    case 'champ': {
      const p = s?.parcelles.find((q) => q.id === l.id);
      return p ? dans(p.cases.reduce((d, c) => Math.min(d, versCase(e, c)), Infinity) - bordPancarte(e), PORTEE.champ) : null;
    }
    case 'zone': {
      const z = s?.familles?.village?.zones?.find((q) => q.id === l.id);
      return z && e.x >= z.x && e.x < z.x + z.l && e.y >= z.y && e.y < z.y + z.h ? 0 : null;
    }
    case 'atelier': {
      const o = parIdentifiant(etat.exterieurs).get(l.id);
      const c = o && empriseObjet(o);
      return o ? dans((c ? Math.max(0, distancePolygone(c, e)) : Math.hypot(e.x - o.x, e.y - o.y) - rayonPied(o)) - bordPancarte(e), PORTEE.atelier) : null;
    }
  }
}

export interface Liens {
  /** La pancarte de chaque lieu, et le lieu de chaque pancarte. */
  readonly par: ReadonlyMap<string, string>;
  readonly de: ReadonlyMap<string, string>;
  /** Les pancartes à portée de plusieurs lieux qui n'en ont pas : au joueur de dire. */
  readonly doutes: ReadonlyMap<string, readonly string[]>;
  /** Un mur ôté, une maison n'est plus qu'une enceinte : elle existe encore, sa pancarte aussi. Son nom dort, et revient avec le mur. */
  readonly dort: ReadonlyMap<string, string>;
}
const lies = memoire<Liens>();
/** Une propriété de chacun, dans une liste qui se refait à chaque minute : le même objet tant qu'aucune ne change. */
function gardee<T>(lire: (x: T) => unknown): (l: readonly T[]) => readonly unknown[] {
  let vu: readonly unknown[] = [];
  return (l) => (vu.length === l.length && l.every((x, i) => lire(x) === vu[i]) ? vu : (vu = l.map(lire)));
}
const casesDe = gardee<{ readonly cases: unknown }>((p) => p.cases);
const objetsDe = gardee<Pick<Famille, 'exterieurs'>>((f) => f.exterieurs);
const SANS_LIEN: Liens = { par: new Map(), de: new Map(), doutes: new Map(), dort: new Map() };
/** Le lieu dont parle un lien, là où il est aujourd'hui : une maison réunie à une autre se retrouve par ses pièces. */
const lieuDuLien = (etat: EtatJeu, x: LienPancarte): string => (lieuDe(etat, x.lieu) || !x.pieces ? x.lieu : cleMaison(etat.maisons.find((h) => h.pieces.some((p) => x.pieces!.includes(p.id)))?.id ?? ''));
/**
 * À quel lieu est chaque pancarte. Un lieu n'en a qu'une, une pancarte n'a qu'un lieu. D'abord ce qui est écrit dans la partie, tant que la pancarte est encore à portée ; puis
 * celles qui ne touchent qu'un lieu sans pancarte. Celles qui en touchent plusieurs attendent la réponse du joueur (décision 20).
 */
export function liensDe(etat: EtatJeu): Liens {
  const s = etat.simulation;
  if (!s) return SANS_LIEN;
  const lieux = lieuxDe(etat);
  return lies([lieux, etat.maisons, etat.exterieurs, casesDe(s.parcelles), objetsDe(occupants(etat)), s.familles?.village?.zones, etat.traces, etat.enceintes, s.lieux?.pancartes, s.ouvrages?.bouts, s.faits, s.batis, s.usure?.degats], () => {
    const par = new Map<string, string>();
    const de = new Map<string, string>();
    const doutes = new Map<string, readonly string[]>();
    const lier = (id: string, cle: string): void => { par.set(cle, id); de.set(id, cle); };
    // Une famille sur sa terre : la sienne, plantée dès le premier jour à l'entrée de sa parcelle.
    for (const f of occupants(etat)) if (f.maison && f.terre?.facon !== 'maison') {
      const e = f.exterieurs?.find((x) => porteUnNom(x.type));
      if (e) lier(e.id, cleMaison(f.maison.id));
    }
    const siennes = etat.exterieurs.filter((e) => porteUnNom(e.type));
    const a = (id: string, cle: string, e: Pancarte): boolean => { const l = lieux.get(cle); return !!l && !par.has(cle) && !de.has(id) && ecartAuLieu(etat, l, e) !== null; };
    // Celles qui portent un nom d'abord : deux maisons réunies, ou deux champs, ne perdent pas le leur.
    for (const nomme of [true, false]) for (const e of siennes) {
      const x = s.lieux?.pancartes?.[e.id];
      if (!x || !!x.nom !== nomme) continue;
      const cle = lieuDuLien(etat, x);
      if (a(e.id, cle, e) || (x.ici && distance(x.ici, e) < 0.01 && lieux.has(cle) && !par.has(cle))) lier(e.id, cle);
    }
    const dort = new Map<string, string>();
    for (const e of siennes) {
      const x = s.lieux?.pancartes?.[e.id];
      if (x && !de.has(e.id) && !lieux.has(lieuDuLien(etat, x)) && etat.enceintes?.some((h) => cleMaison(h.id) === x.lieu)) dort.set(e.id, x.lieu);
    }
    for (const e of siennes) if (!de.has(e.id) && !dort.has(e.id)) {
      const l = [...lieux.keys()].filter((cle) => a(e.id, cle, e));
      if (l.length === 1) lier(e.id, l[0]!);
      else if (l.length) doutes.set(e.id, l);
    }
    return par.size || doutes.size || dort.size ? { par, de, doutes, dort } : SANS_LIEN;
  });
}
/** La pancarte de ce lieu ; undefined : il n'en a pas, il n'a donc pas de nom. */
export const pancarteDuLieu = (etat: EtatJeu, cle: string): string | undefined => liensDe(etat).par.get(cle);
/** Le lieu de cette pancarte ; undefined : un texte libre, ou un doute (`lieuxPossibles`). */
export const lieuDeLaPancarte = (etat: EtatJeu, id: string): string | undefined => liensDe(etat).de.get(id);
/** Les lieux entre lesquels le joueur doit choisir pour cette pancarte ; vide : il n'y a rien à demander. */
export const lieuxPossibles = (etat: EtatJeu, id: string): readonly string[] => liensDe(etat).doutes.get(id) ?? [];
/** Une pancarte de cette sorte, plantée là, serait-elle à la portée de ce lieu ? */
export function aPorteeDuLieu(etat: EtatJeu, cle: string, e: Pick<Pancarte, 'type' | 'x' | 'y'> & Partial<Pancarte>): boolean {
  const l = lieuDe(etat, cle);
  return !!l && ecartAuLieu(etat, l, { id: '', modele: 0, graine: 1, angle: 0, ...e }) !== null;
}
const PAS_LA = 'Cette pancarte est trop loin de ce lieu.';
const lienVers = (etat: EtatJeu, cle: string, nom?: string): LienPancarte => { const h = parIdentifiant(etat.maisons).get(lieuDe(etat, cle)?.id ?? ''); return { lieu: cle, ...(h && { pieces: h.pieces.map((p) => p.id) }), ...(nom && { nom }) }; };
const ecrireLien = (m: Monde, id: string, x: LienPancarte): void => void (m.sim.lieux = { ...m.sim.lieux, pancartes: { ...m.sim.lieux?.pancartes, [id]: x } });
/** « Cette pancarte est pour… » : la réponse se garde, et ne se recalcule plus d'après la distance. */
export const rattacherPancarte = (recu: EtatJeu, id: string, cle: string): ResultatTache =>
  commander(recu, (m) => {
    const e = parIdentifiant(m.etat.exterieurs).get(id);
    const l = lieuDe(m.etat, cle);
    if (!e || !l || !porteUnNom(e.type) || ecartAuLieu(m.etat, l, e) === null) return { raison: PAS_LA };
    const deja = pancarteDuLieu(m.etat, cle);
    if (deja !== undefined && deja !== id) return { raison: 'Ce lieu a déjà sa pancarte.' };
    ecrireLien(m, id, lienVers(m.etat, cle));
    return undefined;
  });

// ───────────── Les noms ─────────────

/** Le nom que le joueur a donné à ce lieu ; undefined : aucun, ou sa pancarte n'est plus là. */
export function nomDonne(etat: EtatJeu, cle: string): string | undefined {
  const s = etat.simulation;
  const id = pancarteDuLieu(etat, cle);
  // Un enclos déjà nommé, dans une ancienne partie où aucune pancarte n'a trouvé sa place : son nom reste.
  if (id === undefined) return cle.startsWith('enclos/') ? s?.elevage?.enclos.find((e) => e.id === cle.slice(7))?.nom : undefined;
  return s?.lieux?.pancartes?.[id]?.nom;
}
/** Ce que c'est, et lequel : « Halle 2 », même quand il a un nom. */
export function sorteDuLieu(etat: EtatJeu, cle: string): string {
  const l = lieuDe(etat, cle);
  if (!l) return 'Ce lieu';
  const n = numeroDuLieu(etat, l);
  return n === null ? l.nu : `${l.nu} ${n}`;
}
/** Dans une liste ou un message, où il faut dire lequel : « La Grande Halle », sinon « Halle 2 ». */
export const nomDuLieu = (etat: EtatJeu, cle: string): string => nomDonne(etat, cle) ?? sorteDuLieu(etat, cle);
/** Sur le lieu lui-même, dans son petit menu : « La Grande Halle », sinon « Halle ». */
export const nomSurPlace = (etat: EtatJeu, cle: string): string => nomDonne(etat, cle) ?? lieuDe(etat, cle)?.nu ?? 'Ce lieu';
const PETIT_MOT = /^(le|la|les) (?=\S)|^l[’'](?=\S)/i;
/** Au milieu d'une phrase : « la Grande Halle », « Bellevue », « la halle 2 », « l’enclos des moutons ». */
export function leLieu(etat: EtatJeu, cle: string): string {
  const nom = nomDonne(etat, cle);
  if (nom !== undefined) return nom.replace(PETIT_MOT, (x) => x.toLowerCase());
  const l = lieuDe(etat, cle);
  return l ? `${l.article}${l.article === 'l’' ? '' : ' '}${enPhrase(sorteDuLieu(etat, cle))}` : 'ce lieu';
}
/** Le même en tête de phrase : « La halle 2 ». */
export const LeLieu = (etat: EtatJeu, cle: string): string => enTete(leLieu(etat, cle));
/** Après un verbe : « à la Grande Halle », « au Vieux Logis », « aux Tilleuls », « à l’Aire » ; sans petit mot devant, deux points : « : Bellevue ». Avec l'espace d'avant. */
export function aCeLieu(etat: EtatJeu, cle: string): string {
  const t = leLieu(etat, cle);
  const m = PETIT_MOT.exec(t)?.[0].trim();
  return m === undefined ? ` : ${t}` : m === 'le' ? ` au ${t.slice(3)}` : m === 'les' ? ` aux ${t.slice(4)}` : ` à ${t}`;
}
/** Un bâtiment du joueur ; une demeure creusée n'en est pas un. */
export const nomDuBatiment = (etat: EtatJeu, maisonId: string): string => (lieuDe(etat, cleMaison(maisonId)) ? nomDuLieu(etat, cleMaison(maisonId)) : 'Dans la montagne');
/** Au milieu d'une phrase, un bâtiment : « la halle 2 ». */
export const leBatiment = (etat: EtatJeu, maisonId: string): string => (lieuDe(etat, cleMaison(maisonId)) ? leLieu(etat, cleMaison(maisonId)) : 'la montagne');

/** La famille qui vit là, sur sa terre ou dans une maison du joueur. */
export const habitants = (etat: EtatJeu, l: Lieu): Famille | undefined => (l.genre === 'maison' ? etat.simulation?.familles?.familles.find((f) => (f.terre?.facon === 'maison' ? f.terre.maisonId === l.id : f.maison?.id === l.id)) : undefined);

const pareils = (a: string, b: string): boolean => a.toLocaleLowerCase('fr') === b.toLocaleLowerCase('fr');
/** Ce que l'on lira si l'on garde ce texte : le nom, avec « 2 » s'il est déjà pris, et à qui. '' : rien d'écrit, on lira de nouveau ce que c'est. */
export function essayerNom(etat: EtatJeu, cle: string, texte: string): { nom: string; pris?: string } {
  const net = nettoyerTexte(texte, LETTRES.lieu);
  if (!net) return { nom: '' };
  const autres = [...lieuxDe(etat).keys()].filter((c) => c !== cle).flatMap((c) => [[c, nomDuLieu(etat, c)], [c, sorteDuLieu(etat, c)]] as const);
  // Un nom qui dort (un mur manque) est encore à son lieu.
  const dorment = [...liensDe(etat).dort].flatMap(([id, c]) => { const nom = etat.simulation?.lieux?.pancartes?.[id]?.nom; return nom === undefined || c === cle ? [] : [nom]; });
  const chez = autres.find(([, n]) => pareils(n, net))?.[0];
  if (chez === undefined && !dorment.some((n) => pareils(n, net))) return { nom: net };
  let k = 2;
  while (autres.some(([, n]) => pareils(n, `${net} ${k}`)) || dorment.some((n) => pareils(n, `${net} ${k}`))) k++;
  return { nom: `${net} ${k}`, pris: chez === undefined || nomDonne(etat, chez) === undefined ? '' : sorteDuLieu(etat, chez) };
}
/** Écrit sur une pancarte, celle du joueur ou celle d'une famille. '' : plus rien. */
function ecrireDessus(m: Monde, id: string, texte: string): void {
  const change = (l: readonly Pancarte[]): Pancarte[] => l.map((e) => { if (e.id !== id) return e; const { texte: _texte, ...nue } = e; return texte ? { ...nue, texte } : nue; });
  if (parIdentifiant(m.etat.exterieurs).has(id)) m.etat = { ...m.etat, exterieurs: change(m.etat.exterieurs) };
  else if (m.sim.familles) m.sim.familles = { ...m.sim.familles, familles: m.sim.familles.familles.map((f) => (f.exterieurs?.some((e) => e.id === id) ? { ...f, exterieurs: change(f.exterieurs) } : f)) };
}
/** Change ce qui est écrit, si c'est `avant`, ou s'il n'y a rien : un texte du joueur reste. */
export function recopier(m: Monde, id: string, avant: string, apres: string): void {
  const e = parIdentifiant(m.etat.exterieurs).get(id) ?? m.sim.familles?.familles.flatMap((f) => f.exterieurs ?? []).find((x) => x.id === id);
  if (e && (e.texte === undefined || e.texte === avant)) ecrireDessus(m, id, apres);
}
export const SANS_PANCARTE = 'Pose d’abord une pancarte : sans elle, ce lieu n’a pas de nom.';
/** « Garder » : le nom de ce lieu, écrit sur sa pancarte. Vide : il n'en a plus, et la pancarte reste. Rien à payer, rien à attendre : il se lit aussitôt. */
export const nommerLieu = (recu: EtatJeu, cle: string, texte: string): ResultatTache =>
  commander(recu, (m) => {
    const etat: EtatJeu = m.etat;
    const l = lieuDe(etat, cle);
    if (!l) return { raison: 'Ce lieu n’est plus là.' };
    const id = pancarteDuLieu(etat, cle);
    if (id === undefined) return { raison: SANS_PANCARTE };
    if (l.chez !== undefined && !etat.simulation!.familles!.familles.some((f) => f.id === l.chez)) return { raison: 'Cette maison est à vendre.' };
    const { nom } = essayerNom(etat, cle, texte);
    ecrireLien(m, id, lienVers(etat, cle, nom));
    const eux = habitants(etat, l);
    ecrireDessus(m, id, nom || (eux ? `Les ${eux.nom}` : ''));
    return { avis: nom ? `C’est noté : ${nom}.` : `Plus de nom : on lit de nouveau « ${l.nu} ».` };
  });

/**
 * Un geste qui fait perdre un nom : la pancarte s'en va ou s'éloigne, le lieu est démoli, couvert ou réuni à un autre. À demander par « Oui » : jamais de perte silencieuse.
 * `partie` : la pancarte elle-même est enlevée ; `disparu` : c'est le lieu qui n'est plus.
 */
export interface NomPerdu { readonly id: string; readonly cle: string; readonly nom: string; /** Ce qu'on lira ensuite, sur place. */ readonly nu: string; readonly partie: boolean; readonly disparu: boolean }
interface Nomme { readonly id: string; readonly cle: string; readonly nom: string }
const nommes = (etat: EtatJeu): Nomme[] => { const { de, dort } = liensDe(etat); return [...de, ...dort].flatMap(([id, cle]) => { const nom = etat.simulation?.lieux?.pancartes?.[id]?.nom; return nom === undefined ? [] : [{ id, cle, nom }]; }); };
/** Pendant qu'un lieu dort, sa pancarte peut bouger un peu (m), pas s'en aller. */
const BOUGE = 1;
export function nomsPerdus(avant: EtatJeu, apres: EtatJeu): readonly NomPerdu[] {
  if (!avant.simulation?.lieux?.pancartes || avant === apres) return [];
  const suite = apres.simulation?.parcelles.length && (avant.dallages !== apres.dallages || avant.maisons !== apres.maisons) ? champsApres(avant, apres) : apres;
  const [ici, liens, objets] = [liensDe(suite), suite.simulation?.lieux?.pancartes, parIdentifiant(apres.exterieurs)];
  const absorbes = enclosAbsorbes(avant, apres);
  return nommes(avant).flatMap(({ id, cle, nom }): NomPerdu[] => {
    const x = liens?.[id];
    // Une commande l'a vidé, ou l'a donné à un autre : ce n'est pas une pancarte qui s'en va.
    if (x && x.nom === undefined) return [];
    const [hier, la] = [parIdentifiant(avant.exterieurs).get(id), objets.get(id)];
    const dort = ici.dort.get(id) === cle;
    const chez = x ? lieuDuLien(suite, x) : cle;
    const tient = dort ? !hier || !la || distance(hier, la) <= BOUGE : ici.de.get(id) === chez;
    if (tient && !absorbes.has(cle)) return [];
    return [{ id, cle, nom, nu: lieuDe(avant, cle)?.nu ?? '', partie: !!hier && !la, disparu: tient || (!dort && !lieuDe(suite, cle)) }];
  });
}
/** Les noms qu'une commande a pris en réunissant deux lieux : deux champs peints l'un contre l'autre. */
export const nomsReunis = (avant: EtatJeu, apres: EtatJeu): readonly string[] => { const l = apres.simulation?.lieux?.pancartes; return !avant.simulation?.lieux?.pancartes ? [] : nommes(avant).flatMap(({ id, nom }) => (l?.[id] && l[id]!.nom === undefined ? [nom] : [])); };
/** Une clôture commune ôtée : dans l'heure, deux enclos n'en font plus qu'un (`reunir`, `elevage.ts`), et le plus petit perd son nom s'ils en ont un tous les deux. */
function enclosAbsorbes(avant: EtatJeu, apres: EtatJeu): ReadonlySet<string> {
  const l = apres.simulation?.elevage?.enclos ?? [];
  if (l.length < 2 || (avant.traces === apres.traces && avant.maisons === apres.maisons && avant.enceintes === apres.enceintes)) return new Set();
  const nommee = (e: Enclos): boolean => nomDonne(avant, `enclos/${e.id}`) !== undefined;
  const ensemble = (etat: EtatJeu, a: Enclos, b: Enclos): boolean => { const r = regionDe(etat, a); return r.ferme && dansLaRegion(r, b); };
  return new Set(l.flatMap((b, i) => { const a = l.slice(0, i).find((q) => ensemble(apres, q, b)); return a && nommee(a) && nommee(b) && !ensemble(avant, a, b) ? [`enclos/${b.surface > a.surface ? a.id : b.id}`] : []; }));
}
/** Les champs tels que ce geste va les laisser : un chemin peint, une maison tracée dessus en ôtent des cases dès que le temps passe. */
function champsApres(avant: EtatJeu, apres: EtatJeu): EtatJeu {
  const s = apres.simulation!;
  const prise = (e: EtatJeu, c: Vec): boolean => { const p = { x: c.x + 0.5, y: c.y + 0.5 }; return solDehorsEn(e, p) !== null || !!pieceSous(e, p); };
  const parcelles = s.parcelles.map((p) => { const cases = p.cases.filter((c) => !prise(apres, c) || prise(avant, c)); return cases.length === p.cases.length ? p : { ...p, cases }; });
  return parcelles.some((p, i) => p !== s.parcelles[i]) ? { ...apres, simulation: { ...s, parcelles } } : apres;
}

const avecLiens = (etat: EtatJeu, liens: Readonly<Record<string, LienPancarte>>): EtatJeu => {
  const { pancartes: _pancartes, ...reste } = etat.simulation!.lieux ?? {};
  const lieux = { ...reste, ...(Object.keys(liens).length && { pancartes: liens }) };
  // Plus rien à retenir : la partie s'enregistre comme si l'on n'avait jamais rien nommé.
  const { lieux: _lieux, ...sim } = etat.simulation!;
  return { ...etat, simulation: { ...sim, ...(Object.keys(lieux).length && { lieux }) } };
};
/**
 * Une pancarte ôtée efface le nom POUR DE BON (décision du créateur) : ce que ce geste a fait perdre ne reste nulle part dans la partie. La même pancarte, ramenée, est nue ; le
 * lieu se renomme. Un lieu démoli emporte son nom aussi, mais sa pancarte reste debout avec son texte.
 */
export function oublierNoms(avant: EtatJeu, apres: EtatJeu): EtatJeu {
  const liens = apres.simulation?.lieux?.pancartes;
  if (!liens || avant === apres) return apres;
  const absorbes = enclosAbsorbes(avant, apres);
  // Un enclos absorbé garde sa pancarte et son lien jusqu'à la réunion, qui fera le reste.
  const perdus = nomsPerdus(avant, apres).filter((p) => liens[p.id]?.nom !== undefined && !(p.disparu && absorbes.has(p.cle)));
  if (!perdus.length) return oublierDisparus(apres);
  const oublies = new Set(perdus.map((p) => p.id));
  const net = avecLiens(apres, Object.fromEntries(Object.entries(liens).filter(([id]) => !oublies.has(id))));
  // Le lieu est encore là : sa pancarte est nue. Démoli, couvert ou réuni à un autre, elle garde son texte.
  const nues = new Set(perdus.flatMap((p) => (p.disparu ? [] : [p.id])));
  const ote = (e: Pancarte): boolean => nues.has(e.id) && e.texte !== undefined && e.texte === liens[e.id]?.nom;
  return oublierDisparus(net.exterieurs.some(ote) ? { ...net, exterieurs: net.exterieurs.map((e) => { if (!ote(e)) return e; const { texte: _texte, ...nue } = e; return nue; }) } : net);
}
const mortsDe = memoire<readonly string[]>();
/** Le lieu a disparu, ou la pancarte : ce que l'on savait d'elle s'oublie aussitôt. Rend `etat` lui-même s'il n'y a rien à oublier. */
function oublierDisparus(etat: EtatJeu): EtatJeu {
  const liens = etat.simulation?.lieux?.pancartes;
  if (!liens) return etat;
  const [lieux, eux, { dort }] = [lieuxDe(etat), occupants(etat), liensDe(etat)];
  const morts = mortsDe([liens, lieux, etat.exterieurs, eux, dort], () => {
    const debout = new Set([...etat.exterieurs, ...eux.flatMap((f) => f.exterieurs ?? [])].map((e) => e.id));
    return Object.entries(liens).flatMap(([id, x]) => (debout.has(id) && (lieux.has(lieuDuLien(etat, x)) || dort.has(id)) ? [] : [id]));
  });
  return morts.length ? avecLiens(etat, Object.fromEntries(Object.entries(liens).filter(([id]) => !morts.includes(id)))) : etat;
}
/**
 * Après une commande (`geste`), et quand le temps passe : les numéros des autres ne changent pas, et un lieu disparu emporte son nom pour de bon. Le temps seul n'éloigne aucune
 * pancarte : une clôture couchée par une tempête se relève, et le nom est encore là.
 */
export const suivreLieux = (avant: EtatJeu, apres: EtatJeu, geste = false): EtatJeu => { const e = suivreNumeros(avant, apres); return geste ? oublierNoms(avant, e) : oublierDisparus(e); };

/** « Annuler » et « Refaire » : une pancarte revenue à son lieu reprend le nom qu'elle avait dans cet état-là, `cible`, pris dans l'historique ; il n'est pas dans la partie. */
export function rendreNoms(avant: EtatJeu, apres: EtatJeu, cible: EtatJeu): EtatJeu {
  let etat = oublierNoms(avant, apres);
  for (const [id, x] of Object.entries(cible.simulation?.lieux?.pancartes ?? {})) {
    if (etat.simulation?.lieux?.pancartes?.[id]) continue;
    const cle = liensDe(cible).dort.get(id) ?? lieuDuLien(cible, x);
    const aLui = (e: EtatJeu): boolean => pancarteDuLieu(e, cle) === id || liensDe(e).dort.get(id) === cle;
    // Elle n'en est pas partie : s'il n'a plus de nom, c'est le joueur qui l'a voulu.
    if (!aLui(cible) || aLui(avant)) continue;
    const rendu = avecLiens(etat, { ...etat.simulation?.lieux?.pancartes, [id]: x });
    if (!aLui(rendu)) continue;
    // Entre-temps, un autre a pu prendre ce nom.
    const { nom, pris } = x.nom === undefined ? { nom: '', pris: undefined } : essayerNom(etat, cle, x.nom);
    etat = pris === undefined ? rendu : avecLiens(etat, { ...etat.simulation?.lieux?.pancartes, [id]: { ...x, nom } });
  }
  // Nommer ne s'annule pas : une pancarte restée à son lieu garde ce qui y est écrit aujourd'hui.
  const ecrits = parIdentifiant(avant.exterieurs);
  const [hier, ici] = [liensDe(avant).de, liensDe(etat).de];
  const autre = (e: Pancarte): boolean => { const cle = hier.get(e.id); return cle !== undefined && ici.get(e.id) === cle && ecrits.has(e.id) && ecrits.get(e.id)!.texte !== e.texte; };
  if (!etat.exterieurs.some(autre)) return etat;
  return { ...etat, exterieurs: etat.exterieurs.map((e) => { if (!autre(e)) return e; const { texte: _texte, ...nue } = e; const { texte } = ecrits.get(e.id)!; return texte === undefined ? nue : { ...nue, texte }; }) };
}

/** Deux lieux n'en font plus qu'un, `garde` : le nom du plus grand. L'autre pancarte reste debout, avec son texte. */
export function reunirNoms(m: Monde, garde: string, absorbe: string, plusGrand: boolean): void {
  const l = m.sim.lieux?.pancartes;
  if (!l || !Object.values(l).some((x) => x.lieu === absorbe)) return;
  const deux = Object.values(l).some((x) => x.lieu === garde && x.nom) && Object.values(l).some((x) => x.lieu === absorbe && x.nom);
  const sansNom = ({ nom: _nom, ...x }: LienPancarte): LienPancarte => x;
  m.sim.lieux = { ...m.sim.lieux, pancartes: Object.fromEntries(Object.entries(l).map(([id, x]) => {
    if (x.lieu !== garde && x.lieu !== absorbe) return [id, x];
    const perd = deux && (x.lieu === absorbe) !== plusGrand;
    return [id, { ...(perd ? sansNom(x) : x), lieu: garde }];
  })) };
}
/** Un champ coupé en plusieurs : le nom reste au morceau qui a la pancarte ; sinon au plus grand, qui garde l'identifiant (`lots.ts`). Les morceaux, le plus grand d'abord. */
export function couperNoms(m: Monde, morceaux: readonly { id: string; cases: readonly Vec[] }[]): void {
  const l = m.sim.lieux?.pancartes;
  const [premier] = morceaux;
  if (!l || !premier) return;
  for (const [id, x] of Object.entries(l)) {
    const e = x.lieu === `champ/${premier.id}` && parIdentifiant(m.etat.exterieurs).get(id);
    if (!e) continue;
    const loin = (q: { cases: readonly Vec[] }): number => q.cases.reduce((d, c) => Math.min(d, versCase(e, c)), Infinity) - bordPancarte(e);
    if (loin(premier) <= PORTEE.champ) continue;
    const chez = morceaux.find((q) => loin(q) <= PORTEE.champ);
    if (chez) ecrireLien(m, id, { ...x, lieu: `champ/${chez.id}` });
  }
}

// ───────────── La pancarte offerte ─────────────

/** Où planter une pancarte pour ce lieu : contre un mur près de la porte, ou dans l'enclos près de sa clôture. `loin` : faute de place, tout autour, hors de portée. Null : il n'y en a nulle part. */
function placePour(etat: EtatJeu, l: Lieu): { x: number; y: number; loin: boolean } | null {
  const essai = (p: Vec): Pancarte => ({ id: '', type: OFFERTE.type, modele: 0, graine: 1, angle: 0, x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 });
  const bord = bordPancarte(essai({ x: 0, y: 0 }));
  const h = parIdentifiant(etat.maisons).get(l.id);
  const portes = h ? batiDe(h).portes.map((o) => o.centre) : [];
  const libre = (p: Vec): boolean => {
    const e = essai(p);
    return estAMoi(etat, Math.floor(e.x), Math.floor(e.y)) && !fauteExterieur(etat, e) && !portes.some((q) => distance(q, e) < 1.1) && (!h || !pieceSous(etat, e)) && !objetsAutour(etat, { x0: e.x - 1, y0: e.y - 1, x1: e.x + 1, y1: e.y + 1 }).some((o) => distance(o, e) < Math.max(0.6, rayonPied(o) + 0.4));
  };
  const pres: Vec[] = [];
  if (h) for (const f of cotesDuBati(h)) {
    const long = distance(f.a, f.b);
    for (let t = 0.4; t <= long - 0.4; t += 0.25) pres.push({ x: f.a.x + ((f.b.x - f.a.x) * t) / long + f.n.x * (f.demi + bord + 0.15), y: f.a.y + ((f.b.y - f.a.y) * t) / long + f.n.y * (f.demi + bord + 0.15) });
  } else if (l.genre === 'enclos') pres.push(...[...regionDe(etat, l).milieux].reverse());
  const [cible] = portes.length ? portes : [l];
  if (h) pres.sort((a, b) => distance(a, cible!) - distance(b, cible!));
  const ici = pres.find((p) => libre(p) && aPorteeDuLieu(etat, l.cle, essai(p)));
  if (ici) { const e = essai(ici); return { x: e.x, y: e.y, loin: false }; }
  for (let r = 1; r <= OFFERTE.loin; r += 0.5) for (let k = 0; k < 24; k++) {
    const p = { x: l.x + r * Math.cos((k * Math.PI) / 12), y: l.y + r * Math.sin((k * Math.PI) / 12) };
    if (libre(p)) { const e = essai(p); return { x: e.x, y: e.y, loin: !aPorteeDuLieu(etat, l.cle, e) }; }
  }
  return null;
}
/** Plante une pancarte toute faite, sans rien coûter ni rien rendre à qui la démolirait. `sinon` : là, faute de mieux. Faux : pas de place. */
export function planterOfferte(m: Monde, cle: string, texte: string, nom?: string, sinon?: Vec): boolean {
  const l = lieuDe(m.etat, cle);
  const p = l && (placePour(m.etat, l) ?? (sinon && { x: sinon.x, y: sinon.y, loin: true }));
  if (!p) return false;
  const n = numeros(m.etat);
  const id = n.id('objet');
  const e: Pancarte = { id, type: OFFERTE.type, modele: 0, graine: n.graine(id), x: p.x, y: p.y, angle: 0, texte };
  m.etat = { ...m.etat, exterieurs: [...m.etat.exterieurs, e], compteur: n.compteur } as EtatJeu;
  inscrireOffert(m, e);
  ecrireLien(m, id, { ...lienVers(m.etat, cle, nom), ...(p.loin && { ici: { x: p.x, y: p.y } }) });
  return true;
}
/**
 * À l'ouverture d'une ancienne partie, UNE seule fois : une pancarte pour chaque famille logée dans une maison du joueur (on peut ainsi toujours changer son nom), et pour chaque
 * enclos qui a déjà un nom. L'état lui-même s'il n'y a rien à offrir. Sans place, l'enclos garde son nom, et l'on essaiera de nouveau à la prochaine ouverture.
 */
export function offrirPancartes(etat: EtatJeu): ResultatTache {
  const s = etat.simulation;
  if (!s || !etat.carte || s.seulement || s.lieux?.offertes) return { ok: true, etat };
  const logees = (s.familles?.familles ?? []).flatMap((f) => (f.terre?.facon === 'maison' && f.terre.maisonId !== undefined ? [{ cle: cleMaison(f.terre.maisonId), nom: f.nom }] : []));
  const enclos = (s.elevage?.enclos ?? []).filter((e) => e.nom);
  if (!logees.length && !enclos.length) return { ok: true, etat };
  return commander(etat, (m) => {
    for (const f of logees) if (pancarteDuLieu(m.etat, f.cle) === undefined) planterOfferte(m, f.cle, `Les ${f.nom}`);
    for (const e of enclos) {
      const cle = `enclos/${e.id}`;
      const id = pancarteDuLieu(m.etat, cle);
      if (id !== undefined) { ecrireLien(m, id, lienVers(m.etat, cle, e.nom)); ecrireDessus(m, id, e.nom!); } else if (!planterOfferte(m, cle, e.nom!, e.nom)) continue;
      m.sim.elevage = { ...m.sim.elevage!, enclos: m.sim.elevage!.enclos.map((x) => { if (x.id !== e.id) return x; const { nom: _nom, ...reste } = x; return reste; }) };
    }
    m.sim.lieux = { ...m.sim.lieux, offertes: true };
  });
}
