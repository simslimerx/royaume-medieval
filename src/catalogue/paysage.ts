import { sauvagesDuBloc } from '../carte';
import { COTE_BLOC_SAUVAGES, type Carte, type Climat, EAUX, ESSENCES, ROCHES, SOLS, type Sol } from '../carte/contrat';
import { ficheExterieur } from '../donnees/exterieur';
import type { ObjetScene } from '../rendu/contrat';
import { creerExterieur } from '../rendu/exterieur';
import { creerRocherSauvage, estRocherSauvage } from '../rendu/nature';
import { dessinerTerrain } from '../rendu/terrain';
import { bruitDoux } from '../rendu/terrain/bruit';
import { placer } from '../rendu/volume';
import { climatDe } from './saisons';
import type { Paysage } from './terrains';

/** Une petite carte d'essai par terrain, peinte avec le vrai dessin du sol et les vrais arbres de la carte. */
const COTE = 160;
const MILIEU = COTE / 2;
/** Mètres montrés de haut en bas. */
export const hauteurPaysage = (p: Paysage): number => ({ sol: 20, eau: 30, foret: 17, montagne: 44 })[p.sorte];

/** Sol d'une case. L'eau et la montagne montrent leur bord : seules, elles ne se reconnaîtraient pas. */
function solDe(p: Paysage, x: number, y: number): { sol: Sol; relief: number } {
  const flou = (bruitDoux(x / 9, y / 9, 3) - 0.5) * 7;
  const [dx, dy] = [x - MILIEU, y - MILIEU];
  if (p.sorte === 'sol') return { sol: p.sol, relief: 40 };
  if (p.sorte === 'foret') return { sol: 'foret', relief: 40 };
  if (p.sorte === 'montagne') {
    const d = Math.hypot(dx, dy * 1.15) + flou;
    return { sol: d < 17 ? 'montagne' : d < 22 ? 'coteau' : 'plaine', relief: 40 + Math.max(0, 1 - d / 24) * 170 };
  }
  // Distance signée à la berge, positive dans l'eau.
  const eau = p.eau === 'riviere' ? 4 - Math.abs(dy - 5 * Math.sin(dx / 11)) : p.eau === 'lac' ? 10 - Math.hypot(dx / 1.25, dy) + flou * 0.5 : dx + dy * 0.4 + 3 + flou * 0.6;
  return eau > 0 ? { sol: 'eau', relief: 20 } : eau > (p.eau === 'ocean' ? -6 : -1.6) ? { sol: 'rive', relief: 26 } : { sol: 'plaine', relief: 40 };
}

const cartes = new Map<string, Carte>();
function carteDe(p: Paysage): Carte {
  const cle = JSON.stringify(p);
  const connue = cartes.get(cle);
  if (connue) return connue;
  const n = COTE * COTE;
  // Le terrain de départ est loin : rien n'est dégagé pour lui.
  const carte: Carte = { graine: 11, taille: 'petite', cote: COTE, sols: new Uint8Array(n), eaux: new Uint8Array(n), relief: new Uint8Array(n), varietes: new Uint8Array(n), depart: { x: 9000, y: 9000 }, lieux: [], gisements: [] };
  for (let y = 0; y < COTE; y++) for (let x = 0; x < COTE; x++) {
    const { sol, relief } = solDe(p, x + 0.5, y + 0.5);
    const i = y * COTE + x;
    carte.sols[i] = SOLS.indexOf(sol);
    carte.relief[i] = Math.round(relief);
    if (sol === 'eau' && p.sorte === 'eau') carte.eaux[i] = EAUX.indexOf(p.eau);
    if (sol === 'foret' && p.sorte === 'foret') carte.varietes[i] = ESSENCES.indexOf(p.essence);
    if (sol === 'montagne' && p.sorte === 'montagne') carte.varietes[i] = ROCHES.indexOf(p.roche);
  }
  cartes.set(cle, carte);
  return carte;
}

/** Le terrain et ce qui y pousse, centrés sur (0, 0). `l`, `h` : place à couvrir (m). */
export function peindrePaysage(p: Paysage, l: number, h: number, climat: Climat = climatDe('ete')): ObjetScene[] {
  const carte = carteDe(p);
  const [x0, y0] = [Math.floor(MILIEU - l / 2) - 1, Math.floor(MILIEU - h / 2) - 1];
  const [largeur, hauteur] = [Math.ceil(l) + 3, Math.ceil(h) + 3];
  const sol: ObjetScene = {
    couche: 'sol',
    dessiner(ctx, env) {
      ctx.save();
      ctx.translate(x0 - MILIEU, y0 - MILIEU);
      dessinerTerrain(ctx, carte, x0, y0, largeur, hauteur, { echelle: env.pxParM, climat });
      ctx.restore();
    },
  };
  const B = COTE_BLOC_SAUVAGES;
  const sauvages: ObjetScene[] = [];
  // Un grand arbre déborde de six mètres : ceux d'à côté comptent aussi.
  const marge = 6;
  for (let by = Math.floor((y0 - marge) / B); by * B < y0 + hauteur + marge; by++) for (let bx = Math.floor((x0 - marge) / B); bx * B < x0 + largeur + marge; bx++) {
    for (const s of sauvagesDuBloc(carte, bx, by)) {
      // Hors du cadre, feuillage et ombre compris : rien à peindre.
      const r = (ficheExterieur(s.type) as { rayon?: number } | undefined)?.rayon ?? 2.5;
      const ombre = 1.6 * r * s.echelle;
      if (s.x + ombre < -l / 2 + MILIEU || s.y + ombre < -h / 2 + MILIEU || s.x - r * s.echelle > MILIEU + l / 2 || s.y - r * s.echelle > MILIEU + h / 2) continue;
      const objets = estRocherSauvage(s.type) ? creerRocherSauvage(s, { climat }) : creerExterieur(s.type, s.x, s.y, s.angle, { modele: s.modele, graine: Math.round(s.x * 31 + s.y * 17), echelle: s.echelle });
      sauvages.push(...objets.map((o) => placer(o, -MILIEU, -MILIEU)));
    }
  }
  return [sol, ...sauvages];
}
