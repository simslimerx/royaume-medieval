import type { Dallage, Masque } from '../contrat';
import type { Boite } from '../../rendu/formes';
import { type Carte, COTE_CELLULE_BROUILLARD } from '../../carte/contrat';
import { contientPlage } from '../../modele/masque';
import type { Demande } from './atelier';
import { type Ilot, cleIlots, ilotsSous, pourAtelier } from './dallages';
import type { Etape } from './etapes';
import { type Fouilles, SANS_SAISON, cleFouilles } from './fouilles-dessin';
import type { Image } from './gl';

/**
 * Le sol de la carte, en tuiles carrées attachées au monde. Chaque niveau double la finesse du précédent : une tuile
 * manquante est remplacée par le morceau correspondant d'une tuile plus grossière. Seul ce qui est visible est demandé.
 * Les sols peints dehors sont peints DANS ces tuiles : ils arrivent avec l'herbe, sans couture, et sous toutes les ombres.
 */

/** Côté utile d'une tuile, en pixels ; un pixel de bord en plus tout autour, pour des raccords invisibles. */
export const TUILE_SOL = 256;
const PLEINE = TUILE_SOL + 2;

/** Pixels par mètre des tuiles, par famille : dessin détaillé, carte ancienne vue de loin, voile du brouillard. */
export const NIVEAUX = {
  sol: [2, 4, 8, 16, 32, 64, 128, 256],
  ancien: [0.5, 1, 2, 4],
  voile: [0.5, 1, 2, 4, 8, 16, 32],
} as const;
export type Famille = keyof typeof NIVEAUX;

/** Premier niveau assez fin : une tuile n'est jamais étirée de plus d'un quart (sauf au-delà du dernier niveau). */
export function niveauPour(famille: Famille, px: number): number {
  const liste: readonly number[] = NIVEAUX[famille];
  return liste.find((n) => n >= px / 1.25) ?? liste[liste.length - 1]!;
}

export interface TuilePosee {
  /** Case voulue, stable d'une image à l'autre : `niveau/i,j`. */
  id: string;
  image: Image;
  /** Place dans le monde (m) et dans l'image (0..1). */
  r: Boite;
  u: Boite;
  /** La même tuile à l'étape de climat voisine (ou `image` si elle manque ; `melee` est alors faux). */
  seconde: Image;
  melee: boolean;
  /** Vrai si l'image est au niveau demandé. */
  exacte: boolean;
}

export interface Couverture {
  poses: TuilePosee[];
  /** Places sans aucune image. */
  manquent: Boite[];
  /** Nombre de tuiles qui ne sont pas encore à leur niveau. */
  inexactes: number;
}

/** Tuiles d'un niveau qui recouvrent une zone, sans sortir de la carte. */
export function casesTuiles(zone: Boite, niveau: number, cote: number): { i: number; j: number; r: Boite }[] {
  const c = TUILE_SOL / niveau;
  const res: { i: number; j: number; r: Boite }[] = [];
  const [x1, y1] = [Math.min(zone.x1, cote), Math.min(zone.y1, cote)];
  for (let j = Math.floor(Math.max(0, zone.y0) / c); j * c < y1; j++) {
    for (let i = Math.floor(Math.max(0, zone.x0) / c); i * c < x1; i++) res.push({ i, j, r: { x0: i * c, y0: j * c, x1: Math.min(cote, (i + 1) * c), y1: Math.min(cote, (j + 1) * c) } });
  }
  return res;
}

/** Morceau de la tuile (i, j) d'un niveau qui correspond à une place du monde. */
export function morceau(r: Boite, niveau: number, i: number, j: number): Boite {
  const c = TUILE_SOL / niveau;
  const u = (v: number, o: number): number => ((v - o) * niveau + 1) / PLEINE;
  return { x0: u(r.x0, i * c), y0: u(r.y0, j * c), x1: u(r.x1, i * c), y1: u(r.y1, j * c) };
}

/** Le bord du voile ondule et s'adoucit sur un peu plus d'une cellule. */
const PORTEE_VOILE = 2;

/** Cellules découvertes autour d'une place : 'tout', 'rien', ou leur dessin exact (il sert de clé). */
export function etatVoile(m: Masque, r: Boite): string {
  const c = COTE_CELLULE_BROUILLARD;
  const borne = (v: number, max: number): number => Math.max(0, Math.min(max, v));
  const x0 = borne(Math.floor(r.x0 / c) - PORTEE_VOILE, m.largeur - 1);
  const x1 = borne(Math.ceil(r.x1 / c) + PORTEE_VOILE, m.largeur);
  const y0 = borne(Math.floor(r.y0 / c) - PORTEE_VOILE, m.hauteur - 1);
  const y1 = borne(Math.ceil(r.y1 / c) + PORTEE_VOILE, m.hauteur);
  let tout = true;
  let cle = '';
  for (let y = y0; y < y1; y++) {
    if (tout && !contientPlage(m, y, x0, x1)) tout = false;
    const l = m.lignes[y]!;
    for (let k = 0; k < l.length; k += 2) if (l[k]! < x1 && l[k + 1]! > x0) cle += `${y - y0}:${Math.max(l[k]!, x0) - x0}-${Math.min(l[k + 1]!, x1) - x0},`;
  }
  return tout ? 'tout' : cle || 'rien';
}

export interface Sources {
  /** Image en mémoire, et retenue pour l'image en cours ; ou undefined. */
  lire(cle: string): Image | undefined;
  voir(cle: string): Image | undefined;
  vouloir(cle: string, priorite: number, creer: () => Demande): void;
}

export class Pavage {
  /** État du voile par tuile, pour chaque dessin du brouillard encore en usage (celui du jeu, le montré, le suivant). */
  private readonly voiles = new WeakMap<Masque, Map<string, string>>();

  constructor(
    private readonly cote: number,
    /** Distingue deux cartes dans une même mémoire. */
    private readonly nom: string,
    private readonly sources: Sources,
    private readonly carte: Carte | null = null,
  ) {}

  private dallages: readonly Dallage[] = [];
  /** Îlots de sol peint sous chaque tuile, tant que rien ne change. */
  private dessous = new Map<string, { ilots: readonly Ilot[]; cle: string }>();
  /** Dernière image eue pour chaque place : elle reste montrée pendant qu'on repeint la tuile avec son nouveau sol. */
  private readonly dernieres = new Map<string, string>();

  poserDallages(dallages: readonly Dallage[] = []): void {
    if (dallages === this.dallages || (!dallages.length && !this.dallages.length)) return;
    this.dallages = dallages;
    this.dessous = new Map();
  }
  private fouilles: Fouilles | null = null;
  private creusees = new Map<string, string>();
  /** Clés déjà faites pour chaque vue : on passe d'un étage de la mine à l'autre sans les refaire. */
  private readonly connues = new WeakMap<Fouilles, Map<string, string>>();
  /** Canaux, carrières et mines : seules les tuiles qu'ils touchent changent de clé, et l'ancienne reste là en attendant. */
  poserFouilles(f: Fouilles | null): void {
    if (f === this.fouilles) return;
    this.fouilles = f;
    this.creusees = (f && this.connues.get(f)) ?? new Map();
    if (f) this.connues.set(f, this.creusees);
  }
  /** Le temps d'un préparatif, demande les tuiles d'un autre étage. */
  avec(f: Fouilles, faire: () => void): void {
    const la = this.fouilles;
    this.poserFouilles(f);
    faire();
    this.poserFouilles(la);
  }
  private creusee(famille: 'sol' | 'ancien', n: number, i: number, j: number): string {
    if (!this.fouilles || !this.carte) return '';
    const id = `${famille}/${n}/${i}/${j}`;
    let q = this.creusees.get(id);
    if (q === undefined) {
      const c = TUILE_SOL / n;
      this.creusees.set(id, (q = cleFouilles(this.carte, this.fouilles, { x0: i * c, y0: j * c, x1: (i + 1) * c, y1: (j + 1) * c }, famille === 'ancien')));
    }
    return q;
  }
  private sousTuile(n: number, i: number, j: number): { ilots: readonly Ilot[]; cle: string } {
    const id = `${n}/${i}/${j}`;
    let q = this.dessous.get(id);
    if (!q) {
      const c = TUILE_SOL / n;
      const ilots = ilotsSous(this.dallages, { x0: i * c, y0: j * c, x1: (i + 1) * c, y1: (j + 1) * c });
      this.dessous.set(id, (q = { ilots, cle: cleIlots(ilots) }));
    }
    return q;
  }

  cle(famille: 'sol' | 'ancien', niveau: number, i: number, j: number, climat: string): string {
    const creusee = this.creusee(famille, niveau, i, j);
    // Au cœur de la montagne, ni saison ni sol peint.
    if (creusee.startsWith(SANS_SAISON)) return `T${this.nom}|${famille}|${niveau}|${i}|${j}|${creusee}`;
    const nue = `T${this.nom}|${famille}|${niveau}|${i}|${j}|${climat}${creusee}`;
    return famille === 'sol' && this.dallages.length ? nue + this.sousTuile(niveau, i, j).cle : nue;
  }

  /** L'image d'une tuile ; à défaut, celle d'avant le dernier coup de pinceau (`vieille`). */
  private chercher(famille: 'sol' | 'ancien', n: number, i: number, j: number, etape: Etape): { image: Image; vieille: boolean } | undefined {
    const cle = this.cle(famille, n, i, j, etape.cle);
    const image = this.sources.lire(cle);
    if (famille === 'ancien' && !this.fouilles) return image && { image, vieille: false };
    const place = `${famille === 'ancien' ? 'a' : ''}${n}/${i}/${j}/${etape.cle}${this.fouilles?.etage ? `/${this.fouilles.etage.n}` : ''}`;
    if (image) {
      this.dernieres.set(place, cle);
      if (this.dernieres.size > 6000) this.dernieres.clear();
      return { image, vieille: false };
    }
    const avant = this.dernieres.get(place);
    const vieille = avant && avant !== cle ? this.sources.lire(avant) : undefined;
    return vieille && { image: vieille, vieille: true };
  }

  /**
   * Tuiles à poser pour couvrir une zone ; ce qui manque est demandé, du centre de `vue` vers les bords.
   * `ignorer` : place entièrement sous le brouillard. `seconde` : étape voisine, à mêler à la première.
   */
  couvrir(famille: 'sol' | 'ancien', zone: Boite, niveau: number, etape: Etape, priorite: number, ignorer: (r: Boite) => boolean, seconde: Etape | null = null): Couverture {
    const poses: TuilePosee[] = [];
    const manquent: Boite[] = [];
    let inexactes = 0;
    const [cx, cy] = [(zone.x0 + zone.x1) / 2, (zone.y0 + zone.y1) / 2];
    const portee = Math.max(1, Math.hypot(zone.x1 - zone.x0, zone.y1 - zone.y0) / 2);
    const demander = (n: number, i: number, j: number, p: number): { image: Image; vieille: boolean } | undefined => {
      const q = this.chercher(famille, n, i, j, etape);
      if (!q || q.vieille) {
        const cle = this.cle(famille, n, i, j, etape.cle);
        const ilots = famille === 'sol' && this.dallages.length ? this.sousTuile(n, i, j).ilots : [];
        const fouilles = this.creusee(famille, n, i, j) ? this.fouilles! : undefined;
        this.sources.vouloir(cle, p, () => ({ type: 'tuile', cle, famille, niveau: n, i, j, climat: etape.climat, ...(ilots.length && { ilots: pourAtelier(ilots) }), ...(fouilles && { fouilles }) }));
      }
      return q;
    };
    const lire = (n: number, i: number, j: number, e = etape): Image | undefined => this.chercher(famille, n, i, j, e)?.image;
    const plusBas = NIVEAUX[famille][0]!;
    const plusHaut = NIVEAUX[famille][NIVEAUX[famille].length - 1]!;
    const poser = (id: string, image: Image, r: Boite, n: number, i: number, j: number, exacte: boolean): void => {
      const voisine = seconde ? lire(n, i, j, seconde) : undefined;
      poses.push({ id, image, seconde: voisine ?? image, melee: !!voisine, r, u: morceau(r, n, i, j), exacte });
    };
    for (const { i, j, r } of casesTuiles(zone, niveau, this.cote)) {
      if (ignorer(r)) continue;
      const id = `${niveau}/${i},${j}`;
      const loin = Math.hypot((r.x0 + r.x1) / 2 - cx, (r.y0 + r.y1) / 2 - cy) / portee;
      const la = demander(niveau, i, j, priorite + Math.min(1, loin) * 0.15);
      if (!la || la.vieille) inexactes++;
      if (la) {
        poser(id, la.image, r, niveau, i, j, !la.vieille);
        continue;
      }
      // On vient de reculer : quatre tuiles plus fines valent celle qui manque.
      if (niveau * 2 <= plusHaut) {
        const filles = [0, 1, 2, 3].map((k) => ({ i: i * 2 + (k & 1), j: j * 2 + (k >> 1) }));
        const c = TUILE_SOL / niveau / 2;
        const places = filles.map((f) => ({ x0: f.i * c, y0: f.j * c, x1: Math.min(this.cote, (f.i + 1) * c), y1: Math.min(this.cote, (f.j + 1) * c) })).map((q, k) => ({ q, f: filles[k]! })).filter(({ q }) => q.x1 > q.x0 && q.y1 > q.y0);
        const images = places.map(({ f }) => lire(niveau * 2, f.i, f.j));
        if (images.every(Boolean)) {
          places.forEach(({ q, f }, k) => poser(`${id}/${k}`, images[k]!, q, niveau * 2, f.i, f.j, false));
          continue;
        }
      }
      let trouve = false;
      for (let n = niveau / 2, a = i, b = j; n >= plusBas; n /= 2) {
        a = Math.floor(a / 2);
        b = Math.floor(b / 2);
        // Une tuile deux fois plus grossière en remplace quatre : l’écran est presque net en quatre fois moins de temps.
        const parent = n === Math.max(plusBas, niveau / 2) ? demander(n, a, b, priorite - 0.3)?.image : lire(n, a, b);
        if (!parent) continue;
        poser(id, parent, r, n, a, b, false);
        trouve = true;
        break;
      }
      if (!trouve) manquent.push(r);
    }
    return { poses, manquent, inexactes };
  }

  /** Une zone est-elle entièrement couverte à ce niveau ? */
  complet(famille: 'sol' | 'ancien', zone: Boite, niveau: number, etape: Etape, ignorer: (r: Boite) => boolean): boolean {
    if (!(NIVEAUX[famille] as readonly number[]).includes(niveau)) return false;
    return casesTuiles(zone, niveau, this.cote).every(({ i, j, r }) => ignorer(r) || !!this.chercher(famille, niveau, i, j, etape));
  }

  /**
   * Niveau à montrer pour que tout l'écran ait la même finesse : le plus fin qui le couvre en entier. `voulu` seulement
   * s'il est complet, ou s'il était déjà montré (la carte glisse : on ne revient pas en arrière pour un bord).
   */
  niveauUni(famille: 'sol' | 'ancien', zone: Boite, voulu: number, deja: number, etape: Etape, ignorer: (r: Boite) => boolean): number {
    if (deja === voulu) {
      const cases = casesTuiles(zone, voulu, this.cote).filter(({ r }) => !ignorer(r));
      const la = cases.filter(({ i, j }) => this.chercher(famille, voulu, i, j, etape)).length;
      // Sauf si l'on a sauté ailleurs : presque rien n'est là.
      if (la * 2 >= cases.length) return voulu;
    }
    for (const n of [voulu, voulu * 2, voulu / 2, voulu * 4, voulu / 4, voulu / 8]) if (this.complet(famille, zone, n, etape, ignorer)) return n;
    return Math.max(NIVEAUX[famille][0]!, voulu / 2);
  }

  private etat(m: Masque, r: Boite, id: string): string {
    let etats = this.voiles.get(m);
    if (!etats) this.voiles.set(m, (etats = new Map()));
    let e = etats.get(id);
    if (e === undefined) etats.set(id, (e = etatVoile(m, r)));
    return e;
  }

  /** Cette place est-elle entièrement cachée ? */
  cachee(m: Masque, r: Boite): boolean {
    return this.etat(m, r, `${r.x0},${r.y0},${r.x1}`) === 'rien';
  }

  /** Voile à poser par-dessus la scène. Une tuile change de clé seulement si des cellules voisines ont changé. */
  voiler(m: Masque, zone: Boite, voulu: number, priorite: number): { poses: TuilePosee[]; manquent: Boite[]; net: boolean } {
    const vues = this.voilerA(m, zone, voulu, priorite);
    if (!vues.manquent.length) return { ...vues, net: true };
    // En attendant, un voile déjà peint pour un autre zoom, d'un seul tenant.
    for (const n of [voulu * 2, voulu / 2, voulu * 4, voulu / 4, voulu / 8, 0.5]) {
      if (!(NIVEAUX.voile as readonly number[]).includes(n)) continue;
      const autre = this.voilerA(m, zone, n, null);
      if (!autre.manquent.length) return { ...autre, net: false };
    }
    return { ...vues, net: false };
  }

  private voilerA(m: Masque, zone: Boite, niveau: number, priorite: number | null): { poses: TuilePosee[]; manquent: Boite[] } {
    const poses: TuilePosee[] = [];
    const manquent: Boite[] = [];
    for (const { i, j, r } of casesTuiles(zone, niveau, this.cote)) {
      const id = `v${niveau}/${i},${j}`;
      const etat = this.etat(m, r, id);
      if (etat === 'tout') continue;
      const cle = `V${this.nom}|${niveau}|${i}|${j}|${etat}`;
      const image = this.sources.lire(cle);
      if (image) poses.push({ id, image, seconde: image, melee: false, r, u: morceau(r, niveau, i, j), exacte: true });
      else {
        manquent.push(r);
        if (priorite !== null) this.sources.vouloir(cle, priorite, () => ({ type: 'voile', cle, niveau, i, j, decouvert: extrait(m, r) }));
      }
    }
    return { poses, manquent };
  }
}

/** Seules les lignes utiles partent chez l'ouvrier ; les autres sont vides (elles ne sont pas lues). */
function extrait(m: Masque, r: Boite): Masque {
  const c = COTE_CELLULE_BROUILLARD;
  const [a, b] = [Math.floor(r.y0 / c) - 5, Math.ceil(r.y1 / c) + 5];
  return { largeur: m.largeur, hauteur: m.hauteur, lignes: m.lignes.map((l, y) => (y >= a && y <= b ? l : [])) };
}
