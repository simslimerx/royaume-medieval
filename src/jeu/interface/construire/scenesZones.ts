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

/** L'image de chaque sorte de zone, dans le tiroir de Construire. Tout est composé avec les dessins du jeu ; les piquets et la corde sont dessinés ici. */
type Ctx = CanvasRenderingContext2D;
interface Scene { hauteur: number; cy?: number; objets: () => ObjetScene[] }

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
const piquet = (c: Ctx, x: number, y: number, paille = false): void => {
  ombre(c, () => c.fillRect(x - 0.07, y - 0.07, 0.3, 0.16), 0.05);
  trait(c, () => c.arc(x, y, 0.12, 0, 7), '#b98650', 0.03);
  trait(c, () => c.arc(x, y, 0.05, 0, 7), null, 0.012, '#7a4d28');
  if (!paille) return;
  for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2 + (i % 3) * 0.08; const r = 0.42 + (i % 4) * 0.05; trait(c, () => { c.moveTo(x, y); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }, null, 0.035, ['#e2bf55', '#c99d3a', '#efd37a'][i % 3]!); }
  trait(c, () => c.arc(x, y, 0.13, 0, 7), '#a8322a', 0.03);
};
const corde = (c: Ctx, p: readonly (readonly [number, number])[]): void => p.forEach(([x, y], i) => { const [u, v] = p[(i + 1) % p.length]!; for (const [l, co] of [[0.09, ENCRE], [0.05, '#dcc08a']] as const) trait(c, () => { c.moveTo(x, y); c.quadraticCurveTo((x + u) / 2 + 0.08, (y + v) / 2 + 0.1, u, v); }, null, l, co); });
const ronde = (n: number, r: number, cx: number, cy: number, pose: OptionsPersonne['pose']): ObjetScene[] => {
  const roles: Role[] = ['paysan', 'boulanger', 'bucheron', 'forgeron', 'tisserande', 'berger', 'potier'];
  return Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + 0.4; return qui(cx + Math.cos(a) * r, cy + Math.sin(a) * r, a + Math.PI, roles[i % 7]!, 20 + i * 7, { pose, phase: i / n }); });
};

/** Choisies par le créateur parmi vingt : le feu du soir, le banc devant chez soi, la remise des clés, la terre bornée. */
const SCENES: Readonly<Record<SorteZone, Scene>> = {
  commune: { hauteur: 4.6, objets: () => [pre(8), ...dehors('foyer', 0, 0), ...ronde(6, 1.35, 0, 0, 'chauffer')] },
  personnelle: { hauteur: 4, cy: 0.3, objets: () => [pre(7), ...maison(-3, -4, 6, 3.2, 1, 0.75), ...chose('banc_jardin', 0.4, -0.05), qui(0.1, 0, BAS, 'paysan', 22, { pose: 'assis' }), ...dehors('chat', 1.15, 0.75), ...chose('roses', -1.2, 0.2)] },
  louer: { hauteur: 4.2, cy: 0.1, objets: () => [pre(), ...maison(-3, -4.3, 6, 3.4, 1, 0.5), toi(-0.62, 0.6, DROITE, { pose: 'donner', phase: 0.5, objetPorte: 'cles' }), qui(0.62, 0.6, GAUCHE, 'tisserande', 12, { pose: 'recevoir', phase: 0.5, objetPorte: null })] },
  vendre: { hauteur: 5, objets: () => [pre(9), main((c) => { const p = [[-1.7, -1.6], [1.7, -1.6], [1.7, 1.6], [-1.7, 1.6]] as const; corde(c, p); p.forEach(([x, y], i) => piquet(c, x, y, i === 1)); }), ...chose('marguerites', -0.5, 0.3)] },
};

/** L'image d'une sorte de zone, sur un canevas à part. */
export function sceneDeZone(sorte: SorteZone, nuit: boolean, cote = 200): HTMLCanvasElement {
  const canevas = document.createElement('canvas');
  canevas.width = canevas.height = cote;
  const s = SCENES[sorte];
  const echelle = cote / s.hauteur;
  rendreScene(canevas.getContext('2d')!, s.objets(), envPourHeure(nuit ? 23 : 15, { pxParM: echelle, temps: 1.3 }), { cx: 0, cy: s.cy ?? 0, echelle, px: 0, py: 0, largeur: cote, hauteur: cote });
  return canevas;
}
