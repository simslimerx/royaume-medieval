import { METAUX, PIERRES } from '../../donnees/finitions';
import { BIJOUX, estBijou } from '../../donnees/recettes';
import { hacher } from '../alea';
import type { ObjetScene, Vec } from '../contrat';
import { contourEncre, polygoneEncre, remplir, tracer } from '../encre';
import { ovale, rectangle, rectangleArrondi } from '../formes';
import { alpha } from '../palette';
import { ombreContact, ombreInterne } from '../volume';
import { armoireForte, bourseCuir, coffre, coffreDeBois, coffreFort, monceau, potCache } from './coffres';
import { boiseries, metalBati, metalDe } from './finir';
import { dorure, galonner, gemme, perles, velours } from './ornements';
import { type Ctx, type Plan, filet, objetMeuble, onduler } from './outils';
import { barre } from './or-par-terre';
import { uneParUne } from './reserves-pleines';

/**
 * Les coffres d'argent : fermés, ou laissés ouverts par le joueur. Ouverts, on y voit l'or qu'ils gardent vraiment (`stock.pieces`), et SES bijoux et SES pierres,
 * un par un, à leurs places. Rien n'est inventé : un coffre vide est vide. Sans `stock` (interrupteur éteint), ils gardent leur dessin d'avant.
 */
const OR = METAUX.or;
const [ARGENT, CUIVRE] = ['#c9ccd6', '#c9713a'];
const piece = (c: Ctx, x: number, y: number, r: number): void => { const q = ovale(x, y, r, r, 1, 0, 0, 14); ombreContact(c, q, 0.02, 0.6); polygoneEncre(c, q, OR, { ep: 0.008 }); };

const metalDu = (r: string): string => { if (r.startsWith('monture')) return r.endsWith('argent') ? ARGENT : OR; const m = estBijou(r) ? BIJOUX[r].materiaux : {}; return 'cuivre' in m ? CUIVRE : 'argent' in m ? ARGENT : OR; };
const pierreDu = (r: string): string | undefined => { if (r === 'lapis_lazuli') return PIERRES.lapis; if (r === 'emeraude') return PIERRES.emeraude; if (r === 'diamant') return PIERRES.diamant; const m = estBijou(r) ? BIJOUX[r].materiaux : {}; return 'lapis_lazuli' in m ? PIERRES.lapis : 'emeraude' in m ? PIERRES.emeraude : 'diamant' in m ? PIERRES.diamant : undefined; };
/** Un vrai bijou ou une vraie pierre, vu d'en haut, posé à plat. `k` : 1 pour un grand coffre. */
export function joyau(c: Ctx, r: string, x: number, y: number, k: number, i: number): void {
  if (r === 'lingot_or') return void (c.save(), c.translate(x, y), c.scale(k, k), barre(c, 0, 0, 0.16, (hacher(i, 17) - 0.5) * 0.8, 5 + i, 0.025), c.restore());
  const [m, pierre] = [metalDu(r), pierreDu(r)];
  const forme = estBijou(r) ? BIJOUX[r].forme : r === 'monture_chaine' ? 'collier' : r.startsWith('monture') ? 'anneau' : 'pierre';
  c.save(); c.translate(x, y); c.rotate((hacher(i, 17) - 0.5) * 0.8); c.scale(k, k); c.lineJoin = c.lineCap = 'round';
  if (forme === 'pierre') { ombreContact(c, ovale(0, 0, 0.032, 0.032, 1, 0, 0, 14), 0.02, 0.6); gemme(c, 0, 0, 0.032, pierre ?? PIERRES.diamant); }
  // Une monture attend sa pierre : un large cercle nu, ou un anneau au chaton vide.
  else if (r.startsWith('monture_cercle')) { const q = ovale(0, 0, 0.06, 0.052, 1, 0, 0, 28); ombreContact(c, q, 0.02, 0.5); dorure(c, q, m, 0.013, true); }
  else if (r === 'monture_anneau') { const q = ovale(0, 0, 0.032, 0.032, 1, 0, 0, 22); ombreContact(c, q, 0.02, 0.5); dorure(c, q, m, 0.013, true); dorure(c, ovale(0, -0.036, 0.014, 0.014, 1, 0, 0, 14), m, 0.007, true); }
  else if (forme === 'anneau') { const q = ovale(0, 0, 0.032, 0.032, 1, 0, 0, 22); ombreContact(c, q, 0.02, 0.5); dorure(c, q, m, 0.013, true); if (pierre) gemme(c, 0, -0.034, 0.02, pierre, m); }
  else if (forme === 'bracelet') { const q = ovale(0, 0, 0.055, 0.046, 1, 0, 0, 26); ombreContact(c, q, 0.02, 0.5); dorure(c, q, m, 0.02, true); if (pierre) for (const a of [0.9, 1.57, 2.24]) gemme(c, Math.cos(a) * 0.055, Math.sin(a) * 0.046, 0.014, pierre, m); }
  else if (forme === 'collier') {
    const q = Array.from({ length: 22 }, (_, j) => ({ x: Math.cos(j * 0.2856) * 0.085, y: Math.sin(j * 0.2856) * 0.05 + 0.01 * Math.sin(j) })); ombreContact(c, q, 0.02, 0.4);
    if (m === ARGENT) perles(c, q, 0.024, 0.0115, '#e9ecf2'); else dorure(c, q, m, 0.013, true);
    if (pierre) for (const a of [-0.03, 0, 0.03]) gemme(c, a, 0.052 - Math.abs(a) * 0.2, a ? 0.013 : 0.022, pierre, m);
  } else {
    // Diadème : un demi-cercle ouvert ; couronne : un cercle entier, ses fleurons et ses pierres.
    const plein = forme === 'couronne'; const n = plein ? 6 : 5; const au = (a: number): Vec => ({ x: Math.cos(a) * 0.075, y: Math.sin(a) * 0.062 });
    const q = Array.from({ length: 27 }, (_, j) => au(plein ? (j / 27) * 6.283 : Math.PI * (0.92 + (j / 26) * 1.16))); ombreContact(c, q, 0.025, 0.5); dorure(c, q, m, plein ? 0.028 : 0.018, plein);
    for (let j = 0; j < n; j++) { const p = au(plein ? j * 1.047 : Math.PI * (1.1 + (j / 4) * 0.8)); gemme(c, p.x, p.y, plein ? 0.018 : j === 2 ? 0.02 : 0.011, pierre ?? PIERRES.rubis, m); }
  }
  c.restore();
}
interface Creux { x: number; y: number; l: number; h: number }
/** Les places des bijoux, à part de l'or : sur deux ou trois rangs qui se décalent, du milieu vers les bords. */
export function placesJoyaux(stock: Readonly<Record<string, number>>, places: number, d: Creux): { x: number; y: number; k: number; quoi: string }[] {
  const { pieces: _p, ouvert: _o, garde: _g, places: _n, ...siens } = stock;
  const rangs = places <= 2 ? 1 : places <= 13 ? 2 : 3; const cols = Math.ceil(places / rangs); const pas = Math.min((d.l - 0.05) / (cols + (rangs > 1 ? 0.5 : 0)), 0.2);
  // Les colonnes, du milieu vers les bords.
  const colonnes = Array.from({ length: cols }, (_, i) => i - (cols - 1) / 2).sort((a, b) => Math.abs(a) - Math.abs(b) || a - b);
  const k = Math.min(1, Math.max(0.5, Math.min(pas / 0.12, (d.h / rangs) / 0.1)));
  return uneParUne(siens, places).map((quoi, i) => {
    const r = i % rangs;
    return { x: d.x + (colonnes[Math.floor(i / rangs)]! + (rangs > 1 ? (r % 2 ? 0.25 : -0.25) : 0)) * pas, y: d.y + ((r + 0.5) / rangs - 0.5) * d.h * 0.86, k, quoi };
  });
}
/** L'or dans son coffre. Les pièces ne bougent pas d'une image à l'autre : c'est le bord du tas qui avance. */
function contenu(c: Ctx, d: Creux, stock: Readonly<Record<string, number>>, g: number, rond = false): void {
  const part = Math.min(1, (stock['pieces'] ?? 0) / Math.max(1, stock['garde'] ?? 1));
  const dedans = rond ? ovale(d.x, d.y, d.l / 2, d.h / 2, g, 0.01, 0, 30) : rectangle(d.x, d.y, d.l, d.h);
  polygoneEncre(c, dedans, '#33231d', { ep: 0.02, graine: g });
  c.save(); tracer(c, dedans); c.clip();
  if (part > 0) {
    const r0 = Math.min(0.024, d.h * 0.11); const seules = Math.min(34, 1 + Math.floor(part * 160));
    for (let i = 0; i < seules; i++) piece(c, d.x + (hacher(i, g, 1) - 0.5) * (d.l - 0.06), d.y + (hacher(i, g, 2) - 0.5) * (d.h - 0.06), r0);
    const r = Math.sqrt(Math.max(0, part - 0.04)) * 1.14;
    if (r > 0.12) {
      const tas = onduler(rond ? ovale(d.x, d.y, (d.l / 2) * r, (d.h / 2) * r, 1, 0, 0, 30) : rectangleArrondi(d.x, d.y, d.l * r, d.h * r, 0.1 * Math.min(1, r)), 0.014, g);
      ombreContact(c, tas, 0.04, 0.6);
      c.save(); tracer(c, tas); c.clip(); monceau(c, dedans, g, OR, r0);
      const b = c.createRadialGradient(d.x - d.l * 0.08, d.y - 0.04, 0, d.x, d.y, d.l * 0.55 * r + 0.02); b.addColorStop(0, '#fff3b840'); b.addColorStop(0.5, '#fff3b800'); b.addColorStop(1, '#5a34008c'); c.fillStyle = b; c.fillRect(d.x - d.l, d.y - d.h, 2 * d.l, 2 * d.h); c.restore();
    }
  }
  ombreInterne(c, dedans, 0.07 * (1.3 - part) * Math.min(1, d.h / 0.25), 0.55);
  c.restore();
  contourEncre(c, dedans, { ep: 0.018, graine: g });
  for (const [i, q] of placesJoyaux(stock, stock['places'] ?? 0, { ...d, l: d.l - 0.04, h: d.h - 0.02 }).entries()) joyau(c, q.quoi, q.x, q.y, q.k, i);
}
/** Plein à ras bord : quelques pièces ont roulé devant. */
const debordent = (c: Ctx, l: number, y: number, part: number, g: number): void => { for (let i = 0; i < Math.max(0, part - 0.9) * 70; i++) piece(c, (hacher(i, g, 5) - 0.5) * l, y + hacher(i, g, 6) * 0.06, 0.022); };

/** Le dessin du jeu, son couvercle ouvert ; puis, par-dessus, ce qu'il garde vraiment. */
function ouvrir(p: Plan, modele: number, base: (p: Plan) => ObjetScene[], d: Creux, rond = false): ObjetScene[] {
  const l = base({ ...p, modele });
  const part = (p.stock!['pieces'] ?? 0) / Math.max(1, p.stock!['garde'] ?? 1);
  return l.map((o, i) => (i ? o : { ...o, dessiner: (c, env) => { o.dessiner(c, env); c.save(); contenu(c, d, p.stock!, 11 + (p.graine % 5), rond); if (!rond && d.l > 0.35) debordent(c, d.l, p.h / 2 - 0.015, part, p.graine); c.restore(); } }));
}
/** La caisse d'un coffre ouvert, telle que la peint `coffre` : le couvercle rabattu derrière, l'intérieur devant. */
const caisseDe = (l: number, h: number, y = 0, x = 0): Creux => ({ x, y: y + h * 0.155, l: l - 0.17, h: h * 0.66 - 0.1 });
function royal(p: Plan): ObjetScene[] {
  const { l, h, modele, graine } = p; const { bois, moulure } = boiseries(p, [1, 2], [0.07, 0.06]);
  const teinte = p.nuance(p.teinte ?? ['#7c1c3f', '#1f3f9e', '#0f6f52'][modele]!, 4, 0.05); const contour = rectangle(0, 0, l - 0.08, h - 0.02);
  return [objetMeuble({ ...p, fiche: { ...p.fiche, hauteur: 0.35 } }, contour, (c, env) => {
    const or = metalDe(p, env, 3); const part = Math.min(1, (p.stock!['pieces'] ?? 0) / Math.max(1, p.stock!['garde'] ?? 1));
    velours(c, contour, teinte, graine); galonner(c, 0, 0, l - 0.12, h - 0.06, 0.075, '#3a1020', or); contourEncre(c, contour, { ep: 0.026, graine });
    // Au-delà de la moitié, l'or déborde et coule sur le tapis.
    if (part > 0.5) { const k = Math.sqrt((part - 0.5) * 2); const q = onduler(ovale(0, h * 0.24, l * 0.4 * k, h * 0.2 * k, graine, 0.12, 0, 48), 0.02, graine, 0.06); ombreContact(c, q, 0.06, 0.6); monceau(c, q, graine + 5, OR, 0.026); contourEncre(c, q, { ep: 0.02, graine }); }
    const [L, H, y] = [l * 0.72, h * 0.62, -h * 0.14];
    const ouvert = !!p.stock!['ouvert'];
    coffre(c, p, { y, l: L, h: H, etat: ouvert ? 'ouvert' : 'ferme', fer: false, bandes: 4, serrures: 3, clous: true }, bois, moulure, metalBati(p, env, 3), OR);
    if (ouvert) contenu(c, caisseDe(L, H, y), p.stock!, graine);
    for (const s of [-1, 1]) filet(c, [{ x: s * (l / 2 - 0.1), y: -h / 2 + 0.1 }, { x: s * (l / 2 - 0.1), y: h / 2 - 0.1 }], alpha(or, 0.7), 0.012);
  })];
}
const FERME: Readonly<Record<string, (p: Plan) => ObjetScene[]>> = { pot_cache: potCache, bourse_cuir: bourseCuir, cassette: coffreDeBois, coffre_serrure: coffreDeBois, coffre_cloute: coffreDeBois, coffre_fort: coffreFort, coffre_fort_scelle: coffreFort, armoire_forte: armoireForte };
export function coffrePlein(p: Plan): ObjetScene[] {
  const { l, h } = p; const type = p.fiche.id; const base = FERME[type];
  if (type === 'tresor_royal' || !base) return royal(p);
  const ouvert = !!p.stock!['ouvert'];
  if (type === 'pot_cache') {
    const R = Math.min(l, h) / 2;
    if (ouvert) return ouvrir(p, p.modele, base, { x: -R * 0.14, y: R * 0.12, l: R * 0.84, h: R * 0.84 }, true);
    // Caché : sa pierre plate, ou sa lame de plancher, remise en place.
    return base(p).map((o, i) => (i ? o : { ...o, dessiner: (c, env) => { o.dessiner(c, env); const q = ovale(-R * 0.08, R * 0.06, R * 0.74, R * 0.72, p.graine + 3, 0.08, 0.3, 20); ombreContact(c, q, 0.04, 0.55); remplir(c, q, p.modele ? '#b98a4c' : '#a39a8c'); ombreInterne(c, q, 0.03, 0.3); contourEncre(c, q, { ep: 0.022, graine: p.graine }); } }));
  }
  if (!ouvert) return base({ ...p, modele: type === 'bourse_cuir' ? 1 : 0 });
  if (type === 'bourse_cuir') return ouvrir(p, 0, base, { x: -l * 0.2, y: 0.01 + h * 0.08, l: l * 0.56 - 0.045, h: h * 0.64 - 0.045 });
  if (type === 'armoire_forte') return ouvrir(p, 1, base, { x: 0, y: h / 2 - 0.115, l: l - 0.62, h: 0.15 });
  if (type === 'coffre_fort_scelle') return ouvrir(p, 1, base, caisseDe(l - 0.13, h - 0.13));
  return ouvrir(p, type === 'cassette' ? 1 : 2, base, caisseDe(l, h - 0.02));
}
