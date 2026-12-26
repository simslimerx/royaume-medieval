import { MURS, SOLS, TOITS } from '../../../donnees/materiaux';
import { MEUBLES } from '../../../donnees/meubles';
import { OUVERTURES } from '../../../donnees/ouvertures';
import {
  type PlanTout, type ResultatDetaille, agrandirTerrain, boiteTerrain, carteDe, casesDuPinceau, casesPinceauSol, constructible, contoursPlan, creerTraceObjet, debroussailler, nouvellePartieCarte, peindreSol, planToutFait, poserExterieur, poserMeuble, poserPlan, solPeintEn, typeDuStyle,
} from '../../../modele';
import type { Vec } from '../../../rendu/contrat';
import type { EtatJeu } from '../../contrat';

/**
 * Un pays d'essai, pour mesurer la fluidité sur un vrai téléphone : une petite carte et un village de quinze bâtiments
 * meublés. Toujours le même. Tout passe par les commandes du jeu : rien ici ne pourrait être refait à la main par un joueur.
 */
const GRAINE_VILLAGE = 2136;
/** Sur ce pays, un bras de rivière étroit près du village : les deux rives, l'une en face de l'autre. */
const RIVES: readonly [Vec, Vec] = [{ x: 149, y: 145 }, { x: 156, y: 145 }];
export const NOM_VILLAGE = 'Pays d’essai';

// ───────────────────────────── Belles demeures, une par rang de richesse ─────────────────────────────

/** Ce que la richesse `n` permet de mieux dans une liste de fiches. */
function meilleur(fiches: Readonly<Record<string, { niveau: number }>>, n: number, garde: (id: string) => boolean = () => true): string {
  let mieux = '';
  for (const [id, f] of Object.entries(fiches)) if (garde(id) && f.niveau <= n && (!mieux || f.niveau >= fiches[mieux]!.niveau)) mieux = id;
  return mieux;
}
const meuble = (categorie: string, n: number): string => meilleur(MEUBLES, n, (id) => MEUBLES[id]!.categorie === categorie);

const [HAUT, DROITE, BAS, GAUCHE] = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
/** Du milieu d'un mur à la face d'un meuble adossé (m). */
const MUR = 0.17;

/** Quatre pièces autour d'une grande salle ; tout ce qu'elle contient suit son rang. */
function demeure(n: number): PlanTout {
  const rect = (x0: number, y0: number, x1: number, y1: number): Vec[] => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
  const sols = Object.keys(SOLS).filter((id) => SOLS[id]!.niveau <= n && !SOLS[id]!.dehors).sort((a, b) => SOLS[b]!.niveau - SOLS[a]!.niveau);
  const mur = meilleur(MURS, n);
  const style = (type: 'porte' | 'fenetre'): string => meilleur(OUVERTURES, n, (id) => typeDuStyle(id) === type);
  const [porte, fenetre] = [style('porte'), style('fenetre')];
  const poses: PlanTout['meubles'][number][] = [];
  const poser = (type: string, x: number, y: number, angle = 0, plus: { modele?: number; l?: number; h?: number } = {}): void => {
    if (MEUBLES[type]) poses.push({ type, x, y, angle, modele: n % MEUBLES[type].modeles.length, ...plus });
  };
  /** Adossé à un mur : `x` ou `y` le long du mur, l'autre à la face du mur. */
  const contre = (type: string, cote: number, long: number, face: number): void => {
    const h = (MEUBLES[type]?.h ?? 0.5) / 2 + MUR;
    if (cote === HAUT) poser(type, long, face + h, cote);
    else if (cote === BAS) poser(type, long, face - h, cote);
    else poser(type, cote === GAUCHE ? face + h : face - h, long, cote);
  };
  const [table, siege] = [meuble('table', n), meuble('siege', n)];
  const [t, s] = [MEUBLES[table]!, MEUBLES[siege]!];
  // Grande salle.
  contre(meuble('cuisson', n), HAUT, 3.6, 0);
  poser('tapis', 3.6, 3.7, 0, { l: 3.6, h: 2.6 });
  poser(table, 3.6, 3.7);
  for (const c of [-1, 1]) {
    poser(siege, 3.6 + (c * t.l) / 4, 3.7 - t.h / 2 - s.h / 2, HAUT);
    poser(siege, 3.6 + (c * t.l) / 4, 3.7 + t.h / 2 + s.h / 2, BAS);
  }
  poser(meuble('lumiere', n), 6.2, 0.9);
  contre(meuble('decor', n), GAUCHE, 5.2, 0);
  poser('chien', 6, 5.2, 0.6);
  // Cuisine.
  contre(meuble('preparation', n), HAUT, 9.2, 0);
  contre(meuble('reserve', n), DROITE, 3, 11);
  poser('tonneau', 7.7, 0.7);
  poser('chat', 9, 3.6, 1.2);
  poser('balai_seau', 10.4, 5.4);
  // Chambre.
  contre(meuble('lit', n), HAUT, 1.9, 6);
  contre(meuble('rangement', n), BAS, 1.9, 11);
  contre(meuble('bureau', n), BAS, 5, 11);
  contre(meuble('tresor', n), GAUCHE, 9.4, 0);
  poser('peau_bete', 3.9, 8.6, 0.3);
  // Bain.
  poser(meuble('bain', n), 9.2, 8.7);
  poser('plante_pot', 10.4, 6.7);
  poser('lanterne', 7.6, 10.5);
  return {
    id: `demeure-${n}`, nom: 'Demeure', niveau: n,
    maison: {
      toit: meilleur(TOITS, n),
      pieces: [
        { id: 'salle', contour: rect(0, 0, 7, 6), sol: sols[0]!, mur },
        { id: 'cuisine', contour: rect(7, 0, 11, 6), sol: sols[2] ?? sols[0]!, mur },
        { id: 'chambre', contour: rect(0, 6, 7, 11), sol: sols[1] ?? sols[0]!, mur },
        { id: 'bain', contour: rect(7, 6, 11, 11), sol: sols[3] ?? sols[0]!, mur },
      ],
      ouvertures: [
        { id: 'entree', type: 'porte', pieceId: 'salle', cote: 3, position: 0.55, largeur: 1, style: porte },
        { id: 'p1', type: 'porte', pieceId: 'cuisine', cote: 3, position: 0.25, largeur: 0.9, style: porte },
        { id: 'p2', type: 'porte', pieceId: 'chambre', cote: 0, position: 0.86, largeur: 0.9, style: porte },
        { id: 'p3', type: 'porte', pieceId: 'bain', cote: 3, position: 0.5, largeur: 0.9, style: porte },
        { id: 'f1', type: 'fenetre', pieceId: 'salle', cote: 0, position: 0.15, largeur: 1, style: fenetre },
        { id: 'f2', type: 'fenetre', pieceId: 'cuisine', cote: 1, position: 0.8, largeur: 0.9, style: fenetre },
        { id: 'f3', type: 'fenetre', pieceId: 'chambre', cote: 2, position: 0.5, largeur: 1, style: fenetre },
        { id: 'f4', type: 'fenetre', pieceId: 'chambre', cote: 3, position: 0.75, largeur: 0.9, style: fenetre },
        { id: 'f5', type: 'fenetre', pieceId: 'bain', cote: 1, position: 0.5, largeur: 0.9, style: fenetre },
      ],
    },
    meubles: poses,
  };
}

// ───────────────────────────── Le chantier ─────────────────────────────

/** Bâtit le village pas à pas. `avance` reçoit la part faite ; la page respire entre deux pas. */
export async function creerVillage(avance: (part: number) => void = () => {}, respirer: () => Promise<void> = () => Promise.resolve()): Promise<EtatJeu> {
  let etat = nouvellePartieCarte({ taille: 'petite', graine: GRAINE_VILLAGE });
  const b = boiteTerrain(etat);
  const place = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
  const en = (dx: number, dy: number): Vec => ({ x: place.x + dx, y: place.y + dy });
  const garder = (r: ResultatDetaille): boolean => {
    if (r.ok) etat = r.etat;
    return r.ok;
  };
  /** Essaie au point voulu, puis de plus en plus loin : un arbre sauvage ou un rocher peut gêner. */
  const autour = (p: Vec, rayon: number, essai: (q: Vec) => ResultatDetaille): boolean => {
    for (let r = 0; r <= rayon; r += 1.5) {
      const n = r ? Math.ceil((2 * Math.PI * r) / 2) : 1;
      for (let i = 0; i < n; i++) {
        const a = (2 * Math.PI * i) / n;
        if (garder(essai({ x: p.x + r * Math.cos(a), y: p.y + r * Math.sin(a) }))) return true;
      }
    }
    return false;
  };
  /** Un chemin peint n'arrête rien : c'est à nous de laisser les rues libres. */
  const OCCUPE: ResultatDetaille = { ok: false, raison: 'Une rue passe ici.' };
  const surRue = (p: Vec): boolean => solPeintEn(etat, p) !== null;
  const batirSur = (plan: PlanTout, p: Vec): ResultatDetaille => {
    const c = contoursPlan(plan, p).flat();
    const [xs, ys] = [c.map((q) => q.x), c.map((q) => q.y)];
    for (let y = Math.min(...ys) - 0.5; y <= Math.max(...ys) + 0.5; y += 0.5) for (let x = Math.min(...xs) - 0.5; x <= Math.max(...xs) + 0.5; x += 0.5) if (surRue({ x, y })) return OCCUPE;
    return poserPlan(etat, plan, p);
  };
  const rue = (sol: string, largeur: number, trait: Vec[]): boolean => garder(peindreSol(etat, casesPinceauSol(etat, trait, largeur), sol, { trait, largeur }));
  const objet = (type: string, dx: number, dy: number, o: { modele?: number; angle?: number; texte?: string; rayon?: number } = {}): boolean =>
    autour(en(dx, dy), o.rayon ?? 6, (point) => (surRue(point) ? OCCUPE : poserExterieur(etat, { type, point, modele: o.modele ?? 0, angle: o.angle ?? 0, ...(o.texte && { texte: o.texte }) })));
  const ligne = (type: string, points: [number, number][], ferme = false, modele = 0): boolean => garder(creerTraceObjet(etat, { type, modele, ferme, points: points.map(([x, y]) => en(x, y)) }));

  const pas: (() => unknown)[] = [];
  // Le terrain d'abord, bande par bande, puis ses buissons.
  const bandes = Array.from({ length: 9 }, (_, i) => -36 + i * 9);
  for (const y of bandes) {
    const trait = [en(-46, y), en(62, y)];
    pas.push(() => garder(agrandirTerrain(etat, casesDuPinceau(etat, [en(0, 0), en(0, y), ...trait.reverse()], 5))));
  }
  pas.push(() => bandes.forEach((y) => garder(debroussailler(etat, casesDuPinceau(etat, [en(-46, y), en(62, y)], 5)))));

  // Trois chemins peints : la rue du haut, celle du bas, et celui qui les relie.
  pas.push(() => rue('paves', 4, [en(-42, -10.5), en(58, -10.5)]));
  pas.push(() => rue('gravier', 3, [en(-42, 10.5), en(58, 10.5)]));
  pas.push(() => rue('terre_battue', 3, [en(-8.5, -8), en(-8, 0), en(-8.5, 9)]));

  // Quinze bâtiments : deux rues, et une place au milieu.
  const plans: PlanTout[] = [
    ...['chaumiere_simple', 'chaumiere_double', 'maison_artisan', 'chaumiere_simple'].map((id) => planToutFait(id)!), demeure(4),
    ...['chaumiere_double', 'tour_octogonale'].map((id) => planToutFait(id)!), demeure(5), demeure(6), demeure(7),
    ...['maison_artisan', 'chaumiere_simple'].map((id) => planToutFait(id)!), demeure(8), demeure(9), planToutFait('chaumiere_double')!,
  ];
  const lieux: [number, number][] = [
    [-35, -21], [-18, -21], [0, -21], [17, -21], [34, -21],
    [-35, 0], [-18, 0], [18, 0], [34, 0], [51, 0],
    [-35, 21], [-18, 21], [0, 21], [17, 21], [34, 21],
  ];
  plans.forEach((plan, i) => {
    const [x, y] = lieux[i]!;
    pas.push(() => autour(en(x, y), 22, (p) => batirSur(plan, p)));
    // Le jardin de chacun : un potager ou des fleurs, une clôture basse, un arbre.
    pas.push(() => {
      objet(i % 2 ? 'potager' : 'massif_fleurs', x - 5, y + (y < 0 ? -9 : 8), { modele: i % 3, rayon: 5 });
      objet(['pommier', 'cerisier', 'chene', 'bouleau'][i % 4]!, x + 8, y + (y < 0 ? -9 : 9), { rayon: 5 });
      objet(['roses', 'lavande', 'tournesols', 'marguerites', 'tulipes'][i % 5]!, x + 1, y + (y < 0 ? -9 : 8), { rayon: 5 });
      const yy = y < 0 ? y - 11 : y ? y + 10.5 : 8;
      ligne(['cloture_piquets', 'muret_pierre', 'haie'][i % 3]!, [[x - 7, yy], [x + 7, yy]], false, i % 2);
    });
  });

  // La place et ses alentours.
  pas.push(() => {
    objet('puits', 0, 0);
    objet('etal', -4, -4);
    objet('etal', 4, -4, { modele: 1 });
    objet('charrette', 4.5, 4);
    objet('fontaine', -4, 4);
    objet('banc_jardin', 0, 3.5);
    objet('pancarte_poteaux', 0, -6, { texte: 'Marché tous les matins' });
    objet('pancarte_piquet', -11, -7.5, { texte: 'Vers le pont' });
    objet('ardoise_chevalet', 6, 0, { texte: 'Pain frais et miel du village' });
    for (let x = -36; x <= 54; x += 15) for (const y of [-13, 13]) objet(y < 0 ? 'lampadaire' : 'lanterne_jardin', x, y, { rayon: 3, modele: Math.abs(x) % 2 });
  });
  pas.push(() => {
    objet('ruche_paille', 48, -20); objet('ruche_tronc', 50, -20); objet('rucher_planches', 52, -24);
    objet('petite_serre', 48, 18, { rayon: 12 }); objet('grande_serre', 52, 25, { rayon: 16 });
    objet('bucher', -44, -14, { rayon: 10 }); objet('meule_foin', -44, 14, { rayon: 10 }); objet('meule_foin', -44, 18, { rayon: 10, modele: 1 });
    objet('grenier_pilotis', 46, 12, { rayon: 12 }); objet('tas_pierres', -44, -18, { rayon: 10 }); objet('tas_sable', -44, -22, { rayon: 10 });
  });
  pas.push(() => autour(en(8, 0), 8, (point) => poserMeuble(etat, { type: 'chien', point, modele: 1 })));
  pas.push(() => jeterPont());

  /** Le pont : on prolonge le terrain jusqu'aux deux rives, par la terre ferme, puis le chemin va de l'une à l'autre. */
  function jeterPont(): void {
    const [p, q] = RIVES;
    for (const [rive, recul] of [[p, -9], [q, 9]] as const) garder(agrandirTerrain(etat, casesDuPinceau(etat, [...chemin(etat, place, rive), rive, { x: rive.x + recul, y: rive.y }], 3)));
    rue('paves', 3, [{ x: p.x - 6, y: p.y + 0.5 }, { x: q.x + 6, y: q.y + 0.5 }]);
  }

  for (const [i, faire] of pas.entries()) {
    faire();
    avance((i + 1) / pas.length);
    if (i % 3 === 2) await respirer();
  }
  return etat;
}

/** Le plus court chemin sur la terre ferme, de case en case. */
function chemin(etat: EtatJeu, de: Vec, vers: Vec): Vec[] {
  const carte = carteDe(etat)!;
  const n = carte.cote;
  const but = Math.floor(vers.y) * n + Math.floor(vers.x);
  const depart = Math.floor(de.y) * n + Math.floor(de.x);
  const venuDe = new Map<number, number>([[depart, -1]]);
  const file = [depart];
  for (let i = 0; i < file.length && !venuDe.has(but); i++) {
    const [x, y] = [file[i]! % n, Math.floor(file[i]! / n)];
    for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
      const k = b * n + a;
      if (venuDe.has(k) || !constructible(carte, a, b)) continue;
      venuDe.set(k, file[i]!);
      file.push(k);
    }
  }
  const res: Vec[] = [];
  for (let k = venuDe.has(but) ? but : -1; k >= 0; k = venuDe.get(k)!) res.push({ x: (k % n) + 0.5, y: Math.floor(k / n) + 0.5 });
  return res.reverse();
}
