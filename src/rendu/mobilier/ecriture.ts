import type { TexteLibre } from '../../donnees/mobilier';
import { hacher } from '../alea';
import type { Env, Vec } from '../contrat';
import { filet } from '../meubles/outils';
import { PALETTE, alpha, lireCouleur } from '../palette';
import { versLumiere } from '../volume';
import { type Ctx, dans } from './outils';

/** Le texte du joueur, écrit sur l'objet lui-même. Trop petit pour se lire, il redevient un gribouillis. */

const FAMILLE = '"Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';
/** Hauteur de lettre, en pixels, sous laquelle on n'essaie plus d'écrire. */
const PIXELS_MIN = 8;
/** Les navigateurs arrondissent les polices minuscules : on écrit en centièmes de mètre. */
const UNITE = 0.01;
const INTERLIGNE = 1.12;

/** Largeur d'un texte pour une police de taille 1. */
export type Mesure = (texte: string) => number;

export interface MiseEnPage {
  lignes: string[];
  /** Taille de la police, en mètres. */
  taille: number;
}

/** Coupe un texte à `n` caractères, points de suspension compris. */
export function abreger(texte: string, n: number): string {
  const lettres = [...texte];
  return lettres.length <= n ? texte : `${lettres.slice(0, Math.max(0, n - 1)).join('').trimEnd()}…`;
}

/** Raccourcit une ligne jusqu'à ce qu'elle tienne dans `max`. */
function faireTenir(texte: string, max: number, mesurer: Mesure): string {
  let n = [...texte].length;
  let t = texte;
  while (n > 1 && mesurer(t) > max) t = abreger(texte, --n);
  return t;
}

/** Choisit la coupe et la taille qui remplissent le mieux la surface ; `null` si le texte est vide. */
export function mettreEnPage(brut: string, s: Pick<TexteLibre, 'largeur' | 'hauteur' | 'lignes' | 'longueurMax'>, mesurer: Mesure): MiseEnPage | null {
  const texte = abreger(brut.replace(/\s+/g, ' ').trim(), s.longueurMax);
  if (!texte) return null;
  // La ponctuation à la française (« ! », « : ») reste avec le mot qui la précède.
  const mots = texte.replace(/ ([!?:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0').split(' ');
  const coupes: string[][] = [[texte]];
  if (s.lignes === 2) for (let i = 1; i < mots.length; i++) coupes.push([mots.slice(0, i).join(' '), mots.slice(i).join(' ')]);
  const tailleDe = (l: string[]): number => Math.min(s.hauteur * (l.length === 1 ? 0.62 : 0.94 / (2 * INTERLIGNE) + 0.03), s.largeur / Math.max(...l.map(mesurer)));
  // Deux lignes seulement si on y gagne vraiment ; à taille égale, la coupe la plus équilibrée.
  const large = (l: string[]): number => Math.max(...l.map(mesurer));
  const deux = coupes.slice(1).sort((a, b) => tailleDe(b) - tailleDe(a) || large(a) - large(b))[0];
  const mieux = deux && tailleDe(deux) > tailleDe(coupes[0]!) * 1.15 ? deux : coupes[0]!;
  const taille = tailleDe(mieux);
  const min = s.hauteur * 0.16;
  if (taille >= min) return { lignes: mieux, taille };
  // Même au plus petit, ça déborde : on remplit les lignes puis on abrège.
  const max = s.largeur / min;
  if (s.lignes === 1) return { lignes: [faireTenir(texte, max, mesurer)], taille: min };
  let n = 0;
  while (n < mots.length - 1 && mesurer(mots.slice(0, n + 1).join(' ')) <= max) n++;
  const debut = mots.slice(0, Math.max(1, n)).join(' ');
  const suite = mots.slice(Math.max(1, n)).join(' ');
  return { lignes: [debut, suite].filter(Boolean).map((l) => faireTenir(l, max, mesurer)), taille: min };
}

const encreClaire = (couleur: string): boolean => lireCouleur(couleur).reduce((a, b) => a + b, 0) > 380;

/** Fausses lignes : des mots faits de jambages, stables grâce à la graine. */
function gribouiller(ctx: Ctx, s: TexteLibre, graine: number): void {
  const nb = s.lignes === 2 && s.hauteur > 0.2 ? (s.hauteur > 0.38 ? 3 : 2) : 1;
  const pas = s.hauteur / nb;
  const haut = Math.min(pas * 0.4, 0.085);
  for (let l = 0; l < nb; l++) {
    const y = (l - (nb - 1) / 2) * pas;
    const demi = (s.largeur / 2) * (0.62 + 0.3 * hacher(graine, l, 1)) * (l === nb - 1 && nb > 1 ? 0.75 : 1);
    let x = -demi;
    for (let m = 0; x < demi - haut * 0.5; m++) {
      const fin = Math.min(demi, x + haut * (1.6 + 2.6 * hacher(graine, l, m, 2)));
      const mot: Vec[] = [];
      for (let i = 0; x < fin; i++, x += haut * 0.24) {
        const montant = hacher(graine, l, m * 40 + i, 3) < 0.22 ? 0.95 : 0.45;
        mot.push({ x, y: y + (i % 2 ? haut * 0.42 : -haut * montant) });
      }
      if (mot.length > 1) filet(ctx, mot, alpha(s.encre, s.style === 'grave' ? 0.6 : 0.72), haut * 0.17);
      x += haut * 0.55;
    }
  }
}

/** Écrit sur la surface de l'objet, ou gribouille s'il n'y a rien à lire. */
export function ecrire(ctx: Ctx, env: Env, s: TexteLibre | undefined, texte: string | undefined, graine: number): void {
  if (!s) return;
  dans(ctx, s.ancre.x, s.ancre.y, s.angle ?? 0, () => {
    if (!texte?.trim()) return gribouiller(ctx, s, graine);
    ctx.font = `600 100px ${FAMILLE}`;
    const page = mettreEnPage(texte, s, (t) => ctx.measureText(t).width / 100);
    if (!page || page.taille * env.pxParM < PIXELS_MIN) return gribouiller(ctx, s, graine);
    const { lignes, taille } = page;
    const L = versLumiere(ctx);
    ctx.scale(UNITE, UNITE);
    const t = taille / UNITE;
    ctx.font = `600 ${t}px ${FAMILLE}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    const poser = (dx: number, dy: number, trait = false): void =>
      lignes.forEach((l, i) => {
        const y = (i - (lignes.length - 1) / 2) * t * INTERLIGNE + t * 0.3 + dy;
        if (trait) ctx.strokeText(l, dx, y);
        else ctx.fillText(l, dx, y);
      });
    if (s.style === 'grave') {
      // Le creux : lèvre éclairée du côté opposé à la lumière, fond sombre.
      ctx.fillStyle = alpha(PALETTE.jour, 0.75);
      poser(-L.x * t * 0.05, -L.y * t * 0.05);
      ctx.fillStyle = s.encre;
      poser(0, 0);
    } else if (s.style === 'brode') {
      ctx.strokeStyle = alpha(PALETTE.fondOmbre, 0.55);
      ctx.lineWidth = t * 0.13;
      poser(-L.x * t * 0.03, -L.y * t * 0.03, true);
      ctx.fillStyle = s.encre;
      poser(0, 0);
      // Points de fil en travers des lettres.
      ctx.strokeStyle = alpha(PALETTE.fondOmbre, 0.4);
      ctx.lineWidth = t * 0.025;
      ctx.setLineDash([t * 0.05, t * 0.06]);
      poser(0, 0, true);
    } else if (s.style === 'craie') {
      ctx.fillStyle = alpha(s.encre, 0.9);
      poser(0, 0);
      // Poudre au bord des lettres.
      ctx.strokeStyle = alpha(s.encre, 0.3);
      ctx.lineWidth = t * 0.09;
      ctx.setLineDash([t * 0.03, t * 0.07]);
      poser(0, 0, true);
    } else {
      if (!encreClaire(s.encre)) {
        // Bois poncé sous les lettres : les joints des planches ne les barrent plus.
        ctx.strokeStyle = alpha('#e2bd85', 0.42);
        for (const k of [0.34, 0.18]) {
          ctx.lineWidth = t * k;
          poser(0, 0, true);
        }
      }
      // Peinture un peu épaisse : une ombre au pied d'une encre claire, un reflet sous une encre sombre.
      ctx.fillStyle = encreClaire(s.encre) ? alpha(PALETTE.fondOmbre, 0.6) : alpha(PALETTE.jour, 0.35);
      poser(-L.x * t * 0.045, -L.y * t * 0.045);
      ctx.fillStyle = s.encre;
      poser(0, 0);
    }
  });
}
