import { envPourHeure } from '../../src/rendu/env';
import { type Apparence, type OptionsPersonne, type Personne, GRANDEUR, apparenceDe, dessinerPersonne, creerPersonnage } from '../../src/rendu/personnages';
import { rayonCoiffe } from '../../src/rendu/personnages/coiffes';
import { ENCRE, M, teinte } from '../../src/rendu/personnages/pinceaux';
import { squelette } from '../../src/rendu/personnages/poses';
import { ETE, HIVER, sol } from '../../src/rendu/personnages/planche';
import type { Climat } from '../../src/carte/contrat';
import type { ObjetScene } from '../../src/rendu/contrat';
import { rendreScene } from '../../src/rendu/pipeline';

/**
 * L'HABIT PORTÉ : trois propositions à montrer au créateur (chapitre 6). Rien d'ici n'est branché dans le jeu : on change après coup l'apparence de gens
 * inventés pour la planche. `node scripts/apercu-chapitre4.mjs docs/planches habits`.
 */
type Parti = 'aujourdhui' | 'A' | 'B' | 'C';
const PARTIS: readonly (readonly [Parti, string])[] = [['aujourdhui', 'Aujourd’hui'], ['A', 'A. La couleur'], ['B', 'B. La couleur et la coupe'], ['C', 'C. Un collet de rang']];
const HABITS = ['Tenue de tous les jours', 'Vêtements (gens de peu)', 'Habit de paysan libre', 'Habit chaud', 'Habit de gens de métier', 'Habit de bourgeois', 'Habit de petite noblesse', 'Habit de haute noblesse'];
/** Une couleur franche par habit ; aucune n'est le vert de l'herbe. */
const COULEURS = ['', '#ded0a8', '#c98a26', '#a4562e', '#24808c', '#7a2a78', '#2a4fc0', '#c4142c'];
const T = COULEURS.map((c) => (c ? teinte(c) : M.lin));
const FEUTRE_VERT = teinte('#4c6238');
const LAINE = M.fourrureClaire;

/** Ce que chaque parti change à l'allure d'aujourd'hui. */
function changer(parti: Parti, h: number, a: Apparence, femme: boolean): Partial<Apparence> {
  if (parti === 'aujourdhui' || parti === 'C' || !h) return {};
  const t = T[h]!;
  if (parti === 'A') return { haut: t, manteau: t, pieces: [] };
  const nu = { haut: t, manteau: t, pieces: [], cape: null, capuche: null, gilet: null, fourrure: null, galon: null } as const;
  switch (h) {
    case 1: return { ...nu, coiffe: femme ? 'fichu' : 'bonnet', coiffeT: M.lin };
    // Le capuchon ocre et sa collerette, sur une cotte vert sombre.
    case 2: return { ...nu, haut: FEUTRE_VERT, manteau: FEUTRE_VERT, coiffe: 'capuchon', coiffeT: t, coiffeHiver: 'capuchon', capuche: t, galon: t };
    // La peau de mouton, la laine au col et au bord.
    case 3: return { ...nu, cape: t, fourrure: LAINE, galon: LAINE, niveau: 5, tablier: null, coiffe: femme ? 'fichu' : 'bonnet', coiffeT: LAINE };
    // Le gilet de cuir sur le drap teint.
    case 4: return { ...nu, gilet: M.cuir, galon: M.lin, coiffe: femme ? 'coiffe' : 'feutre', coiffeT: femme ? M.lin : M.cuirNoir };
    // La robe longue à galon d'or, le chaperon.
    case 5: return { ...nu, robe: true, tablier: null, galon: M.or, niveau: 5, coiffe: femme ? 'voile' : 'chaperon', coiffeT: femme ? M.lin : t, second: M.or };
    // La cape bordée de martre.
    case 6: return { ...nu, robe: femme, tablier: null, cape: t, haut: teinte('#8fa3d8'), galon: M.or, fourrure: M.fourrure, niveau: 6, coiffe: femme ? 'touret' : 'beret', coiffeHiver: femme ? 'touret' : 'beret', coiffeT: t, ruban: M.lin, marques: new Set([...a.marques, ...(femme ? [] : ['plumet' as const])]) };
    // Le grand manteau à traîne, doublé d'hermine, et la chaîne d'or.
    default: return { ...nu, robe: true, tablier: null, cape: t, haut: teinte('#e0ac34'), galon: M.or, fourrure: LAINE, niveau: 9, coiffe: femme ? 'touret' : 'fourree', coiffeHiver: femme ? 'touret' : 'fourree', coiffeT: t, ruban: M.or, marques: new Set([...a.marques, 'hermine' as const, 'chaine' as const]) };
  }
}
interface Qui { base: Omit<Personne, 'graine'>; graine: number; femme: boolean; o?: OptionsPersonne }
const TROIS: readonly Qui[] = [
  { base: { role: 'manoeuvre', joueur: true, sexe: 'homme', niveau: 1 }, graine: 7, femme: false },
  { base: { role: 'paysanne', sexe: 'femme' }, graine: 12, femme: true },
  { base: { role: 'charpentier', sexe: 'homme' }, graine: 21, femme: false },
];
/** Le collet du parti C : deux pans d'étoffe sur les épaules, bordés, visibles même par-dessus le manteau d'hiver. */
const BORDS = ['', '#8a5730', '#5d6b34', '#f3ead6', '#e9edf2', '#e6b43c', '#f3c94f', '#fff8e6'];
function collet(ctx: CanvasRenderingContext2D, p: Personne, h: number, o: OptionsPersonne): void {
  if (!h) return;
  const a = apparenceDe(p);
  const s = squelette(o.pose ?? 'debout', o.phase ?? 0);
  const r = rayonCoiffe(o.hiver ? a.coiffeHiver : a.coiffe) * a.tete + 0.006;
  ctx.save();
  ctx.translate(o.x ?? 0, o.y ?? 0);
  ctx.rotate((o.angle ?? 0) + s.rot + s.a);
  ctx.scale(a.taille * GRANDEUR, a.taille * GRANDEUR);
  ctx.translate(s.ox + s.x, s.oy + s.y);
  // Ouvert devant : il ne couvre ni le front, ni le bord du chapeau.
  ctx.beginPath();
  ctx.rect(-0.4, -0.5, 0.41 + s.tx, 1);
  ctx.clip();
  const pan = (rx: number, ry: number, c: string): void => { ctx.beginPath(); ctx.ellipse(-0.03, 0, rx, ry, 0, 0, 7); ctx.ellipse(s.tx, s.ty, r, r, 0, 0, 7); ctx.fillStyle = c; ctx.fill('evenodd'); };
  const l = 0.262 * a.carrure;
  pan(0.2, l + 0.018, ENCRE);
  pan(0.184, l, BORDS[h]!);
  pan(0.15, l - 0.034, T[h]!.m);
  // Un point d'or de chaque côté pour les nobles : un, puis deux.
  ctx.fillStyle = '#ffd45a';
  for (let i = 0; i < h - 5; i++) for (const c of [-1, 1]) { ctx.beginPath(); ctx.ellipse(-0.09 + i * 0.07, c * (l - 0.05), 0.02, 0.02, 0, 0, 7); ctx.fill(); }
  ctx.restore();
}
const connus = new Map<string, Personne>();
function personne(parti: Parti, h: number, q: Qui): Personne {
  const cle = `${parti}/${h}/${q.graine}/${q.base.role}`;
  let p = connus.get(cle);
  if (!p) {
    p = { ...q.base, graine: q.graine };
    const a = apparenceDe(p);
    Object.assign(a, changer(parti, h, a, q.femme));
    connus.set(cle, p);
  }
  return p;
}
function habille(parti: Parti, h: number, q: Qui, x: number, y: number, climat: Climat, o: OptionsPersonne = {}): ObjetScene {
  const p = personne(parti, h, q);
  const oo: OptionsPersonne = { angle: Math.PI / 2, pose: 'debout', objetPorte: null, ...o, x, y };
  const base = creerPersonnage(p, oo, 'exterieurBas', climat);
  return parti === 'C' ? { ...base, dessiner: (ctx, env) => { base.dessiner(ctx, env); collet(ctx as CanvasRenderingContext2D, p, h, { ...oo, hiver: climat.saison === 'hiver' }); } } : base;
}
function vignette(l: number, h: number, echelle: number, objets: ObjetScene[], climat: Climat = ETE, heure = 13.5): HTMLCanvasElement {
  const c = document.createElement('canvas');
  [c.width, c.height] = [Math.round(l), Math.round(h)];
  const ctx = c.getContext('2d')!;
  const [L, H] = [l / echelle, h / echelle];
  rendreScene(ctx, [sol(L, H, climat), ...objets], envPourHeure(heure, { pxParM: echelle, temps: 1.3, climat }), { cx: L / 2, cy: H / 2, echelle, px: 0, py: 0, largeur: c.width, hauteur: c.height });
  return c;
}
/** Le joueur, une femme et un charpentier, côte à côte. */
const trio = (parti: Parti, h: number, l: number, haut: number, e: number, climat: Climat = ETE, heure = 13.5): HTMLCanvasElement =>
  vignette(l, haut, e, TROIS.map((q, i) => habille(parti, h, q, l / e / 2 + (i - 1) * 1.02, haut / e / 2, climat)), climat, heure);

export function planche(): HTMLCanvasElement {
  const [marge, l, ligne, tete, pied] = [150, 470, 236, 64, 330];
  const c = document.createElement('canvas');
  [c.width, c.height] = [marge + 4 * l + 10, tete + HABITS.length * ligne + pied];
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#241c22';
  ctx.fillRect(0, 0, c.width, c.height);
  const ecrire = (t: string, x: number, y: number, taille: number, couleur = '#efe0bb', align: CanvasTextAlign = 'center'): void => { ctx.font = `600 ${taille}px Georgia, serif`; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = couleur; ctx.fillText(t, x, y); };
  PARTIS.forEach(([, nom], j) => { ecrire(nom, marge + (j + 0.5) * l, 24, 26); ecrire('de près / moyen, loin, très loin / nuit, neige', marge + (j + 0.5) * l, 50, 14, '#b9a98a'); });
  HABITS.forEach((nom, h) => {
    const y = tete + h * ligne;
    nom.replace(' (', '\n(').split('\n').flatMap((x) => (x.length > 15 ? x.replace(/^(.{6,15}) /, '$1\n').split('\n') : [x])).forEach((x, k, t) => ecrire(x, marge / 2, y + ligne / 2 + (k - (t.length - 1) / 2) * 20, 16));
    PARTIS.forEach(([parti], j) => {
      const x = marge + j * l + 3;
      ctx.drawImage(trio(parti, h, l - 6, 128, 112), x, y);
      const dy = y + 130;
      ctx.drawImage(trio(parti, h, 176, 66, 54), x, dy);
      ctx.drawImage(trio(parti, h, 142, 66, 28), x + 178, dy);
      ctx.drawImage(trio(parti, h, 142, 66, 15), x + 322, dy);
      ctx.drawImage(trio(parti, h, (l - 8) / 2, 34, 28, ETE, 23), x, dy + 68);
      ctx.drawImage(trio(parti, h, (l - 8) / 2, 34, 28, HIVER), x + (l - 6) / 2 + 1, dy + 68);
    });
  });
  const y = tete + HABITS.length * ligne + 6;
  ecrire('Sur la place', marge / 2, y + 60, 16);
  ecrire('24 personnes,', marge / 2, y + 82, 14, '#b9a98a');
  ecrire('trois de chaque', marge / 2, y + 100, 14, '#b9a98a');
  PARTIS.forEach(([parti], j) => {
    const foule = (e: number, L: number, H: number, climat: Climat): ObjetScene[] => Array.from({ length: 24 }, (_, i) => {
      const [col, rang] = [i % 8, Math.floor(i / 8)];
      return habille(parti, (i * 5 + rang * 3) % 8, { ...TROIS[i % 3]!, graine: 40 + i, base: { ...TROIS[i % 3]!.base, ...(i ? { joueur: false } : {}) } }, (L / e) * (0.08 + col * 0.12), (H / e) * (0.2 + rang * 0.3), climat, { angle: i * 1.7, pose: 'marcher', phase: (i % 5) / 5 });
    });
    ctx.drawImage(vignette(l - 6, 158, 28, foule(28, l - 6, 158, ETE)), marge + j * l + 3, y);
    ctx.drawImage(vignette(l - 6, 158, 28, foule(28, l - 6, 158, HIVER), HIVER), marge + j * l + 3, y + 160);
  });
  return c;
}
/** Ce que coûte une personne à peindre, par parti, en microsecondes ; et le parti d'aujourd'hui pour comparer. */
export function mesures(): null {
  const c = document.createElement('canvas');
  [c.width, c.height] = [400, 400];
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  const temps: Record<string, number[]> = {};
  for (let tour = 0; tour < 7; tour++) for (const e of [28, 54, 112]) for (const [parti] of PARTIS) {
    ctx.setTransform(e, 0, 0, e, 200, 200);
    const debut = performance.now();
    for (let i = 0; i < 960; i++) {
      const p = personne(parti, i % 8, TROIS[i % 3]!);
      const o: OptionsPersonne = { pose: 'marcher', phase: (i % 20) / 20, objetPorte: null, angle: i };
      dessinerPersonne(ctx, p, o);
      if (parti === 'C') collet(ctx, p, i % 8, o);
    }
    ctx.getImageData(0, 0, 1, 1);
    if (tour > 1) (temps[`${e} px/m ${parti}`] ??= []).push(((performance.now() - debut) / 960) * 1000);
  }
  for (const [k, l] of Object.entries(temps)) console.log(k, Math.round(l.sort((a, b) => a - b)[2]!), 'µs');
  return null;
}
