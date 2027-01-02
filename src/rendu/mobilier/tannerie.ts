import { hacher } from '../alea';
import type { Vec } from '../contrat';
import { contourEncre, petitsTraits, remplir, tracer } from '../encre';
import { courbe, decaler, ovale, rectangle, rectangleArrondi } from '../formes';
import { filet, rondin } from '../meubles/outils';
import { FER, cercle, couronne, douelles } from '../meubles/tonnellerie';
import { PALETTE, alpha, assombrir, eclaircir } from '../palette';
import { bomber, ombreContact, ombreInterne, ombreVolume } from '../volume';
import { type Ctx, dans, objet } from './outils';
import type { DessinPose } from './registre';

/**
 * La cuve du tanneur et son chevalet : trait pour trait ceux de la planche approuvée (`docs/croquis-chapitre-5/03-elevage-chasse-batiments.jpg`), côte à côte.
 * `atelier` dit où elle en est : vide, on y met les peaux une à une, elles trempent, ou les cuirs attendent sur le chevalet.
 */
const P = (x: number, y: number): Vec => ({ x, y });
const BOIS = '#97683f';
const CUIR = '#9b4f2a';
const formePeau = (k: number, g: number): Vec[] => courbe([[0, -0.62], [0.13, -0.5], [0.2, -0.4], [0.5, -0.5], [0.44, -0.27], [0.34, -0.05], [0.36, 0.18], [0.5, 0.48], [0.24, 0.42], [0.06, 0.5], [0, 0.6], [-0.06, 0.5], [-0.24, 0.42], [-0.5, 0.48], [-0.36, 0.18], [-0.34, -0.05], [-0.44, -0.27], [-0.5, -0.5], [-0.2, -0.4], [-0.13, -0.5], [0, -0.62]].map(([x, y], i) => P(x! * k * (1 + 0.05 * (hacher(g, i) - 0.5)), y! * k)), 4);
function peau(c: Ctx, k: number, teinte: string, g: number): void {
  const f = formePeau(k, g);
  ombreContact(c, f, 0.06, 0.4);
  remplir(c, f, teinte);
  c.save();
  tracer(c, f);
  c.clip();
  filet(c, [P(0, -0.5 * k), P(0, 0.5 * k)], alpha(assombrir(teinte, 0.5), 0.35), 0.09 * k);
  c.restore();
  petitsTraits(c, f, { densite: 260, longueur: 0.06, angle: Math.PI / 2, desordre: 0.8, couleur: assombrir(teinte, 0.5), graine: g, opacite: 0.35 });
  bomber(c, f, 0.25);
  filet(c, decaler(f, -0.02), alpha(eclaircir(teinte, 0.6), 0.6), 0.014, true);
  contourEncre(c, f, { ep: 0.026, graine: g });
}
function cuveRonde(c: Ctx, r: number, g: number, liquide: string): void {
  const f = couronne(r, r, 0, g);
  ombreContact(c, f, 0.12, 0.5);
  douelles(c, r, r, 0, r * 0.17, 22, BOIS, g, 0.8);
  cercle(c, r, r, r * 0.02, 0.045, FER, g);
  cercle(c, r, r, r * 0.12, 0.03, FER, g + 1);
  const q = ovale(0, 0, r * 0.83, r * 0.83, g, 0.004, 0, 50);
  remplir(c, q, liquide);
  ombreInterne(c, q, r * 0.22, 0.6);
  contourEncre(c, f, { ep: 0.036, graine: g });
}
/** `peaux` : combien on en voit dans le bain, 0 à 2. */
function cuve(c: Ctx, g: number, peaux: number, pleine: boolean): void {
  cuveRonde(c, 0.8, g, pleine ? '#6b3a20' : '#5b3d28');
  if (pleine) {
    c.save();
    tracer(c, ovale(0, 0, 0.66, 0.66));
    c.clip();
    for (const [x, y, a, k, t] of ([[-0.2, 0.1, 0.4, 0.62, '#9a6238'], [0.26, -0.16, 2, 0.55, '#83502e']] as const).slice(0, peaux)) dans(c, x, y, a, () => peau(c, k, t, g + k * 9));
    // L'écorce qui flotte.
    for (let i = 0; i < 26; i++) remplir(c, ovale((hacher(g, i, 1) - 0.5) * 1.2, (hacher(g, i, 2) - 0.5) * 1.2, 0.035, 0.014, i, 0.2, i), i % 2 ? '#8f5a30' : '#4a2614');
    remplir(c, ovale(0, 0, 0.7, 0.7), alpha('#5a2c16', 0.38));
    for (const [r, y] of [[0.5, -0.1], [0.34, 0.06]] as const) filet(c, Array.from({ length: 9 }, (_, i) => P(Math.cos(3.4 + i * 0.16) * r, y + Math.sin(3.4 + i * 0.16) * r)), alpha('#f2cfa0', 0.5), 0.016);
    c.restore();
  }
  rondin(c, 0.28, 0.34, 1.35, 0.07, '#b08a5c', { angle: -0.7, graine: g });
}
/** Une demi-bille ronde ; la peau dessus, avec le couteau à deux manches, ou les cuirs finis. */
function chevalet(c: Ctx, g: number, dessus: 'rien' | 'peau' | 'cuirs'): void {
  for (const s of [-1, 1]) rondin(c, s * 0.24, -0.5, 0.4, 0.075, '#6f4c32', { angle: s * 0.5, graine: g + s });
  const f = rectangleArrondi(0, 0, 0.46, 1.3, 0.12);
  remplir(c, f, '#a27650');
  petitsTraits(c, f, { angle: Math.PI / 2, densite: 60, longueur: 0.2, graine: g });
  bomber(c, f, 0.5);
  contourEncre(c, f, { ep: 0.034, graine: g });
  if (dessus === 'cuirs') for (const [i, y] of [0.12, 0, -0.12].entries()) dans(c, (i - 1) * 0.03, y, (i - 1) * 0.12, () => peau(c, 0.75, i === 2 ? CUIR : assombrir(CUIR, 0.12), g + i));
  if (dessus !== 'peau') return;
  dans(c, 0, -0.1, 0, () => peau(c, 0.75, '#c9a27a', g));
  filet(c, [P(-0.34, 0.3), P(-0.18, 0.25), P(0.18, 0.25), P(0.34, 0.3)], PALETTE.encre, 0.07);
  filet(c, [P(-0.18, 0.25), P(0.18, 0.25)], '#b9bcc4', 0.045);
  for (const s of [-1, 1]) filet(c, [P(s * 0.2, 0.255), P(s * 0.33, 0.297)], '#8a5a38', 0.045);
}

export const cuveTanneur: DessinPose = (d) => {
  const g = d.graine;
  const etat = d.atelier ?? 'cuire';
  const s = d.modele === 1 ? -1 : 1;
  const [cx, vx] = [-0.5 * s, 0.98 * s];
  const peaux = etat === 'cuire' ? 2 : etat === 'charger' ? Math.round((d.avance ?? 1) * 2) : 0;
  const rond = ovale(cx, 0, 0.8, 0.8);
  const long = rectangle(vx, 0, 0.5, 1.3);
  return [objet('exterieurBas', [rond, long], (c) => {
    dans(c, cx, 0, 0, () => cuve(c, g, peaux, etat !== 'vide'));
    dans(c, vx, 0, 0, () => chevalet(c, g, etat === 'prete' ? 'cuirs' : etat === 'vide' ? 'rien' : 'peau'));
  }, (c, e) => { ombreVolume(c, rond, 0.75, e); ombreVolume(c, long, 0.7, e); })];
};
