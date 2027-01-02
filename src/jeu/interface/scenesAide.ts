import type { ObjetScene, Vec } from '../../rendu/contrat';
import { creerBabillard, creerCaravane, creerChamp, creerHalteMarchand, creerMaisonEnChantier, creerSouche, creerTasAuSol } from '../../rendu/chantiers';
import { creerOutil } from '../../rendu/chantiers/outillage';
import { creerBete, creerBrouette, creerChariot } from '../../rendu/attelage';
import { creerBeteDuTroupeau } from '../../rendu/elevage/troupeaux';
import { carreauxDuPre, creerPre } from '../../rendu/elevage/pre';
import { creerVolaille } from '../../rendu/elevage/volailles';
import { creerExterieur } from '../../rendu/exterieur';
import { creerDallages } from '../../rendu/exterieur/dallages';
import { creerPont } from '../../rendu/exterieur/ponts';
import { BLASONS, fanion } from '../../rendu/familles';
import { type OptionsPersonne, type Personne, type Role, creerPersonnage } from '../../rendu/personnages';
import { dessinerGibier } from '../../rendu/nature/gibier';
import { placer } from '../../rendu/volume';
import { mettreEnMurs } from '../../modele';
import { masqueRectangle } from '../../modele/masque';
import type { PlanMaison } from '../../modele/plan';
import type { TracePose } from '../contrat';
import { C, DEDANS, type Scene, aVenir, cases, chaumiere, coins, compteur, doigt, ext, fleche, icone, jauge, menu, meuble, panneau, pastille, surface, trait } from './dessinsAide';
import { TRACES } from './icones';

/** Une scène par geste de l'Aide, par titre. Claire et simple : une seule chose au milieu, assez grande pour se lire à 92 pixels. Une fonction : rien ne se fabrique avant que le geste s'ouvre. */

// ───────────── Raccourcis : tout se place en mètres, à partir du milieu ─────────────
const a = (x: number, y: number, objets: readonly ObjetScene[], angle = 0, echelle = 1): ObjetScene[] => objets.map((o) => placer(o, C + x, C + y, angle, echelle));
const qui = (role: Role, x: number, y: number, angle: number, o: OptionsPersonne = {}, p: Partial<Personne> = {}): ObjetScene => creerPersonnage({ graine: 7, role, ...p }, { pose: 'debout', phase: 0.3, ...o, x: C + x, y: C + y, angle });
const moi = (x: number, y: number, angle: number, o: OptionsPersonne = {}): ObjetScene => qui('paysan', x, y, angle, o, { joueur: true, graine: 3 });
const tas = (ressource: string, q: number, x: number, y: number): ObjetScene[] => a(x, y, creerTasAuSol(ressource, q, 5));
const bete = (nom: Parameters<typeof creerBeteDuTroupeau>[0], x: number, y: number, angle: number, graine = 1): ObjetScene => creerBeteDuTroupeau(nom, C + x, C + y, angle, { graine });
const sauvage = (nom: Parameters<typeof dessinerGibier>[1], x: number, y: number, angle: number): ObjetScene => placer({ couche: 'exterieurBas', dessiner: (c, env) => dessinerGibier(c, nom, { marche: 0, phase: 0, broute: 0, regard: 0.2, vol: 0, altitude: 0, t: 1 }, env, { graine: 2 }) }, C + x, C + y, angle);
const cloture = (l: readonly (readonly [number, number])[], ferme = true, plus: Partial<TracePose> = {}): TracePose => ({ id: 'clos', type: 'cloture_piquets', modele: 0, graine: 4, ferme, trace: l.map(([x, y]) => ({ x: C + x, y: C + y })), ...plus });
const sol = (nom: string, x: number, y: number, l: number, h: number): ObjetScene[] => creerDallages([{ sol: nom, graine: 3, cases: masqueRectangle(80, 80, (C + x) * 2, (C + y) * 2, l * 2, h * 2) }]);
/** Une rivière de haut en bas : juste assez pour qu'un pont ait un sens. */
const riviere = (x: number, l: number): ObjetScene => ({
  couche: 'sol',
  dessiner(c) {
    const bord = (dx: number, y: number): number => C + x + dx + 0.18 * Math.sin(y * 1.3 + dx) + 0.1 * Math.sin(y * 3.1);
    for (const [marge, teinte] of [[0.35, '#8a6b43'], [0.12, '#3f7f94'], [-0.25, '#4f97ab']] as const) {
      c.beginPath();
      for (let y = -8; y <= 8; y += 0.25) c.lineTo(bord(-l / 2 - marge, y), C + y);
      for (let y = 8; y >= -8; y -= 0.25) c.lineTo(bord(l / 2 + marge, y), C + y);
      c.closePath();
      c.fillStyle = teinte;
      c.fill();
    }
    c.strokeStyle = 'rgb(235 248 250 / 0.5)';
    c.lineWidth = 0.05;
    for (let i = 0; i < 14; i++) {
      const [px, py] = [C + x + (((i * 37) % 10) / 10 - 0.5) * l * 0.8, C - 5 + i * 0.75];
      c.beginPath();
      c.moveTo(px - 0.25, py);
      c.quadraticCurveTo(px, py - 0.12, px + 0.25, py);
      c.stroke();
    }
  },
});
/** Un village en fond, un peu loin : ce qui compte est le panneau posé dessus. */
const CHEZ_SOI = { large: 14, maisons: [chaumiere(-2, -1, 6, 4.4)], exterieurs: [ext('chene', 4.6, -2.2, { echelle: 0.8 }), ext('puits', 3.6, 2)] } satisfies Partial<Scene>;
/** Du haut vers le bas de l'écran : la barre du jeu et ses boutons. */
const barre = (icones: readonly string[], choisi: number): string => panneau(5, 34, 90, 19, `<rect x="${7 + choisi * (86 / icones.length)}" y="36" width="${86 / icones.length}" height="15" rx="3" class="choix-d"/>${icones.map((t, i) => icone(7 + (i + 0.5) * (86 / icones.length), 43.5, t, 0.52, i === choisi ? 'claire-i' : '')).join('')}`);
const DEUX = [cloture([[-4.2, -2.6], [4.2, -2.6], [4.2, 2.6], [-4.2, 2.6]])];
const T = TRACES;
const DEB = Math.PI / 2;

/** Une halle : les murs d'une maison, tout en poteaux. */
const halle = (): PlanMaison => {
  const { ouvertures: _, ...plan } = chaumiere(0, 0, 6, 4);
  const [m] = mettreEnMurs({ version: 1, terrain: { largeur: 40, hauteur: 40, graine: 1 }, maisons: [{ ...plan, ouvertures: [] }], meubles: [], exterieurs: [], traces: [], horloge: { heure: 11, vitesse: 0 } }).maisons;
  return { ...m!, ...(m!.murs && { murs: m!.murs.map((x) => ({ ...x, genre: 'poteaux' as const })) }) };
};

export const SCENES: Readonly<Record<string, () => Scene>> = {
  // ── Commander
  'Ce que je fais': () => ({ large: 6.5, exterieurs: [ext('rocher', 1.5, 1.3)], plus: [moi(2.4, 0.4, 2.6, { pose: 'piocher', phase: 0.3, objetPorte: 'pic' })], signes: `${panneau(6, 6, 46, 13, [T.repas, T.dodo].map((t, i) => icone(13 + i * 21, 12.5, t, 0.4) + jauge(21 + i * 21, 12.5, 8, [0.8, 0.45][i]!)).join(''))}${panneau(6, 23, 46, 41, `${icone(13, 31, T.main, 0.36)}${jauge(20, 31, 26, 0.4)}<path d="M20 42h26M20 49h20M20 56h26" class="ligne-d encre-d"/><path d="M10 42h4M10 49h4M10 56h4" class="ligne-d encre-d"/>`)}${doigt(47, 14)}` }),
  'Tes réserves, d’un toucher': () => ({ ...CHEZ_SOI, signes: `${panneau(6, 6, 88, 14, [T.maison, T.mur, T.repas, T.commerce].map((t, i) => icone(15 + i * 20, 13, t, 0.4) + `<path d="M${20.5 + i * 20} 13h6" class="ligne-d encre-d"/>`).join(''))}${panneau(6, 24, 88, 28, [0, 1, 2, 3].map((i) => `<path d="M${12 + i * 20} 32h14M${15 + i * 20} 39h8M${12 + i * 20} 46h14" class="ligne-d encre-d"/>`).join(''))}${doigt(82, 13)}` }),
  'Répondre « Oui »': () => ({ ...CHEZ_SOI, signes: `${panneau(12, 8, 76, 18, '<path d="M20 17h30" class="ligne-d encre-d"/>')}${panneau(12, 30, 76, 32, `<path d="M20 38h48M20 45h26" class="ligne-d encre-d"/>${icone(74, 38, T.commerce, 0.4)}<rect x="56" y="48" width="26" height="11" rx="3" class="choix-d"/>${icone(69, 53.5, T.valider, 0.4)}`)}${doigt(78, 57)}` }),
  'La triche': () => ({ large: 8, plus: [...tas('bois', 30, -2.6, 0.7), ...tas('planches', 30, 0, 0.7), ...tas('pain', 60, 2, 0.4), ...tas('ble', 24, 3.1, 1)], signes: `${pastille(50, 15, T.vite, 1.05)}` }),
  'Agir : l’envoyer quelque part': () => ({ large: 6, plus: [moi(-1.7, 0.3, -0.1, { pose: 'marcher', phase: 0.2 })], signes: `${aVenir('M36 38C46 34 56 32 66 30')}${doigt(72, 29)}` }),
  'Récolter et ranger': () => ({ large: 9, exterieurs: [ext('chene', -2.6, -0.8, { echelle: 0.8 }), ext('bucher', 2.9, -1.2)], plus: [moi(-0.7, 0.9, -2.3, { pose: 'bucheronner', phase: 0.35, objetPorte: 'hache' }), ...tas('bois', 12, 0.5, 1.6)], signes: fleche(57, 42, 74, 31) }),
  'Ce que ton pays n’a pas': () => ({ large: 5.4, exterieurs: [ext('rocher', -1.3, -0.5)], plus: [moi(0.9, 0.6, -2), ...tas('pierre', 8, -0.7, 1.2)], signes: `${panneau(54, 8, 40, 22, `<path d="M59 27L68 13L74 21L79 16L89 27z" class="ligne-d encre-d"/><path d="M67 12L81 27M81 12L67 27" class="ligne-d encre-d"/>`)}` }),
  'Paille, osier, argile, racines': () => ({ large: 5.4, exterieurs: [ext('herbes_hautes', 0.2, -0.9), ext('herbes_hautes', 1.3, -0.4, { graine: 5 }), ext('herbes_hautes', 1, 0.7, { graine: 8 }), ext('roseaux', 2, -1.2)], plus: [moi(-1.1, 0.2, 0, { pose: 'faucher', phase: 0.4, objetPorte: 'faux' }), ...tas('paille', 10, -1.6, -1.2)], signes: doigt(70, 34) }),
  'Pendant qu’il travaille': () => ({ large: 6.5, exterieurs: [ext('rocher', -1.6, -0.9)], plus: [moi(-0.6, 0.1, -2.5, { pose: 'piocher', phase: 0.3, objetPorte: 'pic' })], signes: `${aVenir('M46 40C54 48 62 50 70 48')}${doigt(76, 45)}` }),
  'Le royaume': () => ({ ...CHEZ_SOI, signes: `${barre([T.soleil, T.royaume, T.moi, T.reserve, T.commerce], 3)}${doigt(68, 50)}` }),
  'Revenir en arrière': () => ({ ...CHEZ_SOI, signes: `${barre([T.fleche, T.mur, T.sol, T.toit], 0)}${doigt(18, 50)}` }),
  'Le temps': () => ({ ...CHEZ_SOI, signes: `${panneau(6, 8, 62, 20, `${icone(17, 18, T.heure, 0.62)}<path d="M28 18h12" class="ligne-d encre-d"/><path d="M45 9v18" class="bord-d"/>${icone(56, 18, T.vite, 0.62)}`)}${doigt(57, 28)}` }),
  // ── La carte
  'Se repérer': () => ({ ...CHEZ_SOI, signes: `<circle cx="28" cy="38" r="21" class="papier-d"/><path d="M8.500 34c8-4 10 4 17 1s8-12 14-13.500a20 20 0 0 0-31 12.500z" fill="#9db874"/><path d="M9 46c7-1 9 5 15 12a20 20 0 0 1-15-12z" fill="#5f9fb2"/><circle cx="29" cy="40" r="3.500" class="coin-d"/>${doigt(41, 31)}` }),
  'Portes et volets': () => ({ large: 4.6, maisons: [chaumiere(0, -1.7, 7, 4.4)], meubles: DEDANS, toitOuvert: true, signes: `<path d="M61 46A22 22 0 0 1 42 62" class="trait-d pointille-d"/>${doigt(50, 46)}` }),
  'Bouger la carte': () => ({ ...CHEZ_SOI, signes: `${fleche(50, 27, 50, 9)}${fleche(59, 33, 82, 33)}${fleche(41, 33, 18, 33)}${doigt(50, 34)}` }),
  // ── Bâtir et meubler
  'Agrandir une maison bâtie': () => ({ large: 12, maisons: [chaumiere(-2.8, 0, 5, 4)], plus: [...creerMaisonEnChantier(chaumiere(1.5, 0.3, 3.4, 3.2), 0.5), moi(4.2, 1.2, 2.9, { pose: 'marteler', phase: 0.4, objetPorte: 'marteau' })], signes: '' }),
  'Changer le toit': () => ({ large: 13, maisons: [chaumiere(-3.2, 0, 5, 4), { ...chaumiere(3.2, 0, 5, 4), id: 'neuf', toit: 'tuiles' }], signes: fleche(43, 35, 57, 35) }),
  'Bâtir ta maison': () => ({ large: 9.5, plus: [...creerMaisonEnChantier(chaumiere(-1.2, -0.7, 5, 3.4), 0.56), moi(2.2, 1.7, -2.5, { pose: 'marteler', phase: 0.4, objetPorte: 'marteau' }), ...tas('planches', 14, 3.6, 0.6), ...tas('bois', 16, 3.6, -1)], signes: `${panneau(12, 57, 42, 9, jauge(17, 61.5, 32, 0.55, '#a8703c'))}` }),
  'Fermer une maison': () => ({ large: 11, exterieurs: [ext('buisson', 4.6, 2.4)], signes: `${trait('M24 56V14H74V56')}${aVenir('M74 56H32')}${coins([74, 56], [24, 14], [74, 14])}${doigt(24, 56)}` }),
  'Retoucher un mur': () => ({ large: 11, maisons: [chaumiere(-1.8, 0, 5.4, 4.4)], meubles: DEDANS, toitOuvert: true, signes: `${trait('M58 15V55')}${menu(66, 8, 30)}${doigt(58, 36)}` }),
  'Halle, galerie, porche': () => ({ large: 9.5, maisons: [halle()], toitOuvert: true, plus: [...tas('bois', 20, -1.2, -0.4), ...tas('foin', 12, 1.2, 0.3)], signes: `${coins([18.4, 14], [81.6, 14], [18.4, 56], [81.6, 56])}${doigt(81.6, 56)}` }),
  'Peindre un sol': () => ({ large: 9, plus: sol('paves', -4, -1.5, 4.5, 2.5), exterieurs: [ext('buisson', -3, 2.2)], signes: `${surface(55.6, 18.3, 27.7, 27.8)}${doigt(62, 32)}` }),
  'Agrandir, couper en deux': () => ({ large: 11, maisons: [chaumiere(-1.8, 0, 5.4, 4.4)], meubles: DEDANS, toitOuvert: true, signes: `${trait('M58 18H86V52')}${aVenir('M86 52H60')}${coins([58, 18], [86, 18], [86, 52])}${doigt(72, 50)}` }),
  Aimant: () => ({ large: 11, exterieurs: [ext('buisson', -4, 2.4)], signes: `${trait('M22 54V18H72')}<path d="M22 28h10v-10" class="trait-d" style="stroke-width:1.8"/>${coins([22, 54], [22, 18], [72, 18])}${pastille(80, 50, T.aimant, 1.15)}` }),
  'Porte ou fenêtre': () => ({ large: 6.6, maisons: [chaumiere(0, -1.1, 6, 4.4)], meubles: DEDANS, toitOuvert: true, signes: `${coins([41, 51.5], [59, 51.5])}${fleche(38, 62, 24, 62)}${doigt(50, 50)}` }),
  'Poser un meuble': () => ({ large: 6.4, maisons: [chaumiere(0, 0.2, 6, 4.4)], meubles: DEDANS.slice(0, 2), toitOuvert: true, signes: `${surface(67, 11, 17, 14)}${doigt(75, 18)}` }),
  'À quoi sert un meuble': () => ({ large: 4.6, maisons: [chaumiere(1.4, 0.8, 6, 4.4)], meubles: DEDANS, toitOuvert: true, signes: `${pastille(68, 22, 'M12 11v7M12 6.500v0', 1.3)}${doigt(35, 32)}` }),
  'Bouger toute la maison': () => ({ large: 13, maisons: [chaumiere(-2.6, 0, 5.4, 4)], signes: `${surface(59, 19.6, 38, 31)}${fleche(38, 26, 66, 26)}${doigt(31, 38)}` }),
  Tourner: () => ({ large: 4.6, exterieurs: [ext('charrette', 0, 0, { angle: 0.35 })], signes: `<path d="M22 24A32 32 0 0 1 62 7" class="trait-d"/>${fleche(56, 6, 70, 11)}${doigt(76, 24)}${doigt(28, 44, true)}` }),
  'Nommer un lieu': () => ({ large: 6.4, maisons: [chaumiere(-1.7, -0.5, 2.9, 2.4)], exterieurs: [ext('pancarte_piquet', 1.3, 0.6, { echelle: 2 })], signes: `${pastille(84, 16, T.plume, 1.2)}${doigt(78, 50)}` }),
  'Écrire une pancarte': () => ({ large: 3.4, exterieurs: [ext('pancarte_poteaux', -0.3, 0.1)], signes: `${pastille(80, 20, T.plume, 1.2)}${doigt(52, 40)}` }),
  'Modifier une chose': () => ({ large: 11, maisons: [chaumiere(-1, 0, 6, 4.4)], signes: `<path d="M13.600 15H68.200V55H13.600z" class="trait-d" style="stroke-dasharray:7 5"/><circle cx="41" cy="34" r="11" class="onde-d"/>${pastille(85, 18, T.construire, 1.1)}${doigt(41, 34)}` }),
  // ── Terrain et clôtures
  'Agrandir ton terrain': () => ({ large: 14, maisons: [chaumiere(-3.4, -0.6, 4.8, 3.6)], signes: `${trait('M6 8H56V62H6z')}${surface(56, 8, 36, 54)}${doigt(74, 34)}` }),
  'Planter un arbre': () => ({ large: 10, plus: ([[-3.7, 0.9, 1, 0.17], [-1.5, 0.5, 3, 0.5], [2.3, -0.2, 0, 1]] as const).flatMap(([x, y, taille, couronne]) => creerExterieur('chene', C + x, C + y, 0, { graine: 12, modele: 0, ...(taille && { jeune: { taille, couronne } }) })), signes: `${fleche(19, 41, 26, 39)}${fleche(47, 36, 53, 34)}` }),
  'Arroser les jeunes arbres': () => ({ large: 6, exterieurs: [ext('puits', 2, -0.9)], plus: [...([[-1.9, -1.1], [-1.9, 0.9], [0.3, 1.2]] as const).flatMap(([x, y], i) => creerExterieur('pommier', C + x, C + y, 0, { graine: 12 + i, modele: 0, jeune: { taille: 2, couronne: 0.33 } })), moi(-0.5, 0.2, 2.9, { pose: 'arroser', phase: 0.5, objetPorte: 'seau' })], signes: '' }),
  Débroussailler: () => ({ large: 6, exterieurs: [ext('buisson', 0.6, -0.9), ext('buisson', 1.9, 0.1, { graine: 5 }), ext('fougere', 0.4, 1), ext('buisson', 2.2, -1.5, { graine: 9 })], plus: [moi(-1.1, -0.1, -0.2, { pose: 'cueillir', phase: 0.5, objetPorte: 'serpette' })], signes: `${surface(45, 6, 48, 52)}${doigt(76, 34)}` }),
  'Bâtir un pont': () => ({ large: 11, plus: [riviere(0, 3.4), ...creerPont({ a: { x: C - 2.4, y: C }, b: { x: C + 2.4, y: C }, largeur: 1.6, sol: 'bois', graine: 3 }), ...sol('gravier', -6, -0.5, 3.5, 1)], signes: `${aVenir('M74 35H92')}${doigt(76, 35)}` }),
  'Une zone commune': () => ({ large: 10, exterieurs: [ext('puits', -2, 0.2), ext('four_banal', 1.8, 0)], signes: `${surface(8, 9, 84, 50)}${coins([8, 9], [92, 9], [8, 59], [92, 59])}` }),
  'Une zone personnelle': () => ({ large: 10, maisons: [chaumiere(-0.4, -0.2, 4.6, 3.4)], signes: `${surface(20, 10, 60, 50)}${doigt(76, 54)}` }),
  'Tracer une clôture': () => ({ large: 9, traces: [cloture([[-3.3, 1.9], [-3.3, -1.9], [1.7, -1.9]], false)], signes: `${aVenir('M69 14V42')}${doigt(69, 42)}` }),
  Portails: () => ({ large: 6.5, plus: sol('gravier', -0.5, -3, 1.5, 6), traces: [cloture([[-4, 0], [4.5, 0]], false, { portails: [{ id: 'p', ou: 4.25, largeur: 1.6, modele: 0 }] })], signes: doigt(54, 35) }),
  // ── Manger et cultiver
  'L’eau et le puits': () => ({ large: 6.4, exterieurs: [ext('puits', 0.9, -0.3)], plus: [moi(-0.8, 0.2, -0.3, { pose: 'boire', phase: 0.4 })], signes: `${pastille(18, 17, T.goutte, 1.1)}${doigt(66, 32)}` }),
  'Le sommeil': () => ({ large: 4.6, maisons: [chaumiere(1.4, 0.8, 6, 4.4)], meubles: DEDANS, toitOuvert: true, signes: `${panneau(52, 50, 42, 14, icone(60, 57, T.dodo, 0.46) + jauge(69, 57, 19, 0.35, '#c07f22'))}` }),
  'Le sel et le saloir': () => ({ large: 3.4, maisons: [chaumiere(1.9, 1.5, 6, 4.4)], meubles: [meuble('saloir', 0.9, 0.7), meuble('tonneau', 2.1, 0.7)], toitOuvert: true, plus: [...tas('viande', 4, -0.75, 0.75), ...tas('sel', 6, 0.35, 0.75)], signes: '' }),
  'Garder au sec, trier': () => ({ large: 8, exterieurs: [ext('bucher', -1.9, -0.8), ext('meule_foin', 1.9, -0.3)], plus: [...tas('sel', 6, -0.2, 1.6)], signes: `${pastille(50, 14, T.goutte)}<path d="M42 6L58 22" class="barre-d"/>` }),
  'Manger, dormir, avoir chaud': () => ({ large: 6.4, maisons: [chaumiere(0, -0.6, 6, 4.4)], meubles: [...DEDANS, meuble('foyer', 4.7, 3)], toitOuvert: true, signes: panneau(18, 50, 64, 16, [T.repas, T.dodo, T.chaleur].map((t, i) => icone(28 + i * 21, 55.5, t, 0.42) + jauge(22 + i * 21, 62.5, 12, [0.8, 0.45, 0.95][i]!, i === 1 ? '#c07f22' : '#6d8f3c')).join('')) }),
  'Plusieurs champs': () => ({ large: 11, plus: [...creerChamp(cases(-5, -3, 4, 6), { culture: 'legumes', phase: 'pousse', croissance: 0.8 }, 4), ...creerChamp(cases(0, -3, 4, 3), { culture: 'ble', phase: 'mure' }, 6)], signes: `${surface(50, 41, 36, 20)}${doigt(76, 45)}` }),
  'Farine, pain, bière, toile et pots': () => ({ large: 7, exterieurs: [ext('four_banal', 1.2, -0.7)], plus: [qui('boulanger', -0.9, 0.9, -0.6), ...tas('farine', 6, -2.3, 0.2), ...tas('pain', 10, 0.4, 1.8)], signes: '' }),
  'Le riz': () => ({ large: 9, plus: [riviere(-3.6, 2.2), ...creerChamp(cases(-2, -3, 6, 6), { culture: 'riz', phase: 'pousse', croissance: 0.6 }, 4)], signes: '' }),
  'Les serres': () => ({ large: 7, exterieurs: [ext('petite_serre', 0.9, -0.6)], plus: [qui('herboriste', -1.7, 0.4, -0.3), ...tas('legumes', 8, 0.4, 1.7)], signes: doigt(66, 32) }),
  'La vigne et le vin': () => ({ large: 7, traces: [-1.7, -0.5].map((y, i) => ({ id: `rang-${i}`, type: 'rang_vigne', modele: 0, graine: 4 + i, ferme: false, trace: [{ x: C - 3, y: C + y }, { x: C + 3, y: C + y }] })), exterieurs: [ext('pressoir', 1.7, 1.2)], plus: [qui('vigneron', -1.3, 0.9, -0.3), ...tas('raisin', 6, 0, 1.5)], signes: '' }),
  'Le vin en bouteilles': () => ({ large: 4.4, maisons: [chaumiere(1.9, 1.5, 6, 4.4)], meubles: [meuble('tonneau', 0.8, 0.7), meuble('casier_vin', 2.3, 0.6)], toitOuvert: true, plus: [qui('vigneron', 0.2, 0.9, 0.3), ...tas('vin_bouteille', 4, -0.9, 0.9)], signes: '' }),
  'Les ruches': () => ({ large: 5, exterieurs: [ext('ruche_paille', 0.9, -0.7), ext('ruche_paille', 1.9, 0, { graine: 5 }), ext('lavande', 0.8, 1), ext('marguerites', -1.9, -1.2)], plus: [qui('apiculteur', -0.7, 0.1, -0.3)], signes: doigt(72, 24) }),
  'Le temps qu’il fait': () => ({ ...CHEZ_SOI, signes: `<path d="M60 38l-3 8M70 36l-3 8M80 38l-3 8M88 34l-3 8M65 52l-3 8M76 51l-3 8M87 49l-3 8" class="pluie-d"/>${panneau(6, 7, 58, 20, `${icone(17, 17, T.nuage, 0.66)}<path d="M29 13.500h28M29 20.500h19" class="ligne-d encre-d"/>`)}${doigt(18, 27)}` }),
  'La gelée et le foin mouillé': () => ({ large: 8, plus: [...creerChamp(cases(-3, -2, 6, 4), { culture: 'pois', phase: 'pousse', croissance: 0.2 }, 4), moi(1.6, 0.9, -2.4, { pose: 'cueillir', phase: 0.4, objetPorte: 'gerbe' }), ...tas('paille', 12, 3, 1.8)], signes: pastille(18, 16, T.ciel_neige, 1.15) }),
  'Faire du foin': () => ({ large: 8, exterieurs: [ext('meule_foin', 2.9, -1.2)], plus: [...carreauxDuPre(cases(-4, -2, 5, 5), 'pousse', 0.9, 0.45).flatMap((c) => creerPre(c.sujet)), moi(0.2, 0.8, 2.9, { pose: 'faucher', phase: 0.4, objetPorte: 'faux' })], signes: fleche(64, 46, 82, 32) }),
  'Un rhume': () => ({ large: 5, maisons: [chaumiere(0.6, 0.6, 6, 4.4)], meubles: [DEDANS[0]!, meuble('foyer', 3.4, 1.7)], toitOuvert: true, plus: [qui('paysanne', -0.3, 0.7, -0.3, { pose: 'grelotter', phase: 0.3 })], signes: pastille(82, 17, T.sante, 1.15) }),
  // ── Bêtes et chasse
  'Élever des troupeaux': () => ({ large: 9.6, traces: DEUX, plus: [bete('vache', -1.7, -0.6, 0.3), bete('mouton', 1.6, -1.2, 2.6), bete('mouton', 2.6, 0.3, 3.5, 4), bete('cochon', 0.2, 1.4, 5.9)], signes: doigt(64, 44) }),
  'Ce que donnent les troupeaux': () => ({ large: 6, plus: [bete('vache', -1.4, -0.5, 0), qui('vachere', -1.3, 0.8, -DEB, { pose: 'traire', phase: 0.3 }), bete('tondu', 1.6, -0.9, 2.8), ...tas('laine', 8, 1.5, 0.7)], signes: '' }),
  'Le cuir, le fil, le fromage': () => ({ large: 5.4, exterieurs: [ext('cuve_tanneur', 0.8, -0.2)], plus: [qui('tanneur', -1, 0.2, -0.1), ...tas('cuir', 6, 2, 1.3)], signes: doigt(64, 30) }),
  Chasser: () => ({ large: 8, exterieurs: [ext('buisson', -3.1, 1.5), ext('fougere', 3.2, -1.7)], plus: [moi(-2.1, 0.6, -0.15, { pose: 'tirer_arc', phase: 0.4 }), sauvage('chevreuil', 2.1, -0.2, 0.6)], signes: `${aVenir('M37 39L66 34')}<circle cx="76" cy="33" r="13" class="onde-d"/>` }),
  'Le gros gibier': () => ({ large: 5.6, exterieurs: [ext('sapin', 2.8, -1.9, { echelle: 0.5 })], plus: [moi(-1.9, -0.5, 0.1, { pose: 'tenir_epieu', phase: 0.3 }), qui('chasseur', -1.6, 1.2, -0.35, { pose: 'tenir_epieu', phase: 0.6 }), sauvage('ours', 1.5, 0.1, Math.PI)], signes: '' }),
  // ── Ouvriers et réserves
  'Les rangements à cases': () => ({ large: 9, exterieurs: [ext('aire_couverte', 0, -0.6)], signes: `${compteur(21, 46, 4)}${doigt(70, 55)}` }),
  'Ranger ce qui traîne': () => ({ large: 6.5, exterieurs: [ext('bucher', 2, -0.7)], plus: [...tas('bois', 6, -2.2, 0.9), moi(-0.7, 0.5, -0.4, { pose: 'marcher', phase: 0.2, objetPorte: 'fagot' })], signes: aVenir('M46 40C54 40 58 37 63 32') }),
  'Réparer un outil': () => ({ large: 4, exterieurs: [ext('meule_affuter', 0.5, -0.1)], plus: [moi(-0.6, 0.2, -0.2, { pose: 'marteler', phase: 0.5, objetPorte: 'hache' })], signes: `${jauge(16, 61, 26, 0.12, '#a5301f')}${fleche(46, 61, 56, 61)}${jauge(62, 61, 26, 0.65)}` }),
  'Les clous et le marbre poli': () => ({ large: 6, exterieurs: [ext('banc_polisseur', 1.2, -0.4)], plus: [qui('tailleur_pierre', 0, 0.7, -0.6), ...tas('marbre', 4, -1.9, -0.5), ...tas('marbre_poli', 4, 1.7, 1.4), ...tas('clous', 6, -1.6, 1.2)], signes: doigt(72, 28) }),
  'Le verre et les vitres': () => ({ large: 6, exterieurs: [ext('four_verrier', 0.9, -0.5)], plus: [qui('verrier', -1.1, 0.5, -0.4), ...tas('sable', 9, -2, -0.9), ...tas('verre', 6, 0.4, 1.5)], signes: doigt(68, 28) }),
  'Coudre des habits': () => ({ large: 4.6, maisons: [chaumiere(1.4, 0.8, 6, 4.4)], meubles: [meuble('table_couture', 1.6, 1.2)], toitOuvert: true, plus: [qui('tailleur', -0.1, 0.7, -DEB), ...tas('tissu', 6, 1.4, 0.6)], signes: doigt(62, 24) }),
  'Tisser un tapis': () => ({ large: 6, maisons: [chaumiere(0.8, 0.6, 6, 4.4)], meubles: [meuble('metier_tisser', 1.2, 0.9), meuble('tapis_noue', 3.8, 2.3)], toitOuvert: true, signes: `${fleche(33, 32, 52, 40)}` }),
  'Écrire des livres': () => ({ large: 4.6, maisons: [chaumiere(1.4, 0.8, 6, 4.4)], meubles: [meuble('pupitre_copiste', 1.1, 0.8), meuble('bibliotheque', 2.9, 0.35)], toitOuvert: true, plus: [qui('scribe', -0.5, 0.5, -DEB)], signes: '' }),
  'Faire des bijoux': () => ({ large: 4.6, maisons: [chaumiere(1.4, 0.8, 6, 4.4)], meubles: [meuble('etabli_orfevre', 1.2, 0.8), meuble('foyer', 3.1, 0.7)], toitOuvert: true, plus: [qui('orfevre', -0.4, 0.5, -DEB)], signes: doigt(38, 24) }),
  'Vendre un meuble': () => ({ large: 5, plus: [qui('marchand', 1.4, 0, Math.PI, { pose: 'donner', phase: 0.5, objetPorte: 'bourse' }), moi(-0.2, 0, 0, { pose: 'recevoir', phase: 0.5 })], maisons: [chaumiere(-3.6, 0, 4, 4.4)], meubles: [meuble('miroir', 3.2, 2.2)], toitOuvert: true, signes: `${pastille(64, 15, T.commerce, 0.95)}${fleche(30, 58, 72, 58)}` }),
  'Engager quelqu’un': () => ({ large: 5, plus: [qui('manoeuvre', -0.9, -0.2, DEB, { objetPorte: 'baluchon' })], signes: `${menu(62, 8)}${doigt(34, 36)}` }),
  'À qui est ce lit': () => ({ large: 4.6, maisons: [chaumiere(1.4, 0.8, 6, 4.4)], meubles: DEDANS, toitOuvert: true, signes: `${pastille(27, 47, 'M8.500 17.500L12 6.500l3.500 11M9.800 14h4.400', 1.1)}${menu(58, 8)}` }),
  'Le babillard': () => ({ large: 4.4, plus: [...a(0, -0.5, creerBabillard(5, { avis: 5 })), qui('bucheron', -0.7, 0.9, -DEB, { pose: 'lire', phase: 0.4 })], signes: doigt(62, 26) }),
  'Fabriquer ce qui manque': () => ({ large: 4.4, plus: [...tas('ble', 24, -1.5, 0), ...tas('farine', 14, 0, 0), ...tas('pain', 30, 1.4, 0)], signes: `${fleche(31, 35, 39, 35)}${fleche(64, 35, 72, 35)}` }),
  'T’habiller, et porter tes bijoux': () => ({ large: 3.4, plus: [moi(-0.95, 0, Math.PI / 2, { pose: 'attendre', phase: 0.3, objetPorte: null }), qui('paysan', 0.95, 0, Math.PI / 2, { pose: 'attendre', phase: 0.3, objetPorte: null }, { joueur: true, graine: 3, porte: { habit: 'habits_noblesse', tete: 'bijoux_diamant' } })], signes: `${fleche(43, 36, 57, 36)}` }),
  'Tes outils': () => ({ large: 3.4, plus: [...a(-1, 0, creerOutil('hache', 3), -DEB), ...a(0.05, 0, creerOutil('marteau', 4), -DEB), ...a(1, 0, creerOutil('pioche', 5), -DEB)], signes: `${jauge(13, 60, 16, 0.85)}${jauge(43, 60, 16, 0.15, '#a5301f')}${jauge(71, 60, 16, 0.6)}` }),
  'Scier des planches': () => ({ large: 5, exterieurs: [ext('chevalet_sciage', 0, -0.3)], plus: [moi(-0.2, 0.9, -DEB, { pose: 'scier', phase: 0.3, auChevalet: true }), ...tas('bois', 12, -1.7, -0.6), ...tas('planches', 12, 1.7, 0.1)], signes: '' }),
  'Les transporteurs': () => ({ large: 7.5, exterieurs: [ext('grenier_pilotis', 2.2, -0.5)], plus: [...a(-1.2, 0.8, creerBrouette(3, {}), 0), qui('transporteur', -2, 0.8, 0, { pose: 'pousser', phase: 0.3 })], signes: aVenir('M48 44C54 42 56 40 60 38') }),
  // ── Voisins
  'Faire venir une famille': () => ({ large: 6, plus: [...a(-1.3, -0.5, creerBabillard(5, { avis: 5 })), qui('paysan', 1, 0.3, 2.8, { objetPorte: 'baluchon' }, { graine: 21 }), qui('paysanne', 1.7, 0.9, 2.9, {}, { graine: 22 })], signes: aVenir('M92 62C84 58 80 54 76 50') }),
  'Loger une famille': () => ({ large: 11, maisons: [chaumiere(-1.8, -0.3, 5.4, 4)], plus: [qui('paysan', 2.6, 0.3, Math.PI, {}, { graine: 21 }), qui('paysanne', 3.4, 0.8, Math.PI, {}, { graine: 22 }), qui('enfant', 3.1, 1.6, 3.4, {}, { graine: 31 })], signes: `<path d="M9 14.600H58.200V51H9z" class="trait-d" style="stroke-dasharray:7 5"/>${doigt(36, 34)}` }),
  'Prêter un ouvrier': () => ({ large: 5.4, plus: [moi(-1.8, 0, 0.1, { pose: 'recevoir', phase: 0.5 }), qui('manoeuvre', 0, 0.6, 0.1, { pose: 'marcher', phase: 0.2 }), qui('paysan', 1.7, 0, Math.PI, { pose: 'donner', phase: 0.5, objetPorte: 'bourse' }, { graine: 21 })], signes: `${pastille(50, 14, T.commerce, 0.95)}${fleche(34, 62, 66, 62)}` }),
  'Une famille se présente': () => ({ large: 7, plus: [...a(-1.6, -0.4, creerChariot(4, {})), qui('paysan', 0.7, -0.5, 0.2, {}, { graine: 21 }), qui('paysanne', 0.9, 0.6, 0, {}, { graine: 22 }), qui('enfant', 1.7, 0.1, 0.1, {}, { graine: 23 })], signes: `<circle cx="67" cy="33" r="17" class="onde-d"/>${doigt(78, 34)}` }),
  'Leur donner une terre': () => ({ large: 14, exterieurs: [ext('chene', -5.4, -2.6, { echelle: 0.7 }), ext('buisson', 5.6, 2.9)], signes: `${surface(22, 12, 54, 42)}${coins([22, 12])}${doigt(76, 45)}` }),
  'Tes voisins vivent leur vie': () => ({ large: 10.5, maisons: [chaumiere(-1.9, -0.9, 5, 3.6)], exterieurs: [ext('potager', 2.8, -1.2)], plus: [qui('paysanne', 1.9, 1.2, 0.4, { pose: 'becher', phase: 0.4, objetPorte: 'beche' }, { graine: 22 }), qui('enfant', -0.6, 1.9, 0.6, {}, { graine: 31 })], signes: '' }),
  'Ce que vivent les familles': () => ({ large: 4.6, plus: [qui('paysan', 0.7, 0, Math.PI, { pose: 'donner', phase: 0.5, objetPorte: 'sac' }, { graine: 21 }), moi(-0.6, 0, 0, { pose: 'recevoir', phase: 0.5 })], signes: panneau(24, 54, 52, 11, jauge(30, 59.500, 40, 0.7)) }),
  'Artisans et clients': () => ({ large: 6, exterieurs: [ext('etal', 0.6, -0.5)], plus: [qui('boulanger', 0.6, -1.5, DEB, { pose: 'tenir_etal', phase: 0.3 }), qui('bourgeoise', -0.2, 0.9, -DEB, { objetPorte: 'panier' }), qui('paysan', 1.4, 1, -DEB, {}, { graine: 21 })], signes: '' }),
  'Leur maison s’embellit': () => ({ large: 13, maisons: [chaumiere(-3.4, 0.6, 4.6, 3.4), { ...chaumiere(3, -0.6, 5.2, 4), id: 'belle', toit: 'tuiles' }], exterieurs: [ext('roses', 1.3, 2), ext('tulipes', 4.8, 2)], signes: fleche(40, 44, 50, 34) }),
  'Changer un loyer': () => ({ large: 11, maisons: [chaumiere(-1, -0.2, 5, 3.8)], signes: `${surface(14, 8, 62, 52)}${pastille(86, 20, T.commerce, 1.15)}${fleche(86, 52, 86, 36)}` }),
  'Racheter une terre vendue': () => ({ large: 11, maisons: [chaumiere(-1, -0.2, 5, 3.8)], signes: `${surface(14, 8, 62, 52)}${pastille(86, 20, T.commerce, 1.15)}${doigt(68, 50)}` }),
  'Une maison laissée': () => ({ large: 10.5, maisons: [chaumiere(-1, 0, 5.6, 4)], exterieurs: [ext('herbes_hautes', -3.9, 1.8), ext('herbes_hautes', 1.6, 2.5), ext('fougere', 2.6, -1.9)], signes: `${pastille(83, 22, T.commerce, 1.15)}${doigt(42, 34)}` }),
  'Boutiquier, barbier, banquier': () => ({ large: 5, plus: [qui('boutiquier', -1.5, 0, DEB), qui('barbier', 0, 0, DEB, {}, { graine: 11 }), qui('banquier', 1.5, 0, DEB, {}, { graine: 13 })], signes: '' }),
  'Un ouvrier fonde une famille': () => ({ large: 5, plus: [qui('bucheron', -1.1, 0.1, 0.2, { pose: 'parler', phase: 0.4 })], signes: `${surface(52, 14, 42, 36)}${pastille(73, 32, T.maison, 1.2)}` }),
  'Le village vit aussi': () => ({ large: 11, maisons: [chaumiere(-3, -1.6, 4.6, 3.2), { ...chaumiere(3, -1.6, 4.6, 3.2), id: 'autre', graine: 31 }], plus: [qui('vieillard', -1.8, 1.7, 0.2), qui('enfant', 0, 2, 0.4, { pose: 'courir', phase: 0.3 }), qui('paysanne', 1.8, 1.6, 2.9, {}, { graine: 22 })], signes: '' }),
  // ── Ma famille
  'Faire sa cour': () => ({ large: 4, exterieurs: [ext('marguerites', -1.5, 1), ext('roses', 1.6, 0.9)], plus: [moi(-0.55, 0.2, 0, { pose: 'donner', phase: 0.5, objetPorte: 'herbes' }), qui('paysanne', 0.6, 0.2, Math.PI, { pose: 'recevoir', phase: 0.4 }, { graine: 22 })], signes: pastille(50, 15, T.sante, 1) }),
  'Les noces': () => ({ large: 5, exterieurs: [ext('roses', -2, -1.1), ext('roses', 2, -1.1, { graine: 5 })], plus: [creerPersonnage({ graine: 3, role: 'paysan', joueur: true, noces: true }, { pose: 'main_gauche', x: C - 0.45, y: C - 0.4, angle: DEB }), creerPersonnage({ graine: 22, role: 'paysanne', noces: true }, { pose: 'main_droite', x: C + 0.45, y: C - 0.4, angle: DEB }), qui('menestrel', -1.7, 1, -0.6, { pose: 'jouer', phase: 0.4 }), qui('bourgeoise', 1.6, 1.1, -2.4)], signes: '' }),
  'Les enfants': () => ({ large: 4.4, plus: [moi(-0.9, -0.2, 0.3), qui('enfant', 0.4, 0.1, 2.9, {}, { graine: 31 }), qui('enfant', 1.3, 0.7, 3.4, { pose: 'courir', phase: 0.3 }, { graine: 36 })], signes: pastille(80, 16, T.sante, 1) }),
  'L’âge et la chronique': () => ({ large: 4, plus: [qui('vieillard', -0.7, 0.1, 0.4, { objetPorte: 'canne' })], signes: `${panneau(52, 12, 38, 46, '<path d="M59 22h24M59 30h20M59 38h24M59 46h14" class="ligne-d encre-d"/>')}${pastille(86, 54, T.plume, 0.85)}` }),
  'Passer la main': () => ({ large: 4.2, plus: [qui('vieillard', -0.65, 0.1, 0, { pose: 'donner', phase: 0.5, objetPorte: 'cles' }), qui('paysan', 0.7, 0.1, Math.PI, { pose: 'recevoir', phase: 0.5 }, { graine: 41 })], signes: pastille(50, 15, T.royaume, 1) }),
  // ── Argent et rang
  'Monter de niveau et de rang': () => ({ ...CHEZ_SOI, signes: `<path d="M12 60V50H28V40H44V30H60V20H76V60z" class="papier-d"/>${fleche(18, 40, 50, 16)}${pastille(86, 17, T.royaume, 0.95)}` }),
  'Ta caravane': () => ({ large: 6.4, plus: a(-0.4, 0, creerCaravane(4, {})), signes: doigt(66, 38) }),
  'L’argent au village': () => ({ large: 5, exterieurs: [ext('etal', 0, -0.7)], plus: [qui('potier', 0, -1.6, DEB, { pose: 'tenir_etal', phase: 0.3 }), qui('paysanne', 0, 0.7, -DEB, { pose: 'donner', phase: 0.5, objetPorte: 'bourse' }, { graine: 22 })], signes: `${pastille(17, 17, T.commerce, 1.05)}` }),
  'Les impôts': () => ({ ...CHEZ_SOI, signes: `${panneau(10, 40, 80, 24, `<path d="M18 52h20" stroke="#6d8f3c" class="jauge-d"/><path d="M38 52h14" stroke="#c07f22" class="jauge-d"/><path d="M52 52h30" stroke="#a5301f" class="jauge-d"/><circle cx="32" cy="52" r="5" class="papier-d"/>`)}${doigt(32, 52)}` }),
  Emprunter: () => ({ large: 4.6, plus: [qui('messager', 0.7, 0, Math.PI, { pose: 'donner', phase: 0.5, objetPorte: 'bourse' }), moi(-0.6, 0, 0, { pose: 'recevoir', phase: 0.5 })], signes: `${pastille(50, 14, T.commerce, 0.95)}${fleche(66, 62, 36, 62)}` }),
  'Prêter aux familles': () => ({ large: 4.6, plus: [moi(-0.6, 0, 0, { pose: 'donner', phase: 0.5, objetPorte: 'bourse' }), qui('paysan', 0.7, 0, Math.PI, { pose: 'recevoir', phase: 0.5 }, { graine: 21 })], signes: `${pastille(50, 14, T.commerce, 0.95)}${fleche(34, 62, 64, 62)}` }),
  'Tes couleurs': () => ({ large: 5.2, plus: [...fanion(BLASONS[0]!, C - 1.1, C - 0.7, 1.5), ...fanion(BLASONS[1]!, C + 1.1, C - 0.7, 1.5, 2)], signes: doigt(29, 40) }),
  'Estime et réputation': () => ({ large: 5, plus: [moi(0, -0.7, DEB), qui('paysanne', -1.3, 0.9, -0.9, { pose: 'saluer', phase: 0.4 }, { graine: 22 }), qui('bucheron', 0.1, 1.2, -DEB, { pose: 'saluer', phase: 0.5 }), qui('enfant', 1.3, 0.8, -2.2, { pose: 'saluer', phase: 0.3 })], signes: pastille(82, 17, T.estime, 1.15) }),
  'Vendre et acheter': () => ({ large: 6.4, plus: a(0, -0.1, creerHalteMarchand(4)), signes: doigt(60, 34) }),
  // ── Déjà montrés au créateur, et acceptés
  'Tracer des murs': () => ({ large: 11, exterieurs: [ext('chene', -5, -2.9, { echelle: 0.7 }), ext('buisson', -0.4, 1.6)], signes: `${trait('M22 60V14H72')}${aVenir('M72 14V44')}${coins([22, 60], [22, 14], [72, 14])}${doigt(72, 42)}` }),
  'Tirer un mur ou un coin': () => ({ large: 11, maisons: [chaumiere(-1, -0.4, 6, 4.4)], meubles: DEDANS, toitOuvert: true, signes: `${trait('M13.600 11.400H68.200V51.400H13.600z')}${fleche(76, 31, 94, 31)}${coins([13.6, 11.4], [68.2, 11.4], [13.6, 51.4], [68.2, 51.4])}${doigt(68.2, 31)}` }),
  'Visiter une maison': () => ({ large: 9.5, maisons: [chaumiere(0, 0, 7, 4.6)], meubles: DEDANS, toitOuvert: true, signes: doigt(56, 34) }),
  Zoomer: () => ({ large: 13, maisons: [chaumiere(0, -0.2, 6, 4.4)], signes: `${fleche(28, 30, 8, 30)}${fleche(72, 30, 92, 30)}${doigt(37, 30, true)}${doigt(63, 30)}` }),
  'Agir : tenir le doigt': () => ({ large: 8, exterieurs: [ext('chene', -1.7, -0.2)], signes: `${menu(64, 8)}${doigt(30, 33)}` }),
  'Cultiver un champ': () => ({ large: 10, plus: creerChamp(cases(-4, -3, 8, 5), { culture: 'legumes', phase: 'pousse', croissance: 0.8 }, 4), signes: doigt(52, 36) }),
  'Élever des poules': () => ({
    large: 6,
    traces: [{ id: 'clos', type: 'cloture_piquets', modele: 0, graine: 4, ferme: true, trace: [[-2.6, -1.7], [5, -1.7], [5, 4], [-2.6, 4]].map(([x, y]) => ({ x: C + x!, y: C + y! })) }],
    plus: ([[-1.8, -0.7, 0.4], [-1.5, 1.2, 5.6], [0.1, -0.9, 2.6], [1.9, -0.8, 3.6], [-0.4, 1.5, 3.4], [2.3, 1.1, 2.2]] as const).map(([x, y, a], i) => creerVolaille('poule', C + x, C + y, a, { graine: i + 1, pose: { broute: i % 2 } })),
    signes: doigt(56, 32),
  }),
  'Remplir un dépôt': () => ({ large: 6.5, exterieurs: [ext('bucher', 2, -0.7), ext('grenier_pilotis', -2, -0.9)], plus: [moi(0.1, 1, 0.5, { pose: 'marcher', phase: 0.2, objetPorte: 'fagot' })], signes: aVenir('M50 42C55 42 59 38 63 33') }),
  'Un dépôt de transit': () => ({ large: 8, exterieurs: [ext('aire_depot', -1.4, 0), ext('bucher', 2.9, -0.7)], plus: [qui('transporteur', 1.5, 1.2, 0.5, { pose: 'marcher', phase: 0.2, objetPorte: 'fagot' })], signes: aVenir('M56 42C61 42 65 38 69 33') }),
  'Ramasser': () => ({ large: 6.5, exterieurs: [ext('chene', -1.5, -0.9, { echelle: 0.7 }), ext('rocher', 1.7, -0.7)], plus: [qui('bucheron', 0.1, 0.6, -2.6, { pose: 'cueillir', phase: 0.4 }), ...tas('bois', 4, -1.1, 1), ...tas('pierre', 3, 1.6, 0.9)], signes: surface(9, 7, 82, 54) }),
  'Replanter': () => ({ large: 6, plus: [...([[-1.9, -0.6], [1.1, -0.9]] as const).flatMap(([x, y], i) => a(x, y, creerSouche('chene', 0.1, 3 + i))), ...creerExterieur('chene', C - 0.9, C + 0.5, 0, { graine: 12, modele: 0, jeune: { taille: 2, couronne: 0.33 } }), ...creerExterieur('chene', C + 2.2, C + 0.3, 0, { graine: 15, modele: 0, jeune: { taille: 2, couronne: 0.33 } })], signes: '' }),
  'Un entrepôt': () => ({ large: 5, exterieurs: [ext('bucher', 0, -0.7)], signes: `${compteur(21, 44, 20)}${doigt(70, 53)}` }),
  'Écarter une alerte': () => ({ large: 12, maisons: [chaumiere(-2.4, 1.4, 5, 3.6)], signes: `<rect x="6" y="10" width="62" height="25" rx="4" class="papier-d fantome-d"/><g transform="rotate(3 62 22)"><rect x="28" y="10" width="62" height="25" rx="4" class="papier-d"/><path d="M38 15.500l6 11.500h-12z" class="alerte-d"/><path d="M50 19h32M50 26.500h20" class="ligne-d encre-d"/></g>${fleche(18, 48, 46, 48)}${doigt(62, 31)}` }),
  'Améliorer une aire de dépôt': () => ({ large: 15.5, exterieurs: [ext('aire_depot', -3.7, 1.9), ext('aire_couverte', 3.8, -2.4)], signes: `${fleche(24, 27, 44, 17)}${doigt(27, 47)}` }),
};
