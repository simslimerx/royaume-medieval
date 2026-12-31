import type { Climat } from '../../carte/contrat';
import type { ObjetScene } from '../contrat';
import { envPourHeure } from '../env';
import { rectangle } from '../formes';
import { rendreScene } from '../pipeline';
import { herbe } from '../textures';
import { creerExterieur, creerTrace } from '../exterieur';
import { nappeEau } from '../nature/outils';
import { creerMaison } from '../maison';
import { creerMeuble } from '../meubles';
import { placer } from '../volume';
import type { PlanMaison } from '../../modele/plan';
import { maison } from '../../style/scenes';
import { MEUBLES } from '../../donnees/meubles';
import { NIVEAUX } from '../../donnees/niveaux';
import { creerAlea } from '../alea';
import { GRANDEUR as G, apparenceDe, centreAuSol, creerAuraJoueur, type OptionsPersonne, type Personne, type Pose, ATTACHES, FRANCHISSEMENT, phaseEnjamber, IDS_POSES, IDS_ROLES, POSES, ROLES, type Role, creerPersonnage, dansLeMonde, dessinerCouverture, dessinerPoutre, habitant, usagesDe } from '.';

/** Planches de contrôle, chargées par scripts/planche-personnages.mjs ; absent de la page du jeu. */

export interface Texte { x: number; y: number; t: string; taille?: number; titre?: boolean }
export interface Planche {
  l: number;
  h: number;
  /** Pixels par mètre. */
  echelle: number;
  objets: ObjetScene[];
  textes: Texte[];
  heure?: number;
  climat?: Climat;
}
export const ETE: Climat = { saison: 'ete', jourDeSaison: 7, annee: 1, poids: { printemps: 0, ete: 1, automne: 0, hiver: 0 }, neige: 0, gel: 0 };
export const HIVER: Climat = { ...ETE, saison: 'hiver', poids: { printemps: 0, ete: 0, automne: 0, hiver: 1 }, neige: 1, gel: 1 };
export const BAS = Math.PI / 2;

export const sol = (l: number, h: number, c: Climat = ETE, x = 0): ObjetScene => ({
  couche: 'sol',
  dessiner(ctx) {
    herbe(ctx, rectangle(x + l / 2, h / 2, l, h), { graine: 2 });
    if (!c.neige) return;
    ctx.fillStyle = `rgba(236,241,248,${c.neige * 0.88})`;
    ctx.fillRect(x, 0, l, h);
  },
});
export const qui = (role: Role, graine: number, o: Partial<Personne> = {}): Personne => ({ role, graine, variante: 0, ...o });
/** Une personne, et l'aura à poser sous elle si c'est le joueur (voir `peindrePlanche`). */
type Quidam = ObjetScene & { aura?: ObjetScene };
export const gens = (p: Personne, x: number, y: number, angle = BAS, o: OptionsPersonne = {}): Quidam => {
  const q = creerPersonnage(p, { x, y, angle, ...o });
  return p.joueur ? { ...q, aura: creerAuraJoueur({ ...centreAuSol(p, { x, y, angle, ...o }), phase: 0.1 }) } : q;
};

function soixante(echelle: number): Planche {
  const [col, lig, parLigne] = [4.15 * G, 1.72 * G, 4];
  const objets: ObjetScene[] = [];
  const textes: Texte[] = [];
  let y = 0.2;
  let rang = 0;
  for (const famille of new Set(IDS_ROLES.map((r) => ROLES[r].famille))) {
    textes.push({ x: 0.25, y: y + 0.32, t: famille, titre: true, taille: 0.3 });
    y += 0.55;
    const roles = IDS_ROLES.filter((r) => ROLES[r].famille === famille);
    roles.forEach((r, i) => {
      const x = (i % parLigne) * col;
      const yy = y + Math.floor(i / parLigne) * lig;
      rang++;
      for (let v = 0; v < 3; v++) objets.push(gens(qui(r, 100 + rang * 7 + v * 13, { variante: v }), x + (0.75 + v * 1.28) * G, yy + 0.68 * G));
      textes.push({ x: x + 2.03 * G, y: yy + 1.5 * G, t: `${rang}. ${ROLES[r].nom}` });
    });
    y += Math.ceil(roles.length / parLigne) * lig + 0.1;
  }
  return { l: col * parLigne, h: y + 0.1, echelle, objets, textes };
}

/** Une rangée d'instants d'une même pose. */
export function rangee(p: Personne, pose: Pose, phases: readonly number[], x: number, y: number, pas: number, angle = 0, o: OptionsPersonne = {}): ObjetScene[] {
  return phases.map((phase, i) => creerPersonnage(p, { x: x + i * pas, y, angle, pose, phase, ...o }));
}
export const nomPose = (p: Pose): string => POSES[p].nom;

const JOUEUR: Personne = { role: 'paysan', graine: 12, joueur: true };

function metiers(): Planche {
  const liste: [string, Personne, OptionsPersonne?][] = [
    ['Toi, avec ton baluchon', JOUEUR, { objetPorte: 'baluchon' }], ['Toi', JOUEUR], ['Paysan', qui('paysan', 4)], ['Paysanne', qui('paysanne', 9)], ['Enfant', qui('enfant', 3)], ['Vieillard', qui('vieillard', 6)],
    ...(['bucheron', 'carrier', 'charpentier', 'macon', 'laboureur', 'faucheur', 'berger', 'forgeron', 'boulanger', 'meunier', 'marchand', 'messager', 'garde', 'chevalier', 'moine', 'pretre', 'bourgeois', 'bourgeoise', 'dame', 'noble', 'seigneur', 'menestrel', 'pecheur', 'nonne'] as const)
      .map((r, i): [string, Personne] => [ROLES[r].nom, qui(r, 40 + i * 9)]),
  ];
  const [n, col, lig] = [6, 1.95 * G, 1.85 * G];
  return {
    l: n * col, h: Math.ceil(liste.length / n) * lig + 0.05, echelle: 100,
    objets: liste.map(([, p, o], i) => gens(p, col * ((i % n) + 0.5), lig * Math.floor(i / n) + 0.82 * G, BAS, o)),
    textes: liste.map(([t], i) => ({ x: col * ((i % n) + 0.5), y: lig * Math.floor(i / n) + 1.65 * G, t, taille: 0.19 })),
  };
}

function poses(): Planche {
  const n = 3;
  const [col, lig] = [6.9 * G, 1.72 * G];
  const instants = [0, 0.25, 0.5, 0.75];
  const uniques = [0, 0.35, 0.65, 1];
  const frappes = [0.05, 0.45, 0.55, 0.7];
  const liste = IDS_POSES;
  const objets: ObjetScene[] = [];
  const textes: Texte[] = [];
  const parCol = Math.ceil(liste.length / n);
  liste.forEach((pose, i) => {
    const x = Math.floor(i / parCol) * col + 0.75 * G;
    const y = (i % parCol) * lig + 0.98 * G;
    const ph = POSES[pose].unique ? uniques : ['bucheronner', 'piocher', 'marteler'].includes(pose) ? frappes : pose === 'semer' ? [0.1, 0.45, 0.6, 0.85] : ['manger', 'manger_debout', 'boire', 'malade'].includes(pose) ? [0, 0.3, 0.5, 0.72] : instants;
    const o: OptionsPersonne = pose === 'porter' ? { objetPorte: 'fagot' } : pose === 'donner' || pose === 'recevoir' ? { objetPorte: 'lettre' } : {};
    if (['asseoir', 'assis', 'manger', 'traire', 'tisser'].includes(pose)) ph.forEach((_, k) => objets.push(...creerMeuble('tabouret', x + k * 1.72 * G, y, 0, { graine: k + 1 })));
    if (['malade', 'grelotter', 'assis', 'assis_sol', 'manger', 'manger_debout', 'boire', 'prier', 'obeir', 'chauffer'].includes(pose)) o.teteNue = true;
    if (pose === 'dormir_lit') for (let k = 0; k < 3; k++) objets.push(...servir(['paillasse', x + 0.2 + k * 2.5, y, BAS, 1], [[0, JOUEUR, { phase: k / 3 }]], '#8a5a4c'));
    else objets.push(...rangee(JOUEUR, pose, ph, x, y, 1.72 * G, 0, o));
    textes.push({ x: x + 2.58 * G, y: y - 0.82 * G, t: nomPose(pose), taille: 0.22 });
  });
  return { l: n * col, h: parCol * lig + 0.25, echelle: 66, objets, textes };
}

function variete(): Planche {
  const objets: ObjetScene[] = [...maison('artisan', 'ferme', 0.3, 0.2), ...maison('chaumiere', 'ouvert', 17, 0.6)];
  const ext = (t: string, x: number, y: number, a: number, modele = 0): number => objets.push(...creerExterieur(t, x, y, a, { graine: 5, modele }));
  ext('puits', 13.6, 7, 0);
  ext('etal', 13.8, 2.4, 0);
  ext('charrette', 21.4, 11, 1.2, 1);
  ext('chene', 24, 13.6, 0);
  ext('banc_jardin', 10.2, 10.6, 0, 1);
  const a = creerAlea(5);
  const pris: { x: number; y: number }[] = [];
  const loin = (x: number, y: number): boolean => pris.every((p) => Math.hypot(p.x - x, p.y - y) > 1.35) && !(x < 11.4 && y < 10.9) && !(x > 16.6 && y < 8.2) && Math.hypot(x - 13.6, y - 7) > 1.5 && Math.hypot(x - 13.8, y - 2.4) > 1.8 && Math.hypot(x - 21.4, y - 11) > 2.1 && Math.hypot(x - 24, y - 13.6) > 2.6;
  let g = 1;
  while (pris.length < 40) {
    const [x, y] = [a.entre(0.8, 25.4), a.entre(0.8, 15.2)];
    if (!loin(x, y)) continue;
    pris.push({ x, y });
    objets.push(gens(habitant(g * 31), x, y, a.entre(0, 6.28), { pose: a.choix(['debout', 'marcher', 'marcher', 'attendre'] as const), phase: a.suivant() }));
    g++;
  }
  objets.push(gens(JOUEUR, 12.4, 12.4, 0.3, { pose: 'marcher', phase: 0.2, objetPorte: 'baluchon' }));
  return { l: 26.2, h: 16, echelle: 32, objets, textes: [{ x: 12.6, y: 13.5, t: 'Toi', taille: 0.4 }] };
}

function richesse(): Planche {
  const objets: ObjetScene[] = [];
  const textes: Texte[] = [];
  NIVEAUX.forEach((n, i) => {
    const x = 1 + i * 1.95;
    objets.push(gens({ role: 'paysan', graine: 12, joueur: true, niveau: n.numero }, x, 1.1));
    for (const [y, sexe, graine] of [[3.2, 'homme', 12], [4.85, 'femme', 20]] as const) objets.push(gens({ role: 'paysan', graine, sexe, age: 'adulte', niveau: n.numero, civil: true }, x, y));
    textes.push({ x, y: 5.95, t: `${n.numero}. ${n.nom}`, taille: 0.18 });
  });
  textes.push({ x: 0.2, y: 0.2, t: 'Toi', titre: true, taille: 0.2 }, { x: 0.2, y: 2.3, t: 'Les autres', titre: true, taille: 0.2 });
  return { l: 17.6, h: 6.25, echelle: 100, objets, textes };
}

const BANDE: readonly [string, Personne, OptionsPersonne][] = [
  ['Toi', JOUEUR, { pose: 'marcher', phase: 0.22 }], ['Paysanne', qui('paysanne', 9), {}], ['Bûcheron', qui('bucheron', 4), {}], ['Vachère', qui('vachere', 5), {}], ['Garde', qui('garde', 5), {}], ['Marchand', qui('marchand', 7), {}], ['Enfant', qui('enfant', 3), {}],
  ['Grelotter', qui('mendiant', 8), { pose: 'grelotter', phase: 0.1 }],
];
function saison(climat: Climat, heure: number, lanterne = false): Planche {
  return {
    l: BANDE.length * 1.95 + 0.1, h: 2.35, echelle: 86, climat, heure,
    objets: BANDE.map(([, p, o], i) => gens(p, 1 + i * 1.95, 1, BAS, { ...o, ...(lanterne && [0, 1, 4, 6].includes(i) ? { lumiere: i === 4 ? 'torche' : 'lanterne' } : {}) })),
    textes: BANDE.map(([t], i) => ({ x: 1 + i * 1.95, y: 2.1, t, taille: 0.19 })),
  };
}

/** Un corps sur un meuble déjà placé : rend les objets dans l'ordre de peinture. */
type Meuble = readonly [type: string, x: number, y: number, angle: number, modele?: number];
function servir(m: Meuble, qui: readonly (readonly [place: number, p: Personne, o?: OptionsPersonne])[], couleur = '#a8382e'): ObjetScene[] {
  const couche = MEUBLES[m[0]] ? 'meuble' : 'exterieurBas';
  const [type, x, y, angle, modele = 0] = m;
  const places = usagesDe(type);
  const dessous: ObjetScene[] = [];
  const dessus: ObjetScene[] = [];
  for (const [k, p, o] of qui) {
    const u = places[k]!;
    const w = dansLeMonde(u, { x, y, angle });
    const mettre = (partie: OptionsPersonne['partie']): ObjetScene => creerPersonnage(p, { pose: u.pose, ...w, ...o, partie }, couche);
    if (u.ordre === 'traverse') {
      dessous.push(mettre('bas'));
      dessus.push(mettre('haut'));
    } else dessus.push(mettre(u.ordre === 'haut' ? 'haut' : 'tout'));
  }
  const f = MEUBLES[type];
  if (f?.categorie === 'lit') dessus.push({
    couche: 'meuble',
    dessiner(ctx) {
      ctx.translate(x, y);
      ctx.rotate(angle);
      dessinerCouverture(ctx, { l: f.l, h: f.h, couleur, dormeurs: qui.map(([k, p]) => ({ x: places[k]!.x, taille: apparenceDe(p).taille })) });
    },
  });
  return [...dessous, ...(f ? creerMeuble(type, x, y, angle, { modele, graine: 3 }) : creerExterieur(type, x, y, angle, { modele, graine: 3 })), ...dessus];
}

const v = (...pts: [number, number][]): { x: number; y: number }[] => pts.map(([x, y]) => ({ x, y }));
const LOGIS: PlanMaison = {
  id: 'logis', x: 0.7, y: 0.7, angle: 0, toit: 'tuiles', graine: 8,
  pieces: [
    { id: 'salle', contour: v([0, 0], [6.4, 0], [6.4, 5.2], [0, 5.2]), sol: 'bois', mur: 'pierre' },
    { id: 'chambre', contour: v([6.4, 0], [10.6, 0], [10.6, 5.2], [6.4, 5.2]), sol: 'bois', mur: 'pierre' },
  ],
  ouvertures: [
    { id: 'entree', type: 'porte', pieceId: 'salle', cote: 2, position: 0.35, largeur: 1 },
    { id: 'p', type: 'porte', pieceId: 'chambre', cote: 3, position: 0.35, largeur: 0.9 },
    { id: 'f1', type: 'fenetre', pieceId: 'salle', cote: 0, position: 0.2, largeur: 0.9 },
    { id: 'f2', type: 'fenetre', pieceId: 'salle', cote: 3, position: 0.5, largeur: 1 },
    { id: 'f3', type: 'fenetre', pieceId: 'chambre', cote: 1, position: 0.5, largeur: 0.9 },
  ],
};
function vie(echelle: number, heure = 13.5): Planche {
  const f = (g: number, o: Partial<Personne> = {}): Personne => ({ role: 'paysan', graine: g, civil: true, niveau: 3, ...o });
  const chaise = (x: number, y: number, a: number, g: number): ObjetScene[] => creerMeuble('chaise', x, y, a, { graine: g });
  const [femme, homme, fille, vieux] = [f(8, { sexe: 'femme', age: 'adulte' }), f(31, { sexe: 'homme', age: 'adulte' }), f(5, { sexe: 'femme', age: 'enfant' }), f(3, { sexe: 'homme', age: 'vieillard' })];
  const salle: ObjetScene[] = [
    ...creerMeuble('tapis', 2.1, 3.3, 0, { l: 2.6, h: 2.3, graine: 4 }),
    ...creerMeuble('atre_pierre', 4.6, 0.5, 0, { graine: 3 }),
    ...creerMeuble('coffre', 5.95, 2.35, Math.PI / 2, { graine: 8 }),
    // Quatre chaises, puis les jambes, la table, les bustes.
    ...chaise(1.65, 2.62, 0, 1), ...chaise(2.6, 2.62, 0, 2), ...chaise(1.65, 3.98, Math.PI, 3), ...chaise(2.6, 3.98, Math.PI, 4),
    ...servir(['table_bois', 2.1, 3.3, 0], [[0, femme, { phase: 0.5 }], [2, fille, { phase: 0.1 }], [1, JOUEUR, { phase: 0.28, teteNue: true }], [3, homme, { pose: 'boire', phase: 0.5, teteNue: true }]]),
    ...servir(['banc', 4.6, 2.35, Math.PI], [[0, vieux, { phase: 0.1 }], [1, f(44, { sexe: 'femme', age: 'adulte' }), { pose: 'parler', phase: 0.2 }]]),
    creerPersonnage(f(17, { sexe: 'homme', age: 'enfant' }), { x: 3.75, y: 1.35, angle: -0.9, pose: 'assis_sol' }, 'meuble'),
    creerPersonnage(f(61, { sexe: 'homme', age: 'adulte' }), { x: 5.3, y: 1.4, angle: -2, pose: 'chauffer' }, 'meuble'),
    creerPersonnage(qui('servante', 7), { x: 5.3, y: 4.2, angle: 2.6, pose: 'marcher', phase: 0.2 }, 'meuble'),
  ];
  const chambre: ObjetScene[] = [
    ...servir(['lit_sculpte', 8, 1.35, 0], [[0, f(71, { sexe: 'homme', age: 'adulte' })], [1, f(8, { sexe: 'femme', age: 'adulte' })]], '#6b2f4f'),
    ...servir(['lit_planches', 9.75, 1.25, 0, 1], [[0, f(23, { sexe: 'femme', age: 'enfant' })]], '#7d8794'),
    ...servir(['baquet', 7.6, 4.1, 0], [[0, f(90, { sexe: 'homme', age: 'adulte' }), { phase: 0.2 }]]),
    ...servir(['paillasse', 9.9, 3.95, 0, 1], [[0, f(37, { sexe: 'homme', age: 'vieillard' })]], '#8a6a4c'),
  ];
  return {
    l: 12.2, h: 7.7, echelle, heure,
    objets: [
      ...creerMaison(LOGIS, { opaciteToit: 0, piecesEclairees: ['salle'], meubles: { salle, chambre } }),
      gens(f(52, { sexe: 'homme', age: 'adulte' }), 4.86, 6.4, -BAS, { pose: 'ouvrir_porte', phase: 0.6 }),
      gens(qui('vieillard', 14), 6.2, 6.95, 0.4, { pose: 'marcher', phase: 0.2 }),
    ],
    textes: [],
  };
}

function interactions(echelle: number): Planche {
  const objets: ObjetScene[] = [];
  const textes: Texte[] = [];
  const [col, lig, n] = echelle < 50 ? [5.2, 3.8, 5] : [3.7, 3.3, 5];
  const cases: [string, (x: number, y: number) => ObjetScene[]][] = [
    ['Parler à deux', (x, y) => [gens(qui('paysanne', 3), x - 0.5, y, 0, { pose: 'parler', phase: 0.2, objetPorte: null }), gens(qui('meunier', 5), x + 0.5, y, Math.PI, { pose: 'ecouter', phase: 0.3 })]],
    ['En petit groupe', (x, y) => [0, 1, 2, 3].map((i) => gens(qui((['bourgeois', 'macon', 'nonne', 'pecheur'] as const)[i]!, 7 + i), x + Math.cos(i * 1.57 + 0.5) * 0.78, y + Math.sin(i * 1.57 + 0.5) * 0.78, i * 1.57 + 0.5 + Math.PI, { pose: i ? 'ecouter' : 'parler', phase: 0.2 + i * 0.2 }))],
    ['Donner et recevoir un ordre', (x, y) => [gens(JOUEUR, x - 0.75, y, 0, { pose: 'ordonner' }), gens(qui('bucheron', 5), x + 0.8, y, Math.PI, { pose: 'obeir', phase: 0.5 })]],
    ['Le messager remet une lettre', (x, y) => [gens(JOUEUR, x + 0.7, y, Math.PI, { pose: 'recevoir', phase: 0.36, objetPorte: 'lettre' }), gens(qui('messager', 2), x - 0.7, y - 0.06, 0, { pose: 'donner', phase: 0.4, objetPorte: 'lettre' })]],
    ['Payer', (x, y) => [gens(qui('boulanger', 4), x + 0.68, y, Math.PI, { pose: 'recevoir', phase: 0.36 }), gens(qui('bourgeoise', 6), x - 0.68, y - 0.06, 0, { pose: 'donner', phase: 0.4, objetPorte: 'bourse' })]],
    ['Se saluer', (x, y) => [gens(qui('noble', 5), x - 0.75, y - 0.1, 0.1, { pose: 'saluer', phase: 0.2 }), gens(qui('vigneron', 8), x + 0.7, y + 0.1, Math.PI + 0.1, { pose: 'saluer', phase: 0.6 })]],
    ['Porter une poutre à deux', (x, y) => {
      const e = 0.2 * G;
      return [gens(qui('charpentier', 5), x - 0.75, y, 0, { pose: 'porter_a_deux', phase: 0.2 }), gens(qui('manoeuvre', 5), x + 0.75, y, 0, { pose: 'porter_a_deux', phase: 0.7 }), { couche: 'exterieurBas', dessiner: (ctx) => dessinerPoutre(ctx, { x: x - 0.75, y: y + e }, { x: x + 0.75, y: y + e }) }];
    }],
    ['Mère et enfant, main dans la main', (x, y) => [gens(qui('paysanne', 14, { variante: 1 }), x, y - 0.38, 0, { pose: 'main_droite', phase: 0.2 }), gens(qui('enfant', 4, { variante: 0 }), x, y + 0.45, 0, { pose: 'main_gauche', phase: 0.4 })]],
    ['Lire le babillard', (x, y) => [...servir(['panneau', x, y - 0.6, 0, 1], [[0, JOUEUR, { phase: 0.1 }]]), gens(qui('potier', 3), x + 0.75, y + 0.3, -2.1, { pose: 'attendre', phase: 0.2 })]],
    ["Puiser de l'eau", (x, y) => [...servir(['puits', x, y - 0.35, 0, 0], [[0, qui('servante', 5), { phase: 0.2 }]]), gens(qui('vachere', 6), x + 1, y + 0.85, -2.3, { pose: 'porter', objetPorte: 'seau', phase: 0.2 })]],
    ['Pousser une charrette', (x, y) => servir(['charrette', x + 0.35, y, Math.PI / 2, 1], [[0, qui('laboureur', 5), { phase: 0.2 }]])],
    ['Tenir un étal', (x, y) => [...servir(['etal', x, y - 0.2, 0, 0], [[0, qui('fermiere', 5), { phase: 0.25 }]]), gens(qui('bourgeois', 9), x - 0.3, y + 0.95, -BAS, { pose: 'parler', phase: 0.3 })]],
    ['Ouvrir un coffre', (x, y) => servir(['coffre', x, y - 0.3, 0, 0], [[0, JOUEUR, { phase: 0.45 }]])],
    ['Côte à côte sur un banc', (x, y) => servir(['banc_jardin', x, y, 0, 1], [[0, qui('vieillard', 4), {}], [1, qui('paysanne', 5), { pose: 'parler', phase: 0.1 }]])],
    ['Dormir dehors, près du feu', (x, y) => [...creerMeuble('foyer', x + 0.75, y - 0.2, 0, { graine: 2 }), gens(JOUEUR, x - 0.45, y - 0.1, BAS, { pose: 'dormir' }), gens(qui('pelerin', 5), x + 0.8, y + 0.8, -BAS, { pose: 'chauffer' })]],
    ['Prier', (x, y) => [gens(qui('pretre', 4), x + 0.75, y, Math.PI, { objetPorte: 'livre' }), gens(qui('moine', 5), x - 0.55, y - 0.4, 0, { pose: 'prier' }), gens(qui('mendiant', 7), x - 0.55, y + 0.4, 0, { pose: 'prier', phase: 0.3 })]],
    ['Malade, soigné', (x, y) => [gens(qui('paysan', 9), x - 0.5, y, 0, { pose: 'malade', phase: 0.7 }), gens(qui('medecin', 5), x + 0.55, y, Math.PI, { pose: 'debout' })]],
    ["S'asseoir, sans saut", (x, y) => [0, 0.5, 1].flatMap((k, i) => [...creerMeuble('tabouret', x - 1.25 + i * 1.25, y, 0, { graine: 3 }), gens(JOUEUR, x - 1.25 + i * 1.25, y, BAS, { pose: 'asseoir', phase: k })])],
    ['Debout puis au travail', (x, y) => [0, 0.45, 1].map((k, i) => gens(qui('bucheron', 5), x - 1.25 + i * 1.25, y - 0.1, BAS, { pose: 'bucheronner', phase: 0.1, de: { pose: 'marcher', phase: 0, k } }))],
    ["Cuisiner à l'âtre", (x, y) => [...creerMeuble('atre_pierre', x, y - 0.6, 0, { graine: 3, modele: 1 }), { ...gens(qui('cuisiniere', 5), x, y - 0.6 + usagesDe('atre_pierre')[1]!.y, -BAS, { pose: 'cuisiner', phase: 0.2, sansAccessoire: true }) }]],
    ['Scier une bûche', (x, y) => [gens(qui('scieur', 5), x - 0.3, y, 0, { pose: 'scier', phase: 0.2 })]],
    ['Traire', (x, y) => [...creerMeuble('tabouret', x - 0.3, y, 0, { graine: 2 }), gens(qui('vachere', 5), x - 0.3, y, 0, { pose: 'traire', phase: 0.2 })]],
    ['Tisser', (x, y) => [...creerMeuble('metier_tapisserie', x, y - 0.35, 0, { graine: 2 }), ...creerMeuble('tabouret', x, y - 0.35 + usagesDe('metier_tapisserie')[0]!.y, 0, { graine: 4 }), gens(qui('tisserande', 5), x, y - 0.35 + usagesDe('metier_tapisserie')[0]!.y, -BAS, { pose: 'tisser', phase: 0.15, sansAccessoire: true })]],
    ['Jouer du luth', (x, y) => [gens(qui('menestrel', 5), x - 0.6, y, 0, { pose: 'jouer', phase: 0.4 }), gens(qui('enfant', 8, { variante: 2 }), x + 0.8, y - 0.35, Math.PI - 0.3, { pose: 'assis_sol' }), gens(qui('dame', 5), x + 0.75, y + 0.5, Math.PI + 0.4, { pose: 'ecouter' })]],
    ['Manger dehors', (x, y) => [gens(qui('carrier', 5), x - 0.45, y, 0.4, { pose: 'manger_debout', phase: 0.4 }), gens(qui('scieur', 6), x + 0.6, y, 2.9, { pose: 'boire', phase: 0.5 })]],
  ];
  cases.forEach(([t, f], i) => {
    const [x, y] = [col * ((i % n) + 0.5), lig * Math.floor(i / n) + 1.35];
    objets.push(...f(x, y));
    textes.push({ x, y: y + 1.5, t, taille: 0.165 });
  });
  return { l: n * col, h: Math.ceil(cases.length / n) * lig + 0.1, echelle, objets, textes };
}

/** Le joueur et son aura, au milieu des autres. */
function joueur(climat: Climat, heure: number, echelle: number): Planche {
  const roles = ['faucheur', 'paysanne', 'laboureur', 'pecheur', 'marchand', 'enfant', 'garde', 'moine'] as const;
  return {
    l: 16, h: 4.6, echelle, climat, heure,
    objets: [
      ...roles.map((r, i) => gens(qui(r, 20 + i * 3), 1.4 + (i % 4) * 4.2 + Math.floor(i / 4) * 0.9, 1.2 + Math.floor(i / 4) * 2.2, 0.4 + i * 1.3, { pose: i % 2 ? 'debout' : 'marcher', phase: 0.2 })),
      gens(JOUEUR, 7.9, 2.2, 0.35, { pose: 'marcher', phase: 0.2, ...(heure > 20 ? { lumiere: 'lanterne' } : {}) }),
      gens(JOUEUR, 12.6, 2.4, BAS, { objetPorte: 'baluchon' }),
    ],
    textes: [],
  };
}

/** Les attitudes proches, à la taille du jeu : on doit les distinguer. */
function humeurs(echelle: number): Planche {
  const poses: Pose[] = ['debout', 'attendre', 'fatigue', 'malade', 'grelotter'];
  const roles = ['faucheur', 'paysan', 'servante'] as const;
  return {
    l: poses.length * 3, h: 3.2 * 1.6, echelle,
    objets: poses.flatMap((pose, i) => roles.map((r, y) => gens(qui(r, 9 + y * 4), 1.5 + i * 3 + (y - 1) * 0.35, 0.95 + y * 1.4, 0.3 + y * 1.2, { pose, phase: 0.2 + y * 0.17, objetPorte: null }))),
    textes: poses.map((p, i) => ({ x: 1.5 + i * 3, y: 4.85, t: nomPose(p), taille: 0.24 })),
  };
}

/** Du panier à la table : ce qu'on tient se pose et se prend peu à peu. */
function enchainements(): Planche {
  const lignes: [string, Personne, Pose, Pose, OptionsPersonne][] = [
    ['Poser son panier et parler', qui('paysanne', 9), 'marcher', 'parler', {}],
    ['Poser le plateau, prendre la marmite', qui('boulanger', 4), 'marcher', 'cuisiner', {}],
    ['Descendre la hache et frapper', qui('bucheron', 5), 'marcher', 'bucheronner', {}],
    ["S'asseoir et manger", qui('servante', 5), 'assis', 'manger', {}],
  ];
  const pas = [0, 0.2, 0.4, 0.6, 0.8, 1];
  return {
    l: 12.6, h: lignes.length * 2.4 + 0.1, echelle: 84,
    objets: lignes.flatMap(([, p, de, pose], y) => pas.map((k, i) => gens(p, 1.1 + i * 2.1, 1.35 + y * 2.4, BAS, { pose, phase: 0.05, de: { pose: de, phase: 0.05, k } }))),
    textes: lignes.map(([t], y) => ({ x: 6.3, y: 0.25 + y * 2.4, t, taille: 0.2 })),
  };
}

/** Le gué, la rivière gelée et la clôture basse. */
function passages(echelle: number): Planche {
  const hiver = { ...HIVER, neige: 0 };
  const eau = (y: number, c: Climat): ObjetScene => ({ couche: 'sol', dessiner: (ctx, env) => nappeEau(ctx, env, { forme: rectangle(7.15, y, 14.6, 1.9), graine: 4 }, c) });
  // La nappe garde un trou d'eau au milieu : ici, la glace porte partout.
  const glace: ObjetScene = { couche: 'sol', dessiner(ctx) { ctx.fillStyle = 'rgba(190,214,230,0.92)'; ctx.fillRect(4.5, 5.75, 5.3, 1.15); } };
  const objets: ObjetScene[] = [eau(1.45, ETE), eau(6.35, hiver), glace];
  const textes: Texte[] = [
    { x: 7.15, y: 0.25, t: 'Passer à gué : un cycle, puis d’autres gens', taille: 0.2 },
    { x: 7.15, y: 5.15, t: 'Sur la rivière gelée', taille: 0.2 },
    { x: 7.15, y: 7.6, t: 'Enjamber une clôture basse : s’appuyer, passer une jambe, puis l’autre', taille: 0.2 },
  ];
  const ph = [0, 0.25, 0.5, 0.75];
  const autres = ['paysanne', 'marchand', 'moine', 'bucheron'] as const;
  objets.push(eau(3.7, ETE));
  ph.forEach((phase, i) => {
    objets.push(gens(JOUEUR, 1 + i * 1.65, 1.45, 0, { pose: 'marcher_gue', phase }), gens(JOUEUR, 1 + i * 1.65, 6.35, 0, { pose: 'marcher_glace', phase, hiver: true }));
    objets.push(gens(qui(autres[i]!, 5 + i), 8 + i * 1.7, 1.45, 0, { pose: 'marcher_gue', phase }), gens(qui(autres[i]!, 5 + i), 8 + i * 1.7, 6.35, 0, { pose: 'marcher_glace', phase, hiver: true }));
    objets.push(gens(qui((['vachere', 'dame', 'garde', 'enfant'] as const)[i]!, 9 + i), 1.4 + i * 3.3, 3.7, [0.5, 1.6, 3.4, 5.2][i], { pose: 'marcher_gue', phase: phase + 0.1 }));
  });
  [[JOUEUR, 'cloture_piquets', 8.9], [qui('servante', 5), 'muret_pierre', 11]].forEach(([p, type, y]) => {
    [0.04, 0.17, 0.31, 0.48, 0.67, 0.8, 0.97].forEach((t, i) => {
      const x = 1.35 + i * 2 - (t - 0.5) * 0.7;
      objets.push(...creerTrace(type as string, [{ x, y: (y as number) - 0.75 }, { x, y: (y as number) + 0.75 }], { graine: 3, modele: 0 }));
      objets.push(gens(p as Personne, x + (t - 0.5) * FRANCHISSEMENT, y as number, 0, { pose: 'enjamber', phase: phaseEnjamber((t - 0.5) * FRANCHISSEMENT), objetPorte: null }));
    });
  });
  return { l: 14.3, h: 12, echelle, objets, textes };
}

/** Décors sommaires, seulement pour juger les poses : les vrais viennent d'ailleurs. */
const decor = (dessiner: ObjetScene['dessiner']): ObjetScene => ({ couche: 'exterieurBas', dessiner });
const trait = (ctx: CanvasRenderingContext2D, w: number, c: string, ...pts: [number, number][]): void => {
  for (const [l, k] of [[w + 0.04, '#2a1a16'], [w, c]] as const) {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.lineWidth = l;
    ctx.strokeStyle = k;
    ctx.stroke();
  }
};
const echelle = (x: number, y: number): ObjetScene => decor((ctx) => {
  for (const q of [-0.27, 0.27]) trait(ctx, 0.06, '#b98a55', [x - 0.55, y + q], [x + 0.75, y + q]);
  for (let i = 0; i < 9; i++) trait(ctx, 0.04, '#cda06a', [x - 0.48 + i * 0.145, y - 0.27], [x - 0.48 + i * 0.145, y + 0.27]);
});
const toit = (x: number, y: number, l: number, chaume: boolean): ObjetScene => decor((ctx) => {
  ctx.fillStyle = chaume ? '#a98a4c' : '#4a3a30';
  ctx.fillRect(x, y, l, 1.9);
  if (chaume) for (let i = 0; i < l * 14; i++) {
    ctx.strokeStyle = i % 2 ? 'rgba(90,62,30,0.45)' : 'rgba(240,214,140,0.4)';
    ctx.lineWidth = 0.014;
    ctx.beginPath();
    ctx.moveTo(x + i / 14, y);
    ctx.lineTo(x + i / 14 + 0.02, y + 1.9);
    ctx.stroke();
  } else for (let i = 0; i <= l / 0.86; i++) trait(ctx, 0.13, '#b98a55', [x + 0.43 + i * 0.86, y], [x + 0.43 + i * 0.86, y + 1.9]);
});
const bete = (x: number, y: number, a: number): ObjetScene => decor((ctx) => {
  ctx.translate(x, y);
  ctx.rotate(a);
  const oval = (cx: number, cy: number, rx: number, ry: number, c: string): void => {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, 7);
    ctx.fillStyle = c;
    ctx.fill();
    ctx.lineWidth = 0.035;
    ctx.strokeStyle = '#2a1a16';
    ctx.stroke();
  };
  trait(ctx, 0.07, '#4a3020', [-0.85, 0], [-1.1, 0.06]);
  oval(0.75, 0, 0.42, 0.15, '#8a5c3a');
  oval(-0.1, 0, 0.82, 0.29, '#9a6a44');
  oval(1.1, 0, 0.26, 0.11, '#8a5c3a');
  trait(ctx, 0.07, '#4a3020', [0.35, 0], [1.0, 0]);
  oval(0, 0, 0.27, 0.22, '#6a3f28');
});
/** Chantier, attelage et cuisine : un cycle par pose, posé sur un décor sommaire. */
type Ligne = [string, Pose, Personne, readonly number[], OptionsPersonne?, ((x: number, y: number, phase: number) => ObjetScene[])?];
function metiersNouveaux(echelleM: number): Planche {
  const f = (r: Role, g: number): Personne => qui(r, g);
  const c4 = [0, 0.25, 0.5, 0.75];
  const frappes = [0.05, 0.4, 0.55, 0.7];
  const chaume = (x: number, y: number): ObjetScene[] => [toit(x - 0.98, y - 0.95, 1.95, true)];
  const lignes: Ligne[] = [
    ["grimper_echelle — monter ou descendre l'échelle", 'grimper_echelle', JOUEUR, c4, {}, (x, y) => [echelle(x, y)]],
    ['monter_piece — avec une botte, avec un chevron', 'monter_piece', JOUEUR, c4, {}, (x, y) => [echelle(x, y)]],
    ['couvrir_toit — poser, lier, tasser le chaume', 'couvrir_toit', f('chaumier', 5), [0.05, 0.3, 0.55, 0.82], {}, chaume],
    ['clouer_charpente — à cheval sur la charpente', 'clouer_charpente', f('charpentier', 5), frappes, {}, (x, y) => [toit(x - 0.98, y - 0.95, 1.95, false), decor((ctx) => trait(ctx, 0.16, '#a5713f', [x - 0.98, y], [x + 0.97, y]))]],
    ['tailler_pierre', 'tailler_pierre', f('tailleur_pierre', 5), frappes],
    ['gacher_torchis', 'gacher_torchis', f('manoeuvre', 7), c4],
    ['maconner — étaler le mortier, poser la pierre', 'maconner', f('macon', 5), [0.12, 0.3, 0.62, 0.9]],
    ['scier (existait déjà)', 'scier', f('scieur', 5), c4],
    ['mener_bete — la bête suit au bout de la longe', 'mener_bete', f('laboureur', 5), [0, 0.5], {}, (x, y) => [bete(x + ATTACHES.longe.x - 1.3, y + 0.28, 0), decor((ctx) => trait(ctx, 0.03, '#cbb07a', [x - 0.1, y + 0.3], [x + ATTACHES.longe.x, y + ATTACHES.longe.y]))]],
    ["labourer_araire — l'araire et la bête sont devant", 'labourer_araire', f('laboureur', 8), c4, {}, (x, y) => [decor((ctx) => { for (const q of [-1, 1]) trait(ctx, 0.05, '#a5713f', [x + 0.4, y + q * 0.23], [x + 1.0, y + q * 0.05]); })]],
    ['monter_en_selle — un seul geste', 'monter_en_selle', JOUEUR, [0.05, 0.3, 0.55, 1], {}, (x, y) => [bete(x, y, 0)]],
    ['cavalier', 'cavalier', f('messager', 2), c4, {}, (x, y) => [bete(x, y, 0)]],
    ['cuisiner — remuer la marmite', 'cuisiner', f('cuisiniere', 5), c4],
    ['petrir', 'petrir', f('boulanger', 5), c4],
    ['servir', 'servir', { role: 'cuisiniere', graine: 9, variante: 2 }, c4],
    ['cavalières et cavaliers de tous rangs', 'cavalier', f('dame', 5), c4, {}, (x, y) => [bete(x, y, 0)]],
  ];
  return grille(lignes, echelleM);
}

/** Deux colonnes de poses, quatre instants chacune. */
function grille(lignes: readonly Ligne[], echelleM: number): Planche {
  const col = 8.6;
  const lig = 2.35;
  const objets: ObjetScene[] = [];
  const textes: Texte[] = [];
  lignes.forEach(([t, pose, p, ph, o, fond], i) => {
    const x0 = (i % 2) * col;
    const y = Math.floor(i / 2) * lig + 1.4;
    textes.push({ x: x0 + col / 2, y: y - 1.15, t, taille: 0.17 });
    ph.forEach((phase, k) => {
      const x = x0 + (ph.length === 2 ? 3.4 + k * 4 : 1.05 + k * 2.1);
      const q = t.startsWith('cavalières') ? qui((['dame', 'chevalier', 'moine', 'enfant'] as const)[k]!, 5) : p;
      const oo: OptionsPersonne = pose === 'monter_piece' ? { objetPorte: k < 2 ? 'gerbe' : 'chevron' } : (o ?? {});
      if (fond) objets.push(...fond(x, y, phase));
      const g = creerPersonnage(q, { x, y, angle: 0, pose, phase, ...oo });
      objets.push(g);
    });
  });
  return { l: col * 2, h: Math.ceil(lignes.length / 2) * lig + 0.15, echelle: echelleM, objets, textes };
}

/** Pêche, collets, terre et eau ; puis les cinq outils en main, dans chaque matière. */
function gestesNouveaux(echelleM: number): Planche {
  const c4 = [0.05, 0.32, 0.55, 0.8];
  const eau = (de: number): Ligne[5] => (x, y) => [{ couche: 'sol', dessiner: (ctx, env) => nappeEau(ctx, env, { forme: rectangle(x + de + 0.35, y, 0.9, 1.7), graine: 4 }, ETE) }];
  const g = grille([
    ['pecher_ligne — attendre, un coup de poignet', 'pecher_ligne', qui('pecheur', 5), [0, 0.34, 0.5, 0.75], {}, eau(0.5)],
    ['pecher_assis', 'pecher_assis', JOUEUR, [0, 0.34, 0.5, 0.75], {}, eau(0.5)],
    ['ferrer — un seul geste', 'ferrer', qui('pecheur', 5), [0.1, 0.3, 0.55, 0.95], {}, eau(0.5)],
    ['puiser_riviere — ou « puiser » avec un seau', 'puiser', JOUEUR, [0.02, 0.35, 0.55, 0.85], { objetPorte: 'seau_vide' }, eau(0.45)],
    ['poser_collet', 'poser_collet', JOUEUR, [0.05, 0.25, 0.6, 0.85]],
    ['relever_collet', 'relever_collet', JOUEUR, [0.05, 0.3, 0.5, 0.95]],
    ['creuser_pelle — planter, lever, jeter à gauche', 'creuser_pelle', qui('manoeuvre', 5), [0.2, 0.4, 0.62, 0.95]],
    ['remblayer — pousser, puis tasser', 'remblayer', qui('manoeuvre', 5), [0.04, 0.36, 0.6, 0.85]],
    ['arroser — en avançant le long du rang', 'arroser', qui('paysanne', 5), [0, 0.25, 0.5, 0.75]],
    ['becher (existait) — la pelle remplace la bêche', 'becher', qui('laboureur', 5), [0.05, 0.25, 0.5, 0.72]],
    ['reparer_toit : couvrir_toit convient', 'couvrir_toit', qui('chaumier', 7), [0.05, 0.3, 0.55, 0.82], {}, (x, y) => [toit(x - 0.98, y - 0.95, 1.95, true)]],
  ], echelleM);
  // Objets portés.
  const y0 = 5 * 2.35 + 1.4;
  (['lapin', 'poissons', 'seau', 'seau_vide'] as const).forEach((o, i) => g.objets.push(gens(qui('paysan', 12), 8.6 + 1.05 + i * 2.1, y0, 0.3, { pose: 'porter', phase: 0.2, objetPorte: o })));
  g.textes.push({ x: 8.6 * 1.5, y: y0 - 1.15, t: 'objetPorte : lapin, poissons, seau, seau_vide', taille: 0.17 });
  // Les cinq outils.
  const outils = [['hache', 'bucheronner', 'bucheron'], ['pelle', 'creuser_pelle', 'manoeuvre'], ['faux', 'faucher', 'faucheur'], ['pioche', 'piocher', 'carrier'], ['marteau', 'marteler', 'charpentier']] as const;
  const matieres = [undefined, 'bois', 'fer', 'bronze', 'acier', 'mithril', 'runite'] as const;
  const h = g.h;
  g.textes.push({ x: 0.2, y: h + 0.25, t: 'Les cinq outils en main, option qualiteOutil', titre: true, taille: 0.24 });
  matieres.forEach((m, i) => g.textes.push({ x: 3 + i * 2.25, y: h + 0.75, t: m ?? 'sans option', taille: 0.17 }));
  outils.forEach(([nom, pose, role], k) => {
    g.textes.push({ x: 0.95, y: h + 1.7 + k * 1.75, t: nom, taille: 0.2 });
    matieres.forEach((m, i) => g.objets.push(gens(qui(role, 5), 2.7 + i * 2.25, h + 1.75 + k * 1.75, 0, { pose, phase: pose === 'faucher' ? 0.25 : pose === 'creuser_pelle' ? 0.02 : 0.04, qualiteOutil: m, sansAccessoire: true })));
  });
  g.h = h + 1 + 5 * 1.75;
  g.l = 17.9;
  return g;
}

/** Plusieurs planches l'une sous l'autre. */
export const SERIES: Record<string, () => Planche[]> = {
joueur: () => [joueur(ETE, 13.5, 80), joueur(ETE, 23, 80), joueur(HIVER, 13.5, 80), joueur(ETE, 13.5, 32), joueur(HIVER, 13.5, 32), joueur(ETE, 23, 32)],
  humeurs: () => [humeurs(80), humeurs(32)],
  passages: () => [passages(100), passages(32)],
  'gestes-nouveaux': () => [gestesNouveaux(92), gestesNouveaux(32)],
  'chantier-attelage-cuisine': () => [metiersNouveaux(92), metiersNouveaux(32)],
  'saisons-nuit': () => [saison(ETE, 13.5), saison(HIVER, 13.5), saison(ETE, 23, true), saison(HIVER, 20.6, true)],
};

export const PLANCHES: Record<string, () => Planche> = {
  metiers,
  poses,
  variete,
  richesse,
  'saisons-nuit': () => saison(ETE, 13.5),
  joueur: () => joueur(ETE, 13.5, 80),
  enchainements,
  humeurs: () => humeurs(80),
  passages: () => passages(100),
  'chantier-attelage-cuisine': () => metiersNouveaux(92),
  'gestes-nouveaux': () => gestesNouveaux(92),
  soixante: () => soixante(84),
  'soixante-taille-reelle': () => soixante(32),
  vie: () => vie(110),
  'vie-nuit': () => vie(110, 22.5),
  'vie-taille-reelle': () => vie(32),
  interactions: () => interactions(92),
  'interactions-taille-reelle': () => interactions(32),
};

export function peindre(canevas: HTMLCanvasElement, nom: string, zoom = 1): void {
  const serie = SERIES[nom]?.();
  if (serie) {
    const images: HTMLCanvasElement[] = serie.map((p) => {
      const c = document.createElement('canvas');
      peindrePlanche(c, p, zoom);
      return c;
    });
    canevas.width = images[0]!.width;
    canevas.height = images.reduce((s, c) => s + c.height, 0);
    let y = 0;
    for (const c of images) {
      canevas.getContext('2d')!.drawImage(c, 0, y);
      y += c.height;
    }
  } else peindrePlanche(canevas, PLANCHES[nom]!(), zoom);
}

function peindrePlanche(canevas: HTMLCanvasElement, p: Planche, zoom: number): void {
  const e = p.echelle * zoom;
  canevas.width = Math.round(p.l * e);
  canevas.height = Math.round(p.h * e);
  const ctx = canevas.getContext('2d')!;
  const c = p.climat ?? ETE;
  const auras = p.objets.flatMap((o) => (o as Quidam).aura ?? []);
  rendreScene(ctx, [sol(p.l, p.h, c), ...auras, ...p.objets], envPourHeure(p.heure ?? 13.5, { pxParM: e, temps: 1.3, climat: c }), {
    cx: p.l / 2, cy: p.h / 2, echelle: e, px: 0, py: 0, largeur: canevas.width, hauteur: canevas.height,
  });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.textBaseline = 'middle';
  for (const t of p.textes) {
    const px = Math.max(10, (t.taille ?? 0.17) * e);
    ctx.font = `${t.titre ? 'bold ' : '600 '}${px}px Georgia, serif`;
    ctx.textAlign = t.titre ? 'left' : 'center';
    const w = ctx.measureText(t.t).width;
    const [x, y] = [t.x * e, t.y * e];
    ctx.fillStyle = 'rgba(246,232,200,0.95)';
    ctx.strokeStyle = '#2a1a16';
    ctx.lineWidth = Math.max(1, px * 0.08);
    ctx.beginPath();
    ctx.roundRect((t.titre ? x : x - w / 2) - px * 0.45, y - px * 0.72, w + px * 0.9, px * 1.4, px * 0.3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2a1a16';
    ctx.fillText(t.t, x, y + px * 0.05);
  }
}
