import type { MateriauToit } from '../../donnees/materiaux';
import { hacher } from '../alea';
import type { Env, Vec } from '../contrat';
import { etatDe } from '../exterieur/saisons';
import { eclatMetal } from '../metaux';
import { PALETTE, assombrir, eclaircir, melanger, varierDe } from '../palette';
import type { Toit } from './geometrie-toit';
import { dallesDeToit, ecaillesMotif, epi, feuillesMetal } from './textures-riches';

type Ctx = CanvasRenderingContext2D;

/** Le toit tel qu'il est à peindre maintenant : ses métaux la nuit, sa neige l'hiver. */
export interface ToitDuMoment extends MateriauToit {
  hiver?: { neige: number; nuit: number };
}

/** Toits dont une partie brille : ce sont les seuls dont le dessin change la nuit. */
export const toitBrillant = (m: MateriauToit): boolean => m.texture === 'cuivre' || m.texture === 'ecailles_dorees' || m.texture === 'vernissees';

/**
 * Le même toit, avec ses métaux avivés pour la nuit : écailles d'or, faîtages et épis dorés, cuivre à nu.
 * Le vert-de-gris ne l'est qu'à peine, pour rester un métal verdi et non une lampe. Le jour, rend `m` tel quel.
 */
export function toitDeNuit(recu: MateriauToit, env: Env): ToitDuMoment {
  const etat = etatDe(env);
  const m: ToitDuMoment = etat ? { ...recu, hiver: { neige: etat.neige, nuit: env.nuit } } : recu;
  if ((env.nuit <= 0.004 && !env.metal) || !toitBrillant(m)) return m;
  const vif = (c: string | undefined): string | undefined => c && eclatMetal(c, env);
  const patine = (c: string): string => (m.texture === 'cuivre' ? eclatMetal(c, env, 0.15) : c);
  return {
    ...m,
    teinte: patine(m.teinte),
    teinteClaire: patine(m.teinteClaire),
    // Tuiles vernissées : l'or des filets, pas le rouge des cœurs ; leurs épis sont en terre émaillée verte.
    teintes: m.teintes?.map((c, i) => (i === 0 ? vif(c)! : c)),
    teinteFaitage: vif(m.teinteFaitage),
    epis: m.texture === 'vernissees' ? m.epis : vif(m.epis),
  };
}

const modulo = (a: number, n: number): number => ((a % n) + n) % n;

/** Couverture d'un pan pour les toits ajoutés ; `milieu` centre le motif sur le pan. Renvoie faux pour les quatre toits d'origine. */
export function couvrirRiche(ctx: Ctx, m: MateriauToit, poly: readonly Vec[], angle: number, graine: number, teinte: string, milieu: number): boolean {
  const [rang, largeur] = m.pose ?? [0.25, 0.22];
  const n = m.motif ?? 5;
  const base = { graine, angle, usure: m.usure, rang, largeur, milieu };
  const accent = (k: number): string => m.teintes?.[k] ?? m.teinteClaire;
  switch (m.texture) {
    case 'tuiles_plates': {
      const cuisson = [assombrir(teinte, 0.3), assombrir(teinte, 0.14), teinte, melanger(teinte, PALETTE.toitChaume, 0.35), melanger(teinte, PALETTE.toitRouge, 0.35)];
      ecaillesMotif(ctx, poly, {
        ...base, forme: 'plate', desordre: 1, reflet: 0.24, contour: assombrir(m.teinte, 0.74),
        couleur: (_r, p, q, h) => varierDe(cuisson[Math.floor(hacher(p, q, graine, 9) * 4.99)]!, h, hacher(p, q, graine, 8), 0.1),
      });
      return true;
    }
    case 'vernissees':
      ecaillesMotif(ctx, poly, {
        ...base, forme: 'plate', desordre: 0.18, reflet: 0.55, contour: assombrir(m.teinte, 0.78),
        couleur(r, p, q, h) {
          const u = modulo(p, n);
          const v = modulo(q, n);
          // Liseré à l'égout, puis un filet de losanges et un cœur au milieu de chacun.
          const filet = r === 1 || (r > 1 && (u === 0 || v === 0));
          const coeur = r === 0 || (Math.abs(u - n / 2) <= 1 && Math.abs(v - n / 2) <= 1);
          return varierDe(filet ? accent(0) : coeur ? accent(1) : teinte, h, hacher(p, q, graine, 8), 0.12);
        },
      });
      return true;
    case 'ecailles_dorees': {
      const or = accent(0);
      ecaillesMotif(ctx, poly, {
        ...base, forme: 'arrondie', desordre: 0.1, reflet: 0.34, contour: assombrir(m.teinte, 0.7),
        couleur(r, p, q, h) {
          // Un rang d'or, puis une écaille dorée sur deux : une dentelle qui revient tous les `n` rangs.
          const k = modulo(r, n);
          const dore = k === 0 || (k === 1 && modulo(p, 2) === 0);
          if (!dore) return varierDe(teinte, h, hacher(p, q, graine, 8), 0.13);
          return varierDe(h > 0.8 ? eclaircir(or, 0.35) : h < 0.2 ? assombrir(or, 0.18) : or, h, 0.5, 0.08);
        },
      });
      return true;
    }
    case 'cuivre':
    case 'plomb': {
      const cuivre = m.texture === 'cuivre';
      feuillesMetal(ctx, poly, { graine, angle, teinte, nu: accent(0), usure: m.usure, longueur: rang, largeur, milieu, patine: cuivre ? 1 : 0.4, joint: cuivre ? 0.058 : 0.1 });
      return true;
    }
    case 'lauzes':
      // Même écart de lumière que la teinte principale du pan.
      dallesDeToit(ctx, poly, { graine, angle, usure: m.usure, rang, largeur, teintes: [teinte, ...(m.teintes ?? []).map((c) => melanger(c, teinte, 0.2))] });
      return true;
    default:
      return false;
  }
}

/** Un épi à chaque bout de faîtage, ou au sommet d'un toit pointu. */
export function poserEpis(ctx: Ctx, toit: Toit, teinte: string, graine: number): void {
  const sommets: Vec[] = [];
  const ajouterSommet = (p: Vec): void => {
    if (!sommets.some((s) => Math.hypot(s.x - p.x, s.y - p.y) < 0.6)) sommets.push(p);
  };
  for (const l of toit.lignes) if (l.type === 'faitage') [l.a, l.b].forEach(ajouterSommet);
  for (const l of toit.lignes) if (l.type === 'aretier') ajouterSommet(toit.altitude(l.a) > toit.altitude(l.b) ? l.a : l.b);
  sommets.forEach((p, i) => epi(ctx, p, 0.2, teinte, graine + i));
}
