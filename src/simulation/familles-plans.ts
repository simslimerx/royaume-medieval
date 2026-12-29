import type { ExterieurPose, MeublePose, TracePose } from '../jeu/contrat';
import type { PlanMaison } from '../modele/plan';
import { versMonde } from '../modele/geometrie';
import { versMurs } from '../modele/pont';
import { creerAlea } from '../rendu/alea';
import type { Vec } from '../rendu/contrat';
import { ETAPES_CHANTIER } from './donnees/chantiers';
import { CHANTIER_FAMILLE } from './donnees/familles';
import type { ChantierFamille, Famille, TerreFamille } from './familles-etat';

/**
 * La maison d'une famille et son jardin, dessinés d'après la famille et la forme de sa parcelle. Même famille, même parcelle : même maison. Deux
 * voisins n'ont jamais la même (`signature`). La parcelle se voit d'abord « de face » : largeur `L` le long de la rue, profondeur `P`, la rue en bas ;
 * puis tout tourne d'un, deux ou trois quarts de tour vers la rue choisie.
 */
export type Parcelle = NonNullable<TerreFamille['parcelle']>;
/** Le côté de la parcelle qui donne sur la rue, en quarts de tour depuis le bas. */
export type Cote = 0 | 1 | 2 | 3;
/** Écart entre la maison et le bord du fond et du côté (m) ; demi-largeur de l'entrée de la clôture. */
const [FOND, FLANC, ENTREE] = [1.1, 1.1, 0.95];

const repere = (p: Parcelle, cote: Cote): { L: number; P: number; monde: (q: Vec) => Vec; angle: number } => {
  const [L, P] = cote % 2 ? [p.h, p.l] : [p.l, p.h];
  const angle = (cote * Math.PI) / 2;
  const centre = { x: p.x + p.l / 2, y: p.y + p.h / 2, angle };
  const rond = (v: number): number => Math.round(v * 1000) / 1000;
  return { L, P, angle, monde: (q) => { const r = versMonde(centre, { x: q.x - L / 2, y: q.y - P / 2 }); return { x: rond(r.x), y: rond(r.y) }; } };
};
/** Le milieu de chaque côté de la parcelle, un pas dehors : de là on choisit la rue. */
export const devant = (p: Parcelle, cote: Cote): Vec => { const r = repere(p, cote); return r.monde({ x: r.L / 2, y: r.P + 0.7 }); };

const MURS = ['bois', 'torchis'] as const;
const TOITS = ['chaume', 'bardeaux'] as const;
const FORMES = ['simple', 'pan', 'aile'] as const;
const quart = (v: number): number => Math.round(v * 4) / 4;

/** Ce qui se voit du dehors : deux maisons de même signature se ressembleraient. */
export const signature = (h: PlanMaison): string => `${h.toit}|${h.pieces[0]!.mur}|${h.pieces.map((q) => q.contour.map((p) => `${Math.round(p.x * 20)},${Math.round(p.y * 20)}`).join(' ')).join('/')}|${h.ouvertures.map((o) => `${o.type}${o.pieceId}${o.cote}`).join()}`;

export interface ChezEux extends Pick<Famille, 'maison' | 'meubles' | 'exterieurs' | 'traces' | 'chantier'> {
  maison: PlanMaison;
  /** L'entrée de la parcelle, un pas dehors. */
  entree: Vec;
}
function essayer(f: Pick<Famille, 'id' | 'nom' | 'numero' | 'membres' | 'metier' | 'bourse'>, p: Parcelle, cote: Cote, essai: number): ChezEux {
  const a = creerAlea(f.numero * 7919 + essai * 104729 + p.x * 31 + p.y * 17 + 5);
  const { L, P, monde, angle } = repere(p, cote);
  const n = f.membres.length;
  // La maison : assez grande pour y coucher tout le monde, assez petite pour la parcelle.
  const surface = 10 + 2.2 * n;
  let forme = a.choix(FORMES);
  const l = quart(Math.max(3.75, Math.min(L - 2.6, 6.5, Math.sqrt(surface * (1.1 + 0.5 * a.suivant())))));
  const h = quart(Math.max(3.75, Math.min(P - 3.4, 5, surface / l)));
  if (forme === 'aile' && P - h < 5) forme = 'pan';
  const aile = quart(l * 0.45);
  const contour: Vec[] = forme === 'aile' ? [{ x: 0, y: 0 }, { x: l, y: 0 }, { x: l, y: h }, { x: aile, y: h }, { x: aile, y: h + 1.25 }, { x: 0, y: h + 1.25 }]
    : forme === 'pan' ? [{ x: 0, y: 0 }, { x: l, y: 0 }, { x: l, y: h }, { x: 1, y: h }, { x: 0, y: h - 1 }] : [{ x: 0, y: 0 }, { x: l, y: 0 }, { x: l, y: h }, { x: 0, y: h }];
  const aGauche = a.suivant() < 0.5;
  const u0 = aGauche ? FLANC : L - FLANC - l;
  const id = f.id;
  // La porte : sur la rue le plus souvent ; sur le côté libre s'il y a la place d'y passer.
  const libre = L - l - FLANC;
  const lateral = libre > 3.6 && a.suivant() < 0.4 && !(forme === 'aile' && !aGauche);
  const depuis = forme === 'aile' ? aile : forme === 'pan' ? 1 : 0;
  // Sur le devant, on compte de droite à gauche : 0 est le coin de droite.
  const t = quart(20 * (forme === 'aile' ? 0.5 : 0.3 + 0.4 * a.suivant())) / 20;
  const porte = lateral ? { cote: aGauche ? 1 : contour.length - 1, position: aGauche ? (h - 0.95) / h : 0.95 / h, x: aGauche ? l : 0, y: h - 0.95 } : { cote: 2, position: t, x: l - (l - depuis) * t, y: h };
  const devantPorte: Vec = lateral ? { x: porte.x + (aGauche ? 0.95 : -0.95), y: porte.y } : { x: porte.x, y: porte.y + 0.95 };
  const o = monde({ x: u0, y: FOND });
  const trace: PlanMaison = {
    id: `${id}/maison`, x: o.x, y: o.y, angle, graine: 1 + Math.floor(a.suivant() * 9000), toit: a.choix(TOITS), proprietaire: id, habitude: 'nuit',
    pieces: [{ id: `${id}/salle`, contour, sol: f.bourse >= 220 ? 'bois' : 'terre_battue', mur: a.choix(MURS) }],
    ouvertures: [
      { id: `${id}/porte`, type: 'porte', pieceId: `${id}/salle`, cote: porte.cote, position: porte.position, largeur: 0.95, style: 'porte_planches' },
      { id: `${id}/f1`, type: 'fenetre', pieceId: `${id}/salle`, cote: 0, position: 0.25 + 0.5 * a.suivant(), largeur: 0.7, style: 'volet_bois' },
      // Du côté qui n'a pas la porte ; dans une maison à pan coupé, le côté gauche est plus court.
      { id: `${id}/f2`, type: 'fenetre', pieceId: `${id}/salle`, cote: porte.cote === 1 ? contour.length - 1 : 1, position: 0.5, largeur: 0.6, style: 'volet_bois' },
    ],
  };
  // Faite de murs, comme toutes les maisons du jeu : une forme en L y devient des morceaux que toutes les règles savent lire.
  let compte = 0;
  const maison = versMurs(trace, (genre) => `${id}/${genre}-${++compte}`) ?? trace;
  // Dedans : les lits au fond, le foyer devant, loin de la porte.
  const lits = Math.min(n, Math.floor((l - 0.4) / 1));
  const pas = Math.min(1.25, (l - 0.4) / lits);
  const meuble = (nom: string, type: string, x: number, y: number, an: number, modele: number): MeublePose => ({ id: `${id}/${nom}`, type, modele, graine: 1 + Math.floor(a.suivant() * 900), maisonId: maison.id, x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, angle: an });
  const feu = lateral ? { x: l / 2, y: h - 1 } : { x: porte.x > (l + depuis) / 2 || forme === 'aile' ? Math.max(0.95, (porte.x - 0.5) / 2) : (porte.x + 0.5 + l) / 2, y: h - 1 };
  const coin = porte.x > l / 2 || lateral && aGauche ? { x: forme === 'pan' ? 1.6 : 0.6, y: h - 0.4 } : { x: l - 0.6, y: h - 0.4 };
  const meubles: MeublePose[] = [
    ...Array.from({ length: lits }, (_, i) => meuble(`lit-${i + 1}`, i < 2 && f.bourse >= 220 ? 'lit_planches' : 'paillasse', 0.2 + pas * (i + 0.5), 1.15, 0, Math.floor(a.suivant() * 3))),
    meuble('foyer', 'foyer', feu.x, feu.y, 0, Math.floor(a.suivant() * 2)),
    meuble('coffre', f.bourse >= 120 ? 'coffre' : 'panier', coin.x, coin.y, f.bourse >= 120 ? Math.PI : 0, Math.floor(a.suivant() * 3)),
  ];
  // Dehors : l'entrée face à la porte, le potager de l'autre côté, le bois contre le bord.
  const entreeU = Math.max(1.6, Math.min(L - 1.6, u0 + devantPorte.x));
  const versDroite = entreeU < L / 2;
  const dehors = (nom: string, type: string, q: Vec, an: number, modele: number, plus: Partial<ExterieurPose> = {}): ExterieurPose => ({ id: `${id}/${nom}`, type, modele, graine: 1 + Math.floor(a.suivant() * 900), ...monde(q), angle: angle + an, ...plus });
  const potagers = Math.max(1, Math.min(4, Math.floor((p.l * p.h) / 100)));
  const large = (L - (versDroite ? entreeU : L - entreeU) - 1) / 2.7;
  const exterieurs: ExterieurPose[] = [
    // La pancarte se lit droite, quel que soit le côté de la rue.
    { ...dehors('pancarte', 'pancarte_piquet', { x: entreeU + (versDroite ? -1.25 : 1.25), y: P - 0.35 }, 0, 0, { texte: `Les ${f.nom}` }), angle: 0 },
    ...Array.from({ length: potagers }, (_, i) => {
      const [rang, ligne] = [i % Math.max(1, Math.floor(large)), Math.floor(i / Math.max(1, Math.floor(large)))];
      return dehors(`potager-${i + 1}`, 'potager', { x: versDroite ? L - 1.75 - rang * 2.7 : 1.75 + rang * 2.7, y: P - 1.45 - ligne * 2.1 }, 0, Math.floor(a.suivant() * 3), { echelle: 0.8 });
    }).filter((_, i) => Math.floor(i / Math.max(1, Math.floor(large))) * 2.1 + 2.7 < P - FOND - h - (forme === 'aile' ? 1.25 : 0)),
    dehors('bois', 'bucher', { x: aGauche ? L - 0.95 : 0.95, y: FOND + 1.2 }, aGauche ? Math.PI / 2 : -Math.PI / 2, Math.floor(a.suivant() * 3), { echelle: 0.8 }),
  ];
  const b = 0.2;
  const traces: TracePose[] = [{
    id: `${id}/cloture`, type: a.suivant() < 0.5 ? 'cloture_piquets' : 'cloture_tressee', modele: 0, graine: 1 + Math.floor(a.suivant() * 900), ferme: false,
    trace: [{ x: entreeU + ENTREE, y: P - b }, { x: L - b, y: P - b }, { x: L - b, y: b }, { x: b, y: b }, { x: b, y: P - b }, { x: entreeU - ENTREE, y: P - b }].map(monde),
  }];
  const adultes = Math.min(2, f.membres.filter((m) => m.metier).length);
  const [peu, trop] = CHANTIER_FAMILLE.jours[adultes >= 2 ? 0 : 1]!;
  const tout = (peu + Math.floor(a.suivant() * (trop - peu + 1))) * CHANTIER_FAMILLE.parJour;
  return { maison, meubles, exterieurs, traces, chantier: chantierDe(tout), entree: monde({ x: entreeU, y: P + 0.7 }) };
}
/** Part du travail de la maison qui est faite à la FIN de chacune des dix étapes. */
export const FINS: readonly number[] = CHANTIER_FAMILLE.etapes.map((_, i, l) => Math.round(l.slice(0, i + 1).reduce((s, x) => s + x, 0) * 1000) / 1000);
function chantierDe(tout: number): ChantierFamille {
  const a = (id: string): number => Math.round(FINS[ETAPES_CHANTIER.findIndex((e) => e.id === id)]! * tout * 100) / 100;
  return { fait: 0, debout: a('murs'), couverte: a('toit'), maison: tout };
}
/** Leur maison, sur cette parcelle, la rue de ce côté. `autres` : celles qui existent déjà ; on ne refait jamais la même. */
export function chezEux(f: Parameters<typeof essayer>[0], p: Parcelle, cote: Cote, autres: readonly PlanMaison[]): ChezEux {
  const pris = new Set(autres.map(signature));
  let r = essayer(f, p, cote, 0);
  for (let i = 1; i < 40 && pris.has(signature(r.maison)); i++) r = essayer(f, p, cote, i);
  return r;
}
