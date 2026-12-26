import { MEUBLES } from '../donnees/meubles';
import { PLANS, type PlanTout } from '../donnees/plans';
import type { Ouverture, Piece } from '../modele/plan';
import type { Vec } from '../rendu/contrat';

/**
 * Quinze bâtiments meublés, de la grange au palais. Les quatre plans tout faits du jeu, les mêmes enrichis, et quelques
 * grands intérieurs écrits ici pour que la page porte autant d'objets qu'une vraie partie bien avancée.
 */

type Pose = PlanTout['meubles'][number];
export type PlanVillage = Pick<PlanTout, 'nom' | 'maison' | 'meubles'>;

const HAUT = 0;
const DROITE = Math.PI / 2;
const BAS = Math.PI;
const GAUCHE = -Math.PI / 2;

/** Pièce rectangulaire où l'on range contre les murs sans calculer : `h('coffre', 2)` pose un coffre contre le mur du haut, à x = 2. */
interface Salle {
  piece: Piece;
  h(type: string, x: number, o?: Partial<Pose>): Pose;
  b(type: string, x: number, o?: Partial<Pose>): Pose;
  g(type: string, y: number, o?: Partial<Pose>): Pose;
  d(type: string, y: number, o?: Partial<Pose>): Pose;
  /** Au milieu : place et angle libres. */
  m(type: string, x: number, y: number, angle?: number, o?: Partial<Pose>): Pose;
}
const MUR = 0.27;
function salle(id: string, x0: number, y0: number, l: number, h: number, sol: string, mur: string): Salle {
  const [x1, y1] = [x0 + l, y0 + h];
  const fond = (type: string): number => MUR + MEUBLES[type]!.h / 2;
  const pose = (type: string, x: number, y: number, angle: number, o: Partial<Pose> = {}): Pose => ({ type, x, y, angle, modele: 0, ...o });
  const contour: Vec[] = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
  return {
    piece: { id, contour, sol, mur },
    h: (t, x, o) => pose(t, x0 + x, y0 + fond(t), HAUT, o),
    b: (t, x, o) => pose(t, x0 + x, y1 - fond(t), BAS, o),
    g: (t, y, o) => pose(t, x0 + fond(t), y0 + y, GAUCHE, o),
    d: (t, y, o) => pose(t, x1 - fond(t), y0 + y, DROITE, o),
    m: (t, x, y, a = 0, o) => pose(t, x0 + x, y0 + y, a, o),
  };
}
const porte = (id: string, pieceId: string, cote: number, position: number, style: string, largeur = 0.95): Ouverture => ({ id, type: 'porte', pieceId, cote, position, largeur, style });
const fenetre = (id: string, pieceId: string, cote: number, position: number, style: string, largeur = 0.9): Ouverture => ({ id, type: 'fenetre', pieceId, cote, position, largeur, style });

/** Table entourée de sièges, deux par long côté. */
const tablee = (s: Salle, table: string, siege: string, x: number, y: number, ecart = 1.05): Pose[] => {
  const e = MEUBLES[table]!.h / 2 + MEUBLES[siege]!.h / 2 + 0.03;
  return [s.m(table, x, y), ...[-1, 1].flatMap((c) => [s.m(siege, x + c * ecart * 0.5, y - e, HAUT), s.m(siege, x + c * ecart * 0.5, y + e, BAS)])];
};

/** Échange les meubles et les matériaux d'un plan contre de plus riches ; ce qui touche un mur y reste collé. */
function enrichir(id: string, nom: string, o: { toit: string; mur: string; sols: readonly string[]; echanges: Record<string, string>; plus?: readonly Pose[] }): PlanVillage {
  const p = PLANS.find((q) => q.id === id)!;
  const meubles = p.meubles.map((m): Pose => {
    const type = o.echanges[m.type];
    if (!type) return m;
    const d = MEUBLES[m.type]!.contreMur || MEUBLES[type]!.contreMur ? (MEUBLES[type]!.h - MEUBLES[m.type]!.h) / 2 : 0;
    const { l: _l, h: _h, ...reste } = m;
    return { ...reste, type, x: m.x - Math.sin(m.angle) * d, y: m.y + Math.cos(m.angle) * d };
  });
  return {
    nom,
    maison: { toit: o.toit, ouvertures: p.maison.ouvertures.map((q) => ({ ...q, style: q.type === 'porte' ? 'porte_chene' : 'fenetre_losanges' })), pieces: p.maison.pieces.map((q, i) => ({ ...q, mur: o.mur, sol: o.sols[i % o.sols.length]! })) },
    meubles: [...meubles, ...(o.plus ?? [])],
  };
}
const tel = (id: string): PlanVillage => PLANS.find((q) => q.id === id)!;

function palais(): PlanVillage {
  const t = salle('trone', 0, 0, 9, 7, 'marbre_couleurs', 'marbre');
  const c = salle('royale', 9, 0, 6, 7, 'parquet_royal', 'marbre');
  const b = salle('bains', 0, 7, 5, 5, 'mosaique_lapis', 'marbre');
  const s = salle('tresor', 5, 7, 4, 5, 'damier', 'marbre');
  return {
    nom: 'Palais',
    maison: {
      toit: 'toit_dore', pieces: [t.piece, c.piece, b.piece, s.piece],
      ouvertures: [porte('e', 'royale', 2, 0.5, 'porte_ferree', 1.5), porte('p1', 'royale', 3, 0.4, 'porte_double', 1.4), porte('p2', 'bains', 0, 0.5, 'porte_chene'), porte('p3', 'tresor', 0, 0.5, 'porte_chene'), fenetre('f1', 'trone', 0, 0.2, 'vitrail', 1.2), fenetre('f2', 'trone', 0, 0.8, 'vitrail', 1.2), fenetre('f3', 'trone', 3, 0.5, 'vitrail', 1.2), fenetre('f4', 'royale', 1, 0.3, 'vitrail', 1.2), fenetre('f5', 'royale', 1, 0.7, 'vitrail', 1.2), fenetre('f6', 'bains', 3, 0.5, 'vitrail', 1.2)],
    },
    meubles: [
      t.m('tapis', 4.5, 3.2, 0, { l: 3, h: 4.4 }), t.h('trone', 4.5), ...tablee(t, 'table_banquet', 'chaise_haut_dossier', 4.5, 4.2, 1.6), t.m('lustre', 4.5, 2.4), t.m('torchere', 1, 0.9), t.m('torchere', 8, 0.9), t.h('armure', 2.6), t.h('armure', 6.4), t.g('buste', 1.9), t.g('armoire_joyaux', 5.4), t.m('horloge', 7.9, 2.4), t.m('instrument', 1.6, 6),
      c.h('baldaquin_dore', 3), c.m('tapis', 3, 4.6, 0, { l: 3.4, h: 2.2, modele: 1 }), c.m('fauteuil_brode', 1.9, 4.6, GAUCHE), c.m('table_ronde', 3.2, 4.6), c.d('cabinet_royal', 3.6), c.m('torchere', 1, 0.8), c.m('torchere', 5, 0.8), c.m('chat', 4.4, 5.6, 0.7), c.h('miroir', 0.95),
      b.m('bassin_marbre', 2.5, 2.7), b.b('commode', 1.4), b.m('candelabre', 4.2, 4.2), b.m('vase_fleurs', 0.8, 0.8), b.m('plante_pot', 4.3, 0.8),
      s.b('tresor_royal', 2), s.g('armoire_forte', 2.5), s.d('coffre_fort', 1.6), s.d('coffre_cloute', 3.4), s.m('lampe_huile', 2, 2.2),
    ],
  };
}

function manoir(): PlanVillage {
  const h = salle('hall', 0, 0, 5, 5, 'damier', 'pierre_taille');
  const s = salle('salon', 5, 0, 6, 5, 'parquet_panneaux', 'pierre_taille');
  const c = salle('chambre', 0, 5, 5, 4.6, 'parquet', 'pierre_taille');
  const b = salle('bureau', 5, 5, 6, 4.6, 'dalles_cabochons', 'pierre_taille');
  return {
    nom: 'Manoir',
    maison: {
      toit: 'tuiles_vernissees', pieces: [h.piece, s.piece, c.piece, b.piece],
      ouvertures: [porte('e', 'bureau', 2, 0.5, 'porte_double', 1.4), porte('p1', 'salon', 3, 0.6, 'porte_chene'), porte('p2', 'chambre', 0, 0.7, 'porte_chene'), porte('p3', 'bureau', 0, 0.25, 'porte_chene'), fenetre('f1', 'hall', 0, 0.5, 'fenetre_losanges'), fenetre('f2', 'salon', 0, 0.75, 'fenetre_saillie', 1.4), fenetre('f3', 'salon', 1, 0.6, 'fenetre_losanges'), fenetre('f4', 'chambre', 3, 0.5, 'fenetre_losanges'), fenetre('f5', 'bureau', 1, 0.5, 'fenetre_losanges')],
    },
    meubles: [
      h.m('tapis', 2.5, 2.5, 0, { l: 2.6, h: 2.6 }), h.m('horloge', 0.9, 0.9), h.g('commode', 3), h.m('candelabre', 4.2, 0.9), h.h('portrait', 3.4), h.m('vase_fleurs', 0.8, 4.2),
      s.h('grande_cheminee', 2), s.m('tapis', 2.6, 3, 0, { l: 3.4, h: 2, modele: 1 }), s.b('canape', 2.6), s.m('fauteuil', 1, 2.7, GAUCHE), s.m('fauteuil', 4.2, 2.9, DROITE), s.d('cabinet_tiroirs', 1.5), s.m('lustre', 2.8, 2.7), s.m('chien', 3.3, 1.9, 0.4), s.m('instrument', 5.2, 4.3),
      c.g('lit_courtines', 2.4), c.d('commode', 3.6), c.m('tapis', 3, 2.4, 0, { l: 1.6, h: 2.2, modele: 2 }), c.m('candelabre', 0.9, 0.8), c.b('coffre_serrure', 3.2), c.m('plante_pot', 4.4, 4),
      b.m('table_ecriture', 3, 2, 0), b.m('fauteuil', 3, 2.95, BAS), b.h('etagere', 4.6), b.d('etagere', 3.5, { modele: 1 }), b.g('etagere', 2.6), b.g('etagere', 1.2, { modele: 1 }), b.m('lampe_huile', 3.6, 1.95), b.m('chandelier', 5.3, 0.7),
    ],
  };
}

function auberge(): PlanVillage {
  const s = salle('salle', 0, 0, 9, 6, 'parquet', 'colombages');
  const c = salle('cuisine', 9, 0, 4.6, 6, 'carreaux', 'colombages');
  const d = salle('dortoir', 0, 6, 6, 4.2, 'bois', 'colombages');
  return {
    nom: 'Auberge',
    maison: {
      toit: 'tuiles_brunes', pieces: [s.piece, c.piece, d.piece],
      ouvertures: [porte('e', 'salle', 2, 0.16, 'porte_chene', 1), porte('p1', 'cuisine', 3, 0.5, 'porte_cloutee'), porte('p2', 'dortoir', 0, 0.8, 'porte_cloutee'), ...[0.2, 0.5, 0.8].map((p, i) => fenetre(`f${i}`, 'salle', 0, p, 'fenetre_croisillons')), fenetre('g', 'cuisine', 1, 0.6, 'fenetre_croisillons'), fenetre('i', 'dortoir', 3, 0.5, 'fenetre_croisillons')],
    },
    meubles: [
      ...tablee(s, 'table_ciree', 'chaise', 2.1, 2.1), ...tablee(s, 'table_ciree', 'chaise', 5, 2.1), ...tablee(s, 'table_bois', 'banc', 2.4, 4.3, 0.01).slice(0, 2), s.m('comptoir', 6.9, 4, DROITE), s.d('cellier', 1.6), s.m('tonneau', 8.35, 5.3), s.m('tonneau', 7.6, 5.4, 0, { modele: 1 }), s.g('atre_pierre', 3), s.m('lanterne', 2.1, 2.1), s.m('lanterne', 5, 2.1, 0.5, { modele: 1 }), s.m('chandelier', 4.2, 4.6), s.m('chien', 1.4, 3.3, 1.2), s.h('trophee_chasse', 3.6),
      c.h('fourneau_brique', 1.6), c.h('plan_carrele', 3.4), c.d('garde_manger', 3.2), c.d('casier_vin', 4.9), c.g('comptoir_cuisine', 1.6), c.m('table_cuisine', 2.4, 3), c.m('panier', 0.8, 5.2), c.m('lanterne', 2.4, 3), c.m('chat', 3.4, 4.2, 2),
      ...[0.95, 2.35, 3.75].map((x, i) => d.b('lit_planches', x, { modele: i })), d.m('coffre', 5.2, 3.5, DROITE), d.m('bougie', 5.2, 3.5), d.m('seau', 0.7, 0.8), d.g('banc', 1.6),
    ],
  };
}

function boulangerie(): PlanVillage {
  const s = salle('fournil', 0, 0, 6.4, 5, 'brique', 'brique');
  const r = salle('reserve', 6.4, 0.8, 3.2, 3.6, 'pierre', 'brique');
  return {
    nom: 'Boulangerie',
    maison: { toit: 'tuiles', pieces: [s.piece, r.piece], ouvertures: [porte('e', 'fournil', 2, 0.4, 'porte_cloutee'), porte('p', 'reserve', 3, 0.5, 'porte_planches'), fenetre('a', 'fournil', 3, 0.4, 'fenetre_croisillons'), fenetre('b', 'fournil', 2, 0.8, 'fenetre_croisillons'), fenetre('c', 'reserve', 1, 0.5, 'toile_ciree', 0.7)] },
    meubles: [s.h('four_double', 1.7), s.h('four_pain', 4.2), s.m('table_cuisine', 2.6, 2.9), s.g('huche_pain', 3.6), s.b('comptoir', 4.6), s.m('panier', 5.6, 3.2), s.m('panier', 5.6, 2.6, 1), s.m('billot', 3.9, 2.9), s.m('lanterne', 2.6, 2.9), r.h('sacs_grain', 0.9), r.h('sacs_grain', 2.1, { modele: 1 }), r.d('coffre_grain', 2.2), r.m('jarre', 0.7, 3), r.m('jarre', 1.3, 3.05), r.m('bougie', 2.6, 2.2)],
  };
}

function bibliotheque(): PlanVillage {
  const s = salle('lecture', 0, 0, 8, 6, 'parquet', 'pierre');
  return {
    nom: 'Bibliothèque',
    maison: { toit: 'ardoise', pieces: [s.piece], ouvertures: [porte('e', 'lecture', 2, 0.5, 'porte_double', 1.4), fenetre('a', 'lecture', 0, 0.5, 'vitrail', 1.2), fenetre('b', 'lecture', 1, 0.5, 'fenetre_losanges'), fenetre('c', 'lecture', 3, 0.5, 'fenetre_losanges')] },
    meubles: [
      ...[1.1, 2.4, 5.6, 6.9].map((x, i) => s.h('etagere', x, { modele: i % 2 })), ...[1.3, 4.7].flatMap((y) => [s.g('etagere', y), s.d('etagere', y, { modele: 1 })]), s.b('armoire', 1.4), s.b('etagere', 6.6),
      s.m('tapis', 4, 3, 0, { l: 4.4, h: 2.6 }), s.m('bureau_casiers', 2.7, 3, 0), s.m('bureau_simple', 5.3, 3, 0), s.m('fauteuil', 2.7, 3.95, BAS), s.m('chaise_haut_dossier', 5.3, 3.8, BAS), s.m('candelabre', 4, 3), s.m('lampe_huile', 5.7, 2.95), s.m('chat', 4, 4.2, 0.3), s.m('horloge', 4, 1),
    ],
  };
}

function bains(): PlanVillage {
  const s = salle('bain', 0, 0, 7, 5.4, 'marbre', 'marbre');
  const v = salle('vestiaire', 7, 0.7, 3.4, 4, 'carreaux_emailles', 'marbre');
  return {
    nom: 'Bains publics',
    maison: { toit: 'plomb', pieces: [s.piece, v.piece], ouvertures: [porte('e', 'vestiaire', 2, 0.5, 'porte_chene', 1), porte('p', 'vestiaire', 3, 0.5, 'porte_chene'), fenetre('a', 'bain', 0, 0.3, 'vitrail', 1.2), fenetre('b', 'bain', 0, 0.7, 'vitrail', 1.2), fenetre('c', 'bain', 3, 0.5, 'vitrail', 1.2)] },
    meubles: [s.m('bassin_marbre', 2, 1.7), s.m('bain_pierre', 5.2, 1.6), s.m('cuve_drap', 1.6, 4.1), s.m('cuve_drap', 3.9, 4.1, 0, { modele: 1 }), s.m('torchere', 3.6, 1), s.m('torchere', 6.3, 4.6), s.m('plante_pot', 0.7, 0.7), s.m('vase_fleurs', 6.3, 0.7), v.h('armoire_etoffes', 1.7), v.g('banc_coussins', 0.99), v.m('chandelier', 2.7, 3.2), v.m('miroir', 0.8, 3.2, GAUCHE)],
  };
}

function atelier(): PlanVillage {
  const s = salle('atelier', 0, 0, 6.6, 5, 'bois', 'colombages');
  return {
    nom: 'Atelier du tisserand',
    maison: { toit: 'lauzes', pieces: [s.piece], ouvertures: [porte('e', 'atelier', 2, 0.3, 'porte_cloutee'), fenetre('a', 'atelier', 0, 0.3, 'fenetre_croisillons'), fenetre('b', 'atelier', 1, 0.5, 'fenetre_croisillons')] },
    meubles: [s.m('metier_tapisserie', 1.8, 2), s.m('metier_tapisserie', 4.4, 2, 0.1), s.m('tabouret', 1.8, 2.75), s.m('tabouret', 4.4, 2.75), s.h('armoire_etoffes', 5.2), s.g('ratelier_outils', 3.6), s.b('coffre', 4.4), s.b('caisse', 5.6), s.m('panier', 3.1, 2.1), s.m('lanterne', 3.1, 3.4), s.m('chat', 2.6, 3.9, 1), s.h('atre_pierre', 2.9)],
  };
}

function grange(): PlanVillage {
  const s = salle('grange', 0, 0, 8, 5, 'terre_battue', 'bois');
  return {
    nom: 'Grange',
    maison: { toit: 'chaume', pieces: [s.piece], ouvertures: [porte('e', 'grange', 2, 0.5, 'porte_double', 1.5), fenetre('a', 'grange', 0, 0.2, 'volet_bois', 0.6), fenetre('b', 'grange', 0, 0.8, 'volet_bois', 0.6)] },
    meubles: [...[0.9, 1.9, 2.9].map((x, i) => s.h('sacs_grain', x, { modele: i })), ...[4.6, 5.4, 6.2].map((x, i) => s.h('caisse', x, { modele: i })), s.g('ratelier_outils', 2.6), s.m('tonneau', 7.3, 1.2), s.m('tonneau', 7.3, 2, 0, { modele: 1 }), s.m('tonneau', 7.3, 2.8), s.m('jarre', 1, 4.3), s.m('jarre', 1.6, 4.4), s.b('coffre_grain', 6.6), s.m('balai_seau', 2.6, 4.2), s.m('lanterne', 4, 2.6), s.m('chien', 5, 3.2, 2.2)],
  };
}

/** Du plus grand au plus petit : les grands choisissent leur place en premier. */
export const batiments = (): readonly PlanVillage[] => [
  palais(), manoir(), auberge(),
  enrichir('maison_artisan', 'Maison du drapier', { toit: 'cuivre', mur: 'brique', sols: ['carreaux', 'parquet_marquete', 'dalles_cabochons'], echanges: { lit_bois: 'lit_colonnes', chaise: 'chaise_haut_dossier', coffre: 'coffre_cloute', etagere: 'buffet', lanterne: 'lampe_huile' } }),
  bibliotheque(), boulangerie(), bains(), tel('maison_artisan'), grange(), atelier(), tel('chaumiere_double'),
  enrichir('chaumiere_double', 'Chaumière du vigneron', { toit: 'bardeaux', mur: 'colombages', sols: ['bois', 'parquet'], echanges: { banc: 'banc_coussins', coffre: 'casier_vin' } }),
  tel('chaumiere_simple'), tel('tour_octogonale'),
  enrichir('tour_octogonale', 'Tour de l’astronome', { toit: 'ardoise', mur: 'pierre_taille', sols: ['mosaique_lapis'], echanges: { table_bois: 'bureau_casiers', chaise: 'fauteuil', lanterne: 'candelabre' }, plus: [{ type: 'horloge', x: 1.35, y: 3.4, angle: 0, modele: 0 }] }),
];
