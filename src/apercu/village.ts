import { type Carte, COTE_DEPART, constructible, lieuEn } from '../carte';
import { ficheExterieur } from '../donnees/exterieur';
import { ficheMobilier } from '../donnees/mobilier';
import type { MeublePose } from '../jeu/contrat';
import type { PlanMaison } from '../modele/plan';
import { hacher } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import { boite, tourner } from '../rendu/formes';
import { batiments } from './plans-village';

/** Village d'essai : quinze bâtiments autour d'une place, avec jardins, enclos et rues. Toujours le même pour une carte. */

export interface MaisonVillage {
  nom: string;
  plan: PlanMaison;
  meubles: readonly (Omit<MeublePose, 'id' | 'maisonId'> & { pieceId: string })[];
  /** Cercle qui l'enferme. */
  centre: Vec;
  rayon: number;
}
export interface ObjetVillage {
  type: string;
  x: number;
  y: number;
  angle: number;
  modele: number;
  graine: number;
  texte?: string;
}
export interface TraceVillage {
  type: string;
  trace: Vec[];
  modele: number;
  graine: number;
  ferme?: boolean;
  texte?: string;
}
export interface Village {
  maisons: MaisonVillage[];
  objets: ObjetVillage[];
  traces: TraceVillage[];
  centre: Vec;
  /** Rayon de tout le village, en mètres. */
  rayon: number;
  /** Places occupées : ni route, ni arbre sauvage n'y passe. */
  pris: { x: number; y: number; r: number }[];
}

/** La rue en gravier fait le tour de la place à cette distance. */
export const RAYON_RUE = 21;

const dedans = (p: Vec, poly: readonly Vec[]): boolean =>
  poly.reduce((c, a, i) => {
    const b = poly[(i + 1) % poly.length]!;
    return a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x ? !c : c;
  }, false);

export function creerVillage(c: Carte): Village {
  const centre = { x: c.depart.x + COTE_DEPART / 2, y: c.depart.y + COTE_DEPART / 2 };
  const pris: { x: number; y: number; r: number }[] = [{ ...centre, r: 5.2 }];
  /** Rayons des rues : quatre rues pavées partent de la place. */
  const AXES = [0, 1, 2, 3].map((k) => k * (Math.PI / 2) + 0.18);
  const surRue = (p: Vec, r: number): boolean => {
    const [dx, dy] = [p.x - centre.x, p.y - centre.y];
    const d = Math.hypot(dx, dy);
    if (Math.abs(d - RAYON_RUE) < r + 2) return true;
    // Au-delà de la rue, chaque axe reste dégagé : le village a quatre sorties.
    return AXES.some((a) => Math.cos(a) * dx + Math.sin(a) * dy > 0 && Math.abs(-Math.sin(a) * dx + Math.cos(a) * dy) < r + 2.2);
  };
  const libre = (p: Vec, r: number, jeu = 0.5): boolean => {
    if (surRue(p, r) || pris.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < q.r + r + jeu)) return false;
    if (lieuEn(c, p.x, p.y, r + 1)) return false;
    for (let k = 0; k < 12; k++) for (const f of [0.5, 1.12]) if (!constructible(c, p.x + Math.cos(k * 0.5236) * r * f, p.y + Math.sin(k * 0.5236) * r * f)) return false;
    return true;
  };
  /** Première place libre en s'écartant peu à peu de la place du village. */
  const chercher = (r: number, de: number, graine: number, jeu?: number): Vec | null => {
    for (let d = de; d < 62; d += 1) {
      const depart = hacher(graine, d, 5) * 6.283;
      const n = Math.ceil((6.283 * d) / 2);
      for (let k = 0; k < n; k++) {
        const a = depart + (k / n) * 6.283;
        const p = { x: centre.x + Math.cos(a) * d, y: centre.y + Math.sin(a) * d };
        if (libre(p, r, jeu)) return p;
      }
    }
    return null;
  };

  const maisons: MaisonVillage[] = [];
  for (const [i, b] of batiments().entries()) {
    const bb = boite(b.maison.pieces.flatMap((p) => p.contour));
    const m = { x: (bb.x0 + bb.x1) / 2, y: (bb.y0 + bb.y1) / 2 };
    const rayon = Math.max(...b.maison.pieces.flatMap((p) => p.contour.map((q) => Math.hypot(q.x - m.x, q.y - m.y)))) + 0.5;
    const p = chercher(rayon, i % 3 === 0 ? 26 : 8 + rayon * 0.4, i * 31 + c.graine);
    if (!p) continue;
    pris.push({ ...p, r: rayon });
    // La porte (côté bas du plan) regarde la place, à un petit écart près.
    const angle = Math.atan2(centre.y - p.y, centre.x - p.x) - Math.PI / 2 + (hacher(i, c.graine, 7) - 0.5) * 0.5;
    const o = tourner(m, angle);
    const plan: PlanMaison = { id: `v${i}`, x: p.x - o.x, y: p.y - o.y, angle, graine: 11 + i * 7, ...b.maison };
    maisons.push({
      nom: b.nom, plan, centre: p, rayon,
      meubles: b.meubles.map((q, k) => ({ ...q, graine: i * 40 + k + 1, pieceId: (b.maison.pieces.find((r) => dedans(q, r.contour)) ?? b.maison.pieces[0]!).id })),
    });
  }

  const objets: ObjetVillage[] = [];
  const traces: TraceVillage[] = [];
  const rayonDe = (type: string): number => ((ficheMobilier(type) ?? ficheExterieur(type)) as { rayon?: number } | undefined)?.rayon ?? 1;
  const poser = (type: string, x: number, y: number, angle = 0, o: Partial<ObjetVillage> = {}): void => void objets.push({ type, x, y, angle, modele: objets.length % 2, graine: 100 + objets.length * 13, ...o });

  // La place.
  poser('fontaine', centre.x, centre.y);
  AXES.forEach((a, k) => {
    const v = (d: number, e: number): Vec => ({ x: centre.x + Math.cos(a) * d - Math.sin(a) * e, y: centre.y + Math.sin(a) * d + Math.cos(a) * e });
    for (const d of [7.5, 13.5]) {
      const p = v(d, 2.7);
      poser('lampadaire', p.x, p.y, a);
    }
    const q = v(9.2, -3.2);
    if (libre2(q, 1.1)) poser(['banc_jardin', 'horloge_publique', 'statue', 'pancarte_poteaux'][k]!, q.x, q.y, a + Math.PI / 2, k === 3 ? { texte: 'Bienvenue' } : {});
    traces.push({ type: 'route_pavee', trace: [v(2.3, 0), v(10, 0), v(RAYON_RUE - 0.4, 0)], modele: 0, graine: 20 + k });
  });
  function libre2(p: Vec, r: number): boolean {
    return !pris.slice(1).some((q) => Math.hypot(q.x - p.x, q.y - p.y) < q.r + r);
  }
  // Rue circulaire : par tronçons, là où le sol le permet.
  const N = 48;
  let tronc: Vec[] = [];
  for (let k = 0; k <= N; k++) {
    const a = AXES[0]! + (k / N) * 6.2832;
    const p = { x: centre.x + Math.cos(a) * RAYON_RUE, y: centre.y + Math.sin(a) * RAYON_RUE };
    const ok = constructible(c, p.x, p.y) && !lieuEn(c, p.x, p.y, 2);
    if (ok) tronc.push(p);
    if ((!ok || k === N) && tronc.length > 2) traces.push({ type: 'route_gravier', trace: tronc, modele: 0, graine: 40 + k });
    if (!ok) tronc = [];
  }

  // Jardins et dépendances, chacun dans le premier coin libre.
  const DEHORS = ['grande_serre', 'petite_serre', 'grenier_pilotis', 'potager', 'potager', 'potager', 'charrette', 'charrette', 'etal', 'etal', 'etal', 'kiosque', 'puits', 'puits', 'meule_foin', 'meule_foin', 'bucher', 'bucher', 'rucher_planches', 'ruche_paille', 'ruche_paille', 'ruche_tronc', 'tonneaux_caisses', 'tonneaux_caisses', 'abreuvoir', 'tas_pierres', 'tas_sable', 'cerisier', 'pommier', 'pommier', 'olivier', 'arbre_bleu', 'hetre', 'pin', 'massif_fleurs', 'massif_fleurs', 'roses', 'lavande', 'tournesols', 'tulipes', 'coquelicots', 'marguerites', 'bac_fleurs', 'bac_fleurs', 'brasero', 'brasero', 'lanterne_jardin', 'lanterne_jardin', 'lanterne_jardin', 'torche_jardin', 'torche_jardin', 'banc_jardin', 'pancarte_piquet', 'ardoise_chevalet'];
  for (const [i, type] of DEHORS.entries()) {
    const r = rayonDe(type);
    const enclos = type === 'potager' || type === 'grande_serre' || type === 'meule_foin';
    const p = chercher(r + (enclos ? 1.1 : 0.2), 8, i * 17 + 3 + c.graine, 0.3);
    if (!p) continue;
    pris.push({ ...p, r: r + (enclos ? 1.1 : 0.2) });
    const angle = (hacher(i, 9) - 0.5) * 0.8;
    poser(type, p.x, p.y, angle, type === 'pancarte_piquet' ? { texte: 'Marché' } : type === 'ardoise_chevalet' ? { texte: 'Pain frais' } : {});
    if (enclos) {
      const cote = r + 0.75;
      const coins = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => {
        const q = tourner({ x: u! * cote, y: v! * cote }, angle);
        return { x: p.x + q.x, y: p.y + q.y };
      });
      // Un côté reste ouvert d'un pas, pour entrer.
      const [a, b] = [coins[3]!, coins[0]!];
      traces.push({ type: ['cloture_piquets', 'muret_pierre', 'haie', 'cloture_tressee'][i % 4]!, trace: [...coins, { x: a.x + (b.x - a.x) * 0.6, y: a.y + (b.y - a.y) * 0.6 }], modele: 0, graine: 60 + i });
    }
  }
  // Fanions et guirlande au-dessus de la place.
  const mat = (a: number, d: number): Vec => ({ x: centre.x + Math.cos(a) * d, y: centre.y + Math.sin(a) * d });
  traces.push({ type: 'fanions', trace: [mat(0.75, 6), mat(1.35, 6)], modele: 0, graine: 80 }, { type: 'guirlande_lanternes', trace: [mat(3.9, 6), mat(4.5, 6)], modele: 1, graine: 81 });
  return { maisons, objets, traces, centre, pris, rayon: Math.max(RAYON_RUE + 3, ...pris.map((q) => Math.hypot(q.x - centre.x, q.y - centre.y) + q.r)) };
}
