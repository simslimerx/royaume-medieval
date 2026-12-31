import type { PlanMaison } from '../../../modele/plan';
import type { ObjetScene, Vec } from '../../../rendu/contrat';
import { envPourHeure } from '../../../rendu/env';
import { creerExterieur, creerTrace } from '../../../rendu/exterieur';
import { rectangle } from '../../../rendu/formes';
import { creerMaison } from '../../../rendu/maison';
import { dessinerSol } from '../../../rendu/maison/sols';
import { creerMeuble } from '../../../rendu/meubles';
import { PALETTE } from '../../../rendu/palette';
import { type OptionsPersonne, type Role, creerPersonnage } from '../../../rendu/personnages';
import { rendreScene } from '../../../rendu/pipeline';
import { herbe } from '../../../rendu/textures';
import type { SorteZone } from '../../../simulation/zones';

/** Cinq scènes par sorte de zone, à montrer au créateur : il en garde une de chaque. Tout est composé avec les dessins du jeu ; le reste est dessiné ici. */
type Ctx = CanvasRenderingContext2D;
interface Scene { nom: string; dit: string; hauteur: number; cx?: number; cy?: number; objets: () => ObjetScene[] }

const [DROITE, BAS, GAUCHE, HAUT] = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
const ENCRE = '#2a1a16';
const pre = (graine = 3): ObjetScene => ({ couche: 'sol', dessiner: (c) => herbe(c, rectangle(0, 0, 16, 16), { graine, teinte: PALETTE.herbe }) });
const sol = (id: string, x: number, y: number, l: number, h: number, graine = 5): ObjetScene => { const z = rectangle(x, y, l, h); return { couche: 'plancher', dessiner: (c, env) => dessinerSol(c, { id: 'fond', contour: z, sol: id, mur: '' }, z, graine, env) }; };
const qui = (x: number, y: number, angle: number, role: Role, graine: number, o: OptionsPersonne = {}, plus: object = {}): ObjetScene => creerPersonnage({ graine, role, ...plus }, { x, y, angle, pose: 'attendre', ...o });
const toi = (x: number, y: number, angle: number, o: OptionsPersonne = {}): ObjetScene => qui(x, y, angle, 'paysan', 4, o, { joueur: true });
const chose = (type: string, x: number, y: number, angle = 0, modele = 0, graine = 6): ObjetScene[] => creerExterieur(type, x, y, angle, { modele, graine });
/** Un meuble posé dehors : il se peint avec les objets du dehors. */
const dehors = (type: string, x: number, y: number, angle = 0, modele = 0): ObjetScene[] => creerMeuble(type, x, y, angle, { modele, graine: 7 }).map((o) => ({ ...o, couche: 'exterieurBas' as const }));
const dedans = (type: string, x: number, y: number, angle = 0, modele = 0): ObjetScene[] => creerMeuble(type, x, y, angle, { modele, graine: 7 });
const maison = (x: number, y: number, l: number, h: number, toit: number, porte: number, o: { sol?: string; couverture?: string; meubles?: ObjetScene[] } = {}): ObjetScene[] => {
  const plan: PlanMaison = {
    id: 'm', x, y, angle: 0, toit: o.couverture ?? 'chaume', graine: 11,
    pieces: [{ id: 'p', contour: [{ x: 0, y: 0 }, { x: l, y: 0 }, { x: l, y: h }, { x: 0, y: h }], sol: o.sol ?? 'terre_battue', mur: 'torchis' }],
    ouvertures: [{ id: 'e', type: 'porte', pieceId: 'p', cote: 2, position: porte, largeur: 0.95 }, { id: 'f', type: 'fenetre', pieceId: 'p', cote: 2, position: porte > 0.5 ? 0.2 : 0.8, largeur: 0.7 }],
  };
  return creerMaison(plan, { opaciteToit: toit, piecesEclairees: ['p'], meubles: { p: o.meubles ?? [] } });
};
const cloture = (points: Vec[], type = 'cloture_piquets'): ObjetScene[] => creerTrace(type, points, { modele: 0, graine: 9 });
/** Dessiné à la main, en mètres, avec son ombre. */
const main = (dessiner: (c: Ctx) => void): ObjetScene => ({ couche: 'exterieurHaut', dessiner: (c) => { c.save(); c.lineJoin = c.lineCap = 'round'; dessiner(c); c.restore(); } });
const ombre = (c: Ctx, f: () => void, d = 0.09): void => { c.save(); c.translate(d, d * 1.2); c.globalAlpha = 0.32; c.fillStyle = c.strokeStyle = '#1a1030'; f(); c.restore(); };
const trait = (c: Ctx, chemin: () => void, fond: string | null, largeur = 0.035, bord = ENCRE): void => { c.beginPath(); chemin(); if (fond) { c.fillStyle = fond; c.fill(); } c.lineWidth = largeur; c.strokeStyle = bord; c.stroke(); };
const planches = (c: Ctx): void => {
  for (let i = -3; i < 3; i++) {
    c.fillStyle = ['#9a6a3c', '#8f6036', '#a37243'][(i + 3) % 3]!;
    c.fillRect(i * 0.5, -1.5, 0.5, 3);
    c.lineWidth = 0.012;
    c.strokeStyle = 'rgb(60 32 12 / 0.45)';
    for (let k = 0; k < 4; k++) { const x = i * 0.5 + 0.09 + k * 0.1; c.beginPath(); c.moveTo(x, -1.5); c.bezierCurveTo(x + 0.04, -0.5, x - 0.04, 0.5, x + 0.02, 1.5); c.stroke(); }
    c.lineWidth = 0.03;
    c.strokeStyle = ENCRE;
    c.beginPath(); c.moveTo(i * 0.5, -1.5); c.lineTo(i * 0.5, 1.5); c.stroke();
  }
};
const ferrure = (c: Ctx, y: number): void => {
  ombre(c, () => c.fillRect(-1.5, y - 0.1, 3, 0.2), 0.05);
  trait(c, () => c.rect(-1.6, y - 0.1, 3.2, 0.2), '#4a4a52');
  for (let x = -1.2; x < 1.4; x += 0.4) trait(c, () => c.arc(x, y, 0.045, 0, 7), '#8b8b95', 0.015);
};
const cle = (c: Ctx): void => {
  const forme = (): void => { c.arc(0, -0.42, 0.27, 0, 7); c.moveTo(0.12, -0.42); c.arc(0, -0.42, 0.12, 0, 7, true); c.moveTo(-0.06, -0.16); c.lineTo(0.06, -0.16); c.lineTo(0.06, 0.75); c.lineTo(-0.06, 0.75); c.closePath(); for (const y of [0.42, 0.6]) c.rect(0.06, y, 0.24, 0.1); };
  c.rotate(0.6);
  ombre(c, () => { c.beginPath(); forme(); c.fill('evenodd'); });
  c.beginPath(); forme(); c.fillStyle = '#c99a3a'; c.fill('evenodd'); c.lineWidth = 0.035; c.strokeStyle = ENCRE; c.stroke();
};
const rameau = (c: Ctx): void => {
  trait(c, () => { c.moveTo(-0.05, 0.25); c.quadraticCurveTo(0.05, -0.3, 0.32, -0.8); }, null, 0.09);
  c.beginPath(); c.moveTo(-0.05, 0.25); c.quadraticCurveTo(0.05, -0.3, 0.32, -0.8); c.lineWidth = 0.05; c.strokeStyle = '#7a4d28'; c.stroke();
  for (const [x, y, a] of [[0.02, -0.12, -2.6], [0.12, -0.3, -0.4], [0.1, -0.42, -2.4], [0.24, -0.56, -0.3], [0.2, -0.7, -2.3], [0.34, -0.85, -1.2]] as const) {
    c.save(); c.translate(x, y); c.rotate(a);
    trait(c, () => { c.moveTo(0, 0); c.quadraticCurveTo(0.14, -0.13, 0.32, 0); c.quadraticCurveTo(0.14, 0.13, 0, 0); }, '#5f9a38', 0.022);
    c.restore();
  }
};
const motte = (c: Ctx): void => {
  const bord = (): void => { c.moveTo(-0.72, 0.05); c.quadraticCurveTo(-0.66, 0.62, -0.2, 0.66); c.quadraticCurveTo(0.35, 0.74, 0.62, 0.45); c.quadraticCurveTo(0.8, 0.2, 0.7, 0); c.closePath(); };
  ombre(c, () => { c.beginPath(); bord(); c.fill(); }, 0.12);
  trait(c, bord, '#6b4527', 0.04);
  for (const [x, y, r] of [[-0.4, 0.35, 0.05], [0.1, 0.5, 0.06], [0.4, 0.3, 0.045], [-0.1, 0.3, 0.04]] as const) trait(c, () => c.arc(x, y, r, 0, 7), '#a08a72', 0.015);
  trait(c, () => { c.moveTo(-0.76, 0.1); for (let i = 0; i <= 16; i++) { const x = -0.76 + i * 0.095; c.lineTo(x, 0.06 + (i % 2 ? 0.1 : 0)); if (i < 16) c.lineTo(x + 0.03, 0.14); } c.quadraticCurveTo(0.7, -0.32, 0, -0.34); c.quadraticCurveTo(-0.7, -0.3, -0.76, 0.1); }, '#79ad42', 0.035);
};
const parchemin = (c: Ctx): void => {
  c.rotate(-0.12);
  const f = (): void => { c.moveTo(-0.72, -0.78); c.lineTo(0.72, -0.8); c.quadraticCurveTo(0.66, 0, 0.74, 0.62); c.lineTo(-0.7, 0.64); c.quadraticCurveTo(-0.64, 0, -0.72, -0.78); };
  ombre(c, () => { c.beginPath(); f(); c.fill(); });
  trait(c, f, '#ecd9a8');
  for (const y of [-0.86, 0.68]) trait(c, () => c.roundRect(-0.82, y - 0.07, 1.64, 0.18, 0.09), '#d9bf85');
  // Le plan de la parcelle, à l'encre : une terre, une maison, un arbre.
  trait(c, () => c.rect(-0.45, -0.6, 0.9, 0.55), '#c9d39a', 0.025, '#5a3a20');
  trait(c, () => c.rect(-0.3, -0.47, 0.32, 0.22), '#c98a52', 0.02, '#5a3a20');
  trait(c, () => c.arc(0.26, -0.24, 0.1, 0, 7), '#6f9a48', 0.02, '#5a3a20');
  c.lineWidth = 0.025; c.strokeStyle = '#6b4a30';
  for (const [y, l] of [[0.1, 1], [0.22, 0.85], [0.34, 0.6]] as const) { c.beginPath(); c.moveTo(-0.5, y); for (let x = 0; x < l; x += 0.1) c.quadraticCurveTo(-0.45 + x, y - 0.05, -0.4 + x, y); c.stroke(); }
  for (const dx of [-0.07, 0.07]) trait(c, () => { c.moveTo(0.42 + dx, 0.5); c.lineTo(0.36 + dx * 2.4, 1.02); c.lineTo(0.5 + dx * 2.2, 0.98); c.lineTo(0.5 + dx, 0.5); c.closePath(); }, '#8f2a22', 0.02);
  trait(c, () => { for (let i = 0; i <= 18; i++) { const a = (i / 18) * Math.PI * 2; const r = 0.2 + 0.02 * Math.sin(i * 2.7); c.lineTo(0.44 + Math.cos(a) * r, 0.52 + Math.sin(a) * r); } }, '#b3352a', 0.03);
  trait(c, () => c.arc(0.44, 0.52, 0.11, 0, 7), null, 0.02, '#7a1c16');
};
const taille = (c: Ctx): void => {
  c.rotate(-0.5);
  for (const [y, s] of [[-0.24, 1], [0.24, -1]] as const) {
    const f = (): void => { c.moveTo(-1, y - 0.13); c.lineTo(1, y - 0.13); c.lineTo(1.04, y + 0.13); c.lineTo(-1.03, y + 0.13); c.closePath(); };
    ombre(c, () => { c.beginPath(); f(); c.fill(); });
    trait(c, f, '#cf9f62', 0.035);
    trait(c, () => { c.moveTo(-1, y - 0.03 * s); c.lineTo(1, y - 0.05 * s); }, null, 0.012, 'rgb(110 65 25 / 0.6)');
    // Les mêmes entailles des deux côtés : chacun garde sa moitié.
    for (const x of [-0.7, -0.5, -0.3, 0.05, 0.25, 0.6]) trait(c, () => { c.moveTo(x - 0.05, y + 0.13 * s); c.lineTo(x, y); c.lineTo(x + 0.05, y + 0.13 * s); }, '#5a3416', 0.02);
  }
};
const anneau = (c: Ctx): void => {
  planches(c); ferrure(c, -0.95); ferrure(c, 0.98);
  trait(c, () => { for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; c.lineTo(Math.cos(a) * 0.26, -0.3 + Math.sin(a) * 0.26); } c.closePath(); }, '#4a4a52');
  const rond = (l: number, co: string): void => { c.beginPath(); c.arc(0, 0.12, 0.42, 0, 7); c.lineWidth = l; c.strokeStyle = co; c.stroke(); };
  ombre(c, () => rond(0.14, '#1a1030'));
  rond(0.17, ENCRE); rond(0.1, '#b58a35');
  trait(c, () => c.arc(0, -0.3, 0.11, 0, 7), '#8b8b95');
};
const piquet = (c: Ctx, x: number, y: number, paille = false): void => {
  ombre(c, () => c.fillRect(x - 0.07, y - 0.07, 0.3, 0.16), 0.05);
  trait(c, () => c.arc(x, y, 0.12, 0, 7), '#b98650', 0.03);
  trait(c, () => c.arc(x, y, 0.05, 0, 7), null, 0.012, '#7a4d28');
  if (!paille) return;
  for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2 + (i % 3) * 0.08; const r = 0.42 + (i % 4) * 0.05; trait(c, () => { c.moveTo(x, y); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }, null, 0.035, ['#e2bf55', '#c99d3a', '#efd37a'][i % 3]!); }
  trait(c, () => c.arc(x, y, 0.13, 0, 7), '#a8322a', 0.03);
};
const corde = (c: Ctx, p: readonly (readonly [number, number])[]): void => p.forEach(([x, y], i) => { const [u, v] = p[(i + 1) % p.length]!; for (const [l, co] of [[0.09, ENCRE], [0.05, '#dcc08a']] as const) trait(c, () => { c.moveTo(x, y); c.quadraticCurveTo((x + u) / 2 + 0.08, (y + v) / 2 + 0.1, u, v); }, null, l, co); });
const chapeau = (c: Ctx): void => {
  planches(c);
  trait(c, () => c.rect(-1.6, -0.62, 3.2, 0.26), '#6d4526');
  for (const x of [-0.85, 0, 0.85]) trait(c, () => c.arc(x, -0.5, 0.08, 0, 7), '#c4935a');
  ombre(c, () => { c.beginPath(); c.ellipse(0, 0.12, 0.66, 0.6, 0, 0, 7); c.fill(); }, 0.12);
  trait(c, () => c.ellipse(0, 0.12, 0.66, 0.6, 0, 0, 7), '#dcb45c', 0.04);
  for (const r of [0.56, 0.46]) trait(c, () => c.ellipse(0, 0.12, r, r * 0.9, 0, 0, 7), null, 0.014, 'rgb(120 80 25 / 0.7)');
  trait(c, () => c.ellipse(0, 0.12, 0.34, 0.3, 0, 0, 7), '#b3352a', 0.03);
  trait(c, () => c.ellipse(0, 0.09, 0.28, 0.25, 0, 0, 7), '#e6c270', 0.03);
};
const ronde = (n: number, r: number, cx: number, cy: number, pose: OptionsPersonne['pose']): ObjetScene[] => {
  const roles: Role[] = ['paysan', 'boulanger', 'bucheron', 'forgeron', 'tisserande', 'berger', 'potier'];
  return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + 0.4; return qui(cx + Math.cos(a) * r, cy + Math.sin(a) * r, a + Math.PI, roles[i % 7]!, 20 + i * 7, { pose, phase: i / n }); });
};

export const SCENES: Readonly<Record<SorteZone, readonly Scene[]>> = {
  commune: [
    { nom: 'La tablée', dit: 'Tout le monde mange à la même table.', hauteur: 4.2, objets: () => [pre(), ...dehors('table_bois', 0, 0), ...dehors('pichets_etain', 0.1, 0), ...[-0.55, 0.55].flatMap((x) => [qui(x, -0.95, BAS, x < 0 ? 'paysan' : 'boulanger', 31 + x * 10, { pose: 'manger_debout' }), qui(x, 0.95, HAUT, x < 0 ? 'bucheron' : 'berger', 47 + x * 10, { pose: 'manger_debout' })]), qui(-1.45, 0, DROITE, 'tisserande', 9, { pose: 'manger_debout' }), qui(1.45, 0, GAUCHE, 'forgeron', 14, { pose: 'manger_debout' })] },
    { nom: 'Le feu du soir', dit: 'Tes gens en rond autour du même feu.', hauteur: 4.6, objets: () => [pre(8), ...dehors('foyer', 0, 0), ...ronde(6, 1.35, 0, 0, 'chauffer')] },
    { nom: 'Le dépôt ouvert', dit: 'L’un apporte, l’autre prend.', hauteur: 7, cy: 0.6, objets: () => [pre(5), ...chose('aire_couverte', 0, -0.6), qui(-1.4, 2.4, HAUT, 'bucheron', 12, { pose: 'porter', objetPorte: 'fagot' }), qui(1.5, 2.6, BAS, 'boulanger', 18, { pose: 'porter', objetPorte: 'sac' })] },
    { nom: 'Le grand chêne', dit: 'La place du village, sous son arbre.', hauteur: 7.2, objets: () => [pre(6), ...chose('chene', 0, 0, 0, 0, 2), ...ronde(7, 3.1, 0, 0, 'parler')] },
    { nom: 'Le puits et ses gens', dit: 'On y vient chacun son tour.', hauteur: 4.6, objets: () => [pre(4), ...chose('puits', 0, 0), qui(-1.45, 0.5, DROITE, 'paysan', 22, { pose: 'attendre', objetPorte: 'seau' }), qui(1.45, -0.3, GAUCHE, 'fileuse', 27, { pose: 'attendre', objetPorte: 'seau' }), qui(0.2, 1.65, HAUT, 'boulanger', 35, { pose: 'attendre', objetPorte: 'seau_vide' })] },
  ],
  personnelle: [
    { nom: 'Sa chambre', dit: 'Son lit, son coffre, son tapis, vus d’en haut.', hauteur: 4, objets: () => [pre(), ...maison(-1.8, -1.6, 3.6, 3.2, 0, 0.25, { sol: 'bois', meubles: [...dedans('tapis', 2.05, 1.95), ...dedans('lit_planches', 0.8, 1.25), ...dedans('coffre', 2.75, 0.5), ...dedans('lanterne', 1.75, 0.45), ...dedans('tabouret', 3.05, 1.5)] })] },
    { nom: 'Le jardin clos', dit: 'Une petite maison, sa clôture, ses fleurs.', hauteur: 7.4, objets: () => [pre(2), ...maison(-1.9, -2.6, 3.8, 2.8, 1, 0.5), ...cloture([{ x: 0.7, y: 2.9 }, { x: 3.1, y: 2.9 }, { x: 3.1, y: -3 }, { x: -3.1, y: -3 }, { x: -3.1, y: 2.9 }, { x: -0.7, y: 2.9 }]), ...chose('massif_fleurs', -1.9, 1.7), ...chose('tournesols', 2, 1.7), qui(0, 1.4, BAS, 'paysan', 22)] },
    { nom: 'La clé', dit: 'Une grosse clé sur sa porte.', hauteur: 2.3, objets: () => [main((c) => { planches(c); ferrure(c, -0.95); ferrure(c, 0.98); cle(c); })] },
    { nom: 'Le banc devant chez soi', dit: 'Assis tranquille, avec son chat.', hauteur: 4, cy: 0.3, objets: () => [pre(7), ...maison(-3, -4, 6, 3.2, 1, 0.75), ...chose('banc_jardin', 0.4, -0.05), qui(0.1, 0, BAS, 'paysan', 22, { pose: 'assis' }), ...dehors('chat', 1.15, 0.75), ...chose('roses', -1.2, 0.2)] },
    { nom: 'Le chapeau accroché', dit: 'Quand le chapeau est au clou, il est chez lui.', hauteur: 2.3, objets: () => [main(chapeau)] },
  ],
  louer: [
    { nom: 'La remise des clés', dit: 'Tu donnes les clés à une famille.', hauteur: 4.2, cy: 0.1, objets: () => [pre(), ...maison(-3, -4.3, 6, 3.4, 1, 0.5), toi(-0.62, 0.6, DROITE, { pose: 'donner', phase: 0.5, objetPorte: 'cles' }), qui(0.62, 0.6, GAUCHE, 'tisserande', 12, { pose: 'recevoir', phase: 0.5, objetPorte: null })] },
    { nom: 'La charrette arrive', dit: 'Une famille vient avec ses affaires.', hauteur: 5.4, objets: () => [pre(3), sol('terre_battue', 0, 0.6, 16, 1.9), ...chose('charrette', 0.4, 0.55, HAUT), ...dehors('coffre', 0.75, 0.3), ...dehors('panier', 0.8, 0.95), ...dehors('tabouret', 0.1, 0.75), qui(-2.1, 0.6, GAUCHE, 'paysan', 17, { pose: 'marcher', phase: 0.3 }), qui(1.9, -0.9, GAUCHE, 'fileuse', 23, { pose: 'porter', objetPorte: 'panier' }), qui(1.7, 1.9, GAUCHE, 'enfant', 5, { pose: 'marcher', phase: 0.6 })] },
    { nom: 'La maison vide', dit: 'Balayée, la porte ouverte : elle attend quelqu’un.', hauteur: 4, objets: () => [pre(), ...maison(-1.8, -1.6, 3.6, 3.2, 0, 0.5, { sol: 'bois', meubles: [...dedans('balai_seau', 0.75, 0.75), ...dedans('foyer', 2.75, 0.85)] })] },
    { nom: 'La taille', dit: 'Un bâton fendu, les mêmes entailles : chacun garde sa moitié du compte.', hauteur: 2.4, objets: () => [main((c) => { planches(c); taille(c); })] },
    { nom: 'La part de récolte', dit: 'Le loyer posé devant ta porte.', hauteur: 4, cy: 0.2, objets: () => [pre(4), ...maison(-3, -4, 6, 3.2, 1, 0.5), ...dehors('sacs_grain', -0.75, 0.2), ...dehors('panier', 0.15, 0.35), qui(1.15, 0.75, GAUCHE, 'paysan', 26, { pose: 'porter', objetPorte: 'sac' })] },
  ],
  vendre: [
    { nom: 'La motte et le rameau', dit: 'Au Moyen Âge, on vendait une terre en remettant un peu de cette terre.', hauteur: 2.4, objets: () => [main((c) => { planches(c); c.translate(0, 0.15); motte(c); c.translate(0, -0.25); rameau(c); })] },
    { nom: 'L’anneau de la porte', dit: 'Pour vendre une maison, on remettait l’anneau de sa porte.', hauteur: 2.3, objets: () => [main(anneau)] },
    { nom: 'L’acte scellé', dit: 'Le plan de la parcelle, et ton sceau de cire.', hauteur: 2.5, objets: () => [main((c) => { planches(c); parchemin(c); })] },
    { nom: 'La terre bornée', dit: 'Quatre piquets, une corde, un bouquet de paille.', hauteur: 5, objets: () => [pre(9), main((c) => { const p = [[-1.7, -1.6], [1.7, -1.6], [1.7, 1.6], [-1.7, 1.6]] as const; corde(c, p); p.forEach(([x, y], i) => piquet(c, x, y, i === 1)); }), ...chose('marguerites', -0.5, 0.3)] },
    { nom: 'Marché conclu', dit: 'On se serre la main sur la terre vendue.', hauteur: 3.4, objets: () => [pre(2), toi(-0.6, 0.1, DROITE, { pose: 'donner', phase: 0.5, objetPorte: 'parchemin' }), qui(0.6, 0.1, GAUCHE, 'marchand', 12, { pose: 'recevoir', phase: 0.5, objetPorte: 'bourse' }), ...cloture([{ x: -3, y: -1.15 }, { x: 3, y: -1.15 }]), main((c) => { piquet(c, -1.35, 1.2); piquet(c, 1.35, 1.2); })] },
  ],
};

export function peindreScene(canevas: HTMLCanvasElement, s: Scene, nuit: boolean): void {
  const { width: largeur, height: hauteur } = canevas;
  const echelle = hauteur / s.hauteur;
  rendreScene(canevas.getContext('2d')!, s.objets(), envPourHeure(nuit ? 23 : 15, { pxParM: echelle, temps: 1.3 }), { cx: s.cx ?? 0, cy: s.cy ?? 0, echelle, px: 0, py: 0, largeur, hauteur });
}
